import * as XLSX from 'xlsx';
import { calculateAgeFromResumeHints } from './resumeExcelExport.ts';

export const RESUME_BANK_CLAUDE_MODEL = 'claude-sonnet-5-5';
export const RESUME_BANK_CLAUDE_EFFORT = 'medium' as const;
export const RESUME_BANK_GEMINI_FALLBACK_MODEL = 'gemini-4-hydrogen';

export type ResumeBankSourceSection = 'SEEKER_RESUMES' | 'EMPLOYER_UPLOADS';
export type ResumeBankAiProvider = 'claude' | 'gemini' | 'manual';

export interface ResumeBankExtractionRaw {
  applicantName?: string;
  dateOfBirth?: string;
  explicitAge?: number | null;
  phoneNo?: string;
  addressArea?: string;
  addressCity?: string;
  educationDegree?: string;
  universityName?: string;
  major?: string;
  graduationYear?: string | number | null;
  courses?: string[] | string;
  skills?: {
    language?: string[] | string;
    softSkills?: string[] | string;
    software?: string[] | string;
    technical?: string[] | string;
  };
  skillsLanguage?: string[] | string;
  skillsSoft?: string[] | string;
  skillsSoftware?: string[] | string;
  skillsTechnical?: string[] | string;
  totalYearsExperience?: string | number | null;
  latestJobTitle?: string;
  companyName?: string;
  startEndMonthYear?: string;
  duties?: string[] | string;
  achievements?: string[] | string;
}

export interface ResumeBankExtractionFields {
  applicantName: string;
  dateOfBirth: string;
  age: string;
  phoneNo: string;
  addressArea: string;
  addressCity: string;
  educationDegree: string;
  universityName: string;
  major: string;
  graduationYear: string;
  courses: string;
  skillsLanguage: string;
  skillsSoft: string;
  skillsSoftware: string;
  skillsTechnical: string;
  totalYearsExperience: string;
  latestJobTitle: string;
  companyName: string;
  startEndMonthYear: string;
  duties: string;
  achievements: string;
}

