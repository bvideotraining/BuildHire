import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDetailedProfileCompleteness,
  createEmptyExperienceEntry,
  formatStructuredExperienceText,
  mergeSkillsSummaryText,
  parseExperienceTextToEntries,
  sanitizeExperienceEntries,
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
} from '../../src/lib/resumeProfileBuilder.ts';

test('sanitizeLinkedinProfileUrl accepts valid URLs, prepends https for domains, and blocks unsafe schemes', () => {
  assert.equal(
    sanitizeLinkedinProfileUrl('https://www.linkedin.com/in/tariq-hse'),
    'https://www.linkedin.com/in/tariq-hse'
  );
  assert.equal(
    sanitizeLinkedinProfileUrl('linkedin.com/in/kareem-civil'),
    'https://linkedin.com/in/kareem-civil'
  );
  assert.equal(sanitizeLinkedinProfileUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeLinkedinProfileUrl('not a valid url <script>'), '');
  assert.equal(sanitizeLinkedinProfileUrl(''), '');
});

test('sanitizeProfileImageUrl accepts https URLs and valid base64 data URIs while rejecting unsafe inputs', () => {
  assert.equal(
    sanitizeProfileImageUrl('https://cdn.example.com/avatar.jpg'),
    'https://cdn.example.com/avatar.jpg'
  );
  const validDataUri = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  assert.equal(sanitizeProfileImageUrl(validDataUri), validDataUri);
  assert.equal(sanitizeProfileImageUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(sanitizeProfileImageUrl('javascript:alert(1)'), '');
});

test('sanitizeExperienceEntries, formatStructuredExperienceText, and parseExperienceTextToEntries round-trip structured roles', () => {
  const empty = createEmptyExperienceEntry();
  const cleaned = sanitizeExperienceEntries([
    empty,
    {
      jobTitle: '  Senior Civil Engineer  ',
      company: '  Apex Builders ',
      startDate: 'Jan 2021',
      endDate: 'Present',
      responsibilities: 'Led site concrete pours and QA/QC checks',
      achievements: 'Zero LTI over 1.2M hours',
    },
  ]);

  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].jobTitle, 'Senior Civil Engineer');
  assert.equal(cleaned[0].company, 'Apex Builders');

  const formatted = formatStructuredExperienceText(cleaned);
  assert.ok(formatted.includes('Senior Civil Engineer · Apex Builders · Jan 2021 - Present'));
  assert.ok(formatted.includes('Responsibilities: Led site concrete pours and QA/QC checks'));
  assert.ok(formatted.includes('Achievements: Zero LTI over 1.2M hours'));

  const reparsed = parseExperienceTextToEntries(formatted);
  assert.equal(reparsed.length, 1);
  assert.equal(reparsed[0].jobTitle, 'Senior Civil Engineer');
  assert.equal(reparsed[0].company, 'Apex Builders');
  assert.equal(reparsed[0].startDate, 'Jan 2021');
  assert.equal(reparsed[0].endDate, 'Present');
  assert.equal(reparsed[0].responsibilities, 'Led site concrete pours and QA/QC checks');
  assert.equal(reparsed[0].achievements, 'Zero LTI over 1.2M hours');
});

test('mergeSkillsSummaryText deduplicates across core competencies and categorized skills within 600 chars', () => {
  const merged = mergeSkillsSummaryText({
    coreCompetenciesText: 'Risk Assessment, Permit to Work',
    technicalSkillsText: 'AutoCAD, Primavera P6, risk assessment',
    computerSkillsText: 'MS Excel, PowerBI',
    softSkillsText: 'Leadership, Stakeholder Alignment',
    skillsText: 'MS Excel, QA/QC',
  });
  assert.equal(
    merged,
    'Risk Assessment, Permit to Work, AutoCAD, Primavera P6, MS Excel, PowerBI, Leadership, Stakeholder Alignment, QA/QC'
  );
});

test('computeDetailedProfileCompleteness scores empty vs complete profiles accurately', () => {
  assert.equal(computeDetailedProfileCompleteness({}), 0);

  const fullScore = computeDetailedProfileCompleteness({
    fullName: 'Tariq El-Mansoury',
    jobTitle: 'Senior HSE Officer',
    headline: 'NEBOSH & OSHA Certified',
    city: 'New Cairo',
    summary: 'Over 6 years of safety leadership across mega infrastructure projects in MENA.',
    coreCompetenciesText: 'HSE Audits, Risk Assessment',
    experienceEntries: [
      {
        jobTitle: 'Site HSE Officer',
        company: 'Apex',
        startDate: '2021',
        endDate: 'Present',
        responsibilities: 'Audits',
        achievements: 'Zero LTI',
      },
    ],
    educationText: 'B.Sc. Safety Engineering',
    certificationsText: 'NEBOSH IGC',
    languagesText: 'Arabic, English',
    technicalSkillsText: 'ISO 45001',
    computerSkillsText: 'Excel',
    softSkillsText: 'Leadership',
  });
  assert.equal(fullScore, 100);
});
