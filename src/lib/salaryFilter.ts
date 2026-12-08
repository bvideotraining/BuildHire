import type { Lang } from '../data/productPlan';

export const SALARY_SLIDER_STEP = 1000;
export const DEFAULT_SALARY_CEILING = 60000;

export type SalaryBracketId =
  | 'ALL'
  | 'UNDER_12000'
  | '12000_25000'
  | '25000_40000'
  | '40000_PLUS'
  | 'CUSTOM';

export interface SalaryBracketOption {
  id: Exclude<SalaryBracketId, 'CUSTOM'>;
  min: number;
  max: number | null;
  label: { en: string; ar: string };
  rangeLabel: { en: string; ar: string };
}

export const SALARY_BRACKETS: SalaryBracketOption[] = [
  {
    id: 'ALL',
    min: 0,
    max: null,
    label: { en: 'Any Compensation', ar: 'جميع الرواتب' },
    rangeLabel: { en: 'All brackets', ar: 'كل الفئات' },
  },
  {
    id: 'UNDER_12000',
    min: 0,
    max: 12000,
    label: { en: 'Entry & Office Support', ar: 'مبتدئ ودعم إداري' },
    rangeLabel: { en: 'Up to 12,000 L.E. / mo', ar: 'حتى 12,000 L.E. شهرياً' },
  },
  {
    id: '12000_25000',
    min: 12000,
    max: 25000,
    label: { en: 'Trades & Mid-Level', ar: 'فنيون ومتوسط الخبرة' },
    rangeLabel: { en: '12,000 – 25,000 L.E. / mo', ar: '12,000 – 25,000 L.E. شهرياً' },
  },
  {
    id: '25000_40000',
    min: 25000,
    max: 40000,
    label: { en: 'Senior Engineering & HSE', ar: 'مهندسون ومشرفو سلامة' },
    rangeLabel: { en: '25,000 – 40,000 L.E. / mo', ar: '25,000 – 40,000 L.E. شهرياً' },
  },
  {
    id: '40000_PLUS',
    min: 40000,
    max: null,
    label: { en: 'Lead & Management', ar: 'قيادي وإدارة مشاريع' },
    rangeLabel: { en: '40,000+ L.E. / mo', ar: '40,000+ L.E. شهرياً' },
  },
];

export interface SalaryComparableJob {
  status?: string;
  salaryMin: number;
  salaryMax: number;
  includeMonthlyPackage?: boolean;
}

export function deriveSalaryCeiling(jobs: SalaryComparableJob[]): number {
  const maxFound = jobs.reduce((acc, job) => {
    if (job.includeMonthlyPackage === false) return acc;
    const candidate = Number(job.salaryMax) || 0;
    return candidate > acc ? candidate : acc;
  }, 0);
  const rounded = Math.ceil(maxFound / 5000) * 5000;
  return Math.max(DEFAULT_SALARY_CEILING, rounded);
}

export function matchesSalaryRange(
  job: SalaryComparableJob,
  minBound: number,
  maxBound: number | null,
  ceiling: number
): boolean {
  const safeMin = Math.max(0, minBound);
  const hasUpperCap = maxBound !== null && maxBound < ceiling;

  if (safeMin <= 0 && !hasUpperCap) {
    return true;
  }

  if (job.includeMonthlyPackage === false) {
    return false;
  }

  if (job.salaryMax < safeMin) {
    return false;
  }

  if (hasUpperCap && maxBound !== null && job.salaryMin > maxBound) {
    return false;
  }

  return true;
}

export function detectActiveSalaryBracket(
  minBound: number,
  maxBound: number | null,
  ceiling: number
): SalaryBracketId {
  const normalizedMax = maxBound !== null && maxBound >= ceiling ? null : maxBound;
  const matched = SALARY_BRACKETS.find(
    (bracket) => bracket.min === minBound && bracket.max === normalizedMax
  );
  return matched ? matched.id : 'CUSTOM';
}

