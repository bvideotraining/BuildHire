import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, QrCode, Share2 } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { recordShareEvent, type JobDoc, type SharePlatform } from '../../lib/jobsFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';

interface SocialShareStudioProps {
  lang: Lang;
  job: JobDoc;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onShareLogged?: () => void;
}

type CardAspect = 'square' | 'story';

function buildUtmUrl(job: JobDoc, platform: SharePlatform): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://buildhire.app';
  const params = new URLSearchParams({
    job: job.slug,
    utm_source: platform.toLowerCase(),
    utm_medium: 'social',
    utm_campaign: `job_${job.id}`,
  });
  return `${origin}/?${params.toString()}`;
}

export function SocialShareStudio({
  lang,
  job,
  onPushToast,
  onShareLogged,
}: SocialShareStudioProps) {
  const { user } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [aspect, setAspect] = useState<CardAspect>('square');
  const [rendering, setRendering] = useState(false);

  const logEvent = async (platform: SharePlatform) => {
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
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(80, 90, 140, 10);

      // Brand Header
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 44px "Outfit", sans-serif';
      ctx.fillText('BuildHire', 80, 170);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('CONSTRUCTION & SITE-OFFICE CAREERS', 80, 215);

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
        ctx.fillStyle = '#EA580C';
        ctx.fillRect(130, boxY + 55, 230, 44);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('URGENT HIRING', 152, boxY + 85);
      }

      // Wrapped Job Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 54px "Outfit", sans-serif';
      const titleYStart = job.isUrgent ? boxY + 170 : boxY + 110;
      const words = job.title.split(' ');
      let line = '';
      let y = titleYStart;
      const maxWidth = width - 260;
      for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;
        if (ctx.measureText(testLine).width > maxWidth && line) {
          ctx.fillText(line, 130, y);
          line = word;
          y += 68;
        } else {
          line = testLine;
        }
      }
      if (line) {
        ctx.fillText(line, 130, y);
        y += 74;
      }

      // Company & Location
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(job.companyName, 130, y + 10);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${job.siteLocation}, ${job.country}  ·  ${job.employmentType.replace('_', ' ')}`, 130, y + 65);

      // Salary Figure
      ctx.fillStyle = '#FB923C';
      ctx.font = '700 40px "JetBrains Mono", monospace';
      ctx.fillText(
        `${job.salaryMin.toLocaleString()} – ${job.salaryMax.toLocaleString()} ${job.salaryCurrency}/mo`,
        130,
        y + 140
      );

      // Logistics Highlights
      const perks: string[] = [];
      if (job.accommodationProvided) perks.push('Accommodation Included');
      if (job.transportProvided) perks.push('Site Transport Included');
      if (perks.length > 0) {
        ctx.fillStyle = '#4ADE80';
        ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(perks.join('  ·  '), 130, y + 195);
      }

      // QR Code Block
      const shareUrl = buildUtmUrl(job, aspect === 'story' ? 'SNAPCHAT' : 'INSTAGRAM');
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
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(80, footerY, 200, 200);
          ctx.drawImage(img, 90, footerY + 10, 180, 180);

          ctx.fillStyle = '#F8FAFC';
          ctx.font = '700 32px "Outfit", sans-serif';
          ctx.fillText('Scan to Apply on BuildHire', 310, footerY + 75);

          ctx.fillStyle = '#94A3B8';
          ctx.font = '400 24px "JetBrains Mono", monospace';
          ctx.fillText(`UTM Tracked · ${job.slug.slice(0, 34)}`, 310, footerY + 125);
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
  }, [job, aspect]);

  const handleDirectShare = (platform: SharePlatform) => {
    const utmUrl = buildUtmUrl(job, platform);
    const shareText = `${job.title} at ${job.companyName} (${job.siteLocation}, ${job.country}) — Apply on BuildHire`;

    void logEvent(platform);

    let targetUrl = '';
    switch (platform) {
      case 'FACEBOOK':
        targetUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(utmUrl)}`;
        break;
      case 'X':
        targetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(utmUrl)}`;
        break;
      case 'LINKEDIN':
        targetUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(utmUrl)}`;
        break;
      case 'TELEGRAM':
        targetUrl = `https://t.me/share/url?url=${encodeURIComponent(utmUrl)}&text=${encodeURIComponent(shareText)}`;
        break;
      case 'WHATSAPP':
        targetUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${utmUrl}`)}`;
        break;
      default:
        break;
    }

    if (targetUrl) {
      const link = document.createElement('a');
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? `Shared via ${platform}` : `تمت المشاركة عبر ${platform}`,
        message: `utm_source=${platform.toLowerCase()}`,
      });
    }
  };

  const handleCopyLink = async () => {
    const utmUrl = buildUtmUrl(job, 'COPY_LINK');
    try {
      await navigator.clipboard.writeText(utmUrl);
      void logEvent('COPY_LINK');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'UTM link copied' : 'تم نسخ الرابط المتتبع',
        message: utmUrl.slice(0, 64),
      });
    } catch {
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Share URL ready' : 'رابط المشاركة',
        message: utmUrl,
      });
    }
  };

  const handleWebShare = async (platform: SharePlatform = 'WEB_SHARE') => {
    const utmUrl = buildUtmUrl(job, platform);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${job.title} — ${job.companyName}`,
          text: `${job.siteLocation}, ${job.country}`,
          url: utmUrl,
        });
        void logEvent(platform);
        return;
      } catch {
        // User cancelled or fallback to download
      }
    }
    handleDownloadCard(platform);
  };

  const handleDownloadCard = (platform?: SharePlatform) => {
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

  const directChannels: { id: SharePlatform; label: string }[] = [
    { id: 'FACEBOOK', label: 'Facebook' },
    { id: 'X', label: 'X' },
    { id: 'LINKEDIN', label: 'LinkedIn' },
    { id: 'TELEGRAM', label: 'Telegram' },
    { id: 'WHATSAPP', label: 'WhatsApp' },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>
            {lang === 'en'
              ? 'Social Sharing & Branded Story Card Generator'
              : 'المشاركة الاجتماعية وتوليد بطاقات القصص'}
          </span>
        </CardTitle>
        <CardDescription>
          {lang === 'en'
            ? 'Official UTM-tracked share links plus 1080×1080 & 1080×1920 PNG cards with QR code for Instagram and Snapchat.'
            : 'روابط مشاركة مزودة بتتبع UTM مع بطاقات 1080×1080 و 1080×1920 ورمز QR لإنستغرام وسناب شات.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {directChannels.map((ch) => (
            <Button
              key={ch.id}
              size="sm"
              variant="outline"
              onClick={() => handleDirectShare(ch.id)}
            >
              {ch.label}
            </Button>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleWebShare('INSTAGRAM')}
          >
            Instagram
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleWebShare('SNAPCHAT')}
          >
            Snapchat
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void handleCopyLink()}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Copy UTM Link' : 'نسخ الرابط'}</span>
          </Button>
        </div>

        <div className="rounded-lg border border-border bg-secondary/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
              <button
                type="button"
                onClick={() => setAspect('square')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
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
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  aspect === 'story'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                1080×1920 (Story / Snap)
              </button>
            </div>

            <Button size="sm" onClick={() => handleDownloadCard()} disabled={rendering}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {lang === 'en' ? 'Download Share PNG' : 'تحميل بطاقة PNG'}
              </span>
            </Button>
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
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <QrCode className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>
              {lang === 'en'
                ? 'QR code links directly to this posting with UTM source attribution.'
                : 'يرتبط رمز QR مباشرة بهذه الوظيفة مع تتبع مصدر الزيارة UTM.'}
            </span>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
