export type GeminiModelOption = 'gemini-4-hydrogen' | 'gemini-2.5-flash' | 'gemini-2.5-pro';
export type RbacRoleId = 'ADMIN' | 'EMPLOYER' | 'JOB_SEEKER' | 'BLOGGER';

export interface FirebaseSettingData {
  id: 'firebase';
  forceLongPolling: boolean;
  enableRealtimeListeners: boolean;
  requireEmailVerification: boolean;
  allowGuestJobBrowsing: boolean;
  maintenanceMode: boolean;
  autoSyncUserRoles: boolean;
}

export interface GoogleSettingData {
  id: 'google';
  googleSignInEnabled: boolean;
  autoVerifyGoogleEmails: boolean;
  analyticsMeasurementId: string;
  tagManagerId: string;
  searchConsoleVerified: boolean;
  authorizedOriginsText: string;
}

export interface SocialSettingData {
  id: 'social';
  enableLinkedin: boolean;
  enableWhatsapp: boolean;
  enableX: boolean;
  enableFacebook: boolean;
  enableInstagram: boolean;
  enableTelegram: boolean;
  enableSnapchat: boolean;
  defaultUtmCampaign: string;
  defaultUtmMedium: string;
  socialHandle: string;
  linkedinPageUrl: string;
  facebookPageUrl: string;
  xProfileUrl: string;
  instagramHandle: string;
  telegramChannel: string;
  whatsappBusinessNumber: string;
  includeQrWatermark: boolean;
  autoTrackUtm: boolean;
}

export interface AiSettingData {
  id: 'ai';
  activeModel: GeminiModelOption;
  cvParsingEnabled: boolean;
  atsCheckerEnabled: boolean;
  employerScreeningEnabled: boolean;
  temperature: number;
  atsPassThreshold: number;
  maxResumeSizeMb: number;
  dailyAiQuotaPerUser: number;
}

export interface EmailSettingData {
  id: 'email';
  enabledOnInvite: boolean;
  enabledOnStageChange: boolean;
  defaultLocale: 'en' | 'ar';
  defaultSenderName: string;
  replyToEmail: string;
  includePortalCta: boolean;
}

export interface RolePermissionData {
  roleId: RbacRoleId;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
  canManageSettings: boolean;
  canModerateUsers: boolean;
  canVerifyEmployers: boolean;
  canPostJobs: boolean;
  canModerateAllJobs: boolean;
  canScreenCandidates: boolean;
  canApplyToJobs: boolean;
  canUploadAndParseResume: boolean;
  canPublishBlogPosts: boolean;
  canManageCmsBlocks: boolean;
  canManageAssessments: boolean;
  canViewAnalytics: boolean;
}

export interface SetupStepItem {
  step: number;
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  commandOrPath?: string;
  consoleLinkLabelEn?: string;
  consoleLinkLabelAr?: string;
  consoleUrl?: string;
}

export const DEFAULT_FIREBASE_SETTING: FirebaseSettingData = {
  id: 'firebase',
  forceLongPolling: false,
  enableRealtimeListeners: true,
  requireEmailVerification: true,
  allowGuestJobBrowsing: true,
  maintenanceMode: false,
  autoSyncUserRoles: true,
};

export const DEFAULT_GOOGLE_SETTING: GoogleSettingData = {
  id: 'google',
  googleSignInEnabled: true,
  autoVerifyGoogleEmails: true,
  analyticsMeasurementId: '',
  tagManagerId: '',
  searchConsoleVerified: false,
  authorizedOriginsText: [
    'https://ais-dev-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app',
    'https://ais-pre-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app',
    'http://localhost:3000',
  ].join('\n'),
};

export const DEFAULT_SOCIAL_SETTING: SocialSettingData = {
  id: 'social',
  enableLinkedin: true,
  enableWhatsapp: true,
  enableX: true,
  enableFacebook: true,
  enableInstagram: true,
  enableTelegram: true,
  enableSnapchat: false,
  defaultUtmCampaign: 'buildhire_construction_jobs',
  defaultUtmMedium: 'social',
  socialHandle: '@buildhire',
  linkedinPageUrl: 'https://www.linkedin.com/company/buildhire',
  facebookPageUrl: 'https://www.facebook.com/buildhire',
  xProfileUrl: 'https://x.com/buildhire',
  instagramHandle: '@buildhire.jobs',
  telegramChannel: '@buildhire_jobs',
  whatsappBusinessNumber: '+201000000000',
  includeQrWatermark: true,
  autoTrackUtm: true,
};

export const DEFAULT_AI_SETTING: AiSettingData = {
  id: 'ai',
  activeModel: 'gemini-4-hydrogen',
  cvParsingEnabled: true,
  atsCheckerEnabled: true,
  employerScreeningEnabled: true,
  temperature: 0.2,
  atsPassThreshold: 70,
  maxResumeSizeMb: 5,
  dailyAiQuotaPerUser: 40,
};

