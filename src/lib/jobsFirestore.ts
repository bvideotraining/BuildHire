import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { shareResumeWithEmployer } from './resumesApi';
import { SEED_JOBS, type SeedJob } from '../db/seedData';
import {
  db,
  fetchCatalogModerationConfig,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
  recordUserActivity,
} from './firebase';
import {
  notifyCandidatePipelineStageChange,
  type NotificationDispatchOutcome,
} from './notificationService';
import type { EmailLocale } from './emailTemplates';
import {
  ensureInterviewMonitorFromApplication,
  syncInterviewMonitorFromPipelineStage,
} from './interviewMonitorFirestore';
import {
  formatPackageDisclosureLabel,
  normalizeShareImageMode,
  sanitizeShareImageUrl,
  type ShareImageMode,
} from './jobShareMedia';
import { resolveLocalizedJob, type PartialJobTranslation } from './jobLocalization';

export type EmploymentType = 'FULL_TIME' | 'CONTRACT' | 'DAY_RATE' | 'SEASONAL' | (string & {});
export type ExperienceLevel = 'ENTRY' | 'MID' | 'SENIOR' | 'LEAD' | (string & {});
export type JobStatus = 'DRAFT' | 'PUBLISHED' | 'PAUSED' | 'ARCHIVED';
export type ApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'REJECTED'
  | 'HIRED';
export type SharePlatform =
  | 'FACEBOOK'
  | 'INSTAGRAM'
  | 'X'
  | 'TELEGRAM'
  | 'SNAPCHAT'
  | 'LINKEDIN'
  | 'WHATSAPP'
  | 'COPY_LINK'
  | 'WEB_SHARE';

export interface JobDoc {
  id: string;
  slug: string;
  ownerUid: string;
  companyName: string;
  companyNameAr?: string;
  categorySlug: string;
  title: string;
  titleAr?: string;
  siteLocation: string;
  country: string;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  salaryMin: number;
  salaryMax: number;
  salaryCurrency: string;
  includeMonthlyPackage?: boolean;
  accommodationProvided: boolean;
  transportProvided: boolean;
  isUrgent: boolean;
  status: JobStatus;
  description?: string;
  descriptionAr?: string;
  requirements?: string;
  requirementsAr?: string;
  noticePeriod?: string;
  noticePeriodAr?: string;
  benefits?: string;
  benefitsAr?: string;
  companyUrl?: string;
  openings?: number;
  deadline?: string;
  screeningQuestion?: string;
  screeningQuestionAr?: string;
  shareImageMode?: ShareImageMode;
  shareImageUrl?: string;
  shareImageWidth?: number;
  shareImageHeight?: number;
  requiredCerts?: string[];
  source: 'firestore' | 'catalog';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JobInput {
  id?: string;
  companyName: string;
  companyNameAr?: string;
  categorySlug: string;
  title: string;
  titleAr?: string;
  siteLocation: string;
  country: string;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  salaryMin: number;
  salaryMax: number;
  salaryCurrency: string;
  includeMonthlyPackage?: boolean;
  accommodationProvided: boolean;
  transportProvided: boolean;
  isUrgent: boolean;
  status: JobStatus;
  description: string;
  descriptionAr?: string;
  requirements: string;
  requirementsAr?: string;
  noticePeriod: string;
  noticePeriodAr?: string;
  benefits: string;
  benefitsAr?: string;
  companyUrl: string;
  openings: number;
  deadline: string;
  screeningQuestion: string;
  screeningQuestionAr?: string;
  shareImageMode?: ShareImageMode;
  shareImageUrl?: string;
  shareImageWidth?: number;
  shareImageHeight?: number;
}

export interface JobApplicationDoc {
  id: string;
  jobId: string;
  jobTitle: string;
  jobOwnerUid: string;
  companyName: string;
  applicantUid: string;
  applicantName: string;
  applicantEmail?: string;
  applicantSpecialization: string;
  coverNote: string;
  expectedSalary: number;
  screeningAnswer: string;
  utmSource: string;
  status: ApplicationStatus;
  resumeId?: string;
  resumeFileName?: string;
  hasStoredFile?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavedSearchDoc {
  id: string;
  ownerUid: string;
  name: string;
  keyword: string;
  categorySlug: string;
  country: string;
  city?: string;
  minSalary?: number;
  employmentType: string;
  experienceLevel: string;
  accommodationOnly: boolean;
  emailAlerts: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavedJobDoc {
  id: string;
  ownerUid: string;
  jobId: string;
  jobSlug: string;
  jobTitle: string;
  companyName: string;
  categorySlug: string;
  siteLocation: string;
  employmentType: string;
  experienceLevel: string;
  salaryMin: number;
  salaryMax: number;
  salaryCurrency: string;
  includeMonthlyPackage?: boolean;
  noticePeriod?: string;
  note?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ShareEventDoc {
  id: string;
  jobId: string;
  jobOwnerUid: string;
  actorUid: string;
  platform: SharePlatform;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  createdAt?: Timestamp;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140) || 'buildhire-job';
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
}

const COMPANY_DEFAULT_URLS: Record<string, string> = {
  'Al-Bina Civil Contracting': 'https://albina-contracting.example.com',
  'Meridian MEP Systems': 'https://meridian-mep.example.com',
  'Nile Delta Infrastructure': 'https://niledelta-infra.example.com',
  'Apex Industrial Builders': 'https://apex-builders.example.com',
  'Horizon Engineering Consultancy': 'https://horizon-consult.example.com',
};

const CATEGORY_REQUIREMENTS_EN: Record<string, string> = {
  'site-civil-engineering':
    'B.Sc. in Civil Engineering or equivalent field supervision background, proven concrete/structural execution, BOQ tracking, and QA/QC site reporting.',
  'mep-trades':
    'Technical diploma or engineering degree in Mechanical/Electrical systems, HVAC/MEP shop drawing interpretation, and commissioning compliance.',
  'heavy-equipment-cranes':
    'Valid heavy crane/equipment operator license, preventive daily inspection logs, rigging coordination, and strict site load-chart adherence.',
  'hse-safety':
    'Recognized HSE certification (NEBOSH IGC / OSHA 30), toolbox talk leadership, permit-to-work auditing, and incident investigation reporting.',
  'bim-planning-qs':
    'Proficiency in Primavera P6, Revit BIM, or AutoCAD quantity take-offs, baseline schedule updates, and IPC/variation cost evaluation.',
  'administrative-office-assistant':
    'Strong MS Office & Excel fluency, bilingual correspondence, document control logs, and multi-site scheduling coordination.',
  'human-resources-workers':
    'Hands-on construction HR & crew mobilization experience, Egyptian labor law compliance, attendance/timesheet payroll verification, and onboarding.',
  'accounting-finance-workers':
    'B.Com in Accounting, subcontractor IPC review, AP/AR ledger reconciliation, tax/insurance compliance, and advanced Excel reporting.',
  'procurement-workers':
    'Construction material sourcing, RFQ comparison sheets, vendor negotiation, purchase order tracking, and site delivery follow-up.',
  'office-boy-support':
    'Reliable daily office hospitality, inter-office document/courier dispatch, meeting room readiness, and supply inventory support.',
};

const CATEGORY_REQUIREMENTS_AR: Record<string, string> = {
  'site-civil-engineering':
    'بكالوريوس هندسة مدنية أو خبرة إشراف ميداني معتمدة، تنفيذ أعمال الخرسانة والإنشاءات، متابعة المستخلصات، وتقارير الجودة بالموقع.',
  'mep-trades':
    'دبلوم فني أو بكالوريوس هندسة كهرباء/ميكانيكا، قراءة المخططات التنفيذية لأعمال MEP والتكييف، والالتزام بمعايير الاختبار والتشغيل.',
  'heavy-equipment-cranes':
    'رخصة تشغيل رافعات ومعدات ثقيلة سارية، فحص السلامة اليومي، التنسيق مع فرق التصبين، والالتزام الكامل بجداول الأحمال.',
  'hse-safety':
    'شهادة سلامة وصحة مهنية معتمدة (NEBOSH / OSHA 30)، إدارة تصاريح العمل، التفتيش الميداني، وإعداد تقارير السلامة اليومية.',
  'bim-planning-qs':
    'إجادة برامج Primavera P6 أو Revit BIM أو AutoCAD وحصر الكميات، تحديث الجداول الزمنية، ومراجعة المستخلصات والمطالبات.',
  'administrative-office-assistant':
    'إجادة برامج الأوفيس وإكسل، تنظيم المراسلات ثنائية اللغة، ضبط المستندات، وتنسيق المواعيد بين المقر الرئيسي والمواقع.',
  'human-resources-workers':
    'خبرة في شؤون العاملين وتعبئة عمالة المواقع، قانون العمل المصري، مراجعة الحضور والرواتب، وإنهاء مسوغات التعيين.',
  'accounting-finance-workers':
    'بكالوريوس تجارة محاسبة، مراجعة مستخلصات المقاولين والذمم الدائنة، التسويات البنكية والضريبية، وإعداد التقارير المالية على إكسل.',
  'procurement-workers':
    'خبرة في مشتريات مواد البناء والمقاولات، إعداد مقارنات الأسعار RFQ، التفاوض مع الموردين، ومتابعة أوامر الشراء والتوريد للموقع.',
  'office-boy-support':
    'الالتزام بأعمال الضيافة المكتبية اليومية، توصيل المستندات بين الأقسام، تجهيز قاعات الاجتماعات، ومتابعة مستلزمات المكتب.',
};

const EXPERIENCE_YEARS_EN: Record<string, string> = {
  ENTRY: '0–2 years of relevant site or office experience.',
  MID: '3–5 years of proven project or construction-office experience.',
  SENIOR: '6–10 years of senior project delivery experience.',
  LEAD: '10+ years of leadership across multi-site operations.',
};

const EXPERIENCE_YEARS_AR: Record<string, string> = {
  ENTRY: 'خبرة 0–2 سنوات في بيئة العمل الميداني أو المكتبي.',
  MID: 'خبرة عملية 3–5 سنوات في مشاريع المقاولات أو المكاتب الفنية.',
  SENIOR: 'خبرة 6–10 سنوات في تنفيذ وإدارة المشاريع.',
  LEAD: 'خبرة قيادية تتجاوز 10 سنوات في إدارة العمليات والمواقع.',
};

export interface StructuredJobDetails {
  role: string;
  requirements: string;
  noticePeriod: string;
  monthlyPackage: string;
  benefits: string;
  location: string;
  companyUrl: string;
}

export function sanitizeCompanyUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || /\s/.test(trimmed)) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return '';

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasExplicitScheme && !/^https?:/i.test(trimmed)) {
    return '';
  }

