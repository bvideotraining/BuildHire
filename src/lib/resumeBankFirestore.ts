import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  deleteEmployerResumeBinaryChunks,
  fetchEmployerResumeBinaryBlob,
  fetchResumeBinaryBlob,
  prepareBinaryFileForChunkUpload,
  writeEmployerResumeBinaryChunks,
  type BinaryStorageMode,
} from './binaryStorage';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  extractReadableTextFromDocxBytes,
  extractReadableTextFromPdfBytes,
} from './resumeBankPdf';
import {
  buildStructuredResumeBankSourceText,
  computeResumeBankAge,
  normalizeResumeBankExtraction,
  RESUME_BANK_CLAUDE_EFFORT,
  RESUME_BANK_CLAUDE_MODEL,
  RESUME_BANK_COLUMN_MAX_LEN,
  sanitizeManualSheetFields,
  type ResumeBankAiProvider,
  type ResumeBankEditableField,
  type ResumeBankExtractionFields,
  type ResumeBankExtractionRaw,
  type ResumeBankExtractionRow,
  type ResumeBankSourceSection,
} from './resumeBankSheet';
import {
  buildEmployerIntakeSummaryText,
  buildExtractedRowIntakeSyncPatch,
  enrichNormalizedExtractionWithEmployerIntake,
  type EmployerEnglishLevel,
  type EmployerManualExperienceEntry,
  type EmployerSoftwareOption,
  type EmployerUploadCity,
  type SanitizedEmployerManualIntake,
} from './resumeBankIntake';
import type { ResumeVersionDoc } from './resumesApi';
import type { ExcelExtractionProviderPreference } from './resumeExcelExport';
import { resolveSnapshotSortMillis } from './resumeBankWorkflow';

export interface EmployerResumeDoc {
  id: string;
  uploadedByUid: string;
  uploadedByName: string;
  companyName: string;
  candidateNameHint: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileSha256: string;
  binaryStorageMode: BinaryStorageMode;
  binaryChunkCount: number;
  virusScanStatus: 'CLEAN' | 'PENDING';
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface ResumeBankExtractionFirestoreDoc extends Omit<ResumeBankExtractionRow, 'createdAtIso' | 'updatedAtIso'> {
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `rbk_${Date.now().toString(36)}`;
}

function toTimestampMillis(ts?: Timestamp): number {
  if (!ts) return 0;
  try {
    return typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
  } catch {
    return 0;
  }
}

export function subscribeAllSeekerResumes(
  onData: (rows: ResumeVersionDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'resumes';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const snapNow = Date.now();
      const list = snap.docs.map((d) => {
        const data = d.data() as ResumeVersionDoc;
        return {
          row: { ...data, id: d.id },
          sortMs: resolveSnapshotSortMillis(
            toTimestampMillis(data.updatedAt),
            toTimestampMillis(data.createdAt),
            d.metadata.hasPendingWrites,
            snapNow
          ),
        };
      });
      list.sort((a, b) => b.sortMs - a.sortMs);
      onData(list.map((entry) => entry.row));
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error('Failed to load job seeker resumes.'));
      }
    }
  );
}

export function subscribeEmployerBankResumes(
  onData: (rows: EmployerResumeDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'employerResumes';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const snapNow = Date.now();
      const list = snap.docs.map((d) => {
        const data = d.data() as EmployerResumeDoc;
        return {
          row: { ...data, id: d.id },
          sortMs: resolveSnapshotSortMillis(
            toTimestampMillis(data.updatedAt),
            toTimestampMillis(data.createdAt),
            d.metadata.hasPendingWrites,
            snapNow
          ),
        };
      });
      list.sort((a, b) => b.sortMs - a.sortMs);
      onData(list.map((entry) => entry.row));
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error('Failed to load employer manual resumes.'));
      }
    }
  );
}

