import {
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
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { SEED_TESTS, type SeedTestTrack } from '../db/seedData';
import {
  SEED_ASSESSMENT_QUESTIONS,
  type AssessmentDifficultyId,
  type AssessmentTrackId,
} from '../db/seedAssessmentQuestions';
import { db, handleFirestoreError, OperationType, recordUserActivity } from './firebase';
import {
  clampAssessmentDurationMinutes,
  clampAssessmentQuestionCount,
  computeCefrGrade,
  DEFAULT_ASSESSMENT_MINUTES,
  DEFAULT_ASSESSMENT_QUESTIONS,
} from './scoringEngine';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'N/A';

export interface AssessmentQuestionDoc {
  id: string;
  track: AssessmentTrackId;
  difficulty: AssessmentDifficultyId;
  promptEn: string;
  promptAr: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  isActive: boolean;
  source: 'firestore' | 'catalog';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AssessmentQuestionInput {
  id?: string;
  track: AssessmentTrackId;
  difficulty: AssessmentDifficultyId;
  promptEn: string;
  promptAr: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  isActive: boolean;
}

export interface RandomizedSessionQuestion {
  question: AssessmentQuestionDoc;
  shuffledOptions: Array<{ label: string; originalIndex: 0 | 1 | 2 | 3 }>;
}

export interface AssessmentAttemptDoc {
  id: string;
  userUid: string;
  userName: string;
  track: AssessmentTrackId;
  trackTitle: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  cefrLevel: CefrLevel;
  passed: boolean;
  durationSeconds: number;
  timeSpentSeconds: number;
  questionIdsText: string;
  certificateId: string;
  createdAt?: Timestamp;
}

export interface AssessmentCertificateDoc {
  id: string;
  verificationCode: string;
  userUid: string;
  candidateName: string;
  track: AssessmentTrackId;
  trackTitle: string;
  scorePercent: number;
  cefrLevel: CefrLevel;
  issuedDateLabel: string;
  status: 'VALID' | 'REVOKED';
  createdAt?: Timestamp;
}

export interface TestTrackConfigDoc extends SeedTestTrack {
  source: 'firestore' | 'default';
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `id-${Date.now().toString(36)}`;
}

export function computeCefrLevel(scorePercent: number): CefrLevel {
  return computeCefrGrade(scorePercent);
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildRandomizedTestSession(
  questions: AssessmentQuestionDoc[],
  maxCount = 5
): RandomizedSessionQuestion[] {
  const activePool = questions.filter((q) => q.isActive);
  const picked = shuffleArray(activePool).slice(0, Math.min(maxCount, activePool.length));

  return picked.map((question) => {
    const rawOptions: Array<{ label: string; originalIndex: 0 | 1 | 2 | 3 }> = [
      { label: question.optionA, originalIndex: 0 },
      { label: question.optionB, originalIndex: 1 },
      { label: question.optionC, originalIndex: 2 },
      { label: question.optionD, originalIndex: 3 },
    ];
    return {
      question,
      shuffledOptions: shuffleArray(rawOptions),
    };
  });
}

export async function fetchQuestionBank(): Promise<AssessmentQuestionDoc[]> {
  const path = 'assessmentQuestions';
  let liveQuestions: AssessmentQuestionDoc[] = [];

  try {
    const snap = await getDocs(collection(db, 'assessmentQuestions'));
    liveQuestions = snap.docs.map((d) => ({
      ...(d.data() as Omit<AssessmentQuestionDoc, 'source'>),
      id: d.id,
      source: 'firestore',
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const liveIds = new Set(liveQuestions.map((q) => q.id));
  const remainingSeed = SEED_ASSESSMENT_QUESTIONS.filter((q) => !liveIds.has(q.id)).map((q) => ({
    ...q,
    source: 'catalog' as const,
  }));

  return [...liveQuestions, ...remainingSeed];
}

export async function seedAssessmentQuestionsToFirestore(): Promise<number> {
  const batch = writeBatch(db);
  for (const item of SEED_ASSESSMENT_QUESTIONS) {
    batch.set(doc(db, 'assessmentQuestions', item.id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return SEED_ASSESSMENT_QUESTIONS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'assessmentQuestions/batch-seed');
  }
}

export async function saveAssessmentQuestion(
  input: AssessmentQuestionInput
): Promise<AssessmentQuestionDoc> {
  const questionId = sanitizeId(
    input.id || `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `assessmentQuestions/${questionId}`;

  const clean = {
    id: questionId,
    track: input.track,
    difficulty: input.difficulty,
    promptEn: input.promptEn.trim().slice(0, 500),
    promptAr: (input.promptAr.trim() || input.promptEn.trim()).slice(0, 500),
    optionA: input.optionA.trim().slice(0, 240),
    optionB: input.optionB.trim().slice(0, 240),
    optionC: input.optionC.trim().slice(0, 240),
    optionD: input.optionD.trim().slice(0, 240),
    correctIndex: ([0, 1, 2, 3].includes(input.correctIndex) ? input.correctIndex : 0) as
      | 0
      | 1
      | 2
      | 3,
    explanation: input.explanation.trim().slice(0, 400),
    isActive: Boolean(input.isActive),
  };

  try {
    const ref = doc(db, 'assessmentQuestions', questionId);
    const snap = input.id ? await getDoc(ref) : null;
    if (!snap || !snap.exists()) {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...clean,
      source: 'firestore',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAssessmentQuestion(questionId: string): Promise<void> {
  const path = `assessmentQuestions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'assessmentQuestions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitAssessmentAttempt(params: {
  userUid: string;
  userName: string;
  track: AssessmentTrackId;
  trackTitle: string;
  sessionQuestions: RandomizedSessionQuestion[];
  answersByQuestionId: Record<string, 0 | 1 | 2 | 3 | undefined>;
  durationSeconds: number;
  timeSpentSeconds: number;
}): Promise<{ attempt: AssessmentAttemptDoc; certificate: AssessmentCertificateDoc | null }> {
  const totalQuestions = Math.max(1, params.sessionQuestions.length);
  let correctCount = 0;

  for (const item of params.sessionQuestions) {
    const selected = params.answersByQuestionId[item.question.id];
    if (selected !== undefined && selected === item.question.correctIndex) {
      correctCount += 1;
    }
  }

  const scorePercent = Math.round((correctCount / totalQuestions) * 100);
  const passed = scorePercent >= 70;
  const cefrLevel: CefrLevel =
    params.track === 'ENGLISH_CEFR' ? computeCefrLevel(scorePercent) : 'N/A';

  const attemptId = sanitizeId(
    `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  let certificate: AssessmentCertificateDoc | null = null;
  let certificateId = '';

  if (passed) {
    certificateId = sanitizeId(
      `cert_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    );
    const verificationCode = `BH-${certificateId.slice(-6).toUpperCase()}-${scorePercent}`;
    const issuedDateLabel = new Date().toISOString().slice(0, 10);

    const certPayload: Omit<AssessmentCertificateDoc, 'createdAt'> = {
      id: certificateId,
      verificationCode,
      userUid: params.userUid,
      candidateName: (params.userName.trim() || 'BuildHire Candidate').slice(0, 120),
      track: params.track,
      trackTitle: params.trackTitle.trim().slice(0, 160),
      scorePercent,
      cefrLevel,
      issuedDateLabel,
      status: 'VALID',
    };

    try {
      await setDoc(doc(db, 'assessmentCertificates', certificateId), {
        ...certPayload,
        createdAt: serverTimestamp(),
      });
      certificate = certPayload;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `assessmentCertificates/${certificateId}`);
    }
  }

  const attemptPayload: Omit<AssessmentAttemptDoc, 'createdAt'> = {
    id: attemptId,
    userUid: params.userUid,
    userName: (params.userName.trim() || 'BuildHire Candidate').slice(0, 120),
    track: params.track,
    trackTitle: params.trackTitle.trim().slice(0, 160),
    totalQuestions,
    correctCount,
    scorePercent,
    cefrLevel,
    passed,
    durationSeconds: Math.max(10, Math.round(params.durationSeconds)),
    timeSpentSeconds: Math.max(0, Math.min(7200, Math.round(params.timeSpentSeconds))),
    questionIdsText: params.sessionQuestions.map((s) => s.question.id).join(',').slice(0, 1000),
    certificateId,
  };

  try {
    await setDoc(doc(db, 'assessmentAttempts', attemptId), {
      ...attemptPayload,
      createdAt: serverTimestamp(),
    });
    void recordUserActivity({
      userUid: params.userUid,
      category: 'ASSESSMENT',
      title: `Completed assessment: ${attemptPayload.trackTitle}`,
      detail: `Score: ${scorePercent}% (${correctCount}/${totalQuestions}) · ${passed ? 'Passed' : 'Not passed'}`,
    });
    return { attempt: attemptPayload, certificate };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assessmentAttempts/${attemptId}`);
  }
}

export async function fetchMyAttempts(userUid: string): Promise<AssessmentAttemptDoc[]> {
  const path = `assessmentAttempts?userUid=${userUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'assessmentAttempts'), where('userUid', '==', userUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as AssessmentAttemptDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyCertificates(userUid: string): Promise<AssessmentCertificateDoc[]> {
  const path = `assessmentCertificates?userUid=${userUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'assessmentCertificates'), where('userUid', '==', userUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as AssessmentCertificateDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function verifyCertificateById(
  certificateId: string
): Promise<AssessmentCertificateDoc | null> {
  const cleanId = sanitizeId(certificateId);
  const path = `assessmentCertificates/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'assessmentCertificates', cleanId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as AssessmentCertificateDoc), id: snap.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function revokeCertificate(certificateId: string): Promise<void> {
  const path = `assessmentCertificates/${certificateId}`;
  try {
    await updateDoc(doc(db, 'assessmentCertificates', certificateId), {
      status: 'REVOKED',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function buildDefaultTrackConfigs(): TestTrackConfigDoc[] {
  return SEED_TESTS.map((track) => ({
    ...track,
    questionCount: DEFAULT_ASSESSMENT_QUESTIONS,
    durationMinutes: DEFAULT_ASSESSMENT_MINUTES,
    source: 'default' as const,
  }));
}

export async function fetchTestTrackConfigs(): Promise<TestTrackConfigDoc[]> {
  const path = 'testBank';
  const liveById = new Map<string, Partial<SeedTestTrack>>();

  try {
    const snap = await getDocs(collection(db, 'testBank'));
    for (const d of snap.docs) {
      liveById.set(d.id, d.data() as Partial<SeedTestTrack>);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  return SEED_TESTS.map((base) => {
    const saved = liveById.get(base.id);
    if (!saved) {
      return {
        ...base,
        questionCount: DEFAULT_ASSESSMENT_QUESTIONS,
        durationMinutes: DEFAULT_ASSESSMENT_MINUTES,
        source: 'default',
      };
    }

    return {
      ...base,
      titleEn: typeof saved.titleEn === 'string' && saved.titleEn.trim() ? saved.titleEn : base.titleEn,
      titleAr: typeof saved.titleAr === 'string' && saved.titleAr.trim() ? saved.titleAr : base.titleAr,
      sampleQuestion:
        typeof saved.sampleQuestion === 'string' && saved.sampleQuestion.trim()
          ? saved.sampleQuestion
          : base.sampleQuestion,
      questionCount: clampAssessmentQuestionCount(saved.questionCount),
      durationMinutes: clampAssessmentDurationMinutes(saved.durationMinutes),
      source: 'firestore',
    };
  });
}

export async function saveTestTrackConfig(
  track: SeedTestTrack,
  updates: { questionCount: number; durationMinutes: number }
): Promise<TestTrackConfigDoc> {
  const cleanId = sanitizeId(track.id);
  const path = `testBank/${cleanId}`;
  const cleanQuestions = clampAssessmentQuestionCount(updates.questionCount);
  const cleanMinutes = clampAssessmentDurationMinutes(updates.durationMinutes);

  const payload: SeedTestTrack = {
    id: cleanId,
    slug: track.slug.trim().slice(0, 120),
    track: track.track,
    titleEn: track.titleEn.trim().slice(0, 160),
    titleAr: track.titleAr.trim().slice(0, 160),
    durationMinutes: cleanMinutes,
    questionCount: cleanQuestions,
    sampleQuestion: track.sampleQuestion.trim().slice(0, 400),
  };

  try {
    await setDoc(doc(db, 'testBank', cleanId), payload);
    return {
      ...payload,
      source: 'firestore',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAllTestTrackConfigs(
  tracks: SeedTestTrack[],
  updates: { questionCount: number; durationMinutes: number }
): Promise<TestTrackConfigDoc[]> {
  const cleanQuestions = clampAssessmentQuestionCount(updates.questionCount);
  const cleanMinutes = clampAssessmentDurationMinutes(updates.durationMinutes);
  const batch = writeBatch(db);
  const results: TestTrackConfigDoc[] = [];

  for (const track of tracks) {
    const cleanId = sanitizeId(track.id);
    const payload: SeedTestTrack = {
      id: cleanId,
      slug: track.slug.trim().slice(0, 120),
      track: track.track,
      titleEn: track.titleEn.trim().slice(0, 160),
      titleAr: track.titleAr.trim().slice(0, 160),
      durationMinutes: cleanMinutes,
      questionCount: cleanQuestions,
      sampleQuestion: track.sampleQuestion.trim().slice(0, 400),
    };
    batch.set(doc(db, 'testBank', cleanId), payload);
    results.push({ ...payload, source: 'firestore' });
  }

  try {
    await batch.commit();
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'testBank/batch-config');
  }
}

