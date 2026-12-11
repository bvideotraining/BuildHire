import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  enableNetwork,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  SEED_CATEGORIES,
  SEED_CERTIFICATIONS,
  SEED_JOBS,
  SEED_SKILLS,
  SEED_TESTS,
} from '../db/seedData';
import { SEED_TALENT } from '../db/seedTalent';
import {
  generateDefaultProfileSlug,
  resolvePublicProfileThemeId,
  sanitizeCustomProfileSlug,
} from './publicProfile';
import type { Lang } from '../data/productPlan';
import {
  formatStructuredExperienceText,
  mergeSkillsSummaryText,
  sanitizeExperienceEntries,
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
  type StructuredExperienceEntry,
} from './resumeProfileBuilder';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const FORCE_LONG_POLLING_STORAGE_KEY = 'bh_firestore_force_long_polling';
const AUTO_SYNC_ROLES_STORAGE_KEY = 'bh_firestore_auto_sync_roles';
export const AUTO_SYNC_ROLES_UPDATED_EVENT = 'buildhire:auto-sync-roles-updated';

export function readForceLongPollingPreference(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(FORCE_LONG_POLLING_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
  return false;
}

export function setFirestoreLongPollingPreference(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FORCE_LONG_POLLING_STORAGE_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
}

export function readAutoSyncUserRolesPreference(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(AUTO_SYNC_ROLES_STORAGE_KEY) !== 'false';
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
  return true;
}

export function setAutoSyncUserRolesPreference(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUTO_SYNC_ROLES_STORAGE_KEY, enabled ? 'true' : 'false');
      window.dispatchEvent(
        new CustomEvent(AUTO_SYNC_ROLES_UPDATED_EVENT, { detail: { enabled } })
      );
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
}

