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
}

export function deriveSalaryCeiling(jobs: SalaryComparableJob[]): number {
  const maxFound = jobs.reduce((acc, job) => {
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

