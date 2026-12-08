import type { Lang } from '../data/productPlan';

export type CareerHubApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'REJECTED'
  | 'HIRED';

export interface TimelineStepDescriptor {
  key: 'SUBMITTED' | 'UNDER_REVIEW' | 'SHORTLISTED' | 'INTERVIEW' | 'DECISION';
  label: { en: string; ar: string };
}

export const APPLICATION_TIMELINE_STEPS: TimelineStepDescriptor[] = [
  { key: 'SUBMITTED', label: { en: 'Submitted', ar: 'تم التقديم' } },
  { key: 'UNDER_REVIEW', label: { en: 'Under Review', ar: 'قيد المراجعة' } },
  { key: 'SHORTLISTED', label: { en: 'Offer / Shortlist', ar: 'القائمة المختصرة / العرض' } },
  { key: 'INTERVIEW', label: { en: 'Interview', ar: 'المقابلة' } },
  { key: 'DECISION', label: { en: 'Hired / Decision', ar: 'القرار النهائي' } },
];

export interface ApplicationTimelineState {
  currentStepIndex: number;
  isRejected: boolean;
  isHired: boolean;
  stageLabel: string;
  stageSummary: string;
  tone: 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger';
  canWithdraw: boolean;
}

export function getApplicationStatusTone(
  status: CareerHubApplicationStatus
): 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger' {
  switch (status) {
    case 'UNDER_REVIEW':
    case 'INTERVIEW':
      return 'featured';
    case 'SHORTLISTED':
      return 'urgent';
    case 'HIRED':
      return 'verified';
    case 'REJECTED':
      return 'danger';
    case 'SUBMITTED':
    default:
      return 'neutral';
  }
}

export function getApplicationStageLabel(
  status: CareerHubApplicationStatus,
  lang: Lang
): string {
  const labels: Record<CareerHubApplicationStatus, { en: string; ar: string }> = {
    SUBMITTED: { en: 'Submitted', ar: 'تم التقديم' },
    UNDER_REVIEW: { en: 'Under Review', ar: 'قيد المراجعة' },
    SHORTLISTED: { en: 'Shortlisted', ar: 'القائمة المختصرة' },
    INTERVIEW: { en: 'Interview', ar: 'مرحلة المقابلة' },
    HIRED: { en: 'Hired', ar: 'تم القبول والتعيين' },
    REJECTED: { en: 'Not Selected', ar: 'غير مقبول' },
  };
  return labels[status]?.[lang] ?? status;
}

export function getApplicationTimelineState(
  status: CareerHubApplicationStatus,
  lang: Lang
): ApplicationTimelineState {
  const stepMap: Record<CareerHubApplicationStatus, number> = {
    SUBMITTED: 0,
    UNDER_REVIEW: 1,
    SHORTLISTED: 2,
    INTERVIEW: 3,
    HIRED: 4,
    REJECTED: 4,
  };

  const summaries: Record<CareerHubApplicationStatus, { en: string; ar: string }> = {
    SUBMITTED: {
      en: 'Application received by the employer and queued for initial credential check.',
      ar: 'تم استلام طلبك لدى جهة العمل وجارٍ جدولته للفحص المبدئي.',
    },
    UNDER_REVIEW: {
      en: 'Hiring team is actively reviewing your experience and safety certifications.',
      ar: 'يقوم فريق التوظيف حالياً بمراجعة خبرتك المهنية وشهادات السلامة.',
    },
    SHORTLISTED: {
      en: 'You are shortlisted — prepare availability and compensation confirmation.',
      ar: 'تم إدراجك في القائمة المختصرة — جهّز تفاصيل التوافر والتعاقد.',
    },
    INTERVIEW: {
      en: 'Interview phase active — watch your candidate inbox for scheduling updates.',
      ar: 'أنت في مرحلة المقابلة — تابع صندوق رسائل المرشح لتأكيد الموعد.',
    },
    HIRED: {
      en: 'Selected for the role! Coordinate mobilization and contract onboarding.',
      ar: 'تم اختيارك للوظيفة! نسّق إجراءات المباشرة واستكمال مسوغات التعيين.',
    },
    REJECTED: {
      en: 'Hiring cycle closed for this application. Saved alerts continue matching new openings.',
      ar: 'انتهت دورة التوظيف لهذا الطلب. تستمر تنبيهات الوظائف في رصد الفرص الجديدة.',
    },
  };

  return {
    currentStepIndex: stepMap[status] ?? 0,
    isRejected: status === 'REJECTED',
    isHired: status === 'HIRED',
    stageLabel: getApplicationStageLabel(status, lang),
    stageSummary: summaries[status]?.[lang] ?? '',
    tone: getApplicationStatusTone(status),
    canWithdraw: status === 'SUBMITTED',
  };
}

export interface JobAlertComparableJob {
  id: string;
  title: string;
  companyName: string;
  categorySlug: string;
  siteLocation: string;
  country?: string;
  employmentType: string;
  experienceLevel: string;
  salaryMin: number;
  salaryMax: number;
  salaryCurrency: string;
  includeMonthlyPackage?: boolean;
  accommodationProvided?: boolean;
  isUrgent?: boolean;
  status: string;
  noticePeriod?: string;
  requiredCerts?: string[];
}

export interface JobAlertCriteria {
  keyword?: string;
  categorySlug?: string;
  city?: string;
  minSalary?: number;
  employmentType?: string;
  experienceLevel?: string;
  accommodationOnly?: boolean;
}

export function matchesJobAlert(
  job: JobAlertComparableJob,
  alert: JobAlertCriteria
): boolean {
  if (job.status !== 'PUBLISHED') return false;
  if (job.country && job.country !== 'EG') return false;

  if (alert.categorySlug && alert.categorySlug !== 'ALL' && job.categorySlug !== alert.categorySlug) {
    return false;
  }

  const normalizedCity = (alert.city ?? '').trim();
  if (normalizedCity && normalizedCity !== 'ALL') {
    if (job.siteLocation.trim().toLowerCase() !== normalizedCity.toLowerCase()) {
      return false;
    }
  }

  const minSalary = Math.max(0, Number(alert.minSalary) || 0);
  if (
    minSalary > 0 &&
    (job.includeMonthlyPackage === false || (Number(job.salaryMax) || 0) < minSalary)
  ) {
    return false;
  }

  if (
    alert.employmentType &&
    alert.employmentType !== 'ALL' &&
    job.employmentType !== alert.employmentType
  ) {
    return false;
  }

  if (
    alert.experienceLevel &&
    alert.experienceLevel !== 'ALL' &&
    job.experienceLevel !== alert.experienceLevel
  ) {
    return false;
  }

  if (alert.accommodationOnly && !job.accommodationProvided) {
    return false;
  }

  const q = (alert.keyword ?? '').trim().toLowerCase();
  if (q) {
    const haystack = [
      job.title,
      job.companyName,
      job.siteLocation,
      job.categorySlug,
      ...(job.requiredCerts ?? []),
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  return true;
}

export function findMatchingJobsForAlert<T extends JobAlertComparableJob>(
  jobs: T[],
  alert: JobAlertCriteria
): T[] {
  return jobs
    .filter((job) => matchesJobAlert(job, alert))
    .sort((a, b) => {
      if (Boolean(a.isUrgent) !== Boolean(b.isUrgent)) {
        return a.isUrgent ? -1 : 1;
      }
      const aSalary = a.includeMonthlyPackage === false ? -1 : Number(a.salaryMax) || 0;
      const bSalary = b.includeMonthlyPackage === false ? -1 : Number(b.salaryMax) || 0;
      return bSalary - aSalary;
    });
}
