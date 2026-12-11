import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import mammoth from 'mammoth';
import { GoogleGenAI, Type } from '@google/genai';
import {
  extractPublicLinkedInMetadata,
  parseLinkedInProfileUrl,
} from './src/lib/linkedinParser.ts';
import {
  escapeHtmlText,
  mapLinkedInUserInfoToBuilderData,
  type LinkedInUserInfoResponse,
  type MappedLinkedInBuilderData,
} from './src/lib/linkedinOAuthMapper.ts';
import {
  dispatchAutomatedCandidateEmail,
  dispatchJobAlertDigestEmail,
  getEmailProviderStatus,
  listOutboxPreviewsForUser,
} from './server/emailNotificationService.ts';
import {
  isValidEmailAddress,
  type EmailLocale,
  type EmailNotificationEventType,
  type JobAlertDigestItem,
  type PipelineStageCode,
} from './src/lib/emailTemplates.ts';
import {
  parseJsonFromModelText,
  type ExcelExtractionProvider,
  type ExcelExtractionProviderPreference,
  type ExtractedResumeExcelRaw,
} from './src/lib/resumeExcelExport.ts';
import {
  getResumeFileExtension,
  MAX_RESUME_FILE_BYTES,
  validateResumeBinaryBuffer,
} from './src/lib/resumeFileSecurity.ts';
import {
  buildClaudeSonnet55RequestBody,
  hasExtractedResumeBankContent,
  RESUME_BANK_CLAUDE_EFFORT,
  RESUME_BANK_CLAUDE_MODEL,
  RESUME_BANK_GEMINI_FALLBACK_MODEL,
  RESUME_BANK_SYSTEM_PROMPT,
  type ResumeBankExtractionRaw,
} from './src/lib/resumeBankSheet.ts';
import {
  detectCvTextLanguage,
  hasPrefillIntakeContent,
  normalizeDetectedCvLanguage,
  sanitizeExtractedPrefillPayload,
} from './src/lib/resumeBankWorkflow.ts';
import {
  buildAdminSecretSummaries,
  clearAllRuntimeAdminSecrets,
  deleteRuntimeAdminSecret,
  hydrateAdminSecretsFromFirestore,
  isSecretsStoreHydrated,
  upsertRuntimeAdminSecret,
} from './server/adminSecretsStore.ts';
import {
  FUTURE_SECRET_SUGGESTIONS,
  normalizeSecretCategory,
  validateSecretKeyName,
  validateSecretValue,
} from './src/lib/adminSecretsCatalog.ts';

interface FirebaseAppletConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId?: string;
}

interface VerifiedRequest extends Request {
  verifiedUid?: string;
  verifiedEmail?: string;
  verifiedIdToken?: string;
  verifiedIsAdmin?: boolean;
  verifiedRole?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
const ADMIN_BOOTSTRAP_EMAIL = 'hr.mecgegypt@gmail.com';

const MAX_RESUME_BYTES = MAX_RESUME_FILE_BYTES; // 5 MB

const PARSED_RESUME_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    fullName: { type: Type.STRING },
    email: { type: Type.STRING },
    phone: { type: Type.STRING },
    city: { type: Type.STRING },
    headline: { type: Type.STRING },
    specialization: {
      type: Type.STRING,
      enum: [
        'FIELD_TRADES',
        'SITE_ENGINEERING',
        'BIM_PLANNING',
        'SAFETY_HSE',
        'ADMIN_ASSISTANT',
        'HUMAN_RESOURCES',
        'ACCOUNTING_FINANCE',
        'PROCUREMENT',
        'OFFICE_SUPPORT',
      ],
    },
    yearsExperience: { type: Type.NUMBER },
    summary: { type: Type.STRING },
    skills: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    certifications: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    experience: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          company: { type: Type.STRING },
          period: { type: Type.STRING },
          highlights: { type: Type.STRING },
        },
      },
    },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          degree: { type: Type.STRING },
          institution: { type: Type.STRING },
          year: { type: Type.STRING },
        },
      },
    },
  },
};

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
]);

function resolveGeminiModel(requested: unknown): string {
  if (typeof requested === 'string' && ALLOWED_GEMINI_MODELS.has(requested.trim())) {
    return requested.trim();
  }
  return 'gemini-4-hydrogen';
}

function resolveTemperature(requested: unknown): number | undefined {
  if (typeof requested === 'number' && Number.isFinite(requested)) {
    return Math.max(0, Math.min(1, requested));
  }
  return undefined;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getAnthropicApiKey(): string | null {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key || key === 'MY_ANTHROPIC_API_KEY') {
    return null;
  }
  return key;
}

function resolveAnthropicModelAlias(rawModel: string | undefined): string {
  const configured = (rawModel || '').trim();
  if (!configured) return 'claude-sonnet-4-5-20250929';
  const lower = configured.toLowerCase();
  if (lower === 'sonnet' || lower === 'claude-sonnet') {
    return 'claude-sonnet-4-5-20250929';
  }
  if (lower === 'opus' || lower === 'claude-opus') {
    return 'claude-opus-4-1-20250805';
  }
  if (lower === 'haiku' || lower === 'claude-haiku') {
    return 'claude-haiku-4-5-20251001';
  }
  if (configured.startsWith('claude-')) {
    return configured;
  }
  return 'claude-sonnet-4-5-20250929';
}

function getAnthropicModel(): string {
  return resolveAnthropicModelAlias(process.env.ANTHROPIC_MODEL);
}

const EXCEL_EXTRACTION_SYSTEM_PROMPT = `You are a precision CV/resume structured-data extractor for an Excel tracking spreadsheet.
Extract ONLY facts explicitly written in the resume. Never invent or guess facts not in the document.
Return ONLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "name": "Full candidate name",
  "dateOfBirth": "ISO YYYY-MM-DD or original DOB string if explicitly present, else empty string",
  "explicitAge": null,
  "graduationYear": null,
  "areaCity": "Area/district and city (e.g. 'New Cairo, Cairo' or 'Dubai, UAE')",
  "email": "Email address or empty string",
  "phone": "Primary mobile/phone number or empty string",
  "education": [
    { "year": "Graduation year or period e.g. 2016", "university": "University or institute name", "major": "Degree & major e.g. B.Sc. in Civil Engineering" }
  ],
  "professionalExperiences": [
    { "jobTitle": "Role title", "company": "Employer/company name", "start": "Start date/year", "end": "End date/year or Present", "responsibilities": "Concise summary of duties & achievements" }
  ],
  "skillsOrCompetencies": ["Skill 1", "Competency 2"],
  "courses": ["Training course 1", "Workshop 2"],
  "certifications": ["Official credential/license e.g. PMP, OSHA 30-Hour, NEBOSH"],
  "languages": ["Arabic (Native)", "English (Fluent)"]
}
Rules:
- If graduationYear of the candidate's bachelor/undergraduate degree is mentioned (e.g. 2016), set "graduationYear" as an integer (e.g. 2016), even if dateOfBirth is absent.
- Keep "courses" (training workshops/short courses) distinct from formal "certifications" (PMP, OSHA, PE, NEBOSH, etc.) whenever both appear.
- If a field is not mentioned in the CV, use "" for strings, [] for arrays, and null for explicitAge/graduationYear.`;

const EXCEL_EXTRACTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    dateOfBirth: { type: Type.STRING },
    explicitAge: { type: Type.NUMBER, nullable: true },
    graduationYear: { type: Type.NUMBER, nullable: true },
    areaCity: { type: Type.STRING },
    email: { type: Type.STRING },
    phone: { type: Type.STRING },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          year: { type: Type.STRING },
          university: { type: Type.STRING },
          major: { type: Type.STRING },
        },
      },
    },
    professionalExperiences: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          jobTitle: { type: Type.STRING },
          company: { type: Type.STRING },
          start: { type: Type.STRING },
          end: { type: Type.STRING },
          responsibilities: { type: Type.STRING },
        },
      },
    },
    skillsOrCompetencies: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    courses: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    certifications: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    languages: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
};

async function extractResumeExcelViaClaude(params: {
  apiKey: string;
  model: string;
  ext: string;
  buffer: Buffer;
  extractedText?: string;
}): Promise<ExtractedResumeExcelRaw> {
  const userContent =
    params.ext === '.pdf'
      ? [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: params.buffer.toString('base64'),
            },
          },
          {
            type: 'text',
            text: 'Extract all resume fields into the exact JSON schema for Excel.',
          },
        ]
      : [
          {
            type: 'text',
            text: `Extract all resume fields into the exact JSON schema for Excel from this resume text:\n\n${params.extractedText || ''}`,
          },
        ];

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(45000),
    headers: {
      'content-type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: 4096,
      temperature: 0,
      system: EXCEL_EXTRACTION_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: userContent,
        },
      ],
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: { message?: string };
    content?: Array<{ type?: string; text?: string }>;
  };

  if (!response.ok) {
    throw new Error(
      payload.error?.message || `Claude API request failed with HTTP ${response.status}.`
    );
  }

  const textBlock = (payload.content || [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text || '')
    .join('\n')
    .trim();

  if (!textBlock) {
    throw new Error('Claude AI returned an empty extraction response.');
  }

  return parseJsonFromModelText(textBlock) as ExtractedResumeExcelRaw;
}

const RESUME_BANK_GEMINI_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    applicantName: { type: Type.STRING },
    dateOfBirth: { type: Type.STRING },
    explicitAge: { type: Type.NUMBER, nullable: true },
    phoneNo: { type: Type.STRING },
    addressArea: { type: Type.STRING },
    addressCity: { type: Type.STRING },
    educationDegree: { type: Type.STRING },
    universityName: { type: Type.STRING },
    major: { type: Type.STRING },
    graduationYear: { type: Type.STRING },
    courses: { type: Type.ARRAY, items: { type: Type.STRING } },
    skills: {
      type: Type.OBJECT,
      properties: {
        language: { type: Type.ARRAY, items: { type: Type.STRING } },
        softSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
        software: { type: Type.ARRAY, items: { type: Type.STRING } },
        technical: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
    totalYearsExperience: { type: Type.STRING },
    latestJobTitle: { type: Type.STRING },
    companyName: { type: Type.STRING },
    startEndMonthYear: { type: Type.STRING },
    duties: { type: Type.STRING },
    achievements: { type: Type.STRING },
  },
};

const PREFILL_INTAKE_SYSTEM_PROMPT =
  'Extract ONLY facts present in the CV for the BuildHire employer upload form and return clean JSON matching the schema. First detect the language of the CV document and set "detectedLanguage" to "ENGLISH", "ARABIC", or "MIXED". CRITICAL TRANSLATION RULE: All returned field values MUST be in English. If the CV is written in Arabic (or contains Arabic text), accurately translate and transliterate EVERY field into clean, professional English (no Arabic script in any output field): transliterate candidateName into Latin characters (e.g. "أحمد محمد" -> "Ahmed Mohamed"), translate jobTitle (e.g. "مهندس موقع مدني" -> "Civil Site Engineer"), translate area (e.g. "مدينة نصر" -> "Nasr City"), translate educationMajor (e.g. "هندسة مدنية" -> "Civil Engineering"), translate every experience job title and transliterate/translate company name, convert Arabic-Indic digits to standard ASCII digits (dateOfBirth as YYYY-MM-DD, experience start/end as YYYY-MM or "Present" for "حتى الآن"/"حالياً"), and translate notes into concise English. Map city strictly to "Cairo", "Giza", or "Out of Cairo" (use "Out of Cairo" for Alexandria, Delta, Canal, Upper Egypt, or outside Cairo/Giza; "" if unknown). Map englishLevel strictly to one of "Basic", "Good", "Very Good", "Fluent", "Native", or "" (translate Arabic ratings like ممتاز/بطلاقة -> "Fluent", جيد جداً -> "Very Good", جيد -> "Good", أساسي/مقبول -> "Basic"). Map softwareSkills to applicable values strictly from ["Office", "PDF", "SharePoint", "ERP", "Shop Drawing", "Planning"] (or ["None"] only if none apply; map AutoCAD/Revit/أوتوكاد to "Shop Drawing", Primavera/بريمافيرا to "Planning", Excel/Word/أوفيس to "Office"). Include up to 3 most recent experiences.';

