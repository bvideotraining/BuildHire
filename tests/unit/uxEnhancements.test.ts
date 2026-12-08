import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { deriveQuickApplyDefaults } from '../../src/lib/quickApplyDefaults.ts';
import { createInitialEmployerIntakeForm } from '../../src/lib/resumeBankIntake.ts';
import {
  normalizeResumeBankExtraction,
  buildResumeBankWorkbook,
  buildManualSheetSeedFields,
  sanitizeManualSheetFields,
  RESUME_BANK_COLUMN_MAX_LEN,
  RESUME_BANK_CLAUDE_EFFORT,
  RESUME_BANK_CLAUDE_MODEL,
} from '../../src/lib/resumeBankSheet.ts';
import {
  detectCvTextLanguage,
  findDuplicateEmployerUpload,
  findDuplicateExtractionCandidate,
  hasPrefillIntakeContent,
  mergePrefillIntoEmployerIntakeForm,
  normalizeArabicIndicDigits,
  normalizeDetectedCvLanguage,
  normalizePrefillExperienceEnd,
  resolveSnapshotSortMillis,
  sanitizeExtractedPrefillPayload,
  selectResumesForCountExtraction,
} from '../../src/lib/resumeBankWorkflow.ts';
import { normalizeDropdownsConfig } from '../../src/lib/dropdownCatalog.ts';
import { buildInterviewJobTitleOptions } from '../../src/lib/interviewMonitorFirestore.ts';

