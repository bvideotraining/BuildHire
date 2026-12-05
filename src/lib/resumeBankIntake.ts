import type {
  ResumeBankExtractionRow,
} from './resumeBankSheet.ts';
import {
  computeResumeBankAge,
  RESUME_BANK_COLUMN_MAX_LEN,
} from './resumeBankSheet.ts';

export const EMPLOYER_UPLOAD_CITIES = ['Out of Cairo', 'Cairo', 'Giza'] as const;
export type EmployerUploadCity = (typeof EMPLOYER_UPLOAD_CITIES)[number];

export const EMPLOYER_ENGLISH_LEVELS = [
  'Basic',
  'Good',
  'Very Good',
  'Fluent',
  'Native',
] as const;
export type EmployerEnglishLevel = (typeof EMPLOYER_ENGLISH_LEVELS)[number];

export const EMPLOYER_SOFTWARE_OPTIONS = [
  'None',
  'Office',
  'PDF',
  'SharePoint',
  'ERP',
  'Shop Drawing',
  'Planning',
] as const;
export type EmployerSoftwareOption = (typeof EMPLOYER_SOFTWARE_OPTIONS)[number];

export const MAX_EMPLOYER_EXPERIENCES = 3;

export interface EmployerManualExperienceEntry {
  job: string;
  company: string;
  start: string;
  end: string;
}

export interface EmployerManualIntakeForm {
  candidateName: string;
  jobTitle: string;
  dateOfBirth: string;
  area: string;
  city: EmployerUploadCity | '';
  educationMajor: string;
  experiences: EmployerManualExperienceEntry[];
  noPriorExperience: boolean;
  englishLevel: EmployerEnglishLevel | '';
  softwareSkills: EmployerSoftwareOption[];
  companyName: string;
  notes: string;
}

export interface SanitizedEmployerManualIntake {
  candidateNameHint: string;
  jobTitle: string;
  dateOfBirth: string;
  age: string;
  ageYears: number;
  area: string;
  city: EmployerUploadCity;
  educationMajor: string;
  experiences: EmployerManualExperienceEntry[];
  englishLevel: EmployerEnglishLevel;
  softwareSkills: EmployerSoftwareOption[];
  companyName: string;
  notes: string;
}

export interface EmployerIntakeValidationResult {
  valid: boolean;
  missingLabelsEn: string[];
  missingLabelsAr: string[];
  fieldErrors: {
    candidateName?: string;
    jobTitle?: string;
    dateOfBirth?: string;
    area?: string;
    city?: string;
    educationMajor?: string;
    englishLevel?: string;
    experiences?: string;
  };
}

export interface EmployerResumeFilterState {
  search: string;
  city: 'ALL' | EmployerUploadCity;
  area: string;
  jobTitle: string;
  educationMajor: string;
  englishLevel: 'ALL' | EmployerEnglishLevel;
  englishAtLeast: boolean;
  software: EmployerSoftwareOption[];
  ageMin: string;
  ageMax: string;
  metadataStatus?: 'ALL' | 'INCOMPLETE';
}

export interface EmployerResumeFilterableRecord {
  id: string;
  fileName: string;
  uploadedByName: string;
  companyName: string;
  candidateNameHint: string;
  extractedPreviewText: string;
  notes: string;
  jobTitle?: string;
  dateOfBirth?: string;
  age?: string;
  ageYears?: number;
  area?: string;
  city?: EmployerUploadCity | '';
  educationMajor?: string;
  experiences?: EmployerManualExperienceEntry[];
  englishLevel?: EmployerEnglishLevel | '';
  softwareSkills?: EmployerSoftwareOption[];
}

export function createEmptyExperienceEntry(): EmployerManualExperienceEntry {
  return { job: '', company: '', start: '', end: '' };
}

