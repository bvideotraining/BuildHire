import type { Lang } from '../data/productPlan.ts';
import type { ResumePdfTemplate } from './resumePdf.ts';

export type PublicProfileThemeId =
  | 'cobalt-horizon'
  | 'emerald-architect'
  | 'terracotta-studio'
  | 'indigo-executive'
  | 'amber-industrial';

export interface PublicProfileTheme {
  id: PublicProfileThemeId;
  order: number;
  nameEn: string;
  nameAr: string;
  taglineEn: string;
  taglineAr: string;
  swatchPrimary: string;
  swatchSecondary: string;
  swatchAccent: string;
  bannerGradientClass: string;
  bannerSubtleBorderClass: string;
  avatarRingBgClass: string;
  accentTextClass: string;
  accentBgClass: string;
  accentSoftSurfaceClass: string;
  accentProgressBarClass: string;
  sectionRuleClass: string;
  timelineMarkerClass: string;
  matrixItemClass: string;
  pdfTemplateId: ResumePdfTemplate;
}

export const PUBLIC_PROFILE_THEMES: ReadonlyArray<PublicProfileTheme> = [
  {
    id: 'cobalt-horizon',
    order: 1,
    nameEn: 'Cobalt Horizon',
    nameAr: 'الأفق الكوبالتي',
    taglineEn: 'Crisp sapphire cover with sky-cyan metrics & blueprint geometry',
    taglineAr: 'غلاف أزرق ياقوتي مع تدرجات سماوية وخطوط هندسية دقيقة',
    swatchPrimary: '#1d4ed8',
    swatchSecondary: '#0284c7',
    swatchAccent: '#f59e0b',
    bannerGradientClass: 'bg-gradient-to-br from-blue-900 via-blue-700 to-cyan-600',
    bannerSubtleBorderClass: 'border-blue-200/70 dark:border-sky-800/60',
    avatarRingBgClass: 'bg-blue-700 text-white',
    accentTextClass: 'text-blue-700 dark:text-sky-400',
    accentBgClass: 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-sky-600 dark:hover:bg-sky-500',
    accentSoftSurfaceClass:
      'border-blue-200/80 bg-blue-50/80 dark:border-sky-800/60 dark:bg-sky-950/35',
    accentProgressBarClass: 'bg-blue-600 dark:bg-sky-500',
    sectionRuleClass: 'bg-blue-600 dark:bg-sky-400',
    timelineMarkerClass: 'bg-blue-600 ring-blue-100 dark:bg-sky-400 dark:ring-sky-950',
    matrixItemClass:
      'border-blue-200/80 bg-blue-50/70 text-slate-800 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-slate-100',
    pdfTemplateId: 'ENGINEERING_BLUEPRINT',
  },
  {
    id: 'emerald-architect',
    order: 2,
    nameEn: 'Emerald Architect',
    nameAr: 'العمارة الزمردية',
    taglineEn: 'Deep forest emerald & coastal teal header with warm brass rules',
    taglineAr: 'تدرج زمردي وتيل أنيق مع فواصل ذهبية دافئة',
    swatchPrimary: '#047857',
    swatchSecondary: '#0d9488',
    swatchAccent: '#d97706',
    bannerGradientClass: 'bg-gradient-to-br from-emerald-900 via-emerald-700 to-teal-500',
    bannerSubtleBorderClass: 'border-emerald-200/80 dark:border-emerald-800/60',
    avatarRingBgClass: 'bg-emerald-700 text-white',
    accentTextClass: 'text-emerald-700 dark:text-emerald-400',
    accentBgClass:
      'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500',
    accentSoftSurfaceClass:
      'border-emerald-200/80 bg-emerald-50/80 dark:border-emerald-800/60 dark:bg-emerald-950/35',
    accentProgressBarClass: 'bg-emerald-600 dark:bg-emerald-500',
    sectionRuleClass: 'bg-emerald-600 dark:bg-emerald-400',
    timelineMarkerClass: 'bg-emerald-600 ring-emerald-100 dark:bg-emerald-400 dark:ring-emerald-950',
    matrixItemClass:
      'border-emerald-200/80 bg-emerald-50/70 text-slate-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-slate-100',
    pdfTemplateId: 'MODERN_EMERALD',
  },
  {
    id: 'terracotta-studio',
    order: 3,
    nameEn: 'Terracotta Studio',
    nameAr: 'استوديو تيراكوتا',
    taglineEn: 'Vibrant crimson-terracotta editorial canvas with sunrise orange energy',
    taglineAr: 'لوحة تحريرية حيوية بدرجات القرمزي والبرتقالي الدافئ',
    swatchPrimary: '#be123c',
    swatchSecondary: '#ea580c',
    swatchAccent: '#f59e0b',
    bannerGradientClass: 'bg-gradient-to-br from-rose-900 via-rose-700 to-orange-500',
    bannerSubtleBorderClass: 'border-rose-200/80 dark:border-rose-800/60',
    avatarRingBgClass: 'bg-rose-700 text-white',
    accentTextClass: 'text-rose-700 dark:text-orange-400',
    accentBgClass:
      'bg-rose-700 text-white hover:bg-rose-800 dark:bg-orange-600 dark:hover:bg-orange-500',
    accentSoftSurfaceClass:
      'border-rose-200/80 bg-rose-50/75 dark:border-rose-800/60 dark:bg-rose-950/35',
    accentProgressBarClass: 'bg-rose-600 dark:bg-orange-500',
    sectionRuleClass: 'bg-rose-600 dark:bg-orange-400',
    timelineMarkerClass: 'bg-rose-600 ring-rose-100 dark:bg-orange-400 dark:ring-rose-950',
    matrixItemClass:
      'border-rose-200/80 bg-rose-50/70 text-slate-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-slate-100',
    pdfTemplateId: 'NILE_TERRACOTTA',
  },
  {
    id: 'indigo-executive',
    order: 4,
    nameEn: 'Indigo Executive',
    nameAr: 'النيلي التنفيذي',
    taglineEn: 'Midnight indigo to electric violet backdrop built for PMO & directors',
    taglineAr: 'تدرج نيلي داكن إلى بنفسجي مشرق لمديري المشاريع والقيادات',
    swatchPrimary: '#4338ca',
    swatchSecondary: '#7c3aed',
    swatchAccent: '#06b6d4',
    bannerGradientClass: 'bg-gradient-to-br from-indigo-950 via-indigo-700 to-violet-600',
    bannerSubtleBorderClass: 'border-indigo-200/80 dark:border-indigo-800/60',
    avatarRingBgClass: 'bg-indigo-700 text-white',
    accentTextClass: 'text-indigo-700 dark:text-indigo-400',
    accentBgClass:
      'bg-indigo-700 text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500',
    accentSoftSurfaceClass:
      'border-indigo-200/80 bg-indigo-50/80 dark:border-indigo-800/60 dark:bg-indigo-950/35',
    accentProgressBarClass: 'bg-indigo-600 dark:bg-indigo-400',
    sectionRuleClass: 'bg-indigo-600 dark:bg-indigo-400',
    timelineMarkerClass: 'bg-indigo-600 ring-indigo-100 dark:bg-indigo-400 dark:ring-indigo-950',
    matrixItemClass:
      'border-indigo-200/80 bg-indigo-50/70 text-slate-800 dark:border-indigo-800/60 dark:bg-indigo-950/40 dark:text-slate-100',
    pdfTemplateId: 'EXECUTIVE_NAVY',
  },
  {
    id: 'amber-industrial',
    order: 5,
    nameEn: 'Amber Industrial',
    nameAr: 'العنبر الصناعي',
    taglineEn: 'Architectural graphite charcoal paired with construction amber gold',
    taglineAr: 'رصاصي معماري داكن مع لمسات العنبر الذهبي لقطاع المقاولات',
    swatchPrimary: '#0f172a',
    swatchSecondary: '#d97706',
    swatchAccent: '#ea580c',
    bannerGradientClass: 'bg-gradient-to-br from-slate-950 via-slate-800 to-amber-600',
    bannerSubtleBorderClass: 'border-amber-200/80 dark:border-amber-800/60',
    avatarRingBgClass: 'bg-amber-600 text-white',
    accentTextClass: 'text-amber-700 dark:text-amber-400',
    accentBgClass:
      'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400',
    accentSoftSurfaceClass:
      'border-amber-200/80 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/35',
    accentProgressBarClass: 'bg-amber-600 dark:bg-amber-500',
    sectionRuleClass: 'bg-amber-600 dark:bg-amber-400',
    timelineMarkerClass: 'bg-amber-600 ring-amber-100 dark:bg-amber-400 dark:ring-amber-950',
    matrixItemClass:
      'border-amber-200/80 bg-amber-50/70 text-slate-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-slate-100',
    pdfTemplateId: 'BRANDED',
  },
];