export const DEFAULT_EMAIL_SETTING: EmailSettingData = {
  id: 'email',
  enabledOnInvite: true,
  enabledOnStageChange: true,
  defaultLocale: 'en',
  defaultSenderName: 'BuildHire Recruitment Team',
  replyToEmail: '',
  includePortalCta: true,
};

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionData[] = [
  {
    roleId: 'ADMIN',
    labelEn: 'Platform Admin',
    labelAr: 'مدير المنصة',
    descriptionEn:
      'Full governance across platform settings, RBAC policies, employer verification, job moderation, CMS, assessments, and audit logs.',
    descriptionAr:
      'صلاحيات كاملة لإدارة إعدادات المنصة والأدوار وتوثيق الشركات ومراجعة الوظائف والمحتوى والاختبارات وسجل النشاط.',
    canManageSettings: true,
    canModerateUsers: true,
    canVerifyEmployers: true,
    canPostJobs: true,
    canModerateAllJobs: true,
    canScreenCandidates: true,
    canApplyToJobs: false,
    canUploadAndParseResume: false,
    canPublishBlogPosts: true,
    canManageCmsBlocks: true,
    canManageAssessments: true,
    canViewAnalytics: true,
  },
  {
    roleId: 'EMPLOYER',
    labelEn: 'Employer / Contractor',
    labelAr: 'صاحب عمل / شركة مقاولات',
    descriptionEn:
      'Publish construction & site-office jobs, search verified talent, invite candidates, run AI CV screening, and manage hiring pipelines.',
    descriptionAr:
      'نشر وظائف الإنشاءات والمكاتب الهندسية، البحث عن الكفاءات، إرسال الدعوات، فرز السير الذاتية، وإدارة مراحل التوظيف.',
    canManageSettings: false,
    canModerateUsers: false,
    canVerifyEmployers: false,
    canPostJobs: true,
    canModerateAllJobs: false,
    canScreenCandidates: true,
    canApplyToJobs: false,
    canUploadAndParseResume: false,
    canPublishBlogPosts: false,
    canManageCmsBlocks: false,
    canManageAssessments: false,
    canViewAnalytics: false,
  },
  {
    roleId: 'JOB_SEEKER',
    labelEn: 'Job Seeker',
    labelAr: 'باحث عن عمل',
    descriptionEn:
      'Browse and apply to jobs, upload PDF/DOCX CVs for AI parsing, run ATS audits, complete CEFR/technical assessments, and message employers.',
    descriptionAr:
      'تصفح الوظائف والتقديم عليها، رفع السير الذاتية للتحليل، فحص ATS، أداء الاختبارات والحصول على الشهادات.',
    canManageSettings: false,
    canModerateUsers: false,
    canVerifyEmployers: false,
    canPostJobs: false,
    canModerateAllJobs: false,
    canScreenCandidates: false,
    canApplyToJobs: true,
    canUploadAndParseResume: true,
    canPublishBlogPosts: false,
    canManageCmsBlocks: false,
    canManageAssessments: false,
    canViewAnalytics: false,
  },
  {
    roleId: 'BLOGGER',
    labelEn: 'Construction Blogger / Editor',
    labelAr: 'محرر مدونة / كاتب محتوى',
    descriptionEn:
      'Author, localize (EN/AR), and publish construction career guides, HSE advisories, and industry blog articles in the CMS.',
    descriptionAr:
      'تأليف وترجمة ونشر مقالات المسار المهني في الإنشاءات وإرشادات السلامة المهنية عبر نظام إدارة المحتوى.',
    canManageSettings: false,
    canModerateUsers: false,
    canVerifyEmployers: false,
    canPostJobs: false,
    canModerateAllJobs: false,
    canScreenCandidates: false,
    canApplyToJobs: false,
    canUploadAndParseResume: false,
    canPublishBlogPosts: true,
    canManageCmsBlocks: false,
    canManageAssessments: false,
    canViewAnalytics: false,
  },
];

export const PERMISSION_FLAGS: Array<{
  key: keyof Omit<
    RolePermissionData,
    'roleId' | 'labelEn' | 'labelAr' | 'descriptionEn' | 'descriptionAr'
  >;
  en: string;
  ar: string;
}> = [
  { key: 'canManageSettings', en: 'Manage Platform Settings & Integrations', ar: 'إدارة إعدادات المنصة والتكاملات' },
  { key: 'canModerateUsers', en: 'Assign Roles & Suspend Users', ar: 'تعديل الأدوار وإيقاف الحسابات' },
  { key: 'canVerifyEmployers', en: 'Verify / Reject Employer Safety Credentials', ar: 'توثيق حسابات الشركات' },
  { key: 'canPostJobs', en: 'Create & Manage Company Job Postings', ar: 'نشر وإدارة وظائف الشركة' },
  { key: 'canModerateAllJobs', en: 'Moderate / Archive Any Job Posting', ar: 'مراجعة وأرشفة جميع الوظائف' },
  { key: 'canScreenCandidates', en: 'Run AI CV Screening & Invite Talent', ar: 'فرز السير الذاتية ودعوة الكفاءات' },
  { key: 'canApplyToJobs', en: 'Submit Job Applications', ar: 'التقديم على الوظائف' },
  { key: 'canUploadAndParseResume', en: 'Upload Resume & Run ATS Audit', ar: 'رفع السيرة وفحص ATS' },
  { key: 'canPublishBlogPosts', en: 'Publish Blog Articles (BLOG_ARTICLE)', ar: 'نشر مقالات المدونة' },
  { key: 'canManageCmsBlocks', en: 'Manage Hero Banners & Pricing CMS', ar: 'إدارة البانرات والباقات' },
  { key: 'canManageAssessments', en: 'Edit Assessment Question Bank', ar: 'إدارة بنك أسئلة الاختبارات' },
  { key: 'canViewAnalytics', en: 'View Revenue, Growth & Audit Logs', ar: 'عرض تحليلات النمو وسجل النشاط' },
];

