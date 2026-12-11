import { sendPasswordResetEmail } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  SEED_CMS_BLOCKS,
  SEED_PENDING_EMPLOYERS,
  SEED_PLATFORM_METRICS,
  type CmsSectionType,
  type CmsStatus,
  type SeedCmsBlock,
  type SeedPlatformMetric,
} from '../db/seedAdminData';
import { SEED_JOBS } from '../db/seedData';
import {
  auth,
  db,
  fetchCatalogModerationConfig,
  handleFirestoreError,
  OperationType,
  recordUserActivity,
  type AvailabilityStatus,
  type EmployerCompanyDoc,
  type PrimaryRole,
  type ProfilePrivacy,
  type SeekerProfileDoc,
  type SpecializationTrack,
  type UserPublicDoc,
  type VerificationStatus,
} from './firebase';
import {
  buildReactivatedProfilePatch,
  buildSuspendedProfilePatch,
  computeSeekerProfileCompleteness,
  isCatalogSeekerUid,
  joinAdminSeekerProfiles,
  mergeCatalogModerationIds,
  type AdminSeekerProfileItem,
  type SeekerModerationStatus,
} from './seekerModeration';
import { sanitizeLinkedinProfileUrl } from './resumeProfileBuilder';
import { generateDefaultProfileSlug, sanitizeCustomProfileSlug } from './publicProfile';
import {
  computeAdminSyncPlan,
  shouldGrantAdminRecord,
  type PendingRoleChange,
} from './roleSync';
import { isCatalogJobId, mergeDeletedJobIds } from './jobModeration';
import type { JobDoc, JobStatus } from './jobsFirestore';

export type UserAccountStatus = 'ACTIVE' | 'SUSPENDED';

export interface AdminUserRecord extends UserPublicDoc {
  accountStatus?: UserAccountStatus;
  email?: string;
}

export type AuditActionType =
  | 'USER_ROLE_UPDATED'
  | 'USER_STATUS_CHANGED'
  | 'EMPLOYER_VERIFIED'
  | 'EMPLOYER_REJECTED'
  | 'JOB_MODERATED'
  | 'JOB_DELETED'
  | 'SEEKER_PROFILE_MODERATED'
  | 'SEEKER_PROFILE_DELETED'
  | 'CMS_UPDATED'
  | 'QUESTION_PUBLISHED'
  | 'CERTIFICATE_REVOKED'
  | 'METRICS_SEEDED'
  | 'SETTINGS_UPDATED'
  | 'RBAC_UPDATED'
  | 'SYSTEM_DATA_RESET';

export type AuditSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface AuditLogDoc {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: PrimaryRole;
  action: AuditActionType;
  targetCollection: string;
  targetId: string;
  summary: string;
  severity: AuditSeverity;
  createdAt?: Timestamp;
}

