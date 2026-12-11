import { getEgyptCityLabel } from '../data/egyptLocations';
import type { Lang } from '../data/productPlan';
import { getDropdownOptionLabel, type EditableDropdownOption } from './dropdownCatalog';

export interface JobTranslatableFields {
  title: string;
  companyName: string;
  description: string;
  requirements: string;
  benefits: string;
  noticePeriod: string;
  screeningQuestion: string;
}

export type PartialJobTranslation = Partial<JobTranslatableFields>;

export interface JobLocalizationSource {
  id: string;
  title: string;
  companyName: string;
  siteLocation: string;
  country: string;
  description?: string;
  requirements?: string;
  benefits?: string;
  noticePeriod?: string;
  screeningQuestion?: string;
  source?: 'firestore' | 'catalog';
  titleAr?: string;
  companyNameAr?: string;
  descriptionAr?: string;
  requirementsAr?: string;
  benefitsAr?: string;
  noticePeriodAr?: string;
  screeningQuestionAr?: string;
}

export interface LocalizedJobFields extends JobTranslatableFields {
  location: string;
  cityLabel: string;
  countryLabel: string;
}

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;
const LATIN_CHAR_REGEX = /[A-Za-z]/;
const CLIENT_TRANSLATION_STORAGE_KEY = 'buildhire_job_translations_v1';
const MAX_LOCAL_CACHE_ENTRIES = 200;

export function containsArabicScript(value: string | undefined): boolean {
  return Boolean(value && ARABIC_CHAR_REGEX.test(value));
}

export function containsLatinScript(value: string | undefined): boolean {
  return Boolean(value && LATIN_CHAR_REGEX.test(value));
}

export function needsTranslationForLang(value: string | undefined, targetLang: Lang): boolean {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return false;
  if (targetLang === 'ar') {
    return containsLatinScript(trimmed) && !containsArabicScript(trimmed);
  }
  return containsArabicScript(trimmed);
}

export function formatLocalizedCountry(countryCode: string | undefined, lang: Lang): string {
  const normalized = (countryCode ?? 'EG').trim().toUpperCase();
  if (!normalized || normalized === 'EG' || normalized === 'EGYPT') {
    return lang === 'ar' ? 'مصر' : 'Egypt';
  }
  return countryCode?.trim() || (lang === 'ar' ? 'مصر' : 'Egypt');
}

export function formatLocalizedLocation(
  siteLocation: string,
  country: string | undefined,
  lang: Lang,
  cityOptions?: EditableDropdownOption[]
): string {
  const fallbackCity = getEgyptCityLabel(siteLocation, lang);
  const cityLabel =
    cityOptions && cityOptions.length > 0
      ? getDropdownOptionLabel(cityOptions, siteLocation, lang, fallbackCity)
      : fallbackCity;
  const countryLabel = formatLocalizedCountry(country, lang);
  return lang === 'ar' ? `${cityLabel}، ${countryLabel}` : `${cityLabel}, ${countryLabel}`;
}

export const SEED_COMPANY_ARABIC: Record<string, string> = {
  'al-bina civil contracting': 'شركة البناء للمقاولات المدنية',
  'meridian mep systems': 'ميريديان لأنظمة الأعمال الكهروميكانيكية',
  'nile delta infrastructure': 'دلتا النيل للبنية التحتية',
  'apex industrial builders': 'أبيكس للإنشاءات الصناعية',
  'horizon engineering consultancy': 'هورايزون للاستشارات الهندسية',
  'middle east contracting group (mecg)': 'مجموعة الشرق الأوسط للمقاولات (MECG)',
  'middle east contracting group': 'مجموعة الشرق الأوسط للمقاولات',
  'buildhire construction group': 'مجموعة بيلد هاير للإنشاءات',
};

