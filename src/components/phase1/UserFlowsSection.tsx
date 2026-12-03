import { useState } from 'react';
import { ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Lang, USER_FLOWS } from '../../data/productPlan';

interface UserFlowsSectionProps {
  lang: Lang;
}

export function UserFlowsSection({ lang }: UserFlowsSectionProps) {
  const [activeFlowId, setActiveFlowId] = useState(USER_FLOWS[0].id);
  const activeFlow = USER_FLOWS.find((f) => f.id === activeFlowId) ?? USER_FLOWS[0];
  const StepArrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <section id="flows" className="scroll-mt-24 space-y-6">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
          {lang === 'en' ? '02. End-to-End Journeys' : '02. رحلات المستخدم المتكاملة'}
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {lang === 'en' ? 'Core User Flows & System Outcomes' : 'مسارات العمل الأساسية ونتائج النظام'}
        </h2>
        <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          {lang === 'en'
            ? 'Step-by-step operational flows connecting field trades, site-office professionals, hiring teams, and compliance governance.'
            : 'خطوات تشغيلية واضحة تربط الكوادر الميدانية والإدارية بفرق التوظيف وحوكمة المنصة.'}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={lang === 'en' ? 'User flow tracks' : 'مسارات المستخدم'}
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800"
      >
        {USER_FLOWS.map((flow, index) => {
          const isActive = flow.id === activeFlow.id;
          return (
            <button
              key={flow.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveFlowId(flow.id)}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'border-orange-600 bg-orange-600 text-white dark:border-orange-500 dark:bg-orange-500 dark:text-slate-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <span className="font-mono tabular-nums me-1.5">0{index + 1}.</span>
              {flow.title[lang]}
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex flex-col gap-2 border-b border-slate-100 pb-5 dark:border-slate-800 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {activeFlow.title[lang]}
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {activeFlow.goal[lang]}
            </p>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {lang === 'en' ? 'Persona: ' : 'الشريحة: '}
            </span>
            <span>{activeFlow.persona[lang]}</span>
          </div>
        </div>

        <ol className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {activeFlow.steps.map((step) => (
            <li
              key={step.stepNumber}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div>
                <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold tabular-nums text-orange-600 dark:text-orange-400">
                    {lang === 'en' ? `STEP 0${step.stepNumber}` : `الخطوة 0${step.stepNumber}`}
                  </span>
                  <StepArrow className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {step.title[lang]}
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {step.detail[lang]}
                </p>
              </div>

              <div className="mt-4 flex items-start gap-2 border-t border-slate-200/80 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>{step.systemOutcome[lang]}</span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
