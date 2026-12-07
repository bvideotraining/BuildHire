import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  deleteResumeBinaryChunks,
  uploadResumeBinaryFile,
  type BinaryStorageMode,
} from './binaryStorage';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  recordUserActivity,
  type SpecializationTrack,
} from './firebase';
import {
  normalizeAtsResult,
  normalizeCvScreeningResult,
  PROFILE_UPDATED_EVENT,
  type AtsAnalysisResult,
  type AtsFormattingCheck,
  type CvScreeningResult,
  type FitRecommendation,
} from './scoringEngine';
import {
  formatStructuredExperienceText,
  mergeSkillsSummaryText,
  sanitizeExperienceEntries,
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
  type StructuredExperienceEntry,
} from './resumeProfileBuilder';
import {
  extractReadableTextFromDocxBytes,
  extractReadableTextFromPdfBytes,
} from './resumeBankPdf';
import {
  detectCvTextLanguage,
  hasPrefillIntakeContent,
  normalizeDetectedCvLanguage,
  sanitizeExtractedPrefillPayload,
  type CvDetectedLanguage,
} from './resumeBankWorkflow';
import {
  normalizeExtractedResumeForExcel,
  type ExcelExtractionProvider,
  type ExcelExtractionProviderPreference,
  type ExtractedResumeExcelRaw,
  type ResumeExcelRowRecord,
} from './resumeExcelExport';
import type { MappedLinkedInBuilderData } from './linkedinOAuthMapper';

export type {
  AtsAnalysisResult,
  AtsFormattingCheck,
  CvScreeningResult,
  FitRecommendation,
};

export interface ParsedExperienceItem {
  role: string;
  company: string;
  period: string;
  highlights: string;
}

export interface ParsedEducationItem {
  degree: string;
  institution: string;
  year: string;
}

export interface ParsedResumeProfile {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  headline: string;
  specialization: SpecializationTrack;
  yearsExperience: number;
  summary: string;
  skills: string[];
  certifications: string[];
  experience: ParsedExperienceItem[];
  education: ParsedEducationItem[];
}

export interface ParseResumeResponse {
  parsedProfile: ParsedResumeProfile;
  extractedPreview: string;
  virusScan: {
    status: 'CLEAN';
    scannedBytes: number;
  };
  model: string;
}

export interface BuildFromLinkedInResponse {
  parsedProfile: ParsedResumeProfile;
  extractedPreview: string;
  source: 'LINKEDIN_TEXT' | 'LINKEDIN_PUBLIC_URL' | 'COMBINED';
  normalizedUrl?: string;
  handle?: string;
  scannedBytes: number;
  model: string;
}

export interface ResumeVersionInput {
  id?: string;
  versionName: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  virusScanStatus: 'CLEAN' | 'PENDING';
  isPrimary: boolean;
  fullName: string;
  jobTitle?: string;
  profileImageUrl?: string;
  email: string;
  phone: string;
  phone2?: string;
  city: string;
  linkedinUrl?: string;
  headline: string;
  specialization: SpecializationTrack;
  yearsExperience: number;
  summary: string;
  coreCompetenciesText?: string;
  skillsText: string;
  languagesText?: string;
  computerSkillsText?: string;
  softSkillsText?: string;
  technicalSkillsText?: string;
  certificationsText: string;
  experienceText: string;
  experienceEntries?: StructuredExperienceEntry[];
  educationText: string;
  atsScore: number;
  templateId?: string;
  binaryStorageMode?: BinaryStorageMode;
  binaryChunkCount?: number;
  fileSha256?: string;
  sharedWithUids?: string[];
  sourceFile?: File;
}

