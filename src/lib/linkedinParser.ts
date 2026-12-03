export interface LinkedInUrlParseResult {
  valid: boolean;
  normalizedUrl?: string;
  handle?: string;
  error?: string;
}

export interface PublicLinkedInMetadata {
  title: string;
  description: string;
  structuredText: string;
}

const ALLOWED_LINKEDIN_HOST_RE = /^(?:(?:www|[a-z]{2})\.)?linkedin\.com$/i;
const VALID_HANDLE_RE = /^[a-zA-Z0-9\u0600-\u06FF._%-]{2,120}$/;

/**
 * Validates and canonicalizes a LinkedIn public profile URL.
 * Strictly enforces HTTPS and LinkedIn domains (/in/ or /pub/) with no credentials or custom ports.
 */
export function parseLinkedInProfileUrl(rawUrl: string): LinkedInUrlParseResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a LinkedIn profile URL.' };
  }

  if (trimmed.length > 500) {
    return { valid: false, error: 'LinkedIn profile URL is too long.' };
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, error: 'Invalid URL format. Example: https://www.linkedin.com/in/your-name' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'LinkedIn URL must use HTTPS.' };
  }

  if (parsed.username || parsed.password || parsed.port) {
    return { valid: false, error: 'Invalid LinkedIn profile URL.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_LINKEDIN_HOST_RE.test(host)) {
    return {
      valid: false,
      error: 'URL must belong to linkedin.com (e.g., https://www.linkedin.com/in/username).',
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2 || (segments[0] !== 'in' && segments[0] !== 'pub')) {
    return {
      valid: false,
      error: 'Please enter a personal LinkedIn profile link starting with /in/ or /pub/.',
    };
  }

  const rawHandle = segments[1];
  let decodedHandle = rawHandle;
  try {
    decodedHandle = decodeURIComponent(rawHandle);
  } catch {
    return { valid: false, error: 'LinkedIn profile handle contains malformed characters.' };
  }

  if (!VALID_HANDLE_RE.test(rawHandle) && !VALID_HANDLE_RE.test(decodedHandle)) {
    return { valid: false, error: 'LinkedIn profile handle is invalid.' };
  }

  const cleanSubpath = segments.slice(0, segments[0] === 'in' ? 2 : 5).join('/');
  return {
    valid: true,
    normalizedUrl: `https://www.linkedin.com/${cleanSubpath}`,
    handle: decodedHandle,
  };
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaTagContent(html: string, attrName: 'property' | 'name', attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]*\\b${attrName}=["']${escaped}["'][^>]*\\bcontent=["']([^"']*)["'][^>]*>`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]*\\bcontent=["']([^"']*)["'][^>]*\\b${attrName}=["']${escaped}["'][^>]*>`,
    'i'
  );
  const match = html.match(patternA) ?? html.match(patternB);
  return match?.[1] ? decodeBasicEntities(match[1]) : '';
}

/**
 * Extracts readable public OpenGraph and JSON-LD Person text from LinkedIn HTML if publicly accessible.
 */
export function extractPublicLinkedInMetadata(html: string): PublicLinkedInMetadata {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch?.[1] ? decodeBasicEntities(titleMatch[1]) : '';
  const ogTitle = extractMetaTagContent(html, 'property', 'og:title');
  const ogDesc = extractMetaTagContent(html, 'property', 'og:description');
  const metaDesc = extractMetaTagContent(html, 'name', 'description');

  const ldParts: string[] = [];
  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = ldRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]) as Record<string, unknown>;
      const graph = Array.isArray(parsed['@graph']) ? (parsed['@graph'] as Record<string, unknown>[]) : [parsed];
      for (const node of graph) {
        if (node && (node['@type'] === 'Person' || node['@type'] === 'ProfilePage')) {
          ldParts.push(JSON.stringify(node).slice(0, 4000));
        }
      }
    } catch {
      // Ignore malformed ld+json blocks
    }
  }

  return {
    title: ogTitle || rawTitle,
    description: ogDesc || metaDesc,
    structuredText: ldParts.join('\n').slice(0, 6000),
  };
}

export function buildLinkedInSourceFileName(handle?: string, fullName?: string): string {
  const base = (handle || fullName || 'profile')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `linkedin-${base || 'profile'}.txt`;
}

export const SAMPLE_LINKEDIN_URL = 'https://www.linkedin.com/in/mostafa-hassan-bim-egypt';

export const SAMPLE_LINKEDIN_PROFILE_TEXT = `Mostafa Hassan
Senior BIM & MEP Planning Coordinator | New Administrative Capital & Greater Cairo, Egypt
500+ connections

About
BIM & MEP Coordination Engineer with 8+ years delivering mega-scale commercial towers, hospitals, and infrastructure stations across Cairo, Giza, and Alexandria. Specialized in Autodesk Revit, Navisworks clash detection, Primavera P6 schedule integration, and ISO 19650 BIM execution plans.

Experience
Senior BIM Coordinator · Orascom Civil & MEP Partners
2021 - Present · New Administrative Capital, Egypt
- Managed multi-discipline Revit federated models (LOD 400) for a 320,000 m2 mixed-use tower district.
- Resolved 1,400+ MEP/structural clashes in Navisworks prior to AFC issue, cutting site RFI delays by 34%.
- Coordinated weekly 4D construction phasing reviews in Primavera P6 and Synchro with site project directors.

BIM & Planning Engineer · Red Sea Construction Group
2018 - 2021 · New Cairo, Egypt
- Produced BIM Execution Plans (BEP), shop drawing packages, and automated BOQ quantity takeoffs.
- Supported LEED Gold documentation and commissioning schedules for healthcare facilities.

Education
Cairo University — B.Sc. in Architectural & Construction Engineering (2017)

Licenses & Certifications
Autodesk Certified Professional: Revit for Architectural & MEP Design
PMI-SP (Scheduling Professional)
OSHA 30-Hour Construction Industry

Skills
Autodesk Revit, Navisworks Manage, Primavera P6, ISO 19650, BIM 360 / ACC, AutoCAD, Quantity Takeoff (BOQ), MEP Clash Detection`;
