import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildEmployerIntakeSummaryText,
  buildExtractedRowIntakeSyncPatch,
  calculateAgeFromDob,
  createEmployerIntakeFormFromRecord,
  createInitialEmployerFilterState,
  createInitialEmployerIntakeForm,
  EMPLOYER_ENGLISH_LEVELS,
  EMPLOYER_SOFTWARE_OPTIONS,
  EMPLOYER_UPLOAD_CITIES,
  enrichNormalizedExtractionWithEmployerIntake,
  filterEmployerManualResumes,
  formatExperienceSpan,
  hasCompleteEmployerIntakeMetadata,
  MAX_EMPLOYER_EXPERIENCES,
  sanitizeEmployerManualIntake,
  toggleEmployerSoftwareSelection,
  validateEmployerManualIntake,
  type EmployerManualIntakeForm,
  type EmployerResumeFilterableRecord,
} from '../../src/lib/resumeBankIntake.ts';
import {
  normalizeResumeBankExtraction,
  RESUME_BANK_CLAUDE_EFFORT,
  RESUME_BANK_CLAUDE_MODEL,
  RESUME_BANK_COLUMN_MAX_LEN,
} from '../../src/lib/resumeBankSheet.ts';

function createValidIntakeForm(
  overrides: Partial<EmployerManualIntakeForm> = {}
): EmployerManualIntakeForm {
  return {
    ...createInitialEmployerIntakeForm('MECG'),
    candidateName: 'Karim El-Sayed',
    jobTitle: 'Planning Engineer',
    dateOfBirth: '1994-07-20',
    area: '5th Settlement',
    city: 'Cairo',
    educationMajor: 'Civil Engineering',
    experiences: [
      {
        job: 'Planning Engineer',
        company: 'MECG Contracting',
        start: '2022-03',
        end: 'Present',
      },
    ],
    noPriorExperience: false,
    englishLevel: 'Very Good',
    softwareSkills: ['Office', 'PDF', 'ERP'],
    notes: 'Ready to join immediately',
    ...overrides,
  };
}