function mapExtractionDocSnapshot(
  docId: string,
  data: ResumeBankExtractionFirestoreDoc,
  hasPendingWrites = false,
  snapNow = Date.now()
): { row: ResumeBankExtractionRow; sortMs: number } {
  const createdMs = toTimestampMillis(data.createdAt);
  const updatedMs = toTimestampMillis(data.updatedAt);
  return {
    sortMs: resolveSnapshotSortMillis(updatedMs, createdMs, hasPendingWrites, snapNow),
    row: {
      id: docId,
      sourceSection: data.sourceSection,
      sourceResumeId: data.sourceResumeId,
      sourceFileName: data.sourceFileName,
      applicantName: data.applicantName || '',
      dateOfBirth: data.dateOfBirth || '',
      age: data.age || '',
      phoneNo: data.phoneNo || '',
      addressArea: data.addressArea || '',
      addressCity: data.addressCity || '',
      educationDegree: data.educationDegree || '',
      universityName: data.universityName || '',
      major: data.major || '',
      graduationYear: data.graduationYear || '',
      courses: data.courses || '',
      skillsLanguage: data.skillsLanguage || '',
      skillsSoft: data.skillsSoft || '',
      skillsSoftware: data.skillsSoftware || '',
      skillsTechnical: data.skillsTechnical || '',
      totalYearsExperience: data.totalYearsExperience || '',
      latestJobTitle: data.latestJobTitle || '',
      companyName: data.companyName || '',
      startEndMonthYear: data.startEndMonthYear || '',
      duties: data.duties || '',
      achievements: data.achievements || '',
      aiProvider: data.aiProvider || 'claude',
      aiModel: data.aiModel || RESUME_BANK_CLAUDE_MODEL,
      aiEffort: data.aiEffort || RESUME_BANK_CLAUDE_EFFORT,
      extractedByUid: data.extractedByUid,
      updatedByUid: data.updatedByUid || data.extractedByUid,
      createdAtIso: createdMs ? new Date(createdMs).toISOString() : undefined,
      updatedAtIso: updatedMs ? new Date(updatedMs).toISOString() : undefined,
    },
  };
}

export async function fetchResumeBankExtractions(): Promise<ResumeBankExtractionRow[]> {
  const path = 'resumeBankExtractions';
  try {
    const snap = await getDocs(collection(db, path));
    const snapNow = Date.now();
    const list = snap.docs.map((d) =>
      mapExtractionDocSnapshot(
        d.id,
        d.data() as ResumeBankExtractionFirestoreDoc,
        d.metadata.hasPendingWrites,
        snapNow
      )
    );
    list.sort((a, b) => b.sortMs - a.sortMs);
    return list.map((entry) => entry.row);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeResumeBankExtractions(
  onData: (rows: ResumeBankExtractionRow[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'resumeBankExtractions';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const snapNow = Date.now();
      const list = snap.docs.map((d) =>
        mapExtractionDocSnapshot(
          d.id,
          d.data() as ResumeBankExtractionFirestoreDoc,
          d.metadata.hasPendingWrites,
          snapNow
        )
      );
      list.sort((a, b) => b.sortMs - a.sortMs);
      onData(list.map((entry) => entry.row));
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error('Failed to load extracted Resume Bank sheet.'));
      }
    }
  );
}

