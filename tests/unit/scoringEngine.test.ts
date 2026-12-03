import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampAssessmentDurationMinutes,
  clampAssessmentQuestionCount,
  clampScore,
  computeCefrGrade,
  computeDashboardProfileCompletion,
  computeProfileCompleteness,
  deriveFitRecommendation,
  normalizeAtsResult,
  normalizeCvScreeningResult,
  resolveEffectiveSessionConfig,
} from '../../src/lib/scoringEngine.ts';

test('clampScore bounds values safely to 0..100 integers', () => {
  assert.equal(clampScore(87.6), 88);
  assert.equal(clampScore(-15), 0);
  assert.equal(clampScore(142), 100);
  assert.equal(clampScore(Number.NaN), 0);
  assert.equal(clampScore('74'), 74);
});

test('normalizeAtsResult cleans keywords, formatting checks, and clamps score', () => {
  const result = normalizeAtsResult({
    atsScore: 108,
    matchedKeywords: [' Primavera P6 ', '', 'OSHA 30'],
    missingKeywords: ['  CPM Scheduling ', '   '],
    formattingChecks: [
      { check: 'Reverse Chronological', passed: true, advice: 'Clear timeline' },
    ],
    improvements: ['Quantify concrete pour volume in m3'],
  });

  assert.equal(result.atsScore, 100);
  assert.deepEqual(result.matchedKeywords, ['Primavera P6', 'OSHA 30']);
  assert.deepEqual(result.missingKeywords, ['CPM Scheduling']);
  assert.equal(result.formattingChecks.length, 1);
  assert.equal(result.formattingChecks[0]?.passed, true);
  assert.deepEqual(result.improvements, ['Quantify concrete pour volume in m3']);
});

test('normalizeCvScreeningResult preserves valid enum and derives fallback tier from score', () => {
  const explicit = normalizeCvScreeningResult({
    matchScore: 91,
    matchedSkills: ['Revit BIM', 'Navisworks'],
    missingCertsOrSkills: [],
    recommendation: 'STRONG_FIT',
    rationale: 'Meets all BIM coordination requirements.',
  });
  assert.equal(explicit.recommendation, 'STRONG_FIT');
  assert.equal(explicit.matchScore, 91);

  const fallback = normalizeCvScreeningResult({
    matchScore: 72,
    matchedSkills: ['AutoCAD'],
    missingCertsOrSkills: ['OSHA 30'],
    recommendation: 'UNKNOWN_ENUM' as never,
    rationale: 'Solid drafting background; needs safety card.',
  });
  assert.equal(fallback.recommendation, 'GOOD_FIT');

  assert.equal(deriveFitRecommendation(85), 'STRONG_FIT');
  assert.equal(deriveFitRecommendation(65), 'GOOD_FIT');
  assert.equal(deriveFitRecommendation(50), 'PARTIAL_FIT');
  assert.equal(deriveFitRecommendation(20), 'LOW_FIT');
});

test('computeCefrGrade maps numeric scores across A1..C2 thresholds', () => {
  assert.equal(computeCefrGrade(25), 'A1');
  assert.equal(computeCefrGrade(40), 'A2');
  assert.equal(computeCefrGrade(55), 'B1');
  assert.equal(computeCefrGrade(70), 'B2');
  assert.equal(computeCefrGrade(82), 'C1');
  assert.equal(computeCefrGrade(95), 'C2');
});

test('computeProfileCompleteness computes deterministic weighted score', () => {
  const minimal = computeProfileCompleteness({
    displayName: '',
    headline: '',
    city: '',
    yearsExperience: 0,
    skillsText: '',
    certificationsText: '',
  });
  assert.equal(minimal, 15);

  const full = computeProfileCompleteness({
    displayName: 'Tariq Mansour',
    headline: 'Senior Civil & Structural Site Engineer',
    city: 'Riyadh',
    yearsExperience: 9,
    skillsText: 'Primavera P6, AutoCAD, Concrete QA',
    certificationsText: 'PMP, OSHA 30',
  });
  assert.equal(full, 100);
});

test('computeDashboardProfileCompletion tracks resume, skills, and education', () => {
  const empty = computeDashboardProfileCompletion({
    resumes: [],
    seekerSkillsText: '',
  });
  assert.equal(empty.percent, 0);
  assert.equal(empty.completedCount, 0);
  assert.deepEqual(empty.missingKeys, ['resume', 'skills', 'education']);

  const skillsOnly = computeDashboardProfileCompletion({
    resumes: [],
    seekerSkillsText: 'AutoCAD, Primavera P6',
  });
  assert.equal(skillsOnly.percent, 33);
  assert.equal(skillsOnly.hasResume, false);
  assert.equal(skillsOnly.hasSkills, true);
  assert.equal(skillsOnly.hasEducation, false);
  assert.deepEqual(skillsOnly.missingKeys, ['resume', 'education']);

  const resumeAndEducation = computeDashboardProfileCompletion({
    resumes: [{ skillsText: 'BIM Coordination', educationText: 'B.Sc. Civil Engineering · Cairo University · 2018' }],
    seekerSkillsText: '',
  });
  assert.equal(resumeAndEducation.percent, 100);
  assert.equal(resumeAndEducation.completedCount, 3);
  assert.deepEqual(resumeAndEducation.missingKeys, []);
});

test('assessment setup helpers clamp question limits and session duration safely', () => {
  assert.equal(clampAssessmentQuestionCount(0), 1);
  assert.equal(clampAssessmentQuestionCount(75), 50);
  assert.equal(clampAssessmentQuestionCount(Number.NaN), 5);
  assert.equal(clampAssessmentQuestionCount(12.4), 12);

  assert.equal(clampAssessmentDurationMinutes(0), 1);
  assert.equal(clampAssessmentDurationMinutes(300), 120);
  assert.equal(clampAssessmentDurationMinutes('20'), 20);

  const session = resolveEffectiveSessionConfig({
    configuredQuestions: 10,
    configuredMinutes: 15,
    activeBankCount: 6,
  });
  assert.equal(session.questionLimit, 10);
  assert.equal(session.drawnQuestions, 6);
  assert.equal(session.durationMinutes, 15);
  assert.equal(session.durationSeconds, 900);
  assert.equal(session.hasBankShortfall, true);
});


