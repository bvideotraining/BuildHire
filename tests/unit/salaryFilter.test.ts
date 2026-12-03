import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCategorySalaryTrends,
  DEFAULT_SALARY_CEILING,
  deriveSalaryCeiling,
  detectActiveSalaryBracket,
  formatSalaryFilterSummary,
  matchesSalaryRange,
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
