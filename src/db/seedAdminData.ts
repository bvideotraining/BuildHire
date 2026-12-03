export interface SeedPlatformMetric {
  id: string;
  monthKey: string;
  monthLabel: string;
  sortOrder: number;
  jobSeekersTotal: number;
  employersTotal: number;
  newRegistrations: number;
  subscriptionRevenueUsd: number;
  featuredJobsRevenueUsd: number;
  assessmentRevenueUsd: number;
}

export type CmsSectionType =
  | 'HERO_BANNER'
  | 'SITE_NOTICE'
  | 'SAFETY_ADVISORY'
  | 'PRICING_PLAN'
  | 'BLOG_ARTICLE';
export type CmsStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface SeedCmsBlock {
  id: string;
  slug: string;
  section: CmsSectionType;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  ctaLabelEn: string;
  ctaLabelAr: string;
  status: CmsStatus;
  displayOrder: number;
}

export interface SeedPendingEmployer {
  id: string;
  name: string;
  industrySector: string;
  companySize: string;
  headquarters: string;
  safetyRecordText: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
}

export const SEED_PLATFORM_METRICS: SeedPlatformMetric[] = [
  {
    id: 'met-2025-12',
    monthKey: '2025-12',
    monthLabel: 'Dec 25',
    sortOrder: 1,
    jobSeekersTotal: 420,
    employersTotal: 34,
    newRegistrations: 92,
    subscriptionRevenueUsd: 4800,
    featuredJobsRevenueUsd: 1650,
    assessmentRevenueUsd: 780,
  },
  {
    id: 'met-2026-01',
    monthKey: '2026-01',
    monthLabel: 'Jan 26',
    sortOrder: 2,
    jobSeekersTotal: 545,
    employersTotal: 43,
    newRegistrations: 134,
    subscriptionRevenueUsd: 6200,
    featuredJobsRevenueUsd: 2100,
    assessmentRevenueUsd: 1050,
  },
  {
    id: 'met-2026-02',
    monthKey: '2026-02',
    monthLabel: 'Feb 26',
    sortOrder: 3,
    jobSeekersTotal: 690,
    employersTotal: 56,
    newRegistrations: 158,
    subscriptionRevenueUsd: 7900,
    featuredJobsRevenueUsd: 2640,
    assessmentRevenueUsd: 1320,
  },
  {
    id: 'met-2026-03',
    monthKey: '2026-03',
    monthLabel: 'Mar 26',
    sortOrder: 4,
    jobSeekersTotal: 860,
    employersTotal: 69,
    newRegistrations: 183,
    subscriptionRevenueUsd: 9600,
    featuredJobsRevenueUsd: 3150,
    assessmentRevenueUsd: 1690,
  },
  {
    id: 'met-2026-04',
    monthKey: '2026-04',
    monthLabel: 'Apr 26',
    sortOrder: 5,
    jobSeekersTotal: 1080,
    employersTotal: 84,
    newRegistrations: 235,
    subscriptionRevenueUsd: 11800,
    featuredJobsRevenueUsd: 3890,
    assessmentRevenueUsd: 2040,
  },
  {
    id: 'met-2026-05',
    monthKey: '2026-05',
    monthLabel: 'May 26',
    sortOrder: 6,
    jobSeekersTotal: 1310,
    employersTotal: 101,
    newRegistrations: 247,
    subscriptionRevenueUsd: 14100,
    featuredJobsRevenueUsd: 4520,
    assessmentRevenueUsd: 2490,
  },
  {
    id: 'met-2026-06',
    monthKey: '2026-06',
    monthLabel: 'Jun 26',
    sortOrder: 7,
    jobSeekersTotal: 1595,
    employersTotal: 119,
    newRegistrations: 303,
    subscriptionRevenueUsd: 16800,
    featuredJobsRevenueUsd: 5210,
    assessmentRevenueUsd: 2980,
  },
  {
    id: 'met-2026-07',
    monthKey: '2026-07',
    monthLabel: 'Jul 26',
    sortOrder: 8,
    jobSeekersTotal: 1890,
    employersTotal: 138,
    newRegistrations: 314,
    subscriptionRevenueUsd: 19400,
    featuredJobsRevenueUsd: 6040,
    assessmentRevenueUsd: 3420,
  },
  {
    id: 'met-2026-08',
    monthKey: '2026-08',
    monthLabel: 'Aug 26',
    sortOrder: 9,
    jobSeekersTotal: 2240,
    employersTotal: 159,
    newRegistrations: 371,
    subscriptionRevenueUsd: 22300,
    featuredJobsRevenueUsd: 6780,
    assessmentRevenueUsd: 3910,
  },
  {
    id: 'met-2026-09',
    monthKey: '2026-09',
    monthLabel: 'Sep 26',
    sortOrder: 10,
    jobSeekersTotal: 2630,
    employersTotal: 182,
    newRegistrations: 413,
    subscriptionRevenueUsd: 25600,
    featuredJobsRevenueUsd: 7540,
    assessmentRevenueUsd: 4480,
  },
  {
    id: 'met-2026-10',
    monthKey: '2026-10',
    monthLabel: 'Oct 26',
    sortOrder: 11,
    jobSeekersTotal: 3055,
    employersTotal: 209,
    newRegistrations: 452,
    subscriptionRevenueUsd: 29200,
    featuredJobsRevenueUsd: 8390,
    assessmentRevenueUsd: 5120,
  },
  {
    id: 'met-2026-11',
    monthKey: '2026-11',
    monthLabel: 'Nov 26',
    sortOrder: 12,
    jobSeekersTotal: 3520,
    employersTotal: 238,
    newRegistrations: 494,
    subscriptionRevenueUsd: 33400,
    featuredJobsRevenueUsd: 9450,
    assessmentRevenueUsd: 5890,
  },
];

