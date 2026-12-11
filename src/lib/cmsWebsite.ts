export type LogoPosition = 'left' | 'center' | 'right';
export type LogoSize = 'sm' | 'md' | 'lg';
export type LogoType = 'ICON' | 'IMAGE' | 'TEXT';

export type CmsIconName =
  | 'HardHat'
  | 'Building2'
  | 'Compass'
  | 'ShieldCheck'
  | 'Layers'
  | 'Wrench'
  | 'Award'
  | 'Briefcase'
  | 'CheckCircle2'
  | 'TrendingUp'
  | 'Users'
  | 'MapPin';

export interface SiteBrandingConfig {
  id: 'branding';
  siteNameEn: string;
  siteNameAr: string;
  sloganEn: string;
  sloganAr: string;
  logoType: LogoType;
  logoIcon: CmsIconName;
  logoImageUrl: string;
  logoPosition: LogoPosition;
  logoSize: LogoSize;
  primaryColor: string;
  secondaryColor: string;
  headerBgColor: string;
  backgroundTint: string;
  updatedByUid?: string;
}

export type MenuTargetType = 'PHASE' | 'BLOG' | 'CMS_PAGE' | 'EXTERNAL_URL';

export interface SiteMenuItem {
  id: string;
  labelEn: string;
  labelAr: string;
  targetType: MenuTargetType;
  targetValue: string;
  visible: boolean;
  order: number;
}

export interface SiteMenusConfig {
  id: 'menus';
  items: SiteMenuItem[];
  updatedByUid?: string;
}

export interface BlogSettingsConfig {
  id: 'blog';
  blogTitleEn: string;
  blogTitleAr: string;
  blogSubtitleEn: string;
  blogSubtitleAr: string;
  postsPerPage: number;
  showSidebar: boolean;
  sidebarPosition: 'left' | 'right';
  sidebarShowSearch: boolean;
  sidebarShowCategories: boolean;
  sidebarShowRecent: boolean;
  sidebarShowNewsletter: boolean;
  sidebarShowYoutube: boolean;
  sidebarYoutubeUrl: string;
  sidebarYoutubeTitleEn: string;
  sidebarYoutubeTitleAr: string;
  enableSocialShare: boolean;
  updatedByUid?: string;
}

export type CmsBlockType =
  | 'HERO'
  | 'COLUMNS'
  | 'ICON_FEATURE'
  | 'TEXT'
  | 'IMAGE'
  | 'SLIDES'
  | 'FORM'
  | 'NEWSLETTER'
  | 'YOUTUBE';

export interface CmsColumnItem {
  id: string;
  iconName: CmsIconName;
  titleEn: string;
  titleAr: string;
  textEn: string;
  textAr: string;
}

export interface CmsSlideItem {
  id: string;
  imageUrl: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  ctaLabelEn: string;
  ctaLabelAr: string;
}

export interface CmsPageBlock {
  id: string;
  type: CmsBlockType;
  headingEn: string;
  headingAr: string;
  subheadingEn: string;
  subheadingAr: string;
  bodyEn: string;
  bodyAr: string;
  imageUrl: string;
  captionEn: string;
  captionAr: string;
  ctaLabelEn: string;
  ctaLabelAr: string;
  ctaTarget: string;
  iconName: CmsIconName;
  youtubeUrl: string;
  columnsCount: 2 | 3;
  columns: CmsColumnItem[];
  slides: CmsSlideItem[];
  includePhone: boolean;
  includeCompany: boolean;
}

export type CmsPageKind = 'PAGE' | 'POST';
export type CmsPageTemplate =
  | 'LANDING_PAGE'
  | 'ABOUT_COMPANY'
  | 'CAMPAIGN_VIDEO'
  | 'BLOG_POST'
  | 'BLANK';
export type CmsPageStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface CmsPageDoc {
  id: string;
  slug: string;
  kind: CmsPageKind;
  template: CmsPageTemplate;
  status: CmsPageStatus;
  titleEn: string;
  titleAr: string;
  excerptEn: string;
  excerptAr: string;
  category: string;
  featuredImageUrl: string;
  youtubeUrl: string;
  authorName: string;
  showInMenu: boolean;
  showSocialShare: boolean;
  showSidebar: boolean;
  blocks: CmsPageBlock[];
  updatedByUid?: string;
  source?: 'firestore' | 'catalog';
}

export interface NewsletterSubscriberDoc {
  id: string;
  email: string;
  name: string;
  sourceSlug: string;
  status: 'SUBSCRIBED' | 'UNSUBSCRIBED';
  createdAt?: unknown;
}

export interface CmsFormSubmissionDoc {
  id: string;
  pageId: string;
  pageTitle: string;
  formTitle: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  message: string;
  createdAt?: unknown;
}

const PRESET_KEY_RE = /^preset:[a-z0-9-]+$/i;

