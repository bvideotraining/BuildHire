import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { SEED_TALENT } from '../db/seedTalent';
import {
  db,
  fetchCatalogModerationConfig,
  handleFirestoreError,
  OperationType,
  type AvailabilityStatus,
  type PrimaryRole,
  type ProfilePrivacy,
  type SeekerProfileDoc,
  type SpecializationTrack,
} from './firebase';
import {
  notifyCandidateJobInvitation,
  type NotificationDispatchOutcome,
} from './notificationService';
import type { EmailLocale } from './emailTemplates';

import type { StructuredExperienceEntry } from './resumeProfileBuilder';
import { generateDefaultProfileSlug, sanitizeCustomProfileSlug } from './publicProfile';
import type { EmployerResumeDoc } from './resumeBankFirestore';
import type { ResumeBankExtractionRow } from './resumeBankSheet';
import {
  mapManualResumeToTalentCard,
  sortManualResumesNewestFirst,
} from './manualTalentMapper';

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED';

export interface TalentProfileCard {
  uid: string;
  displayName: string;
  headline: string;
  jobTitle?: string;
  profileImageUrl?: string;
  specialization: SpecializationTrack;
  yearsExperience: number;
  city: string;
  linkedinUrl?: string;
  availability: AvailabilityStatus;
  willingToRelocate: boolean;
  remoteSiteOk: boolean;
  shiftWorkOk: boolean;
  privacy: ProfilePrivacy;
  completenessScore: number;
  certifications: string[];
  skills: string[];
  certificationsText: string;
  skillsText: string;
  summary?: string;
  coreCompetenciesText?: string;
  experienceText?: string;
  experienceEntries?: StructuredExperienceEntry[];
  educationText?: string;
  languagesText?: string;
  computerSkillsText?: string;
  softSkillsText?: string;
  technicalSkillsText?: string;
  resumeTemplateId?: string;
  profileSlug?: string;
  profileThemeId?: string;
  source: 'firestore' | 'catalog' | 'manual_resume_bank';
  manualResumeDoc?: EmployerResumeDoc;
  manualExtractionRow?: ResumeBankExtractionRow | null;
  phoneNo?: string;
  dateOfBirth?: string;
  ageDisplay?: string;
  area?: string;
  cityRaw?: string;
  englishLevel?: string;
  companyTag?: string;
  uploadedByName?: string;
  sourceFileName?: string;
  educationDegree?: string;
  universityName?: string;
  educationMajor?: string;
  graduationYear?: string;
  coursesText?: string;
  dutiesText?: string;
  achievementsText?: string;
  extractedPreviewText?: string;
}