export interface ResumeBankExtractionRow extends ResumeBankExtractionFields {
  id: string;
  sourceSection: ResumeBankSourceSection;
  sourceResumeId: string;
  sourceFileName: string;
  aiProvider: ResumeBankAiProvider;
  aiModel: string;
  aiEffort: string;
  extractedByUid: string;
  updatedByUid: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type ResumeBankEditableField = keyof ResumeBankExtractionFields;

export interface ResumeBankColumnDef {
  key: ResumeBankEditableField;
  labelEn: string;
  labelAr: string;
  excelHeader: string;
  group?: 'skills';
  subLabelEn?: string;
  subLabelAr?: string;
  widthPx: number;
  wch: number;
  multiline?: boolean;
  numeric?: boolean;
  maxLen: number;
}

export const RESUME_BANK_COLUMNS: ResumeBankColumnDef[] = [
  {
    key: 'applicantName',
    labelEn: 'Applicant Name',
    labelAr: 'اسم المتقدم',
    excelHeader: 'Applicant Name',
    widthPx: 190,
    wch: 24,
    maxLen: 160,
  },
  {
    key: 'dateOfBirth',
    labelEn: 'Date of Birth',
    labelAr: 'تاريخ الميلاد',
    excelHeader: 'Date of Birth',
    widthPx: 120,
    wch: 15,
    numeric: true,
    maxLen: 40,
  },
  {
    key: 'age',
    labelEn: '_ Age',
    labelAr: '_ العمر',
    excelHeader: '_ Age',
    widthPx: 110,
    wch: 16,
    numeric: true,
    maxLen: 40,
  },
  {
    key: 'phoneNo',
    labelEn: 'Phone No.',
    labelAr: 'رقم الهاتف',
    excelHeader: 'Phone No.',
    widthPx: 145,
    wch: 18,
    numeric: true,
    maxLen: 60,
  },
  {
    key: 'addressArea',
    labelEn: 'Address Area',
    labelAr: 'المنطقة / الحي',
    excelHeader: 'Address Area',
    widthPx: 150,
    wch: 20,
    maxLen: 160,
  },
  {
    key: 'addressCity',
    labelEn: 'Address City',
    labelAr: 'المدينة',
    excelHeader: 'Address City',
    widthPx: 130,
    wch: 16,
    maxLen: 120,
  },
  {
    key: 'educationDegree',
    labelEn: 'Education Degree',
    labelAr: 'الدرجة العلمية',
    excelHeader: 'Education Degree',
    widthPx: 160,
    wch: 22,
    maxLen: 240,
  },
  {
    key: 'universityName',
    labelEn: 'University Name',
    labelAr: 'اسم الجامعة',
    excelHeader: 'University Name',
    widthPx: 190,
    wch: 24,
    maxLen: 240,
  },
  {
    key: 'major',
    labelEn: 'Major',
    labelAr: 'التخصص الجامعي',
    excelHeader: 'Major',
    widthPx: 180,
    wch: 22,
    maxLen: 240,
  },
  {
    key: 'graduationYear',
    labelEn: 'Graduation Year',
    labelAr: 'سنة التخرج',
    excelHeader: 'Graduation Year',
    widthPx: 120,
    wch: 16,
    numeric: true,
    maxLen: 40,
  },
  {
    key: 'courses',
    labelEn: 'Courses',
    labelAr: 'الدورات التدريبية',
    excelHeader: 'Courses',
    widthPx: 220,
    wch: 30,
    multiline: true,
    maxLen: 2000,
  },
  {
    key: 'skillsLanguage',
    labelEn: 'Skills: Language',
    labelAr: 'المهارات: اللغات',
    excelHeader: 'Skills - Language',
    group: 'skills',
    subLabelEn: 'Language',
    subLabelAr: 'اللغات',
    widthPx: 165,
    wch: 22,
    multiline: true,
    maxLen: 800,
  },
  {
    key: 'skillsSoft',
    labelEn: 'Skills: Soft Skills',
    labelAr: 'المهارات: الشخصية',
    excelHeader: 'Skills - Soft Skills',
    group: 'skills',
    subLabelEn: 'Soft Skills',
    subLabelAr: 'المهارات الشخصية',
    widthPx: 185,
    wch: 26,
    multiline: true,
    maxLen: 1200,
  },
  {
    key: 'skillsSoftware',
    labelEn: 'Skills: Software',
    labelAr: 'المهارات: البرمجيات',
    excelHeader: 'Skills - Software',
    group: 'skills',
    subLabelEn: 'Software',
    subLabelAr: 'البرمجيات',
    widthPx: 195,
    wch: 28,
    multiline: true,
    maxLen: 1200,
  },
  {
    key: 'skillsTechnical',
    labelEn: 'Skills: Technical',
    labelAr: 'المهارات: التقنية',
    excelHeader: 'Skills - Technical',
    group: 'skills',
    subLabelEn: 'Technical',
    subLabelAr: 'المهارات التقنية',
    widthPx: 215,
    wch: 32,
    multiline: true,
    maxLen: 1200,
  },
  {
    key: 'totalYearsExperience',
    labelEn: 'Total Years of Experience',
    labelAr: 'إجمالي سنوات الخبرة',
    excelHeader: 'Total Years of experience',
    widthPx: 145,
    wch: 22,
    numeric: true,
    maxLen: 40,
  },
  {
    key: 'latestJobTitle',
    labelEn: 'Latest Job Title',
    labelAr: 'أحدث مسمى وظيفي',
    excelHeader: 'Latest Job Title',
    widthPx: 190,
    wch: 24,
    maxLen: 180,
  },
  {
    key: 'companyName',
    labelEn: 'Company Name',
    labelAr: 'اسم الشركة',
    excelHeader: 'Company Name',
    widthPx: 185,
    wch: 24,
    maxLen: 180,
  },
  {
    key: 'startEndMonthYear',
    labelEn: 'Start and End Month & Year',
    labelAr: 'تاريخ البداية والنهاية (شهر وسنة)',
    excelHeader: 'Start and end month & year',
    widthPx: 185,
    wch: 24,
    numeric: true,
    maxLen: 80,
  },
  {
    key: 'duties',
    labelEn: 'Duties',
    labelAr: 'المهام الوظيفية',
    excelHeader: 'duties',
    widthPx: 280,
    wch: 44,
    multiline: true,
    maxLen: 4000,
  },
  {
    key: 'achievements',
    labelEn: 'Achievements',
    labelAr: 'الإنجازات',
    excelHeader: 'Achievements',
    widthPx: 260,
    wch: 40,
    multiline: true,
    maxLen: 4000,
  },
];

export const RESUME_BANK_COLUMN_MAX_LEN: Record<ResumeBankEditableField, number> = RESUME_BANK_COLUMNS.reduce(
  (acc, col) => {
    acc[col.key] = col.maxLen;
    return acc;
  },
  {} as Record<ResumeBankEditableField, number>
);

function extractTextFromUnknown(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) {
    return value.map(extractTextFromUnknown).filter(Boolean).join(', ');
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const preferredKeys = [
      'name',
      'title',
      'label',
      'text',
      'value',
      'description',
      'duty',
      'achievement',
      'course',
      'skill',
      'language',
    ];
    const parts: string[] = [];
    for (const k of preferredKeys) {
      if (typeof obj[k] === 'string' && obj[k].trim()) {
        parts.push(obj[k].trim());
      }
    }
    const level =
      typeof obj.level === 'string'
        ? obj.level.trim()
        : typeof obj.proficiency === 'string'
          ? obj.proficiency.trim()
          : '';
    if (parts.length > 0) {
      return level ? `${parts[0]} (${level})` : parts.join(' - ');
    }
    const anyStrings = Object.values(obj)
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());
    return anyStrings.join(' - ');
  }
  return '';
}

