import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  DEFAULT_AI_SETTING,
  DEFAULT_EMAIL_SETTING,
  DEFAULT_FIREBASE_SETTING,
  DEFAULT_GOOGLE_SETTING,
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_SOCIAL_SETTING,
  type AiSettingData,
  type EmailSettingData,
  type FirebaseSettingData,
  type GoogleSettingData,
  type RbacRoleId,
  type RolePermissionData,
  type SocialSettingData,
} from '../db/seedSettingsData';
import { recordAuditLog } from './adminFirestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
  readAutoSyncUserRolesPreference,
  setAutoSyncUserRolesPreference,
  setFirestoreLongPollingPreference,
  testConnection,
} from './firebase';
import { normalizeFirebaseSettingsDoc } from './roleSync';
import type { EmailProviderStatusResponse } from './notificationService';

export interface ServerSettingsStatus {
  ok: boolean;
  geminiConfigured: boolean;
  anthropicConfigured?: boolean;
  hasAnthropicApiKey?: boolean;
  hasAnthropicModelEnv?: boolean;
  anthropicModel?: string;
  linkedinOAuthConfigured?: boolean;
  hasLinkedinClientId?: boolean;
  hasLinkedinClientSecret?: boolean;
  linkedinRedirectUri?: string;
  appBaseUrl?: string;
  defaultModel: string;
  supportedModels: string[];
  firebaseProjectId: string;
  hasFirebaseApiKey: boolean;
  emailNotificationProvider?: EmailProviderStatusResponse;
  timestamp: string;
}

export interface FirebaseDiagnosticResult {
  connected: boolean;
  latencyMs: number;
  checkedAt: string;
}

export interface SettingsBundleSnapshot {
  firebase: FirebaseSettingData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp };
  google: GoogleSettingData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp };
  social: SocialSettingData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp };
  ai: AiSettingData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp };
  email: EmailSettingData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp };
  roles: Array<RolePermissionData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp }>;
  serverStatus: ServerSettingsStatus | null;
}

export async function fetchServerSettingsStatus(): Promise<ServerSettingsStatus | null> {
  try {
    const res = await fetch('/api/settings/status');
    if (!res.ok) return null;
    return (await res.json()) as ServerSettingsStatus;
  } catch {
    return null;
  }
}

export async function runFirebaseDiagnostic(): Promise<FirebaseDiagnosticResult> {
  const started = performance.now();
  const connected = await testConnection();
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  return {
    connected,
    latencyMs,
    checkedAt: new Date().toLocaleTimeString(),
  };
}

