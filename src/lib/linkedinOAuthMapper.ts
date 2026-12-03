import {
  formatStructuredExperienceText,
  mergeSkillsSummaryText,
  sanitizeExperienceEntries,
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
  type StructuredExperienceEntry,
} from './resumeProfileBuilder.ts';
import type { ResumeVersionInput } from './resumesApi.ts';

export interface LinkedInLocaleClaim {
  country?: string;
  language?: string;
}

export interface LinkedInUserInfoResponse {
  sub?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  email?: string;
  email_verified?: boolean;
  locale?: string | LinkedInLocaleClaim;
  // Optional extended fields if approved for broader LinkedIn profile scopes
  headline?: string;
  vanityName?: string;
  summary?: string;
  location?: { name?: string };
  skills?: string[];
  positions?: Array<{
    title?: string;
    companyName?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
  }>;
  educations?: Array<{
    schoolName?: string;
    degreeName?: string;
    fieldOfStudy?: string;
    endYear?: string | number;
  }>;
}

export interface MappedLinkedInBuilderData {
  providerSub: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  profileImageUrl: string;
  jobTitle: string;
  headline: string;
  city: string;
  linkedinUrl: string;
  summary: string;
  languagesText: string;
  skillsText: string;
  educationText: string;
  experienceEntries: StructuredExperienceEntry[];
  importedFields: string[];
  importedAt: string;
}

const LANGUAGE_CODE_LABELS: Record<string, string> = {
  en: 'English',
  ar: 'Arabic',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  it: 'Italian',
  tr: 'Turkish',
};

const COUNTRY_CODE_LABELS: Record<string, string> = {
  EG: 'Egypt',
  SA: 'Saudi Arabia',
  AE: 'United Arab Emirates',
  QA: 'Qatar',
  KW: 'Kuwait',
  OM: 'Oman',
  BH: 'Bahrain',
  JO: 'Jordan',
  US: 'United States',
  GB: 'United Kingdom',
};

function parseLocaleHint(locale: LinkedInUserInfoResponse['locale']): {
  languageLabel: string;
  countryLabel: string;
} {
  let langCode = '';
  let countryCode = '';

  if (typeof locale === 'string' && locale.trim()) {
    const parts = locale.trim().split(/[-_]/);
    langCode = (parts[0] || '').toLowerCase();
    countryCode = (parts[1] || '').toUpperCase();
  } else if (locale && typeof locale === 'object') {
    langCode = typeof locale.language === 'string' ? locale.language.trim().toLowerCase() : '';
    countryCode = typeof locale.country === 'string' ? locale.country.trim().toUpperCase() : '';
  }

  return {
    languageLabel: LANGUAGE_CODE_LABELS[langCode] || '',
    countryLabel: COUNTRY_CODE_LABELS[countryCode] || '',
  };
}

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function mapLinkedInUserInfoToBuilderData(
  payload: LinkedInUserInfoResponse
): MappedLinkedInBuilderData {
  const fullName =
    cleanStr(payload.name, 120) ||
    [cleanStr(payload.given_name, 60), cleanStr(payload.family_name, 60)]
      .filter(Boolean)
      .join(' ')
      .trim();

  const email = cleanStr(payload.email, 200);
  const profileImageUrl = sanitizeProfileImageUrl(payload.picture);
  const { languageLabel, countryLabel } = parseLocaleHint(payload.locale);

  const headline = cleanStr(payload.headline, 180);
  const jobTitle = headline ? headline.split(/[|·—-]/)[0]?.trim().slice(0, 140) || headline.slice(0, 140) : '';
  const city = cleanStr(payload.location?.name, 100) || countryLabel;
  const linkedinUrl = payload.vanityName
    ? sanitizeLinkedinProfileUrl(`https://www.linkedin.com/in/${payload.vanityName.trim()}`)
    : '';
  const summary = cleanStr(payload.summary, 1500);

  const skillsText = Array.isArray(payload.skills)
    ? payload.skills
        .map((s) => cleanStr(s, 80))
        .filter(Boolean)
        .slice(0, 30)
        .join(', ')
    : '';

  const educationText = Array.isArray(payload.educations)
    ? payload.educations
        .map((edu) =>
          [
            cleanStr([edu.degreeName, edu.fieldOfStudy].filter(Boolean).join(' in '), 160),
            cleanStr(edu.schoolName, 160),
            edu.endYear ? String(edu.endYear).trim().slice(0, 20) : '',
          ]
            .filter(Boolean)
            .join(' · ')
        )
        .filter(Boolean)
        .join('\n')
        .slice(0, 1500)
    : '';

  const experienceEntries = Array.isArray(payload.positions)
    ? sanitizeExperienceEntries(
        payload.positions.map((pos) => ({
          jobTitle: cleanStr(pos.title, 160),
          company: cleanStr(pos.companyName, 160),
          startDate: cleanStr(pos.startDate, 40),
          endDate: cleanStr(pos.endDate, 40) || 'Present',
          responsibilities: cleanStr(pos.description, 1200),
          achievements: '',
        }))
      )
    : [];

  const importedFields: string[] = [];
  if (fullName) importedFields.push('Full Name');
  if (email) importedFields.push('Email');
  if (profileImageUrl) importedFields.push('Profile Image');
  if (jobTitle) importedFields.push('Job Title');
  if (headline) importedFields.push('Header');
  if (city) importedFields.push('Location');
  if (linkedinUrl) importedFields.push('LinkedIn URL');
  if (summary) importedFields.push('Summary');
  if (languageLabel) importedFields.push('Languages');
  if (skillsText) importedFields.push('Skills');
  if (educationText) importedFields.push('Education');
  if (experienceEntries.length > 0) importedFields.push('Experience');

  return {
    providerSub: cleanStr(payload.sub, 128),
    fullName,
    email,
    emailVerified: Boolean(payload.email_verified),
    profileImageUrl,
    jobTitle,
    headline,
    city,
    linkedinUrl,
    summary,
    languagesText: languageLabel,
    skillsText,
    educationText,
    experienceEntries,
    importedFields,
    importedAt: new Date().toISOString(),
  };
}