export interface CmsBlockDoc extends SeedCmsBlock {
  updatedByUid: string;
  source: 'firestore' | 'catalog';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlatformMetricDoc extends SeedPlatformMetric {
  source: 'firestore' | 'catalog';
  updatedAt?: Timestamp;
}

export type AdminSeekerProfileRecord = AdminSeekerProfileItem;

export interface AdminDashboardSnapshot {
  users: AdminUserRecord[];
  employers: EmployerCompanyDoc[];
  jobs: JobDoc[];
  seekerProfiles: AdminSeekerProfileRecord[];
  applicationsCount: number;
  certificatesCount: number;
  auditLogs: AuditLogDoc[];
  cmsBlocks: CmsBlockDoc[];
  metrics: PlatformMetricDoc[];
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `adm-${Date.now().toString(36)}`;
}

export async function recordAuditLog(params: {
  actorUid: string;
  actorName: string;
  actorRole: PrimaryRole;
  action: AuditActionType;
  targetCollection: string;
  targetId: string;
  summary: string;
  severity?: AuditSeverity;
}): Promise<AuditLogDoc> {
  const logId = sanitizeId(
    `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const payload: Omit<AuditLogDoc, 'createdAt'> = {
    id: logId,
    actorUid: params.actorUid,
    actorName: (params.actorName.trim() || 'Platform Admin').slice(0, 120),
    actorRole: params.actorRole,
    action: params.action,
    targetCollection: params.targetCollection.slice(0, 60),
    targetId: params.targetId.slice(0, 128),
    summary: params.summary.trim().slice(0, 400),
    severity: params.severity ?? 'INFO',
  };

  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${logId}`);
  }
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardSnapshot> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Verified administrator sign-in is required to load admin dashboard data.');
  }

  try {
    const tokenResult = await currentUser.getIdTokenResult();
    if (tokenResult.claims.email_verified !== true) {
      await currentUser.getIdToken(true);
    }
  } catch {
    // Proceed only if user is still signed in below
  }

  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Administrator session ended before loading dashboard data.');
  }

  try {
    const [
      usersSnap,
      employersSnap,
      jobsSnap,
      seekersSnap,
      catalogMod,
      appsSnap,
      certsSnap,
      logsSnap,
      cmsSnap,
      metricsSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'employerCompanies')),
      getDocs(collection(db, 'jobs')),
      getDocs(collection(db, 'seekerProfiles')),
      fetchCatalogModerationConfig(),
      getDocs(collection(db, 'applications')),
      getDocs(collection(db, 'assessmentCertificates')),
      getDocs(collection(db, 'auditLogs')),
      getDocs(collection(db, 'cmsContent')),
      getDocs(collection(db, 'platformMetrics')),
    ]);

    const rawUsers = usersSnap.docs.map((d) => ({
      ...(d.data() as AdminUserRecord),
      uid: d.id,
    }));

    const users: AdminUserRecord[] = await Promise.all(
      rawUsers.map(async (u) => {
        try {
          const privSnap = await getDoc(doc(db, 'users', u.uid, 'private', 'account'));
          if (privSnap.exists()) {
            const privData = privSnap.data() as { email?: string };
            if (privData.email) {
              return { ...u, email: privData.email };
            }
          }
        } catch {
          // Non-blocking if private doc is not yet created
        }
        return u;
      })
    );

    const employers = employersSnap.docs.map((d) => ({
      ...(d.data() as EmployerCompanyDoc),
      id: d.id,
    }));

    const deletedJobIds = new Set(catalogMod.deletedJobIds);
    const pausedJobIds = new Set(catalogMod.pausedJobIds);
    const seedById = new Map(SEED_JOBS.map((j) => [j.id, j]));
    const liveJobs: JobDoc[] = jobsSnap.docs
      .filter((d) => !deletedJobIds.has(d.id))
      .map((d) => {
        const data = d.data() as Omit<JobDoc, 'source'>;
        const seedMatch = seedById.get(d.id);
        if (seedMatch && (data.country !== 'EG' || data.salaryCurrency === 'USD')) {
          return {
            ...seedMatch,
            ownerUid: data.ownerUid || 'seed-catalog',
            status: data.status ?? seedMatch.status,
            isUrgent: data.isUrgent ?? seedMatch.isUrgent,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
            source: 'firestore',
          };
        }
        return {
          ...data,
          id: d.id,
          country: data.country || 'EG',
          salaryCurrency:
            !data.salaryCurrency || data.salaryCurrency === 'USD' ? 'L.E.' : data.salaryCurrency,
          source: 'firestore',
        };
      });
    const liveJobIds = new Set(liveJobs.map((j) => j.id));
    const catalogJobs: JobDoc[] = SEED_JOBS.filter(
      (j) => !liveJobIds.has(j.id) && !deletedJobIds.has(j.id)
    ).map((j) => ({
      ...j,
      status: pausedJobIds.has(j.id) ? ('PAUSED' as JobStatus) : j.status,
      ownerUid: 'seed-catalog',
      source: 'catalog',
    }));

    const auditLogs = logsSnap.docs
      .map((d) => ({ ...(d.data() as AuditLogDoc), id: d.id }))
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });

    const liveCms: CmsBlockDoc[] = cmsSnap.docs.map((d) => ({
      ...(d.data() as Omit<CmsBlockDoc, 'source'>),
      id: d.id,
      source: 'firestore',
    }));
    const liveCmsIds = new Set(liveCms.map((b) => b.id));
    const catalogCms: CmsBlockDoc[] = SEED_CMS_BLOCKS.filter((b) => !liveCmsIds.has(b.id)).map(
      (b) => ({
        ...b,
        updatedByUid: 'seed-catalog',
        source: 'catalog',
      })
    );
    const cmsBlocks = [...liveCms, ...catalogCms].sort(
      (a, b) => a.displayOrder - b.displayOrder
    );

    const liveMetrics: PlatformMetricDoc[] = metricsSnap.docs.map((d) => ({
      ...(d.data() as Omit<PlatformMetricDoc, 'source'>),
      id: d.id,
      source: 'firestore',
    }));
    const liveMetricIds = new Set(liveMetrics.map((m) => m.id));
    const catalogMetrics: PlatformMetricDoc[] = SEED_PLATFORM_METRICS.filter(
      (m) => !liveMetricIds.has(m.id)
    ).map((m) => ({
      ...m,
      source: 'catalog',
    }));
    const metrics = [...liveMetrics, ...catalogMetrics].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );

    const liveSeekerDocs = seekersSnap.docs.map((d) => {
      const data = d.data() as SeekerProfileDoc;
      return {
        ...data,
        uid: data.uid || d.id,
      };
    });
    const seekerProfiles = joinAdminSeekerProfiles(liveSeekerDocs, users, catalogMod);

    return {
      users,
      employers,
      jobs: [...liveJobs, ...catalogJobs],
      seekerProfiles,
      applicationsCount: appsSnap.size,
      certificatesCount: certsSnap.size,
      auditLogs,
      cmsBlocks,
      metrics,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin-dashboard');
  }
}

export interface RoleSyncExecutionResult {
  adminRecordAction: 'GRANTED' | 'REVOKED';
  syncedAtIso: string;
}

async function ensureVerifiedAdminUid(fallbackUid: string): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Verified administrator sign-in is required to sync Firebase roles.');
  }
  try {
    const tokenResult = await currentUser.getIdTokenResult();
    if (tokenResult.claims.email_verified !== true) {
      await currentUser.getIdToken(true);
    }
  } catch {
    // Proceed with currentUser if already verified
  }
  return currentUser.uid || fallbackUid;
}

const VALID_FIRESTORE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export async function updateUserModeration(params: {
  targetUid: string;
  targetName: string;
  primaryRole: PrimaryRole;
  accountStatus: UserAccountStatus;
  actorUid: string;
  actorName: string;
  action: 'USER_ROLE_UPDATED' | 'USER_STATUS_CHANGED';
}): Promise<RoleSyncExecutionResult> {
  const path = `users/${params.targetUid}`;
  const grantAdmin = shouldGrantAdminRecord(params.primaryRole, params.accountStatus);
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.targetUid), {
      primaryRole: params.primaryRole,
      accountStatus: params.accountStatus,
      updatedAt: serverTimestamp(),
    });
    if (grantAdmin) {
      batch.set(doc(db, 'admins', params.targetUid), {
        uid: params.targetUid,
        grantedByUid: verifiedActorUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', params.targetUid));
    }
    await batch.commit();
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: params.action,
      targetCollection: 'users',
      targetId: params.targetUid,
      summary: `Synced ${params.targetName} to Firebase -> role=${params.primaryRole}, status=${params.accountStatus}, adminAccess=${grantAdmin ? 'GRANTED' : 'REVOKED'}`,
      severity: params.accountStatus === 'SUSPENDED' ? 'WARNING' : 'INFO',
    });
    void recordUserActivity({
      userUid: params.targetUid,
      category: 'ACCOUNT_SECURITY',
      title:
        params.action === 'USER_STATUS_CHANGED'
          ? `Account status changed to ${params.accountStatus}`
          : `Account role updated to ${params.primaryRole}`,
      detail: `Synced with Firebase by ${params.actorName}`,
    });
    return {
      adminRecordAction: grantAdmin ? 'GRANTED' : 'REVOKED',
      syncedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncBatchUserRolesToFirebase(params: {
  changes: PendingRoleChange[];
  actorUid: string;
  actorName: string;
}): Promise<{ syncedCount: number; grantedAdmins: number; revokedAdmins: number }> {
  let grantedAdmins = 0;
  let revokedAdmins = 0;

  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    const safeChanges = params.changes.filter(
      (c) => c.uid && c.uid !== verifiedActorUid && VALID_FIRESTORE_DOC_ID_RE.test(c.uid)
    );
    if (safeChanges.length === 0) {
      return { syncedCount: 0, grantedAdmins: 0, revokedAdmins: 0 };
    }

    for (let i = 0; i < safeChanges.length; i += 200) {
      const chunk = safeChanges.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const change of chunk) {
        batch.update(doc(db, 'users', change.uid), {
          primaryRole: change.nextRole,
          accountStatus: change.nextStatus,
          updatedAt: serverTimestamp(),
        });
        if (shouldGrantAdminRecord(change.nextRole, change.nextStatus)) {
          grantedAdmins += 1;
          batch.set(doc(db, 'admins', change.uid), {
            uid: change.uid,
            grantedByUid: verifiedActorUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          revokedAdmins += 1;
          batch.delete(doc(db, 'admins', change.uid));
        }
      }
      await batch.commit();
    }

    const summaryPreview = safeChanges
      .slice(0, 5)
      .map((c) => `${c.displayName || c.uid}:${c.nextRole}`)
      .join(', ');
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'USER_ROLE_UPDATED',
      targetCollection: 'users',
      targetId: safeChanges.length === 1 ? safeChanges[0].uid : 'batch-role-sync',
      summary: `Synced ${safeChanges.length} role change(s) to Firebase: ${summaryPreview}`.slice(0, 400),
      severity: 'INFO',
    });

    for (const change of safeChanges) {
      void recordUserActivity({
        userUid: change.uid,
        category: 'ACCOUNT_SECURITY',
        title: `Account role updated to ${change.nextRole}`,
        detail: `Synced with Firebase by ${params.actorName}`,
      });
    }

    return {
      syncedCount: safeChanges.length,
      grantedAdmins,
      revokedAdmins,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'users/batch-role-sync');
  }
}

