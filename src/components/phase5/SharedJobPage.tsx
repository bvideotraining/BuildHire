import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Briefcase,
  Building2,
  Compass,
  Layers,
  Languages,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { getEgyptCityLabel } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getDropdownOptionLabel } from '../../lib/dropdownCatalog';
import { testConnection } from '../../lib/firebase';
import {
  fetchJobBySlugOrId,
  fetchMyApplications,
  fetchPublishedJobs,
  fetchSavedJobs,
  removeSavedJobBookmark,
  saveJobBookmark,
  type JobApplicationDoc,
  type JobDoc,
} from '../../lib/jobsFirestore';
import { formatPackageDisclosureLabel } from '../../lib/jobShareMedia';
import { getCachedJobTranslation, resolveLocalizedJob } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import {
  extractJobIdFromCampaign,
  getRelatedCategoryJobs,
  resolveDeepLinkedJob,
} from '../../lib/socialShare';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, Skeleton, type ToastItem } from '../ui/feedback-data';
import { Input } from '../ui/form-controls';
import { JobDetailAndApply } from './JobDetailAndApply';
import { QuickApplyDrawer } from './QuickApplyDrawer';
import { SocialShareStudio } from './SocialShareStudio';

interface SharedJobPageProps {
  jobParam: string;
  campaignJobId?: string | null;
  lang: Lang;
  darkMode: boolean;
  onToggleLang: () => void;
  onToggleDarkMode: () => void;
  onBackToApp: (targetPhase?: 'home' | 'phase4' | 'phase5' | 'career-hub') => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function SharedJobPage({
  jobParam,
  campaignJobId = null,
  lang,
  darkMode,
  onToggleLang,
  onToggleDarkMode,
  onBackToApp,
  onPushToast,
}: SharedJobPageProps) {
  const { user, userDoc, effectiveRole, isAdmin } = useAuth();
  const { branding, dropdowns } = useSiteConfig();

  const [jobs, setJobs] = useState<JobDoc[]>([]);
  const [activeJob, setActiveJob] = useState<JobDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarUrgentOnly, setSidebarUrgentOnly] = useState(false);

