export type Lang = 'en' | 'ar';

export interface BilingualText {
  en: string;
  ar: string;
}

export interface SitemapRoute {
  id: string;
  path: string;
  title: BilingualText;
  description: BilingualText;
  access: 'public' | 'seeker' | 'employer' | 'admin';
  keyFeatures: BilingualText[];
}

export interface UserFlow {
  id: string;
  title: BilingualText;
  persona: BilingualText;
  goal: BilingualText;
  steps: {
    stepNumber: number;
    title: BilingualText;
    detail: BilingualText;
    systemOutcome: BilingualText;
  }[];
}

export interface PermissionRow {
  id: string;
  category: 'discovery' | 'seeker' | 'employer' | 'assessments' | 'admin';
  capability: BilingualText;
  guest: string;
  seeker: string;
  viewer: string;
  recruiter: string;
  owner: string;
  admin: string;
}

export interface EntitySpec {
  name: string;
  domain: 'identity' | 'seeker' | 'jobs' | 'talent' | 'assessments' | 'cms';
  summary: BilingualText;
  keyColumns: string[];
  relations: string[];
  indexes?: string[];
}

export const UI_COPY = {
  brand: 'BuildHire',
  nav: {
    sitemap: { en: 'Sitemap', ar: 'خريطة الموقع' },
    flows: { en: 'User Flows', ar: 'مسارات المستخدم' },
    permissions: { en: 'Permissions', ar: 'الصلاحيات' },
    erModel: { en: 'ER Model', ar: 'نموذج البيانات' },
  },
  exportAction: { en: 'Download Spec MD', ar: 'تحميل المواصفات' },
  copied: { en: 'Copied to clipboard', ar: 'تم النسخ' },
  phaseKicker: {
    en: 'Admin Architecture · Sitemap, Flows, RBAC & Domain Specification',
    ar: 'هندسة المدير · خريطة الموقع ومسارات المستخدم ومواصفات النظام',
  },
  heroTitle: {
    en: 'Product Blueprint for Construction & Site-Office Recruitment',
    ar: 'المخطط الهندسي لمنصة توظيف قطاع الإنشاءات والوظائف الإدارية المساندة',
  },
  heroSubtitle: {
    en: 'Interactive sitemap, end-to-end user journeys, role-based access control matrix, and normalized PostgreSQL data model covering field trades, engineering, HR, accounting, procurement, and office support.',
    ar: 'خريطة تفاعلية للموقع، مسارات المستخدمين، مصفوفة الصلاحيات والأدوار، ونموذج قاعدة بيانات PostgreSQL معياري يغطي المهن الميدانية والهندسية ووظائف الموارد البشرية والمحاسبة والمشتريات والمساعدة الإدارية وخدمات المكتب.',
  },
  stats: [
    { label: { en: 'Core Routes', ar: 'المسارات الأساسية' }, value: '34' },
    { label: { en: 'User Personas', ar: 'شرائح المستخدمين' }, value: '7' },
    { label: { en: 'RBAC Roles', ar: 'الأدوار والصلاحيات' }, value: '6' },
    { label: { en: 'Normalized Tables', ar: 'الجداول المعيارية' }, value: '38' },
  ],
  personaStripTitle: {
    en: 'Covered Talent Tracks & Organizational Roles',
    ar: 'المسارات الوظيفية والتخصصات المشمولة في المنصة',
  },
  personaGroups: [
    {
      title: { en: 'Field Trades & Site Leadership', ar: 'المهن الميدانية وإدارة المواقع' },
      items: {
        en: 'Site Engineers · Project Managers · Foremen · Safety Officers (HSE) · Welders · Electricians · Plumbers · Crane Operators · Laborers',
        ar: 'مهندسو المواقع · مديرو المشاريع · المراقبون · مسؤولو السلامة · اللحامون · الكهربائيون · السباكون · مشغلو الرافعات · العمال',
      },
    },
    {
      title: { en: 'Engineering, Planning & BIM', ar: 'الهندسة والتخطيط ونمذجة المعلومات' },
      items: {
        en: 'Quantity Surveyors · Estimators · AutoCAD Drafters · Revit BIM Coordinators · Primavera P6 Planners · QA/QC Engineers',
        ar: 'حاسبو الكميات · مسؤولو التسعير · رسامو أوتوكاد · منسقو ريفيت BIM · مخططو بريمافيرا P6 · مهندسو الجودة',
      },
    },
    {
      title: { en: 'Corporate & Site-Office Operations', ar: 'العمليات الإدارية والمكتبية المساندة' },
      items: {
        en: 'Administrative Office Assistants · Human Resource Workers · Accounting & Finance Workers · Procurement Workers · Office Boy / Support Workers',
        ar: 'المساعدون الإداريون · موظفو الموارد البشرية · موظفو المحاسبة والمالية · موظفو المشتريات · عمال الخدمات المكتبية والضيافة (أوفيس بوي)',
      },
    },
  ],
};

