import type { PrimaryRole } from './firebase';

export const ADMIN_BOOTSTRAP_EMAIL_ADDRESS = 'hr.mecgegypt@gmail.com';

export type DangerResetScope =
  | 'reset_all_except_cms'
  | 'reset_jobs'
  | 'reset_job_seekers'
  | 'reset_employers'
  | 'reset_secrets'
  | 'reset_dropdowns'
  | 'reset_resumes_talents_profiles';

export interface DangerResetOption {
  scope: DangerResetScope;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  warningEn: string;
  warningAr: string;
  actionLabelEn: string;
  actionLabelAr: string;
  severity: 'CRITICAL' | 'HIGH';
  preservesCms: boolean;
  collections: string[];
}

export const DANGER_RESET_OPTIONS: DangerResetOption[] = [
  {
    scope: 'reset_all_except_cms',
    titleEn: 'Reset All Data Except CMS',
    titleAr: 'إعادة ضبط جميع البيانات باستثناء CMS',
    descriptionEn:
      'Wipes jobs, applicants, job seekers, employers, resumes, talent profiles, interviews, activity metrics, dropdown overrides, and secrets while keeping CMS pages, branding, menus, blog posts, and admin access intact.',
    descriptionAr:
      'يمسح الوظائف والطلبات والباحثين عن عمل وأصحاب العمل والسير الذاتية والمقابلات وإحصائيات المنصة والقوائم والأسرار مع الإبقاء على صفحات CMS والهوية والقوائم والمدونة وحسابات المدير.',
    warningEn:
      'Preserves CMS content (cmsPages, cmsContent, branding, menus, blog, newsletterSubscribers, cmsFormSubmissions) and admin accounts. All operational data in Firestore will be wiped.',
    warningAr:
      'يحتفظ بمحتوى نظام إدارة المحتوى (الصفحات والهوية والقوائم والمدونة والنشرات) وحسابات المدير. سيتم حذف جميع البيانات التشغيلية الأخرى من Firestore.',
    actionLabelEn: 'Reset All Non-CMS Data',
    actionLabelAr: 'إعادة ضبط كل البيانات عدا CMS',
    severity: 'CRITICAL',
    preservesCms: true,
    collections: [
      'jobs',
      'applications',
      'savedJobs',
      'savedSearches',
      'shareEvents',
      'jobInvitations',
      'interviewMonitors',
      'interviewSalarySummaries',
      'screeningReports',
      'emailNotifications',
      'messageThreads',
      'resumes',
      'employerResumes',
      'resumeBankExtractions',
      'seekerProfiles',
      'employerCompanies',
      'users (non-admin)',
      'assessmentAttempts',
      'assessmentCertificates',
      'platformMetrics',
      'platformSettings',
      'adminSecrets',
      'siteConfig/dropdowns',
      'siteConfig/catalogModeration',
      'userActivityLogs (non-admin)',
    ],
  },
  {
    scope: 'reset_jobs',
    titleEn: 'Reset Job Data',
    titleAr: 'إعادة ضبط بيانات الوظائف',
    descriptionEn:
      'Deletes all posted jobs, applications, saved jobs, saved searches, share analytics, invitations, screening reports, interview monitor logs, and hiring messages from Firestore.',
    descriptionAr:
      'يحذف جميع الوظائف المنشورة وطلبات التوظيف والوظائف المحفوظة وعمليات البحث وإحصائيات المشاركة والدعوات وتقارير الفحص وسجل المقابلات ورسائل التوظيف من Firestore.',
    warningEn:
      'All employer job postings, candidate applications, interview monitor entries, and pipeline messages will be permanently removed from Firestore.',
    warningAr:
      'سيتم حذف جميع إعلانات الوظائف وطلبات المتقدمين وسجلات المقابلات ومحادثات التوظيف نهائياً من Firestore.',
    actionLabelEn: 'Reset Job Data',
    actionLabelAr: 'إعادة ضبط بيانات الوظائف',
    severity: 'HIGH',
    preservesCms: true,
    collections: [
      'jobs',
      'applications',
      'savedJobs',
      'savedSearches',
      'shareEvents',
      'jobInvitations',
      'interviewMonitors',
      'interviewSalarySummaries',
      'screeningReports',
      'emailNotifications',
      'messageThreads',
    ],
  },
  {
    scope: 'reset_job_seekers',
    titleEn: 'Reset Job Seekers Data',
    titleAr: 'إعادة ضبط بيانات الباحثين عن عمل',
    descriptionEn:
      'Removes all non-admin job seeker user accounts, seeker profiles, uploaded seeker resumes, applications, saved items, assessment attempts/certificates, and resets catalog moderation.',
    descriptionAr:
      'يحذف حسابات الباحثين عن عمل (غير المديرين) وملفاتهم الشخصية وسيرهم الذاتية وطلباتهم والوظائف المحفوظة ومحاولات الاختبارات والشهادات ويعيد ضبط الإشراف.',
    warningEn:
      'Admin accounts are protected and preserved. All job seeker profiles, CVs, applications, and assessment records will be deleted from Firestore.',
    warningAr:
      'تظل حسابات المديرين محمية بالكامل. سيتم حذف جميع حسابات وملفات الباحثين عن عمل وسيرهم الذاتية وطلباتهم وشهاداتهم من Firestore.',
    actionLabelEn: 'Reset Job Seekers Data',
    actionLabelAr: 'إعادة ضبط بيانات الباحثين',
    severity: 'HIGH',
    preservesCms: true,
    collections: [
      'users (JOB_SEEKER)',
      'seekerProfiles',
      'resumes',
      'applications',
      'savedJobs',
      'savedSearches',
      'jobInvitations',
      'assessmentAttempts',
      'assessmentCertificates',
      'userActivityLogs (non-admin)',
      'siteConfig/catalogModeration',
    ],
  },
  {
    scope: 'reset_employers',
    titleEn: "Reset Employers' Data",
    titleAr: 'إعادة ضبط بيانات أصحاب العمل',
    descriptionEn:
      'Removes all non-admin employer user accounts, verified/pending companies, employer job postings, manual Resume Bank uploads, screening reports, interview records, and employer threads.',
    descriptionAr:
      'يحذف حسابات أصحاب العمل (غير المديرين) وملفات الشركات وإعلانات الوظائف وملفات بنك السير الذاتية المرفوعة يدوياً وتقارير الفحص وسجلات المقابلات والمحادثات.',
    warningEn:
      'Admin accounts remain protected. All employer companies, posted jobs, Resume Bank uploads, and interview monitors will be deleted from Firestore.',
    warningAr:
      'تظل حسابات المديرين محمية. سيتم حذف جميع ملفات الشركات والوظائف وبنك السير الذاتية للموارد البشرية وسجل المقابلات من Firestore.',
    actionLabelEn: "Reset Employers' Data",
    actionLabelAr: 'إعادة ضبط بيانات أصحاب العمل',
    severity: 'HIGH',
    preservesCms: true,
    collections: [
      'users (EMPLOYER)',
      'employerCompanies',
      'jobs',
      'employerResumes',
      'resumeBankExtractions',
      'screeningReports',
      'jobInvitations',
      'interviewMonitors',
      'interviewSalarySummaries',
      'emailNotifications',
      'messageThreads',
      'userActivityLogs (EMPLOYER)',
    ],
  },
  {
    scope: 'reset_secrets',
    titleEn: 'Reset Secrets Data',
    titleAr: 'إعادة ضبط بيانات الأسرار والمتغيرات',
    descriptionEn:
      'Deletes all persisted API keys and SMTP/OAuth/AI secret overrides stored in Firestore and restores active server environment variables to boot defaults.',
    descriptionAr:
      'يحذف جميع مفاتيح API وإعدادات البريد وOAuth والذكاء الاصطناعي المحفوظة في Firestore ويعيد متغيرات الخادم إلى القيم الافتراضية.',
    warningEn:
      'All custom and overridden secrets (RESEND_API_KEY, SMTP_*, LINKEDIN_CLIENT_SECRET, ANTHROPIC_API_KEY, GEMINI_API_KEY, EMAIL_WEBHOOK_URL) in Firestore will be cleared.',
    warningAr:
      'سيتم مسح جميع الأسرار والتخصيصات المحفوظة في Firestore وإعادة الخادم إلى القيم الأساسية عند التشغيل.',
    actionLabelEn: 'Reset Secrets Data',
    actionLabelAr: 'إعادة ضبط بيانات الأسرار',
    severity: 'HIGH',
    preservesCms: true,
    collections: ['adminSecrets', 'server runtime overrides'],
  },
  {
    scope: 'reset_dropdowns',
    titleEn: 'Reset All Drop-Down Lists',
    titleAr: 'إعادة ضبط جميع القوائم المنسدلة',
    descriptionEn:
      'Restores every editable dropdown list (cities, specializations, categories, certifications, employment types, experience levels, availability, skills, and interview job titles) back to factory defaults in Firestore.',
    descriptionAr:
      'يعيد جميع القوائم المنسدلة (المدن والتخصصات والفئات والشهادات وأنواع العمل والخبرة والتفرغ والمهارات ومسميات المقابلات) إلى الإعدادات الافتراضية في Firestore.',
    warningEn:
      'Any custom options added or edited in Dropdown Lists (including Interview Monitor job titles) will be replaced with the built-in default catalog.',
    warningAr:
      'سيتم استبدال أي خيارات مخصصة أو معدلة في القوائم المنسدلة (بما في ذلك مسميات وظائف المقابلات) بالقائمة الافتراضية الأصلية.',
    actionLabelEn: 'Reset Drop-Down Lists',
    actionLabelAr: 'إعادة ضبط القوائم المنسدلة',
    severity: 'HIGH',
    preservesCms: true,
    collections: ['siteConfig/dropdowns', 'jobCategories', 'skills', 'certifications'],
  },
  {
    scope: 'reset_resumes_talents_profiles',
    titleEn: 'Reset Resumes, Talents, and Profiles',
    titleAr: 'إعادة ضبط السير الذاتية والمواهب والملفات',
    descriptionEn:
      'Deletes all seeker CVs (and binary file chunks), manual employer Resume Bank CVs, structured Excel extraction rows, seeker talent directory profiles, and resets catalog moderation filters.',
    descriptionAr:
      'يحذف جميع السير الذاتية للباحثين ومرفقاتها وملفات بنك السير الذاتية المرفوعة يدوياً وجداول الاستخراج وملفات دليل المواهب ويعيد ضبط قيود الظهور في Firestore.',
    warningEn:
      'User login accounts remain intact, while all CV files, binary chunks, extraction rows, and talent directory profiles are removed from Firestore.',
    warningAr:
      'تبقى حسابات تسجيل الدخول كما هي، بينما يتم حذف جميع ملفات السير الذاتية وصفوف الاستخراج وملفات دليل المواهب من Firestore.',
    actionLabelEn: 'Reset Resumes & Profiles',
    actionLabelAr: 'إعادة ضبط السير والملفات',
    severity: 'HIGH',
    preservesCms: true,
    collections: [
      'resumes',
      'employerResumes',
      'resumeBankExtractions',
      'seekerProfiles',
      'siteConfig/catalogModeration',
    ],
  },
];

export function canAccessDangerousAdminSection(params: {
  isAdmin: boolean;
  effectiveRole: PrimaryRole | null | undefined;
}): boolean {
  return Boolean(params.isAdmin && params.effectiveRole === 'ADMIN');
}

export function getDangerResetOption(scope: DangerResetScope): DangerResetOption {
  const found = DANGER_RESET_OPTIONS.find((item) => item.scope === scope);
  if (!found) {
    throw new Error(`Unknown danger reset scope: ${scope}`);
  }
  return found;
}

export function isProtectedAdminUser(params: {
  uid: string;
  actorUid: string;
  primaryRole?: string | null;
  email?: string | null;
  adminUids?: ReadonlySet<string>;
}): boolean {
  if (!params.uid) return true;
  if (params.uid === params.actorUid) return true;
  if (params.primaryRole === 'ADMIN') return true;
  if (
    params.email &&
    params.email.trim().toLowerCase() === ADMIN_BOOTSTRAP_EMAIL_ADDRESS.toLowerCase()
  ) {
    return true;
  }
  if (params.adminUids?.has(params.uid)) return true;
  return false;
}
