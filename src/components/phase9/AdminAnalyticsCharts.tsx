import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Banknote, Briefcase, Building2, Users } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { PlatformMetricDoc } from '../../lib/adminFirestore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

interface AdminAnalyticsChartsProps {
  lang: Lang;
  metrics: PlatformMetricDoc[];
  liveUsersCount: number;
  pendingEmployersCount: number;
  publishedJobsCount: number;
  applicationsCount: number;
}

export function AdminAnalyticsCharts({
  lang,
  metrics,
  liveUsersCount,
  pendingEmployersCount,
  publishedJobsCount,
  applicationsCount,
}: AdminAnalyticsChartsProps) {
  const [range, setRange] = useState<'6m' | '12m'>('12m');

  const chartData = useMemo(() => {
    const sliced = range === '6m' ? metrics.slice(-6) : metrics;
    return sliced.map((m) => ({
      ...m,
      totalRevenueUsd:
        m.subscriptionRevenueUsd + m.featuredJobsRevenueUsd + m.assessmentRevenueUsd,
      totalUsers: m.jobSeekersTotal + m.employersTotal,
    }));
  }, [metrics, range]);

  const latest = chartData[chartData.length - 1];
  const prev = chartData.length > 1 ? chartData[chartData.length - 2] : undefined;

  const latestMrr = latest ? latest.totalRevenueUsd : 0;
  const prevMrr = prev ? prev.totalRevenueUsd : latestMrr;
  const mrrDeltaPct = prevMrr > 0 ? Math.round(((latestMrr - prevMrr) / prevMrr) * 100) : 0;

  const totalPlatformAccounts = (latest?.totalUsers ?? 0) + liveUsersCount;

  return (
    <div id="admin-analytics" className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span>{lang === 'en' ? 'Monthly Platform Revenue' : 'الإيرادات الشهرية للمنصة'}</span>
              <Banknote className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
              {latestMrr.toLocaleString()} L.E.
            </p>
            <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
              <span className="font-mono tabular-nums">+{mrrDeltaPct}%</span>{' '}
              {lang === 'en' ? 'vs prior month' : 'مقارنة بالشهر السابق'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span>{lang === 'en' ? 'Total Workforce & Employers' : 'إجمالي الكوادر والشركات'}</span>
              <Users className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
              {totalPlatformAccounts.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-mono tabular-nums">{liveUsersCount}</span>{' '}
              {lang === 'en' ? 'live Firestore accounts' : 'حسابات حية في Firestore'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span>{lang === 'en' ? 'Employer Verification Queue' : 'شركات بانتظار التوثيق'}</span>
              <Building2 className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
              {pendingEmployersCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {lang === 'en' ? 'Pending safety & license review' : 'بانتظار مراجعة السلامة والسجل'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span>{lang === 'en' ? 'Active Jobs & Applications' : 'الوظائف النشطة والطلبات'}</span>
              <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
              {publishedJobsCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-mono tabular-nums">{applicationsCount}</span>{' '}
              {lang === 'en' ? 'submitted applications' : 'طلب توظيف مقدم'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Timeframe selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-foreground">
            {lang === 'en'
              ? 'Revenue Streams & User Growth Analytics'
              : 'تحليلات مصادر الإيرادات ونمو المستخدمين'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Monthly breakdown across contractor subscriptions, featured job boosts, and verified assessments.'
              : 'توزيع شهري عبر اشتراكات المقاولين، ترقيات الوظائف، ورسوم اختبارات الكفاءة.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1">
          <button
            type="button"
            onClick={() => setRange('6m')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              range === '6m'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {lang === 'en' ? 'Last 6 Months' : 'آخر 6 أشهر'}
          </button>
          <button
            type="button"
            onClick={() => setRange('12m')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              range === '12m'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {lang === 'en' ? '12 Months' : '12 شهراً'}
          </button>
        </div>
      </div>

      {/* Recharts 2-column grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Revenue Bar Chart */}
        <Card>
          <CardHeader>
            <CardTitle>
              {lang === 'en' ? 'Monthly Revenue Breakdown (L.E.)' : 'تفصيل الإيرادات الشهرية (L.E.)'}
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Subscriptions · Featured Postings · Assessment Credentials'
                : 'الاشتراكات · الوظائف المميزة · الشهادات والاختبارات'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div dir="ltr" className="h-[300px] w-full min-w-0">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`${Number(value).toLocaleString()} L.E.`, undefined]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="subscriptionRevenueUsd"
                    name={lang === 'en' ? 'Subscriptions' : 'الاشتراكات'}
                    stackId="rev"
                    fill="#1e3a8a"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="featuredJobsRevenueUsd"
                    name={lang === 'en' ? 'Featured Jobs' : 'الوظائف المميزة'}
                    stackId="rev"
                    fill="#ea580c"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="assessmentRevenueUsd"
                    name={lang === 'en' ? 'Assessments' : 'الاختبارات'}
                    stackId="rev"
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* User Growth Area Chart */}
        <Card>
          <CardHeader>
            <CardTitle>
              {lang === 'en' ? 'Cumulative User & Employer Growth' : 'النمو التراكمي للكوادر والشركات'}
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Active Job Seekers · Verified Employer Orgs · Monthly Signups'
                : 'الباحثون عن عمل · حسابات الشركات · التسجيلات الشهرية'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div dir="ltr" className="h-[300px] w-full min-w-0">
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="bhSeekersGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ea580c" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#ea580c" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="bhEmployersGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1e3a8a" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#1e3a8a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(value: unknown) => [Number(value).toLocaleString(), undefined]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="jobSeekersTotal"
                    name={lang === 'en' ? 'Job Seekers' : 'الباحثون عن عمل'}
                    stroke="#ea580c"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#bhSeekersGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="employersTotal"
                    name={lang === 'en' ? 'Employers' : 'أصحاب العمل'}
                    stroke="#1e3a8a"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#bhEmployersGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="newRegistrations"
                    name={lang === 'en' ? 'New Signups / Mo' : 'تسجيلات الشهر'}
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