export const COMMON_JOB_TITLES_AR: Record<string, string> = {
  'procurement manager': 'مدير المشتريات',
  'senior procurement manager': 'مدير مشتريات أول',
  'procurement specialist': 'أخصائي مشتريات',
  'procurement engineer': 'مهندس مشتريات',
  'procurement officer': 'مسؤول مشتريات',
  'supply chain manager': 'مدير سلسلة الإمداد',
  'senior site civil engineer': 'مهندس موقع مدني أول',
  'site civil engineer': 'مهندس موقع مدني',
  'civil site engineer': 'مهندس موقع مدني',
  'site engineer': 'مهندس موقع',
  'project manager': 'مدير مشروع',
  'construction project manager': 'مدير مشاريع إنشائية',
  'technical office engineer': 'مهندس مكتب فني',
  'quantity surveyor': 'مهندس حصر كميات',
  'planning engineer': 'مهندس تخطيط',
  'cost control engineer': 'مهندس مراقبة تكاليف',
  'qa/qc engineer': 'مهندس ضمان ومراقبة جودة',
  'hse engineer': 'مهندس سلامة وصحة مهنية',
  'hse officer': 'مسؤول سلامة وصحة مهنية',
  'safety officer': 'مسؤول سلامة مهنية',
  'mep engineer': 'مهندس أعمال كهروميكانيكية (MEP)',
  'electrical site engineer': 'مهندس كهرباء موقع',
  'mechanical site engineer': 'مهندس ميكانيكا موقع',
  'hr manager': 'مدير الموارد البشرية',
  'hr specialist': 'أخصائي موارد بشرية',
  'human resources specialist': 'أخصائي موارد بشرية',
  'senior accountant': 'محاسب أول',
  'project accountant': 'محاسب مشاريع',
  'site accountant': 'محاسب موقع',
  'financial manager': 'مدير مالي',
  'administrative assistant': 'مساعد إداري',
  'document controller': 'مسؤول ضبط المستندات',
  'office boy': 'عامل خدمات مكتبية وضيافة',
  'tower crane operator': 'مشغل رافعة برجية',
  'site foreman': 'مراقب موقع',
};

const COMMON_NOTICE_PERIODS_AR: Record<string, string> = {
  immediate: 'فوري',
  'immediately': 'فوري',
  'immediate / max 15 days': 'فوري / بحد أقصى 15 يوماً',
  '15 days': '15 يوماً',
  '15 days notice': 'فترة إشعار 15 يوماً',
  '15 - 30 days': '15 – 30 يوماً',
  '15 – 30 days': '15 – 30 يوماً',
  '15 to 30 days': '15 – 30 يوماً',
  '30 days': '30 يوماً',
  '30 days notice': 'فترة إشعار 30 يوماً',
  '45 days': '45 يوماً',
  '60 days': '60 يوماً',
  '60 days notice': 'فترة إشعار 60 يوماً',
  '1 month': 'شهر واحد',
  '1 month notice': 'فترة إشعار شهر واحد',
  '2 months': 'شهران',
  'negotiable': 'قابل للتفاوض',
};