export const FIREBASE_SETUP_STEPS: SetupStepItem[] = [
  {
    step: 1,
    titleEn: 'Select or Create the Firebase Project',
    titleAr: 'اختيار أو إنشاء مشروع Firebase',
    summaryEn:
      'Open Firebase Console and verify you are working inside project gen-lang-client-0603672287 (BuildHire web app).',
    summaryAr:
      'افتح لوحة تحكم Firebase وتأكد من اختيار المشروع gen-lang-client-0603672287 الخاص بتطبيق BuildHire.',
    commandOrPath: 'firebase-applet-config.json -> projectId',
    consoleLinkLabelEn: 'Open Firebase Console',
    consoleLinkLabelAr: 'فتح لوحة Firebase',
    consoleUrl: 'https://console.firebase.google.com/project/gen-lang-client-0603672287/overview',
  },
  {
    step: 2,
    titleEn: 'Provision Named Firestore Database',
    titleAr: 'تهيئة قاعدة بيانات Firestore المسماة',
    summaryEn:
      'Confirm the named Enterprise Firestore database ai-studio-buildhire-a862c215-00bb-4e92-abbe-6e992bee1691 is active and matched in src/lib/firebase.ts.',
    summaryAr:
      'تأكد من تفعيل قاعدة البيانات المسماة ai-studio-buildhire-a862c215-00bb-4e92-abbe-6e992bee1691 وربطها في src/lib/firebase.ts.',
    commandOrPath: 'initializeFirestore(app, { experimentalForceLongPolling: true }, firestoreDatabaseId)',
    consoleLinkLabelEn: 'Firestore Databases',
    consoleLinkLabelAr: 'قواعد بيانات Firestore',
    consoleUrl:
      'https://console.firebase.google.com/project/gen-lang-client-0603672287/firestore/databases',
  },
  {
    step: 3,
    titleEn: 'Enable Authentication Providers',
    titleAr: 'تفعيل مزودي تسجيل الدخول',
    summaryEn:
      'In Firebase Authentication > Sign-in method, ensure both Google and Email/Password providers are enabled for Job Seekers, Employers, Bloggers, and Admins.',
    summaryAr:
      'في قسم Authentication > Sign-in method فعّل خياري Google والبريد الإلكتروني/كلمة المرور.',
    consoleLinkLabelEn: 'Auth Sign-In Methods',
    consoleLinkLabelAr: 'طرق تسجيل الدخول',
    consoleUrl:
      'https://console.firebase.google.com/project/gen-lang-client-0603672287/authentication/providers',
  },
  {
    step: 4,
    titleEn: 'Add Authorized App Domains',
    titleAr: 'إضافة النطاقات المصرح بها',
    summaryEn:
      'Under Authentication > Settings > Authorized domains, add both your AI Studio Dev URL and Shared App URL hostnames alongside localhost.',
    summaryAr:
      'تحت Authentication > Settings > Authorized domains أضف نطاق المعاينة والنطاق المشترك وlocalhost.',
    commandOrPath: 'ais-dev-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app',
  },
  {
    step: 5,
    titleEn: 'Verify Connectivity with testConnection()',
    titleAr: 'التحقق من الاتصال عبر testConnection()',
    summaryEn:
      'Run the live Firestore diagnostic in the panel above (reads /test/connection from server) to confirm zero offline or databaseId mismatch errors.',
    summaryAr:
      'شغّل فحص الاتصال المباشر بالأعلى (يقرأ /test/connection من الخادم) للتأكد من سلامة الإعداد.',
    commandOrPath: "getDocFromServer(doc(db, 'test', 'connection'))",
  },
  {
    step: 6,
    titleEn: 'Lint & Deploy Hardened Security Rules',
    titleAr: 'فحص ونشر قواعد أمان Firestore',
    summaryEn:
      'Whenever you modify firebase-blueprint.json or DRAFT_firestore.rules, run ESLint security checks before deploying firestore.rules.',
    summaryAr:
      'عند تعديل المخطط أو قواعد الأمان، شغّل فحص ESLint الأمني ثم انشر ملف firestore.rules.',
    commandOrPath: 'npx eslint DRAFT_firestore.rules && cp DRAFT_firestore.rules firestore.rules && npx eslint firestore.rules',
  },
];