export interface JobInvitationDoc {
  id: string;
  employerUid: string;
  employerName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  candidateSpecialization: string;
  jobId: string;
  jobTitle: string;
  message: string;
  status: InvitationStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MessageThreadDoc {
  id: string;
  employerUid: string;
  employerName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  lastMessagePreview: string;
  lastSenderUid: string;
  employerUnreadCount?: number;
  candidateUnreadCount?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ThreadMessageDoc {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  senderRole: PrimaryRole;
  body: string;
  createdAt?: Timestamp;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `id-${Date.now().toString(36)}`;
}

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeToTalentCard(
  profile: Omit<TalentProfileCard, 'certifications' | 'skills'>,
  source: 'firestore' | 'catalog'
): TalentProfileCard {
  return {
    ...profile,
    certifications: splitCsv(profile.certificationsText),
    skills: splitCsv(profile.skillsText),
    source,
  };
}

export async function fetchTalentDirectory(isEmployerOrAdmin: boolean): Promise<TalentProfileCard[]> {
  const path = 'seekerProfiles';
  let liveCards: TalentProfileCard[] = [];
  let catalogModeration = { hiddenSeekerUids: [] as string[], deletedSeekerUids: [] as string[] };

  try {
    const q = isEmployerOrAdmin
      ? query(collection(db, 'seekerProfiles'), where('privacy', 'in', ['PUBLIC', 'EMPLOYERS_ONLY']))
      : query(collection(db, 'seekerProfiles'), where('privacy', '==', 'PUBLIC'));
    const [snap, modConfig] = await Promise.all([
      getDocs(q),
      fetchCatalogModerationConfig(),
    ]);
    catalogModeration = modConfig;
    const deletedSet = new Set(modConfig.deletedSeekerUids);
    liveCards = snap.docs
      .map((d) => ({ id: d.id, data: d.data() as SeekerProfileDoc }))
      .filter(({ id, data }) => {
        const uid = data.uid || id;
        return data.moderationStatus !== 'SUSPENDED' && !deletedSet.has(uid);
      })
      .map(({ id, data }) =>
        normalizeToTalentCard(
          {
            uid: data.uid || id,
            displayName: data.displayName,
            headline: data.headline,
            jobTitle: data.jobTitle,
            profileImageUrl: data.profileImageUrl,
            specialization: data.specialization,
            yearsExperience: data.yearsExperience,
            city: data.city,
            linkedinUrl: data.linkedinUrl,
            availability: data.availability,
            willingToRelocate: Boolean(data.willingToRelocate),
            remoteSiteOk: Boolean(data.remoteSiteOk),
            shiftWorkOk: Boolean(data.shiftWorkOk),
            privacy: data.privacy,
            completenessScore: data.completenessScore,
            certificationsText: data.certificationsText,
            skillsText: data.skillsText,
            summary: data.summary,
            coreCompetenciesText: data.coreCompetenciesText,
            experienceText: data.experienceText,
            experienceEntries: data.experienceEntries,
            educationText: data.educationText,
            languagesText: data.languagesText,
            computerSkillsText: data.computerSkillsText,
            softSkillsText: data.softSkillsText,
            technicalSkillsText: data.technicalSkillsText,
            resumeTemplateId: data.resumeTemplateId,
            profileSlug:
              sanitizeCustomProfileSlug(data.profileSlug) ||
              generateDefaultProfileSlug(data.displayName, data.uid || id),
            profileThemeId: data.profileThemeId,
            source: 'firestore',
          },
          'firestore'
        )
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  let manualCards: TalentProfileCard[] = [];
  if (isEmployerOrAdmin) {
    try {
      const [empSnap, extSnap] = await Promise.all([
        getDocs(collection(db, 'employerResumes')),
        getDocs(
          query(
            collection(db, 'resumeBankExtractions'),
            where('sourceSection', '==', 'EMPLOYER_UPLOADS')
          )
        ).catch(() => null),
      ]);

      const extractionBySourceId = new Map<string, ResumeBankExtractionRow>();
      const extractionById = new Map<string, ResumeBankExtractionRow>();
      if (extSnap) {
        for (const d of extSnap.docs) {
          const raw = d.data() as ResumeBankExtractionRow;
          const row: ResumeBankExtractionRow = { ...raw, id: d.id };
          if (row.sourceResumeId) {
            extractionBySourceId.set(row.sourceResumeId, row);
          }
          extractionById.set(d.id, row);
        }
      }

      const empDocs = sortManualResumesNewestFirst(
        empSnap.docs.map((d) => ({ ...(d.data() as EmployerResumeDoc), id: d.id }))
      );

      manualCards = empDocs.map((empDoc) => {
        const linkedExt =
          extractionBySourceId.get(empDoc.id) ??
          extractionById.get(`rbk_emp_${empDoc.id}`) ??
          null;
        return mapManualResumeToTalentCard(empDoc, linkedExt);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'employerResumes');
    }
  }

  const liveUids = new Set(liveCards.map((c) => c.uid));
  const blockedCatalogUids = new Set([
    ...catalogModeration.hiddenSeekerUids,
    ...catalogModeration.deletedSeekerUids,
  ]);
  const catalogCards = SEED_TALENT.filter((c) => {
    if (liveUids.has(c.uid)) return false;
    if (blockedCatalogUids.has(c.uid)) return false;
    if (!isEmployerOrAdmin && c.privacy !== 'PUBLIC') return false;
    return true;
  }).map((c) =>
    normalizeToTalentCard(
      {
        ...c,
        profileSlug: generateDefaultProfileSlug(c.displayName, c.uid),
        profileThemeId: 'cobalt-horizon',
        source: 'catalog',
      },
      'catalog'
    )
  );

  return [...liveCards, ...manualCards, ...catalogCards];
}

export async function sendJobInvitation(params: {
  employerUid: string;
  employerName: string;
  companyName: string;
  candidate: TalentProfileCard;
  candidateEmail?: string;
  jobId: string;
  jobTitle: string;
  message: string;
  locale?: EmailLocale;
}): Promise<JobInvitationDoc & { notificationOutcome?: NotificationDispatchOutcome }> {
  const invitationId = sanitizeId(
    `inv_${params.employerUid}_${params.candidate.uid}_${params.jobId}`
  );
  const path = `jobInvitations/${invitationId}`;

  const cleanCompany = params.companyName.trim().slice(0, 140);
  const cleanJobTitle = params.jobTitle.trim().slice(0, 180);

  const payload = {
    id: invitationId,
    employerUid: params.employerUid,
    employerName: (params.employerName.trim() || 'BuildHire Employer').slice(0, 120),
    companyName: cleanCompany.length >= 2 ? cleanCompany : 'BuildHire Partner',
    candidateUid: sanitizeId(params.candidate.uid),
    candidateName: (params.candidate.displayName.trim() || 'Candidate').slice(0, 120),
    candidateSpecialization: params.candidate.specialization.slice(0, 60),
    jobId: sanitizeId(params.jobId),
    jobTitle: cleanJobTitle.length >= 2 ? cleanJobTitle : 'Construction Role',
    message: params.message.trim().slice(0, 600),
    status: 'PENDING' as InvitationStatus,
  };

  let savedDoc: JobInvitationDoc;
  try {
    const ref = doc(db, 'jobInvitations', invitationId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        message: payload.message,
        status: 'PENDING',
        updatedAt: serverTimestamp(),
      });
      savedDoc = {
        ...(existing.data() as JobInvitationDoc),
        message: payload.message,
        status: 'PENDING',
      };
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      savedDoc = payload;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  const notificationOutcome = await notifyCandidateJobInvitation({
    employerUid: payload.employerUid,
    employerName: payload.employerName,
    companyName: payload.companyName,
    candidateUid: payload.candidateUid,
    candidateName: payload.candidateName,
    candidateSpecialization: payload.candidateSpecialization,
    candidateEmail: params.candidateEmail,
    jobId: payload.jobId,
    jobTitle: payload.jobTitle,
    invitationMessage: payload.message,
    locale: params.locale,
  });

  return {
    ...savedDoc,
    notificationOutcome,
  };
}

export async function fetchEmployerInvitations(employerUid: string): Promise<JobInvitationDoc[]> {
  const path = `jobInvitations?employerUid=${employerUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'jobInvitations'), where('employerUid', '==', employerUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as JobInvitationDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCandidateInvitations(candidateUid: string): Promise<JobInvitationDoc[]> {
  const path = `jobInvitations?candidateUid=${candidateUid}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'jobInvitations'), where('candidateUid', '==', candidateUid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as JobInvitationDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeEmployerInvitations(
  employerUid: string,
  onData: (invitations: JobInvitationDoc[]) => void
): Unsubscribe {
  const path = `jobInvitations?employerUid=${employerUid}`;
  const q = query(collection(db, 'jobInvitations'), where('employerUid', '==', employerUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as JobInvitationDoc), id: d.id }))
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCandidateInvitations(
  candidateUid: string,
  onData: (invitations: JobInvitationDoc[]) => void
): Unsubscribe {
  const path = `jobInvitations?candidateUid=${candidateUid}`;
  const q = query(collection(db, 'jobInvitations'), where('candidateUid', '==', candidateUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as JobInvitationDoc), id: d.id }))
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function respondToInvitation(
  invitationId: string,
  status: 'ACCEPTED' | 'DECLINED'
): Promise<void> {
  const path = `jobInvitations/${invitationId}`;
  try {
    await updateDoc(doc(db, 'jobInvitations', invitationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createOrOpenMessageThread(params: {
  employerUid: string;
  employerName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  actorUid: string;
  actorName: string;
  actorRole: PrimaryRole;
  initialBody?: string;
}): Promise<MessageThreadDoc> {
  const threadId = sanitizeId(
    `thr_${params.employerUid}_${params.candidateUid}_${params.jobId}`
  );
  const path = `messageThreads/${threadId}`;

  const cleanCompany = params.companyName.trim().slice(0, 140);
  const cleanJobTitle = params.jobTitle.trim().slice(0, 180);
  const cleanInitial = (params.initialBody || '').trim().slice(0, 1500);
  const cleanEmployerUid = sanitizeId(params.employerUid);
  const cleanCandidateUid = sanitizeId(params.candidateUid);

  try {
    const ref = doc(db, 'messageThreads', threadId);
    const existing = await getDoc(ref);

    if (!existing.exists()) {
      const actorIsEmployer = params.actorUid === cleanEmployerUid;
      const threadPayload: Omit<MessageThreadDoc, 'createdAt' | 'updatedAt'> = {
        id: threadId,
        employerUid: cleanEmployerUid,
        employerName: (params.employerName.trim() || 'BuildHire Employer').slice(0, 120),
        companyName: cleanCompany.length >= 2 ? cleanCompany : 'BuildHire Partner',
        candidateUid: cleanCandidateUid,
        candidateName: (params.candidateName.trim() || 'Candidate').slice(0, 120),
        jobId: sanitizeId(params.jobId),
        jobTitle: cleanJobTitle.length >= 2 ? cleanJobTitle : 'Open Construction Role',
        lastMessagePreview: (cleanInitial || 'Started recruitment conversation').slice(0, 240),
        lastSenderUid: params.actorUid,
        employerUnreadCount: cleanInitial && !actorIsEmployer ? 1 : 0,
        candidateUnreadCount: cleanInitial && actorIsEmployer ? 1 : 0,
      };

      await setDoc(ref, {
        ...threadPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (cleanInitial) {
        await sendThreadMessage({
          threadId,
          senderUid: params.actorUid,
          senderName: params.actorName,
          senderRole: params.actorRole,
          body: cleanInitial,
          skipThreadPreviewUpdate: true,
        });
      }

      return threadPayload;
    }

    const existingThread = { ...(existing.data() as MessageThreadDoc), id: existing.id };
    if (cleanInitial) {
      await sendThreadMessage({
        threadId,
        senderUid: params.actorUid,
        senderName: params.actorName,
        senderRole: params.actorRole,
        body: cleanInitial,
        thread: existingThread,
      });
    }

    return existingThread;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchMyMessageThreads(
  uid: string,
  role: PrimaryRole | null
): Promise<MessageThreadDoc[]> {
  const path = 'messageThreads';
  try {
    const results = new Map<string, MessageThreadDoc>();

    if (role === 'EMPLOYER' || role === 'ADMIN') {
      const empSnap = await getDocs(
        query(collection(db, 'messageThreads'), where('employerUid', '==', uid))
      );
      empSnap.docs.forEach((d) =>
        results.set(d.id, { ...(d.data() as MessageThreadDoc), id: d.id })
      );
    }

    if (role === 'JOB_SEEKER' || role === 'ADMIN') {
      const candSnap = await getDocs(
        query(collection(db, 'messageThreads'), where('candidateUid', '==', uid))
      );
      candSnap.docs.forEach((d) =>
        results.set(d.id, { ...(d.data() as MessageThreadDoc), id: d.id })
      );
    }

    return Array.from(results.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeMyMessageThreads(
  uid: string,
  role: PrimaryRole | null,
  onData: (threads: MessageThreadDoc[]) => void
): Unsubscribe {
  const path = 'messageThreads';
  const empMap = new Map<string, MessageThreadDoc>();
  const candMap = new Map<string, MessageThreadDoc>();
  const unsubs: Unsubscribe[] = [];

  const emitMerged = () => {
    const merged = new Map<string, MessageThreadDoc>();
    empMap.forEach((v, k) => merged.set(k, v));
    candMap.forEach((v, k) => merged.set(k, v));
    const sorted = Array.from(merged.values()).sort(
      (a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)
    );
    onData(sorted);
  };

  if (role === 'EMPLOYER' || role === 'ADMIN') {
    const empQ = query(collection(db, 'messageThreads'), where('employerUid', '==', uid));
    unsubs.push(
      onSnapshot(
        empQ,
        (snap) => {
          empMap.clear();
          snap.docs.forEach((d) =>
            empMap.set(d.id, { ...(d.data() as MessageThreadDoc), id: d.id })
          );
          emitMerged();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      )
    );
  }

  if (role === 'JOB_SEEKER' || role === 'ADMIN') {
    const candQ = query(collection(db, 'messageThreads'), where('candidateUid', '==', uid));
    unsubs.push(
      onSnapshot(
        candQ,
        (snap) => {
          candMap.clear();
          snap.docs.forEach((d) =>
            candMap.set(d.id, { ...(d.data() as MessageThreadDoc), id: d.id })
          );
          emitMerged();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      )
    );
  }

  if (unsubs.length === 0) {
    onData([]);
  }

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export async function fetchThreadMessages(threadId: string): Promise<ThreadMessageDoc[]> {
  const path = `messageThreads/${threadId}/messages`;
  try {
    const snap = await getDocs(
      query(collection(db, 'messageThreads', threadId, 'messages'), orderBy('createdAt', 'asc'))
    );
    return snap.docs.map((d) => ({ ...(d.data() as ThreadMessageDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeThreadMessages(
  threadId: string,
  onData: (messages: ThreadMessageDoc[]) => void
): Unsubscribe {
  const path = `messageThreads/${threadId}/messages`;
  const q = query(
    collection(db, 'messageThreads', threadId, 'messages'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as ThreadMessageDoc), id: d.id })));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function markThreadAsRead(
  threadId: string,
  readerRole: 'EMPLOYER' | 'CANDIDATE'
): Promise<void> {
  const path = `messageThreads/${threadId}`;
  try {
    await updateDoc(doc(db, 'messageThreads', threadId), {
      [readerRole === 'EMPLOYER' ? 'employerUnreadCount' : 'candidateUnreadCount']: 0,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendThreadMessage(params: {
  threadId: string;
  senderUid: string;
  senderName: string;
  senderRole: PrimaryRole;
  body: string;
  skipThreadPreviewUpdate?: boolean;
  thread?: Pick<MessageThreadDoc, 'employerUid' | 'candidateUid'>;
}): Promise<ThreadMessageDoc> {
  const messageId = sanitizeId(
    `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `messageThreads/${params.threadId}/messages/${messageId}`;
  const cleanBody = params.body.trim().slice(0, 1500);
  if (!cleanBody) {
    throw new Error('Message cannot be empty.');
  }

  const payload: Omit<ThreadMessageDoc, 'createdAt'> = {
    id: messageId,
    threadId: sanitizeId(params.threadId),
    senderUid: params.senderUid,
    senderName: (params.senderName.trim() || 'BuildHire User').slice(0, 120),
    senderRole: params.senderRole,
    body: cleanBody,
  };

  try {
    await setDoc(doc(db, 'messageThreads', params.threadId, 'messages', messageId), {
      ...payload,
      createdAt: serverTimestamp(),
    });

    if (!params.skipThreadPreviewUpdate) {
      let threadMeta = params.thread;
      if (!threadMeta) {
        const snap = await getDoc(doc(db, 'messageThreads', params.threadId));
        if (snap.exists()) {
          threadMeta = snap.data() as MessageThreadDoc;
        }
      }

      const senderIsEmployer =
        threadMeta ? params.senderUid === threadMeta.employerUid : params.senderRole === 'EMPLOYER';

      await updateDoc(doc(db, 'messageThreads', params.threadId), {
        lastMessagePreview: cleanBody.slice(0, 240),
        lastSenderUid: params.senderUid,
        ...(senderIsEmployer
          ? { employerUnreadCount: 0, candidateUnreadCount: increment(1) }
          : { candidateUnreadCount: 0, employerUnreadCount: increment(1) }),
        updatedAt: serverTimestamp(),
      });
    }

    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
