import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApplicantsExportFilename,
  buildApplicantsExportRows,
  BULK_APPLICATION_STAGE_OPTIONS,
  filterEmployerApplicants,
} from '../../src/lib/applicantsExport';
import type { JobApplicationDoc } from '../../src/lib/jobsFirestore';

const SAMPLE_APPLICATIONS: JobApplicationDoc[] = [
  {
    id: 'app_1',
    jobId: 'job_10',
    jobTitle: 'Senior Site Civil Engineer',
    jobOwnerUid: 'emp_1',
    companyName: 'Nile Delta Contractors',
    applicantUid: 'cand_1',
    applicantName: 'Hassan El-Masry',
    applicantEmail: 'hassan@example.com',
    applicantSpecialization: 'SITE_ENGINEERING',
    coverNote: 'Led concrete foundation pours in New Capital.',
    expectedSalary: 32000,
    screeningAnswer: 'PMP & 8 years experience',
    utmSource: 'linkedin',
    resumeId: 'res_1',
    resumeFileName: 'hassan-cv.pdf',
    hasStoredFile: true,
    status: 'SHORTLISTED',
  },
  {
    id: 'app_2',
    jobId: 'job_20',
    jobTitle: 'HSE Safety Supervisor',
    jobOwnerUid: 'emp_1',
    companyName: 'Nile Delta Contractors',
    applicantUid: 'cand_2',
    applicantName: 'Salma Ibrahim',
    applicantEmail: 'salma@example.com',
    applicantSpecialization: 'SAFETY_HSE',
    coverNote: 'NEBOSH IGC & OSHA 30 certified.',
    expectedSalary: 24000,
    screeningAnswer: 'Available immediately',
    utmSource: 'direct',
    status: 'SUBMITTED',
  },
];

describe('Employer Applicants Filtering & Excel Export Helpers', () => {
  it('filters applications by stage, jobId, and free-text query across candidate fields', () => {
    assert.equal(filterEmployerApplicants(SAMPLE_APPLICATIONS, {}).length, 2);

    const shortlisted = filterEmployerApplicants(SAMPLE_APPLICATIONS, {
      stageFilter: 'SHORTLISTED',
    });
    assert.equal(shortlisted.length, 1);
    assert.equal(shortlisted[0].id, 'app_1');

    const byJob = filterEmployerApplicants(SAMPLE_APPLICATIONS, {
      jobIdFilter: 'job_20',
    });
    assert.equal(byJob.length, 1);
    assert.equal(byJob[0].applicantName, 'Salma Ibrahim');

    const byQuery = filterEmployerApplicants(SAMPLE_APPLICATIONS, {
      searchQuery: 'NEBOSH',
    });
    assert.equal(byQuery.length, 1);
    assert.equal(byQuery[0].id, 'app_2');
  });

  it('builds structured spreadsheet rows with binary CV indicators and clean filename', () => {
    const rows = buildApplicantsExportRows(SAMPLE_APPLICATIONS, 'en');
    assert.equal(rows.length, 2);
    assert.equal(rows[0]['Applicant Name'], 'Hassan El-Masry');
    assert.equal(rows[0]['Stage'], 'Shortlisted');
    assert.equal(rows[0]['Attached CV File'], 'hassan-cv.pdf');
    assert.equal(rows[0]['Has Binary CV'], 'Yes');

    assert.equal(rows[1]['Has Binary CV'], 'No');
    assert.equal(BULK_APPLICATION_STAGE_OPTIONS.length, 6);

    const fileName = buildApplicantsExportFilename(new Date('2026-06-15T12:00:00Z'));
    assert.equal(fileName, 'buildhire-applicants-pipeline-2026-06-15.xlsx');
  });
});
