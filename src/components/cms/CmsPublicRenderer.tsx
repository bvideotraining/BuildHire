import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Mail,
  MessageCircle,
  Search,
  Send,
  Share2,
  User,
  Youtube,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  buildSocialShareUrls,
  getYouTubeEmbedUrl,
  sanitizeSafeUrl,
  type BlogSettingsConfig,
  type CmsPageBlock,
  type CmsPageDoc,
} from '../../lib/cmsWebsite';
import { resolveCmsMediaUrl } from '../../lib/cmsMediaPresets';
import { submitCmsForm, subscribeNewsletter } from '../../lib/cmsWebsiteFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, type ToastItem } from '../ui/feedback-data';
import { Input, Label, Textarea } from '../ui/form-controls';
import { CmsIconRenderer } from './CmsIconRenderer';

interface SocialShareBarProps {
  lang: Lang;
  title: string;
  slug: string;
  summary?: string;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function SocialShareBar({ lang, title, slug, summary, onPushToast }: SocialShareBarProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.hash = `cms-${slug}`;
      return url.toString();
    }
    return `https://buildhire.app/#cms-${slug}`;
  }, [slug]);

  const urls = useMemo(
    () => buildSocialShareUrls({ title, url: shareUrl, summary }),
    [title, shareUrl, summary]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Link copied' : 'تم نسخ الرابط',
        message: shareUrl,
      });
    } catch {
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Share link ready' : 'الرابط جاهز للمشاركة',
        message: shareUrl,
      });
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: summary || title, url: shareUrl });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy();
  };

  const platforms = [
    { key: 'LinkedIn', href: urls.linkedin },
    { key: 'X', href: urls.x },
    { key: 'Facebook', href: urls.facebook },
    { key: 'WhatsApp', href: urls.whatsapp },
    { key: 'Telegram', href: urls.telegram },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <Share2 className="h-4 w-4 text-primary" aria-hidden="true" />
        <span>{lang === 'en' ? 'Share on Social Media' : 'مشاركة عبر وسائل التواصل'}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {platforms.map((p) => (
          <a
            key={p.key}
            href={p.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center rounded-lg border border-border bg-secondary/50 px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-secondary"
          >
            {p.key}
          </a>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => void handleCopy()}>
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? (lang === 'en' ? 'Copied' : 'تم النسخ') : lang === 'en' ? 'Copy Link' : 'نسخ الرابط'}</span>
        </Button>
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <Button type="button" size="sm" variant="secondary" onClick={() => void handleNativeShare()}>
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Share' : 'مشاركة'}</span>
          </Button>
        )}
      </div>
    </div>
  );
}