export async function fetchSettingsBundle(isAdmin: boolean): Promise<SettingsBundleSnapshot> {
  const serverStatus = await fetchServerSettingsStatus();

  let roleDocs: Array<RolePermissionData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp }> =
    DEFAULT_ROLE_PERMISSIONS.map((r) => ({ ...r, source: 'catalog' }));

  try {
    const rolesSnap = await getDocs(collection(db, 'rolePermissions'));
    const byId = new Map<string, RolePermissionData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp }>();
    for (const def of DEFAULT_ROLE_PERMISSIONS) {
      byId.set(def.roleId, { ...def, source: 'catalog' });
    }
    for (const d of rolesSnap.docs) {
      const data = d.data() as RolePermissionData & { updatedAt?: Timestamp };
      byId.set(d.id, { ...data, roleId: d.id as RbacRoleId, source: 'firestore' });
    }
    roleDocs = ['ADMIN', 'EMPLOYER', 'JOB_SEEKER', 'BLOGGER']
      .map((id) => byId.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  } catch {
    // Keep catalog defaults if offline or unavailable
  }

  let firebase: SettingsBundleSnapshot['firebase'] = {
    ...DEFAULT_FIREBASE_SETTING,
    source: 'catalog',
  };
  let google: SettingsBundleSnapshot['google'] = {
    ...DEFAULT_GOOGLE_SETTING,
    source: 'catalog',
  };
  let social: SettingsBundleSnapshot['social'] = {
    ...DEFAULT_SOCIAL_SETTING,
    source: 'catalog',
  };
  let ai: SettingsBundleSnapshot['ai'] = {
    ...DEFAULT_AI_SETTING,
    source: 'catalog',
  };
  let email: SettingsBundleSnapshot['email'] = {
    ...DEFAULT_EMAIL_SETTING,
    source: 'catalog',
  };

  if (isAdmin && auth.currentUser && auth.currentUser.emailVerified) {
    try {
      const [fbSnap, gSnap, socSnap, aiSnap, emailSnap] = await Promise.all([
        getDoc(doc(db, 'platformSettings', 'firebase')),
        getDoc(doc(db, 'platformSettings', 'google')),
        getDoc(doc(db, 'platformSettings', 'social')),
        getDoc(doc(db, 'platformSettings', 'ai')),
        getDoc(doc(db, 'platformSettings', 'email')),
      ]);

      if (fbSnap.exists()) {
        const rawFb = fbSnap.data() as Partial<FirebaseSettingData> & { updatedAt?: Timestamp };
        const normalizedFb = normalizeFirebaseSettingsDoc(rawFb, DEFAULT_FIREBASE_SETTING);
        firebase = {
          ...normalizedFb,
          updatedAt: rawFb.updatedAt,
          source: 'firestore',
        };
        setFirestoreLongPollingPreference(Boolean(firebase.forceLongPolling));
        setAutoSyncUserRolesPreference(Boolean(firebase.autoSyncUserRoles));
      } else {
        setAutoSyncUserRolesPreference(DEFAULT_FIREBASE_SETTING.autoSyncUserRoles);
      }
      if (gSnap.exists()) {
        google = {
          ...(gSnap.data() as GoogleSettingData & { updatedAt?: Timestamp }),
          id: 'google',
          source: 'firestore',
        };
      }
      if (socSnap.exists()) {
        social = {
          ...(socSnap.data() as SocialSettingData & { updatedAt?: Timestamp }),
          id: 'social',
          source: 'firestore',
        };
      }
      if (aiSnap.exists()) {
        ai = {
          ...(aiSnap.data() as AiSettingData & { updatedAt?: Timestamp }),
          id: 'ai',
          source: 'firestore',
        };
      }
      if (emailSnap.exists()) {
        email = {
          ...(emailSnap.data() as EmailSettingData & { updatedAt?: Timestamp }),
          id: 'email',
          source: 'firestore',
        };
      }
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.GET, 'platformSettings');
      }
    }
  }

  return {
    firebase,
    google,
    social,
    ai,
    email,
    roles: roleDocs,
    serverStatus,
  };
}

export async function saveFirebaseSettings(params: {
  data: FirebaseSettingData;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = 'platformSettings/firebase';
  const payload = {
    id: 'firebase' as const,
    forceLongPolling: Boolean(params.data.forceLongPolling),
    enableRealtimeListeners: Boolean(params.data.enableRealtimeListeners),
    requireEmailVerification: Boolean(params.data.requireEmailVerification),
    allowGuestJobBrowsing: Boolean(params.data.allowGuestJobBrowsing),
    maintenanceMode: Boolean(params.data.maintenanceMode),
    autoSyncUserRoles: Boolean(params.data.autoSyncUserRoles),
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'platformSettings', 'firebase'), payload);
    setFirestoreLongPollingPreference(payload.forceLongPolling);
    setAutoSyncUserRolesPreference(payload.autoSyncUserRoles);
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'platformSettings',
      targetId: 'firebase',
      summary: `Updated Firebase runtime settings (maintenance=${payload.maintenanceMode}, verifyEmail=${payload.requireEmailVerification}, autoSyncRoles=${payload.autoSyncUserRoles})`,
      severity: payload.maintenanceMode ? 'WARNING' : 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAutoSyncUserRolesSetting(): Promise<boolean> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return readAutoSyncUserRolesPreference();
  }
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'firebase'));
    if (snap.exists()) {
      const normalized = normalizeFirebaseSettingsDoc(
        snap.data() as Partial<FirebaseSettingData>,
        DEFAULT_FIREBASE_SETTING
      );
      setAutoSyncUserRolesPreference(normalized.autoSyncUserRoles);
      return normalized.autoSyncUserRoles;
    }
  } catch {
    // Fall back to cached preference if offline or unreadable
  }
  return readAutoSyncUserRolesPreference();
}

