import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  buildResumeExcelSheetObjects,
  calculateAgeFromResumeHints,
  normalizeExtractedResumeForExcel,
  parseJsonFromModelText,
  RESUME_EXCEL_COLUMNS,
} from '../../src/lib/resumeExcelExport.ts';

test('calculateAgeFromResumeHints computes exact chronological age from DOB', () => {
  const refDate = new Date('2026-06-15T00:00:00Z');

  const alreadyHadBirthday = calculateAgeFromResumeHints({
    dateOfBirth: '1994-03-10',
    graduationYear: 2016,
    referenceDate: refDate,
  });
  assert.equal(alreadyHadBirthday.age, 32);
  assert.equal(alreadyHadBirthday.display, '32');
  assert.equal(alreadyHadBirthday.method, 'DOB');

  const upcomingBirthday = calculateAgeFromResumeHints({
    dateOfBirth: '1994-11-20',
    referenceDate: refDate,
  });
  assert.equal(upcomingBirthday.age, 31);
  assert.equal(upcomingBirthday.display, '31');
  assert.equal(upcomingBirthday.method, 'DOB');
});

test('calculateAgeFromResumeHints estimates age from graduation year when DOB is absent', () => {
  const refDate = new Date('2026-06-15T00:00:00Z');
  const result = calculateAgeFromResumeHints({
    dateOfBirth: '',
    graduationYear: 2016,
    referenceDate: refDate,
  });

  // 2026 - (2016 - 22) = 32
  assert.equal(result.age, 32);
  assert.equal(result.display, '32 (est. grad 2016)');
  assert.equal(result.method, 'GRADUATION_YEAR');
});

test('normalizeExtractedResumeForExcel and buildResumeExcelSheetObjects produce exact 11 columns', () => {
  const refDate = new Date('2026-06-15T00:00:00Z');
  const row = normalizeExtractedResumeForExcel({
    sourceFileName: 'kareem-cv.pdf',
    provider: 'claude',
    model: 'claude-sonnet-4-20250514',
    referenceDate: refDate,
    raw: {
      name: 'Kareem El-Masry',
      areaCity: 'New Cairo, Cairo',
      email: 'kareem@buildhire.example',
      phone: '+20 100 555 0194',
      education: [
        {
          year: '2016',
          university: 'Cairo University',
          major: 'B.Sc. in Civil Engineering',
        },
      ],
      professionalExperiences: [
        {
          jobTitle: 'Senior Site Civil Engineer',
          company: 'Al-Bina Contracting',
          start: '2021',
          end: 'Present',
          responsibilities: 'Led structural concrete pours and reduced rework by 28%.',
        },
      ],
      skillsOrCompetencies: ['Primavera P6', 'AutoCAD', 'QA/QC'],
      courses: ['FIDIC Contracts Workshop', 'Revit Structure Essential Training'],
      certifications: ['PMP', 'OSHA 30-Hour'],
      languages: ['Arabic (Native)', 'English (Fluent)'],
    },
  });

  assert.equal(row.ageMethod, 'GRADUATION_YEAR');
  assert.equal(row.age, '32 (est. grad 2016)');

  const sheetObjects = buildResumeExcelSheetObjects([row]);
  assert.equal(sheetObjects.length, 1);
  assert.deepEqual(Object.keys(sheetObjects[0]), [...RESUME_EXCEL_COLUMNS]);
  assert.equal(sheetObjects[0]['Name'], 'Kareem El-Masry');
  assert.equal(
    sheetObjects[0]['Age (calculated by date of birth or graduation year)'],
    '32 (est. grad 2016)'
  );
  assert.equal(sheetObjects[0]['Area, City'], 'New Cairo, Cairo');
  assert.equal(sheetObjects[0]['Email'], 'kareem@buildhire.example');
  assert.equal(sheetObjects[0]['phone no.'], '+20 100 555 0194');
  assert.match(sheetObjects[0]['Education (year, university, major)'], /2016 · Cairo University · B\.Sc\. in Civil Engineering/);
  assert.match(
    sheetObjects[0]['Professional Experiences (job title, company, start, end, responsibilities)'],
    /Senior Site Civil Engineer \| Al-Bina Contracting \(2021 – Present\): Led structural concrete pours/
  );
  assert.equal(sheetObjects[0]['Skills or Competencies'], 'Primavera P6, AutoCAD, QA/QC');
  assert.equal(
    sheetObjects[0]['Courses'],
    'FIDIC Contracts Workshop, Revit Structure Essential Training'
  );
  assert.equal(sheetObjects[0]['certifications'], 'PMP, OSHA 30-Hour');
  assert.equal(sheetObjects[0]['Language'], 'Arabic (Native), English (Fluent)');
});

test('parseJsonFromModelText handles markdown fenced Claude JSON safely', () => {
  const parsed = parseJsonFromModelText('```json\n{"name":"Nour Hassan","graduationYear":2019}\n```');
  assert.equal(parsed.name, 'Nour Hassan');
  assert.equal(parsed.graduationYear, 2019);
});

test('Live Excel AI is restricted to EMPLOYER and ADMIN on server and in Resumes & ATS UI', () => {
  const root = process.cwd();
  const serverSrc = readFileSync(resolve(root, 'server.ts'), 'utf8');
  const uploadZoneSrc = readFileSync(
    resolve(root, 'src/components/phase6/ResumeUploadZone.tsx'),
    'utf8'
  );
  const excelPanelSrc = readFileSync(
    resolve(root, 'src/components/phase6/LiveExcelExtractorPanel.tsx'),
    'utf8'
  );
  const workspaceSrc = readFileSync(
    resolve(root, 'src/components/phase6/Phase6ResumesWorkspace.tsx'),
    'utf8'
  );

  // Server endpoint must require verified Employer or Admin role
  assert.match(
    serverSrc,
    /app\.post\(\s*'\/api\/resumes\/extract-excel',\s*requireVerifiedEmployerOrAdmin,/
  );

  // Dedicated panel must gate on EMPLOYER and ADMIN only
  assert.match(excelPanelSrc, /allowedRoles=\{\['EMPLOYER', 'ADMIN'\]\}/);
  assert.ok(!excelPanelSrc.includes("'JOB_SEEKER'"));

  // Job Seeker workspace & upload zone must not expose Live Excel AI
  assert.ok(!uploadZoneSrc.includes('extractResumeToExcelViaApi'));
  assert.ok(!uploadZoneSrc.includes('alsoExtractToExcel'));
  assert.ok(!uploadZoneSrc.includes("'EXCEL'"));
  assert.match(workspaceSrc, /isJobSeekerBlockedFromExcel/);
});

