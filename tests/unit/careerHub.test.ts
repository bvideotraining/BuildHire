import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPLICATION_TIMELINE_STEPS,
  findMatchingJobsForAlert,
  getApplicationTimelineState,
  matchesJobAlert,
  type JobAlertComparableJob,
} from '../../src/lib/careerHub.ts';
import { renderJobAlertDigestEmail } from '../../src/lib/emailTemplates.ts';
import { dispatchJobAlertDigestEmail } from '../../server/emailNotificationService.ts';

const SAMPLE_JOBS: JobAlertComparableJob[] = [
  {
    id: 'job-01',
    title: 'Senior Civil Site Engineer',
    companyName: 'Al-Bina Civil Contracting',
    categorySlug: 'site-civil-engineering',
    siteLocation: 'New Capital',
    country: 'EG',
    employmentType: 'FULL_TIME',
    experienceLevel: 'SENIOR',
    salaryMin: 24000,
    salaryMax: 34000,
    salaryCurrency: 'L.E.',
    accommodationProvided: true,
    isUrgent: true,
    status: 'PUBLISHED',
    requiredCerts: ['pmp', 'osha-30'],
  },
  {
    id: 'job-02',
    title: 'MEP Commissioning Supervisor',
    companyName: 'Meridian MEP Systems',
    categorySlug: 'mep-trades',
    siteLocation: 'Cairo',
    country: 'EG',
    employmentType: 'CONTRACT',
    experienceLevel: 'MID',
    salaryMin: 16000,
    salaryMax: 21000,
    salaryCurrency: 'L.E.',
    accommodationProvided: false,
    isUrgent: false,
    status: 'PUBLISHED',
    requiredCerts: ['ashrae'],
  },
  {
    id: 'job-03',
    title: 'Draft Civil Role',
    companyName: 'Draft Co',
    categorySlug: 'site-civil-engineering',
    siteLocation: 'New Capital',
    country: 'EG',
    employmentType: 'FULL_TIME',
    experienceLevel: 'SENIOR',
    salaryMin: 30000,
    salaryMax: 40000,
    salaryCurrency: 'L.E.',
    accommodationProvided: true,
    isUrgent: true,
    status: 'DRAFT',
  },
  {
    id: 'job-04',
    title: 'Non-Egypt Role',
    companyName: 'Foreign Co',
    categorySlug: 'site-civil-engineering',
    siteLocation: 'Riyadh',
    country: 'SA',
    employmentType: 'FULL_TIME',
    experienceLevel: 'SENIOR',
    salaryMin: 40000,
    salaryMax: 50000,
    salaryCurrency: 'SAR',
    accommodationProvided: true,
    isUrgent: false,
    status: 'PUBLISHED',
  },
];

test('getApplicationTimelineState maps stages cleanly across all 5 steps', () => {
  assert.equal(APPLICATION_TIMELINE_STEPS.length, 5);

  const submitted = getApplicationTimelineState('SUBMITTED', 'en');
  assert.equal(submitted.currentStepIndex, 0);
  assert.equal(submitted.canWithdraw, true);
  assert.equal(submitted.isRejected, false);
  assert.equal(submitted.isHired, false);

  const shortlisted = getApplicationTimelineState('SHORTLISTED', 'en');
  assert.equal(shortlisted.currentStepIndex, 2);
  assert.equal(shortlisted.canWithdraw, false);
  assert.equal(shortlisted.tone, 'urgent');

  const interview = getApplicationTimelineState('INTERVIEW', 'ar');
  assert.equal(interview.currentStepIndex, 3);
  assert.equal(interview.tone, 'featured');
  assert.ok(interview.stageSummary.includes('المقابلة'));

  const hired = getApplicationTimelineState('HIRED', 'en');
  assert.equal(hired.currentStepIndex, 4);
  assert.equal(hired.isHired, true);
  assert.equal(hired.isRejected, false);
  assert.equal(hired.tone, 'verified');

  const rejected = getApplicationTimelineState('REJECTED', 'en');
  assert.equal(rejected.currentStepIndex, 4);
  assert.equal(rejected.isRejected, true);
  assert.equal(rejected.isHired, false);
  assert.equal(rejected.tone, 'danger');
});