export const GOOGLE_SETUP_STEPS: SetupStepItem[] = [
  {
    step: 1,
    titleEn: 'Configure Google Cloud OAuth Consent Screen',
    titleAr: 'إعداد شاشة موافقة OAuth في Google Cloud',
    summaryEn:
      'In Google Cloud Console > APIs & Services > OAuth consent screen, set App Name to BuildHire, support email to hr.mecgegypt@gmail.com, and add email/profile/openid scopes.',
    summaryAr:
      'في Google Cloud Console حدد اسم التطبيق BuildHire وبريد الدعم hr.mecgegypt@gmail.com وأضف نطاقات email وprofile.',
    consoleLinkLabelEn: 'OAuth Consent Screen',
    consoleLinkLabelAr: 'شاشة موافقة OAuth',
    consoleUrl:
      'https://console.cloud.google.com/apis/credentials/consent?project=gen-lang-client-0603672287',
  },
  {
    step: 2,
    titleEn: 'Verify Web Application OAuth 2.0 Client ID',
    titleAr: 'التحقق من معرف عميل OAuth 2.0 للويب',
    summaryEn:
      'Confirm the Web client ID (oAuthClientId in firebase-applet-config.json) matches the OAuth 2.0 client listed under Credentials.',
    summaryAr:
      'تأكد من تطابق معرف عميل الويب oAuthClientId مع بيانات الاعتماد في Google Cloud Console.',
    commandOrPath: 'firebase-applet-config.json -> oAuthClientId',
    consoleLinkLabelEn: 'GCP Credentials',
    consoleLinkLabelAr: 'بيانات الاعتماد',
    consoleUrl:
      'https://console.cloud.google.com/apis/credentials?project=gen-lang-client-0603672287',
  },
  {
    step: 3,
    titleEn: 'Register Authorized JavaScript Origins',
    titleAr: 'تسجيل نطاقات JavaScript المصرح بها',
    summaryEn:
      'Add the exact Development App URL, Shared App URL, and http://localhost:3000 to Authorized JavaScript origins so signInWithPopup succeeds inside the preview iframe.',
    summaryAr:
      'أضف رابط التطوير ورابط المشاركة وlocalhost إلى Authorized JavaScript origins ليعمل signInWithPopup بنجاح.',
    commandOrPath: 'https://ais-dev-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app',
  },
  {
    step: 4,
    titleEn: 'Add Firebase Auth Handler Redirect URI',
    titleAr: 'إضافة رابط إعادة التوجيه الخاص بـ Firebase Auth',
    summaryEn:
      'Include https://gen-lang-client-0603672287.firebaseapp.com/__/auth/handler under Authorized redirect URIs in your OAuth 2.0 Web Client.',
    summaryAr:
      'أضف https://gen-lang-client-0603672287.firebaseapp.com/__/auth/handler ضمن Authorized redirect URIs.',
    commandOrPath: 'https://gen-lang-client-0603672287.firebaseapp.com/__/auth/handler',
  },
  {
    step: 5,
    titleEn: 'Bind Google Analytics 4 & Tag Manager (Optional)',
    titleAr: 'ربط Google Analytics 4 ومدير العلامات (اختياري)',
    summaryEn:
      'Paste your public GA4 Measurement ID (G-XXXXXXXXXX) or GTM ID (GTM-XXXXXXX) in the form on the left to track job views and seeker funnel conversions.',
    summaryAr:
      'أدخل معرف القياس العام G-XXXXXXXXXX أو GTM-XXXXXXX لمتابعة زيارات الوظائف وتحويلات التقديم.',
  },
  {
    step: 6,
    titleEn: 'Verify Google Search Console & Test Sign-In',
    titleAr: 'التحقق من Search Console واختبار الدخول',
    summaryEn:
      'Verify domain ownership in Google Search Console for job indexing, then test Google Popup Sign-In from Account Authentication.',
    summaryAr:
      'أكمل إثبات ملكية النطاق في Search Console لأرشفة الوظائف ثم اختبر تسجيل الدخول بحساب Google.',
  },
];

export const SOCIAL_SETUP_STEPS: SetupStepItem[] = [
  {
    step: 1,
    titleEn: 'Verify OpenGraph & Twitter Card Meta Tags',
    titleAr: 'مراجعة وسوم OpenGraph وبطاقات المشاركة',
    summaryEn:
      'Ensure index.html contains valid og:title, og:description, og:image, and twitter:card tags so shared job links render rich construction cards on LinkedIn, Facebook, and X.',
    summaryAr:
      'تأكد من وجود وسوم og:title وog:description وtwitter:card في index.html لعرض معاينات غنية عند مشاركة الوظائف.',
    commandOrPath: 'index.html -> <meta property="og:*" />',
  },
  {
    step: 2,
    titleEn: 'Connect LinkedIn Company Page & Job Sharing',
    titleAr: 'ربط صفحة الشركة على LinkedIn ومشاركة الوظائف',
    summaryEn:
      'Set your official LinkedIn company URL and enable LinkedIn in the channel switches so recruiters and seekers can distribute job cards with utm_source=linkedin.',
    summaryAr:
      'أضف رابط صفحة LinkedIn الرسمية وفعّل قناة المشاركة لتوزيع الوظائف مع تتبع utm_source=linkedin.',
  },
  {
    step: 3,
    titleEn: 'Configure Facebook & Instagram Business Presence',
    titleAr: 'إعداد حسابات Facebook وInstagram للأعمال',
    summaryEn:
      'Enter your Facebook page URL and Instagram handle, and use BuildHire’s 1080×1080 / 1080×1920 QR story card exporter in Jobs Marketplace for Instagram & Snapchat posts.',
    summaryAr:
      'أدخل رابط Facebook وحساب Instagram واستخدم مصدّر بطاقات 1080×1080 و1080×1920 المزودة برمز QR في سوق الوظائف.',
  },
  {
    step: 4,
    titleEn: 'Configure WhatsApp Business & Telegram Channels',
    titleAr: 'إعداد قنوات WhatsApp Business وTelegram',
    summaryEn:
      'Provide your official WhatsApp Business recruitment number and Telegram channel handle (@channel) for instant mobilization alerts to field crews.',
    summaryAr:
      'أضف رقم WhatsApp Business للتوظيف ومعرّف قناة Telegram لإرسال تنبيهات التوظيف الفوري للكوادر الميدانية.',
  },
  {
    step: 5,
    titleEn: 'Standardize UTM Attribution Parameters',
    titleAr: 'توحيد معاملات تتبع UTM',
    summaryEn:
      'Keep auto-UTM tracking enabled and standardize utm_medium (e.g. social) and utm_campaign so every /shareEvents and /applications record attributes candidate sources accurately.',
    summaryAr:
      'فعّل التتبع التلقائي لمعاملات UTM لتسجيل مصدر كل طلب توظيف بدقة في قاعدة البيانات.',
  },
  {
    step: 6,
    titleEn: 'Test Live Share Events & QR Deep Links',
    titleAr: 'اختبار روابط المشاركة ورموز QR المباشرة',
    summaryEn:
      'Open any published job in Jobs Marketplace, trigger a social share or download a QR card, and verify the attribution event appears in Employer Share Analytics.',
    summaryAr:
      'افتح أي وظيفة منشورة في سوق الوظائف واختبر المشاركة أو تنزيل بطاقة QR وتحقق من تسجيل الحدث في التحليلات.',
  },
];