export const SITEMAP_ROUTES: SitemapRoute[] = [
  {
    id: 'home',
    path: '/',
    title: { en: 'Home & Discovery Portal', ar: 'الصفحة الرئيسية والاستكشاف' },
    description: {
      en: 'Hero keyword/location search, trending construction & office roles, featured verified employers, platform metrics, and onboarding CTAs.',
      ar: 'محرك بحث رئيسي، التخصصات الرائجة الميدانية والإدارية، الشركات الموثقة، إحصاءات المنصة، ودعوات التسجيل.',
    },
    access: 'public',
    keyFeatures: [
      { en: 'CMS-driven block sections', ar: 'أقسام مرنة تدار من نظام المحتوى' },
      { en: 'Instant EN / AR RTL switch', ar: 'تبديل فوري بين العربية والإنجليزية' },
    ],
  },
  {
    id: 'jobs-list',
    path: '/jobs',
    title: { en: 'Job Search & Saved Alerts', ar: 'البحث عن الوظائف والتنبيهات' },
    description: {
      en: 'PostgreSQL tsvector full-text search with filters for trade/department, radius, salary, certifications, accommodation/transport, and saved search email alerts.',
      ar: 'بحث نصي كامل عبر PostgreSQL مع فلاتر التخصص، النطاق الجغرافي، الراتب، الشهادات، السكن والمواصلات، وحفظ التنبيهات.',
    },
    access: 'public',
    keyFeatures: [
      { en: 'tsvector + GIN ranked results', ar: 'نتائج بحث مرتبة بفهارس GIN' },
      { en: 'Saved searches with email digest', ar: 'تنبيهات بريدية للوظائف المحفوظة' },
    ],
  },
  {
    id: 'job-detail',
    path: '/jobs/[slug]',
    title: { en: 'SEO Job Detail & Social Share', ar: 'تفاصيل الوظيفة والمشاركة الاجتماعية' },
    description: {
      en: 'Clean slug URL with JobPosting JSON-LD, sticky Apply drawer, screening questions, UTM tracking, and 1080×1080 / 1080×1920 QR share card generator.',
      ar: 'رابط صديق لمحركات البحث مع JSON-LD، زر تقديم ثابت، أسئلة فرز، تتبع UTM، ومولد بطاقات مشاركة مع QR.',
    },
    access: 'public',
    keyFeatures: [
      { en: 'Instagram & Snapchat PNG cards', ar: 'توليد بطاقات إنستغرام وسناب شات' },
      { en: 'Dynamic OpenGraph & Twitter cards', ar: 'وسوم معاينة اجتماعية ديناميكية' },
    ],
  },
  {
    id: 'companies',
    path: '/companies/[slug]',
    title: { en: 'Employer Profile & Projects', ar: 'ملف الشركة والمشاريع النشطة' },
    description: {
      en: 'Company cover, verification status, safety record statement, active construction projects, benefits, and live open positions.',
      ar: 'هوية الشركة، حالة التوثيق، سجل السلامة المهنية، المشاريع الجارية، المزايا، والوظائف المتاحة.',
    },
    access: 'public',
    keyFeatures: [
      { en: 'Verified contractor badge', ar: 'شارة توثيق المقاول والشركة' },
      { en: 'Safety & active project showcase', ar: 'عرض سجل السلامة والمشاريع' },
    ],
  },
  {
    id: 'seeker-profile',
    path: '/seeker/profile',
    title: { en: 'Seeker Profile & Credentials', ar: 'ملف الباحث عن عمل والشهادات' },
    description: {
      en: 'Onboarding wizard, work history, trade or office specialization (HR, Finance, Procurement, Admin, Office Support), license expiry tracking, and privacy controls.',
      ar: 'معالج الإعداد، الخبرات، التخصص الميداني أو الإداري، تواريخ انتهاء الرخص والشهادات، وإعدادات الخصوصية.',
    },
    access: 'seeker',
    keyFeatures: [
      { en: 'Profile completeness meter', ar: 'مؤشر اكتمال الملف الشخصي' },
      { en: 'Public / Employers-Only / Hidden', ar: 'تحكم كامل بالخصوصية' },
    ],
  },
  {
    id: 'resume-studio',
    path: '/seeker/resume-builder',
    title: { en: 'ATS Resume Studio & Parser', ar: 'منشئ السيرة الذاتية وفحص ATS' },
    description: {
      en: 'PDF/DOCX upload with Gemini extraction review, 6–8 single-column ATS templates, live keyword score checker, and text-selectable PDF/DOCX export.',
      ar: 'رفع السيرة واستخراج البيانات بالذكاء الاصطناعي، 6–8 قوالب متوافقة مع ATS، فاحص كلمات مفتاحية، وتصدير PDF/DOCX.',
    },
    access: 'seeker',
    keyFeatures: [
      { en: 'Multi-version CV library', ar: 'حفظ نسخ متعددة من السيرة الذاتية' },
      { en: 'Actionable ATS gap suggestions', ar: 'توصيات فورية لتحسين التوافق' },
    ],
  },
  {
    id: 'assessments',
    path: '/seeker/assessments',
    title: { en: 'Multi-Track Assessment Center', ar: 'مركز الاختبارات والتقييم' },
    description: {
      en: 'Timed randomized tests for English (CEFR A1–C2), Cognitive Aptitude, Microsoft Excel, AutoCAD, Revit, and Primavera P6 with anti-cheat warnings and certificates.',
      ar: 'اختبارات مؤقتة وعشوائية للغة الإنجليزية، القدرات الذهنية، إكسل، أوتوكاد، ريفيت، وبريمافيرا مع شهادات قابلة للتحميل.',
    },
    access: 'seeker',
    keyFeatures: [
      { en: 'EEO & non-clinical disclaimer', ar: 'إقرار امتثال غير سريري وشفافية التقييم' },
      { en: 'Opt-in profile score badges', ar: 'تحكم المرشح بإظهار شارات النتائج' },
    ],
  },
  {
    id: 'employer-pipeline',
    path: '/employer/jobs/[id]/pipeline',
    title: { en: 'CV Screening & Kanban Pipeline', ar: 'فرز السير الذاتية ولوحة التوظيف' },
    description: {
      en: 'Assistive deterministic match scoring with transparent explanations, knockout filtering, and drag-and-drop Kanban stages.',
      ar: 'ترتيب مساعد للمتقدمين مع تفسير شفاف لسبب الدرجة، تصفية الأسئلة الإقصائية، ولوحة كانبان للمراحل.',
    },
    access: 'employer',
    keyFeatures: [
      { en: 'Human-in-the-loop scoring only', ar: 'تقييم مساعد والقرار النهائي بشري' },
      { en: 'New -> Screened -> Interview -> Offer -> Hired', ar: 'مراحل توظيف متكاملة' },
    ],
  },
  {
    id: 'employer-talent',
    path: '/employer/talent',
    title: { en: 'Talent Search, Pools & Messaging', ar: 'البحث عن الكفاءات والمراسلة' },
    description: {
      en: 'Filter public profiles by trade/role, certifications, test scores, language, and availability; save to talent pools, add private notes, and message candidates.',
      ar: 'تصفية المرشحين حسب المهنة والشهادات ونتائج الاختبارات، الحفظ في قوائم الكفاءات، تدوين الملاحظات الخاصة، والمراسلة.',
    },
    access: 'employer',
    keyFeatures: [
      { en: 'Configurable plan credit limits', ar: 'حدود مشاهدة قابلة للضبط حسب الباقة' },
      { en: 'In-app chat + email notifications', ar: 'مراسلة داخلية مع إشعارات بريدية' },
    ],
  },
  {
    id: 'admin-cms',
    path: '/admin/cms/pages',
    title: { en: 'Admin Console & CMS Builder', ar: 'لوحة الإدارة ومنشئ الصفحات' },
    description: {
      en: 'Block-based CMS editor with revision history, SEO controls, menu/footer management, employer verification, job moderation, test CSV import, and audit logs.',
      ar: 'محرر صفحات بالكتل مع سجل المراجعات، إعدادات SEO، القوائم، توثيق الشركات، استيراد أسئلة الاختبارات، وسجل التدقيق.',
    },
    access: 'admin',
    keyFeatures: [
      { en: 'Zero-code taxonomy & test edits', ar: 'تعديل التصنيفات والاختبارات دون برمجة' },
      { en: 'Feature flags & plan config', ar: 'إدارة الميزات والخطط وسجل التدقيق' },
    ],
  },
];

