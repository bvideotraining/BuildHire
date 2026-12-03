import { useMemo, useState } from 'react';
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
import { BarChart3 } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getVisibleDropdownOptions } from '../../lib/dropdownCatalog';
import type { JobDoc } from '../../lib/jobsFirestore';
import {
  computeCategorySalaryTrends,
  type CategorySalaryTrend,
} from '../../lib/salaryFilter';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { EmptyState, Skeleton } from '../ui/feedback-data';

interface CategorySalaryTrendsChartProps {
  lang: Lang;
  jobs: JobDoc[];
  loading?: boolean;
}

type ChartDisplayMode = 'range' | 'midpoint';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: CategorySalaryTrend }>;
  lang: Lang;
}

function SalaryTrendTooltip({ active, payload, lang }: CustomTooltipProps) {
  const item = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!item) return null;

  return (
    <div className="min-w-[220px] rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-50 shadow-md">
      <p className="font-semibold text-white">
        {lang === 'ar' ? item.nameAr : item.nameEn}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-300">
        {lang === 'en'
          ? `${item.jobCount} active ${item.jobCount === 1 ? 'opening' : 'openings'}`
          : `${item.jobCount} وظيفة نشطة`}
      </p>
      <div className="mt-2 space-y-1 border-t border-slate-700/80 pt-2 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">
            {lang === 'en' ? 'Avg Min:' : 'متوسط الأدنى:'}
          </span>
          <span className="font-semibold text-sky-300">
            {item.avgSalaryMin.toLocaleString()} {item.currency}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">
            {lang === 'en' ? 'Avg Max:' : 'متوسط الأقصى:'}
          </span>
          <span className="font-semibold text-orange-400">
            {item.avgSalaryMax.toLocaleString()} {item.currency}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1">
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
  loading = false,
}: CategorySalaryTrendsChartProps) {
  const { dropdowns } = useSiteConfig();
  const [experienceFilter, setExperienceFilter] = useState<string>('ALL');
  const [displayMode, setDisplayMode] = useState<ChartDisplayMode>('range');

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

  const chartData = useMemo(
    () =>
      computeCategorySalaryTrends(jobs, categoryMetaOptions, {
        experienceLevel: experienceFilter,
      }),
    [jobs, categoryMetaOptions, experienceFilter]
  );

  const marketSummary = useMemo(() => {
    if (chartData.length === 0) return null;
    const totalJobs = chartData.reduce((sum, item) => sum + item.jobCount, 0);
    const avgMarketMidpoint = Math.round(
      chartData.reduce((sum, item) => sum + item.avgMidpoint, 0) / chartData.length
    );
    const highest = chartData[0];
    return {
      totalCategories: chartData.length,
      totalJobs,
      avgMarketMidpoint,
      highest,
    };
  }, [chartData]);

  return (
    <section id="salary-trends" className="space-y-4">
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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
                  ? 'Monthly compensation benchmarks (L.E.) across published site engineering, trades, HSE, and corporate construction roles.'
                  : 'مؤشرات الرواتب الشهرية (جنيه مصري) عبر تخصصات الهندسة والمواقع والسلامة والوظائف الإدارية المنشورة.'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                  {lang === 'en' ? 'Min & Max Range' : 'الحد الأدنى والأقصى'}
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
                  ? `${marketSummary.totalCategories} categories / ${marketSummary.totalJobs} active jobs`
                  : `${marketSummary.totalCategories} تخصصات / ${marketSummary.totalJobs} وظيفة نشطة`}
              </span>
            </div>
          )}
        </CardHeader>

        <CardContent className="pt-6">
          {loading ? (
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
                lang === 'en'
                  ? 'No salary benchmarks for this experience tier'
                  : 'لا توجد بيانات رواتب لهذا المستوى'
              }
              description={
                lang === 'en'
                  ? 'Try switching back to All Levels to compare compensation ranges across all published job categories.'
                  : 'جرّب العودة إلى جميع المستويات لمقارنة نطاقات الرواتب عبر التخصصات.'
              }
              action={
                experienceFilter !== 'ALL' ? (
                  <Button size="sm" variant="outline" onClick={() => setExperienceFilter('ALL')}>
                    {lang === 'en' ? 'Show All Levels' : 'عرض جميع المستويات'}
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
                        name={lang === 'en' ? 'Avg Minimum (L.E.)' : 'متوسط الحد الأدنى (L.E.)'}
                        fill="#1e3a8a"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                      />
                      <Bar
                        dataKey="avgSalaryMax"
                        name={lang === 'en' ? 'Avg Maximum (L.E.)' : 'متوسط الحد الأقصى (L.E.)'}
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
