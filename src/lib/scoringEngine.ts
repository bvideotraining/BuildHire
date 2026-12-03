export type FitRecommendation = 'STRONG_FIT' | 'GOOD_FIT' | 'PARTIAL_FIT' | 'LOW_FIT';

export type CefrGrade = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface AtsFormattingCheck {
  check: string;
  passed: boolean;
  advice: string;
}

export interface AtsAnalysisResult {
  atsScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  formattingChecks: AtsFormattingCheck[];
  improvements: string[];
}

export interface CvScreeningResult {
  matchScore: number;
  matchedSkills: string[];
  missingCertsOrSkills: string[];
  recommendation: FitRecommendation;
  rationale: string;
}

const VALID_RECOMMENDATIONS: FitRecommendation[] = [
  'STRONG_FIT',
  'GOOD_FIT',
  'PARTIAL_FIT',
  'LOW_FIT',
];

export function clampScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function deriveFitRecommendation(matchScore: number): FitRecommendation {
  const safe = clampScore(matchScore);
  if (safe >= 80) return 'STRONG_FIT';
  if (safe >= 65) return 'GOOD_FIT';
  if (safe >= 45) return 'PARTIAL_FIT';
  return 'LOW_FIT';
}

export function normalizeAtsResult(raw: Partial<AtsAnalysisResult> | Record<string, unknown>): AtsAnalysisResult {
  return {
    atsScore: clampScore(raw.atsScore),
    matchedKeywords: Array.isArray(raw.matchedKeywords)
      ? raw.matchedKeywords.map((k) => String(k).trim()).filter(Boolean)
      : [],
    missingKeywords: Array.isArray(raw.missingKeywords)
      ? raw.missingKeywords.map((k) => String(k).trim()).filter(Boolean)
      : [],
    formattingChecks: Array.isArray(raw.formattingChecks)
      ? raw.formattingChecks.map((c) => {
          const item = (c ?? {}) as Partial<AtsFormattingCheck>;
          return {
            check: String(item.check ?? 'Formatting Check'),
            passed: Boolean(item.passed),
            advice: String(item.advice ?? ''),
          };
        })
      : [],
    improvements: Array.isArray(raw.improvements)
      ? raw.improvements.map((i) => String(i).trim()).filter(Boolean)
      : [],
  };
}

export function normalizeCvScreeningResult(
  raw: Partial<CvScreeningResult> | Record<string, unknown>
): CvScreeningResult {
  const matchScore = clampScore(raw.matchScore);
  const rawRec = raw.recommendation as FitRecommendation;
  const recommendation = VALID_RECOMMENDATIONS.includes(rawRec)
    ? rawRec
    : deriveFitRecommendation(matchScore);

  return {
    matchScore,
    matchedSkills: Array.isArray(raw.matchedSkills)
      ? raw.matchedSkills.map((k) => String(k).trim()).filter(Boolean)
      : [],
    missingCertsOrSkills: Array.isArray(raw.missingCertsOrSkills)
      ? raw.missingCertsOrSkills.map((k) => String(k).trim()).filter(Boolean)
      : [],
    recommendation,
    rationale: typeof raw.rationale === 'string' ? raw.rationale.trim() : '',
  };
}

export function computeCefrGrade(scorePercent: number): CefrGrade {
  const safe = clampScore(scorePercent);
  if (safe >= 92) return 'C2';
  if (safe >= 82) return 'C1';
  if (safe >= 70) return 'B2';
  if (safe >= 55) return 'B1';
  if (safe >= 40) return 'A2';
  return 'A1';
}

export function computeProfileCompleteness(params: {
  displayName: string;
  headline: string;
  city: string;
  yearsExperience: number;
  skillsText: string;
  certificationsText: string;
}): number {
  let score = 15;
  if (params.displayName.trim().length >= 2) score += 15;
  if (params.headline.trim().length >= 5) score += 20;
  if (params.city.trim().length >= 2) score += 15;
  if (params.yearsExperience > 0) score += 10;
  if (params.skillsText.trim().length >= 3) score += 15;
  if (params.certificationsText.trim().length >= 3) score += 10;
  return Math.min(100, score);
}

export const PROFILE_UPDATED_EVENT = 'buildhire:profile-updated';

export type ProfileCompletionKey = 'resume' | 'skills' | 'education';

export interface ProfileCompletionBreakdown {
  percent: number;
  completedCount: number;
  totalCount: number;
  hasResume: boolean;
  hasSkills: boolean;
  hasEducation: boolean;
  missingKeys: ProfileCompletionKey[];
}

export function computeDashboardProfileCompletion(params: {
  resumes: Array<{
    skillsText?: string | null;
    educationText?: string | null;
  }>;
  seekerSkillsText?: string | null;
}): ProfileCompletionBreakdown {
  const resumes = Array.isArray(params.resumes) ? params.resumes : [];
  const hasResume = resumes.length > 0;

  const profileSkillsReady =
    typeof params.seekerSkillsText === 'string' && params.seekerSkillsText.trim().length >= 2;
  const resumeSkillsReady = resumes.some(
    (item) => typeof item.skillsText === 'string' && item.skillsText.trim().length >= 2
  );
  const hasSkills = profileSkillsReady || resumeSkillsReady;

  const hasEducation = resumes.some(
    (item) => typeof item.educationText === 'string' && item.educationText.trim().length >= 2
  );

  const missingKeys: ProfileCompletionKey[] = [];
  if (!hasResume) missingKeys.push('resume');
  if (!hasSkills) missingKeys.push('skills');
  if (!hasEducation) missingKeys.push('education');

  const totalCount = 3;
  const completedCount = totalCount - missingKeys.length;
  const percent = Math.round((completedCount / totalCount) * 100);

  return {
    percent,
    completedCount,
    totalCount,
    hasResume,
    hasSkills,
    hasEducation,
    missingKeys,
  };
}

export const DEFAULT_ASSESSMENT_QUESTIONS = 5;
export const DEFAULT_ASSESSMENT_MINUTES = 5;
export const MIN_ASSESSMENT_QUESTIONS = 1;
export const MAX_ASSESSMENT_QUESTIONS = 50;
export const MIN_ASSESSMENT_MINUTES = 1;
export const MAX_ASSESSMENT_MINUTES = 120;

export function clampAssessmentQuestionCount(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_ASSESSMENT_QUESTIONS;
  return Math.max(
    MIN_ASSESSMENT_QUESTIONS,
    Math.min(MAX_ASSESSMENT_QUESTIONS, Math.round(num))
  );
}

export function clampAssessmentDurationMinutes(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_ASSESSMENT_MINUTES;
  return Math.max(
    MIN_ASSESSMENT_MINUTES,
    Math.min(MAX_ASSESSMENT_MINUTES, Math.round(num))
  );
}

export function resolveEffectiveSessionConfig(params: {
  configuredQuestions: unknown;
  configuredMinutes: unknown;
  activeBankCount: number;
}): {
  questionLimit: number;
  drawnQuestions: number;
  durationMinutes: number;
  durationSeconds: number;
  hasBankShortfall: boolean;
} {
  const questionLimit = clampAssessmentQuestionCount(params.configuredQuestions);
  const durationMinutes = clampAssessmentDurationMinutes(params.configuredMinutes);
  const safeBank = Math.max(0, Math.floor(Number(params.activeBankCount) || 0));
  const drawnQuestions = Math.min(questionLimit, safeBank);
  return {
    questionLimit,
    drawnQuestions,
    durationMinutes,
    durationSeconds: durationMinutes * 60,
    hasBankShortfall: safeBank > 0 && questionLimit > safeBank,
  };
}