export const USER_FLOWS: UserFlow[] = [
  {
    id: 'seeker-onboarding',
    title: {
      en: 'Job Seeker Onboarding & Verified Credentials',
      ar: 'تسجيل الباحث عن عمل وتوثيق المؤهلات',
    },
    persona: {
      en: 'Field Engineer, Technician, HR, Finance, Procurement, Admin Assistant, or Office Support',
      ar: 'مهندس موقع، فني، موارد بشرية، محاسبة، مشتريات، مساعد إداري، أو خدمات مكتبية',
    },
    goal: {
      en: 'Create a searchable, verified construction or site-office profile with structured credentials and privacy control.',
      ar: 'إنشاء ملف احترافي متكامل مع الشهادات وتواريخ انتهائها وضبط الخصوصية.',
    },
    steps: [
      {
        stepNumber: 1,
        title: { en: 'Account & Verification', ar: 'إنشاء الحساب والتوثيق' },
        detail: {
          en: 'Register with email/password or Google Sign-In and confirm email verification link.',
          ar: 'التسجيل بالبريد وكلمة المرور أو حساب جوجل وتأكيد رابط التحقق.',
        },
        systemOutcome: {
          en: 'Creates user record with job_seeker role and initializes preference defaults.',
          ar: 'إنشاء سجل المستخدم بصلاحية باحث عن عمل وتهيئة الإعدادات.',
        },
      },
      {
        stepNumber: 2,
        title: { en: 'Track & Role Classification', ar: 'تحديد المسار والتخصص' },
        detail: {
          en: 'Select track (Field Trades, Engineering/BIM, or Corporate & Site-Office: Admin Assistant, HR, Accounting & Finance, Procurement, Office Boy).',
          ar: 'اختيار المسار الميداني أو الهندسي أو الإداري المساند (مساعد إداري، موارد بشرية، محاسبة، مشتريات، أوفيس بوي).',
        },
        systemOutcome: {
          en: 'Tailors suggested skills, license fields, and recommended assessments.',
          ar: 'تخصيص المهارات المقترحة وحقول الشهادات والاختبارات الملائمة.',
        },
      },
      {
        stepNumber: 3,
        title: { en: 'CV Extraction or ATS Studio', ar: 'استخراج السيرة أو بناؤها' },
        detail: {
          en: 'Upload PDF/DOCX for AI extraction (reviewed & confirmed by candidate) or build from 6–8 ATS templates.',
          ar: 'رفع السيرة لتحليلها بالذكاء الاصطناعي مع مراجعة المرشح وتأكيده، أو استخدام منشئ السيرة.',
        },
        systemOutcome: {
          en: 'Stores versioned resume and populates structured work_experiences and skills.',
          ar: 'حفظ نسخة السيرة وتعبئة الخبرات والمهارات في قاعدة البيانات.',
        },
      },
      {
        stepNumber: 4,
        title: { en: 'Certifications, Logistics & Privacy', ar: 'الشهادات والخصوصية' },
        detail: {
          en: 'Add OSHA/NEBOSH/CSCS/PMP/CPA/CIPS licenses with expiry dates, shift/relocation flags, and visibility mode.',
          ar: 'إضافة الشهادات وتواريخ الانتهاء وتفضيلات العمل بالمواقع والانتقال ومستوى الخصوصية.',
        },
        systemOutcome: {
          en: 'Updates Profile Completeness Meter and indexes profile for employer talent search.',
          ar: 'تحديث مؤشر اكتمال الملف وإتاحته لبحث الشركات حسب الخصوصية.',
        },
      },
    ],
  },
  {
    id: 'job-apply-share',
    title: {
      en: 'Job Discovery, UTM Social Sharing & Sticky Apply',
      ar: 'استكشاف الوظائف، المشاركة الاجتماعية والتقديم',
    },
    persona: {
      en: 'Job Seeker & Employer Talent Marketer',
      ar: 'الباحث عن عمل ومسؤول استقطاب الكفاءات',
    },
    goal: {
      en: 'Find relevant site or office roles rapidly, distribute branded job cards across 7 social networks, and apply with screening answers.',
      ar: 'الوصول السريع للوظائف ونشرها عبر 7 منصات اجتماعية مع التقديم السريع.',
    },
    steps: [
      {
        stepNumber: 1,
        title: { en: 'Multi-Faceted PostgreSQL Search', ar: 'البحث المتقدم بالمرشحات' },
        detail: {
          en: 'Filter by keyword, trade/department, radius, salary, required cert, accommodation/transport, and save search alerts.',
          ar: 'التصفية بالكلمات المفتاحية، التخصص، المسافة، الراتب، الشهادات، السكن والمواصلات، وحفظ البحث.',
        },
        systemOutcome: {
          en: 'Executes ranked tsvector GIN query and stores saved_searches rule for digest alerts.',
          ar: 'تنفيذ استعلام نصي سريع وحفظ قاعدة التنبيه البريدي.',
        },
      },
      {
        stepNumber: 2,
        title: { en: 'UTM Share & Story Card Export', ar: 'المشاركة وتوليد بطاقة القصة' },
        detail: {
          en: 'Share via Facebook, X, LinkedIn, Telegram, WhatsApp, or download 1080×1080 & 1080×1920 QR PNG cards for Instagram/Snapchat.',
          ar: 'مشاركة الرابط المرفق بوسوم UTM أو تحميل بطاقة 1080×1080 و1080×1920 لإنستغرام وسناب شات.',
        },
        systemOutcome: {
          en: 'Logs share_events and attributes resulting applications back to each social channel.',
          ar: 'تسجيل أحداث المشاركة وربط المتقدمين بالقناة الاجتماعية الأعلى أداءً.',
        },
      },
      {
        stepNumber: 3,
        title: { en: 'Sticky Apply & Knockout Answers', ar: 'التقديم السريع وأسئلة الفرز' },
        detail: {
          en: 'Pick a resume version, answer employer screening questions, and submit.',
          ar: 'اختيار نسخة السيرة الذاتية والإجابة على أسئلة الفرز وإرسال الطلب.',
        },
        systemOutcome: {
          en: 'Computes transparent assistive match breakdown and places candidate in Kanban New column.',
          ar: 'حساب درجة التطابق التفسيرية وإدراج المتقدم في مرحلة الطلبات الجديدة.',
        },
      },
    ],
  },
  {
    id: 'employer-screening',
    title: {
      en: 'Employer Screening Kanban & Talent Outreach',
      ar: 'فرز المتقدمين والبحث الاستباقي عن الكفاءات',
    },
    persona: {
      en: 'Employer Owner, Recruiter, or Viewer',
      ar: 'مالك حساب الشركة أو مسؤول التوظيف أو المشاهد',
    },
    goal: {
      en: 'Evaluate applicants transparently, collaborate with site managers, and source passive talent within plan credits.',
      ar: 'تقييم المتقدمين بشفافية، التعاون مع الفريق، واستقطاب الكفاءات المتاحة.',
    },
    steps: [
      {
        stepNumber: 1,
        title: { en: 'Transparent Match Review', ar: 'مراجعة درجة التطابق بشفافية' },
        detail: {
          en: 'Inspect itemized "Why this score" factors (matched certs, experience years, trade/office skills, knockout flags).',
          ar: 'استعراض أسباب التطابق بالتفصيل (الشهادات، سنوات الخبرة، المهارات، وإجابات الفرز).',
        },
        systemOutcome: {
          en: 'Displays assistive score strictly as guidance; human reviewer chooses next stage.',
          ar: 'عرض التقييم كأداة مساعدة فقط مع إبقاء قرار الانتقال بيد مسؤول التوظيف.',
        },
      },
      {
        stepNumber: 2,
        title: { en: 'Kanban Pipeline & Notes', ar: 'تحريك المراحل وتدوين الملاحظات' },
        detail: {
          en: 'Move cards across New -> Screened -> Interview -> Offer -> Hired/Rejected and attach private team notes.',
          ar: 'نقل البطاقات عبر مراحل التوظيف وإضافة ملاحظات داخلية للفريق.',
        },
        systemOutcome: {
          en: 'Persists stage transition, writes audit log, and notifies candidate on status updates.',
          ar: 'تحديث المرحلة وتسجيل التدقيق وإرسال إشعار للمرشح.',
        },
      },
      {
        stepNumber: 3,
        title: { en: 'Credit-Metered Talent Search', ar: 'البحث في قاعدة المواهب بالرصيد' },
        detail: {
          en: 'Filter public candidates by certs and test badges, save to Talent Pools, send Apply Invitations, and message directly.',
          ar: 'البحث بالشهادات ونتائج الاختبارات، الحفظ في قوائم الكفاءات، وإرسال دعوات التقديم والرسائل.',
        },
        systemOutcome: {
          en: 'Deducts configurable view credits per newly unlocked profile and opens conversation thread.',
          ar: 'خصم رصيد المشاهدة القابل للضبط وفتح قناة مراسلة مباشرة.',
        },
      },
    ],
  },
  {
    id: 'assessments-flow',
    title: {
      en: 'Timed 6-Track Assessments & Certification',
      ar: 'الاختبارات الموقوتة وإصدار الشهادات',
    },
    persona: {
      en: 'Job Seeker & Admin Question Bank Manager',
      ar: 'الباحث عن عمل ومدير بنك الأسئلة',
    },
    goal: {
      en: 'Validate practical language, cognitive, and software skills (Excel, AutoCAD, Revit, Primavera P6) fairly.',
      ar: 'قياس المهارات اللغوية والذهنية والتقنية بعدالة وشفافية.',
    },
    steps: [
      {
        stepNumber: 1,
        title: { en: 'Disclaimer & Attempt Start', ar: 'الإقرار وبدء المحاولة' },
        detail: {
          en: 'Candidate reviews non-clinical screening-aid disclaimer and launches timed test (English CEFR, Cognitive, Excel, AutoCAD, Revit, or Primavera).',
          ar: 'الاطلاع على إخلاء المسؤولية وبدء الاختبار المؤقت في أحد المسارات الستة.',
        },
        systemOutcome: {
          en: 'Randomizes question bank subset and answer order with server-anchored deadline.',
          ar: 'توليد ترتيب عشوائي للأسئلة والخيارات وضبط مؤقت السيرفر.',
        },
      },
      {
        stepNumber: 2,
        title: { en: 'Proctored Timer & Scoring', ar: 'المؤقت والتصحيح الآلي' },
        detail: {
          en: 'Tracks tab switches with warnings; upon completion calculates CEFR grade (A1–C2) or score/percentile.',
          ar: 'رصد تبديل النوافذ مع تنبيهات، وحساب مستوى CEFR أو النسبة المئوية عند التسليم.',
        },
        systemOutcome: {
          en: 'Generates downloadable certificate and lets candidate toggle public badge visibility.',
          ar: 'إصدار شهادة قابلة للتحميل ومنح المرشح خيار إظهارها بملفه.',
        },
      },
    ],
  },
];