export async function updateAutoSyncUserRolesSetting(params: {
  enabled: boolean;
  actorUid: string;
  actorName: string;
}): Promise<boolean> {
  const path = 'platformSettings/firebase';
  const nextEnabled = Boolean(params.enabled);
  try {
    const ref = doc(db, 'platformSettings', 'firebase');
    const snap = await getDoc(ref);
    const base = normalizeFirebaseSettingsDoc(
      snap.exists() ? (snap.data() as Partial<FirebaseSettingData>) : null,
      DEFAULT_FIREBASE_SETTING
    );
    const payload = {
      ...base,
      autoSyncUserRoles: nextEnabled,
      updatedByUid: params.actorUid,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    setAutoSyncUserRolesPreference(nextEnabled);
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'platformSettings',
      targetId: 'firebase',
      summary: `Toggled automatic Firebase role sync to ${nextEnabled ? 'ENABLED' : 'MANUAL'}`,
      severity: 'INFO',
    });
    return nextEnabled;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveGoogleSettings(params: {
  data: GoogleSettingData;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = 'platformSettings/google';
  const payload = {
    id: 'google' as const,
    googleSignInEnabled: Boolean(params.data.googleSignInEnabled),
    autoVerifyGoogleEmails: Boolean(params.data.autoVerifyGoogleEmails),
    analyticsMeasurementId: params.data.analyticsMeasurementId.trim().slice(0, 40),
    tagManagerId: params.data.tagManagerId.trim().slice(0, 40),
    searchConsoleVerified: Boolean(params.data.searchConsoleVerified),
    authorizedOriginsText: params.data.authorizedOriginsText.trim().slice(0, 800),
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'platformSettings', 'google'), payload);
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'platformSettings',
      targetId: 'google',
      summary: `Updated Google Connection settings (OAuth=${payload.googleSignInEnabled}, GA4=${payload.analyticsMeasurementId || 'none'})`,
      severity: 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSocialSettings(params: {
  data: SocialSettingData;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = 'platformSettings/social';
  const payload = {
    id: 'social' as const,
    enableLinkedin: Boolean(params.data.enableLinkedin),
    enableWhatsapp: Boolean(params.data.enableWhatsapp),
    enableX: Boolean(params.data.enableX),
    enableFacebook: Boolean(params.data.enableFacebook),
    enableInstagram: Boolean(params.data.enableInstagram),
    enableTelegram: Boolean(params.data.enableTelegram),
    enableSnapchat: Boolean(params.data.enableSnapchat),
    defaultUtmCampaign: params.data.defaultUtmCampaign.trim().slice(0, 80),
    defaultUtmMedium: params.data.defaultUtmMedium.trim().slice(0, 60),
    socialHandle: params.data.socialHandle.trim().slice(0, 60),
    linkedinPageUrl: params.data.linkedinPageUrl.trim().slice(0, 200),
    facebookPageUrl: params.data.facebookPageUrl.trim().slice(0, 200),
    xProfileUrl: params.data.xProfileUrl.trim().slice(0, 200),
    instagramHandle: params.data.instagramHandle.trim().slice(0, 80),
    telegramChannel: params.data.telegramChannel.trim().slice(0, 100),
    whatsappBusinessNumber: params.data.whatsappBusinessNumber.trim().slice(0, 40),
    includeQrWatermark: Boolean(params.data.includeQrWatermark),
    autoTrackUtm: Boolean(params.data.autoTrackUtm),
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'platformSettings', 'social'), payload);
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'platformSettings',
      targetId: 'social',
      summary: `Updated Social Media channels & UTM config (campaign=${payload.defaultUtmCampaign || 'default'})`,
      severity: 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAiSettings(params: {
  data: AiSettingData;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = 'platformSettings/ai';
  const payload = {
    id: 'ai' as const,
    activeModel: params.data.activeModel,
    cvParsingEnabled: Boolean(params.data.cvParsingEnabled),
    atsCheckerEnabled: Boolean(params.data.atsCheckerEnabled),
    employerScreeningEnabled: Boolean(params.data.employerScreeningEnabled),
    temperature: Math.max(0, Math.min(1, Number(params.data.temperature) || 0.2)),
    atsPassThreshold: Math.max(40, Math.min(95, Math.round(Number(params.data.atsPassThreshold) || 70))),
    maxResumeSizeMb: Math.max(1, Math.min(5, Math.round(Number(params.data.maxResumeSizeMb) || 5))),
    dailyAiQuotaPerUser: Math.max(5, Math.min(200, Math.round(Number(params.data.dailyAiQuotaPerUser) || 40))),
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'platformSettings', 'ai'), payload);
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'platformSettings',
      targetId: 'ai',
      summary: `Updated AI engine settings (model=${payload.activeModel}, threshold=${payload.atsPassThreshold}%)`,
      severity: 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchEmailSettings(): Promise<
  EmailSettingData & { source: 'firestore' | 'catalog'; updatedAt?: Timestamp }
> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return { ...DEFAULT_EMAIL_SETTING, source: 'catalog' };
  }
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'email'));
    if (snap.exists()) {
      return {
        ...(snap.data() as EmailSettingData & { updatedAt?: Timestamp }),
        id: 'email',
        source: 'firestore',
      };
    }
  } catch {
    // Fallback cleanly to catalog default
  }
  return { ...DEFAULT_EMAIL_SETTING, source: 'catalog' };
}