export function formatSalaryFilterSummary(
  minBound: number,
  maxBound: number | null,
  ceiling: number,
  lang: Lang
): string {
  const effectiveMax = maxBound === null || maxBound >= ceiling ? null : maxBound;

  if (minBound <= 0 && effectiveMax === null) {
    return lang === 'en' ? 'Any salary range' : 'أي نطاق راتب';
  }

  if (minBound <= 0 && effectiveMax !== null) {
    return lang === 'en'
      ? `Up to ${effectiveMax.toLocaleString()} L.E. / mo`
      : `حتى ${effectiveMax.toLocaleString()} L.E. شهرياً`;
  }

  if (minBound > 0 && effectiveMax === null) {
    return lang === 'en'
      ? `${minBound.toLocaleString()}+ L.E. / mo`
      : `${minBound.toLocaleString()}+ L.E. شهرياً`;
  }

  return lang === 'en'
    ? `${minBound.toLocaleString()} – ${(effectiveMax ?? ceiling).toLocaleString()} L.E. / mo`
    : `${minBound.toLocaleString()} – ${(effectiveMax ?? ceiling).toLocaleString()} L.E. شهرياً`;
}

export interface CategoryMetaOption {
  slug: string;
  nameEn: string;
  nameAr: string;
}

export interface CategorySalaryInputJob {
  categorySlug: string;
  status?: string;
  country?: string;
  experienceLevel?: string;
  salaryMin: number;
  salaryMax: number;
  salaryCurrency?: string;
}

export interface CategorySalaryTrend {
  categorySlug: string;
  nameEn: string;
  nameAr: string;
  shortLabelEn: string;
  shortLabelAr: string;
  jobCount: number;
  avgSalaryMin: number;
  avgSalaryMax: number;
  avgMidpoint: number;
  avgSpread: number;
  currency: string;
}

const SHORT_CATEGORY_LABELS: Record<string, { en: string; ar: string }> = {
  'site-civil-engineering': { en: 'Site & Civil', ar: 'الهندسة المدنية' },
  'mep-trades': { en: 'MEP & Trades', ar: 'MEP والميكانيكا' },
  'heavy-equipment-cranes': { en: 'Cranes & Equip.', ar: 'الرافعات والمعدات' },
  'hse-safety': { en: 'HSE Safety', ar: 'السلامة HSE' },
  'bim-planning-qs': { en: 'BIM & P6 / QS', ar: 'BIM والتخطيط' },
  'administrative-office-assistant': { en: 'Admin Assist.', ar: 'مساعد إداري' },
  'human-resources-workers': { en: 'HR & Crew', ar: 'الموارد البشرية' },
  'accounting-finance-workers': { en: 'Accounting', ar: 'المحاسبة والمالية' },
  'procurement-workers': { en: 'Procurement', ar: 'المشتريات' },
  'office-boy-support': { en: 'Office Support', ar: 'الدعم المكتبي' },
};