export const PERMISSION_MATRIX: PermissionRow[] = [
  {
    id: 'view-jobs-cms',
    category: 'discovery',
    capability: { en: 'Browse Published Jobs, Companies & CMS Pages', ar: 'تصفح الوظائف والشركات وصفحات المحتوى' },
    guest: 'Yes',
    seeker: 'Yes',
    viewer: 'Yes',
    recruiter: 'Yes',
    owner: 'Yes',
    admin: 'Full',
  },
  {
    id: 'apply-save',
    category: 'seeker',
    capability: { en: 'Apply to Jobs, Save Jobs & Saved Search Alerts', ar: 'التقديم للوظائف وحفظ البحث والتنبيهات' },
    guest: '—',
    seeker: 'Yes',
    viewer: '—',
    recruiter: '—',
    owner: '—',
    admin: 'Full',
  },
  {
    id: 'seeker-profile-certs',
    category: 'seeker',
    capability: { en: 'Edit Profile, Certifications & Privacy Controls', ar: 'تعديل الملف والشهادات وإعدادات الخصوصية' },
    guest: '—',
    seeker: 'Own',
    viewer: '—',
    recruiter: '—',
    owner: '—',
    admin: 'Full',
  },
  {
    id: 'resume-ats',
    category: 'seeker',
    capability: { en: 'Upload Resumes, AI Parse Review & ATS Builder Export', ar: 'رفع السير ومراجعة الاستخراج ومنشئ ATS' },
    guest: '—',
    seeker: 'Own',
    viewer: '—',
    recruiter: '—',
    owner: '—',
    admin: 'Full',
  },
  {
    id: 'take-assessments',
    category: 'assessments',
    capability: { en: 'Take 6-Track Assessments & Toggle Profile Badges', ar: 'أداء الاختبارات الستة والتحكم بشارات الملف' },
    guest: '—',
    seeker: 'Own',
    viewer: '—',
    recruiter: '—',
    owner: '—',
    admin: 'Full',
  },
  {
    id: 'view-kanban-notes',
    category: 'employer',
    capability: { en: 'View Job Applicants, Match Breakdown & Notes', ar: 'عرض المتقدمين وتفسير التطابق والملاحظات' },
    guest: '—',
    seeker: '—',
    viewer: 'Read',
    recruiter: 'Read/Write',
    owner: 'Read/Write',
    admin: 'Full',
  },
  {
    id: 'manage-jobs-pipeline',
    category: 'employer',
    capability: { en: 'Create/Edit/Pause Jobs & Move Kanban Stages', ar: 'إنشاء وإدارة الوظائف وتحريك مراحل التوظيف' },
    guest: '—',
    seeker: '—',
    viewer: '—',
    recruiter: 'Yes',
    owner: 'Yes',
    admin: 'Full',
  },
  {
    id: 'talent-search-msg',
    category: 'employer',
    capability: { en: 'Search Talent, Manage Pools, Invite & Message', ar: 'البحث عن الكفاءات وقوائم المواهب والمراسلة' },
    guest: 'Preview',
    seeker: 'Reply Only',
    viewer: '—',
    recruiter: 'Yes (Credited)',
    owner: 'Yes (Credited)',
    admin: 'Full',
  },
  {
    id: 'company-team-billing',
    category: 'employer',
    capability: { en: 'Edit Company Profile, Team Seats & Plan Credits', ar: 'إدارة ملف الشركة وأعضاء الفريق والرصيد' },
    guest: '—',
    seeker: '—',
    viewer: '—',
    recruiter: '—',
    owner: 'Yes',
    admin: 'Full',
  },
  {
    id: 'admin-verify-mod',
    category: 'admin',
    capability: { en: 'Verify Employers, Moderate Jobs & Flagged Reports', ar: 'توثيق الشركات ومراجعة الوظائف والبلاغات' },
    guest: '—',
    seeker: '—',
    viewer: '—',
    recruiter: '—',
    owner: '—',
    admin: 'Yes',
  },
  {
    id: 'admin-tests-cms',
    category: 'admin',
    capability: { en: 'Manage Test Question Banks, CMS Pages & Taxonomies', ar: 'إدارة بنك الأسئلة ومنشئ الصفحات والتصنيفات' },
    guest: '—',
    seeker: '—',
    viewer: '—',
    recruiter: '—',
    owner: '—',
    admin: 'Yes',
  },
  {
    id: 'admin-audit-gdpr',
    category: 'admin',
    capability: { en: 'Inspect Audit Logs, Feature Flags & GDPR Compliance', ar: 'سجل التدقيق ومفاتيح الميزات وامتثال البيانات' },
    guest: '—',
    seeker: 'Own Export',
    viewer: '—',
    recruiter: '—',
    owner: '—',
    admin: 'Full',
  },
];