function cleanStr(value: unknown, maxLen: number): string {
  const raw = extractTextFromUnknown(value);
  if (!raw) return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanMultiline(value: unknown, maxLen: number): string {
  if (Array.isArray(value)) {
    return value
      .map((item) => extractTextFromUnknown(item).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n')
      .slice(0, maxLen);
  }
  const text = typeof value === 'string' ? value : extractTextFromUnknown(value);
  if (!text) return '';
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, maxLen);
}

function cleanList(value: unknown, maxLen: number): string {
  if (Array.isArray(value)) {
    const deduped = new Set<string>();
    for (const item of value) {
      const cleaned = extractTextFromUnknown(item).replace(/\s+/g, ' ').trim();
      if (cleaned) deduped.add(cleaned);
    }
    return Array.from(deduped).join(', ').slice(0, maxLen);
  }
  if (typeof value === 'string') {
    const deduped = new Set<string>();
    for (const part of value.split(/[,;\n•]+/)) {
      const cleaned = part.replace(/^[-*]\s+/, '').replace(/\s+/g, ' ').trim();
      if (cleaned) deduped.add(cleaned);
    }
    return Array.from(deduped).join(', ').slice(0, maxLen);
  }
  if (value && typeof value === 'object') {
    const single = extractTextFromUnknown(value).replace(/\s+/g, ' ').trim();
    return single.slice(0, maxLen);
  }
  return '';
}

function extractFourDigitYear(rawValue: unknown): number | null {
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    const rounded = Math.round(rawValue);
    if (rounded >= 1955 && rounded <= 2035) return rounded;
  }
  if (typeof rawValue === 'string') {
    const matches = rawValue.match(/\b(19[5-9]\d|20[0-3]\d)\b/g);
    if (matches && matches.length > 0) {
      const candidate = Number(matches[0]);
      if (candidate >= 1955 && candidate <= 2035) return candidate;
    }
  }
  return null;
}

export function computeResumeBankAge(params: {
  dateOfBirth?: string;
  explicitAge?: number | null;
  graduationYear?: string | number | null;
  referenceDate?: Date;
}): string {
  const gradNum = extractFourDigitYear(params.graduationYear);
  const calc = calculateAgeFromResumeHints({
    dateOfBirth: params.dateOfBirth,
    explicitAge: params.explicitAge,
    graduationYear: gradNum,
    referenceDate: params.referenceDate,
  });
  return calc.display;
}

export function hasExtractedResumeBankContent(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const record = raw as Record<string, unknown>;
  const scalarKeys = [
    'applicantName',
    'dateOfBirth',
    'phoneNo',
    'addressArea',
    'addressCity',
    'educationDegree',
    'universityName',
    'major',
    'graduationYear',
    'courses',
    'totalYearsExperience',
    'latestJobTitle',
    'companyName',
    'startEndMonthYear',
    'duties',
    'achievements',
    'skillsLanguage',
    'skillsSoft',
    'skillsSoftware',
    'skillsTechnical',
  ];
  for (const k of scalarKeys) {
    if (cleanStr(record[k], 200)) return true;
  }
  if (record.skills && typeof record.skills === 'object') {
    for (const v of Object.values(record.skills as Record<string, unknown>)) {
      if (cleanList(v, 200)) return true;
    }
  }
  return false;
}