  const candidate = hasExplicitScheme ? trimmed : trimmed.includes('.') ? `https://${trimmed}` : '';
  if (!candidate) return '';

  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.includes('.')) {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return '';
  }
  return '';
}

export function deriveDefaultCompanyUrl(companyName: string): string {
  return COMPANY_DEFAULT_URLS[companyName.trim()] || '';
}

export function deriveJobStructuredDetails(
  job: Pick<
    JobDoc,
    | 'title'
    | 'companyName'
    | 'categorySlug'
    | 'siteLocation'
    | 'experienceLevel'
    | 'employmentType'
    | 'accommodationProvided'
    | 'transportProvided'
    | 'isUrgent'
    | 'salaryMin'
    | 'salaryMax'
    | 'salaryCurrency'
    | 'includeMonthlyPackage'
    | 'requiredCerts'
    | 'description'
    | 'requirements'
    | 'noticePeriod'
    | 'benefits'
    | 'companyUrl'
    | 'titleAr'
    | 'companyNameAr'
    | 'descriptionAr'
    | 'requirementsAr'
    | 'noticePeriodAr'
    | 'benefitsAr'
    | 'screeningQuestionAr'
  > & { id?: string; country?: string; screeningQuestion?: string; source?: 'firestore' | 'catalog' },
  lang: 'en' | 'ar' = 'en',
  locationLabel?: string,
  cachedTranslation?: PartialJobTranslation
): StructuredJobDetails {
  const localized = resolveLocalizedJob(
    {
      id: job.id || '',
      title: job.title,
      companyName: job.companyName,
      siteLocation: job.siteLocation,
      country: job.country || 'EG',
      description: job.description,
      requirements: job.requirements,
      noticePeriod: job.noticePeriod,
      benefits: job.benefits,
      screeningQuestion: job.screeningQuestion,
      source: job.source,
      titleAr: job.titleAr,
      companyNameAr: job.companyNameAr,
      descriptionAr: job.descriptionAr,
      requirementsAr: job.requirementsAr,
      noticePeriodAr: job.noticePeriodAr,
      benefitsAr: job.benefitsAr,
      screeningQuestionAr: job.screeningQuestionAr,
    },
    lang,
    cachedTranslation
  );

  const resolvedCity = locationLabel || localized.cityLabel || job.siteLocation;
  const location =
    lang === 'en' ? `${resolvedCity}, Egypt` : `${resolvedCity}، مصر`;

  const hasLocalizedCatalogDescription = Boolean(
    job.descriptionAr?.trim() ||
      cachedTranslation?.description?.trim() ||
      (job.id && localized.description && localized.description !== (job.description?.trim() || ''))
  );
  const useLocalizedCatalogRole =
    job.source === 'catalog' && lang === 'ar' && !hasLocalizedCatalogDescription;
  const role =
    (!useLocalizedCatalogRole ? localized.description : '') ||
    (lang === 'en'
      ? `${localized.companyName} is seeking a ${localized.title} to lead daily execution, reporting, and quality coordination for project operations in ${resolvedCity}.`
      : `تعلن ${localized.companyName} عن حاجتها إلى ${localized.title} لتولي التنفيذ اليومي وإعداد التقارير وضبط الجودة في عمليات المشروع بمدينة ${resolvedCity}.`);

  let requirements = localized.requirements;
  if (!requirements) {
    const catReq =
      lang === 'en'
        ? CATEGORY_REQUIREMENTS_EN[job.categorySlug] ||
          'Relevant industry qualification, disciplined reporting, and ability to work in construction/site-office environments.'
        : CATEGORY_REQUIREMENTS_AR[job.categorySlug] ||
          'مؤهل مناسب في التخصص، دقة في التقارير، والقدرة على العمل ضمن فرق المشاريع والمواقع.';
    const yearsReq =
      lang === 'en'
        ? EXPERIENCE_YEARS_EN[job.experienceLevel] || ''
        : EXPERIENCE_YEARS_AR[job.experienceLevel] || '';
    const certsText =
      job.requiredCerts && job.requiredCerts.length > 0
        ? lang === 'en'
          ? ` Credentials: ${job.requiredCerts.map((c) => c.toUpperCase()).join(', ')}.`
          : ` الشهادات: ${job.requiredCerts.map((c) => c.toUpperCase()).join('، ')}.`
        : '';
    requirements = `${yearsReq} ${catReq}${certsText}`.trim();
  }

  let noticePeriod = localized.noticePeriod;
  if (!noticePeriod) {
    if (job.isUrgent) {
      noticePeriod = lang === 'en' ? 'Immediate / Max 15 Days' : 'فوري / بحد أقصى 15 يوماً';
    } else if (job.experienceLevel === 'SENIOR' || job.experienceLevel === 'LEAD') {
      noticePeriod = lang === 'en' ? '30 Days Notice' : 'فترة إشعار 30 يوماً';
    } else {
      noticePeriod = lang === 'en' ? '15 – 30 Days' : '15 – 30 يوماً';
    }
  }

  const monthlyPackage = formatPackageDisclosureLabel(job, lang, 'full');

  let benefits = localized.benefits;
  if (!benefits) {
    const perks: string[] = [];
    if (job.accommodationProvided) {
      perks.push(lang === 'en' ? 'Site camp accommodation' : 'سكن ميداني مجهز');
    }
    if (job.transportProvided) {
      perks.push(lang === 'en' ? 'Company site transport' : 'مواصلات يومية للموقع');
    }
    perks.push(
      lang === 'en'
        ? 'Social & medical insurance, project site allowance'
        : 'تأمين اجتماعي وطبي وبدل موقع'
    );
    benefits = perks.join(' · ');
  }

  const companyUrl =
    sanitizeCompanyUrl(job.companyUrl) || deriveDefaultCompanyUrl(job.companyName);

  return {
    role,
    requirements,
    noticePeriod,
    monthlyPackage,
    benefits,
    location,
    companyUrl,
  };
}

