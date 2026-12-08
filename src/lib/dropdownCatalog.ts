import { EGYPT_CITIES } from '../data/egyptLocations';
import { SEED_CATEGORIES, SEED_CERTIFICATIONS, SEED_JOBS, SEED_SKILLS } from '../db/seedData';
import { SPECIALIZATION_OPTIONS } from './firebase';

export type DropdownListKey =
  | 'cities'
  | 'specializations'
  | 'categories'
  | 'certifications'
  | 'employmentTypes'
  | 'experienceLevels'
  | 'availabilityOptions'
  | 'skills'
  | 'interviewJobTitles';

export interface EditableDropdownOption {
  id: string;
  value: string;
  labelEn: string;
  labelAr: string;
  meta: string;
  visible: boolean;
  order: number;
}

export interface SiteDropdownsConfig {
  id: 'dropdowns';
  cities: EditableDropdownOption[];
  specializations: EditableDropdownOption[];
  categories: EditableDropdownOption[];
  certifications: EditableDropdownOption[];
  employmentTypes: EditableDropdownOption[];
  experienceLevels: EditableDropdownOption[];
  availabilityOptions: EditableDropdownOption[];
  skills: EditableDropdownOption[];
  interviewJobTitles: EditableDropdownOption[];
  updatedByUid?: string;
}

export const DROPDOWN_LIST_META: Array<{
  key: DropdownListKey;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  metaLabelEn?: string;
  metaLabelAr?: string;
  metaPlaceholder?: string;
}> = [
  {
    key: 'cities',
    titleEn: 'Cities',
    titleAr: 'المدن',
    descEn: 'Locations shown in Job Feed, Home Search, Employer Job Editor, and Seeker Profile.',
    descAr: 'المدن المتاحة في البحث عن الوظائف وإضافة الوظائف وملف الباحث عن عمل.',
  },
  {
    key: 'specializations',
    titleEn: 'Specialization Tracks',
    titleAr: 'مسارات التخصص',
    descEn: 'Career tracks shown in Registration, Onboarding, Resume Studio, and Talent Search.',
    descAr: 'مسارات التخصص في التسجيل وإعداد الحساب والسيرة الذاتية والبحث عن الكفاءات.',
    metaLabelEn: 'Group (field / office)',
    metaLabelAr: 'المجموعة (field / office)',
    metaPlaceholder: 'field or office',
  },
  {
    key: 'certifications',
    titleEn: 'Certifications',
    titleAr: 'الشهادات المهنية',
    descEn: 'Safety & professional credentials in Job Feed filters, Talent Search, and catalogs.',
    descAr: 'الشهادات المهنية وشهادات السلامة في فلاتر الوظائف والكفاءات.',
    metaLabelEn: 'Filter Keyword / Code',
    metaLabelAr: 'كود البحث المختصر',
    metaPlaceholder: 'e.g. OSHA',
  },
  {
    key: 'categories',
    titleEn: 'Job Categories',
    titleAr: 'فئات الوظائف',
    descEn: 'Trade & department categories used for job posting, filtering, and salary benchmarks.',
    descAr: 'تصنيفات الوظائف المستخدمة في نشر الوظائف والبحث واتجاهات الرواتب.',
    metaLabelEn: 'Specialization Track',
    metaLabelAr: 'مسار التخصص المرتبط',
    metaPlaceholder: 'SITE_ENGINEERING',
  },
  {
    key: 'employmentTypes',
    titleEn: 'Employment Types',
    titleAr: 'أنواع التعاقد',
    descEn: 'Contract types displayed on job postings and feed filters (e.g. Full-Time, Contract).',
    descAr: 'أنواع التعاقد المعروضة في بطاقات الوظائف وفلاتر البحث.',
  },
  {
    key: 'experienceLevels',
    titleEn: 'Experience Levels',
    titleAr: 'مستويات الخبرة',
    descEn: 'Seniority tiers used in job listings, filters, and salary trend charts.',
    descAr: 'مستويات الخبرة في الوظائف والفلاتر ومخططات الرواتب.',
  },
  {
    key: 'availabilityOptions',
    titleEn: 'Availability Status',
    titleAr: 'حالة التوافر',
    descEn: 'Candidate mobilization notice periods in Onboarding and Talent Search.',
    descAr: 'حالات التوافر وفترة الإشعار في ملف المرشح والبحث عن الكفاءات.',
    metaLabelEn: 'Badge Tone (verified / featured / urgent / neutral)',
    metaLabelAr: 'لون الشارة',
    metaPlaceholder: 'verified',
  },
  {
    key: 'skills',
    titleEn: 'Skills Catalog',
    titleAr: 'قائمة المهارات',
    descEn: 'Core technical, software, and site-office skills displayed in catalogs and guides.',
    descAr: 'المهارات الهندسية والبرمجية والإدارية المعتمدة في المنصة.',
    metaLabelEn: 'Domain',
    metaLabelAr: 'المجال',
    metaPlaceholder: 'software',
  },
  {
    key: 'interviewJobTitles',
    titleEn: 'Interview Monitor Job Titles',
    titleAr: 'المسميات الوظيفية لمتابعة المقابلات',
    descEn: 'Add, rename, translate, reorder, or remove Job Titles shown in the Interview Monitor dropdown lists.',
    descAr: 'إضافة وتعديل وترجمة وترتيب وحذف المسميات الوظيفية في قوائم متابعة المقابلات.',
    metaLabelEn: 'Category Slug (Optional)',
    metaLabelAr: 'معرّف التخصص (اختياري)',
    metaPlaceholder: 'site-civil-engineering',
  },
];