function createFirestoreInstance(): Firestore {
  const forceLongPolling = readForceLongPollingPreference();
  try {
    return initializeFirestore(
      app,
      forceLongPolling
        ? {
            experimentalForceLongPolling: true,
            experimentalLongPollingOptions: { timeoutSeconds: 15 },
          }
        : {
            experimentalAutoDetectLongPolling: true,
            experimentalLongPollingOptions: { timeoutSeconds: 15 },
          },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

function createAuthInstance(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    try {
      return getAuth(app);
    } catch {
      return initializeAuth(app, {
        persistence: inMemoryPersistence,
      });
    }
  }
}

setLogLevel('silent');
export const db = createFirestoreInstance();
export const auth = createAuthInstance();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const ADMIN_BOOTSTRAP_EMAIL = 'hr.mecgegypt@gmail.com';

export const FIREBASE_RUNTIME_SUMMARY = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
  storageBucket: firebaseConfig.storageBucket,
  appId: firebaseConfig.appId,
  messagingSenderId: firebaseConfig.messagingSenderId,
  measurementId: firebaseConfig.measurementId || '',
  hasOAuthClientId: Boolean(firebaseConfig.oAuthClientId),
  oAuthClientId: firebaseConfig.oAuthClientId || '',
} as const;

export type PrimaryRole = 'JOB_SEEKER' | 'EMPLOYER' | 'BLOGGER' | 'ADMIN';

export type SpecializationTrack =
  | 'FIELD_TRADES'
  | 'SITE_ENGINEERING'
  | 'BIM_PLANNING'
  | 'SAFETY_HSE'
  | 'ADMIN_ASSISTANT'
  | 'HUMAN_RESOURCES'
  | 'ACCOUNTING_FINANCE'
  | 'PROCUREMENT'
  | 'OFFICE_SUPPORT'
  | (string & {});

export type AvailabilityStatus =
  | 'IMMEDIATE'
  | 'TWO_WEEKS'
  | 'ONE_MONTH'
  | 'NOT_LOOKING'
  | (string & {});
export type ProfilePrivacy = 'PUBLIC' | 'EMPLOYERS_ONLY' | 'HIDDEN';
export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface SpecializationOption {
  value: SpecializationTrack;
  group: 'field' | 'office';
  label: { en: string; ar: string };
}

export const SPECIALIZATION_OPTIONS: SpecializationOption[] = [
  {
    value: 'SITE_ENGINEERING',
    group: 'field',
    label: { en: 'Site & Civil Engineering', ar: 'الهندسة المدنية والموقع' },
  },
  {
    value: 'FIELD_TRADES',
    group: 'field',
    label: { en: 'Field Trades & Equipment Operators', ar: 'المهن الميدانية ومشغلو المعدات' },
  },
  {
    value: 'BIM_PLANNING',
    group: 'field',
    label: { en: 'BIM, AutoCAD, Revit & Planning (P6)', ar: 'نمذجة BIM والتخطيط الهندسي' },
  },
  {
    value: 'SAFETY_HSE',
    group: 'field',
    label: { en: 'Health, Safety & Environment (HSE)', ar: 'الصحة والسلامة المهنية HSE' },
  },
  {
    value: 'ADMIN_ASSISTANT',
    group: 'office',
    label: { en: 'Administrative Office Assistant', ar: 'مساعد إداري ومكتبي' },
  },
  {
    value: 'HUMAN_RESOURCES',
    group: 'office',
    label: { en: 'Human Resources (HR)', ar: 'الموارد البشرية' },
  },
  {
    value: 'ACCOUNTING_FINANCE',
    group: 'office',
    label: { en: 'Accounting & Finance', ar: 'المحاسبة والمالية' },
  },
  {
    value: 'PROCUREMENT',
    group: 'office',
    label: { en: 'Procurement & Supply Chain', ar: 'المشتريات وسلاسل الإمداد' },
  },
  {
    value: 'OFFICE_SUPPORT',
    group: 'office',
    label: { en: 'Office Boy & Office Operations Support', ar: 'خدمات المكتب والدعم التشغيلي' },
  },
];

export interface UserPublicDoc {
  uid: string;
  displayName: string;
  primaryRole: PrimaryRole;
  specialization: SpecializationTrack;
  locale: Lang;
  accountStatus?: 'ACTIVE' | 'SUSPENDED';
  verified?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateDoc {
  uid: string;
  email: string;
  phone?: string;
  phone2?: string;
  updatedAt?: Timestamp;
}

export interface SeekerProfileInput {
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
  detailedResumeId?: string;
  resumeTemplateId?: string;
  profileSlug?: string;
  profileThemeId?: string;
  defaultExpectedSalary?: number;
  defaultCoverPitch?: string;
  moderationStatus?: 'ACTIVE' | 'SUSPENDED';
  preSuspendPrivacy?: ProfilePrivacy;
  moderationNote?: string;
}

export interface SeekerProfileDoc extends SeekerProfileInput {
  uid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CatalogModerationConfig {
  hiddenSeekerUids: string[];
  deletedSeekerUids: string[];
  pausedJobIds: string[];
  deletedJobIds: string[];
}

export interface EmployerCompanyInput {
  name: string;
  industrySector: string;
  companySize: string;
  headquarters: string;
  safetyRecordText: string;
}

export interface EmployerCompanyDoc extends EmployerCompanyInput {
  id: string;
  ownerUid: string;
  verificationStatus: VerificationStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirestoreOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code).toLowerCase()
      : '';
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error ?? '').toLowerCase();

  return (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'firestore/deadline-exceeded' ||
    message.includes('the client is offline') ||
    message.includes('client is offline') ||
    message.includes('failed to get document from server') ||
    message.includes("backend didn't respond") ||
    message.includes('could not reach cloud firestore backend')
  );
}

type RestReachabilityStatus = 'reachable' | 'bad_config' | 'offline';

function createTimeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

async function probeFirestoreRestReachability(): Promise<RestReachabilityStatus> {
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey || !firebaseConfig.firestoreDatabaseId) {
    return 'bad_config';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: createTimeoutSignal(4500),
    });
    if (res.ok || res.status === 404) {
      return 'reachable';
    }
    if (res.status === 400 || res.status === 403) {
      return 'bad_config';
    }
    return 'offline';
  } catch {
    return 'offline';
  }
}

let inFlightConnectionTest: Promise<boolean> | null = null;

export async function testConnection(): Promise<boolean> {
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey || !firebaseConfig.firestoreDatabaseId) {
    console.error('Please check your Firebase configuration.');
    return false;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  if (inFlightConnectionTest) {
    return inFlightConnectionTest;
  }

  inFlightConnectionTest = (async () => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        return true;
      }

      const restStatus = await probeFirestoreRestReachability();
      if (restStatus === 'bad_config') {
        console.error('Please check your Firebase configuration.');
        return false;
      }
      if (restStatus === 'offline') {
        return false;
      }

      try {
        await new Promise((resolve) => setTimeout(resolve, 400));
        await enableNetwork(db);
        await getDocFromServer(doc(db, 'test', 'connection'));
        return true;
      } catch {
        // REST probe already confirmed the Firebase config & backend are valid and reachable.
        return true;
      }
    } finally {
      inFlightConnectionTest = null;
    }
  })();

  return inFlightConnectionTest;
}