function seedToJobDoc(seed: SeedJob): JobDoc {
  return {
    id: seed.id,
    slug: seed.slug,
    ownerUid: 'seed-catalog',
    companyName: seed.companyName,
    categorySlug: seed.categorySlug,
    title: seed.title,
    siteLocation: seed.siteLocation,
    country: seed.country,
    employmentType: seed.employmentType,
    experienceLevel: seed.experienceLevel,
    salaryMin: seed.salaryMin,
    salaryMax: seed.salaryMax,
    salaryCurrency: seed.salaryCurrency,
    includeMonthlyPackage: true,
    shareImageMode: 'QR_CODE',
    accommodationProvided: seed.accommodationProvided,
    transportProvided: seed.transportProvided,
    requiredCerts: seed.requiredCerts,
    isUrgent: seed.isUrgent,
    status: seed.status,
    openings: seed.isUrgent ? 3 : 1,
    description: `${seed.companyName} is hiring a ${seed.title} at our ${seed.siteLocation} (${seed.country}) operations package. Candidates will manage daily deliverables, cross-team site coordination, and QA/QC compliance.`,
    companyUrl: deriveDefaultCompanyUrl(seed.companyName),
    screeningQuestion:
      seed.requiredCerts.length > 0
        ? `Confirm active status for required credentials (${seed.requiredCerts.join(', ').toUpperCase()}) and earliest mobilization date.`
        : 'Confirm your relevant construction or site-office experience and earliest start date.',
    source: 'catalog',
  };
}

