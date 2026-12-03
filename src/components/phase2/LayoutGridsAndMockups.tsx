import { useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Clock,
  FileText,
  Flame,
  MapPin,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { Lang } from '../../data/productPlan';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Input } from '../ui/form-controls';

interface LayoutGridsAndMockupsProps {
  lang: Lang;
}

type MockupKey = 'home' | 'jobs' | 'dashboard' | 'studio';

export function LayoutGridsAndMockups({ lang }: LayoutGridsAndMockupsProps) {
  const [activeMockup, setActiveMockup] = useState<MockupKey>('home');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [officeImgFailed, setOfficeImgFailed] = useState(false);

  const mockups: { key: MockupKey; label: { en: string; ar: string } }[] = [
    { key: 'home', label: { en: 'Home Discovery', ar: 'الصفحة الرئيسية' } },
    { key: 'jobs', label: { en: 'Jobs & Sticky Apply', ar: 'الوظائف والتقديم' } },
    { key: 'dashboard', label: { en: 'Employer & Seeker Workspace', ar: 'لوحة الشركة والمرشح' } },
    { key: 'studio', label: { en: 'ATS Resume & Test Runner', ar: 'السيرة والاختبارات' } },
  ];

  return (
    <section id="layouts" className="scroll-mt-24 space-y-8">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-primary">
          {lang === 'en' ? '03. LTR / RTL Grid Patterns & Key Page Mockups' : '03. شبكات التخطيط ونماذج الصفحات الرئيسية'}
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          {lang === 'en'
            ? 'Logical Layout Architecture & Interactive Page Wireframes'
            : 'هندسة الشبكات المنطقية والنماذج التفاعلية للصفحات'}
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {lang === 'en'
            ? 'All grid tracks, sidebars, and sticky panels rely on CSS logical properties (ms-*, me-*, ps-*, pe-*, start/end) so toggling Arabic RTL mirrors navigation and flows naturally.'
            : 'تعتمد جميع الشبكات والقوائم الجانبية على الخصائص المنطقية لضمان انعكاس الواجهة تلقائياً عند التبديل للعربية.'}
        </p>
      </div>

      {/* 3 Reusable Grid Blueprints */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              {lang === 'en' ? '01. 12-Col Discovery Grid' : '01. شبكة الاستكشاف (12 عموداً)'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-12 gap-1.5 rounded-lg border border-border bg-secondary/50 p-2.5">
              <div className="col-span-12 h-6 rounded-sm bg-slate-300 dark:bg-slate-700" />
              <div className="col-span-4 h-16 rounded-sm bg-orange-200 dark:bg-orange-900/50" />
              <div className="col-span-8 h-16 rounded-sm bg-slate-200 dark:bg-slate-800" />
            </div>
            <p className="text-xs text-muted-foreground">
              {lang === 'en'
                ? '1440px max container · 4-col sticky filter rail + 8-col ranked job feed.'
                : 'حاوية بحد أقصى 1440px · عمود تصفية جانبي 4/12 + قائمة وظائف 8/12.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              {lang === 'en' ? '02. 2-Col Sticky Apply Split' : '02. تقسيم التفاصيل والتقديم الثابت'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-12 gap-1.5 rounded-lg border border-border bg-secondary/50 p-2.5">
              <div className="col-span-8 h-24 rounded-sm bg-slate-200 dark:bg-slate-800" />
              <div className="col-span-4 h-24 rounded-sm border border-primary/40 bg-orange-100 dark:bg-orange-950/40" />
            </div>
            <p className="text-xs text-muted-foreground">
              {lang === 'en'
                ? '8-col job description + 4-col sticky Apply & Social Share card (15% max sticky mobile cap).'
                : 'وصف الوظيفة 8/12 + بطاقة التقديم والمشاركة الثابتة 4/12.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              {lang === 'en' ? '03. 260px Sidebar SaaS Canvas' : '03. مساحة عمل بلوحة جانبية 260px'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-12 gap-1.5 rounded-lg border border-border bg-secondary/50 p-2.5">
              <div className="col-span-3 h-24 rounded-sm bg-slate-300 dark:bg-slate-700" />
              <div className="col-span-9 space-y-1.5">
                <div className="h-5 rounded-sm bg-slate-200 dark:bg-slate-800" />
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="h-16 rounded-sm bg-slate-200 dark:bg-slate-800" />
                  <div className="h-16 rounded-sm bg-slate-200 dark:bg-slate-800" />
                  <div className="h-16 rounded-sm bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {lang === 'en'
                ? 'Fixed start-aligned rail (LTR left / RTL right) + Kanban & analytics viewport.'
                : 'شريط جانبي متوافق مع الاتجاه + لوحة كانبان ومؤشرات الأداء.'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Interactive Key Page Mockup Switcher */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Key page mockups' : 'نماذج الصفحات الرئيسية'}
          className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
        >
          {mockups.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={activeMockup === m.key}
              onClick={() => setActiveMockup(m.key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                activeMockup === m.key
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {m.label[lang]}
            </button>
          ))}
        </div>

        {/* Mockup Frame */}
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {activeMockup === 'home' && (
            <div>
              <div className="relative min-h-[340px] overflow-hidden bg-slate-900">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_construction_site_1795791609294.jpg"
                    alt={
                      lang === 'en'
                        ? 'Commercial construction project with structural steel and tower cranes'
                        : 'مشروع بناء تجاري بهيكل فولاذي ورافعات برجية'
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/65 to-slate-950/40" />

                <div className="relative z-10 mx-auto max-w-4xl px-6 py-12 text-white">
                  <p className="text-xs font-semibold text-orange-400">
                    {lang === 'en'
                      ? 'Verified Construction & Site-Office Careers'
                      : 'وظائف موثقة لقطاع الإنشاءات والمكاتب الهندسية'}
                  </p>
                  <h3
                    className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-4xl"
                    style={{ textWrap: 'balance' }}
                  >
                    {lang === 'en'
                      ? 'Hire certified field crews, engineers, and project operations teams.'
                      : 'وظّف المهندسين والفنيين وكوادر الموارد البشرية والمالية والمشتريات.'}
                  </h3>

                  <div className="mt-6 grid grid-cols-1 gap-2 rounded-xl border border-white/15 bg-white/95 p-2 text-slate-900 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <Input
                        readOnly
                        value={
                          lang === 'en'
                            ? 'Site Engineer, Procurement, OSHA...'
                            : 'مهندس موقع، مشتريات، سلامة مهنية...'
                        }
                        aria-label="Mockup keyword input"
                        className="border-0 bg-transparent text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <Input
                        readOnly
                        value={
                          lang === 'en'
                            ? 'New Capital · New Cairo · Alexandria'
                            : 'العاصمة الإدارية · القاهرة الجديدة · الإسكندرية'
                        }
                        aria-label="Mockup location input"
                        className="border-0 bg-transparent text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Button className="w-full">
                        <Search className="h-4 w-4" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Find Jobs' : 'ابحث عن وظيفة'}</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-border p-6 md:grid-cols-4">
                {[
                  { label: { en: 'Verified Safety Tickets', ar: 'شهادات سلامة موثقة' }, val: '18,400+' },
                  { label: { en: 'Active Construction Firms', ar: 'شركة مقاولات نشطة' }, val: '640+' },
                  { label: { en: 'Field & Site-Office Roles', ar: 'تخصص ميداني وإداري' }, val: '42' },
                  { label: { en: 'Avg. Time to Shortlist', ar: 'متوسط وقت الفرز' }, val: '36h' },
                ].map((kpi) => (
                  <div key={kpi.label.en}>
                    <p className="font-mono text-xl font-bold tabular-nums text-foreground" dir="ltr">
                      {kpi.val}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{kpi.label[lang]}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeMockup === 'jobs' && (
            <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusMarker tone="verified">
                        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Verified Employer' : 'شركة موثقة'}</span>
                      </StatusMarker>
                      <StatusMarker tone="urgent">
                        <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Urgent Hire' : 'توظيف عاجل'}</span>
                      </StatusMarker>
                    </div>
                    <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
                      {lang === 'en'
                        ? 'Senior MEP Quantity Surveyor & Cost Controller'
                        : 'مهندس حصر كميات وضبط تكاليف أول (MEP)'}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <span>Al-Bina Civil Contracting</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{lang === 'en' ? 'New Cairo' : 'القاهرة الجديدة'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{lang === 'en' ? 'Full-time' : 'دوام كامل'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{lang === 'en' ? 'Accommodation & Transport' : 'سكن ومواصلات'}</span>
                    </p>
                  </div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground" dir="ltr">
                    32,000 – 45,000 L.E.
                  </p>
                </div>

                <p className="text-sm leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Lead BOQ preparation, subcontractor interim payment certificates, and Primavera/Excel cost tracking across a 45,000 sqm commercial tower package.'
                    : 'قيادة إعداد جداول الكميات ومستخلصات المقاولين وتتبع التكاليف باستخدام بريمافيرا وإكسل لمشروع برج تجاري.'}
                </p>

                <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
                  <span>{lang === 'en' ? 'Required: PMP or RICS · Excel Assessment >= 80%' : 'المطلوب: PMP أو RICS · اختبار إكسل >= 80%'}</span>
                </div>
              </div>

              <aside className="flex flex-col justify-between rounded-xl border border-border bg-secondary/40 p-5 lg:col-span-4">
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-foreground">
                    {lang === 'en' ? 'Sticky Apply & Social Distribution' : 'التقديم والمشاركة السريعة'}
                  </p>
                  <p className="font-mono text-xs tabular-nums text-muted-foreground">
                    {lang === 'en' ? '3 openings · Deadline 18 Dec 2026' : '3 شواغر · ينتهي 18 ديسمبر 2026'}
                  </p>
                  <Button className="w-full">
                    {lang === 'en' ? 'Apply with ATS Resume' : 'تقديم بالسيرة الذاتية'}
                  </Button>
                  <Button variant="outline" className="w-full">
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Generate 1080×1920 QR Card' : 'توليد بطاقة مشاركة QR'}</span>
                  </Button>
                </div>
                <p className="mt-4 border-t border-border pt-3 text-[11px] text-muted-foreground">
                  {lang === 'en'
                    ? 'Includes UTM attribution across LinkedIn, WhatsApp, Telegram, Facebook, X, Instagram & Snapchat.'
                    : 'تتبع UTM لجميع منصات التواصل وتوليد بطاقات إنستغرام وسناب شات.'}
                </p>
              </aside>
            </div>
          )}

          {activeMockup === 'dashboard' && (
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <aside className="border-b border-border bg-secondary/40 p-5 lg:col-span-3 lg:border-b-0 lg:border-e">
                <div className="mb-4 overflow-hidden rounded-lg border border-border">
                  {!officeImgFailed ? (
                    <img
                      src="/src/assets/images/site_engineering_office_1795791609556.jpg"
                      alt={lang === 'en' ? 'Engineering company headquarters' : 'مقر شركة المقاولات والهندسة'}
                      referrerPolicy="no-referrer"
                      onError={() => setOfficeImgFailed(true)}
                      className="h-28 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-28 items-center justify-center bg-slate-800 text-slate-300">
                      <Building2 className="h-6 w-6" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <p className="text-sm font-semibold text-foreground">Apex Civil Group</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {lang === 'en' ? 'Employer Owner · 48 Talent Credits' : 'مالك الحساب · 48 رصيد مشاهدة'}
                </p>
                <ul className="mt-4 space-y-1.5 text-xs font-medium text-muted-foreground">
                  <li className="rounded-md bg-card px-3 py-2 text-foreground">
                    {lang === 'en' ? 'Screening Pipeline' : 'لوحة فرز المتقدمين'}
                  </li>
                  <li className="px-3 py-1.5">{lang === 'en' ? 'Active Jobs (6)' : 'الوظائف النشطة (6)'}</li>
                  <li className="px-3 py-1.5">{lang === 'en' ? 'Talent Pools' : 'قوائم الكفاءات'}</li>
                  <li className="px-3 py-1.5">{lang === 'en' ? 'Team & UTM Analytics' : 'الفريق وإحصاءات المشاركة'}</li>
                </ul>
              </aside>

              <div className="space-y-5 p-6 lg:col-span-9">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: { en: 'New', ar: 'جديد' }, count: '14' },
                    { label: { en: 'Screened', ar: 'مفروز' }, count: '8' },
                    { label: { en: 'Interview', ar: 'مقابلة' }, count: '4' },
                    { label: { en: 'Offer', ar: 'عرض عمل' }, count: '2' },
                  ].map((stage) => (
                    <div key={stage.label.en} className="rounded-lg border border-border bg-secondary/30 p-3">
                      <p className="text-xs text-muted-foreground">{stage.label[lang]}</p>
                      <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                        {stage.count}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {lang === 'en' ? 'Mona Abdelrahman — HR & Site Mobilization Officer' : 'منى عبدالرحمن — مسؤولة موارد بشرية وتعبئة مواقع'}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <span>{lang === 'en' ? '6 yrs construction HR' : '6 سنوات موارد بشرية إنشاءات'}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{lang === 'en' ? 'Knockout passed' : 'اجتازت أسئلة الفرز'}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{lang === 'en' ? 'English C1' : 'إنجليزية C1'}</span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {lang === 'en' ? 'Assistive Match: 92%' : 'تطابق استرشادي: 92%'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeMockup === 'studio' && (
            <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-border p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                    <h4 className="font-display text-sm font-semibold text-foreground">
                      {lang === 'en' ? 'ATS Single-Column Resume Preview' : 'معاينة السيرة الذاتية المتوافقة مع ATS'}
                    </h4>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    ATS 91/100
                  </span>
                </div>
                <div className="space-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">
                    {lang === 'en' ? 'AHMED FAROUK — PROCUREMENT & CONTRACTS SPECIALIST' : 'أحمد فاروق — أخصائي مشتريات وعقود إنشائية'}
                  </p>
                  <p>
                    {lang === 'en'
                      ? 'Core Skills: Subcontractor RFQ, BOQ Cost Comparison, SAP MM, FIDIC Clauses, MS Excel'
                      : 'المهارات: طلبات عروض الأسعار، مقارنة الكميات، عقود فيديك، إكسل المتقدم'}
                  </p>
                  <p>
                    {lang === 'en'
                      ? 'Certifications: CIPS Level 4 · OSHA 10-Hour Construction'
                      : 'الشهادات: CIPS المستوى الرابع · السلامة المهنية OSHA'}
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                    <h4 className="font-display text-sm font-semibold text-foreground">
                      {lang === 'en' ? 'Timed Assessment Runner' : 'منصة الاختبارات الموقوتة'}
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    24:18
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'Track: Primavera P6 Scheduling · Question 12 of 35'
                    : 'المسار: جدولة بريمافيرا P6 · السؤال 12 من 35'}
                </p>
                <p className="text-sm font-medium text-foreground">
                  {lang === 'en'
                    ? 'When updating a baseline schedule after a critical-path concrete pour delay, which metric reflects total allowable slip before project completion moves?'
                    : 'عند تحديث الجدول الزمني بعد تأخر صب خرسانة على المسار الحرج، أي مؤشر يقيس هامش التأخير المسموح قبل تأثر موعد التسليم؟'}
                </p>
                <div className="flex items-center gap-2 pt-1 text-[11px] text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? 'Screening aid only — candidate controls public profile badge visibility.'
                      : 'أداة مساعدة فقط — يتحكم المرشح في إظهار النتيجة بملفه.'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
