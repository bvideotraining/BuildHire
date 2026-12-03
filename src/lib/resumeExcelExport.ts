import * as XLSX from 'xlsx';

export const RESUME_EXCEL_COLUMNS = [
  'Name',
  'Age (calculated by date of birth or graduation year)',
  'Area, City',
  'Email',
  'phone no.',
  'Education (year, university, major)',
  'Professional Experiences (job title, company, start, end, responsibilities)',
  'Skills or Competencies',
  'Courses',
  'certifications',
  'Language',
] as const;

export type ResumeExcelColumnKey = (typeof RESUME_EXCEL_COLUMNS)[number];

export type AgeCalculationMethod = 'DOB' | 'EXPLICIT' | 'GRADUATION_YEAR' | 'UNKNOWN';
export type ExcelExtractionProvider = 'claude' | 'gemini';
export type ExcelExtractionProviderPreference = 'auto' | 'claude' | 'gemini';

export interface ExtractedEducationEntryRaw {
  year?: string;
  university?: string;
  major?: string;
}

export interface ExtractedExperienceEntryRaw {
  jobTitle?: string;
  company?: string;
  start?: string;
  end?: string;
  responsibilities?: string;
}

export interface ExtractedResumeExcelRaw {
  name?: string;
  dateOfBirth?: string;
  explicitAge?: number | null;
  graduationYear?: number | null;
  areaCity?: string;
  email?: string;
  phone?: string;
  education?: ExtractedEducationEntryRaw[];
  professionalExperiences?: ExtractedExperienceEntryRaw[];
  skillsOrCompetencies?: string[];
  courses?: string[];
  certifications?: string[];
  languages?: string[];
}

export interface ResumeExcelRowRecord {
  id: string;
  sourceFileName: string;
  provider: ExcelExtractionProvider;
  model: string;
  extractedAt: string;
  ageMethod: AgeCalculationMethod;
  ageBasisNote: string;
  dateOfBirth: string;
  graduationYear: string;
  name: string;
  age: string;
  areaCity: string;
  email: string;
  phone: string;
  education: string;
  professionalExperiences: string;
  skillsOrCompetencies: string;
  courses: string;
  certifications: string;
  language: string;
}

export interface AgeCalculationResult {
  age: number | null;
  display: string;
  method: AgeCalculationMethod;
  basisNote: string;
}

