import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { Lang } from '../../data/productPlan';
import {
  ORANGE_SCALE,
  SEMANTIC_TOKENS,
  SLATE_SCALE,
  TYPOGRAPHY_SCALE,
} from '../../styles/tokens';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

interface TokensShowcaseProps {
  lang: Lang;
}

export function TokensShowcase({ lang }: TokensShowcaseProps) {
  return (
    <section id="tokens" className="scroll-mt-24 space-y-8">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-primary">
          {lang === 'en' ? '01. Color & Typography Tokens' : '01. رموز الألوان والطباعة'}
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          {lang === 'en'
            ? '60-30-10 Palette Scales & Bilingual Type System'
            : 'تدرجات الألوان ونظام الخطوط ثنائي اللغة'}
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {lang === 'en'
            ? 'Defined as CSS custom properties and Tailwind v4 theme tokens supporting seamless Light/Dark and English/Arabic RTL switching.'
            : 'معرّفة كمتغيرات CSS ورموز Tailwind v4 لدعم الوضع الفاتح والداكن واتجاهي LTR و RTL.'}
        </p>
      </div>

      {/* Slate Neutral Scale */}
      <Card>
        <CardHeader>
          <CardTitle>
            {lang === 'en' ? 'Architectural Slate Scale (60% Canvas & 30% Structure)' : 'تدرج الإردواز المعماري (90% خلفية وهيكل)'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {SLATE_SCALE.map((swatch) => (
              <div key={swatch.step} className="space-y-1.5">
                <div
                  className="h-12 w-full rounded-lg border border-border"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {swatch.step}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                    {swatch.hex}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">{swatch.role[lang]}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Safety Orange & Semantic Status */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {lang === 'en' ? 'Safety Orange Scale (10% Action Accent)' : 'تدرج البرتقالي الهندسي (10% تفاعل)'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {ORANGE_SCALE.map((swatch) => (
                <div key={swatch.step} className="space-y-1.5">
                  <div
                    className="h-11 w-full rounded-lg border border-border"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold tabular-nums text-foreground">
                      {swatch.step}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                      {swatch.hex}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{swatch.role[lang]}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {lang === 'en' ? 'Semantic & Accessibility Status Tokens' : 'رموز الحالة الدلالية وإمكانية الوصول'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {SEMANTIC_TOKENS.map((token) => (
              <div
                key={token.cssVar}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <span
                      className="inline-block h-5 w-5 rounded-sm border border-border"
                      style={{ backgroundColor: token.lightHex }}
                      title={`Light: ${token.lightHex}`}
                    />
                    <span
                      className="inline-block h-5 w-5 rounded-sm border border-border"
                      style={{ backgroundColor: token.darkHex }}
                      title={`Dark: ${token.darkHex}`}
                    />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">{token.name}</p>
                    <p className="text-[11px] text-muted-foreground">{token.usage[lang]}</p>
                  </div>
                </div>
                <div className="text-end font-mono text-[11px] text-muted-foreground" dir="ltr">
                  <div>{token.cssVar}</div>
                  <div>
                    {token.lightHex} / {token.darkHex}
                  </div>
                </div>
              </div>
            ))}

            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === 'en' ? 'Verified / Nominal' : 'موثق / سليم'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === 'en' ? 'Expiring / Urgent' : 'ينتهي قريباً / عاجل'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-red-700 dark:text-red-400">
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === 'en' ? 'Expired / Error' : 'منتهي / خطأ'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Typography Scale */}
      <Card>
        <CardHeader>
          <CardTitle>
            {lang === 'en'
              ? 'Typography Scale (Outfit + Plus Jakarta Sans + IBM Plex Sans Arabic + JetBrains Mono)'
              : 'سلم الخطوط ثنائي اللغة والأرقام الجدولية'}
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {TYPOGRAPHY_SCALE.map((item) => (
            <div
              key={item.token}
              className="grid grid-cols-1 gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-12 lg:items-center"
            >
              <div className="lg:col-span-4">
                <p className="font-mono text-xs font-semibold text-primary" dir="ltr">
                  {item.token}
                </p>
                <p className="mt-0.5 text-xs font-medium text-foreground">{item.role[lang]}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground" dir="ltr">
                  {item.size} · LH {item.lineHeight} · W{item.weight}
                </p>
              </div>
              <div className="lg:col-span-8">
                <p
                  className={
                    item.token === 'display-hero'
                      ? 'font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl'
                      : item.token === 'heading-section'
                        ? 'font-display text-xl font-semibold tracking-tight text-foreground'
                        : item.token === 'heading-card'
                          ? 'font-display text-lg font-semibold text-foreground'
                          : item.token === 'mono-tabular'
                            ? 'font-mono text-sm tabular-nums text-foreground'
                            : item.token === 'meta-caption'
                              ? 'text-xs font-medium text-muted-foreground'
                              : 'text-base leading-relaxed text-foreground'
                  }
                >
                  {item.sample[lang]}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}