export async function reconcileAllUserRolesWithFirebase(params: {
  actorUid: string;
  actorName: string;
}): Promise<{ granted: number; revoked: number; totalUsers: number; inSyncCount: number }> {
  let stepPath = 'admins/reconcile';
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);

    stepPath = 'users';
    const usersSnap = await getDocs(collection(db, 'users'));

    stepPath = 'admins';
    const adminsSnap = await getDocs(collection(db, 'admins'));

    const users = usersSnap.docs.map((d) => {
      const data = d.data() as AdminUserRecord;
      return {
        uid: d.id,
        displayName: data.displayName,
        primaryRole: data.primaryRole,
        accountStatus: (data.accountStatus ?? 'ACTIVE') as UserAccountStatus,
      };
    });
    const existingAdminUids = adminsSnap.docs.map((d) => d.id);
    const plan = computeAdminSyncPlan(users, existingAdminUids);

    const ops: Array<{ type: 'grant' | 'revoke'; uid: string }> = [
      ...plan.toGrant
        .filter((uid) => VALID_FIRESTORE_DOC_ID_RE.test(uid))
        .map((uid) => ({ type: 'grant' as const, uid })),
      ...plan.toRevoke
        .filter((uid) => VALID_FIRESTORE_DOC_ID_RE.test(uid))
        .map((uid) => ({ type: 'revoke' as const, uid })),
    ];

    stepPath = 'admins/batch-write';
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.type === 'grant') {
          batch.set(doc(db, 'admins', op.uid), {
            uid: op.uid,
            grantedByUid: verifiedActorUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.delete(doc(db, 'admins', op.uid));
        }
      }
      await batch.commit();
    }

    if (plan.toGrant.length > 0 || plan.toRevoke.length > 0) {
      stepPath = 'auditLogs/reconcile';
      await recordAuditLog({
        actorUid: verifiedActorUid,
        actorName: params.actorName,
        actorRole: 'ADMIN',
        action: 'USER_ROLE_UPDATED',
        targetCollection: 'admins',
        targetId: 'role-reconcile',
        summary: `Reconciled Firebase admin role records (${plan.toGrant.length} granted, ${plan.toRevoke.length} revoked across ${users.length} users)`,
        severity: 'INFO',
      });
    }

    return {
      granted: plan.toGrant.length,
      revoked: plan.toRevoke.length,
      totalUsers: users.length,
      inSyncCount: plan.inSyncCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, stepPath);
  }
}

export async function sendAdminUserPasswordReset(params: {
  targetUser: AdminUserRecord;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const email = params.targetUser.email?.trim();
  if (!email) {
    throw new Error('No email address is stored for this user account.');
  }
  await sendPasswordResetEmail(auth, email);
  await recordUserActivity({
    userUid: params.targetUser.uid,
    category: 'PASSWORD_RESET',
    title: 'Password reset email dispatched by admin',
    detail: `Reset link sent to ${email} by ${params.actorName}`,
  });
  await recordAuditLog({
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: 'ADMIN',
    action: 'USER_STATUS_CHANGED',
    targetCollection: 'users',
    targetId: params.targetUser.uid,
    summary: `Dispatched password reset email for ${params.targetUser.displayName} (${email})`,
    severity: 'INFO',
  });
}

export async function bulkSuspendUsers(params: {
  targets: Array<{ uid: string; displayName: string }>;
  actorUid: string;
  actorName: string;
}): Promise<number> {
  const safeTargets = params.targets.filter((t) => t.uid && t.uid !== params.actorUid);
  if (safeTargets.length === 0) return 0;

  try {
    for (let i = 0; i < safeTargets.length; i += 200) {
      const chunk = safeTargets.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const target of chunk) {
        batch.update(doc(db, 'users', target.uid), {
          accountStatus: 'SUSPENDED',
          updatedAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'admins', target.uid));
      }
      await batch.commit();
    }

    const previewNames = safeTargets
      .slice(0, 5)
      .map((t) => t.displayName || t.uid)
      .join(', ');
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'USER_STATUS_CHANGED',
      targetCollection: 'users',
      targetId: safeTargets.length === 1 ? safeTargets[0].uid : 'bulk-users',
      summary: `Bulk suspended ${safeTargets.length} user account(s): ${previewNames}`.slice(0, 400),
      severity: 'WARNING',
    });

    return safeTargets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'users/bulk-suspend');
  }
}