async function geminiAiPrefillIntake(
  ai: GoogleGenAI,
  contentParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  options?: { omitResponseSchema?: boolean }
): Promise<Record<string, unknown>> {
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts: contentParts },
    config: {
      systemInstruction: PREFILL_INTAKE_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      ...(options?.omitResponseSchema
        ? {}
        : {
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedLanguage: { type: Type.STRING },
                candidateName: { type: Type.STRING },
                jobTitle: { type: Type.STRING },
                dateOfBirth: { type: Type.STRING },
                area: { type: Type.STRING },
                city: { type: Type.STRING },
                educationMajor: { type: Type.STRING },
                englishLevel: { type: Type.STRING },
                softwareSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                experiences: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      job: { type: Type.STRING },
                      company: { type: Type.STRING },
                      start: { type: Type.STRING },
                      end: { type: Type.STRING },
                    },
                  },
                },
                notes: { type: Type.STRING },
              },
            },
          }),
    },
  });

  return parseJsonFromModelText((response.text ?? '{}').trim());
}

async function callAnthropicMessages(params: {
  apiKey: string;
  body: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<ResumeBankExtractionRaw> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(params.timeoutMs ?? 12000),
    headers: {
      'content-type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(params.body),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; type?: string };
    content?: Array<{ type?: string; text?: string }>;
  };

  if (!response.ok) {
    const err = new Error(
      payload.error?.message || `Claude API request failed with HTTP ${response.status}.`
    ) as Error & { statusCode?: number };
    err.statusCode = response.status;
    throw err;
  }

  const textBlock = (payload.content || [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text || '')
    .join('\n')
    .trim();

  if (!textBlock) {
    throw new Error('Claude returned an empty extraction response.');
  }

  return parseJsonFromModelText(textBlock) as ResumeBankExtractionRaw;
}

function buildAnthropicResumeContent(params: {
  mode: 'pdf' | 'text';
  buffer?: Buffer;
  extractedText?: string;
}): Array<Record<string, unknown>> {
  if (params.mode === 'pdf' && params.buffer) {
    return [
      {
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: params.buffer.toString('base64'),
        },
      },
      {
        type: 'text',
        text: 'Extract every candidate field and categorized skills into the exact Resume Bank JSON schema.',
      },
    ];
  }
  return [
    {
      type: 'text',
      text: `Extract every candidate field and categorized skills into the exact Resume Bank JSON schema from this resume:\n\n${(params.extractedText || '').slice(0, 24000)}`,
    },
  ];
}

async function extractResumeBankViaClaudeSonnet55(params: {
  apiKey: string;
  ext: string;
  buffer?: Buffer;
  extractedText?: string;
}): Promise<{ extracted: ResumeBankExtractionRaw; usedModel: string; usedEffort: string }> {
  const canSendPdfBinary = params.ext === '.pdf' && Boolean(params.buffer);
  const textFallback = (params.extractedText || '').trim();
  const hasTextFallback = textFallback.length >= 20;

  const attemptModes: Array<'pdf' | 'text'> = canSendPdfBinary
    ? hasTextFallback
      ? ['pdf', 'text']
      : ['pdf']
    : ['text'];

  const configuredAlias = resolveAnthropicModelAlias(process.env.ANTHROPIC_MODEL);
  type ClaudeCandidateConfig = {
    model: string;
    adaptive: boolean;
    effort: 'low' | 'medium' | 'high' | 'standard';
    timeoutMs: number;
  };
  const candidateConfigsRaw: ClaudeCandidateConfig[] = [
    {
      model: RESUME_BANK_CLAUDE_MODEL,
      adaptive: true,
      effort: RESUME_BANK_CLAUDE_EFFORT,
      timeoutMs: 8000,
    },
    {
      model: 'claude-sonnet-4-6',
      adaptive: true,
      effort: RESUME_BANK_CLAUDE_EFFORT,
      timeoutMs: 12000,
    },
    {
      model: configuredAlias,
      adaptive: false,
      effort: 'standard',
      timeoutMs: 12000,
    },
  ];
  const candidateConfigs = candidateConfigsRaw.filter(
    (cfg, idx, arr) => arr.findIndex((other) => other.model === cfg.model) === idx
  );

  let lastError: Error = new Error('Claude extraction failed.');
  const deadlineMs = Date.now() + 20000;
  const unavailableModels = new Set<string>();

  for (const mode of attemptModes) {
    const userContent = buildAnthropicResumeContent({
      mode,
      buffer: params.buffer,
      extractedText: textFallback,
    });

    for (const cfg of candidateConfigs) {
      if (unavailableModels.has(cfg.model)) continue;
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs < 1500) {
        throw lastError;
      }

      const requestBody = cfg.adaptive
        ? buildClaudeSonnet55RequestBody({
            systemPrompt: RESUME_BANK_SYSTEM_PROMPT,
            userContent,
            model: cfg.model,
            effort:
              cfg.effort === 'low' || cfg.effort === 'medium' || cfg.effort === 'high'
                ? cfg.effort
                : 'medium',
          })
        : {
            model: cfg.model,
            max_tokens: 4096,
            temperature: 0,
            system: RESUME_BANK_SYSTEM_PROMPT,
            messages: [{ role: 'user', content: userContent }],
          };

      try {
        const extracted = await callAnthropicMessages({
          apiKey: params.apiKey,
          body: requestBody,
          timeoutMs: Math.min(cfg.timeoutMs, remainingMs),
        });
        if (!hasExtractedResumeBankContent(extracted)) {
          lastError = new Error('Claude returned an empty JSON object for this resume.');
          continue;
        }
        return {
          extracted,
          usedModel: cfg.model,
          usedEffort: cfg.effort,
        };
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode;
        const errName = err instanceof Error ? err.name : '';
        lastError = err instanceof Error ? err : new Error('Claude extraction failed.');
        // Auth/quota/rate errors apply across models; fail fast so auto mode falls back to Gemini
        if (status === 401 || status === 403 || status === 429) {
          throw lastError;
        }
        if (status === 404) {
          unavailableModels.add(cfg.model);
        }
        // If PDF binary timed out, jump directly to text mode (or fail over to Gemini)
        if (errName === 'TimeoutError' || errName === 'AbortError') {
          break;
        }
        continue;
      }
    }
  }

  throw lastError;
}

const LINKEDIN_STATE_TTL_MS = 10 * 60 * 1000;
const LINKEDIN_IMPORT_TTL_MS = 5 * 60 * 1000;

const linkedinAuthStates = new Map<
  string,
  { uid: string; redirectUri: string; expiresAt: number }
>();

const linkedinImportSessions = new Map<
  string,
  { uid: string; data: MappedLinkedInBuilderData; expiresAt: number }
>();

const JOB_TRANSLATION_CACHE_MAX = 500;
const JOB_TRANSLATION_RATE_WINDOW_MS = 60 * 1000;
const JOB_TRANSLATION_RATE_MAX = 40;

type JobTranslatableFieldKey =
  | 'title'
  | 'companyName'
  | 'description'
  | 'requirements'
  | 'benefits'
  | 'noticePeriod'
  | 'screeningQuestion';

const jobTranslationCache = new Map<
  string,
  Partial<Record<JobTranslatableFieldKey, string>>
>();

const jobTranslationRateMap = new Map<string, { count: number; resetAt: number }>();

function checkJobTranslationRateLimit(ipKey: string): boolean {
  const now = Date.now();
  if (jobTranslationRateMap.size > 1000) {
    for (const [key, entry] of jobTranslationRateMap.entries()) {
      if (entry.resetAt <= now) jobTranslationRateMap.delete(key);
    }
  }
  const existing = jobTranslationRateMap.get(ipKey);
  if (!existing || existing.resetAt <= now) {
    jobTranslationRateMap.set(ipKey, {
      count: 1,
      resetAt: now + JOB_TRANSLATION_RATE_WINDOW_MS,
    });
    return true;
  }
  if (existing.count >= JOB_TRANSLATION_RATE_MAX) {
    return false;
  }
  existing.count += 1;
  return true;
}

function cacheJobTranslation(
  hash: string,
  value: Partial<Record<JobTranslatableFieldKey, string>>
): void {
  if (jobTranslationCache.size >= JOB_TRANSLATION_CACHE_MAX) {
    const oldestKey = jobTranslationCache.keys().next().value;
    if (oldestKey) jobTranslationCache.delete(oldestKey);
  }
  jobTranslationCache.set(hash, value);
}

