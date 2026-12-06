import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ClipboardCheck } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getVisibleDropdownOptions } from '../../lib/dropdownCatalog';
import {
  fetchInterviewMonitors,
  fetchPublicInterviewSalarySummaries,
  type InterviewMonitorDoc,
  type InterviewSalarySummaryDoc,
} from '../../lib/interviewMonitorFirestore';
import type { JobDoc } from '../../lib/jobsFirestore';
import {
  computeInterviewSalaryTrendsFromBuckets,
  computeInterviewSalaryTrendsFromMonitors,
  type InterviewCategorySalaryTrend,
  type InterviewSalaryStageGroup,
} from '../../lib/salaryFilter';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { EmptyState, Skeleton } from '../ui/feedback-data';

interface CategorySalaryTrendsChartProps {
  lang: Lang;
  jobs: JobDoc[];
  monitors?: InterviewMonitorDoc[];
  loading?: boolean;
  embedded?: boolean;
  onOpenInterviewMonitor?: () => void;
}

type ChartDisplayMode = 'range' | 'midpoint';
type TrendScopeMode = 'my_log' | 'all_logs';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: InterviewCategorySalaryTrend }>;
  lang: Lang;
}

const STAGE_FILTER_OPTIONS: Array<{
  id: 'ALL' | InterviewSalaryStageGroup;
  en: string;
  ar: string;
}> = [
  { id: 'ALL', en: 'All Stages', ar: 'كل المراحل' },
  { id: 'ACTIVE', en: 'In Interviews', ar: 'قيد المقابلات' },
  { id: 'OFFER_HIRED', en: 'Offers & Hired', ar: 'العروض والتعيينات' },
  { id: 'CLOSED', en: 'On Hold / Rejected', ar: 'مؤجل / مرفوض' },
];