describe('Resume Bank Employer Manual Intake, Age Calc, Validation & Filtering', () => {
  it('defines required City, English Level, Software enums and max 3 experiences constant', () => {
    assert.deepEqual([...EMPLOYER_UPLOAD_CITIES], ['Out of Cairo', 'Cairo', 'Giza']);
    assert.deepEqual(
      [...EMPLOYER_ENGLISH_LEVELS],
      ['Basic', 'Good', 'Very Good', 'Fluent', 'Native']
    );
    assert.deepEqual(
      [...EMPLOYER_SOFTWARE_OPTIONS],
      ['None', 'Office', 'PDF', 'SharePoint', 'ERP', 'Shop Drawing', 'Planning']
    );
    assert.equal(MAX_EMPLOYER_EXPERIENCES, 3);
  });

  it('calculates chronological age accurately from Date of Birth and enforces 16-85 bounds', () => {
    const refDate = new Date(2026, 6, 15); // July 15, 2026 (local year/month/day)

    const beforeBirthday = calculateAgeFromDob('1994-07-20', refDate);
    assert.equal(beforeBirthday.valid, true);
    assert.equal(beforeBirthday.ageYears, 31);
    assert.equal(beforeBirthday.ageDisplay, '31');

    const onBirthday = calculateAgeFromDob('1994-07-15', refDate);
    assert.equal(onBirthday.valid, true);
    assert.equal(onBirthday.ageYears, 32);

    const invalidCalendar = calculateAgeFromDob('1994-02-30', refDate);
    assert.equal(invalidCalendar.valid, false);

    const tooYoung = calculateAgeFromDob('2015-01-01', refDate);
    assert.equal(tooYoung.valid, false);

    const tooOld = calculateAgeFromDob('1930-01-01', refDate);
    assert.equal(tooOld.valid, false);
  });

  it('validates mandatory fields while allowing optional DOB & experience dates, max 3 experiences, and fresh graduates', () => {
    const refDate = new Date(2026, 6, 15);
    const valid = validateEmployerManualIntake(createValidIntakeForm(), refDate);
    assert.equal(valid.valid, true);
    assert.equal(valid.missingLabelsEn.length, 0);

    const validOptionalFieldsOmitted = validateEmployerManualIntake(
      createValidIntakeForm({
        dateOfBirth: '',
        experiences: [{ job: 'Planning Engineer', company: 'MECG Contracting', start: '', end: '' }],
        softwareSkills: ['None'],
      }),
      refDate
    );
    assert.equal(validOptionalFieldsOmitted.valid, true);
    assert.equal(validOptionalFieldsOmitted.missingLabelsEn.length, 0);

    const emptyForm = createInitialEmployerIntakeForm();
    const invalidEmpty = validateEmployerManualIntake(emptyForm, refDate);
    assert.equal(invalidEmpty.valid, false);
    assert.equal(invalidEmpty.missingLabelsEn.includes('Date of Birth'), false);
    for (const expected of [
      'Name',
      'Job Title',
      'Area',
      'City',
      'Education Major',
      'English Level',
      'Experience #1',
    ]) {
      assert.ok(
        invalidEmpty.missingLabelsEn.includes(expected),
        `Expected missing label ${expected}`
      );
    }

    const invalidOptionalDob = validateEmployerManualIntake(
      createValidIntakeForm({ dateOfBirth: '1994-02-30' }),
      refDate
    );
    assert.equal(invalidOptionalDob.valid, false);
    assert.ok(invalidOptionalDob.missingLabelsEn.includes('Date of Birth'));

    const tooManyExps = validateEmployerManualIntake(
      createValidIntakeForm({
        experiences: [
          { job: 'J1', company: 'C1', start: '2020-01', end: '2021-01' },
          { job: 'J2', company: 'C2', start: '2021-02', end: '2022-01' },
          { job: 'J3', company: 'C3', start: '2022-02', end: '2023-01' },
          { job: 'J4', company: 'C4', start: '2023-02', end: 'Present' },
        ],
      }),
      refDate
    );
    assert.equal(tooManyExps.valid, false);
    assert.match(tooManyExps.fieldErrors.experiences || '', /Up to 3/);

    const reversedDates = validateEmployerManualIntake(
      createValidIntakeForm({
        experiences: [{ job: 'Site Engineer', company: 'BuildCo', start: '2024-05', end: '2023-10' }],
      }),
      refDate
    );
    assert.equal(reversedDates.valid, false);
    assert.match(reversedDates.fieldErrors.experiences || '', /End date cannot be before/);

    const freshGrad = validateEmployerManualIntake(
      createValidIntakeForm({
        experiences: [],
        noPriorExperience: true,
      }),
      refDate
    );
    assert.equal(freshGrad.valid, true);
  });

  it('enforces mutual exclusivity for None software selection vs Shop Drawing / Planning / Office options', () => {
    let selected = toggleEmployerSoftwareSelection(['Office', 'PDF'], 'None', true);
    assert.deepEqual(selected, ['None']);

    selected = toggleEmployerSoftwareSelection(selected, 'Shop Drawing', true);
    assert.deepEqual(selected, ['Shop Drawing']);

    selected = toggleEmployerSoftwareSelection(selected, 'Planning', true);
    assert.deepEqual(selected, ['Shop Drawing', 'Planning']);

    selected = toggleEmployerSoftwareSelection(selected, 'None', true);
    assert.deepEqual(selected, ['None']);

    selected = toggleEmployerSoftwareSelection(selected, 'None', false);
    assert.deepEqual(selected, []);
  });

  it('sanitizes employer intake 1:1 against firebase-blueprint.json EmployerResume schema bounds', () => {
    const blueprintRaw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase-blueprint.json'),
      'utf-8'
    );
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: {
        EmployerResume: {
          properties: Record<
            string,
            { maxLength?: number; minimum?: number; maximum?: number; enum?: string[] }
          >;
        };
      };
    };
    const props = blueprint.entities.EmployerResume.properties;

    const oversized = sanitizeEmployerManualIntake(
      createValidIntakeForm({
        candidateName: 'N'.repeat(250),
        jobTitle: 'J'.repeat(250),
        area: 'A'.repeat(250),
        educationMajor: 'E'.repeat(300),
        softwareSkills: ['Office', 'ERP', 'Office'],
        experiences: [
          { job: 'X'.repeat(220), company: 'Y'.repeat(220), start: '2022-01', end: '2024-01' },
        ],
        notes: 'Z'.repeat(1500),
      }),
      new Date(2026, 6, 15)
    );

    assert.ok(oversized.candidateNameHint.length <= (props.candidateNameHint.maxLength || 140));
    assert.ok(oversized.jobTitle.length <= (props.jobTitle.maxLength || 160));
    assert.ok(oversized.area.length <= (props.area.maxLength || 160));
    assert.ok(oversized.educationMajor.length <= (props.educationMajor.maxLength || 200));
    assert.ok(oversized.notes.length <= (props.notes.maxLength || 1000));
    assert.ok(props.city.enum?.includes(oversized.city));
    assert.ok(props.englishLevel.enum?.includes(oversized.englishLevel));
    assert.deepEqual(oversized.softwareSkills, ['Office', 'ERP']);
    assert.equal(oversized.experiences[0].job.length, 160);
    assert.equal(oversized.ageYears, 31);

    const optionalFieldsSanitized = sanitizeEmployerManualIntake(
      createValidIntakeForm({
        dateOfBirth: '',
        softwareSkills: ['None', 'Shop Drawing', 'Planning'],
        experiences: [{ job: 'Technical Office Engineer', company: 'MECG', start: '', end: '' }],
      }),
      new Date(2026, 6, 15)
    );
    assert.equal(optionalFieldsSanitized.dateOfBirth, '');
    assert.equal(optionalFieldsSanitized.age, '');
    assert.equal(optionalFieldsSanitized.ageYears, 0);
    assert.deepEqual(optionalFieldsSanitized.softwareSkills, ['Shop Drawing', 'Planning']);
    assert.equal(optionalFieldsSanitized.experiences.length, 1);
    assert.equal(optionalFieldsSanitized.experiences[0].start, '');
    assert.equal(optionalFieldsSanitized.experiences[0].end, '');
    assert.equal(formatExperienceSpan(optionalFieldsSanitized.experiences[0]), '');
  });

  it('filters employer manual resumes across City, Area, Job Title, Major, English level (+ above / exact), Software AND-match, and Age range', () => {
    const candidates: EmployerResumeFilterableRecord[] = [
      {
        id: 'emp_1',
        fileName: 'karim.pdf',
        uploadedByName: 'HR',
        companyName: 'MECG',
        candidateNameHint: 'Karim El-Sayed',
        extractedPreviewText: '',
        notes: '',
        jobTitle: 'Senior Planning Engineer',
        dateOfBirth: '1993-02-10',
        age: '33',
        ageYears: 33,
        area: '5th Settlement',
        city: 'Cairo',
        educationMajor: 'Civil Engineering',
        experiences: [{ job: 'Planning Engineer', company: 'Orascom', start: '2019-01', end: 'Present' }],
        englishLevel: 'Fluent',
        softwareSkills: ['Office', 'PDF', 'ERP'],
      },
      {
        id: 'emp_2',
        fileName: 'mona.pdf',
        uploadedByName: 'HR',
        companyName: 'MECG',
        candidateNameHint: 'Mona Adel',
        extractedPreviewText: '',
        notes: '',
        jobTitle: 'Document Controller',
        dateOfBirth: '1999-05-12',
        age: '27',
        ageYears: 27,
        area: 'Dokki',
        city: 'Giza',
        educationMajor: 'Business Administration',
        experiences: [{ job: 'Coordinator', company: 'Hassan Allam', start: '2021-06', end: '2025-01' }],
        englishLevel: 'Very Good',
        softwareSkills: ['Office', 'PDF', 'SharePoint'],
      },
      {
        id: 'emp_3',
        fileName: 'salma.pdf',
        uploadedByName: 'HR',
        companyName: 'MECG',
        candidateNameHint: 'Salma Tarek',
        extractedPreviewText: '',
        notes: '',
        jobTitle: 'Site Accountant',
        dateOfBirth: '1997-08-01',
        age: '28',
        ageYears: 28,
        area: 'Smouha',
        city: 'Out of Cairo',
        educationMajor: 'Accounting',
        experiences: [],
        englishLevel: 'Good',
        softwareSkills: ['Office', 'ERP'],
      },
    ];

    // City filter
    assert.deepEqual(
      filterEmployerManualResumes(candidates, {
        ...createInitialEmployerFilterState(),
        city: 'Giza',
      }).map((r) => r.id),
      ['emp_2']
    );

    // English >= Very Good matches Fluent + Very Good
    assert.deepEqual(
      filterEmployerManualResumes(candidates, {
        ...createInitialEmployerFilterState(),
        englishLevel: 'Very Good',
        englishAtLeast: true,
      }).map((r) => r.id),
      ['emp_1', 'emp_2']
    );

    // English exact Good matches only Salma
    assert.deepEqual(
      filterEmployerManualResumes(candidates, {
        ...createInitialEmployerFilterState(),
        englishLevel: 'Good',
        englishAtLeast: false,
      }).map((r) => r.id),
      ['emp_3']
    );

    // Software multi-checkbox AND-matching: Office + ERP
    assert.deepEqual(
      filterEmployerManualResumes(candidates, {
        ...createInitialEmployerFilterState(),
        software: ['Office', 'ERP'],
      }).map((r) => r.id),
      ['emp_1', 'emp_3']
    );

    // Age range 26-29 + Area + Major
    assert.deepEqual(
      filterEmployerManualResumes(candidates, {
        ...createInitialEmployerFilterState(),
        ageMin: '26',
        ageMax: '29',
        area: 'smouha',
        educationMajor: 'accounting',
      }).map((r) => r.id),
      ['emp_3']
    );

    // Job title searches both candidate jobTitle and experience job
    assert.deepEqual(
      filterEmployerManualResumes(candidates, {
        ...createInitialEmployerFilterState(),
        jobTitle: 'Coordinator',
      }).map((r) => r.id),
      ['emp_2']
    );
  });

  it('builds intake summary text and enriches extracted Google Sheets rows cleanly without duplicating tags', () => {
    const employerRecord: EmployerResumeFilterableRecord = {
      id: 'emp_100',
      fileName: 'karim.pdf',
      uploadedByName: 'HR',
      companyName: 'MECG',
      candidateNameHint: 'Karim El-Sayed',
      extractedPreviewText: '',
      notes: 'Strong ERP background',
      jobTitle: 'Procurement Engineer',
      dateOfBirth: '1994-07-20',
      age: '31',
      ageYears: 31,
      area: 'Maadi',
      city: 'Cairo',
      educationMajor: 'Mechanical Engineering',
      experiences: [
        {
          job: 'Senior Procurement Engineer',
          company: 'MECG',
          start: '2022-03',
          end: 'Present',
        },
      ],
      englishLevel: 'Fluent',
      softwareSkills: ['Office', 'SharePoint', 'ERP'],
    };

    const summaryText = buildEmployerIntakeSummaryText(employerRecord);
    assert.match(summaryText, /Address City: Cairo/);
    assert.match(summaryText, /English Level: English \(Fluent\)/);
    assert.match(summaryText, /Software Skills: Office, SharePoint, ERP/);
    assert.equal(
      formatExperienceSpan(employerRecord.experiences![0]),
      '2022-03 - Present'
    );

    const baseRow = normalizeResumeBankExtraction({
      raw: {
        applicantName: '',
        skills: {
          language: ['Arabic (Native)'],
          software: ['AutoCAD', 'Office'],
        },
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: employerRecord.id,
      sourceFileName: employerRecord.fileName,
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'emp_uid_1',
      referenceDate: new Date(2026, 6, 15),
    });

    const enriched = enrichNormalizedExtractionWithEmployerIntake(
      baseRow,
      employerRecord,
      new Date(2026, 6, 15)
    );
    assert.equal(enriched.applicantName, 'Karim El-Sayed');
    assert.equal(enriched.dateOfBirth, '1994-07-20');
    assert.equal(enriched.age, '31');
    assert.equal(enriched.addressArea, 'Maadi');
    assert.equal(enriched.addressCity, 'Cairo');
    assert.equal(enriched.major, 'Mechanical Engineering');
    assert.equal(enriched.latestJobTitle, 'Procurement Engineer');
    assert.equal(enriched.companyName, 'MECG');
    assert.equal(enriched.startEndMonthYear, '2022-03 - Present');
    assert.equal(enriched.skillsLanguage, 'Arabic (Native), English (Fluent)');
    assert.equal(enriched.skillsSoftware, 'AutoCAD, Office, SharePoint, ERP');
    assert.ok(enriched.skillsSoftware.length <= RESUME_BANK_COLUMN_MAX_LEN.skillsSoftware);
  });

  it('prefills inline editor forms for legacy uploads, detects incomplete metadata, filters missing metadata, and builds sheet sync patches', () => {
    const refDate = new Date(2026, 6, 15);
    const legacyUpload: EmployerResumeFilterableRecord = {
      id: 'emp_legacy_pdf',
      fileName: 'msabrycv_HR.pdf',
      uploadedByName: 'MECG Admin',
      companyName: 'Middle East Contractor Group',
      candidateNameHint: 'msabrycv HR',
      extractedPreviewText: 'HR Manager resume',
      notes: '',
    };

    assert.equal(hasCompleteEmployerIntakeMetadata(legacyUpload, refDate), false);
    const legacyForm = createEmployerIntakeFormFromRecord(legacyUpload);
    assert.equal(legacyForm.candidateName, 'msabrycv HR');
    assert.equal(legacyForm.noPriorExperience, false);
    assert.equal(legacyForm.experiences.length, 1);
    assert.equal(legacyForm.city, '');
    assert.equal(legacyForm.englishLevel, '');

    const freshGradComplete: EmployerResumeFilterableRecord = {
      id: 'emp_grad',
      fileName: 'ahmed_cv.pdf',
      uploadedByName: 'HR',
      companyName: 'MECG',
      candidateNameHint: 'Ahmed Nabil',
      extractedPreviewText: '',
      notes: '',
      jobTitle: 'Junior Civil Engineer',
      dateOfBirth: '2003-04-10',
      age: '23',
      ageYears: 23,
      area: 'Heliopolis',
      city: 'Cairo',
      educationMajor: 'Civil Engineering',
      experiences: [],
      englishLevel: 'Very Good',
      softwareSkills: ['Office', 'PDF'],
    };

    assert.equal(hasCompleteEmployerIntakeMetadata(freshGradComplete, refDate), true);
    const freshGradForm = createEmployerIntakeFormFromRecord(freshGradComplete);
    assert.equal(freshGradForm.noPriorExperience, true);

    assert.deepEqual(
      filterEmployerManualResumes([legacyUpload, freshGradComplete], {
        ...createInitialEmployerFilterState(),
        metadataStatus: 'INCOMPLETE',
      }).map((r) => r.id),
      ['emp_legacy_pdf']
    );

    const existingRow = normalizeResumeBankExtraction({
      id: 'rbk_emp_emp_legacy_pdf',
      raw: {
        applicantName: 'msabrycv HR',
        skills: {
          language: ['Arabic (Native)', 'English (Good)'],
          software: ['Office', 'SAP'],
        },
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_legacy_pdf',
      sourceFileName: 'msabrycv_HR.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'emp_uid_1',
      referenceDate: refDate,
    });

    const sanitizedEdit = sanitizeEmployerManualIntake(
      createValidIntakeForm({
        candidateName: 'Mohamed Sabry',
        jobTitle: 'HR Manager',
        dateOfBirth: '1988-09-12',
        area: 'Nasr City',
        city: 'Cairo',
        educationMajor: 'Human Resources',
        englishLevel: 'Fluent',
        softwareSkills: ['Office', 'SharePoint', 'ERP'],
        experiences: [
          {
            job: 'HR Manager',
            company: 'Middle East Contractor Group',
            start: '2020-01',
            end: 'Present',
          },
        ],
      }),
      refDate
    );

    const patch = buildExtractedRowIntakeSyncPatch(existingRow, sanitizedEdit, refDate);
    assert.equal(patch.applicantName, 'Mohamed Sabry');
    assert.equal(patch.latestJobTitle, 'HR Manager');
    assert.equal(patch.dateOfBirth, '1988-09-12');
    assert.equal(patch.age, '37');
    assert.equal(patch.addressArea, 'Nasr City');
    assert.equal(patch.addressCity, 'Cairo');
    assert.equal(patch.major, 'Human Resources');
    assert.equal(patch.companyName, 'Middle East Contractor Group');
    assert.equal(patch.startEndMonthYear, '2020-01 - Present');
    assert.equal(patch.skillsLanguage, 'English (Fluent), Arabic (Native)');
    assert.equal(patch.skillsSoftware, 'Office, SAP, SharePoint, ERP');

    const rowWithDob = normalizeResumeBankExtraction({
      id: 'rbk_emp_optional',
      raw: {
        applicantName: 'Nadia Hassan',
        dateOfBirth: '1992-01-15',
        skills: { software: ['AutoCAD'] },
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_opt',
      sourceFileName: 'nadia.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'emp_uid_1',
      referenceDate: refDate,
    });

    const optionalIntake = sanitizeEmployerManualIntake(
      createValidIntakeForm({
        candidateName: 'Nadia Hassan',
        jobTitle: 'Technical Office Engineer',
        dateOfBirth: '',
        softwareSkills: ['None'],
        experiences: [{ job: 'Technical Office Engineer', company: 'MECG', start: '', end: '' }],
      }),
      refDate
    );
    const optionalPatch = buildExtractedRowIntakeSyncPatch(rowWithDob, optionalIntake, refDate);
    assert.equal('dateOfBirth' in optionalPatch, false);
    assert.equal('age' in optionalPatch, false);
    assert.equal('startEndMonthYear' in optionalPatch, false);
    assert.equal(optionalPatch.skillsSoftware, 'AutoCAD');

    assert.equal(
      hasCompleteEmployerIntakeMetadata(
        {
          id: 'emp_optional_ok',
          fileName: 'nadia.pdf',
          uploadedByName: 'HR',
          companyName: 'MECG',
          candidateNameHint: 'Nadia Hassan',
          extractedPreviewText: '',
          notes: '',
          jobTitle: 'Technical Office Engineer',
          dateOfBirth: '',
          area: 'Maadi',
          city: 'Cairo',
          educationMajor: 'Civil Engineering',
          experiences: [{ job: 'Technical Office Engineer', company: 'MECG', start: '', end: '' }],
          englishLevel: 'Very Good',
          softwareSkills: ['None'],
        },
        refDate
      ),
      true
    );
  });
});
