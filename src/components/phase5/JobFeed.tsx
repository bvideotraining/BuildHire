import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Bookmark,
  BookmarkPlus,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  MapPin,
  RefreshCw,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { getEgyptCityLabel, matchesEgyptCity } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import {
  createSavedSearch,
  deleteSavedSearch,
  fetchSavedSearches,
  toggleSavedSearchAlert,
  type JobDoc,
  type SavedSearchDoc,
} from '../../lib/jobsFirestore';
import {
  DEFAULT_SALARY_CEILING,
  formatSalaryFilterSummary,
  matchesSalaryRange,
} from '../../lib/salaryFilter';
import { formatPackageDisclosureLabel } from '../../lib/jobShareMedia';
import { getCachedJobTranslation, resolveLocalizedJob } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Checkbox, Input, Label, Select } from '../ui/form-controls';
import { EmptyState, Skeleton, type ToastItem } from '../ui/feedback-data';

interface JobFeedProps {
  lang: Lang;
  jobs: JobDoc[];
  loading: boolean;
  error: string | null;
  selectedJobId: string | null;
  appliedJobIds: Set<string>;
  savedJobIds?: Set<string>;
  salaryMinFilter?: number;
  salaryMaxFilter?: number | null;
  salaryCeiling?: number;
  onResetSalaryFilter?: () => void;
  onSelectJob: (job: JobDoc) => void;
  onQuickApplyJob?: (job: JobDoc) => void;
  onToggleSaveJob?: (job: JobDoc) => void;
  onShareJob?: (job: JobDoc) => void;
  onOpenCareerHub?: () => void;
  onRefresh: () => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

type SortOption = 'urgent' | 'salary_desc' | 'title_asc';

export function JobFeed({
  lang,
  jobs,
  loading,
  error,
  selectedJobId,
  appliedJobIds,
  savedJobIds,
  salaryMinFilter = 0,
  salaryMaxFilter = null,
  salaryCeiling = DEFAULT_SALARY_CEILING,
  onResetSalaryFilter,
  onSelectJob,
  onQuickApplyJob,
  onToggleSaveJob,
  onShareJob,
  onOpenCareerHub,
  onRefresh,
  onPushToast,
}: JobFeedProps) {
  const { user, userDoc } = useAuth();
  const { dropdowns } = useSiteConfig();

  const visibleCategories = useMemo(
    () => getVisibleDropdownOptions(dropdowns.categories),
    [dropdowns.categories]
  );
  const visibleCities = useMemo(
    () => getVisibleDropdownOptions(dropdowns.cities),
    [dropdowns.cities]
  );
  const visibleEmploymentTypes = useMemo(
    () => getVisibleDropdownOptions(dropdowns.employmentTypes),
    [dropdowns.employmentTypes]
  );
  const visibleExperienceLevels = useMemo(
    () => getVisibleDropdownOptions(dropdowns.experienceLevels),
    [dropdowns.experienceLevels]
  );
  const visibleCertifications = useMemo(
    () => getVisibleDropdownOptions(dropdowns.certifications),
    [dropdowns.certifications]
  );

  // Filter state
  const [keyword, setKeyword] = useState('');
  const [categorySlug, setCategorySlug] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [employmentType, setEmploymentType] = useState('ALL');
  const [experienceLevel, setExperienceLevel] = useState('ALL');
  const [certFilter, setCertFilter] = useState('ALL');
  const [accommodationOnly, setAccommodationOnly] = useState(false);
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('urgent');

  // Pagination state
  const [pageSize, setPageSize] = useState<number>(6);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Saved searches state
  const [savedSearches, setSavedSearches] = useState<SavedSearchDoc[]>([]);
  const [saveName, setSaveName] = useState('');
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [savingSearch, setSavingSearch] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeFilterCount =
    (categorySlug !== 'ALL' ? 1 : 0) +
    (cityFilter !== 'ALL' ? 1 : 0) +
    (employmentType !== 'ALL' ? 1 : 0) +
    (experienceLevel !== 'ALL' ? 1 : 0) +
    (certFilter !== 'ALL' ? 1 : 0) +
    (accommodationOnly ? 1 : 0) +
    (urgentOnly ? 1 : 0) +
    (salaryMinFilter > 0 || (salaryMaxFilter !== null && salaryMaxFilter < salaryCeiling) ? 1 : 0);

  const categoryNameBySlug = useMemo(() => {
    const map = new Map<string, { en: string; ar: string }>();
    for (const c of dropdowns.categories) {
      map.set(c.value, { en: c.labelEn, ar: c.labelAr });
    }
    return map;
  }, [dropdowns.categories]);

  const loadSavedSearches = useCallback(async () => {
    if (!user || !user.emailVerified || !userDoc) {
      setSavedSearches([]);
      return;
    }
    try {
      const list = await fetchSavedSearches(user.uid);
      setSavedSearches(list);
    } catch {
      // Non-blocking if user hasn't created saved searches
    }
  }, [user, userDoc]);

  useEffect(() => {
    void loadSavedSearches();
  }, [loadSavedSearches]);

  const filteredJobs = useMemo(() => {
    const q = keyword.trim().toLowerCase();

    const result = jobs.filter((job) => {
      if (job.status !== 'PUBLISHED') return false;
      if (job.country && job.country !== 'EG') return false;
      if (categorySlug !== 'ALL' && job.categorySlug !== categorySlug) return false;
      if (!matchesEgyptCity(job.siteLocation, cityFilter)) return false;
      if (employmentType !== 'ALL' && job.employmentType !== employmentType) return false;
      if (experienceLevel !== 'ALL' && job.experienceLevel !== experienceLevel) return false;
      if (accommodationOnly && !job.accommodationProvided) return false;
      if (urgentOnly && !job.isUrgent) return false;
      if (!matchesSalaryRange(job, salaryMinFilter, salaryMaxFilter, salaryCeiling)) return false;
      if (certFilter !== 'ALL' && !(job.requiredCerts ?? []).some((rc) => rc.toLowerCase() === certFilter.toLowerCase())) {
        return false;
      }

      if (q) {
        const catLabel = categoryNameBySlug.get(job.categorySlug);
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
        const localizedAr = resolveLocalizedJob(
          job,
          'ar',
          getCachedJobTranslation(job, 'ar'),
          dropdowns.cities
        );
        const haystack = [
          job.title,
          localizedAr.title,
          job.companyName,
          localizedAr.companyName,
          job.siteLocation,
          cityEn,
          cityAr,
          'Egypt',
          'مصر',
          catLabel?.en ?? '',
          catLabel?.ar ?? '',
          ...(job.requiredCerts ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return [...result].sort((a, b) => {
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
    jobs,
    keyword,
    categorySlug,
    cityFilter,
    employmentType,
    experienceLevel,
    certFilter,
    salaryMinFilter,
    salaryMaxFilter,
    salaryCeiling,
    accommodationOnly,
    urgentOnly,
    sortBy,
    categoryNameBySlug,
    dropdowns.cities,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    keyword,
    categorySlug,
    cityFilter,
    employmentType,
    experienceLevel,
    certFilter,
    salaryMinFilter,
    salaryMaxFilter,
    salaryCeiling,
    accommodationOnly,
    urgentOnly,
    pageSize,
  ]);

  const paginatedJobs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredJobs.slice(start, start + pageSize);
  }, [filteredJobs, safePage, pageSize]);

  const { translationsByJobId } = useJobTranslations(paginatedJobs, lang);

  const resetFilters = () => {
    setKeyword('');
    setCategorySlug('ALL');
    setCityFilter('ALL');
    setEmploymentType('ALL');
    setExperienceLevel('ALL');
    setCertFilter('ALL');
    onResetSalaryFilter?.();
    setAccommodationOnly(false);
    setUrgentOnly(false);
    setSortBy('urgent');
  };

  const handleSaveCurrentSearch = async () => {
    if (!user || !user.emailVerified) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Sign in required' : 'يلزم تسجيل الدخول',
        message:
          lang === 'en'
            ? 'Verify your account in Account & Onboarding to save searches and email alerts.'
            : 'قم بتأكيد حسابك لحفظ عمليات البحث والتنبيهات.',
      });
      return;
    }

    const label =
      saveName.trim() ||
      [
        categorySlug !== 'ALL' ? categoryNameBySlug.get(categorySlug)?.en : 'All Trades',
        cityFilter !== 'ALL' ? cityFilter : 'All Egypt Cities',
      ].join(' · ');

    const effectiveKeyword = keyword.trim() || (cityFilter !== 'ALL' ? cityFilter : '');

    setSavingSearch(true);
    try {
      const created = await createSavedSearch(user.uid, {
        name: label,
        keyword: effectiveKeyword,
        categorySlug,
        country: 'EG',
        employmentType,
        experienceLevel,
        accommodationOnly,
        emailAlerts,
      });
      setSavedSearches((prev) => [created, ...prev]);
      setSaveName('');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Search saved' : 'تم حفظ البحث',
        message: created.name,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not save search' : 'تعذر حفظ البحث',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingSearch(false);
    }
  };

  const applySavedSearch = (saved: SavedSearchDoc) => {
    const matchedCity = dropdowns.cities.find(
      (c) => c.value.toLowerCase() === (saved.keyword || '').trim().toLowerCase()
    );
    if (matchedCity) {
      setCityFilter(matchedCity.value);
      setKeyword('');
    } else {
      setCityFilter('ALL');
      setKeyword(saved.keyword || '');
    }
    setCategorySlug(saved.categorySlug || 'ALL');
    setEmploymentType(saved.employmentType || 'ALL');
    setExperienceLevel(saved.experienceLevel || 'ALL');
    setAccommodationOnly(Boolean(saved.accommodationOnly));
    onPushToast({
      tone: 'info',
      title: lang === 'en' ? 'Filter preset applied' : 'تم تطبيق البحث المحفوظ',
      message: saved.name,
    });
  };

  const startIdx = filteredJobs.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, filteredJobs.length);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>
                {lang === 'en'
                  ? 'Construction & Site-Office Job Feed'
                  : 'سوق وظائف الإنشاءات والإدارة الهندسية'}
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Filter Egypt openings by trade, site-office track, city, salary (L.E.), certifications, and camp accommodation.'
                  : 'تصفية وظائف مصر حسب التخصص، المدينة، الراتب (L.E.)، الشهادات، وتوفر السكن.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenCareerHub && (
                <Button size="sm" variant="secondary" onClick={onOpenCareerHub}>
                  <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Open Career Hub' : 'مركزي الوظيفي'}</span>
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={onRefresh} disabled={loading}>
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{lang === 'en' ? 'Sync Live Jobs' : 'تحديث الوظائف'}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3.5">
          {/* Always-visible Search + Mobile Filters Toggle + 1-Tap Quick Chips */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="jf-keyword">
                {lang === 'en' ? 'Keyword, Trade or Location' : 'كلمة البحث أو المدينة'}
              </Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="jf-keyword"
                  className="min-h-11 ps-9 md:min-h-0"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'e.g. Civil Engineer, HR, Accountant, Crane, New Cairo...'
                      : 'مثال: مهندس مدني، موارد بشرية، محاسب، القاهرة الجديدة...'
                  }
                />
              </div>
            </div>
            <Button
              type="button"
              variant={mobileFiltersOpen || activeFilterCount > 0 ? 'secondary' : 'outline'}
              className="min-h-11 shrink-0 whitespace-nowrap md:hidden"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>
                {lang === 'en' ? 'Filters' : 'الفلاتر'}
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </Button>
          </div>

          {/* 1-Tap Quick Filter Strip (Thumb-friendly across mobile & desktop) */}
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setUrgentOnly((v) => !v)}
              className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                urgentOnly
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:border-primary/40'
              }`}
            >
              {lang === 'en' ? 'Urgent Only' : 'عاجل فقط'}
            </button>
            {visibleCities.slice(0, 4).map((city) => {
              const active = cityFilter === city.value;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => setCityFilter(active ? 'ALL' : city.value)}
                  className={`inline-flex min-h-9 items-center whitespace-nowrap shrink-0 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                  }`}
                >
                  {lang === 'ar' ? city.labelAr : city.labelEn}
                </button>
              );
            })}
            {visibleCategories.slice(0, 3).map((cat) => {
              const active = categorySlug === cat.value;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategorySlug(active ? 'ALL' : cat.value)}
                  className={`inline-flex min-h-9 items-center whitespace-nowrap shrink-0 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                  }`}
                >
                  {lang === 'ar' ? cat.labelAr : cat.labelEn}
                </button>
              );
            })}
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-9 items-center whitespace-nowrap shrink-0 rounded-md px-2 text-xs font-medium text-primary hover:underline"
              >
                {lang === 'en' ? 'Clear all' : 'مسح الكل'}
              </button>
            )}
          </div>

          {/* Detailed Filters (Always expanded on desktop md+, collapsible on mobile) */}
          <div className={`${mobileFiltersOpen ? 'block' : 'hidden'} space-y-4 md:block`}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="jf-category">
                  {lang === 'en' ? 'Trade / Track' : 'التخصص'}
                </Label>
                <Select
                  id="jf-category"
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                >
                  <option value="ALL">
                    {lang === 'en' ? 'All Trades & Site-Office Roles' : 'جميع التخصصات'}
                  </option>
                  {visibleCategories.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {lang === 'en' ? cat.labelEn : cat.labelAr}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jf-city">{lang === 'en' ? 'City (Egypt)' : 'المدينة (مصر)'}</Label>
                <Select id="jf-city" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
                  <option value="ALL">{lang === 'en' ? 'All Cities (Egypt)' : 'جميع مدن مصر'}</option>
                  {visibleCities.map((city) => (
                    <option key={city.value} value={city.value}>
                      {lang === 'ar' ? city.labelAr : city.labelEn}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="jf-type">{lang === 'en' ? 'Employment' : 'نوع التعاقد'}</Label>
              <Select
                id="jf-type"
                inputSize="sm"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
              >
                <option value="ALL">{lang === 'en' ? 'Any Type' : 'الكل'}</option>
                {visibleEmploymentTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {lang === 'ar' ? type.labelAr : type.labelEn}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="jf-exp">{lang === 'en' ? 'Experience' : 'الخبرة'}</Label>
              <Select
                id="jf-exp"
                inputSize="sm"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
              >
                <option value="ALL">{lang === 'en' ? 'Any Level' : 'الكل'}</option>
                {visibleExperienceLevels.map((lvl) => (
                  <option key={lvl.value} value={lvl.value}>
                    {lang === 'ar' ? lvl.labelAr : lvl.labelEn}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="jf-cert">{lang === 'en' ? 'Certification' : 'الشهادة'}</Label>
              <Select
                id="jf-cert"
                inputSize="sm"
                value={certFilter}
                onChange={(e) => setCertFilter(e.target.value)}
              >
                <option value="ALL">{lang === 'en' ? 'Any Credential' : 'الكل'}</option>
                {visibleCertifications.map((c) => (
                  <option key={c.value} value={c.value}>
                    {lang === 'ar' ? c.labelAr || c.labelEn : c.labelEn}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="jf-sort">{lang === 'en' ? 'Sort Order' : 'الترتيب'}</Label>
              <Select
                id="jf-sort"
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
                id="jf-acc"
                checked={accommodationOnly}
                onChange={setAccommodationOnly}
                label={lang === 'en' ? 'Accommodation provided' : 'يشمل السكن'}
              />
              <Checkbox
                id="jf-urgent"
                checked={urgentOnly}
                onChange={setUrgentOnly}
                label={lang === 'en' ? 'Urgent mobilization only' : 'توظيف عاجل فقط'}
              />
              {(salaryMinFilter > 0 ||
                (salaryMaxFilter !== null && salaryMaxFilter < salaryCeiling)) && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-foreground">
                  {formatSalaryFilterSummary(salaryMinFilter, salaryMaxFilter, salaryCeiling, lang)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                {lang === 'en' ? 'Reset Filters' : 'إعادة ضبط'}
              </Button>
            </div>
          </div>

          {/* Saved Searches Strip */}
          <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  inputSize="sm"
                  className="w-52"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder={lang === 'en' ? 'Preset name (optional)' : 'اسم التنبيه'}
                />
                <Checkbox
                  id="jf-alert-toggle"
                  checked={emailAlerts}
                  onChange={setEmailAlerts}
                  label={lang === 'en' ? 'Email alerts' : 'تنبيهات البريد'}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={savingSearch}
                  onClick={() => void handleSaveCurrentSearch()}
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Save Search' : 'حفظ البحث'}</span>
                </Button>
              </div>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {savedSearches.length} {lang === 'en' ? 'saved presets' : 'بحوث محفوظة'}
              </span>
            </div>

            {savedSearches.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-2.5">
                {savedSearches.map((saved) => (
                  <div
                    key={saved.id}
                    className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => applySavedSearch(saved)}
                      className="font-medium text-foreground hover:text-primary"
                    >
                      {saved.name}
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'en' ? 'Toggle email alerts' : 'تبديل التنبيه'}
                      onClick={async () => {
                        const next = !saved.emailAlerts;
                        await toggleSavedSearchAlert(saved.id, next);
                        setSavedSearches((prev) =>
                          prev.map((s) => (s.id === saved.id ? { ...s, emailAlerts: next } : s))
                        );
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      {saved.emailAlerts ? (
                        <Bell className="h-3 w-3 text-primary" aria-hidden="true" />
                      ) : (
                        <BellOff className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'en' ? 'Delete saved search' : 'حذف البحث'}
                      onClick={async () => {
                        await deleteSavedSearch(saved.id);
                        setSavedSearches((prev) => prev.filter((s) => s.id !== saved.id));
                      }}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          </div>
        </CardContent>
      </Card>

      {/* Results Header & Page Size */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <p className="text-xs font-medium text-muted-foreground">
          {lang === 'en' ? (
            <>
              Showing <span className="font-mono tabular-nums text-foreground">{startIdx}–{endIdx}</span> of{' '}
              <span className="font-mono tabular-nums text-foreground">{filteredJobs.length}</span> open roles
            </>
          ) : (
            <>
              عرض <span className="font-mono tabular-nums text-foreground">{startIdx}–{endIdx}</span> من{' '}
              <span className="font-mono tabular-nums text-foreground">{filteredJobs.length}</span> وظيفة متاحة
            </>
          )}
        </p>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {lang === 'en' ? 'Per page' : 'لكل صفحة'}
          </span>
          <Select
            inputSize="sm"
            className="w-20"
            value={String(pageSize)}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            <option value="6">6</option>
            <option value="10">10</option>
            <option value="20">20</option>
          </Select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Job Cards List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <Card key={n}>
              <CardContent className="space-y-3 p-5">
                <Skeleton className="h-5 w-64" />
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : paginatedJobs.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" aria-hidden="true" />}
          title={lang === 'en' ? 'No matching roles found' : 'لا توجد وظائف مطابقة'}
          description={
            lang === 'en'
              ? 'Try clearing a certification or salary threshold filter to broaden your search.'
              : 'جرّب إزالة بعض الفلاتر لعرض المزيد من الوظائف.'
          }
          action={
            <Button size="sm" variant="outline" onClick={resetFilters}>
              {lang === 'en' ? 'Reset All Filters' : 'إعادة ضبط الفلاتر'}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {paginatedJobs.map((job) => {
            const isSelected = job.id === selectedJobId;
            const hasApplied = appliedJobIds.has(job.id);
            const isSaved = Boolean(savedJobIds?.has(job.id));
            const catLabel = categoryNameBySlug.get(job.categorySlug);
            const localized = resolveLocalizedJob(
              job,
              lang,
              translationsByJobId[job.id],
              dropdowns.cities
            );

            return (
              <div
                key={job.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectJob(job)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectJob(job);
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
                      {job.source === 'firestore' && (
                        <StatusMarker tone="featured">
                          {lang === 'en' ? 'Live' : 'مباشر'}
                        </StatusMarker>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{localized.companyName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        {localized.location}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{catLabel ? catLabel[lang] : job.categorySlug}</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="text-end">
                      {job.includeMonthlyPackage === false ? (
                        <p className="text-xs font-medium text-muted-foreground">
                          {formatPackageDisclosureLabel(job, lang, 'compact')}
                        </p>
                      ) : (
                        <>
                          <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                            {job.salaryMin.toLocaleString()} – {job.salaryMax.toLocaleString()}{' '}
                            {job.salaryCurrency}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {lang === 'en' ? 'per month' : 'شهرياً'}
                          </p>
                        </>
                      )}
                    </div>
                    {onShareJob && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShareJob(job);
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
                    )}
                    {onToggleSaveJob && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSaveJob(job);
                        }}
                        aria-label={
                          isSaved
                            ? lang === 'en'
                              ? 'Remove saved job'
                              : 'إزالة من المحفوظات'
                            : lang === 'en'
                              ? 'Save job'
                              : 'حفظ الوظيفة'
                        }
                        className={`rounded-md border p-1.5 transition-colors ${
                          isSaved
                            ? 'border-primary/40 bg-primary/10 text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 ${isSaved ? 'fill-primary' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>
                      {getDropdownOptionLabel(
                        dropdowns.employmentTypes,
                        job.employmentType,
                        lang
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {getDropdownOptionLabel(
                        dropdowns.experienceLevels,
                        job.experienceLevel,
                        lang
                      )}
                    </span>
                    {job.accommodationProvided && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'en' ? 'Accommodation' : 'سكن متاح'}</span>
                      </>
                    )}
                    {job.transportProvided && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'en' ? 'Transport' : 'مواصلات'}</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {job.requiredCerts && job.requiredCerts.length > 0 && (
                      <span className="font-mono text-[11px] text-foreground">
                        {job.requiredCerts.map((c) => c.toUpperCase()).join(' · ')}
                      </span>
                    )}
                    {onQuickApplyJob && (
                      <Button
                        size="sm"
                        variant={hasApplied ? 'secondary' : 'default'}
                        className="min-h-9 whitespace-nowrap shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickApplyJob(job);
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
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Bar */}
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

          <div className="flex items-center gap-1">
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`h-8 min-w-8 rounded-md px-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                  page === safePage
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                {page}
              </button>
            ))}
          </div>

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
    </div>
  );
}
