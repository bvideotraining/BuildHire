import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bookmark,
  Briefcase,
  Building2,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Compass,
  ExternalLink,
  FileSpreadsheet,
  HardHat,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import heroConstructionImg from '../../assets/images/hero_construction_seekers_1795815825260.jpg';
import { getEgyptCityLabel, matchesEgyptCity } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import { testConnection } from '../../lib/firebase';
import {
  deriveJobStructuredDetails,
  fetchMyApplications,
  fetchPublishedJobs,
  fetchSavedJobs,
  removeSavedJobBookmark,
  saveJobBookmark,
  type EmploymentType,
  type ExperienceLevel,
  type JobDoc,
} from '../../lib/jobsFirestore';
import { formatPackageDisclosureLabel } from '../../lib/jobShareMedia';
import { getCachedJobTranslation, resolveLocalizedJob } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import { CmsBlocksRenderer, SocialShareBar } from '../cms/CmsPublicRenderer';
import { QuickApplyDrawer } from '../phase5/QuickApplyDrawer';
import { ShareJobDialog } from '../phase5/ShareJobDialog';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, Skeleton, type ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select } from '../ui/form-controls';

interface PublicHomePageProps {
  lang: Lang;
  requestedDiscoveryTab?: 'specialty' | 'level' | 'city';
  discoverySyncNonce?: number;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: (mode?: 'login' | 'register') => void;
  onOpenJobWorkspace: (jobId?: string) => void;
  onOpenCareerHub?: () => void;
}

type SortOption = 'urgent' | 'salary_desc' | 'title_asc';

const CAREER_LEVEL_META: Record<
  string,
  {
    subtitleEn: string;
    subtitleAr: string;
    yearsEn: string;
    yearsAr: string;
  }
> = {
  ENTRY: {
    subtitleEn: 'Junior assistants, apprentices, document clerks, and site office support roles.',
    subtitleAr: 'مساعدون إداريون، متدربون، منسقو مستندات، وخدمات دعم المواقع.',
    yearsEn: '0–2 yrs experience',
    yearsAr: '٠–٢ سنوات خبرة',
  },
  MID: {
    subtitleEn: 'Certified crane operators, welders, electricians, HSE officers, HR, and accountants.',
    subtitleAr: 'مشغلو رافعات، لحامون، كهربائيون، مسؤولو سلامة، موارد بشرية ومحاسبون.',
    yearsEn: '2–5 yrs experience',
    yearsAr: '٢–٥ سنوات خبرة',
  },
  SENIOR: {
    subtitleEn: 'Site civil engineers, MEP supervisors, BIM coordinators, planners, and quantity surveyors.',
    subtitleAr: 'مهندسون مدنيون، مشرفو MEP، منسقو BIM، مهندسو تخطيط وحصر كميات.',
    yearsEn: '5–10 yrs experience',
    yearsAr: '٥–١٠ سنوات خبرة',
  },
  LEAD: {
    subtitleEn: 'Construction directors, PMO leads, head of procurement, and mega-project managers.',
    subtitleAr: 'مديرو إنشاءات، قادة مكاتب إدارة المشاريع، رؤساء المشتريات والمشاريع الكبرى.',
    yearsEn: '10+ yrs experience',
    yearsAr: '١٠+ سنوات خبرة',
  },
};

function getCategoryIcon(slug: string) {
  switch (slug) {
    case 'site-civil-engineering':
      return Compass;
    case 'mep-trades':
      return Wrench;
    case 'heavy-equipment-cranes':
      return Truck;
    case 'hse-safety':
      return ShieldAlert;
    case 'bim-planning-qs':
      return Layers;
    case 'administrative-office-assistant':
      return FileSpreadsheet;
    case 'human-resources-workers':
      return Users;
    case 'accounting-finance-workers':
      return Calculator;
    case 'procurement-workers':
      return ShoppingCart;
    default:
      return Coffee;
  }
}

function getTrackGroupLabel(spec: string, lang: Lang): string {
  const isField =
    spec === 'FIELD_TRADES' ||
    spec === 'SITE_ENGINEERING' ||
    spec === 'BIM_PLANNING' ||
    spec === 'SAFETY_HSE';
  if (isField) {
    return lang === 'en' ? 'Field & Engineering' : 'الموقع والهندسة';
  }
  return lang === 'en' ? 'Site-Office & PMO' : 'الإدارة والمكاتب';
}