export function createInitialEmployerIntakeForm(defaultCompanyName = ''): EmployerManualIntakeForm {
  return {
    candidateName: '',
    jobTitle: '',
    dateOfBirth: '',
    area: '',
    city: '',
    educationMajor: '',
    experiences: [createEmptyExperienceEntry()],
    noPriorExperience: false,
    englishLevel: '',
    softwareSkills: [],
    companyName: defaultCompanyName,
    notes: '',
  };
}

export function createEmployerIntakeFormFromRecord(
  record: EmployerResumeFilterableRecord
): EmployerManualIntakeForm {
  const validCity = EMPLOYER_UPLOAD_CITIES.includes(record.city as EmployerUploadCity)
    ? (record.city as EmployerUploadCity)
    : '';
  const validEnglish = EMPLOYER_ENGLISH_LEVELS.includes(record.englishLevel as EmployerEnglishLevel)
    ? (record.englishLevel as EmployerEnglishLevel)
    : '';
  const validSoftware = Array.isArray(record.softwareSkills)
    ? Array.from(
        new Set(
          record.softwareSkills.filter((sw): sw is EmployerSoftwareOption =>
            EMPLOYER_SOFTWARE_OPTIONS.includes(sw)
          )
        )
      ).slice(0, EMPLOYER_SOFTWARE_OPTIONS.length)
    : [];

  const hasExplicitExperiencesArray = Array.isArray(record.experiences);
  const savedExperiences = hasExplicitExperiencesArray
    ? record.experiences!.slice(0, MAX_EMPLOYER_EXPERIENCES).map((exp) => ({
        job: exp.job || '',
        company: exp.company || '',
        start: exp.start || '',
        end: exp.end || '',
      }))
    : [];

  const isExplicitFreshGrad = hasExplicitExperiencesArray && savedExperiences.length === 0;

  return {
    candidateName: record.candidateNameHint || '',
    jobTitle: record.jobTitle || '',
    dateOfBirth: record.dateOfBirth || '',
    area: record.area || '',
    city: validCity,
    educationMajor: record.educationMajor || '',
    experiences:
      savedExperiences.length > 0 ? savedExperiences : [createEmptyExperienceEntry()],
    noPriorExperience: isExplicitFreshGrad,
    englishLevel: validEnglish,
    softwareSkills: validSoftware,
    companyName: record.companyName || '',
    notes: record.notes || '',
  };
}

export function hasCompleteEmployerIntakeMetadata(
  record: EmployerResumeFilterableRecord,
  referenceDate: Date = new Date()
): boolean {
  if (!Array.isArray(record.experiences)) {
    return false;
  }
  const form = createEmployerIntakeFormFromRecord(record);
  return validateEmployerManualIntake(form, referenceDate).valid;
}

export function toggleEmployerSoftwareSelection(
  current: EmployerSoftwareOption[],
  option: EmployerSoftwareOption,
  checked: boolean
): EmployerSoftwareOption[] {
  if (option === 'None') {
    return checked ? ['None'] : [];
  }
  const set = new Set<EmployerSoftwareOption>(
    current.filter((item) => item !== 'None' && EMPLOYER_SOFTWARE_OPTIONS.includes(item))
  );
  if (checked) {
    set.add(option);
  } else {
    set.delete(option);
  }
  return Array.from(set);
}

export function createInitialEmployerFilterState(): EmployerResumeFilterState {
  return {
    search: '',
    city: 'ALL',
    area: '',
    jobTitle: '',
    educationMajor: '',
    englishLevel: 'ALL',
    englishAtLeast: true,
    software: [],
    ageMin: '',
    ageMax: '',
    metadataStatus: 'ALL',
  };
}

export function calculateAgeFromDob(
  dateOfBirth: string,
  referenceDate: Date = new Date()
): {
  ageYears: number | null;
  ageDisplay: string;
  valid: boolean;
  reason?: string;
} {
  const cleaned = dateOfBirth.trim();
  if (!cleaned) {
    return { ageYears: null, ageDisplay: '', valid: false, reason: 'Date of Birth is required.' };
  }

  const match = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return {
      ageYears: null,
      ageDisplay: '',
      valid: false,
      reason: 'Enter a valid Date of Birth.',
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const parsedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    return { ageYears: null, ageDisplay: '', valid: false, reason: 'Invalid calendar date.' };
  }

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();

  let age = refYear - year;
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age -= 1;
  }

  if (age < 16 || age > 85) {
    return {
      ageYears: null,
      ageDisplay: '',
      valid: false,
      reason: 'Candidate age must be between 16 and 85 years.',
    };
  }

  return {
    ageYears: age,
    ageDisplay: String(age),
    valid: true,
  };
}

