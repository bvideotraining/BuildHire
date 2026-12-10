import type { SpecializationTrack } from './firebase';
import type { TalentProfileCard } from './phase7Firestore';
import type { EmployerResumeDoc } from './resumeBankFirestore';
import { formatExperienceSpan } from './resumeBankIntake.ts';
import type { ResumeBankExtractionRow } from './resumeBankSheet';

const MONTH_DATE_RE = /^(\d{4})-(\d{2})$/;

function parseYearMonthToMonths(raw: string, referenceDate: Date = new Date()): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (/^present$/i.test(cleaned)) {
    return referenceDate.getFullYear() * 12 + (referenceDate.getMonth() + 1);
  }
  const ym = cleaned.match(MONTH_DATE_RE);
  if (ym) {
    const year = Number(ym[1]);
    const month = Number(ym[2]);
    if (year >= 1950 && year <= 2100 && month >= 1 && month <= 12) {
      return year * 12 + month;
    }
  }
  const yearOnly = cleaned.match(/\b(19\d{2}|20\d{2})\b/);
  if (yearOnly) {
    return Number(yearOnly[1]) * 12 + 1;
  }
  return null;
}

export function computeYearsFromManualResume(
  emp: Pick<EmployerResumeDoc, 'experiences'>,
  extracted?: Pick<ResumeBankExtractionRow, 'totalYearsExperience'> | null,
  referenceDate: Date = new Date()
): number {
  const extractedRaw = (extracted?.totalYearsExperience || '').trim();
  if (extractedRaw) {
    const match = extractedRaw.match(/(\d+(?:\.\d+)?)/);
    if (match?.[1]) {
      const parsed = Math.round(Number(match[1]));
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 55) {
        return parsed;
      }
    }
  }

  const entries = Array.isArray(emp.experiences) ? emp.experiences : [];
  if (entries.length === 0) return 0;

  let totalMonths = 0;
  for (const exp of entries) {
    const startMonths = parseYearMonthToMonths(exp.start || '', referenceDate);
    if (startMonths === null) continue;
    const endMonths =
      parseYearMonthToMonths(exp.end || '', referenceDate) ??
      referenceDate.getFullYear() * 12 + (referenceDate.getMonth() + 1);
    if (endMonths >= startMonths) {
      totalMonths += Math.max(1, endMonths - startMonths);
    }
  }

  if (totalMonths <= 0) {
    return entries.filter((e) => (e.job || '').trim() && (e.company || '').trim()).length > 0 ? 1 : 0;
  }
  return Math.min(55, Math.max(1, Math.round(totalMonths / 12)));
}

export function inferSpecializationFromManualResume(input: {
  jobTitle?: string;
  educationMajor?: string;
  skillsText?: string;
  courses?: string;
  previewText?: string;
}): SpecializationTrack {
  const haystack = [
    input.jobTitle || '',
    input.educationMajor || '',
    input.skillsText || '',
    input.courses || '',
    (input.previewText || '').slice(0, 600),
  ]
    .join(' ')
    .toLowerCase();

  if (/\b(procurement|purchasing|supply chain|buyer|logistics|material controller|tenders|cips|مشتريات)\b/i.test(haystack)) {
    return 'PROCUREMENT';
  }
  if (/\b(human resources|hr\b|recruiter|recruitment|talent acquisition|payroll|personnel|موارد بشرية)\b/i.test(haystack)) {
    return 'HUMAN_RESOURCES';
  }
  if (/\b(accounting|accountant|finance|financial|auditor|treasury|cost control|cpa|cma|محاسب|مالية)\b/i.test(haystack)) {
    return 'ACCOUNTING_FINANCE';
  }
  if (/\b(hse|safety|osha|nebosh|iosh|health & safety|سلامة مهنية)\b/i.test(haystack)) {
    return 'SAFETY_HSE';
  }
  if (/\b(bim|revit|autocad|primavera|p6|planning|quantity surveyor|\bqs\b|technical office|shop drawing|scheduling|مكتب فني|تخطيط)\b/i.test(haystack)) {
    return 'BIM_PLANNING';
  }
  if (/\b(admin assistant|administrative|executive assistant|secretary|document controller|إداري|سكرتارية)\b/i.test(haystack)) {
    return 'ADMIN_ASSISTANT';
  }
  if (/\b(office support|office boy|driver|courier|tea boy|messenger|خدمات مكتب|سائق)\b/i.test(haystack)) {
    return 'OFFICE_SUPPORT';
  }
  if (/\b(foreman|technician|welder|electrician|plumber|carpenter|mason|crane|operator|scaffolder|rigger|surveyor|فني|مشرف موقع)\b/i.test(haystack)) {
    return 'FIELD_TRADES';
  }
  return 'SITE_ENGINEERING';
}