export const CMS_ICON_OPTIONS: Array<{ value: CmsIconName; label: string }> = [
  { value: 'HardHat', label: 'Hard Hat' },
  { value: 'Building2', label: 'Building / Tower' },
  { value: 'Compass', label: 'Engineering Compass' },
  { value: 'ShieldCheck', label: 'HSE Safety Shield' },
  { value: 'Layers', label: 'BIM / Layers' },
  { value: 'Wrench', label: 'MEP / Trades' },
  { value: 'Award', label: 'Certification Award' },
  { value: 'Briefcase', label: 'Jobs / Briefcase' },
  { value: 'CheckCircle2', label: 'Verified Check' },
  { value: 'TrendingUp', label: 'Growth Chart' },
  { value: 'Users', label: 'Team / HR' },
  { value: 'MapPin', label: 'Egypt Location' },
];

export const COLOR_PALETTE_PRESETS: Array<{
  id: string;
  nameEn: string;
  nameAr: string;
  primaryColor: string;
  secondaryColor: string;
  headerBgColor: string;
  backgroundTint: string;
}> = [
  {
    id: 'safety-orange',
    nameEn: 'BuildHire Safety Orange',
    nameAr: 'برتقالي السلامة (الافتراضي)',
    primaryColor: '#ea580c',
    secondaryColor: '#1e3a8a',
    headerBgColor: '',
    backgroundTint: '',
  },
  {
    id: 'nile-blueprint',
    nameEn: 'Nile Blueprint Blue',
    nameAr: 'أزرق المخططات الهندسية',
    primaryColor: '#2563eb',
    secondaryColor: '#0f172a',
    headerBgColor: '',
    backgroundTint: '#f8fafc',
  },
  {
    id: 'emerald-site',
    nameEn: 'Emerald HSE Green',
    nameAr: 'أخضر السلامة المهنية',
    primaryColor: '#059669',
    secondaryColor: '#1e293b',
    headerBgColor: '',
    backgroundTint: '#f8fafc',
  },
  {
    id: 'cairo-amber',
    nameEn: 'Cairo Gold & Slate',
    nameAr: 'ذهبي القاهرة والإردواز',
    primaryColor: '#d97706',
    secondaryColor: '#334155',
    headerBgColor: '',
    backgroundTint: '#fafaf9',
  },
];

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function sanitizeSafeUrl(raw: string | undefined, allowEmpty = true): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return allowEmpty ? '' : '#';

  if (PRESET_KEY_RE.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 500);
  }
  if (trimmed.startsWith('#')) {
    return trimmed.slice(0, 120);
  }
  if (DATA_IMAGE_RE.test(trimmed) && trimmed.length <= 250_000) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 1000);
    }
  } catch {
    // Reject invalid URLs
  }
  return '';
}

