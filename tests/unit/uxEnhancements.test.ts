import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { deriveQuickApplyDefaults } from '../../src/lib/quickApplyDefaults.ts';
import { createInitialEmployerIntakeForm } from '../../src/lib/resumeBankIntake.ts';
import {
  normalizeResumeBankExtraction,
  buildResumeBankWorkbook,
  RESUME_BANK_CLAUDE_EFFORT,
  RESUME_BANK_CLAUDE_MODEL,
} from '../../src/lib/resumeBankSheet.ts';
import {
  findDuplicateEmployerUpload,
  findDuplicateExtractionCandidate,
  mergePrefillIntoEmployerIntakeForm,
} from '../../src/lib/resumeBankWorkflow.ts';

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
});