export interface ResumeVersionDoc extends Omit<ResumeVersionInput, 'sourceFile'> {
  id: string;
  ownerUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CvScreeningReportInput {
  jobId: string;
  jobTitle: string;
  candidateName: string;
  matchScore: number;
  recommendation: FitRecommendation;
  matchedSkillsText: string;
  missingGapsText: string;
  rationale: string;
}

export interface CvScreeningReportDoc extends CvScreeningReportInput {
  id: string;
  employerUid: string;
  createdAt?: Timestamp;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `id-${Date.now().toString(36)}`;
}

function normalizeSpecialization(value: unknown): SpecializationTrack {
  if (typeof value === 'string') {
    const trimmed = value.trim().slice(0, 80);
    if (trimmed.length >= 2) {
      return trimmed;
    }
  }
  return 'SITE_ENGINEERING';
}

export function normalizeParsedResumeProfile(raw: Record<string, unknown>): ParsedResumeProfile {
  return {
    fullName:
      typeof raw.fullName === 'string' && raw.fullName.trim() ? raw.fullName.trim() : 'Candidate',
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    phone: typeof raw.phone === 'string' ? raw.phone.trim() : '',
    city: typeof raw.city === 'string' ? raw.city.trim() : '',
    headline: typeof raw.headline === 'string' ? raw.headline.trim() : '',
    specialization: normalizeSpecialization(raw.specialization),
    yearsExperience: Math.max(0, Math.min(60, Math.round(Number(raw.yearsExperience) || 0))),
    summary: typeof raw.summary === 'string' ? raw.summary.trim() : '',
    skills: Array.isArray(raw.skills)
      ? raw.skills.map((s) => String(s).trim()).filter(Boolean)
      : [],
    certifications: Array.isArray(raw.certifications)
      ? raw.certifications.map((c) => String(c).trim()).filter(Boolean)
      : [],
    experience: Array.isArray(raw.experience)
      ? raw.experience.map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>;
          return {
            role: typeof obj.role === 'string' ? obj.role.trim() : '',
            company: typeof obj.company === 'string' ? obj.company.trim() : '',
            period: typeof obj.period === 'string' ? obj.period.trim() : '',
            highlights: typeof obj.highlights === 'string' ? obj.highlights.trim() : '',
          };
        })
      : [],
    education: Array.isArray(raw.education)
      ? raw.education.map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>;
          return {
            degree: typeof obj.degree === 'string' ? obj.degree.trim() : '',
            institution: typeof obj.institution === 'string' ? obj.institution.trim() : '',
            year: typeof obj.year === 'string' ? obj.year.trim() : '',
          };
        })
      : [],
  };
}

export function formatExperienceLines(items: ParsedExperienceItem[]): string {
  return items
    .map((item) => {
      const head = [item.role, item.company, item.period].filter(Boolean).join(' · ');
      return item.highlights ? `${head}\n${item.highlights}` : head;
    })
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 2500);
}

export function formatEducationLines(items: ParsedEducationItem[]): string {
  return items
    .map((item) => [item.degree, item.institution, item.year].filter(Boolean).join(' · '))
    .filter(Boolean)
    .join('\n')
    .slice(0, 1000);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

async function getVerifiedIdToken(): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with a verified account before running CV analysis.');
  }
  return currentUser.getIdToken();
}

export async function parseResumeViaApi(file: File): Promise<ParseResumeResponse> {
  const idToken = await getVerifiedIdToken();
  const fileBase64 = await readFileAsBase64(file);

  const response = await fetch('/api/resumes/parse', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      fileBase64,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    parsedProfile?: Record<string, unknown>;
    extractedPreview?: string;
    virusScan?: { status: 'CLEAN'; scannedBytes: number };
    model?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `Resume parsing failed (${response.status}).`);
  }

  const normalized = normalizeParsedResumeProfile(payload.parsedProfile ?? {});

  return {
    parsedProfile: normalized,
    extractedPreview: payload.extractedPreview || '',
    virusScan: payload.virusScan ?? { status: 'CLEAN', scannedBytes: file.size },
    model: payload.model || 'gemini-4-hydrogen',
  };
}

export interface ExtractResumeExcelApiResponse {
  row: ResumeExcelRowRecord;
  provider: ExcelExtractionProvider;
  model: string;
  virusScan: {
    status: 'CLEAN';
    scannedBytes: number;
  };
}

export interface AiExtractionProviderStatus {
  anthropicConfigured: boolean;
  anthropicModel: string;
  geminiConfigured: boolean;
  linkedinOAuthConfigured: boolean;
  linkedinRedirectUri: string;
}