export async function uploadEmployerManualResume(params: {
  file: File;
  uploadedByUid: string;
  uploadedByName: string;
  companyName?: string;
  candidateNameHint?: string;
  notes?: string;
  intake?: SanitizedEmployerManualIntake;
}): Promise<EmployerResumeDoc> {
  const resumeId = sanitizeId(
    `emp_cv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `employerResumes/${resumeId}`;

  const prepared = await prepareBinaryFileForChunkUpload(params.file);
  const lowerName = prepared.cleanFileName.toLowerCase();

  let previewText = '';
  if (lowerName.endsWith('.docx')) {
    previewText = (await extractReadableTextFromDocxBytes(prepared.bytes)).slice(0, 12000);
  } else if (lowerName.endsWith('.txt')) {
    previewText = new TextDecoder('utf-8', { fatal: false })
      .decode(prepared.bytes)
      .trim()
      .slice(0, 12000);
  } else if (lowerName.endsWith('.pdf')) {
    previewText = (await extractReadableTextFromPdfBytes(prepared.bytes)).slice(0, 12000);
  }

  const baseCandidate = (
    params.intake?.candidateNameHint ||
    params.candidateNameHint ||
    prepared.cleanFileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
  )
    .trim()
    .slice(0, 140);

  const docPayload: Omit<EmployerResumeDoc, 'createdAt' | 'updatedAt'> = {
    id: resumeId,
    uploadedByUid: sanitizeId(params.uploadedByUid),
    uploadedByName: (params.uploadedByName.trim() || 'Verified Employer').slice(0, 120),
    companyName: (params.intake?.companyName ?? params.companyName ?? '').trim().slice(0, 140),
    candidateNameHint: baseCandidate,
    fileName: prepared.cleanFileName,
    mimeType: prepared.mimeType,
    fileSizeBytes: prepared.bytes.byteLength,
    fileSha256: prepared.fileSha256,
    binaryStorageMode: 'firestore-chunks',
    binaryChunkCount: prepared.chunks.length,
    virusScanStatus: 'CLEAN',
    extractedPreviewText: previewText,
    notes: (params.intake?.notes ?? params.notes ?? '').trim().slice(0, 1000),
    ...(params.intake
      ? {
          jobTitle: params.intake.jobTitle,
          dateOfBirth: params.intake.dateOfBirth,
          age: params.intake.age,
          ageYears: params.intake.ageYears,
          area: params.intake.area,
          city: params.intake.city,
          educationMajor: params.intake.educationMajor,
          experiences: params.intake.experiences,
          englishLevel: params.intake.englishLevel,
          softwareSkills: params.intake.softwareSkills,
        }
      : {}),
  };

  try {
    // Master Gate order: write parent employerResumes doc FIRST before creating fileChunks
    await setDoc(doc(db, 'employerResumes', resumeId), {
      ...docPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await writeEmployerResumeBinaryChunks({
        resumeId,
        ownerUid: docPayload.uploadedByUid,
        chunks: prepared.chunks,
      });
    } catch (chunkErr) {
      await deleteDoc(doc(db, 'employerResumes', resumeId)).catch(() => undefined);
      throw chunkErr;
    }

    return docPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateEmployerManualResumeIntake(params: {
  resumeId: string;
  intake: SanitizedEmployerManualIntake;
  actorUid: string;
  syncExtractedRow?: ResumeBankExtractionRow | null;
}): Promise<void> {
  const cleanId = sanitizeId(params.resumeId);
  const path = `employerResumes/${cleanId}`;

  try {
    await updateDoc(doc(db, 'employerResumes', cleanId), {
      candidateNameHint: params.intake.candidateNameHint,
      companyName: params.intake.companyName,
      notes: params.intake.notes,
      jobTitle: params.intake.jobTitle,
      dateOfBirth: params.intake.dateOfBirth,
      age: params.intake.age,
      ageYears: params.intake.ageYears,
      area: params.intake.area,
      city: params.intake.city,
      educationMajor: params.intake.educationMajor,
      experiences: params.intake.experiences,
      englishLevel: params.intake.englishLevel,
      softwareSkills: params.intake.softwareSkills,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  if (params.syncExtractedRow) {
    const cleanRowId = sanitizeId(params.syncExtractedRow.id);
    const syncPatch = buildExtractedRowIntakeSyncPatch(
      params.syncExtractedRow,
      params.intake
    );
    try {
      await updateDoc(doc(db, 'resumeBankExtractions', cleanRowId), {
        ...syncPatch,
        updatedByUid: sanitizeId(params.actorUid),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `resumeBankExtractions/${cleanRowId}`);
    }
  }
}

export async function deleteEmployerManualResume(resumeId: string): Promise<void> {
  const cleanId = sanitizeId(resumeId);
  const path = `employerResumes/${cleanId}`;
  try {
    await deleteEmployerResumeBinaryChunks(cleanId).catch(() => undefined);
    await deleteDoc(doc(db, 'employerResumes', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

interface ExtractResumeBankApiResponse {
  extracted?: ResumeBankExtractionRaw;
  sourceFileName?: string;
  provider?: ResumeBankAiProvider;
  model?: string;
  effort?: string;
  error?: string;
}

export async function extractResumeAndSaveRow(params: {
  sourceSection: ResumeBankSourceSection;
  sourceResume: ResumeVersionDoc | EmployerResumeDoc;
  actorUid: string;
  providerPref?: ExcelExtractionProviderPreference;
  targetRowId?: string;
  createSeparateRow?: boolean;
}): Promise<ResumeBankExtractionRow> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required to extract resume data.');
  }
  const idToken = await currentUser.getIdToken();

  let requestBody: Record<string, unknown>;
  const sourceResumeId = params.sourceResume.id;
  let sourceFileName = params.sourceResume.fileName || 'candidate-cv.pdf';

  if (params.sourceSection === 'EMPLOYER_UPLOADS') {
    const employerDoc = params.sourceResume as EmployerResumeDoc;
    const blobResult = await fetchEmployerResumeBinaryBlob({
      resumeId: employerDoc.id,
      fileName: employerDoc.fileName,
      mimeType: employerDoc.mimeType,
    });
    sourceFileName = blobResult.fileName;
    const isPdf =
      blobResult.fileName.toLowerCase().endsWith('.pdf') ||
      blobResult.mimeType.toLowerCase().includes('pdf');
    const pdfExtractedText = isPdf
      ? (await extractReadableTextFromPdfBytes(blobResult.bytes)) ||
        employerDoc.extractedPreviewText ||
        ''
      : employerDoc.extractedPreviewText || '';
    const intakeSummaryText = buildEmployerIntakeSummaryText(employerDoc);
    const combinedFallbackText = [pdfExtractedText, intakeSummaryText]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 24000);
    requestBody = {
      sourceType: 'BINARY',
      fileName: blobResult.fileName,
      mimeType: blobResult.mimeType,
      fileBase64: blobResult.base64,
      ...(combinedFallbackText ? { fallbackResumeText: combinedFallbackText } : {}),
      provider: params.providerPref || 'auto',
    };
  } else {
    const seekerDoc = params.sourceResume as ResumeVersionDoc;
    const hasBinary =
      seekerDoc.binaryStorageMode === 'firestore-chunks' && (seekerDoc.binaryChunkCount ?? 0) > 0;
    if (hasBinary) {
      try {
        const blobResult = await fetchResumeBinaryBlob({
          resumeId: seekerDoc.id,
          fileName: seekerDoc.fileName,
          mimeType: seekerDoc.mimeType,
        });
        sourceFileName = blobResult.fileName;
        const isPdf =
          blobResult.fileName.toLowerCase().endsWith('.pdf') ||
          blobResult.mimeType.toLowerCase().includes('pdf');
        const pdfFallbackText = isPdf
          ? (await extractReadableTextFromPdfBytes(blobResult.bytes)) ||
            buildStructuredResumeBankSourceText(seekerDoc)
          : '';
        requestBody = {
          sourceType: 'BINARY',
          fileName: blobResult.fileName,
          mimeType: blobResult.mimeType,
          fileBase64: blobResult.base64,
          ...(pdfFallbackText ? { fallbackResumeText: pdfFallbackText } : {}),
          provider: params.providerPref || 'auto',
        };
      } catch {
        const structuredText = buildStructuredResumeBankSourceText(seekerDoc);
        requestBody = {
          sourceType: 'STRUCTURED',
          fileName: sourceFileName,
          resumeText: structuredText,
          provider: params.providerPref || 'auto',
        };
      }
    } else {
      const structuredText = buildStructuredResumeBankSourceText(seekerDoc);
      requestBody = {
        sourceType: 'STRUCTURED',
        fileName: sourceFileName,
        resumeText: structuredText,
        provider: params.providerPref || 'auto',
      };
    }
  }

  const res = await fetch('/api/resume-bank/extract', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(requestBody),
  });

  const rawBodyText = await res.text().catch(() => '');
  let payload: ExtractResumeBankApiResponse = {};
  if (rawBodyText) {
    try {
      payload = JSON.parse(rawBodyText) as ExtractResumeBankApiResponse;
    } catch {
      payload = {};
    }
  }
  if (!res.ok || !payload.extracted) {
    const cleanFallback =
      rawBodyText && !rawBodyText.trimStart().startsWith('<')
        ? rawBodyText.trim().slice(0, 220)
        : '';
    throw new Error(
      payload.error ||
        cleanFallback ||
        `Extraction request failed (HTTP ${res.status || 'network error'}).`
    );
  }

  // Deterministic row ID per source resume avoids duplicate pile-up when re-extracting;
  // callers can also supply targetRowId or createSeparateRow when resolving duplicate matches.
  const cleanSourceResumeId = sanitizeId(sourceResumeId);
  const deterministicId = sanitizeId(
    `rbk_${sourceSectionCode(params.sourceSection)}_${cleanSourceResumeId}`
  );

  let existingDocSnap = null;
  if (!params.createSeparateRow) {
    if (params.targetRowId) {
      const targetedSnap = await getDoc(
        doc(db, 'resumeBankExtractions', sanitizeId(params.targetRowId))
      ).catch(() => null);
      if (targetedSnap && targetedSnap.exists()) {
        existingDocSnap = targetedSnap;
      }
    } else {
      const existingSnap = await getDocs(
        query(
          collection(db, 'resumeBankExtractions'),
          where('sourceResumeId', '==', cleanSourceResumeId)
        )
      ).catch(() => null);

      existingDocSnap = existingSnap?.docs[0] ?? null;
      if (!existingDocSnap) {
        const directSnap = await getDoc(doc(db, 'resumeBankExtractions', deterministicId)).catch(
          () => null
        );
        if (directSnap && directSnap.exists()) {
          existingDocSnap = directSnap;
        }
      }
    }
  }

  const rowId = existingDocSnap
    ? existingDocSnap.id
    : params.createSeparateRow
      ? sanitizeId(`${deterministicId}_${Date.now().toString(36)}`)
      : deterministicId;
  const existingExtractedByUid = existingDocSnap
    ? ((existingDocSnap.data() as ResumeBankExtractionFirestoreDoc).extractedByUid || params.actorUid)
    : params.actorUid;

  let normalized = normalizeResumeBankExtraction({
    id: rowId,
    raw: payload.extracted,
    sourceSection: params.sourceSection,
    sourceResumeId: cleanSourceResumeId,
    sourceFileName: payload.sourceFileName || sourceFileName,
    aiProvider: payload.provider || 'claude',
    aiModel: payload.model || RESUME_BANK_CLAUDE_MODEL,
    aiEffort: payload.effort || RESUME_BANK_CLAUDE_EFFORT,
    extractedByUid: existingExtractedByUid,
    updatedByUid: params.actorUid,
  });

  if (params.sourceSection === 'EMPLOYER_UPLOADS') {
    normalized = enrichNormalizedExtractionWithEmployerIntake(
      normalized,
      params.sourceResume as EmployerResumeDoc
    );
  } else if (!normalized.applicantName) {
    const fallbackName = (params.sourceResume as ResumeVersionDoc).fullName || '';
    normalized.applicantName = fallbackName.replace(/\s+/g, ' ').trim().slice(0, 160);
  }

  const mutableFields: Omit<
    ResumeBankExtractionFirestoreDoc,
    'id' | 'extractedByUid' | 'createdAt' | 'updatedAt'
  > = {
    sourceSection: normalized.sourceSection,
    sourceResumeId: normalized.sourceResumeId,
    sourceFileName: normalized.sourceFileName,
    applicantName: normalized.applicantName,
    dateOfBirth: normalized.dateOfBirth,
    age: normalized.age,
    phoneNo: normalized.phoneNo,
    addressArea: normalized.addressArea,
    addressCity: normalized.addressCity,
    educationDegree: normalized.educationDegree,
    universityName: normalized.universityName,
    major: normalized.major,
    graduationYear: normalized.graduationYear,
    courses: normalized.courses,
    skillsLanguage: normalized.skillsLanguage,
    skillsSoft: normalized.skillsSoft,
    skillsSoftware: normalized.skillsSoftware,
    skillsTechnical: normalized.skillsTechnical,
    totalYearsExperience: normalized.totalYearsExperience,
    latestJobTitle: normalized.latestJobTitle,
    companyName: normalized.companyName,
    startEndMonthYear: normalized.startEndMonthYear,
    duties: normalized.duties,
    achievements: normalized.achievements,
    aiProvider: normalized.aiProvider,
    aiModel: normalized.aiModel,
    aiEffort: normalized.aiEffort,
    updatedByUid: normalized.updatedByUid,
  };

  try {
    if (existingDocSnap) {
      await updateDoc(doc(db, 'resumeBankExtractions', rowId), {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'resumeBankExtractions', rowId), {
        id: normalized.id,
        extractedByUid: normalized.extractedByUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `resumeBankExtractions/${rowId}`);
  }
}

function sourceSectionCode(section: ResumeBankSourceSection): string {
  return section === 'SEEKER_RESUMES' ? 'skr' : 'emp';
}

export async function saveManualResumeBankExtractionRow(params: {
  sourceSection: ResumeBankSourceSection;
  sourceResume: ResumeVersionDoc | EmployerResumeDoc;
  fields: Partial<ResumeBankExtractionFields>;
  actorUid: string;
}): Promise<ResumeBankExtractionRow> {
  const cleanSourceResumeId = sanitizeId(params.sourceResume.id);
  const deterministicId = sanitizeId(
    `rbk_${sourceSectionCode(params.sourceSection)}_${cleanSourceResumeId}`
  );
  const cleanActorUid = sanitizeId(params.actorUid);

  const existingSnap = await getDocs(
    query(
      collection(db, 'resumeBankExtractions'),
      where('sourceResumeId', '==', cleanSourceResumeId)
    )
  ).catch(() => null);
  let existingDocSnap = existingSnap?.docs[0] ?? null;
  if (!existingDocSnap) {
    const directSnap = await getDoc(doc(db, 'resumeBankExtractions', deterministicId)).catch(
      () => null
    );
    if (directSnap && directSnap.exists()) {
      existingDocSnap = directSnap;
    }
  }

  const rowId = existingDocSnap ? existingDocSnap.id : deterministicId;
  const existingExtractedByUid = existingDocSnap
    ? (existingDocSnap.data() as ResumeBankExtractionFirestoreDoc).extractedByUid || cleanActorUid
    : cleanActorUid;

  const cleanFields = sanitizeManualSheetFields(params.fields);
  const cleanSourceFileName = (params.sourceResume.fileName || 'candidate-cv.pdf')
    .trim()
    .slice(0, 180) || 'candidate-cv.pdf';

  const row: ResumeBankExtractionRow = {
    id: rowId,
    sourceSection: params.sourceSection,
    sourceResumeId: cleanSourceResumeId,
    sourceFileName: cleanSourceFileName,
    ...cleanFields,
    aiProvider: 'manual',
    aiModel: 'manual-entry',
    aiEffort: 'manual',
    extractedByUid: existingExtractedByUid,
    updatedByUid: cleanActorUid,
  };

  const mutableFields: Omit<
    ResumeBankExtractionFirestoreDoc,
    'id' | 'extractedByUid' | 'createdAt' | 'updatedAt'
  > = {
    sourceSection: row.sourceSection,
    sourceResumeId: row.sourceResumeId,
    sourceFileName: row.sourceFileName,
    applicantName: row.applicantName,
    dateOfBirth: row.dateOfBirth,
    age: row.age,
    phoneNo: row.phoneNo,
    addressArea: row.addressArea,
    addressCity: row.addressCity,
    educationDegree: row.educationDegree,
    universityName: row.universityName,
    major: row.major,
    graduationYear: row.graduationYear,
    courses: row.courses,
    skillsLanguage: row.skillsLanguage,
    skillsSoft: row.skillsSoft,
    skillsSoftware: row.skillsSoftware,
    skillsTechnical: row.skillsTechnical,
    totalYearsExperience: row.totalYearsExperience,
    latestJobTitle: row.latestJobTitle,
    companyName: row.companyName,
    startEndMonthYear: row.startEndMonthYear,
    duties: row.duties,
    achievements: row.achievements,
    aiProvider: row.aiProvider,
    aiModel: row.aiModel,
    aiEffort: row.aiEffort,
    updatedByUid: row.updatedByUid,
  };

  try {
    if (existingDocSnap) {
      await updateDoc(doc(db, 'resumeBankExtractions', rowId), {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'resumeBankExtractions', rowId), {
        id: row.id,
        extractedByUid: row.extractedByUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return row;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `resumeBankExtractions/${rowId}`);
  }
}

export async function updateResumeBankCell(params: {
  row: ResumeBankExtractionRow;
  field: ResumeBankEditableField;
  value: string;
  updatedByUid: string;
}): Promise<void> {
  const rowId = sanitizeId(params.row.id);
  const path = `resumeBankExtractions/${rowId}`;
  const maxLen = RESUME_BANK_COLUMN_MAX_LEN[params.field] ?? 500;
  const cleanValue = params.value.trim().slice(0, maxLen);

  const patch: Record<string, unknown> = {
    [params.field]: cleanValue,
    updatedByUid: sanitizeId(params.updatedByUid),
    updatedAt: serverTimestamp(),
  };

  if (params.field === 'dateOfBirth' || params.field === 'graduationYear') {
    const nextDob = params.field === 'dateOfBirth' ? cleanValue : params.row.dateOfBirth;
    const nextGrad = params.field === 'graduationYear' ? cleanValue : params.row.graduationYear;
    const recomputedAge = computeResumeBankAge({
      dateOfBirth: nextDob,
      graduationYear: nextGrad,
    }).slice(0, RESUME_BANK_COLUMN_MAX_LEN.age);
    if (recomputedAge) {
      patch.age = recomputedAge;
    }
  }

  try {
    await updateDoc(doc(db, 'resumeBankExtractions', rowId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResumeBankExtractionRow(rowId: string): Promise<void> {
  const cleanId = sanitizeId(rowId);
  const path = `resumeBankExtractions/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'resumeBankExtractions', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface EmployerManualExtendedDetailsInput {
  phoneNo: string;
  educationDegree: string;
  universityName: string;
  graduationYear: string;
  courses: string;
  totalYearsExperience: string;
  skillsLanguage: string;
  skillsSoft: string;
  skillsTechnical: string;
  duties: string;
  achievements: string;
}

export async function saveEmployerManualApplicantFromDirectory(params: {
  resumeDoc: EmployerResumeDoc;
  existingExtraction?: ResumeBankExtractionRow | null;
  intake: SanitizedEmployerManualIntake;
  extendedFields: EmployerManualExtendedDetailsInput;
  actorUid: string;
}): Promise<{
  updatedResumeDoc: EmployerResumeDoc;
  updatedExtractionRow: ResumeBankExtractionRow | null;
}> {
  const cleanActorUid = sanitizeId(params.actorUid);
  const cleanResumeId = sanitizeId(params.resumeDoc.id);

  await updateEmployerManualResumeIntake({
    resumeId: cleanResumeId,
    intake: params.intake,
    actorUid: cleanActorUid,
    syncExtractedRow: null,
  });

  const updatedResumeDoc: EmployerResumeDoc = {
    ...params.resumeDoc,
    id: cleanResumeId,
    candidateNameHint: params.intake.candidateNameHint,
    companyName: params.intake.companyName,
    notes: params.intake.notes,
    jobTitle: params.intake.jobTitle,
    dateOfBirth: params.intake.dateOfBirth,
    age: params.intake.age,
    ageYears: params.intake.ageYears,
    area: params.intake.area,
    city: params.intake.city,
    educationMajor: params.intake.educationMajor,
    experiences: params.intake.experiences,
    englishLevel: params.intake.englishLevel,
    softwareSkills: params.intake.softwareSkills,
  };

  const cleanExtended = sanitizeManualSheetFields({
    phoneNo: params.extendedFields.phoneNo,
    educationDegree: params.extendedFields.educationDegree,
    universityName: params.extendedFields.universityName,
    graduationYear: params.extendedFields.graduationYear,
    courses: params.extendedFields.courses,
    totalYearsExperience: params.extendedFields.totalYearsExperience,
    skillsLanguage: params.extendedFields.skillsLanguage,
    skillsSoft: params.extendedFields.skillsSoft,
    skillsTechnical: params.extendedFields.skillsTechnical,
    duties: params.extendedFields.duties,
    achievements: params.extendedFields.achievements,
  });

  const hasAnyExtendedValue = Boolean(
    cleanExtended.phoneNo ||
      cleanExtended.educationDegree ||
      cleanExtended.universityName ||
      cleanExtended.graduationYear ||
      cleanExtended.courses ||
      cleanExtended.totalYearsExperience ||
      cleanExtended.skillsLanguage ||
      cleanExtended.skillsSoft ||
      cleanExtended.skillsTechnical ||
      cleanExtended.duties ||
      cleanExtended.achievements
  );

  let updatedExtractionRow: ResumeBankExtractionRow | null = params.existingExtraction ?? null;

  const deterministicRowId = sanitizeId(`rbk_emp_${cleanResumeId}`);
  let targetExisting = params.existingExtraction ?? null;
  if (!targetExisting) {
    const directSnap = await getDoc(doc(db, 'resumeBankExtractions', deterministicRowId)).catch(
      () => null
    );
    if (directSnap && directSnap.exists()) {
      targetExisting = mapExtractionDocSnapshot(
        directSnap.id,
        directSnap.data() as ResumeBankExtractionFirestoreDoc
      ).row;
    }
  }

  if (targetExisting) {
    const syncPatch = buildExtractedRowIntakeSyncPatch(targetExisting, params.intake);
    const mergedLanguages = cleanExtended.skillsLanguage
      ? cleanExtended.skillsLanguage
      : syncPatch.skillsLanguage ?? targetExisting.skillsLanguage;

    const extractionPatch: Partial<ResumeBankExtractionRow> = {
      ...syncPatch,
      phoneNo: cleanExtended.phoneNo,
      educationDegree: cleanExtended.educationDegree,
      universityName: cleanExtended.universityName,
      graduationYear: cleanExtended.graduationYear,
      courses: cleanExtended.courses,
      totalYearsExperience: cleanExtended.totalYearsExperience,
      skillsLanguage: mergedLanguages,
      skillsSoft: cleanExtended.skillsSoft,
      skillsTechnical: cleanExtended.skillsTechnical,
      duties: cleanExtended.duties,
      achievements: cleanExtended.achievements,
      updatedByUid: cleanActorUid,
    };

    try {
      await updateDoc(doc(db, 'resumeBankExtractions', sanitizeId(targetExisting.id)), {
        ...extractionPatch,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `resumeBankExtractions/${sanitizeId(targetExisting.id)}`
      );
    }

    updatedExtractionRow = {
      ...targetExisting,
      ...extractionPatch,
      updatedAtIso: new Date().toISOString(),
    };
  } else if (hasAnyExtendedValue) {
    const primaryExp = params.intake.experiences[0];
    const startEndSpan = primaryExp
      ? [primaryExp.start, primaryExp.end].filter(Boolean).join(' - ')
      : '';
    const seededLanguage = cleanExtended.skillsLanguage
      ? cleanExtended.skillsLanguage
      : `English (${params.intake.englishLevel})`;
    const seededSoftware = params.intake.softwareSkills
      .filter((sw) => sw !== 'None')
      .join(', ');

    updatedExtractionRow = await saveManualResumeBankExtractionRow({
      sourceSection: 'EMPLOYER_UPLOADS',
      sourceResume: updatedResumeDoc,
      actorUid: cleanActorUid,
      fields: {
        applicantName: params.intake.candidateNameHint,
        dateOfBirth: params.intake.dateOfBirth,
        age: params.intake.age,
        phoneNo: cleanExtended.phoneNo,
        addressArea: params.intake.area,
        addressCity: params.intake.city,
        educationDegree: cleanExtended.educationDegree,
        universityName: cleanExtended.universityName,
        major: params.intake.educationMajor,
        graduationYear: cleanExtended.graduationYear,
        courses: cleanExtended.courses,
        skillsLanguage: seededLanguage,
        skillsSoft: cleanExtended.skillsSoft,
        skillsSoftware: seededSoftware,
        skillsTechnical: cleanExtended.skillsTechnical,
        totalYearsExperience: cleanExtended.totalYearsExperience,
        latestJobTitle: params.intake.jobTitle,
        companyName: primaryExp?.company || params.intake.companyName,
        startEndMonthYear: startEndSpan,
        duties: cleanExtended.duties,
        achievements: cleanExtended.achievements,
      },
    });
  }

  return {
    updatedResumeDoc,
    updatedExtractionRow,
  };
}
