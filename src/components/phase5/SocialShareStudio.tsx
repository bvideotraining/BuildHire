import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  QrCode,
  Ruler,
  Save,
  Share2,
  Upload,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getDropdownOptionLabel } from '../../lib/dropdownCatalog';
import { resolveLocalizedJob } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import {
  recordShareEvent,
  updateJobShareMedia,
  type JobDoc,
  type SharePlatform,
} from '../../lib/jobsFirestore';
import {
  evaluateShareImageDimensions,
  normalizeShareImageMode,
  processCustomShareImageFile,
  sanitizeShareImageUrl,
  SOCIAL_IMAGE_DIMENSION_GUIDES,
  type ShareImageMode,
} from '../../lib/jobShareMedia';
import {
  DIRECT_SOCIAL_CHANNELS,
  buildJobShareText,
  buildJobShareUrl,
  buildSocialShareTargetUrl,
  emitShareLoggedEvent,
  isPrivateDevPreviewOrigin,
} from '../../lib/socialShare';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/form-controls';
import type { ToastItem } from '../ui/feedback-data';

interface SocialShareStudioProps {
  lang: Lang;
  job: JobDoc;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onShareLogged?: () => void;
  onJobUpdated?: (job: JobDoc) => void;
  embedded?: boolean;
}

type CardAspect = 'square' | 'story';

async function dataUrlOrUrlToFile(src: string, baseName: string): Promise<File | null> {
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    const ext =
      blob.type === 'image/webp'
        ? 'webp'
        : blob.type === 'image/jpeg'
          ? 'jpg'
          : 'png';
    return new File([blob], `${baseName}.${ext}`, { type: blob.type || 'image/png' });
  } catch {
    return null;
  }
}