function formatFallbackCategoryName(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function computeCategorySalaryTrends(
  jobs: CategorySalaryInputJob[],
  categories: CategoryMetaOption[],
  options?: { experienceLevel?: string }
): CategorySalaryTrend[] {
  const categoryMap = new Map(categories.map((c) => [c.slug, c]));
  const expFilter = options?.experienceLevel && options.experienceLevel !== 'ALL'
    ? options.experienceLevel
    : null;

  const grouped = new Map<
    string,
    { minSum: number; maxSum: number; count: number; currency: string }
  >();

  for (const job of jobs) {
    if (job.status && job.status !== 'PUBLISHED') continue;
    if (job.country && job.country !== 'EG') continue;
    if (expFilter && job.experienceLevel !== expFilter) continue;

    const minVal = Math.max(0, Number(job.salaryMin) || 0);
    const maxVal = Math.max(minVal, Number(job.salaryMax) || minVal);
    if (maxVal <= 0) continue;

    const existing = grouped.get(job.categorySlug);
    if (existing) {
      existing.minSum += minVal;
      existing.maxSum += maxVal;
      existing.count += 1;
    } else {
      grouped.set(job.categorySlug, {
        minSum: minVal,
        maxSum: maxVal,
        count: 1,
        currency: job.salaryCurrency || 'L.E.',
      });
    }
  }

  const results: CategorySalaryTrend[] = [];

  for (const [slug, stats] of grouped.entries()) {
    const meta = categoryMap.get(slug);
    const fallbackName = formatFallbackCategoryName(slug);
    const nameEn = meta?.nameEn || fallbackName;
    const nameAr = meta?.nameAr || nameEn;
    const short = SHORT_CATEGORY_LABELS[slug];

    const avgSalaryMin = Math.round(stats.minSum / stats.count);
    const avgSalaryMax = Math.round(stats.maxSum / stats.count);
    const avgMidpoint = Math.round((avgSalaryMin + avgSalaryMax) / 2);

    results.push({
      categorySlug: slug,
      nameEn,
      nameAr,
      shortLabelEn: short?.en ?? (nameEn.length > 16 ? `${nameEn.slice(0, 15)}…` : nameEn),
      shortLabelAr: short?.ar ?? (nameAr.length > 18 ? `${nameAr.slice(0, 17)}…` : nameAr),
      jobCount: stats.count,
      avgSalaryMin,
      avgSalaryMax,
      avgMidpoint,
      avgSpread: Math.max(0, avgSalaryMax - avgSalaryMin),
      currency: stats.currency,
    });
  }

  return results.sort((a, b) => b.avgMidpoint - a.avgMidpoint);
}

export type InterviewSalaryExperienceLevel = 'ENTRY' | 'MID' | 'SENIOR' | 'LEAD';
export type InterviewSalaryStageGroup = 'ACTIVE' | 'OFFER_HIRED' | 'CLOSED';

export interface InterviewSalaryInputJob {
  id?: string;
  title?: string;
  categorySlug: string;
  experienceLevel?: string;
}

export interface InterviewSalaryInputMonitor {
  jobId?: string;
  jobTitle: string;
  categorySlug?: string;
  currentSalary: number;
  expectedSalary: number;
  stage?: string;
  decision?: string;
}

export interface InterviewSalarySummaryBucket {
  categorySlug: string;
  experienceLevel: InterviewSalaryExperienceLevel;
  stageGroup: InterviewSalaryStageGroup;
  sampleCount: number;
  currentSalarySum: number;
  currentSalaryCount: number;
  expectedSalarySum: number;
  expectedSalaryCount: number;
  minSalary: number;
  maxSalary: number;
}

export interface InterviewCategorySalaryTrend extends CategorySalaryTrend {
  candidateCount: number;
  avgCurrentSalary: number;
  avgExpectedSalary: number;
  currentSampleCount: number;
  expectedSampleCount: number;
  observedMinSalary: number;
  observedMaxSalary: number;
  source: 'interview_monitor';
}

const OTHER_CATEGORY_META: CategoryMetaOption = {
  slug: 'other-roles',
  nameEn: 'Other Tracked Roles',
  nameAr: 'تخصصات أخرى متابعة',
};

const TITLE_KEYWORD_CATEGORY_RULES: Array<{ slug: string; keywords: string[] }> = [
  {
    slug: 'bim-planning-qs',
    keywords: [
      'bim',
      'revit',
      'autocad',
      'primavera',
      'p6',
      'planning',
      'planner',
      'scheduler',
      'scheduling',
      'quantity survey',
      'qs',
      'shop drawing',
      'technical office',
      'مكتب فني',
      'حصر',
      'تخطيط',
      'بريمافيرا',
      'ريفيت',
      'أوتوكاد',
      'شوب دروينج',
    ],
  },
  {
    slug: 'hse-safety',
    keywords: ['hse', 'ehs', 'safety', 'nebosh', 'osha', 'السلامة', 'الصحة المهنية', 'سيفتي'],
  },
  {
    slug: 'heavy-equipment-cranes',
    keywords: [
      'crane',
      'excavator',
      'bulldozer',
      'loader',
      'grader',
      'rigger',
      'forklift',
      'heavy equipment',
      'equipment operator',
      'ونش',
      'رافعة',
      'معدات ثقيلة',
      'حفار',
    ],
  },
  {
    slug: 'mep-trades',
    keywords: [
      'mep',
      'hvac',
      'chilled water',
      'plumbing',
      'piping',
      'firefighting',
      'electrical',
      'electrician',
      'mechanical',
      'welder',
      'welding',
      'carpenter',
      'steel fixer',
      'mason',
      'technician',
      'كهرباء',
      'كهربائي',
      'ميكانيكا',
      'سباكة',
      'تكييف',
      'لحام',
      'فني',
    ],
  },
  {
    slug: 'human-resources-workers',
    keywords: [
      'human resources',
      'hr ',
      ' hr',
      'hr-',
      'hr/',
      'recruit',
      'talent',
      'payroll',
      'personnel',
      'mobilization',
      'موارد بشرية',
      'توظيف',
      'شؤون عاملين',
    ],
  },
  {
    slug: 'accounting-finance-workers',
    keywords: [
      'accountant',
      'accounting',
      'finance',
      'financial',
      'treasury',
      'audit',
      'cost control',
      'payable',
      'receivable',
      'ipc',
      'محاسب',
      'محاسبة',
      'مالية',
      'مراجع',
      'تكاليف',
    ],
  },
  {
    slug: 'procurement-workers',
    keywords: [
      'procurement',
      'purchasing',
      'buyer',
      'supply chain',
      'subcontract',
      'logistics',
      'warehouse',
      'storekeeper',
      'مشتريات',
      'توريد',
      'مخازن',
    ],
  },
  {
    slug: 'office-boy-support',
    keywords: [
      'office boy',
      'tea boy',
      'courier',
      'cleaner',
      'janitor',
      'steward',
      'hospitality',
      'messenger',
      'أوفيس بوي',
      'بوفيه',
      'خدمات مكتبية',
      'ضيافة',
    ],
  },
  {
    slug: 'administrative-office-assistant',
    keywords: [
      'administrative',
      'admin ',
      ' admin',
      'office assistant',
      'secretary',
      'receptionist',
      'document control',
      'clerk',
      'إداري',
      'مساعد إداري',
      'سكرتارية',
      'ضبط مستندات',
    ],
  },
  {
    slug: 'site-civil-engineering',
    keywords: [
      'civil',
      'structural',
      'site engineer',
      'construction',
      'project engineer',
      'project manager',
      'architect',
      'qa/qc',
      'qa qc',
      'surveyor',
      'concrete',
      'finishing',
      'مدني',
      'إنشائي',
      'مهندس موقع',
      'مهندس تنفيذ',
      'معماري',
      'مساح',
      'مشرف موقع',
    ],
  },
];

function findMatchingJobForMonitor(
  monitor: Pick<InterviewSalaryInputMonitor, 'jobId' | 'jobTitle'>,
  jobs: InterviewSalaryInputJob[]
): InterviewSalaryInputJob | undefined {
  const cleanJobId = (monitor.jobId ?? '').trim();
  if (cleanJobId) {
    const byId = jobs.find((j) => j.id && j.id === cleanJobId);
    if (byId) return byId;
  }

  const normalizedTitle = (monitor.jobTitle ?? '').trim().toLowerCase();
  if (normalizedTitle) {
    const byExactTitle = jobs.find(
      (j) => j.title && j.title.trim().toLowerCase() === normalizedTitle
    );
    if (byExactTitle) return byExactTitle;
  }

  return undefined;
}

export function resolveCategorySlugForMonitor(
  monitor: Pick<InterviewSalaryInputMonitor, 'jobId' | 'jobTitle' | 'categorySlug'>,
  jobs: InterviewSalaryInputJob[],
  categories: CategoryMetaOption[]
): string {
  const explicitSlug = (monitor.categorySlug ?? '').trim();
  if (explicitSlug) {
    return explicitSlug;
  }

  const matchedJob = findMatchingJobForMonitor(monitor, jobs);
  if (matchedJob?.categorySlug) {
    return matchedJob.categorySlug;
  }

  const titleLower = (monitor.jobTitle ?? '').trim().toLowerCase();
  if (titleLower) {
    const categorySlugSet = new Set(categories.map((c) => c.slug));
    for (const rule of TITLE_KEYWORD_CATEGORY_RULES) {
      if (categorySlugSet.size > 0 && !categorySlugSet.has(rule.slug)) continue;
      if (rule.keywords.some((kw) => titleLower.includes(kw))) {
        return rule.slug;
      }
    }

    for (const cat of categories) {
      const enWords = cat.nameEn
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4);
      if (enWords.some((word) => titleLower.includes(word))) {
        return cat.slug;
      }
      if (cat.nameAr && titleLower.includes(cat.nameAr.toLowerCase())) {
        return cat.slug;
      }
    }
  }

  return OTHER_CATEGORY_META.slug;
}

