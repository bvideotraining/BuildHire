import {
  createInitialEmployerIntakeForm,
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

export interface DuplicateEmployerUploadMatch<
  T extends EmployerResumeFilterableRecord & { fileSha256?: string } = EmployerResumeFilterableRecord & {
    fileSha256?: string;
  },
> {
  existing: T;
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
): DuplicateEmployerUploadMatch<T> | null {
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

export type CvDetectedLanguage = 'ENGLISH' | 'ARABIC' | 'MIXED' | 'UNKNOWN';

export function normalizeArabicIndicDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0));
}

export function detectCvTextLanguage(text?: string): CvDetectedLanguage {
  const sample = (text || '').trim();
  if (!sample) return 'UNKNOWN';
  const arabicMatches = sample.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || [];
  const latinMatches = sample.match(/[A-Za-z]/g) || [];
  const arabicCount = arabicMatches.length;
  const latinCount = latinMatches.length;
  const totalLetters = arabicCount + latinCount;
  if (totalLetters < 6) return 'UNKNOWN';

  const arabicRatio = arabicCount / totalLetters;
  if (arabicCount >= 10 && arabicRatio >= 0.65) return 'ARABIC';
  if (arabicCount >= 8 && latinCount >= 12) return 'MIXED';
  if (arabicCount >= 4 && latinCount === 0) return 'ARABIC';
  if (latinCount >= 6 && arabicCount <= 3) return 'ENGLISH';
  return arabicRatio >= 0.5 ? 'ARABIC' : 'ENGLISH';
}

export function normalizeDetectedCvLanguage(
  raw?: string,
  fallbackText?: string
): CvDetectedLanguage {
  const norm = normalizeComparableText(raw).toUpperCase();
  if (norm === 'ARABIC' || norm === 'AR') return 'ARABIC';
  if (norm === 'ENGLISH' || norm === 'EN') return 'ENGLISH';
  if (norm === 'MIXED' || norm === 'BILINGUAL') return 'MIXED';
  if (norm.includes('ARABIC') && norm.includes('ENGLISH')) return 'MIXED';
  if (norm.includes('ARABIC')) return 'ARABIC';
  if (norm.includes('ENGLISH')) return 'ENGLISH';
  return detectCvTextLanguage(fallbackText);
}

