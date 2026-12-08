import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildInterviewSalarySummaryBuckets,
  computeCategorySalaryTrends,
  computeInterviewSalaryTrendsFromBuckets,
  computeInterviewSalaryTrendsFromMonitors,
  DEFAULT_SALARY_CEILING,
  deriveSalaryCeiling,
  detectActiveSalaryBracket,
  formatSalaryFilterSummary,
  matchesSalaryRange,
  resolveCategorySlugForMonitor,
  resolveExperienceLevelForMonitor,
  resolveStageGroupForMonitor,
} from '../../src/lib/salaryFilter.ts';
import { SEED_CATEGORIES, SEED_JOBS } from '../../src/db/seedData.ts';

test('deriveSalaryCeiling rounds max job salary up to nearest 5000 with 60000 floor', () => {
  assert.equal(deriveSalaryCeiling([]), DEFAULT_SALARY_CEILING);
  assert.equal(
    deriveSalaryCeiling([{ salaryMin: 15000, salaryMax: 25000 }]),
    DEFAULT_SALARY_CEILING
  );
  assert.equal(
    deriveSalaryCeiling([{ salaryMin: 55000, salaryMax: 72000 }]),
    75000
  );
});

test('matchesSalaryRange checks overlap between job pay band and expected salary bounds', () => {
  const midJob = { salaryMin: 18000, salaryMax: 24000 };
  const seniorJob = { salaryMin: 36000, salaryMax: 52000 };

  assert.equal(matchesSalaryRange(midJob, 0, null, 60000), true);
  assert.equal(matchesSalaryRange(midJob, 0, 12000, 60000), false);
  assert.equal(matchesSalaryRange(midJob, 12000, 25000, 60000), true);
  assert.equal(matchesSalaryRange(midJob, 25000, 40000, 60000), false);

  assert.equal(matchesSalaryRange(seniorJob, 25000, 40000, 60000), true);
  assert.equal(matchesSalaryRange(seniorJob, 40000, null, 60000), true);
  assert.equal(matchesSalaryRange(seniorJob, 55000, null, 60000), false);

  const hiddenPackageJob = {
    salaryMin: 20000,
    salaryMax: 95000,
    includeMonthlyPackage: false,
  };
  assert.equal(matchesSalaryRange(hiddenPackageJob, 0, null, 60000), true);
  assert.equal(matchesSalaryRange(hiddenPackageJob, 12000, 25000, 60000), false);
  assert.equal(deriveSalaryCeiling([hiddenPackageJob]), DEFAULT_SALARY_CEILING);
});

test('detectActiveSalaryBracket identifies preset brackets or custom ranges', () => {
  assert.equal(detectActiveSalaryBracket(0, null, 60000), 'ALL');
  assert.equal(detectActiveSalaryBracket(0, 60000, 60000), 'ALL');
  assert.equal(detectActiveSalaryBracket(0, 12000, 60000), 'UNDER_12000');
  assert.equal(detectActiveSalaryBracket(12000, 25000, 60000), '12000_25000');
  assert.equal(detectActiveSalaryBracket(25000, 40000, 60000), '25000_40000');
  assert.equal(detectActiveSalaryBracket(40000, null, 60000), '40000_PLUS');
  assert.equal(detectActiveSalaryBracket(18000, 34000, 60000), 'CUSTOM');
});

test('formatSalaryFilterSummary formats open, capped, bounded, and floor ranges in L.E.', () => {
  assert.equal(formatSalaryFilterSummary(0, null, 60000, 'en'), 'Any salary range');
  assert.equal(formatSalaryFilterSummary(0, 12000, 60000, 'en'), 'Up to 12,000 L.E. / mo');
  assert.equal(
    formatSalaryFilterSummary(12000, 25000, 60000, 'en'),
    '12,000 – 25,000 L.E. / mo'
  );
  assert.equal(formatSalaryFilterSummary(40000, null, 60000, 'en'), '40,000+ L.E. / mo');
});

test('computeCategorySalaryTrends aggregates average min/max ranges per category and sorts by midpoint', () => {
  const sampleJobs = [
    {
      categorySlug: 'site-civil-engineering',
      status: 'PUBLISHED',
      country: 'EG',
      experienceLevel: 'SENIOR',
      salaryMin: 30000,
      salaryMax: 50000,
      salaryCurrency: 'L.E.',
    },
    {
      categorySlug: 'site-civil-engineering',
      status: 'PUBLISHED',
      country: 'EG',
      experienceLevel: 'MID',
      salaryMin: 20000,
      salaryMax: 30000,
      salaryCurrency: 'L.E.',
    },
    {
      categorySlug: 'office-boy-support',
      status: 'PUBLISHED',
      country: 'EG',
      experienceLevel: 'ENTRY',
      salaryMin: 6000,
      salaryMax: 8000,
      salaryCurrency: 'L.E.',
    },
    {
      categorySlug: 'office-boy-support',
      status: 'DRAFT',
      country: 'EG',
      experienceLevel: 'ENTRY',
      salaryMin: 90000,
      salaryMax: 95000,
      salaryCurrency: 'L.E.',
    },
  ];

  const allTrends = computeCategorySalaryTrends(sampleJobs, SEED_CATEGORIES);
  assert.equal(allTrends.length, 2);
  assert.equal(allTrends[0].categorySlug, 'site-civil-engineering');
  assert.equal(allTrends[0].jobCount, 2);
  assert.equal(allTrends[0].avgSalaryMin, 25000);
  assert.equal(allTrends[0].avgSalaryMax, 40000);
  assert.equal(allTrends[0].avgMidpoint, 32500);
  assert.equal(allTrends[1].categorySlug, 'office-boy-support');
  assert.equal(allTrends[1].jobCount, 1);

  const seniorOnly = computeCategorySalaryTrends(sampleJobs, SEED_CATEGORIES, {
    experienceLevel: 'SENIOR',
  });
  assert.equal(seniorOnly.length, 1);
  assert.equal(seniorOnly[0].avgSalaryMin, 30000);
  assert.equal(seniorOnly[0].avgSalaryMax, 50000);

  const seedTrends = computeCategorySalaryTrends(SEED_JOBS, SEED_CATEGORIES);
  assert.ok(seedTrends.length >= 8);
  assert.ok(seedTrends[0].avgMidpoint >= seedTrends[seedTrends.length - 1].avgMidpoint);
});