export function validateEmployerManualIntake(
  form: EmployerManualIntakeForm,
  referenceDate: Date = new Date()
): EmployerIntakeValidationResult {
  const missingLabelsEn: string[] = [];
  const missingLabelsAr: string[] = [];
  const fieldErrors: EmployerIntakeValidationResult['fieldErrors'] = {};

  if (form.candidateName.trim().length < 2) {
    fieldErrors.candidateName = 'Candidate name is required.';
    missingLabelsEn.push('Name');
    missingLabelsAr.push('الاسم');
  }

  if (form.jobTitle.trim().length < 2) {
    fieldErrors.jobTitle = 'Job title is required.';
    missingLabelsEn.push('Job Title');
    missingLabelsAr.push('المسمى الوظيفي');
  }

  if (form.dateOfBirth.trim()) {
    const dobCheck = calculateAgeFromDob(form.dateOfBirth, referenceDate);
    if (!dobCheck.valid) {
      fieldErrors.dateOfBirth = dobCheck.reason || 'Enter a valid Date of Birth.';
      missingLabelsEn.push('Date of Birth');
      missingLabelsAr.push('تاريخ الميلاد');
    }
  }

  if (form.area.trim().length < 2) {
    fieldErrors.area = 'Area is required.';
    missingLabelsEn.push('Area');
    missingLabelsAr.push('المنطقة');
  }

  if (!EMPLOYER_UPLOAD_CITIES.includes(form.city as EmployerUploadCity)) {
    fieldErrors.city = 'Select Out of Cairo, Cairo, or Giza.';
    missingLabelsEn.push('City');
    missingLabelsAr.push('المدينة');
  }

  if (form.educationMajor.trim().length < 2) {
    fieldErrors.educationMajor = 'Education major is required.';
    missingLabelsEn.push('Education Major');
    missingLabelsAr.push('التخصص الدراسي');
  }

  if (!EMPLOYER_ENGLISH_LEVELS.includes(form.englishLevel as EmployerEnglishLevel)) {
    fieldErrors.englishLevel = 'Select candidate English level.';
    missingLabelsEn.push('English Level');
    missingLabelsAr.push('مستوى الإنجليزية');
  }

  if (!form.noPriorExperience) {
    if (form.experiences.length === 0) {
      fieldErrors.experiences = 'Add at least 1 experience or mark Fresh Graduate / No experience.';
      missingLabelsEn.push('Experience');
      missingLabelsAr.push('الخبرة');
    } else if (form.experiences.length > MAX_EMPLOYER_EXPERIENCES) {
      fieldErrors.experiences = 'Up to 3 experiences allowed.';
      missingLabelsEn.push('Experience');
      missingLabelsAr.push('الخبرة');
    } else {
      for (let i = 0; i < form.experiences.length; i += 1) {
        const exp = form.experiences[i];
        const job = exp.job.trim();
        const company = exp.company.trim();
        const start = exp.start.trim();
        const end = exp.end.trim();
        if (!job || !company) {
          fieldErrors.experiences = `Complete Job and Company for Experience #${i + 1}.`;
          missingLabelsEn.push(`Experience #${i + 1}`);
          missingLabelsAr.push(`الخبرة #${i + 1}`);
          break;
        }
        if (
          start &&
          end &&
          /^\d{4}-\d{2}$/.test(start) &&
          /^\d{4}-\d{2}$/.test(end) &&
          end < start
        ) {
          fieldErrors.experiences = `Experience #${i + 1}: End date cannot be before Start date.`;
          missingLabelsEn.push(`Experience #${i + 1} Dates`);
          missingLabelsAr.push(`تواريخ الخبرة #${i + 1}`);
          break;
        }
      }
    }
  }

  return {
    valid: missingLabelsEn.length === 0,
    missingLabelsEn,
    missingLabelsAr,
    fieldErrors,
  };
}

