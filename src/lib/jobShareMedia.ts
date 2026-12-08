import type { Lang } from '../data/productPlan';

export type ShareImageMode = 'QR_CODE' | 'CUSTOM_IMAGE';

export interface SocialDimensionPreset {
  id: 'square' | 'landscape' | 'story';
  recommendedWidth: number;
  recommendedHeight: number;
  aspectRatioLabel: string;
  targetRatio: number;
  minWidth: number;
  minHeight: number;
  titleEn: string;
  titleAr: string;
  platformsEn: string;
  platformsAr: string;
}

export const SOCIAL_IMAGE_DIMENSION_GUIDES: readonly SocialDimensionPreset[] = [
  {
    id: 'square',
    recommendedWidth: 1080,
    recommendedHeight: 1080,
    aspectRatioLabel: '1:1',
    targetRatio: 1,
    minWidth: 600,
    minHeight: 600,
    titleEn: 'Square Post',
    titleAr: 'منشور مربع',
    platformsEn: 'Instagram Feed, Facebook, LinkedIn',
    platformsAr: 'إنستغرام، فيسبوك، لينكدإن',
  },
  {
    id: 'landscape',
    recommendedWidth: 1200,
    recommendedHeight: 630,
    aspectRatioLabel: '1.91:1',
    targetRatio: 1200 / 630,
    minWidth: 800,
    minHeight: 418,
    titleEn: 'Landscape Feed Card',
    titleAr: 'بطاقة أفقية',
    platformsEn: 'LinkedIn, X (Twitter), Facebook Link',
    platformsAr: 'لينكدإن، إكس، فيسبوك',
  },
  {
    id: 'story',
    recommendedWidth: 1080,
    recommendedHeight: 1920,
    aspectRatioLabel: '9:16',
    targetRatio: 1080 / 1920,
    minWidth: 720,
    minHeight: 1280,
    titleEn: 'Vertical Story',
    titleAr: 'قصة عمودية (ستوري)',
    platformsEn: 'Instagram Story, Snapchat, WhatsApp Status',
    platformsAr: 'قصص إنستغرام، سناب شات، حالة واتساب',
  },
] as const;

export const MAX_CUSTOM_SHARE_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_CUSTOM_SHARE_IMAGE_DATA_URL_CHARS = 240_000;

export type DimensionMatchStatus = 'IDEAL' | 'COMPATIBLE' | 'LOW_RES';

export interface ShareImageDimensionAssessment {
  width: number;
  height: number;
  closestPreset: SocialDimensionPreset;
  aspectRatioText: string;
  status: DimensionMatchStatus;
  messageEn: string;
  messageAr: string;
}

export function sanitizeShareImageUrl(rawUrl: string | undefined): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 250_000) return '';
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return trimmed;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function normalizeShareImageMode(rawMode: unknown): ShareImageMode {
  return rawMode === 'CUSTOM_IMAGE' ? 'CUSTOM_IMAGE' : 'QR_CODE';
}