function parseDobComponents(
  rawDob: string
): { year: number; month: number | null; day: number | null } | null {
  const cleaned = rawDob.trim();
  if (!cleaned) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let match = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year >= 1935 && year <= 2015 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or MM/DD/YYYY (prefer DD/MM/YYYY when day > 12)
  match = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = Number(match[3]);
    if (year >= 1935 && year <= 2015) {
      if (first > 12 && first <= 31 && second >= 1 && second <= 12) {
        return { year, month: second, day: first };
      }
      if (second > 12 && second <= 31 && first >= 1 && first <= 12) {
        return { year, month: first, day: second };
      }
      if (first >= 1 && first <= 31 && second >= 1 && second <= 12) {
        return { year, month: second, day: first };
      }
    }
  }

  // YYYY-MM or YYYY/MM
  match = cleaned.match(/^(\d{4})[-/](\d{1,2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (year >= 1935 && year <= 2015 && month >= 1 && month <= 12) {
      return { year, month, day: null };
    }
  }

  // Fallback: extract standalone 4-digit birth year
  match = cleaned.match(/\b(19[3-9]\d|200\d|201[0-5])\b/);
  if (match) {
    return { year: Number(match[1]), month: null, day: null };
  }

  return null;
}

export function calculateAgeFromResumeHints(params: {
  dateOfBirth?: string | null;
  explicitAge?: number | null;
  graduationYear?: number | null;
  referenceDate?: Date;
}): AgeCalculationResult {
  const refDate = params.referenceDate ?? new Date();
  const currentYear = refDate.getFullYear();
  const currentMonth = refDate.getMonth() + 1;
  const currentDay = refDate.getDate();

  const rawDob = typeof params.dateOfBirth === 'string' ? params.dateOfBirth.trim() : '';
  if (rawDob) {
    const dob = parseDobComponents(rawDob);
    if (dob) {
      let age = currentYear - dob.year;
      if (dob.month !== null) {
        if (
          currentMonth < dob.month ||
          (currentMonth === dob.month && dob.day !== null && currentDay < dob.day)
        ) {
          age -= 1;
        }
      }
      if (age >= 15 && age <= 90) {
        return {
          age,
          display: String(age),
          method: 'DOB',
          basisNote: `DOB: ${rawDob}`,
        };
      }
    }
  }

  if (
    typeof params.explicitAge === 'number' &&
    Number.isFinite(params.explicitAge) &&
    params.explicitAge >= 16 &&
    params.explicitAge <= 90
  ) {
    const cleanAge = Math.round(params.explicitAge);
    return {
      age: cleanAge,
      display: String(cleanAge),
      method: 'EXPLICIT',
      basisNote: 'Stated in CV',
    };
  }

  if (
    typeof params.graduationYear === 'number' &&
    Number.isFinite(params.graduationYear) &&
    params.graduationYear >= 1955 &&
    params.graduationYear <= currentYear + 1
  ) {
    const gradYear = Math.round(params.graduationYear);
    // Estimate assuming typical bachelor's graduation around age 22
    const estimatedBirthYear = gradYear - 22;
    const estimatedAge = Math.max(18, Math.min(85, currentYear - estimatedBirthYear));
    return {
      age: estimatedAge,
      display: `${estimatedAge} (est. grad ${gradYear})`,
      method: 'GRADUATION_YEAR',
      basisNote: `Est. from graduation year ${gradYear} (age ~22 at graduation)`,
    };
  }

  return {
    age: null,
    display: '',
    method: 'UNKNOWN',
    basisNote: 'No DOB or graduation year found',
  };
}

function cleanString(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanStringList(value: unknown, maxItems = 40): string {
  if (typeof value === 'string') {
    return value
      .split(/[,;\n]+/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, maxItems)
      .join(', ');
  }
  if (!Array.isArray(value)) return '';
  const deduped = new Set<string>();
  for (const entry of value) {
    const text = cleanString(entry, 160);
    if (text) deduped.add(text);
    if (deduped.size >= maxItems) break;
  }
  return Array.from(deduped).join(', ');
}

function formatEducationColumn(entries: unknown): string {
  if (typeof entries === 'string') {
    return entries.trim().slice(0, 1200);
  }
  if (!Array.isArray(entries)) return '';
  return entries
    .map((raw) => {
      const item = (raw ?? {}) as ExtractedEducationEntryRaw;
      const year = cleanString(item.year, 30);
      const university = cleanString(item.university, 180);
      const major = cleanString(item.major, 180);
      return [year, university, major].filter(Boolean).join(' · ');
    })
    .filter(Boolean)
    .join('\n')
    .slice(0, 1800);
}

function formatExperiencesColumn(entries: unknown): string {
  if (typeof entries === 'string') {
    return entries.trim().slice(0, 3500);
  }
  if (!Array.isArray(entries)) return '';
  return entries
    .map((raw) => {
      const item = (raw ?? {}) as ExtractedExperienceEntryRaw;
      const jobTitle = cleanString(item.jobTitle, 140);
      const company = cleanString(item.company, 140);
      const start = cleanString(item.start, 40);
      const end = cleanString(item.end, 40);
      const responsibilities = cleanString(item.responsibilities, 600);
      const headerBase = [jobTitle, company].filter(Boolean).join(' | ');
      const period = start || end ? ` (${[start || '?', end || 'Present'].join(' – ')})` : '';
      const header = `${headerBase}${period}`.trim();
      if (!header && !responsibilities) return '';
      return responsibilities ? `${header}${header ? ': ' : ''}${responsibilities}` : header;
    })
    .filter(Boolean)
    .join('\n')
    .slice(0, 3500);
}

function inferGraduationYearFromEducation(entries: unknown): number | null {
  if (!Array.isArray(entries)) return null;
  const years: number[] = [];
  for (const raw of entries) {
    const item = (raw ?? {}) as ExtractedEducationEntryRaw;
    const rawYear = cleanString(item.year, 40);
    const matches = rawYear.match(/\b(19[6-9]\d|20[0-3]\d)\b/g);
    if (matches) {
      for (const y of matches) {
        const num = Number(y);
        if (num >= 1960 && num <= 2030) years.push(num);
      }
    }
  }
  if (years.length === 0) return null;
  // Use earliest university graduation year as closest bachelor's graduation proxy
  return Math.min(...years);
}

export function normalizeExtractedResumeForExcel(params: {
  raw: ExtractedResumeExcelRaw;
  sourceFileName: string;
  provider: ExcelExtractionProvider;
  model: string;
  referenceDate?: Date;
  id?: string;
}): ResumeExcelRowRecord {
  const { raw, sourceFileName, provider, model, referenceDate } = params;
  const parsedGradYear =
    typeof raw.graduationYear === 'number' && Number.isFinite(raw.graduationYear)
      ? Math.round(raw.graduationYear)
      : inferGraduationYearFromEducation(raw.education);

  const ageCalc = calculateAgeFromResumeHints({
    dateOfBirth: raw.dateOfBirth,
    explicitAge: raw.explicitAge,
    graduationYear: parsedGradYear,
    referenceDate,
  });

  const rowId =
    params.id || `xlsx_row_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    id: rowId,
    sourceFileName: cleanString(sourceFileName, 180) || 'resume',
    provider,
    model: cleanString(model, 80) || (provider === 'claude' ? 'claude-sonnet-4' : 'gemini-4-hydrogen'),
    extractedAt: (referenceDate ?? new Date()).toISOString(),
    ageMethod: ageCalc.method,
    ageBasisNote: ageCalc.basisNote,
    dateOfBirth: cleanString(raw.dateOfBirth, 40),
    graduationYear: parsedGradYear ? String(parsedGradYear) : '',
    name: cleanString(raw.name, 140),
    age: ageCalc.display,
    areaCity: cleanString(raw.areaCity, 160),
    email: cleanString(raw.email, 200),
    phone: cleanString(raw.phone, 60),
    education: formatEducationColumn(raw.education),
    professionalExperiences: formatExperiencesColumn(raw.professionalExperiences),
    skillsOrCompetencies: cleanStringList(raw.skillsOrCompetencies, 45),
    courses: cleanStringList(raw.courses, 30),
    certifications: cleanStringList(raw.certifications, 30),
    language: cleanStringList(raw.languages, 20),
  };
}

function neutralizeDangerousSpreadsheetCell(value: string): string {
  const trimmedStart = value.trimStart();
  if (/^[=@\t\r]/.test(trimmedStart)) {
    return `'${value}`;
  }
  return value;
}

export function buildResumeExcelSheetObjects(
  rows: ResumeExcelRowRecord[]
): Array<Record<ResumeExcelColumnKey, string>> {
  return rows.map((row) => ({
    Name: neutralizeDangerousSpreadsheetCell(row.name),
    'Age (calculated by date of birth or graduation year)': neutralizeDangerousSpreadsheetCell(
      row.age
    ),
    'Area, City': neutralizeDangerousSpreadsheetCell(row.areaCity),
    Email: neutralizeDangerousSpreadsheetCell(row.email),
    'phone no.': neutralizeDangerousSpreadsheetCell(row.phone),
    'Education (year, university, major)': neutralizeDangerousSpreadsheetCell(row.education),
    'Professional Experiences (job title, company, start, end, responsibilities)':
      neutralizeDangerousSpreadsheetCell(row.professionalExperiences),
    'Skills or Competencies': neutralizeDangerousSpreadsheetCell(row.skillsOrCompetencies),
    Courses: neutralizeDangerousSpreadsheetCell(row.courses),
    certifications: neutralizeDangerousSpreadsheetCell(row.certifications),
    Language: neutralizeDangerousSpreadsheetCell(row.language),
  }));
}

export function buildResumeExcelFilename(candidateName?: string): string {
  const datePart = new Date().toISOString().slice(0, 10);
  if (candidateName && candidateName.trim()) {
    const slug = candidateName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36);
    if (slug) {
      return `resume-extracted-${slug}-${datePart}.xlsx`;
    }
  }
  return `resumes-extracted-live-${datePart}.xlsx`;
}

