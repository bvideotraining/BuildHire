export interface StructuredExperienceEntry {
  jobTitle: string;
  company: string;
  startDate: string;
  endDate: string;
  responsibilities: string;
  achievements: string;
}

export const MAX_EXPERIENCE_ENTRIES = 15;
export const MAX_PROFILE_IMAGE_URL_LEN = 150000;

export function createEmptyExperienceEntry(): StructuredExperienceEntry {
  return {
    jobTitle: '',
    company: '',
    startDate: '',
    endDate: '',
    responsibilities: '',
    achievements: '',
  };
}

export function sanitizeLinkedinProfileUrl(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim().slice(0, 300);
  if (!trimmed) return '';
  if (/[\s<>"'`]/.test(trimmed)) return '';

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (/^(www\.)?([a-z0-9-]+\.)+[a-z]{2,}(\/|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return '';
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString().slice(0, 300);
  } catch {
    return '';
  }
}

export function sanitizeProfileImageUrl(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_PROFILE_IMAGE_URL_LEN) return '';

  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }

  if (/^https?:\/\/[^\s<>"'`]+$/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString().slice(0, 300);
      }
    } catch {
      return '';
    }
  }

  return '';
}

export function sanitizeExperienceEntries(
  entries: StructuredExperienceEntry[] | undefined | null
): StructuredExperienceEntry[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .slice(0, MAX_EXPERIENCE_ENTRIES)
    .map((entry) => ({
      jobTitle: String(entry?.jobTitle ?? '').trim().slice(0, 160),
      company: String(entry?.company ?? '').trim().slice(0, 160),
      startDate: String(entry?.startDate ?? '').trim().slice(0, 40),
      endDate: String(entry?.endDate ?? '').trim().slice(0, 40),
      responsibilities: String(entry?.responsibilities ?? '').trim().slice(0, 1200),
      achievements: String(entry?.achievements ?? '').trim().slice(0, 1200),
    }))
    .filter(
      (e) =>
        e.jobTitle ||
        e.company ||
        e.startDate ||
        e.endDate ||
        e.responsibilities ||
        e.achievements
    );
}