export function sanitizeEmployerManualIntake(
  form: EmployerManualIntakeForm,
  referenceDate: Date = new Date()
): SanitizedEmployerManualIntake {
  const trimmedDob = form.dateOfBirth.trim();
  const dobCheck = trimmedDob ? calculateAgeFromDob(trimmedDob, referenceDate) : null;
  const ageYears = dobCheck?.valid && dobCheck.ageYears !== null ? dobCheck.ageYears : 0;

  const cleanCity: EmployerUploadCity = EMPLOYER_UPLOAD_CITIES.includes(
    form.city as EmployerUploadCity
  )
    ? (form.city as EmployerUploadCity)
    : 'Cairo';

  const cleanEnglish: EmployerEnglishLevel = EMPLOYER_ENGLISH_LEVELS.includes(
    form.englishLevel as EmployerEnglishLevel
  )
    ? (form.englishLevel as EmployerEnglishLevel)
    : 'Good';

  const cleanSoftwareSet = new Set<EmployerSoftwareOption>();
  for (const item of form.softwareSkills) {
    if (EMPLOYER_SOFTWARE_OPTIONS.includes(item)) {
      cleanSoftwareSet.add(item);
    }
  }
  if (cleanSoftwareSet.has('None') && cleanSoftwareSet.size > 1) {
    cleanSoftwareSet.delete('None');
  }

  const cleanExperiences: EmployerManualExperienceEntry[] = form.noPriorExperience
    ? []
    : form.experiences
        .slice(0, MAX_EMPLOYER_EXPERIENCES)
        .map((entry) => ({
          job: entry.job.replace(/\s+/g, ' ').trim().slice(0, 160),
          company: entry.company.replace(/\s+/g, ' ').trim().slice(0, 160),
          start: entry.start.replace(/\s+/g, ' ').trim().slice(0, 40),
          end: entry.end.replace(/\s+/g, ' ').trim().slice(0, 40),
        }))
        .filter((entry) => entry.job && entry.company);

  return {
    candidateNameHint: form.candidateName.replace(/\s+/g, ' ').trim().slice(0, 140),
    jobTitle: form.jobTitle.replace(/\s+/g, ' ').trim().slice(0, 160),
    dateOfBirth: dobCheck?.valid ? trimmedDob.slice(0, 40) : '',
    age: dobCheck?.valid ? dobCheck.ageDisplay.slice(0, 40) : '',
    ageYears: Math.max(0, Math.min(100, Math.round(ageYears))),
    area: form.area.replace(/\s+/g, ' ').trim().slice(0, 160),
    city: cleanCity,
    educationMajor: form.educationMajor.replace(/\s+/g, ' ').trim().slice(0, 200),
    experiences: cleanExperiences,
    englishLevel: cleanEnglish,
    softwareSkills: Array.from(cleanSoftwareSet).slice(0, EMPLOYER_SOFTWARE_OPTIONS.length),
    companyName: form.companyName.replace(/\s+/g, ' ').trim().slice(0, 140),
    notes: form.notes.trim().slice(0, 1000),
  };
}

export function formatExperienceSpan(entry: EmployerManualExperienceEntry): string {
  const start = entry.start.trim();
  const end = entry.end.trim();
  if (!start && !end) return '';
  if (start && end) return `${start} - ${end}`;
  if (start) return start;
  return end === 'Present' ? 'Present' : `Until ${end}`;
}