export const ER_ENTITIES: EntitySpec[] = [
  {
    name: 'users',
    domain: 'identity',
    summary: { en: 'Core authentication identity across Firebase Google Sign-In and email/password.', ar: 'الهوية الأساسية للحسابات عبر جوجل أو البريد وكلمة المرور.' },
    keyColumns: ['id (PK)', 'firebase_uid (UQ)', 'email (UQ)', 'password_hash', 'email_verified_at', 'locale', 'deleted_at'],
    relations: ['1:1 job_seeker_profiles', '1:N company_members', '1:N applications'],
    indexes: ['idx_users_email', 'idx_users_firebase_uid'],
  },
  {
    name: 'roles & user_roles',
    domain: 'identity',
    summary: { en: 'System-wide RBAC role definitions and user assignments.', ar: 'تعريفات الأدوار والصلاحيات على مستوى المنصة.' },
    keyColumns: ['id (PK)', 'slug (UQ)', 'permissions_json', 'user_id (FK)', 'role_id (FK)'],
    relations: ['N:M users <-> roles'],
  },
  {
    name: 'job_seeker_profiles',
    domain: 'seeker',
    summary: { en: 'Structured candidate profile supporting field trades, engineering, HR, finance, procurement, admin assistant, and office support.', ar: 'ملف الباحث عن عمل لجميع التخصصات الميدانية والإدارية والمكتبية.' },
    keyColumns: ['id (PK)', 'user_id (FK)', 'primary_category_id (FK)', 'headline', 'years_exp', 'expected_salary', 'availability', 'relocate_ok', 'remote_site_ok', 'privacy_mode', 'completeness_pct'],
    relations: ['1:N work_experiences', '1:N education', '1:N user_certifications', '1:N user_skills'],
    indexes: ['idx_seeker_privacy_category', 'gin_seeker_search_tsv'],
  },
  {
    name: 'work_experiences & education',
    domain: 'seeker',
    summary: { en: 'Chronological site projects, corporate roles, and academic credentials.', ar: 'سجل الخبرات العملية والمشاريع والمؤهلات التعليمية.' },
    keyColumns: ['id (PK)', 'profile_id (FK)', 'company_or_institution', 'role_or_degree', 'project_type', 'start_date', 'end_date', 'is_current'],
    relations: ['N:1 job_seeker_profiles'],
  },
  {
    name: 'skills & user_skills',
    domain: 'seeker',
    summary: { en: 'Controlled trade, software (AutoCAD/Revit/Primavera/Excel), and office operations skills.', ar: 'قائمة المهارات الفنية والميدانية والإدارية والمحاسبية.' },
    keyColumns: ['id (PK)', 'slug (UQ)', 'name_en', 'name_ar', 'proficiency_level', 'years_used'],
    relations: ['N:M job_seeker_profiles <-> skills'],
  },
  {
    name: 'certifications & user_certifications',
    domain: 'seeker',
    summary: { en: 'Industry licenses (OSHA, NEBOSH, CSCS, PMP, Crane, CPA, SHRM, CIPS) with expiry and verification status.', ar: 'الشهادات والرخص المهنية مع تواريخ الانتهاء وحالة التوثيق.' },
    keyColumns: ['id (PK)', 'profile_id (FK)', 'certification_id (FK)', 'credential_no', 'issued_at', 'expires_at', 'verified_status'],
    relations: ['N:1 job_seeker_profiles', 'N:1 certifications'],
    indexes: ['idx_user_certs_expiry_verified'],
  },
  {
    name: 'resumes, resume_versions & resume_templates',
    domain: 'seeker',
    summary: { en: 'Uploaded PDF/DOCX versions, Gemini-parsed JSON snapshots, and 6–8 ATS templates.', ar: 'نسخ السير الذاتية المرفوعة وبياناتها المستخرجة وقوالب ATS.' },
    keyColumns: ['id (PK)', 'user_id (FK)', 'resume_id (FK)', 'template_id (FK)', 'storage_key', 'parsed_json', 'ats_score', 'virus_scan_status'],
    relations: ['1:N resume_versions', 'N:1 resume_templates'],
  },
  {
    name: 'employer_companies & company_members',
    domain: 'jobs',
    summary: { en: 'Verified contractor/developer profiles, safety records, active projects, and multi-seat teams.', ar: 'ملفات الشركات والمقاولين وسجل السلامة وأعضاء الفريق.' },
    keyColumns: ['id (PK)', 'slug (UQ)', 'name', 'sector', 'safety_statement', 'verification_status', 'plan_id (FK)', 'member_role (owner|recruiter|viewer)'],
    relations: ['1:N company_members', '1:N jobs', '1:N talent_pools'],
  },
  {
    name: 'jobs, job_categories & job_screening_questions',
    domain: 'jobs',
    summary: { en: 'Job posts with rich text, site logistics (accommodation/transport), knockout questions, and tsvector GIN search.', ar: 'إعلانات الوظائف مع اللوجستيات وأسئلة الفرز وفهرسة البحث الكامل.' },
    keyColumns: ['id (PK)', 'company_id (FK)', 'category_id (FK)', 'slug (UQ)', 'status', 'employment_type', 'salary_min', 'salary_max', 'accommodation_provided', 'transport_provided', 'search_tsv (tsvector)'],
    relations: ['N:1 employer_companies', '1:N job_screening_questions', '1:N applications'],
    indexes: ['gin_jobs_search_tsv', 'idx_jobs_status_published'],
  },
  {
    name: 'applications, application_answers & application_stages',
    domain: 'jobs',
    summary: { en: 'Applicant submissions, knockout responses, deterministic match score breakdown, and Kanban stage history.', ar: 'طلبات التوظيف وإجابات الفرز وتفصيل التطابق ومراحل لوحة كانبان.' },
    keyColumns: ['id (PK)', 'job_id (FK)', 'user_id (FK)', 'resume_version_id (FK)', 'stage_id (FK)', 'match_score', 'match_reasons_json', 'knockout_passed'],
    relations: ['N:1 jobs', 'N:1 users', '1:N application_answers'],
    indexes: ['uq_applications_job_user', 'idx_applications_stage'],
  },
  {
    name: 'saved_jobs, saved_searches & share_events',
    domain: 'jobs',
    summary: { en: 'Candidate bookmarks, search alert digests, and UTM social attribution tracking.', ar: 'الوظائف المحفوظة وتنبيهات البحث وتتبع المشاركات الاجتماعية UTM.' },
    keyColumns: ['id (PK)', 'user_id (FK)', 'job_id (FK)', 'filters_json', 'alert_freq', 'platform', 'utm_source', 'utm_campaign'],
    relations: ['N:1 users', 'N:1 jobs'],
  },
  {
    name: 'talent_pools, candidate_notes, conversations & messages',
    domain: 'talent',
    summary: { en: 'Employer talent curation pools, private recruiter notes, and real-time/in-app messaging threads.', ar: 'قوائم الكفاءات والملاحظات الخاصة ومحادثات المراسلة الداخلية.' },
    keyColumns: ['id (PK)', 'company_id (FK)', 'pool_id (FK)', 'profile_id (FK)', 'author_id (FK)', 'conversation_id (FK)', 'body'],
    relations: ['1:N talent_pool_items', '1:N messages'],
  },
  {
    name: 'tests, test_questions, test_attempts & test_answers',
    domain: 'assessments',
    summary: { en: '6 assessment tracks (English CEFR, Cognitive, Excel, AutoCAD, Revit, Primavera), randomized attempts, and anti-cheat logs.', ar: 'بنك أسئلة المسارات الستة ومحاولات الاختبار وسجل المراقبة والنتائج.' },
    keyColumns: ['id (PK)', 'slug', 'category', 'question_bank_json', 'difficulty', 'attempt_id (FK)', 'score_pct', 'cefr_level', 'tab_switches', 'badge_visible'],
    relations: ['1:N test_questions', '1:N test_attempts', '1:N test_answers'],
  },
  {
    name: 'notifications & notification_preferences',
    domain: 'talent',
    summary: { en: 'In-app notification inbox and per-channel email/push opt-in settings.', ar: 'مركز الإشعارات وتفضيلات التنبيهات البريدية والداخلية.' },
    keyColumns: ['id (PK)', 'user_id (FK)', 'type', 'payload_json', 'read_at', 'email_enabled'],
    relations: ['N:1 users'],
  },
  {
    name: 'cms_pages, cms_blocks, cms_page_revisions, menus, site_settings, feature_flags & audit_logs',
    domain: 'cms',
    summary: { en: 'Block-based page builder with revisions, SEO fields, menus, configurable plans, feature flags, and security audit trail.', ar: 'نظام إدارة الصفحات والكتل، المراجعات، القوائم، الإعدادات، الميزات، وسجل التدقيق.' },
    keyColumns: ['id (PK)', 'slug (UQ)', 'status', 'seo_json', 'blocks_json', 'revision_no', 'flag_key', 'actor_id (FK)', 'action'],
    relations: ['1:N cms_blocks', '1:N cms_page_revisions', 'N:1 users'],
  },
];