test('computeInterviewSalaryTrendsFromMonitors aggregates Current & Expected salaries by job category', () => {
  const sampleMonitors = [
    // Linked by jobId -> job-01 (site-civil-engineering, SENIOR)
    {
      jobId: 'job-01',
      jobTitle: 'Senior Site Civil Engineer',
      currentSalary: 28000,
      expectedSalary: 38000,
      stage: 'HIRED',
      decision: 'HIRED',
    },
    // Manual entry without jobId -> resolved via title keyword -> site-civil-engineering
    {
      jobId: '',
      jobTitle: 'Senior Structural Engineer',
      currentSalary: 24000,
      expectedSalary: 34000,
      stage: 'TECHNICAL_INTERVIEW',
      decision: 'PROCEED_NEXT_ROUND',
    },
    // Web app applicant with expectedSalary only (currentSalary = 0) -> bim-planning-qs
    {
      jobId: '',
      jobTitle: 'BIM Shop Drawing Engineer',
      currentSalary: 0,
      expectedSalary: 22000,
      stage: 'PHONE_CALL',
      decision: 'PENDING',
    },
    {
      jobId: '',
      jobTitle: 'Primavera P6 Planner',
      currentSalary: 0,
      expectedSalary: 30000,
      stage: 'OFFER_NEGOTIATION',
      decision: 'OFFER_EXTENDED',
    },
    // Candidate with zero salary values should be ignored so averages stay accurate
    {
      jobId: 'job-04',
      jobTitle: 'Site HSE Safety Officer',
      currentSalary: 0,
      expectedSalary: 0,
      stage: 'SCREENING_PASSED',
      decision: 'PENDING',
    },
  ];

  assert.equal(
    resolveCategorySlugForMonitor(sampleMonitors[2], SEED_JOBS, SEED_CATEGORIES),
    'bim-planning-qs'
  );
  assert.equal(resolveExperienceLevelForMonitor(sampleMonitors[1], SEED_JOBS), 'SENIOR');
  assert.equal(resolveStageGroupForMonitor(sampleMonitors[0]), 'OFFER_HIRED');
  assert.equal(resolveStageGroupForMonitor(sampleMonitors[2]), 'ACTIVE');

  const trends = computeInterviewSalaryTrendsFromMonitors(
    sampleMonitors,
    SEED_JOBS,
    SEED_CATEGORIES
  );

  assert.equal(trends.length, 2);
  assert.equal(trends[0].categorySlug, 'site-civil-engineering');
  assert.equal(trends[0].candidateCount, 2);
  assert.equal(trends[0].avgCurrentSalary, 26000);
  assert.equal(trends[0].avgExpectedSalary, 36000);
  assert.equal(trends[0].avgSalaryMin, 26000);
  assert.equal(trends[0].avgSalaryMax, 36000);
  assert.equal(trends[0].avgMidpoint, 31000);

  // BIM category only has expected salaries [22000, 30000] -> min 22000, max 30000, midpoint 26000
  assert.equal(trends[1].categorySlug, 'bim-planning-qs');
  assert.equal(trends[1].candidateCount, 2);
  assert.equal(trends[1].avgCurrentSalary, 0);
  assert.equal(trends[1].avgExpectedSalary, 26000);
  assert.equal(trends[1].avgSalaryMin, 22000);
  assert.equal(trends[1].avgSalaryMax, 30000);
  assert.equal(trends[1].avgMidpoint, 26000);

  // Buckets round-trip + stageGroup filter
  const buckets = buildInterviewSalarySummaryBuckets(
    sampleMonitors,
    SEED_JOBS,
    SEED_CATEGORIES
  );
  const offersOnly = computeInterviewSalaryTrendsFromBuckets(buckets, SEED_CATEGORIES, {
    stageGroup: 'OFFER_HIRED',
  });
  assert.equal(offersOnly.length, 2);
  assert.equal(offersOnly[0].categorySlug, 'site-civil-engineering');
  assert.equal(offersOnly[0].candidateCount, 1);
  assert.equal(offersOnly[0].avgSalaryMin, 28000);
  assert.equal(offersOnly[0].avgSalaryMax, 38000);
});