export function SocialShareStudio({
  lang,
  job,
  onPushToast,
  onShareLogged,
  onJobUpdated,
  embedded = false,
}: SocialShareStudioProps) {
  const { user, effectiveRole } = useAuth();
  const { dropdowns } = useSiteConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);

  const jobListForTranslation = useMemo(() => [job], [job]);
  const { translationsByJobId } = useJobTranslations(jobListForTranslation, lang);
  const localized = useMemo(
    () => resolveLocalizedJob(job, lang, translationsByJobId[job.id], dropdowns.cities),
    [job, lang, translationsByJobId, dropdowns.cities]
  );
  const localizedShareJob = useMemo(
    () => ({
      ...job,
      title: localized.title,
      companyName: localized.companyName,
      siteLocation: localized.cityLabel,
      country: localized.countryLabel,
    }),
    [job, localized]
  );

  const [aspect, setAspect] = useState<CardAspect>('square');
  const [rendering, setRendering] = useState(false);
  const [copied, setCopied] = useState(false);

  const [imageMode, setImageMode] = useState<ShareImageMode>(() =>
    normalizeShareImageMode(job.shareImageMode)
  );
  const [customImageUrl, setCustomImageUrl] = useState<string>(() =>
    sanitizeShareImageUrl(job.shareImageUrl)
  );
  const [customWidth, setCustomWidth] = useState<number>(job.shareImageWidth || 0);
  const [customHeight, setCustomHeight] = useState<number>(job.shareImageHeight || 0);
  const [processingUpload, setProcessingUpload] = useState(false);
  const [savingMedia, setSavingMedia] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    setImageMode(normalizeShareImageMode(job.shareImageMode));
    setCustomImageUrl(sanitizeShareImageUrl(job.shareImageUrl));
    setCustomWidth(job.shareImageWidth || 0);
    setCustomHeight(job.shareImageHeight || 0);
  }, [job.id, job.shareImageMode, job.shareImageUrl, job.shareImageWidth, job.shareImageHeight]);

  const canPersistToJob = Boolean(
    user &&
      user.emailVerified &&
      job.source === 'firestore' &&
      (user.uid === job.ownerUid || effectiveRole === 'ADMIN')
  );

  const persistedMode = normalizeShareImageMode(job.shareImageMode);
  const persistedUrl = sanitizeShareImageUrl(job.shareImageUrl);
  const hasUnsavedMediaChanges =
    canPersistToJob &&
    (imageMode !== persistedMode ||
      (imageMode === 'CUSTOM_IMAGE' && customImageUrl && customImageUrl !== persistedUrl));

  const sharePreviewUrl = useMemo(() => buildJobShareUrl(job, 'COPY_LINK'), [job]);
  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const customAssessment = useMemo(() => {
    if (!customImageUrl || !customWidth || !customHeight) return null;
    return evaluateShareImageDimensions(customWidth, customHeight);
  }, [customImageUrl, customWidth, customHeight]);

  const logEvent = async (platform: SharePlatform) => {
    emitShareLoggedEvent(job.id, platform);
    if (!user || !user.emailVerified) return;
    try {
      await recordShareEvent({ job, actorUid: user.uid, platform });
      onShareLogged?.();
    } catch {
      // Telemetry failure is non-blocking for sharing
    }
  };

  // Render branded 1080x1080 or 1080x1920 card onto canvas with scannable QR code
  useEffect(() => {
    if (imageMode !== 'QR_CODE') return;
    let active = true;
    const renderCard = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      setRendering(true);

      const width = 1080;
      const height = aspect === 'square' ? 1080 : 1920;
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Blueprint Slate Canvas
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, width, height);

      // Subtle Blueprint Grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= width; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y <= height; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Safety Orange Top Accent Bar
      const isRtl = lang === 'ar';
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = isRtl ? 'right' : 'left';
      const headerX = isRtl ? width - 80 : 80;
      const contentX = isRtl ? width - 130 : 130;

      ctx.fillStyle = '#EA580C';
      ctx.fillRect(isRtl ? width - 220 : 80, 90, 140, 10);

      // Brand Header
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 44px "Outfit", sans-serif';
      ctx.fillText('BuildHire', headerX, 170);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        isRtl ? 'وظائف قطاع الإنشاءات والمكاتب الهندسية' : 'CONSTRUCTION & SITE-OFFICE CAREERS',
        headerX,
        215
      );

      // Job Card Container
      const boxY = aspect === 'square' ? 280 : 420;
      const boxH = aspect === 'square' ? 500 : 880;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(80, boxY, width - 160, boxH);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(80, boxY, width - 160, boxH);

      // Urgent Tag
      if (job.isUrgent) {
        const tagW = isRtl ? 190 : 230;
        const tagRectX = isRtl ? contentX - tagW : contentX;
        ctx.fillStyle = '#EA580C';
        ctx.fillRect(tagRectX, boxY + 55, tagW, 44);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(isRtl ? 'توظيف عاجل' : 'URGENT HIRING', isRtl ? contentX - 24 : contentX + 22, boxY + 85);
      }

      // Wrapped Job Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 54px "Outfit", sans-serif';
      const titleYStart = job.isUrgent ? boxY + 170 : boxY + 110;
      const words = localized.title.split(' ');
      let line = '';
      let y = titleYStart;
      const maxWidth = width - 260;
      for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;
        if (ctx.measureText(testLine).width > maxWidth && line) {
          ctx.fillText(line, contentX, y);
          line = word;
          y += 68;
        } else {
          line = testLine;
        }
      }
      if (line) {
        ctx.fillText(line, contentX, y);
        y += 74;
      }

      // Company & Location
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(localized.companyName, contentX, y + 10);

      const employmentLabel = getDropdownOptionLabel(
        dropdowns.employmentTypes,
        job.employmentType,
        lang,
        job.employmentType.replace('_', ' ')
      );
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        `${localized.location}  ·  ${employmentLabel}`,
        contentX,
        y + 65
      );

      // Salary Figure (only when monthly package is included)
      if (job.includeMonthlyPackage !== false) {
        ctx.fillStyle = '#FB923C';
        ctx.font = '700 40px "JetBrains Mono", monospace';
        ctx.fillText(
          `${job.salaryMin.toLocaleString()} – ${job.salaryMax.toLocaleString()} ${job.salaryCurrency}/${isRtl ? 'شهرياً' : 'mo'}`,
          contentX,
          y + 140
        );
      } else {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          isRtl ? 'الباقة: يُحدد بعد المقابلة' : 'Package: Competitive / Undisclosed',
          contentX,
          y + 140
        );
      }

      // Logistics Highlights
      const perks: string[] = [];
      if (job.accommodationProvided) {
        perks.push(isRtl ? 'يشمل السكن' : 'Accommodation Included');
      }
      if (job.transportProvided) {
        perks.push(isRtl ? 'يشمل الانتقالات' : 'Site Transport Included');
      }
      if (perks.length > 0) {
        ctx.fillStyle = '#4ADE80';
        ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(perks.join('  ·  '), contentX, y + 195);
      }

      // QR Code Block
      const shareUrl = buildJobShareUrl(job, aspect === 'story' ? 'SNAPCHAT' : 'INSTAGRAM');
      try {
        const qrDataUrl = await QRCode.toDataURL(shareUrl, {
          width: 220,
          margin: 1,
          color: { dark: '#0F172A', light: '#FFFFFF' },
        });
        if (!active) return;

        const img = new Image();
        img.onload = () => {
          const footerY = height - 280;
          const qrX = isRtl ? width - 280 : 80;
          const footerTextX = isRtl ? width - 310 : 310;

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(qrX, footerY, 200, 200);
          ctx.drawImage(img, qrX + 10, footerY + 10, 180, 180);

          ctx.fillStyle = '#F8FAFC';
          ctx.font = '700 32px "Outfit", sans-serif';
          ctx.fillText(
            isRtl ? 'امسح الرمز للتقديم عبر BuildHire' : 'Scan to Apply on BuildHire',
            footerTextX,
            footerY + 75
          );

          ctx.fillStyle = '#94A3B8';
          ctx.font = '400 24px "JetBrains Mono", monospace';
          ctx.fillText(`UTM · ${job.slug.slice(0, 34)}`, footerTextX, footerY + 125);
          setRendering(false);
        };
        img.src = qrDataUrl;
      } catch {
        if (active) setRendering(false);
      }
    };

    void renderCard();
    return () => {
      active = false;
    };
  }, [job, aspect, imageMode, lang, localized, dropdowns.employmentTypes]);

  const handleSaveMediaToJob = async (
    nextMode: ShareImageMode = imageMode,
    nextUrl: string = customImageUrl,
    nextW: number = customWidth,
    nextH: number = customHeight
  ) => {
    if (!canPersistToJob) return;
    if (nextMode === 'CUSTOM_IMAGE' && !nextUrl) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Custom Image Required' : 'مطلوب صورة مخصصة',
        message:
          lang === 'en'
            ? 'Upload an image before saving Custom Image mode as the job default.'
            : 'يرجى رفع صورة قبل حفظ وضع الصورة المخصصة للإعلان.',
      });
      return;
    }

    setSavingMedia(true);
    try {
      await updateJobShareMedia(job.id, {
        shareImageMode: nextMode,
        shareImageUrl: nextMode === 'CUSTOM_IMAGE' ? nextUrl : '',
        shareImageWidth: nextMode === 'CUSTOM_IMAGE' ? nextW : 0,
        shareImageHeight: nextMode === 'CUSTOM_IMAGE' ? nextH : 0,
      });
      const updatedJob: JobDoc = {
        ...job,
        shareImageMode: nextMode,
        shareImageUrl: nextMode === 'CUSTOM_IMAGE' ? nextUrl : '',
        shareImageWidth: nextMode === 'CUSTOM_IMAGE' ? nextW : 0,
        shareImageHeight: nextMode === 'CUSTOM_IMAGE' ? nextH : 0,
      };
      onJobUpdated?.(updatedJob);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Share Media Saved' : 'تم حفظ صورة المشاركة',
        message:
          nextMode === 'CUSTOM_IMAGE'
            ? lang === 'en'
              ? 'Custom social image saved to this job post.'
              : 'تم حفظ صورة المشاركة المخصصة في إعلان الوظيفة.'
            : lang === 'en'
              ? 'Switched job post default back to QR Code Card.'
              : 'تم تعيين بطاقة رمز QR كخيار افتراضي للإعلان.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could Not Save Share Image' : 'تعذر حفظ صورة المشاركة',
        message: err instanceof Error ? err.message : 'Unable to save share media settings.',
      });
    } finally {
      setSavingMedia(false);
    }
  };

  const handleCustomUpload = async (file: File | undefined) => {
    if (!file) return;
    setProcessingUpload(true);
    try {
      const processed = await processCustomShareImageFile(file);
      setImageMode('CUSTOM_IMAGE');
      setCustomImageUrl(processed.dataUrl);
      setCustomWidth(processed.width);
      setCustomHeight(processed.height);

      if (canPersistToJob) {
        await handleSaveMediaToJob(
          'CUSTOM_IMAGE',
          processed.dataUrl,
          processed.width,
          processed.height
        );
      } else {
        onPushToast({
          tone: 'success',
          title: lang === 'en' ? 'Custom Image Loaded' : 'تم تحميل الصورة المخصصة',
          message: lang === 'en' ? processed.assessment.messageEn : processed.assessment.messageAr,
        });
      }
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Upload Failed' : 'فشل رفع الصورة',
        message: err instanceof Error ? err.message : 'Unable to process image.',
      });
    } finally {
      setProcessingUpload(false);
    }
  };

  const handleCopyLink = async () => {
    const utmUrl = buildJobShareUrl(job, 'COPY_LINK');
    try {
      await navigator.clipboard.writeText(utmUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      void logEvent('COPY_LINK');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Job link copied' : 'تم نسخ رابط الوظيفة',
        message: `${localized.title} · utm_source=copy_link`,
      });
    } catch {
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Share URL ready' : 'رابط المشاركة جاهز',
        message: utmUrl,
      });
    }
  };

  const handleWebShare = async (platform: SharePlatform = 'WEB_SHARE') => {
    const utmUrl = buildJobShareUrl(job, platform);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const sharePayload: ShareData = {
          title: `${localized.title} — ${localized.companyName}`,
          text: buildJobShareText(localizedShareJob, lang),
          url: utmUrl,
        };

        let imageSrc = '';
        if (imageMode === 'CUSTOM_IMAGE' && customImageUrl) {
          imageSrc = customImageUrl;
        } else if (imageMode === 'QR_CODE' && canvasRef.current) {
          imageSrc = canvasRef.current.toDataURL('image/png');
        }

        if (imageSrc && typeof navigator.canShare === 'function') {
          const file = await dataUrlOrUrlToFile(imageSrc, `buildhire-${job.slug}`);
          if (file && navigator.canShare({ files: [file] })) {
            sharePayload.files = [file];
          }
        }

        await navigator.share(sharePayload);
        void logEvent(platform);
        return;
      } catch {
        // User cancelled or unsupported; fall back cleanly
      }
    }
    if (platform === 'WEB_SHARE') {
      await handleCopyLink();
    } else {
      handleDownloadImage(platform);
    }
  };

  const handleDownloadImage = (platform?: SharePlatform) => {
    if (imageMode === 'CUSTOM_IMAGE') {
      if (!customImageUrl) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Upload a Custom Image First' : 'ارفع صورة مخصصة أولاً',
          message:
            lang === 'en'
              ? 'Select an image file or switch to QR Code Image mode.'
              : 'اختر صورة من جهازك أو بدّل إلى وضع بطاقة رمز QR.',
        });
        return;
      }

      if (platform) {
        void logEvent(platform);
      } else {
        void logEvent('INSTAGRAM');
      }

      const ext = customImageUrl.startsWith('data:image/webp')
        ? 'webp'
        : customImageUrl.startsWith('data:image/jpeg')
          ? 'jpg'
          : 'png';
      const a = document.createElement('a');
      a.href = customImageUrl;
      a.download = `buildhire-${job.slug}-custom.${ext}`;
      a.click();

      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Custom Share Image Downloaded' : 'تم تحميل صورة المشاركة المخصصة',
        message: lang === 'en' ? 'Ready for your social post.' : 'جاهزة للنشر عبر التواصل الاجتماعي.',
      });
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    if (platform) {
      void logEvent(platform);
    } else {
      void logEvent(aspect === 'story' ? 'SNAPCHAT' : 'INSTAGRAM');
    }

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `buildhire-${job.slug}-${aspect === 'square' ? '1080x1080' : '1080x1920'}.png`;
    a.click();

    onPushToast({
      tone: 'success',
      title:
        lang === 'en'
          ? `Downloaded ${aspect === 'square' ? '1080×1080' : '1080×1920'} Card`
          : 'تم تحميل بطاقة المشاركة',
      message: lang === 'en' ? 'Ready for Instagram & Snapchat' : 'جاهزة للنشر على إنستغرام وسناب شات',
    });
  };

  const isDevOrigin = useMemo(() => isPrivateDevPreviewOrigin(), []);

  const body = (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            readOnly
            value={sharePreviewUrl}
            aria-label={lang === 'en' ? 'Tracked job share URL' : 'رابط مشاركة الوظيفة'}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 font-mono text-xs text-muted-foreground"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="shrink-0 whitespace-nowrap"
            onClick={() => void handleCopyLink()}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {copied
                ? lang === 'en'
                  ? 'Copied'
                  : 'تم النسخ'
                : lang === 'en'
                  ? 'Copy Job Link'
                  : 'نسخ الرابط'}
            </span>
          </Button>
        </div>
        {isDevOrigin && (
          <p className="text-[11px] text-muted-foreground">
            {lang === 'en'
              ? 'Public share link uses the open preview host so external recipients can open it directly.'
              : 'يستخدم رابط المشاركة النطاق العام المفتوح ليتمكن أي متقدم من فتحه مباشرة.'}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {DIRECT_SOCIAL_CHANNELS.map((ch) => {
          const href = buildSocialShareTargetUrl(ch.id, localizedShareJob, undefined, lang);
          return (
            <a
              key={ch.id}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void logEvent(ch.id);
                onPushToast({
                  tone: 'success',
                  title: lang === 'en' ? `Sharing on ${ch.label}` : `جاري المشاركة عبر ${ch.label}`,
                  message: `${localized.title} · utm_source=${ch.id.toLowerCase()}`,
                });
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-secondary/60"
            >
              <span>{ch.label}</span>
              <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
            </a>
          );
        })}

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="shrink-0 whitespace-nowrap"
          onClick={() => void handleWebShare('INSTAGRAM')}
        >
          Instagram
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="shrink-0 whitespace-nowrap"
          onClick={() => void handleWebShare('SNAPCHAT')}
        >
          Snapchat
        </Button>
        {supportsNativeShare && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0 whitespace-nowrap"
            onClick={() => void handleWebShare('WEB_SHARE')}
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Device Share' : 'مشاركة الجهاز'}</span>
          </Button>
        )}
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setImageMode('QR_CODE')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                imageMode === 'QR_CODE'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'QR Code Image' : 'بطاقة رمز QR'}</span>
            </button>
            <button
              type="button"
              onClick={() => setImageMode('CUSTOM_IMAGE')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                imageMode === 'CUSTOM_IMAGE'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Custom Image' : 'صورة مخصصة'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="shrink-0 whitespace-nowrap"
              onClick={() => setShowGuide((prev) => !prev)}
            >
              <Ruler className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{lang === 'en' ? 'Dimension Guide' : 'دليل المقاسات'}</span>
            </Button>
            {hasUnsavedMediaChanges && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingMedia}
                onClick={() => void handleSaveMediaToJob()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {savingMedia
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جاري الحفظ...'
                    : lang === 'en'
                      ? 'Save Default'
                      : 'حفظ كافتراضي'}
                </span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              onClick={() => handleDownloadImage()}
              disabled={imageMode === 'QR_CODE' ? rendering : !customImageUrl}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {imageMode === 'CUSTOM_IMAGE'
                  ? lang === 'en'
                    ? 'Download Custom Image'
                    : 'تحميل الصورة المخصصة'
                  : lang === 'en'
                    ? 'Download Share PNG'
                    : 'تحميل بطاقة PNG'}
              </span>
            </Button>
          </div>
        </div>

        {(showGuide || imageMode === 'CUSTOM_IMAGE') && (
          <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-3">
            {SOCIAL_IMAGE_DIMENSION_GUIDES.map((guide) => (
              <div key={guide.id} className="space-y-0.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {lang === 'en' ? guide.titleEn : guide.titleAr}
                  </span>
                  <span className="font-mono text-[11px] text-primary">
                    {guide.aspectRatioLabel}
                  </span>
                </div>
                <p className="font-mono text-[11px] font-semibold tabular-nums text-foreground">
                  {guide.recommendedWidth} × {guide.recommendedHeight} px
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {lang === 'en' ? guide.platformsEn : guide.platformsAr}
                </p>
              </div>
            ))}
          </div>
        )}

        {imageMode === 'QR_CODE' ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
                <button
                  type="button"
                  onClick={() => setAspect('square')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    aspect === 'square'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  1080×1080 (Instagram)
                </button>
                <button
                  type="button"
                  onClick={() => setAspect('story')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    aspect === 'story'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  1080×1920 (Story / Snap)
                </button>
              </div>
            </div>

            <div className="flex justify-center overflow-hidden rounded-lg border border-border bg-slate-950 p-3">
              <canvas
                ref={canvasRef}
                className={
                  aspect === 'square'
                    ? 'h-56 w-56 rounded-md object-contain'
                    : 'h-72 w-40 rounded-md object-contain'
                }
              />
            </div>
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <QrCode className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'QR code links directly to this posting with UTM source attribution.'
                  : 'يرتبط رمز QR مباشرة بهذه الوظيفة مع تتبع مصدر الزيارة UTM.'}
              </span>
            </p>
          </>
        ) : (
          <div className="space-y-3">
            <input
              ref={customInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = '';
                void handleCustomUpload(file);
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={processingUpload}
                onClick={() => customInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {processingUpload
                    ? lang === 'en'
                      ? 'Processing Image...'
                      : 'جاري معالجة الصورة...'
                    : customImageUrl
                      ? lang === 'en'
                        ? 'Upload Different Image'
                        : 'رفع صورة أخرى'
                      : lang === 'en'
                        ? 'Upload Custom Share Image'
                        : 'رفع صورة مخصصة للمشاركة'}
                </span>
              </Button>
              <span className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'PNG, JPG, WebP · Max 5 MB' : 'PNG / JPG / WebP · حد أقصى 5 MB'}
              </span>
            </div>

            {customImageUrl ? (
              <div className="space-y-2">
                <div className="flex justify-center overflow-hidden rounded-lg border border-border bg-slate-950 p-3">
                  <img
                    src={customImageUrl}
                    alt={`${localized.title} custom share image`}
                    referrerPolicy="no-referrer"
                    className="max-h-72 max-w-full rounded-md object-contain"
                  />
                </div>
                {customAssessment && (
                  <p
                    className={`text-[11px] ${
                      customAssessment.status === 'LOW_RES'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {lang === 'en' ? customAssessment.messageEn : customAssessment.messageAr}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border bg-card px-4 py-8 text-center text-xs text-muted-foreground">
                {lang === 'en'
                  ? 'Upload a graphic matching one of the dimension presets above (e.g. 1080×1080 or 1200×630) to use instead of the QR code card.'
                  : 'ارفع تصميماً بأحد المقاسات الموصى بها أعلاه (مثل 1080×1080 أو 1200×630) لاستبدال بطاقة رمز QR.'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return body;
  }

  return (
    <Card id="social-share-studio">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>
            {lang === 'en'
              ? 'Social Sharing & Visual Card Studio'
              : 'المشاركة الاجتماعية واستوديو بطاقات الإعلان'}
          </span>
        </CardTitle>
        <CardDescription>
          {lang === 'en'
            ? 'Official UTM-tracked share links plus QR Code Card or Custom Uploaded Social Image with dimension guidance.'
            : 'روابط مشاركة بتتبع UTM مع بطاقة رمز QR أو صورة مخصصة للمشاركة مع دليل المقاسات.'}
        </CardDescription>
      </CardHeader>

      <CardContent>{body}</CardContent>
    </Card>
  );
}