export function normalizeResumeBankExtraction(params: {
  raw: ResumeBankExtractionRaw;
  sourceSection: ResumeBankSourceSection;
  sourceResumeId: string;
  sourceFileName: string;
  aiProvider: ResumeBankAiProvider;
  aiModel: string;
  aiEffort: string;
  extractedByUid: string;
  updatedByUid?: string;
  id?: string;
  referenceDate?: Date;
}): ResumeBankExtractionRow {
  const rawRecord = (params.raw || {}) as Record<string, unknown>;
  const dob = cleanStr(rawRecord.dateOfBirth ?? rawRecord.dob, 40);
  const gradYearStr = cleanStr(rawRecord.graduationYear ?? rawRecord.gradYear, 40);
  const rawExplicitAgeVal = rawRecord.explicitAge;
  const rawExplicitAge =
    typeof rawExplicitAgeVal === 'number'
      ? rawExplicitAgeVal
      : typeof rawExplicitAgeVal === 'string' && /^\d{2}$/.test(rawExplicitAgeVal.trim())
        ? Number(rawExplicitAgeVal.trim())
        : null;
  const ageDisplay = computeResumeBankAge({
    dateOfBirth: dob,
    explicitAge: rawExplicitAge,
    graduationYear: gradYearStr,
    referenceDate: params.referenceDate,
  });

  const skillsObj = (rawRecord.skills || {}) as Record<string, unknown>;
  const skillsLanguage = cleanList(
    rawRecord.skillsLanguage ?? skillsObj.language ?? skillsObj.languages,
    800
  );
  const skillsSoft = cleanList(
    rawRecord.skillsSoft ?? skillsObj.softSkills ?? skillsObj.soft ?? skillsObj.soft_skills,
    1200
  );
  const skillsSoftware = cleanList(
    rawRecord.skillsSoftware ?? skillsObj.software ?? skillsObj.computer ?? skillsObj.tools,
    1200
  );
  const skillsTechnical = cleanList(
    rawRecord.skillsTechnical ?? skillsObj.technical ?? skillsObj.tech ?? skillsObj.hardSkills,
    1200
  );

  const rowId =
    (params.id || `rbk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 128) || `rbk_${Date.now().toString(36)}`;

  const cleanSourceResumeId =
    params.sourceResumeId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || 'resume';
  const cleanExtractedUid =
    params.extractedByUid.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || 'system';
  const cleanUpdatedUid =
    (params.updatedByUid || params.extractedByUid)
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 128) || cleanExtractedUid;

  return {
    id: rowId,
    sourceSection: params.sourceSection,
    sourceResumeId: cleanSourceResumeId,
    sourceFileName: cleanStr(params.sourceFileName, 180) || 'resume.pdf',
    applicantName: cleanStr(rawRecord.applicantName ?? rawRecord.name, 160),
    dateOfBirth: dob,
    age: cleanStr(ageDisplay, 40),
    phoneNo: cleanStr(rawRecord.phoneNo ?? rawRecord.phone, 60),
    addressArea: cleanStr(rawRecord.addressArea ?? rawRecord.area, 160),
    addressCity: cleanStr(rawRecord.addressCity ?? rawRecord.city, 120),
    educationDegree: cleanStr(rawRecord.educationDegree ?? rawRecord.degree, 240),
    universityName: cleanStr(rawRecord.universityName ?? rawRecord.university, 240),
    major: cleanStr(rawRecord.major ?? rawRecord.fieldOfStudy, 240),
    graduationYear: gradYearStr,
    courses: cleanList(rawRecord.courses, 2000),
    skillsLanguage,
    skillsSoft,
    skillsSoftware,
    skillsTechnical,
    totalYearsExperience: cleanStr(
      rawRecord.totalYearsExperience ?? rawRecord.total_years_experience ?? rawRecord.yearsExperience,
      40
    ),
    latestJobTitle: cleanStr(rawRecord.latestJobTitle ?? rawRecord.jobTitle, 180),
    companyName: cleanStr(rawRecord.companyName ?? rawRecord.company, 180),
    startEndMonthYear: cleanStr(rawRecord.startEndMonthYear ?? rawRecord.employmentPeriod, 80),
    duties: cleanMultiline(rawRecord.duties ?? rawRecord.responsibilities, 4000),
    achievements: cleanMultiline(rawRecord.achievements, 4000),
    aiProvider: params.aiProvider,
    aiModel: cleanStr(params.aiModel, 80) || RESUME_BANK_CLAUDE_MODEL,
    aiEffort: cleanStr(params.aiEffort, 30) || RESUME_BANK_CLAUDE_EFFORT,
    extractedByUid: cleanExtractedUid,
    updatedByUid: cleanUpdatedUid,
  };
}

export function buildClaudeSonnet55RequestBody(params: {
  systemPrompt: string;
  userContent: Array<Record<string, unknown>>;
  model?: string;
  effort?: 'low' | 'medium' | 'high';
}): {
  model: string;
  max_tokens: number;
  thinking: { type: 'adaptive' };
  output_config: { effort: 'low' | 'medium' | 'high' };
  system: string;
  messages: Array<{ role: 'user'; content: Array<Record<string, unknown>> }>;
} {
  return {
    model: params.model || RESUME_BANK_CLAUDE_MODEL,
    max_tokens: 4096,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: params.effort || RESUME_BANK_CLAUDE_EFFORT,
    },
    system: params.systemPrompt,
    messages: [
      {
        role: 'user',
        content: params.userContent,
      },
    ],
  };
}

export const RESUME_BANK_SYSTEM_PROMPT = `You are a precision executive HR resume extractor for BuildHire Resume Bank.
Extract ONLY facts explicitly present in the candidate CV. Never fabricate or invent missing values.
Return ONLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "applicantName": "Full candidate name",
  "dateOfBirth": "YYYY-MM-DD or explicit DOB string if stated, else empty string",
  "explicitAge": null,
  "phoneNo": "Primary phone / mobile number or empty string",
  "addressArea": "District / neighborhood / street area if stated (e.g. 'Nasr City', '5th Settlement', 'Maadi'), else empty string",
  "addressCity": "City and/or country (e.g. 'Cairo, Egypt', 'Riyadh')",
  "educationDegree": "Highest or primary degree title (e.g. 'B.Sc.', 'M.Sc.', 'MBA', 'Diploma')",
  "universityName": "University or institute name",
  "major": "Field of study / major (e.g. 'Civil Engineering', 'Accounting')",
  "graduationYear": "4-digit graduation year e.g. '2018' or empty string",
  "courses": ["Short courses, workshops, training programs completed"],
  "skills": {
    "language": ["Languages with proficiency if shown e.g. 'Arabic (Native)', 'English (Fluent)'"],
    "softSkills": ["Leadership, communication, negotiation, time management, problem solving"],
    "software": ["AutoCAD, Revit, Primavera P6, SAP, MS Excel, ERP, Navisworks, Civil 3D"],
    "technical": ["Reinforced concrete, BOQ, QA/QC, HSE, structural inspection, financial audit, procurement"]
  },
  "totalYearsExperience": "Total years of professional experience as concise number/text e.g. '8' or '8 years'",
  "latestJobTitle": "Most recent or current job title",
  "companyName": "Most recent or current company / employer name",
  "startEndMonthYear": "Start and end month & year of the latest role (e.g. 'Mar 2021 - Present' or '05/2019 - 11/2023')",
  "duties": "Core responsibilities/duties of the candidate's latest (and key) role",
  "achievements": "Quantified accomplishments, KPIs, awards, or project milestones explicitly stated"
}
Rules:
- Categorize every skill cleanly into the 4 Skills buckets: language, softSkills, software, technical.
- Separate Address Area (neighborhood/district) from Address City whenever both appear.
- Separate Duties (day-to-day responsibilities) from Achievements (impact/metrics/milestones) whenever distinguishable.
- Never omit fields; use "" for absent strings, [] for absent arrays, and null for explicitAge when not stated.`;

export function buildStructuredResumeBankSourceText(resume: {
  fullName?: string;
  jobTitle?: string;
  headline?: string;
  email?: string;
  phone?: string;
  phone2?: string;
  city?: string;
  linkedinUrl?: string;
  specialization?: string;
  yearsExperience?: number;
  summary?: string;
  coreCompetenciesText?: string;
  skillsText?: string;
  languagesText?: string;
  computerSkillsText?: string;
  softSkillsText?: string;
  technicalSkillsText?: string;
  certificationsText?: string;
  educationText?: string;
  experienceText?: string;
  experienceEntries?: Array<{
    jobTitle?: string;
    company?: string;
    startDate?: string;
    endDate?: string;
    responsibilities?: string;
    achievements?: string;
  }>;
}): string {
  const lines: string[] = [];
  if (resume.fullName) lines.push(`Applicant Name: ${resume.fullName}`);
  if (resume.jobTitle) lines.push(`Latest / Target Job Title: ${resume.jobTitle}`);
  if (resume.headline) lines.push(`Headline: ${resume.headline}`);
  if (resume.phone) lines.push(`Phone No.: ${resume.phone}${resume.phone2 ? ` / ${resume.phone2}` : ''}`);
  if (resume.email) lines.push(`Email: ${resume.email}`);
  if (resume.city) lines.push(`Location / City: ${resume.city}`);
  if (typeof resume.yearsExperience === 'number') {
    lines.push(`Total Years of Experience: ${resume.yearsExperience}`);
  }
  if (resume.summary) lines.push(`\nSummary:\n${resume.summary}`);
  if (resume.educationText) lines.push(`\nEducation:\n${resume.educationText}`);
  if (resume.certificationsText) lines.push(`\nCourses & Certifications:\n${resume.certificationsText}`);
  if (resume.languagesText) lines.push(`\nLanguages:\n${resume.languagesText}`);
  if (resume.softSkillsText) lines.push(`\nSoft Skills:\n${resume.softSkillsText}`);
  if (resume.computerSkillsText) lines.push(`\nSoftware & Computer Skills:\n${resume.computerSkillsText}`);
  if (resume.technicalSkillsText) lines.push(`\nTechnical Skills:\n${resume.technicalSkillsText}`);
  if (resume.coreCompetenciesText) lines.push(`\nCore Competencies:\n${resume.coreCompetenciesText}`);
  if (resume.skillsText) lines.push(`\nAdditional Skills:\n${resume.skillsText}`);

  if (Array.isArray(resume.experienceEntries) && resume.experienceEntries.length > 0) {
    lines.push('\nWork Experience:');
    resume.experienceEntries.forEach((entry, idx) => {
      const span = [entry.startDate, entry.endDate].filter(Boolean).join(' - ');
      lines.push(`${idx + 1}. ${entry.jobTitle || ''} | ${entry.company || ''} | ${span}`);
      if (entry.responsibilities) lines.push(`Duties: ${entry.responsibilities}`);
      if (entry.achievements) lines.push(`Achievements: ${entry.achievements}`);
    });
  } else if (resume.experienceText) {
    lines.push(`\nWork Experience:\n${resume.experienceText}`);
  }

  return lines.join('\n').trim().slice(0, 24000);
}

export interface ResumeBankSheetFilterState {
  search: string;
  sourceSection: 'ALL' | ResumeBankSourceSection;
  city: string;
  area: string;
  jobTitle: string;
  major: string;
  language: string;
  skillsQuery: string;
  ageMin: string;
  ageMax: string;
  expMin: string;
  expMax: string;
}

export function createInitialResumeBankSheetFilter(): ResumeBankSheetFilterState {
  return {
    search: '',
    sourceSection: 'ALL',
    city: 'ALL',
    area: '',
    jobTitle: '',
    major: '',
    language: '',
    skillsQuery: '',
    ageMin: '',
    ageMax: '',
    expMin: '',
    expMax: '',
  };
}

export function countActiveResumeBankSheetFilters(
  filter: ResumeBankSheetFilterState
): number {
  let count = 0;
  if (filter.search.trim()) count += 1;
  if (filter.sourceSection !== 'ALL') count += 1;
  if (filter.city !== 'ALL' && filter.city.trim()) count += 1;
  if (filter.area.trim()) count += 1;
  if (filter.jobTitle.trim()) count += 1;
  if (filter.major.trim()) count += 1;
  if (filter.language.trim()) count += 1;
  if (filter.skillsQuery.trim()) count += 1;
  if (filter.ageMin.trim() || filter.ageMax.trim()) count += 1;
  if (filter.expMin.trim() || filter.expMax.trim()) count += 1;
  return count;
}

export function hasActiveResumeBankSheetFilters(
  filter: ResumeBankSheetFilterState
): boolean {
  return countActiveResumeBankSheetFilters(filter) > 0;
}

export function extractSheetCityOptions(rows: ResumeBankExtractionRow[]): string[] {
  const seen = new Map<string, string>();
  for (const row of rows) {
    const clean = (row.addressCity || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, clean);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

export function parseResumeBankRowAgeNumber(
  row: Pick<ResumeBankExtractionRow, 'age' | 'dateOfBirth' | 'graduationYear'>,
  referenceDate?: Date
): number | null {
  const rawAge = (row.age || '').trim();
  if (rawAge) {
    const match = rawAge.match(/\b(\d{2})\b/);
    if (match) {
      const parsed = Number(match[1]);
      if (parsed >= 15 && parsed <= 90) {
        return parsed;
      }
    }
  }
  if (row.dateOfBirth || row.graduationYear) {
    const calc = calculateAgeFromResumeHints({
      dateOfBirth: row.dateOfBirth,
      graduationYear: extractFourDigitYear(row.graduationYear),
      referenceDate,
    });
    if (calc.age !== null) {
      return calc.age;
    }
  }
  return null;
}

export function parseResumeBankExperienceYears(rawValue: string): number | null {
  const cleaned = (rawValue || '').trim();
  if (!cleaned) return null;

  const monthsOnlyMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(?:months?|mos?)\b/i);
  if (monthsOnlyMatch) {
    const months = Number(monthsOnlyMatch[1]);
    if (Number.isFinite(months) && months >= 0 && months <= 780) {
      return Math.round((months / 12) * 10) / 10;
    }
  }

  const numMatch = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (numMatch) {
    const years = Number(numMatch[1]);
    if (Number.isFinite(years) && years >= 0 && years <= 65) {
      return years;
    }
  }
  return null;
}

export function filterResumeBankRows(
  rows: ResumeBankExtractionRow[],
  filter: ResumeBankSheetFilterState,
  referenceDate?: Date
): ResumeBankExtractionRow[] {
  const q = filter.search.trim().toLowerCase();
  const cityFilter = filter.city !== 'ALL' ? filter.city.trim().toLowerCase() : '';
  const areaFilter = filter.area.trim().toLowerCase();
  const jobTitleFilter = filter.jobTitle.trim().toLowerCase();
  const majorFilter = filter.major.trim().toLowerCase();
  const languageFilter = filter.language.trim().toLowerCase();
  const skillTokens = filter.skillsQuery
    .split(/[,;]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const parsedAgeMin =
    filter.ageMin.trim() !== '' && Number.isFinite(Number(filter.ageMin))
      ? Number(filter.ageMin)
      : null;
  const parsedAgeMax =
    filter.ageMax.trim() !== '' && Number.isFinite(Number(filter.ageMax))
      ? Number(filter.ageMax)
      : null;

  const parsedExpMin =
    filter.expMin.trim() !== '' && Number.isFinite(Number(filter.expMin))
      ? Number(filter.expMin)
      : null;
  const parsedExpMax =
    filter.expMax.trim() !== '' && Number.isFinite(Number(filter.expMax))
      ? Number(filter.expMax)
      : null;

  return rows.filter((row) => {
    if (filter.sourceSection !== 'ALL' && row.sourceSection !== filter.sourceSection) {
      return false;
    }

    if (cityFilter && (row.addressCity || '').replace(/\s+/g, ' ').trim().toLowerCase() !== cityFilter) {
      return false;
    }

    if (areaFilter && !(row.addressArea || '').toLowerCase().includes(areaFilter)) {
      return false;
    }

    if (jobTitleFilter && !(row.latestJobTitle || '').toLowerCase().includes(jobTitleFilter)) {
      return false;
    }

    if (majorFilter) {
      const eduHaystack = [row.major, row.educationDegree, row.universityName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!eduHaystack.includes(majorFilter)) {
        return false;
      }
    }

    if (languageFilter && !(row.skillsLanguage || '').toLowerCase().includes(languageFilter)) {
      return false;
    }

    if (skillTokens.length > 0) {
      const skillsHaystack = [
        row.skillsSoftware,
        row.skillsTechnical,
        row.skillsSoft,
        row.skillsLanguage,
        row.courses,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      for (const token of skillTokens) {
        if (!skillsHaystack.includes(token)) {
          return false;
        }
      }
    }

    if (parsedAgeMin !== null || parsedAgeMax !== null) {
      const candidateAge = parseResumeBankRowAgeNumber(row, referenceDate);
      if (candidateAge === null) return false;
      if (parsedAgeMin !== null && candidateAge < parsedAgeMin) return false;
      if (parsedAgeMax !== null && candidateAge > parsedAgeMax) return false;
    }

    if (parsedExpMin !== null || parsedExpMax !== null) {
      const expYears = parseResumeBankExperienceYears(row.totalYearsExperience);
      if (expYears === null) return false;
      if (parsedExpMin !== null && expYears < parsedExpMin) return false;
      if (parsedExpMax !== null && expYears > parsedExpMax) return false;
    }

    if (q) {
      const matchesColumn = RESUME_BANK_COLUMNS.some((col) =>
        (row[col.key] || '').toLowerCase().includes(q)
      );
      const matchesMeta =
        row.sourceFileName.toLowerCase().includes(q) ||
        row.aiModel.toLowerCase().includes(q);
      if (!matchesColumn && !matchesMeta) {
        return false;
      }
    }

    return true;
  });
}

export function formatResumeBankSheetFilterSummary(
  filter: ResumeBankSheetFilterState
): string {
  const parts: string[] = [];
  if (filter.search.trim()) parts.push(`Search: "${filter.search.trim()}"`);
  if (filter.sourceSection !== 'ALL') {
    parts.push(
      `Source: ${
        filter.sourceSection === 'SEEKER_RESUMES' ? 'Job Seeker CVs' : 'Employer Uploads'
      }`
    );
  }
  if (filter.city !== 'ALL' && filter.city.trim()) parts.push(`City: ${filter.city.trim()}`);
  if (filter.area.trim()) parts.push(`Area: ${filter.area.trim()}`);
  if (filter.jobTitle.trim()) parts.push(`Job Title: ${filter.jobTitle.trim()}`);
  if (filter.major.trim()) parts.push(`Major/Education: ${filter.major.trim()}`);
  if (filter.language.trim()) parts.push(`Language: ${filter.language.trim()}`);
  if (filter.skillsQuery.trim()) parts.push(`Skills: ${filter.skillsQuery.trim()}`);
  if (filter.ageMin.trim() || filter.ageMax.trim()) {
    parts.push(`Age: ${filter.ageMin.trim() || 'any'}–${filter.ageMax.trim() || 'any'}`);
  }
  if (filter.expMin.trim() || filter.expMax.trim()) {
    parts.push(`Experience (yrs): ${filter.expMin.trim() || 'any'}–${filter.expMax.trim() || 'any'}`);
  }
  return parts.join(' | ');
}

function neutralizeSpreadsheetCell(value: string): string {
  const trimmedStart = value.trimStart();
  if (/^[=@\t\r]/.test(trimmedStart)) {
    return `'${value}`;
  }
  return value;
}