export async function fetchAiExtractionStatus(): Promise<AiExtractionProviderStatus> {
  try {
    const response = await fetch('/api/settings/status');
    if (!response.ok) {
      return {
        anthropicConfigured: false,
        anthropicModel: 'claude-sonnet-4-20250514',
        geminiConfigured: false,
        linkedinOAuthConfigured: false,
        linkedinRedirectUri: '',
      };
    }
    const payload = (await response.json()) as {
      anthropicConfigured?: boolean;
      anthropicModel?: string;
      geminiConfigured?: boolean;
      linkedinOAuthConfigured?: boolean;
      linkedinRedirectUri?: string;
    };
    return {
      anthropicConfigured: Boolean(payload.anthropicConfigured),
      anthropicModel: payload.anthropicModel || 'claude-sonnet-4-20250514',
      geminiConfigured: Boolean(payload.geminiConfigured),
      linkedinOAuthConfigured: Boolean(payload.linkedinOAuthConfigured),
      linkedinRedirectUri: payload.linkedinRedirectUri || '',
    };
  } catch {
    return {
      anthropicConfigured: false,
      anthropicModel: 'claude-sonnet-4-20250514',
      geminiConfigured: false,
      linkedinOAuthConfigured: false,
      linkedinRedirectUri: '',
    };
  }
}

export async function getLinkedInOAuthUrlViaApi(): Promise<{
  url: string;
  redirectUri: string;
}> {
  const idToken = await getVerifiedIdToken();
  const response = await fetch('/api/auth/linkedin/url', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    url?: string;
    redirectUri?: string;
    error?: string;
  };

  if (!response.ok || !payload.url) {
    throw new Error(
      payload.error || `Unable to initialize LinkedIn OAuth (${response.status}).`
    );
  }

  return {
    url: payload.url,
    redirectUri: payload.redirectUri || '',
  };
}

