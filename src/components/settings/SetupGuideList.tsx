import { Check, ChevronDown, Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type { Lang } from '../../data/productPlan';
import type { SetupStepItem } from '../../db/seedSettingsData';
import { Card } from '../ui/card';

interface SetupGuideListProps {
  lang: Lang;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  steps: SetupStepItem[];
  defaultOpen?: boolean;
}

export function SetupGuideList({
  lang,
  titleEn,
  titleAr,
  subtitleEn,
  subtitleAr,
  steps,
  defaultOpen = false,
}: SetupGuideListProps) {
  const [copiedStep, setCopiedStep] = useState<number | null>(null);

  const handleCopy = async (stepNum: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStep(stepNum);
      setTimeout(() => setCopiedStep((prev) => (prev === stepNum ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <Card className="overflow-hidden">
      <details open={defaultOpen} className="group">
        <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-5 transition-colors hover:bg-secondary/35 [&::-webkit-details-marker]:hidden">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold leading-tight text-foreground">
                {lang === 'en' ? titleEn : titleAr}
              </h3>
              <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                {steps.length} {lang === 'en' ? 'steps' : 'خطوات'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {lang === 'en' ? subtitleEn : subtitleAr}
            </p>
          </div>
          <ChevronDown
            className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>

        <div className="space-y-3 border-t border-border p-5">
          {steps.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-border bg-secondary/35 p-4 transition-colors hover:bg-secondary/55"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary font-mono text-xs font-semibold tabular-nums text-primary-foreground">
                  {item.step}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-semibold text-foreground">
                      {lang === 'en' ? item.titleEn : item.titleAr}
                    </h4>
                    {item.consoleUrl && (
                      <a
                        href={item.consoleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <span>
                          {lang === 'en'
                            ? item.consoleLinkLabelEn ?? 'Open Console'
                            : item.consoleLinkLabelAr ?? 'فتح لوحة التحكم'}
                        </span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {lang === 'en' ? item.summaryEn : item.summaryAr}
                  </p>

                  {item.commandOrPath && (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-1.5">
                      <code className="truncate font-mono text-[11px] text-foreground">
                        {item.commandOrPath}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopy(item.step, item.commandOrPath ?? '')}
                        aria-label={lang === 'en' ? 'Copy snippet' : 'نسخ النص'}
                        className="shrink-0 text-muted-foreground hover:text-foreground"
                      >
                        {copiedStep === item.step ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </details>
    </Card>
  );
}