export const AI_SETUP_STEPS: SetupStepItem[] = [
  {
    step: 1,
    titleEn: 'Create a Gemini API Key in Google AI Studio',
    titleAr: 'إنشاء مفتاح Gemini API من Google AI Studio',
    summaryEn:
      'Generate a Gemini API key under your Google Cloud project in Google AI Studio. Keep this key strictly server-side—never place it in VITE_* client variables or UI inputs.',
    summaryAr:
      'أنشئ مفتاح Gemini API في Google AI Studio واحفظه على الخادم فقط دون عرضه في الواجهة الأمامية.',
    consoleLinkLabelEn: 'Google AI Studio API Keys',
    consoleLinkLabelAr: 'مفاتيح Google AI Studio',
    consoleUrl: 'https://aistudio.google.com/app/apikey',
  },
  {
    step: 2,
    titleEn: 'Configure GEMINI_API_KEY in Server Secrets',
    titleAr: 'إضافة GEMINI_API_KEY في متغيرات الخادم السرية',
    summaryEn:
      'Set GEMINI_API_KEY in AI Studio Settings > Secrets (or .env on self-hosted Node/Docker). server.ts reads process.env.GEMINI_API_KEY securely for all AI calls.',
    summaryAr:
      'أضف GEMINI_API_KEY في إعدادات الأسرار أو ملف .env ليقرأه server.ts بأمان دون كشفه للمتصفح.',
    commandOrPath: 'process.env.GEMINI_API_KEY (server.ts)',
  },
  {
    step: 3,
    titleEn: 'Verify Server AI Proxy Routes',
    titleAr: 'التحقق من مسارات الخادم الوكيلة للذكاء الاصطناعي',
    summaryEn:
      'Confirm /api/settings/status reports geminiConfigured: true and that /api/resumes/parse, /api/resumes/ats-analyze, and /api/resumes/screen-candidate require verified Firebase Bearer tokens.',
    summaryAr:
      'تحقق من أن /api/settings/status يظهر جاهزية الخادم وأن مسارات تحليل السير وفحص ATS محمية برموز Firebase.',
    commandOrPath: 'GET /api/settings/status · POST /api/resumes/*',
  },
  {
    step: 4,
    titleEn: 'Select Active Gemini Model & Temperature',
    titleAr: 'اختيار نموذج Gemini النشط ودرجة الإبداعية',
    summaryEn:
      'Use gemini-4-hydrogen (recommended default) for fast structured CV JSON extraction and deterministic ATS auditing at low temperature (0.1–0.3).',
    summaryAr:
      'استخدم gemini-4-hydrogen لاستخراج JSON من السير الذاتية وفحص ATS بدقة عالية مع حرارة منخفضة (0.1–0.3).',
  },
  {
    step: 5,
    titleEn: 'Calibrate ATS Pass Threshold & File Limits',
    titleAr: 'معايرة حد اجتياز ATS وحجم الملفات',
    summaryEn:
      'Set the ATS readiness pass threshold (default 70%), maximum PDF/DOCX upload size (1–5 MB), and daily per-user AI quota to control costs.',
    summaryAr:
      'اضبط نسبة اجتياز فحص ATS (افتراضياً 70%) والحد الأقصى لحجم السيرة الذاتية والحصة اليومية لكل مستخدم.',
  },
  {
    step: 6,
    titleEn: 'Test Live Resume Parsing & Employer Screening',
    titleAr: 'اختبار تحليل السيرة الذاتية وفرز المرشحين',
    summaryEn:
      'Upload a sample PDF/DOCX in Resume Studio to verify magic-byte scanning, Gemini structured JSON output, and ATS score calibration.',
    summaryAr:
      'ارفع سيرة ذاتية تجريبية في استوديو السيرة الذاتية للتأكد من فحص الملف واستخراج البيانات وحساب درجة التوافق.',
  },
];