if (typeof window !== 'undefined' && navigator.onLine !== false) {
  void testConnection();
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export type UserActivityCategory =
  | 'PROFILE_UPDATE'
  | 'JOB_APPLICATION'
  | 'PASSWORD_RESET'
  | 'RESUME_UPDATE'
  | 'ASSESSMENT'
  | 'JOB_POST'
  | 'ACCOUNT_SECURITY';

export async function recordUserActivity(params: {
  userUid: string;
  category: UserActivityCategory;
  title: string;
  detail?: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return;
  }

  const cleanUserUid = params.userUid.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const cleanActorUid = currentUser.uid.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (!cleanUserUid || !cleanActorUid) return;

  const eventId = `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.slice(0, 128);
  const rawTitle = params.title.trim();
  const cleanTitle = (rawTitle.length >= 2 ? rawTitle : 'Account activity').slice(0, 160);
  const cleanDetail = (params.detail ?? '').trim().slice(0, 400);

  try {
    await setDoc(doc(db, 'userActivityLogs', eventId), {
      id: eventId,
      userUid: cleanUserUid,
      actorUid: cleanActorUid,
      category: params.category,
      title: cleanTitle,
      detail: cleanDetail,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking activity logging
  }
}

async function fetchUserPublicDocViaRest(uid: string): Promise<UserPublicDoc | null> {
  const currentUser = auth.currentUser;
  if (!currentUser || !firebaseConfig.projectId || !firebaseConfig.firestoreDatabaseId) {
    return null;
  }
  const idToken = await currentUser.getIdToken();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/users/${encodeURIComponent(uid)}`;
  const res = await fetch(url, {
    method: 'GET',
    signal: createTimeoutSignal(5000),
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore REST fallback failed (${res.status})`);
  }
  const payload = (await res.json()) as {
    fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
  };
  const f = payload.fields;
  if (!f) return null;
  const rawRole = f.primaryRole?.stringValue;
  const primaryRole: PrimaryRole =
    rawRole === 'ADMIN' || rawRole === 'EMPLOYER' || rawRole === 'BLOGGER' || rawRole === 'JOB_SEEKER'
      ? rawRole
      : 'JOB_SEEKER';
  const rawStatus = f.accountStatus?.stringValue;
  const accountStatus: 'ACTIVE' | 'SUSPENDED' | undefined =
    rawStatus === 'SUSPENDED' ? 'SUSPENDED' : rawStatus === 'ACTIVE' ? 'ACTIVE' : undefined;
  return {
    uid: f.uid?.stringValue || uid,
    displayName: f.displayName?.stringValue || currentUser.displayName || 'BuildHire User',
    primaryRole,
    specialization: f.specialization?.stringValue || 'SITE_ENGINEERING',
    locale: f.locale?.stringValue === 'ar' ? 'ar' : 'en',
    ...(accountStatus ? { accountStatus } : {}),
    ...(typeof f.verified?.booleanValue === 'boolean' ? { verified: f.verified.booleanValue } : {}),
  };
}

export async function getUserPublicDoc(uid: string): Promise<UserPublicDoc | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserPublicDoc;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      try {
        await enableNetwork(db);
        const retrySnap = await getDoc(doc(db, 'users', uid));
        if (!retrySnap.exists()) return null;
        return retrySnap.data() as UserPublicDoc;
      } catch (retryError) {
        if (isFirestoreOfflineError(retryError)) {
          try {
            return await fetchUserPublicDocViaRest(uid);
          } catch {
            throw retryError;
          }
        }
        handleFirestoreError(retryError, OperationType.GET, path);
      }
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncUserRecords(params: {
  user: User;
  primaryRole: 'JOB_SEEKER' | 'EMPLOYER';
  specialization: SpecializationTrack;
  locale: Lang;
  displayName?: string;
}): Promise<UserPublicDoc> {
  const { user, primaryRole, specialization, locale } = params;
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/account`;
  const cleanName = (params.displayName || user.displayName || user.email?.split('@')[0] || 'BuildHire User')
    .trim()
    .slice(0, 120);

  let publicDoc: UserPublicDoc;

  try {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: cleanName,
        primaryRole,
        specialization,
        locale,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      publicDoc = {
        uid,
        displayName: cleanName,
        primaryRole,
        specialization,
        locale,
      };
    } else {
      const existingData = existingSnap.data() as Partial<UserPublicDoc>;
      const nextDisplayName = cleanName || existingData.displayName || 'BuildHire User';
      const nextSpec = existingData.specialization || specialization;
      const needsUpdate =
        Boolean(existingData.createdAt) &&
        (existingData.displayName !== nextDisplayName ||
          existingData.specialization !== nextSpec ||
          existingData.locale !== locale);

      if (needsUpdate) {
        await updateDoc(userRef, {
          displayName: nextDisplayName,
          specialization: nextSpec,
          locale,
          updatedAt: serverTimestamp(),
        });
        void recordUserActivity({
          userUid: uid,
          category: 'PROFILE_UPDATE',
          title: 'Account profile synchronized',
          detail: `${nextDisplayName} · ${nextSpec} · Locale ${locale.toUpperCase()}`,
        });
      }
      publicDoc = {
        uid,
        displayName: nextDisplayName,
        primaryRole: existingData.primaryRole ?? primaryRole,
        specialization: nextSpec,
        locale: existingData.locale ?? locale,
        accountStatus: existingData.accountStatus,
        verified: existingData.verified,
        createdAt: existingData.createdAt,
        updatedAt: existingData.updatedAt,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    const privateRef = doc(db, 'users', uid, 'private', 'account');
    const privateSnap = await getDoc(privateRef);
    const email = (user.email || 'unknown@buildhire.local').slice(0, 200);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return publicDoc;
}

export async function updateUserLocale(uid: string, locale: Lang): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        locale,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getUserPrivateContact(uid: string): Promise<UserPrivateDoc | null> {
  const path = `users/${uid}/private/account`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (!snap.exists()) return null;
    return snap.data() as UserPrivateDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPrivateContact(
  uid: string,
  params: { email: string; phone?: string; phone2?: string }
): Promise<void> {
  const path = `users/${uid}/private/account`;
  const cleanEmail = (params.email.trim() || auth.currentUser?.email || 'user@buildhire.local').slice(0, 200);
  const cleanPhone = (params.phone || '').trim().slice(0, 40);
  const cleanPhone2 = (params.phone2 || '').trim().slice(0, 40);

  try {
    const privateRef = doc(db, 'users', uid, 'private', 'account');
    const snap = await getDoc(privateRef);
    if (!snap.exists()) {
      await setDoc(privateRef, {
        uid,
        email: cleanEmail,
        phone: cleanPhone,
        phone2: cleanPhone2,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email: cleanEmail,
        phone: cleanPhone,
        phone2: cleanPhone2,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getSeekerProfile(uid: string): Promise<SeekerProfileDoc | null> {
  const path = `seekerProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'seekerProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as SeekerProfileDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function isProfileSlugAvailable(
  rawSlug: string,
  excludeUid?: string
): Promise<boolean> {
  const cleanSlug = sanitizeCustomProfileSlug(rawSlug);
  if (!cleanSlug) return false;
  try {
    const q = query(
      collection(db, 'seekerProfiles'),
      where('profileSlug', '==', cleanSlug),
      where('privacy', '==', 'PUBLIC'),
      limit(2)
    );
    const snap = await getDocs(q);
    return snap.docs.every((d) => (d.data() as SeekerProfileDoc).uid === excludeUid || d.id === excludeUid);
  } catch {
    return true;
  }
}

export async function fetchCatalogModerationConfig(): Promise<CatalogModerationConfig> {
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'catalogModeration'));
    if (!snap.exists()) {
      return {
        hiddenSeekerUids: [],
        deletedSeekerUids: [],
        pausedJobIds: [],
        deletedJobIds: [],
      };
    }
    const data = snap.data() as {
      hiddenSeekerUids?: unknown;
      deletedSeekerUids?: unknown;
      pausedJobIds?: unknown;
      deletedJobIds?: unknown;
    };
    return {
      hiddenSeekerUids: Array.isArray(data.hiddenSeekerUids)
        ? data.hiddenSeekerUids.filter((id): id is string => typeof id === 'string')
        : [],
      deletedSeekerUids: Array.isArray(data.deletedSeekerUids)
        ? data.deletedSeekerUids.filter((id): id is string => typeof id === 'string')
        : [],
      pausedJobIds: Array.isArray(data.pausedJobIds)
        ? data.pausedJobIds.filter((id): id is string => typeof id === 'string')
        : [],
      deletedJobIds: Array.isArray(data.deletedJobIds)
        ? data.deletedJobIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return {
      hiddenSeekerUids: [],
      deletedSeekerUids: [],
      pausedJobIds: [],
      deletedJobIds: [],
    };
  }
}

export async function getPublicSeekerProfileBySlugOrUid(
  slugOrUid: string,
  options?: { currentUid?: string | null; isEmployerOrAdmin?: boolean }
): Promise<{
  profile: SeekerProfileDoc | null;
  visibilityStatus: 'FOUND' | 'NOT_FOUND' | 'RESTRICTED';
}> {
  const rawTarget = slugOrUid.trim();
  if (!rawTarget) {
    return { profile: null, visibilityStatus: 'NOT_FOUND' };
  }
  const cleanSlug = sanitizeCustomProfileSlug(rawTarget) || rawTarget.toLowerCase();

  // 1. If the viewer is signed in, check if they own this slug/uid first so private/HIDDEN preview works.
  if (options?.currentUid) {
    try {
      const ownSnap = await getDoc(doc(db, 'seekerProfiles', options.currentUid));
      if (ownSnap.exists()) {
        const ownData = ownSnap.data() as SeekerProfileDoc;
        const ownEffectiveSlug =
          sanitizeCustomProfileSlug(ownData.profileSlug) ||
          generateDefaultProfileSlug(ownData.displayName, ownData.uid);
        if (
          options.currentUid === rawTarget ||
          ownData.uid === rawTarget ||
          ownEffectiveSlug === cleanSlug ||
          ownData.profileSlug === cleanSlug
        ) {
          return { profile: { ...ownData, uid: ownData.uid || ownSnap.id }, visibilityStatus: 'FOUND' };
        }
      }
    } catch {
      // Fall through to public/employer lookup
    }
  }

  // 2. Public profile slug query (open to everyone including guests)
  try {
    const publicBySlug = query(
      collection(db, 'seekerProfiles'),
      where('profileSlug', '==', cleanSlug),
      where('privacy', '==', 'PUBLIC'),
      limit(1)
    );
    const snap = await getDocs(publicBySlug);
    if (!snap.empty) {
      const docSnap = snap.docs[0];
      const data = docSnap.data() as SeekerProfileDoc;
      if (data.moderationStatus === 'SUSPENDED') {
        return { profile: null, visibilityStatus: 'RESTRICTED' };
      }
      return { profile: { ...data, uid: data.uid || docSnap.id }, visibilityStatus: 'FOUND' };
    }
  } catch {
    // Continue fallback checks
  }

  // 3. Verified Employer/Admin query for EMPLOYERS_ONLY profiles by slug
  if (options?.isEmployerOrAdmin) {
    try {
      const empBySlug = query(
        collection(db, 'seekerProfiles'),
        where('profileSlug', '==', cleanSlug),
        where('privacy', '==', 'EMPLOYERS_ONLY'),
        limit(1)
      );
      const snap = await getDocs(empBySlug);
      if (!snap.empty) {
        const docSnap = snap.docs[0];
        const data = docSnap.data() as SeekerProfileDoc;
        if (data.moderationStatus === 'SUSPENDED') {
          return { profile: null, visibilityStatus: 'RESTRICTED' };
        }
        return { profile: { ...data, uid: data.uid || docSnap.id }, visibilityStatus: 'FOUND' };
      }
    } catch {
      // Continue
    }
  }

  // 4. Direct UID lookup (works if URL used ?profile=<uid> instead of ?profile=<slug>)
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(rawTarget)) {
    try {
      const directSnap = await getDoc(doc(db, 'seekerProfiles', rawTarget));
      if (directSnap.exists()) {
        const data = directSnap.data() as SeekerProfileDoc;
        if (data.moderationStatus === 'SUSPENDED' && options?.currentUid !== (data.uid || directSnap.id)) {
          return { profile: null, visibilityStatus: 'RESTRICTED' };
        }
        return { profile: { ...data, uid: data.uid || directSnap.id }, visibilityStatus: 'FOUND' };
      }
    } catch {
      // Likely permission-denied because profile is EMPLOYERS_ONLY/HIDDEN/SUSPENDED and visitor is guest
      return { profile: null, visibilityStatus: 'RESTRICTED' };
    }
  }

  // 5. Fallback to seeded catalog profiles when linked from Talent Directory
  const seedMatch = SEED_TALENT.find((c) => {
    const seedSlug = generateDefaultProfileSlug(c.displayName, c.uid);
    return (
      c.uid.toLowerCase() === rawTarget.toLowerCase() ||
      seedSlug === cleanSlug
    );
  });
  if (seedMatch) {
    const catalogMod = await fetchCatalogModerationConfig();
    if (catalogMod.deletedSeekerUids.includes(seedMatch.uid)) {
      return { profile: null, visibilityStatus: 'NOT_FOUND' };
    }
    if (catalogMod.hiddenSeekerUids.includes(seedMatch.uid)) {
      return { profile: null, visibilityStatus: 'RESTRICTED' };
    }
    if (seedMatch.privacy === 'PUBLIC' || options?.isEmployerOrAdmin) {
      return {
        profile: {
          ...seedMatch,
          profileSlug: generateDefaultProfileSlug(seedMatch.displayName, seedMatch.uid),
          profileThemeId: 'cobalt-horizon',
        },
        visibilityStatus: 'FOUND',
      };
    }
    return { profile: null, visibilityStatus: 'RESTRICTED' };
  }

  return { profile: null, visibilityStatus: 'NOT_FOUND' };
}

export async function saveSeekerProfile(
  uid: string,
  payload: SeekerProfileInput
): Promise<SeekerProfileDoc> {
  const path = `seekerProfiles/${uid}`;

  try {
    const ref = doc(db, 'seekerProfiles', uid);
    const snap = await getDoc(ref);
    const existing = snap.exists() ? (snap.data() as Partial<SeekerProfileDoc>) : null;

    const mergedExperienceEntries =
      payload.experienceEntries !== undefined
        ? sanitizeExperienceEntries(payload.experienceEntries)
        : existing?.experienceEntries !== undefined
          ? sanitizeExperienceEntries(existing.experienceEntries)
          : undefined;

    const rawExperienceText =
      payload.experienceText !== undefined
        ? payload.experienceText.trim()
        : mergedExperienceEntries && mergedExperienceEntries.length > 0
          ? formatStructuredExperienceText(mergedExperienceEntries)
          : existing?.experienceText ?? '';

    const nextCoreComp =
      payload.coreCompetenciesText !== undefined
        ? payload.coreCompetenciesText.trim().slice(0, 800)
        : existing?.coreCompetenciesText;
    const nextTechSkills =
      payload.technicalSkillsText !== undefined
        ? payload.technicalSkillsText.trim().slice(0, 600)
        : existing?.technicalSkillsText;
    const nextCompSkills =
      payload.computerSkillsText !== undefined
        ? payload.computerSkillsText.trim().slice(0, 600)
        : existing?.computerSkillsText;
    const nextSoftSkills =
      payload.softSkillsText !== undefined
        ? payload.softSkillsText.trim().slice(0, 600)
        : existing?.softSkillsText;

    const mergedSkills = mergeSkillsSummaryText({
      skillsText: payload.skillsText,
      coreCompetenciesText: nextCoreComp,
      technicalSkillsText: nextTechSkills,
      computerSkillsText: nextCompSkills,
      softSkillsText: nextSoftSkills,
    });

    const cleanPayload: SeekerProfileInput = {
      displayName: (payload.displayName.trim() || 'BuildHire Candidate').slice(0, 120),
      headline: (payload.headline.trim() || payload.jobTitle?.trim() || 'Construction Specialist').slice(0, 180),
      specialization: payload.specialization,
      yearsExperience: Math.max(0, Math.min(60, Number(payload.yearsExperience) || 0)),
      city: (payload.city.trim() || 'Cairo').slice(0, 100),
      availability: payload.availability,
      willingToRelocate: Boolean(payload.willingToRelocate),
      remoteSiteOk: Boolean(payload.remoteSiteOk),
      shiftWorkOk: Boolean(payload.shiftWorkOk),
      privacy: existing?.moderationStatus === 'SUSPENDED' ? 'HIDDEN' : payload.privacy,
      completenessScore: Math.max(0, Math.min(100, Math.round(payload.completenessScore))),
      certificationsText: payload.certificationsText.trim().slice(0, 500),
      skillsText: (mergedSkills || payload.skillsText.trim()).slice(0, 600),
    };

    const optionalFields: Partial<SeekerProfileInput> = {};
    const jobTitle = payload.jobTitle !== undefined ? payload.jobTitle.trim().slice(0, 140) : existing?.jobTitle;
    if (jobTitle !== undefined) optionalFields.jobTitle = jobTitle;

    const profileImageUrl =
      payload.profileImageUrl !== undefined
        ? sanitizeProfileImageUrl(payload.profileImageUrl)
        : existing?.profileImageUrl;
    if (profileImageUrl !== undefined) optionalFields.profileImageUrl = profileImageUrl;

    const linkedinUrl =
      payload.linkedinUrl !== undefined
        ? sanitizeLinkedinProfileUrl(payload.linkedinUrl)
        : existing?.linkedinUrl;
    if (linkedinUrl !== undefined) optionalFields.linkedinUrl = linkedinUrl;

    const summary = payload.summary !== undefined ? payload.summary.trim().slice(0, 1500) : existing?.summary;
    if (summary !== undefined) optionalFields.summary = summary;

    if (nextCoreComp !== undefined) optionalFields.coreCompetenciesText = nextCoreComp;
    if (rawExperienceText !== undefined && (payload.experienceText !== undefined || existing?.experienceText !== undefined || mergedExperienceEntries)) {
      optionalFields.experienceText = rawExperienceText.slice(0, 4000);
    }
    if (mergedExperienceEntries !== undefined) optionalFields.experienceEntries = mergedExperienceEntries;

    const educationText =
      payload.educationText !== undefined ? payload.educationText.trim().slice(0, 1500) : existing?.educationText;
    if (educationText !== undefined) optionalFields.educationText = educationText;

    const languagesText =
      payload.languagesText !== undefined ? payload.languagesText.trim().slice(0, 400) : existing?.languagesText;
    if (languagesText !== undefined) optionalFields.languagesText = languagesText;

    if (nextCompSkills !== undefined) optionalFields.computerSkillsText = nextCompSkills;
    if (nextSoftSkills !== undefined) optionalFields.softSkillsText = nextSoftSkills;
    if (nextTechSkills !== undefined) optionalFields.technicalSkillsText = nextTechSkills;

    const detailedResumeId =
      payload.detailedResumeId !== undefined
        ? payload.detailedResumeId.trim().slice(0, 128)
        : existing?.detailedResumeId;
    if (detailedResumeId !== undefined) optionalFields.detailedResumeId = detailedResumeId;

    const resumeTemplateId =
      payload.resumeTemplateId !== undefined
        ? payload.resumeTemplateId.trim().slice(0, 40)
        : existing?.resumeTemplateId;
    if (resumeTemplateId !== undefined) optionalFields.resumeTemplateId = resumeTemplateId;

    const requestedSlug =
      payload.profileSlug !== undefined
        ? sanitizeCustomProfileSlug(payload.profileSlug)
        : sanitizeCustomProfileSlug(existing?.profileSlug);
    optionalFields.profileSlug =
      requestedSlug || generateDefaultProfileSlug(cleanPayload.displayName, uid);

    const resolvedTheme =
      payload.profileThemeId !== undefined
        ? payload.profileThemeId
          ? resolvePublicProfileThemeId(payload.profileThemeId)
          : ''
        : existing?.profileThemeId !== undefined
          ? existing.profileThemeId
            ? resolvePublicProfileThemeId(existing.profileThemeId)
            : ''
          : 'cobalt-horizon';
    optionalFields.profileThemeId = resolvedTheme;

    const rawExpectedSalary =
      payload.defaultExpectedSalary !== undefined
        ? payload.defaultExpectedSalary
        : existing?.defaultExpectedSalary;
    if (typeof rawExpectedSalary === 'number' && Number.isFinite(rawExpectedSalary)) {
      optionalFields.defaultExpectedSalary = Math.max(0, Math.min(1000000, Math.round(rawExpectedSalary)));
    }

    const defaultCoverPitch =
      payload.defaultCoverPitch !== undefined
        ? payload.defaultCoverPitch.trim().slice(0, 1000)
        : existing?.defaultCoverPitch;
    if (defaultCoverPitch !== undefined) optionalFields.defaultCoverPitch = defaultCoverPitch;

    const finalPayload: SeekerProfileInput = {
      ...cleanPayload,
      ...optionalFields,
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        ...finalPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...finalPayload,
        updatedAt: serverTimestamp(),
      });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:profile-updated'));
    }
    void recordUserActivity({
      userUid: uid,
      category: 'PROFILE_UPDATE',
      title: !snap.exists() ? 'Created job seeker profile' : 'Updated detailed job seeker profile',
      detail: `${finalPayload.headline} · ${finalPayload.city} · ${finalPayload.completenessScore}% complete`,
    });
    return {
      uid,
      ...finalPayload,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getEmployerCompany(uid: string): Promise<EmployerCompanyDoc | null> {
  const path = `employerCompanies/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'employerCompanies', uid));
    if (!snap.exists()) return null;
    return snap.data() as EmployerCompanyDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveEmployerCompany(
  uid: string,
  payload: EmployerCompanyInput
): Promise<EmployerCompanyDoc> {
  const path = `employerCompanies/${uid}`;
  const cleanPayload: EmployerCompanyInput = {
    name: payload.name.trim().slice(0, 140),
    industrySector: payload.industrySector.trim().slice(0, 100),
    companySize: payload.companySize.trim().slice(0, 40),
    headquarters: payload.headquarters.trim().slice(0, 120),
    safetyRecordText: payload.safetyRecordText.trim().slice(0, 500),
  };

  try {
    const ref = doc(db, 'employerCompanies', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: uid,
        ownerUid: uid,
        ...cleanPayload,
        verificationStatus: 'PENDING',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void recordUserActivity({
        userUid: uid,
        category: 'PROFILE_UPDATE',
        title: 'Registered employer company profile',
        detail: `${cleanPayload.name} · ${cleanPayload.headquarters} · Pending verification`,
      });
      return {
        id: uid,
        ownerUid: uid,
        ...cleanPayload,
        verificationStatus: 'PENDING',
      };
    }
    const existingData = snap.data() as EmployerCompanyDoc;
    await updateDoc(ref, {
      ...cleanPayload,
      updatedAt: serverTimestamp(),
    });
    void recordUserActivity({
      userUid: uid,
      category: 'PROFILE_UPDATE',
      title: 'Updated employer company profile',
      detail: `${cleanPayload.name} · ${cleanPayload.headquarters}`,
    });
    return {
      ...existingData,
      ...cleanPayload,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedFirestoreDatabase(adminUid: string): Promise<{
  categories: number;
  skills: number;
  certifications: number;
  jobs: number;
  tests: number;
}> {
  const batch = writeBatch(db);

  for (const cat of SEED_CATEGORIES) {
    batch.set(doc(db, 'jobCategories', cat.id), cat);
  }
  for (const skill of SEED_SKILLS) {
    batch.set(doc(db, 'skills', skill.id), skill);
  }
  for (const cert of SEED_CERTIFICATIONS) {
    batch.set(doc(db, 'certifications', cert.id), cert);
  }
  for (const job of SEED_JOBS) {
    batch.set(doc(db, 'jobs', job.id), {
      id: job.id,
      slug: job.slug,
      ownerUid: adminUid,
      companyName: job.companyName,
      categorySlug: job.categorySlug,
      title: job.title,
      siteLocation: job.siteLocation,
      country: job.country,
      employmentType: job.employmentType,
      experienceLevel: job.experienceLevel,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: job.salaryCurrency,
      accommodationProvided: job.accommodationProvided,
      transportProvided: job.transportProvided,
      isUrgent: job.isUrgent,
      status: job.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const testTrack of SEED_TESTS) {
    batch.set(doc(db, 'testBank', testTrack.id), testTrack);
  }

  try {
    await batch.commit();
    return {
      categories: SEED_CATEGORIES.length,
      skills: SEED_SKILLS.length,
      certifications: SEED_CERTIFICATIONS.length,
      jobs: SEED_JOBS.length,
      tests: SEED_TESTS.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
  }
}

export async function fetchLiveSeedCounts(): Promise<{
  categories: number;
  skills: number;
  certifications: number;
  jobs: number;
  tests: number;
}> {
  try {
    const [cats, skills, certs, jobs, tests] = await Promise.all([
      getDocs(collection(db, 'jobCategories')),
      getDocs(collection(db, 'skills')),
      getDocs(collection(db, 'certifications')),
      getDocs(query(collection(db, 'jobs'), where('status', '==', 'PUBLISHED'))),
      getDocs(collection(db, 'testBank')),
    ]);
    return {
      categories: cats.size,
      skills: skills.size,
      certifications: certs.size,
      jobs: jobs.size,
      tests: tests.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'jobs');
  }
}