export function evaluateShareImageDimensions(
  width: number,
  height: number
): ShareImageDimensionAssessment {
  const safeW = Math.max(1, Math.round(Number(width) || 1));
  const safeH = Math.max(1, Math.round(Number(height) || 1));
  const ratio = safeW / safeH;

  let closest = SOCIAL_IMAGE_DIMENSION_GUIDES[0];
  let bestDelta = Math.abs(ratio - closest.targetRatio);
  for (const preset of SOCIAL_IMAGE_DIMENSION_GUIDES) {
    const delta = Math.abs(ratio - preset.targetRatio);
    if (delta < bestDelta) {
      bestDelta = delta;
      closest = preset;
    }
  }

  const ratioDisplay =
    Math.abs(ratio - 1) < 0.05
      ? '1:1'
      : Math.abs(ratio - 1200 / 630) < 0.08
        ? '1.91:1'
        : Math.abs(ratio - 16 / 9) < 0.08
          ? '16:9'
          : Math.abs(ratio - 9 / 16) < 0.08
            ? '9:16'
            : Math.abs(ratio - 4 / 5) < 0.06
              ? '4:5'
              : `${ratio.toFixed(2)}:1`;

  const ratioMatchesPreset = bestDelta / closest.targetRatio <= 0.12;
  const meetsRecommendedSize =
    safeW >= closest.minWidth && safeH >= closest.minHeight;
  const isTooSmall = safeW < 500 || safeH < 300;

  if (isTooSmall || !meetsRecommendedSize) {
    return {
      width: safeW,
      height: safeH,
      closestPreset: closest,
      aspectRatioText: ratioDisplay,
      status: 'LOW_RES',
      messageEn: `${safeW}×${safeH} px (${ratioDisplay}) — below recommended ${closest.recommendedWidth}×${closest.recommendedHeight} px for ${closest.titleEn}; image may appear soft on social feeds.`,
      messageAr: `${safeW}×${safeH} بكسل (${ratioDisplay}) — أقل من المقاس الموصى به ${closest.recommendedWidth}×${closest.recommendedHeight} بكسل لـ ${closest.titleAr}.`,
    };
  }

  if (ratioMatchesPreset) {
    return {
      width: safeW,
      height: safeH,
      closestPreset: closest,
      aspectRatioText: ratioDisplay,
      status: 'IDEAL',
      messageEn: `${safeW}×${safeH} px (${ratioDisplay}) — Ideal match for ${closest.titleEn} (${closest.platformsEn}).`,
      messageAr: `${safeW}×${safeH} بكسل (${ratioDisplay}) — مقاس مثالي لـ ${closest.titleAr} (${closest.platformsAr}).`,
    };
  }

  return {
    width: safeW,
    height: safeH,
    closestPreset: closest,
    aspectRatioText: ratioDisplay,
    status: 'COMPATIBLE',
    messageEn: `${safeW}×${safeH} px (${ratioDisplay}) — Compatible; closest preset is ${closest.titleEn} (${closest.recommendedWidth}×${closest.recommendedHeight} px).`,
    messageAr: `${safeW}×${safeH} بكسل (${ratioDisplay}) — مقبول؛ أقرب مقاس قياسي هو ${closest.titleAr} (${closest.recommendedWidth}×${closest.recommendedHeight} بكسل).`,
  };
}

export function formatPackageDisclosureLabel(
  job: {
    salaryMin: number;
    salaryMax: number;
    salaryCurrency: string;
    includeMonthlyPackage?: boolean;
  },
  lang: Lang,
  variant: 'full' | 'compact' = 'full'
): string {
  if (job.includeMonthlyPackage === false) {
    return lang === 'en' ? 'Competitive / Undisclosed' : 'يُحدد بعد المقابلة';
  }
  const range = `${job.salaryMin.toLocaleString()} – ${job.salaryMax.toLocaleString()} ${job.salaryCurrency}`;
  if (variant === 'compact') {
    return range;
  }
  return lang === 'en' ? `${range} / month` : `${range} / شهرياً`;
}

export interface ProcessedCustomShareImage {
  dataUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  assessment: ShareImageDimensionAssessment;
}

export async function processCustomShareImageFile(
  file: File
): Promise<ProcessedCustomShareImage> {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    throw new Error('Only PNG, JPG, JPEG, or WebP images are supported.');
  }
  if (file.size <= 0 || file.size > MAX_CUSTOM_SHARE_IMAGE_FILE_BYTES) {
    throw new Error('Custom share image file must be under 5 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const originalWidth = Math.max(1, img.naturalWidth || img.width);
        const originalHeight = Math.max(1, img.naturalHeight || img.height);
        const assessment = evaluateShareImageDimensions(originalWidth, originalHeight);

        const maxEdges = [1920, 1440, 1200, 1080, 900, 720];
        const qualities = [0.86, 0.78, 0.68, 0.56];
        const mimes: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];

        let chosenDataUrl = '';
        let chosenWidth = originalWidth;
        let chosenHeight = originalHeight;

        const longest = Math.max(originalWidth, originalHeight);

        for (const maxEdge of maxEdges) {
          const scale = longest > maxEdge ? maxEdge / longest : 1;
          const targetW = Math.max(1, Math.round(originalWidth * scale));
          const targetH = Math.max(1, Math.round(originalHeight * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas rendering context unavailable.'));
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);

          for (const mime of mimes) {
            for (const q of qualities) {
              const candidate = canvas.toDataURL(mime, q);
              if (candidate.length <= MAX_CUSTOM_SHARE_IMAGE_DATA_URL_CHARS) {
                chosenDataUrl = candidate;
                chosenWidth = targetW;
                chosenHeight = targetH;
                break;
              }
            }
            if (chosenDataUrl) break;
          }
          if (chosenDataUrl) break;
        }

        if (!chosenDataUrl) {
          reject(
            new Error(
              'Image could not be compressed under the 240 KB storage limit. Please use a simpler or smaller graphic.'
            )
          );
          return;
        }

        resolve({
          dataUrl: chosenDataUrl,
          width: chosenWidth,
          height: chosenHeight,
          originalWidth,
          originalHeight,
          assessment,
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