export const EMAIL_SETUP_STEPS: SetupStepItem[] = [
  {
    step: 1,
    titleEn: 'Choose Your Email Transport Provider (Resend, SMTP, or Webhook)',
    titleAr: 'اختيار مزود إرسال البريد الإلكتروني (Resend أو SMTP أو Webhook)',
    summaryEn:
      'Pick one server-side transport: Resend API (recommended for simplicity), standard SMTP (Gmail App Password, SendGrid, AWS SES, Postmark, Mailgun), or an HTTPS Webhook (Zapier/Make/n8n). Priority order is RESEND -> SMTP -> WEBHOOK -> OUTBOX_SANDBOX.',
    summaryAr:
      'اختر مزود إرسال واحد على الخادم: واجهة Resend (الأسهل)، أو خادم SMTP (مثل Gmail App Password أو SendGrid أو SES)، أو رابط Webhook عبر HTTPS.',
    consoleLinkLabelEn: 'Resend API Keys',
    consoleLinkLabelAr: 'لوحة مفاتيح Resend',
    consoleUrl: 'https://resend.com/api-keys',
  },
  {
    step: 2,
    titleEn: 'Open AI Studio Settings > Secrets (or .env for Self-Hosted)',
    titleAr: 'فتح إعدادات الأسرار Settings > Secrets في AI Studio (أو ملف .env)',
    summaryEn:
      'Store all email credentials strictly as server-side environment variables—NEVER prefix them with VITE_ and never enter secrets in browser forms.',
    summaryAr:
      'احفظ بيانات اعتماد البريد في متغيرات البيئة على الخادم فقط، وتجنب بادئة VITE_ حتى لا تنكشف في المتصفح.',
    commandOrPath: 'AI Studio -> Settings -> Secrets (or .env on Node/Cloud Run)',
  },
  {
    step: 3,
    titleEn: 'Set the Verified Sender Address (EMAIL_FROM)',
    titleAr: 'تعيين عنوان المرسل الموثق (EMAIL_FROM)',
    summaryEn:
      'Add EMAIL_FROM using a verified domain or sender email (for Resend sandbox testing you can start with onboarding@resend.dev, or use your domain like recruitment@yourdomain.com).',
    summaryAr:
      'أضف المتغير EMAIL_FROM بعنوان بريد موثق على نطاقك (أو onboarding@resend.dev عند التجربة الأولية عبر Resend).',
    commandOrPath: 'EMAIL_FROM=recruitment@buildhire.yourdomain.com',
  },
  {
    step: 4,
    titleEn: 'Add Credentials for Your Chosen Provider',
    titleAr: 'إضافة متغيرات المزود المختار',
    summaryEn:
      'Option A (Resend): set RESEND_API_KEY. Option B (SMTP): set SMTP_HOST, SMTP_PORT (587 or 465), SMTP_SECURE (false for 587, true for 465), SMTP_USER, and SMTP_PASS. Option C (Webhook): set an external https:// EMAIL_WEBHOOK_URL.',
    summaryAr:
      'الخيار أ (Resend): أضف RESEND_API_KEY. الخيار ب (SMTP): أضف SMTP_HOST وSMTP_PORT وSMTP_SECURE وSMTP_USER وSMTP_PASS. الخيار ج: أضف EMAIL_WEBHOOK_URL.',
    commandOrPath:
      'RESEND_API_KEY=re_xxxxxxxxx  # OR SMTP_HOST=smtp.gmail.com SMTP_PORT=587 SMTP_SECURE=false SMTP_USER=... SMTP_PASS=...',
  },
  {
    step: 5,
    titleEn: 'Restart Server & Check Live Provider Status Above',
    titleAr: 'إعادة تشغيل الخادم والتحقق من الحالة المباشرة أعلاه',
    summaryEn:
      'After saving secrets, restart the dev/production server so process.env reloads. Refresh the Server Provider Readiness panel above to confirm Active Provider changes from OUTBOX_SANDBOX to RESEND, SMTP, or WEBHOOK.',
    summaryAr:
      'بعد حفظ الأسرار أعد تشغيل الخادم ليقرأ process.env، ثم اضغط تحديث الحالة أعلاه للتأكد من تفعيل المزود الحقيقي.',
    commandOrPath: 'GET /api/notifications/status',
  },
  {
    step: 6,
    titleEn: 'Send a Test Notification & Inspect Delivery Logs',
    titleAr: 'إرسال بريد تجريبي ومراجعة سجل الإشعارات',
    summaryEn:
      'Use the "Send Test Email" card in this panel to trigger a live JOB_INVITATION or PIPELINE_STAGE_CHANGED dispatch and verify delivery status and rendered HTML preview.',
    summaryAr:
      'استخدم بطاقة "إرسال بريد تجريبي" في هذه اللوحة لاختبار دعوة التقديم أو تغيير مرحلة التوظيف ومعاينة البريد المرسل.',
    commandOrPath: 'POST /api/notifications/test',
  },
];