function splitUniqueCommaParts(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    if (!raw) continue;
    for (const part of raw.split(/[,;\n]+/)) {
      const clean = part.replace(/\s+/g, ' ').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    }
  }
  return result;
}

export function mapManualResumeToTalentCard(
  emp: EmployerResumeDoc,
  extracted?: ResumeBankExtractionRow | null,
  referenceDate: Date = new Date()
): TalentProfileCard {
  const displayName = (
    extracted?.applicantName ||
    emp.candidateNameHint ||
    emp.fileName.replace(/\.[^.]+$/, '') ||
    'Manual Applicant'
  )
    .replace(/\s+/g, ' ')
    .trim();

  const primaryExp = emp.experiences?.[0];
  const jobTitle = (emp.jobTitle || extracted?.latestJobTitle || primaryExp?.job || '').trim();
  const primaryCompany = (emp.companyName || primaryExp?.company || extracted?.companyName || '').trim();
  const effectiveMajor = (emp.educationMajor || extracted?.major || '').trim();

  const headline =
    [jobTitle || 'Resume Bank Candidate', primaryCompany, effectiveMajor]
      .filter(Boolean)
      .join(' · ') || emp.fileName;

  const area = (emp.area || extracted?.addressArea || '').trim();
  const cityRaw = (emp.city || extracted?.addressCity || '').trim();
  const city = [area, cityRaw].filter(Boolean).join(', ') || 'Egypt';

  const softwareItems = splitUniqueCommaParts([
    ...(emp.softwareSkills || []).filter((sw) => sw !== 'None'),
    extracted?.skillsSoftware,
  ]);
  const technicalItems = splitUniqueCommaParts([extracted?.skillsTechnical]);
  const softItems = splitUniqueCommaParts([extracted?.skillsSoft]);
  const allSkillItems = splitUniqueCommaParts([
    ...softwareItems,
    ...technicalItems,
    ...softItems,
  ]);

  const certificationsItems = splitUniqueCommaParts([extracted?.courses]);
  const certificationsText = certificationsItems.join(', ');

  const languageItems = splitUniqueCommaParts([
    emp.englishLevel ? `English (${emp.englishLevel})` : '',
    extracted?.skillsLanguage,
  ]);
  const languagesText = languageItems.join(', ');

  const experienceEntries =
    Array.isArray(emp.experiences) && emp.experiences.length > 0
      ? emp.experiences.map((exp, idx) => ({
          jobTitle: exp.job || '',
          company: exp.company || '',
          startDate: exp.start || '',
          endDate: exp.end || '',
          responsibilities: idx === 0 ? extracted?.duties || '' : '',
          achievements: idx === 0 ? extracted?.achievements || '' : '',
        }))
      : extracted && (extracted.latestJobTitle || extracted.companyName)
        ? [
            {
              jobTitle: extracted.latestJobTitle || jobTitle,
              company: extracted.companyName || primaryCompany,
              startDate: extracted.startEndMonthYear || '',
              endDate: '',
              responsibilities: extracted.duties || '',
              achievements: extracted.achievements || '',
            },
          ]
        : [];

  const experienceText = experienceEntries
    .map((entry) => {
      const span = [entry.startDate, entry.endDate].filter(Boolean).join(' – ');
      return [
        [entry.jobTitle, entry.company].filter(Boolean).join(' @ '),
        span ? `(${span})` : '',
      ]
        .filter(Boolean)
        .join(' ');
    })
    .filter(Boolean)
    .join('\n');

  const educationText = [
    extracted?.educationDegree,
    effectiveMajor,
    extracted?.universityName,
    extracted?.graduationYear ? `Class of ${extracted.graduationYear}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const yearsExperience = computeYearsFromManualResume(emp, extracted, referenceDate);

  const specialization = inferSpecializationFromManualResume({
    jobTitle,
    educationMajor: effectiveMajor,
    skillsText: allSkillItems.join(', '),
    courses: certificationsText,
    previewText: emp.extractedPreviewText,
  });

  const completenessChecks = [
    Boolean(displayName),
    Boolean(jobTitle),
    Boolean(area),
    Boolean(cityRaw),
    Boolean(effectiveMajor),
    Boolean(emp.englishLevel || languagesText),
    experienceEntries.length > 0 || (Array.isArray(emp.experiences) && emp.experiences.length === 0),
    softwareItems.length > 0 || technicalItems.length > 0,
    Boolean(emp.dateOfBirth || emp.age || extracted?.age),
    Boolean(extracted?.phoneNo || emp.notes),
  ];
  const completenessScore = Math.max(
    20,
    Math.round((completenessChecks.filter(Boolean).length / completenessChecks.length) * 100)
  );

  const willingToRelocate = /relocat|travel|site mobilization|any governorate|مستعد للانتقال/i.test(
    `${emp.notes || ''} ${emp.extractedPreviewText || ''}`
  );

  return {
    uid: `emp_manual_${emp.id}`,
    displayName,
    headline,
    jobTitle: jobTitle || undefined,
    specialization,
    yearsExperience,
    city,
    availability: 'IMMEDIATE',
    willingToRelocate,
    remoteSiteOk: false,
    shiftWorkOk: false,
    privacy: 'EMPLOYERS_ONLY',
    completenessScore,
    certifications: certificationsItems,
    skills: allSkillItems,
    certificationsText,
    skillsText: allSkillItems.join(', '),
    summary: emp.notes || undefined,
    coreCompetenciesText: emp.notes || undefined,
    experienceText: experienceText || undefined,
    experienceEntries: experienceEntries.length > 0 ? experienceEntries : undefined,
    educationText: educationText || undefined,
    languagesText: languagesText || undefined,
    computerSkillsText: softwareItems.join(', ') || undefined,
    softSkillsText: softItems.join(', ') || undefined,
    technicalSkillsText: technicalItems.join(', ') || undefined,
    source: 'manual_resume_bank',
    manualResumeDoc: emp,
    manualExtractionRow: extracted ?? null,
    phoneNo: extracted?.phoneNo || undefined,
    dateOfBirth: emp.dateOfBirth || extracted?.dateOfBirth || undefined,
    ageDisplay: emp.age || extracted?.age || (emp.ageYears ? String(emp.ageYears) : undefined),
    area: area || undefined,
    cityRaw: cityRaw || undefined,
    englishLevel: emp.englishLevel || undefined,
    companyTag: emp.companyName || undefined,
    uploadedByName: emp.uploadedByName || undefined,
    sourceFileName: emp.fileName || undefined,
    educationDegree: extracted?.educationDegree || undefined,
    universityName: extracted?.universityName || undefined,
    educationMajor: effectiveMajor || undefined,
    graduationYear: extracted?.graduationYear || undefined,
    coursesText: certificationsText || undefined,
    dutiesText: extracted?.duties || undefined,
    achievementsText: extracted?.achievements || undefined,
    extractedPreviewText: emp.extractedPreviewText || undefined,
  };
}

export function sortManualResumesNewestFirst<
  T extends { updatedAt?: { toMillis?: () => number }; createdAt?: { toMillis?: () => number } },
>(docs: T[]): T[] {
  return [...docs].sort((a, b) => {
    const aMs = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
    const bMs = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
    return bMs - aMs;
  });
}

export function buildExperienceSummaryLine(emp: Pick<EmployerResumeDoc, 'experiences'>): string {
  if (!Array.isArray(emp.experiences) || emp.experiences.length === 0) return '';
  return emp.experiences
    .map((exp) => {
      const span = formatExperienceSpan(exp);
      return span ? `${exp.job} @ ${exp.company} (${span})` : `${exp.job} @ ${exp.company}`;
    })
    .join(' · ');
}