export function buildEmployerIntakeSummaryText(
  doc: EmployerResumeFilterableRecord
): string {
  const lines: string[] = [];
  if (doc.candidateNameHint) lines.push(`Applicant Name: ${doc.candidateNameHint}`);
  if (doc.jobTitle) lines.push(`Job Title: ${doc.jobTitle}`);
  if (doc.dateOfBirth) lines.push(`Date of Birth: ${doc.dateOfBirth}`);
  if (doc.age) lines.push(`Age: ${doc.age}`);
  if (doc.area) lines.push(`Address Area: ${doc.area}`);
  if (doc.city) lines.push(`Address City: ${doc.city}`);
  if (doc.educationMajor) lines.push(`Education Major: ${doc.educationMajor}`);
  if (doc.englishLevel) lines.push(`English Level: English (${doc.englishLevel})`);
  if (Array.isArray(doc.softwareSkills) && doc.softwareSkills.length > 0) {
    lines.push(`Software Skills: ${doc.softwareSkills.join(', ')}`);
  }
  if (Array.isArray(doc.experiences) && doc.experiences.length > 0) {
    lines.push('Experiences:');
    doc.experiences.forEach((exp, idx) => {
      const span = formatExperienceSpan(exp);
      lines.push(
        span
          ? `${idx + 1}. ${exp.job} | ${exp.company} | ${span}`
          : `${idx + 1}. ${exp.job} | ${exp.company}`
      );
    });
  }
  if (doc.notes) lines.push(`Employer Notes: ${doc.notes}`);
  return lines.join('\n').trim();
}

function getEnglishRank(level?: EmployerEnglishLevel | ''): number {
  if (!level) return -1;
  return EMPLOYER_ENGLISH_LEVELS.indexOf(level);
}

export function filterEmployerManualResumes<T extends EmployerResumeFilterableRecord>(
  resumes: T[],
  filter: EmployerResumeFilterState
): T[] {
  const q = filter.search.trim().toLowerCase();
  const areaFilter = filter.area.trim().toLowerCase();
  const jobTitleFilter = filter.jobTitle.trim().toLowerCase();
  const majorFilter = filter.educationMajor.trim().toLowerCase();

  const parsedMinAge =
    filter.ageMin.trim() !== '' && Number.isFinite(Number(filter.ageMin))
      ? Number(filter.ageMin)
      : null;
  const parsedMaxAge =
    filter.ageMax.trim() !== '' && Number.isFinite(Number(filter.ageMax))
      ? Number(filter.ageMax)
      : null;

  const targetEnglishRank =
    filter.englishLevel !== 'ALL' ? getEnglishRank(filter.englishLevel) : -1;

  return resumes.filter((item) => {
    if (filter.metadataStatus === 'INCOMPLETE' && hasCompleteEmployerIntakeMetadata(item)) {
      return false;
    }

    if (filter.city !== 'ALL' && (item.city || '') !== filter.city) {
      return false;
    }

    if (areaFilter && !(item.area || '').toLowerCase().includes(areaFilter)) {
      return false;
    }

    if (majorFilter && !(item.educationMajor || '').toLowerCase().includes(majorFilter)) {
      return false;
    }

    if (jobTitleFilter) {
      const expJobMatches = (item.experiences || []).some((exp) =>
        exp.job.toLowerCase().includes(jobTitleFilter)
      );
      if (
        !(item.jobTitle || '').toLowerCase().includes(jobTitleFilter) &&
        !expJobMatches
      ) {
        return false;
      }
    }

    if (targetEnglishRank >= 0) {
      const itemRank = getEnglishRank(item.englishLevel);
      if (itemRank < 0) return false;
      if (filter.englishAtLeast) {
        if (itemRank < targetEnglishRank) return false;
      } else if (itemRank !== targetEnglishRank) {
        return false;
      }
    }

    if (filter.software.length > 0) {
      const candidateSoftware = new Set(item.softwareSkills || []);
      for (const reqSw of filter.software) {
        if (!candidateSoftware.has(reqSw)) {
          return false;
        }
      }
    }

    if (parsedMinAge !== null || parsedMaxAge !== null) {
      const candidateAge =
        typeof item.ageYears === 'number' && item.ageYears > 0
          ? item.ageYears
          : item.dateOfBirth
            ? calculateAgeFromDob(item.dateOfBirth).ageYears
            : null;
      if (candidateAge === null) return false;
      if (parsedMinAge !== null && candidateAge < parsedMinAge) return false;
      if (parsedMaxAge !== null && candidateAge > parsedMaxAge) return false;
    }

    if (q) {
      const experienceText = (item.experiences || [])
        .map((exp) => `${exp.job} ${exp.company} ${exp.start} ${exp.end}`)
        .join(' ');
      const haystack = [
        item.candidateNameHint,
        item.jobTitle || '',
        item.area || '',
        item.city || '',
        item.educationMajor || '',
        item.englishLevel || '',
        (item.softwareSkills || []).join(' '),
        experienceText,
        item.fileName,
        item.uploadedByName,
        item.companyName,
        item.notes,
        item.extractedPreviewText,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }

    return true;
  });
}

function mergeCommaSeparatedValues(primary: string, additions: string[], maxLen: number): string {
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const part of primary.split(/[,;\n]+/)) {
    const clean = part.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(clean);
    }
  }

  for (const add of additions) {
    const clean = add.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(clean);
    }
  }

  return ordered.join(', ').slice(0, maxLen);
}

