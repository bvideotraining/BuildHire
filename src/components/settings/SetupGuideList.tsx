import { Check, Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type { Lang } from '../../data/productPlan';
import type { SetupStepItem } from '../../db/seedSettingsData';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

interface SetupGuideListProps {
  lang: Lang;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  steps: SetupStepItem[];
}

export function SetupGuideList({
  lang,
  titleEn,
  titleAr,
  subtitleEn,
  subtitleAr,
  steps,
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
    <Card>
      <CardHeader>
        <CardTitle>{lang === 'en' ? titleEn : titleAr}</CardTitle>
        <CardDescription>{lang === 'en' ? subtitleEn : subtitleAr}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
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
      </CardContent>
    </Card>
  );
}
