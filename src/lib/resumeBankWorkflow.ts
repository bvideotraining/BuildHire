import {
  EMPLOYER_ENGLISH_LEVELS,
  EMPLOYER_SOFTWARE_OPTIONS,
  EMPLOYER_UPLOAD_CITIES,
  MAX_EMPLOYER_EXPERIENCES,
  type EmployerEnglishLevel,
  type EmployerManualExperienceEntry,
  type EmployerManualIntakeForm,
  type EmployerResumeFilterableRecord,
  type EmployerSoftwareOption,
  type EmployerUploadCity,
} from './resumeBankIntake.ts';
import type { ResumeBankExtractionRow } from './resumeBankSheet.ts';

export interface DuplicateEmployerUploadMatch {
  existing: EmployerResumeFilterableRecord & { fileSha256?: string };
  matchReason: 'SHA256' | 'NAME' | 'FILENAME';
}

export interface DuplicateExtractionMatch {
  existingRow: ResumeBankExtractionRow;
  reason: 'SOURCE_RESUME' | 'PHONE' | 'NAME';
}

export interface EmployerIntakePrefillInput {
  candidateName?: string;
  jobTitle?: string;
  dateOfBirth?: string;
  area?: string;
  city?: string;
  educationMajor?: string;
  englishLevel?: string;
  softwareSkills?: string[];
  experiences?: Array<{ job?: string; company?: string; start?: string; end?: string }>;
  notes?: string;
}