export function resolveExperienceLevelForMonitor(
  monitor: Pick<InterviewSalaryInputMonitor, 'jobId' | 'jobTitle'>,
  jobs: InterviewSalaryInputJob[]
): InterviewSalaryExperienceLevel {
  const matchedJob = findMatchingJobForMonitor(monitor, jobs);
  const jobExp = matchedJob?.experienceLevel;
  if (jobExp === 'ENTRY' || jobExp === 'MID' || jobExp === 'SENIOR' || jobExp === 'LEAD') {
    return jobExp;
  }

  const titleLower = (monitor.jobTitle ?? '').trim().toLowerCase();
  if (!titleLower) return 'MID';

  if (
    titleLower.includes('assistant') ||
    titleLower.includes('junior') ||
    titleLower.includes('jr.') ||
    titleLower.includes('fresh') ||
    titleLower.includes('trainee') ||
    titleLower.includes('intern') ||
    titleLower.includes('office boy') ||
    titleLower.includes('tea boy') ||
    titleLower.includes('courier') ||
    titleLower.includes('مبتدئ') ||
    titleLower.includes('متدرب') ||
    titleLower.includes('مساعد')
  ) {
    return 'ENTRY';
  }

  if (
    titleLower.includes('director') ||
    titleLower.includes('head of') ||
    titleLower.includes('chief') ||
    titleLower.includes('vp ') ||
    titleLower.includes('lead') ||
    titleLower.includes('manager') ||
    titleLower.includes('مدير') ||
    titleLower.includes('رئيس')
  ) {
    return 'LEAD';
  }

  if (
    titleLower.includes('senior') ||
    titleLower.includes('sr.') ||
    titleLower.includes('sr ') ||
    titleLower.includes('principal') ||
    titleLower.includes('أول') ||
    titleLower.includes('خبير')
  ) {
    return 'SENIOR';
  }

  return 'MID';
}