export const SEED_CMS_BLOCKS: SeedCmsBlock[] = [
  {
    id: 'cms-hero-q4',
    slug: 'q4-egypt-mega-project-hiring',
    section: 'HERO_BANNER',
    titleEn: 'Verified Mobilization for Q4 Civil & MEP Projects in Egypt',
    titleAr: 'تعبئة كوادر موثقة لمشاريع الإنشاءات والأنظمة الميكانيكية في مصر',
    bodyEn:
      'Priority placement for OSHA-30, NEBOSH IGC, PMP, and Primavera P6 verified professionals across New Administrative Capital, New Cairo, Alexandria, and Ain Sokhna.',
    bodyAr:
      'أولوية ترشيح للكوادر المعتمدة بشهادات OSHA-30 وNEBOSH IGC وPMP وبريمافيرا P6 في العاصمة الإدارية الجديدة والقاهرة الجديدة والإسكندرية والعين السخنة.',
    ctaLabelEn: 'Explore Verified Talent',
    ctaLabelAr: 'استعراض الكفاءات الموثقة',
    status: 'PUBLISHED',
    displayOrder: 1,
  },
  {
    id: 'cms-safety-hse',
    slug: 'site-hse-compliance-advisory',
    section: 'SAFETY_ADVISORY',
    titleEn: 'Mandatory Crane & Working-at-Height Credential Check',
    titleAr: 'التحقق الإلزامي من رخص الرافعات والعمل على المرتفعات',
    bodyEn:
      'Employers must verify active NCCCO / third-party crane operator permits and OSHA-30 validity before site mobilization.',
    bodyAr:
      'يتعين على أصحاب العمل التحقق من صلاحية تصاريح تشغيل الرافعات وشهادات السلامة قبل استلام الموقع.',
    ctaLabelEn: 'Review HSE Policy',
    ctaLabelAr: 'مراجعة سياسة السلامة',
    status: 'PUBLISHED',
    displayOrder: 2,
  },
  {
    id: 'cms-notice-office',
    slug: 'site-office-staff-expansion',
    section: 'SITE_NOTICE',
    titleEn: 'Dedicated Site-Office & Back-Office Recruitment Tracks',
    titleAr: 'مسارات توظيف متخصصة للكوادر الإدارية والمكتبية بالمواقع',
    bodyEn:
      'Now supporting specialized hiring pipelines for HR Mobilization, Project Accounting, Procurement (CIPS), Admin Assistants, and Office Support.',
    bodyAr:
      'دعم كامل لمسارات التوظيف في الموارد البشرية والمحاسبة الإنشائية والمشتريات والمساعدين الإداريين وخدمات الدعم المكتبي.',
    ctaLabelEn: 'Post Office Role',
    ctaLabelAr: 'نشر وظيفة إدارية',
    status: 'PUBLISHED',
    displayOrder: 3,
  },
  {
    id: 'cms-plan-enterprise',
    slug: 'contractor-enterprise-plan',
    section: 'PRICING_PLAN',
    titleEn: 'Enterprise Contractor Tier — Unlimited Talent Invites & CEFR Screening',
    titleAr: 'باقة شركات المقاولات الكبرى — دعوات غير محدودة وفحص الكفاءة',
    bodyEn:
      'Includes 25 active job slots, AI CV screening reports, custom Primavera/Revit/Excel assessment cohorts, and dedicated verification SLA.',
    bodyAr:
      'تشمل 25 وظيفة نشطة، وتقارير فرز السير الذاتية بالذكاء الاصطناعي، واختبارات بريمافيرا وريفيت وإكسل المخصصة.',
    ctaLabelEn: 'Contact Sales',
    ctaLabelAr: 'تواصل مع المبيعات',
    status: 'DRAFT',
    displayOrder: 4,
  },
];

export const SEED_PENDING_EMPLOYERS: SeedPendingEmployer[] = [
  {
    id: 'emp-al-masar',
    name: 'Al-Masar Civil & Infrastructure Co.',
    industrySector: 'Heavy Civil & Bridges',
    companySize: '500-1000',
    headquarters: 'New Administrative Capital, Egypt',
    safetyRecordText: 'ISO 45001 certified · 2.4M LTI-free man-hours across New Capital & Monorail packages.',
    verificationStatus: 'PENDING',
  },
  {
    id: 'emp-gulf-steel',
    name: 'Delta Tower Steelworks & Facades',
    industrySector: 'Structural Steel & MEP',
    companySize: '200-500',
    headquarters: '6th of October, Egypt',
    safetyRecordText: 'Class-A contractor · Full third-party crane & rigging inspection program across Egypt.',
    verificationStatus: 'PENDING',
  },
  {
    id: 'emp-nile-delta',
    name: 'Nile Delta Concrete & Marine Builders',
    industrySector: 'Commercial & Marine Construction',
    companySize: '250-500',
    headquarters: 'New Cairo, Egypt',
    safetyRecordText: 'OSHA-30 site supervision mandatory across all batching and marine piling shifts.',
    verificationStatus: 'VERIFIED',
  },
];