export function mergeLinkedInOAuthIntoResumeDraft(
  current: ResumeVersionInput,
  imported: MappedLinkedInBuilderData
): {
  nextDraft: ResumeVersionInput;
  nextExperienceEntries: StructuredExperienceEntry[];
} {
  const existingEntries = sanitizeExperienceEntries(current.experienceEntries);
  const nextExperienceEntries =
    imported.experienceEntries.length > 0
      ? imported.experienceEntries
      : existingEntries.length > 0
        ? existingEntries
        : [
            {
              jobTitle: '',
              company: '',
              startDate: '',
              endDate: '',
              responsibilities: '',
              achievements: '',
            },
          ];

  const mergedLanguages = mergeSkillsSummaryText({
    skillsText: [current.languagesText, imported.languagesText].filter(Boolean).join(', '),
  }).slice(0, 400);

  const mergedSkills = mergeSkillsSummaryText({
    skillsText: [imported.skillsText, current.skillsText].filter(Boolean).join(', '),
    coreCompetenciesText: current.coreCompetenciesText,
    technicalSkillsText: current.technicalSkillsText,
    computerSkillsText: current.computerSkillsText,
    softSkillsText: current.softSkillsText,
  });

  const nextExperienceText =
    imported.experienceEntries.length > 0
      ? formatStructuredExperienceText(nextExperienceEntries)
      : current.experienceText;

  const nextDraft: ResumeVersionInput = {
    ...current,
    fullName: imported.fullName || current.fullName,
    email: imported.email || current.email,
    profileImageUrl: imported.profileImageUrl || current.profileImageUrl,
    jobTitle: imported.jobTitle || current.jobTitle,
    headline: imported.headline || current.headline,
    city: imported.city || current.city,
    linkedinUrl: imported.linkedinUrl || current.linkedinUrl,
    summary: imported.summary || current.summary,
    languagesText: mergedLanguages || current.languagesText,
    skillsText: mergedSkills || current.skillsText,
    educationText: imported.educationText || current.educationText,
    experienceEntries: nextExperienceEntries,
    experienceText: nextExperienceText,
    versionName:
      current.versionName && current.versionName !== 'My Detailed Profile Resume'
        ? current.versionName
        : imported.fullName
          ? `${imported.fullName} — LinkedIn CV`
          : current.versionName,
  };

  return { nextDraft, nextExperienceEntries };
}

export function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