function normalizeJobToEgypt(
  rawData: Omit<JobDoc, 'source' | 'requiredCerts'>,
  docId: string,
  catalogMatch?: JobDoc
): JobDoc | null {
  // If this is a seeded catalog job still stored in Firestore with legacy SA/AE or USD fields,
  // project the updated Egypt city and L.E. compensation values seamlessly.
  const isLegacyCatalogSeed =
    Boolean(catalogMatch) &&
    (rawData.country !== 'EG' || rawData.salaryCurrency === 'USD');

  if (isLegacyCatalogSeed && catalogMatch) {
    return {
      ...catalogMatch,
      ownerUid: rawData.ownerUid || catalogMatch.ownerUid,
      status: rawData.status ?? catalogMatch.status,
      isUrgent: rawData.isUrgent ?? catalogMatch.isUrgent,
      createdAt: rawData.createdAt,
      updatedAt: rawData.updatedAt,
      source: 'firestore',
    };
  }

  // Enforce Egypt-only marketplace visibility for published/public feeds
  if (rawData.country && rawData.country !== 'EG') {
    return null;
  }

  const safeSalaryMin = Number.isFinite(Number(rawData.salaryMin)) ? Math.max(0, Number(rawData.salaryMin)) : 0;
  const safeSalaryMax = Number.isFinite(Number(rawData.salaryMax))
    ? Math.max(safeSalaryMin, Number(rawData.salaryMax))
    : safeSalaryMin;

  const cleanShareUrl = sanitizeShareImageUrl(rawData.shareImageUrl);
  const safeShareWidth =
    typeof rawData.shareImageWidth === 'number' && Number.isFinite(rawData.shareImageWidth)
      ? Math.max(0, Math.min(6000, Math.round(rawData.shareImageWidth)))
      : 0;
  const safeShareHeight =
    typeof rawData.shareImageHeight === 'number' && Number.isFinite(rawData.shareImageHeight)
      ? Math.max(0, Math.min(6000, Math.round(rawData.shareImageHeight)))
      : 0;

  return {
    ...rawData,
    id: docId,
    title: String(rawData.title || catalogMatch?.title || 'Open Construction Role'),
    companyName: String(rawData.companyName || catalogMatch?.companyName || 'BuildHire Contractor'),
    siteLocation: String(rawData.siteLocation || catalogMatch?.siteLocation || 'Cairo'),
    categorySlug: String(rawData.categorySlug || catalogMatch?.categorySlug || 'site-civil-engineering'),
    experienceLevel: String(rawData.experienceLevel || catalogMatch?.experienceLevel || 'MID'),
    employmentType: String(rawData.employmentType || catalogMatch?.employmentType || 'FULL_TIME'),
    salaryMin: safeSalaryMin,
    salaryMax: safeSalaryMax,
    country: 'EG',
    salaryCurrency: !rawData.salaryCurrency || rawData.salaryCurrency === 'USD' ? 'L.E.' : String(rawData.salaryCurrency),
    includeMonthlyPackage: rawData.includeMonthlyPackage !== false,
    shareImageMode: normalizeShareImageMode(rawData.shareImageMode),
    shareImageUrl: cleanShareUrl,
    shareImageWidth: safeShareWidth,
    shareImageHeight: safeShareHeight,
    requiredCerts: catalogMatch?.requiredCerts ?? [],
    description: rawData.description ?? catalogMatch?.description,
    requirements: rawData.requirements ?? catalogMatch?.requirements,
    noticePeriod: rawData.noticePeriod ?? catalogMatch?.noticePeriod,
    benefits: rawData.benefits ?? catalogMatch?.benefits,
    companyUrl: sanitizeCompanyUrl(rawData.companyUrl) || catalogMatch?.companyUrl || '',
    openings: rawData.openings ?? catalogMatch?.openings ?? 1,
    screeningQuestion: rawData.screeningQuestion ?? catalogMatch?.screeningQuestion,
    source: 'firestore',
  };
}

export async function fetchPublishedJobs(): Promise<JobDoc[]> {
  const path = 'jobs';
  const catalogById = new Map<string, JobDoc>(
    SEED_JOBS.map((item) => [item.id, seedToJobDoc(item)])
  );

  try {
    const [snap, catalogMod] = await Promise.all([
      getDocs(query(collection(db, 'jobs'), where('status', '==', 'PUBLISHED'))),
      fetchCatalogModerationConfig(),
    ]);
    const deletedJobIds = new Set(catalogMod.deletedJobIds);
    const pausedJobIds = new Set(catalogMod.pausedJobIds);
    const liveJobs: JobDoc[] = [];
    const seenIds = new Set<string>();

    for (const docSnap of snap.docs) {
      if (deletedJobIds.has(docSnap.id) || pausedJobIds.has(docSnap.id)) {
        seenIds.add(docSnap.id);
        continue;
      }
      const data = docSnap.data() as Omit<JobDoc, 'source' | 'requiredCerts'>;
      const catalogMatch = catalogById.get(docSnap.id);
      const normalized = normalizeJobToEgypt(data, docSnap.id, catalogMatch);
      if (normalized) {
        liveJobs.push(normalized);
        seenIds.add(docSnap.id);
      } else {
        // Legacy non-Egypt seed doc excluded; allow catalog Egypt version if applicable
        if (catalogMatch) {
          liveJobs.push(catalogMatch);
          seenIds.add(docSnap.id);
        }
      }
    }

    const remainingCatalog = SEED_JOBS.filter(
      (s) => !seenIds.has(s.id) && !deletedJobIds.has(s.id) && !pausedJobIds.has(s.id)
    ).map(seedToJobDoc);
    return [...liveJobs, ...remainingCatalog];
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return SEED_JOBS.map(seedToJobDoc);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchJobBySlugOrId(
  slugOrId: string,
  campaignJobId?: string | null
): Promise<JobDoc | null> {
  const cleanTarget = (slugOrId || '').trim();
  const cleanCampaignId = (campaignJobId || '').trim();
  if (!cleanTarget && !cleanCampaignId) return null;

  const catalogById = new Map<string, JobDoc>(
    SEED_JOBS.map((item) => [item.id, seedToJobDoc(item)])
  );
  const catalogMod = await fetchCatalogModerationConfig();
  const deletedJobIds = new Set(catalogMod.deletedJobIds);
  const pausedJobIds = new Set(catalogMod.pausedJobIds);

  // 1. Try direct Firestore document get by campaign ID or target ID
  const candidateIds = Array.from(
    new Set(
      [cleanCampaignId, cleanTarget]
        .filter(Boolean)
        .filter((v) => /^[a-zA-Z0-9_-]{1,128}$/.test(v))
    )
  );

  for (const id of candidateIds) {
    if (deletedJobIds.has(id)) {
      return null;
    }
    try {
      const snap = await getDoc(doc(db, 'jobs', id));
      if (snap.exists()) {
        const data = snap.data() as Omit<JobDoc, 'source' | 'requiredCerts'>;
        const normalized = normalizeJobToEgypt(data, snap.id, catalogById.get(snap.id));
        if (normalized) return normalized;
      }
    } catch {
      // Unauthenticated guests cannot read non-PUBLISHED docs; continue gracefully
    }
  }

  // 2. Query published jobs by exact slug
  if (cleanTarget) {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'jobs'),
          where('status', '==', 'PUBLISHED'),
          where('slug', '==', cleanTarget)
        )
      );
      for (const docSnap of snap.docs) {
        if (deletedJobIds.has(docSnap.id) || pausedJobIds.has(docSnap.id)) {
          continue;
        }
        const data = docSnap.data() as Omit<JobDoc, 'source' | 'requiredCerts'>;
        const normalized = normalizeJobToEgypt(data, docSnap.id, catalogById.get(docSnap.id));
        if (normalized) return normalized;
      }
    } catch {
      // Non-blocking fallback
    }
  }

  // 3. Fall back to active seeded catalog entries not deleted or paused
  const catalogMatch = SEED_JOBS.find(
    (s) =>
      (cleanTarget && (s.slug === cleanTarget || s.id === cleanTarget)) ||
      (cleanCampaignId && s.id === cleanCampaignId)
  );
  if (catalogMatch && !deletedJobIds.has(catalogMatch.id) && !pausedJobIds.has(catalogMatch.id)) {
    return seedToJobDoc(catalogMatch);
  }

  return null;
}

