export interface ColorTokenStep {
  step: string;
  hex: string;
  role: { en: string; ar: string };
}

export interface SemanticToken {
  name: string;
  cssVar: string;
  lightHex: string;
  darkHex: string;
  contrastNote: string;
  usage: { en: string; ar: string };
}

export interface TypographyToken {
  token: string;
  role: { en: string; ar: string };
  fontFamily: string;
  size: string;
  lineHeight: string;
  weight: string;
  tracking: string;
  sample: { en: string; ar: string };
}

export const SLATE_SCALE: ColorTokenStep[] = [
  { step: '50', hex: '#F8FAFC', role: { en: 'Light Canvas', ar: 'خلفية فاتحة' } },
  { step: '100', hex: '#F1F5F9', role: { en: 'Subtle Surface', ar: 'سطح ثانوي' } },
  { step: '200', hex: '#E2E8F0', role: { en: 'Hairline Border', ar: 'حدود دقيقة' } },
  { step: '300', hex: '#CBD5E1', role: { en: 'Input Border', ar: 'حدود الحقول' } },
  { step: '400', hex: '#94A3B8', role: { en: 'Dark Muted Text', ar: 'نص ثانوي داكن' } },
  { step: '500', hex: '#64748B', role: { en: 'Placeholder / Icon', ar: 'أيقونات وعناصر' } },
  { step: '600', hex: '#475569', role: { en: 'Light Muted Text', ar: 'نص ثانوي فاتح' } },
  { step: '700', hex: '#334155', role: { en: 'Secondary Ink', ar: 'نص مساعد' } },
  { step: '800', hex: '#1E293B', role: { en: 'Dark Border / Hover', ar: 'حدود الوضع الداكن' } },
  { step: '900', hex: '#0F172A', role: { en: 'Primary Ink / Dark Card', ar: 'النص الأساسي' } },
  { step: '950', hex: '#090D16', role: { en: 'Deep Navy Canvas', ar: 'خلفية داكنة عميقة' } },
];

export const ORANGE_SCALE: ColorTokenStep[] = [
  { step: '50', hex: '#FFF7ED', role: { en: 'Subtle Highlight', ar: 'تمييز خفيف' } },
  { step: '100', hex: '#FFEDD5', role: { en: 'Active Surface Tint', ar: 'خلفية نشطة' } },
  { step: '200', hex: '#FED7AA', role: { en: 'Soft Ring Accent', ar: 'حلقة تركيز' } },
  { step: '400', hex: '#FB923C', role: { en: 'Dark Link Accent', ar: 'رابط وضع داكن' } },
  { step: '500', hex: '#F97316', role: { en: 'Dark Primary CTA', ar: 'زر رئيسي داكن' } },
  { step: '600', hex: '#EA580C', role: { en: 'Light Primary CTA', ar: 'زر رئيسي فاتح' } },
  { step: '700', hex: '#C2410C', role: { en: 'Hover / Pressed', ar: 'حالة التمرير' } },
  { step: '800', hex: '#9A3412', role: { en: 'High-Contrast Text', ar: 'نص عالي التباين' } },
];

export const SEMANTIC_TOKENS: SemanticToken[] = [
  {
    name: 'Background Canvas',
    cssVar: '--background',
    lightHex: '#F8FAFC',
    darkHex: '#090D16',
    contrastNote: '60% Canvas Allocation',
    usage: { en: 'Primary application backdrop', ar: 'الخلفية الأساسية للتطبيق' },
  },
  {
    name: 'Card Surface',
    cssVar: '--card',
    lightHex: '#FFFFFF',
    darkHex: '#111827',
    contrastNote: 'Delta <= 7% Light / <= 12% Dark',
    usage: { en: 'Single-elevation job, talent & KPI cards', ar: 'بطاقات الوظائف والمرشحين والمؤشرات' },
  },
  {
    name: 'Primary Accent (Safety Orange)',
    cssVar: '--primary',
    lightHex: '#EA580C',
    darkHex: '#F97316',
    contrastNote: '10% Accent Budget · >= 4.5:1 CTA',
    usage: { en: 'Primary actions, active tabs, focus rings', ar: 'الإجراءات الأساسية والتبويبات النشطة' },
  },
  {
    name: 'Blueprint Steel (Secondary)',
    cssVar: '--secondary-accent',
    lightHex: '#1E3A8A',
    darkHex: '#38BDF8',
    contrastNote: 'Technical Links & Verified Markers',
    usage: { en: 'Verified license badges & technical refs', ar: 'شارات التوثيق والروابط التقنية' },
  },
  {
    name: 'Success (Nominal / Verified)',
    cssVar: '--success',
    lightHex: '#16A34A',
    darkHex: '#4ADE80',
    contrastNote: 'Paired with CheckCircle icon/label',
    usage: { en: 'Verified employer, passed knockout, hired', ar: 'شركة موثقة، اجتياز الفرز، توظيف' },
  },
  {
    name: 'Warning (Expiring / Urgent)',
    cssVar: '--warning',
    lightHex: '#D97706',
    darkHex: '#FBBF24',
    contrastNote: 'Paired with AlertTriangle icon/label',
    usage: { en: 'Expiring OSHA/NEBOSH ticket, urgent role', ar: 'قرب انتهاء الشهادة، وظيفة عاجلة' },
  },
  {
    name: 'Destructive (Error / Rejected)',
    cssVar: '--destructive',
    lightHex: '#DC2626',
    darkHex: '#F87171',
    contrastNote: 'Paired with XCircle / inline message',
    usage: { en: 'Validation errors, expired license, delete', ar: 'أخطاء الإدخال، رخصة منتهية، حذف' },
  },
];