export async function toggleUserVerified(params: {
  targetUid: string;
  targetName: string;
  nextVerified: boolean;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = `users/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'users', params.targetUid), {
      verified: params.nextVerified,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'USER_STATUS_CHANGED',
      targetCollection: 'users',
      targetId: params.targetUid,
      summary: `Updated ${params.targetName} -> verified=${params.nextVerified}`,
      severity: 'INFO',
    });
    void recordUserActivity({
      userUid: params.targetUid,
      category: 'ACCOUNT_SECURITY',
      title: params.nextVerified
        ? 'Account marked Verified by admin'
        : 'Account Verified status removed by admin',
      detail: `Updated by ${params.actorName}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkToggleUsersVerified(params: {
  targets: Array<{ uid: string; displayName: string; verified?: boolean }>;
  actorUid: string;
  actorName: string;
}): Promise<{ total: number; verifiedCount: number; unverifiedCount: number }> {
  const safeTargets = params.targets.filter((t) => t.uid && t.uid !== params.actorUid);
  if (safeTargets.length === 0) {
    return { total: 0, verifiedCount: 0, unverifiedCount: 0 };
  }

  let verifiedCount = 0;
  let unverifiedCount = 0;

  try {
    for (let i = 0; i < safeTargets.length; i += 400) {
      const chunk = safeTargets.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const target of chunk) {
        const nextVerified = !Boolean(target.verified);
        if (nextVerified) verifiedCount += 1;
        else unverifiedCount += 1;
        batch.update(doc(db, 'users', target.uid), {
          verified: nextVerified,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const previewNames = safeTargets
      .slice(0, 5)
      .map((t) => t.displayName || t.uid)
      .join(', ');
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'USER_STATUS_CHANGED',
      targetCollection: 'users',
      targetId: safeTargets.length === 1 ? safeTargets[0].uid : 'bulk-users',
      summary:
        `Bulk toggled Verified status for ${safeTargets.length} user(s) (${verifiedCount} verified, ${unverifiedCount} unverified): ${previewNames}`.slice(
          0,
          400
        ),
      severity: 'INFO',
    });

    for (const target of safeTargets) {
      const nextVerified = !Boolean(target.verified);
      void recordUserActivity({
        userUid: target.uid,
        category: 'ACCOUNT_SECURITY',
        title: nextVerified
          ? 'Account marked Verified by admin'
          : 'Account Verified status removed by admin',
        detail: `Updated by ${params.actorName}`,
      });
    }

    return { total: safeTargets.length, verifiedCount, unverifiedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'users/bulk-toggle-verified');
  }
}

export async function bulkDeleteUsers(params: {
  targets: Array<{ uid: string; displayName: string }>;
  actorUid: string;
  actorName: string;
}): Promise<number> {
  const safeTargets = params.targets.filter((t) => t.uid && t.uid !== params.actorUid);
  if (safeTargets.length === 0) return 0;

  try {
    // 4 deletes per user, chunked safely under Firestore's 500-op batch ceiling
    for (let i = 0; i < safeTargets.length; i += 120) {
      const chunk = safeTargets.slice(i, i + 120);
      const batch = writeBatch(db);
      for (const target of chunk) {
        batch.delete(doc(db, 'users', target.uid, 'private', 'account'));
        batch.delete(doc(db, 'seekerProfiles', target.uid));
        batch.delete(doc(db, 'admins', target.uid));
        batch.delete(doc(db, 'users', target.uid));
      }
      await batch.commit();
    }

    const previewNames = safeTargets
      .slice(0, 5)
      .map((t) => t.displayName || t.uid)
      .join(', ');
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'USER_STATUS_CHANGED',
      targetCollection: 'users',
      targetId: safeTargets.length === 1 ? safeTargets[0].uid : 'bulk-users',
      summary: `Bulk deleted ${safeTargets.length} user account(s): ${previewNames}`.slice(0, 400),
      severity: 'CRITICAL',
    });

    return safeTargets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'users/bulk-delete');
  }
}

