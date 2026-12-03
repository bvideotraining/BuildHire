import { useState } from 'react';
import { Copy, Check, Database } from 'lucide-react';
import { ER_ENTITIES, EntitySpec, Lang, MERMAID_ER_DIAGRAM } from '../../data/productPlan';

interface ErModelSectionProps {
  lang: Lang;
}

type DomainFilter = 'all' | EntitySpec['domain'];

export function ErModelSection({ lang }: ErModelSectionProps) {
  const [domain, setDomain] = useState<DomainFilter>('all');
  const [viewMode, setViewMode] = useState<'entities' | 'mermaid'>('entities');
  const [copied, setCopied] = useState(false);

  const domains: { key: DomainFilter; label: { en: string; ar: string } }[] = [
    { key: 'all', label: { en: 'All Domains', ar: 'جميع النطاقات' } },
    { key: 'identity', label: { en: 'Identity', ar: 'الهوية' } },
    { key: 'seeker', label: { en: 'Seeker & CV', ar: 'الباحث والسيرة' } },
    { key: 'jobs', label: { en: 'Jobs & ATS', ar: 'الوظائف والفرز' } },
    { key: 'talent', label: { en: 'Talent & Comms', ar: 'المواهب والمراسلة' } },
    { key: 'assessments', label: { en: 'Assessments', ar: 'الاختبارات' } },
    { key: 'cms', label: { en: 'CMS & Audit', ar: 'المحتوى والتدقيق' } },
  ];

  const entities = ER_ENTITIES.filter(
    (entity) => domain === 'all' || entity.domain === domain
  );

  const handleCopyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(MERMAID_ER_DIAGRAM);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section id="er-model" className="scroll-mt-24 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
            {lang === 'en' ? '04. Normalized PostgreSQL Model' : '04. نموذج قاعدة البيانات المعياري'}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {lang === 'en' ? 'Entity-Relationship Architecture' : 'هيكل الجداول والعلاقات (ER)'}
          </h2>
          <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            {lang === 'en'
              ? '38 normalized tables with foreign keys, soft deletes, tsvector + GIN full-text search, and audit trails.'
              : '38 جدولاً معيارياً مع المفاتيح الأجنبية والحذف المنطقي وفهارس البحث النصي GIN وسجلات التدقيق.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('entities')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'entities'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'en' ? 'Table Catalog' : 'دليل الجداول'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('mermaid')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'mermaid'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'en' ? 'Mermaid ER Source' : 'كود Mermaid ER'}
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'entities' ? (
        <>
          <div
            role="tablist"
            aria-label={lang === 'en' ? 'Database domain filter' : 'تصفية نطاقات قاعدة البيانات'}
            className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            {domains.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={domain === item.key}
                onClick={() => setDomain(item.key)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  domain === item.key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label[lang]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {entities.map((entity) => (
              <article
                key={entity.name}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                      {entity.name}
                    </h3>
                    <Database className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {entity.summary[lang]}
                  </p>

                  <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Key Columns' : 'الأعمدة الرئيسية'}
                    </p>
                    <p className="font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300" dir="ltr">
                      {entity.keyColumns.join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="mt-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'en' ? 'Relations: ' : 'العلاقات: '}
                  </span>
                  <span className="font-mono" dir="ltr">
                    {entity.relations.join(' · ')}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300" dir="ltr">
              docs/phase-1-product-plan.md · erDiagram
            </span>
            <button
              type="button"
              onClick={handleCopyMermaid}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Copied' : 'تم النسخ'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Copy Mermaid ER' : 'نسخ مخطط Mermaid'}</span>
                </>
              )}
            </button>
          </div>
          <pre
            dir="ltr"
            className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200"
          >
            {MERMAID_ER_DIAGRAM}
          </pre>
        </div>
      )}
    </section>
  );
}