  const [myApplications, setMyApplications] = useState<JobApplicationDoc[]>([]);
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());
  const [quickApplyJob, setQuickApplyJob] = useState<JobDoc | null>(null);

  const canSeeCareerHub = Boolean(
    user && user.emailVerified && (isAdmin || effectiveRole === 'JOB_SEEKER' || effectiveRole === 'ADMIN')
  );

  const siteTitle =
    (lang === 'ar' ? branding.siteNameAr || branding.siteNameEn : branding.siteNameEn) || 'BuildHire';

  const loadSharedJobAndCatalog = useCallback(async () => {
    setLoading(true);
    try {
      await testConnection();
      const published = await fetchPublishedJobs();
      setJobs(published);

      const searchStr =
        typeof window !== 'undefined' ? window.location.search : `?job=${encodeURIComponent(jobParam)}`;
      const hashStr = typeof window !== 'undefined' ? window.location.hash : '';
      const pathStr = typeof window !== 'undefined' ? window.location.pathname : '';
      const effectiveCampaignId =
        campaignJobId || (typeof window !== 'undefined' ? extractJobIdFromCampaign(searchStr) : null);

      let resolved =
        published.find(
          (j) =>
            j.slug === jobParam ||
            j.id === jobParam ||
            (effectiveCampaignId && j.id === effectiveCampaignId)
        ) ?? resolveDeepLinkedJob(published, searchStr, hashStr, pathStr);

      if (!resolved) {
        resolved = await fetchJobBySlugOrId(jobParam, effectiveCampaignId);
        if (resolved && !published.some((p) => p.id === resolved!.id) && resolved.status === 'PUBLISHED') {
          setJobs((prev) => [resolved!, ...prev]);
        }
      }

      setActiveJob(resolved);
    } catch {
      setActiveJob(null);
    } finally {
      setLoading(false);
    }
  }, [jobParam, campaignJobId]);

  useEffect(() => {
    void loadSharedJobAndCatalog();
  }, [loadSharedJobAndCatalog]);

  const loadUserContext = useCallback(async () => {
    if (!user || !user.emailVerified || !userDoc) {
      setMyApplications([]);
      setSavedJobIds(new Set());
      return;
    }
    try {
      const [apps, saved] = await Promise.all([
        fetchMyApplications(user.uid),
        fetchSavedJobs(user.uid),
      ]);
      setMyApplications(apps);
      setSavedJobIds(new Set(saved.map((s) => s.jobId)));
    } catch {
      // Non-blocking
    }
  }, [user, userDoc]);

  useEffect(() => {
    void loadUserContext();
  }, [loadUserContext]);

  const appliedJobIds = useMemo(
    () => new Set(myApplications.map((a) => a.jobId)),
    [myApplications]
  );

  const publishedSidebarJobs = useMemo(
    () => jobs.filter((j) => j.status === 'PUBLISHED' && (!j.country || j.country === 'EG')),
    [jobs]
  );

  const filteredSidebarJobs = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return publishedSidebarJobs.filter((job) => {
      if (sidebarUrgentOnly && !job.isUrgent) return false;
      if (!q) return true;
      const catLabelEn = getDropdownOptionLabel(dropdowns.categories, job.categorySlug, 'en');
      const catLabelAr = getDropdownOptionLabel(dropdowns.categories, job.categorySlug, 'ar');
      const cityLabelEn = getDropdownOptionLabel(
        dropdowns.cities,
        job.siteLocation,
        'en',
        getEgyptCityLabel(job.siteLocation, 'en')
      );
      const cityLabelAr = getDropdownOptionLabel(
        dropdowns.cities,
        job.siteLocation,
        'ar',
        getEgyptCityLabel(job.siteLocation, 'ar')
      );
      const localizedItem = resolveLocalizedJob(
        job,
        lang,
        getCachedJobTranslation(job, lang),
        dropdowns.cities
      );
      const haystack = [
        job.title,
        job.titleAr ?? '',
        localizedItem.title,
        job.companyName,
        job.companyNameAr ?? '',
        localizedItem.companyName,
        job.siteLocation,
        cityLabelEn,
        cityLabelAr,
        catLabelEn,
        catLabelAr,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [publishedSidebarJobs, sidebarSearch, sidebarUrgentOnly, dropdowns.categories, dropdowns.cities, lang]);

  const relatedCategoryJobs = useMemo(
    () => getRelatedCategoryJobs(publishedSidebarJobs, activeJob, 6),
    [publishedSidebarJobs, activeJob]
  );

  const jobsToTranslate = useMemo(() => {
    const map = new Map<string, JobDoc>();
    if (activeJob) map.set(activeJob.id, activeJob);
    for (const rel of relatedCategoryJobs) map.set(rel.id, rel);
    for (const sb of filteredSidebarJobs.slice(0, 12)) map.set(sb.id, sb);
    return Array.from(map.values());
  }, [activeJob, relatedCategoryJobs, filteredSidebarJobs]);

  const { translationsByJobId } = useJobTranslations(jobsToTranslate, lang);

  const activeLocalized = useMemo(() => {
    if (!activeJob) return null;
    return resolveLocalizedJob(
      activeJob,
      lang,
      translationsByJobId[activeJob.id],
      dropdowns.cities
    );
  }, [activeJob, lang, translationsByJobId, dropdowns.cities]);

  useEffect(() => {
    if (!activeJob || !activeLocalized) return;
    const prevTitle = document.title;
    document.title = `${activeLocalized.title} — ${activeLocalized.companyName} | ${siteTitle}`;
    return () => {
      document.title = prevTitle;
    };
  }, [activeJob, activeLocalized, siteTitle]);

  const activeCategoryLabel = useMemo(() => {
    if (!activeJob) return '';
    return getDropdownOptionLabel(dropdowns.categories, activeJob.categorySlug, lang);
  }, [activeJob, dropdowns.categories, lang]);

  const handleSelectSidebarOrRelatedJob = (nextJob: JobDoc) => {
    setActiveJob(nextJob);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('job', nextJob.slug || nextJob.id);
      url.searchParams.set('utm_campaign', `job_${nextJob.id}`.slice(0, 80));
      if (url.pathname.match(/^\/jobs?\//i)) {
        url.pathname = '/';
      }
      if (url.hash.startsWith('#job-')) {
        url.hash = '';
      }
      window.history.replaceState({}, '', `${url.pathname}?${url.searchParams.toString()}`);
    } catch {
      // Safe fallback
    }
    if (typeof document !== 'undefined') {
      window.setTimeout(() => {
        document.getElementById('shared-job-main')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const handleToggleSaveJob = useCallback(
    async (job: JobDoc) => {
      if (!user || !user.emailVerified || !userDoc) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Sign in required' : 'يلزم تسجيل الدخول',
          message:
            lang === 'en'
              ? 'Sign in or register a verified account to save jobs to Career Hub.'
              : 'سجّل الدخول بحساب مؤكد لحفظ الوظائف في مركزك الوظيفي.',
        });
        return;
      }
      const alreadySaved = savedJobIds.has(job.id);
      const localizedJobTitle = resolveLocalizedJob(
        job,
        lang,
        translationsByJobId[job.id] ?? getCachedJobTranslation(job, lang),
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
            message: localizedJobTitle,
          });
        } else {
          await saveJobBookmark(user.uid, job);
          setSavedJobIds((prev) => new Set([...prev, job.id]));
          onPushToast({
            tone: 'success',
            title: lang === 'en' ? 'Saved to Career Hub' : 'تم الحفظ في مركزي الوظيفي',
            message: localizedJobTitle,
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
    [user, userDoc, savedJobIds, lang, onPushToast, translationsByJobId, dropdowns.cities]
  );

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      {/* Standalone Shared Job Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onBackToApp('home')}
              className="min-h-9 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              <span>{lang === 'en' ? `Back to ${siteTitle}` : `العودة إلى ${siteTitle}`}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onBackToApp('phase5')}
              className="min-h-9 whitespace-nowrap shrink-0"
            >
              <Briefcase className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{lang === 'en' ? 'All Jobs Marketplace' : 'سوق الوظائف الكامل'}</span>
            </Button>

            {activeJob && activeLocalized && (
              <span className="hidden max-w-xs truncate text-xs font-medium text-muted-foreground lg:inline">
                {activeLocalized.title} · {activeLocalized.companyName}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onToggleLang}
              className="whitespace-nowrap shrink-0"
            >
              <Languages className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onToggleDarkMode}
              aria-label={lang === 'en' ? 'Toggle color mode' : 'تبديل المظهر'}
              className="whitespace-nowrap shrink-0"
            >
              {darkMode ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              )}
            </Button>

            {!user || !user.emailVerified ? (
              <Button
                type="button"
                size="sm"
                onClick={() => onBackToApp('phase4')}
                className="whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Sign In / Register' : 'دخول / تسجيل'}</span>
              </Button>
            ) : canSeeCareerHub ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onBackToApp('career-hub')}
                className="whitespace-nowrap shrink-0"
              >
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Career Hub' : 'مركزي الوظيفي'}</span>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT SIDEBAR: Available Jobs + Sharing Section */}
          <aside
            aria-label={
              lang === 'en'
                ? 'Available jobs and social sharing'
                : 'الوظائف المتاحة وقسم المشاركة'
            }
            className="order-2 space-y-6 lg:order-1 lg:col-span-4"
          >
            {/* 1. Available Jobs Sidebar */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Available Jobs' : 'الوظائف المتاحة'}</span>
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">
                      {filteredSidebarJobs.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadSharedJobAndCatalog()}
                      disabled={loading}
                      aria-label={lang === 'en' ? 'Refresh available jobs' : 'تحديث الوظائف'}
                      className="rounded-md border border-border p-1 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
                <CardDescription>
                  {lang === 'en'
                    ? 'Switch directly between live open roles across Egypt.'
                    : 'تبديل فوري بين الوظائف المفتوحة في مصر.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      inputSize="sm"
                      value={sidebarSearch}
                      onChange={(e) => setSidebarSearch(e.target.value)}
                      placeholder={lang === 'en' ? 'Search jobs or city...' : 'ابحث بالوظيفة أو المدينة...'}
                      className="ps-8"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSidebarUrgentOnly((v) => !v)}
                    className={`inline-flex h-8 shrink-0 items-center rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      sidebarUrgentOnly
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {lang === 'en' ? 'Urgent' : 'عاجل'}
                  </button>
                </div>

                {loading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((n) => (
                      <Skeleton key={n} className="h-20 w-full rounded-xl" />
                    ))}
                  </div>
                ) : filteredSidebarJobs.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                    {lang === 'en'
                      ? 'No available jobs match this quick filter.'
                      : 'لا توجد وظائف مطابقة لهذا البحث.'}
                  </p>
                ) : (
                  <div className="max-h-[420px] space-y-2 overflow-y-auto pe-1">
                    {filteredSidebarJobs.map((item) => {
                      const selected = activeJob?.id === item.id;
                      const itemLocalized = resolveLocalizedJob(
                        item,
                        lang,
                        translationsByJobId[item.id],
                        dropdowns.cities
                      );
                      const itemCat = getDropdownOptionLabel(
                        dropdowns.categories,
                        item.categorySlug,
                        lang
                      );
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSidebarOrRelatedJob(item)}
                          className={`w-full rounded-xl border p-3.5 text-start transition-colors ${
                            selected
                              ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                              : 'border-border bg-card hover:border-primary/40 hover:bg-secondary/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-display text-sm font-semibold leading-snug text-foreground">
                              {itemLocalized.title}
                            </p>
                            {item.isUrgent && (
                              <StatusMarker tone="urgent">
                                {lang === 'en' ? 'Urgent' : 'عاجل'}
                              </StatusMarker>
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {itemLocalized.companyName}
                            </span>
                            {' · '}
                            {itemLocalized.cityLabel}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="truncate text-muted-foreground">{itemCat}</span>
                            <span
                              className={
                                item.includeMonthlyPackage === false
                                  ? 'font-medium text-muted-foreground'
                                  : 'font-mono font-semibold tabular-nums text-foreground'
                              }
                            >
                              {formatPackageDisclosureLabel(item, lang, 'compact')}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 2. Sharing Section in Left Sidebar */}
            {activeJob && (
              <Card id="shared-job-sidebar-share">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Share2 className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Share This Job' : 'مشاركة هذه الوظيفة'}</span>
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Copy link, share across social channels, or download the QR / custom share card.'
                      : 'انسخ الرابط أو شاركه عبر التواصل الاجتماعي أو حمّل بطاقة المشاركة.'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <SocialShareStudio
                    lang={lang}
                    job={activeJob}
                    embedded
                    onPushToast={onPushToast}
                    onJobUpdated={(updated) => {
                      setActiveJob(updated);
                      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
                    }}
                  />
                </CardContent>
              </Card>
            )}
          </aside>

          {/* RIGHT MAIN COLUMN: Shared Job View + Same Category Jobs Below */}
          <div id="shared-job-main" className="order-1 space-y-8 lg:order-2 lg:col-span-8">
            {loading ? (
              <div className="space-y-4">
                <Card>
                  <CardContent className="space-y-4 p-6">
                    <Skeleton className="h-7 w-72" />
                    <Skeleton className="h-4 w-52" />
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                    </div>
                    <Skeleton className="h-44 w-full" />
                  </CardContent>
                </Card>
              </div>
            ) : !activeJob ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <EmptyState
                    icon={<Compass className="h-6 w-6 text-primary" aria-hidden="true" />}
                    title={
                      lang === 'en'
                        ? 'This Job Opening Is Currently Unavailable'
                        : 'هذا الإعلان الوظيفي غير متاح حالياً'
                    }
                    description={
                      lang === 'en'
                        ? `The shared role "${jobParam}" may have been paused, filled, or removed by the employer. Choose any active opening from Available Jobs in the sidebar.`
                        : `قد يكون الإعلان "${jobParam}" قد تم إغلاقه أو إيقافه مؤقتاً. يمكنك اختيار أي وظيفة متاحة من الشريط الجانبي.`
                    }
                    action={
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        {publishedSidebarJobs[0] && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleSelectSidebarOrRelatedJob(publishedSidebarJobs[0])}
                          >
                            <span>
                              {lang === 'en'
                                ? 'View Latest Open Role'
                                : 'عرض أحدث وظيفة متاحة'}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onBackToApp('phase5')}
                        >
                          {lang === 'en' ? 'Open Full Jobs Feed' : 'فتح سوق الوظائف'}
                        </Button>
                      </div>
                    }
                  />
                </CardContent>
              </Card>
            ) : (
              <>
                {activeJob.status !== 'PUBLISHED' && (
                  <div className="rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                    {lang === 'en'
                      ? `Previewing "${activeLocalized?.title ?? activeJob.title}" (${activeJob.status}). Only published jobs appear in public feeds.`
                      : `معاينة الوظيفة "${activeLocalized?.title ?? activeJob.title}" (${activeJob.status}). الوظائف المنشورة فقط تظهر للزوار.`}
                  </div>
                )}

                <JobDetailAndApply
                  lang={lang}
                  job={activeJob}
                  alreadyApplied={appliedJobIds.has(activeJob.id)}
                  isSaved={savedJobIds.has(activeJob.id)}
                  myApplications={myApplications}
                  hideSocialShareStudio
                  showSharedPageLink={false}
                  onApplicationSubmitted={(created) =>
                    setMyApplications((prev) =>
                      prev.some((a) => a.id === created.id) ? prev : [created, ...prev]
                    )
                  }
                  onToggleSave={(job) => void handleToggleSaveJob(job)}
                  onOpenCareerHub={canSeeCareerHub ? () => onBackToApp('career-hub') : undefined}
                  onJumpToAuth={() => onBackToApp('phase4')}
                  onPushToast={onPushToast}
                />

                {/* Same Job Category Section Beneath Shared Job View */}
                <section id="same-category-jobs" className="space-y-4 border-t border-border pt-6">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="space-y-1">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {lang === 'en' ? 'Same Job Category' : 'نفس التخصص الوظيفي'}
                        </span>
                      </p>
                      <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
                        {lang === 'en'
                          ? `More ${activeCategoryLabel} Jobs You Might Be Interested In`
                          : `وظائف أخرى في تخصص ${activeCategoryLabel} قد تهمك`}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {lang === 'en'
                          ? 'Open roles in the exact same track, prioritized by location and urgency.'
                          : 'فرص متاحة في نفس المسار المهني مرتبة حسب الموقع والأولوية.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onBackToApp('phase5')}
                    >
                      <span>{lang === 'en' ? 'Explore All Tracks' : 'استعراض كافة التخصصات'}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                    </Button>
                  </div>

                  {relatedCategoryJobs.length === 0 ? (
                    <Card className="border-dashed">
                      <CardContent className="p-6 text-center text-xs text-muted-foreground">
                        {lang === 'en'
                          ? `No other open positions in ${activeCategoryLabel} right now. Browse Available Jobs in the left sidebar for more active roles.`
                          : `لا توجد وظائف أخرى في تخصص ${activeCategoryLabel} حالياً. تصفح الوظائف المتاحة في الشريط الجانبي.`}
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {relatedCategoryJobs.map((rel) => {
                        const relLocalized = resolveLocalizedJob(
                          rel,
                          lang,
                          translationsByJobId[rel.id],
                          dropdowns.cities
                        );
                        const relApplied = appliedJobIds.has(rel.id);
                        const relSaved = savedJobIds.has(rel.id);
                        return (
                          <Card
                            key={rel.id}
                            className="flex flex-col justify-between transition-colors hover:border-primary/50"
                          >
                            <CardHeader className="space-y-2 pb-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <StatusMarker tone="featured">{activeCategoryLabel}</StatusMarker>
                                  {rel.isUrgent && (
                                    <StatusMarker tone="urgent">
                                      {lang === 'en' ? 'Urgent' : 'عاجل'}
                                    </StatusMarker>
                                  )}
                                  {relApplied && (
                                    <StatusMarker tone="verified">
                                      {lang === 'en' ? 'Applied' : 'تم التقديم'}
                                    </StatusMarker>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => void handleToggleSaveJob(rel)}
                                  aria-label={
                                    relSaved
                                      ? lang === 'en'
                                        ? 'Remove saved job'
                                        : 'إزالة من المحفوظات'
                                      : lang === 'en'
                                        ? 'Save job'
                                        : 'حفظ الوظيفة'
                                  }
                                  className={`rounded-md border p-1.5 transition-colors ${
                                    relSaved
                                      ? 'border-primary/40 bg-primary/10 text-primary'
                                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                                  }`}
                                >
                                  <Bookmark
                                    className={`h-3.5 w-3.5 ${relSaved ? 'fill-primary' : ''}`}
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>

                              <div>
                                <CardTitle className="text-base leading-snug">
                                  {relLocalized.title}
                                </CardTitle>
                                <CardDescription className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                    {relLocalized.companyName}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                    {relLocalized.cityLabel}
                                  </span>
                                </CardDescription>
                              </div>
                            </CardHeader>

                            <CardContent className="space-y-3 pt-0 text-xs">
                              <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                                <span>
                                  {getDropdownOptionLabel(
                                    dropdowns.employmentTypes,
                                    rel.employmentType,
                                    lang
                                  )}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {getDropdownOptionLabel(
                                    dropdowns.experienceLevels,
                                    rel.experienceLevel,
                                    lang
                                  )}
                                </span>
                                {rel.accommodationProvided && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{lang === 'en' ? 'Accommodation' : 'سكن متاح'}</span>
                                  </>
                                )}
                                {rel.transportProvided && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{lang === 'en' ? 'Transport' : 'مواصلات'}</span>
                                  </>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                                <span
                                  className={
                                    rel.includeMonthlyPackage === false
                                      ? 'font-medium text-muted-foreground'
                                      : 'font-mono font-semibold tabular-nums text-foreground'
                                  }
                                >
                                  {formatPackageDisclosureLabel(rel, lang, 'full')}
                                </span>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleSelectSidebarOrRelatedJob(rel)}
                                  >
                                    <span>{lang === 'en' ? 'View Job' : 'عرض الوظيفة'}</span>
                                    <ArrowRight
                                      className="h-3.5 w-3.5 rtl:rotate-180"
                                      aria-hidden="true"
                                    />
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={relApplied ? 'secondary' : 'default'}
                                    onClick={() => setQuickApplyJob(rel)}
                                  >
                                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>
                                      {relApplied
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
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </main>

      <QuickApplyDrawer
        lang={lang}
        job={quickApplyJob}
        alreadyApplied={quickApplyJob ? appliedJobIds.has(quickApplyJob.id) : false}
        onClose={() => setQuickApplyJob(null)}
        onApplicationSubmitted={(created) =>
          setMyApplications((prev) =>
            prev.some((a) => a.id === created.id) ? prev : [created, ...prev]
          )
        }
        onJumpToAuth={() => onBackToApp('phase4')}
        onOpenCareerHub={canSeeCareerHub ? () => onBackToApp('career-hub') : undefined}
        onPushToast={onPushToast}
      />
    </div>
  );
}