export const VALID_PUBLIC_PROFILE_THEME_IDS: ReadonlySet<PublicProfileThemeId> = new Set(
  PUBLIC_PROFILE_THEMES.map((theme) => theme.id)
);

export function resolvePublicProfileThemeId(raw?: string | null): PublicProfileThemeId {
  const clean = (raw || '').trim().toLowerCase() as PublicProfileThemeId;
  return VALID_PUBLIC_PROFILE_THEME_IDS.has(clean) ? clean : 'cobalt-horizon';
}

export function getPublicProfileTheme(raw?: string | null): PublicProfileTheme {
  const id = resolvePublicProfileThemeId(raw);
  return PUBLIC_PROFILE_THEMES.find((t) => t.id === id) ?? PUBLIC_PROFILE_THEMES[0];
}

export function isValidProfileSlug(slug: string): boolean {
  const clean = slug.trim();
  return clean.length >= 3 && clean.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(clean);
}

export function sanitizeCustomProfileSlug(raw?: string | null): string {
  if (!raw) return '';
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');

  if (clean.length < 3) return '';
  return isValidProfileSlug(clean) ? clean : '';
}

export function generateDefaultProfileSlug(
  displayName?: string | null,
  uid?: string | null
): string {
  const nameSlug = sanitizeCustomProfileSlug(displayName);
  if (nameSlug) {
    return nameSlug;
  }
  const cleanUid = (uid || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  if (cleanUid.length >= 3 && isValidProfileSlug(`cv-${cleanUid}`)) {
    return `cv-${cleanUid}`.slice(0, 80);
  }
  return 'buildhire-member';
}

export function resolveEffectiveProfileSlug(params: {
  profileSlug?: string | null;
  displayName?: string | null;
  uid?: string | null;
}): string {
  const custom = sanitizeCustomProfileSlug(params.profileSlug);
  if (custom) return custom;
  const cleanUid = (params.uid || '').trim();
  if (cleanUid && isValidProfileSlug(cleanUid.toLowerCase())) {
    return cleanUid.toLowerCase();
  }
  return generateDefaultProfileSlug(params.displayName, params.uid);
}

export function resolvePublicOrigin(explicitOrigin?: string): string {
  if (explicitOrigin && explicitOrigin.trim()) {
    return explicitOrigin.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'https://buildhire.app';
}

export function buildPublicProfileUrl(
  slugOrUid: string,
  explicitOrigin?: string
): string {
  const origin = resolvePublicOrigin(explicitOrigin);
  const cleanParam = sanitizeCustomProfileSlug(slugOrUid) || slugOrUid.trim();
  if (!cleanParam) return `${origin}/`;
  const params = new URLSearchParams({ profile: cleanParam });
  return `${origin}/?${params.toString()}`;
}

export function extractUrlProfileParam(
  search: string,
  hash = '',
  pathname = ''
): string | null {
  if (search) {
    const queryText = search.startsWith('?') ? search.slice(1) : search;
    const param = new URLSearchParams(queryText).get('profile')?.trim();
    if (param) return param.slice(0, 128);
  }
  if (hash && hash.startsWith('#profile-')) {
    const fromHash = decodeURIComponent(hash.slice('#profile-'.length)).trim();
    if (fromHash) return fromHash.slice(0, 128);
  }
  if (pathname) {
    const match = pathname.match(/^\/profile\/([a-zA-Z0-9_-]{2,128})\/?$/);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function splitProfileTokens(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of raw.split(/[,;\n•]+/)) {
    const cleaned = part.trim().replace(/^[-*]\s+/, '');
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(cleaned);
  }
  return items;
}

export function getInitialsFromName(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'BH';
  const words = clean
    .replace(/^(Eng\.|Dr\.|Mr\.|Ms\.)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'BH';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[words.length - 1][0] || ''}`.toUpperCase();
}

export interface ProfileSocialShareTargets {
  linkedin: string;
  whatsapp: string;
  x: string;
  facebook: string;
}

export function buildProfileSocialShareLinks(params: {
  profileUrl: string;
  displayName: string;
  headline: string;
  lang?: Lang;
}): ProfileSocialShareTargets {
  const { profileUrl, displayName, headline, lang = 'en' } = params;
  const shareText =
    lang === 'ar'
      ? `${displayName}${headline ? ` · ${headline}` : ''} — السيرة الذاتية والملف المهني على BuildHire`
      : `${displayName}${headline ? ` · ${headline}` : ''} — Interactive CV & Profile on BuildHire`;

  return {
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(profileUrl)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${profileUrl}`)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(profileUrl)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(profileUrl)}`,
  };
}

export const OPEN_PUBLIC_PROFILE_EVENT = 'buildhire:open-public-profile';

export function dispatchOpenPublicProfile(slugOrUid: string): void {
  if (typeof window === 'undefined') return;
  const clean = slugOrUid.trim();
  if (!clean) return;
  window.dispatchEvent(
    new CustomEvent<{ slugOrUid: string }>(OPEN_PUBLIC_PROFILE_EVENT, {
      detail: { slugOrUid: clean },
    })
  );
}

