import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  Flame,
  Globe,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Save,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  AI_SETUP_STEPS,
  DEFAULT_AI_SETTING,
  DEFAULT_FIREBASE_SETTING,
  DEFAULT_GOOGLE_SETTING,
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_SOCIAL_SETTING,
  EMAIL_SETUP_STEPS,
  FIREBASE_SETUP_STEPS,
  GOOGLE_SETUP_STEPS,
  PERMISSION_FLAGS,
  SOCIAL_SETUP_STEPS,
  type AiSettingData,
  type FirebaseSettingData,
  type GeminiModelOption,
  type GoogleSettingData,
  type RbacRoleId,
  type RolePermissionData,
  type SocialSettingData,
} from '../../db/seedSettingsData';
import { useAuth } from '../../context/AuthContext';
import {
  fetchAdminDashboardData,
  reconcileAllUserRolesWithFirebase,
  syncBatchUserRolesToFirebase,
  updateUserModeration,
  type AdminUserRecord,
  type UserAccountStatus,
} from '../../lib/adminFirestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  AUTO_SYNC_ROLES_UPDATED_EVENT,
  FIREBASE_RUNTIME_SUMMARY,
  readAutoSyncUserRolesPreference,
  type PrimaryRole,
} from '../../lib/firebase';
import { stagePendingRoleChange, type PendingRoleChange } from '../../lib/roleSync';
import {
  fetchSettingsBundle,
  runFirebaseDiagnostic,
  saveAiSettings,
  saveFirebaseSettings,
  saveGoogleSettings,
  saveRolePermissionPolicy,
  saveSocialSettings,
  seedAllSettingsAndRoles,
  updateAutoSyncUserRolesSetting,
  type FirebaseDiagnosticResult,
  type ServerSettingsStatus,
} from '../../lib/settingsFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import {
  EmptyState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToastItem,
} from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';
import { AdminEmailSetupPanel } from '../phase9/AdminEmailSetupPanel';
import { AdminSecretsPanel } from './AdminSecretsPanel';
import { ClaudeLinkedinSetupPanel } from './ClaudeLinkedinSetupPanel';
import { SetupGuideList } from './SetupGuideList';
import { SECRETS_UPDATED_EVENT } from '../../lib/secretsClient';

export type SettingsTab =
  | 'firebase'
  | 'google'
  | 'social'
  | 'rbac'
  | 'ai'
  | 'integrations'
  | 'email'
  | 'secrets';

