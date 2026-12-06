import type { Lang } from '../data/productPlan';
import type { JobDoc, SharePlatform } from './jobsFirestore';

export const SHARE_LOGGED_EVENT = 'buildhire:share-logged';

export type ShareableJobRef = Pick<
  JobDoc,
  | 'id'
  | 'slug'
  | 'title'
  | 'companyName'
  | 'siteLocation'
  | 'country'
  | 'salaryMin'
  | 'salaryMax'
  | 'salaryCurrency'
>;

export const DIRECT_SOCIAL_CHANNELS: ReadonlyArray<{
  id: Extract<SharePlatform, 'LINKEDIN' | 'FACEBOOK' | 'X' | 'WHATSAPP' | 'TELEGRAM'>;
  label: string;
}> = [
  { id: 'LINKEDIN', label: 'LinkedIn' },
  { id: 'FACEBOOK', label: 'Facebook' },
  { id: 'X', label: 'X' },
  { id: 'WHATSAPP', label: 'WhatsApp' },
  { id: 'TELEGRAM', label: 'Telegram' },
];

export function resolveShareOrigin(explicitOrigin?: string): string {
  if (explicitOrigin && explicitOrigin.trim()) {
    return explicitOrigin.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'https://buildhire.app';
}

export function buildJobShareUrl(
  job: Pick<JobDoc, 'id' | 'slug'>,
  platform: SharePlatform,
  explicitOrigin?: string
): string {
  const origin = resolveShareOrigin(explicitOrigin);
  const jobParam = (job.slug || job.id || '').trim();
  const params = new URLSearchParams({
    job: jobParam,
    utm_source: platform.toLowerCase(),
    utm_medium: 'social',
    utm_campaign: `job_${job.id}`.slice(0, 80),
  });
  return `${origin}/?${params.toString()}`;
}

export function buildJobShareText(
  job: Pick<
    JobDoc,
    'title' | 'companyName' | 'siteLocation' | 'country' | 'salaryMin' | 'salaryMax' | 'salaryCurrency'
  >,
  lang: Lang = 'en'
): string {
  const salaryRange = `${job.salaryMin.toLocaleString()}–${job.salaryMax.toLocaleString()} ${job.salaryCurrency}/mo`;
  if (lang === 'ar') {
    return `${job.title} لدى ${job.companyName} (${job.siteLocation}، ${job.country}) · ${salaryRange} — قدّم الآن عبر BuildHire`;
  }
  return `${job.title} at ${job.companyName} (${job.siteLocation}, ${job.country}) · ${salaryRange} — Apply on BuildHire`;
}

export function buildSocialShareTargetUrl(
  platform: SharePlatform,
  job: ShareableJobRef,
  explicitOrigin?: string,
  lang: Lang = 'en'
): string {
  const utmUrl = buildJobShareUrl(job, platform, explicitOrigin);
  const shareText = buildJobShareText(job, lang);

  switch (platform) {
    case 'FACEBOOK':
      return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(utmUrl)}`;
    case 'X':
      return `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(utmUrl)}`;
    case 'LINKEDIN':
      return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(utmUrl)}`;
    case 'TELEGRAM':
      return `https://t.me/share/url?url=${encodeURIComponent(utmUrl)}&text=${encodeURIComponent(shareText)}`;
    case 'WHATSAPP':
      return `https://wa.me/?text=${encodeURIComponent(`${shareText} ${utmUrl}`)}`;
    default:
      return '';
  }
}

export function resolveDeepLinkedJob<T extends Pick<JobDoc, 'id' | 'slug'>>(
  jobs: readonly T[],
  search: string
): T | null {
  if (!search) return null;
  const queryText = search.startsWith('?') ? search.slice(1) : search;
  const target = new URLSearchParams(queryText).get('job')?.trim();
  if (!target) return null;
  return jobs.find((j) => j.slug === target || j.id === target) ?? null;
}

export function extractUrlJobParam(search: string): string | null {
  if (!search) return null;
  const queryText = search.startsWith('?') ? search.slice(1) : search;
  const target = new URLSearchParams(queryText).get('job')?.trim();
  return target || null;
}

export function extractUrlUtmSource(search: string): string {
  if (!search) return 'direct';
  const queryText = search.startsWith('?') ? search.slice(1) : search;
  const raw = new URLSearchParams(queryText).get('utm_source')?.trim();
  return (raw || 'direct').slice(0, 60);
}

export function emitShareLoggedEvent(jobId: string, platform: SharePlatform): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(SHARE_LOGGED_EVENT, {
      detail: { jobId, platform },
    })
  );
}