function SalaryTrendTooltip({ active, payload, lang }: CustomTooltipProps) {
  const item = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!item) return null;

  return (
    <div className="min-w-[240px] rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-50 shadow-md">
      <p className="font-semibold text-white">
        {lang === 'ar' ? item.nameAr : item.nameEn}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-300">
        {lang === 'en'
          ? `${item.candidateCount} tracked ${item.candidateCount === 1 ? 'candidate' : 'candidates'} (Interview Monitor)`
          : `${item.candidateCount} مرشح في سجل المقابلات`}
      </p>
      <div className="mt-2 space-y-1 border-t border-slate-700/80 pt-2 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">
            {lang === 'en' ? 'Avg Current:' : 'متوسط الحالي:'}
          </span>
          <span className="font-semibold text-sky-300">
            {item.avgCurrentSalary > 0
              ? `${item.avgCurrentSalary.toLocaleString()} ${item.currency}`
              : lang === 'en'
                ? 'Not recorded'
                : 'غير مسجل'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">
            {lang === 'en' ? 'Avg Expected:' : 'متوسط المتوقع:'}
          </span>
          <span className="font-semibold text-orange-400">
            {item.avgExpectedSalary > 0
              ? `${item.avgExpectedSalary.toLocaleString()} ${item.currency}`
              : lang === 'en'
                ? 'Not recorded'
                : 'غير مسجل'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1">
          <span className="text-slate-300">
            {lang === 'en' ? 'Range (Low–High):' : 'النطاق (أدنى–أقصى):'}
          </span>
          <span className="font-semibold text-slate-100">
            {item.avgSalaryMin.toLocaleString()}–{item.avgSalaryMax.toLocaleString()} {item.currency}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">
            {lang === 'en' ? 'Midpoint:' : 'متوسط السوق:'}
          </span>
          <span className="font-semibold text-emerald-400">
            {item.avgMidpoint.toLocaleString()} {item.currency}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CategorySalaryTrendsChart({
  lang,
  jobs,
  monitors: providedMonitors,
  loading: externalLoading = false,
  embedded = false,
  onOpenInterviewMonitor,
}: CategorySalaryTrendsChartProps) {
  const { user, effectiveRole, isAdmin } = useAuth();
  const { dropdowns } = useSiteConfig();

  const [experienceFilter, setExperienceFilter] = useState<string>('ALL');
  const [stageFilter, setStageFilter] = useState<'ALL' | InterviewSalaryStageGroup>('ALL');
  const [displayMode, setDisplayMode] = useState<ChartDisplayMode>('range');
  const [scopeMode, setScopeMode] = useState<TrendScopeMode>('my_log');

  const [fetchedMonitors, setFetchedMonitors] = useState<InterviewMonitorDoc[]>([]);
  const [publicSummaries, setPublicSummaries] = useState<InterviewSalarySummaryDoc[]>([]);
  const [loadingSource, setLoadingSource] = useState<boolean>(!providedMonitors);

  const isEmployerOrAdmin = Boolean(
    user &&
      user.emailVerified &&
      (effectiveRole === 'EMPLOYER' || effectiveRole === 'ADMIN' || isAdmin)
  );

  const loadStandaloneTrends = useCallback(async () => {
    if (providedMonitors) {
      setLoadingSource(false);
      return;
    }

    setLoadingSource(true);
    try {
      const [summaryResult, monitorResult] = await Promise.all([
        fetchPublicInterviewSalarySummaries().catch(() => [] as InterviewSalarySummaryDoc[]),
        isEmployerOrAdmin && user?.uid
          ? fetchInterviewMonitors(user.uid, isAdmin).catch(() => [] as InterviewMonitorDoc[])
          : Promise.resolve([] as InterviewMonitorDoc[]),
      ]);
      setPublicSummaries(summaryResult);
      setFetchedMonitors(monitorResult);
    } finally {
      setLoadingSource(false);
    }
  }, [providedMonitors, isEmployerOrAdmin, user?.uid, isAdmin]);

  useEffect(() => {
    void loadStandaloneTrends();
  }, [loadStandaloneTrends]);

  useEffect(() => {
    if (providedMonitors) return;
    const handleRefresh = () => {
      void loadStandaloneTrends();
    };
    window.addEventListener('buildhire:interviews-updated', handleRefresh);
    window.addEventListener('buildhire:salary-trends-updated', handleRefresh);
    return () => {
      window.removeEventListener('buildhire:interviews-updated', handleRefresh);
      window.removeEventListener('buildhire:salary-trends-updated', handleRefresh);
    };
  }, [providedMonitors, loadStandaloneTrends]);

  const experienceFilterOptions = useMemo(() => {
    const visible = getVisibleDropdownOptions(dropdowns.experienceLevels);
    return [
      { id: 'ALL', en: 'All Levels', ar: 'جميع المستويات' },
      ...visible.map((item) => ({
        id: item.value,
        en: item.labelEn,
        ar: item.labelAr,
      })),
    ];
  }, [dropdowns.experienceLevels]);

  const categoryMetaOptions = useMemo(
    () =>
      dropdowns.categories.map((cat) => ({
        slug: cat.value,
        nameEn: cat.labelEn,
        nameAr: cat.labelAr,
      })),
    [dropdowns.categories]
  );

  const activeMonitors = providedMonitors ?? fetchedMonitors;
  const hasPersonalMonitorSalaries = useMemo(
    () => activeMonitors.some((m) => m.currentSalary > 0 || m.expectedSalary > 0),
    [activeMonitors]
  );

  const allPublicBuckets = useMemo(
    () => publicSummaries.flatMap((summary) => summary.buckets || []),
    [publicSummaries]
  );
  const hasPublicBuckets = allPublicBuckets.length > 0;

  const canSwitchScope =
    !providedMonitors && isEmployerOrAdmin && hasPersonalMonitorSalaries && hasPublicBuckets && !isAdmin;

  const effectiveSource = useMemo(() => {
    if (providedMonitors) return 'monitors' as const;
    if (isEmployerOrAdmin && hasPersonalMonitorSalaries && scopeMode === 'my_log') {
      return 'monitors' as const;
    }
    if (hasPublicBuckets) {
      return 'public_summaries' as const;
    }
    return hasPersonalMonitorSalaries ? ('monitors' as const) : ('public_summaries' as const);
  }, [
    providedMonitors,
    isEmployerOrAdmin,
    hasPersonalMonitorSalaries,
    scopeMode,
    hasPublicBuckets,
  ]);

  const chartData = useMemo(() => {
    if (effectiveSource === 'monitors') {
      return computeInterviewSalaryTrendsFromMonitors(
        activeMonitors,
        jobs,
        categoryMetaOptions,
        {
          experienceLevel: experienceFilter,
          stageGroup: stageFilter,
        }
      );
    }

    return computeInterviewSalaryTrendsFromBuckets(allPublicBuckets, categoryMetaOptions, {
      experienceLevel: experienceFilter,
      stageGroup: stageFilter,
    });
  }, [
    effectiveSource,
    activeMonitors,
    jobs,
    categoryMetaOptions,
    experienceFilter,
    stageFilter,
    allPublicBuckets,
  ]);

  const marketSummary = useMemo(() => {
    if (chartData.length === 0) return null;
    const totalCandidates = chartData.reduce((sum, item) => sum + item.candidateCount, 0);
    const avgMarketMidpoint = Math.round(
      chartData.reduce((sum, item) => sum + item.avgMidpoint, 0) / chartData.length
    );
    const highest = chartData[0];
    return {
      totalCategories: chartData.length,
      totalCandidates,
      avgMarketMidpoint,
      highest,
    };
  }, [chartData]);

  const isLoading = providedMonitors ? externalLoading : loadingSource;
  const hasAnySalaryRecords =
    effectiveSource === 'monitors' ? hasPersonalMonitorSalaries : hasPublicBuckets;

  return (
    <section id={embedded ? undefined : 'salary-trends'} className="space-y-4">
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-lg">
                <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Average Salary Ranges by Job Category'
                    : 'متوسط نطاقات الرواتب حسب التخصص الوظيفي'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Observed monthly compensation benchmarks (L.E.) calculated from candidate Current & Expected salaries in Interview Monitor & Decision Log.'
                  : 'مؤشرات الرواتب الشهرية الفعلية (جنيه مصري) المحسوبة من الرواتب الحالية والمتوقعة للمرشحين في سجل متابعة المقابلات والقرارات.'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canSwitchScope && (
                <div
                  role="group"
                  aria-label={lang === 'en' ? 'Interview salary source scope' : 'نطاق بيانات المقابلات'}
                  className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1"
                >
                  <button
                    type="button"
                    onClick={() => setScopeMode('my_log')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      scopeMode === 'my_log'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {lang === 'en' ? 'My Interview Log' : 'سجل مقابلاتي'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScopeMode('all_logs')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      scopeMode === 'all_logs'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {lang === 'en' ? 'All Interview Logs' : 'كل السجلات'}
                  </button>
                </div>
              )}

              {/* Experience Level Filter */}
              <div
                role="group"
                aria-label={lang === 'en' ? 'Filter trends by experience level' : 'تصفية حسب الخبرة'}
                className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
              >
                {experienceFilterOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExperienceFilter(opt.id)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      experienceFilter === opt.id
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {lang === 'ar' ? opt.ar : opt.en}
                  </button>
                ))}
              </div>

              {/* Pipeline Stage / Decision Filter */}
              <div
                role="group"
                aria-label={lang === 'en' ? 'Filter trends by interview stage' : 'تصفية حسب مرحلة المقابلة'}
                className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
              >
                {STAGE_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStageFilter(opt.id)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      stageFilter === opt.id
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {lang === 'ar' ? opt.ar : opt.en}
                  </button>
                ))}
              </div>

              {/* Chart Mode Switcher */}
              <div
                role="group"
                aria-label={lang === 'en' ? 'Chart metric display' : 'عرض المقياس'}
                className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1"
              >
                <button
                  type="button"
                  onClick={() => setDisplayMode('range')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    displayMode === 'range'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? 'Current vs Expected' : 'الحالي والمتوقع'}
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode('midpoint')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    displayMode === 'midpoint'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? 'Market Midpoint' : 'متوسط السوق'}
                </button>
              </div>
            </div>
          </div>

          {marketSummary && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>
                {lang === 'en' ? 'Top paying:' : 'الأعلى أجراً:'}{' '}
                <strong className="font-medium text-foreground">
                  {lang === 'ar'
                    ? marketSummary.highest.nameAr
                    : marketSummary.highest.nameEn}
                </strong>{' '}
                <span className="font-mono tabular-nums text-foreground">
                  ({marketSummary.highest.avgSalaryMin.toLocaleString()}–
                  {marketSummary.highest.avgSalaryMax.toLocaleString()}{' '}
                  {marketSummary.highest.currency})
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {lang === 'en' ? 'Market midpoint avg:' : 'متوسط السوق العام:'}{' '}
                <strong className="font-mono tabular-nums text-foreground">
                  {marketSummary.avgMarketMidpoint.toLocaleString()} L.E.
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {lang === 'en'
                  ? `${marketSummary.totalCategories} categories / ${marketSummary.totalCandidates} tracked candidates`
                  : `${marketSummary.totalCategories} تخصصات / ${marketSummary.totalCandidates} مرشحاً`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-primary">
                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Source: Interview Monitor & Decision Log'
                    : 'المصدر: متابعة المقابلات والقرارات'}
                </span>
              </span>
            </div>
          )}
        </CardHeader>

        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-64 w-full" />
              <div className="flex items-center justify-between gap-4">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-48" />
              </div>
            </div>
          ) : chartData.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title={
                hasAnySalaryRecords
                  ? lang === 'en'
                    ? 'No Interview Monitor salary records match these filters'
                    : 'لا توجد بيانات رواتب مطابقة للتصفية المحددة'
                  : lang === 'en'
                    ? 'No salary data recorded in Interview Monitor yet'
                    : 'لا توجد بيانات رواتب مسجلة في متابعة المقابلات بعد'
              }
              description={
                hasAnySalaryRecords
                  ? lang === 'en'
                    ? 'Reset the Experience Level or Stage filter to view all category benchmarks from Interview Monitor.'
                    : 'أعد ضبط فلتر الخبرة أو المرحلة لعرض جميع مؤشرات الرواتب من متابعة المقابلات.'
                  : lang === 'en'
                    ? 'Add candidates with Current or Expected salaries inside Talent & Pipeline → Interview Monitor & Decision Log to populate category salary trends here.'
                    : 'أضف مرشحين بالراتب الحالي أو المتوقع داخل لوحة الكفاءات ← متابعة المقابلات والقرارات لعرض اتجاهات الرواتب هنا.'
              }
              action={
                hasAnySalaryRecords && (experienceFilter !== 'ALL' || stageFilter !== 'ALL') ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setExperienceFilter('ALL');
                      setStageFilter('ALL');
                    }}
                  >
                    {lang === 'en' ? 'Reset Filters' : 'إعادة ضبط الفلاتر'}
                  </Button>
                ) : onOpenInterviewMonitor && isEmployerOrAdmin ? (
                  <Button size="sm" variant="outline" onClick={onOpenInterviewMonitor}>
                    <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {lang === 'en' ? 'Open Interview Monitor' : 'فتح متابعة المقابلات'}
                    </span>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div dir="ltr" className="h-[340px] w-full min-w-0">
              <ResponsiveContainer width="100%" height={340}>
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 16, left: 4, bottom: 26 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                  <XAxis
                    dataKey={lang === 'ar' ? 'shortLabelAr' : 'shortLabelEn'}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={56}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                    width={44}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                    content={<SalaryTrendTooltip lang={lang} />}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />

                  {displayMode === 'range' ? (
                    <>
                      <Bar
                        dataKey="avgSalaryMin"
                        name={
                          lang === 'en'
                            ? 'Avg Current / Low (L.E.)'
                            : 'متوسط الحالي / الأدنى (L.E.)'
                        }
                        fill="#1e3a8a"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                      />
                      <Bar
                        dataKey="avgSalaryMax"
                        name={
                          lang === 'en'
                            ? 'Avg Expected / High (L.E.)'
                            : 'متوسط المتوقع / الأقصى (L.E.)'
                        }
                        fill="#ea580c"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                      />
                    </>
                  ) : (
                    <Bar
                      dataKey="avgMidpoint"
                      name={lang === 'en' ? 'Average Market Midpoint (L.E.)' : 'متوسط السوق (L.E.)'}
                      fill="#ea580c"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