export const TYPOGRAPHY_SCALE: TypographyToken[] = [
  {
    token: 'display-hero',
    role: { en: 'Hero Display', ar: 'عنوان رئيسي' },
    fontFamily: 'Outfit / IBM Plex Sans Arabic',
    size: 'clamp(2.25rem, 4vw, 3.5rem)',
    lineHeight: '1.1',
    weight: '700',
    tracking: '-0.025em',
    sample: {
      en: 'Build teams for field & site-office.',
      ar: 'ابنِ فرق المواقع والإدارة الهندسية.',
    },
  },
  {
    token: 'heading-section',
    role: { en: 'Section Heading', ar: 'عنوان قسم' },
    fontFamily: 'Outfit / IBM Plex Sans Arabic',
    size: '1.5rem – 2rem (24px–32px)',
    lineHeight: '1.2',
    weight: '600',
    tracking: '-0.02em',
    sample: {
      en: 'Verified Construction & Operations Talent',
      ar: 'كفاءات الإنشاءات والعمليات المساندة الموثقة',
    },
  },
  {
    token: 'heading-card',
    role: { en: 'Card / Panel Title', ar: 'عنوان بطاقة' },
    fontFamily: 'Outfit / IBM Plex Sans Arabic',
    size: '1.125rem (18px)',
    lineHeight: '1.35',
    weight: '600',
    tracking: '-0.01em',
    sample: {
      en: 'Senior Procurement Specialist — Civil Infrastructure',
      ar: 'أخصائي مشتريات أول — مشاريع البنية التحتية',
    },
  },
  {
    token: 'body-ui',
    role: { en: 'Primary UI Body', ar: 'النص الأساسي' },
    fontFamily: 'Plus Jakarta Sans / IBM Plex Sans Arabic',
    size: '0.9375rem – 1rem (15px–16px)',
    lineHeight: '1.6',
    weight: '400',
    tracking: '0em',
    sample: {
      en: 'Structured screening for engineers, trades, HR, finance, procurement, and office support.',
      ar: 'فرز منظم للمهندسين والفنيين والموارد البشرية والمحاسبة والمشتريات والخدمات المكتبية.',
    },
  },
  {
    token: 'meta-caption',
    role: { en: 'Metadata & Helper', ar: 'البيانات الوصفية' },
    fontFamily: 'Plus Jakarta Sans / IBM Plex Sans Arabic',
    size: '0.75rem – 0.8125rem (12px–13px)',
    lineHeight: '1.45',
    weight: '500',
    tracking: '0.005em',
    sample: {
      en: 'Riyadh · Full-time · Accommodation Provided · Posted 2d ago',
      ar: 'الرياض · دوام كامل · سكن مؤمن · نُشر منذ يومين',
    },
  },
  {
    token: 'mono-tabular',
    role: { en: 'Tabular Numerals & Codes', ar: 'الأرقام الجدولية والأكواد' },
    fontFamily: 'JetBrains Mono',
    size: '0.8125rem (13px)',
    lineHeight: '1.4',
    weight: '500',
    tracking: '0em',
    sample: {
      en: 'SAR 14,500 · OSHA #88412 · Match 94% · 28:40',
      ar: '14,500 ر.س · شهادة #88412 · تطابق 94% · 28:40',
    },
  },
];