test('matchesJobAlert filters by specialization, Egypt city, minimum salary, keyword, and PUBLISHED/EG rules', () => {
  assert.equal(
    matchesJobAlert(SAMPLE_JOBS[0], {
      categorySlug: 'site-civil-engineering',
      city: 'new capital',
      minSalary: 30000,
      keyword: 'osha-30',
      accommodationOnly: true,
    }),
    true
  );

  // Fails salary threshold
  assert.equal(
    matchesJobAlert(SAMPLE_JOBS[1], {
      categorySlug: 'mep-trades',
      city: 'Cairo',
      minSalary: 25000,
    }),
    false
  );

  // Draft & non-Egypt jobs never match
  assert.equal(matchesJobAlert(SAMPLE_JOBS[2], { categorySlug: 'ALL' }), false);
  assert.equal(matchesJobAlert(SAMPLE_JOBS[3], { categorySlug: 'ALL' }), false);

  const allPublishedEgypt = findMatchingJobsForAlert(SAMPLE_JOBS, {
    categorySlug: 'ALL',
    city: 'ALL',
    minSalary: 15000,
  });
  assert.equal(allPublishedEgypt.length, 2);
  // Urgent job sorts first
  assert.equal(allPublishedEgypt[0].id, 'job-01');

  // Undisclosed monthly package job does not match a minSalary alert
  assert.equal(
    matchesJobAlert(
      { ...SAMPLE_JOBS[0], includeMonthlyPackage: false },
      { categorySlug: 'ALL', minSalary: 15000 }
    ),
    false
  );
  assert.equal(
    matchesJobAlert(
      { ...SAMPLE_JOBS[0], includeMonthlyPackage: false },
      { categorySlug: 'ALL', minSalary: 0 }
    ),
    true
  );
});

test('renderJobAlertDigestEmail & dispatchJobAlertDigestEmail render XSS-safe bilingual digests and store outbox preview', async () => {
  const rendered = renderJobAlertDigestEmail(
    {
      locale: 'en',
      candidateName: 'Karim <script>alert(1)</script>',
      alertName: 'New Capital Civil >= 24k',
      categoryLabel: 'Site & Civil Engineering',
      cityLabel: 'New Capital',
      minSalary: 24000,
      jobs: [
        {
          id: 'job-01',
          title: 'Senior Civil Site Engineer',
          companyName: 'Al-Bina Civil Contracting',
          siteLocation: 'New Capital',
          salaryMin: 24000,
          salaryMax: 34000,
          salaryCurrency: 'L.E.',
        },
        {
          id: 'job-02',
          title: 'Confidential Director',
          companyName: 'Meridian MEP Systems',
          siteLocation: 'Cairo',
          salaryMin: 55000,
          salaryMax: 75000,
          salaryCurrency: 'L.E.',
          includeMonthlyPackage: false,
        },
      ],
    },
    'https://buildhire.app'
  );

  assert.equal(rendered.htmlBody.includes('55,000'), false);
  assert.ok(rendered.htmlBody.includes('Competitive / Undisclosed Package'));

  assert.equal(rendered.htmlBody.includes('<script>'), false);
  assert.ok(rendered.htmlBody.includes('&lt;script&gt;'));
  assert.ok(rendered.htmlBody.includes('https://buildhire.app/#career-hub'));
  assert.ok(rendered.subject.includes('New Capital Civil'));

  const dispatched = await dispatchJobAlertDigestEmail(
    {
      userUid: 'user-career-1',
      candidateName: 'Karim Nabil',
      recipientEmail: 'karim@example.com',
      alertName: 'New Capital Civil >= 24k',
      categoryLabel: 'Site & Civil Engineering',
      cityLabel: 'New Capital',
      minSalary: 24000,
      locale: 'ar',
      jobs: [
        {
          id: 'job-01',
          title: 'مهندس موقع مدني',
          companyName: 'شركة البناء',
          siteLocation: 'العاصمة الإدارية',
          salaryMin: 24000,
          salaryMax: 34000,
          salaryCurrency: 'L.E.',
        },
      ],
    },
    { env: {} }
  );

  assert.equal(dispatched.deliveryStatus, 'OUTBOX_SIMULATED');
  assert.equal(dispatched.provider, 'OUTBOX_SANDBOX');
  assert.ok(dispatched.htmlBody.includes('dir="rtl"'));
  assert.ok(dispatched.subject.includes('تنبيه وظائف'));
});