export async function saveEmailSettings(params: {
  data: EmailSettingData;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = 'platformSettings/email';
  const payload = {
    id: 'email' as const,
    enabledOnInvite: Boolean(params.data.enabledOnInvite),
    enabledOnStageChange: Boolean(params.data.enabledOnStageChange),
    defaultLocale: (params.data.defaultLocale === 'ar' ? 'ar' : 'en') as 'en' | 'ar',
    defaultSenderName:
      params.data.defaultSenderName.trim().slice(0, 120) || 'BuildHire Recruitment Team',
    replyToEmail: params.data.replyToEmail.trim().slice(0, 200),
    includePortalCta: Boolean(params.data.includePortalCta),
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'platformSettings', 'email'), payload);
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'platformSettings',
      targetId: 'email',
      summary: `Updated Automated Email settings (invite=${payload.enabledOnInvite}, stageChange=${payload.enabledOnStageChange}, locale=${payload.defaultLocale})`,
      severity: 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRolePermissionPolicy(params: {
  policy: RolePermissionData;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = `rolePermissions/${params.policy.roleId}`;
  const isAdminRole = params.policy.roleId === 'ADMIN';
  const payload = {
    roleId: params.policy.roleId,
    labelEn: params.policy.labelEn.trim().slice(0, 60),
    labelAr: params.policy.labelAr.trim().slice(0, 60),
    descriptionEn: params.policy.descriptionEn.trim().slice(0, 240),
    descriptionAr: params.policy.descriptionAr.trim().slice(0, 240),
    canManageSettings: isAdminRole ? true : Boolean(params.policy.canManageSettings),
    canModerateUsers: isAdminRole ? true : Boolean(params.policy.canModerateUsers),
    canVerifyEmployers: Boolean(params.policy.canVerifyEmployers),
    canPostJobs: Boolean(params.policy.canPostJobs),
    canModerateAllJobs: Boolean(params.policy.canModerateAllJobs),
    canScreenCandidates: Boolean(params.policy.canScreenCandidates),
    canApplyToJobs: Boolean(params.policy.canApplyToJobs),
    canUploadAndParseResume: Boolean(params.policy.canUploadAndParseResume),
    canPublishBlogPosts: Boolean(params.policy.canPublishBlogPosts),
    canManageCmsBlocks: Boolean(params.policy.canManageCmsBlocks),
    canManageAssessments: Boolean(params.policy.canManageAssessments),
    canViewAnalytics: Boolean(params.policy.canViewAnalytics),
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rolePermissions', params.policy.roleId), payload);
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'RBAC_UPDATED',
      targetCollection: 'rolePermissions',
      targetId: params.policy.roleId,
      summary: `Updated RBAC permissions matrix for role ${params.policy.roleId}`,
      severity: 'WARNING',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedAllSettingsAndRoles(params: {
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const batch = writeBatch(db);

  batch.set(doc(db, 'platformSettings', 'firebase'), {
    ...DEFAULT_FIREBASE_SETTING,
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'platformSettings', 'google'), {
    ...DEFAULT_GOOGLE_SETTING,
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'platformSettings', 'social'), {
    ...DEFAULT_SOCIAL_SETTING,
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'platformSettings', 'ai'), {
    ...DEFAULT_AI_SETTING,
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'platformSettings', 'email'), {
    ...DEFAULT_EMAIL_SETTING,
    updatedByUid: params.actorUid,
    updatedAt: serverTimestamp(),
  });

  for (const role of DEFAULT_ROLE_PERMISSIONS) {
    batch.set(doc(db, 'rolePermissions', role.roleId), {
      ...role,
      updatedByUid: params.actorUid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'platformSettings',
      targetId: 'all-defaults',
      summary: 'Initialized default Firebase, Google, Social, AI, Email settings and 4-role RBAC policies',
      severity: 'INFO',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-settings-seed');
  }
}