export function enrichNormalizedExtractionWithEmployerIntake(
  row: ResumeBankExtractionRow,
  employer: EmployerResumeFilterableRecord,
  referenceDate?: Date
): ResumeBankExtractionRow {
  const next: ResumeBankExtractionRow = { ...row };

  if (!next.applicantName && employer.candidateNameHint) {
    next.applicantName = employer.candidateNameHint.slice(
      0,
      RESUME_BANK_COLUMN_MAX_LEN.applicantName
    );
  }

  if (!next.dateOfBirth && employer.dateOfBirth) {
    next.dateOfBirth = employer.dateOfBirth.slice(0, RESUME_BANK_COLUMN_MAX_LEN.dateOfBirth);
  }

  if (next.dateOfBirth) {
    const computedAge = computeResumeBankAge({
      dateOfBirth: next.dateOfBirth,
      graduationYear: next.graduationYear,
      referenceDate,
    });
    if (computedAge) {
      next.age = computedAge.slice(0, RESUME_BANK_COLUMN_MAX_LEN.age);
    }
  } else if (!next.age && employer.age) {
    next.age = employer.age.slice(0, RESUME_BANK_COLUMN_MAX_LEN.age);
  }

  if (!next.addressArea && employer.area) {
    next.addressArea = employer.area.slice(0, RESUME_BANK_COLUMN_MAX_LEN.addressArea);
  }

  if (!next.addressCity && employer.city) {
    next.addressCity = employer.city.slice(0, RESUME_BANK_COLUMN_MAX_LEN.addressCity);
  }

  if (!next.major && employer.educationMajor) {
    next.major = employer.educationMajor.slice(0, RESUME_BANK_COLUMN_MAX_LEN.major);
  }

  const primaryExp = employer.experiences?.[0];
  if (!next.latestJobTitle) {
    const fallbackTitle = employer.jobTitle || primaryExp?.job || '';
    if (fallbackTitle) {
      next.latestJobTitle = fallbackTitle.slice(0, RESUME_BANK_COLUMN_MAX_LEN.latestJobTitle);
    }
  }

  if (!next.companyName && primaryExp?.company) {
    next.companyName = primaryExp.company.slice(0, RESUME_BANK_COLUMN_MAX_LEN.companyName);
  }

  if (!next.startEndMonthYear && primaryExp) {
    const span = formatExperienceSpan(primaryExp);
    if (span) {
      next.startEndMonthYear = span.slice(0, RESUME_BANK_COLUMN_MAX_LEN.startEndMonthYear);
    }
  }

  if (employer.englishLevel) {
    const hasEnglishAlready = /\benglish\b/i.test(next.skillsLanguage);
    if (!hasEnglishAlready) {
      next.skillsLanguage = mergeCommaSeparatedValues(
        next.skillsLanguage,
        [`English (${employer.englishLevel})`],
        RESUME_BANK_COLUMN_MAX_LEN.skillsLanguage
      );
    }
  }

  if (Array.isArray(employer.softwareSkills) && employer.softwareSkills.length > 0) {
    const concreteSoftware = employer.softwareSkills.filter((sw) => sw !== 'None');
    if (concreteSoftware.length > 0) {
      next.skillsSoftware = mergeCommaSeparatedValues(
        next.skillsSoftware,
        concreteSoftware,
        RESUME_BANK_COLUMN_MAX_LEN.skillsSoftware
      );
    }
  }

  return next;
}