export function resolveStageGroupForMonitor(
  monitor: Pick<InterviewSalaryInputMonitor, 'stage' | 'decision'>
): InterviewSalaryStageGroup {
  if (
    monitor.stage === 'OFFER_NEGOTIATION' ||
    monitor.stage === 'HIRED' ||
    monitor.decision === 'OFFER_EXTENDED' ||
    monitor.decision === 'HIRED'
  ) {
    return 'OFFER_HIRED';
  }
  if (
    monitor.stage === 'ON_HOLD' ||
    monitor.stage === 'REJECTED' ||
    monitor.decision === 'ON_HOLD' ||
    monitor.decision === 'REJECTED'
  ) {
    return 'CLOSED';
  }
  return 'ACTIVE';
}

export function buildInterviewSalarySummaryBuckets(
  monitors: InterviewSalaryInputMonitor[],
  jobs: InterviewSalaryInputJob[],
  categories: CategoryMetaOption[]
): InterviewSalarySummaryBucket[] {
  const bucketMap = new Map<string, InterviewSalarySummaryBucket>();

  for (const monitor of monitors) {
    const currentVal = Math.max(0, Math.round(Number(monitor.currentSalary) || 0));
    const expectedVal = Math.max(0, Math.round(Number(monitor.expectedSalary) || 0));
    if (currentVal <= 0 && expectedVal <= 0) {
      continue;
    }

    const categorySlug = resolveCategorySlugForMonitor(monitor, jobs, categories);
    const experienceLevel = resolveExperienceLevelForMonitor(monitor, jobs);
    const stageGroup = resolveStageGroupForMonitor(monitor);

    const positiveValues = [currentVal, expectedVal].filter((v) => v > 0);
    const recMin = Math.min(...positiveValues);
    const recMax = Math.max(...positiveValues);

    const key = `${categorySlug}__${experienceLevel}__${stageGroup}`;
    const existing = bucketMap.get(key);
    if (existing) {
      existing.sampleCount += 1;
      if (currentVal > 0) {
        existing.currentSalarySum += currentVal;
        existing.currentSalaryCount += 1;
      }
      if (expectedVal > 0) {
        existing.expectedSalarySum += expectedVal;
        existing.expectedSalaryCount += 1;
      }
      existing.minSalary = Math.min(existing.minSalary, recMin);
      existing.maxSalary = Math.max(existing.maxSalary, recMax);
    } else {
      bucketMap.set(key, {
        categorySlug,
        experienceLevel,
        stageGroup,
        sampleCount: 1,
        currentSalarySum: currentVal > 0 ? currentVal : 0,
        currentSalaryCount: currentVal > 0 ? 1 : 0,
        expectedSalarySum: expectedVal > 0 ? expectedVal : 0,
        expectedSalaryCount: expectedVal > 0 ? 1 : 0,
        minSalary: recMin,
        maxSalary: recMax,
      });
    }
  }

  return Array.from(bucketMap.values())
    .sort((a, b) => b.sampleCount - a.sampleCount)
    .slice(0, 120);
}

