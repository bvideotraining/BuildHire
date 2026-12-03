import { useMemo } from 'react';
import { Banknote, Check, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { JobDoc } from '../../lib/jobsFirestore';
import {
  detectActiveSalaryBracket,
  formatSalaryFilterSummary,
  matchesSalaryRange,
  SALARY_BRACKETS,
  SALARY_SLIDER_STEP,
} from '../../lib/salaryFilter';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Label } from '../ui/form-controls';

interface SalaryFilterSidebarProps {
  lang: Lang;
  jobs: JobDoc[];
  salaryMin: number;
  salaryMax: number | null;
  salaryCeiling: number;
  onChangeRange: (min: number, max: number | null) => void;
  onReset: () => void;
}

export function SalaryFilterSidebar({
  lang,
  jobs,
  salaryMin,
  salaryMax,
  salaryCeiling,
  onChangeRange,
  onReset,
}: SalaryFilterSidebarProps) {
  const effectiveMax = salaryMax === null ? salaryCeiling : Math.min(salaryMax, salaryCeiling);
  const activeBracket = detectActiveSalaryBracket(salaryMin, salaryMax, salaryCeiling);
  const isFiltered = activeBracket !== 'ALL';

  const publishedJobs = useMemo(
    () => jobs.filter((job) => job.status === 'PUBLISHED'),
    [jobs]
  );

  const bracketCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const bracket of SALARY_BRACKETS) {
      const count = publishedJobs.filter((job) =>
        matchesSalaryRange(job, bracket.min, bracket.max, salaryCeiling)
      ).length;
      counts.set(bracket.id, count);
    }
    return counts;
  }, [publishedJobs, salaryCeiling]);

  const matchingCount = useMemo(
    () =>
      publishedJobs.filter((job) =>
        matchesSalaryRange(job, salaryMin, salaryMax, salaryCeiling)
      ).length,
    [publishedJobs, salaryMin, salaryMax, salaryCeiling]
  );

  const summaryText = formatSalaryFilterSummary(salaryMin, salaryMax, salaryCeiling, lang);

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Banknote className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{lang === 'en' ? 'Expected Salary' : 'الراتب المتوقع'}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {lang === 'en'
                ? 'Filter Egypt roles by monthly L.E. compensation.'
                : 'تصفية وظائف مصر حسب الراتب الشهري بالجنيه (L.E.).'}
            </CardDescription>
          </div>
          {isFiltered && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onReset}
              aria-label={lang === 'en' ? 'Reset salary filter' : 'إعادة ضبط الراتب'}
              className="h-7 px-2 text-xs"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{lang === 'en' ? 'Reset' : 'إعادة'}</span>
            </Button>
          )}
        </div>

        <div className="mt-3 rounded-lg border border-border bg-secondary/50 px-3 py-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {lang === 'en' ? 'Active Target' : 'النطاق المحدد'}
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
            {summaryText}
          </p>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Range Sliders */}
        <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{lang === 'en' ? 'Custom Range Slider' : 'شريط تحديد الراتب'}</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="salary-slider-min">
                {lang === 'en' ? 'Minimum' : 'الحد الأدنى'}
              </Label>
              <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                {salaryMin.toLocaleString()} L.E.
              </span>
            </div>
            <input
              id="salary-slider-min"
              type="range"
              min={0}
              max={salaryCeiling}
              step={SALARY_SLIDER_STEP}
              value={salaryMin}
              aria-label={lang === 'en' ? 'Minimum expected salary (L.E.)' : 'الحد الأدنى للراتب المتوقع'}
              onChange={(e) => {
                const nextMin = Math.min(Number(e.target.value), effectiveMax);
                onChangeRange(nextMin, salaryMax);
              }}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="salary-slider-max">
                {lang === 'en' ? 'Maximum' : 'الحد الأقصى'}
              </Label>
              <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                {effectiveMax >= salaryCeiling
                  ? `${salaryCeiling.toLocaleString()}+ L.E.`
                  : `${effectiveMax.toLocaleString()} L.E.`}
              </span>
            </div>
            <input
              id="salary-slider-max"
              type="range"
              min={0}
              max={salaryCeiling}
              step={SALARY_SLIDER_STEP}
              value={effectiveMax}
              aria-label={lang === 'en' ? 'Maximum expected salary (L.E.)' : 'الحد الأقصى للراتب المتوقع'}
              onChange={(e) => {
                const rawMax = Number(e.target.value);
                const clampedMax = Math.max(rawMax, salaryMin);
                onChangeRange(salaryMin, clampedMax >= salaryCeiling ? null : clampedMax);
              }}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </div>

          <div className="flex items-center justify-between border-t border-border pt-2 font-mono text-[11px] tabular-nums text-muted-foreground">
            <span>0 L.E.</span>
            <span>{Math.round(salaryCeiling / 2).toLocaleString()} L.E.</span>
            <span>{salaryCeiling.toLocaleString()}+ L.E.</span>
          </div>
        </div>

        {/* Predefined Salary Brackets */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            {lang === 'en' ? 'Predefined Salary Brackets' : 'فئات الرواتب الجاهزة'}
          </p>
          <div className="space-y-1.5" role="radiogroup" aria-label={lang === 'en' ? 'Salary brackets' : 'فئات الرواتب'}>
            {SALARY_BRACKETS.map((bracket) => {
              const selected = activeBracket === bracket.id;
              const count = bracketCounts.get(bracket.id) ?? 0;

              return (
                <button
                  key={bracket.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeRange(bracket.min, bracket.max)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start transition-colors ${
                    selected
                      ? 'border-primary bg-orange-50/60 text-foreground dark:bg-orange-950/20'
                      : 'border-border bg-card text-foreground hover:bg-secondary/50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input bg-card'
                        }`}
                      >
                        {selected && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                      </span>
                      <span className="truncate text-xs font-medium">{bracket.label[lang]}</span>
                    </div>
                    <p className="mt-0.5 ps-5.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                      {bracket.rangeLabel[lang]}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-md border border-border bg-secondary/70 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="border-t border-border pt-3 text-xs text-muted-foreground">
          {lang === 'en' ? (
            <>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {matchingCount}
              </span>{' '}
              of{' '}
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {publishedJobs.length}
              </span>{' '}
              published roles match this compensation range.
            </>
          ) : (
            <>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {matchingCount}
              </span>{' '}
              من{' '}
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {publishedJobs.length}
              </span>{' '}
              وظيفة تطابق نطاق الراتب المحدد.
            </>
          )}
        </p>
      </CardContent>
    </Card>
  );
}