export async function fetchEmployerJobs(ownerUid: string): Promise<JobDoc[]> {
  const path = `jobs?ownerUid=${ownerUid}`;
  const catalogById = new Map<string, JobDoc>(
    SEED_JOBS.map((item) => [item.id, seedToJobDoc(item)])
  );
  try {
    const snap = await getDocs(query(collection(db, 'jobs'), where('ownerUid', '==', ownerUid)));
    return snap.docs.map((docSnap) => {
      const data = docSnap.data() as Omit<JobDoc, 'source'>;
      const normalized = normalizeJobToEgypt(data, docSnap.id, catalogById.get(docSnap.id));
      if (normalized) return normalized;
      return {
        ...data,
        id: docSnap.id,
        country: 'EG',
        salaryCurrency: !data.salaryCurrency || data.salaryCurrency === 'USD' ? 'L.E.' : data.salaryCurrency,
        source: 'firestore',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEmployerJob(
  ownerUid: string,
  input: JobInput,
  existingJob?: JobDoc | null
): Promise<JobDoc> {
  const jobId = sanitizeId(
    input.id || `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `jobs/${jobId}`;

  const salaryMin = Math.max(0, Math.round(Number(input.salaryMin) || 0));
  const salaryMax = Math.max(salaryMin, Math.round(Number(input.salaryMax) || salaryMin));
  const openings = Math.max(1, Math.min(500, Math.round(Number(input.openings) || 1)));

  const cleanTitle = input.title.trim().slice(0, 180);
  const cleanTitleAr = (input.titleAr ?? '').trim().slice(0, 220);
  const cleanCompany = input.companyName.trim().slice(0, 140);
  const cleanCompanyAr = (input.companyNameAr ?? '').trim().slice(0, 180);
  const cleanLocation = input.siteLocation.trim().slice(0, 120) || 'Cairo';
  const cleanCountry = 'EG';
  const cleanCurrency = (input.salaryCurrency && input.salaryCurrency !== 'USD' ? input.salaryCurrency : 'L.E.')
    .trim()
    .toUpperCase()
    .slice(0, 6);
  const cleanDescription = input.description.trim().slice(0, 2000);
  const cleanDescriptionAr = (input.descriptionAr ?? '').trim().slice(0, 2400);
  const cleanRequirements = input.requirements.trim().slice(0, 1500);
  const cleanRequirementsAr = (input.requirementsAr ?? '').trim().slice(0, 1800);
  const cleanNoticePeriod = input.noticePeriod.trim().slice(0, 80);
  const cleanNoticePeriodAr = (input.noticePeriodAr ?? '').trim().slice(0, 120);
  const cleanBenefits = input.benefits.trim().slice(0, 800);
  const cleanBenefitsAr = (input.benefitsAr ?? '').trim().slice(0, 1000);
  const cleanCompanyUrl = sanitizeCompanyUrl(input.companyUrl).slice(0, 300);
  const cleanDeadline = input.deadline.trim().slice(0, 40);
  const cleanScreening = input.screeningQuestion.trim().slice(0, 240);
  const cleanScreeningAr = (input.screeningQuestionAr ?? '').trim().slice(0, 300);
  const includeMonthlyPackage = input.includeMonthlyPackage !== false;
  const shareImageMode = normalizeShareImageMode(input.shareImageMode);
  const cleanShareImageUrl =
    shareImageMode === 'CUSTOM_IMAGE' ? sanitizeShareImageUrl(input.shareImageUrl) : '';
  const cleanShareImageWidth = cleanShareImageUrl
    ? Math.max(0, Math.min(6000, Math.round(Number(input.shareImageWidth) || 0)))
    : 0;
  const cleanShareImageHeight = cleanShareImageUrl
    ? Math.max(0, Math.min(6000, Math.round(Number(input.shareImageHeight) || 0)))
    : 0;

  try {
    const ref = doc(db, 'jobs', jobId);
    const snap = existingJob ? await getDoc(ref) : null;

    if (!snap || !snap.exists()) {
      const slug = `${slugify(cleanTitle)}-${jobId.slice(-4)}`;
      await setDoc(ref, {
        id: jobId,
        slug,
        ownerUid,
        companyName: cleanCompany,
        companyNameAr: cleanCompanyAr,
        categorySlug: input.categorySlug,
        title: cleanTitle,
        titleAr: cleanTitleAr,
        siteLocation: cleanLocation,
        country: cleanCountry,
        employmentType: input.employmentType,
        experienceLevel: input.experienceLevel,
        salaryMin,
        salaryMax,
        salaryCurrency: cleanCurrency,
        includeMonthlyPackage,
        accommodationProvided: Boolean(input.accommodationProvided),
        transportProvided: Boolean(input.transportProvided),
        isUrgent: Boolean(input.isUrgent),
        status: input.status,
        description: cleanDescription,
        descriptionAr: cleanDescriptionAr,
        requirements: cleanRequirements,
        requirementsAr: cleanRequirementsAr,
        noticePeriod: cleanNoticePeriod,
        noticePeriodAr: cleanNoticePeriodAr,
        benefits: cleanBenefits,
        benefitsAr: cleanBenefitsAr,
        companyUrl: cleanCompanyUrl,
        openings,
        deadline: cleanDeadline,
        screeningQuestion: cleanScreening,
        screeningQuestionAr: cleanScreeningAr,
        shareImageMode,
        shareImageUrl: cleanShareImageUrl,
        shareImageWidth: cleanShareImageWidth,
        shareImageHeight: cleanShareImageHeight,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void recordUserActivity({
        userUid: ownerUid,
        category: 'JOB_POST',
        title: `Created job post: ${cleanTitle}`,
        detail: `${cleanCompany} · ${cleanLocation} · ${input.status}`,
      });

      return {
        id: jobId,
        slug,
        ownerUid,
        companyName: cleanCompany,
        companyNameAr: cleanCompanyAr,
        categorySlug: input.categorySlug,
        title: cleanTitle,
        titleAr: cleanTitleAr,
        siteLocation: cleanLocation,
        country: cleanCountry,
        employmentType: input.employmentType,
        experienceLevel: input.experienceLevel,
        salaryMin,
        salaryMax,
        salaryCurrency: cleanCurrency,
        includeMonthlyPackage,
        accommodationProvided: Boolean(input.accommodationProvided),
        transportProvided: Boolean(input.transportProvided),
        isUrgent: Boolean(input.isUrgent),
        status: input.status,
        description: cleanDescription,
        descriptionAr: cleanDescriptionAr,
        requirements: cleanRequirements,
        requirementsAr: cleanRequirementsAr,
        noticePeriod: cleanNoticePeriod,
        noticePeriodAr: cleanNoticePeriodAr,
        benefits: cleanBenefits,
        benefitsAr: cleanBenefitsAr,
        companyUrl: cleanCompanyUrl,
        openings,
        deadline: cleanDeadline,
        screeningQuestion: cleanScreening,
        screeningQuestionAr: cleanScreeningAr,
        shareImageMode,
        shareImageUrl: cleanShareImageUrl,
        shareImageWidth: cleanShareImageWidth,
        shareImageHeight: cleanShareImageHeight,
        source: 'firestore',
      };
    }

    await updateDoc(ref, {
      title: cleanTitle,
      titleAr: cleanTitleAr,
      companyNameAr: cleanCompanyAr,
      categorySlug: input.categorySlug,
      siteLocation: cleanLocation,
      country: cleanCountry,
      employmentType: input.employmentType,
      experienceLevel: input.experienceLevel,
      salaryMin,
      salaryMax,
      includeMonthlyPackage,
      accommodationProvided: Boolean(input.accommodationProvided),
      transportProvided: Boolean(input.transportProvided),
      isUrgent: Boolean(input.isUrgent),
      status: input.status,
      description: cleanDescription,
      descriptionAr: cleanDescriptionAr,
      requirements: cleanRequirements,
      requirementsAr: cleanRequirementsAr,
      noticePeriod: cleanNoticePeriod,
      noticePeriodAr: cleanNoticePeriodAr,
      benefits: cleanBenefits,
      benefitsAr: cleanBenefitsAr,
      companyUrl: cleanCompanyUrl,
      openings,
      deadline: cleanDeadline,
      screeningQuestion: cleanScreening,
      screeningQuestionAr: cleanScreeningAr,
      shareImageMode,
      shareImageUrl: cleanShareImageUrl,
      shareImageWidth: cleanShareImageWidth,
      shareImageHeight: cleanShareImageHeight,
      updatedAt: serverTimestamp(),
    });
    void recordUserActivity({
      userUid: ownerUid,
      category: 'JOB_POST',
      title: `Updated job post: ${cleanTitle}`,
      detail: `${cleanCompany} · ${cleanLocation} · ${input.status}`,
    });

    const existingData = snap.data() as JobDoc;
    return {
      ...existingData,
      title: cleanTitle,
      titleAr: cleanTitleAr,
      companyNameAr: cleanCompanyAr,
      categorySlug: input.categorySlug,
      siteLocation: cleanLocation,
      country: cleanCountry,
      employmentType: input.employmentType,
      experienceLevel: input.experienceLevel,
      salaryMin,
      salaryMax,
      includeMonthlyPackage,
      accommodationProvided: Boolean(input.accommodationProvided),
      transportProvided: Boolean(input.transportProvided),
      isUrgent: Boolean(input.isUrgent),
      status: input.status,
      description: cleanDescription,
      descriptionAr: cleanDescriptionAr,
      requirements: cleanRequirements,
      requirementsAr: cleanRequirementsAr,
      noticePeriod: cleanNoticePeriod,
      noticePeriodAr: cleanNoticePeriodAr,
      benefits: cleanBenefits,
      benefitsAr: cleanBenefitsAr,
      companyUrl: cleanCompanyUrl,
      openings,
      deadline: cleanDeadline,
      screeningQuestion: cleanScreening,
      screeningQuestionAr: cleanScreeningAr,
      shareImageMode,
      shareImageUrl: cleanShareImageUrl,
      shareImageWidth: cleanShareImageWidth,
      shareImageHeight: cleanShareImageHeight,
      source: 'firestore',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateJobShareMedia(
  jobId: string,
  params: {
    shareImageMode: ShareImageMode;
    shareImageUrl: string;
    shareImageWidth?: number;
    shareImageHeight?: number;
  }
): Promise<void> {
  const path = `jobs/${jobId}`;
  const mode = normalizeShareImageMode(params.shareImageMode);
  const url = mode === 'CUSTOM_IMAGE' ? sanitizeShareImageUrl(params.shareImageUrl) : '';
  const width = url ? Math.max(0, Math.min(6000, Math.round(Number(params.shareImageWidth) || 0))) : 0;
  const height = url ? Math.max(0, Math.min(6000, Math.round(Number(params.shareImageHeight) || 0))) : 0;

  try {
    await updateDoc(doc(db, 'jobs', jobId), {
      shareImageMode: mode,
      shareImageUrl: url,
      shareImageWidth: width,
      shareImageHeight: height,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateJobStatus(jobId: string, status: JobStatus): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await updateDoc(doc(db, 'jobs', jobId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEmployerJob(jobId: string): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await deleteDoc(doc(db, 'jobs', jobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMyApplications(applicantUid: string): Promise<JobApplicationDoc[]> {
  const path = `applications?applicantUid=${applicantUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'applications'), where('applicantUid', '==', applicantUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as JobApplicationDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchEmployerApplications(jobOwnerUid: string): Promise<JobApplicationDoc[]> {
  const path = `applications?jobOwnerUid=${jobOwnerUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'applications'), where('jobOwnerUid', '==', jobOwnerUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as JobApplicationDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeMyApplications(
  applicantUid: string,
  onData: (apps: JobApplicationDoc[]) => void
): Unsubscribe {
  const path = `applications?applicantUid=${applicantUid}`;
  const q = query(collection(db, 'applications'), where('applicantUid', '==', applicantUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as JobApplicationDoc), id: d.id }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeEmployerApplications(
  jobOwnerUid: string,
  onData: (apps: JobApplicationDoc[]) => void
): Unsubscribe {
  const path = `applications?jobOwnerUid=${jobOwnerUid}`;
  const q = query(collection(db, 'applications'), where('jobOwnerUid', '==', jobOwnerUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as JobApplicationDoc), id: d.id }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function submitJobApplication(params: {
  job: JobDoc;
  applicantUid: string;
  applicantName: string;
  applicantEmail?: string;
  applicantArea?: string;
  applicantPhone?: string;
  applicantSpecialization: string;
  coverNote: string;
  expectedSalary: number;
  screeningAnswer: string;
  utmSource: string;
  resumeId?: string;
  resumeFileName?: string;
  hasStoredFile?: boolean;
}): Promise<JobApplicationDoc> {
  const appId = sanitizeId(`app_${params.job.id}_${params.applicantUid}`);
  const path = `applications/${appId}`;

  try {
    const ref = doc(db, 'applications', appId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const existingApp = existing.data() as JobApplicationDoc;
      await ensureInterviewMonitorFromApplication(existingApp, {
        area: params.applicantArea || params.job.siteLocation,
        mobileNo: params.applicantPhone || '',
      });
      return existingApp;
    }

    const cleanApplicantEmail = (params.applicantEmail || '').trim().slice(0, 200);
    const cleanResumeId = params.resumeId ? sanitizeId(params.resumeId) : '';
    const cleanResumeFileName = (params.resumeFileName || '').trim().slice(0, 180);
    const hasStoredFile = Boolean(cleanResumeId && params.hasStoredFile);

    const payload = {
      id: appId,
      jobId: params.job.id,
      jobTitle: params.job.title.trim().slice(0, 180),
      jobOwnerUid: params.job.ownerUid,
      companyName: params.job.companyName.trim().slice(0, 140),
      applicantUid: params.applicantUid,
      applicantName: params.applicantName.trim().slice(0, 120) || 'BuildHire Applicant',
      ...(cleanApplicantEmail ? { applicantEmail: cleanApplicantEmail } : {}),
      applicantSpecialization: params.applicantSpecialization.slice(0, 60) || 'SITE_ENGINEERING',
      coverNote: params.coverNote.trim().slice(0, 1000),
      expectedSalary: Math.max(0, Math.round(Number(params.expectedSalary) || 0)),
      screeningAnswer: params.screeningAnswer.trim().slice(0, 400),
      utmSource: (params.utmSource || 'direct').trim().slice(0, 60),
      status: 'SUBMITTED' as ApplicationStatus,
      ...(cleanResumeId ? { resumeId: cleanResumeId } : {}),
      ...(cleanResumeFileName ? { resumeFileName: cleanResumeFileName } : {}),
      ...(cleanResumeId ? { hasStoredFile } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    if (cleanResumeId && params.job.ownerUid && params.job.ownerUid !== 'seed-catalog') {
      void shareResumeWithEmployer(cleanResumeId, params.job.ownerUid).catch(() => undefined);
    }

    const createdApp: JobApplicationDoc = {
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
    await ensureInterviewMonitorFromApplication(createdApp, {
      area: params.applicantArea || params.job.siteLocation,
      mobileNo: params.applicantPhone || '',
    });
    void recordUserActivity({
      userUid: params.applicantUid,
      category: 'JOB_APPLICATION',
      title: `Submitted application: ${payload.jobTitle}`,
      detail: `${payload.companyName} · Expected: L.E. ${payload.expectedSalary.toLocaleString()} · Source: ${payload.utmSource}`,
    });
    return createdApp;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus,
  notificationContext?: {
    application: JobApplicationDoc;
    actorUid: string;
    actorName: string;
    employerNote?: string;
    locale?: EmailLocale;
  }
): Promise<NotificationDispatchOutcome | null> {
  const path = `applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  void syncInterviewMonitorFromPipelineStage(applicationId, status);

  if (
    notificationContext &&
    notificationContext.application.status !== status
  ) {
    return notifyCandidatePipelineStageChange({
      employerUid: notificationContext.actorUid,
      employerName: notificationContext.actorName,
      companyName: notificationContext.application.companyName,
      candidateUid: notificationContext.application.applicantUid,
      candidateName: notificationContext.application.applicantName,
      candidateEmail: notificationContext.application.applicantEmail,
      jobId: notificationContext.application.jobId,
      jobTitle: notificationContext.application.jobTitle,
      previousStage: notificationContext.application.status,
      newStage: status,
      employerNote: notificationContext.employerNote,
      locale: notificationContext.locale,
    });
  }

  return null;
}

export async function bulkUpdateApplicationStatus(params: {
  applications: JobApplicationDoc[];
  status: ApplicationStatus;
  actorUid: string;
  actorName: string;
  locale?: EmailLocale;
}): Promise<{ updatedCount: number; skippedCount: number }> {
  let updatedCount = 0;
  let skippedCount = 0;

  for (const app of params.applications) {
    if (app.status === params.status) {
      skippedCount++;
      continue;
    }
    await updateApplicationStatus(app.id, params.status, {
      application: app,
      actorUid: params.actorUid,
      actorName: params.actorName,
      locale: params.locale,
    });
    updatedCount++;
  }

  return { updatedCount, skippedCount };
}

export async function withdrawMyApplication(applicationId: string): Promise<void> {
  const path = `applications/${applicationId}`;
  try {
    await deleteDoc(doc(db, 'applications', applicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSavedJobs(ownerUid: string): Promise<SavedJobDoc[]> {
  const path = `savedJobs?ownerUid=${ownerUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'savedJobs'), where('ownerUid', '==', ownerUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as SavedJobDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveJobBookmark(
  ownerUid: string,
  job: JobDoc,
  note = ''
): Promise<SavedJobDoc> {
  const savedJobId = sanitizeId(`saved_${ownerUid}_${job.id}`);
  const path = `savedJobs/${savedJobId}`;

  const salaryMin = Math.max(0, Math.round(Number(job.salaryMin) || 0));
  const salaryMax = Math.max(salaryMin, Math.round(Number(job.salaryMax) || salaryMin));
  const cleanTitle = (job.title || '').trim().slice(0, 180);
  const cleanCompany = (job.companyName || '').trim().slice(0, 140);
  const cleanSlug = (job.slug || job.id || 'job').trim().slice(0, 160) || 'job';
  const cleanCategory = (job.categorySlug || 'site-civil-engineering').trim().slice(0, 120) || 'site-civil-engineering';
  const cleanLocation = (job.siteLocation || 'Cairo').trim().slice(0, 120) || 'Cairo';
  const cleanType = (job.employmentType || 'FULL_TIME').trim().slice(0, 60) || 'FULL_TIME';
  const cleanExp = (job.experienceLevel || 'MID').trim().slice(0, 60) || 'MID';
  const cleanCurrency = (job.salaryCurrency || 'L.E.').trim().slice(0, 10) || 'L.E.';
  const cleanNotice = (job.noticePeriod || '').trim().slice(0, 80);
  const cleanNote = note.trim().slice(0, 300);

  const payload: Omit<SavedJobDoc, 'createdAt' | 'updatedAt'> = {
    id: savedJobId,
    ownerUid: sanitizeId(ownerUid),
    jobId: sanitizeId(job.id),
    jobSlug: cleanSlug,
    jobTitle: cleanTitle.length >= 2 ? cleanTitle : 'Construction Role',
    companyName: cleanCompany.length >= 2 ? cleanCompany : 'BuildHire Partner',
    categorySlug: cleanCategory,
    siteLocation: cleanLocation,
    employmentType: cleanType,
    experienceLevel: cleanExp,
    salaryMin,
    salaryMax,
    salaryCurrency: cleanCurrency,
    includeMonthlyPackage: job.includeMonthlyPackage !== false,
    ...(cleanNotice ? { noticePeriod: cleanNotice } : {}),
    ...(cleanNote ? { note: cleanNote } : {}),
  };

  try {
    const ref = doc(db, 'savedJobs', savedJobId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        note: cleanNote,
        updatedAt: serverTimestamp(),
      });
      return {
        ...(existing.data() as SavedJobDoc),
        id: savedJobId,
        note: cleanNote,
      };
    }

    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSavedJobNote(savedJobId: string, note: string): Promise<void> {
  const path = `savedJobs/${savedJobId}`;
  try {
    await updateDoc(doc(db, 'savedJobs', savedJobId), {
      note: note.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeSavedJobById(savedJobId: string): Promise<void> {
  const path = `savedJobs/${savedJobId}`;
  try {
    await deleteDoc(doc(db, 'savedJobs', savedJobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeSavedJobBookmark(ownerUid: string, jobId: string): Promise<void> {
  const savedJobId = sanitizeId(`saved_${ownerUid}_${jobId}`);
  await removeSavedJobById(savedJobId);
}

export async function fetchSavedSearches(ownerUid: string): Promise<SavedSearchDoc[]> {
  const path = `savedSearches?ownerUid=${ownerUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'savedSearches'), where('ownerUid', '==', ownerUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as SavedSearchDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSavedSearch(
  ownerUid: string,
  input: Omit<SavedSearchDoc, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>
): Promise<SavedSearchDoc> {
  const searchId = sanitizeId(
    `search_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `savedSearches/${searchId}`;
  const rawName = input.name.trim().slice(0, 100);
  const cleanCity = (input.city || '').trim().slice(0, 120);
  const cleanMinSalary =
    typeof input.minSalary === 'number' && Number.isFinite(input.minSalary)
      ? Math.max(0, Math.min(10_000_000, Math.round(input.minSalary)))
      : 0;

  const clean: Omit<SavedSearchDoc, 'createdAt' | 'updatedAt'> = {
    id: searchId,
    ownerUid,
    name: rawName.length >= 2 ? rawName : 'Saved Job Alert',
    keyword: input.keyword.trim().slice(0, 120),
    categorySlug: input.categorySlug.slice(0, 120),
    country: input.country.slice(0, 10) || 'EG',
    ...(cleanCity ? { city: cleanCity } : {}),
    ...(cleanMinSalary > 0 ? { minSalary: cleanMinSalary } : {}),
    employmentType: input.employmentType.slice(0, 30),
    experienceLevel: input.experienceLevel.slice(0, 30),
    accommodationOnly: Boolean(input.accommodationOnly),
    emailAlerts: Boolean(input.emailAlerts),
  };

  try {
    await setDoc(doc(db, 'savedSearches', searchId), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavedSearchAlert(
  searchId: string,
  patch: Partial<
    Pick<
      SavedSearchDoc,
      | 'name'
      | 'keyword'
      | 'categorySlug'
      | 'city'
      | 'minSalary'
      | 'employmentType'
      | 'experienceLevel'
      | 'accommodationOnly'
      | 'emailAlerts'
    >
  >
): Promise<void> {
  const path = `savedSearches/${searchId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.name !== undefined) {
    const cleanName = patch.name.trim().slice(0, 100);
    payload.name = cleanName.length >= 2 ? cleanName : 'Saved Job Alert';
  }
  if (patch.keyword !== undefined) {
    payload.keyword = patch.keyword.trim().slice(0, 120);
  }
  if (patch.categorySlug !== undefined) {
    payload.categorySlug = patch.categorySlug.trim().slice(0, 120);
  }
  if (patch.city !== undefined) {
    payload.city = patch.city.trim().slice(0, 120);
  }
  if (patch.minSalary !== undefined) {
    payload.minSalary = Math.max(0, Math.min(10_000_000, Math.round(Number(patch.minSalary) || 0)));
  }
  if (patch.employmentType !== undefined) {
    payload.employmentType = patch.employmentType.trim().slice(0, 30);
  }
  if (patch.experienceLevel !== undefined) {
    payload.experienceLevel = patch.experienceLevel.trim().slice(0, 30);
  }
  if (patch.accommodationOnly !== undefined) {
    payload.accommodationOnly = Boolean(patch.accommodationOnly);
  }
  if (patch.emailAlerts !== undefined) {
    payload.emailAlerts = Boolean(patch.emailAlerts);
  }

  try {
    await updateDoc(doc(db, 'savedSearches', searchId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSavedSearchAlert(
  searchId: string,
  emailAlerts: boolean
): Promise<void> {
  const path = `savedSearches/${searchId}`;
  try {
    await updateDoc(doc(db, 'savedSearches', searchId), {
      emailAlerts,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedSearch(searchId: string): Promise<void> {
  const path = `savedSearches/${searchId}`;
  try {
    await deleteDoc(doc(db, 'savedSearches', searchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordShareEvent(params: {
  job: JobDoc;
  actorUid: string;
  platform: SharePlatform;
}): Promise<ShareEventDoc> {
  const eventId = sanitizeId(
    `share_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `shareEvents/${eventId}`;
  const utmSource = params.platform.toLowerCase();
  const payload = {
    id: eventId,
    jobId: params.job.id,
    jobOwnerUid: params.job.ownerUid,
    actorUid: params.actorUid,
    platform: params.platform,
    utmSource,
    utmMedium: 'social',
    utmCampaign: `job_${params.job.id}`.slice(0, 80),
  };

  try {
    await setDoc(doc(db, 'shareEvents', eventId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    void recordUserActivity({
      userUid: params.actorUid,
      category: 'JOB_POST',
      title: `Shared job via ${params.platform}`,
      detail: `${params.job.title} (${params.job.companyName})`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchShareEventsForOwner(jobOwnerUid: string): Promise<ShareEventDoc[]> {
  const path = `shareEvents?jobOwnerUid=${jobOwnerUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'shareEvents'), where('jobOwnerUid', '==', jobOwnerUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as ShareEventDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
