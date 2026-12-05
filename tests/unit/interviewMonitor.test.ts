import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBulkMonitorPayloadsFromExtractedResumes,
  buildInterviewExportFilename,
  buildInterviewInputFromExtractedResume,
  buildInterviewMonitorExportRows,
  buildMonitorIdForApplication,
  buildMonitorPayloadFromApplication,
  computeInterviewStatusDistribution,
  filterExtractedResumesForMonitor,
  filterInterviewMonitors,
  formatExtractedResumeArea,
  INTERVIEW_CHANNEL_OPTIONS,
  INTERVIEW_DECISION_OPTIONS,
  INTERVIEW_STAGE_OPTIONS,
  isExtractedResumeAlreadyInMonitor,
  mapPipelineStatusToMonitor,
  sanitizeInterviewMonitorInput,
  sanitizeMonitorId,
  type InterviewMonitorDoc,
} from '../../src/lib/interviewMonitorFirestore';
import type { JobApplicationDoc } from '../../src/lib/jobsFirestore';
import type { ResumeBankExtractionRow } from '../../src/lib/resumeBankSheet';

describe('Interview Monitor Firestore Helpers', () => {
  it('exposes Call, Online, and Office channel statuses alongside post-screening stages and decisions', () => {
    assert.deepEqual(
      INTERVIEW_CHANNEL_OPTIONS.map((o) => o.value),
      ['Call', 'Online', 'Office']
    );
    assert.ok(INTERVIEW_STAGE_OPTIONS.some((s) => s.value === 'SCREENING_PASSED'));
    assert.ok(INTERVIEW_STAGE_OPTIONS.some((s) => s.value === 'TECHNICAL_INTERVIEW'));
    assert.ok(INTERVIEW_STAGE_OPTIONS.some((s) => s.value === 'HIRED'));
    assert.ok(INTERVIEW_DECISION_OPTIONS.some((d) => d.value === 'PENDING'));
    assert.ok(INTERVIEW_DECISION_OPTIONS.some((d) => d.value === 'OFFER_EXTENDED'));
  });

  it('computes applicant status distribution across Call, Online, and Office', () => {
    const empty = computeInterviewStatusDistribution([]);
    assert.deepEqual(
      empty.map((item) => ({ status: item.status, count: item.count, percentage: item.percentage })),
      [
        { status: 'Call', count: 0, percentage: 0 },
        { status: 'Online', count: 0, percentage: 0 },
        { status: 'Office', count: 0, percentage: 0 },
      ]
    );

    const dist = computeInterviewStatusDistribution([
      { currentStatus: 'Call' },
      { currentStatus: 'Online' },
      { currentStatus: 'Call' },
      { currentStatus: 'Office' },
    ]);
    assert.deepEqual(
      dist.map((item) => ({ status: item.status, count: item.count, percentage: item.percentage })),
      [
        { status: 'Call', count: 2, percentage: 50 },
        { status: 'Online', count: 1, percentage: 25 },
        { status: 'Office', count: 1, percentage: 25 },
      ]
    );
  });

  it('sanitizes interview monitor inputs, clamps negative salaries, and normalizes enums safely', () => {
    const clean = sanitizeInterviewMonitorInput({
      candidateName: '  ',
      jobId: 'job-site-01',
      jobTitle: 'X',
      area: '  New Cairo  ',
      mobileNo: '  +201001234567  ',
      currentStatus: 'InvalidChannel' as unknown as 'Call',
      stage: 'UNKNOWN_STAGE' as unknown as 'SCREENING_PASSED',
      decision: 'UNKNOWN_DECISION' as unknown as 'PENDING',
      currentSalary: -5000,
      expectedSalary: 28500.7,
      interviewDate: '2026-12-10',
      interviewTime: '14:30',
      notes: '   Ready for technical round   ',
    });

    assert.equal(clean.candidateName, 'Applicant');
    assert.equal(clean.jobTitle, 'Construction Role');
    assert.equal(clean.area, 'New Cairo');
    assert.equal(clean.mobileNo, '+201001234567');
    assert.equal(clean.currentStatus, 'Call');
    assert.equal(clean.stage, 'SCREENING_PASSED');
    assert.equal(clean.decision, 'PENDING');
    assert.equal(clean.currentSalary, 0);
    assert.equal(clean.expectedSalary, 28501);
    assert.equal(clean.interviewDate, '2026-12-10');
    assert.equal(clean.interviewTime, '14:30');
    assert.equal(clean.notes, 'Ready for technical round');
  });

  it('maps pipeline stages to post-screening interview stages and decisions accurately', () => {
    assert.deepEqual(mapPipelineStatusToMonitor('SHORTLISTED'), {
      stage: 'SCREENING_PASSED',
      decision: 'PROCEED_NEXT_ROUND',
    });
    assert.deepEqual(mapPipelineStatusToMonitor('INTERVIEW'), {
      stage: 'TECHNICAL_INTERVIEW',
      decision: 'PROCEED_NEXT_ROUND',
    });
    assert.deepEqual(mapPipelineStatusToMonitor('HIRED'), {
      stage: 'HIRED',
      decision: 'HIRED',
    });
    assert.deepEqual(mapPipelineStatusToMonitor('REJECTED'), {
      stage: 'REJECTED',
      decision: 'REJECTED',
    });
    assert.deepEqual(mapPipelineStatusToMonitor('SUBMITTED'), {
      stage: 'SCREENING_PASSED',
    });
  });

  it('builds a WEB_APP interview monitor payload automatically from a submitted job application', () => {
    const app: JobApplicationDoc = {
      id: 'app_12345',
      jobId: 'job-mep-01',
      jobTitle: 'Senior MEP Site Engineer',
      jobOwnerUid: 'emp-001',
      companyName: 'MECG Egypt',
      applicantUid: 'seeker-777',
      applicantName: 'Eng. Karim Hassan',
      applicantEmail: 'karim@example.com',
      applicantSpecialization: 'MEP & HVAC',
      coverNote: 'Available for New Administrative Capital sites.',
      expectedSalary: 42000,
      screeningAnswer: '10 years HVAC & firefighting.',
      utmSource: 'direct',
      status: 'SUBMITTED',
    };

    const payload = buildMonitorPayloadFromApplication(app, {
      area: 'New Capital',
      mobileNo: '01001122334',
    });

    assert.equal(payload.id, buildMonitorIdForApplication('app_12345'));
    assert.equal(payload.id, 'mon_app_12345');
    assert.equal(payload.sourceType, 'WEB_APP');
    assert.equal(payload.applicationId, 'app_12345');
    assert.equal(payload.applicantUid, 'seeker-777');
    assert.equal(payload.employerUid, 'emp-001');
    assert.equal(payload.candidateName, 'Eng. Karim Hassan');
    assert.equal(payload.jobTitle, 'Senior MEP Site Engineer');
    assert.equal(payload.area, 'New Capital');
    assert.equal(payload.mobileNo, '01001122334');
    assert.equal(payload.currentStatus, 'Call');
    assert.equal(payload.stage, 'SCREENING_PASSED');
    assert.equal(payload.expectedSalary, 42000);
    assert.equal(payload.currentSalary, 0);
    assert.ok(payload.notes.includes('10 years HVAC & firefighting.'));
    assert.ok(payload.notes.includes('Available for New Administrative Capital sites.'));
    assert.equal(sanitizeMonitorId('bad/id?value'), 'bad-id-value');
  });

  it('filters interview monitors by date range and job title and formats export rows/filenames', () => {
    const records: InterviewMonitorDoc[] = [
      {
        id: 'mon-1',
        employerUid: 'emp-1',
        sourceType: 'WEB_APP',
        applicationId: 'app-1',
        applicantUid: 'u-1',
        candidateName: 'Ali Adel',
        jobId: 'j-1',
        jobTitle: 'Site Civil Engineer',
        area: 'New Cairo',
        mobileNo: '01000000001',
        currentStatus: 'Office',
        stage: 'TECHNICAL_INTERVIEW',
        currentSalary: 18000,
        expectedSalary: 24000,
        interviewDate: '2026-12-05',
        interviewTime: '11:00',
        decision: 'PROCEED_NEXT_ROUND',
        notes: 'Strong concrete supervision background',
      },
      {
        id: 'mon-2',
        employerUid: 'emp-1',
        sourceType: 'MANUAL',
        applicationId: '',
        applicantUid: '',
        candidateName: 'Mona Saeed',
        jobId: 'j-2',
        jobTitle: 'Senior MEP Engineer',
        area: 'Sheikh Zayed',
        mobileNo: '01000000002',
        currentStatus: 'Online',
        stage: 'FINAL_INTERVIEW',
        currentSalary: 26000,
        expectedSalary: 32000,
        interviewDate: '2026-12-18',
        interviewTime: '15:30',
        decision: 'OFFER_EXTENDED',
        notes: 'HVAC & BIM coordination lead',
      },
    ];

    const byDateRange = filterInterviewMonitors(records, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-10',
    });
    assert.deepEqual(byDateRange.map((r) => r.id), ['mon-1']);

    const byJobTitle = filterInterviewMonitors(records, {
      jobTitleFilter: 'Senior MEP Engineer',
    });
    assert.deepEqual(byJobTitle.map((r) => r.id), ['mon-2']);

    const exportRows = buildInterviewMonitorExportRows(byJobTitle, 'en');
    assert.equal(exportRows.length, 1);
    assert.equal(exportRows[0]['Applicant Name'], 'Mona Saeed');
    assert.equal(exportRows[0]['Job Title'], 'Senior MEP Engineer');
    assert.equal(exportRows[0]['Current Status'], 'Online');
    assert.equal(exportRows[0]['Expected Salary (L.E.)'], 32000);
    assert.equal(exportRows[0]['Interview Date'], '2026-12-18');

    const fileName = buildInterviewExportFilename({
      jobTitleFilter: 'Senior MEP Engineer',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    });
    assert.equal(fileName, 'interview-monitor_senior-mep-engineer_2026-12-01_to_2026-12-31.xlsx');
  });

  it('maps single and bulk extracted Resume Bank rows into Interview Monitor payloads with duplicate filtering', () => {
    const extractedRows: ResumeBankExtractionRow[] = [
      {
        id: 'rbk_emp_cv_1',
        sourceSection: 'EMPLOYER_UPLOADS',
        sourceResumeId: 'emp_cv_1',
        sourceFileName: 'karim_planning.pdf',
        applicantName: 'Eng. Karim El-Sayed',
        dateOfBirth: '1993-04-12',
        age: '33',
        phoneNo: '+20 100 555 1234',
        addressArea: '5th Settlement',
        addressCity: 'Cairo',
        educationDegree: 'B.Sc.',
        universityName: 'Cairo University',
        major: 'Civil Engineering',
        graduationYear: '2015',
        courses: 'PMP, Primavera P6',
        skillsLanguage: 'Arabic (Native), English (Fluent)',
        skillsSoft: 'Leadership',
        skillsSoftware: 'Primavera P6, Office, ERP',
        skillsTechnical: 'Cost Control, Planning',
        totalYearsExperience: '9',
        latestJobTitle: 'Senior Planning Engineer',
        companyName: 'MECG Contracting',
        startEndMonthYear: '2021-01 - Present',
        duties: 'Master schedule',
        achievements: 'Delivered ahead of schedule',
        aiProvider: 'claude',
        aiModel: 'claude-sonnet-5-5',
        aiEffort: 'medium',
        extractedByUid: 'emp-1',
        updatedByUid: 'emp-1',
      },
      {
        id: 'rbk_skr_cv_2',
        sourceSection: 'SEEKER_RESUMES',
        sourceResumeId: 'skr_cv_2',
        sourceFileName: 'nadia_qs.pdf',
        applicantName: 'Nadia Hassan',
        dateOfBirth: '1996-09-01',
        age: '30',
        phoneNo: '01122334455',
        addressArea: 'Dokki',
        addressCity: 'Dokki',
        educationDegree: 'B.Sc.',
        universityName: 'Ain Shams University',
        major: 'Civil Engineering',
        graduationYear: '2018',
        courses: '',
        skillsLanguage: 'English (Very Good)',
        skillsSoft: '',
        skillsSoftware: 'Office, AutoCAD',
        skillsTechnical: 'Quantity Surveying',
        totalYearsExperience: '7',
        latestJobTitle: 'QS Engineer',
        companyName: 'Orascom',
        startEndMonthYear: '2022-05 - Present',
        duties: '',
        achievements: '',
        aiProvider: 'claude',
        aiModel: 'claude-sonnet-5-5',
        aiEffort: 'medium',
        extractedByUid: 'emp-1',
        updatedByUid: 'emp-1',
      },
    ];

    const jobOptions = [
      { id: 'job-plan-1', title: 'Senior Planning Engineer', location: 'New Cairo' },
      { id: 'job-qs-1', title: 'Quantity Surveyor', location: 'Giza' },
    ];

    assert.equal(formatExtractedResumeArea(extractedRows[0]), '5th Settlement, Cairo');
    assert.equal(formatExtractedResumeArea(extractedRows[1]), 'Dokki');

    const singleInput = buildInterviewInputFromExtractedResume(extractedRows[0], {
      jobOptions,
      preferExtractedJobTitle: true,
      currentStatus: 'Online',
      stage: 'PHONE_CALL',
      interviewDate: '2026-12-20',
      interviewTime: '11:00',
      decision: 'PROCEED_NEXT_ROUND',
    });

    assert.equal(singleInput.candidateName, 'Eng. Karim El-Sayed');
    assert.equal(singleInput.jobId, 'job-plan-1');
    assert.equal(singleInput.jobTitle, 'Senior Planning Engineer');
    assert.equal(singleInput.area, '5th Settlement, Cairo');
    assert.equal(singleInput.mobileNo, '+20 100 555 1234');
    assert.equal(singleInput.currentStatus, 'Online');
    assert.equal(singleInput.stage, 'PHONE_CALL');
    assert.match(singleInput.notes, /Resume Bank \(Employer Upload\): karim_planning\.pdf/);
    assert.match(singleInput.notes, /9 yrs exp/);
    assert.match(singleInput.notes, /Software: Primavera P6, Office, ERP/);

    const existingMonitors: Array<
      Pick<InterviewMonitorDoc, 'applicantUid' | 'candidateName' | 'mobileNo'>
    > = [
      {
        applicantUid: 'rbk_emp_cv_1',
        candidateName: 'Eng. Karim El-Sayed',
        mobileNo: '+201005551234',
      },
    ];

    assert.equal(isExtractedResumeAlreadyInMonitor(extractedRows[0], existingMonitors), true);
    assert.equal(isExtractedResumeAlreadyInMonitor(extractedRows[1], existingMonitors), false);

    assert.deepEqual(
      filterExtractedResumesForMonitor(extractedRows, {
        searchQuery: 'nadia',
        sourceSection: 'SEEKER_RESUMES',
        hideAlreadyAdded: true,
        existingMonitors,
      }).map((r) => r.id),
      ['rbk_skr_cv_2']
    );

    const bulkSkipped = buildBulkMonitorPayloadsFromExtractedResumes({
      employerUid: 'emp-1',
      rows: extractedRows,
      defaults: {
        jobId: 'job-qs-1',
        jobTitle: 'Quantity Surveyor',
        preferExtractedJobTitle: false,
        jobOptions,
        currentStatus: 'Call',
        stage: 'SCREENING_PASSED',
        decision: 'PENDING',
        notes: 'Batch shortlisted',
      },
      existingMonitors,
      skipDuplicates: true,
    });

    assert.deepEqual(bulkSkipped.skippedDuplicateIds, ['rbk_emp_cv_1']);
    assert.equal(bulkSkipped.payloads.length, 1);
    assert.equal(bulkSkipped.payloads[0].sourceType, 'MANUAL');
    assert.equal(bulkSkipped.payloads[0].applicantUid, 'rbk_skr_cv_2');
    assert.equal(bulkSkipped.payloads[0].jobTitle, 'Quantity Surveyor');
    assert.equal(bulkSkipped.payloads[0].jobId, 'job-qs-1');
    assert.match(bulkSkipped.payloads[0].notes, /^Batch shortlisted \| Resume Bank \(Job Seeker\)/);

    const bulkAllowDuplicate = buildBulkMonitorPayloadsFromExtractedResumes({
      employerUid: 'emp-1',
      rows: extractedRows,
      defaults: { preferExtractedJobTitle: true, jobOptions },
      existingMonitors,
      skipDuplicates: false,
    });
    assert.equal(bulkAllowDuplicate.skippedDuplicateIds.length, 0);
    assert.equal(bulkAllowDuplicate.payloads.length, 2);
  });
});