export function PublicHomePage({
  lang,
  requestedDiscoveryTab,
  discoverySyncNonce,
  onPushToast,
  onJumpToAuth,
  onOpenJobWorkspace,
  onOpenCareerHub,
}: PublicHomePageProps) {
  const { user, userDoc } = useAuth();
  const { branding, pages, dropdowns } = useSiteConfig();
  const [jobs, setJobs] = useState<JobDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroImageError, setHeroImageError] = useState(false);
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());

  const visibleCities = useMemo(
    () => getVisibleDropdownOptions(dropdowns.cities),
    [dropdowns.cities]
  );
  const visibleCategories = useMemo(
    () => getVisibleDropdownOptions(dropdowns.categories),
    [dropdowns.categories]
  );
  const visibleEmploymentTypes = useMemo(
    () => getVisibleDropdownOptions(dropdowns.employmentTypes),
    [dropdowns.employmentTypes]
  );
  const visibleExperienceLevels = useMemo(
    () => getVisibleDropdownOptions(dropdowns.experienceLevels),
    [dropdowns.experienceLevels]
  );

  // Search & browse filter state
  const [keyword, setKeyword] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [categorySlug, setCategorySlug] = useState('ALL');
  const [experienceLevel, setExperienceLevel] = useState<'ALL' | ExperienceLevel>('ALL');
  const [employmentType, setEmploymentType] = useState<'ALL' | EmploymentType>('ALL');
  const [accommodationOnly, setAccommodationOnly] = useState(false);
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('urgent');

  // Pagination & selected preview state
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 6;
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [sharingJob, setSharingJob] = useState<JobDoc | null>(null);
  const [quickApplyJob, setQuickApplyJob] = useState<JobDoc | null>(null);
  const [discoveryTab, setDiscoveryTab] = useState<'specialty' | 'level' | 'city'>(
    requestedDiscoveryTab ?? 'specialty'
  );

  useEffect(() => {
    if (requestedDiscoveryTab) {
      setDiscoveryTab(requestedDiscoveryTab);
    }
  }, [requestedDiscoveryTab, discoverySyncNonce]);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      await testConnection();
      const list = await fetchPublishedJobs();
      setJobs(list);
      setSelectedJobId((prev) => prev ?? list[0]?.id ?? null);
    } catch {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Sync notice' : 'تنبيه المزامنة',
        message:
          lang === 'en'
            ? 'Showing cached construction jobs while reconnecting.'
            : 'يتم عرض الوظائف المتاحة لحين استعادة الاتصال.',
      });
    } finally {
      setLoading(false);
    }
  }, [lang, onPushToast]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (!user || !user.emailVerified || !userDoc) {
      setAppliedJobIds(new Set());
      setSavedJobIds(new Set());
      return;
    }
    void Promise.all([fetchMyApplications(user.uid), fetchSavedJobs(user.uid)])
      .then(([apps, saved]) => {
        setAppliedJobIds(new Set(apps.map((a) => a.jobId)));
        setSavedJobIds(new Set(saved.map((s) => s.jobId)));
      })
      .catch(() => {
        // Non-blocking
      });
  }, [user, userDoc]);

  const handleToggleSaveJob = useCallback(
    async (job: JobDoc) => {
      if (!user || !user.emailVerified || !userDoc) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Sign in required' : 'يلزم تسجيل الدخول',
          message:
            lang === 'en'
              ? 'Sign in and verify your email to bookmark jobs in your Career Hub.'
              : 'سجّل الدخول وأكّد بريدك لحفظ الوظائف في مركزك الوظيفي.',
        });
        return;
      }
      const alreadySaved = savedJobIds.has(job.id);
      const localizedTitle = resolveLocalizedJob(
        job,
        lang,
        getCachedJobTranslation(job, lang),
        dropdowns.cities
      ).title;
      try {
        if (alreadySaved) {
          await removeSavedJobBookmark(user.uid, job.id);
          setSavedJobIds((prev) => {
            const next = new Set(prev);
            next.delete(job.id);
            return next;
          });
          onPushToast({
            tone: 'info',
            title: lang === 'en' ? 'Removed from Saved Jobs' : 'تمت الإزالة من المحفوظات',
            message: localizedTitle,
          });
        } else {
          await saveJobBookmark(user.uid, job);
          setSavedJobIds((prev) => new Set([...prev, job.id]));
          onPushToast({
            tone: 'success',
            title: lang === 'en' ? 'Saved to Career Hub' : 'تم الحفظ في مركزي الوظيفي',
            message: localizedTitle,
          });
        }
      } catch (err) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Bookmark failed' : 'تعذر حفظ الوظيفة',
          message: err instanceof Error ? err.message : 'Error',
        });
      }
    },
    [user, userDoc, savedJobIds, lang, onPushToast, dropdowns.cities]
  );

  const publishedJobs = useMemo(
    () =>
      jobs.filter(
        (job) => job.status === 'PUBLISHED' && (!job.country || job.country === 'EG')
      ),
    [jobs]
  );

  const categoryBySlug = useMemo(() => {
    const map = new Map<string, { labelEn: string; labelAr: string; meta: string }>();
    for (const c of dropdowns.categories) {
      map.set(c.value, { labelEn: c.labelEn, labelAr: c.labelAr, meta: c.meta });
    }
    return map;
  }, [dropdowns.categories]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cat of visibleCategories) {
      counts.set(cat.value, 0);
    }
    for (const job of publishedJobs) {
      counts.set(job.categorySlug, (counts.get(job.categorySlug) ?? 0) + 1);
    }
    return counts;
  }, [publishedJobs, visibleCategories]);

  const careerLevelCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const lvl of visibleExperienceLevels) {
      counts[lvl.value] = 0;
    }
    for (const job of publishedJobs) {
      counts[job.experienceLevel] = (counts[job.experienceLevel] ?? 0) + 1;
    }
    return counts;
  }, [publishedJobs, visibleExperienceLevels]);

  const cityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const city of visibleCities) {
      counts.set(
        city.value,
        publishedJobs.filter((job) => matchesEgyptCity(job.siteLocation, city.value)).length
      );
    }
    return counts;
  }, [publishedJobs, visibleCities]);

  const latestJobs = useMemo(() => {
    return [...publishedJobs]
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        if (aTime !== bTime) return bTime - aTime;
        if (a.source !== b.source) return a.source === 'firestore' ? -1 : 1;
        if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
        const aSal = a.includeMonthlyPackage === false ? -1 : a.salaryMax;
        const bSal = b.includeMonthlyPackage === false ? -1 : b.salaryMax;
        return bSal - aSal;
      })
      .slice(0, 6);
  }, [publishedJobs]);

  const filteredJobs = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list = publishedJobs.filter((job) => {
      if (!matchesEgyptCity(job.siteLocation, cityFilter)) return false;
      if (categorySlug !== 'ALL' && job.categorySlug !== categorySlug) return false;
      if (experienceLevel !== 'ALL' && job.experienceLevel !== experienceLevel) return false;
      if (employmentType !== 'ALL' && job.employmentType !== employmentType) return false;
      if (accommodationOnly && !job.accommodationProvided) return false;
      if (urgentOnly && !job.isUrgent) return false;

      if (q) {
        const cat = categoryBySlug.get(job.categorySlug);
        const cityAr = getDropdownOptionLabel(
          dropdowns.cities,
          job.siteLocation,
          'ar',
          getEgyptCityLabel(job.siteLocation, 'ar')
        );
        const cityEn = getDropdownOptionLabel(
          dropdowns.cities,
          job.siteLocation,
          'en',
          job.siteLocation
        );
        const localizedJob = resolveLocalizedJob(
          job,
          lang,
          getCachedJobTranslation(job, lang),
          dropdowns.cities
        );
        const haystack = [
          job.title,
          job.titleAr ?? '',
          localizedJob.title,
          job.companyName,
          job.companyNameAr ?? '',
          localizedJob.companyName,
          job.siteLocation,
          cityEn,
          cityAr,
          'Egypt',
          'مصر',
          cat?.labelEn ?? '',
          cat?.labelAr ?? '',
          ...(job.requiredCerts ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const aSal = a.includeMonthlyPackage === false ? -1 : a.salaryMax;
      const bSal = b.includeMonthlyPackage === false ? -1 : b.salaryMax;
      if (sortBy === 'urgent') {
        if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
        return bSal - aSal;
      }
      if (sortBy === 'salary_desc') {
        return bSal - aSal;
      }
      return a.title.localeCompare(b.title);
    });
  }, [
    publishedJobs,
    keyword,
    cityFilter,
    categorySlug,
    experienceLevel,
    employmentType,
    accommodationOnly,
    urgentOnly,
    sortBy,
    categoryBySlug,
    dropdowns.cities,
    lang,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [keyword, cityFilter, categorySlug, experienceLevel, employmentType, accommodationOnly, urgentOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedJobs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredJobs.slice(start, start + pageSize);
  }, [filteredJobs, safePage]);

  const selectedJob = useMemo(() => {
    return (
      filteredJobs.find((j) => j.id === selectedJobId) ??
      paginatedJobs[0] ??
      publishedJobs[0] ??
      null
    );
  }, [filteredJobs, paginatedJobs, publishedJobs, selectedJobId]);

  const visibleJobsForTranslation = useMemo(() => {
    const map = new Map<string, JobDoc>();
    for (const j of latestJobs) map.set(j.id, j);
    for (const j of paginatedJobs) map.set(j.id, j);
    if (selectedJob) map.set(selectedJob.id, selectedJob);
    return Array.from(map.values());
  }, [latestJobs, paginatedJobs, selectedJob]);

  const { translationsByJobId } = useJobTranslations(visibleJobsForTranslation, lang);

  const scrollToBrowse = () => {
    const el = document.getElementById('home-browse-jobs');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    scrollToBrowse();
  };

  const handleSelectCategory = (slug: string) => {
    setCategorySlug(slug);
    scrollToBrowse();
  };

  const handleSelectCareerLevel = (level: ExperienceLevel) => {
    setExperienceLevel(level);
    scrollToBrowse();
  };

  const resetAllFilters = () => {
    setKeyword('');
    setCityFilter('ALL');
    setCategorySlug('ALL');
    setExperienceLevel('ALL');
    setEmploymentType('ALL');
    setAccommodationOnly(false);
    setUrgentOnly(false);
    setSortBy('urgent');
  };

  const hasActiveFilters =
    keyword.trim() !== '' ||
    cityFilter !== 'ALL' ||
    categorySlug !== 'ALL' ||
    experienceLevel !== 'ALL' ||
    employmentType !== 'ALL' ||
    accommodationOnly ||
    urgentOnly;

  const urgentCount = useMemo(
    () => publishedJobs.filter((j) => j.isUrgent).length,
    [publishedJobs]
  );

  return (
    <div className="space-y-16 pb-16">
      {/* 1. Full-Width Construction Job Seeker Hero Section */}
      <section aria-label={lang === 'en' ? 'Construction job search hero' : 'البحث عن وظائف الإنشاءات'} className="relative w-full overflow-hidden border-b border-border bg-slate-950">
        {!heroImageError ? (
          <img
            src={heroConstructionImg}
            alt={
              lang === 'en'
                ? 'Construction engineers, site supervisors, and safety specialists reviewing structural blueprints at an active high-rise infrastructure site'
                : 'مهندسو إنشاءات ومشرفو مواقع ومتخصصو سلامة يراجعون المخططات الهندسية في موقع بناء حديث'
            }
            referrerPolicy="no-referrer"
            onError={() => setHeroImageError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950"
          />
        )}

        {/* Measured Contrast Scrim for WCAG AA+ Text & Search Legibility */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-950/45 rtl:bg-gradient-to-l"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/35"
        />

        <div className="relative mx-auto max-w-7xl px-6 py-10 sm:py-14 lg:py-16">
          <div className="max-w-3xl space-y-5">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-400">
              <HardHat className="h-4 w-4" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? branding.sloganEn || 'Construction Trades, Civil Engineering & Site-Office Careers'
                  : branding.sloganAr || 'وظائف قطاع الإنشاءات والهندسة المدنية والإدارة الهندسية'}
              </span>
            </p>

            <h1
              className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]"
              style={{ textWrap: 'balance' }}
            >
              {lang === 'en'
                ? 'Find Verified Construction & Engineering Jobs Before You Sign In'
                : 'اكتشف وظائف الإنشاءات والهندسة المعتمدة قبل تسجيل الدخول'}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
              {lang === 'en'
                ? 'Explore live openings across field trades, civil supervision, HSE safety, BIM planning, HR, procurement, finance, and site administration across Egypt.'
                : 'تصفح الوظائف المتاحة في الأعمال الميدانية والهندسة المدنية والسلامة المهنية والتخطيط والموارد البشرية والمشتريات والمحاسبة والإدارة في جميع مدن مصر.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!user && (
                <>
                  <Button size="lg" onClick={() => onJumpToAuth('register')}>
                    <span>
                      {lang === 'en' ? 'Create Free Seeker Account' : 'أنشئ حساب باحث عن عمل'}
                    </span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-slate-500 bg-slate-900/75 text-white hover:bg-slate-800 hover:text-white"
                    onClick={() => onJumpToAuth('login')}
                  >
                    <span>{lang === 'en' ? 'Sign In' : 'تسجيل الدخول'}</span>
                  </Button>
                </>
              )}
              {user && (
                <>
                  <Button size="lg" onClick={() => onOpenJobWorkspace(selectedJob?.id)}>
                    <span>{lang === 'en' ? 'Open Full Job Workspace' : 'فتح مساحة الوظائف الكاملة'}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </Button>
                  {onOpenCareerHub && (
                    <Button
                      size="lg"
                      variant="outline"
                      className="border-slate-500 bg-slate-900/75 text-white hover:bg-slate-800 hover:text-white"
                      onClick={onOpenCareerHub}
                    >
                      <span>{lang === 'en' ? 'Open Career Hub' : 'مركزي الوظيفي'}</span>
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Streamlined 3-Field Hero Quick Job Search Bar */}
          <form
            onSubmit={handleHeroSearchSubmit}
            className="mt-8 rounded-xl border border-slate-700/80 bg-card/95 p-4 shadow-xl backdrop-blur-md sm:p-5"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-5">
                <Label htmlFor="hero-search-keyword">
                  {lang === 'en' ? 'Job Title, Skill, or Company' : 'المسمى الوظيفي أو المهارة أو الشركة'}
                </Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="hero-search-keyword"
                    className="min-h-11 ps-9"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder={
                      lang === 'en'
                        ? 'e.g. Civil Engineer, Crane, HSE, Accountant...'
                        : 'مثال: مهندس مدني، رافعات، سلامة، محاسب...'
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="hero-search-city">
                  {lang === 'en' ? 'City (Egypt)' : 'المدينة (مصر)'}
                </Label>
                <Select
                  id="hero-search-city"
                  className="min-h-11"
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                >
                  <option value="ALL">{lang === 'en' ? 'All Egypt Cities' : 'كل مدن مصر'}</option>
                  {visibleCities.map((city) => (
                    <option key={city.value} value={city.value}>
                      {lang === 'ar' ? city.labelAr : city.labelEn}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5 md:col-span-4">
                <Label htmlFor="hero-search-category">
                  {lang === 'en' ? 'Trade / Engineering Track' : 'التخصص أو المسار'}
                </Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Select
                    id="hero-search-category"
                    className="min-h-11 flex-1"
                    value={categorySlug}
                    onChange={(e) => setCategorySlug(e.target.value)}
                  >
                    <option value="ALL">{lang === 'en' ? 'All Tracks' : 'كل التخصصات'}</option>
                    {visibleCategories.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {lang === 'en' ? cat.labelEn : cat.labelAr}
                      </option>
                    ))}
                  </Select>
                  <Button type="submit" className="min-h-11 shrink-0 px-5 whitespace-nowrap">
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Find Jobs' : 'بحث'}</span>
                  </Button>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-mono tabular-nums text-foreground">
                  {filteredJobs.length} {lang === 'en' ? 'matching openings' : 'وظيفة مطابقة'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {lang === 'en'
                    ? 'No login required to search & inspect packages'
                    : 'لا يلزم تسجيل الدخول للبحث ومعاينة الوظائف'}
                </span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-medium text-primary hover:underline"
                >
                  {lang === 'en' ? 'Clear search filters' : 'مسح فلاتر البحث'}
                </button>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="mx-auto max-w-7xl space-y-16 px-6">
        {/* Live Platform Overview Strip */}
        <section
          aria-label={lang === 'en' ? 'Live marketplace summary' : 'ملخص السوق'}
          className="grid grid-cols-2 gap-4 md:grid-cols-4"
        >
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
              {publishedJobs.length}
            </p>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {lang === 'en' ? 'Active Published Jobs' : 'وظائف نشطة متاحة'}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-mono text-2xl font-semibold tabular-nums text-primary">
              {urgentCount}
            </p>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {lang === 'en' ? 'Urgent Site Mobilizations' : 'تعيينات ميدانية عاجلة'}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
              {visibleCategories.length}
            </p>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {lang === 'en' ? 'Trades & Site-Office Tracks' : 'تخصصات ميدانية ومكتبية'}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
              {visibleExperienceLevels.length}
            </p>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {lang === 'en' ? 'Structured Career Levels' : 'مستويات مسار وظيفي'}
            </p>
          </div>
        </section>

        {/* 2. Latest Jobs Section */}
        <section id="home-latest-jobs" className="scroll-mt-24 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {lang === 'en' ? 'Fresh Openings' : 'أحدث الفرص'}
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {lang === 'en' ? 'Latest Construction & Office Jobs' : 'أحدث وظائف الإنشاءات والمكاتب'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {lang === 'en'
                  ? 'Newest contractor and engineering consultancy mandates added for immediate mobilization.'
                  : 'أحدث الوظائف المنشورة من شركات المقاولات والاستشارات الهندسية.'}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={scrollToBrowse}>
              <span>{lang === 'en' ? 'Browse All Jobs' : 'تصفح جميع الوظائف'}</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </Button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <Card key={n}>
                  <CardContent className="space-y-3 p-5">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-4 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {latestJobs.map((job) => {
                const cat = categoryBySlug.get(job.categorySlug);
                const cityLabel = getDropdownOptionLabel(
                  dropdowns.cities,
                  job.siteLocation,
                  lang,
                  getEgyptCityLabel(job.siteLocation, lang)
                );
                const cached = translationsByJobId[job.id];
                const localized = resolveLocalizedJob(job, lang, cached, dropdowns.cities);
                const details = deriveJobStructuredDetails(job, lang, cityLabel, cached);
                return (
                  <Card key={job.id} className="flex flex-col justify-between transition-colors hover:border-primary/50">
                    <CardHeader className="space-y-2 pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {job.isUrgent ? (
                            <StatusMarker tone="urgent">
                              {lang === 'en' ? 'Urgent' : 'عاجل'}
                            </StatusMarker>
                          ) : (
                            <StatusMarker tone="featured">
                              {lang === 'en' ? 'Latest' : 'جديد'}
                            </StatusMarker>
                          )}
                          {job.source === 'firestore' && (
                            <StatusMarker tone="verified">
                              {lang === 'en' ? 'Live' : 'مباشر'}
                            </StatusMarker>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {cat
                            ? lang === 'en'
                              ? cat.labelEn
                              : cat.labelAr
                            : job.categorySlug}
                        </span>
                      </div>

                      <div>
                        <CardTitle className="text-base leading-snug">{localized.title}</CardTitle>
                        <CardDescription className="mt-1 font-medium text-foreground">
                          {localized.companyName}
                        </CardDescription>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3 pt-0 text-xs">
                      <div className="space-y-2 rounded-lg border border-border bg-secondary/35 p-3">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {lang === 'en' ? 'Role' : 'الدور الوظيفي'}
                          </p>
                          <p className="mt-0.5 line-clamp-2 leading-relaxed text-foreground">
                            {details.role}
                          </p>
                        </div>

                        <div className="border-t border-border/70 pt-2">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {lang === 'en' ? 'Requirements' : 'المتطلبات'}
                          </p>
                          <p className="mt-0.5 line-clamp-2 leading-relaxed text-muted-foreground">
                            {details.requirements}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {lang === 'en' ? 'Monthly Package' : 'الباقة الشهرية'}
                          </p>
                          <p className="mt-0.5 font-mono font-semibold tabular-nums text-foreground">
                            {details.monthlyPackage}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {lang === 'en' ? 'Notice Period' : 'فترة الإشعار'}
                          </p>
                          <p className="mt-0.5 font-medium text-foreground">
                            {details.noticePeriod}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {lang === 'en' ? 'Location' : 'الموقع'}
                          </p>
                          <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-foreground">
                            <MapPin className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span>{details.location}</span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {lang === 'en' ? 'Company URL' : 'رابط الشركة'}
                          </p>
                          {details.companyUrl ? (
                            <a
                              href={details.companyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-medium text-primary underline-offset-4 hover:underline"
                            >
                              <span className="truncate">
                                {details.companyUrl.replace(/^https?:\/\//i, '')}
                              </span>
                              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            </a>
                          ) : (
                            <p className="mt-0.5 text-muted-foreground">
                              {lang === 'en' ? 'Not provided' : 'غير مضاف'}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-border/70 pt-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {lang === 'en' ? 'Benefits' : 'المزايا'}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-foreground">
                          {details.benefits}
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {getDropdownOptionLabel(
                            dropdowns.employmentTypes,
                            job.employmentType,
                            lang
                          )}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={appliedJobIds.has(job.id) ? 'secondary' : 'default'}
                            className="whitespace-nowrap shrink-0"
                            onClick={() => setQuickApplyJob(job)}
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {appliedJobIds.has(job.id)
                                ? lang === 'en'
                                  ? 'Applied'
                                  : 'تم التقديم'
                                : lang === 'en'
                                  ? 'Quick Apply'
                                  : 'تقديم سريع'}
                            </span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSharingJob(job)}
                            aria-label={
                              lang === 'en'
                                ? `Share ${localized.title} on social media`
                                : `مشاركة ${localized.title}`
                            }
                            title={
                              lang === 'en'
                                ? 'Share on social media'
                                : 'مشاركة عبر وسائل التواصل'
                            }
                          >
                            <Share2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedJobId(job.id);
                              scrollToBrowse();
                            }}
                          >
                            <span>{lang === 'en' ? 'Inspect' : 'معاينة'}</span>
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Unified Tabbed Discovery Explorer (By Specialty | By Level | By City) */}
        <section id="home-discovery" className="scroll-mt-24 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {lang === 'en' ? 'Structured Job Discovery' : 'استكشاف الوظائف المنظم'}
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {lang === 'en'
                  ? 'Explore Openings by Track, Level, or City'
                  : 'استكشف الوظائف حسب التخصص أو المستوى أو المدينة'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label={lang === 'en' ? 'Job discovery mode' : 'طريقة الاستكشاف'}
                className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1"
              >
                {(
                  [
                    { id: 'specialty', en: 'By Specialty', ar: 'حسب التخصص' },
                    { id: 'level', en: 'By Level', ar: 'حسب المستوى' },
                    { id: 'city', en: 'By City', ar: 'حسب المدينة' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={discoveryTab === tab.id}
                    onClick={() => setDiscoveryTab(tab.id)}
                    className={`min-h-9 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      discoveryTab === tab.id
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {lang === 'ar' ? tab.ar : tab.en}
                  </button>
                ))}
              </div>

              {hasActiveFilters && (
                <Button size="sm" variant="outline" onClick={resetAllFilters}>
                  {lang === 'en' ? 'Clear Filters' : 'مسح الفلاتر'}
                </Button>
              )}
            </div>
          </div>

          {discoveryTab === 'specialty' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {visibleCategories.map((cat) => {
                const Icon = getCategoryIcon(cat.value);
                const count = categoryCounts.get(cat.value) ?? 0;
                const isActive = categorySlug === cat.value;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.value)}
                    className={`group flex flex-col justify-between rounded-xl border p-4 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      isActive
                        ? 'border-primary bg-orange-50/50 dark:bg-orange-950/20'
                        : 'border-border bg-card hover:border-primary/50 hover:bg-secondary/40'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-foreground group-hover:border-primary/40 group-hover:text-primary">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                          {count}
                        </span>
                      </div>

                      <h3 className="font-display text-sm font-semibold leading-snug text-foreground group-hover:text-primary">
                        {lang === 'en' ? cat.labelEn : cat.labelAr}
                      </h3>
                    </div>

                    <p className="mt-3 border-t border-border pt-2.5 text-[11px] font-medium text-muted-foreground">
                      {getTrackGroupLabel(cat.meta || 'SITE_ENGINEERING', lang)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {discoveryTab === 'level' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {visibleExperienceLevels.map((item) => {
                const count = careerLevelCounts[item.value] ?? 0;
                const isActive = experienceLevel === item.value;
                const meta = CAREER_LEVEL_META[item.value];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectCareerLevel(item.value)}
                    className={`group flex flex-col justify-between rounded-xl border p-5 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      isActive
                        ? 'border-primary bg-orange-50/50 dark:bg-orange-950/20'
                        : 'border-border bg-card hover:border-primary/50 hover:bg-secondary/40'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
                          {item.value}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                          {count} {lang === 'en' ? 'jobs' : 'وظيفة'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-foreground group-hover:text-primary">
                        {lang === 'en' ? item.labelEn : item.labelAr}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {meta
                          ? lang === 'en'
                            ? meta.subtitleEn
                            : meta.subtitleAr
                          : lang === 'en'
                            ? 'Browse active openings matching this experience tier.'
                            : 'تصفح الوظائف النشطة المناسبة لهذا المستوى الوظيفي.'}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                      <span>
                        {meta
                          ? lang === 'en'
                            ? meta.yearsEn
                            : meta.yearsAr
                          : item.meta || (lang === 'en' ? 'Active tier' : 'مستوى نشط')}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 text-primary transition-transform group-hover:translate-x-0.5 rtl:rotate-180"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {discoveryTab === 'city' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {visibleCities.map((city) => {
                const count = cityCounts.get(city.value) ?? 0;
                const isActive = cityFilter === city.value;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => {
                      setCityFilter(city.value);
                      scrollToBrowse();
                    }}
                    className={`group flex items-center justify-between gap-2 rounded-xl border p-4 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      isActive
                        ? 'border-primary bg-orange-50/50 dark:bg-orange-950/20'
                        : 'border-border bg-card hover:border-primary/50 hover:bg-secondary/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground group-hover:text-primary">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span className="truncate">
                          {lang === 'ar' ? city.labelAr : city.labelEn}
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {lang === 'en' ? 'Egypt' : 'مصر'}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Browse Jobs Section (Interactive Filtered Directory + Quick Preview & Auth Handoff) */}
        <section id="home-browse-jobs" className="scroll-mt-24 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {lang === 'en' ? 'Interactive Job Directory' : 'دليل الوظائف التفاعلي'}
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {lang === 'en' ? 'Browse All Open Construction Jobs' : 'تصفح جميع الوظائف المتاحة'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {lang === 'en'
                  ? 'Refine openings by employment contract, camp accommodation, urgency, and compensation.'
                  : 'قم بتصفية النتائج حسب نوع التعاقد، توفر السكن، التعيين العاجل، والراتب.'}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => void loadJobs()} disabled={loading}>
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{lang === 'en' ? 'Refresh Jobs' : 'تحديث الوظائف'}</span>
            </Button>
          </div>

          {/* Filter Strip */}
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1.5">
                  <Label htmlFor="browse-category">
                    {lang === 'en' ? 'Category' : 'التخصص'}
                  </Label>
                  <Select
                    id="browse-category"
                    inputSize="sm"
                    value={categorySlug}
                    onChange={(e) => setCategorySlug(e.target.value)}
                  >
                    <option value="ALL">
                      {lang === 'en' ? 'All Categories' : 'كل التخصصات'}
                    </option>
                    {visibleCategories.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {lang === 'en' ? cat.labelEn : cat.labelAr}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="browse-level">
                    {lang === 'en' ? 'Career Level' : 'المستوى الوظيفي'}
                  </Label>
                  <Select
                    id="browse-level"
                    inputSize="sm"
                    value={experienceLevel}
                    onChange={(e) =>
                      setExperienceLevel(e.target.value as 'ALL' | ExperienceLevel)
                    }
                  >
                    <option value="ALL">
                      {lang === 'en' ? 'All Career Levels' : 'جميع المستويات'}
                    </option>
                    {visibleExperienceLevels.map((lvl) => (
                      <option key={lvl.value} value={lvl.value}>
                        {lang === 'en' ? lvl.labelEn : lvl.labelAr}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="browse-type">
                    {lang === 'en' ? 'Employment Type' : 'نوع التعاقد'}
                  </Label>
                  <Select
                    id="browse-type"
                    inputSize="sm"
                    value={employmentType}
                    onChange={(e) =>
                      setEmploymentType(e.target.value as 'ALL' | EmploymentType)
                    }
                  >
                    <option value="ALL">{lang === 'en' ? 'Any Contract' : 'الكل'}</option>
                    {visibleEmploymentTypes.map((type) => (
                      <option key={type.value} value={type.value}>
                        {lang === 'ar' ? type.labelAr : type.labelEn}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="browse-city">
                    {lang === 'en' ? 'City (Egypt)' : 'المدينة (مصر)'}
                  </Label>
                  <Select
                    id="browse-city"
                    inputSize="sm"
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                  >
                    <option value="ALL">{lang === 'en' ? 'All Egypt Cities' : 'جميع مدن مصر'}</option>
                    {visibleCities.map((city) => (
                      <option key={city.value} value={city.value}>
                        {lang === 'ar' ? city.labelAr : city.labelEn}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="browse-sort">{lang === 'en' ? 'Sort By' : 'الترتيب'}</Label>
                  <Select
                    id="browse-sort"
                    inputSize="sm"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                  >
                    <option value="urgent">{lang === 'en' ? 'Urgent First' : 'العاجل أولاً'}</option>
                    <option value="salary_desc">
                      {lang === 'en' ? 'Highest Salary' : 'الأعلى راتباً'}
                    </option>
                    <option value="title_asc">{lang === 'en' ? 'Title (A–Z)' : 'أبجدياً'}</option>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-3">
                <div className="flex flex-wrap items-center gap-5">
                  <Checkbox
                    id="browse-acc"
                    checked={accommodationOnly}
                    onChange={setAccommodationOnly}
                    label={lang === 'en' ? 'Site accommodation provided' : 'يشمل السكن الميداني'}
                  />
                  <Checkbox
                    id="browse-urgent"
                    checked={urgentOnly}
                    onChange={setUrgentOnly}
                    label={lang === 'en' ? 'Urgent mobilization only' : 'تعيين عاجل فقط'}
                  />
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-muted-foreground">
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    {filteredJobs.length}{' '}
                    {lang === 'en' ? 'results' : 'نتيجة'}
                  </span>
                  {hasActiveFilters && (
                    <Button size="sm" variant="ghost" onClick={resetAllFilters}>
                      {lang === 'en' ? 'Reset Filters' : 'إعادة ضبط'}
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Job List + Sticky Job Details & Apply Handoff */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              {loading ? (
                [1, 2, 3].map((n) => (
                  <Card key={n}>
                    <CardContent className="space-y-3 p-5">
                      <Skeleton className="h-5 w-64" />
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-4 w-full" />
                    </CardContent>
                  </Card>
                ))
              ) : paginatedJobs.length === 0 ? (
                <EmptyState
                  icon={<Search className="h-5 w-5" aria-hidden="true" />}
                  title={lang === 'en' ? 'No roles match these filters' : 'لا توجد وظائف مطابقة'}
                  description={
                    lang === 'en'
                      ? 'Clear one or more filters above to inspect all active construction and office openings.'
                      : 'قم بإزالة بعض الفلاتر لعرض جميع الوظائف المتاحة.'
                  }
                  action={
                    <Button size="sm" variant="outline" onClick={resetAllFilters}>
                      {lang === 'en' ? 'Reset All Filters' : 'إعادة ضبط الفلاتر'}
                    </Button>
                  }
                />
              ) : (
                <>
                  {paginatedJobs.map((job) => {
                    const isSelected = selectedJob?.id === job.id;
                    const cat = categoryBySlug.get(job.categorySlug);
                    const hasApplied = appliedJobIds.has(job.id);
                    const cityLabel = getDropdownOptionLabel(
                      dropdowns.cities,
                      job.siteLocation,
                      lang,
                      getEgyptCityLabel(job.siteLocation, lang)
                    );
                    const cached = translationsByJobId[job.id];
                    const localized = resolveLocalizedJob(job, lang, cached, dropdowns.cities);
                    const details = deriveJobStructuredDetails(job, lang, cityLabel, cached);
                    return (
                      <div
                        key={job.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedJobId(job.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedJobId(job.id);
                          }
                        }}
                        className={`cursor-pointer rounded-xl border p-5 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                          isSelected
                            ? 'border-primary bg-orange-50/40 dark:bg-orange-950/15'
                            : 'border-border bg-card hover:bg-secondary/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-semibold text-foreground">
                                {localized.title}
                              </h3>
                              {job.isUrgent && (
                                <StatusMarker tone="urgent">
                                  {lang === 'en' ? 'Urgent' : 'عاجل'}
                                </StatusMarker>
                              )}
                              {hasApplied && (
                                <StatusMarker tone="verified">
                                  {lang === 'en' ? 'Applied' : 'تم التقديم'}
                                </StatusMarker>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">{localized.companyName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" aria-hidden="true" />
                                {details.location}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {cat
                                  ? lang === 'en'
                                    ? cat.labelEn
                                    : cat.labelAr
                                  : job.categorySlug}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5">
                            <div className="text-end">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                {lang === 'en' ? 'Monthly Package' : 'الباقة الشهرية'}
                              </p>
                              {job.includeMonthlyPackage === false ? (
                                <p className="text-xs font-medium text-muted-foreground">
                                  {formatPackageDisclosureLabel(job, lang, 'compact')}
                                </p>
                              ) : (
                                <>
                                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                                    {job.salaryMin.toLocaleString()} –{' '}
                                    {job.salaryMax.toLocaleString()} {job.salaryCurrency}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {lang === 'en' ? 'per month' : 'شهرياً'}
                                  </p>
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSharingJob(job);
                              }}
                              title={
                                lang === 'en'
                                  ? 'Share job on social media'
                                  : 'مشاركة الوظيفة عبر وسائل التواصل'
                              }
                              aria-label={
                                lang === 'en'
                                  ? `Share ${localized.title} on social media`
                                  : `مشاركة ${localized.title}`
                              }
                              className="rounded-md border border-border bg-card p-1.5 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                            >
                              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleSaveJob(job);
                              }}
                              aria-label={
                                savedJobIds.has(job.id)
                                  ? lang === 'en'
                                    ? 'Remove saved job'
                                    : 'إزالة من المحفوظات'
                                  : lang === 'en'
                                    ? 'Save job'
                                    : 'حفظ الوظيفة'
                              }
                              className={`rounded-md border p-1.5 transition-colors ${
                                savedJobIds.has(job.id)
                                  ? 'border-primary/40 bg-primary/10 text-primary'
                                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <Bookmark
                                className={`h-3.5 w-3.5 ${
                                  savedJobIds.has(job.id) ? 'fill-primary' : ''
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-border pt-3 text-xs sm:grid-cols-2">
                          <div>
                            <span className="font-semibold text-foreground">
                              {lang === 'en' ? 'Role: ' : 'الدور: '}
                            </span>
                            <span className="line-clamp-2 text-muted-foreground">{details.role}</span>
                          </div>
                          <div>
                            <span className="font-semibold text-foreground">
                              {lang === 'en' ? 'Requirements: ' : 'المتطلبات: '}
                            </span>
                            <span className="line-clamp-2 text-muted-foreground">
                              {details.requirements}
                            </span>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>
                              <strong className="font-medium text-foreground">
                                {lang === 'en' ? 'Notice: ' : 'فترة الإشعار: '}
                              </strong>
                              {details.noticePeriod}
                            </span>
                            <span>
                              <strong className="font-medium text-foreground">
                                {lang === 'en' ? 'Benefits: ' : 'المزايا: '}
                              </strong>
                              {details.benefits}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {details.companyUrl && (
                              <a
                                href={details.companyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                              >
                                <span>{details.companyUrl.replace(/^https?:\/\//i, '')}</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                            <Button
                              size="sm"
                              variant={hasApplied ? 'secondary' : 'default'}
                              className="min-h-9 whitespace-nowrap shrink-0"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedJobId(job.id);
                                setQuickApplyJob(job);
                              }}
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {hasApplied
                                  ? lang === 'en'
                                    ? 'Applied'
                                    : 'تم التقديم'
                                  : lang === 'en'
                                    ? 'Quick Apply'
                                    : 'تقديم سريع'}
                              </span>
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Previous' : 'السابق'}</span>
                      </Button>

                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {lang === 'en'
                          ? `Page ${safePage} of ${totalPages}`
                          : `صفحة ${safePage} من ${totalPages}`}
                      </span>

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      >
                        <span>{lang === 'en' ? 'Next' : 'التالي'}</span>
                        <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Selected Job Detail & Guest Conversion Panel */}
            <div className="lg:sticky lg:top-24 lg:col-span-5">
              {selectedJob ? (
                (() => {
                  const selectedCityLabel = getDropdownOptionLabel(
                    dropdowns.cities,
                    selectedJob.siteLocation,
                    lang,
                    getEgyptCityLabel(selectedJob.siteLocation, lang)
                  );
                  const selectedCached = translationsByJobId[selectedJob.id];
                  const selectedLocalized = resolveLocalizedJob(
                    selectedJob,
                    lang,
                    selectedCached,
                    dropdowns.cities
                  );
                  const selectedDetails = deriveJobStructuredDetails(
                    selectedJob,
                    lang,
                    selectedCityLabel,
                    selectedCached
                  );
                  return (
                <Card>
                  <CardHeader className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusMarker tone="verified">
                        {lang === 'en' ? 'PUBLISHED' : 'منشورة'}
                      </StatusMarker>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {selectedJob.openings ?? 1}{' '}
                          {lang === 'en' ? 'openings' : 'شاغر'}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSharingJob(selectedJob)}
                        >
                          <Share2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Share' : 'مشاركة'}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant={savedJobIds.has(selectedJob.id) ? 'secondary' : 'outline'}
                          onClick={() => void handleToggleSaveJob(selectedJob)}
                        >
                          <Bookmark
                            className={`h-3.5 w-3.5 ${
                              savedJobIds.has(selectedJob.id) ? 'fill-primary text-primary' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            {savedJobIds.has(selectedJob.id)
                              ? lang === 'en'
                                ? 'Saved'
                                : 'محفوظة'
                              : lang === 'en'
                                ? 'Save'
                                : 'حفظ'}
                          </span>
                        </Button>
                      </div>
                    </div>

                    <div>
                      <CardTitle className="text-xl">{selectedLocalized.title}</CardTitle>
                      <CardDescription className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-medium text-foreground">
                          {selectedLocalized.companyName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {getDropdownOptionLabel(
                            dropdowns.experienceLevels,
                            selectedJob.experienceLevel,
                            lang
                          )}{' '}
                          ·{' '}
                          {getDropdownOptionLabel(
                            dropdowns.employmentTypes,
                            selectedJob.employmentType,
                            lang
                          )}
                        </span>
                      </CardDescription>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/40 p-3.5 text-xs sm:grid-cols-2">
                      <div>
                        <p className="text-muted-foreground">
                          {lang === 'en' ? 'Monthly Package' : 'الباقة الشهرية'}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                          {selectedDetails.monthlyPackage}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">
                          {lang === 'en' ? 'Notice Period' : 'فترة الإشعار'}
                        </p>
                        <p className="mt-0.5 font-semibold text-foreground">
                          {selectedDetails.noticePeriod}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">
                          {lang === 'en' ? 'Location' : 'الموقع'}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-foreground">
                          <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>{selectedDetails.location}</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">
                          {lang === 'en' ? 'Company URL' : 'رابط الشركة'}
                        </p>
                        {selectedDetails.companyUrl ? (
                          <a
                            href={selectedDetails.companyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex max-w-full items-center gap-1 break-all font-medium text-primary underline-offset-4 hover:underline"
                          >
                            <span className="truncate">
                              {selectedDetails.companyUrl.replace(/^https?:\/\//i, '')}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <p className="mt-0.5 text-muted-foreground">
                            {lang === 'en' ? 'Not provided' : 'غير مضاف'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 rounded-lg border border-border bg-card p-3.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {lang === 'en' ? 'Role' : 'الدور الوظيفي'}
                      </h4>
                      <p className="text-sm leading-relaxed text-foreground">
                        {selectedDetails.role}
                      </p>
                    </div>

                    <div className="space-y-1.5 rounded-lg border border-border bg-card p-3.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {lang === 'en' ? 'Requirements' : 'المتطلبات'}
                      </h4>
                      <p className="text-sm leading-relaxed text-foreground">
                        {selectedDetails.requirements}
                      </p>
                      {selectedJob.requiredCerts && selectedJob.requiredCerts.length > 0 && (
                        <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
                          <Award className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          <span className="font-mono font-semibold text-foreground">
                            {selectedJob.requiredCerts.map((c) => c.toUpperCase()).join(' · ')}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 rounded-lg border border-border bg-card p-3.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {lang === 'en' ? 'Benefits' : 'المزايا'}
                      </h4>
                      <p className="text-sm leading-relaxed text-foreground">
                        {selectedDetails.benefits}
                      </p>
                    </div>

                    <div className="space-y-2.5 border-t border-border pt-4">
                      {!user || !user.emailVerified ? (
                        <>
                          <Button
                            className="h-11 w-full"
                            onClick={() => onJumpToAuth('register')}
                          >
                            <UserCheck className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {lang === 'en'
                                ? 'Register or Sign In to Apply'
                                : 'سجّل أو ادخل للتقديم على الوظيفة'}
                            </span>
                          </Button>
                          <Button
                            variant="outline"
                            className="w-full"
                            onClick={() => onOpenJobWorkspace(selectedJob.id)}
                          >
                            <Briefcase className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {lang === 'en'
                                ? 'View Full Job Card & Share QR'
                                : 'عرض البطاقة الكاملة ومشاركة الوظيفة'}
                            </span>
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            className="h-11 w-full"
                            variant={appliedJobIds.has(selectedJob.id) ? 'secondary' : 'default'}
                            onClick={() => setQuickApplyJob(selectedJob)}
                          >
                            <Send className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {appliedJobIds.has(selectedJob.id)
                                ? lang === 'en'
                                  ? 'Already Applied — View Status'
                                  : 'تم التقديم — عرض الحالة'
                                : lang === 'en'
                                  ? '2-Tap Quick Apply'
                                  : 'تقديم سريع بضغطتين'}
                            </span>
                          </Button>
                          <Button
                            variant="outline"
                            className="w-full"
                            onClick={() => onOpenJobWorkspace(selectedJob.id)}
                          >
                            <Briefcase className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {lang === 'en'
                                ? 'Open Full Job Workspace'
                                : 'فتح مساحة الوظائف الكاملة'}
                            </span>
                          </Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
                  );
                })()
              ) : (
                <Card>
                  <CardContent className="p-6 text-center text-sm text-muted-foreground">
                    {lang === 'en'
                      ? 'Select any job opening to inspect compensation, safety requirements, and application steps.'
                      : 'اختر أي وظيفة لعرض الراتب والمتطلبات وخطوات التقديم.'}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </section>

        {/* Custom Home Showcase Sections managed in Admin & CMS */}
        {(() => {
          const homeCmsPage = pages.find((p) => p.slug === 'home' && p.status === 'PUBLISHED');
          if (!homeCmsPage || homeCmsPage.blocks.length === 0) return null;
          return (
            <section id="home-cms-showcase" className="space-y-8 border-t border-border pt-12">
              <CmsBlocksRenderer
                lang={lang}
                blocks={homeCmsPage.blocks}
                pageId={homeCmsPage.id}
                pageTitle={homeCmsPage.titleEn}
                slug={homeCmsPage.slug}
                onNavigateTarget={() => onOpenJobWorkspace()}
                onPushToast={onPushToast}
              />
              {homeCmsPage.showSocialShare && (
                <SocialShareBar
                  lang={lang}
                  title={lang === 'ar' ? branding.siteNameAr : branding.siteNameEn}
                  slug="home"
                  summary={lang === 'ar' ? branding.sloganAr : branding.sloganEn}
                  onPushToast={onPushToast}
                />
              )}
            </section>
          );
        })()}
      </div>

      <ShareJobDialog
        lang={lang}
        job={sharingJob}
        onClose={() => setSharingJob(null)}
        onPushToast={onPushToast}
      />

      <QuickApplyDrawer
        lang={lang}
        job={quickApplyJob}
        alreadyApplied={quickApplyJob ? appliedJobIds.has(quickApplyJob.id) : false}
        onClose={() => setQuickApplyJob(null)}
        onApplicationSubmitted={(created) =>
          setAppliedJobIds((prev) => new Set([...prev, created.jobId]))
        }
        onJumpToAuth={onJumpToAuth}
        onOpenCareerHub={onOpenCareerHub}
        onPushToast={onPushToast}
      />
    </div>
  );
}