export const SEED_JOB_ARABIC_BY_ID: Record<string, PartialJobTranslation> = {
  'job-01': {
    title: 'مهندس موقع مدني أول',
    companyName: 'شركة البناء للمقاولات المدنية',
    description:
      'تعلن شركة البناء للمقاولات المدنية عن حاجتها إلى مهندس موقع مدني أول لإدارة حزمة التنفيذ في العاصمة الإدارية الجديدة، ومتابعة الأعمال الخرسانية والإنشائية اليومية، والتنسيق مع فرق الموقع والالتزام بمعايير الجودة QA/QC.',
    screeningQuestion:
      'أكد سريان الشهادات المطلوبة (PMP، OSHA-30) وأقرب تاريخ متاح للالتحاق بالعمل.',
  },
  'job-02': {
    title: 'مشرف موقع أعمال كهروميكانيكية (تكييف ومياه مبردة)',
    companyName: 'ميريديان لأنظمة الأعمال الكهروميكانيكية',
    description:
      'تعلن ميريديان لأنظمة الأعمال الكهروميكانيكية عن حاجتها إلى مشرف موقع MEP لمتابعة تنفيذ أنظمة التكييف المركزي والمياه المبردة في القاهرة الجديدة، وضبط جودة التركيبات والاختبارات اليومية.',
    screeningQuestion:
      'أكد سريان شهادة السلامة (OSHA-30) وأقرب تاريخ متاح للالتحاق بالعمل.',
  },
  'job-03': {
    title: 'مشغل رافعة برجية معتمد',
    companyName: 'دلتا النيل للبنية التحتية',
    description:
      'تطلب شركة دلتا النيل للبنية التحتية مشغل رافعة برجية معتمد للعمل في مواقع القاهرة الجديدة، وتنفيذ عمليات الرفع الآمن اليومية والتنسيق مع فرق التصبين وفحص السلامة.',
    screeningQuestion:
      'أكد سريان رخصة تشغيل الرافعات (NCCCO) وشهادة OSHA-30 وأقرب موعد للبدء.',
  },
  'job-04': {
    title: 'مسؤول سلامة وصحة مهنية بالموقع (HSE)',
    companyName: 'أبيكس للإنشاءات الصناعية',
    description:
      'تعلن أبيكس للإنشاءات الصناعية عن حاجتها إلى مسؤول سلامة وصحة مهنية في موقع العين السخنة لمتابعة تصاريح العمل، والتفتيش الميداني اليومي، وضمان الالتزام بمعايير السلامة.',
    screeningQuestion:
      'أكد سريان شهادة NEBOSH IGC وOSHA-30 وأقرب موعد متاح للانضمام.',
  },
  'job-05': {
    title: 'منسق نمذجة معلومات البناء Revit BIM (إنشائي وMEP)',
    companyName: 'هورايزون للاستشارات الهندسية',
    description:
      'تبحث هورايزون للاستشارات الهندسية عن منسق Revit BIM في الشيخ زايد لإدارة تنسيق الموديلات الإنشائية والكهروميكانيكية وكشف التعارضات وضبط جودة المخرجات الهندسية.',
    screeningQuestion:
      'أكد سريان شهادة PMP وخبرتك في تنسيق Revit BIM وأقرب موعد للالتحاق.',
  },
  'job-06': {
    title: 'مهندس تخطيط وجدولة مشاريع (Primavera P6)',
    companyName: 'شركة البناء للمقاولات المدنية',
    description:
      'تعلن شركة البناء للمقاولات المدنية عن وظيفة مهندس تخطيط وجدولة بمشروع العلمين الجديدة لإعداد ومتابعة الجداول الزمنية على Primavera P6 وتقارير التقدم والمستخلصات.',
    screeningQuestion:
      'أكد سريان شهادة PMP وخبرتك في Primavera P6 وأقرب تاريخ متاح للبدء.',
  },
  'job-07': {
    title: 'مساعد إداري ومكتبي — عمليات الموقع والمقر الرئيسي',
    companyName: 'هورايزون للاستشارات الهندسية',
    description:
      'تعلن هورايزون للاستشارات الهندسية عن حاجتها إلى مساعد إداري ومكتبي في القاهرة لدعم العمليات اليومية، وضبط المراسلات والملفات، والتنسيق بين المقر الرئيسي والمواقع.',
    screeningQuestion:
      'أكد خبرتك في الإدارة المكتبية وبرامج الأوفيس وأقرب تاريخ متاح للبدء.',
  },
  'job-08': {
    title: 'أخصائي موارد بشرية وتعبئة العمالة بالمواقع',
    companyName: 'أبيكس للإنشاءات الصناعية',
    description:
      'تطلب أبيكس للإنشاءات الصناعية أخصائي موارد بشرية في العاشر من رمضان لإدارة شؤون العاملين وتعبئة الفرق الميدانية ومتابعة الحضور والرواتب والالتزام بقانون العمل.',
    screeningQuestion:
      'أكد سريان شهادة SHRM-CP وخبرتك في موارد بشرية المقاولات وأقرب موعد للالتحاق.',
  },
  'job-09': {
    title: 'محاسب مشاريع إنشائية (مستخلصات وذمم دائنة)',
    companyName: 'دلتا النيل للبنية التحتية',
    description:
      'تعلن دلتا النيل للبنية التحتية عن حاجتها إلى محاسب مشاريع في الإسكندرية لمراجعة مستخلصات مقاولي الباطن، ومتابعة الذمم الدائنة، وإعداد التقارير المالية والتسويات.',
    screeningQuestion:
      'أكد سريان شهادة CMA / ACCA وخبرتك في محاسبة المقاولات وأقرب موعد للبدء.',
  },
  'job-10': {
    title: 'مسؤول مشتريات وعقود باطن للمشاريع الإنشائية',
    companyName: 'شركة البناء للمقاولات المدنية',
    description:
      'تعلن شركة البناء للمقاولات المدنية عن حاجتها إلى مسؤول مشتريات في القاهرة لإدارة طلبات عروض الأسعار، والتفاوض مع الموردين ومقاولي الباطن، ومتابعة التوريدات للمواقع.',
    screeningQuestion:
      'أكد سريان شهادة CIPS-L4 وخبرتك في مشتريات المقاولات وأقرب موعد للالتحاق.',
  },
  'job-11': {
    title: 'عامل خدمات مكتبية وضيافة بالموقع (أوفيس بوي)',
    companyName: 'دلتا النيل للبنية التحتية',
    description:
      'تعلن دلتا النيل للبنية التحتية عن حاجتها إلى عامل خدمات مكتبية وضيافة في القاهرة الجديدة لتنظيم أعمال الضيافة اليومية، والمراسلات الداخلية، ودعم مكتب الموقع.',
    screeningQuestion:
      'أكد خبرتك السابقة في الخدمات المكتبية وأقرب تاريخ متاح للبدء.',
  },
  'job-12': {
    title: 'فني كهرباء صناعية مرخص (جهد عالٍ ومنخفض HV/LV)',
    companyName: 'ميريديان لأنظمة الأعمال الكهروميكانيكية',
    description:
      'تطلب ميريديان لأنظمة الأعمال الكهروميكانيكية فني كهرباء صناعية في السويس لتنفيذ وصيانة شبكات الجهد العالي والمنخفض واللوحات الكهربائية وفق معايير السلامة.',
    screeningQuestion:
      'أكد سريان شهادتي OSHA-30 وCSCS-CARD وأقرب تاريخ متاح للالتحاق.',
  },
  'job-13': {
    title: 'فني لحام هيكلي وأنابيب معتمد 6G',
    companyName: 'أبيكس للإنشاءات الصناعية',
    description:
      'تعلن أبيكس للإنشاءات الصناعية عن حاجتها إلى فني لحام هيكلي وأنابيب 6G في بورسعيد لتنفيذ أعمال اللحام المعتمدة والالتزام باختبارات الجودة والسلامة الميدانية.',
    screeningQuestion:
      'أكد سريان شهادة OSHA-30 واعتماد اللحام 6G وأقرب موعد للبدء.',
  },
  'job-14': {
    title: 'رسام مخططات تنفيذية (AutoCAD Shop Drawing)',
    companyName: 'هورايزون للاستشارات الهندسية',
    description:
      'تعلن هورايزون للاستشارات الهندسية عن حاجتها إلى رسام AutoCAD في الجيزة لإعداد المخططات التنفيذية والرسومات الهندسية التفصيلية ومطابقتها مع متطلبات الموقع.',
    screeningQuestion:
      'أكد خبرتك في إعداد لوحات Shop Drawing على AutoCAD وأقرب تاريخ متاح للبدء.',
  },
  'job-15': {
    title: 'مهندس حصر كميات وتسعير مناقصات',
    companyName: 'شركة البناء للمقاولات المدنية',
    description:
      'تطلب شركة البناء للمقاولات المدنية مهندس حصر كميات وتسعير في العاصمة الإدارية الجديدة لإعداد جداول الكميات BOQ، ومراجعة المستخلصات والمطالبات وتقييم تكاليف المناقصات.',
    screeningQuestion:
      'أكد سريان شهادة PMP وخبرتك في حصر الكميات والمناقصات وأقرب موعد للبدء.',
  },
  'job-16': {
    title: 'مراقب عام أعمال خرسانة وشدات معدنية',
    companyName: 'دلتا النيل للبنية التحتية',
    description:
      'تعلن دلتا النيل للبنية التحتية عن حاجتها إلى مراقب عام أعمال خرسانة وشدات في 6 أكتوبر للإشراف الميداني على فرق الصب والنجارة والحدادة وضبط الجودة والجدول الزمني.',
    screeningQuestion:
      'أكد سريان شهادة OSHA-30 وخبرتك في أعمال الخرسانة وأقرب تاريخ متاح للبدء.',
  },
  'job-17': {
    title: 'محاسب مالي ومرتبات مواقع',
    companyName: 'ميريديان لأنظمة الأعمال الكهروميكانيكية',
    description:
      'تعلن ميريديان لأنظمة الأعمال الكهروميكانيكية عن حاجتها إلى محاسب مالي ومرتبات في الإسماعيلية لإدارة كشوف رواتب المواقع، والقيود اليومية، والمطابقات المالية.',
    screeningQuestion:
      'أكد سريان شهادة CMA / ACCA وخبرتك في الرواتب ومحاسبة المواقع وأقرب موعد للبدء.',
  },
  'job-18': {
    title: 'أخصائي توظيف تقني وهندسي (حرف ومهندسون)',
    companyName: 'شركة البناء للمقاولات المدنية',
    description:
      'تبحث شركة البناء للمقاولات المدنية عن أخصائي توظيف في القاهرة لاستقطاب وتقييم المهندسين والفنيين المهرة وإدارة مقابلات التوظيف وخطط التعيين للمشاريع.',
    screeningQuestion:
      'أكد سريان شهادة SHRM-CP وخبرتك في التوظيف الهندسي وأقرب موعد للبدء.',
  },
  'job-19': {
    title: 'مسؤول مشتريات خامات ومواد MEP وحديد',
    companyName: 'أبيكس للإنشاءات الصناعية',
    description:
      'تعلن أبيكس للإنشاءات الصناعية عن حاجتها إلى مسؤول مشتريات مواد MEP وحديد في المنصورة لإصدار طلبات الشراء، ومقارنة الموردين، ومتابعة التوريد لمواقع التنفيذ.',
    screeningQuestion:
      'أكد سريان شهادة CIPS-L4 وخبرتك في شراء خامات البناء وأقرب موعد للبدء.',
  },
  'job-20': {
    title: 'مساعد إداري تنفيذي لمكتب إدارة المشاريع (PMO)',
    companyName: 'هورايزون للاستشارات الهندسية',
    description:
      'تعلن هورايزون للاستشارات الهندسية عن حاجتها إلى مساعد إداري تنفيذي لمكتب إدارة المشاريع PMO في الغردقة لتنسيق التقارير والاجتماعات وضبط المراسلات والوثائق.',
    screeningQuestion:
      'أكد خبرتك في دعم مكاتب إدارة المشاريع PMO وأقرب تاريخ متاح للبدء.',
  },
};