export const DEFAULT_DROPDOWNS: SiteDropdownsConfig = {
  id: 'dropdowns',
  cities: EGYPT_CITIES.map((c, idx) => ({
    id: `city-${idx + 1}`,
    value: c.value,
    labelEn: c.en,
    labelAr: c.ar,
    meta: 'EG',
    visible: true,
    order: idx + 1,
  })),
  specializations: SPECIALIZATION_OPTIONS.map((s, idx) => ({
    id: `spec-${idx + 1}`,
    value: s.value,
    labelEn: s.label.en,
    labelAr: s.label.ar,
    meta: s.group,
    visible: true,
    order: idx + 1,
  })),
  categories: SEED_CATEGORIES.map((c, idx) => ({
    id: c.id || `cat-${idx + 1}`,
    value: c.slug,
    labelEn: c.nameEn,
    labelAr: c.nameAr,
    meta: c.specialization,
    visible: true,
    order: idx + 1,
  })),
  certifications: SEED_CERTIFICATIONS.map((c, idx) => ({
    id: c.id || `cert-${idx + 1}`,
    value: c.slug,
    labelEn: c.code,
    labelAr: c.nameAr,
    meta: c.code.split(/[\s/]+/)[0] || c.code,
    visible: true,
    order: idx + 1,
  })),
  employmentTypes: [
    { id: 'emp-full', value: 'FULL_TIME', labelEn: 'Full-Time', labelAr: 'دوام كامل', meta: '', visible: true, order: 1 },
    { id: 'emp-contract', value: 'CONTRACT', labelEn: 'Contract', labelAr: 'عقد محدد', meta: '', visible: true, order: 2 },
    { id: 'emp-day', value: 'DAY_RATE', labelEn: 'Day-Rate', labelAr: 'أجر يومي', meta: '', visible: true, order: 3 },
    { id: 'emp-seasonal', value: 'SEASONAL', labelEn: 'Seasonal', labelAr: 'موسمي', meta: '', visible: true, order: 4 },
  ],
  experienceLevels: [
    { id: 'exp-entry', value: 'ENTRY', labelEn: 'Entry Level', labelAr: 'مبتدئ', meta: '', visible: true, order: 1 },
    { id: 'exp-mid', value: 'MID', labelEn: 'Mid-Level', labelAr: 'متوسط الخبرة', meta: '', visible: true, order: 2 },
    { id: 'exp-senior', value: 'SENIOR', labelEn: 'Senior', labelAr: 'خبير', meta: '', visible: true, order: 3 },
    { id: 'exp-lead', value: 'LEAD', labelEn: 'Lead / Director', labelAr: 'قيادي', meta: '', visible: true, order: 4 },
  ],
  availabilityOptions: [
    { id: 'avail-imm', value: 'IMMEDIATE', labelEn: 'Immediate Mobilization', labelAr: 'فوري', meta: 'verified', visible: true, order: 1 },
    { id: 'avail-2w', value: 'TWO_WEEKS', labelEn: '2 Weeks Notice', labelAr: 'خلال أسبوعين', meta: 'featured', visible: true, order: 2 },
    { id: 'avail-1m', value: 'ONE_MONTH', labelEn: '1 Month Notice', labelAr: 'خلال شهر', meta: 'urgent', visible: true, order: 3 },
    { id: 'avail-none', value: 'NOT_LOOKING', labelEn: 'Open to Passive Offers', labelAr: 'منفتح على العروض', meta: 'neutral', visible: true, order: 4 },
  ],
  skills: SEED_SKILLS.map((s, idx) => ({
    id: s.id || `sk-${idx + 1}`,
    value: s.slug,
    labelEn: s.nameEn,
    labelAr: s.nameAr,
    meta: s.domain,
    visible: true,
    order: idx + 1,
  })),
  interviewJobTitles: SEED_JOBS.map((j, idx) => ({
    id: j.id || `ijt-${idx + 1}`,
    value: j.title.slice(0, 80),
    labelEn: j.title.slice(0, 120),
    labelAr: j.title.slice(0, 120),
    meta: j.categorySlug.slice(0, 80),
    visible: true,
    order: idx + 1,
  })),
};

