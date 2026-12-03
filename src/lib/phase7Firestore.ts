import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { SEED_TALENT } from '../db/seedTalent';
import {
  db,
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
  source: 'firestore' | 'catalog';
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

  try {
    const q = isEmployerOrAdmin
      ? query(collection(db, 'seekerProfiles'), where('privacy', 'in', ['PUBLIC', 'EMPLOYERS_ONLY']))
      : query(collection(db, 'seekerProfiles'), where('privacy', '==', 'PUBLIC'));
    const snap = await getDocs(q);
    liveCards = snap.docs.map((d) => {
      const data = d.data() as SeekerProfileDoc;
      return normalizeToTalentCard(
        {
          uid: data.uid || d.id,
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
          source: 'firestore',
        },
        'firestore'
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const liveUids = new Set(liveCards.map((c) => c.uid));
  const catalogCards = SEED_TALENT.filter((c) => {
    if (liveUids.has(c.uid)) return false;
    if (!isEmployerOrAdmin && c.privacy !== 'PUBLIC') return false;
    return true;
  }).map((c) => normalizeToTalentCard({ ...c, source: 'catalog' }, 'catalog'));

  return [...liveCards, ...catalogCards];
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

  try {
    const ref = doc(db, 'messageThreads', threadId);
    const existing = await getDoc(ref);

    if (!existing.exists()) {
      const threadPayload: Omit<MessageThreadDoc, 'createdAt' | 'updatedAt'> = {
        id: threadId,
        employerUid: sanitizeId(params.employerUid),
        employerName: (params.employerName.trim() || 'BuildHire Employer').slice(0, 120),
        companyName: cleanCompany.length >= 2 ? cleanCompany : 'BuildHire Partner',
        candidateUid: sanitizeId(params.candidateUid),
        candidateName: (params.candidateName.trim() || 'Candidate').slice(0, 120),
        jobId: sanitizeId(params.jobId),
        jobTitle: cleanJobTitle.length >= 2 ? cleanJobTitle : 'Open Construction Role',
        lastMessagePreview: (cleanInitial || 'Started recruitment conversation').slice(0, 240),
        lastSenderUid: params.actorUid,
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

    if (cleanInitial) {
      await sendThreadMessage({
        threadId,
        senderUid: params.actorUid,
        senderName: params.actorName,
        senderRole: params.actorRole,
        body: cleanInitial,
      });
    }

    return { ...(existing.data() as MessageThreadDoc), id: existing.id };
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

export async function sendThreadMessage(params: {
  threadId: string;
  senderUid: string;
  senderName: string;
  senderRole: PrimaryRole;
  body: string;
  skipThreadPreviewUpdate?: boolean;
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
      await updateDoc(doc(db, 'messageThreads', params.threadId), {
        lastMessagePreview: cleanBody.slice(0, 240),
        lastSenderUid: params.senderUid,
        updatedAt: serverTimestamp(),
      });
    }

    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