export function buildExtractedRowIntakeSyncPatch(
  existingRow: ResumeBankExtractionRow,
  intake: SanitizedEmployerManualIntake,
  referenceDate?: Date
): Partial<
  Pick<
    ResumeBankExtractionRow,
    | 'applicantName'
    | 'dateOfBirth'
    | 'age'
    | 'addressArea'
    | 'addressCity'
    | 'major'
    | 'latestJobTitle'
    | 'companyName'
    | 'startEndMonthYear'
    | 'skillsLanguage'
    | 'skillsSoftware'
  >
> {
  const computedAge = intake.dateOfBirth
    ? computeResumeBankAge({
        dateOfBirth: intake.dateOfBirth,
        graduationYear: existingRow.graduationYear,
        referenceDate,
      }).slice(0, RESUME_BANK_COLUMN_MAX_LEN.age) ||
      intake.age.slice(0, RESUME_BANK_COLUMN_MAX_LEN.age)
    : '';

  const primaryExp = intake.experiences[0];
  const primarySpan = primaryExp ? formatExperienceSpan(primaryExp) : '';

  const existingLanguages = existingRow.skillsLanguage
    .split(/[,;\n]+/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .filter((part) => !/^english\b/i.test(part));

  const nextSkillsLanguage = mergeCommaSeparatedValues(
    `English (${intake.englishLevel})`,
    existingLanguages,
    RESUME_BANK_COLUMN_MAX_LEN.skillsLanguage
  );

  const concreteSoftware = intake.softwareSkills.filter((sw) => sw !== 'None');
  const nextSkillsSoftware =
    concreteSoftware.length > 0
      ? mergeCommaSeparatedValues(
          existingRow.skillsSoftware,
          concreteSoftware,
          RESUME_BANK_COLUMN_MAX_LEN.skillsSoftware
        )
      : existingRow.skillsSoftware;

  return {
    applicantName: intake.candidateNameHint.slice(0, RESUME_BANK_COLUMN_MAX_LEN.applicantName),
    ...(intake.dateOfBirth
      ? { dateOfBirth: intake.dateOfBirth.slice(0, RESUME_BANK_COLUMN_MAX_LEN.dateOfBirth) }
      : {}),
    ...(computedAge ? { age: computedAge } : {}),
    addressArea: intake.area.slice(0, RESUME_BANK_COLUMN_MAX_LEN.addressArea),
    addressCity: intake.city.slice(0, RESUME_BANK_COLUMN_MAX_LEN.addressCity),
    major: intake.educationMajor.slice(0, RESUME_BANK_COLUMN_MAX_LEN.major),
    latestJobTitle: intake.jobTitle.slice(0, RESUME_BANK_COLUMN_MAX_LEN.latestJobTitle),
    ...(primaryExp?.company
      ? { companyName: primaryExp.company.slice(0, RESUME_BANK_COLUMN_MAX_LEN.companyName) }
      : {}),
    ...(primarySpan
      ? {
          startEndMonthYear: primarySpan.slice(
            0,
            RESUME_BANK_COLUMN_MAX_LEN.startEndMonthYear
          ),
        }
      : {}),
    skillsLanguage: nextSkillsLanguage,
    skillsSoftware: nextSkillsSoftware,
  };
}