export function sanitizeDropdownListItems(
  rawList: unknown,
  fallback: EditableDropdownOption[]
): EditableDropdownOption[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return fallback.map((item) => ({ ...item }));
  }

  const normalized: EditableDropdownOption[] = rawList
    .slice(0, 80)
    .map((raw, idx) => {
      const obj = (raw ?? {}) as Record<string, unknown>;
      const value = String(obj.value ?? '').trim().slice(0, 80);
      const labelEn = String(obj.labelEn ?? value).trim().slice(0, 120);
      const labelAr = String(obj.labelAr ?? labelEn).trim().slice(0, 120);
      return {
        id: String(obj.id || `opt-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || `opt-${idx + 1}`,
        value: value || `OPTION_${idx + 1}`,
        labelEn: labelEn || value || `Option ${idx + 1}`,
        labelAr: labelAr || labelEn || value || `خيار ${idx + 1}`,
        meta: String(obj.meta ?? '').trim().slice(0, 80),
        visible: obj.visible !== false,
        order: typeof obj.order === 'number' && Number.isFinite(obj.order) ? obj.order : idx + 1,
      };
    })
    .filter((item) => item.value.length > 0)
    .sort((a, b) => a.order - b.order);

  return normalized.length > 0 ? normalized : fallback.map((item) => ({ ...item }));
}

export function normalizeDropdownsConfig(raw: Record<string, unknown> | undefined): SiteDropdownsConfig {
  if (!raw) {
    return {
      ...DEFAULT_DROPDOWNS,
      cities: [...DEFAULT_DROPDOWNS.cities],
      specializations: [...DEFAULT_DROPDOWNS.specializations],
      categories: [...DEFAULT_DROPDOWNS.categories],
      certifications: [...DEFAULT_DROPDOWNS.certifications],
      employmentTypes: [...DEFAULT_DROPDOWNS.employmentTypes],
      experienceLevels: [...DEFAULT_DROPDOWNS.experienceLevels],
      availabilityOptions: [...DEFAULT_DROPDOWNS.availabilityOptions],
      skills: [...DEFAULT_DROPDOWNS.skills],
      interviewJobTitles: [...DEFAULT_DROPDOWNS.interviewJobTitles],
    };
  }

  return {
    id: 'dropdowns',
    cities: sanitizeDropdownListItems(raw.cities, DEFAULT_DROPDOWNS.cities),
    specializations: sanitizeDropdownListItems(raw.specializations, DEFAULT_DROPDOWNS.specializations),
    categories: sanitizeDropdownListItems(raw.categories, DEFAULT_DROPDOWNS.categories),
    certifications: sanitizeDropdownListItems(raw.certifications, DEFAULT_DROPDOWNS.certifications),
    employmentTypes: sanitizeDropdownListItems(raw.employmentTypes, DEFAULT_DROPDOWNS.employmentTypes),
    experienceLevels: sanitizeDropdownListItems(raw.experienceLevels, DEFAULT_DROPDOWNS.experienceLevels),
    availabilityOptions: sanitizeDropdownListItems(
      raw.availabilityOptions,
      DEFAULT_DROPDOWNS.availabilityOptions
    ),
    skills: sanitizeDropdownListItems(raw.skills, DEFAULT_DROPDOWNS.skills),
    interviewJobTitles: sanitizeDropdownListItems(
      raw.interviewJobTitles,
      DEFAULT_DROPDOWNS.interviewJobTitles
    ),
  };
}

export function getVisibleDropdownOptions(items: EditableDropdownOption[]): EditableDropdownOption[] {
  return [...items].filter((item) => item.visible).sort((a, b) => a.order - b.order);
}

export function getDropdownOptionLabel(
  items: EditableDropdownOption[],
  value: string,
  lang: 'en' | 'ar',
  fallbackLabel?: string
): string {
  const needle = value.trim().toLowerCase();
  const found = items.find((item) => item.value.trim().toLowerCase() === needle);
  if (!found) return fallbackLabel ?? value;
  return lang === 'ar' ? found.labelAr || found.labelEn : found.labelEn;
}