export function computeInterviewSalaryTrendsFromBuckets(
  buckets: InterviewSalarySummaryBucket[],
  categories: CategoryMetaOption[],
  options?: {
    experienceLevel?: string;
    stageGroup?: 'ALL' | InterviewSalaryStageGroup;
  }
): InterviewCategorySalaryTrend[] {
  const categoryMap = new Map(categories.map((c) => [c.slug, c]));
  categoryMap.set(OTHER_CATEGORY_META.slug, OTHER_CATEGORY_META);

  const expFilter =
    options?.experienceLevel && options.experienceLevel !== 'ALL'
      ? options.experienceLevel
      : null;
  const stageFilter =
    options?.stageGroup && options.stageGroup !== 'ALL' ? options.stageGroup : null;

  const grouped = new Map<
    string,
    {
      sampleCount: number;
      currentSalarySum: number;
      currentSalaryCount: number;
      expectedSalarySum: number;
      expectedSalaryCount: number;
      minSalary: number;
      maxSalary: number;
    }
  >();

  for (const bucket of buckets) {
    if (expFilter && bucket.experienceLevel !== expFilter) continue;
    if (stageFilter && bucket.stageGroup !== stageFilter) continue;
    if (bucket.sampleCount <= 0 || bucket.maxSalary <= 0) continue;

    const existing = grouped.get(bucket.categorySlug);
    if (existing) {
      existing.sampleCount += bucket.sampleCount;
      existing.currentSalarySum += bucket.currentSalarySum;
      existing.currentSalaryCount += bucket.currentSalaryCount;
      existing.expectedSalarySum += bucket.expectedSalarySum;
      existing.expectedSalaryCount += bucket.expectedSalaryCount;
      existing.minSalary = Math.min(existing.minSalary, bucket.minSalary);
      existing.maxSalary = Math.max(existing.maxSalary, bucket.maxSalary);
    } else {
      grouped.set(bucket.categorySlug, {
        sampleCount: bucket.sampleCount,
        currentSalarySum: bucket.currentSalarySum,
        currentSalaryCount: bucket.currentSalaryCount,
        expectedSalarySum: bucket.expectedSalarySum,
        expectedSalaryCount: bucket.expectedSalaryCount,
        minSalary: bucket.minSalary,
        maxSalary: bucket.maxSalary,
      });
    }
  }

  const results: InterviewCategorySalaryTrend[] = [];

  for (const [slug, stats] of grouped.entries()) {
    const meta = categoryMap.get(slug);
    const fallbackName = formatFallbackCategoryName(slug);
    const nameEn = meta?.nameEn || fallbackName;
    const nameAr = meta?.nameAr || nameEn;
    const short = SHORT_CATEGORY_LABELS[slug];

    const avgCurrentSalary =
      stats.currentSalaryCount > 0
        ? Math.round(stats.currentSalarySum / stats.currentSalaryCount)
        : 0;
    const avgExpectedSalary =
      stats.expectedSalaryCount > 0
        ? Math.round(stats.expectedSalarySum / stats.expectedSalaryCount)
        : 0;

    let avgSalaryMin: number;
    let avgSalaryMax: number;
    let avgMidpoint: number;

    if (avgCurrentSalary > 0 && avgExpectedSalary > 0) {
      avgSalaryMin = Math.min(avgCurrentSalary, avgExpectedSalary);
      avgSalaryMax = Math.max(avgCurrentSalary, avgExpectedSalary);
      avgMidpoint = Math.round((avgSalaryMin + avgSalaryMax) / 2);
    } else {
      const singleSideAvg = avgExpectedSalary > 0 ? avgExpectedSalary : avgCurrentSalary;
      avgSalaryMin = stats.sampleCount >= 2 ? Math.round(stats.minSalary) : singleSideAvg;
      avgSalaryMax = stats.sampleCount >= 2 ? Math.round(stats.maxSalary) : singleSideAvg;
      avgMidpoint = singleSideAvg;
    }

    results.push({
      categorySlug: slug,
      nameEn,
      nameAr,
      shortLabelEn: short?.en ?? (nameEn.length > 16 ? `${nameEn.slice(0, 15)}…` : nameEn),
      shortLabelAr: short?.ar ?? (nameAr.length > 18 ? `${nameAr.slice(0, 17)}…` : nameAr),
      jobCount: stats.sampleCount,
      candidateCount: stats.sampleCount,
      avgSalaryMin,
      avgSalaryMax,
      avgMidpoint,
      avgSpread: Math.max(0, avgSalaryMax - avgSalaryMin),
      avgCurrentSalary,
      avgExpectedSalary,
      currentSampleCount: stats.currentSalaryCount,
      expectedSampleCount: stats.expectedSalaryCount,
      observedMinSalary: Math.round(stats.minSalary),
      observedMaxSalary: Math.round(stats.maxSalary),
      currency: 'L.E.',
      source: 'interview_monitor',
    });
  }

  return results.sort((a, b) => b.avgMidpoint - a.avgMidpoint);
}

export function computeInterviewSalaryTrendsFromMonitors(
  monitors: InterviewSalaryInputMonitor[],
  jobs: InterviewSalaryInputJob[],
  categories: CategoryMetaOption[],
  options?: {
    experienceLevel?: string;
    stageGroup?: 'ALL' | InterviewSalaryStageGroup;
  }
): InterviewCategorySalaryTrend[] {
  const buckets = buildInterviewSalarySummaryBuckets(monitors, jobs, categories);
  return computeInterviewSalaryTrendsFromBuckets(buckets, categories, options);
}