export const MERMAID_ER_DIAGRAM = `erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned_to
    users ||--o| job_seeker_profiles : owns
    users ||--o{ company_members : belongs_to
    employer_companies ||--o{ company_members : employs

    job_seeker_profiles ||--o{ work_experiences : has
    job_seeker_profiles ||--o{ education : has
    job_seeker_profiles ||--o{ user_skills : has
    skills ||--o{ user_skills : referenced_in
    job_seeker_profiles ||--o{ user_certifications : holds
    certifications ||--o{ user_certifications : defines

    users ||--o{ resumes : owns
    resumes ||--o{ resume_versions : versions
    resume_templates ||--o{ resume_versions : styles

    employer_companies ||--o{ jobs : posts
    job_categories ||--o{ jobs : categorizes
    jobs ||--o{ job_screening_questions : asks
    jobs ||--o{ applications : receives
    users ||--o{ applications : submits
    resume_versions ||--o{ applications : attached_to
    application_stages ||--o{ applications : tracks
    applications ||--o{ application_answers : includes
    job_screening_questions ||--o{ application_answers : answers

    users ||--o{ saved_jobs : saves
    jobs ||--o{ saved_jobs : bookmarked_by
    users ||--o{ saved_searches : configures
    jobs ||--o{ share_events : tracked_for

    employer_companies ||--o{ talent_pools : curates
    talent_pools ||--o{ talent_pool_items : contains
    job_seeker_profiles ||--o{ talent_pool_items : listed_in
    employer_companies ||--o{ candidate_notes : records
    job_seeker_profiles ||--o{ candidate_notes : annotated_on

    conversations ||--o{ messages : contains
    users ||--o{ messages : sends

    tests ||--o{ test_questions : contains
    tests ||--o{ test_attempts : taken_in
    users ||--o{ test_attempts : completes
    test_attempts ||--o{ test_answers : records
    test_questions ||--o{ test_answers : answered_by

    users ||--o{ notifications : receives
    users ||--o| notification_preferences : configures

    cms_pages ||--o{ cms_blocks : renders
    cms_pages ||--o{ cms_page_revisions : snapshots
    menus ||--o{ menu_items : structures
    users ||--o{ audit_logs : triggers`;
