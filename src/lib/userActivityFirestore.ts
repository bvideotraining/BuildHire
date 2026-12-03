import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  db,
  recordUserActivity,
  type EmployerCompanyDoc,
  type PrimaryRole,
  type SeekerProfileDoc,
  type SpecializationTrack,
  type UserActivityCategory,
} from './firebase';

export { recordUserActivity, type UserActivityCategory };

export interface UserActivityLogDoc {
  id: string;
  userUid: string;
  actorUid: string;
  category: UserActivityCategory;
  title: string;
  detail: string;
  createdAt?: Timestamp;
}

export type UserActivitySource =
  | 'activity_log'
  | 'profile'
  | 'application'
  | 'resume'
  | 'job'
  | 'assessment'
  | 'share'
  | 'audit';

export interface UserActivityTimelineItem {
  id: string;
  category: UserActivityCategory;
  title: string;
  detail: string;
  actorUid: string;
  timestampMs: number;
  dateLabel: string;
  source: UserActivitySource;
}

export interface ActivityTargetUser {
  uid: string;
  displayName: string;
  primaryRole: PrimaryRole;
  specialization: SpecializationTrack;
  locale: string;
  accountStatus?: string;
  email?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ActivityAuditRecord {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface UserDetailsActivityBundle {
  items: UserActivityTimelineItem[];
  seekerProfile: SeekerProfileDoc | null;
  employerCompanies: EmployerCompanyDoc[];
}

function toMillis(ts?: Timestamp | null): number {
  if (!ts || typeof ts.toMillis !== 'function') return 0;
  return ts.toMillis();
}

function formatTimestampLabel(ms: number): string {
  if (!ms) return 'Recorded on file';
  try {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  } catch {
    return 'Recorded on file';
  }
}

export async function fetchUserActivityLog(
  targetUser: ActivityTargetUser,
  existingAuditLogs: ActivityAuditRecord[] = []
): Promise<UserDetailsActivityBundle> {
  const uid = targetUser.uid;

  const [
    activitySnap,
    seekerSnap,
    companiesSnap,
    applicationsSnap,
    resumesSnap,
    jobsSnap,
    attemptsSnap,
    sharesSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'userActivityLogs'), where('userUid', '==', uid))).catch(() => null),
    getDoc(doc(db, 'seekerProfiles', uid)).catch(() => null),
    getDocs(query(collection(db, 'employerCompanies'), where('ownerUid', '==', uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'applications'), where('applicantUid', '==', uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'resumes'), where('ownerUid', '==', uid))).catch(() => null),
    getDocs(query(collection(db, 'jobs'), where('ownerUid', '==', uid))).catch(() => null),
    getDocs(query(collection(db, 'assessmentAttempts'), where('userUid', '==', uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'shareEvents'), where('actorUid', '==', uid))).catch(() => null),
  ]);

  const directEvents: UserActivityTimelineItem[] = (activitySnap?.docs ?? []).map((d) => {
    const data = d.data() as UserActivityLogDoc;
    const ms = toMillis(data.createdAt);
    return {
      id: `act:${d.id}`,
      category: data.category,
      title: data.title,
      detail: data.detail || '',
      actorUid: data.actorUid || uid,
      timestampMs: ms,
      dateLabel: formatTimestampLabel(ms),
      source: 'activity_log',
    };
  });

  const hasMatchingDirectEvent = (category: UserActivityCategory, timestampMs: number) =>
    directEvents.some(
      (ev) =>
        ev.category === category &&
        timestampMs > 0 &&
        ev.timestampMs > 0 &&
        Math.abs(ev.timestampMs - timestampMs) < 120_000
    );

  const items: UserActivityTimelineItem[] = [...directEvents];

  const createdMs = toMillis(targetUser.createdAt);
  const updatedMs = toMillis(targetUser.updatedAt);
  if (createdMs > 0) {
    items.push({
      id: `user-created:${uid}`,
      category: 'ACCOUNT_SECURITY',
      title: 'Account registered & verified',
      detail: `Role: ${targetUser.primaryRole} · Specialization: ${targetUser.specialization}`,
      actorUid: uid,
      timestampMs: createdMs,
      dateLabel: formatTimestampLabel(createdMs),
      source: 'profile',
    });
  }
  if (updatedMs > createdMs + 5_000 && !hasMatchingDirectEvent('PROFILE_UPDATE', updatedMs)) {
    items.push({
      id: `user-updated:${uid}`,
      category: 'PROFILE_UPDATE',
      title: 'Account profile synchronized',
      detail: `${targetUser.displayName} (${targetUser.primaryRole}) · Locale ${targetUser.locale.toUpperCase()}`,
      actorUid: uid,
      timestampMs: updatedMs,
      dateLabel: formatTimestampLabel(updatedMs),
      source: 'profile',
    });
  }

  let seekerProfile: SeekerProfileDoc | null = null;
  if (seekerSnap && seekerSnap.exists()) {
    seekerProfile = seekerSnap.data() as SeekerProfileDoc;
    const ms = toMillis(seekerProfile.updatedAt) || toMillis(seekerProfile.createdAt);
    if (!hasMatchingDirectEvent('PROFILE_UPDATE', ms)) {
      items.push({
        id: `seeker:${uid}`,
        category: 'PROFILE_UPDATE',
        title: 'Candidate profile updated',
        detail: `${seekerProfile.headline} · ${seekerProfile.city} · ${seekerProfile.completenessScore}% complete`,
        actorUid: uid,
        timestampMs: ms,
        dateLabel: formatTimestampLabel(ms),
        source: 'profile',
      });
    }
  }

  const employerCompanies: EmployerCompanyDoc[] = (companiesSnap?.docs ?? []).map((d) => ({
    ...(d.data() as EmployerCompanyDoc),
    id: d.id,
  }));
  for (const company of employerCompanies) {
    const ms = toMillis(company.updatedAt) || toMillis(company.createdAt);
    if (!hasMatchingDirectEvent('PROFILE_UPDATE', ms)) {
      items.push({
        id: `company:${company.id}`,
        category: 'PROFILE_UPDATE',
        title: `Employer company profile (${company.verificationStatus})`,
        detail: `${company.name} · ${company.industrySector} · ${company.headquarters}`,
        actorUid: uid,
        timestampMs: ms,
        dateLabel: formatTimestampLabel(ms),
        source: 'profile',
      });
    }
  }

  for (const d of applicationsSnap?.docs ?? []) {
    const app = d.data() as {
      jobTitle?: string;
      companyName?: string;
      status?: string;
      expectedSalary?: number;
      createdAt?: Timestamp;
      updatedAt?: Timestamp;
    };
    const ms = toMillis(app.updatedAt) || toMillis(app.createdAt);
    if (!hasMatchingDirectEvent('JOB_APPLICATION', ms)) {
      items.push({
        id: `app:${d.id}`,
        category: 'JOB_APPLICATION',
        title: `Applied to ${app.jobTitle || 'Job Posting'}`,
        detail: `${app.companyName || 'Employer'} · Status: ${app.status || 'SUBMITTED'}${
          app.expectedSalary ? ` · Expected: L.E. ${app.expectedSalary.toLocaleString()}` : ''
        }`,
        actorUid: uid,
        timestampMs: ms,
        dateLabel: formatTimestampLabel(ms),
        source: 'application',
      });
    }
  }

  for (const d of resumesSnap?.docs ?? []) {
    const res = d.data() as {
      versionName?: string;
      fileName?: string;
      atsScore?: number;
      createdAt?: Timestamp;
      updatedAt?: Timestamp;
    };
    const ms = toMillis(res.updatedAt) || toMillis(res.createdAt);
    if (!hasMatchingDirectEvent('RESUME_UPDATE', ms)) {
      items.push({
        id: `res:${d.id}`,
        category: 'RESUME_UPDATE',
        title: `Saved resume version: ${res.versionName || 'Resume'}`,
        detail: `${res.fileName || 'CV'} · ATS Score: ${res.atsScore ?? 0}%`,
        actorUid: uid,
        timestampMs: ms,
        dateLabel: formatTimestampLabel(ms),
        source: 'resume',
      });
    }
  }

  for (const d of jobsSnap?.docs ?? []) {
    const job = d.data() as {
      title?: string;
      companyName?: string;
      siteLocation?: string;
      status?: string;
      createdAt?: Timestamp;
      updatedAt?: Timestamp;
    };
    const ms = toMillis(job.updatedAt) || toMillis(job.createdAt);
    if (!hasMatchingDirectEvent('JOB_POST', ms)) {
      items.push({
        id: `job:${d.id}`,
        category: 'JOB_POST',
        title: `Managed job post: ${job.title || d.id}`,
        detail: `${job.companyName || 'Company'} · ${job.siteLocation || 'Egypt'} · ${job.status || 'DRAFT'}`,
        actorUid: uid,
        timestampMs: ms,
        dateLabel: formatTimestampLabel(ms),
        source: 'job',
      });
    }
  }

  for (const d of attemptsSnap?.docs ?? []) {
    const att = d.data() as {
      trackTitle?: string;
      scorePercent?: number;
      passed?: boolean;
      cefrLevel?: string;
      createdAt?: Timestamp;
    };
    const ms = toMillis(att.createdAt);
    if (!hasMatchingDirectEvent('ASSESSMENT', ms)) {
      items.push({
        id: `att:${d.id}`,
        category: 'ASSESSMENT',
        title: `Completed assessment: ${att.trackTitle || 'Technical Track'}`,
        detail: `Score: ${att.scorePercent ?? 0}% · ${att.passed ? 'Passed' : 'Not passed'}${
          att.cefrLevel && att.cefrLevel !== 'N/A' ? ` · CEFR ${att.cefrLevel}` : ''
        }`,
        actorUid: uid,
        timestampMs: ms,
        dateLabel: formatTimestampLabel(ms),
        source: 'assessment',
      });
    }
  }

  for (const d of sharesSnap?.docs ?? []) {
    const share = d.data() as {
      platform?: string;
      jobId?: string;
      createdAt?: Timestamp;
    };
    const ms = toMillis(share.createdAt);
    items.push({
      id: `share:${d.id}`,
      category: 'JOB_POST',
      title: `Shared job posting via ${share.platform || 'SOCIAL'}`,
      detail: `Job ID: ${share.jobId || '-'}`,
      actorUid: uid,
      timestampMs: ms,
      dateLabel: formatTimestampLabel(ms),
      source: 'share',
    });
  }

  for (const log of existingAuditLogs) {
    if (log.targetId !== uid && log.actorUid !== uid) continue;
    const ms = toMillis(log.createdAt);
    const isPasswordResetAudit =
      log.summary.toLowerCase().includes('password reset') &&
      hasMatchingDirectEvent('PASSWORD_RESET', ms);
    if (isPasswordResetAudit) continue;

    items.push({
      id: `audit:${log.id}`,
      category: log.summary.toLowerCase().includes('password reset')
        ? 'PASSWORD_RESET'
        : 'ACCOUNT_SECURITY',
      title: `Admin governance: ${log.action}`,
      detail: `${log.summary} (by ${log.actorName})`,
      actorUid: log.actorUid,
      timestampMs: ms,
      dateLabel: formatTimestampLabel(ms),
      source: 'audit',
    });
  }

  items.sort((a, b) => b.timestampMs - a.timestampMs);

  return {
    items,
    seekerProfile,
    employerCompanies,
  };
}