export interface ClaudeModelPreset {
  id: string;
  labelEn: string;
  labelAr: string;
  noteEn: string;
  noteAr: string;
  recommended?: boolean;
}

export const CLAUDE_MODEL_PRESETS: ClaudeModelPreset[] = [
  {
    id: 'claude-sonnet-4-20250514',
    labelEn: 'Claude Sonnet 4 (Recommended Default)',
    labelAr: 'Claude Sonnet 4 (الافتراضي الموصى به)',
    noteEn: 'High-accuracy PDF & DOCX parsing into 11 structured Excel columns.',
    noteAr: 'دقة عالية في قراءة PDF وDOCX واستخراج أعمدة Excel الـ 11.',
    recommended: true,
  },
  {
    id: 'claude-3-7-sonnet-latest',
    labelEn: 'Claude 3.7 Sonnet (Latest)',
    labelAr: 'Claude 3.7 Sonnet (الأحدث)',
    noteEn: 'Balanced reasoning for multi-page engineering CVs and dense project lists.',
    noteAr: 'توازن ممتاز للسير الذاتية الهندسية متعددة الصفحات وسجلات المشاريع.',
  },
  {
    id: 'claude-3-5-haiku-latest',
    labelEn: 'Claude 3.5 Haiku (Fast & Economical)',
    labelAr: 'Claude 3.5 Haiku (سريع واقتصادي)',
    noteEn: 'Fastest turnaround and lowest token cost for high-volume CV screening.',
    noteAr: 'أسرع استجابة وأقل تكلفة لفرز أعداد كبيرة من السير الذاتية.',
  },
];

export const CLAUDE_SETUP_STEPS: SetupStepItem[] = [
  {
    step: 1,
    titleEn: 'Sign in to Anthropic Console & Create ANTHROPIC_API_KEY',
    titleAr: 'تسجيل الدخول إلى Anthropic Console وإنشاء مفتاح ANTHROPIC_API_KEY',
    summaryEn:
      'Open Anthropic Console -> API Keys, click "Create Key", give it a name (e.g. BuildHire-Excel-Extractor), and copy the generated sk-ant-... secret key immediately.',
    summaryAr:
      'افتح Anthropic Console ثم قسم API Keys واضغط Create Key، سمِّ المفتاح (مثل BuildHire-Excel-Extractor) وانسخ المفتاح الذي يبدأ بـ sk-ant-... فوراً.',
    consoleLinkLabelEn: 'Anthropic API Keys',
    consoleLinkLabelAr: 'مفاتيح Anthropic API',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    commandOrPath: 'ANTHROPIC_API_KEY=sk-ant-api03-...',
  },
  {
    step: 2,
    titleEn: 'Verify Billing / API Credits in Anthropic Console',
    titleAr: 'التأكد من تفعيل الرصيد (Billing) في Anthropic Console',
    summaryEn:
      'In Anthropic Console -> Settings -> Billing, ensure your workspace has active API credits so live PDF/DOCX extraction requests to api.anthropic.com succeed without 402/429 errors.',
    summaryAr:
      'من قسم Billing في Anthropic Console تأكد من وجود رصيد API نشط حتى تعمل طلبات استخراج السير الذاتية إلى Excel بدون أخطاء.',
    consoleLinkLabelEn: 'Anthropic Billing',
    consoleLinkLabelAr: 'الفوترة والرصيد',
    consoleUrl: 'https://console.anthropic.com/settings/billing',
  },
  {
    step: 3,
    titleEn: 'Select Your ANTHROPIC_MODEL Identifier',
    titleAr: 'اختيار معرّف النموذج ANTHROPIC_MODEL',
    summaryEn:
      'Set ANTHROPIC_MODEL to an official Anthropic Messages API model ID. BuildHire defaults to claude-sonnet-4-20250514 if ANTHROPIC_MODEL is left blank.',
    summaryAr:
      'عيّن المتغير ANTHROPIC_MODEL إلى أحد معرفات نماذج Anthropic الرسمية. يستخدم BuildHire النموذج claude-sonnet-4-20250514 افتراضياً عند تركه فارغاً.',
    consoleLinkLabelEn: 'Anthropic Models Docs',
    consoleLinkLabelAr: 'دليل نماذج Claude',
    consoleUrl: 'https://docs.anthropic.com/en/docs/about-claude/models',
    commandOrPath: 'ANTHROPIC_MODEL=claude-sonnet-4-20250514',
  },
  {
    step: 4,
    titleEn: 'Save Both Keys in AI Studio Settings > Secrets',
    titleAr: 'إضافة المتغيرين في إعدادات الأسرار Settings > Secrets',
    summaryEn:
      'Open AI Studio -> Settings -> Secrets (or your server .env file) and add ANTHROPIC_API_KEY and ANTHROPIC_MODEL. Never add VITE_ prefixes or paste API keys in browser inputs.',
    summaryAr:
      'افتح Settings > Secrets في AI Studio (أو ملف .env على الخادم) وأضف ANTHROPIC_API_KEY وANTHROPIC_MODEL. لا تضف بادئة VITE_ أبداً.',
    commandOrPath: 'AI Studio -> Settings -> Secrets (restart server after saving)',
  },
  {
    step: 5,
    titleEn: 'Restart Server & Test Live Excel Extraction in Resumes & ATS',
    titleAr: 'إعادة تشغيل الخادم واختبار الاستخراج المباشر إلى Excel',
    summaryEn:
      'Click "Refresh Status" above to confirm ANTHROPIC_API_KEY shows Configured, then sign in as an Employer or Admin and open Resumes & ATS -> Live Excel (AI).',
    summaryAr:
      'اضغط "تحديث الحالة" أعلاه للتأكد من جاهزية ANTHROPIC_API_KEY، ثم سجّل الدخول كصاحب عمل أو مدير وافتح قسم السير الذاتية -> جدول Excel المباشر (AI).',
    commandOrPath: 'POST /api/resumes/extract-excel',
  },
];

