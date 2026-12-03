import { useState } from 'react';
import { Lang, PERMISSION_MATRIX, PermissionRow } from '../../data/productPlan';

interface PermissionMatrixSectionProps {
  lang: Lang;
}

type CategoryFilter = 'all' | PermissionRow['category'];

export function PermissionMatrixSection({ lang }: PermissionMatrixSectionProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');

  const categories: { key: CategoryFilter; label: { en: string; ar: string } }[] = [
    { key: 'all', label: { en: 'All Capabilities', ar: 'جميع الصلاحيات' } },
    { key: 'discovery', label: { en: 'Discovery', ar: 'التصفح' } },
    { key: 'seeker', label: { en: 'Job Seeker', ar: 'الباحث عن عمل' } },
    { key: 'employer', label: { en: 'Employer Team', ar: 'فريق الشركة' } },
    { key: 'assessments', label: { en: 'Assessments', ar: 'الاختبارات' } },
    { key: 'admin', label: { en: 'Admin & CMS', ar: 'الإدارة والمحتوى' } },
  ];

  const columns = [
    { key: 'guest', label: { en: 'Guest', ar: 'زائر' } },
    { key: 'seeker', label: { en: 'Seeker', ar: 'باحث' } },
    { key: 'viewer', label: { en: 'Emp. Viewer', ar: 'مشاهد' } },
    { key: 'recruiter', label: { en: 'Recruiter', ar: 'موظِّف' } },
    { key: 'owner', label: { en: 'Owner', ar: 'مالك' } },
    { key: 'admin', label: { en: 'Admin', ar: 'مشرف' } },
  ] as const;

  const rows = PERMISSION_MATRIX.filter(
    (row) => category === 'all' || row.category === category
  );

  const renderCellStyle = (val: string) => {
    if (val === '—') return 'text-slate-400 dark:text-slate-600';
    if (val === 'Full' || val === 'Yes') return 'font-medium text-emerald-700 dark:text-emerald-400';
    return 'font-medium text-slate-700 dark:text-slate-300';
  };

  return (
    <section id="permissions" className="scroll-mt-24 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
            {lang === 'en' ? '03. Security & RBAC' : '03. الأمان وتوزيع الصلاحيات'}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {lang === 'en' ? 'Role & Permission Matrix' : 'مصفوفة الأدوار والصلاحيات'}
          </h2>
          <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            {lang === 'en'
              ? 'Enforced server-side on every Express API route and resource ownership check.'
              : 'مفروضة على مستوى الخادم في جميع نقاط الوصول والتحقق من ملكية البيانات.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Permission category filter' : 'تصفية فئات الصلاحيات'}
          className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          {categories.map((cat) => (
            <button
              key={cat.key}
              type="button"
              role="tab"
              aria-selected={category === cat.key}
              onClick={() => setCategory(cat.key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat.key
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {cat.label[lang]}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[720px] border-collapse text-start text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60">
              <th className="px-4 py-3 text-start text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'en' ? 'Capability / Resource' : 'الصلاحية / المورد'}
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="px-3 py-3 text-center text-xs font-semibold whitespace-nowrap text-slate-700 dark:text-slate-300"
                >
                  {col.label[lang]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => (
              <tr
                key={row.id}
                className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
              >
                <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                  {row.capability[lang]}
                </td>
                <td className={`px-3 py-3 text-center text-xs font-mono tabular-nums ${renderCellStyle(row.guest)}`}>
                  {row.guest}
                </td>
                <td className={`px-3 py-3 text-center text-xs font-mono tabular-nums ${renderCellStyle(row.seeker)}`}>
                  {row.seeker}
                </td>
                <td className={`px-3 py-3 text-center text-xs font-mono tabular-nums ${renderCellStyle(row.viewer)}`}>
                  {row.viewer}
                </td>
                <td className={`px-3 py-3 text-center text-xs font-mono tabular-nums ${renderCellStyle(row.recruiter)}`}>
                  {row.recruiter}
                </td>
                <td className={`px-3 py-3 text-center text-xs font-mono tabular-nums ${renderCellStyle(row.owner)}`}>
                  {row.owner}
                </td>
                <td className={`px-3 py-3 text-center text-xs font-mono tabular-nums ${renderCellStyle(row.admin)}`}>
                  {row.admin}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