interface SettingsCenterProps {
  lang: Lang;
  initialTab?: SettingsTab;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

export function SettingsCenter({
  lang,
  initialTab,
  onPushToast,
  onJumpToAuth,
}: SettingsCenterProps) {
  const { user, userDoc, isAdmin, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab ?? 'firebase');

  // Form states
  const [firebaseForm, setFirebaseForm] = useState<FirebaseSettingData>(DEFAULT_FIREBASE_SETTING);
  const [googleForm, setGoogleForm] = useState<GoogleSettingData>(DEFAULT_GOOGLE_SETTING);
  const [socialForm, setSocialForm] = useState<SocialSettingData>(DEFAULT_SOCIAL_SETTING);
  const [aiForm, setAiForm] = useState<AiSettingData>(DEFAULT_AI_SETTING);
  const [rolesList, setRolesList] = useState<RolePermissionData[]>(DEFAULT_ROLE_PERMISSIONS);

  // Live diagnostics & users
  const [diagnostic, setDiagnostic] = useState<FirebaseDiagnosticResult | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerSettingsStatus | null>(null);
  const [usersList, setUsersList] = useState<AdminUserRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | PrimaryRole>('ALL');

  // Busy flags & role sync state
  const [loading, setLoading] = useState(false);
  const [probing, setProbing] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [autoSyncUserRoles, setAutoSyncUserRoles] = useState<boolean>(() =>
    readAutoSyncUserRolesPreference()
  );
  const [togglingAutoSync, setTogglingAutoSync] = useState(false);
  const [pendingRoleChanges, setPendingRoleChanges] = useState<Record<string, PendingRoleChange>>({});
  const [lastRoleSyncAt, setLastRoleSyncAt] = useState<string | null>(null);

  const actorUid = user?.uid ?? '';
  const actorName = userDoc?.displayName || user?.displayName || user?.email || 'Platform Admin';
  const pushToastRef = useRef(onPushToast);
  pushToastRef.current = onPushToast;

  const loadAll = useCallback(async () => {
    if (authLoading) return;
    const canReadAdmin = Boolean(
      isAdmin &&
        user?.emailVerified &&
        auth.currentUser &&
        auth.currentUser.uid === user.uid &&
        auth.currentUser.emailVerified
    );

    setLoading(true);
    try {
      const [bundle, diag] = await Promise.all([
        fetchSettingsBundle(canReadAdmin),
        runFirebaseDiagnostic(),
      ]);
      setFirebaseForm({
        id: 'firebase',
        forceLongPolling: bundle.firebase.forceLongPolling,
        enableRealtimeListeners: bundle.firebase.enableRealtimeListeners,
        requireEmailVerification: bundle.firebase.requireEmailVerification,
        allowGuestJobBrowsing: bundle.firebase.allowGuestJobBrowsing,
        maintenanceMode: bundle.firebase.maintenanceMode,
        autoSyncUserRoles: bundle.firebase.autoSyncUserRoles,
      });
      setAutoSyncUserRoles(bundle.firebase.autoSyncUserRoles);
      setGoogleForm({
        id: 'google',
        googleSignInEnabled: bundle.google.googleSignInEnabled,
        autoVerifyGoogleEmails: bundle.google.autoVerifyGoogleEmails,
        analyticsMeasurementId: bundle.google.analyticsMeasurementId,
        tagManagerId: bundle.google.tagManagerId,
        searchConsoleVerified: bundle.google.searchConsoleVerified,
        authorizedOriginsText: bundle.google.authorizedOriginsText,
      });
      setSocialForm({
        id: 'social',
        enableLinkedin: bundle.social.enableLinkedin,
        enableWhatsapp: bundle.social.enableWhatsapp,
        enableX: bundle.social.enableX,
        enableFacebook: bundle.social.enableFacebook,
        enableInstagram: bundle.social.enableInstagram,
        enableTelegram: bundle.social.enableTelegram,
        enableSnapchat: bundle.social.enableSnapchat,
        defaultUtmCampaign: bundle.social.defaultUtmCampaign,
        defaultUtmMedium: bundle.social.defaultUtmMedium,
        socialHandle: bundle.social.socialHandle,
        linkedinPageUrl: bundle.social.linkedinPageUrl,
        facebookPageUrl: bundle.social.facebookPageUrl,
        xProfileUrl: bundle.social.xProfileUrl,
        instagramHandle: bundle.social.instagramHandle,
        telegramChannel: bundle.social.telegramChannel,
        whatsappBusinessNumber: bundle.social.whatsappBusinessNumber,
        includeQrWatermark: bundle.social.includeQrWatermark,
        autoTrackUtm: bundle.social.autoTrackUtm,
      });
      setAiForm({
        id: 'ai',
        activeModel: bundle.ai.activeModel,
        cvParsingEnabled: bundle.ai.cvParsingEnabled,
        atsCheckerEnabled: bundle.ai.atsCheckerEnabled,
        employerScreeningEnabled: bundle.ai.employerScreeningEnabled,
        temperature: bundle.ai.temperature,
        atsPassThreshold: bundle.ai.atsPassThreshold,
        maxResumeSizeMb: bundle.ai.maxResumeSizeMb,
        dailyAiQuotaPerUser: bundle.ai.dailyAiQuotaPerUser,
      });
      setRolesList(bundle.roles);
      setServerStatus(bundle.serverStatus);
      setDiagnostic(diag);

      if (
        canReadAdmin &&
        auth.currentUser &&
        auth.currentUser.uid === user?.uid &&
        auth.currentUser.emailVerified
      ) {
        const adminData = await fetchAdminDashboardData();
        if (auth.currentUser?.uid === user?.uid) {
          setUsersList(adminData.users);
        }
      } else {
        setUsersList([]);
      }
    } catch (err) {
      if (!user || auth.currentUser?.uid === user.uid) {
        pushToastRef.current({
          tone: 'warning',
          title: lang === 'en' ? 'Settings load notice' : 'تنبيه تحميل الإعدادات',
          message: err instanceof Error ? err.message : 'Unable to sync live settings.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAdmin, lang, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const handleSecretsUpdated = () => {
      void loadAll();
    };
    window.addEventListener(SECRETS_UPDATED_EVENT, handleSecretsUpdated);
    return () => {
      window.removeEventListener(SECRETS_UPDATED_EVENT, handleSecretsUpdated);
    };
  }, [loadAll]);

  useEffect(() => {
    const handleAutoSyncEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: boolean }>).detail;
      if (typeof detail?.enabled === 'boolean') {
        const nextEnabled = detail.enabled;
        setAutoSyncUserRoles(nextEnabled);
        setFirebaseForm((prev) => ({ ...prev, autoSyncUserRoles: nextEnabled }));
      }
    };
    window.addEventListener(AUTO_SYNC_ROLES_UPDATED_EVENT, handleAutoSyncEvent);
    return () => {
      window.removeEventListener(AUTO_SYNC_ROLES_UPDATED_EVENT, handleAutoSyncEvent);
    };
  }, []);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash;
      const map: Record<string, SettingsTab> = {
        '#settings-firebase': 'firebase',
        '#settings-google': 'google',
        '#settings-social': 'social',
        '#settings-rbac': 'rbac',
        '#settings-ai': 'ai',
        '#settings-integrations': 'integrations',
        '#settings-email': 'email',
        '#settings-secrets': 'secrets',
      };
      const matched = map[hash];
      if (matched) {
        setActiveTab(matched);
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const handleRunProbe = async () => {
    setProbing(true);
    try {
      const diag = await runFirebaseDiagnostic();
      setDiagnostic(diag);
      onPushToast({
        tone: diag.connected ? 'success' : 'warning',
        title: diag.connected
          ? lang === 'en'
            ? 'Firestore reachable'
            : 'قاعدة البيانات متصلة'
          : lang === 'en'
            ? 'Firestore offline'
            : 'تعذر الوصول للخادم',
        message: `${diag.latencyMs} ms · ${FIREBASE_RUNTIME_SUMMARY.firestoreDatabaseId}`,
      });
    } finally {
      setProbing(false);
    }
  };

  const requireAdminAction = (): boolean => {
    if (!user || !user.emailVerified || !isAdmin) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Admin login required' : 'يتطلب صلاحية المدير',
        message:
          lang === 'en'
            ? `Sign in with ${ADMIN_BOOTSTRAP_EMAIL} in Account Sign-In to persist changes to Firestore.`
            : `سجّل الدخول بحساب المدير ${ADMIN_BOOTSTRAP_EMAIL} لحفظ التعديلات في قاعدة البيانات.`,
      });
      return false;
    }
    return true;
  };

  const handleSeedDefaults = async () => {
    if (!requireAdminAction()) return;
    setSeeding(true);
    try {
      await seedAllSettingsAndRoles({ actorUid, actorName });
      await loadAll();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Settings initialized' : 'تمت تهيئة الإعدادات',
        message:
          lang === 'en'
            ? 'Saved Firebase, Google, Social, AI, and 4-role RBAC defaults to Firestore.'
            : 'تم حفظ إعدادات النظام وسياسات الأدوار الأربعة في Firestore.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Seed failed' : 'فشل التهيئة',
        message: err instanceof Error ? err.message : 'Admin permission required.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveFirebase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminAction()) return;
    setSavingKey('firebase');
    try {
      await saveFirebaseSettings({ data: firebaseForm, actorUid, actorName });
      setAutoSyncUserRoles(firebaseForm.autoSyncUserRoles);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Firebase settings saved' : 'تم حفظ إعدادات Firebase',
        message: FIREBASE_RUNTIME_SUMMARY.firestoreDatabaseId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save Firebase settings.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminAction()) return;
    setSavingKey('google');
    try {
      await saveGoogleSettings({ data: googleForm, actorUid, actorName });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Google connection saved' : 'تم حفظ إعدادات Google',
        message: googleForm.analyticsMeasurementId || 'OAuth & Origins updated',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save Google settings.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminAction()) return;
    setSavingKey('social');
    try {
      await saveSocialSettings({ data: socialForm, actorUid, actorName });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Social channels saved' : 'تم حفظ قنوات التواصل',
        message: socialForm.defaultUtmCampaign || 'UTM & channels updated',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save Social settings.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminAction()) return;
    setSavingKey('ai');
    try {
      await saveAiSettings({ data: aiForm, actorUid, actorName });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'AI settings saved' : 'تم حفظ إعدادات الذكاء الاصطناعي',
        message: `${aiForm.activeModel} · ATS >= ${aiForm.atsPassThreshold}%`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save AI settings.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const toggleRolePermissionFlag = (
    roleId: RbacRoleId,
    flagKey: (typeof PERMISSION_FLAGS)[number]['key']
  ) => {
    if (roleId === 'ADMIN' && (flagKey === 'canManageSettings' || flagKey === 'canModerateUsers')) {
      return;
    }
    setRolesList((prev) =>
      prev.map((role) =>
        role.roleId === roleId ? { ...role, [flagKey]: !role[flagKey] } : role
      )
    );
  };

  const handleSaveRolePolicy = async (policy: RolePermissionData) => {
    if (!requireAdminAction()) return;
    setSavingKey(`role-${policy.roleId}`);
    try {
      await saveRolePermissionPolicy({ policy, actorUid, actorName });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Role permissions saved' : 'تم حفظ صلاحيات الدور',
        message: policy.roleId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Role update failed' : 'فشل تحديث الصلاحيات',
        message: err instanceof Error ? err.message : 'Unable to save role permissions.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const commitSingleUserModeration = async (
    target: AdminUserRecord,
    nextRole: PrimaryRole,
    nextStatus: UserAccountStatus
  ) => {
    if (!requireAdminAction()) return;
    setSavingKey(`user-${target.uid}`);
    try {
      const result = await updateUserModeration({
        targetUid: target.uid,
        targetName: target.displayName,
        primaryRole: nextRole,
        accountStatus: nextStatus,
        actorUid,
        actorName,
        action:
          nextStatus !== (target.accountStatus ?? 'ACTIVE')
            ? 'USER_STATUS_CHANGED'
            : 'USER_ROLE_UPDATED',
      });
      setPendingRoleChanges((prev) => {
        if (!prev[target.uid]) return prev;
        const next = { ...prev };
        delete next[target.uid];
        return next;
      });
      setLastRoleSyncAt(new Date(result.syncedAtIso).toLocaleTimeString());
      await loadAll();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Synced to Firebase' : 'تمت المزامنة مع Firebase',
        message: `${target.displayName} · ${nextRole} · ${nextStatus}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Sync failed' : 'فشلت المزامنة',
        message: err instanceof Error ? err.message : 'Unable to update user.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleUserRoleUpdate = async (
    target: AdminUserRecord,
    nextRole: PrimaryRole,
    nextStatus: UserAccountStatus
  ) => {
    if (!requireAdminAction()) return;
    const isRoleChange = nextRole !== target.primaryRole;
    if (isRoleChange && !autoSyncUserRoles) {
      setPendingRoleChanges((prev) =>
        stagePendingRoleChange(prev, {
          uid: target.uid,
          displayName: target.displayName,
          currentRole: target.primaryRole,
          currentStatus: target.accountStatus ?? 'ACTIVE',
          nextRole,
          nextStatus,
        })
      );
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Role change staged' : 'تم تعليق تغيير الدور',
        message:
          lang === 'en'
            ? `${target.displayName} -> ${nextRole}. Click "Sync Pending" to commit.`
            : `${target.displayName} -> ${nextRole}. اضغط "مزامنة المعلق" للحفظ.`,
      });
      return;
    }
    await commitSingleUserModeration(target, nextRole, nextStatus);
  };

  const handleSyncSinglePendingRole = async (uid: string) => {
    const change = pendingRoleChanges[uid];
    const target = usersList.find((u) => u.uid === uid);
    if (!change || !target) return;
    await commitSingleUserModeration(target, change.nextRole, change.nextStatus);
  };

  const handleSyncAllPendingRoles = async (
    overrideChanges?: Record<string, PendingRoleChange>
  ) => {
    if (!requireAdminAction()) return;
    const sourceMap = overrideChanges ?? pendingRoleChanges;
    const list = Object.values(sourceMap);
    if (list.length === 0) return;
    setSavingKey('users-sync-batch');
    try {
      const res = await syncBatchUserRolesToFirebase({
        changes: list,
        actorUid,
        actorName,
      });
      setPendingRoleChanges({});
      setLastRoleSyncAt(new Date().toLocaleTimeString());
      await loadAll();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Roles synced with Firebase' : 'تمت مزامنة الأدوار مع Firebase',
        message:
          lang === 'en'
            ? `Synced ${res.syncedCount} user role change(s) (${res.grantedAdmins} admin granted, ${res.revokedAdmins} admin revoked).`
            : `تمت مزامنة ${res.syncedCount} تغيير دور في قاعدة البيانات.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Firebase sync failed' : 'فشلت مزامنة Firebase',
        message: err instanceof Error ? err.message : 'Could not sync pending roles.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleAutoSyncUserRoles = async (enabled: boolean) => {
    if (!requireAdminAction()) return;
    setTogglingAutoSync(true);
    try {
      await updateAutoSyncUserRolesSetting({
        enabled,
        actorUid,
        actorName,
      });
      setAutoSyncUserRoles(enabled);
      setFirebaseForm((prev) => ({ ...prev, autoSyncUserRoles: enabled }));
      onPushToast({
        tone: 'success',
        title: enabled
          ? lang === 'en'
            ? 'Automatic Firebase Role Sync Enabled'
            : 'تم تفعيل المزامنة التلقائية مع Firebase'
          : lang === 'en'
            ? 'Manual Firebase Sync Mode Enabled'
            : 'تم تفعيل وضع المزامنة اليدوية',
        message: enabled
          ? lang === 'en'
            ? 'All admin role updates now sync automatically to Firebase.'
            : 'سيتم مزامنة كل تغييرات الأدوار تلقائياً مع Firebase.'
          : lang === 'en'
            ? 'Role edits will wait until you click Sync to Firebase.'
            : 'ستنتظر تغييرات الأدوار حتى تضغط زر المزامنة.',
      });
      if (enabled && Object.keys(pendingRoleChanges).length > 0) {
        await handleSyncAllPendingRoles(pendingRoleChanges);
      }
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Setting update failed' : 'فشل تحديث الإعداد',
        message: err instanceof Error ? err.message : 'Could not save auto-sync option.',
      });
    } finally {
      setTogglingAutoSync(false);
    }
  };

  const handleReconcileFirebaseRoles = async () => {
    if (!requireAdminAction()) return;
    setSavingKey('users-reconcile');
    try {
      const res = await reconcileAllUserRolesWithFirebase({ actorUid, actorName });
      setLastRoleSyncAt(new Date().toLocaleTimeString());
      await loadAll();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Firebase roles synchronized' : 'تمت مزامنة الأدوار في Firebase',
        message:
          res.granted === 0 && res.revoked === 0
            ? lang === 'en'
              ? `All ${res.totalUsers} user role records are already synchronized with Firebase.`
              : `جميع سجلات المستخدمين (${res.totalUsers}) متزامنة بالفعل مع Firebase.`
            : lang === 'en'
              ? `Reconciled ${res.totalUsers} users: ${res.granted} admin record(s) granted, ${res.revoked} removed.`
              : `تمت مطابقة ${res.totalUsers} مستخدم: تفعيل ${res.granted} وإزالة ${res.revoked}.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Reconcile failed' : 'فشلت المزامنة',
        message: err instanceof Error ? err.message : 'Could not reconcile Firebase roles.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      if (userRoleFilter !== 'ALL' && u.primaryRole !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.specialization.toLowerCase().includes(q)
      );
    });
  }, [usersList, userSearch, userRoleFilter]);

  const roleCounts = useMemo(() => {
    const counts: Record<RbacRoleId, number> = {
      ADMIN: 0,
      EMPLOYER: 0,
      JOB_SEEKER: 0,
      BLOGGER: 0,
    };
    for (const u of usersList) {
      counts[u.primaryRole] = (counts[u.primaryRole] ?? 0) + 1;
    }
    return counts;
  }, [usersList]);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Copied' : 'تم النسخ',
        message: label,
      });
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Status & Admin Access Strip */}
      {!isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800/60 dark:bg-amber-950/25">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                {lang === 'en'
                  ? 'Read-Only Setup Guide & Diagnostics Mode'
                  : 'وضع المعاينة وأدلة الإعداد خطوة بخطوة'}
              </p>
              <p className="text-xs text-muted-foreground">
                {lang === 'en'
                  ? `You can inspect connection diagnostics, step-by-step setup guides, and RBAC policies anytime. Sign in as Admin (${ADMIN_BOOTSTRAP_EMAIL}) to persist live configuration changes.`
                  : `يمكنك استعراض فحوصات الاتصال وأدلة الإعداد وصلاحيات الأدوار في أي وقت. سجّل الدخول بحساب المدير (${ADMIN_BOOTSTRAP_EMAIL}) لحفظ التغييرات.`}
              </p>
            </div>
          </div>
          <Button size="sm" onClick={onJumpToAuth}>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Sign In as Admin' : 'دخول كمدير'}</span>
          </Button>
        </div>
      )}

      {/* Navigation Tabs + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Settings categories' : 'أقسام الإعدادات'}
          className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
        >
          {(
            [
              {
                id: 'firebase' as const,
                en: 'Firebase & Setup Guide',
                ar: 'إعدادات Firebase والدليل',
                icon: <Flame className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'google' as const,
                en: 'Google & Setup Guide',
                ar: 'ربط Google والدليل',
                icon: <Globe className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'social' as const,
                en: 'Social Media & Guide',
                ar: 'التواصل الاجتماعي والدليل',
                icon: <Share2 className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'rbac' as const,
                en: 'Users, Roles & Permissions',
                ar: 'المستخدمون والأدوار والصلاحيات',
                icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'ai' as const,
                en: 'AI Settings & Guide',
                ar: 'الذكاء الاصطناعي والدليل',
                icon: <Bot className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'integrations' as const,
                en: 'Claude AI & LinkedIn Auth',
                ar: 'Claude AI وLinkedIn Auth',
                icon: <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'email' as const,
                en: 'Email & Env Setup',
                ar: 'إعداد البريد والمتغيرات',
                icon: <Mail className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'secrets' as const,
                en: 'Secrets',
                ar: 'الأسرار والمفاتيح',
                icon: <Lock className="h-3.5 w-3.5" aria-hidden="true" />,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.icon}
              <span>{lang === 'en' ? tab.en : tab.ar}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={loading} onClick={() => void loadAll()}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{lang === 'en' ? 'Refresh Status' : 'تحديث الحالة'}</span>
          </Button>
          {isAdmin && (
            <Button size="sm" variant="secondary" disabled={seeding} onClick={() => void handleSeedDefaults()}>
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {seeding
                  ? lang === 'en'
                    ? 'Saving...'
                    : 'جارٍ الحفظ...'
                  : lang === 'en'
                    ? 'Initialize All Defaults'
                    : 'تهيئة جميع الإعدادات'}
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* TAB 1: FIREBASE CONNECTION SETTINGS & SETUP GUIDE */}
      {activeTab === 'firebase' && (
        <section id="settings-firebase" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {lang === 'en' ? 'Firebase Runtime & Connection Health' : 'حالة اتصال Firebase'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'Read-only runtime metadata from firebase-applet-config.json and live Firestore probe.'
                        : 'بيانات الاتصال الحالية وفحص الخادم المباشر.'}
                    </CardDescription>
                  </div>
                  <StatusMarker tone={diagnostic?.connected ? 'verified' : 'urgent'}>
                    {diagnostic?.connected
                      ? lang === 'en'
                        ? `Online · ${diagnostic.latencyMs} ms`
                        : `متصل · ${diagnostic.latencyMs} ms`
                      : lang === 'en'
                        ? 'Checking / Offline'
                        : 'غير متصل'}
                  </StatusMarker>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground">Project ID</p>
                    <p className="mt-0.5 font-mono font-semibold text-foreground">
                      {FIREBASE_RUNTIME_SUMMARY.projectId}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Auth Domain</p>
                    <p className="mt-0.5 truncate font-mono text-foreground">
                      {FIREBASE_RUNTIME_SUMMARY.authDomain}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-muted-foreground">Firestore Database ID</p>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText('Database ID', FIREBASE_RUNTIME_SUMMARY.firestoreDatabaseId)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Copy' : 'نسخ'}</span>
                      </button>
                    </div>
                    <p className="mt-0.5 break-all font-mono text-foreground">
                      {FIREBASE_RUNTIME_SUMMARY.firestoreDatabaseId}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Storage Bucket</p>
                    <p className="mt-0.5 truncate font-mono text-foreground">
                      {FIREBASE_RUNTIME_SUMMARY.storageBucket}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Web App ID</p>
                    <p className="mt-0.5 truncate font-mono text-foreground">
                      {FIREBASE_RUNTIME_SUMMARY.appId}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    {diagnostic
                      ? `${lang === 'en' ? 'Last server check:' : 'آخر فحص:'} ${diagnostic.checkedAt}`
                      : ''}
                  </span>
                  <Button size="sm" variant="outline" disabled={probing} onClick={() => void handleRunProbe()}>
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {probing
                        ? lang === 'en'
                          ? 'Testing...'
                          : 'جارٍ الفحص...'
                        : lang === 'en'
                          ? 'Run Live Firestore Probe'
                          : 'فحص الاتصال المباشر'}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {lang === 'en' ? 'Firebase Operational Settings' : 'إعدادات تشغيل Firebase'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Persisted to /platformSettings/firebase with admin-only security rules.'
                    : 'تُحفظ في /platformSettings/firebase بصلاحيات المدير فقط.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveFirebase} className="space-y-4">
                  <Checkbox
                    id="fb-long-polling"
                    checked={firebaseForm.forceLongPolling}
                    onChange={(v) => setFirebaseForm((p) => ({ ...p, forceLongPolling: v }))}
                    label={
                      lang === 'en'
                        ? 'Force Long Polling transport (recommended for iframe / restricted networks)'
                        : 'تفعيل Long Polling لضمان الاستقرار في الشبكات المقيدة'
                    }
                  />
                  <Checkbox
                    id="fb-realtime"
                    checked={firebaseForm.enableRealtimeListeners}
                    onChange={(v) => setFirebaseForm((p) => ({ ...p, enableRealtimeListeners: v }))}
                    label={
                      lang === 'en'
                        ? 'Enable real-time Firestore listeners for Messaging & Hiring Pipeline'
                        : 'تفعيل التحديث اللحظي للمراسلات ومراحل التوظيف'
                    }
                  />
                  <Checkbox
                    id="fb-verify-email"
                    checked={firebaseForm.requireEmailVerification}
                    onChange={(v) => setFirebaseForm((p) => ({ ...p, requireEmailVerification: v }))}
                    label={
                      lang === 'en'
                        ? 'Mandate verified email before database writes (matches firestore.rules)'
                        : 'اشتراط تفعيل البريد الإلكتروني قبل الكتابة في قاعدة البيانات'
                    }
                  />
                  <Checkbox
                    id="fb-guest-browse"
                    checked={firebaseForm.allowGuestJobBrowsing}
                    onChange={(v) => setFirebaseForm((p) => ({ ...p, allowGuestJobBrowsing: v }))}
                    label={
                      lang === 'en'
                        ? 'Allow unauthenticated job seekers to browse PUBLISHED jobs on Home Page'
                        : 'السماح بتصفح الوظائف المنشورة في الرئيسية قبل تسجيل الدخول'
                    }
                  />
                  <Checkbox
                    id="fb-maintenance"
                    checked={firebaseForm.maintenanceMode}
                    onChange={(v) => setFirebaseForm((p) => ({ ...p, maintenanceMode: v }))}
                    label={
                      lang === 'en'
                        ? 'Maintenance notice banner (restricts non-admin publishing)'
                        : 'وضع الصيانة المؤقت'
                    }
                  />
                  <Checkbox
                    id="fb-auto-sync-roles"
                    checked={firebaseForm.autoSyncUserRoles}
                    onChange={(v) => setFirebaseForm((p) => ({ ...p, autoSyncUserRoles: v }))}
                    label={
                      lang === 'en'
                        ? 'Automatically sync user role changes with Firebase database (users & admins collections)'
                        : 'مزامنة تغييرات أدوار المستخدمين تلقائياً مع قاعدة بيانات Firebase'
                    }
                  />

                  <div className="pt-2">
                    <Button type="submit" disabled={!isAdmin || savingKey === 'firebase'}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {savingKey === 'firebase'
                          ? lang === 'en'
                            ? 'Saving...'
                            : 'جارٍ الحفظ...'
                          : lang === 'en'
                            ? 'Save Firebase Settings'
                            : 'حفظ إعدادات Firebase'}
                      </span>
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-6">
            <SetupGuideList
              lang={lang}
              titleEn="Firebase Connection Setup Guide (Step-by-Step)"
              titleAr="دليل إعداد وربط Firebase خطوة بخطوة"
              subtitleEn="Complete checklist for Firestore Enterprise, Authentication providers, Authorized Domains, and Security Rules."
              subtitleAr="خطوات تفصيلية لتشغيل Firestore والمصادقة وقواعد الأمان."
              steps={FIREBASE_SETUP_STEPS}
            />
          </div>
        </section>
      )}

      {/* TAB 2: GOOGLE CONNECTION SETTINGS & SETUP GUIDE */}
      {activeTab === 'google' && (
        <section id="settings-google" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {lang === 'en' ? 'Google OAuth & Analytics Status' : 'حالة ربط Google وOAuth'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'OAuth 2.0 Web Client and authorized redirect origins for Google Sign-In.'
                        : 'معرف عميل OAuth 2.0 ونطاقات JavaScript المصرح بها.'}
                    </CardDescription>
                  </div>
                  <StatusMarker tone={FIREBASE_RUNTIME_SUMMARY.hasOAuthClientId ? 'verified' : 'urgent'}>
                    {FIREBASE_RUNTIME_SUMMARY.hasOAuthClientId
                      ? lang === 'en'
                        ? 'OAuth Client Linked'
                        : 'عميل OAuth مربوط'
                      : lang === 'en'
                        ? 'OAuth Client Missing'
                        : 'عميل OAuth مفقود'}
                  </StatusMarker>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">OAuth 2.0 Client ID</span>
                    {FIREBASE_RUNTIME_SUMMARY.oAuthClientId && (
                      <button
                        type="button"
                        onClick={() =>
                          void copyText('OAuth Client ID', FIREBASE_RUNTIME_SUMMARY.oAuthClientId)
                        }
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Copy' : 'نسخ'}</span>
                      </button>
                    )}
                  </div>
                  <p className="mt-1 break-all font-mono text-foreground">
                    {FIREBASE_RUNTIME_SUMMARY.oAuthClientId || 'Not configured'}
                  </p>
                </div>

                <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                  <p className="text-muted-foreground">
                    {lang === 'en' ? 'Current Signed-In Google Session' : 'جلسة Google الحالية'}
                  </p>
                  <p className="mt-1 font-medium text-foreground">
                    {user?.email
                      ? `${user.email} (${user.emailVerified ? 'Verified' : 'Unverified'})`
                      : lang === 'en'
                        ? 'Guest (Sign in via Account Sign-In to test Google Popup)'
                        : 'زائر (سجّل الدخول من صفحة الحساب لاختبار Google)'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {lang === 'en' ? 'Google Connection Configuration' : 'إعدادات ربط Google'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Configure Google Sign-In options, GA4/GTM public IDs, and authorized origins.'
                    : 'ضبط تسجيل الدخول عبر Google ومعرفات التحليلات والنطاقات المصرح بها.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveGoogle} className="space-y-4">
                  <Checkbox
                    id="g-signin"
                    checked={googleForm.googleSignInEnabled}
                    onChange={(v) => setGoogleForm((p) => ({ ...p, googleSignInEnabled: v }))}
                    label={
                      lang === 'en'
                        ? 'Enable One-Click Google Sign-In (signInWithPopup)'
                        : 'تفعيل تسجيل الدخول السريع عبر Google'
                    }
                  />
                  <Checkbox
                    id="g-autoverify"
                    checked={googleForm.autoVerifyGoogleEmails}
                    onChange={(v) => setGoogleForm((p) => ({ ...p, autoVerifyGoogleEmails: v }))}
                    label={
                      lang === 'en'
                        ? 'Treat Google-authenticated accounts as emailVerified automatically'
                        : 'اعتماد تفعيل البريد تلقائياً لحسابات Google'
                    }
                  />
                  <Checkbox
                    id="g-sc-verified"
                    checked={googleForm.searchConsoleVerified}
                    onChange={(v) => setGoogleForm((p) => ({ ...p, searchConsoleVerified: v }))}
                    label={
                      lang === 'en'
                        ? 'Google Search Console domain ownership verified'
                        : 'تم التحقق من ملكية النطاق في Google Search Console'
                    }
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="g-ga4">
                        {lang === 'en' ? 'GA4 Measurement ID' : 'معرف Google Analytics 4'}
                      </Label>
                      <Input
                        id="g-ga4"
                        value={googleForm.analyticsMeasurementId}
                        onChange={(e) =>
                          setGoogleForm((p) => ({ ...p, analyticsMeasurementId: e.target.value }))
                        }
                        placeholder="G-XXXXXXXXXX"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="g-gtm">
                        {lang === 'en' ? 'Google Tag Manager ID' : 'معرف Tag Manager'}
                      </Label>
                      <Input
                        id="g-gtm"
                        value={googleForm.tagManagerId}
                        onChange={(e) =>
                          setGoogleForm((p) => ({ ...p, tagManagerId: e.target.value }))
                        }
                        placeholder="GTM-XXXXXXX"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="g-origins">
                      {lang === 'en'
                        ? 'Authorized JavaScript Origins (one per line)'
                        : 'نطاقات JavaScript المصرح بها (رابط في كل سطر)'}
                    </Label>
                    <Textarea
                      id="g-origins"
                      rows={4}
                      value={googleForm.authorizedOriginsText}
                      onChange={(e) =>
                        setGoogleForm((p) => ({ ...p, authorizedOriginsText: e.target.value }))
                      }
                    />
                  </div>

                  <Button type="submit" disabled={!isAdmin || savingKey === 'google'}>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {savingKey === 'google'
                        ? lang === 'en'
                          ? 'Saving...'
                          : 'جارٍ الحفظ...'
                        : lang === 'en'
                          ? 'Save Google Connection'
                          : 'حفظ إعدادات Google'}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-6">
            <SetupGuideList
              lang={lang}
              titleEn="Google Connection Setup Guide (Step-by-Step)"
              titleAr="دليل ربط Google OAuth والتحليلات خطوة بخطوة"
              subtitleEn="Configure Google Cloud OAuth consent screen, authorized origins, Firebase Google provider, and Search Console."
              subtitleAr="خطوات إعداد OAuth 2.0 والنطاقات المسموحة وGA4."
              steps={GOOGLE_SETUP_STEPS}
            />
          </div>
        </section>
      )}

      {/* TAB 3: SOCIAL MEDIA CONNECTION SETTINGS & SETUP GUIDE */}
      {activeTab === 'social' && (
        <section id="settings-social" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {lang === 'en'
                        ? 'LinkedIn OAuth Profile Import (Job Seekers)'
                        : 'استيراد ملف LinkedIn عبر OAuth (للباحثين عن عمل)'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'Requires LINKEDIN_CLIENT_ID & LINKEDIN_CLIENT_SECRET in server Secrets.'
                        : 'يتطلب ضبط LINKEDIN_CLIENT_ID وLINKEDIN_CLIENT_SECRET في أسرار الخادم.'}
                    </CardDescription>
                  </div>
                  <StatusMarker tone={serverStatus?.linkedinOAuthConfigured ? 'verified' : 'urgent'}>
                    {serverStatus?.linkedinOAuthConfigured
                      ? lang === 'en'
                        ? 'LinkedIn OAuth Ready'
                        : 'جاهز'
                      : lang === 'en'
                        ? 'Setup Required'
                        : 'يتطلب إعداداً'}
                  </StatusMarker>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en'
                    ? 'Step-by-step LinkedIn Developer Portal instructions & copyable Redirect URLs are available in the Claude AI & LinkedIn Auth tab.'
                    : 'دليل بوابة مطوري LinkedIn خطوة بخطوة وروابط إعادة التوجيه متاحة في تبويب Claude AI وLinkedIn Auth.'}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab('integrations')}
                  className="whitespace-nowrap shrink-0"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'en' ? 'Open LinkedIn OAuth Setup' : 'فتح إعداد LinkedIn OAuth'}
                  </span>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {lang === 'en'
                    ? 'Social Media Channels & UTM Attribution'
                    : 'قنوات التواصل الاجتماعي وتتبع UTM'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Control active job-sharing platforms, official brand channels, QR card branding, and UTM defaults.'
                    : 'إدارة المنصات المفعلة لمشاركة الوظائف وروابط الصفحات الرسمية ومعاملات التتبع.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveSocial} className="space-y-5">
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {lang === 'en' ? 'Enabled Job Sharing Platforms' : 'منصات المشاركة المفعلة'}
                    </p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <Checkbox
                        id="soc-li"
                        checked={socialForm.enableLinkedin}
                        onChange={(v) => setSocialForm((p) => ({ ...p, enableLinkedin: v }))}
                        label="LinkedIn"
                      />
                      <Checkbox
                        id="soc-wa"
                        checked={socialForm.enableWhatsapp}
                        onChange={(v) => setSocialForm((p) => ({ ...p, enableWhatsapp: v }))}
                        label="WhatsApp"
                      />
                      <Checkbox
                        id="soc-x"
                        checked={socialForm.enableX}
                        onChange={(v) => setSocialForm((p) => ({ ...p, enableX: v }))}
                        label="X / Twitter"
                      />
                      <Checkbox
                        id="soc-fb"
                        checked={socialForm.enableFacebook}
                        onChange={(v) => setSocialForm((p) => ({ ...p, enableFacebook: v }))}
                        label="Facebook"
                      />
                      <Checkbox
                        id="soc-ig"
                        checked={socialForm.enableInstagram}
                        onChange={(v) => setSocialForm((p) => ({ ...p, enableInstagram: v }))}
                        label="Instagram"
                      />
                      <Checkbox
                        id="soc-tg"
                        checked={socialForm.enableTelegram}
                        onChange={(v) => setSocialForm((p) => ({ ...p, enableTelegram: v }))}
                        label="Telegram"
                      />
                      <Checkbox
                        id="soc-sc"
                        checked={socialForm.enableSnapchat}
                        onChange={(v) => setSocialForm((p) => ({ ...p, enableSnapchat: v }))}
                        label="Snapchat"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="soc-handle">
                        {lang === 'en' ? 'Primary Social Handle' : 'المعرف الرئيسي'}
                      </Label>
                      <Input
                        id="soc-handle"
                        value={socialForm.socialHandle}
                        onChange={(e) =>
                          setSocialForm((p) => ({ ...p, socialHandle: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="soc-utm-med">
                        {lang === 'en' ? 'Default UTM Medium' : 'وسيط UTM الافتراضي'}
                      </Label>
                      <Input
                        id="soc-utm-med"
                        value={socialForm.defaultUtmMedium}
                        onChange={(e) =>
                          setSocialForm((p) => ({ ...p, defaultUtmMedium: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="soc-utm-camp">
                        {lang === 'en' ? 'Default UTM Campaign' : 'حملة UTM الافتراضية'}
                      </Label>
                      <Input
                        id="soc-utm-camp"
                        value={socialForm.defaultUtmCampaign}
                        onChange={(e) =>
                          setSocialForm((p) => ({ ...p, defaultUtmCampaign: e.target.value }))
                        }
                      />
                    </div>
                  </div>

                  <details className="rounded-lg border border-border bg-secondary/25 px-4 py-3">
                    <summary className="cursor-pointer text-xs font-semibold text-foreground">
                      {lang === 'en'
                        ? 'Channel URLs & Attribution Watermark Options (Optional)'
                        : 'روابط الصفحات الرسمية وخيارات تتبع UTM (اختياري)'}
                    </summary>
                    <div className="mt-4 space-y-4 border-t border-border pt-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="soc-li-url">LinkedIn Company URL</Label>
                          <Input
                            id="soc-li-url"
                            value={socialForm.linkedinPageUrl}
                            onChange={(e) =>
                              setSocialForm((p) => ({ ...p, linkedinPageUrl: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="soc-fb-url">Facebook Page URL</Label>
                          <Input
                            id="soc-fb-url"
                            value={socialForm.facebookPageUrl}
                            onChange={(e) =>
                              setSocialForm((p) => ({ ...p, facebookPageUrl: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="soc-x-url">X / Twitter Profile URL</Label>
                          <Input
                            id="soc-x-url"
                            value={socialForm.xProfileUrl}
                            onChange={(e) =>
                              setSocialForm((p) => ({ ...p, xProfileUrl: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="soc-ig-handle">Instagram Handle</Label>
                          <Input
                            id="soc-ig-handle"
                            value={socialForm.instagramHandle}
                            onChange={(e) =>
                              setSocialForm((p) => ({ ...p, instagramHandle: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="soc-tg-chan">Telegram Channel</Label>
                          <Input
                            id="soc-tg-chan"
                            value={socialForm.telegramChannel}
                            onChange={(e) =>
                              setSocialForm((p) => ({ ...p, telegramChannel: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="soc-wa-num">WhatsApp Business Number</Label>
                          <Input
                            id="soc-wa-num"
                            value={socialForm.whatsappBusinessNumber}
                            onChange={(e) =>
                              setSocialForm((p) => ({ ...p, whatsappBusinessNumber: e.target.value }))
                            }
                          />
                        </div>
                      </div>

                      <div className="space-y-2.5 border-t border-border pt-3">
                        <Checkbox
                          id="soc-qr"
                          checked={socialForm.includeQrWatermark}
                          onChange={(v) => setSocialForm((p) => ({ ...p, includeQrWatermark: v }))}
                          label={
                            lang === 'en'
                              ? 'Embed BuildHire QR attribution watermark on 1080×1080 & 1080×1920 share cards'
                              : 'تضمين رمز QR في بطاقات المشاركة الاجتماعية 1080×1080 و1080×1920'
                          }
                        />
                        <Checkbox
                          id="soc-utm-auto"
                          checked={socialForm.autoTrackUtm}
                          onChange={(v) => setSocialForm((p) => ({ ...p, autoTrackUtm: v }))}
                          label={
                            lang === 'en'
                              ? 'Automatically append UTM parameters & log /shareEvents telemetry'
                              : 'إرفاق معاملات UTM وتسجيل أحداث المشاركة تلقائياً'
                          }
                        />
                      </div>
                    </div>
                  </details>

                  <Button type="submit" disabled={!isAdmin || savingKey === 'social'}>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {savingKey === 'social'
                        ? lang === 'en'
                          ? 'Saving...'
                          : 'جارٍ الحفظ...'
                        : lang === 'en'
                          ? 'Save Social Settings'
                          : 'حفظ إعدادات التواصل'}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-6">
            <SetupGuideList
              lang={lang}
              titleEn="Social Media Connection Setup Guide (Step-by-Step)"
              titleAr="دليل ربط منصات التواصل الاجتماعي خطوة بخطوة"
              subtitleEn="Configure OpenGraph cards, LinkedIn, Meta (Facebook & Instagram), WhatsApp Business, Telegram, and UTM attribution."
              subtitleAr="خطوات إعداد OpenGraph وLinkedIn وWhatsApp وTelegram وتتبع UTM."
              steps={SOCIAL_SETUP_STEPS}
            />
          </div>
        </section>
      )}

      {/* TAB 4: USERS, ROLES & PERMISSIONS (ADMIN, EMPLOYER, JOB SEEKER, BLOGGER) */}
      {activeTab === 'rbac' && (
        <section id="settings-rbac" className="space-y-8">
          {/* Role Overview Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {rolesList.map((role) => {
              const enabledCount = PERMISSION_FLAGS.filter((f) => Boolean(role[f.key])).length;
              return (
                <Card key={role.roleId}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <StatusMarker
                        tone={
                          role.roleId === 'ADMIN'
                            ? 'featured'
                            : role.roleId === 'BLOGGER'
                              ? 'verified'
                              : 'neutral'
                        }
                      >
                        {role.roleId}
                      </StatusMarker>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {isAdmin ? `${roleCounts[role.roleId] ?? 0} users` : `${enabledCount}/12 perms`}
                      </span>
                    </div>
                    <CardTitle className="pt-1 text-base">
                      {lang === 'en' ? role.labelEn : role.labelAr}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {lang === 'en' ? role.descriptionEn : role.descriptionAr}
                    </p>
                    <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                      <span className="font-mono tabular-nums text-foreground">
                        {enabledCount} / {PERMISSION_FLAGS.length}{' '}
                        {lang === 'en' ? 'permissions' : 'صلاحيات'}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!isAdmin || savingKey === `role-${role.roleId}`}
                        onClick={() => void handleSaveRolePolicy(role)}
                      >
                        <Save className="h-3 w-3" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Save' : 'حفظ'}</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Interactive 4-Role Permission Matrix */}
          <Card>
            <CardHeader>
              <CardTitle>
                {lang === 'en'
                  ? 'Role-Based Access Control (RBAC) Matrix — Admin, Employer, Job Seeker & Blogger'
                  : 'مصفوفة الصلاحيات للأدوار الأربعة (المدير، صاحب العمل، الباحث عن عمل، المحرر)'}
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Toggle capabilities per role and click Save on the corresponding role card to persist to /rolePermissions/{roleId}.'
                  : 'تحكم في صلاحيات كل دور واحفظها مباشرة في قاعدة البيانات.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{lang === 'en' ? 'Capability / Module' : 'الصلاحية / الوحدة'}</TableHead>
                    {rolesList.map((r) => (
                      <TableHead key={r.roleId} className="text-center">
                        {r.roleId}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PERMISSION_FLAGS.map((flag) => (
                    <TableRow key={flag.key}>
                      <TableCell className="text-xs font-medium text-foreground">
                        {lang === 'en' ? flag.en : flag.ar}
                      </TableCell>
                      {rolesList.map((role) => {
                        const checked = Boolean(role[flag.key]);
                        const locked =
                          !isAdmin ||
                          (role.roleId === 'ADMIN' &&
                            (flag.key === 'canManageSettings' || flag.key === 'canModerateUsers'));
                        return (
                          <TableCell key={role.roleId} className="text-center">
                            <input
                              type="checkbox"
                              aria-label={`${role.roleId} - ${flag.en}`}
                              checked={checked}
                              disabled={locked}
                              onChange={() => toggleRolePermissionFlag(role.roleId, flag.key)}
                              className="h-4 w-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Live User Accounts & Role Assignment Table */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>
                    {lang === 'en'
                      ? 'Registered Users & Role Assignment'
                      : 'المستخدمون المسجلون وتعيين الأدوار'}
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Assign ADMIN, EMPLOYER, JOB_SEEKER, or BLOGGER roles and moderate account status.'
                      : 'تعيين أدوار المدير وصاحب العمل والباحث عن عمل والمحرر وإدارة حالة الحسابات.'}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={Boolean(savingKey)}
                      onClick={() => void handleReconcileFirebaseRoles()}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${savingKey === 'users-reconcile' ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {lang === 'en' ? 'Sync Roles with Firebase' : 'مزامنة الأدوار مع Firebase'}
                      </span>
                    </Button>
                  )}
                  <div className="relative w-52">
                    <Search
                      className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      inputSize="sm"
                      className="ps-8"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={lang === 'en' ? 'Search user...' : 'بحث عن مستخدم...'}
                    />
                  </div>
                  <Select
                    inputSize="sm"
                    className="w-40"
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value as 'ALL' | PrimaryRole)}
                  >
                    <option value="ALL">{lang === 'en' ? 'All Roles' : 'كل الأدوار'}</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="EMPLOYER">EMPLOYER</option>
                    <option value="JOB_SEEKER">JOB_SEEKER</option>
                    <option value="BLOGGER">BLOGGER</option>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {isAdmin && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 px-4 py-3">
                    <Checkbox
                      id="rbac-auto-sync-roles"
                      checked={autoSyncUserRoles}
                      disabled={togglingAutoSync || Boolean(savingKey)}
                      onChange={(checked) => void handleToggleAutoSyncUserRoles(checked)}
                      label={
                        lang === 'en'
                          ? 'Automatically sync user role changes with Firebase database'
                          : 'مزامنة تغييرات أدوار المستخدمين تلقائياً مع قاعدة بيانات Firebase'
                      }
                    />
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <StatusMarker tone={autoSyncUserRoles ? 'verified' : 'urgent'}>
                        {autoSyncUserRoles
                          ? lang === 'en'
                            ? 'Auto-Sync ON'
                            : 'مزامنة تلقائية مفعلة'
                          : lang === 'en'
                            ? 'Manual Sync Mode'
                            : 'مزامنة يدوية'}
                      </StatusMarker>
                      {lastRoleSyncAt && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {lang === 'en' ? `Synced ${lastRoleSyncAt}` : `آخر مزامنة ${lastRoleSyncAt}`}
                        </span>
                      )}
                    </div>
                  </div>

                  {Object.keys(pendingRoleChanges).length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-xs dark:border-amber-800/60 dark:bg-amber-950/30">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-foreground">
                          {lang === 'en'
                            ? `${Object.keys(pendingRoleChanges).length} role change(s) pending Firebase sync`
                            : `${Object.keys(pendingRoleChanges).length} تغيير دور بانتظار المزامنة مع Firebase`}
                        </p>
                        <p className="text-muted-foreground">
                          {lang === 'en'
                            ? 'Auto-sync is currently off. Sync staged role updates to Firestore or discard them.'
                            : 'المزامنة التلقائية متوقفة. اضغط مزامنة لحفظ التغييرات في Firestore أو إلغائها.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          disabled={Boolean(savingKey)}
                          onClick={() => void handleSyncAllPendingRoles()}
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${savingKey === 'users-sync-batch' ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                          <span>
                            {lang === 'en'
                              ? `Sync Pending (${Object.keys(pendingRoleChanges).length})`
                              : `مزامنة المعلق (${Object.keys(pendingRoleChanges).length})`}
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={Boolean(savingKey)}
                          onClick={() => setPendingRoleChanges({})}
                        >
                          {lang === 'en' ? 'Discard' : 'تجاهل'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!isAdmin ? (
                <EmptyState
                  icon={<Lock className="h-5 w-5" aria-hidden="true" />}
                  title={lang === 'en' ? 'Admin Sign-In Required for User Directory' : 'دخول المدير مطلوب لعرض المستخدمين'}
                  description={
                    lang === 'en'
                      ? 'For PII protection, live /users records are restricted to verified Platform Admins.'
                      : 'لحماية الخصوصية، عرض وتعديل حسابات المستخدمين متاح فقط لمديري المنصة.'
                  }
                  action={
                    <Button size="sm" onClick={onJumpToAuth}>
                      {lang === 'en' ? 'Sign In as Admin' : 'دخول كمدير'}
                    </Button>
                  }
                />
              ) : filteredUsers.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" aria-hidden="true" />}
                  title={lang === 'en' ? 'No matching users found' : 'لا يوجد مستخدمون مطابقون'}
                  description={
                    lang === 'en'
                      ? 'Verified members appear here automatically after signing in.'
                      : 'يظهر الأعضاء هنا بعد تسجيل الدخول وتفعيل البريد.'
                  }
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{lang === 'en' ? 'User' : 'المستخدم'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Specialization' : 'التخصص'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Assigned Role' : 'الدور'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Status' : 'الحالة'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Action' : 'إجراء'}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((u) => {
                      const accountStatus: UserAccountStatus = u.accountStatus ?? 'ACTIVE';
                      const isSelf = u.uid === actorUid;
                      return (
                        <TableRow key={u.uid}>
                          <TableCell>
                            <div className="space-y-0.5">
                              <p className="font-semibold text-foreground">{u.displayName}</p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {u.uid} · {u.locale.toUpperCase()}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {u.specialization}
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1.5">
                              <Select
                                inputSize="sm"
                                className="w-36"
                                disabled={
                                  isSelf ||
                                  savingKey === `user-${u.uid}` ||
                                  savingKey === 'users-sync-batch'
                                }
                                value={pendingRoleChanges[u.uid]?.nextRole ?? u.primaryRole}
                                onChange={(e) =>
                                  void handleUserRoleUpdate(
                                    u,
                                    e.target.value as PrimaryRole,
                                    accountStatus
                                  )
                                }
                              >
                                <option value="JOB_SEEKER">JOB_SEEKER</option>
                                <option value="EMPLOYER">EMPLOYER</option>
                                <option value="BLOGGER">BLOGGER</option>
                                <option value="ADMIN">ADMIN</option>
                              </Select>
                              {pendingRoleChanges[u.uid] && (
                                <div className="flex items-center gap-1.5">
                                  <StatusMarker tone="urgent">
                                    {lang === 'en' ? 'Unsynced' : 'غير متزامن'}
                                  </StatusMarker>
                                  <button
                                    type="button"
                                    disabled={Boolean(savingKey)}
                                    onClick={() => void handleSyncSinglePendingRole(u.uid)}
                                    className="text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
                                  >
                                    {lang === 'en' ? 'Sync now' : 'مزامنة'}
                                  </button>
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <StatusMarker
                              tone={accountStatus === 'ACTIVE' ? 'verified' : 'danger'}
                            >
                              {accountStatus}
                            </StatusMarker>
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isSelf || savingKey === `user-${u.uid}`}
                              onClick={() =>
                                void handleUserRoleUpdate(
                                  u,
                                  u.primaryRole,
                                  accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
                                )
                              }
                            >
                              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {accountStatus === 'ACTIVE'
                                  ? lang === 'en'
                                    ? 'Suspend'
                                    : 'إيقاف'
                                  : lang === 'en'
                                    ? 'Activate'
                                    : 'تفعيل'}
                              </span>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* TAB 5: AI SETTINGS & SETUP GUIDE */}
      {activeTab === 'ai' && (
        <section id="settings-ai" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {lang === 'en' ? 'Server Gemini AI Engine Status' : 'حالة محرك Gemini AI على الخادم'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'Live readiness reported by GET /api/settings/status (API key stays strictly server-side).'
                        : 'حالة الجاهزية من الخادم (مفتاح API محفوظ بأمان في بيئة الخادم فقط).'}
                    </CardDescription>
                  </div>
                  <StatusMarker tone={serverStatus?.geminiConfigured ? 'verified' : 'urgent'}>
                    {serverStatus?.geminiConfigured
                      ? lang === 'en'
                        ? 'GEMINI_API_KEY Ready'
                        : 'مفتاح Gemini جاهز'
                      : lang === 'en'
                        ? 'Server Key Missing'
                        : 'مفتاح الخادم غير مضبوط'}
                  </StatusMarker>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground">
                      {lang === 'en' ? 'Server Default Model' : 'النموذج الافتراضي'}
                    </p>
                    <p className="mt-0.5 font-mono font-semibold text-foreground">
                      {serverStatus?.defaultModel ?? 'gemini-4-hydrogen'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">
                      {lang === 'en' ? 'API Proxy Endpoints' : 'مسارات الخادم'}
                    </p>
                    <p className="mt-0.5 font-mono text-foreground">/api/resumes/*</p>
                  </div>
                </div>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? 'Secrets are never exposed or edited in browser forms; configure GEMINI_API_KEY in Settings > Secrets.'
                      : 'لا يتم عرض أو إدخال مفاتيح الأسرار في المتصفح؛ اضبط GEMINI_API_KEY في إعدادات الأسرار بالخادم.'}
                  </span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {lang === 'en'
                        ? 'Server Claude AI (Anthropic) Engine Status'
                        : 'حالة محرك Claude AI (Anthropic) على الخادم'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'Powers live 11-column Excel CV extraction (ANTHROPIC_API_KEY & ANTHROPIC_MODEL).'
                        : 'يشغّل استخراج بيانات السيرة الذاتية إلى جدول Excel المباشر.'}
                    </CardDescription>
                  </div>
                  <StatusMarker tone={serverStatus?.anthropicConfigured ? 'verified' : 'urgent'}>
                    {serverStatus?.anthropicConfigured
                      ? lang === 'en'
                        ? 'ANTHROPIC_API_KEY Ready'
                        : 'مفتاح Claude جاهز'
                      : lang === 'en'
                        ? 'ANTHROPIC_API_KEY Missing'
                        : 'مفتاح Claude غير مضبوط'}
                  </StatusMarker>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground">ANTHROPIC_MODEL</p>
                    <p className="mt-0.5 font-mono font-semibold text-foreground">
                      {serverStatus?.anthropicModel ?? 'claude-sonnet-4-20250514'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">
                      {lang === 'en' ? 'Excel Extraction Endpoint' : 'مسار استخراج Excel'}
                    </p>
                    <p className="mt-0.5 font-mono text-foreground">/api/resumes/extract-excel</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    {lang === 'en'
                      ? 'Need instructions on where to get ANTHROPIC_API_KEY & ANTHROPIC_MODEL?'
                      : 'هل تريد خطوات الحصول على ANTHROPIC_API_KEY وANTHROPIC_MODEL؟'}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab('integrations')}
                    className="whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {lang === 'en' ? 'Open Claude AI Setup Guide' : 'دليل إعداد Claude AI'}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {lang === 'en' ? 'AI Operational & Scoring Settings' : 'إعدادات تشغيل وفحص الذكاء الاصطناعي'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Control active Gemini model, CV parsing, ATS thresholds, and per-user daily limits.'
                    : 'اختر نموذج Gemini ونسبة اجتياز ATS والحدود اليومية.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveAi} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="ai-model">
                      {lang === 'en' ? 'Active Gemini Model' : 'نموذج Gemini النشط'}
                    </Label>
                    <Select
                      id="ai-model"
                      value={aiForm.activeModel}
                      onChange={(e) =>
                        setAiForm((p) => ({ ...p, activeModel: e.target.value as GeminiModelOption }))
                      }
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recommended)</option>
                      <option value="gemini-2.5-flash">gemini-2.5-flash (Fast Extraction)</option>
                      <option value="gemini-2.5-pro">gemini-2.5-pro (Deep Reasoning)</option>
                    </Select>
                  </div>

                  <div className="space-y-2.5">
                    <Checkbox
                      id="ai-cv-parse"
                      checked={aiForm.cvParsingEnabled}
                      onChange={(v) => setAiForm((p) => ({ ...p, cvParsingEnabled: v }))}
                      label={
                        lang === 'en'
                          ? 'Enable AI CV Upload & JSON Profile Parsing (/api/resumes/parse)'
                          : 'تفعيل تحليل السيرة الذاتية وتحويلها إلى JSON'
                      }
                    />
                    <Checkbox
                      id="ai-ats"
                      checked={aiForm.atsCheckerEnabled}
                      onChange={(v) => setAiForm((p) => ({ ...p, atsCheckerEnabled: v }))}
                      label={
                        lang === 'en'
                          ? 'Enable ATS Score Auditor & Keyword Optimizer (/api/resumes/ats-analyze)'
                          : 'تفعيل فحص وتقييم ATS'
                      }
                    />
                    <Checkbox
                      id="ai-screen"
                      checked={aiForm.employerScreeningEnabled}
                      onChange={(v) => setAiForm((p) => ({ ...p, employerScreeningEnabled: v }))}
                      label={
                        lang === 'en'
                          ? 'Enable Employer Candidate Match Screening (/api/resumes/screen-candidate)'
                          : 'تفعيل فرز المرشحين لأصحاب العمل'
                      }
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ai-temp">
                        {lang === 'en' ? 'Model Temperature (0.0–1.0)' : 'درجة الحرارة (0.0–1.0)'}
                      </Label>
                      <Input
                        id="ai-temp"
                        type="number"
                        step="0.1"
                        min="0"
                        max="1"
                        value={aiForm.temperature}
                        onChange={(e) =>
                          setAiForm((p) => ({ ...p, temperature: Number(e.target.value) }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ai-ats-thresh">
                        {lang === 'en' ? 'ATS Pass Threshold (%)' : 'نسبة اجتياز ATS (%)'}
                      </Label>
                      <Input
                        id="ai-ats-thresh"
                        type="number"
                        min="40"
                        max="95"
                        value={aiForm.atsPassThreshold}
                        onChange={(e) =>
                          setAiForm((p) => ({ ...p, atsPassThreshold: Number(e.target.value) }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ai-max-mb">
                        {lang === 'en' ? 'Max Resume Size (MB)' : 'الحد الأقصى لحجم السيرة (MB)'}
                      </Label>
                      <Input
                        id="ai-max-mb"
                        type="number"
                        min="1"
                        max="5"
                        value={aiForm.maxResumeSizeMb}
                        onChange={(e) =>
                          setAiForm((p) => ({ ...p, maxResumeSizeMb: Number(e.target.value) }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ai-quota">
                        {lang === 'en' ? 'Daily AI Quota / User' : 'الحصة اليومية لكل مستخدم'}
                      </Label>
                      <Input
                        id="ai-quota"
                        type="number"
                        min="5"
                        max="200"
                        value={aiForm.dailyAiQuotaPerUser}
                        onChange={(e) =>
                          setAiForm((p) => ({ ...p, dailyAiQuotaPerUser: Number(e.target.value) }))
                        }
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={!isAdmin || savingKey === 'ai'}>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {savingKey === 'ai'
                        ? lang === 'en'
                          ? 'Saving...'
                          : 'جارٍ الحفظ...'
                        : lang === 'en'
                          ? 'Save AI Settings'
                          : 'حفظ إعدادات الذكاء الاصطناعي'}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-6">
            <SetupGuideList
              lang={lang}
              titleEn="AI Settings & Gemini Integration Setup Guide (Step-by-Step)"
              titleAr="دليل إعداد الذكاء الاصطناعي وGemini خطوة بخطوة"
              subtitleEn="Configure GEMINI_API_KEY securely on the server, verify proxy routes, and calibrate ATS scoring."
              subtitleAr="خطوات إعداد مفتاح Gemini على الخادم ومعايرة فحص السير الذاتية."
              steps={AI_SETUP_STEPS}
            />
          </div>
        </section>
      )}

      {/* TAB 6: CLAUDE AI & LINKEDIN OAUTH SETUP */}
      {activeTab === 'integrations' && (
        <section id="settings-integrations" className="space-y-6">
          <ClaudeLinkedinSetupPanel
            lang={lang}
            serverStatus={serverStatus}
            loadingStatus={loading}
            onRefreshStatus={() => void loadAll()}
            onPushToast={onPushToast}
          />
        </section>
      )}

      {/* TAB 7: EMAIL NOTIFICATIONS & ENV SETUP */}
      {activeTab === 'email' && (
        <section id="settings-email" className="space-y-6">
          {isAdmin ? (
            <AdminEmailSetupPanel
              lang={lang}
              actorUid={actorUid}
              actorName={actorName}
              adminEmail={user?.email || ''}
              onPushToast={onPushToast}
            />
          ) : (
            <SetupGuideList
              lang={lang}
              titleEn="Step-by-Step Email Notification Environment Variable Setup Guide"
              titleAr="دليل إعداد متغيرات بيئة إشعارات البريد خطوة بخطوة"
              subtitleEn="Sign in as Platform Admin to edit preferences and send test notifications."
              subtitleAr="سجّل الدخول كمدير منصة لتعديل التفضيلات وإرسال رسائل اختبار."
              steps={EMAIL_SETUP_STEPS}
            />
          )}
        </section>
      )}

      {/* TAB 8: SERVER SECRETS & ENVIRONMENT VARIABLES */}
      {activeTab === 'secrets' && (
        <section id="settings-secrets" className="space-y-6">
          <AdminSecretsPanel
            lang={lang}
            isAdmin={isAdmin}
            actorUid={actorUid}
            actorName={actorName}
            onPushToast={onPushToast}
            onJumpToAuth={onJumpToAuth}
          />
        </section>
      )}
    </div>
  );
}
