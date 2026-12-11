import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import {
  SEED_CATEGORIES,
  SEED_CERTIFICATIONS,
  SEED_SKILLS,
} from '../db/seedData';
import { recordAuditLog } from './adminFirestore';
import { DEFAULT_DROPDOWNS, normalizeDropdownsConfig } from './dropdownCatalog';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  fetchCatalogModerationConfig,
  handleFirestoreError,
  OperationType,
  type PrimaryRole,
} from './firebase';
import {
  canAccessDangerousAdminSection,
  DANGER_RESET_OPTIONS,
  getDangerResetOption,
  isProtectedAdminUser,
  type DangerResetOption,
  type DangerResetScope,
} from './adminDangerCatalog';
import { resetAllAdminSecrets } from './secretsClient';

export {
  canAccessDangerousAdminSection,
  DANGER_RESET_OPTIONS,
  getDangerResetOption,
  isProtectedAdminUser,
  type DangerResetOption,
  type DangerResetScope,
};

export interface DangerResetCollectionResult {
  target: string;
  deletedCount: number;
  resetApplied: boolean;
}

export interface DangerResetResult {
  scope: DangerResetScope;
  totalDeleted: number;
  resetOperations: number;
  details: DangerResetCollectionResult[];
  completedAtIso: string;
}

const BATCH_DELETE_CHUNK_SIZE = 350;

async function deleteDocRefsInBatches(refs: DocumentReference[]): Promise<number> {
  if (refs.length === 0) return 0;
  let deleted = 0;
  for (let i = 0; i < refs.length; i += BATCH_DELETE_CHUNK_SIZE) {
    const chunk = refs.slice(i, i + BATCH_DELETE_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
}

async function deleteEntireCollection(collectionName: string): Promise<number> {
  try {
    const snap = await getDocs(collection(db, collectionName));
    if (snap.empty) return 0;
    return await deleteDocRefsInBatches(snap.docs.map((d) => d.ref));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, collectionName);
  }
}

async function deleteCollectionWithSubcollection(params: {
  collectionName: string;
  subcollectionName: string;
  skipDocIds?: ReadonlySet<string>;
}): Promise<number> {
  try {
    const parentSnap = await getDocs(collection(db, params.collectionName));
    if (parentSnap.empty) return 0;

    let deletedParents = 0;
    for (const parentDoc of parentSnap.docs) {
      if (params.skipDocIds?.has(parentDoc.id)) continue;
      const subSnap = await getDocs(
        collection(db, params.collectionName, parentDoc.id, params.subcollectionName)
      );
      if (!subSnap.empty) {
        await deleteDocRefsInBatches(subSnap.docs.map((d) => d.ref));
      }
      await deleteDocRefsInBatches([parentDoc.ref]);
      deletedParents += 1;
    }
    return deletedParents;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, params.collectionName);
  }
}

async function collectAdminUidSet(actorUid: string): Promise<Set<string>> {
  const adminUids = new Set<string>([actorUid]);
  try {
    const [adminsSnap, usersSnap] = await Promise.all([
      getDocs(collection(db, 'admins')),
      getDocs(collection(db, 'users')),
    ]);
    for (const d of adminsSnap.docs) {
      adminUids.add(d.id);
    }
    for (const d of usersSnap.docs) {
      const data = d.data() as { primaryRole?: string };
      if (data.primaryRole === 'ADMIN') {
        adminUids.add(d.id);
      }
    }
  } catch {
    // Keep actorUid at minimum
  }
  return adminUids;
}

async function deleteMatchingUsers(params: {
  actorUid: string;
  adminUids: ReadonlySet<string>;
  rolesToDelete: ReadonlySet<PrimaryRole>;
}): Promise<{ deletedUsers: number; deletedUids: Set<string> }> {
  const deletedUids = new Set<string>();
  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    const refsToDelete: DocumentReference[] = [];

    for (const userDoc of usersSnap.docs) {
      const data = userDoc.data() as { primaryRole?: PrimaryRole; email?: string };
      const role = data.primaryRole;
      if (!role || !params.rolesToDelete.has(role)) continue;

      let privEmail = data.email ?? '';
      try {
        const privAccount = await getDoc(doc(db, 'users', userDoc.id, 'private', 'account'));
        if (privAccount.exists()) {
          const privData = privAccount.data() as { email?: string };
          if (privData.email) privEmail = privData.email;
        }
      } catch {
        // Proceed with public check
      }

      if (
        isProtectedAdminUser({
          uid: userDoc.id,
          actorUid: params.actorUid,
          primaryRole: role,
          email: privEmail,
          adminUids: params.adminUids,
        })
      ) {
        continue;
      }

      deletedUids.add(userDoc.id);
      try {
        const privSnap = await getDocs(collection(db, 'users', userDoc.id, 'private'));
        for (const p of privSnap.docs) {
          refsToDelete.push(p.ref);
        }
      } catch {
        refsToDelete.push(doc(db, 'users', userDoc.id, 'private', 'account'));
      }
      refsToDelete.push(userDoc.ref);
    }

    await deleteDocRefsInBatches(refsToDelete);
    return { deletedUsers: deletedUids.size, deletedUids };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'users');
  }
}

