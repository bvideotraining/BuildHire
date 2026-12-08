import type { Lang } from '../data/productPlan';
import type { JobDoc, SharePlatform } from './jobsFirestore';

export const SHARE_LOGGED_EVENT = 'buildhire:share-logged';
export const OPEN_SHARED_JOB_EVENT = 'buildhire:open-shared-job';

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
  | 'includeMonthlyPackage'
  | 'shareImageMode'
  | 'shareImageUrl'
  | 'shareImageWidth'
  | 'shareImageHeight'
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

export function toPublicShareOrigin(rawOrigin: string): string {
  const cleaned = rawOrigin.trim().replace(/\/+$/, '');
  if (!cleaned) return 'https://buildhire.app';
  try {
    const parsed = new URL(cleaned);
    // AI Studio Cloud Run dev containers (ais-dev-*) are session-private and return 404 to external visitors;
    // the public Shared App endpoint uses the matching ais-pre-* host.
    if (
      parsed.hostname.startsWith('ais-dev-') &&
      parsed.hostname.endsWith('.run.app')
    ) {
      parsed.hostname = `ais-pre-${parsed.hostname.slice('ais-dev-'.length)}`;
      parsed.protocol = 'https:';
      return parsed.origin;
    }
    return parsed.origin;
  } catch {
    return cleaned;
  }
}

export function isPrivateDevPreviewOrigin(rawOrigin?: string): boolean {
  const target =
    rawOrigin ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  if (!target) return false;
  try {
    const parsed = new URL(target);
    return parsed.hostname.startsWith('ais-dev-') && parsed.hostname.endsWith('.run.app');
  } catch {
    return false;
  }
}