describe('UX Enhancements: Quick Apply, Duplicate Guards, Intake Prefill & AI Fit Excel', () => {
  it('derives Quick Apply defaults from primary resume, default salary, and default pitch', () => {
    const withDefaults = deriveQuickApplyDefaults({
      job: { title: 'Senior Structural Engineer', salaryMin: 18000 },
      seekerProfile: {
        defaultExpectedSalary: 26000,
        defaultCoverPitch: '10 yrs site & structural supervision across New Capital towers.',
        headline: 'Lead Civil Engineer',
        yearsExperience: 10,
      },
      resumes: [
        { id: 'res_alt', isPrimary: false },
        { id: 'res_main', isPrimary: true },
      ],
    });

    assert.equal(withDefaults.selectedResumeId, 'res_main');
    assert.equal(withDefaults.expectedSalary, '26000');
    assert.equal(
      withDefaults.coverNote,
      '10 yrs site & structural supervision across New Capital towers.'
    );

    const fallback = deriveQuickApplyDefaults({
      job: { title: 'QA/QC Civil Engineer', salaryMin: 15000 },
      seekerProfile: {
        headline: 'QA/QC Site Lead',
        yearsExperience: 6,
      },
      resumes: [{ id: 'res_only', isPrimary: false }],
    });

    assert.equal(fallback.selectedResumeId, 'res_only');
    assert.equal(fallback.expectedSalary, '15000');
    assert.equal(
      fallback.coverNote,
      'Applying for QA/QC Civil Engineer — QA/QC Site Lead (6 yrs experience).'
    );
  });

  it('detects duplicate employer uploads by SHA-256, normalized name, or filename', () => {
    const existingUploads = [
      {
        id: 'emp_u1',
        fileName: 'Ahmed-Saad-CV.pdf',
        fileSha256: 'abc123deadbeef',
        candidateNameHint: 'Ahmed Saad',
        jobTitleHint: 'Site Engineer',
        dateOfBirth: '1993-04-12',
        ageYears: 33,
        areaHint: 'Nasr City',
        cityHint: 'Cairo' as const,
        educationMajor: 'Civil Engineering',
        englishLevel: 'Very Good' as const,
        softwareSkills: ['Office' as const],
        experiences: [],
        uploadedByName: 'HR Recruiter',
        companyName: 'MECG',
        extractedPreviewText: 'Site engineer CV',
        notes: '',
      },
    ];

    const shaHit = findDuplicateEmployerUpload(
      { candidateName: 'Different Name', fileName: 'other.pdf', fileSha256: 'ABC123DEADBEEF' },
      existingUploads
    );
    assert.equal(shaHit?.matchReason, 'SHA256');

    const nameHit = findDuplicateEmployerUpload(
      { candidateName: '  ahmed   saad ', fileName: 'new-file.pdf' },
      existingUploads
    );
    assert.equal(nameHit?.matchReason, 'NAME');

    const fileHit = findDuplicateEmployerUpload(
      { candidateName: 'New Candidate', fileName: 'ahmed-saad-cv.pdf' },
      existingUploads
    );
    assert.equal(fileHit?.matchReason, 'FILENAME');

    assert.equal(
      findDuplicateEmployerUpload(
        { candidateName: 'Mona Ibrahim', fileName: 'mona.pdf', fileSha256: 'xyz999' },
        existingUploads
      ),
      null
    );
  });

  it('detects duplicate extraction candidates by sourceResumeId, normalized Egyptian phone, or name', () => {
    const existingRow = normalizeResumeBankExtraction({
      id: 'row_existing',
      raw: {
        applicantName: 'Khaled Mostafa',
        phoneNo: '+20 100 555 7788',
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_100',
      sourceFileName: 'khaled.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'uid_1',
    });

    const sourceHit = findDuplicateExtractionCandidate(
      { sourceResumeId: 'emp_100', candidateName: 'Other', phone: '' },
      [existingRow]
    );
    assert.equal(sourceHit?.reason, 'SOURCE_RESUME');

    const phoneHit = findDuplicateExtractionCandidate(
      { sourceResumeId: 'emp_new', candidateName: 'K. Mostafa', phone: '01005557788' },
      [existingRow]
    );
    assert.equal(phoneHit?.reason, 'PHONE');

    const nameHit = findDuplicateExtractionCandidate(
      { sourceResumeId: 'emp_new2', candidateName: '  khaled   mostafa ', phone: '' },
      [existingRow]
    );
    assert.equal(nameHit?.reason, 'NAME');
  });

  it('merges CV-first AI prefill non-destructively into empty intake fields only', () => {
    const initial = createInitialEmployerIntakeForm();
    initial.candidateName = 'Manually Typed Name';
    initial.area = 'Maadi';

    const merged = mergePrefillIntoEmployerIntakeForm(initial, {
      candidateName: 'AI Overwrite Attempt',
      jobTitle: 'Technical Office Engineer',
      city: 'New Cairo, Egypt',
      area: '5th Settlement',
      educationMajor: 'Structural Engineering',
      englishLevel: 'Upper Intermediate (B2)',
      softwareSkills: ['Shop Drawing', 'Office'],
      experiences: [
        { job: 'Site Engineer', company: 'Orascom', start: '2021-01', end: '2024-05' },
      ],
    });

    assert.equal(merged.candidateName, 'Manually Typed Name');
    assert.equal(merged.area, 'Maadi');
    assert.equal(merged.jobTitle, 'Technical Office Engineer');
    assert.equal(merged.city, 'Cairo');
    assert.equal(merged.englishLevel, 'Very Good');
    assert.deepEqual(merged.softwareSkills, ['Shop Drawing', 'Office']);
    assert.equal(merged.experiences.length, 1);
    assert.equal(merged.experiences[0].company, 'Orascom');
  });

  it('replaces previously auto-filled CV metadata when selecting a second CV with overwriteExisting', () => {
    const firstCvForm = mergePrefillIntoEmployerIntakeForm(
      createInitialEmployerIntakeForm('Alkayal Construction'),
      {
        candidateName: 'Eslam Mohamed Abd El Aal',
        jobTitle: 'Senior Procurement Specialist',
        dateOfBirth: '1993-04-12',
        area: 'Faisal - The King St.',
        city: 'Giza',
        educationMajor: 'Tourism & Hotel Management',
        englishLevel: 'Good',
        softwareSkills: ['Office', 'ERP'],
        experiences: [
          { job: 'Senior Procurement Specialist', company: 'MJA Alkayal Construction', start: '2024-01', end: 'Present' },
          { job: 'Procurement Specialist', company: 'El Hadaf for Hotel Supplies', start: '2020-01', end: '2024-01' },
        ],
        notes: 'First CV note',
      }
    );

    const secondCvForm = mergePrefillIntoEmployerIntakeForm(
      firstCvForm,
      {
        candidateName: 'Mostafa Hassan Ali',
        jobTitle: 'Site Civil Engineer',
        area: 'Nasr City',
        city: 'Cairo',
        educationMajor: 'Civil Engineering',
        englishLevel: 'Very Good',
        softwareSkills: ['Shop Drawing'],
        experiences: [
          { job: 'Site Civil Engineer', company: 'Hassan Allam', start: '2022-03', end: 'Present' },
        ],
      },
      { overwriteExisting: true }
    );

    assert.equal(secondCvForm.companyName, 'Alkayal Construction');
    assert.equal(secondCvForm.candidateName, 'Mostafa Hassan Ali');
    assert.equal(secondCvForm.jobTitle, 'Site Civil Engineer');
    assert.equal(secondCvForm.dateOfBirth, '');
    assert.equal(secondCvForm.area, 'Nasr City');
    assert.equal(secondCvForm.city, 'Cairo');
    assert.equal(secondCvForm.educationMajor, 'Civil Engineering');
    assert.equal(secondCvForm.englishLevel, 'Very Good');
    assert.deepEqual(secondCvForm.softwareSkills, ['Shop Drawing']);
    assert.equal(secondCvForm.experiences.length, 1);
    assert.equal(secondCvForm.experiences[0].company, 'Hassan Allam');
    assert.equal(secondCvForm.notes, '');
  });

  it('appends AI Fit Score and AI Fit Reason columns when exporting ranked Resume Bank rows to Excel', () => {
    const row = normalizeResumeBankExtraction({
      id: 'fit_row_1',
      raw: {
        applicantName: 'Youssef Nabil',
        latestJobTitle: 'Planning Engineer',
        addressCity: 'Cairo',
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_fit_1',
      sourceFileName: 'youssef.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'uid_1',
    });

    const { workbook } = buildResumeBankWorkbook([row], {
      targetJobTitle: 'Senior Planning Engineer',
      fitScoresByRowId: {
        fit_row_1: {
          matchScore: 91,
          recommendation: 'Strong Fit',
          rationale: 'Direct Primavera P6 and high-rise scheduling experience.',
        },
      },
    });

    const sheetJson = XLSX.utils.sheet_to_json<Record<string, string>>(
      workbook.Sheets['Resume Bank Sheet']
    );
    assert.equal(sheetJson[0]['AI Fit Score'], '91% (Strong Fit)');
    assert.equal(
      sheetJson[0]['AI Fit Reason'],
      'Direct Primavera P6 and high-rise scheduling experience.'
    );

    const infoJson = XLSX.utils.sheet_to_json<{ Property: string; Value: string }>(
      workbook.Sheets['Extraction Info']
    );
    const targetMeta = infoJson.find((m) => m.Property === 'Target Job Fit Ranking');
    assert.equal(targetMeta?.Value, 'Senior Planning Engineer');
  });

  it('selects an exact or unlimited count of uploaded resumes for extraction by scope', () => {
    const items = Array.from({ length: 12 }, (_, idx) => ({ id: `cv_${idx + 1}` }));
    const extracted = new Set(['cv_1', 'cv_3']);

    const firstFiveUnextracted = selectResumesForCountExtraction(items, extracted, {
      count: 5,
      scope: 'UNEXTRACTED',
    });
    assert.equal(firstFiveUnextracted.unextractedCount, 10);
    assert.equal(firstFiveUnextracted.eligibleItems.length, 10);
    assert.deepEqual(
      firstFiveUnextracted.selectedItems.map((i) => i.id),
      ['cv_2', 'cv_4', 'cv_5', 'cv_6', 'cv_7']
    );

    const allRemaining = selectResumesForCountExtraction(items, extracted, {
      count: 'ALL',
      scope: 'UNEXTRACTED',
    });
    assert.equal(allRemaining.selectedItems.length, 10);

    const reextractEight = selectResumesForCountExtraction(items, extracted, {
      count: 8,
      scope: 'ALL',
    });
    assert.equal(reextractEight.eligibleItems.length, 12);
    assert.equal(reextractEight.selectedItems.length, 8);
    assert.equal(reextractEight.selectedItems[0].id, 'cv_1');

    const invalidZero = selectResumesForCountExtraction(items, extracted, {
      count: -3,
      scope: 'UNEXTRACTED',
    });
    assert.equal(invalidZero.selectedItems.length, 0);
  });

  it('detects English vs Arabic CVs and normalizes Arabic fallback values into English intake fields', () => {
    assert.equal(
      detectCvTextLanguage('السيرة الذاتية - مهندس موقع مدني - القاهرة - الخبرة العملية حتى الآن'),
      'ARABIC'
    );
    assert.equal(
      detectCvTextLanguage('Senior Civil Site Engineer with 8 years of experience in Cairo'),
      'ENGLISH'
    );
    assert.equal(
      detectCvTextLanguage('مهندس معماري Senior Architect يعمل في AutoCAD والإنشاءات منذ سنوات'),
      'MIXED'
    );

    assert.equal(normalizeDetectedCvLanguage('arabic'), 'ARABIC');
    assert.equal(normalizeDetectedCvLanguage(undefined, 'الخبرة العملية مهندس مدني'), 'ARABIC');
    assert.equal(normalizeArabicIndicDigits('١٩٩٤-٠٥-٢٠'), '1994-05-20');
    assert.equal(normalizePrefillExperienceEnd('حتى الآن'), 'Present');

    const arabicNormalizedForm = mergePrefillIntoEmployerIntakeForm(
      createInitialEmployerIntakeForm(),
      {
        candidateName: 'Tarek Mahmoud Hassan',
        jobTitle: 'Civil Site Engineer',
        dateOfBirth: '١٩٩٢-٠٨-١٤',
        area: 'Nasr City',
        city: 'القاهرة',
        educationMajor: 'Civil Engineering',
        englishLevel: 'جيد جداً',
        softwareSkills: ['أوتوكاد', 'بريمافيرا'],
        experiences: [
          { job: 'Site Engineer', company: 'Arab Contractors', start: '٢٠٢٠-٠١', end: 'حتى الآن' },
        ],
      }
    );

    assert.equal(arabicNormalizedForm.dateOfBirth, '1992-08-14');
    assert.equal(arabicNormalizedForm.city, 'Cairo');
    assert.equal(arabicNormalizedForm.englishLevel, 'Very Good');
    assert.deepEqual(arabicNormalizedForm.softwareSkills, ['Shop Drawing', 'Planning']);
    assert.equal(arabicNormalizedForm.experiences[0].start, '2020-01');
    assert.equal(arabicNormalizedForm.experiences[0].end, 'Present');
  });

  it('keeps pending serverTimestamp uploads sorted above older rows and preserves duplicate record fields', () => {
    const snapNow = 1_765_000_000_000;
    const pendingUploadSort = resolveSnapshotSortMillis(0, 0, true, snapNow);
    const createdOnlySort = resolveSnapshotSortMillis(0, 1_764_900_000_000, false, snapNow);
    const olderUpdatedSort = resolveSnapshotSortMillis(1_764_800_000_000, 1_764_700_000_000, false, snapNow);
    const missingTimestampsSettled = resolveSnapshotSortMillis(0, 0, false, snapNow);

    assert.ok(pendingUploadSort > olderUpdatedSort);
    assert.equal(createdOnlySort, 1_764_900_000_000);
    assert.equal(missingTimestampsSettled, 0);

    const existingList = [
      {
        id: 'emp_old',
        candidateNameHint: 'Ashraf Mohamed El-Hadidy',
        fileName: 'Ashraf- Procurement -CV.pdf',
        fileSha256: 'abc123sha',
        uploadedByName: 'Mohamed Sabry',
        companyName: '',
        extractedPreviewText: '',
        notes: '',
      },
    ];
    const dup = findDuplicateEmployerUpload(
      {
        candidateName: 'Ashraf Mohamed El-Hadidy',
        fileName: 'Ashraf- Procurement -CV (1).pdf',
        fileSha256: 'abc123sha',
      },
      existingList
    );
    assert.ok(dup);
    assert.equal(dup.matchReason, 'SHA256');
    assert.equal(dup.existing.fileName, 'Ashraf- Procurement -CV.pdf');
    assert.equal(dup.existing.uploadedByName, 'Mohamed Sabry');
  });

  it('rejects empty or placeholder AI prefill responses and unwraps alias/nested prefill payloads', () => {
    const emptyPayload = sanitizeExtractedPrefillPayload({
      detectedLanguage: 'UNKNOWN',
      candidateName: '',
      jobTitle: 'N/A',
      area: 'null',
      city: 'None',
      educationMajor: '-',
      englishLevel: '',
      softwareSkills: ['None'],
      experiences: [{ job: '', company: '' }],
    });
    assert.equal(hasPrefillIntakeContent(emptyPayload), false);

    const wrappedAlias = sanitizeExtractedPrefillPayload([
      {
        intake: {
          detectedLanguage: 'ENGLISH',
          fullName: 'Mohamed Atef',
          latestJobTitle: 'Procurement Engineer',
          addressCity: 'Cairo',
          addressArea: 'Nasr City',
          major: 'Civil Engineering',
          software: ['Office', 'ERP'],
          workHistory: [{ role: 'Procurement Engineer', employer: 'Hassan Allam', start: '2021-03', end: 'Present' }],
        },
      },
    ]);
    assert.equal(hasPrefillIntakeContent(wrappedAlias), true);
    assert.equal(wrappedAlias.candidateName, 'Mohamed Atef');
    assert.equal(wrappedAlias.jobTitle, 'Procurement Engineer');
    assert.equal(wrappedAlias.city, 'Cairo');
    assert.equal(wrappedAlias.area, 'Nasr City');
    assert.equal(wrappedAlias.educationMajor, 'Civil Engineering');
    assert.deepEqual(wrappedAlias.softwareSkills, ['Office', 'ERP']);
    assert.equal(wrappedAlias.experiences?.[0].job, 'Procurement Engineer');
    assert.equal(wrappedAlias.experiences?.[0].company, 'Hassan Allam');
  });

  it('seeds manual candidate sheet fields from failed resume metadata and clamps/computes age', () => {
    const seeded = buildManualSheetSeedFields({
      sourceSection: 'EMPLOYER_UPLOADS',
      candidateName: '  Karim   Adel  ',
      dateOfBirth: '1994-05-15',
      area: 'Maadi',
      city: 'Cairo',
      educationMajor: 'Civil Engineering',
      englishLevel: 'Very Good',
      softwareSkills: ['None', 'Office', 'ERP'],
      experiences: [
        { job: 'Site Engineer', company: 'Orascom Construction', start: '2021-01', end: 'Present' },
      ],
      notes: 'Manual fallback check',
    });

    assert.equal(seeded.applicantName, 'Karim Adel');
    assert.equal(seeded.addressArea, 'Maadi');
    assert.equal(seeded.addressCity, 'Cairo');
    assert.equal(seeded.major, 'Civil Engineering');
    assert.equal(seeded.skillsLanguage, 'English (Very Good)');
    assert.equal(seeded.skillsSoftware, 'Office, ERP');
    assert.equal(seeded.latestJobTitle, 'Site Engineer');
    assert.equal(seeded.companyName, 'Orascom Construction');
    assert.equal(seeded.startEndMonthYear, '2021-01 – Present');
    assert.equal(seeded.achievements, 'Manual fallback check');
    assert.ok(/^\d{2}$/.test(seeded.age));

    const longName = 'A'.repeat(250);
    const sanitized = sanitizeManualSheetFields({
      applicantName: longName,
      graduationYear: '2016',
    });
    assert.equal(sanitized.applicantName.length, RESUME_BANK_COLUMN_MAX_LEN.applicantName);
    assert.ok(sanitized.age.includes('est. grad 2016'));
  });

  it('normalizes Admin & CMS interviewJobTitles and builds Interview Monitor dropdown options reflecting add/edit/hide/delete', () => {
    const fallbackConfig = normalizeDropdownsConfig(undefined);
    assert.ok(fallbackConfig.interviewJobTitles.length >= 10);

    const editedConfig = normalizeDropdownsConfig({
      interviewJobTitles: [
        {
          id: 'job-01',
          value: 'Senior Site Civil Engineer',
          labelEn: 'Lead Site Civil Engineer (Edited)',
          labelAr: 'كبير مهندسي الموقع المدني',
          meta: 'site-civil-engineering',
          visible: true,
          order: 1,
        },
        {
          id: 'ijt-hidden',
          value: 'Hidden Role',
          labelEn: 'Hidden Role',
          labelAr: 'دور مخفي',
          meta: '',
          visible: false,
          order: 2,
        },
        {
          id: 'ijt-custom',
          value: 'BIM Digital Twin Lead',
          labelEn: 'BIM Digital Twin Lead',
          labelAr: 'قائد التوأم الرقمي BIM',
          meta: 'bim-planning-qs',
          visible: true,
          order: 3,
        },
      ],
    });

    const enOptions = buildInterviewJobTitleOptions({
      cmsJobTitles: editedConfig.interviewJobTitles,
      jobs: [
        {
          id: 'job-01',
          title: 'Senior Site Civil Engineer',
          siteLocation: 'New Administrative Capital',
          categorySlug: 'site-civil-engineering',
        },
      ],
      lang: 'en',
    });

    assert.deepEqual(
      enOptions.map((o) => o.title),
      ['Lead Site Civil Engineer (Edited)', 'BIM Digital Twin Lead']
    );
    assert.equal(enOptions[0].location, 'New Administrative Capital');
    assert.equal(enOptions[1].categorySlug, 'bim-planning-qs');

    const arOptions = buildInterviewJobTitleOptions({
      cmsJobTitles: editedConfig.interviewJobTitles,
      jobs: [],
      lang: 'ar',
    });
    assert.deepEqual(
      arOptions.map((o) => o.title),
      ['كبير مهندسي الموقع المدني', 'قائد التوأم الرقمي BIM']
    );
  });
});