async function deleteNonAdminSeekerProfiles(
  adminUids: ReadonlySet<string>
): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'seekerProfiles'));
    if (snap.empty) return 0;
    const refs = snap.docs.filter((d) => !adminUids.has(d.id)).map((d) => d.ref);
    return await deleteDocRefsInBatches(refs);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'seekerProfiles');
  }
}

async function deleteMatchingUserActivityLogs(params: {
  targetUids?: ReadonlySet<string>;
  excludeUids: ReadonlySet<string>;
}): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'userActivityLogs'));
    if (snap.empty) return 0;
    const refs = snap.docs
      .filter((d) => {
        const data = d.data() as { userUid?: string };
        const uid = data.userUid || '';
        if (params.excludeUids.has(uid)) return false;
        if (params.targetUids) {
          return params.targetUids.has(uid);
        }
        return true;
      })
      .map((d) => d.ref);
    return await deleteDocRefsInBatches(refs);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'userActivityLogs');
  }
}

async function resetCatalogModerationDoc(
  actorUid: string,
  options: { clearSeekers?: boolean; clearJobs?: boolean }
): Promise<void> {
  try {
    const current = await fetchCatalogModerationConfig();
    await setDoc(doc(db, 'siteConfig', 'catalogModeration'), {
      id: 'catalogModeration',
      hiddenSeekerUids: options.clearSeekers ? [] : current.hiddenSeekerUids,
      deletedSeekerUids: options.clearSeekers ? [] : current.deletedSeekerUids,
      pausedJobIds: options.clearJobs ? [] : current.pausedJobIds,
      deletedJobIds: options.clearJobs ? [] : current.deletedJobIds,
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteConfig/catalogModeration');
  }
}

async function resetDropdownsAndTaxonomyInFirestore(actorUid: string): Promise<number> {
  const defaults = normalizeDropdownsConfig(undefined);
  defaults.updatedByUid = actorUid;

  try {
    await setDoc(doc(db, 'siteConfig', 'dropdowns'), {
      ...defaults,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteConfig/dropdowns');
  }

  let resetItems = 1;
  const seedConfigs: Array<{
    collectionName: string;
    seeds: ReadonlyArray<{ id: string }>;
  }> = [
    { collectionName: 'jobCategories', seeds: SEED_CATEGORIES },
    { collectionName: 'skills', seeds: SEED_SKILLS },
    { collectionName: 'certifications', seeds: SEED_CERTIFICATIONS },
  ];

  for (const cfg of seedConfigs) {
    try {
      const existingSnap = await getDocs(collection(db, cfg.collectionName));
      const seedIds = new Set(cfg.seeds.map((s) => s.id));
      const extraRefs = existingSnap.docs
        .filter((d) => !seedIds.has(d.id))
        .map((d) => d.ref);
      const removed = await deleteDocRefsInBatches(extraRefs);

      const batch = writeBatch(db);
      for (const item of cfg.seeds) {
        batch.set(doc(db, cfg.collectionName, item.id), { ...item });
      }
      await batch.commit();
      resetItems += removed + cfg.seeds.length;
    } catch {
      // Non-blocking if individual catalog sync fails
    }
  }

  return resetItems;
}

async function collectCmsReferencedMediaAssetIds(): Promise<Set<string>> {
  const assetIds = new Set<string>();
  const extractAssetIds = (text: unknown) => {
    if (typeof text !== 'string' || !text) return;
    const matches = text.match(/\/api\/media\/([a-zA-Z0-9_-]+)/g);
    if (!matches) return;
    for (const m of matches) {
      const id = m.replace('/api/media/', '').trim();
      if (id) assetIds.add(id);
    }
  };

  try {
    const [brandingSnap, pagesSnap] = await Promise.all([
      getDoc(doc(db, 'siteConfig', 'branding')),
      getDocs(collection(db, 'cmsPages')),
    ]);
    if (brandingSnap.exists()) {
      const branding = brandingSnap.data() as { logoImageUrl?: string };
      extractAssetIds(branding.logoImageUrl);
    }
    for (const pageDoc of pagesSnap.docs) {
      const page = pageDoc.data() as {
        featuredImageUrl?: string;
        blocks?: Array<{ imageUrl?: string; slides?: Array<{ imageUrl?: string }> }>;
      };
      extractAssetIds(page.featuredImageUrl);
      if (Array.isArray(page.blocks)) {
        for (const blk of page.blocks) {
          extractAssetIds(blk?.imageUrl);
          if (Array.isArray(blk?.slides)) {
            for (const slide of blk.slides) {
              extractAssetIds(slide?.imageUrl);
            }
          }
        }
      }
    }
  } catch {
    // Preserve conservatively if inspection fails
  }
  return assetIds;
}

async function resetSecretsInFirestoreAndServer(): Promise<number> {
  let cleared = 0;
  try {
    const res = await resetAllAdminSecrets({ skipAuditLog: true });
    cleared = res.clearedKeys.length;
  } catch {
    // Also clean Firestore documents directly if server endpoint encounters transient error
  }

  try {
    const snap = await getDocs(collection(db, 'adminSecrets'));
    if (!snap.empty) {
      const extraDeleted = await deleteDocRefsInBatches(snap.docs.map((d) => d.ref));
      cleared = Math.max(cleared, extraDeleted);
    }
  } catch (error) {
    if (cleared === 0) {
      handleFirestoreError(error, OperationType.DELETE, 'adminSecrets');
    }
  }

  return cleared;
}

async function deletePlatformSettingsDocs(): Promise<number> {
  const settingIds = ['google', 'social', 'ai', 'email', 'firebase'];
  const refs = settingIds.map((id) => doc(db, 'platformSettings', id));
  try {
    return await deleteDocRefsInBatches(refs);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'platformSettings');
  }
}

export async function executeDangerReset(params: {
  scope: DangerResetScope;
  actorUid: string;
  actorName: string;
  onProgress?: (label: string) => void;
}): Promise<DangerResetResult> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid !== params.actorUid) {
    throw new Error('Verified administrator authentication is required for this reset operation.');
  }

  const adminUids = await collectAdminUidSet(params.actorUid);
  if (!adminUids.has(params.actorUid)) {
    throw new Error('Only active administrators may perform destructive resets.');
  }

  const details: DangerResetCollectionResult[] = [];
  const track = (target: string, deletedCount: number, resetApplied = true) => {
    details.push({ target, deletedCount, resetApplied });
  };

  const progress = (msg: string) => {
    params.onProgress?.(msg);
  };

  if (params.scope === 'reset_jobs' || params.scope === 'reset_all_except_cms') {
    progress('Clearing job postings, applications, and interview records...');
    const jobCollections = [
      'jobs',
      'applications',
      'savedJobs',
      'savedSearches',
      'shareEvents',
      'jobInvitations',
      'interviewMonitors',
      'interviewSalarySummaries',
      'screeningReports',
      'emailNotifications',
    ];
    for (const coll of jobCollections) {
      track(coll, await deleteEntireCollection(coll));
    }
    track(
      'messageThreads',
      await deleteCollectionWithSubcollection({
        collectionName: 'messageThreads',
        subcollectionName: 'messages',
      })
    );
    if (params.scope === 'reset_jobs') {
      await resetCatalogModerationDoc(params.actorUid, { clearJobs: true });
      track('siteConfig/catalogModeration', 1, true);
    }
  }

  if (params.scope === 'reset_job_seekers') {
    progress('Clearing job seeker accounts, resumes, and applications...');
    const { deletedUsers, deletedUids } = await deleteMatchingUsers({
      actorUid: params.actorUid,
      adminUids,
      rolesToDelete: new Set<PrimaryRole>(['JOB_SEEKER']),
    });
    track('users (JOB_SEEKER)', deletedUsers);
    track('seekerProfiles', await deleteNonAdminSeekerProfiles(adminUids));
    track(
      'resumes',
      await deleteCollectionWithSubcollection({
        collectionName: 'resumes',
        subcollectionName: 'fileChunks',
      })
    );
    for (const coll of [
      'applications',
      'savedJobs',
      'savedSearches',
      'jobInvitations',
      'assessmentAttempts',
      'assessmentCertificates',
    ]) {
      track(coll, await deleteEntireCollection(coll));
    }
    track(
      'userActivityLogs (JOB_SEEKER)',
      await deleteMatchingUserActivityLogs({
        targetUids: deletedUids.size > 0 ? deletedUids : undefined,
        excludeUids: adminUids,
      })
    );
    await resetCatalogModerationDoc(params.actorUid, { clearSeekers: true });
    track('siteConfig/catalogModeration', 1, true);
  }

  if (params.scope === 'reset_employers') {
    progress('Clearing employer accounts, companies, jobs, and Resume Bank data...');
    const { deletedUsers, deletedUids } = await deleteMatchingUsers({
      actorUid: params.actorUid,
      adminUids,
      rolesToDelete: new Set<PrimaryRole>(['EMPLOYER']),
    });
    track('users (EMPLOYER)', deletedUsers);
    for (const coll of [
      'employerCompanies',
      'jobs',
      'screeningReports',
      'jobInvitations',
      'interviewMonitors',
      'interviewSalarySummaries',
      'emailNotifications',
      'resumeBankExtractions',
    ]) {
      track(coll, await deleteEntireCollection(coll));
    }
    track(
      'employerResumes',
      await deleteCollectionWithSubcollection({
        collectionName: 'employerResumes',
        subcollectionName: 'fileChunks',
      })
    );
    track(
      'messageThreads',
      await deleteCollectionWithSubcollection({
        collectionName: 'messageThreads',
        subcollectionName: 'messages',
      })
    );
    track(
      'userActivityLogs (EMPLOYER)',
      await deleteMatchingUserActivityLogs({
        targetUids: deletedUids.size > 0 ? deletedUids : undefined,
        excludeUids: adminUids,
      })
    );
  }

  if (params.scope === 'reset_resumes_talents_profiles') {
    progress('Clearing resumes, Resume Bank uploads, and talent profiles...');
    track(
      'resumes',
      await deleteCollectionWithSubcollection({
        collectionName: 'resumes',
        subcollectionName: 'fileChunks',
      })
    );
    track(
      'employerResumes',
      await deleteCollectionWithSubcollection({
        collectionName: 'employerResumes',
        subcollectionName: 'fileChunks',
      })
    );
    track('resumeBankExtractions', await deleteEntireCollection('resumeBankExtractions'));
    track('seekerProfiles', await deleteEntireCollection('seekerProfiles'));
    await resetCatalogModerationDoc(params.actorUid, { clearSeekers: true });
    track('siteConfig/catalogModeration', 1, true);
  }

  if (params.scope === 'reset_all_except_cms') {
    progress('Clearing users, employers, resumes, assessments, and metrics...');
    const { deletedUsers } = await deleteMatchingUsers({
      actorUid: params.actorUid,
      adminUids,
      rolesToDelete: new Set<PrimaryRole>(['JOB_SEEKER', 'EMPLOYER', 'BLOGGER']),
    });
    track('users (non-admin)', deletedUsers);
    for (const coll of [
      'employerCompanies',
      'resumeBankExtractions',
      'assessmentAttempts',
      'assessmentCertificates',
      'platformMetrics',
    ]) {
      track(coll, await deleteEntireCollection(coll));
    }
    track('seekerProfiles', await deleteEntireCollection('seekerProfiles'));
    track(
      'resumes',
      await deleteCollectionWithSubcollection({
        collectionName: 'resumes',
        subcollectionName: 'fileChunks',
      })
    );
    track(
      'employerResumes',
      await deleteCollectionWithSubcollection({
        collectionName: 'employerResumes',
        subcollectionName: 'fileChunks',
      })
    );

    const cmsAssetIds = await collectCmsReferencedMediaAssetIds();
    track(
      'mediaAssets (non-CMS)',
      await deleteCollectionWithSubcollection({
        collectionName: 'mediaAssets',
        subcollectionName: 'fileChunks',
        skipDocIds: cmsAssetIds,
      })
    );
    track(
      'userActivityLogs (non-admin)',
      await deleteMatchingUserActivityLogs({
        excludeUids: adminUids,
      })
    );
    track('platformSettings', await deletePlatformSettingsDocs());
    await resetCatalogModerationDoc(params.actorUid, { clearSeekers: true, clearJobs: true });
    track('siteConfig/catalogModeration', 1, true);
  }

  if (params.scope === 'reset_secrets' || params.scope === 'reset_all_except_cms') {
    progress('Resetting secrets in Firestore and server runtime...');
    track('adminSecrets', await resetSecretsInFirestoreAndServer(), true);
  }

  if (params.scope === 'reset_dropdowns' || params.scope === 'reset_all_except_cms') {
    progress('Restoring default drop-down lists in Firestore...');
    track(
      'siteConfig/dropdowns',
      await resetDropdownsAndTaxonomyInFirestore(params.actorUid),
      true
    );
  }

  const totalDeleted = details.reduce((sum, item) => sum + item.deletedCount, 0);
  const option = getDangerResetOption(params.scope);

  await recordAuditLog({
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: 'ADMIN',
    action: 'SYSTEM_DATA_RESET',
    targetCollection: 'systemReset',
    targetId: params.scope,
    summary: `Executed "${option.titleEn}" (${details.length} Firestore targets synced, ${totalDeleted} document(s) cleared/reset).`,
    severity: 'CRITICAL',
  });

  if (
    typeof window !== 'undefined' &&
    (params.scope === 'reset_all_except_cms' ||
      params.scope === 'reset_job_seekers' ||
      params.scope === 'reset_resumes_talents_profiles')
  ) {
    window.dispatchEvent(new CustomEvent('buildhire:profile-updated'));
  }

  return {
    scope: params.scope,
    totalDeleted,
    resetOperations: details.length,
    details,
    completedAtIso: new Date().toISOString(),
  };
}
