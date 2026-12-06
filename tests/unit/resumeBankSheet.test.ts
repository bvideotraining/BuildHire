import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  buildClaudeSonnet55RequestBody,
  buildResumeBankWorkbook,
  buildResumeBankXlsxRows,
  buildStructuredResumeBankSourceText,
  countActiveResumeBankSheetFilters,
  createInitialResumeBankSheetFilter,
  extractSheetCityOptions,
  filterResumeBankRows,
  formatResumeBankSheetFilterSummary,
  hasActiveResumeBankSheetFilters,
  hasExtractedResumeBankContent,
  normalizeResumeBankExtraction,
  parseResumeBankExperienceYears,
  parseResumeBankRowAgeNumber,
  RESUME_BANK_CLAUDE_EFFORT,
  RESUME_BANK_CLAUDE_MODEL,
  RESUME_BANK_COLUMN_MAX_LEN,
  RESUME_BANK_COLUMNS,
} from '../../src/lib/resumeBankSheet.ts';
import {
  canAccessMenuItem,
  DEFAULT_MENU_ITEMS,
  mergeMenuItemsWithShowInMenuPages,
} from '../../src/lib/cmsWebsite.ts';

describe('Resume Bank Sheet Schema, Claude Sonnet 5.5 Payload & RBAC', () => {
  it('defines all 18 requested fields including 4 categorized Skills sub-columns', () => {
    const labels = RESUME_BANK_COLUMNS.map((c) => c.excelHeader);
    assert.equal(RESUME_BANK_COLUMNS.length, 21);
    for (const required of [
      'Applicant Name',
      'Date of Birth',
      '_ Age',
      'Phone No.',
      'Address Area',
      'Address City',
      'Education Degree',
      'University Name',
      'Major',
      'Graduation Year',
      'Courses',
      'Skills - Language',
      'Skills - Soft Skills',
      'Skills - Software',
      'Skills - Technical',
      'Total Years of experience',
      'Latest Job Title',
      'Company Name',
      'Start and end month & year',
      'duties',
      'Achievements',
    ]) {
      assert.ok(labels.includes(required), `Missing required sheet column: ${required}`);
    }
  });

  it('normalizes extracted fields, calculates chronological age from DOB, and falls back to graduation year', () => {
    const refDate = new Date('2026-06-01T00:00:00Z');
    const dobRow = normalizeResumeBankExtraction({
      raw: {
        applicantName: 'Tarek Hassan',
        dateOfBirth: '1994-03-15',
        phoneNo: '+20 100 123 4567',
        addressArea: '5th Settlement',
        addressCity: 'New Cairo, Egypt',
        educationDegree: 'B.Sc.',
        universityName: 'Cairo University',
        major: 'Civil Engineering',
        graduationYear: '2016',
        courses: ['Primavera P6 Workshop', 'OSHA 30-Hour'],
        skills: {
          language: ['Arabic (Native)', 'English (Fluent)'],
          softSkills: ['Site Leadership', 'Client Negotiation'],
          software: ['AutoCAD', 'Primavera P6', 'Revit'],
          technical: ['Reinforced Concrete', 'QA/QC', 'BOQ Surveying'],
        },
        totalYearsExperience: '10',
        latestJobTitle: 'Senior Site Engineer',
        companyName: 'Al-Bina Contracting',
        startEndMonthYear: 'Jan 2022 - Present',
        duties: 'Lead daily structural pours and subcontractor coordination.',
        achievements: 'Reduced concrete rework by 24% ahead of Q4 schedule.',
      },
      sourceSection: 'SEEKER_RESUMES',
      sourceResumeId: 'res_001',
      sourceFileName: 'tarek-hassan.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'emp_uid_1',
      referenceDate: refDate,
    });

    assert.equal(dobRow.applicantName, 'Tarek Hassan');
    assert.equal(dobRow.age, '32');
    assert.equal(dobRow.addressArea, '5th Settlement');
    assert.equal(dobRow.addressCity, 'New Cairo, Egypt');
    assert.equal(dobRow.skillsLanguage, 'Arabic (Native), English (Fluent)');
    assert.equal(dobRow.skillsSoft, 'Site Leadership, Client Negotiation');
    assert.equal(dobRow.skillsSoftware, 'AutoCAD, Primavera P6, Revit');
    assert.equal(dobRow.skillsTechnical, 'Reinforced Concrete, QA/QC, BOQ Surveying');
    assert.equal(dobRow.aiModel, 'claude-sonnet-5-5');
    assert.equal(dobRow.aiEffort, 'medium');

    const gradFallbackRow = normalizeResumeBankExtraction({
      raw: {
        applicantName: 'Nadia Adel',
        graduationYear: '2018',
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_002',
      sourceFileName: 'nadia.docx',
      aiProvider: 'gemini',
      aiModel: 'gemini-4-hydrogen',
      aiEffort: 'standard',
      extractedByUid: 'emp_uid_1',
      referenceDate: refDate,
    });
    assert.equal(gradFallbackRow.age, '30 (est. grad 2018)');
  });

  it('builds Claude Sonnet 5.5 request body with adaptive thinking and medium effort', () => {
    const payload = buildClaudeSonnet55RequestBody({
      systemPrompt: 'Extract resume JSON',
      userContent: [{ type: 'text', text: 'Resume content' }],
    });
    assert.equal(payload.model, 'claude-sonnet-5-5');
    assert.deepEqual(payload.thinking, { type: 'adaptive' });
    assert.deepEqual(payload.output_config, { effort: 'medium' });
  });

  it('neutralizes formula injection cells when exporting spreadsheet rows', () => {
    const row = normalizeResumeBankExtraction({
      raw: {
        applicantName: '=HYPERLINK("http://evil.example")',
        companyName: '@SUM(A1:A5)',
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_003',
      sourceFileName: 'test.txt',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'emp_1',
    });

    const sheetRows = buildResumeBankXlsxRows([row]);
    assert.equal(sheetRows[0]['Applicant Name'].startsWith("'="), true);
    assert.equal(sheetRows[0]['Company Name'].startsWith("'@"), true);
  });

  it('formats structured seeker resumes cleanly for AI extraction', () => {
    const text = buildStructuredResumeBankSourceText({
      fullName: 'Omar Farouk',
      jobTitle: 'HSE Manager',
      phone: '+201001112233',
      city: 'Alexandria, Egypt',
      yearsExperience: 7,
      educationText: 'B.Sc. Safety Engineering · Alexandria University · 2017',
      experienceEntries: [
        {
          jobTitle: 'HSE Manager',
          company: 'Delta Marine',
          startDate: 'Mar 2021',
          endDate: 'Present',
          responsibilities: 'Site risk audits',
          achievements: 'Zero LTI across 1.2M hours',
        },
      ],
    });
    assert.match(text, /Applicant Name: Omar Farouk/);
    assert.match(text, /Duties: Site risk audits/);
    assert.match(text, /Achievements: Zero LTI across 1.2M hours/);
  });

  it('exposes Resume Bank menu tab exclusively to verified Employers and Admins', () => {
    const merged = mergeMenuItemsWithShowInMenuPages(
      DEFAULT_MENU_ITEMS.filter((item) => item.id !== 'menu-resume-bank'),
      []
    );
    const resumeBankItem = merged.find((item) => item.targetValue === 'resume-bank');
    assert.ok(resumeBankItem, 'Expected Resume Bank item to be injected into menu');

    assert.equal(
      canAccessMenuItem(resumeBankItem!, {
        isSignedIn: false,
        isAdmin: false,
        effectiveRole: null,
      }),
      false
    );
    assert.equal(
      canAccessMenuItem(resumeBankItem!, {
        isSignedIn: true,
        isAdmin: false,
        effectiveRole: 'JOB_SEEKER',
      }),
      false
    );
    assert.equal(
      canAccessMenuItem(resumeBankItem!, {
        isSignedIn: true,
        isAdmin: false,
        effectiveRole: 'BLOGGER',
      }),
      false
    );
    assert.equal(
      canAccessMenuItem(resumeBankItem!, {
        isSignedIn: true,
        isAdmin: false,
        effectiveRole: 'EMPLOYER',
      }),
      true
    );
    assert.equal(
      canAccessMenuItem(resumeBankItem!, {
        isSignedIn: true,
        isAdmin: true,
        effectiveRole: 'ADMIN',
      }),
      true
    );
  });

  it('maps normalized rows 1:1 to firebase-blueprint.json ResumeBankExtraction required fields & maxLength bounds', () => {
    const blueprintRaw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase-blueprint.json'),
      'utf-8'
    );
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: {
        ResumeBankExtraction: {
          required: string[];
          properties: Record<string, { maxLength?: number; minLength?: number; enum?: string[] }>;
        };
      };
    };
    const schema = blueprint.entities.ResumeBankExtraction;

    const oversizedRow = normalizeResumeBankExtraction({
      raw: {
        applicantName: 'A'.repeat(300),
        dateOfBirth: '1990-01-01',
        phoneNo: '9'.repeat(120),
        addressArea: 'B'.repeat(300),
        addressCity: 'C'.repeat(300),
        educationDegree: 'D'.repeat(400),
        universityName: 'U'.repeat(400),
        major: 'M'.repeat(400),
        graduationYear: '2012',
        courses: 'X'.repeat(3000),
        skills: {
          language: [{ language: 'Arabic', level: 'Native' }, 'English (Fluent)'] as unknown as string[],
          softSkills: [{ name: 'Leadership' }] as unknown as string[],
          software: ['AutoCAD', 'MS Project'],
          technical: 'T'.repeat(2000),
        },
        totalYearsExperience: 'E'.repeat(100),
        latestJobTitle: 'J'.repeat(300),
        companyName: 'K'.repeat(300),
        startEndMonthYear: 'S'.repeat(200),
        duties: ['Coordinate subcontractors', 'Inspect site rebar'],
        achievements: ['Zero LTI', 'Delivered 3 weeks early'],
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_cv_123!@#',
      sourceFileName: `${'f'.repeat(240)}.pdf`,
      aiProvider: 'claude',
      aiModel: 'M'.repeat(140),
      aiEffort: 'E'.repeat(60),
      extractedByUid: 'uid_abc!@#',
    });

    // Exclude serverTimestamp fields (createdAt, updatedAt) written by Firestore SDK
    const nonTimestampRequired = schema.required.filter(
      (field) => field !== 'createdAt' && field !== 'updatedAt'
    );

    for (const field of nonTimestampRequired) {
      assert.ok(
        field in oversizedRow,
        `Normalized extraction missing required Firestore schema field: ${field}`
      );
      const val = (oversizedRow as unknown as Record<string, unknown>)[field];
      assert.equal(typeof val, 'string', `Expected string for ${field}`);
      const prop = schema.properties[field];
      if (prop?.maxLength !== undefined) {
        assert.ok(
          (val as string).length <= prop.maxLength,
          `Field ${field} length ${(val as string).length} exceeds schema maxLength ${prop.maxLength}`
        );
      }
      if (prop?.minLength !== undefined) {
        assert.ok(
          (val as string).length >= prop.minLength,
          `Field ${field} length ${(val as string).length} below schema minLength ${prop.minLength}`
        );
      }
      if (prop?.enum) {
        assert.ok(prop.enum.includes(val as string), `Field ${field} invalid enum ${String(val)}`);
      }
    }

    assert.equal(oversizedRow.skillsLanguage, 'Arabic (Native), English (Fluent)');
    assert.equal(oversizedRow.skillsSoft, 'Leadership');
    assert.equal(oversizedRow.duties, 'Coordinate subcontractors\nInspect site rebar');
    assert.equal(oversizedRow.achievements, 'Zero LTI\nDelivered 3 weeks early');
    assert.equal(RESUME_BANK_COLUMN_MAX_LEN.applicantName, schema.properties.applicantName.maxLength);
    assert.equal(RESUME_BANK_COLUMN_MAX_LEN.duties, schema.properties.duties.maxLength);
  });

  it('detects empty vs populated extraction payloads accurately', () => {
    assert.equal(hasExtractedResumeBankContent({}), false);
    assert.equal(hasExtractedResumeBankContent({ applicantName: '  ', courses: [] }), false);
    assert.equal(hasExtractedResumeBankContent({ applicantName: 'Mohamed Sabry' }), true);
    assert.equal(
      hasExtractedResumeBankContent({ skills: { software: ['SAP SuccessFactors'] } }),
      true
    );
  });

  it('filters extracted sheet rows across source, location, education, language, skills, age, and experience', () => {
    const refDate = new Date('2026-06-01T00:00:00Z');
    const row1 = normalizeResumeBankExtraction({
      id: 'row_1',
      raw: {
        applicantName: 'Tarek Hassan',
        dateOfBirth: '1994-03-15',
        addressArea: '5th Settlement',
        addressCity: 'Cairo',
        educationDegree: 'B.Sc.',
        universityName: 'Cairo University',
        major: 'Civil Engineering',
        skills: {
          language: ['Arabic (Native)', 'English (Fluent)'],
          software: ['AutoCAD', 'Primavera P6'],
          technical: ['Reinforced Concrete', 'Shop Drawing'],
        },
        totalYearsExperience: '10 years',
        latestJobTitle: 'Senior Site Engineer',
        companyName: 'MECG',
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_1',
      sourceFileName: 'tarek.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'u1',
      referenceDate: refDate,
    });

    const row2 = normalizeResumeBankExtraction({
      id: 'row_2',
      raw: {
        applicantName: 'Nadia Adel',
        graduationYear: '2019', // est. age 29 in 2026
        addressArea: 'Dokki',
        addressCity: 'Giza',
        educationDegree: 'B.Sc.',
        universityName: 'Ain Shams University',
        major: 'Architecture Engineering',
        skills: {
          language: ['Arabic (Native)', 'English (Very Good)'],
          software: ['Revit', 'AutoCAD'],
          technical: ['BIM Coordination'],
        },
        totalYearsExperience: '5',
        latestJobTitle: 'BIM Architect',
        companyName: 'Skyline Studio',
      },
      sourceSection: 'SEEKER_RESUMES',
      sourceResumeId: 'skr_2',
      sourceFileName: 'nadia.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'u2',
      referenceDate: refDate,
    });

    const row3 = normalizeResumeBankExtraction({
      id: 'row_3',
      raw: {
        applicantName: 'Karim Fathy',
        explicitAge: 23,
        addressArea: 'Smouha',
        addressCity: 'cairo',
        educationDegree: 'B.Com.',
        universityName: 'Alexandria University',
        major: 'Accounting',
        skills: {
          language: ['Arabic (Native)', 'English (Good)'],
          software: ['Office', 'ERP'],
          technical: ['Cost Control'],
        },
        totalYearsExperience: '6 months',
        latestJobTitle: 'Junior Accountant',
        companyName: 'Delta Group',
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_3',
      sourceFileName: 'karim.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'u1',
      referenceDate: refDate,
    });

    const allRows = [row1, row2, row3];

    assert.deepEqual(extractSheetCityOptions(allRows), ['Cairo', 'Giza']);
    assert.equal(parseResumeBankRowAgeNumber(row2, refDate), 29);
    assert.equal(parseResumeBankExperienceYears(row1.totalYearsExperience), 10);
    assert.equal(parseResumeBankExperienceYears(row3.totalYearsExperience), 0.5);

    const baseFilter = createInitialResumeBankSheetFilter();
    assert.equal(hasActiveResumeBankSheetFilters(baseFilter), false);
    assert.equal(filterResumeBankRows(allRows, baseFilter, refDate).length, 3);

    // Filter by city + min experience
    const seniorCairoFilter = {
      ...baseFilter,
      city: 'Cairo',
      expMin: '4',
    };
    assert.equal(countActiveResumeBankSheetFilters(seniorCairoFilter), 2);
    assert.deepEqual(
      filterResumeBankRows(allRows, seniorCairoFilter, refDate).map((r) => r.id),
      ['row_1']
    );

    // Filter by multi-token skills + age range
    const bimFilter = {
      ...baseFilter,
      skillsQuery: 'AutoCAD, Revit',
      ageMin: '25',
      ageMax: '31',
    };
    assert.deepEqual(
      filterResumeBankRows(allRows, bimFilter, refDate).map((r) => r.id),
      ['row_2']
    );

    // Filter by language + source section
    const employerFluentFilter = {
      ...baseFilter,
      sourceSection: 'EMPLOYER_UPLOADS' as const,
      language: 'Fluent',
    };
    assert.deepEqual(
      filterResumeBankRows(allRows, employerFluentFilter, refDate).map((r) => r.id),
      ['row_1']
    );

    // Zero matches returns empty array
    const emptyFilter = {
      ...baseFilter,
      jobTitle: 'Petroleum Engineer',
    };
    assert.deepEqual(filterResumeBankRows(allRows, emptyFilter, refDate), []);
  });

  it('builds filtered Excel workbook containing strictly filtered rows and filter metadata', () => {
    const row1 = normalizeResumeBankExtraction({
      id: 'exp_1',
      raw: {
        applicantName: 'Sara Mansour',
        addressCity: 'Cairo',
        latestJobTitle: 'Planning Engineer',
        skills: { software: ['Primavera P6', 'Office'] },
        totalYearsExperience: '6',
      },
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResumeId: 'emp_s1',
      sourceFileName: 'sara.pdf',
      aiProvider: 'claude',
      aiModel: RESUME_BANK_CLAUDE_MODEL,
      aiEffort: RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: 'u1',
    });

    const filter = {
      ...createInitialResumeBankSheetFilter(),
      city: 'Cairo',
      skillsQuery: 'Primavera',
    };
    const summary = formatResumeBankSheetFilterSummary(filter);
    assert.match(summary, /City: Cairo/);
    assert.match(summary, /Skills: Primavera/);

    const { workbook, filename, rowCount } = buildResumeBankWorkbook([row1], {
      totalSourceRows: 4,
      filterSummary: summary,
    });

    assert.equal(rowCount, 1);
    assert.match(filename, /^resume-bank-filtered-\d{4}-\d{2}-\d{2}\.xlsx$/);

    const sheetJson = XLSX.utils.sheet_to_json<Record<string, string>>(
      workbook.Sheets['Resume Bank Sheet']
    );
    assert.equal(sheetJson.length, 1);
    assert.equal(sheetJson[0]['Applicant Name'], 'Sara Mansour');

    const infoJson = XLSX.utils.sheet_to_json<{ Property: string; Value: string }>(
      workbook.Sheets['Extraction Info']
    );
    const totalMeta = infoJson.find((m) => m.Property === 'Total Candidate Rows');
    const filterMeta = infoJson.find((m) => m.Property === 'Active Filters');
    assert.equal(totalMeta?.Value, '1 of 4 (Filtered)');
    assert.equal(filterMeta?.Value, summary);
  });
});