export function normalizePrefillExperienceEnd(value?: string): string {
  const cleaned = normalizeArabicIndicDigits(value || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (
    lower === 'present' ||
    lower === 'current' ||
    lower === 'now' ||
    lower === 'till now' ||
    lower === 'to date' ||
    lower.includes('حتى الآن') ||
    lower.includes('حتى الان') ||
    lower.includes('الآن') ||
    lower.includes('الان') ||
    lower.includes('حالياً') ||
    lower.includes('حاليا')
  ) {
    return 'Present';
  }
  return cleaned;
}

function normalizePrefillSoftwareSkill(raw: string): EmployerSoftwareOption | null {
  if (EMPLOYER_SOFTWARE_OPTIONS.includes(raw as EmployerSoftwareOption)) {
    return raw as EmployerSoftwareOption;
  }
  const norm = normalizeComparableText(raw);
  if (!norm) return null;
  if (norm === 'none' || norm.includes('لا يوجد') || norm.includes('بدون')) return 'None';
  if (
    norm.includes('autocad') ||
    norm.includes('revit') ||
    norm.includes('shop drawing') ||
    norm.includes('cad') ||
    norm.includes('أوتوكاد') ||
    norm.includes('اوتوكاد') ||
    norm.includes('ريفيت') ||
    norm.includes('رسومات تنفيذية')
  ) {
    return 'Shop Drawing';
  }
  if (
    norm.includes('primavera') ||
    norm.includes('planning') ||
    norm.includes('ms project') ||
    norm.includes('بريمافيرا') ||
    norm.includes('تخطيط')
  ) {
    return 'Planning';
  }
  if (norm.includes('erp') || norm.includes('sap') || norm.includes('oracle') || norm.includes('odoo')) {
    return 'ERP';
  }
  if (norm.includes('sharepoint') || norm.includes('شير بوينت')) {
    return 'SharePoint';
  }
  if (norm.includes('pdf') || norm.includes('acrobat')) {
    return 'PDF';
  }
  if (
    norm.includes('office') ||
    norm.includes('excel') ||
    norm.includes('word') ||
    norm.includes('powerpoint') ||
    norm.includes('أوفيس') ||
    norm.includes('اوفيس') ||
    norm.includes('إكسل') ||
    norm.includes('اكسل') ||
    norm.includes('وورد')
  ) {
    return 'Office';
  }
  return null;
}

function matchEmployerCity(raw?: string): EmployerUploadCity | '' {
  const norm = normalizeComparableText(normalizeArabicIndicDigits(raw || ''));
  if (!norm) return '';
  const exact = EMPLOYER_UPLOAD_CITIES.find((c) => c.toLowerCase() === norm);
  if (exact) return exact;
  if (
    norm.includes('giza') ||
    norm.includes('جيزة') ||
    norm.includes('الجيزة') ||
    norm.includes('دقي') ||
    norm.includes('المهندسين') ||
    norm.includes('أكتوبر') ||
    norm.includes('اكتوبر') ||
    norm.includes('زايد') ||
    norm.includes('فيصل') ||
    norm.includes('الهرم')
  ) {
    return 'Giza';
  }
  if (
    norm.includes('cairo') ||
    norm.includes('قاهرة') ||
    norm.includes('القاهرة') ||
    norm.includes('مدينة نصر') ||
    norm.includes('المعادي') ||
    norm.includes('التجمع') ||
    norm.includes('مصر الجديدة') ||
    norm.includes('حلوان') ||
    norm.includes('شبرا')
  ) {
    return 'Cairo';
  }
  if (norm.length >= 2) return 'Out of Cairo';
  return '';
}

function matchEnglishLevel(raw?: string): EmployerEnglishLevel | '' {
  const norm = normalizeComparableText(raw);
  if (!norm) return '';
  const exact = EMPLOYER_ENGLISH_LEVELS.find((lvl) => lvl.toLowerCase() === norm);
  if (exact) return exact;
  if (norm.includes('native') || norm.includes('bilingual') || norm.includes('اللغة الأم') || norm.includes('لغة أم')) {
    return 'Native';
  }
  if (
    norm.includes('fluent') ||
    norm.includes('c1') ||
    norm.includes('c2') ||
    norm.includes('excellent') ||
    norm.includes('ممتاز') ||
    norm.includes('بطلاقة') ||
    norm.includes('طلاقة')
  ) {
    return 'Fluent';
  }
  if (
    norm.includes('very good') ||
    norm.includes('b2') ||
    norm.includes('upper') ||
    norm.includes('جيد جداً') ||
    norm.includes('جيد جدا')
  ) {
    return 'Very Good';
  }
  if (norm.includes('good') || norm.includes('intermediate') || norm.includes('b1') || norm.includes('جيد')) {
    return 'Good';
  }
  if (
    norm.includes('basic') ||
    norm.includes('beginner') ||
    norm.includes('a1') ||
    norm.includes('a2') ||
    norm.includes('مقبول') ||
    norm.includes('أساسي') ||
    norm.includes('اساسي') ||
    norm.includes('مبتدئ') ||
    norm.includes('ضعيف')
  ) {
    return 'Basic';
  }
  return '';
}

export function mergePrefillIntoEmployerIntakeForm(
  current: EmployerManualIntakeForm,
  prefill: EmployerIntakePrefillInput,
  options?: { overwriteExisting?: boolean }
): EmployerManualIntakeForm {
  const base = options?.overwriteExisting
    ? createInitialEmployerIntakeForm(current.companyName)
    : current;

  const nextCity = base.city || matchEmployerCity(prefill.city);
  const nextEnglish = base.englishLevel || matchEnglishLevel(prefill.englishLevel);

  const incomingSoftware = Array.isArray(prefill.softwareSkills)
    ? prefill.softwareSkills
        .map((sw) => normalizePrefillSoftwareSkill(String(sw)))
        .filter((sw): sw is EmployerSoftwareOption => sw !== null)
    : [];

  const nextSoftware =
    base.softwareSkills.length > 0
      ? base.softwareSkills
      : incomingSoftware.includes('None') && incomingSoftware.length > 1
        ? Array.from(new Set(incomingSoftware.filter((sw) => sw !== 'None')))
        : Array.from(new Set(incomingSoftware));

  const currentHasTypedExp = base.experiences.some(
    (exp) => exp.job.trim().length > 0 || exp.company.trim().length > 0
  );

  const incomingExps: EmployerManualExperienceEntry[] = Array.isArray(prefill.experiences)
    ? prefill.experiences
        .slice(0, MAX_EMPLOYER_EXPERIENCES)
        .map((exp) => ({
          job: (exp.job || '').trim(),
          company: (exp.company || '').trim(),
          start: normalizeArabicIndicDigits(exp.start || '').trim(),
          end: normalizePrefillExperienceEnd(exp.end),
        }))
        .filter((exp) => exp.job || exp.company)
    : [];

  const shouldUseIncomingExps = !currentHasTypedExp && !base.noPriorExperience && incomingExps.length > 0;

  return {
    ...base,
    candidateName: base.candidateName.trim()
      ? base.candidateName
      : (prefill.candidateName || '').trim(),
    jobTitle: base.jobTitle.trim() ? base.jobTitle : (prefill.jobTitle || '').trim(),
    dateOfBirth: base.dateOfBirth.trim()
      ? base.dateOfBirth
      : normalizeArabicIndicDigits(prefill.dateOfBirth || '').trim(),
    area: base.area.trim() ? base.area : (prefill.area || '').trim(),
    city: nextCity,
    educationMajor: base.educationMajor.trim()
      ? base.educationMajor
      : (prefill.educationMajor || '').trim(),
    englishLevel: nextEnglish,
    softwareSkills: nextSoftware,
    experiences: shouldUseIncomingExps ? incomingExps : base.experiences,
    notes: base.notes.trim() ? base.notes : (prefill.notes || '').trim(),
  };
}

export type BatchExtractScope = 'UNEXTRACTED' | 'ALL';

export function selectResumesForCountExtraction<T extends { id: string }>(
  items: T[],
  extractedSourceIds: Set<string>,
  options: {
    count: number | 'ALL';
    scope: BatchExtractScope;
  }
): {
  eligibleItems: T[];
  selectedItems: T[];
  unextractedCount: number;
} {
  const unextractedItems = items.filter((item) => !extractedSourceIds.has(item.id));
  const eligibleItems = options.scope === 'UNEXTRACTED' ? unextractedItems : items;
  if (options.count === 'ALL') {
    return {
      eligibleItems,
      selectedItems: eligibleItems,
      unextractedCount: unextractedItems.length,
    };
  }
  const safeCount = Number.isFinite(options.count)
    ? Math.max(0, Math.floor(options.count))
    : 0;
  return {
    eligibleItems,
    selectedItems: eligibleItems.slice(0, safeCount),
    unextractedCount: unextractedItems.length,
  };
}

export function resolveSnapshotSortMillis(
  updatedMs: number,
  createdMs: number,
  hasPendingWrites = false,
  nowMs = Date.now()
): number {
  if (Number.isFinite(updatedMs) && updatedMs > 0) return updatedMs;
  if (Number.isFinite(createdMs) && createdMs > 0) return createdMs;
  if (hasPendingWrites) return nowMs;
  return 0;
}

const EMPTY_PREFILL_PLACEHOLDERS = new Set([
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
  'unknown',
  'not specified',
  'not provided',
  '-',
  '--',
]);

function cleanPrefillString(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  if (EMPTY_PREFILL_PLACEHOLDERS.has(trimmed.toLowerCase())) return '';
  return trimmed;
}

export function sanitizeExtractedPrefillPayload(
  rawInput: unknown
): EmployerIntakePrefillInput & { detectedLanguage?: CvDetectedLanguage } {
  const unwrapped = Array.isArray(rawInput) ? rawInput[0] : rawInput;
  const objRaw =
    unwrapped && typeof unwrapped === 'object' ? (unwrapped as Record<string, unknown>) : {};
  const obj =
    objRaw.intake && typeof objRaw.intake === 'object' && !Array.isArray(objRaw.intake)
      ? (objRaw.intake as Record<string, unknown>)
      : objRaw.data && typeof objRaw.data === 'object' && !Array.isArray(objRaw.data)
        ? (objRaw.data as Record<string, unknown>)
        : objRaw;

  const candidateName =
    cleanPrefillString(obj.candidateName) ||
    cleanPrefillString(obj.fullName) ||
    cleanPrefillString(obj.applicantName) ||
    cleanPrefillString(obj.name);

  const jobTitle =
    cleanPrefillString(obj.jobTitle) ||
    cleanPrefillString(obj.latestJobTitle) ||
    cleanPrefillString(obj.title) ||
    cleanPrefillString(obj.position);

  const dateOfBirth =
    cleanPrefillString(obj.dateOfBirth) || cleanPrefillString(obj.dob) || cleanPrefillString(obj.birthDate);

  const area =
    cleanPrefillString(obj.area) ||
    cleanPrefillString(obj.addressArea) ||
    cleanPrefillString(obj.district) ||
    cleanPrefillString(obj.neighborhood);

  const city =
    cleanPrefillString(obj.city) ||
    cleanPrefillString(obj.addressCity) ||
    cleanPrefillString(obj.governorate) ||
    cleanPrefillString(obj.location);

  const educationMajor =
    cleanPrefillString(obj.educationMajor) ||
    cleanPrefillString(obj.major) ||
    cleanPrefillString(obj.education) ||
    cleanPrefillString(obj.degree);

  const englishLevel =
    cleanPrefillString(obj.englishLevel) || cleanPrefillString(obj.englishProficiency);

  const rawSoftware = Array.isArray(obj.softwareSkills)
    ? obj.softwareSkills
    : Array.isArray(obj.software)
      ? obj.software
      : typeof obj.softwareSkills === 'string'
        ? obj.softwareSkills.split(/[,،\n]+/)
        : [];

  const softwareSkills = rawSoftware
    .map((item) => cleanPrefillString(item))
    .filter(Boolean);

  const rawExps = Array.isArray(obj.experiences)
    ? obj.experiences
    : Array.isArray(obj.experience)
      ? obj.experience
      : Array.isArray(obj.workHistory)
        ? obj.workHistory
        : [];

  const experiences = rawExps
    .slice(0, MAX_EMPLOYER_EXPERIENCES)
    .map((entry) => {
      const e = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
      return {
        job: cleanPrefillString(e.job) || cleanPrefillString(e.jobTitle) || cleanPrefillString(e.role),
        company: cleanPrefillString(e.company) || cleanPrefillString(e.employer) || cleanPrefillString(e.organization),
        start: cleanPrefillString(e.start) || cleanPrefillString(e.startDate),
        end: cleanPrefillString(e.end) || cleanPrefillString(e.endDate),
      };
    })
    .filter((entry) => Boolean(entry.job || entry.company));

  const notes = cleanPrefillString(obj.notes) || cleanPrefillString(obj.summary);
  const rawLang = cleanPrefillString(obj.detectedLanguage);

  return {
    ...(rawLang ? { detectedLanguage: normalizeDetectedCvLanguage(rawLang) } : {}),
    candidateName,
    jobTitle,
    dateOfBirth,
    area,
    city,
    educationMajor,
    englishLevel,
    softwareSkills,
    experiences,
    notes,
  };
}

export function hasPrefillIntakeContent(intake?: EmployerIntakePrefillInput | null): boolean {
  if (!intake) return false;
  if (cleanPrefillString(intake.candidateName)) return true;
  if (cleanPrefillString(intake.jobTitle)) return true;
  if (cleanPrefillString(intake.area)) return true;
  if (cleanPrefillString(intake.city)) return true;
  if (cleanPrefillString(intake.educationMajor)) return true;
  if (cleanPrefillString(intake.englishLevel)) return true;
  if (cleanPrefillString(intake.dateOfBirth)) return true;
  if (cleanPrefillString(intake.notes)) return true;
  if (
    Array.isArray(intake.softwareSkills) &&
    intake.softwareSkills.some((sw) => {
      const cleaned = cleanPrefillString(sw);
      return cleaned && cleaned.toLowerCase() !== 'none';
    })
  ) {
    return true;
  }
  if (
    Array.isArray(intake.experiences) &&
    intake.experiences.some(
      (exp) => Boolean(cleanPrefillString(exp?.job) || cleanPrefillString(exp?.company))
    )
  ) {
    return true;
  }
  return false;
}