export function formatStructuredExperienceText(
  entries: StructuredExperienceEntry[] | undefined | null,
  maxLength = 4000
): string {
  const clean = sanitizeExperienceEntries(entries);
  if (clean.length === 0) return '';

  const formatted = clean
    .map((entry) => {
      const dateRange = [entry.startDate, entry.endDate].filter(Boolean).join(' - ');
      const header = [entry.jobTitle, entry.company, dateRange].filter(Boolean).join(' · ');
      const lines: string[] = [];
      if (header) lines.push(header);
      if (entry.responsibilities) {
        lines.push(`Responsibilities: ${entry.responsibilities}`);
      }
      if (entry.achievements) {
        lines.push(`Achievements: ${entry.achievements}`);
      }
      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');

  return formatted.slice(0, maxLength);
}

export function parseExperienceTextToEntries(raw: string | undefined | null): StructuredExperienceEntry[] {
  if (!raw || !raw.trim()) return [];
  const paragraphs = raw
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return paragraphs.slice(0, MAX_EXPERIENCE_ENTRIES).map((block) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const [head = '', ...bodyLines] = lines;
    const headParts = head
      .split(/\s*[·|]\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    const jobTitle = headParts[0] || head;
    const company = headParts[1] || '';
    const periodRaw = headParts.slice(2).join(' · ');
    const periodMatch = periodRaw.match(/^(.+?)\s*[-–—]\s*(.+)$/);
    const startDate = periodMatch ? periodMatch[1].trim() : periodRaw;
    const endDate = periodMatch ? periodMatch[2].trim() : '';

    const respLines: string[] = [];
    const achLines: string[] = [];
    let currentBucket: 'resp' | 'ach' = 'resp';

    for (const line of bodyLines) {
      if (/^responsibilities\s*:/i.test(line)) {
        currentBucket = 'resp';
        const rest = line.replace(/^responsibilities\s*:/i, '').trim();
        if (rest) respLines.push(rest);
        continue;
      }
      if (/^achievements\s*:/i.test(line)) {
        currentBucket = 'ach';
        const rest = line.replace(/^achievements\s*:/i, '').trim();
        if (rest) achLines.push(rest);
        continue;
      }
      if (currentBucket === 'ach') {
        achLines.push(line.replace(/^[-•*]\s*/, ''));
      } else {
        respLines.push(line.replace(/^[-•*]\s*/, ''));
      }
    }

    return {
      jobTitle: jobTitle.slice(0, 160),
      company: company.slice(0, 160),
      startDate: startDate.slice(0, 40),
      endDate: endDate.slice(0, 40),
      responsibilities: respLines.join('\n').slice(0, 1200),
      achievements: achLines.join('\n').slice(0, 1200),
    };
  });
}

export function mergeSkillsSummaryText(parts: {
  skillsText?: string;
  coreCompetenciesText?: string;
  technicalSkillsText?: string;
  computerSkillsText?: string;
  softSkillsText?: string;
}): string {
  const tokens: string[] = [];
  const seen = new Set<string>();

  const sources = [
    parts.coreCompetenciesText,
    parts.technicalSkillsText,
    parts.computerSkillsText,
    parts.softSkillsText,
    parts.skillsText,
  ];

  for (const src of sources) {
    if (!src || !src.trim()) continue;
    for (const part of src.split(/[,;\n•]+/)) {
      const cleaned = part.trim().replace(/^[-*]\s+/, '');
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      tokens.push(cleaned);
    }
  }

  let joined = '';
  for (const token of tokens) {
    const next = joined ? `${joined}, ${token}` : token;
    if (next.length > 600) break;
    joined = next;
  }
  return joined;
}

export function computeDetailedProfileCompleteness(params: {
  fullName?: string;
  jobTitle?: string;
  headline?: string;
  city?: string;
  summary?: string;
  coreCompetenciesText?: string;
  experienceEntries?: StructuredExperienceEntry[];
  experienceText?: string;
  educationText?: string;
  certificationsText?: string;
  languagesText?: string;
  technicalSkillsText?: string;
  computerSkillsText?: string;
  softSkillsText?: string;
  skillsText?: string;
}): number {
  const checks = [
    Boolean(params.fullName && params.fullName.trim().length >= 2),
    Boolean((params.jobTitle && params.jobTitle.trim().length >= 2) || (params.headline && params.headline.trim().length >= 2)),
    Boolean(params.city && params.city.trim().length >= 2),
    Boolean(params.summary && params.summary.trim().length >= 20),
    Boolean(
      (params.coreCompetenciesText && params.coreCompetenciesText.trim().length >= 3) ||
        (params.skillsText && params.skillsText.trim().length >= 3)
    ),
    Boolean(
      (params.experienceEntries && params.experienceEntries.some((e) => e.jobTitle.trim() || e.company.trim())) ||
        (params.experienceText && params.experienceText.trim().length >= 10)
    ),
    Boolean(
      (params.educationText && params.educationText.trim().length >= 4) ||
        (params.certificationsText && params.certificationsText.trim().length >= 3)
    ),
    Boolean(params.languagesText && params.languagesText.trim().length >= 2),
    Boolean(
      (params.technicalSkillsText && params.technicalSkillsText.trim().length >= 2) ||
        (params.computerSkillsText && params.computerSkillsText.trim().length >= 2) ||
        (params.softSkillsText && params.softSkillsText.trim().length >= 2)
    ),
  ];
  const score = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  return Math.max(0, Math.min(100, score));
}

export async function resizeImageFileToProfileDataUrl(file: File): Promise<string> {
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP profile image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Profile image must be under 5 MB before optimization.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file.'));
    el.src = rawDataUrl;
  });

  const targetSize = 240;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }

  // Center-crop square cover fill on clean white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetSize, targetSize);
  const scale = Math.max(targetSize / img.width, targetSize / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const dx = (targetSize - drawW) / 2;
  const dy = (targetSize - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);

  let encoded = canvas.toDataURL('image/jpeg', 0.84);
  if (encoded.length > MAX_PROFILE_IMAGE_URL_LEN) {
    encoded = canvas.toDataURL('image/jpeg', 0.65);
  }
  if (encoded.length > MAX_PROFILE_IMAGE_URL_LEN) {
    throw new Error('Optimized profile image is still too large.');
  }
  return encoded;
}