export interface ResumeBankFitScoreMeta {
  matchScore: number;
  recommendation: string;
  rationale: string;
}

export function buildResumeBankXlsxRows(
  rows: ResumeBankExtractionRow[],
  fitScoresByRowId?: Record<string, ResumeBankFitScoreMeta>
): Array<Record<string, string>> {
  const hasFit = Boolean(fitScoresByRowId && Object.keys(fitScoresByRowId).length > 0);
  return rows.map((row) => {
    const record: Record<string, string> = {};
    for (const col of RESUME_BANK_COLUMNS) {
      record[col.excelHeader] = neutralizeSpreadsheetCell(row[col.key] || '');
    }
    if (hasFit) {
      const fit = fitScoresByRowId?.[row.id];
      record['AI Fit Score'] = fit ? `${fit.matchScore}% (${fit.recommendation})` : '';
      record['AI Fit Reason'] = neutralizeSpreadsheetCell(fit?.rationale || '');
    }
    return record;
  });
}

export interface ExportResumeBankXlsxOptions {
  filename?: string;
  totalSourceRows?: number;
  filterSummary?: string;
  fitScoresByRowId?: Record<string, ResumeBankFitScoreMeta>;
  targetJobTitle?: string;
}

export function buildResumeBankWorkbook(
  rows: ResumeBankExtractionRow[],
  optionsOrFilename?: string | ExportResumeBankXlsxOptions
): { workbook: XLSX.WorkBook; filename: string; rowCount: number } {
  const options: ExportResumeBankXlsxOptions =
    typeof optionsOrFilename === 'string'
      ? { filename: optionsOrFilename }
      : optionsOrFilename || {};

  const hasFitColumns = Boolean(
    options.fitScoresByRowId && Object.keys(options.fitScoresByRowId).length > 0
  );
  const sheetRows = buildResumeBankXlsxRows(rows, options.fitScoresByRowId);
  const workbook = XLSX.utils.book_new();
  const headers = [
    ...RESUME_BANK_COLUMNS.map((c) => c.excelHeader),
    ...(hasFitColumns ? ['AI Fit Score', 'AI Fit Reason'] : []),
  ];
  const worksheet = XLSX.utils.json_to_sheet(sheetRows, { header: headers });
  worksheet['!cols'] = [
    ...RESUME_BANK_COLUMNS.map((col) => ({ wch: col.wch })),
    ...(hasFitColumns ? [{ wch: 22 }, { wch: 42 }] : []),
  ];

  XLSX.utils.book_append_sheet(workbook, worksheet, 'Resume Bank Sheet');

  const filterSummary = options.filterSummary?.trim() || '';
  const totalSourceRows =
    typeof options.totalSourceRows === 'number' && options.totalSourceRows >= rows.length
      ? options.totalSourceRows
      : rows.length;
  const isFilteredExport = Boolean(filterSummary) || totalSourceRows > rows.length;

  const metaRows: Array<{ Property: string; Value: string }> = [
    {
      Property: 'Total Candidate Rows',
      Value: isFilteredExport
        ? `${rows.length} of ${totalSourceRows} (Filtered)`
        : String(rows.length),
    },
    ...(filterSummary
      ? [
          {
            Property: 'Active Filters',
            Value: neutralizeSpreadsheetCell(filterSummary),
          },
        ]
      : []),
    ...(hasFitColumns && options.targetJobTitle
      ? [
          {
            Property: 'Target Job Fit Ranking',
            Value: neutralizeSpreadsheetCell(options.targetJobTitle),
          },
        ]
      : []),
    {
      Property: 'Extraction Models',
      Value:
        Array.from(
          new Set(rows.map((r) => `${r.aiProvider.toUpperCase()} (${r.aiModel}${r.aiEffort ? ` · ${r.aiEffort}` : ''})`))
        ).join(', ') || 'Claude Sonnet 5.5 (medium)',
    },
    {
      Property: 'Skills Breakdown',
      Value: 'Language, Soft Skills, Software, Technical',
    },
    {
      Property: 'Exported At',
      Value: new Date().toISOString().slice(0, 16).replace('T', ' '),
    },
  ];
  const metaSheet = XLSX.utils.json_to_sheet(metaRows);
  metaSheet['!cols'] = [{ wch: 24 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(workbook, metaSheet, 'Extraction Info');

  const datePart = new Date().toISOString().slice(0, 10);
  const defaultName = isFilteredExport
    ? `resume-bank-filtered-${datePart}.xlsx`
    : `resume-bank-extracted-${datePart}.xlsx`;
  const filename = options.filename || defaultName;
  return { workbook, filename, rowCount: sheetRows.length };
}

export function exportResumeBankToXlsx(
  rows: ResumeBankExtractionRow[],
  optionsOrFilename?: string | ExportResumeBankXlsxOptions
): { filename: string; rowCount: number } {
  const { workbook, filename, rowCount } = buildResumeBankWorkbook(rows, optionsOrFilename);
  XLSX.writeFile(workbook, filename);
  return { filename, rowCount };
}

export function createEmptyManualSheetFields(): ResumeBankExtractionFields {
  return {
    applicantName: '',
    dateOfBirth: '',
    age: '',
    phoneNo: '',
    addressArea: '',
    addressCity: '',
    educationDegree: '',
    universityName: '',
    major: '',
    graduationYear: '',
    courses: '',
    skillsLanguage: '',
    skillsSoft: '',
    skillsSoftware: '',
    skillsTechnical: '',
    totalYearsExperience: '',
    latestJobTitle: '',
    companyName: '',
    startEndMonthYear: '',
    duties: '',
    achievements: '',
  };
}

function clampSheetField(value: unknown, maxLen: number, multiline = false): string {
  if (typeof value !== 'string') return '';
  const normalized = multiline
    ? value.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim()
    : value.replace(/\s+/g, ' ').trim();
  return normalized.slice(0, maxLen);
}

export function sanitizeManualSheetFields(
  input: Partial<ResumeBankExtractionFields>
): ResumeBankExtractionFields {
  const out = createEmptyManualSheetFields();
  for (const col of RESUME_BANK_COLUMNS) {
    out[col.key] = clampSheetField(input[col.key], col.maxLen, Boolean(col.multiline));
  }
  if (!out.age && (out.dateOfBirth || out.graduationYear)) {
    out.age = clampSheetField(
      computeResumeBankAge({
        dateOfBirth: out.dateOfBirth,
        graduationYear: out.graduationYear,
      }),
      RESUME_BANK_COLUMN_MAX_LEN.age
    );
  }
  return out;
}

export function buildManualSheetSeedFields(seed: {
  sourceSection: ResumeBankSourceSection;
  candidateName?: string;
  dateOfBirth?: string;
  age?: string;
  phone?: string;
  area?: string;
  city?: string;
  educationMajor?: string;
  educationDegree?: string;
  englishLevel?: string;
  languagesText?: string;
  softwareSkills?: string[];
  skillsText?: string;
  jobTitle?: string;
  companyName?: string;
  startEndMonthYear?: string;
  yearsExperience?: number;
  notes?: string;
  experiences?: Array<{ job?: string; company?: string; start?: string; end?: string }>;
}): ResumeBankExtractionFields {
  const firstExp = Array.isArray(seed.experiences)
    ? seed.experiences.find((e) => (e?.job || '').trim() || (e?.company || '').trim())
    : undefined;

  const expSpan = firstExp
    ? [firstExp.start?.trim(), firstExp.end?.trim()].filter(Boolean).join(' – ')
    : seed.startEndMonthYear || '';

  const softwareList = Array.isArray(seed.softwareSkills)
    ? seed.softwareSkills.filter((sw) => sw && sw !== 'None')
    : [];

  return sanitizeManualSheetFields({
    applicantName: seed.candidateName || '',
    dateOfBirth: seed.dateOfBirth || '',
    age: seed.age || '',
    phoneNo: seed.phone || '',
    addressArea: seed.area || '',
    addressCity: seed.city || '',
    educationDegree: seed.educationDegree || '',
    major: seed.educationMajor || '',
    skillsLanguage:
      seed.languagesText ||
      (seed.englishLevel ? `English (${seed.englishLevel})` : ''),
    skillsSoftware: softwareList.join(', '),
    skillsTechnical: seed.skillsText || '',
    totalYearsExperience:
      typeof seed.yearsExperience === 'number' && seed.yearsExperience > 0
        ? String(seed.yearsExperience)
        : '',
    latestJobTitle: firstExp?.job || seed.jobTitle || '',
    companyName: firstExp?.company || seed.companyName || '',
    startEndMonthYear: expSpan,
    achievements: seed.notes || '',
  });
}