export function translateNoticePeriodDeterministically(
  rawNotice: string | undefined,
  lang: Lang
): string {
  const trimmed = (rawNotice ?? '').trim();
  if (!trimmed || lang !== 'ar') return trimmed;
  if (containsArabicScript(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
  const exact = COMMON_NOTICE_PERIODS_AR[lower];
  if (exact) return exact;

  const rangeDays = lower.match(/^(\d+)\s*[–-]\s*(\d+)\s*days?(\s*notice)?$/);
  if (rangeDays) {
    return `${rangeDays[1]} – ${rangeDays[2]} يوماً`;
  }

  const singleDays = lower.match(/^(\d+)\s*days?(\s*notice)?$/);
  if (singleDays) {
    return `فترة إشعار ${singleDays[1]} يوماً`;
  }

  const singleWeeks = lower.match(/^(\d+)\s*weeks?(\s*notice)?$/);
  if (singleWeeks) {
    return `${singleWeeks[1]} أسابيع`;
  }

  const singleMonths = lower.match(/^(\d+)\s*months?(\s*notice)?$/);
  if (singleMonths) {
    return `${singleMonths[1]} أشهر`;
  }

  return trimmed;
}

export function translateCompanyNameDeterministically(
  rawCompany: string | undefined,
  lang: Lang
): string {
  const trimmed = (rawCompany ?? '').trim();
  if (!trimmed || lang !== 'ar') return trimmed;
  if (containsArabicScript(trimmed)) return trimmed;
  return SEED_COMPANY_ARABIC[trimmed.toLowerCase()] ?? trimmed;
}

export function translateJobTitleDeterministically(
  rawTitle: string | undefined,
  lang: Lang
): string {
  const trimmed = (rawTitle ?? '').trim();
  if (!trimmed || lang !== 'ar') return trimmed;
  if (containsArabicScript(trimmed)) return trimmed;
  return COMMON_JOB_TITLES_AR[trimmed.toLowerCase()] ?? trimmed;
}

export function computeJobContentFingerprint(
  job: Pick<
    JobLocalizationSource,
    'title' | 'companyName' | 'description' | 'requirements' | 'benefits' | 'noticePeriod' | 'screeningQuestion'
  >,
  targetLang: Lang
): string {
  const payload = JSON.stringify([
    targetLang,
    job.title || '',
    job.companyName || '',
    job.description || '',
    job.requirements || '',
    job.benefits || '',
    job.noticePeriod || '',
    job.screeningQuestion || '',
  ]);
  let hash1 = 2166136261;
  let hash2 = 5381;
  for (let i = 0; i < payload.length; i += 1) {
    const code = payload.charCodeAt(i);
    hash1 ^= code;
    hash1 = Math.imul(hash1, 16777619);
    hash2 = Math.imul(hash2, 33) ^ code;
  }
  return `${targetLang}-${(hash1 >>> 0).toString(36)}-${(hash2 >>> 0).toString(36)}`;
}

const memoryTranslationCache = new Map<string, PartialJobTranslation>();
let storageLoaded = false;

function ensureClientCacheLoaded(): void {
  if (storageLoaded) return;
  storageLoaded = true;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(CLIENT_TRANSLATION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, PartialJobTranslation>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [key, value] of Object.entries(parsed)) {
      if (value && typeof value === 'object') {
        memoryTranslationCache.set(key, value);
      }
    }
  } catch {
    // Ignore storage corruption
  }
}

function persistClientCache(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const entries = Array.from(memoryTranslationCache.entries()).slice(-MAX_LOCAL_CACHE_ENTRIES);
    const obj: Record<string, PartialJobTranslation> = {};
    for (const [key, value] of entries) {
      obj[key] = value;
    }
    window.localStorage.setItem(CLIENT_TRANSLATION_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota errors
  }
}

export function getCachedJobTranslation(
  job: JobLocalizationSource,
  targetLang: Lang
): PartialJobTranslation | undefined {
  ensureClientCacheLoaded();
  const key = computeJobContentFingerprint(job, targetLang);
  return memoryTranslationCache.get(key);
}

export function setCachedJobTranslation(
  job: JobLocalizationSource,
  targetLang: Lang,
  translation: PartialJobTranslation
): void {
  ensureClientCacheLoaded();
  const key = computeJobContentFingerprint(job, targetLang);
  const existing = memoryTranslationCache.get(key) ?? {};
  memoryTranslationCache.set(key, {
    ...existing,
    ...translation,
  });
  persistClientCache();
}

export function clearMemoryJobTranslationCacheForTests(): void {
  memoryTranslationCache.clear();
  storageLoaded = false;
}

export function jobNeedsRemoteTranslation(
  job: JobLocalizationSource,
  targetLang: Lang,
  cached?: PartialJobTranslation
): boolean {
  const effectiveCached = cached ?? getCachedJobTranslation(job, targetLang);
  if (targetLang === 'ar') {
    const seedEntry = SEED_JOB_ARABIC_BY_ID[job.id];
    const resolvedTitle =
      job.titleAr?.trim() ||
      effectiveCached?.title?.trim() ||
      seedEntry?.title?.trim() ||
      COMMON_JOB_TITLES_AR[job.title.trim().toLowerCase()] ||
      job.title;
    const resolvedCompany =
      job.companyNameAr?.trim() ||
      effectiveCached?.companyName?.trim() ||
      seedEntry?.companyName?.trim() ||
      SEED_COMPANY_ARABIC[job.companyName.trim().toLowerCase()] ||
      job.companyName;
    const resolvedDescription =
      job.descriptionAr?.trim() ||
      effectiveCached?.description?.trim() ||
      (job.source === 'catalog' ? seedEntry?.description?.trim() : '') ||
      job.description ||
      '';
    const resolvedRequirements =
      job.requirementsAr?.trim() ||
      effectiveCached?.requirements?.trim() ||
      seedEntry?.requirements?.trim() ||
      job.requirements ||
      '';
    const resolvedBenefits =
      job.benefitsAr?.trim() ||
      effectiveCached?.benefits?.trim() ||
      seedEntry?.benefits?.trim() ||
      job.benefits ||
      '';
    const resolvedNotice =
      job.noticePeriodAr?.trim() ||
      effectiveCached?.noticePeriod?.trim() ||
      translateNoticePeriodDeterministically(job.noticePeriod, 'ar');
    const resolvedScreening =
      job.screeningQuestionAr?.trim() ||
      effectiveCached?.screeningQuestion?.trim() ||
      (job.source === 'catalog' ? seedEntry?.screeningQuestion?.trim() : '') ||
      job.screeningQuestion ||
      '';

    return (
      needsTranslationForLang(resolvedTitle, 'ar') ||
      needsTranslationForLang(resolvedCompany, 'ar') ||
      needsTranslationForLang(resolvedDescription, 'ar') ||
      needsTranslationForLang(resolvedRequirements, 'ar') ||
      needsTranslationForLang(resolvedBenefits, 'ar') ||
      needsTranslationForLang(resolvedNotice, 'ar') ||
      needsTranslationForLang(resolvedScreening, 'ar')
    );
  }

  const resolvedTitle = effectiveCached?.title?.trim() || job.title;
  const resolvedCompany = effectiveCached?.companyName?.trim() || job.companyName;
  const resolvedDescription = effectiveCached?.description?.trim() || job.description || '';
  const resolvedRequirements = effectiveCached?.requirements?.trim() || job.requirements || '';
  const resolvedBenefits = effectiveCached?.benefits?.trim() || job.benefits || '';
  const resolvedNotice = effectiveCached?.noticePeriod?.trim() || job.noticePeriod || '';
  const resolvedScreening =
    effectiveCached?.screeningQuestion?.trim() || job.screeningQuestion || '';

  return (
    needsTranslationForLang(resolvedTitle, 'en') ||
    needsTranslationForLang(resolvedCompany, 'en') ||
    needsTranslationForLang(resolvedDescription, 'en') ||
    needsTranslationForLang(resolvedRequirements, 'en') ||
    needsTranslationForLang(resolvedBenefits, 'en') ||
    needsTranslationForLang(resolvedNotice, 'en') ||
    needsTranslationForLang(resolvedScreening, 'en')
  );
}

export function resolveLocalizedJob(
  job: JobLocalizationSource,
  lang: Lang,
  cachedTranslation?: PartialJobTranslation,
  cityOptions?: EditableDropdownOption[]
): LocalizedJobFields {
  const cached = cachedTranslation ?? getCachedJobTranslation(job, lang);
  const fallbackCity = getEgyptCityLabel(job.siteLocation, lang);
  const cityLabel =
    cityOptions && cityOptions.length > 0
      ? getDropdownOptionLabel(cityOptions, job.siteLocation, lang, fallbackCity)
      : fallbackCity;
  const countryLabel = formatLocalizedCountry(job.country, lang);
  const location = lang === 'ar' ? `${cityLabel}، ${countryLabel}` : `${cityLabel}, ${countryLabel}`;

  if (lang === 'ar') {
    const seedEntry = SEED_JOB_ARABIC_BY_ID[job.id];
    const title =
      job.titleAr?.trim() ||
      cached?.title?.trim() ||
      seedEntry?.title?.trim() ||
      translateJobTitleDeterministically(job.title, 'ar');

    const companyName =
      job.companyNameAr?.trim() ||
      cached?.companyName?.trim() ||
      seedEntry?.companyName?.trim() ||
      translateCompanyNameDeterministically(job.companyName, 'ar');

    const description =
      job.descriptionAr?.trim() ||
      cached?.description?.trim() ||
      (job.source === 'catalog' ? seedEntry?.description?.trim() : '') ||
      job.description?.trim() ||
      '';

    const requirements =
      job.requirementsAr?.trim() ||
      cached?.requirements?.trim() ||
      seedEntry?.requirements?.trim() ||
      job.requirements?.trim() ||
      '';

    const benefits =
      job.benefitsAr?.trim() ||
      cached?.benefits?.trim() ||
      seedEntry?.benefits?.trim() ||
      job.benefits?.trim() ||
      '';

    const noticePeriod =
      job.noticePeriodAr?.trim() ||
      cached?.noticePeriod?.trim() ||
      translateNoticePeriodDeterministically(job.noticePeriod, 'ar');

    const screeningQuestion =
      job.screeningQuestionAr?.trim() ||
      cached?.screeningQuestion?.trim() ||
      (job.source === 'catalog' ? seedEntry?.screeningQuestion?.trim() : '') ||
      job.screeningQuestion?.trim() ||
      '';

    return {
      title,
      companyName,
      description,
      requirements,
      benefits,
      noticePeriod,
      screeningQuestion,
      location,
      cityLabel,
      countryLabel,
    };
  }

  return {
    title: cached?.title?.trim() || job.title,
    companyName: cached?.companyName?.trim() || job.companyName,
    description: cached?.description?.trim() || job.description?.trim() || '',
    requirements: cached?.requirements?.trim() || job.requirements?.trim() || '',
    benefits: cached?.benefits?.trim() || job.benefits?.trim() || '',
    noticePeriod: cached?.noticePeriod?.trim() || job.noticePeriod?.trim() || '',
    screeningQuestion: cached?.screeningQuestion?.trim() || job.screeningQuestion?.trim() || '',
    location,
    cityLabel,
    countryLabel,
  };
}

const inFlightRequests = new Map<string, Promise<Record<string, PartialJobTranslation>>>();

export async function translateJobsBatch(
  jobs: ReadonlyArray<JobLocalizationSource>,
  targetLang: Lang,
  options?: { force?: boolean }
): Promise<Record<string, PartialJobTranslation>> {
  const results: Record<string, PartialJobTranslation> = {};
  const toTranslate: JobLocalizationSource[] = [];

  for (const job of jobs) {
    if (!job || !job.id) continue;
    const cached = getCachedJobTranslation(job, targetLang);
    if (!options?.force && !jobNeedsRemoteTranslation(job, targetLang, cached)) {
      if (cached) results[job.id] = cached;
      continue;
    }
    toTranslate.push(job);
  }

  if (toTranslate.length === 0) {
    return results;
  }

  const chunks: JobLocalizationSource[][] = [];
  for (let i = 0; i < toTranslate.length; i += 6) {
    chunks.push(toTranslate.slice(i, i + 6));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      const requestKey = chunk
        .map((j) => computeJobContentFingerprint(j, targetLang))
        .join('|');

      let promise = inFlightRequests.get(requestKey);
      if (!promise) {
        promise = fetch('/api/jobs/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetLang,
            jobs: chunk.map((j) => ({
              id: j.id,
              title: j.title,
              companyName: j.companyName,
              description: j.description ?? '',
              requirements: j.requirements ?? '',
              benefits: j.benefits ?? '',
              noticePeriod: j.noticePeriod ?? '',
              screeningQuestion: j.screeningQuestion ?? '',
            })),
          }),
        })
          .then(async (res) => {
            if (!res.ok) {
              return {} as Record<string, PartialJobTranslation>;
            }
            const data = (await res.json()) as {
              translations?: Record<string, PartialJobTranslation>;
            };
            return data.translations && typeof data.translations === 'object'
              ? data.translations
              : {};
          })
          .catch(() => ({} as Record<string, PartialJobTranslation>))
          .finally(() => {
            inFlightRequests.delete(requestKey);
          });

        inFlightRequests.set(requestKey, promise);
      }

      const translatedMap = await promise;
      for (const job of chunk) {
        const entry = translatedMap[job.id];
        if (entry && typeof entry === 'object') {
          setCachedJobTranslation(job, targetLang, entry);
          results[job.id] = entry;
        }
      }
    })
  );

  return results;
}