export async function verifyEmployerCompany(params: {
  companyId: string;
  companyName: string;
  verificationStatus: VerificationStatus;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = `employerCompanies/${params.companyId}`;
  try {
    await updateDoc(doc(db, 'employerCompanies', params.companyId), {
      verificationStatus: params.verificationStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action:
        params.verificationStatus === 'VERIFIED' ? 'EMPLOYER_VERIFIED' : 'EMPLOYER_REJECTED',
      targetCollection: 'employerCompanies',
      targetId: params.companyId,
      summary: `Employer "${params.companyName}" marked ${params.verificationStatus}`,
      severity: params.verificationStatus === 'REJECTED' ? 'WARNING' : 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function writeCatalogModerationDoc(
  actorUid: string,
  state: {
    hiddenSeekerUids: string[];
    deletedSeekerUids: string[];
    pausedJobIds: string[];
    deletedJobIds: string[];
  }
): Promise<void> {
  await setDoc(doc(db, 'siteConfig', 'catalogModeration'), {
    id: 'catalogModeration',
    hiddenSeekerUids: state.hiddenSeekerUids,
    deletedSeekerUids: state.deletedSeekerUids,
    pausedJobIds: state.pausedJobIds,
    deletedJobIds: state.deletedJobIds,
    updatedByUid: actorUid,
    updatedAt: serverTimestamp(),
  });
}

function buildCatalogJobFirestorePayload(
  job: JobDoc,
  actorUid: string,
  status: JobStatus,
  isUrgent: boolean
) {
  const safeMin = Math.max(0, Math.round(Number(job.salaryMin) || 0));
  const safeMax = Math.max(safeMin, Math.round(Number(job.salaryMax) || safeMin));
  const currencyRaw =
    !job.salaryCurrency || job.salaryCurrency === 'USD' ? 'L.E.' : String(job.salaryCurrency);
  return {
    id: job.id,
    slug: (job.slug || job.id).slice(0, 160),
    ownerUid: actorUid,
    companyName: (job.companyName || 'BuildHire Contractor').trim().slice(0, 140),
    categorySlug: (job.categorySlug || 'site-civil-engineering').trim().slice(0, 120),
    title: (job.title || 'Construction Role').trim().slice(0, 180),
    siteLocation: (job.siteLocation || 'Cairo').trim().slice(0, 120),
    country: (job.country || 'EG').trim().slice(0, 10),
    employmentType: (job.employmentType || 'FULL_TIME').trim().slice(0, 60),
    experienceLevel: (job.experienceLevel || 'MID').trim().slice(0, 60),
    salaryMin: safeMin,
    salaryMax: safeMax,
    salaryCurrency: currencyRaw.trim().slice(0, 6) || 'L.E.',
    includeMonthlyPackage: job.includeMonthlyPackage !== false,
    accommodationProvided: Boolean(job.accommodationProvided),
    transportProvided: Boolean(job.transportProvided),
    isUrgent,
    status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function moderateJobPosting(params: {
  job: JobDoc;
  nextStatus: JobStatus;
  nextUrgent: boolean;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = `jobs/${params.job.id}`;
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    const ref = doc(db, 'jobs', params.job.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        buildCatalogJobFirestorePayload(
          params.job,
          verifiedActorUid,
          params.nextStatus,
          params.nextUrgent
        )
      );
    } else {
      await updateDoc(ref, {
        status: params.nextStatus,
        isUrgent: params.nextUrgent,
        updatedAt: serverTimestamp(),
      });
    }

    if (isCatalogJobId(params.job.id)) {
      const current = await fetchCatalogModerationConfig();
      const next = mergeDeletedJobIds(current, {
        removeIds: [params.job.id],
        pauseIds: params.nextStatus === 'PUBLISHED' ? [] : [params.job.id],
        unpauseIds: params.nextStatus === 'PUBLISHED' ? [params.job.id] : [],
      });
      await writeCatalogModerationDoc(verifiedActorUid, next);
    }

    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'JOB_MODERATED',
      targetCollection: 'jobs',
      targetId: params.job.id,
      summary: `Moderated "${params.job.title}" (${params.job.companyName}) -> status=${params.nextStatus}, urgent=${params.nextUrgent}`,
      severity: params.nextStatus === 'ARCHIVED' ? 'WARNING' : 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteJobPostingAdmin(params: {
  jobId: string;
  jobTitle: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = `jobs/${params.jobId}`;
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    const ref = doc(db, 'jobs', params.jobId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    }
    if (isCatalogJobId(params.jobId)) {
      const current = await fetchCatalogModerationConfig();
      const next = mergeDeletedJobIds(current, { addIds: [params.jobId] });
      await writeCatalogModerationDoc(verifiedActorUid, next);
    }
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'JOB_DELETED',
      targetCollection: 'jobs',
      targetId: params.jobId,
      summary: `Deleted job posting "${params.jobTitle}" (${params.jobId})`,
      severity: 'CRITICAL',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkPauseJobsAdmin(params: {
  targets: JobDoc[];
  actorUid: string;
  actorName: string;
}): Promise<number> {
  const deduped = new Map<string, JobDoc>();
  for (const job of params.targets) {
    if (job.id && VALID_FIRESTORE_DOC_ID_RE.test(job.id) && !deduped.has(job.id)) {
      deduped.set(job.id, job);
    }
  }
  const safeTargets = Array.from(deduped.values());
  if (safeTargets.length === 0) return 0;

  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    const existingSnaps = await Promise.all(
      safeTargets.map((job) => getDoc(doc(db, 'jobs', job.id)))
    );

    for (let i = 0; i < safeTargets.length; i += 350) {
      const chunk = safeTargets.slice(i, i + 350);
      const batch = writeBatch(db);
      chunk.forEach((job, offset) => {
        const snap = existingSnaps[i + offset];
        const ref = doc(db, 'jobs', job.id);
        if (snap.exists()) {
          batch.update(ref, {
            status: 'PAUSED',
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(
            ref,
            buildCatalogJobFirestorePayload(job, verifiedActorUid, 'PAUSED', job.isUrgent)
          );
        }
      });
      await batch.commit();
    }

    const catalogIds = safeTargets.filter((j) => isCatalogJobId(j.id)).map((j) => j.id);
    if (catalogIds.length > 0) {
      const current = await fetchCatalogModerationConfig();
      const next = mergeDeletedJobIds(current, {
        pauseIds: catalogIds,
        removeIds: catalogIds,
      });
      await writeCatalogModerationDoc(verifiedActorUid, next);
    }

    const preview = safeTargets
      .slice(0, 5)
      .map((j) => j.title || j.id)
      .join(', ');
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'JOB_MODERATED',
      targetCollection: 'jobs',
      targetId: safeTargets.length === 1 ? safeTargets[0].id : 'bulk-jobs-pause',
      summary: `Bulk paused ${safeTargets.length} job posting(s): ${preview}`.slice(0, 400),
      severity: 'WARNING',
    });

    return safeTargets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'jobs/bulk-pause');
  }
}

export async function bulkDeleteJobsAdmin(params: {
  targets: JobDoc[];
  actorUid: string;
  actorName: string;
}): Promise<number> {
  const deduped = new Map<string, JobDoc>();
  for (const job of params.targets) {
    if (job.id && VALID_FIRESTORE_DOC_ID_RE.test(job.id) && !deduped.has(job.id)) {
      deduped.set(job.id, job);
    }
  }
  const safeTargets = Array.from(deduped.values());
  if (safeTargets.length === 0) return 0;

  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    const existingSnaps = await Promise.all(
      safeTargets.map((job) => getDoc(doc(db, 'jobs', job.id)))
    );
    const existingIds = safeTargets.filter((_, idx) => existingSnaps[idx].exists()).map((j) => j.id);

    for (let i = 0; i < existingIds.length; i += 350) {
      const chunk = existingIds.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const jobId of chunk) {
        batch.delete(doc(db, 'jobs', jobId));
      }
      await batch.commit();
    }

    const catalogIds = safeTargets.filter((j) => isCatalogJobId(j.id)).map((j) => j.id);
    if (catalogIds.length > 0) {
      const current = await fetchCatalogModerationConfig();
      const next = mergeDeletedJobIds(current, { addIds: catalogIds });
      await writeCatalogModerationDoc(verifiedActorUid, next);
    }

    const preview = safeTargets
      .slice(0, 5)
      .map((j) => j.title || j.id)
      .join(', ');
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'JOB_DELETED',
      targetCollection: 'jobs',
      targetId: safeTargets.length === 1 ? safeTargets[0].id : 'bulk-jobs-delete',
      summary: `Bulk deleted ${safeTargets.length} job posting(s): ${preview}`.slice(0, 400),
      severity: 'CRITICAL',
    });

    return safeTargets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'jobs/bulk-delete');
  }
}

export async function saveCmsBlock(params: {
  id?: string;
  slug: string;
  section: CmsSectionType;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  ctaLabelEn: string;
  ctaLabelAr: string;
  status: CmsStatus;
  displayOrder: number;
  actorUid: string;
  actorName: string;
}): Promise<CmsBlockDoc> {
  const blockId = sanitizeId(
    params.id || `cms_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
  );
  const path = `cmsContent/${blockId}`;

  const clean = {
    id: blockId,
    slug: (params.slug.trim() || blockId).slice(0, 120),
    section: params.section,
    titleEn: params.titleEn.trim().slice(0, 160),
    titleAr: (params.titleAr.trim() || params.titleEn.trim()).slice(0, 160),
    bodyEn: params.bodyEn.trim().slice(0, 1200),
    bodyAr: (params.bodyAr.trim() || params.bodyEn.trim()).slice(0, 1200),
    ctaLabelEn: params.ctaLabelEn.trim().slice(0, 60),
    ctaLabelAr: params.ctaLabelAr.trim().slice(0, 60),
    status: params.status,
    displayOrder: Math.max(0, Math.min(100, Math.round(params.displayOrder))),
    updatedByUid: params.actorUid,
  };

  try {
    const ref = doc(db, 'cmsContent', blockId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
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

    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'cmsContent',
      targetId: blockId,
      summary: `CMS block "${clean.titleEn}" (${clean.section}) saved as ${clean.status}`,
      severity: 'INFO',
    });

    return {
      ...clean,
      source: 'firestore',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCmsBlock(params: {
  blockId: string;
  title: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = `cmsContent/${params.blockId}`;
  try {
    await deleteDoc(doc(db, 'cmsContent', params.blockId));
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'cmsContent',
      targetId: params.blockId,
      summary: `Deleted CMS block "${params.title}" (${params.blockId})`,
      severity: 'WARNING',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedAdminOperationsData(params: {
  actorUid: string;
  actorName: string;
}): Promise<{ metrics: number; cmsBlocks: number; employers: number }> {
  const batch = writeBatch(db);

  for (const m of SEED_PLATFORM_METRICS) {
    batch.set(doc(db, 'platformMetrics', m.id), {
      ...m,
      updatedAt: serverTimestamp(),
    });
  }

  for (const b of SEED_CMS_BLOCKS) {
    batch.set(doc(db, 'cmsContent', b.id), {
      ...b,
      updatedByUid: params.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const emp of SEED_PENDING_EMPLOYERS) {
    batch.set(doc(db, 'employerCompanies', emp.id), {
      ...emp,
      ownerUid: params.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'METRICS_SEEDED',
      targetCollection: 'platformMetrics',
      targetId: 'batch-admin-seed',
      summary: `Seeded ${SEED_PLATFORM_METRICS.length} monthly metrics, ${SEED_CMS_BLOCKS.length} CMS blocks, and ${SEED_PENDING_EMPLOYERS.length} employer companies`,
      severity: 'INFO',
    });
    return {
      metrics: SEED_PLATFORM_METRICS.length,
      cmsBlocks: SEED_CMS_BLOCKS.length,
      employers: SEED_PENDING_EMPLOYERS.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-admin-seed');
  }
}

export interface AdminSeekerProfileEditInput {
  displayName: string;
  headline: string;
  jobTitle?: string;
  specialization: SpecializationTrack;
  yearsExperience: number;
  city: string;
  availability: AvailabilityStatus;
  privacy: ProfilePrivacy;
  moderationStatus: SeekerModerationStatus;
  moderationNote?: string;
  skillsText: string;
  certificationsText: string;
  languagesText?: string;
  summary?: string;
  educationText?: string;
  experienceText?: string;
  linkedinUrl?: string;
  willingToRelocate: boolean;
  remoteSiteOk: boolean;
  shiftWorkOk: boolean;
}

function dispatchSeekerProfilesUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('buildhire:profile-updated'));
  }
}

async function syncCatalogModerationState(
  actorUid: string,
  updater: (
    current: { hiddenSeekerUids: string[]; deletedSeekerUids: string[] }
  ) => { hiddenSeekerUids: string[]; deletedSeekerUids: string[] }
): Promise<void> {
  const current = await fetchCatalogModerationConfig();
  const next = updater(current);
  await writeCatalogModerationDoc(actorUid, {
    hiddenSeekerUids: next.hiddenSeekerUids,
    deletedSeekerUids: next.deletedSeekerUids,
    pausedJobIds: current.pausedJobIds,
    deletedJobIds: current.deletedJobIds,
  });
}

export async function saveAdminSeekerProfile(params: {
  target: AdminSeekerProfileRecord;
  updates: AdminSeekerProfileEditInput;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const uid = params.target.uid;
  const path = `seekerProfiles/${uid}`;
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    const ref = doc(db, 'seekerProfiles', uid);
    const snap = await getDoc(ref);
    const existing = snap.exists() ? (snap.data() as SeekerProfileDoc) : null;

    const cleanName = (params.updates.displayName.trim() || params.target.displayName || 'Job Seeker').slice(0, 120);
    const cleanHeadline = (params.updates.headline.trim() || params.target.headline || 'Construction Specialist').slice(0, 180);
    const cleanJobTitle = (params.updates.jobTitle ?? params.target.jobTitle ?? '').trim().slice(0, 140);
    const cleanCity = (params.updates.city.trim() || params.target.city || 'Cairo').slice(0, 100);
    const cleanSpec = (params.updates.specialization.trim() || params.target.specialization || 'SITE_ENGINEERING').slice(0, 80);
    const cleanAvail = (params.updates.availability.trim() || params.target.availability || 'IMMEDIATE').slice(0, 60);
    const cleanYears = Math.max(0, Math.min(60, Number(params.updates.yearsExperience) || 0));
    const cleanSkills = params.updates.skillsText.trim().slice(0, 600);
    const cleanCerts = params.updates.certificationsText.trim().slice(0, 500);
    const cleanModStatus: SeekerModerationStatus =
      params.updates.moderationStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
    const cleanModNote = (params.updates.moderationNote ?? '').trim().slice(0, 300);

    const requestedPrivacy: ProfilePrivacy = params.updates.privacy;
    const effectivePrivacy: ProfilePrivacy =
      cleanModStatus === 'SUSPENDED' ? 'HIDDEN' : requestedPrivacy;
    const preSuspendPrivacy: ProfilePrivacy =
      cleanModStatus === 'SUSPENDED'
        ? requestedPrivacy !== 'HIDDEN'
          ? requestedPrivacy
          : existing?.preSuspendPrivacy && existing.preSuspendPrivacy !== 'HIDDEN'
            ? existing.preSuspendPrivacy
            : params.target.privacy !== 'HIDDEN'
              ? params.target.privacy
              : 'PUBLIC'
        : effectivePrivacy !== 'HIDDEN'
          ? effectivePrivacy
          : existing?.preSuspendPrivacy ?? 'PUBLIC';

    const completenessScore = computeSeekerProfileCompleteness({
      displayName: cleanName,
      headline: cleanHeadline,
      specialization: cleanSpec,
      yearsExperience: cleanYears,
      city: cleanCity,
      availability: cleanAvail,
      skillsText: cleanSkills,
      certificationsText: cleanCerts,
      privacy: effectivePrivacy,
    });

    const slug =
      sanitizeCustomProfileSlug(existing?.profileSlug || params.target.profileSlug) ||
      generateDefaultProfileSlug(cleanName, uid);

    const basePayload: Record<string, unknown> = {
      uid,
      displayName: cleanName,
      headline: cleanHeadline,
      specialization: cleanSpec,
      yearsExperience: cleanYears,
      city: cleanCity,
      availability: cleanAvail,
      willingToRelocate: Boolean(params.updates.willingToRelocate),
      remoteSiteOk: Boolean(params.updates.remoteSiteOk),
      shiftWorkOk: Boolean(params.updates.shiftWorkOk),
      privacy: effectivePrivacy,
      completenessScore,
      certificationsText: cleanCerts,
      skillsText: cleanSkills,
      profileSlug: slug,
      profileThemeId: existing?.profileThemeId || params.target.profileThemeId || 'cobalt-horizon',
      moderationStatus: cleanModStatus,
      preSuspendPrivacy,
      moderationNote: cleanModNote,
    };

    if (cleanJobTitle || existing?.jobTitle !== undefined) {
      basePayload.jobTitle = cleanJobTitle;
    }
    const cleanLinkedin = sanitizeLinkedinProfileUrl(params.updates.linkedinUrl ?? '');
    if (cleanLinkedin || existing?.linkedinUrl !== undefined) {
      basePayload.linkedinUrl = cleanLinkedin;
    }
    const cleanSummary = (params.updates.summary ?? '').trim().slice(0, 1500);
    if (cleanSummary || existing?.summary !== undefined) {
      basePayload.summary = cleanSummary;
    }
    const cleanLanguages = (params.updates.languagesText ?? '').trim().slice(0, 400);
    if (cleanLanguages || existing?.languagesText !== undefined) {
      basePayload.languagesText = cleanLanguages;
    }
    const cleanEducation = (params.updates.educationText ?? '').trim().slice(0, 1500);
    if (cleanEducation || existing?.educationText !== undefined) {
      basePayload.educationText = cleanEducation;
    }
    const cleanExperience = (params.updates.experienceText ?? '').trim().slice(0, 4000);
    if (cleanExperience || existing?.experienceText !== undefined) {
      basePayload.experienceText = cleanExperience;
    }

    if (!snap.exists()) {
      await setDoc(ref, {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    }

    if (isCatalogSeekerUid(uid)) {
      await syncCatalogModerationState(verifiedActorUid, (cur) =>
        cleanModStatus === 'SUSPENDED' || effectivePrivacy === 'HIDDEN'
          ? mergeCatalogModerationIds(cur, { hideUid: uid })
          : mergeCatalogModerationIds(cur, { restoreUid: uid })
      );
    }

    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SEEKER_PROFILE_MODERATED',
      targetCollection: 'seekerProfiles',
      targetId: uid,
      summary: `Edited seeker profile "${cleanName}" (${uid}) -> privacy=${effectivePrivacy}, status=${cleanModStatus}`,
      severity: cleanModStatus === 'SUSPENDED' ? 'WARNING' : 'INFO',
    });

    if (!isCatalogSeekerUid(uid)) {
      void recordUserActivity({
        userUid: uid,
        category: 'PROFILE_UPDATE',
        title:
          cleanModStatus === 'SUSPENDED'
            ? 'Job seeker profile suspended by admin moderation'
            : 'Job seeker profile updated by admin moderation',
        detail: `Updated by ${params.actorName}${cleanModNote ? ` · ${cleanModNote}` : ''}`,
      });
    }

    dispatchSeekerProfilesUpdated();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function suspendAdminSeekerProfiles(params: {
  targets: AdminSeekerProfileRecord[];
  moderationNote?: string;
  actorUid: string;
  actorName: string;
}): Promise<number> {
  if (params.targets.length === 0) return 0;
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    let catalogState = await fetchCatalogModerationConfig();
    let catalogChanged = false;

    for (const target of params.targets) {
      const ref = doc(db, 'seekerProfiles', target.uid);
      const snap = await getDoc(ref);
      const existing = snap.exists() ? (snap.data() as SeekerProfileDoc) : null;
      const patch = buildSuspendedProfilePatch(
        existing?.privacy ?? target.privacy,
        existing?.preSuspendPrivacy ?? target.preSuspendPrivacy,
        params.moderationNote
      );

      if (!snap.exists()) {
        await setDoc(ref, {
          uid: target.uid,
          displayName: target.displayName.slice(0, 120),
          headline: target.headline.slice(0, 180),
          specialization: target.specialization.slice(0, 80),
          yearsExperience: Math.max(0, Math.min(60, Number(target.yearsExperience) || 0)),
          city: target.city.slice(0, 100),
          availability: target.availability.slice(0, 60),
          willingToRelocate: Boolean(target.willingToRelocate),
          remoteSiteOk: Boolean(target.remoteSiteOk),
          shiftWorkOk: Boolean(target.shiftWorkOk),
          completenessScore: target.completenessScore,
          certificationsText: target.certificationsText.slice(0, 500),
          skillsText: target.skillsText.slice(0, 600),
          profileSlug:
            sanitizeCustomProfileSlug(target.profileSlug) ||
            generateDefaultProfileSlug(target.displayName, target.uid),
          profileThemeId: target.profileThemeId || 'cobalt-horizon',
          ...patch,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      }

      if (isCatalogSeekerUid(target.uid)) {
        catalogState = {
          ...catalogState,
          ...mergeCatalogModerationIds(catalogState, { hideUid: target.uid }),
        };
        catalogChanged = true;
      } else {
        void recordUserActivity({
          userUid: target.uid,
          category: 'PROFILE_UPDATE',
          title: 'Job seeker profile suspended and hidden from Talent Directory',
          detail: `Suspended by ${params.actorName}${patch.moderationNote ? ` · ${patch.moderationNote}` : ''}`,
        });
      }
    }

    if (catalogChanged) {
      await writeCatalogModerationDoc(verifiedActorUid, {
        hiddenSeekerUids: catalogState.hiddenSeekerUids,
        deletedSeekerUids: catalogState.deletedSeekerUids,
        pausedJobIds: catalogState.pausedJobIds,
        deletedJobIds: catalogState.deletedJobIds,
      });
    }

    const preview = params.targets
      .slice(0, 5)
      .map((t) => t.displayName || t.uid)
      .join(', ');
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SEEKER_PROFILE_MODERATED',
      targetCollection: 'seekerProfiles',
      targetId: params.targets.length === 1 ? params.targets[0].uid : 'bulk-seeker-suspend',
      summary: `Suspended & hid ${params.targets.length} seeker profile(s) from Talent Directory: ${preview}`.slice(
        0,
        400
      ),
      severity: 'WARNING',
    });

    dispatchSeekerProfilesUpdated();
    return params.targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'seekerProfiles/suspend');
  }
}

export async function reactivateAdminSeekerProfiles(params: {
  targets: AdminSeekerProfileRecord[];
  actorUid: string;
  actorName: string;
}): Promise<number> {
  if (params.targets.length === 0) return 0;
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    let catalogState = await fetchCatalogModerationConfig();
    let catalogChanged = false;

    for (const target of params.targets) {
      const ref = doc(db, 'seekerProfiles', target.uid);
      const snap = await getDoc(ref);
      const existing = snap.exists() ? (snap.data() as SeekerProfileDoc) : null;
      const patch = buildReactivatedProfilePatch(
        existing?.preSuspendPrivacy ?? target.preSuspendPrivacy,
        existing?.privacy ?? target.privacy
      );

      if (snap.exists()) {
        await updateDoc(ref, {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      }

      if (isCatalogSeekerUid(target.uid)) {
        catalogState = {
          ...catalogState,
          ...mergeCatalogModerationIds(catalogState, { restoreUid: target.uid }),
        };
        catalogChanged = true;
      } else {
        void recordUserActivity({
          userUid: target.uid,
          category: 'PROFILE_UPDATE',
          title: 'Job seeker profile reactivated in Talent Directory',
          detail: `Reactivated by ${params.actorName} (${patch.privacy})`,
        });
      }
    }

    if (catalogChanged) {
      await writeCatalogModerationDoc(verifiedActorUid, {
        hiddenSeekerUids: catalogState.hiddenSeekerUids,
        deletedSeekerUids: catalogState.deletedSeekerUids,
        pausedJobIds: catalogState.pausedJobIds,
        deletedJobIds: catalogState.deletedJobIds,
      });
    }

    const preview = params.targets
      .slice(0, 5)
      .map((t) => t.displayName || t.uid)
      .join(', ');
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SEEKER_PROFILE_MODERATED',
      targetCollection: 'seekerProfiles',
      targetId: params.targets.length === 1 ? params.targets[0].uid : 'bulk-seeker-reactivate',
      summary: `Reactivated ${params.targets.length} seeker profile(s) in Talent Directory: ${preview}`.slice(
        0,
        400
      ),
      severity: 'INFO',
    });

    dispatchSeekerProfilesUpdated();
    return params.targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'seekerProfiles/reactivate');
  }
}

export async function deleteAdminSeekerProfiles(params: {
  targets: AdminSeekerProfileRecord[];
  actorUid: string;
  actorName: string;
}): Promise<number> {
  if (params.targets.length === 0) return 0;
  try {
    const verifiedActorUid = await ensureVerifiedAdminUid(params.actorUid);
    let catalogState = await fetchCatalogModerationConfig();
    let catalogChanged = false;

    for (let i = 0; i < params.targets.length; i += 200) {
      const chunk = params.targets.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const target of chunk) {
        batch.delete(doc(db, 'seekerProfiles', target.uid));
        if (isCatalogSeekerUid(target.uid)) {
          catalogState = {
            ...catalogState,
            ...mergeCatalogModerationIds(catalogState, { deleteUid: target.uid }),
          };
          catalogChanged = true;
        }
      }
      await batch.commit();
    }

    if (catalogChanged) {
      await writeCatalogModerationDoc(verifiedActorUid, {
        hiddenSeekerUids: catalogState.hiddenSeekerUids,
        deletedSeekerUids: catalogState.deletedSeekerUids,
        pausedJobIds: catalogState.pausedJobIds,
        deletedJobIds: catalogState.deletedJobIds,
      });
    }

    for (const target of params.targets) {
      if (!isCatalogSeekerUid(target.uid)) {
        void recordUserActivity({
          userUid: target.uid,
          category: 'PROFILE_UPDATE',
          title: 'Job seeker profile deleted by admin moderation',
          detail: `Removed from Talent Directory by ${params.actorName}`,
        });
      }
    }

    const preview = params.targets
      .slice(0, 5)
      .map((t) => t.displayName || t.uid)
      .join(', ');
    await recordAuditLog({
      actorUid: verifiedActorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SEEKER_PROFILE_DELETED',
      targetCollection: 'seekerProfiles',
      targetId: params.targets.length === 1 ? params.targets[0].uid : 'bulk-seeker-delete',
      summary: `Deleted ${params.targets.length} job seeker profile(s) from Talent Directory: ${preview}`.slice(
        0,
        400
      ),
      severity: 'CRITICAL',
    });

    dispatchSeekerProfilesUpdated();
    return params.targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'seekerProfiles/delete');
  }
}