export function resolveShareOrigin(explicitOrigin?: string): string {
  if (explicitOrigin && explicitOrigin.trim()) {
    return explicitOrigin.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return toPublicShareOrigin(window.location.origin);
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
    | 'title'
    | 'companyName'
    | 'siteLocation'
    | 'country'
    | 'salaryMin'
    | 'salaryMax'
    | 'salaryCurrency'
    | 'includeMonthlyPackage'
  >,
  lang: Lang = 'en'
): string {
  const includePackage = job.includeMonthlyPackage !== false;
  const salaryRange = `${job.salaryMin.toLocaleString()}–${job.salaryMax.toLocaleString()} ${job.salaryCurrency}/mo`;
  if (lang === 'ar') {
    return includePackage
      ? `${job.title} لدى ${job.companyName} (${job.siteLocation}، ${job.country}) · ${salaryRange} — قدّم الآن عبر BuildHire`
      : `${job.title} لدى ${job.companyName} (${job.siteLocation}، ${job.country}) — قدّم الآن عبر BuildHire`;
  }
  return includePackage
    ? `${job.title} at ${job.companyName} (${job.siteLocation}, ${job.country}) · ${salaryRange} — Apply on BuildHire`
    : `${job.title} at ${job.companyName} (${job.siteLocation}, ${job.country}) — Apply on BuildHire`;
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

export function extractJobIdFromCampaign(search: string): string | null {
  if (!search) return null;
  const queryText = search.startsWith('?') ? search.slice(1) : search;
  const raw = new URLSearchParams(queryText).get('utm_campaign')?.trim();
  if (!raw || !raw.startsWith('job_')) return null;
  const extracted = raw.slice('job_'.length).trim();
  return extracted || null;
}

export function extractUrlJobParam(
  search: string,
  hash = '',
  pathname = ''
): string | null {
  if (search) {
    const queryText = search.startsWith('?') ? search.slice(1) : search;
    const target = new URLSearchParams(queryText).get('job')?.trim();
    if (target) return target.slice(0, 160);
  }
  if (hash && hash.startsWith('#job-')) {
    try {
      const decoded = decodeURIComponent(hash.slice('#job-'.length)).trim();
      if (decoded) return decoded.slice(0, 160);
    } catch {
      const rawHash = hash.slice('#job-'.length).trim();
      if (rawHash) return rawHash.slice(0, 160);
    }
  }
  if (pathname) {
    const match = pathname.match(/^\/jobs?\/([^/?#]+)\/?$/i);
    if (match?.[1]) {
      try {
        const decoded = decodeURIComponent(match[1]).trim();
        if (decoded) return decoded.slice(0, 160);
      } catch {
        return match[1].trim().slice(0, 160);
      }
    }
  }
  return null;
}

export function resolveDeepLinkedJob<T extends Pick<JobDoc, 'id' | 'slug'>>(
  jobs: readonly T[],
  search: string,
  hash = '',
  pathname = ''
): T | null {
  const target = extractUrlJobParam(search, hash, pathname);
  const campaignJobId = extractJobIdFromCampaign(search);
  if (!target && !campaignJobId) return null;

  if (target) {
    const exact = jobs.find((j) => j.slug === target || j.id === target);
    if (exact) return exact;

    const targetLower = target.toLowerCase();
    const caseInsensitive = jobs.find(
      (j) => j.slug.toLowerCase() === targetLower || j.id.toLowerCase() === targetLower
    );
    if (caseInsensitive) return caseInsensitive;
  }

  if (campaignJobId) {
    const byCampaignId = jobs.find((j) => j.id === campaignJobId);
    if (byCampaignId) return byCampaignId;
  }

  if (target) {
    const suffixMatch = target.match(/-([a-zA-Z0-9]{4})$/);
    if (suffixMatch?.[1]) {
      const suffix = suffixMatch[1].toLowerCase();
      const suffixMatches = jobs.filter((j) => j.id.slice(-4).toLowerCase() === suffix);
      if (suffixMatches.length === 1) {
        return suffixMatches[0];
      }
    }
  }

  return null;
}

export function getRelatedCategoryJobs<
  T extends Pick<
    JobDoc,
    | 'id'
    | 'categorySlug'
    | 'siteLocation'
    | 'experienceLevel'
    | 'isUrgent'
    | 'status'
    | 'country'
    | 'salaryMax'
    | 'includeMonthlyPackage'
  >,
>(jobs: readonly T[], currentJob: T | null, limit = 6): T[] {
  if (!currentJob) return [];
  const currentLocation = currentJob.siteLocation.trim().toLowerCase();
  const candidates = jobs.filter(
    (job) =>
      job.id !== currentJob.id &&
      job.status === 'PUBLISHED' &&
      (!job.country || job.country === 'EG') &&
      job.categorySlug === currentJob.categorySlug
  );

  return [...candidates]
    .sort((a, b) => {
      const aSameLoc = a.siteLocation.trim().toLowerCase() === currentLocation ? 1 : 0;
      const bSameLoc = b.siteLocation.trim().toLowerCase() === currentLocation ? 1 : 0;
      if (aSameLoc !== bSameLoc) return bSameLoc - aSameLoc;

      if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;

      const aSameExp = a.experienceLevel === currentJob.experienceLevel ? 1 : 0;
      const bSameExp = b.experienceLevel === currentJob.experienceLevel ? 1 : 0;
      if (aSameExp !== bSameExp) return bSameExp - aSameExp;

      const aSal = a.includeMonthlyPackage === false ? -1 : a.salaryMax;
      const bSal = b.includeMonthlyPackage === false ? -1 : b.salaryMax;
      return bSal - aSal;
    })
    .slice(0, Math.max(1, limit));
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

export function dispatchOpenSharedJob(jobSlugOrId: string, jobId?: string): void {
  if (typeof window === 'undefined') return;
  const clean = jobSlugOrId.trim();
  if (!clean) return;
  window.dispatchEvent(
    new CustomEvent<{ jobParam: string; jobId?: string }>(OPEN_SHARED_JOB_EVENT, {
      detail: { jobParam: clean, jobId },
    })
  );
}