export function extractYouTubeVideoId(raw: string | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_RE.test(seg) ? seg : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v') ?? '';
      if (YOUTUBE_ID_RE.test(vParam)) return vParam;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live')) {
        return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function getYouTubeEmbedUrl(raw: string | undefined): string | null {
  const id = extractYouTubeVideoId(raw);
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

export function slugifyCmsSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0600-\u06ff-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return cleaned || `page-${Date.now().toString(36)}`;
}

export function buildSocialShareUrls(params: {
  title: string;
  url: string;
  summary?: string;
}): {
  linkedin: string;
  x: string;
  facebook: string;
  whatsapp: string;
  telegram: string;
} {
  const safeUrl = params.url || 'https://buildhire.app';
  const encodedUrl = encodeURIComponent(safeUrl);
  const encodedTitle = encodeURIComponent(params.title);
  const combinedText = encodeURIComponent(
    params.summary ? `${params.title} — ${params.summary} ${safeUrl}` : `${params.title} ${safeUrl}`
  );
  return {
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    x: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    whatsapp: `https://wa.me/?text=${combinedText}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`,
  };
}

export const ADMIN_OR_EMPLOYER_MENU_TARGETS = new Set([
  'resume-bank',
  'phase7',
  'phase9',
  'settings',
]);
const ADMIN_OR_EMPLOYER_MENU_IDS = new Set([
  'menu-resume-bank',
  'menu-talent',
  'menu-admin',
  'menu-settings',
]);
export const SEEKER_OR_ADMIN_MENU_TARGETS = new Set(['career-hub']);
const SEEKER_OR_ADMIN_MENU_IDS = new Set(['menu-career-hub']);

const RESUME_BANK_DEFAULT_MENU_ITEM: SiteMenuItem = {
  id: 'menu-resume-bank',
  labelEn: 'Resume Bank',
  labelAr: 'بنك السير',
  targetType: 'PHASE',
  targetValue: 'resume-bank',
  visible: true,
  order: 5,
};

const CAREER_HUB_DEFAULT_MENU_ITEM: SiteMenuItem = {
  id: 'menu-career-hub',
  labelEn: 'Career Hub',
  labelAr: 'مركزي الوظيفي',
  targetType: 'PHASE',
  targetValue: 'career-hub',
  visible: true,
  order: 6,
};

export function canAccessMenuItem(
  item: Pick<SiteMenuItem, 'targetType' | 'targetValue'> & Partial<Pick<SiteMenuItem, 'id'>>,
  auth: { isSignedIn: boolean; isAdmin: boolean; effectiveRole: string | null }
): boolean {
  const normalizedTarget = (item.targetValue ?? '').trim().toLowerCase().replace(/^#/, '');
  const isAdminOrEmployerTarget =
    (item.id ? ADMIN_OR_EMPLOYER_MENU_IDS.has(item.id) : false) ||
    ADMIN_OR_EMPLOYER_MENU_TARGETS.has(normalizedTarget);

  if (isAdminOrEmployerTarget) {
    if (!auth.isSignedIn) return false;
    if (auth.isAdmin) return true;
    return auth.effectiveRole === 'ADMIN' || auth.effectiveRole === 'EMPLOYER';
  }

  const isSeekerOrAdminTarget =
    (item.id ? SEEKER_OR_ADMIN_MENU_IDS.has(item.id) : false) ||
    SEEKER_OR_ADMIN_MENU_TARGETS.has(normalizedTarget);

  if (isSeekerOrAdminTarget) {
    if (!auth.isSignedIn) return false;
    if (auth.isAdmin) return true;
    return auth.effectiveRole === 'JOB_SEEKER' || auth.effectiveRole === 'ADMIN';
  }

  return true;
}

export type ResolvedMenuNavigationAction =
  | { type: 'PHASE'; phase: string }
  | { type: 'BLOG' }
  | { type: 'CMS_PAGE'; slug: string }
  | { type: 'EXTERNAL_URL'; url: string }
  | { type: 'NONE' };

const KNOWN_PHASE_TARGETS = new Set([
  'home',
  'settings',
  'career-hub',
  'resume-bank',
  'phase1',
  'phase2',
  'phase3',
  'phase4',
  'phase5',
  'phase6',
  'phase7',
  'phase8',
  'phase9',
]);

export function normalizeNavigationTarget(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/^[#/]+/, '');
}

export function resolveMenuNavigationAction(
  item: Pick<SiteMenuItem, 'targetType' | 'targetValue'> & Partial<Pick<SiteMenuItem, 'id'>>,
  pages: Array<Pick<CmsPageDoc, 'slug' | 'status' | 'kind'>>,
  auth: {
    isSignedIn: boolean;
    isAdmin: boolean;
    effectiveRole: string | null;
    canSeeAdminOrEmployerMenu: boolean;
    canSeeSeekerCareerHub: boolean;
  }
): ResolvedMenuNavigationAction {
  if (item.targetType === 'EXTERNAL_URL') {
    const safeUrl = sanitizeSafeUrl(item.targetValue, false);
    if (!safeUrl || safeUrl === '#') return { type: 'NONE' };
    return { type: 'EXTERNAL_URL', url: safeUrl };
  }

  if (item.targetType === 'BLOG') {
    return { type: 'BLOG' };
  }

  const rawTrimmed = (item.targetValue ?? '').trim();
  const normalized = normalizeNavigationTarget(rawTrimmed).toLowerCase();

  if (item.targetType === 'CMS_PAGE') {
    const cmsSlug = normalized.startsWith('cms-') ? normalized.slice(4) : normalizeNavigationTarget(rawTrimmed);
    if (!cmsSlug) return { type: 'NONE' };
    if (cmsSlug.toLowerCase() === 'blog') return { type: 'BLOG' };
    if (cmsSlug.toLowerCase() === 'home') return { type: 'PHASE', phase: 'home' };
    return { type: 'CMS_PAGE', slug: cmsSlug };
  }

  if (!canAccessMenuItem(item, auth)) {
    return { type: 'NONE' };
  }

  if (normalized === 'blog') {
    return { type: 'BLOG' };
  }

  if (normalized === 'settings') {
    return auth.canSeeAdminOrEmployerMenu ? { type: 'PHASE', phase: 'settings' } : { type: 'NONE' };
  }

  if (KNOWN_PHASE_TARGETS.has(normalized)) {
    if (normalized === 'career-hub' && !auth.canSeeSeekerCareerHub) {
      return { type: 'NONE' };
    }
    if (
      (normalized === 'phase9' || normalized === 'phase7' || normalized === 'resume-bank') &&
      !auth.canSeeAdminOrEmployerMenu
    ) {
      return { type: 'NONE' };
    }
    if (
      (normalized === 'phase1' || normalized === 'phase2' || normalized === 'phase3') &&
      !auth.isAdmin
    ) {
      return { type: 'NONE' };
    }
    return { type: 'PHASE', phase: normalized };
  }

  const slugCandidate = normalized.startsWith('cms-') ? normalized.slice(4) : normalized;
  const pageMatch = pages.find(
    (p) => p.slug.toLowerCase() === slugCandidate && p.status === 'PUBLISHED'
  );
  if (pageMatch) {
    if (pageMatch.kind === 'POST' || pageMatch.slug === 'blog') {
      return { type: 'BLOG' };
    }
    return { type: 'CMS_PAGE', slug: pageMatch.slug };
  }

  return { type: 'NONE' };
}

export function mergeMenuItemsWithShowInMenuPages(
  menuItems: SiteMenuItem[],
  pages: CmsPageDoc[]
): SiteMenuItem[] {
  const sorted = [...menuItems]
    .filter(
      (m) =>
        !(m.targetType === 'PHASE' && m.targetValue === 'settings') &&
        m.id !== 'menu-settings'
    )
    .sort((a, b) => a.order - b.order);

  const hasCareerHub = sorted.some(
    (m) =>
      m.id === 'menu-career-hub' ||
      (m.targetType === 'PHASE' && m.targetValue === 'career-hub')
  );
  if (!hasCareerHub) {
    const resumesIdx = sorted.findIndex(
      (m) => m.id === 'menu-resumes' || (m.targetType === 'PHASE' && m.targetValue === 'phase6')
    );
    const insertIdx = resumesIdx >= 0 ? resumesIdx + 1 : sorted.length;
    sorted.splice(insertIdx, 0, { ...CAREER_HUB_DEFAULT_MENU_ITEM });
  }

  const hasResumeBank = sorted.some(
    (m) =>
      m.id === 'menu-resume-bank' ||
      (m.targetType === 'PHASE' && m.targetValue === 'resume-bank')
  );
  if (!hasResumeBank) {
    const resumesIdx = sorted.findIndex(
      (m) => m.id === 'menu-resumes' || (m.targetType === 'PHASE' && m.targetValue === 'phase6')
    );
    const insertIdx = resumesIdx >= 0 ? resumesIdx + 1 : sorted.length;
    sorted.splice(insertIdx, 0, { ...RESUME_BANK_DEFAULT_MENU_ITEM });
  }

  const existingCmsSlugs = new Set(
    sorted.filter((m) => m.targetType === 'CMS_PAGE').map((m) => m.targetValue)
  );
  const extraPages: SiteMenuItem[] = pages
    .filter(
      (p) =>
        p.kind === 'PAGE' &&
        p.status === 'PUBLISHED' &&
        p.showInMenu &&
        p.slug !== 'home' &&
        !existingCmsSlugs.has(p.slug)
    )
    .map((p, idx) => ({
      id: `auto-${p.id}`,
      labelEn: p.titleEn.slice(0, 32),
      labelAr: (p.titleAr || p.titleEn).slice(0, 32),
      targetType: 'CMS_PAGE',
      targetValue: p.slug,
      visible: true,
      order: sorted.length + idx + 1,
    }));

  return [...sorted, ...extraPages].map((item, idx) => ({
    ...item,
    order: idx + 1,
  }));
}

export function makeBlockId(prefix = 'blk'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultBlock(type: CmsBlockType): CmsPageBlock {
  const base: CmsPageBlock = {
    id: makeBlockId(type.toLowerCase()),
    type,
    headingEn: '',
    headingAr: '',
    subheadingEn: '',
    subheadingAr: '',
    bodyEn: '',
    bodyAr: '',
    imageUrl: '',
    captionEn: '',
    captionAr: '',
    ctaLabelEn: '',
    ctaLabelAr: '',
    ctaTarget: 'phase5',
    iconName: 'HardHat',
    youtubeUrl: '',
    columnsCount: 3,
    columns: [],
    slides: [],
    includePhone: true,
    includeCompany: true,
  };

  switch (type) {
    case 'HERO':
      return {
        ...base,
        headingEn: 'Build Egypt Infrastructure Careers',
        headingAr: 'ابنِ مسيرتك في مشاريع البنية التحتية بمصر',
        subheadingEn:
          'Connect certified engineers, BIM coordinators, and field trades with leading contractors.',
        subheadingAr:
          'اربط المهندسين المعتمدين ومنسقي BIM والحرفيين بكبرى شركات المقاولات في مصر.',
        imageUrl: 'preset:egypt-infra',
        ctaLabelEn: 'Browse Open Roles',
        ctaLabelAr: 'تصفح الوظائف المتاحة',
        ctaTarget: 'phase5',
      };
    case 'COLUMNS':
      return {
        ...base,
        headingEn: 'Key Program Highlights',
        headingAr: 'أبرز مميزات البرنامج',
        columnsCount: 3,
        columns: [
          {
            id: makeBlockId('col'),
            iconName: 'ShieldCheck',
            titleEn: 'Verified Contractors',
            titleAr: 'شركات مقاولات موثقة',
            textEn: 'HSE and compliance checks completed before job listings go live.',
            textAr: 'فحص سجل السلامة المهنية والاعتماد قبل نشر الوظائف.',
          },
          {
            id: makeBlockId('col'),
            iconName: 'Compass',
            titleEn: 'Engineering & BIM Tracks',
            titleAr: 'مسارات الهندسة والـ BIM',
            textEn: 'Dedicated pathways for civil, MEP, Primavera P6, and Revit specialists.',
            textAr: 'مسارات متخصصة للمهندسين المدنيين والميكانيكا والتخطيط.',
          },
          {
            id: makeBlockId('col'),
            iconName: 'MapPin',
            titleEn: 'Egypt-Wide Coverage',
            titleAr: 'تغطية جميع مدن مصر',
            textEn: 'Roles across Cairo, New Capital, Alexandria, Red Sea, and Upper Egypt.',
            textAr: 'فرص في القاهرة والعاصمة الإدارية والإسكندرية والبحر الأحمر.',
          },
        ],
      };
    case 'ICON_FEATURE':
      return {
        ...base,
        iconName: 'Award',
        headingEn: 'OSHA, NEBOSH & PMP Credential Badges',
        headingAr: 'شارات اعتماد OSHA و NEBOSH و PMP',
        bodyEn:
          'Candidates with verified safety and planning certifications receive priority employer visibility.',
        bodyAr:
          'يحصل المرشحون أصحاب شهادات السلامة والتخطيط المعتمدة على أولوية الظهور لأصحاب العمل.',
      };
    case 'TEXT':
      return {
        ...base,
        headingEn: 'Editorial Section Heading',
        headingAr: 'عنوان الفقرة التحريرية',
        bodyEn:
          'Share project specifications, mobilization timelines, compensation benchmarks in L.E., or company updates clearly for candidates and contractors.',
        bodyAr:
          'شارك تفاصيل المشاريع ومواعيد التعيين ومتوسط الرواتب بالجنيه المصري أو أخبار الشركة بوضوح.',
      };
    case 'IMAGE':
      return {
        ...base,
        imageUrl: 'preset:safety-team',
        captionEn: 'Site engineering and safety coordination briefing in Egypt.',
        captionAr: 'اجتماع تنسيق السلامة والهندسة في موقع العمل بمصر.',
      };
    case 'SLIDES':
      return {
        ...base,
        headingEn: 'Featured Project Gallery',
        headingAr: 'معرض المشاريع المميزة',
        slides: [
          {
            id: makeBlockId('sld'),
            imageUrl: 'preset:egypt-infra',
            titleEn: 'Greater Cairo Bridge & Transit Expansion',
            titleAr: 'توسعات الجسور والنقل بالقاهرة الكبرى',
            subtitleEn: 'Hiring Civil Structural Engineers, Crane Operators, and QA/QC Inspectors.',
            subtitleAr: 'مطلوب مهندسون مدنيون ومشغلو رافعات ومفتشو جودة.',
            ctaLabelEn: 'Explore Roles',
            ctaLabelAr: 'استكشف الوظائف',
          },
          {
            id: makeBlockId('sld'),
            imageUrl: 'preset:safety-team',
            titleEn: 'BIM Coordination & Zero-LTI Site Offices',
            titleAr: 'تنسيق BIM ومكاتب المواقع الخالية من الحوادث',
            subtitleEn: 'Revit LOD 400 teams & NEBOSH safety leadership openings.',
            subtitleAr: 'فرص لفرق Revit LOD 400 وقيادات السلامة NEBOSH.',
            ctaLabelEn: 'View Safety Jobs',
            ctaLabelAr: 'عرض وظائف السلامة',
          },
        ],
      };
    case 'FORM':
      return {
        ...base,
        headingEn: 'Request Contractor Staffing or Site Consultation',
        headingAr: 'اطلب توفير كوادر هندسية أو استشارة توظيف',
        subheadingEn:
          'Leave your contact details and project scope. Submissions appear in the Admin CMS inbox.',
        subheadingAr: 'أدخل بياناتك ونطاق المشروع وسيتواصل معك فريق المنصة.',
        ctaLabelEn: 'Send Inquiry',
        ctaLabelAr: 'إرسال الطلب',
        includePhone: true,
        includeCompany: true,
      };
    case 'NEWSLETTER':
      return {
        ...base,
        headingEn: 'Subscribe to Egypt Construction Jobs Digest',
        headingAr: 'اشترك في نشرة وظائف الإنشاءات في مصر',
        subheadingEn:
          'Weekly updates on mega-project hiring, salary guides in L.E., and HSE training.',
        subheadingAr: 'نشرة أسبوعية بأحدث وظائف المشاريع الكبرى وأدلة الرواتب والتدريب.',
        ctaLabelEn: 'Subscribe Now',
        ctaLabelAr: 'اشترك الآن',
      };
    case 'YOUTUBE':
      return {
        ...base,
        headingEn: 'Project Briefing & Site Safety Walkthrough',
        headingAr: 'جولة تعريفية للمشروع والسلامة الميدانية',
        youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        captionEn: 'Watch our latest construction engineering briefing.',
        captionAr: 'شاهد أحدث إحاطة هندسية لقطاع الإنشاءات.',
      };
  }
}

export function createBlocksFromTemplate(template: CmsPageTemplate): CmsPageBlock[] {
  switch (template) {
    case 'LANDING_PAGE':
      return [
        createDefaultBlock('HERO'),
        createDefaultBlock('COLUMNS'),
        createDefaultBlock('FORM'),
        createDefaultBlock('NEWSLETTER'),
      ];
    case 'ABOUT_COMPANY':
      return [
        createDefaultBlock('HERO'),
        createDefaultBlock('TEXT'),
        createDefaultBlock('COLUMNS'),
        createDefaultBlock('SLIDES'),
      ];
    case 'CAMPAIGN_VIDEO':
      return [
        createDefaultBlock('HERO'),
        createDefaultBlock('YOUTUBE'),
        createDefaultBlock('ICON_FEATURE'),
        createDefaultBlock('FORM'),
      ];
    case 'BLOG_POST':
      return [
        createDefaultBlock('TEXT'),
        createDefaultBlock('IMAGE'),
        createDefaultBlock('YOUTUBE'),
        createDefaultBlock('NEWSLETTER'),
      ];
    case 'BLANK':
    default:
      return [createDefaultBlock('TEXT')];
  }
}

export const DEFAULT_BRANDING: SiteBrandingConfig = {
  id: 'branding',
  siteNameEn: 'BuildHire',
  siteNameAr: 'بيلد هاير',
  sloganEn: 'Construction Trades, Engineering & Site-Office Careers in Egypt',
  sloganAr: 'توظيف قطاع الإنشاءات والهندسة والإدارة الهندسية في مصر',
  logoType: 'ICON',
  logoIcon: 'HardHat',
  logoImageUrl: '',
  logoPosition: 'left',
  logoSize: 'md',
  primaryColor: '#ea580c',
  secondaryColor: '#1e3a8a',
  headerBgColor: '',
  backgroundTint: '',
};

export const DEFAULT_MENU_ITEMS: SiteMenuItem[] = [
  { id: 'menu-home', labelEn: 'Home', labelAr: 'الرئيسية', targetType: 'PHASE', targetValue: 'home', visible: true, order: 1 },
  { id: 'menu-auth', labelEn: 'Auth & Onboarding', labelAr: 'المصادقة وإعداد الحساب', targetType: 'PHASE', targetValue: 'phase4', visible: true, order: 2 },
  { id: 'menu-jobs', labelEn: 'Jobs & Sharing', labelAr: 'الوظائف والمشاركة', targetType: 'PHASE', targetValue: 'phase5', visible: true, order: 3 },
  { id: 'menu-resumes', labelEn: 'Resumes & Ats', labelAr: 'السير وATS', targetType: 'PHASE', targetValue: 'phase6', visible: true, order: 4 },
  { id: 'menu-resume-bank', labelEn: 'Resume Bank', labelAr: 'بنك السير', targetType: 'PHASE', targetValue: 'resume-bank', visible: true, order: 5 },
  { id: 'menu-career-hub', labelEn: 'Career Hub', labelAr: 'مركزي الوظيفي', targetType: 'PHASE', targetValue: 'career-hub', visible: true, order: 6 },
  { id: 'menu-talent', labelEn: 'Talent & Pipeline', labelAr: 'الكفاءات والتوظيف', targetType: 'PHASE', targetValue: 'phase7', visible: true, order: 7 },
  { id: 'menu-assessments', labelEn: 'Assessments', labelAr: 'الاختبارات', targetType: 'PHASE', targetValue: 'phase8', visible: true, order: 8 },
  { id: 'menu-blog', labelEn: 'Blog', labelAr: 'المدونة', targetType: 'BLOG', targetValue: 'blog', visible: true, order: 9 },
  { id: 'menu-admin', labelEn: 'Admin & CMS', labelAr: 'الإدارة والمحتوى', targetType: 'PHASE', targetValue: 'phase9', visible: true, order: 10 },
  { id: 'menu-egypt-contractors', labelEn: 'Egypt Mega-Projects', labelAr: 'مشاريع مصر الكبرى', targetType: 'CMS_PAGE', targetValue: 'egypt-contractors', visible: true, order: 11 },
];

export const DEFAULT_MENUS: SiteMenusConfig = {
  id: 'menus',
  items: DEFAULT_MENU_ITEMS,
};

export const DEFAULT_BLOG_SETTINGS: BlogSettingsConfig = {
  id: 'blog',
  blogTitleEn: 'BuildHire Construction & Engineering Journal',
  blogTitleAr: 'مدونة بيلد هاير للإنشاءات والهندسة',
  blogSubtitleEn:
    'Salary benchmarks in L.E., BIM/MEP field guides, HSE safety compliance, and career insights across Egypt.',
  blogSubtitleAr:
    'مؤشرات الرواتب بالجنيه المصري، وأدلة الهندسة والسلامة المهنية ومسارات التطوير في مصر.',
  postsPerPage: 6,
  showSidebar: true,
  sidebarPosition: 'right',
  sidebarShowSearch: true,
  sidebarShowCategories: true,
  sidebarShowRecent: true,
  sidebarShowNewsletter: true,
  sidebarShowYoutube: true,
  sidebarYoutubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
  sidebarYoutubeTitleEn: 'Egypt Mega-Project Safety Briefing',
  sidebarYoutubeTitleAr: 'إحاطة السلامة لمشاريع مصر الكبرى',
  enableSocialShare: true,
};

export const DEFAULT_CMS_PAGES: CmsPageDoc[] = [
  {
    id: 'page_home_showcase',
    slug: 'home',
    kind: 'PAGE',
    template: 'LANDING_PAGE',
    status: 'PUBLISHED',
    titleEn: 'Home Page Custom Showcase',
    titleAr: 'محتوى الصفحة الرئيسية المخصص',
    excerptEn: 'Customize the featured announcement banner, column highlights, and newsletter strip shown on the Home page.',
    excerptAr: 'تخصيص البانر التعريفي والأعمدة المميزة ونموذج النشرة البريدية في الصفحة الرئيسية.',
    category: 'Core Page',
    featuredImageUrl: 'preset:seekers-hero',
    youtubeUrl: '',
    authorName: 'BuildHire Editorial',
    showInMenu: false,
    showSocialShare: true,
    showSidebar: false,
    source: 'catalog',
    blocks: [
      {
        ...createDefaultBlock('COLUMNS'),
        id: 'home-col-1',
        headingEn: 'Why Contractors & Engineers Choose BuildHire Egypt',
        headingAr: 'لماذا يختار المقاولون والمهندسون منصة بيلد هاير في مصر',
      },
      {
        ...createDefaultBlock('NEWSLETTER'),
        id: 'home-nl-1',
      },
    ],
  },
  {
    id: 'page_egypt_contractors',
    slug: 'egypt-contractors',
    kind: 'PAGE',
    template: 'LANDING_PAGE',
    status: 'PUBLISHED',
    titleEn: 'Egypt Mega-Projects & Contractor Portal',
    titleAr: 'بوابة شركات المقاولات والمشاريع الكبرى في مصر',
    excerptEn: 'Dedicated mobilization solutions for civil, MEP, BIM, and HSE staffing across Cairo, New Capital, Alexandria, and Red Sea projects.',
    excerptAr: 'حلول متكاملة لتوفير الكوادر الهندسية والميدانية لمشاريع القاهرة والعاصمة الإدارية والإسكندرية.',
    category: 'Solutions',
    featuredImageUrl: 'preset:egypt-infra',
    youtubeUrl: '',
    authorName: 'BuildHire Solutions',
    showInMenu: true,
    showSocialShare: true,
    showSidebar: false,
    source: 'catalog',
    blocks: [
      createDefaultBlock('HERO'),
      createDefaultBlock('COLUMNS'),
      createDefaultBlock('SLIDES'),
      createDefaultBlock('FORM'),
    ],
  },
  {
    id: 'page_safety_academy',
    slug: 'safety-academy',
    kind: 'PAGE',
    template: 'CAMPAIGN_VIDEO',
    status: 'PUBLISHED',
    titleEn: 'HSE Safety & BIM Training Hub',
    titleAr: 'مركز السلامة المهنية وتدريب الـ BIM',
    excerptEn: 'Video briefings, OSHA/NEBOSH readiness guidelines, and site safety resources for engineering teams.',
    excerptAr: 'شروحات فيديو وإرشادات OSHA و NEBOSH وموارد السلامة الميدانية لفرق المواقع.',
    category: 'Safety & Training',
    featuredImageUrl: 'preset:safety-team',
    youtubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    authorName: 'HSE Advisory Board',
    showInMenu: false,
    showSocialShare: true,
    showSidebar: false,
    source: 'catalog',
    blocks: [
      {
        ...createDefaultBlock('HERO'),
        id: 'hse-hero',
        imageUrl: 'preset:safety-team',
        headingEn: 'Zero-LTI Safety Standards on Egyptian Sites',
        headingAr: 'معايير السلامة الصفرية في مواقع الإنشاءات المصرية',
      },
      {
        ...createDefaultBlock('YOUTUBE'),
        id: 'hse-yt',
        youtubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        headingEn: 'Site Inspection & Safety Briefing Video',
        headingAr: 'فيديو إرشادات التفتيش والسلامة بالموقع',
      },
      createDefaultBlock('ICON_FEATURE'),
    ],
  },
  {
    id: 'post_bim_egypt_2026',
    slug: 'bim-primavera-hiring-trends-egypt',
    kind: 'POST',
    template: 'BLOG_POST',
    status: 'PUBLISHED',
    titleEn: 'BIM & Primavera P6 Hiring Trends Across Egypt Mega-Projects',
    titleAr: 'اتجاهات توظيف الـ BIM وبريمافيرا P6 في مشاريع مصر الكبرى',
    excerptEn: 'How New Administrative Capital, Alexandria, and Red Sea contractors benchmark Revit LOD 400 and 4D planning compensation in L.E.',
    excerptAr: 'كيف تحدد شركات المقاولات في العاصمة الإدارية والإسكندرية رواتب مهندسي الريفيت والتخطيط بالجنيه المصري.',
    category: 'BIM & Planning',
    featuredImageUrl: 'preset:egypt-infra',
    youtubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    authorName: 'Eng. Mostafa Hassan',
    showInMenu: false,
    showSocialShare: true,
    showSidebar: true,
    source: 'catalog',
    blocks: [
      {
        ...createDefaultBlock('TEXT'),
        id: 'post1-txt',
        headingEn: 'Rising Demand for Federated Model Coordination',
        headingAr: 'تزايد الطلب على تنسيق النماذج الهندسية الموحدة',
        bodyEn:
          'Major Egyptian civil and electromechanical contractors increasingly require ISO 19650 workflows, Navisworks clash resolution, and live Primavera P6 schedule integration. Certified coordinators with 5+ years experience command competitive monthly packages between 28,000 and 48,000 L.E. depending on site location and project scale.',
        bodyAr:
          'تطلب شركات المقاولات الكبرى في مصر بشكل متزايد تطبيق معايير ISO 19650 وكشف التعارضات عبر Navisworks وربط الجداول الزمنية في بريمافيرا P6، مع رواتب شهرية تنافسية تتراوح بين 28,000 و48,000 جنيه مصري.',
      },
      {
        ...createDefaultBlock('IMAGE'),
        id: 'post1-img',
        imageUrl: 'preset:safety-team',
        captionEn: 'BIM & Planning coordination meeting reviewing federated MEP and structural sheets.',
        captionAr: 'اجتماع تنسيق BIM والتخطيط لمراجعة اللوحات الإنشائية والميكانيكية.',
      },
      {
        ...createDefaultBlock('YOUTUBE'),
        id: 'post1-yt',
        youtubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        headingEn: '4D Scheduling & Clash Detection Walkthrough',
        headingAr: 'شرح تطبيقي للجدولة رباعية الأبعاد وكشف التعارضات',
      },
    ],
  },
  {
    id: 'post_site_safety_checklist',
    slug: 'egypt-site-safety-compliance-checklist',
    kind: 'POST',
    template: 'BLOG_POST',
    status: 'PUBLISHED',
    titleEn: 'Zero-LTI Safety Compliance Checklist for Cairo & Red Sea Sites',
    titleAr: 'قائمة التحقق للسلامة المهنية الصفرية في مواقع القاهرة والبحر الأحمر',
    excerptEn: 'Essential permit-to-work, crane rigging inspection, and heat-stress protocols for HSE officers mobilizing new crews.',
    excerptAr: 'إجراءات تصاريح العمل وفحص الرافعات والوقاية من الإجهاد الحراري لمسؤولي السلامة.',
    category: 'Safety & HSE',
    featuredImageUrl: 'preset:safety-team',
    youtubeUrl: '',
    authorName: 'Sara El-Sayed, NEBOSH Dip',
    showInMenu: false,
    showSocialShare: true,
    showSidebar: true,
    source: 'catalog',
    blocks: [
      {
        ...createDefaultBlock('TEXT'),
        id: 'post2-txt',
        headingEn: 'Daily Pre-Shift Mobilization Verification',
        headingAr: 'التحقق اليومي قبل بدء وردية العمل',
        bodyEn:
          'Before any heavy lifting or deep excavation begins, HSE supervisors verify valid operator third-party certificates, wind-speed limits, confined space gas monitoring, and emergency evacuation muster points across all active zones.',
        bodyAr:
          'قبل بدء أي أعمال رفع ثقيل أو حفر عميق، يتحقق مشرفو السلامة من صلاحية شهادات المشغلين وحدود سرعة الرياح وقياس الغازات ونقاط التجمع.',
      },
      createDefaultBlock('COLUMNS'),
      createDefaultBlock('NEWSLETTER'),
    ],
  },
];