function pruneExpiredLinkedInStores(): void {
  const now = Date.now();
  for (const [key, value] of linkedinAuthStates.entries()) {
    if (value.expiresAt <= now) {
      linkedinAuthStates.delete(key);
    }
  }
  for (const [key, value] of linkedinImportSessions.entries()) {
    if (value.expiresAt <= now) {
      linkedinImportSessions.delete(key);
    }
  }
}

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (raw && raw !== 'MY_APP_URL') {
    return raw.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

function getLinkedInRedirectUri(): string {
  return `${getAppBaseUrl()}/auth/linkedin/callback`;
}

function getLinkedInOAuthConfig(): {
  clientId: string;
  clientSecret: string;
  scopes: string;
} | null {
  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
  if (
    !clientId ||
    !clientSecret ||
    clientId === 'MY_LINKEDIN_CLIENT_ID' ||
    clientSecret === 'MY_LINKEDIN_CLIENT_SECRET'
  ) {
    return null;
  }
  const scopes = process.env.LINKEDIN_OAUTH_SCOPES?.trim() || 'openid profile email';
  return { clientId, clientSecret, scopes };
}

function renderLinkedInOAuthPopupHtml(params: {
  ok: boolean;
  importSessionId?: string;
  errorMessage?: string;
}): string {
  const payload = params.ok
    ? { type: 'LINKEDIN_OAUTH_SUCCESS', importSessionId: params.importSessionId || '' }
    : {
        type: 'LINKEDIN_OAUTH_ERROR',
        error: params.errorMessage || 'LinkedIn authentication failed.',
      };

  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const titleText = params.ok ? 'LinkedIn Connected' : 'LinkedIn Connection Issue';
  const bodyMessage = params.ok
    ? 'Your LinkedIn profile was imported securely. This window will close automatically.'
    : escapeHtmlText(params.errorMessage || 'LinkedIn authentication failed. Please close this window and try again.');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${titleText}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #0f172a; background: #f8fafc; }
      .card { max-width: 440px; margin: 24px auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
      h1 { margin: 0 0 8px; font-size: 18px; }
      p { margin: 0; font-size: 14px; color: #475569; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${titleText}</h1>
      <p>${bodyMessage}</p>
    </div>
    <script>
      (function () {
        var data = ${safeJson};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(data, '*');
            window.close();
          }
        } catch (err) {
          // Popup close blocked or opener unavailable
        }
      })();
    </script>
  </body>
</html>`;
}

async function requireVerifiedFirebaseUser(
  req: VerifiedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in first.' });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
      return;
    }

    const data = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const account = data.users?.[0];
    if (!account?.localId) {
      res.status(401).json({ error: 'Unable to verify user identity.' });
      return;
    }
    if (!account.emailVerified) {
      res.status(403).json({
        error: 'Email verification is required before using CV analysis tools.',
      });
      return;
    }

    req.verifiedUid = account.localId;
    req.verifiedEmail = account.email;
    req.verifiedIdToken = idToken;
    next();
  } catch {
    res.status(502).json({ error: 'Unable to reach Firebase Auth verification service.' });
  }
}

function getFirestoreDocRestUrl(docPath: string): string {
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${docPath}`;
}

async function fetchFirestoreStringField(
  docPath: string,
  fieldName: string,
  idToken: string
): Promise<string | null> {
  try {
    const res = await fetch(getFirestoreDocRestUrl(docPath), {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    const val = payload.fields?.[fieldName]?.stringValue;
    return typeof val === 'string' ? val : null;
  } catch {
    return null;
  }
}

async function requireVerifiedEmployerOrAdmin(
  req: VerifiedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireVerifiedFirebaseUser(req, res, async () => {
    const uid = req.verifiedUid;
    const email = (req.verifiedEmail || '').toLowerCase();
    const idToken = req.verifiedIdToken || '';
    if (!uid || !idToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (email === ADMIN_BOOTSTRAP_EMAIL) {
      req.verifiedIsAdmin = true;
      req.verifiedRole = 'ADMIN';
      next();
      return;
    }

    const [role, accountStatus, adminMarker] = await Promise.all([
      fetchFirestoreStringField(`users/${encodeURIComponent(uid)}`, 'primaryRole', idToken),
      fetchFirestoreStringField(`users/${encodeURIComponent(uid)}`, 'accountStatus', idToken),
      fetchFirestoreStringField(`admins/${encodeURIComponent(uid)}`, 'uid', idToken),
    ]);

    if (accountStatus === 'SUSPENDED') {
      res.status(403).json({ error: 'Suspended accounts cannot access Employer or Admin operations.' });
      return;
    }

    const isAdmin = Boolean(adminMarker) || role === 'ADMIN';
    if (isAdmin || role === 'EMPLOYER') {
      req.verifiedIsAdmin = isAdmin;
      req.verifiedRole = isAdmin ? 'ADMIN' : 'EMPLOYER';
      next();
      return;
    }

    res.status(403).json({
      error: 'Only verified Employer or Admin accounts can access this operation.',
    });
  });
}

async function requireVerifiedAdmin(
  req: VerifiedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireVerifiedEmployerOrAdmin(req, res, () => {
    if (!req.verifiedIsAdmin) {
      res.status(403).json({
        error: 'Only verified Platform Admins can manage server secrets.',
      });
      return;
    }
    next();
  });
}

function getSecretsFirestoreContext(req: VerifiedRequest) {
  return {
    cfg: {
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
    },
    idToken: req.verifiedIdToken || '',
  };
}

export async function createBuildHireApp(options?: {
  includeStaticOrVite?: boolean;
}): Promise<express.Express> {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'buildhire-api' });
  });

  app.get('/api/settings/status', (_req, res) => {
    const linkedinClientId = process.env.LINKEDIN_CLIENT_ID?.trim();
    const linkedinClientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
    const hasLinkedinClientId = Boolean(
      linkedinClientId && linkedinClientId !== 'MY_LINKEDIN_CLIENT_ID'
    );
    const hasLinkedinClientSecret = Boolean(
      linkedinClientSecret && linkedinClientSecret !== 'MY_LINKEDIN_CLIENT_SECRET'
    );
    const hasAnthropicApiKey = Boolean(getAnthropicApiKey());
    const hasAnthropicModelEnv = Boolean(process.env.ANTHROPIC_MODEL?.trim());

    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      anthropicConfigured: hasAnthropicApiKey,
      hasAnthropicApiKey,
      hasAnthropicModelEnv,
      anthropicModel: getAnthropicModel(),
      resumeBankClaudeModel: RESUME_BANK_CLAUDE_MODEL,
      resumeBankClaudeEffort: RESUME_BANK_CLAUDE_EFFORT,
      linkedinOAuthConfigured: Boolean(getLinkedInOAuthConfig()),
      hasLinkedinClientId,
      hasLinkedinClientSecret,
      linkedinRedirectUri: getLinkedInRedirectUri(),
      appBaseUrl: getAppBaseUrl(),
      defaultModel: 'gemini-4-hydrogen',
      supportedModels: Array.from(ALLOWED_GEMINI_MODELS),
      firebaseProjectId: firebaseConfig.projectId,
      hasFirebaseApiKey: Boolean(firebaseConfig.apiKey),
      emailNotificationProvider: getEmailProviderStatus(),
      secretsHydrated: isSecretsStoreHydrated(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get(
    '/api/admin/secrets',
    requireVerifiedAdmin,
    async (req: VerifiedRequest, res: Response) => {
      let hydrationWarning: string | undefined;
      if (!isSecretsStoreHydrated() && req.verifiedIdToken) {
        try {
          await hydrateAdminSecretsFromFirestore(getSecretsFirestoreContext(req));
        } catch (err) {
          hydrationWarning =
            err instanceof Error
              ? err.message
              : 'Unable to sync persisted overrides from Firestore yet.';
        }
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        hydrated: isSecretsStoreHydrated(),
        hydrationWarning,
        secrets: buildAdminSecretSummaries(process.env),
        suggestions: FUTURE_SECRET_SUGGESTIONS,
        timestamp: new Date().toISOString(),
      });
    }
  );

  app.post(
    '/api/admin/secrets/hydrate',
    requireVerifiedAdmin,
    async (req: VerifiedRequest, res: Response) => {
      try {
        const result = await hydrateAdminSecretsFromFirestore({
          ...getSecretsFirestoreContext(req),
          force: Boolean((req.body as { force?: unknown } | undefined)?.force),
        });
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          ...result,
          hydrated: isSecretsStoreHydrated(),
          secrets: buildAdminSecretSummaries(process.env),
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Unable to hydrate server secrets from Firestore.',
        });
      }
    }
  );

  app.put(
    '/api/admin/secrets',
    requireVerifiedAdmin,
    async (req: VerifiedRequest, res: Response) => {
      const body = (req.body || {}) as {
        key?: unknown;
        value?: unknown;
        category?: unknown;
        description?: unknown;
        isSensitive?: unknown;
        actorName?: unknown;
      };

      const rawKey = typeof body.key === 'string' ? body.key : '';
      const rawValue = typeof body.value === 'string' ? body.value : '';

      const keyCheck = validateSecretKeyName(rawKey);
      if (!keyCheck.valid) {
        res.status(400).json({ error: keyCheck.error || 'Invalid secret key name.' });
        return;
      }

      const valCheck = validateSecretValue(keyCheck.normalizedKey, rawValue);
      if (!valCheck.valid) {
        res.status(400).json({ error: valCheck.error || 'Invalid secret value.' });
        return;
      }

      const actorUid = req.verifiedUid || '';
      if (!actorUid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const actorName =
        typeof body.actorName === 'string' && body.actorName.trim()
          ? body.actorName.trim().slice(0, 120)
          : req.verifiedEmail || 'Platform Admin';

      try {
        const secret = await upsertRuntimeAdminSecret({
          rawKey: keyCheck.normalizedKey,
          rawValue: valCheck.cleanValue,
          category: normalizeSecretCategory(body.category, keyCheck.normalizedKey),
          description:
            typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '',
          isSensitive: typeof body.isSensitive === 'boolean' ? body.isSensitive : undefined,
          actorUid,
          actorName,
          firestore: getSecretsFirestoreContext(req),
        });

        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          secret,
          secrets: buildAdminSecretSummaries(process.env),
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to save secret to Firestore and apply on server.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/secrets/:key',
    requireVerifiedAdmin,
    async (req: VerifiedRequest, res: Response) => {
      const keyCheck = validateSecretKeyName(String(req.params.key || ''));
      if (!keyCheck.valid) {
        res.status(400).json({ error: keyCheck.error || 'Invalid secret key name.' });
        return;
      }

      try {
        const result = await deleteRuntimeAdminSecret({
          rawKey: keyCheck.normalizedKey,
          firestore: getSecretsFirestoreContext(req),
        });

        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          ...result,
          secrets: buildAdminSecretSummaries(process.env),
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to clear secret override from server and Firestore.',
        });
      }
    }
  );

  app.post(
    '/api/admin/secrets/reset',
    requireVerifiedAdmin,
    async (req: VerifiedRequest, res: Response) => {
      try {
        const result = await clearAllRuntimeAdminSecrets({
          firestore: getSecretsFirestoreContext(req),
        });
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          ...result,
          secrets: buildAdminSecretSummaries(process.env),
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to reset server secrets and Firestore overrides.',
        });
      }
    }
  );

  app.get(
    '/api/auth/linkedin/url',
    requireVerifiedFirebaseUser,
    (req: VerifiedRequest, res: Response) => {
      const config = getLinkedInOAuthConfig();
      const redirectUri = getLinkedInRedirectUri();
      if (!config) {
        res.status(503).json({
          error:
            'LinkedIn OAuth is not configured on the server yet. Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in Settings > Secrets.',
          redirectUri,
        });
        return;
      }

      if (!req.verifiedUid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      pruneExpiredLinkedInStores();
      const state = crypto.randomBytes(24).toString('hex');
      linkedinAuthStates.set(state, {
        uid: req.verifiedUid,
        redirectUri,
        expiresAt: Date.now() + LINKEDIN_STATE_TTL_MS,
      });

      const params = new URLSearchParams({
        response_type: 'code',
        client_id: config.clientId,
        redirect_uri: redirectUri,
        state,
        scope: config.scopes,
      });

      res.json({
        url: `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`,
        redirectUri,
      });
    }
  );

  app.get(
    ['/auth/linkedin/callback', '/auth/linkedin/callback/'],
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      pruneExpiredLinkedInStores();

      const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';
      const oauthErrorDesc =
        typeof req.query.error_description === 'string'
          ? req.query.error_description.trim().slice(0, 220)
          : '';
      if (oauthError) {
        const safeMsg =
          oauthError === 'user_cancelled_login' || oauthError === 'user_cancelled_authorize'
            ? 'LinkedIn sign-in was cancelled.'
            : oauthErrorDesc || 'LinkedIn authorization was declined.';
        res.status(400).send(renderLinkedInOAuthPopupHtml({ ok: false, errorMessage: safeMsg }));
        return;
      }

      const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
      const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
      if (!code || !state) {
        res.status(400).send(
          renderLinkedInOAuthPopupHtml({
            ok: false,
            errorMessage: 'Missing LinkedIn authorization code or security state.',
          })
        );
        return;
      }

      const stateRecord = linkedinAuthStates.get(state);
      linkedinAuthStates.delete(state);

      if (!stateRecord || stateRecord.expiresAt < Date.now()) {
        res.status(400).send(
          renderLinkedInOAuthPopupHtml({
            ok: false,
            errorMessage: 'LinkedIn sign-in session expired. Please try connecting again.',
          })
        );
        return;
      }

      const config = getLinkedInOAuthConfig();
      if (!config) {
        res.status(503).send(
          renderLinkedInOAuthPopupHtml({
            ok: false,
            errorMessage: 'LinkedIn OAuth credentials are not configured on the server.',
          })
        );
        return;
      }

      try {
        const tokenBody = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: stateRecord.redirectUri,
          client_id: config.clientId,
          client_secret: config.clientSecret,
        });

        const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: tokenBody.toString(),
        });

        const tokenPayload = (await tokenRes.json().catch(() => ({}))) as {
          access_token?: string;
          error_description?: string;
          error?: string;
        };

        if (!tokenRes.ok || !tokenPayload.access_token) {
          throw new Error(
            tokenPayload.error_description ||
              tokenPayload.error ||
              'Failed to exchange LinkedIn authorization code.'
          );
        }

        const userInfoRes = await fetch('https://api.linkedin.com/v2/userinfo', {
          method: 'GET',
          signal: AbortSignal.timeout(10000),
          headers: {
            Authorization: `Bearer ${tokenPayload.access_token}`,
          },
        });

        const userInfoPayload = (await userInfoRes.json().catch(() => ({}))) as LinkedInUserInfoResponse & {
          message?: string;
        };

        if (!userInfoRes.ok) {
          throw new Error(
            userInfoPayload.message || 'Unable to fetch LinkedIn profile userinfo.'
          );
        }

        const mapped = mapLinkedInUserInfoToBuilderData(userInfoPayload);
        const importSessionId = crypto.randomBytes(24).toString('hex');
        linkedinImportSessions.set(importSessionId, {
          uid: stateRecord.uid,
          data: mapped,
          expiresAt: Date.now() + LINKEDIN_IMPORT_TTL_MS,
        });

        res.send(renderLinkedInOAuthPopupHtml({ ok: true, importSessionId }));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to complete LinkedIn OAuth import.';
        res.status(502).send(renderLinkedInOAuthPopupHtml({ ok: false, errorMessage: message }));
      }
    }
  );

  app.get(
    '/api/auth/linkedin/import',
    requireVerifiedFirebaseUser,
    (req: VerifiedRequest, res: Response) => {
      pruneExpiredLinkedInStores();
      const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId.trim() : '';
      if (!/^[a-f0-9]{48}$/i.test(sessionId)) {
        res.status(400).json({ error: 'Invalid LinkedIn import session token.' });
        return;
      }

      const entry = linkedinImportSessions.get(sessionId);
      if (!entry || entry.expiresAt < Date.now()) {
        linkedinImportSessions.delete(sessionId);
        res.status(404).json({ error: 'LinkedIn import session expired or already used.' });
        return;
      }

      if (entry.uid !== req.verifiedUid) {
        res.status(403).json({ error: 'LinkedIn import session belongs to a different user.' });
        return;
      }

      linkedinImportSessions.delete(sessionId);
      res.json({
        ok: true,
        profile: entry.data,
      });
    }
  );

  app.get(
    '/api/notifications/status',
    requireVerifiedFirebaseUser,
    (_req: VerifiedRequest, res: Response) => {
      res.json({
        ok: true,
        ...getEmailProviderStatus(),
        timestamp: new Date().toISOString(),
      });
    }
  );

  app.get(
    '/api/notifications/outbox',
    requireVerifiedFirebaseUser,
    async (req: VerifiedRequest, res: Response) => {
      const uid = req.verifiedUid || '';
      const email = (req.verifiedEmail || '').toLowerCase();
      const idToken = req.verifiedIdToken || '';
      let isAdmin = email === ADMIN_BOOTSTRAP_EMAIL;
      if (!isAdmin && uid && idToken) {
        const [role, accountStatus, adminMarker] = await Promise.all([
          fetchFirestoreStringField(`users/${encodeURIComponent(uid)}`, 'primaryRole', idToken),
          fetchFirestoreStringField(`users/${encodeURIComponent(uid)}`, 'accountStatus', idToken),
          fetchFirestoreStringField(`admins/${encodeURIComponent(uid)}`, 'uid', idToken),
        ]);
        isAdmin = accountStatus !== 'SUSPENDED' && (Boolean(adminMarker) || role === 'ADMIN');
      }
      res.json({
        ok: true,
        entries: listOutboxPreviewsForUser(uid, isAdmin),
      });
    }
  );

  app.post(
    '/api/notifications/send',
    requireVerifiedEmployerOrAdmin,
    async (req: VerifiedRequest, res: Response) => {
      const body = req.body as {
        eventType?: unknown;
        locale?: unknown;
        senderName?: unknown;
        companyName?: unknown;
        candidateUid?: unknown;
        candidateName?: unknown;
        candidateSpecialization?: unknown;
        recipientEmail?: unknown;
        jobId?: unknown;
        jobTitle?: unknown;
        invitationMessage?: unknown;
        previousStage?: unknown;
        newStage?: unknown;
        employerNote?: unknown;
      };

      const eventType = body.eventType as EmailNotificationEventType;
      if (eventType !== 'JOB_INVITATION' && eventType !== 'PIPELINE_STAGE_CHANGED') {
        res.status(400).json({ error: 'Invalid notification eventType.' });
        return;
      }

      const validIdRegex = /^[a-zA-Z0-9_-]{1,128}$/;
      const candidateUid = typeof body.candidateUid === 'string' ? body.candidateUid.trim() : '';
      const jobId = typeof body.jobId === 'string' ? body.jobId.trim() : '';
      const candidateName = typeof body.candidateName === 'string' ? body.candidateName.trim() : '';
      const companyName = typeof body.companyName === 'string' ? body.companyName.trim() : '';
      const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';

      if (
        !validIdRegex.test(candidateUid) ||
        !validIdRegex.test(jobId) ||
        candidateName.length < 1 ||
        companyName.length < 2 ||
        jobTitle.length < 2
      ) {
        res.status(400).json({ error: 'Invalid candidate or job notification metadata.' });
        return;
      }

      const VALID_STAGES = new Set<PipelineStageCode>([
        'SUBMITTED',
        'UNDER_REVIEW',
        'SHORTLISTED',
        'INTERVIEW',
        'REJECTED',
        'HIRED',
      ]);
      const newStage =
        typeof body.newStage === 'string' && VALID_STAGES.has(body.newStage as PipelineStageCode)
          ? (body.newStage as PipelineStageCode)
          : undefined;

      if (eventType === 'PIPELINE_STAGE_CHANGED' && !newStage) {
        res.status(400).json({ error: 'A valid pipeline stage is required.' });
        return;
      }

      let recipientEmail =
        typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().slice(0, 200) : '';

      if (recipientEmail && !isValidEmailAddress(recipientEmail)) {
        res.status(400).json({ error: 'Provided candidate email address is invalid.' });
        return;
      }

      // If Admin did not pass recipientEmail directly, resolve from isolated private user doc via Admin token
      if (!recipientEmail && req.verifiedIsAdmin && req.verifiedIdToken) {
        const lookedUp = await fetchFirestoreStringField(
          `users/${encodeURIComponent(candidateUid)}/private/account`,
          'email',
          req.verifiedIdToken
        );
        if (lookedUp && isValidEmailAddress(lookedUp)) {
          recipientEmail = lookedUp.trim();
        }
      }

      const locale: EmailLocale = body.locale === 'ar' ? 'ar' : 'en';
      const senderName =
        typeof body.senderName === 'string' && body.senderName.trim()
          ? body.senderName.trim().slice(0, 120)
          : req.verifiedEmail?.split('@')[0] || 'BuildHire Employer';

      const result = await dispatchAutomatedCandidateEmail({
        eventType,
        locale,
        senderUid: req.verifiedUid || '',
        senderName,
        companyName: companyName.slice(0, 140),
        candidateUid,
        candidateName: candidateName.slice(0, 120),
        candidateSpecialization:
          typeof body.candidateSpecialization === 'string'
            ? body.candidateSpecialization.trim().slice(0, 60)
            : undefined,
        recipientEmail,
        jobId,
        jobTitle: jobTitle.slice(0, 180),
        invitationMessage:
          typeof body.invitationMessage === 'string'
            ? body.invitationMessage.trim().slice(0, 600)
            : undefined,
        previousStage:
          typeof body.previousStage === 'string'
            ? body.previousStage.trim().slice(0, 40)
            : undefined,
        newStage,
        employerNote:
          typeof body.employerNote === 'string'
            ? body.employerNote.trim().slice(0, 500)
            : undefined,
      });

      res.json({
        ok: result.deliveryStatus !== 'FAILED',
        result,
      });
    }
  );

  app.post(
    '/api/notifications/test',
    requireVerifiedEmployerOrAdmin,
    async (req: VerifiedRequest, res: Response) => {
      if (!req.verifiedIsAdmin) {
        res.status(403).json({ error: 'Admin privileges required to send configuration test emails.' });
        return;
      }

      if (!isSecretsStoreHydrated() && req.verifiedIdToken) {
        try {
          await hydrateAdminSecretsFromFirestore(getSecretsFirestoreContext(req));
        } catch {
          // Non-fatal: proceed using current process.env
        }
      }

      const body = req.body as {
        eventType?: unknown;
        locale?: unknown;
        recipientEmail?: unknown;
        senderName?: unknown;
        newStage?: unknown;
      };

      const eventType: EmailNotificationEventType =
        body.eventType === 'PIPELINE_STAGE_CHANGED' ? 'PIPELINE_STAGE_CHANGED' : 'JOB_INVITATION';
      const locale: EmailLocale = body.locale === 'ar' ? 'ar' : 'en';
      const rawRecipient =
        typeof body.recipientEmail === 'string' && body.recipientEmail.trim()
          ? body.recipientEmail.trim().slice(0, 200)
          : (req.verifiedEmail || '').trim();

      if (!rawRecipient || !isValidEmailAddress(rawRecipient)) {
        res.status(400).json({ error: 'Please provide a valid recipient email address for the test.' });
        return;
      }

      const VALID_STAGES = new Set<PipelineStageCode>([
        'SUBMITTED',
        'UNDER_REVIEW',
        'SHORTLISTED',
        'INTERVIEW',
        'REJECTED',
        'HIRED',
      ]);
      const newStage =
        typeof body.newStage === 'string' && VALID_STAGES.has(body.newStage as PipelineStageCode)
          ? (body.newStage as PipelineStageCode)
          : 'SHORTLISTED';

      const senderName =
        typeof body.senderName === 'string' && body.senderName.trim()
          ? body.senderName.trim().slice(0, 120)
          : 'BuildHire Platform Admin';

      const result = await dispatchAutomatedCandidateEmail({
        eventType,
        locale,
        senderUid: req.verifiedUid || 'admin-test',
        senderName,
        companyName: 'BuildHire Construction Group (Test)',
        candidateUid: req.verifiedUid || 'test-candidate',
        candidateName: 'Sample Candidate (Test)',
        candidateSpecialization: 'Senior Civil Site Engineer',
        recipientEmail: rawRecipient,
        jobId: 'test-email-verification',
        jobTitle: 'Senior MEP & Civil Project Engineer — Cairo',
        invitationMessage:
          locale === 'ar'
            ? 'هذه رسالة اختبار آلية للتحقق من إعدادات خادم البريد الإلكتروني في منصة BuildHire.'
            : 'This is an automated test email verifying your BuildHire email transport environment variables.',
        previousStage: 'UNDER_REVIEW',
        newStage,
        employerNote:
          locale === 'ar'
            ? 'تم تشغيل هذا الاختبار من لوحة إعدادات البريد في لوحة المدير.'
            : 'Triggered from the BuildHire Admin Panel Email Setup verification console.',
      });

      res.json({
        ok: result.deliveryStatus !== 'FAILED',
        providerStatus: getEmailProviderStatus(),
        result,
      });
    }
  );

  app.post(
    '/api/alerts/job-match-digest',
    requireVerifiedFirebaseUser,
    async (req: VerifiedRequest, res: Response) => {
      const uid = req.verifiedUid || '';
      const verifiedEmail = (req.verifiedEmail || '').trim();
      if (!uid || !verifiedEmail || !isValidEmailAddress(verifiedEmail)) {
        res.status(400).json({ error: 'A verified account email is required to send job alert digests.' });
        return;
      }

      const body = req.body as {
        candidateName?: unknown;
        alertName?: unknown;
        categoryLabel?: unknown;
        cityLabel?: unknown;
        minSalary?: unknown;
        locale?: unknown;
        jobs?: unknown;
      };

      const alertName = typeof body.alertName === 'string' ? body.alertName.trim().slice(0, 100) : '';
      if (alertName.length < 2) {
        res.status(400).json({ error: 'Alert name is required.' });
        return;
      }

      if (!Array.isArray(body.jobs) || body.jobs.length === 0) {
        res.status(400).json({ error: 'At least one matching job is required to send a digest.' });
        return;
      }

      const sanitizedJobs: JobAlertDigestItem[] = body.jobs
        .slice(0, 10)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          id: typeof item.id === 'string' ? item.id.trim().slice(0, 128) : 'job',
          title: typeof item.title === 'string' ? item.title.trim().slice(0, 180) : 'Construction Role',
          companyName:
            typeof item.companyName === 'string'
              ? item.companyName.trim().slice(0, 140)
              : 'BuildHire Partner',
          siteLocation:
            typeof item.siteLocation === 'string' ? item.siteLocation.trim().slice(0, 120) : 'Egypt',
          salaryMin: Math.max(0, Math.round(Number(item.salaryMin) || 0)),
          salaryMax: Math.max(0, Math.round(Number(item.salaryMax) || 0)),
          salaryCurrency:
            typeof item.salaryCurrency === 'string'
              ? item.salaryCurrency.trim().slice(0, 10) || 'L.E.'
              : 'L.E.',
          noticePeriod:
            typeof item.noticePeriod === 'string' ? item.noticePeriod.trim().slice(0, 80) : undefined,
        }));

      if (sanitizedJobs.length === 0) {
        res.status(400).json({ error: 'No valid job entries provided for alert digest.' });
        return;
      }

      const locale: EmailLocale = body.locale === 'ar' ? 'ar' : 'en';
      const candidateName =
        typeof body.candidateName === 'string' && body.candidateName.trim()
          ? body.candidateName.trim().slice(0, 120)
          : verifiedEmail.split('@')[0] || 'Candidate';

      const result = await dispatchJobAlertDigestEmail(
        {
          userUid: uid,
          candidateName,
          recipientEmail: verifiedEmail,
          alertName,
          categoryLabel:
            typeof body.categoryLabel === 'string'
              ? body.categoryLabel.trim().slice(0, 120)
              : undefined,
          cityLabel:
            typeof body.cityLabel === 'string' ? body.cityLabel.trim().slice(0, 120) : undefined,
          minSalary: Math.max(0, Math.round(Number(body.minSalary) || 0)),
          locale,
          jobs: sanitizedJobs,
        },
        { baseUrl: getAppBaseUrl() }
      );

      res.json({
        ok: result.deliveryStatus !== 'FAILED',
        providerStatus: getEmailProviderStatus(),
        result,
      });
    }
  );

  app.post(
    '/api/resumes/parse',
    requireVerifiedFirebaseUser,
    async (req: VerifiedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI CV parsing.',
        });
        return;
      }

      const body = req.body as {
        fileName?: unknown;
        mimeType?: unknown;
        fileBase64?: unknown;
        model?: unknown;
        temperature?: unknown;
      };
      const selectedModel = resolveGeminiModel(body.model);
      const selectedTemperature = resolveTemperature(body.temperature);

      if (
        typeof body.fileName !== 'string' ||
        typeof body.fileBase64 !== 'string' ||
        body.fileName.trim().length < 2 ||
        body.fileName.length > 180
      ) {
        res.status(400).json({ error: 'Invalid file metadata payload.' });
        return;
      }

      const fileName = body.fileName.trim();
      const rawExt = getResumeFileExtension(fileName);
      if (!['.pdf', '.docx', '.txt'].includes(rawExt)) {
        res.status(400).json({
          error: 'Unsupported file format. Upload a .pdf, .docx, or .txt resume.',
        });
        return;
      }

      const rawBase64 = body.fileBase64.replace(/^data:[^;]+;base64,/, '');
      if (rawBase64.length > 7_500_000) {
        res.status(413).json({ error: 'File exceeds the 5 MB upload limit.' });
        return;
      }

      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_RESUME_BYTES) {
        res.status(400).json({ error: 'Resume file must be between 1 byte and 5 MB.' });
        return;
      }

      const scanResult = validateResumeBinaryBuffer(fileName, buffer);
      if (!scanResult.valid) {
        res.status(400).json({
          error: scanResult.reason || 'Invalid file signature detected during security scan.',
        });
        return;
      }
      const ext = scanResult.ext;

      // Signature / safety scan passed before forwarding to Gemini
      let contentParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      >;
      let extractedPreview = '';

      if (ext === '.pdf') {
        contentParts = [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: buffer.toString('base64'),
            },
          },
          {
            text: 'Extract this candidate CV into the structured JSON schema for BuildHire construction and site-office recruitment.',
          },
        ];
        extractedPreview = `PDF document (${Math.round(buffer.length / 1024)} KB) scanned and parsed by Gemini.`;
      } else if (ext === '.docx') {
        try {
          const result = await mammoth.extractRawText({ buffer });
          const text = result.value.trim().slice(0, 24000);
          if (text.length < 20) {
            res.status(400).json({
              error: 'The uploaded DOCX file contains no readable resume text.',
            });
            return;
          }
          extractedPreview = text.slice(0, 600);
          contentParts = [
            {
              text: `Extract the following resume text into the structured JSON schema:\n\n${text}`,
            },
          ];
        } catch {
          res.status(400).json({ error: 'Failed to read DOCX document structure.' });
          return;
        }
      } else {
        const text = buffer.toString('utf-8').trim().slice(0, 24000);
        if (text.length < 20) {
          res.status(400).json({ error: 'The uploaded text file is too short to parse.' });
          return;
        }
        extractedPreview = text.slice(0, 600);
        contentParts = [
          {
            text: `Extract the following resume text into the structured JSON schema:\n\n${text}`,
          },
        ];
      }

      try {
        const response = await ai.models.generateContent({
          model: selectedModel,
          contents: { parts: contentParts },
          config: {
            ...(selectedTemperature !== undefined ? { temperature: selectedTemperature } : {}),
            systemInstruction:
              'You are a construction & corporate site-office recruitment parser for BuildHire. Extract candidate contact info, years of experience, specialization track (pick the best fit from FIELD_TRADES, SITE_ENGINEERING, BIM_PLANNING, SAFETY_HSE, ADMIN_ASSISTANT, HUMAN_RESOURCES, ACCOUNTING_FINANCE, PROCUREMENT, OFFICE_SUPPORT), skills, certifications (OSHA, NEBOSH, CSCS, PMP, NCCCO, CIPS, CMA, SHRM, etc.), work history, and education strictly from the provided resume.',
            responseMimeType: 'application/json',
            responseSchema: PARSED_RESUME_RESPONSE_SCHEMA,
          },
        });

        const parsedText = (response.text ?? '{}').trim();
        const parsedProfile = JSON.parse(parsedText) as Record<string, unknown>;

        res.json({
          parsedProfile,
          extractedPreview,
          virusScan: {
            status: 'CLEAN',
            scannedBytes: buffer.length,
          },
          model: selectedModel,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gemini CV parsing failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/resumes/extract-excel',
    requireVerifiedEmployerOrAdmin,
    async (req: VerifiedRequest, res: Response) => {
      const body = req.body as {
        fileName?: unknown;
        mimeType?: unknown;
        fileBase64?: unknown;
        provider?: unknown;
      };

      const requestedProvider: ExcelExtractionProviderPreference =
        body.provider === 'claude' || body.provider === 'gemini' ? body.provider : 'auto';

      const anthropicKey = getAnthropicApiKey();
      const geminiAi = getGeminiClient();

      if (requestedProvider === 'claude' && !anthropicKey) {
        res.status(503).json({
          error:
            'ANTHROPIC_API_KEY is not configured on the server. Add it in Settings > Secrets to run extraction with Claude AI, or select Auto / Gemini AI.',
        });
        return;
      }
      if (requestedProvider === 'gemini' && !geminiAi) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable resume extraction.',
        });
        return;
      }
      if (!anthropicKey && !geminiAi) {
        res.status(503).json({
          error:
            'No AI extraction key is configured on the server. Add ANTHROPIC_API_KEY (Claude) or GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (
        typeof body.fileName !== 'string' ||
        typeof body.fileBase64 !== 'string' ||
        body.fileName.trim().length < 2 ||
        body.fileName.length > 180
      ) {
        res.status(400).json({ error: 'Invalid file metadata payload.' });
        return;
      }

      const fileName = body.fileName.trim();
      const rawExt = getResumeFileExtension(fileName);
      if (!['.pdf', '.docx', '.txt'].includes(rawExt)) {
        res.status(400).json({
          error: 'Unsupported file format. Upload a .pdf, .docx, or .txt resume.',
        });
        return;
      }

      const rawBase64 = body.fileBase64.replace(/^data:[^;]+;base64,/, '');
      if (rawBase64.length > 7_500_000) {
        res.status(413).json({ error: 'File exceeds the 5 MB upload limit.' });
        return;
      }

      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_RESUME_BYTES) {
        res.status(400).json({ error: 'Resume file must be between 1 byte and 5 MB.' });
        return;
      }

      const scanResult = validateResumeBinaryBuffer(fileName, buffer);
      if (!scanResult.valid) {
        res.status(400).json({
          error: scanResult.reason || 'Invalid file signature detected during security scan.',
        });
        return;
      }
      const ext = scanResult.ext;

      let extractedText = '';
      if (ext === '.docx') {
        try {
          const result = await mammoth.extractRawText({ buffer });
          extractedText = result.value.trim().slice(0, 24000);
          if (extractedText.length < 20) {
            res.status(400).json({
              error: 'The uploaded DOCX file contains no readable resume text.',
            });
            return;
          }
        } catch {
          res.status(400).json({ error: 'Failed to read DOCX document structure.' });
          return;
        }
      } else if (ext === '.txt') {
        extractedText = buffer.toString('utf-8').trim().slice(0, 24000);
        if (extractedText.length < 20) {
          res.status(400).json({ error: 'The uploaded text file is too short to parse.' });
          return;
        }
      }

      const activeProvider: ExcelExtractionProvider =
        requestedProvider === 'claude' || (requestedProvider === 'auto' && Boolean(anthropicKey))
          ? 'claude'
          : 'gemini';

      try {
        if (activeProvider === 'claude' && anthropicKey) {
          const model = getAnthropicModel();
          try {
            const extracted = await extractResumeExcelViaClaude({
              apiKey: anthropicKey,
              model,
              ext,
              buffer,
              extractedText,
            });
            res.json({
              extracted,
              sourceFileName: fileName,
              provider: 'claude' as const,
              model,
              virusScan: {
                status: 'CLEAN' as const,
                scannedBytes: buffer.length,
              },
            });
            return;
          } catch (claudeErr) {
            if (requestedProvider === 'claude' || !geminiAi) {
              throw claudeErr;
            }
          }
        }

        if (!geminiAi) {
          res.status(503).json({
            error: 'AI provider unavailable. Please check Settings > Secrets.',
          });
          return;
        }

        const geminiModel = 'gemini-4-hydrogen';
        const contentParts =
          ext === '.pdf'
            ? [
                {
                  inlineData: {
                    mimeType: 'application/pdf',
                    data: buffer.toString('base64'),
                  },
                },
                {
                  text: 'Extract all candidate fields from this resume PDF into the structured Excel JSON schema.',
                },
              ]
            : [
                {
                  text: `Extract all candidate fields from this resume into the structured Excel JSON schema:\n\n${extractedText}`,
                },
              ];

        const response = await geminiAi.models.generateContent({
          model: geminiModel,
          contents: { parts: contentParts },
          config: {
            temperature: 0,
            systemInstruction: EXCEL_EXTRACTION_SYSTEM_PROMPT,
            responseMimeType: 'application/json',
            responseSchema: EXCEL_EXTRACTION_RESPONSE_SCHEMA,
          },
        });

        const parsedText = (response.text ?? '{}').trim();
        const extracted = parseJsonFromModelText(parsedText) as ExtractedResumeExcelRaw;

        res.json({
          extracted,
          sourceFileName: fileName,
          provider: 'gemini' as const,
          model: geminiModel,
          virusScan: {
            status: 'CLEAN' as const,
            scannedBytes: buffer.length,
          },
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Resume Excel extraction failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/resume-bank/extract',
    requireVerifiedEmployerOrAdmin,
    async (req: VerifiedRequest, res: Response) => {
      const body = req.body as {
        sourceType?: unknown;
        fileName?: unknown;
        fileBase64?: unknown;
        resumeText?: unknown;
        fallbackResumeText?: unknown;
        provider?: unknown;
      };

      const requestedProvider: ExcelExtractionProviderPreference =
        body.provider === 'claude' || body.provider === 'gemini' ? body.provider : 'auto';

      const anthropicKey = getAnthropicApiKey();
      const geminiAi = getGeminiClient();

      if (requestedProvider === 'claude' && !anthropicKey) {
        res.status(503).json({
          error:
            'ANTHROPIC_API_KEY is not configured on the server. Add it in Settings > Secrets to extract with Claude Sonnet 5.5, or leave Auto mode enabled.',
        });
        return;
      }
      if (requestedProvider === 'gemini' && !geminiAi) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable resume extraction.',
        });
        return;
      }
      if (!anthropicKey && !geminiAi) {
        res.status(503).json({
          error:
            'No AI extraction key is configured on the server. Add ANTHROPIC_API_KEY or GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const fileName =
        typeof body.fileName === 'string' && body.fileName.trim().length >= 2
          ? body.fileName.trim().slice(0, 180)
          : 'candidate-resume.txt';

      const fallbackResumeText =
        typeof body.fallbackResumeText === 'string'
          ? body.fallbackResumeText.trim().slice(0, 24000)
          : '';

      let ext = '.txt';
      let buffer: Buffer | undefined;
      let extractedText = '';
      let scannedBytes = 0;

      if (body.sourceType === 'STRUCTURED') {
        if (typeof body.resumeText !== 'string' || body.resumeText.trim().length < 20) {
          res.status(400).json({ error: 'Structured resume content is too short to extract.' });
          return;
        }
        extractedText = body.resumeText.trim().slice(0, 24000);
        scannedBytes = Buffer.byteLength(extractedText, 'utf-8');
      } else {
        if (typeof body.fileBase64 !== 'string' || !body.fileBase64.trim()) {
          res.status(400).json({ error: 'Invalid binary resume payload.' });
          return;
        }

        const rawExt = getResumeFileExtension(fileName);
        if (!['.pdf', '.docx', '.txt'].includes(rawExt)) {
          res.status(400).json({
            error: 'Unsupported file format. Upload or select a .pdf, .docx, or .txt resume.',
          });
          return;
        }

        const rawBase64 = body.fileBase64.replace(/^data:[^;]+;base64,/, '');
        if (rawBase64.length > 7_500_000) {
          res.status(413).json({ error: 'File exceeds the 5 MB upload limit.' });
          return;
        }

        buffer = Buffer.from(rawBase64, 'base64');
        if (buffer.length === 0 || buffer.length > MAX_RESUME_BYTES) {
          res.status(400).json({ error: 'Resume file must be between 1 byte and 5 MB.' });
          return;
        }

        const scanResult = validateResumeBinaryBuffer(fileName, buffer);
        if (!scanResult.valid) {
          res.status(400).json({
            error: scanResult.reason || 'Invalid file signature detected during security scan.',
          });
          return;
        }

        ext = scanResult.ext;
        scannedBytes = buffer.length;

        if (ext === '.docx') {
          try {
            const result = await mammoth.extractRawText({ buffer });
            extractedText = result.value.trim().slice(0, 24000);
            if (extractedText.length < 20) {
              res.status(400).json({
                error: 'The selected DOCX resume contains no readable text.',
              });
              return;
            }
          } catch {
            res.status(400).json({ error: 'Failed to read DOCX document structure.' });
            return;
          }
        } else if (ext === '.txt') {
          extractedText = buffer.toString('utf-8').trim().slice(0, 24000);
          if (extractedText.length < 20) {
            res.status(400).json({ error: 'The selected text resume is too short to parse.' });
            return;
          }
        } else if (ext === '.pdf' && fallbackResumeText) {
          extractedText = fallbackResumeText;
        }
      }

      const activeProvider: ExcelExtractionProvider =
        requestedProvider === 'claude' || (requestedProvider === 'auto' && Boolean(anthropicKey))
          ? 'claude'
          : 'gemini';

      try {
        if (activeProvider === 'claude' && anthropicKey) {
          try {
            const claudeRes = await extractResumeBankViaClaudeSonnet55({
              apiKey: anthropicKey,
              ext,
              buffer,
              extractedText: extractedText || fallbackResumeText,
            });
            res.json({
              extracted: claudeRes.extracted,
              sourceFileName: fileName,
              provider: 'claude' as const,
              model: claudeRes.usedModel,
              effort: claudeRes.usedEffort,
              virusScan: {
                status: 'CLEAN' as const,
                scannedBytes,
              },
            });
            return;
          } catch (claudeErr) {
            if (requestedProvider === 'claude' || !geminiAi) {
              throw claudeErr;
            }
            // Auto mode: seamlessly fall back to Gemini when Claude API fails, rejects model, or times out
          }
        }

        if (!geminiAi) {
          res.status(503).json({
            error: 'AI extraction provider unavailable. Check Settings > Secrets.',
          });
          return;
        }

        const geminiModel = RESUME_BANK_GEMINI_FALLBACK_MODEL;
        const textBody = (extractedText || fallbackResumeText).trim();
        const runGeminiExtraction = async (useTextOnly: boolean): Promise<ResumeBankExtractionRaw> => {
          const contentParts =
            !useTextOnly && ext === '.pdf' && buffer
              ? [
                  {
                    inlineData: {
                      mimeType: 'application/pdf',
                      data: buffer.toString('base64'),
                    },
                  },
                  {
                    text: 'Extract every candidate field and categorized skills into the Resume Bank JSON schema.',
                  },
                ]
              : [
                  {
                    text: `Extract every candidate field and categorized skills into the Resume Bank JSON schema:\n\n${textBody}`,
                  },
                ];

          const response = await geminiAi.models.generateContent({
            model: geminiModel,
            contents: { parts: contentParts },
            config: {
              temperature: 0,
              systemInstruction: RESUME_BANK_SYSTEM_PROMPT,
              responseMimeType: 'application/json',
              responseSchema: RESUME_BANK_GEMINI_SCHEMA,
            },
          });

          const parsedText = (response.text ?? '{}').trim();
          return parseJsonFromModelText(parsedText) as ResumeBankExtractionRaw;
        };

        let extracted: ResumeBankExtractionRaw;
        try {
          extracted = await runGeminiExtraction(false);
          if (
            ext === '.pdf' &&
            !hasExtractedResumeBankContent(extracted) &&
            textBody.length >= 20
          ) {
            extracted = await runGeminiExtraction(true);
          }
        } catch (binaryGeminiErr) {
          if (ext === '.pdf' && textBody.length >= 20) {
            extracted = await runGeminiExtraction(true);
          } else {
            throw binaryGeminiErr;
          }
        }

        if (!hasExtractedResumeBankContent(extracted)) {
          res.status(422).json({
            error:
              'No readable candidate fields could be extracted from this resume file. Ensure the PDF/DOCX/TXT contains selectable text or clear scanned pages.',
          });
          return;
        }

        res.json({
          extracted,
          sourceFileName: fileName,
          provider: 'gemini' as const,
          model: geminiModel,
          effort: 'standard',
          virusScan: {
            status: 'CLEAN' as const,
            scannedBytes,
          },
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Resume Bank AI extraction failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/resumes/from-linkedin',
    requireVerifiedFirebaseUser,
    async (req: VerifiedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to build a resume from LinkedIn.',
        });
        return;
      }

      const body = req.body as {
        linkedInUrl?: unknown;
        profileText?: unknown;
        targetRole?: unknown;
        model?: unknown;
      };

      const rawUrl = typeof body.linkedInUrl === 'string' ? body.linkedInUrl.trim() : '';
      const rawText =
        typeof body.profileText === 'string' ? body.profileText.trim().slice(0, 24000) : '';
      const targetRole =
        typeof body.targetRole === 'string' ? body.targetRole.trim().slice(0, 140) : '';
      const selectedModel = resolveGeminiModel(body.model);

      let normalizedUrl = '';
      let linkedInHandle = '';
      if (rawUrl) {
        const urlCheck = parseLinkedInProfileUrl(rawUrl);
        if (!urlCheck.valid || !urlCheck.normalizedUrl) {
          res.status(400).json({ error: urlCheck.error || 'Invalid LinkedIn profile URL.' });
          return;
        }
        normalizedUrl = urlCheck.normalizedUrl;
        linkedInHandle = urlCheck.handle || '';
      }

      if (!normalizedUrl && rawText.length < 30) {
        res.status(400).json({
          error:
            'Provide a LinkedIn profile URL or paste at least 30 characters of your LinkedIn profile sections.',
        });
        return;
      }

      let publicMetadataBlock = '';
      let usedSource: 'LINKEDIN_TEXT' | 'LINKEDIN_PUBLIC_URL' | 'COMBINED' = 'LINKEDIN_TEXT';

      if (normalizedUrl && rawText.length < 40) {
        try {
          const fetchRes = await fetch(normalizedUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: AbortSignal.timeout(5000),
            headers: {
              Accept: 'text/html,application/xhtml+xml',
              'Accept-Language': 'en-US,en;q=0.9',
              'User-Agent':
                'Mozilla/5.0 (compatible; BuildHireResumeBuilder/1.0; +https://buildhire.local)',
            },
          });

          const contentType = fetchRes.headers.get('content-type') || '';
          if (fetchRes.ok && contentType.toLowerCase().includes('text/html')) {
            const rawHtml = (await fetchRes.text()).slice(0, 300_000);
            const meta = extractPublicLinkedInMetadata(rawHtml);
            const isAuthWall =
              /authwall|sign in|join linkedin/i.test(meta.title) &&
              meta.description.length < 40 &&
              meta.structuredText.length < 60;

            if (!isAuthWall && (meta.description.length >= 40 || meta.structuredText.length >= 60)) {
              publicMetadataBlock = [
                meta.title ? `Public Title: ${meta.title}` : '',
                meta.description ? `Public Summary: ${meta.description}` : '',
                meta.structuredText ? `Structured Data: ${meta.structuredText}` : '',
              ]
                .filter(Boolean)
                .join('\n');
              usedSource = rawText ? 'COMBINED' : 'LINKEDIN_PUBLIC_URL';
            }
          }
        } catch {
          // Network or timeout reaching LinkedIn public endpoint; handled cleanly below if no text supplied
        }

        if (!publicMetadataBlock && rawText.length < 30) {
          res.status(422).json({
            error:
              'LinkedIn restricts automated access to profile pages without login. Copy and paste your LinkedIn About, Experience, Education, and Skills below—or export via LinkedIn "More > Save to PDF" and upload it in the File tab.',
          });
          return;
        }
      } else if (normalizedUrl && rawText.length >= 30) {
        usedSource = 'COMBINED';
      }

      const promptSegments = [
        'Transform the following LinkedIn profile information into a structured, ATS-ready BuildHire candidate resume JSON.',
        normalizedUrl ? `LinkedIn Profile URL: ${normalizedUrl}` : '',
        linkedInHandle ? `LinkedIn Handle: ${linkedInHandle}` : '',
        targetRole
          ? `Target Construction/Site-Office Role: ${targetRole} (tailor the professional summary and headline phrasing while keeping all facts strictly faithful to the source).`
          : '',
        publicMetadataBlock ? `Public Profile Metadata:\n${publicMetadataBlock}` : '',
        rawText ? `Pasted LinkedIn Profile Content:\n${rawText}` : '',
      ].filter(Boolean);

      try {
        const response = await ai.models.generateContent({
          model: selectedModel,
          contents: promptSegments.join('\n\n'),
          config: {
            systemInstruction:
              'You are an executive ATS resume writer and recruitment parser for BuildHire (construction, civil engineering, BIM/MEP, HSE safety, and site-office corporate roles). Convert raw LinkedIn profile sections into clean, ATS-optimized resume fields strictly grounded in the provided LinkedIn details—never invent fake employers, degrees, dates, or certifications. Pick the closest specialization from the enum and compute realistic total yearsExperience from the listed roles.',
            responseMimeType: 'application/json',
            responseSchema: PARSED_RESUME_RESPONSE_SCHEMA,
          },
        });

        const parsedText = (response.text ?? '{}').trim();
        const parsedProfile = JSON.parse(parsedText) as Record<string, unknown>;
        const previewSource = rawText || publicMetadataBlock || normalizedUrl;

        res.json({
          parsedProfile,
          extractedPreview: previewSource.slice(0, 600),
          source: usedSource,
          normalizedUrl: normalizedUrl || undefined,
          handle: linkedInHandle || undefined,
          scannedBytes: Buffer.byteLength(previewSource, 'utf8'),
          model: selectedModel,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gemini LinkedIn profile conversion failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/resumes/ats-analyze',
    requireVerifiedFirebaseUser,
    async (req: VerifiedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable ATS scoring.',
        });
        return;
      }

      const body = req.body as {
        resumeText?: unknown;
        targetJobTitle?: unknown;
        targetRequirements?: unknown;
      };

      if (
        typeof body.resumeText !== 'string' ||
        typeof body.targetJobTitle !== 'string' ||
        body.resumeText.trim().length < 20 ||
        body.targetJobTitle.trim().length < 2
      ) {
        res.status(400).json({ error: 'Resume content and target job title are required.' });
        return;
      }

      const resumeText = body.resumeText.trim().slice(0, 12000);
      const targetJobTitle = body.targetJobTitle.trim().slice(0, 180);
      const targetRequirements =
        typeof body.targetRequirements === 'string'
          ? body.targetRequirements.trim().slice(0, 2000)
          : '';

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Evaluate ATS readiness (0-100) of this candidate resume for the construction/site-office role "${targetJobTitle}".\nTarget Requirements: ${targetRequirements || 'Standard industry skills, measurable outcomes, and relevant certifications.'}\n\nResume:\n${resumeText}`,
          config: {
            systemInstruction:
              'You are a construction ATS auditor. Score keyword alignment, measurable project outcomes, required licenses/certifications, and ATS structural formatting.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                atsScore: { type: Type.NUMBER },
                matchedKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                missingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                formattingChecks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      check: { type: Type.STRING },
                      passed: { type: Type.BOOLEAN },
                      advice: { type: Type.STRING },
                    },
                  },
                },
                improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
        });

        const result = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        res.json({ result, model: 'gemini-4-hydrogen' });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gemini ATS analysis failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/resumes/screen-candidate',
    requireVerifiedFirebaseUser,
    async (req: VerifiedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI CV screening.',
        });
        return;
      }

      const body = req.body as {
        jobTitle?: unknown;
        jobRequirements?: unknown;
        candidateName?: unknown;
        candidateProfileText?: unknown;
      };

      if (
        typeof body.jobTitle !== 'string' ||
        typeof body.candidateProfileText !== 'string' ||
        body.jobTitle.trim().length < 2 ||
        body.candidateProfileText.trim().length < 10
      ) {
        res.status(400).json({ error: 'Job title and candidate profile text are required.' });
        return;
      }

      const jobTitle = body.jobTitle.trim().slice(0, 180);
      const jobRequirements =
        typeof body.jobRequirements === 'string' ? body.jobRequirements.trim().slice(0, 2000) : '';
      const candidateName =
        typeof body.candidateName === 'string' ? body.candidateName.trim().slice(0, 120) : 'Candidate';
      const candidateProfileText = body.candidateProfileText.trim().slice(0, 8000);

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Screen candidate "${candidateName}" against job "${jobTitle}".\nJob Requirements: ${jobRequirements}\nCandidate Summary & Credentials:\n${candidateProfileText}`,
          config: {
            systemInstruction:
              'You are a senior construction & site-office technical recruiter. Compute objective matchScore (0-100), matchedSkills, missingCertsOrSkills, recommendation enum, and concise 2-sentence rationale.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matchScore: { type: Type.NUMBER },
                matchedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                missingCertsOrSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendation: {
                  type: Type.STRING,
                  enum: ['STRONG_FIT', 'GOOD_FIT', 'PARTIAL_FIT', 'LOW_FIT'],
                },
                rationale: { type: Type.STRING },
              },
            },
          },
        });

        const result = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        res.json({ result, model: 'gemini-4-hydrogen' });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gemini CV screening failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/resumes/prefill-intake',
    requireVerifiedEmployerOrAdmin,
    async (req: VerifiedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server for CV auto-fill.',
        });
        return;
      }

      const body = req.body as {
        fileName?: unknown;
        mimeType?: unknown;
        fileBase64?: unknown;
        fallbackResumeText?: unknown;
      };

      if (
        typeof body.fileName !== 'string' ||
        typeof body.fileBase64 !== 'string' ||
        body.fileName.trim().length < 2 ||
        body.fileName.length > 180
      ) {
        res.status(400).json({ error: 'Invalid file metadata payload.' });
        return;
      }

      const fileName = body.fileName.trim();
      const rawExt = getResumeFileExtension(fileName);
      if (!['.pdf', '.docx', '.txt'].includes(rawExt)) {
        res.status(400).json({
          error: 'Unsupported file format. Upload a .pdf, .docx, or .txt resume.',
        });
        return;
      }

      const rawBase64 = body.fileBase64.replace(/^data:[^;]+;base64,/, '');
      if (rawBase64.length > 7_500_000) {
        res.status(413).json({ error: 'File exceeds the 5 MB upload limit.' });
        return;
      }

      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_RESUME_BYTES) {
        res.status(400).json({ error: 'Resume file must be between 1 byte and 5 MB.' });
        return;
      }

      const scanResult = validateResumeBinaryBuffer(fileName, buffer);
      if (!scanResult.valid) {
        res.status(400).json({
          error: scanResult.reason || 'Invalid file signature detected during security scan.',
        });
        return;
      }

      const clientFallbackText =
        typeof body.fallbackResumeText === 'string'
          ? body.fallbackResumeText.trim().slice(0, 24000)
          : '';

      let rawTextForLangHint = clientFallbackText;
      let pdfBaseContentParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];
      let textOnlyContentParts: Array<{ text: string }> = [];

      if (scanResult.ext === '.pdf') {
        const preScanLang = clientFallbackText ? detectCvTextLanguage(clientFallbackText) : 'UNKNOWN';
        const basePrompt =
          clientFallbackText.length >= 20
            ? `Check whether this CV PDF is in English or Arabic (text-layer hint: ${preScanLang}). If it is in Arabic or bilingual, translate and transliterate all extracted candidate intake fields into clean English for the BuildHire employer upload form. Use both the attached PDF document and its extracted text layer below:\n\n${clientFallbackText}`
            : 'Read every visible page, header, table, and column of this CV PDF (perform visual OCR if scanned or outlined). Check whether this CV PDF is in English or Arabic. If it is in Arabic or bilingual, translate and transliterate all extracted candidate intake fields into clean English for the BuildHire employer upload form.';

        pdfBaseContentParts = [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: buffer.toString('base64'),
            },
          },
          {
            text: basePrompt,
          },
        ];

        if (clientFallbackText.length >= 20) {
          textOnlyContentParts = [
            {
              text: `Detected file language hint: ${preScanLang}. If Arabic or Mixed, translate and transliterate all extracted fields into clean English. Extract candidate intake fields for the BuildHire employer upload form from this CV text:\n\n${clientFallbackText}`,
            },
          ];
        }
      } else if (scanResult.ext === '.docx') {
        let text = '';
        try {
          const result = await mammoth.extractRawText({ buffer });
          text = result.value.trim().slice(0, 20000);
        } catch {
          text = '';
        }
        if (text.length < 20 && clientFallbackText.length >= 20) {
          text = clientFallbackText.slice(0, 20000);
        }
        if (text.length < 20) {
          res.status(400).json({ error: 'The uploaded DOCX file contains no readable text.' });
          return;
        }
        rawTextForLangHint = text;
        const preScanLang = detectCvTextLanguage(text);
        textOnlyContentParts = [
          {
            text: `Detected file language hint: ${preScanLang}. If Arabic or Mixed, translate and transliterate all extracted fields into clean English. Extract candidate intake fields for the BuildHire employer upload form from this CV text:\n\n${text}`,
          },
        ];
      } else {
        const text = (buffer.toString('utf-8').trim() || clientFallbackText).slice(0, 20000);
        if (text.length < 20) {
          res.status(400).json({ error: 'The uploaded text file is too short to parse.' });
          return;
        }
        rawTextForLangHint = text;
        const preScanLang = detectCvTextLanguage(text);
        textOnlyContentParts = [
          {
            text: `Detected file language hint: ${preScanLang}. If Arabic or Mixed, translate and transliterate all extracted fields into clean English. Extract candidate intake fields for the BuildHire employer upload form from this CV text:\n\n${text}`,
          },
        ];
      }

      try {
        let rawResponse: Record<string, unknown> = {};
        let sanitized = sanitizeExtractedPrefillPayload(rawResponse);
        let usedModel = 'gemini-4-hydrogen';

        if (scanResult.ext === '.pdf') {
          try {
            rawResponse = await geminiAiPrefillIntake(ai, pdfBaseContentParts);
            sanitized = sanitizeExtractedPrefillPayload(rawResponse);
          } catch (firstErr) {
            if (textOnlyContentParts.length === 0) {
              // Retry once with schema-relaxed OCR JSON before throwing
              rawResponse = await geminiAiPrefillIntake(
                ai,
                [
                  pdfBaseContentParts[0],
                  {
                    text: 'Return a single JSON object with keys: detectedLanguage, candidateName, jobTitle, dateOfBirth, area, city, educationMajor, englishLevel, softwareSkills (array), experiences (array of {job, company, start, end}), notes. Perform OCR on all pages of this CV and output all values in English.',
                  },
                ],
                { omitResponseSchema: true }
              );
              sanitized = sanitizeExtractedPrefillPayload(rawResponse);
              if (!hasPrefillIntakeContent(sanitized)) {
                throw firstErr;
              }
            }
          }

          // Stage 2: If PDF binary+schema returned empty or threw, run text-only rescue
          if (!hasPrefillIntakeContent(sanitized) && textOnlyContentParts.length > 0) {
            rawResponse = await geminiAiPrefillIntake(ai, textOnlyContentParts);
            sanitized = sanitizeExtractedPrefillPayload(rawResponse);
          }

          // Stage 3: Schema-relaxed visual OCR rescue on PDF binary
          if (!hasPrefillIntakeContent(sanitized)) {
            rawResponse = await geminiAiPrefillIntake(
              ai,
              [
                pdfBaseContentParts[0],
                {
                  text: 'Perform visual OCR across every page of this CV PDF (including graphics, headers, tables, and sidebars). Return a JSON object with keys: detectedLanguage ("ENGLISH"|"ARABIC"|"MIXED"), candidateName, jobTitle, dateOfBirth, area, city ("Cairo"|"Giza"|"Out of Cairo"|""), educationMajor, englishLevel ("Basic"|"Good"|"Very Good"|"Fluent"|"Native"|""), softwareSkills (array), experiences (array of {job, company, start, end}), notes. Translate Arabic to English.',
                },
              ],
              { omitResponseSchema: true }
            );
            sanitized = sanitizeExtractedPrefillPayload(rawResponse);
          }

          // Stage 4: Optional Anthropic Claude PDF fallback if configured and Gemini returned empty
          const anthropicKey = getAnthropicApiKey();
          if (!hasPrefillIntakeContent(sanitized) && anthropicKey) {
            try {
              const claudeModel = getAnthropicModel();
              const claudeBody = {
                model: claudeModel,
                max_tokens: 2048,
                temperature: 0,
                system: PREFILL_INTAKE_SYSTEM_PROMPT,
                messages: [
                  {
                    role: 'user',
                    content: [
                      {
                        type: 'document',
                        source: {
                          type: 'base64',
                          media_type: 'application/pdf',
                          data: buffer.toString('base64'),
                        },
                      },
                      {
                        type: 'text',
                        text: 'Return ONLY a JSON object with detectedLanguage, candidateName, jobTitle, dateOfBirth, area, city, educationMajor, englishLevel, softwareSkills, experiences, and notes.',
                      },
                    ],
                  },
                ],
              };
              const claudeJson = await callAnthropicMessages({
                apiKey: anthropicKey,
                body: claudeBody,
                timeoutMs: 12000,
              });
              const claudeSanitized = sanitizeExtractedPrefillPayload(claudeJson);
              if (hasPrefillIntakeContent(claudeSanitized)) {
                sanitized = claudeSanitized;
                usedModel = claudeModel;
              }
            } catch {
              // Keep existing error handling below if Claude fallback fails
            }
          }
        } else {
          rawResponse = await geminiAiPrefillIntake(ai, textOnlyContentParts);
          sanitized = sanitizeExtractedPrefillPayload(rawResponse);
          if (!hasPrefillIntakeContent(sanitized)) {
            rawResponse = await geminiAiPrefillIntake(ai, textOnlyContentParts, {
              omitResponseSchema: true,
            });
            sanitized = sanitizeExtractedPrefillPayload(rawResponse);
          }
        }

        if (!hasPrefillIntakeContent(sanitized)) {
          res.status(422).json({
            error:
              'No readable candidate fields could be extracted from this CV file. It may be image-only, password-protected, or blank — it remains queued below so you can fill the fields manually.',
          });
          return;
        }

        const detectedLanguage = normalizeDetectedCvLanguage(
          sanitized.detectedLanguage ||
            (typeof rawResponse.detectedLanguage === 'string'
              ? rawResponse.detectedLanguage
              : undefined),
          rawTextForLangHint
        );
        res.json({
          intake: sanitized,
          detectedLanguage,
          model: usedModel,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'CV intake auto-fill failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/resumes/rank-bank-rows',
    requireVerifiedEmployerOrAdmin,
    async (req: VerifiedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server for candidate fit ranking.',
        });
        return;
      }

      const body = req.body as {
        jobTitle?: unknown;
        jobRequirements?: unknown;
        rows?: unknown;
      };

      if (
        typeof body.jobTitle !== 'string' ||
        body.jobTitle.trim().length < 2 ||
        !Array.isArray(body.rows) ||
        body.rows.length === 0
      ) {
        res.status(400).json({ error: 'Target job title and at least 1 candidate row are required.' });
        return;
      }

      const jobTitle = body.jobTitle.trim().slice(0, 180);
      const jobRequirements =
        typeof body.jobRequirements === 'string' ? body.jobRequirements.trim().slice(0, 2000) : '';
      const compactRows = body.rows.slice(0, 30).map((raw) => {
        const r = (raw ?? {}) as Record<string, unknown>;
        return {
          id: typeof r.id === 'string' ? r.id.slice(0, 128) : '',
          applicantName: typeof r.applicantName === 'string' ? r.applicantName.slice(0, 140) : '',
          latestJobTitle: typeof r.latestJobTitle === 'string' ? r.latestJobTitle.slice(0, 140) : '',
          totalYearsExperience:
            typeof r.totalYearsExperience === 'string' ? r.totalYearsExperience.slice(0, 40) : '',
          educationDegree:
            typeof r.educationDegree === 'string' ? r.educationDegree.slice(0, 140) : '',
          major: typeof r.major === 'string' ? r.major.slice(0, 140) : '',
          addressCity: typeof r.addressCity === 'string' ? r.addressCity.slice(0, 80) : '',
          skillsLanguage:
            typeof r.skillsLanguage === 'string' ? r.skillsLanguage.slice(0, 200) : '',
          skillsSoftware:
            typeof r.skillsSoftware === 'string' ? r.skillsSoftware.slice(0, 300) : '',
          skillsTechnical:
            typeof r.skillsTechnical === 'string' ? r.skillsTechnical.slice(0, 300) : '',
        };
      });

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Rank each candidate below (0-100) for the open role "${jobTitle}".\nJob Requirements: ${jobRequirements || 'Relevant technical/site experience, software proficiency, and language readiness.'}\n\nCandidates JSON:\n${JSON.stringify(compactRows)}`,
          config: {
            temperature: 0,
            systemInstruction:
              'You are an executive construction & corporate HR screener. Return an objective matchScore (0-100), recommendation enum, and concise 1-sentence rationale for every candidate ID provided.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                rankings: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      matchScore: { type: Type.NUMBER },
                      recommendation: {
                        type: Type.STRING,
                        enum: ['STRONG_FIT', 'GOOD_FIT', 'PARTIAL_FIT', 'LOW_FIT'],
                      },
                      rationale: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });

        const parsed = parseJsonFromModelText((response.text ?? '{}').trim()) as {
          rankings?: unknown[];
        };
        res.json({
          rankings: Array.isArray(parsed.rankings) ? parsed.rankings : [],
          model: 'gemini-4-hydrogen',
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gemini candidate ranking failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post('/api/jobs/translate', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      targetLang?: unknown;
      jobs?: unknown;
    };

    const targetLang = body.targetLang === 'ar' ? 'ar' : body.targetLang === 'en' ? 'en' : null;
    if (!targetLang) {
      res.status(400).json({ error: 'targetLang must be "ar" or "en".' });
      return;
    }

    if (!Array.isArray(body.jobs) || body.jobs.length === 0 || body.jobs.length > 10) {
      res.status(400).json({ error: 'jobs must be an array containing 1 to 10 items.' });
      return;
    }

    interface NormalizedJobInput {
      id: string;
      hash: string;
      fields: Record<JobTranslatableFieldKey, string>;
    }

    const normalizedJobs: NormalizedJobInput[] = [];
    for (const rawItem of body.jobs) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({ error: 'Each job entry must be an object with an id.' });
        return;
      }
      const item = rawItem as Record<string, unknown>;
      const id = typeof item.id === 'string' ? item.id.trim().slice(0, 128) : '';
      if (!id) {
        res.status(400).json({ error: 'Each job entry must include a non-empty string id.' });
        return;
      }

      const fields: Record<JobTranslatableFieldKey, string> = {
        title: typeof item.title === 'string' ? item.title.trim().slice(0, 180) : '',
        companyName:
          typeof item.companyName === 'string' ? item.companyName.trim().slice(0, 140) : '',
        description:
          typeof item.description === 'string' ? item.description.trim().slice(0, 2000) : '',
        requirements:
          typeof item.requirements === 'string' ? item.requirements.trim().slice(0, 1500) : '',
        benefits: typeof item.benefits === 'string' ? item.benefits.trim().slice(0, 800) : '',
        noticePeriod:
          typeof item.noticePeriod === 'string' ? item.noticePeriod.trim().slice(0, 80) : '',
        screeningQuestion:
          typeof item.screeningQuestion === 'string'
            ? item.screeningQuestion.trim().slice(0, 240)
            : '',
      };

      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify({ targetLang, ...fields }))
        .digest('hex');

      normalizedJobs.push({ id, hash, fields });
    }

    const translations: Record<string, Partial<Record<JobTranslatableFieldKey, string>>> = {};
    const uncachedJobs: NormalizedJobInput[] = [];
    let cachedCount = 0;

    for (const item of normalizedJobs) {
      const hasContent = Object.values(item.fields).some((v) => v.length > 0);
      if (!hasContent) {
        translations[item.id] = {};
        cachedCount += 1;
        continue;
      }

      const cached = jobTranslationCache.get(item.hash);
      if (cached) {
        translations[item.id] = cached;
        cachedCount += 1;
      } else {
        uncachedJobs.push(item);
      }
    }

    if (uncachedJobs.length === 0) {
      res.json({
        translations,
        model: 'gemini-4-hydrogen',
        cachedCount,
        translatedCount: 0,
      });
      return;
    }

    const clientIp =
      (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || 'unknown').trim();
    if (!checkJobTranslationRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many job translation requests. Please wait a moment and try again.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server for job translation.',
      });
      return;
    }

    const targetLanguageName = targetLang === 'ar' ? 'Arabic' : 'English';
    const systemInstruction =
      targetLang === 'ar'
        ? 'You are a professional bilingual recruitment translator for BuildHire (Egypt construction, engineering, procurement, HR, accounting, and site-office jobs). Translate each non-empty field of every job posting into natural, clear, professional Modern Standard Arabic suitable for job seekers in Egypt. Keep empty input fields as empty strings "". Preserve emojis and bullet markers (like ✅, 🔹, •), numbers, and well-known technical/brand acronyms (MECG, ERP, MEP, BIM, AutoCAD, Revit, Primavera P6, OSHA, NEBOSH, PMP, CIPS, CMA, RFQ, BOQ, QA/QC, ISO, L.E.). For companyName, translate the company descriptive title into Arabic while preserving acronyms in parentheses (e.g., "Middle East Contracting Group (MECG)" -> "مجموعة الشرق الأوسط للمقاولات (MECG)"). Return ONLY valid JSON matching the schema.'
        : 'You are a professional bilingual recruitment translator for BuildHire (Egypt construction, engineering, procurement, HR, accounting, and site-office jobs). Translate each non-empty field of every job posting into clear, professional English. Keep empty input fields as empty strings "". Preserve emojis, numbers, and technical acronyms. Return ONLY valid JSON matching the schema.';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Translate the following job posting fields into ${targetLanguageName} for each item:\n\n${JSON.stringify(
          uncachedJobs.map((j) => ({
            id: j.id,
            ...j.fields,
          }))
        )}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    companyName: { type: Type.STRING },
                    description: { type: Type.STRING },
                    requirements: { type: Type.STRING },
                    benefits: { type: Type.STRING },
                    noticePeriod: { type: Type.STRING },
                    screeningQuestion: { type: Type.STRING },
                  },
                  required: ['id'],
                },
              },
            },
            required: ['translations'],
          },
        },
      });

      const parsed = parseJsonFromModelText((response.text ?? '{}').trim()) as {
        translations?: Array<Record<string, unknown>>;
      };
      const items = Array.isArray(parsed.translations) ? parsed.translations : [];
      const translatedById = new Map<string, Partial<Record<JobTranslatableFieldKey, string>>>();

      for (const entry of items) {
        const entryId = typeof entry.id === 'string' ? entry.id.trim() : '';
        if (!entryId) continue;
        const cleanEntry: Partial<Record<JobTranslatableFieldKey, string>> = {};
        const keys: JobTranslatableFieldKey[] = [
          'title',
          'companyName',
          'description',
          'requirements',
          'benefits',
          'noticePeriod',
          'screeningQuestion',
        ];
        for (const key of keys) {
          const val = entry[key];
          if (typeof val === 'string' && val.trim()) {
            cleanEntry[key] = val.trim();
          }
        }
        translatedById.set(entryId, cleanEntry);
      }

      let translatedCount = 0;
      for (const jobItem of uncachedJobs) {
        const entry = translatedById.get(jobItem.id) ?? {};
        translations[jobItem.id] = entry;
        if (Object.keys(entry).length > 0) {
          cacheJobTranslation(jobItem.hash, entry);
          translatedCount += 1;
        }
      }

      res.json({
        translations,
        model: 'gemini-4-hydrogen',
        cachedCount,
        translatedCount,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Job translation failed.';
      res.status(502).json({ error: message });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (options?.includeStaticOrVite !== false) {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const hasDistBuild = fs.existsSync(distIndexPath);
    const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
    const useProductionStatic =
      process.env.NODE_ENV === 'production' ||
      Boolean(process.env.K_SERVICE && hasDistBuild) ||
      (!isDevLifecycle && process.env.npm_lifecycle_event === 'start' && hasDistBuild);

    if (!useProductionStatic) {
      const { createServer } = await import('vite');
      const vite = await createServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      app.use(
        '/assets',
        express.static(path.join(distDir, 'assets'), {
          maxAge: '1y',
          immutable: true,
          fallthrough: true,
        })
      );
      app.use('/assets/*', (_req, res) => {
        res.status(404).type('text/plain').send('Asset not found.');
      });
      app.use(
        express.static(distDir, {
          index: false,
          setHeaders(res, filePath) {
            if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            }
          },
        })
      );
      app.get('*', (req, res) => {
        const ext = path.extname(req.path).toLowerCase();
        const STATIC_ASSET_EXTS = new Set([
          '.js',
          '.mjs',
          '.css',
          '.map',
          '.png',
          '.jpg',
          '.jpeg',
          '.gif',
          '.webp',
          '.svg',
          '.ico',
          '.woff',
          '.woff2',
          '.ttf',
          '.eot',
          '.json',
          '.txt',
          '.xml',
          '.pdf',
          '.wasm',
        ]);
        if (ext && STATIC_ASSET_EXTS.has(ext)) {
          res.status(404).type('text/plain').send('Resource not found.');
          return;
        }
        if (!fs.existsSync(distIndexPath)) {
          res
            .status(503)
            .type('text/html')
            .send(
              '<!doctype html><html><body style="font-family:system-ui;padding:32px"><h1>BuildHire</h1><p>Application build is missing. Run <code>npm run build</code> and restart the server.</p></body></html>'
            );
          return;
        }
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(distIndexPath);
      });
    }
  }

  return app;
}

async function startServer() {
  const app = await createBuildHireApp({ includeStaticOrVite: true });
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`BuildHire server listening on http://0.0.0.0:${port}`);
  });
}

if (process.env.BUILDHIRE_NO_LISTEN !== '1') {
  void startServer();
}
