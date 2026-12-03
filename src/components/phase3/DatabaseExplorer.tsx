import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Check, Copy, Database, Download, LogIn, LogOut, RefreshCw, Shield } from 'lucide-react';
import { Lang } from '../../data/productPlan';
import {
  SEED_CATEGORIES,
  SEED_CERTIFICATIONS,
  SEED_JOBS,
  SEED_SKILLS,
  SEED_TESTS,
} from '../../db/seedData';
import {
  auth,
  fetchLiveSeedCounts,
  seedFirestoreDatabase,
  signInWithGoogle,
  signOutFirebase,
  testConnection,
} from '../../lib/firebase';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToastItem,
} from '../ui/feedback-data';
import prismaSchemaRaw from '../../../prisma/schema.prisma?raw';
import migrationSqlRaw from '../../../prisma/migrations/0001_init/migration.sql?raw';

interface DatabaseExplorerProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

type DbTab = 'prisma' | 'migration' | 'seed';

export function DatabaseExplorer({ lang, onPushToast }: DatabaseExplorerProps) {
  const [activeTab, setActiveTab] = useState<DbTab>('prisma');
  const [user, setUser] = useState<User | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [copied, setCopied] = useState(false);
  const [liveCounts, setLiveCounts] = useState<{
    categories: number;
    skills: number;
    certifications: number;
    jobs: number;
    tests: number;
  } | null>(null);

  const checkConnectionAndCounts = async () => {
    const ok = await testConnection();
    setConnected(ok);
    if (ok) {
      try {
        const counts = await fetchLiveSeedCounts();
        setLiveCounts(counts);
      } catch {
        setLiveCounts(null);
      }
    }
  };

  useEffect(() => {
    void checkConnectionAndCounts();
    const unsub = onAuthStateChanged(auth, (current) => setUser(current));
    return () => unsub();
  }, []);

  const handleCopy = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Copied to clipboard' : 'تم النسخ',
        message: activeTab === 'prisma' ? 'prisma/schema.prisma' : '0001_init/migration.sql',
      });
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSeedFirestore = async () => {
    if (!user) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Sign in required' : 'يلزم تسجيل الدخول',
        message:
          lang === 'en'
            ? 'Sign in with the admin Google account to seed Firestore collections.'
            : 'يرجى تسجيل الدخول بحساب المشرف لتهيئة البيانات.',
      });
      return;
    }
    setSeeding(true);
    try {
      const counts = await seedFirestoreDatabase(user.uid);
      setLiveCounts(counts);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Seeded live Firestore collections' : 'تمت تهيئة قاعدة البيانات',
        message: `${counts.jobs} jobs · ${counts.categories} categories · ${counts.tests} test tracks`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Permission check' : 'تحقق من الصلاحيات',
        message: err instanceof Error ? err.message : 'Unable to seed collections',
      });
    } finally {
      setSeeding(false);
    }
  };

  const schemaSummary = [
    { label: { en: 'PostgreSQL Enums', ar: 'أنواع Enum' }, value: '16' },
    { label: { en: 'Normalized Models', ar: 'الجداول المعيارية' }, value: '42' },
    { label: { en: 'GIN tsvector Indexes', ar: 'فهارس البحث GIN' }, value: '2' },
    { label: { en: 'Seeded Jobs & Tracks', ar: 'وظائف ومسارات الاختبار' }, value: `${SEED_JOBS.length} / ${SEED_TESTS.length}` },
  ];

  return (
    <section id="database" className="scroll-mt-24 space-y-8">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-primary">
          {lang === 'en' ? '01. Relational Schema, Migration & Live Seed' : '01. مخطط قاعدة البيانات والترحيل والبيانات التجريبية'}
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          {lang === 'en'
            ? 'Prisma PostgreSQL Schema, SQL Migration & Live Firestore Sync'
            : 'مخطط Prisma وملف الترحيل SQL ومزامنة قاعدة البيانات الحية'}
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {lang === 'en'
            ? 'Complete PostgreSQL schema (42 models, 16 enums, soft deletes, tsvector + GIN full-text search) paired with live Firebase Firestore security rules and one-click seed sync.'
            : 'مخطط PostgreSQL متكامل مع الحذف المنطقي وفهارس GIN، متكامل مع قواعد أمان Firestore ومزامنة البيانات.'}
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {schemaSummary.map((item) => (
          <div key={item.label.en} className="rounded-xl border border-border bg-card p-5">
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground" dir="ltr">
              {item.value}
            </p>
            <p className="mt-1 text-xs font-medium text-muted-foreground">{item.label[lang]}</p>
          </div>
        ))}
      </div>

      {/* Live Firestore Sync Card */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'Live Workspace Persistence (Firestore + Security Rules)'
                  : 'قاعدة البيانات الحية في مساحة العمل'}
              </span>
            </CardTitle>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                {connected === true
                  ? lang === 'en'
                    ? 'Connected to provisioned Firestore instance with hardened Eight-Pillar security rules.'
                    : 'متصل بقاعدة بيانات Firestore مع قواعد الأمان المفعلة.'
                  : connected === false
                    ? lang === 'en'
                      ? 'Firestore is currently unreachable from this network; offline mode active.'
                      : 'تعذر الوصول إلى Firestore حالياً؛ يعمل التطبيق بالوضع غير المتصل.'
                    : lang === 'en'
                      ? 'Verifying connection...'
                      : 'جاري التحقق من الاتصال...'}
              </span>
              {connected === false && (
                <button
                  type="button"
                  onClick={() => {
                    setConnected(null);
                    void checkConnectionAndCounts();
                  }}
                  className="font-medium text-primary underline underline-offset-4"
                >
                  {lang === 'en' ? 'Retry' : 'إعادة المحاولة'}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user ? (
              <>
                <StatusMarker tone="verified">
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{user.email}</span>
                </StatusMarker>
                <Button size="sm" onClick={handleSeedFirestore} disabled={seeding}>
                  <RefreshCw className={`h-3.5 w-3.5 ${seeding ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{lang === 'en' ? 'Seed Live Collections' : 'تهيئة البيانات الحية'}</span>
                </Button>
                <Button size="sm" variant="outline" onClick={() => signOutFirebase()}>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Sign Out' : 'خروج'}</span>
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="steel"
                onClick={() =>
                  signInWithGoogle().catch((e) =>
                    onPushToast({
                      tone: 'warning',
                      title: 'Sign-in cancelled',
                      message: e instanceof Error ? e.message : 'Popup closed',
                    })
                  )
                }
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Admin Google Sign-In to Seed' : 'دخول المشرف لتهيئة البيانات'}</span>
              </Button>
            )}
          </div>
        </CardHeader>

        {liveCounts && (
          <CardContent className="border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="font-mono tabular-nums">
                jobCategories: <strong className="text-foreground">{liveCounts.categories}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                skills: <strong className="text-foreground">{liveCounts.skills}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                certifications: <strong className="text-foreground">{liveCounts.certifications}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                jobs: <strong className="text-foreground">{liveCounts.jobs}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                testBank: <strong className="text-foreground">{liveCounts.tests}</strong>
              </span>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Schema / Migration / Seed Explorer Tabs */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={lang === 'en' ? 'Database artifacts' : 'ملفات قاعدة البيانات'}
            className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'prisma'}
              onClick={() => setActiveTab('prisma')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'prisma'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              prisma/schema.prisma
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'migration'}
              onClick={() => setActiveTab('migration')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'migration'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              0001_init/migration.sql
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'seed'}
              onClick={() => setActiveTab('seed')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'seed'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {lang === 'en' ? 'Seed Catalog (20 Jobs · 10 Categories)' : 'البيانات التجريبية (20 وظيفة)'}
            </button>
          </div>

          {activeTab !== 'seed' && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  handleCopy(activeTab === 'prisma' ? prismaSchemaRaw : migrationSqlRaw)
                }
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{lang === 'en' ? 'Copy' : 'نسخ'}</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  handleDownloadFile(
                    activeTab === 'prisma' ? 'schema.prisma' : '0001_init.sql',
                    activeTab === 'prisma' ? prismaSchemaRaw : migrationSqlRaw
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Download' : 'تحميل'}</span>
              </Button>
            </div>
          )}
        </div>

        {activeTab === 'prisma' && (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <pre
              dir="ltr"
              className="max-h-[560px] overflow-auto p-5 font-mono text-xs leading-relaxed text-foreground"
            >
              {prismaSchemaRaw}
            </pre>
          </div>
        )}

        {activeTab === 'migration' && (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <pre
              dir="ltr"
              className="max-h-[560px] overflow-auto p-5 font-mono text-xs leading-relaxed text-foreground"
            >
              {migrationSqlRaw}
            </pre>
          </div>
        )}

        {activeTab === 'seed' && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>
                  {lang === 'en'
                    ? 'Seeded Categories (Field Trades, Engineering & Site-Office Staff)'
                    : 'التصنيفات الوظيفية (الميدانية والهندسية والإدارية المساندة)'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Slug</TableHead>
                      <TableHead>{lang === 'en' ? 'English Name' : 'الاسم بالإنجليزية'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Arabic Name' : 'الاسم بالعربية'}</TableHead>
                      <TableHead>SpecializationTrack</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {SEED_CATEGORIES.map((cat) => (
                      <TableRow key={cat.id}>
                        <TableCell className="font-mono text-xs" dir="ltr">
                          {cat.slug}
                        </TableCell>
                        <TableCell className="font-medium">{cat.nameEn}</TableCell>
                        <TableCell>{cat.nameAr}</TableCell>
                        <TableCell className="font-mono text-xs text-primary" dir="ltr">
                          {cat.specialization}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {lang === 'en' ? '20 Seeded Demo Jobs (Construction + Office Operations)' : '20 وظيفة تجريبية شاملة للمواقع والمكاتب'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{lang === 'en' ? 'Job Title' : 'المسمى الوظيفي'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Company' : 'الشركة'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Location' : 'الموقع'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Type' : 'النوع'}</TableHead>
                      <TableHead className="text-end">{lang === 'en' ? 'Salary (L.E.)' : 'الراتب (L.E.)'}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {SEED_JOBS.map((job) => (
                      <TableRow key={job.id}>
                        <TableCell className="font-medium">{job.title}</TableCell>
                        <TableCell className="text-muted-foreground">{job.companyName}</TableCell>
                        <TableCell className="text-muted-foreground">{job.siteLocation}</TableCell>
                        <TableCell className="font-mono text-xs" dir="ltr">
                          {job.employmentType}
                        </TableCell>
                        <TableCell className="text-end font-mono tabular-nums" dir="ltr">
                          {job.salaryMin.toLocaleString()}–{job.salaryMax.toLocaleString()} {job.salaryCurrency}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </section>
  );
}