export async function fetchLinkedInOAuthImportViaApi(
  sessionId: string
): Promise<MappedLinkedInBuilderData> {
  const idToken = await getVerifiedIdToken();
  const response = await fetch(
    `/api/auth/linkedin/import?sessionId=${encodeURIComponent(sessionId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }
  );

  const payload = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    profile?: MappedLinkedInBuilderData;
    error?: string;
  };

  if (!response.ok || !payload.profile) {
    throw new Error(
      payload.error || `Unable to import LinkedIn profile data (${response.status}).`
    );
  }

  return payload.profile;
}

export async function extractResumeToExcelViaApi(
  file: File,
  provider: ExcelExtractionProviderPreference = 'auto'
): Promise<ExtractResumeExcelApiResponse> {
  const idToken = await getVerifiedIdToken();
  const fileBase64 = await readFileAsBase64(file);

  const response = await fetch('/api/resumes/extract-excel', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      fileBase64,
      provider,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    extracted?: ExtractedResumeExcelRaw;
    sourceFileName?: string;
    provider?: ExcelExtractionProvider;
    model?: string;
    virusScan?: { status: 'CLEAN'; scannedBytes: number };
  };

  if (!response.ok) {
    throw new Error(payload.error || `Resume Excel extraction failed (${response.status}).`);
  }

  const resolvedProvider: ExcelExtractionProvider =
    payload.provider === 'claude' ? 'claude' : 'gemini';
  const resolvedModel =
    payload.model || (resolvedProvider === 'claude' ? 'claude-sonnet-4-20250514' : 'gemini-4-hydrogen');

  const row = normalizeExtractedResumeForExcel({
    raw: payload.extracted ?? {},
    sourceFileName: payload.sourceFileName || file.name,
    provider: resolvedProvider,
    model: resolvedModel,
  });

  return {
    row,
    provider: resolvedProvider,
    model: resolvedModel,
    virusScan: payload.virusScan ?? { status: 'CLEAN', scannedBytes: file.size },
  };
}

export async function buildResumeFromLinkedInViaApi(params: {
  linkedInUrl?: string;
  profileText?: string;
  targetRole?: string;
}): Promise<BuildFromLinkedInResponse> {
  const idToken = await getVerifiedIdToken();

  const response = await fetch('/api/resumes/from-linkedin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    parsedProfile?: Record<string, unknown>;
    extractedPreview?: string;
    source?: 'LINKEDIN_TEXT' | 'LINKEDIN_PUBLIC_URL' | 'COMBINED';
    normalizedUrl?: string;
    handle?: string;
    scannedBytes?: number;
    model?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `LinkedIn resume conversion failed (${response.status}).`);
  }

  return {
    parsedProfile: normalizeParsedResumeProfile(payload.parsedProfile ?? {}),
    extractedPreview: payload.extractedPreview || '',
    source: payload.source || 'LINKEDIN_TEXT',
    normalizedUrl: payload.normalizedUrl,
    handle: payload.handle,
    scannedBytes: Number(payload.scannedBytes) || 1024,
    model: payload.model || 'gemini-4-hydrogen',
  };
}

export async function analyzeAtsViaApi(params: {
  resumeText: string;
  targetJobTitle: string;
  targetRequirements?: string;
}): Promise<{ result: AtsAnalysisResult; model: string }> {
  const idToken = await getVerifiedIdToken();

  const response = await fetch('/api/resumes/ats-analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    result?: Partial<AtsAnalysisResult>;
    model?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `ATS analysis failed (${response.status}).`);
  }

  const raw = payload.result ?? {};
  return {
    model: payload.model || 'gemini-4-hydrogen',
    result: normalizeAtsResult(raw),
  };
}

export async function screenCandidateViaApi(params: {
  jobTitle: string;
  jobRequirements: string;
  candidateName: string;
  candidateProfileText: string;
}): Promise<{ result: CvScreeningResult; model: string }> {
  const idToken = await getVerifiedIdToken();

  const response = await fetch('/api/resumes/screen-candidate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    result?: Partial<CvScreeningResult>;
    model?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `CV screening failed (${response.status}).`);
  }

  const raw = payload.result ?? {};
  return {
    model: payload.model || 'gemini-4-hydrogen',
    result: normalizeCvScreeningResult(raw),
  };
}

export interface EmployerIntakePrefillResult {
  detectedLanguage?: CvDetectedLanguage;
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

export async function prefillEmployerIntakeViaApi(
  file: File
): Promise<{
  intake: EmployerIntakePrefillResult;
  detectedLanguage: CvDetectedLanguage;
  model: string;
}> {
  const idToken = await getVerifiedIdToken();
  const [fileBase64, fallbackResumeText] = await Promise.all([
    readFileAsBase64(file),
    (async () => {
      try {
        const lowerName = file.name.toLowerCase();
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (lowerName.endsWith('.pdf') || file.type.toLowerCase().includes('pdf')) {
          return await extractReadableTextFromPdfBytes(bytes);
        }
        if (lowerName.endsWith('.docx')) {
          return await extractReadableTextFromDocxBytes(bytes);
        }
        if (lowerName.endsWith('.txt')) {
          return new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim().slice(0, 24000);
        }
        return '';
      } catch {
        return '';
      }
    })(),
  ]);

  const response = await fetch('/api/resumes/prefill-intake', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      fileBase64,
      fallbackResumeText,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    intake?: EmployerIntakePrefillResult;
    detectedLanguage?: string;
    model?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `CV auto-fill failed (${response.status}).`);
  }

  const sanitizedIntake = sanitizeExtractedPrefillPayload(payload.intake ?? {});
  if (!hasPrefillIntakeContent(sanitizedIntake)) {
    throw new Error(
      `No readable candidate fields could be extracted from "${file.name}".`
    );
  }

  const textFallbackLang = fallbackResumeText ? detectCvTextLanguage(fallbackResumeText) : undefined;
  const detectedLanguage = normalizeDetectedCvLanguage(
    payload.detectedLanguage || sanitizedIntake.detectedLanguage || textFallbackLang,
    fallbackResumeText
  );

  return {
    intake: sanitizedIntake,
    detectedLanguage,
    model: payload.model || 'gemini-4-hydrogen',
  };
}

export interface ResumeBankRankInputRow {
  id: string;
  applicantName: string;
  latestJobTitle: string;
  totalYearsExperience: string;
  educationDegree: string;
  major: string;
  addressCity: string;
  skillsLanguage: string;
  skillsSoftware: string;
  skillsTechnical: string;
}

export interface ResumeBankRankResultItem {
  id: string;
  matchScore: number;
  recommendation: FitRecommendation;
  rationale: string;
}

export async function rankResumeBankRowsViaApi(params: {
  jobTitle: string;
  jobRequirements?: string;
  rows: ResumeBankRankInputRow[];
}): Promise<{ rankings: ResumeBankRankResultItem[]; model: string }> {
  const idToken = await getVerifiedIdToken();

  const response = await fetch('/api/resumes/rank-bank-rows', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    rankings?: Array<Partial<ResumeBankRankResultItem>>;
    model?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `Candidate fit ranking failed (${response.status}).`);
  }

  const normalized: ResumeBankRankResultItem[] = (payload.rankings || [])
    .filter((item): item is Partial<ResumeBankRankResultItem> & { id: string } => typeof item.id === 'string' && Boolean(item.id))
    .map((item) => ({
      id: item.id,
      matchScore: Math.max(0, Math.min(100, Math.round(Number(item.matchScore) || 0))),
      recommendation:
        item.recommendation === 'STRONG_FIT' ||
        item.recommendation === 'GOOD_FIT' ||
        item.recommendation === 'PARTIAL_FIT' ||
        item.recommendation === 'LOW_FIT'
          ? item.recommendation
          : 'PARTIAL_FIT',
      rationale: typeof item.rationale === 'string' ? item.rationale.trim() : '',
    }));

  return {
    rankings: normalized,
    model: payload.model || 'gemini-4-hydrogen',
  };
}

export async function fetchMyResumes(ownerUid: string): Promise<ResumeVersionDoc[]> {
  const path = `resumes?ownerUid=${ownerUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'resumes'), where('ownerUid', '==', ownerUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as ResumeVersionDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveResumeVersion(
  ownerUid: string,
  input: ResumeVersionInput
): Promise<ResumeVersionDoc> {
  const resumeId = sanitizeId(
    input.id || `cv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `resumes/${resumeId}`;

  const cleanVersionName = input.versionName.trim().slice(0, 120);
  const cleanFileName = input.fileName.trim().slice(0, 180);
  const cleanMimeType = input.mimeType.trim().slice(0, 120);

  const cleanExperienceEntries = sanitizeExperienceEntries(input.experienceEntries);
  const derivedExperienceText =
    cleanExperienceEntries.length > 0
      ? formatStructuredExperienceText(cleanExperienceEntries)
      : input.experienceText.trim();
  const cleanCoreCompetencies = (input.coreCompetenciesText || '').trim().slice(0, 800);
  const cleanLanguages = (input.languagesText || '').trim().slice(0, 400);
  const cleanComputerSkills = (input.computerSkillsText || '').trim().slice(0, 600);
  const cleanSoftSkills = (input.softSkillsText || '').trim().slice(0, 600);
  const cleanTechnicalSkills = (input.technicalSkillsText || '').trim().slice(0, 600);
  const mergedSkillsText = mergeSkillsSummaryText({
    skillsText: input.skillsText,
    coreCompetenciesText: cleanCoreCompetencies,
    technicalSkillsText: cleanTechnicalSkills,
    computerSkillsText: cleanComputerSkills,
    softSkillsText: cleanSoftSkills,
  });

  let uploadedBinaryMeta: {
    binaryStorageMode: BinaryStorageMode;
    binaryChunkCount: number;
    fileSha256: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  } | null = null;

  if (input.sourceFile) {
    const uploaded = await uploadResumeBinaryFile({
      resumeId,
      ownerUid,
      file: input.sourceFile,
    });
    uploadedBinaryMeta = {
      binaryStorageMode: uploaded.binaryStorageMode,
      binaryChunkCount: uploaded.binaryChunkCount,
      fileSha256: uploaded.fileSha256,
      fileName: uploaded.fileName,
      mimeType: uploaded.mimeType,
      fileSizeBytes: uploaded.fileSizeBytes,
    };
  }

  const sanitizedFields = {
    versionName: cleanVersionName.length >= 2 ? cleanVersionName : 'BuildHire CV',
    fileName: uploadedBinaryMeta?.fileName || (cleanFileName.length >= 2 ? cleanFileName : 'resume.txt'),
    mimeType: uploadedBinaryMeta?.mimeType || (cleanMimeType.length >= 3 ? cleanMimeType : 'text/plain'),
    fileSizeBytes:
      uploadedBinaryMeta?.fileSizeBytes ??
      Math.max(0, Math.min(5242880, Math.round(Number(input.fileSizeBytes) || 0))),
    virusScanStatus: input.virusScanStatus === 'PENDING' ? ('PENDING' as const) : ('CLEAN' as const),
    isPrimary: Boolean(input.isPrimary),
    fullName: (input.fullName.trim() || 'BuildHire Candidate').slice(0, 120),
    jobTitle: (input.jobTitle || '').trim().slice(0, 140),
    profileImageUrl: sanitizeProfileImageUrl(input.profileImageUrl),
    email: input.email.trim().slice(0, 200),
    phone: input.phone.trim().slice(0, 40),
    phone2: (input.phone2 || '').trim().slice(0, 40),
    city: input.city.trim().slice(0, 100),
    linkedinUrl: sanitizeLinkedinProfileUrl(input.linkedinUrl),
    headline: input.headline.trim().slice(0, 180),
    specialization: normalizeSpecialization(input.specialization),
    yearsExperience: Math.max(0, Math.min(60, Math.round(Number(input.yearsExperience) || 0))),
    summary: input.summary.trim().slice(0, 1500),
    coreCompetenciesText: cleanCoreCompetencies,
    skillsText: (mergedSkillsText || input.skillsText.trim()).slice(0, 600),
    languagesText: cleanLanguages,
    computerSkillsText: cleanComputerSkills,
    softSkillsText: cleanSoftSkills,
    technicalSkillsText: cleanTechnicalSkills,
    certificationsText: input.certificationsText.trim().slice(0, 500),
    experienceText: derivedExperienceText.slice(0, 4000),
    experienceEntries: cleanExperienceEntries,
    educationText: input.educationText.trim().slice(0, 1500),
    atsScore: Math.max(0, Math.min(100, Math.round(Number(input.atsScore) || 0))),
    templateId: (input.templateId || 'BRANDED').trim().slice(0, 40) || 'BRANDED',
    binaryStorageMode:
      uploadedBinaryMeta?.binaryStorageMode ??
      input.binaryStorageMode ??
      ('none' as BinaryStorageMode),
    binaryChunkCount:
      uploadedBinaryMeta?.binaryChunkCount ??
      Math.max(0, Math.min(64, Math.round(Number(input.binaryChunkCount) || 0))),
    fileSha256: (uploadedBinaryMeta?.fileSha256 ?? input.fileSha256 ?? '').slice(0, 128),
  };

  try {
    if (sanitizedFields.isPrimary) {
      const existingList = await getDocs(
        query(collection(db, 'resumes'), where('ownerUid', '==', ownerUid))
      );
      await Promise.all(
        existingList.docs
          .filter((d) => d.id !== resumeId && Boolean((d.data() as ResumeVersionDoc).isPrimary))
          .map((d) =>
            updateDoc(doc(db, 'resumes', d.id), {
              isPrimary: false,
              updatedAt: serverTimestamp(),
            })
          )
      );
    }

    const ref = doc(db, 'resumes', resumeId);
    const snap = input.id ? await getDoc(ref) : null;

    if (!snap || !snap.exists()) {
      await setDoc(ref, {
        id: resumeId,
        ownerUid,
        ...sanitizedFields,
        sharedWithUids: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT));
      }
      void recordUserActivity({
        userUid: ownerUid,
        category: 'RESUME_UPDATE',
        title: `Saved resume version: ${sanitizedFields.versionName}`,
        detail: `${sanitizedFields.fileName} · ATS Score: ${sanitizedFields.atsScore}%`,
      });
      return {
        id: resumeId,
        ownerUid,
        ...sanitizedFields,
        sharedWithUids: [],
      };
    }

    // Update only the allowed affectedKeys from firestore.rules
    await updateDoc(ref, {
      versionName: sanitizedFields.versionName,
      isPrimary: sanitizedFields.isPrimary,
      fullName: sanitizedFields.fullName,
      jobTitle: sanitizedFields.jobTitle,
      profileImageUrl: sanitizedFields.profileImageUrl,
      email: sanitizedFields.email,
      phone: sanitizedFields.phone,
      phone2: sanitizedFields.phone2,
      city: sanitizedFields.city,
      linkedinUrl: sanitizedFields.linkedinUrl,
      headline: sanitizedFields.headline,
      specialization: sanitizedFields.specialization,
      yearsExperience: sanitizedFields.yearsExperience,
      summary: sanitizedFields.summary,
      coreCompetenciesText: sanitizedFields.coreCompetenciesText,
      skillsText: sanitizedFields.skillsText,
      languagesText: sanitizedFields.languagesText,
      computerSkillsText: sanitizedFields.computerSkillsText,
      softSkillsText: sanitizedFields.softSkillsText,
      technicalSkillsText: sanitizedFields.technicalSkillsText,
      certificationsText: sanitizedFields.certificationsText,
      experienceText: sanitizedFields.experienceText,
      experienceEntries: sanitizedFields.experienceEntries,
      educationText: sanitizedFields.educationText,
      atsScore: sanitizedFields.atsScore,
      templateId: sanitizedFields.templateId,
      ...(uploadedBinaryMeta
        ? {
            fileName: sanitizedFields.fileName,
            mimeType: sanitizedFields.mimeType,
            fileSizeBytes: sanitizedFields.fileSizeBytes,
            binaryStorageMode: sanitizedFields.binaryStorageMode,
            binaryChunkCount: sanitizedFields.binaryChunkCount,
            fileSha256: sanitizedFields.fileSha256,
          }
        : {}),
      updatedAt: serverTimestamp(),
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT));
    }
    void recordUserActivity({
      userUid: ownerUid,
      category: 'RESUME_UPDATE',
      title: `Updated resume version: ${sanitizedFields.versionName}`,
      detail: `${sanitizedFields.fileName} · ATS Score: ${sanitizedFields.atsScore}%`,
    });

    const prev = snap.data() as ResumeVersionDoc;
    return {
      ...prev,
      ...sanitizedFields,
      id: resumeId,
      ownerUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function shareResumeWithEmployer(
  resumeId: string,
  employerUid: string
): Promise<void> {
  const cleanResumeId = sanitizeId(resumeId);
  const cleanEmployerUid = sanitizeId(employerUid);
  if (!cleanResumeId || !cleanEmployerUid || cleanEmployerUid === 'seed-catalog') {
    return;
  }
  const path = `resumes/${cleanResumeId}`;
  try {
    await updateDoc(doc(db, 'resumes', cleanResumeId), {
      sharedWithUids: arrayUnion(cleanEmployerUid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setPrimaryResume(ownerUid: string, targetResumeId: string): Promise<void> {
  const path = `resumes/${targetResumeId}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'resumes'), where('ownerUid', '==', ownerUid))
    );
    await Promise.all(
      snap.docs.map((d) => {
        const shouldBePrimary = d.id === targetResumeId;
        const currentlyPrimary = Boolean((d.data() as ResumeVersionDoc).isPrimary);
        if (shouldBePrimary === currentlyPrimary) return Promise.resolve();
        return updateDoc(doc(db, 'resumes', d.id), {
          isPrimary: shouldBePrimary,
          updatedAt: serverTimestamp(),
        });
      })
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResumeVersion(resumeId: string): Promise<void> {
  const path = `resumes/${resumeId}`;
  try {
    await deleteResumeBinaryChunks(resumeId).catch(() => undefined);
    await deleteDoc(doc(db, 'resumes', resumeId));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchScreeningReports(employerUid: string): Promise<CvScreeningReportDoc[]> {
  const path = `screeningReports?employerUid=${employerUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'screeningReports'), where('employerUid', '==', employerUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as CvScreeningReportDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveScreeningReport(
  employerUid: string,
  input: CvScreeningReportInput
): Promise<CvScreeningReportDoc> {
  const reportId = sanitizeId(
    `scr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `screeningReports/${reportId}`;

  const cleanJobTitle = input.jobTitle.trim().slice(0, 180);
  const cleanCandidateName = input.candidateName.trim().slice(0, 120);

  const cleanPayload: Omit<CvScreeningReportDoc, 'createdAt'> = {
    id: reportId,
    employerUid,
    jobId: sanitizeId(input.jobId),
    jobTitle: cleanJobTitle.length >= 2 ? cleanJobTitle : 'Target Role',
    candidateName: cleanCandidateName.length >= 1 ? cleanCandidateName : 'Candidate',
    matchScore: Math.max(0, Math.min(100, Math.round(Number(input.matchScore) || 0))),
    recommendation: input.recommendation,
    matchedSkillsText: input.matchedSkillsText.trim().slice(0, 400),
    missingGapsText: input.missingGapsText.trim().slice(0, 400),
    rationale: input.rationale.trim().slice(0, 800),
  };

  try {
    await setDoc(doc(db, 'screeningReports', reportId), {
      ...cleanPayload,
      createdAt: serverTimestamp(),
    });
    return cleanPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteScreeningReport(reportId: string): Promise<void> {
  const path = `screeningReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'screeningReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
