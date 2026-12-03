import { useState } from 'react';
import { Globe, Lock, ShieldCheck, UserCheck, Building2 } from 'lucide-react';
import { Lang, SITEMAP_ROUTES, SitemapRoute } from '../../data/productPlan';

interface SitemapSectionProps {
  lang: Lang;
}

type AccessFilter = 'all' | SitemapRoute['access'];

export function SitemapSection({ lang }: SitemapSectionProps) {
  const [filter, setFilter] = useState<AccessFilter>('all');
  const [search, setSearch] = useState('');

  const filters: { key: AccessFilter; label: { en: string; ar: string } }[] = [
    { key: 'all', label: { en: 'All Routes', ar: 'جميع المسارات' } },
    { key: 'public', label: { en: 'Public', ar: 'عام' } },
    { key: 'seeker', label: { en: 'Job Seeker', ar: 'باحث عن عمل' } },
    { key: 'employer', label: { en: 'Employer', ar: 'صاحب عمل' } },
    { key: 'admin', label: { en: 'Admin & CMS', ar: 'الإدارة والمحتوى' } },
  ];

  const accessMeta: Record<
    SitemapRoute['access'],
    { label: { en: string; ar: string }; Icon: typeof Globe }
  > = {
    public: { label: { en: 'Public SEO', ar: 'عام لمحركات البحث' }, Icon: Globe },
    seeker: { label: { en: 'Seeker Auth', ar: 'حساب الباحث عن عمل' }, Icon: UserCheck },
    employer: { label: { en: 'Employer Team', ar: 'فريق الشركة' }, Icon: Building2 },
    admin: { label: { en: 'Admin RBAC', ar: 'صلاحية الإدارة' }, Icon: ShieldCheck },
  };

  const filteredRoutes = SITEMAP_ROUTES.filter((route) => {
    const matchesAccess = filter === 'all' || route.access === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      route.path.toLowerCase().includes(q) ||
      route.title[lang].toLowerCase().includes(q) ||
      route.description[lang].toLowerCase().includes(q);
    return matchesAccess && matchesSearch;
  });

  return (
    <section id="sitemap" className="scroll-mt-24 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
            {lang === 'en' ? '01. Information Architecture' : '01. هيكل المعلومات'}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {lang === 'en' ? 'Platform Sitemap & Route Governance' : 'خريطة المنصة وحوكمة المسارات'}
          </h2>
          <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            {lang === 'en'
              ? 'Every route is scoped by role and localized under bilingual English and Arabic RTL URLs.'
              : 'كل مسار محمي بصلاحيات الدور ومهيأ للعمل باللغتين العربية والإنجليزية.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'en' ? 'Filter routes...' : 'تصفية المسارات...'}
            aria-label={lang === 'en' ? 'Filter sitemap routes' : 'تصفية مسارات خريطة الموقع'}
            className="h-10 w-56 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
          <div
            role="tablist"
            aria-label={lang === 'en' ? 'Route access filter' : 'تصفية صلاحية المسار'}
            className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            {filters.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={filter === item.key}
                onClick={() => setFilter(item.key)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === item.key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label[lang]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredRoutes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <Lock className="mx-auto mb-3 h-5 w-5 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {lang === 'en' ? 'No routes match your current filter.' : 'لا توجد مسارات مطابقة للبحث الحالي.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearch('');
            }}
            className="mt-3 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {lang === 'en' ? 'Reset filters' : 'إعادة تعيين'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredRoutes.map((route) => {
            const { label, Icon } = accessMeta[route.access];
            return (
              <article
                key={route.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-medium text-slate-700 dark:text-slate-300" dir="ltr">
                      {route.path}
                    </span>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                      <Icon className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" aria-hidden="true" />
                      <span>{label[lang]}</span>
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {route.title[lang]}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {route.description[lang]}
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {route.keyFeatures.map((feat, idx) => (
                    <span key={feat.en}>
                      {idx > 0 && <span className="mx-2" aria-hidden="true">·</span>}
                      <span>{feat[lang]}</span>
                    </span>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