export const LINKEDIN_OAUTH_SETUP_STEPS: SetupStepItem[] = [
  {
    step: 1,
    titleEn: 'Create an App in LinkedIn Developer Portal',
    titleAr: 'إنشاء تطبيق جديد في بوابة مطوري LinkedIn',
    summaryEn:
      'Open linkedin.com/developers/apps, click "Create app", enter App Name (BuildHire), link an existing LinkedIn Company Page (or create a test company page), upload a square logo, and accept the API Terms.',
    summaryAr:
      'افتح linkedin.com/developers/apps واضغط Create app، أدخل اسم التطبيق (BuildHire) واربطه بصفحة شركة على LinkedIn ثم ارفع شعاراً مربعاً ووافق على الشروط.',
    consoleLinkLabelEn: 'LinkedIn My Apps',
    consoleLinkLabelAr: 'تطبيقات LinkedIn',
    consoleUrl: 'https://www.linkedin.com/developers/apps',
  },
  {
    step: 2,
    titleEn: 'Verify the LinkedIn Company Page (Settings Tab)',
    titleAr: 'توثيق ربط صفحة الشركة من تبويب Settings',
    summaryEn:
      'Inside your new app -> Settings tab -> App settings -> click "Verify" next to your LinkedIn Page, generate the verification URL, and open it while logged in as that Company Page admin.',
    summaryAr:
      'داخل التطبيق -> تبويب Settings اضغط Verify بجانب صفحة الشركة، وافتح رابط التحقق بحساب مدير الصفحة لإتمام التوثيق.',
  },
  {
    step: 3,
    titleEn: 'Request "Sign In with LinkedIn using OpenID Connect" (Products Tab)',
    titleAr: 'تفعيل منتج "Sign In with LinkedIn using OpenID Connect"',
    summaryEn:
      'Open the Products tab -> locate "Sign In with LinkedIn using OpenID Connect" -> click "Request access". Once Added, your app receives openid, profile, and email OAuth scopes.',
    summaryAr:
      'من تبويب Products اختر Sign In with LinkedIn using OpenID Connect واضغط Request access للحصول على صلاحيات openid وprofile وemail.',
  },
  {
    step: 4,
    titleEn: 'Register Authorized Redirect URLs (Auth Tab)',
    titleAr: 'إضافة روابط إعادة التوجيه المعتمدة في تبويب Auth',
    summaryEn:
      'Open the Auth tab -> OAuth 2.0 settings -> click the pencil icon next to "Authorized redirect URLs for your app" and paste BOTH the Development and Shared /auth/linkedin/callback URLs shown on the left.',
    summaryAr:
      'افتح تبويب Auth -> OAuth 2.0 settings -> Authorized redirect URLs وأضف رابطَي التطوير والمشاركة المنتهيين بـ /auth/linkedin/callback كما هما في البطاقة الجانبية.',
    commandOrPath: 'https://ais-dev-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app/auth/linkedin/callback',
  },
  {
    step: 5,
    titleEn: 'Copy Client ID & Primary Client Secret (Auth Tab)',
    titleAr: 'نسخ LINKEDIN_CLIENT_ID وLINKEDIN_CLIENT_SECRET من تبويب Auth',
    summaryEn:
      'Under Auth -> Application credentials, copy "Client ID" into LINKEDIN_CLIENT_ID and reveal/copy "Primary Client Secret" into LINKEDIN_CLIENT_SECRET.',
    summaryAr:
      'في قسم Application credentials داخل تبويب Auth، انسخ Client ID للمتغير LINKEDIN_CLIENT_ID واضغط أيقونة العين لنسخ Primary Client Secret للمتغير LINKEDIN_CLIENT_SECRET.',
    commandOrPath: 'LINKEDIN_CLIENT_ID=... & LINKEDIN_CLIENT_SECRET=...',
  },
  {
    step: 6,
    titleEn: 'Save Secrets, Restart Server & Test in Manual Resume Builder',
    titleAr: 'حفظ الأسرار وإعادة التشغيل واختبار الاستيراد في منشئ السيرة',
    summaryEn:
      'Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in AI Studio Settings > Secrets, restart the server, click "Refresh Status", then test "Import via LinkedIn OAuth" in Resumes & ATS -> Manual Resume Builder.',
    summaryAr:
      'أضف المتغيرين في Settings > Secrets وأعد تشغيل الخادم، ثم اضغط تحديث الحالة وجرّب زر الاستيراد عبر LinkedIn OAuth داخل منشئ السيرة اليدوي.',
    commandOrPath: 'GET /api/auth/linkedin/url -> /auth/linkedin/callback',
  },
];