function SlideCarouselBlock({
  lang,
  block,
  onNavigateTarget,
}: {
  lang: Lang;
  block: CmsPageBlock;
  onNavigateTarget?: (target: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const slides = block.slides.length > 0 ? block.slides : [];
  if (slides.length === 0) return null;

  const safeIndex = index % slides.length;
  const current = slides[safeIndex];
  const imgSrc = resolveCmsMediaUrl(current.imageUrl);

  return (
    <section className="space-y-4">
      {(block.headingEn || block.headingAr) && (
        <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
          {lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn}
        </h2>
      )}
      <div className="relative overflow-hidden rounded-xl border border-border bg-slate-950">
        <div className="relative aspect-[16/7] min-h-[260px] w-full">
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={lang === 'ar' ? current.titleAr : current.titleEn}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 to-slate-800" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
          <div className="relative flex h-full flex-col justify-end p-6 sm:p-8">
            <div className="max-w-2xl space-y-2">
              <h3 className="font-display text-xl font-bold text-white sm:text-2xl">
                {lang === 'ar' ? current.titleAr || current.titleEn : current.titleEn}
              </h3>
              {(current.subtitleEn || current.subtitleAr) && (
                <p className="text-sm text-slate-200">
                  {lang === 'ar' ? current.subtitleAr || current.subtitleEn : current.subtitleEn}
                </p>
              )}
              {(current.ctaLabelEn || current.ctaLabelAr) && (
                <div className="pt-2">
                  <Button
                    size="sm"
                    onClick={() => onNavigateTarget?.(block.ctaTarget || 'phase5')}
                  >
                    <span>
                      {lang === 'ar' ? current.ctaLabelAr || current.ctaLabelEn : current.ctaLabelEn}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>

        {slides.length > 1 && (
          <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/95 px-4 py-2.5 text-xs text-slate-300">
            <span className="font-mono tabular-nums">
              {safeIndex + 1} / {slides.length}
            </span>
            <div className="flex items-center gap-1.5">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setIndex(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === safeIndex ? 'w-6 bg-primary' : 'w-2 bg-slate-600 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-slate-200 hover:bg-slate-800 hover:text-white"
                onClick={() => setIndex((prev) => (prev - 1 + slides.length) % slides.length)}
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-slate-200 hover:bg-slate-800 hover:text-white"
                onClick={() => setIndex((prev) => (prev + 1) % slides.length)}
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function CmsLeadFormBlock({
  lang,
  block,
  pageId,
  pageTitle,
  onPushToast,
}: {
  lang: Lang;
  block: CmsPageBlock;
  pageId: string;
  pageTitle: string;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const formTitle = (lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn) || 'Inquiry Form';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || message.trim().length < 2) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Incomplete form' : 'بيانات ناقصة',
        message:
          lang === 'en'
            ? 'Please enter your name, email, and message.'
            : 'يرجى إدخال الاسم والبريد الإلكتروني والرسالة.',
      });
      return;
    }
    setSubmitting(true);
    try {
      await submitCmsForm({
        pageId,
        pageTitle,
        formTitle,
        name,
        email,
        phone: block.includePhone ? phone : '',
        company: block.includeCompany ? company : '',
        message,
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setPhone('');
      setCompany('');
      setMessage('');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Submission received' : 'تم إرسال الطلب',
        message: lang === 'en' ? 'Saved to CMS Inbox.' : 'تم الحفظ في صندوق وارد المحتوى.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not submit form' : 'تعذر إرسال النموذج',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{formTitle}</CardTitle>
        {(block.subheadingEn || block.subheadingAr) && (
          <CardDescription>
            {lang === 'ar' ? block.subheadingAr || block.subheadingEn : block.subheadingEn}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        {submitted ? (
          <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <p className="font-semibold">
              {lang === 'en'
                ? 'Thank you! Your inquiry has been logged for our team.'
                : 'شكراً لك! تم استلام رسالتك بنجاح.'}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => setSubmitted(false)}>
              {lang === 'en' ? 'Send another message' : 'إرسال رسالة أخرى'}
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`frm-name-${block.id}`}>{lang === 'en' ? 'Full Name' : 'الاسم الكامل'}</Label>
                <Input
                  id={`frm-name-${block.id}`}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`frm-email-${block.id}`}>{lang === 'en' ? 'Email Address' : 'البريد الإلكتروني'}</Label>
                <Input
                  id={`frm-email-${block.id}`}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>
            {(block.includePhone || block.includeCompany) && (
              <div className="grid gap-4 sm:grid-cols-2">
                {block.includePhone && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`frm-phone-${block.id}`}>{lang === 'en' ? 'Phone (Egypt)' : 'رقم الهاتف'}</Label>
                    <Input
                      id={`frm-phone-${block.id}`}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+20 10..."
                    />
                  </div>
                )}
                {block.includeCompany && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`frm-company-${block.id}`}>{lang === 'en' ? 'Company / Contractor' : 'الشركة / المقاول'}</Label>
                    <Input
                      id={`frm-company-${block.id}`}
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor={`frm-msg-${block.id}`}>{lang === 'en' ? 'Project Scope / Message' : 'تفاصيل الطلب'}</Label>
              <Textarea
                id={`frm-msg-${block.id}`}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={submitting}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {submitting
                  ? lang === 'en'
                    ? 'Submitting...'
                    : 'جارٍ الإرسال...'
                  : (lang === 'ar' ? block.ctaLabelAr || block.ctaLabelEn : block.ctaLabelEn) ||
                    (lang === 'en' ? 'Submit Inquiry' : 'إرسال الطلب')}
              </span>
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export function NewsletterSubscribeWidget({
  lang,
  heading,
  subheading,
  ctaLabel,
  sourceSlug,
  compact = false,
  onPushToast,
}: {
  lang: Lang;
  heading: string;
  subheading?: string;
  ctaLabel?: string;
  sourceSlug: string;
  compact?: boolean;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Valid email required' : 'بريد إلكتروني غير صالح',
        message: lang === 'en' ? 'Enter a valid email to subscribe.' : 'يرجى إدخال بريد إلكتروني صحيح.',
      });
      return;
    }
    setSaving(true);
    try {
      await subscribeNewsletter({ email, name, sourceSlug });
      setDone(true);
      setEmail('');
      setName('');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Subscribed to newsletter' : 'تم الاشتراك في النشرة',
        message: email,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Subscription error' : 'خطأ في الاشتراك',
        message: err instanceof Error ? err.message : 'Unable to subscribe.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-primary/25 bg-accent/30">
      <CardHeader className={compact ? 'pb-3' : undefined}>
        <div className="flex items-center gap-2 text-primary">
          <Mail className="h-4 w-4" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            {lang === 'en' ? 'Newsletter' : 'النشرة البريدية'}
          </span>
        </div>
        <CardTitle className={compact ? 'text-base' : 'text-lg'}>{heading}</CardTitle>
        {subheading && <CardDescription>{subheading}</CardDescription>}
      </CardHeader>
      <CardContent>
        {done ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            {lang === 'en'
              ? 'You are subscribed! Watch your inbox for weekly Egypt construction roles.'
              : 'تم اشتراكك بنجاح! ستصلك نشرة وظائف الإنشاءات أسبوعياً.'}
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubscribe(e)}
            className={compact ? 'space-y-2.5' : 'grid gap-3 sm:grid-cols-12'}
          >
            <div className={compact ? '' : 'sm:col-span-4'}>
              <Input
                inputSize={compact ? 'sm' : 'default'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'en' ? 'Your name (optional)' : 'الاسم (اختياري)'}
              />
            </div>
            <div className={compact ? '' : 'sm:col-span-5'}>
              <Input
                inputSize={compact ? 'sm' : 'default'}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={lang === 'en' ? 'you@company.com' : 'name@company.com'}
                required
              />
            </div>
            <div className={compact ? '' : 'sm:col-span-3'}>
              <Button type="submit" size={compact ? 'sm' : 'default'} className="w-full" disabled={saving}>
                <span>
                  {saving
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جارٍ الحفظ...'
                    : ctaLabel || (lang === 'en' ? 'Subscribe' : 'اشترك')}
                </span>
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export function CmsBlocksRenderer({
  lang,
  blocks,
  pageId,
  pageTitle,
  slug,
  onNavigateTarget,
  onPushToast,
}: {
  lang: Lang;
  blocks: CmsPageBlock[];
  pageId: string;
  pageTitle: string;
  slug: string;
  onNavigateTarget?: (target: string) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  return (
    <div className="space-y-8">
      {blocks.map((block) => {
        if (block.type === 'HERO') {
          const heroImg = resolveCmsMediaUrl(block.imageUrl);
          return (
            <section
              key={block.id}
              className="relative overflow-hidden rounded-2xl border border-border bg-slate-950"
            >
              {heroImg ? (
                <img
                  src={heroImg}
                  alt={lang === 'ar' ? block.headingAr : block.headingEn}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950" />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-950/45 rtl:bg-gradient-to-l" />
              <div className="relative space-y-4 px-6 py-14 sm:px-10 sm:py-16">
                <h2 className="max-w-2xl font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  {lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn}
                </h2>
                {(block.subheadingEn || block.subheadingAr) && (
                  <p className="max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
                    {lang === 'ar' ? block.subheadingAr || block.subheadingEn : block.subheadingEn}
                  </p>
                )}
                {(block.ctaLabelEn || block.ctaLabelAr) && (
                  <div className="pt-1">
                    <Button onClick={() => onNavigateTarget?.(block.ctaTarget || 'phase5')}>
                      <span>
                        {lang === 'ar' ? block.ctaLabelAr || block.ctaLabelEn : block.ctaLabelEn}
                      </span>
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
            </section>
          );
        }

        if (block.type === 'COLUMNS') {
          const cols = block.columns.slice(0, block.columnsCount === 2 ? 2 : 3);
          return (
            <section key={block.id} className="space-y-4">
              {(block.headingEn || block.headingAr) && (
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
                  {lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn}
                </h2>
              )}
              <div
                className={`grid gap-4 ${
                  block.columnsCount === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
                }`}
              >
                {cols.map((col) => (
                  <Card key={col.id}>
                    <CardContent className="space-y-3 p-5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
                        <CmsIconRenderer name={col.iconName} className="h-5 w-5" />
                      </div>
                      <h3 className="font-display text-base font-semibold text-foreground">
                        {lang === 'ar' ? col.titleAr || col.titleEn : col.titleEn}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {lang === 'ar' ? col.textAr || col.textEn : col.textEn}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          );
        }

        if (block.type === 'ICON_FEATURE') {
          return (
            <Card key={block.id}>
              <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-accent text-primary">
                  <CmsIconRenderer name={block.iconName} className="h-6 w-6" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-bold text-foreground">
                    {lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                    {lang === 'ar' ? block.bodyAr || block.bodyEn : block.bodyEn}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        }

        if (block.type === 'TEXT') {
          return (
            <section key={block.id} className="rounded-xl border border-border bg-card p-6 space-y-3">
              {(block.headingEn || block.headingAr) && (
                <h2 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn}
                </h2>
              )}
              <div className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line sm:text-base">
                {lang === 'ar' ? block.bodyAr || block.bodyEn : block.bodyEn}
              </div>
            </section>
          );
        }

        if (block.type === 'IMAGE') {
          const imgSrc = resolveCmsMediaUrl(block.imageUrl);
          return (
            <figure
              key={block.id}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              {imgSrc && (
                <img
                  src={imgSrc}
                  alt={lang === 'ar' ? block.captionAr || block.captionEn : block.captionEn}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-full object-cover"
                />
              )}
              {(block.captionEn || block.captionAr) && (
                <figcaption className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
                  {lang === 'ar' ? block.captionAr || block.captionEn : block.captionEn}
                </figcaption>
              )}
            </figure>
          );
        }

        if (block.type === 'SLIDES') {
          return (
            <SlideCarouselBlock
              key={block.id}
              lang={lang}
              block={block}
              onNavigateTarget={onNavigateTarget}
            />
          );
        }

        if (block.type === 'FORM') {
          return (
            <CmsLeadFormBlock
              key={block.id}
              lang={lang}
              block={block}
              pageId={pageId}
              pageTitle={pageTitle}
              onPushToast={onPushToast}
            />
          );
        }

        if (block.type === 'NEWSLETTER') {
          return (
            <NewsletterSubscribeWidget
              key={block.id}
              lang={lang}
              heading={
                (lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn) ||
                (lang === 'en' ? 'Subscribe to Updates' : 'اشترك في النشرة')
              }
              subheading={lang === 'ar' ? block.subheadingAr || block.subheadingEn : block.subheadingEn}
              ctaLabel={lang === 'ar' ? block.ctaLabelAr || block.ctaLabelEn : block.ctaLabelEn}
              sourceSlug={slug}
              onPushToast={onPushToast}
            />
          );
        }

        if (block.type === 'YOUTUBE') {
          const embedUrl = getYouTubeEmbedUrl(block.youtubeUrl);
          return (
            <Card key={block.id}>
              {(block.headingEn || block.headingAr) && (
                <CardHeader>
                  <div className="flex items-center gap-2 text-primary">
                    <Youtube className="h-4 w-4" aria-hidden="true" />
                    <span className="text-xs font-semibold uppercase tracking-wider">YouTube</span>
                  </div>
                  <CardTitle>{lang === 'ar' ? block.headingAr || block.headingEn : block.headingEn}</CardTitle>
                </CardHeader>
              )}
              <CardContent className={block.headingEn || block.headingAr ? 'space-y-2' : 'space-y-2 p-4'}>
                {embedUrl ? (
                  <div className="aspect-video w-full overflow-hidden rounded-lg border border-border bg-black">
                    <iframe
                      src={embedUrl}
                      title={block.headingEn || 'YouTube video player'}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-border bg-secondary/40 p-4 text-xs text-muted-foreground">
                    {lang === 'en'
                      ? 'Add a valid youtube.com or youtu.be link in CMS Editor to display this video.'
                      : 'أضف رابط يوتيوب صحيحاً في المحرر لعرض الفيديو هنا.'}
                  </div>
                )}
                {(block.captionEn || block.captionAr) && (
                  <p className="text-xs text-muted-foreground">
                    {lang === 'ar' ? block.captionAr || block.captionEn : block.captionEn}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        }

        return null;
      })}
    </div>
  );
}

export function CmsPagePublicView({
  lang,
  page,
  onNavigateTarget,
  onPushToast,
}: {
  lang: Lang;
  page: CmsPageDoc;
  onNavigateTarget: (target: string) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const title = lang === 'ar' ? page.titleAr || page.titleEn : page.titleEn;
  const excerpt = lang === 'ar' ? page.excerptAr || page.excerptEn : page.excerptEn;

  return (
    <article className="space-y-8">
      <div className="space-y-3 border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <StatusMarker tone="featured">{page.category || 'Page'}</StatusMarker>
          <span>·</span>
          <span>{page.authorName}</span>
          <span>·</span>
          <span className="font-mono">/{page.slug}</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {title}
        </h1>
        {excerpt && <p className="max-w-3xl text-base text-muted-foreground">{excerpt}</p>}
      </div>

      <CmsBlocksRenderer
        lang={lang}
        blocks={page.blocks}
        pageId={page.id}
        pageTitle={page.titleEn}
        slug={page.slug}
        onNavigateTarget={onNavigateTarget}
        onPushToast={onPushToast}
      />

      {page.showSocialShare && (
        <SocialShareBar
          lang={lang}
          title={title}
          slug={page.slug}
          summary={excerpt}
          onPushToast={onPushToast}
        />
      )}
    </article>
  );
}

export function BlogPublicSection({
  lang,
  posts,
  blogSettings,
  onNavigateTarget,
  onPushToast,
}: {
  lang: Lang;
  posts: CmsPageDoc[];
  blogSettings: BlogSettingsConfig;
  onNavigateTarget: (target: string) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [pageIdx, setPageIdx] = useState(1);

  const publishedPosts = useMemo(
    () => posts.filter((p) => p.kind === 'POST' && p.status === 'PUBLISHED'),
    [posts]
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of publishedPosts) {
      const cat = post.category || 'General';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [publishedPosts]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publishedPosts.filter((p) => {
      if (selectedCategory !== 'ALL' && (p.category || 'General') !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.titleEn.toLowerCase().includes(q) ||
        p.titleAr.toLowerCase().includes(q) ||
        p.excerptEn.toLowerCase().includes(q) ||
        p.excerptAr.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [publishedPosts, search, selectedCategory]);

  const perPage = Math.max(2, blogSettings.postsPerPage || 6);
  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / perPage));
  const safePage = Math.min(pageIdx, totalPages);
  const pagedPosts = filteredPosts.slice((safePage - 1) * perPage, safePage * perPage);

  const activePost = useMemo(
    () => publishedPosts.find((p) => p.id === activePostId) ?? null,
    [publishedPosts, activePostId]
  );

  const sidebarYoutubeEmbed = getYouTubeEmbedUrl(blogSettings.sidebarYoutubeUrl);
  const activePostYoutubeEmbed = activePost ? getYouTubeEmbedUrl(activePost.youtubeUrl) : null;

  const sidebarNode = blogSettings.showSidebar && (
    <aside
      aria-label={lang === 'en' ? 'Blog sidebar' : 'الشريط الجانبي للمدونة'}
      className={`space-y-5 lg:col-span-4 ${
        blogSettings.sidebarPosition === 'left' ? 'lg:order-1' : 'lg:order-2'
      }`}
    >
      {blogSettings.sidebarShowSearch && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              {lang === 'en' ? 'Search Articles' : 'البحث في المقالات'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                inputSize="sm"
                className="ps-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setActivePostId(null);
                  setPageIdx(1);
                }}
                placeholder={lang === 'en' ? 'Search BIM, safety, salary...' : 'ابحث عن السلامة، الهندسة...'}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {blogSettings.sidebarShowCategories && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              {lang === 'en' ? 'Categories' : 'تصنيفات المدونة'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('ALL');
                setActivePostId(null);
                setPageIdx(1);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedCategory === 'ALL'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-foreground hover:bg-secondary'
              }`}
            >
              <span>{lang === 'en' ? 'All Topics' : 'جميع المواضيع'}</span>
              <span className="font-mono">{publishedPosts.length}</span>
            </button>
            {categories.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setActivePostId(null);
                  setPageIdx(1);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedCategory === cat
                    ? 'bg-primary text-primary-foreground'
                    : 'text-foreground hover:bg-secondary'
                }`}
              >
                <span>{cat}</span>
                <span className="font-mono">{count}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {blogSettings.sidebarShowRecent && publishedPosts.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              {lang === 'en' ? 'Recent Articles' : 'أحدث المقالات'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {publishedPosts.slice(0, 4).map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => setActivePostId(post.id)}
                className="block w-full rounded-lg border border-border bg-secondary/30 p-2.5 text-start transition-colors hover:border-primary/50"
              >
                <p className="text-xs font-semibold text-foreground">
                  {lang === 'ar' ? post.titleAr || post.titleEn : post.titleEn}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {post.category} · {post.authorName}
                </p>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {blogSettings.sidebarShowYoutube && sidebarYoutubeEmbed && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-primary">
              <Youtube className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider">YouTube</span>
            </div>
            <CardTitle className="text-sm">
              {lang === 'ar'
                ? blogSettings.sidebarYoutubeTitleAr || blogSettings.sidebarYoutubeTitleEn
                : blogSettings.sidebarYoutubeTitleEn}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="aspect-video w-full overflow-hidden rounded-lg border border-border bg-black">
              <iframe
                src={sidebarYoutubeEmbed}
                title={blogSettings.sidebarYoutubeTitleEn || 'Featured YouTube video'}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {blogSettings.sidebarShowNewsletter && (
        <NewsletterSubscribeWidget
          lang={lang}
          compact
          heading={lang === 'en' ? 'Weekly Industry Digest' : 'النشرة الأسبوعية'}
          subheading={
            lang === 'en'
              ? 'Get Egypt construction career guides and salary alerts.'
              : 'احصل على أدلة الرواتب ووظائف الإنشاءات في مصر.'
          }
          sourceSlug="blog-sidebar"
          onPushToast={onPushToast}
        />
      )}
    </aside>
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-border pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          {lang === 'en' ? 'BuildHire Editorial & Career Insights' : 'مدونة بيلد هاير المهنية'}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {lang === 'ar'
            ? blogSettings.blogTitleAr || blogSettings.blogTitleEn
            : blogSettings.blogTitleEn}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {lang === 'ar'
            ? blogSettings.blogSubtitleAr || blogSettings.blogSubtitleEn
            : blogSettings.blogSubtitleEn}
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div
          className={`space-y-6 ${
            blogSettings.showSidebar
              ? blogSettings.sidebarPosition === 'left'
                ? 'lg:col-span-8 lg:order-2'
                : 'lg:col-span-8 lg:order-1'
              : 'lg:col-span-12'
          }`}
        >
          {activePost ? (
            <article className="space-y-6">
              <Button size="sm" variant="outline" onClick={() => setActivePostId(null)}>
                <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                <span>{lang === 'en' ? 'Back to All Articles' : 'العودة لجميع المقالات'}</span>
              </Button>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <StatusMarker tone="featured">{activePost.category || 'Article'}</StatusMarker>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    {activePost.authorName}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {lang === 'en' ? 'Published' : 'منشور'}
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {lang === 'ar' ? activePost.titleAr || activePost.titleEn : activePost.titleEn}
                </h2>
                <p className="text-sm text-muted-foreground sm:text-base">
                  {lang === 'ar' ? activePost.excerptAr || activePost.excerptEn : activePost.excerptEn}
                </p>
              </div>

              {resolveCmsMediaUrl(activePost.featuredImageUrl) && (
                <div className="overflow-hidden rounded-xl border border-border">
                  <img
                    src={resolveCmsMediaUrl(activePost.featuredImageUrl)}
                    alt={lang === 'ar' ? activePost.titleAr : activePost.titleEn}
                    referrerPolicy="no-referrer"
                    className="max-h-[380px] w-full object-cover"
                  />
                </div>
              )}

              {activePostYoutubeEmbed && (
                <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
                  <iframe
                    src={activePostYoutubeEmbed}
                    title={activePost.titleEn}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              )}

              <CmsBlocksRenderer
                lang={lang}
                blocks={activePost.blocks}
                pageId={activePost.id}
                pageTitle={activePost.titleEn}
                slug={activePost.slug}
                onNavigateTarget={onNavigateTarget}
                onPushToast={onPushToast}
              />

              {(blogSettings.enableSocialShare || activePost.showSocialShare) && (
                <SocialShareBar
                  lang={lang}
                  title={lang === 'ar' ? activePost.titleAr || activePost.titleEn : activePost.titleEn}
                  slug={activePost.slug}
                  summary={lang === 'ar' ? activePost.excerptAr : activePost.excerptEn}
                  onPushToast={onPushToast}
                />
              )}
            </article>
          ) : pagedPosts.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={lang === 'en' ? 'No articles matched your filter' : 'لا توجد مقالات مطابقة'}
              description={
                lang === 'en'
                  ? 'Clear search terms or add a new post in Admin & CMS.'
                  : 'امسح كلمات البحث أو أنشئ مقالاً جديداً من لوحة الإدارة.'
              }
            />
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2">
                {pagedPosts.map((post) => {
                  const thumb = resolveCmsMediaUrl(post.featuredImageUrl);
                  const postTitle = lang === 'ar' ? post.titleAr || post.titleEn : post.titleEn;
                  const postExcerpt = lang === 'ar' ? post.excerptAr || post.excerptEn : post.excerptEn;
                  const postUrl = sanitizeSafeUrl(`/#cms-${post.slug}`);

                  return (
                    <Card key={post.id} className="flex flex-col justify-between overflow-hidden">
                      <div>
                        {thumb && (
                          <div className="aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                            <img
                              src={thumb}
                              alt={postTitle}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                            />
                          </div>
                        )}
                        <CardHeader className="pb-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                            <StatusMarker tone="featured">{post.category || 'Article'}</StatusMarker>
                            <span>{post.authorName}</span>
                          </div>
                          <CardTitle className="text-lg leading-snug">{postTitle}</CardTitle>
                        </CardHeader>
                        <CardContent className="pt-0">
                          <p className="text-xs leading-relaxed text-muted-foreground">{postExcerpt}</p>
                        </CardContent>
                      </div>
                      <CardContent className="flex items-center justify-between border-t border-border pt-3">
                        <Button size="sm" variant="default" onClick={() => setActivePostId(post.id)}>
                          <span>{lang === 'en' ? 'Read Article' : 'قراءة المقال'}</span>
                          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                        </Button>
                        {blogSettings.enableSocialShare && postUrl && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setActivePostId(post.id);
                            }}
                          >
                            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{lang === 'en' ? 'Share' : 'مشاركة'}</span>
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                  <span>
                    {lang === 'en' ? `Page ${safePage} of ${totalPages}` : `الصفحة ${safePage} من ${totalPages}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={safePage <= 1}
                      onClick={() => setPageIdx((p) => Math.max(1, p - 1))}
                    >
                      {lang === 'en' ? 'Previous' : 'السابق'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={safePage >= totalPages}
                      onClick={() => setPageIdx((p) => Math.min(totalPages, p + 1))}
                    >
                      {lang === 'en' ? 'Next' : 'التالي'}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {sidebarNode}
      </div>
    </div>
  );
}
