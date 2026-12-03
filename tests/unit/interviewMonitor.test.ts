import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInterviewExportFilename,
  buildInterviewMonitorExportRows,
  buildMonitorIdForApplication,
  buildMonitorPayloadFromApplication,
  computeInterviewStatusDistribution,
  filterInterviewMonitors,
  INTERVIEW_CHANNEL_OPTIONS,
  INTERVIEW_DECISION_OPTIONS,
  INTERVIEW_STAGE_OPTIONS,
  mapPipelineStatusToMonitor,
  sanitizeInterviewMonitorInput,
  sanitizeMonitorId,
  type InterviewMonitorDoc,
} from '../../src/lib/interviewMonitorFirestore';
import type { JobApplicationDoc } from '../../src/lib/jobsFirestore';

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
});