export function exportResumeRowsToXlsx(
  rows: ResumeExcelRowRecord[],
  customFilename?: string
): { filename: string; rowCount: number } {
  const sheetRows = buildResumeExcelSheetObjects(rows);
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(sheetRows, {
    header: [...RESUME_EXCEL_COLUMNS],
  });

  worksheet['!cols'] = [
    { wch: 24 }, // Name
    { wch: 24 }, // Age (calculated by date of birth or graduation year)
    { wch: 22 }, // Area, City
    { wch: 28 }, // Email
    { wch: 18 }, // phone no.
    { wch: 44 }, // Education (year, university, major)
    { wch: 64 }, // Professional Experiences (job title, company, start, end, responsibilities)
    { wch: 40 }, // Skills or Competencies
    { wch: 32 }, // Courses
    { wch: 32 }, // certifications
    { wch: 22 }, // Language
  ];

  XLSX.utils.book_append_sheet(workbook, worksheet, 'Extracted Resumes');

  const summaryRows = [
    { Field: 'Total Extracted Resumes', Value: String(rows.length) },
    {
      Field: 'AI Engines Used',
      Value:
        Array.from(new Set(rows.map((r) => `${r.provider.toUpperCase()} (${r.model})`))).join(', ') ||
        'N/A',
    },
    {
      Field: 'Age Calculation Rule',
      Value: 'Chronological age from Date of Birth when present; otherwise estimated from University Graduation Year (assuming ~22 at graduation)',
    },
    {
      Field: 'Exported At',
      Value: new Date().toISOString().slice(0, 16).replace('T', ' '),
    },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 72 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Extraction Notes');

  const filename =
    customFilename ||
    buildResumeExcelFilename(rows.length === 1 ? rows[0]?.name : undefined);
  XLSX.writeFile(workbook, filename);
  return { filename, rowCount: sheetRows.length };
}

export function parseJsonFromModelText(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  if (!trimmed) return {};

  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    // Strip markdown code fences if present
    const unfenced = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      return JSON.parse(unfenced) as Record<string, unknown>;
    } catch {
      const start = unfenced.indexOf('{');
      const end = unfenced.lastIndexOf('}');
      if (start >= 0 && end > start) {
        return JSON.parse(unfenced.slice(start, end + 1)) as Record<string, unknown>;
      }
      throw new Error('AI returned unreadable JSON structure for Excel extraction.');
    }
  }
}