export function normalizeComparableText(value?: string): string {
  return (value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function normalizeComparablePhone(value?: string): string {
  const digits = (value || '').replace(/\D+/g, '');
  if (!digits) return '';
  // Normalize Egyptian international prefixes (+20 / 0020) to local 01... form for reliable comparison
  if (digits.startsWith('0020') && digits.length >= 13) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith('20') && digits.length >= 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function findDuplicateEmployerUpload<
  T extends EmployerResumeFilterableRecord & { fileSha256?: string },
>(
  candidate: {
    candidateName?: string;
    fileName?: string;
    fileSha256?: string;
  },
  employerResumes: T[]
): DuplicateEmployerUploadMatch | null {
  const cleanSha = (candidate.fileSha256 || '').trim().toLowerCase();
  const cleanName = normalizeComparableText(candidate.candidateName);
  const cleanFileName = normalizeComparableText(candidate.fileName);

  if (cleanSha) {
    const shaMatch = employerResumes.find(
      (item) => (item.fileSha256 || '').trim().toLowerCase() === cleanSha
    );
    if (shaMatch) {
      return { existing: shaMatch, matchReason: 'SHA256' };
    }
  }

  if (cleanName.length >= 3) {
    const nameMatch = employerResumes.find(
      (item) => normalizeComparableText(item.candidateNameHint) === cleanName
    );
    if (nameMatch) {
      return { existing: nameMatch, matchReason: 'NAME' };
    }
  }

  if (cleanFileName.length >= 5) {
    const fileMatch = employerResumes.find(
      (item) => normalizeComparableText(item.fileName) === cleanFileName
    );
    if (fileMatch) {
      return { existing: fileMatch, matchReason: 'FILENAME' };
    }
  }

  return null;
}

export function findDuplicateExtractionCandidate(
  candidate: {
    sourceResumeId: string;
    candidateName?: string;
    phone?: string;
  },
  existingRows: ResumeBankExtractionRow[]
): DuplicateExtractionMatch | null {
  const cleanSourceId = candidate.sourceResumeId.trim();
  if (cleanSourceId) {
    const bySource = existingRows.find((row) => row.sourceResumeId === cleanSourceId);
    if (bySource) {
      return { existingRow: bySource, reason: 'SOURCE_RESUME' };
    }
  }

  const cleanPhone = normalizeComparablePhone(candidate.phone);
  if (cleanPhone.length >= 7) {
    const byPhone = existingRows.find(
      (row) => normalizeComparablePhone(row.phoneNo) === cleanPhone
    );
    if (byPhone) {
      return { existingRow: byPhone, reason: 'PHONE' };
    }
  }

  const cleanName = normalizeComparableText(candidate.candidateName);
  if (cleanName.length >= 4) {
    const byName = existingRows.find(
      (row) => normalizeComparableText(row.applicantName) === cleanName
    );
    if (byName) {
      return { existingRow: byName, reason: 'NAME' };
    }
  }

  return null;
}

function matchEmployerCity(raw?: string): EmployerUploadCity | '' {
  const norm = normalizeComparableText(raw);
  if (!norm) return '';
  const exact = EMPLOYER_UPLOAD_CITIES.find((c) => c.toLowerCase() === norm);
  if (exact) return exact;
  if (norm.includes('giza')) return 'Giza';
  if (norm.includes('cairo')) return 'Cairo';
  if (norm.length >= 2) return 'Out of Cairo';
  return '';
}

function matchEnglishLevel(raw?: string): EmployerEnglishLevel | '' {
  const norm = normalizeComparableText(raw);
  if (!norm) return '';
  const exact = EMPLOYER_ENGLISH_LEVELS.find((lvl) => lvl.toLowerCase() === norm);
  if (exact) return exact;
  if (norm.includes('native') || norm.includes('bilingual')) return 'Native';
  if (norm.includes('fluent') || norm.includes('c1') || norm.includes('c2')) return 'Fluent';
  if (norm.includes('very good') || norm.includes('b2') || norm.includes('upper')) return 'Very Good';
  if (norm.includes('good') || norm.includes('intermediate') || norm.includes('b1')) return 'Good';
  if (norm.includes('basic') || norm.includes('beginner') || norm.includes('a1') || norm.includes('a2')) {
    return 'Basic';
  }
  return '';
}

export function mergePrefillIntoEmployerIntakeForm(
  current: EmployerManualIntakeForm,
  prefill: EmployerIntakePrefillInput
): EmployerManualIntakeForm {
  const nextCity = current.city || matchEmployerCity(prefill.city);
  const nextEnglish = current.englishLevel || matchEnglishLevel(prefill.englishLevel);

  const incomingSoftware = Array.isArray(prefill.softwareSkills)
    ? prefill.softwareSkills.filter((sw): sw is EmployerSoftwareOption =>
        EMPLOYER_SOFTWARE_OPTIONS.includes(sw as EmployerSoftwareOption)
      )
    : [];

  const nextSoftware =
    current.softwareSkills.length > 0
      ? current.softwareSkills
      : incomingSoftware.includes('None') && incomingSoftware.length > 1
        ? incomingSoftware.filter((sw) => sw !== 'None')
        : Array.from(new Set(incomingSoftware));

  const currentHasTypedExp = current.experiences.some(
    (exp) => exp.job.trim().length > 0 || exp.company.trim().length > 0
  );

  const incomingExps: EmployerManualExperienceEntry[] = Array.isArray(prefill.experiences)
    ? prefill.experiences
        .slice(0, MAX_EMPLOYER_EXPERIENCES)
        .map((exp) => ({
          job: (exp.job || '').trim(),
          company: (exp.company || '').trim(),
          start: (exp.start || '').trim(),
          end: (exp.end || '').trim(),
        }))
        .filter((exp) => exp.job || exp.company)
    : [];

  const shouldUseIncomingExps = !currentHasTypedExp && !current.noPriorExperience && incomingExps.length > 0;

  return {
    ...current,
    candidateName: current.candidateName.trim()
      ? current.candidateName
      : (prefill.candidateName || '').trim(),
    jobTitle: current.jobTitle.trim() ? current.jobTitle : (prefill.jobTitle || '').trim(),
    dateOfBirth: current.dateOfBirth.trim()
      ? current.dateOfBirth
      : (prefill.dateOfBirth || '').trim(),
    area: current.area.trim() ? current.area : (prefill.area || '').trim(),
    city: nextCity,
    educationMajor: current.educationMajor.trim()
      ? current.educationMajor
      : (prefill.educationMajor || '').trim(),
    englishLevel: nextEnglish,
    softwareSkills: nextSoftware,
    experiences: shouldUseIncomingExps ? incomingExps : current.experiences,
    notes: current.notes.trim() ? current.notes : (prefill.notes || '').trim(),
  };
}
