import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Briefcase,
  Building2,
  CheckCircle2,
  Database,
  Eye,
  FileEdit,
  ListChecks,
  Mail,
  PauseCircle,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import {
  AUTO_SYNC_ROLES_UPDATED_EVENT,
  auth,
  readAutoSyncUserRolesPreference,
  type PrimaryRole,
  type VerificationStatus,
} from '../../lib/firebase';
import type { CmsPageKind } from '../../lib/cmsWebsite';
import type { DropdownListKey } from '../../lib/dropdownCatalog';
import type { JobDoc, JobStatus } from '../../lib/jobsFirestore';
import {
  bulkDeleteJobsAdmin,
  bulkDeleteUsers,
  bulkPauseJobsAdmin,
  bulkSuspendUsers,
  bulkToggleUsersVerified,
  deleteAdminSeekerProfiles,
  deleteJobPostingAdmin,
  fetchAdminDashboardData,
  moderateJobPosting,
  reactivateAdminSeekerProfiles,
  reconcileAllUserRolesWithFirebase,
  saveAdminSeekerProfile,
  seedAdminOperationsData,
  suspendAdminSeekerProfiles,
  syncBatchUserRolesToFirebase,
  toggleUserVerified,
  updateUserModeration,
  verifyEmployerCompany,
  type AdminDashboardSnapshot,
  type AdminSeekerProfileEditInput,
  type AdminSeekerProfileRecord,
  type AdminUserRecord,
  type AuditSeverity,
  type UserAccountStatus,
} from '../../lib/adminFirestore';
import {
  getJobSelectionSummary,
  toggleJobSelectionId,
  toggleSelectAllJobIds,
} from '../../lib/jobModeration';
import {
  stagePendingRoleChange,
  type PendingRoleChange,
} from '../../lib/roleSync';
import {
  fetchAutoSyncUserRolesSetting,
  updateAutoSyncUserRolesSetting,
} from '../../lib/settingsFirestore';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import {
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToastItem,
} from '../ui/feedback-data';
import { Checkbox, Input, Select } from '../ui/form-controls';
import { AdminCmsManager } from './AdminCmsManager';
import { AdminDangerResetSection } from './AdminDangerResetSection';
import { AdminDropdownsEditor } from './AdminDropdownsEditor';
import { AdminEmailSetupPanel } from './AdminEmailSetupPanel';
import { AdminSeekerProfilesSection } from './AdminSeekerProfilesSection';
import { AdminUserDetailsDialog } from './AdminUserDetailsDialog';
import { canAccessDangerousAdminSection } from '../../lib/adminDangerReset';
import { SettingsCenter, type SettingsTab } from '../settings/SettingsCenter';

export type AdminTab =
  | 'users'
  | 'seekers'
  | 'employers'
  | 'jobs'
  | 'logs'
  | 'cms'
  | 'dropdowns'
  | 'email'
  | 'settings'
  | 'dangerous';

interface AdminDashboardProps {
  lang: Lang;
  initialTab?: AdminTab;
  tabSyncNonce?: number;
  initialDropdownKey?: DropdownListKey;
  initialSettingsTab?: SettingsTab;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
  onOpenLiveSlug?: (slug: string, kind: CmsPageKind) => void;
}

type UserStatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'PENDING';

export function AdminDashboard({
  lang,
  initialTab,
  tabSyncNonce,
  initialDropdownKey,
  initialSettingsTab,
  onPushToast,
  onJumpToAuth,
  onOpenLiveSlug,
}: AdminDashboardProps) {
  const { user, userDoc, effectiveRole, isAdmin, loading: authLoading } = useAuth();
  const canAccessDangerSection = canAccessDangerousAdminSection({ isAdmin, effectiveRole });
  const [activeTab, setActiveTab] = useState<AdminTab>(
    initialTab === 'dangerous' && !canAccessDangerSection ? 'users' : (initialTab ?? 'users')
  );
  useEffect(() => {
    if (initialTab) {
      if (initialTab === 'dangerous' && !canAccessDangerSection) {
        setActiveTab('users');
      } else {
        setActiveTab(initialTab);
      }
    }
  }, [initialTab, tabSyncNonce, canAccessDangerSection]);
  useEffect(() => {
    if (activeTab === 'dangerous' && !canAccessDangerSection) {
      setActiveTab('users');
    }
  }, [activeTab, canAccessDangerSection]);
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedUserUids, setSelectedUserUids] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [confirmBulkDeleteJobs, setConfirmBulkDeleteJobs] = useState(false);
  const [detailUserUid, setDetailUserUid] = useState<string | null>(null);
  const [detailInitialTab, setDetailInitialTab] = useState<'profile' | 'activity'>('profile');
  const [autoSyncUserRoles, setAutoSyncUserRoles] = useState<boolean>(() =>
    readAutoSyncUserRolesPreference()
  );
  const [togglingAutoSync, setTogglingAutoSync] = useState(false);
  const [pendingRoleChanges, setPendingRoleChanges] = useState<Record<string, PendingRoleChange>>(
    {}
  );
  const [lastRoleSyncAt, setLastRoleSyncAt] = useState<string | null>(null);

  // Filters
  const [adminSearch, setAdminSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<UserStatusFilter>('ALL');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | PrimaryRole>('ALL');
  const [employerFilter, setEmployerFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [jobStatusFilter, setJobStatusFilter] = useState<'ALL' | JobStatus>('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [logSeverityFilter, setLogSeverityFilter] = useState<'ALL' | AuditSeverity>('ALL');

  const actorUid = user?.uid ?? '';
  const actorName =
    userDoc?.displayName || user?.displayName || user?.email || 'Platform Admin';
  const pushToastRef = useRef(onPushToast);
  pushToastRef.current = onPushToast;

  const loadSnapshot = useCallback(async () => {
    if (
      authLoading ||
      !user ||
      !user.emailVerified ||
      !isAdmin ||
      !auth.currentUser ||
      auth.currentUser.uid !== user.uid ||
      !auth.currentUser.emailVerified
    ) {
      return;
    }
    setLoading(true);
    try {
      const data = await fetchAdminDashboardData();
      if (auth.currentUser?.uid === user.uid) {
        setSnapshot(data);
      }
    } catch (err) {
      if (auth.currentUser?.uid === user.uid) {
        pushToastRef.current({
          tone: 'warning',
          title: lang === 'en' ? 'Failed to load admin console' : 'تعذر تحميل لوحة المدير',
          message: err instanceof Error ? err.message : 'Check Firestore admin permissions.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [authLoading, user, isAdmin, lang]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    if (!authLoading && isAdmin && user?.emailVerified) {
      void fetchAutoSyncUserRolesSetting().then((enabled) => {
        setAutoSyncUserRoles(enabled);
      });
    }
  }, [authLoading, isAdmin, user?.emailVerified]);

  useEffect(() => {
    const handleSyncPrefEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: boolean }>).detail;
      if (typeof detail?.enabled === 'boolean') {
        setAutoSyncUserRoles(detail.enabled);
      }
    };
    window.addEventListener(AUTO_SYNC_ROLES_UPDATED_EVENT, handleSyncPrefEvent);
    return () => window.removeEventListener(AUTO_SYNC_ROLES_UPDATED_EVENT, handleSyncPrefEvent);
  }, []);

  const handleSeedOperations = async () => {
    if (!actorUid) return;
    setSeeding(true);
    try {
      const res = await seedAdminOperationsData({ actorUid, actorName });
      await loadSnapshot();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Operations data seeded' : 'تمت تعبئة بيانات الإدارة',
        message: `${res.metrics} metrics · ${res.cmsBlocks} CMS blocks · ${res.employers} employers`,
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

  const commitSingleUserModeration = async (
    target: AdminUserRecord,
    nextRole: PrimaryRole,
    nextStatus: UserAccountStatus
  ) => {
    if (!actorUid) return;
    setBusyKey(`user-${target.uid}`);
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
        if (!(target.uid in prev)) return prev;
        const next = { ...prev };
        delete next[target.uid];
        return next;
      });
      setLastRoleSyncAt(new Date(result.syncedAtIso).toLocaleTimeString());
      await loadSnapshot();
      onPushToast({
        tone: 'success',
        title:
          lang === 'en' ? 'Synced to Firebase' : 'تمت المزامنة مع Firebase',
        message: `${target.displayName} · ${nextRole} · ${nextStatus}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Sync failed' : 'فشلت المزامنة',
        message: err instanceof Error ? err.message : 'Could not update user.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUserUpdate = async (
    target: AdminUserRecord,
    nextRole: PrimaryRole,
    nextStatus: UserAccountStatus
  ) => {
    if (!actorUid) return;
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
            ? `${target.displayName} -> ${nextRole}. Click "Sync to Firebase" to commit.`
            : `${target.displayName} -> ${nextRole}. اضغط "مزامنة مع Firebase" للحفظ.`,
      });
      return;
    }
    await commitSingleUserModeration(target, nextRole, nextStatus);
  };

  const handleSyncSinglePendingRole = async (uid: string) => {
    const change = pendingRoleChanges[uid];
    const target = (snapshot?.users ?? []).find((u) => u.uid === uid);
    if (!change || !target) return;
    await commitSingleUserModeration(target, change.nextRole, change.nextStatus);
  };

  const handleSyncAllPendingRoles = async (
    overrideChanges?: Record<string, PendingRoleChange>
  ) => {
    const sourceMap = overrideChanges ?? pendingRoleChanges;
    const list = Object.values(sourceMap);
    if (!actorUid || list.length === 0) return;
    setBusyKey('users-sync-batch');
    try {
      const res = await syncBatchUserRolesToFirebase({
        changes: list,
        actorUid,
        actorName,
      });
      setPendingRoleChanges({});
      setLastRoleSyncAt(new Date().toLocaleTimeString());
      await loadSnapshot();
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
      setBusyKey(null);
    }
  };

  const handleToggleAutoSyncUserRoles = async (enabled: boolean) => {
    if (!actorUid) return;
    setTogglingAutoSync(true);
    try {
      await updateAutoSyncUserRolesSetting({
        enabled,
        actorUid,
        actorName,
      });
      setAutoSyncUserRoles(enabled);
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
    if (!actorUid) return;
    setBusyKey('users-reconcile');
    try {
      const res = await reconcileAllUserRolesWithFirebase({ actorUid, actorName });
      setLastRoleSyncAt(new Date().toLocaleTimeString());
      await loadSnapshot();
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
      setBusyKey(null);
    }
  };

  const handleBulkSuspendUsers = async (targets: AdminUserRecord[]) => {
    if (!actorUid || targets.length === 0) return;
    setBusyKey('users-bulk-suspend');
    setConfirmBulkDelete(false);
    try {
      const count = await bulkSuspendUsers({
        targets: targets.map((t) => ({ uid: t.uid, displayName: t.displayName })),
        actorUid,
        actorName,
      });
      await loadSnapshot();
      setSelectedUserUids([]);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Users suspended' : 'تم إيقاف الحسابات',
        message:
          lang === 'en'
            ? `${count} user account(s) marked SUSPENDED.`
            : `تم إيقاف ${count} حساب مستخدم.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bulk suspend failed' : 'فشل الإيقاف الجماعي',
        message: err instanceof Error ? err.message : 'Could not suspend selected users.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkToggleVerified = async (targets: AdminUserRecord[]) => {
    if (!actorUid || targets.length === 0) return;
    setBusyKey('users-bulk-verify');
    setConfirmBulkDelete(false);
    try {
      const result = await bulkToggleUsersVerified({
        targets: targets.map((t) => ({
          uid: t.uid,
          displayName: t.displayName,
          verified: Boolean(t.verified),
        })),
        actorUid,
        actorName,
      });
      await loadSnapshot();
      setSelectedUserUids([]);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Verified status updated' : 'تم تحديث حالة التوثيق',
        message:
          lang === 'en'
            ? `Toggled ${result.total} user(s): ${result.verifiedCount} verified, ${result.unverifiedCount} unverified.`
            : `تم تبديل ${result.total} مستخدم: ${result.verifiedCount} موثق، ${result.unverifiedCount} غير موثق.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bulk verification toggle failed' : 'فشل تبديل التوثيق الجماعي',
        message: err instanceof Error ? err.message : 'Could not update verified status.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSingleToggleVerified = async (target: AdminUserRecord) => {
    if (!actorUid) return;
    setBusyKey(`user-${target.uid}`);
    const nextVerified = !Boolean(target.verified);
    try {
      await toggleUserVerified({
        targetUid: target.uid,
        targetName: target.displayName,
        nextVerified,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Verified status updated' : 'تم تحديث حالة التوثيق',
        message: `${target.displayName} · ${nextVerified ? 'Verified' : 'Unverified'}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Update failed' : 'فشل التحديث',
        message: err instanceof Error ? err.message : 'Could not update verified status.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkDeleteUsers = async (targets: AdminUserRecord[]) => {
    if (!actorUid || targets.length === 0) return;
    setBusyKey('users-bulk-delete');
    try {
      const count = await bulkDeleteUsers({
        targets: targets.map((t) => ({ uid: t.uid, displayName: t.displayName })),
        actorUid,
        actorName,
      });
      await loadSnapshot();
      setSelectedUserUids([]);
      setConfirmBulkDelete(false);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Users deleted' : 'تم حذف الحسابات',
        message:
          lang === 'en'
            ? `${count} user account(s) removed.`
            : `تم حذف ${count} حساب مستخدم.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bulk delete failed' : 'فشل الحذف الجماعي',
        message: err instanceof Error ? err.message : 'Could not delete selected users.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyEmployer = async (
    companyId: string,
    companyName: string,
    nextStatus: VerificationStatus
  ) => {
    if (!actorUid) return;
    setBusyKey(`emp-${companyId}`);
    try {
      await verifyEmployerCompany({
        companyId,
        companyName,
        verificationStatus: nextStatus,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      onPushToast({
        tone: nextStatus === 'VERIFIED' ? 'success' : 'info',
        title: lang === 'en' ? 'Employer status updated' : 'تم تحديث حالة الشركة',
        message: `${companyName} -> ${nextStatus}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Verification failed' : 'فشل التحديث',
        message: err instanceof Error ? err.message : 'Unable to update employer.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleModerateJob = async (job: JobDoc, nextStatus: JobStatus, nextUrgent: boolean) => {
    if (!actorUid) return;
    setBusyKey(`job-${job.id}`);
    try {
      await moderateJobPosting({
        job,
        nextStatus,
        nextUrgent,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Job moderated' : 'تم تعديل حالة الوظيفة',
        message: `${job.title} -> ${nextStatus}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Moderation failed' : 'فشل التعديل',
        message: err instanceof Error ? err.message : 'Unable to moderate job.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteJob = async (job: JobDoc) => {
    if (!actorUid) return;
    setBusyKey(`job-del-${job.id}`);
    try {
      await deleteJobPostingAdmin({
        jobId: job.id,
        jobTitle: job.title,
        actorUid,
        actorName,
      });
      setSelectedJobIds((prev) => prev.filter((id) => id !== job.id));
      await loadSnapshot();
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Job posting deleted' : 'تم حذف الوظيفة',
        message: job.title,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Unable to delete job.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkPauseJobs = async (targets: JobDoc[]) => {
    const pausableTargets = targets.filter((j) => j.status !== 'PAUSED');
    if (!actorUid || pausableTargets.length === 0) return;
    setBusyKey('jobs-bulk-pause');
    setConfirmBulkDeleteJobs(false);
    try {
      const count = await bulkPauseJobsAdmin({
        targets: pausableTargets,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      setSelectedJobIds([]);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Jobs paused' : 'تم إيقاف الوظائف مؤقتاً',
        message:
          lang === 'en'
            ? `${count} job posting(s) marked PAUSED and synced to Firestore.`
            : `تم إيقاف ${count} وظيفة مؤقتاً ومزامنتها مع قاعدة البيانات.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bulk pause failed' : 'فشل الإيقاف الجماعي للوظائف',
        message: err instanceof Error ? err.message : 'Could not pause selected jobs.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkDeleteJobs = async (targets: JobDoc[]) => {
    if (!actorUid || targets.length === 0) return;
    setBusyKey('jobs-bulk-delete');
    try {
      const count = await bulkDeleteJobsAdmin({
        targets,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      setSelectedJobIds([]);
      setConfirmBulkDeleteJobs(false);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Jobs deleted' : 'تم حذف الوظائف',
        message:
          lang === 'en'
            ? `${count} job posting(s) permanently removed from Firestore.`
            : `تم حذف ${count} وظيفة ومزامنة قاعدة البيانات.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bulk delete failed' : 'فشل الحذف الجماعي للوظائف',
        message: err instanceof Error ? err.message : 'Could not delete selected jobs.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSeekerProfile = async (
    target: AdminSeekerProfileRecord,
    updates: AdminSeekerProfileEditInput
  ) => {
    if (!actorUid) return;
    setBusyKey(`seeker-${target.uid}`);
    try {
      await saveAdminSeekerProfile({
        target,
        updates,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Seeker profile updated' : 'تم تحديث ملف الباحث',
        message: `${updates.displayName} · ${
          updates.moderationStatus === 'SUSPENDED'
            ? lang === 'en'
              ? 'Suspended & Hidden'
              : 'موقوف ومخفي'
            : updates.privacy
        }`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Profile update failed' : 'فشل تحديث الملف',
        message: err instanceof Error ? err.message : 'Could not update seeker profile.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSuspendSeekerProfiles = async (
    targets: AdminSeekerProfileRecord[],
    reason: string
  ) => {
    if (!actorUid || targets.length === 0) return;
    setBusyKey(targets.length === 1 ? `seeker-${targets[0].uid}` : 'seeker-bulk');
    try {
      const count = await suspendAdminSeekerProfiles({
        targets,
        moderationNote: reason,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Profile(s) suspended' : 'تم إيقاف الملفات',
        message:
          lang === 'en'
            ? `${count} job seeker profile(s) hidden from Talent Directory.`
            : `تم إخفاء ${count} ملف باحث عن عمل من دليل الكفاءات.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Suspend failed' : 'فشل الإيقاف',
        message: err instanceof Error ? err.message : 'Could not suspend seeker profile(s).',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleReactivateSeekerProfiles = async (targets: AdminSeekerProfileRecord[]) => {
    if (!actorUid || targets.length === 0) return;
    setBusyKey(targets.length === 1 ? `seeker-${targets[0].uid}` : 'seeker-bulk');
    try {
      const count = await reactivateAdminSeekerProfiles({
        targets,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Profile(s) reactivated' : 'تمت إعادة تفعيل الملفات',
        message:
          lang === 'en'
            ? `${count} job seeker profile(s) restored to Talent Directory.`
            : `تمت استعادة ${count} ملف إلى دليل الكفاءات.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Reactivate failed' : 'فشلت إعادة التفعيل',
        message: err instanceof Error ? err.message : 'Could not reactivate seeker profile(s).',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteSeekerProfiles = async (targets: AdminSeekerProfileRecord[]) => {
    if (!actorUid || targets.length === 0) return;
    setBusyKey(targets.length === 1 ? `seeker-${targets[0].uid}` : 'seeker-bulk');
    try {
      const count = await deleteAdminSeekerProfiles({
        targets,
        actorUid,
        actorName,
      });
      await loadSnapshot();
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Profile(s) deleted' : 'تم حذف الملفات',
        message:
          lang === 'en'
            ? `${count} job seeker profile(s) removed from Talent Directory.`
            : `تم حذف ${count} ملف باحث من دليل الكفاءات.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Could not delete seeker profile(s).',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const employersByOwner = useMemo(() => {
    const map = new Map<string, VerificationStatus>();
    for (const emp of snapshot?.employers ?? []) {
      map.set(emp.ownerUid || emp.id, emp.verificationStatus);
    }
    return map;
  }, [snapshot?.employers]);

  const getUserDisplayStatus = useCallback(
    (u: AdminUserRecord): 'ACTIVE' | 'SUSPENDED' | 'PENDING' => {
      if (u.accountStatus === 'SUSPENDED') return 'SUSPENDED';
      if ((u.accountStatus as string | undefined) === 'PENDING') return 'PENDING';
      if (employersByOwner.get(u.uid) === 'PENDING') return 'PENDING';
      return 'ACTIVE';
    },
    [employersByOwner]
  );

  const filteredUsers = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return (snapshot?.users ?? []).filter((u) => {
      if (userRoleFilter !== 'ALL' && u.primaryRole !== userRoleFilter) return false;
      if (userStatusFilter !== 'ALL' && getUserDisplayStatus(u) !== userStatusFilter) return false;
      if (!q) return true;
      return (
        (u.email ?? '').toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.specialization.toLowerCase().includes(q)
      );
    });
  }, [snapshot?.users, adminSearch, userRoleFilter, userStatusFilter, getUserDisplayStatus]);

  useEffect(() => {
    const existingIds = new Set((snapshot?.users ?? []).map((u) => u.uid));
    setSelectedUserUids((prev) => prev.filter((uid) => uid !== actorUid && existingIds.has(uid)));
  }, [snapshot?.users, actorUid]);

  const selectedUserUidSet = useMemo(() => new Set(selectedUserUids), [selectedUserUids]);

  const selectableFilteredUsers = useMemo(
    () => filteredUsers.filter((u) => u.uid !== actorUid),
    [filteredUsers, actorUid]
  );

  const selectedFilteredCount = useMemo(
    () => selectableFilteredUsers.filter((u) => selectedUserUidSet.has(u.uid)).length,
    [selectableFilteredUsers, selectedUserUidSet]
  );

  const allSelectableChecked =
    selectableFilteredUsers.length > 0 && selectedFilteredCount === selectableFilteredUsers.length;
  const someSelectableChecked =
    selectedFilteredCount > 0 && selectedFilteredCount < selectableFilteredUsers.length;

  const selectedUserTargets = useMemo(
    () =>
      (snapshot?.users ?? []).filter(
        (u) => u.uid !== actorUid && selectedUserUidSet.has(u.uid)
      ),
    [snapshot?.users, actorUid, selectedUserUidSet]
  );

  const toggleSelectAllUsers = () => {
    setConfirmBulkDelete(false);
    const filteredIds = selectableFilteredUsers.map((u) => u.uid);
    if (allSelectableChecked) {
      const filteredSet = new Set(filteredIds);
      setSelectedUserUids((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedUserUids((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const toggleSelectUser = (uid: string) => {
    if (uid === actorUid) return;
    setConfirmBulkDelete(false);
    setSelectedUserUids((prev) =>
      prev.includes(uid) ? prev.filter((item) => item !== uid) : [...prev, uid]
    );
  };

  const openUserDetails = (uid: string, initialTab: 'profile' | 'activity' = 'profile') => {
    setDetailInitialTab(initialTab);
    setDetailUserUid(uid);
  };

  const detailUser = useMemo(
    () => (snapshot?.users ?? []).find((u) => u.uid === detailUserUid) ?? null,
    [snapshot?.users, detailUserUid]
  );

  const filteredEmployers = useMemo(() => {
    return (snapshot?.employers ?? []).filter((emp) => {
      if (employerFilter !== 'ALL' && emp.verificationStatus !== employerFilter) return false;
      return true;
    });
  }, [snapshot?.employers, employerFilter]);

  const filteredJobs = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return (snapshot?.jobs ?? []).filter((job) => {
      if (jobStatusFilter !== 'ALL' && job.status !== jobStatusFilter) return false;
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.companyName.toLowerCase().includes(q) ||
        job.siteLocation.toLowerCase().includes(q) ||
        job.categorySlug.toLowerCase().includes(q)
      );
    });
  }, [snapshot?.jobs, adminSearch, jobStatusFilter]);

  useEffect(() => {
    const existingIds = new Set((snapshot?.jobs ?? []).map((j) => j.id));
    setSelectedJobIds((prev) => prev.filter((id) => existingIds.has(id)));
  }, [snapshot?.jobs]);

  const selectedJobIdSet = useMemo(() => new Set(selectedJobIds), [selectedJobIds]);
  const jobSelection = useMemo(
    () => getJobSelectionSummary(filteredJobs, selectedJobIds),
    [filteredJobs, selectedJobIds]
  );

  const handleToggleSelectAllJobs = () => {
    setConfirmBulkDeleteJobs(false);
    setSelectedJobIds((prev) => toggleSelectAllJobIds(prev, filteredJobs));
  };

  const handleToggleSelectJob = (jobId: string) => {
    setConfirmBulkDeleteJobs(false);
    setSelectedJobIds((prev) => toggleJobSelectionId(prev, jobId));
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return (snapshot?.auditLogs ?? []).filter((log) => {
      if (logSeverityFilter !== 'ALL' && log.severity !== logSeverityFilter) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.targetId.toLowerCase().includes(q)
      );
    });
  }, [snapshot?.auditLogs, logSearch, logSeverityFilter]);

  const pendingEmployersCount = useMemo(
    () => (snapshot?.employers ?? []).filter((e) => e.verificationStatus === 'PENDING').length,
    [snapshot?.employers]
  );

  const pendingJobs = useMemo(
    () => (snapshot?.jobs ?? []).filter((j) => j.status === 'DRAFT' || j.status === 'PAUSED'),
    [snapshot?.jobs]
  );

  const draftCmsCount = useMemo(
    () => (snapshot?.cmsBlocks ?? []).filter((b) => b.status === 'DRAFT').length,
    [snapshot?.cmsBlocks]
  );

  const suspendedSeekerCount = useMemo(
    () =>
      (snapshot?.seekerProfiles ?? []).filter((p) => p.moderationStatus === 'SUSPENDED').length,
    [snapshot?.seekerProfiles]
  );

  return (
    <ProtectedRoute lang={lang} allowedRoles={['ADMIN']} onRequestAuth={onJumpToAuth}>
      <div className="space-y-8">
        {/* Top Admin Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div
            role="tablist"
            aria-label={lang === 'en' ? 'Admin dashboard tabs' : 'أقسام لوحة المدير'}
            className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
          >
            {(
              [
                {
                  id: 'users' as const,
                  en: `Users (${snapshot?.users.length ?? 0})`,
                  ar: `المستخدمون (${snapshot?.users.length ?? 0})`,
                  icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'seekers' as const,
                  en: `Seeker Profiles (${snapshot?.seekerProfiles.length ?? 0})`,
                  ar: `ملفات الباحثين (${snapshot?.seekerProfiles.length ?? 0})`,
                  icon: <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'employers' as const,
                  en: `Employers (${pendingEmployersCount} pending)`,
                  ar: `الشركات (${pendingEmployersCount} معلقة)`,
                  icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'jobs' as const,
                  en: `Jobs Moderation (${snapshot?.jobs.length ?? 0})`,
                  ar: `مراجعة الوظائف (${snapshot?.jobs.length ?? 0})`,
                  icon: <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'logs' as const,
                  en: `Activity Logs (${snapshot?.auditLogs.length ?? 0})`,
                  ar: `سجل النشاط (${snapshot?.auditLogs.length ?? 0})`,
                  icon: <Activity className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'cms' as const,
                  en: `CMS (${snapshot?.cmsBlocks.length ?? 0})`,
                  ar: `إدارة المحتوى (${snapshot?.cmsBlocks.length ?? 0})`,
                  icon: <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'dropdowns' as const,
                  en: 'Dropdown Lists',
                  ar: 'القوائم المنسدلة',
                  icon: <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'email' as const,
                  en: 'Email Setup',
                  ar: 'إعداد البريد',
                  icon: <Mail className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: 'settings' as const,
                  en: 'Settings',
                  ar: 'الإعدادات',
                  icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                ...(canAccessDangerSection
                  ? [
                      {
                        id: 'dangerous' as const,
                        en: 'Dangerous',
                        ar: 'منطقة الخطر',
                        icon: <ShieldAlert className="h-3.5 w-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />,
                      },
                    ]
                  : []),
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
                    ? tab.id === 'dangerous'
                      ? 'bg-red-600 text-white shadow-xs dark:bg-red-700'
                      : 'bg-card text-foreground shadow-xs'
                    : tab.id === 'dangerous'
                      ? 'text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40'
                      : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.icon}
                <span>{lang === 'en' ? tab.en : tab.ar}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => void loadSnapshot()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{lang === 'en' ? 'Refresh' : 'تحديث'}</span>
            </Button>
            <Button
              size="sm"
              disabled={seeding}
              onClick={() => void handleSeedOperations()}
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {seeding
                  ? lang === 'en'
                    ? 'Seeding...'
                    : 'جارٍ التعبئة...'
                  : lang === 'en'
                    ? 'Seed Operations Data'
                    : 'تعبئة بيانات الإدارة'}
              </span>
            </Button>
          </div>
        </div>

        {snapshot && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setActiveTab('seekers')}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-start transition-colors hover:border-primary/50 hover:bg-secondary/40"
            >
              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {lang === 'en' ? 'Seeker Profiles' : 'ملفات الباحثين'}
                </p>
                <p className="font-mono text-xl font-bold tabular-nums text-foreground">
                  {snapshot.seekerProfiles.length}
                </p>
              </div>
              <StatusMarker tone={suspendedSeekerCount > 0 ? 'urgent' : 'verified'}>
                {suspendedSeekerCount > 0
                  ? lang === 'en'
                    ? `${suspendedSeekerCount} Suspended`
                    : `${suspendedSeekerCount} موقوف`
                  : lang === 'en'
                    ? 'All Active'
                    : 'الكل نشط'}
              </StatusMarker>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('employers');
                setEmployerFilter('PENDING');
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-start transition-colors hover:border-primary/50 hover:bg-secondary/40"
            >
              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {lang === 'en' ? 'Employer Verifications' : 'توثيق الشركات'}
                </p>
                <p className="font-mono text-xl font-bold tabular-nums text-foreground">
                  {pendingEmployersCount}
                </p>
              </div>
              <StatusMarker tone={pendingEmployersCount > 0 ? 'urgent' : 'verified'}>
                {pendingEmployersCount > 0
                  ? lang === 'en'
                    ? 'Review Now'
                    : 'مراجعة الآن'
                  : lang === 'en'
                    ? 'All Clear'
                    : 'مكتمل'}
              </StatusMarker>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('jobs');
                setJobStatusFilter(pendingJobs[0]?.status ?? 'DRAFT');
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-start transition-colors hover:border-primary/50 hover:bg-secondary/40"
            >
              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {lang === 'en' ? 'Draft / Paused Jobs' : 'وظائف مسودة / موقوفة'}
                </p>
                <p className="font-mono text-xl font-bold tabular-nums text-foreground">
                  {pendingJobs.length}
                </p>
              </div>
              <StatusMarker tone={pendingJobs.length > 0 ? 'featured' : 'verified'}>
                {pendingJobs.length > 0
                  ? lang === 'en'
                    ? 'Moderate'
                    : 'مراجعة'
                  : lang === 'en'
                    ? 'Up to Date'
                    : 'محدث'}
              </StatusMarker>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('cms')}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-start transition-colors hover:border-primary/50 hover:bg-secondary/40"
            >
              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {lang === 'en' ? 'Draft CMS Blocks' : 'مسودات المحتوى'}
                </p>
                <p className="font-mono text-xl font-bold tabular-nums text-foreground">
                  {draftCmsCount}
                </p>
              </div>
              <StatusMarker tone={draftCmsCount > 0 ? 'neutral' : 'verified'}>
                {lang === 'en' ? 'Open CMS' : 'فتح المحتوى'}
              </StatusMarker>
            </button>
          </div>
        )}

        {/* Global Admin & CMS Search Bar */}
        {activeTab !== 'settings' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                inputSize="sm"
                className="ps-9 pe-8"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                aria-label={
                  lang === 'en'
                    ? 'Search users and job posts by email, name, or job title'
                    : 'ابحث في المستخدمين والوظائف بالبريد الإلكتروني أو الاسم أو المسمى الوظيفي'
                }
                placeholder={
                  lang === 'en'
                    ? 'Search users & job posts by email, name, or job title...'
                    : 'ابحث في المستخدمين والوظائف بالبريد الإلكتروني أو الاسم أو المسمى الوظيفي...'
                }
              />
              {adminSearch && (
                <button
                  type="button"
                  onClick={() => setAdminSearch('')}
                  aria-label={lang === 'en' ? 'Clear search' : 'مسح البحث'}
                  className="absolute top-1/2 end-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Select
                inputSize="sm"
                className="w-full sm:w-44"
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value as UserStatusFilter)}
                aria-label={
                  lang === 'en' ? 'Filter users by account status' : 'تصفية المستخدمين حسب الحالة'
                }
              >
                <option value="ALL">
                  {lang === 'en' ? 'All User Statuses' : 'كل حالات الحساب'}
                </option>
                <option value="ACTIVE">{lang === 'en' ? 'Active' : 'نشط'}</option>
                <option value="SUSPENDED">{lang === 'en' ? 'Suspended' : 'موقوف'}</option>
                <option value="PENDING">{lang === 'en' ? 'Pending' : 'قيد الانتظار'}</option>
              </Select>
              <Button
                size="sm"
                variant={activeTab === 'users' ? 'default' : 'outline'}
                onClick={() => setActiveTab('users')}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? `Users (${filteredUsers.length})`
                    : `المستخدمون (${filteredUsers.length})`}
                </span>
              </Button>
              <Button
                size="sm"
                variant={activeTab === 'seekers' ? 'default' : 'outline'}
                onClick={() => setActiveTab('seekers')}
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? `Seekers (${snapshot?.seekerProfiles.length ?? 0})`
                    : `الباحثون (${snapshot?.seekerProfiles.length ?? 0})`}
                </span>
              </Button>
              <Button
                size="sm"
                variant={activeTab === 'jobs' ? 'default' : 'outline'}
                onClick={() => setActiveTab('jobs')}
              >
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? `Job Posts (${filteredJobs.length})`
                    : `الوظائف (${filteredJobs.length})`}
                </span>
              </Button>
            </div>
          </div>

          {(adminSearch.trim().length > 0 || userStatusFilter !== 'ALL') &&
            activeTab !== 'users' &&
            activeTab !== 'seekers' &&
            activeTab !== 'jobs' && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      {adminSearch.trim()
                        ? lang === 'en'
                          ? `Search Matches for "${adminSearch.trim()}"`
                          : `نتائج البحث عن "${adminSearch.trim()}"`
                        : lang === 'en'
                          ? `Filtered Users (${userStatusFilter})`
                          : `المستخدمون المصفّون (${userStatusFilter})`}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {lang === 'en'
                        ? `${filteredUsers.length} user(s) and ${filteredJobs.length} job post(s) matched`
                        : `تمت مطابقة ${filteredUsers.length} مستخدم و${filteredJobs.length} وظيفة`}
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setAdminSearch('');
                      setUserStatusFilter('ALL');
                    }}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Clear' : 'مسح'}</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      {lang === 'en'
                        ? `Users (${filteredUsers.length})`
                        : `المستخدمون (${filteredUsers.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {lang === 'en' ? 'Open Users tab' : 'عرض الكل'}
                    </button>
                  </div>
                  {filteredUsers.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en' ? 'No users matched.' : 'لا يوجد مستخدمون مطابقون.'}
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {filteredUsers.slice(0, 5).map((u) => {
                        const displayStatus = getUserDisplayStatus(u);
                        return (
                          <li
                            key={u.uid}
                            className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openUserDetails(u.uid, 'profile')}
                                className="truncate text-start font-semibold text-foreground hover:text-primary hover:underline"
                              >
                                {u.displayName}
                              </button>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {u.email || u.uid}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <StatusMarker
                                tone={
                                  displayStatus === 'ACTIVE'
                                    ? 'verified'
                                    : displayStatus === 'PENDING'
                                      ? 'urgent'
                                      : 'danger'
                                }
                              >
                                {displayStatus}
                              </StatusMarker>
                              <StatusMarker tone="neutral">{u.primaryRole}</StatusMarker>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openUserDetails(u.uid, 'activity')}
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{lang === 'en' ? 'Details' : 'التفاصيل'}</span>
                              </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      {lang === 'en'
                        ? `Job Posts (${filteredJobs.length})`
                        : `الوظائف (${filteredJobs.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('jobs')}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {lang === 'en' ? 'Open Jobs tab' : 'عرض الكل'}
                    </button>
                  </div>
                  {filteredJobs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en' ? 'No job posts matched.' : 'لا توجد وظائف مطابقة.'}
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {filteredJobs.slice(0, 5).map((job) => (
                        <li
                          key={job.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">{job.title}</p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {job.companyName} · {job.siteLocation}
                            </p>
                          </div>
                          <StatusMarker
                            tone={
                              job.status === 'PUBLISHED'
                                ? 'verified'
                                : job.status === 'PAUSED'
                                  ? 'urgent'
                                  : 'neutral'
                            }
                          >
                            {job.status}
                          </StatusMarker>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
        )}

        {/* Loading skeleton */}
        {loading && !snapshot ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <Card key={n}>
                  <CardContent className="space-y-2 p-5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-8 w-20" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <Skeleton className="h-80 w-full" />
          </div>
        ) : (
          <>
            {/* TAB 1: USERS MANAGEMENT */}
            {activeTab === 'users' && (
              <section id="admin-users" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-foreground">
                      {lang === 'en' ? 'User Accounts & Role Access' : 'إدارة حسابات المستخدمين والأدوار'}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en'
                        ? 'Promote roles or suspend accounts with immutable audit log attribution.'
                        : 'تعديل الأدوار أو إيقاف الحسابات مع تسجيل فوري في سجل النشاط.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={Boolean(busyKey)}
                      onClick={() => void handleReconcileFirebaseRoles()}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${busyKey === 'users-reconcile' ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {lang === 'en' ? 'Sync Roles with Firebase' : 'مزامنة الأدوار مع Firebase'}
                      </span>
                    </Button>
                    <Select
                      inputSize="sm"
                      className="w-40"
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value as 'ALL' | PrimaryRole)}
                    >
                      <option value="ALL">{lang === 'en' ? 'All Roles' : 'كل الأدوار'}</option>
                      <option value="JOB_SEEKER">JOB_SEEKER</option>
                      <option value="EMPLOYER">EMPLOYER</option>
                      <option value="BLOGGER">BLOGGER</option>
                      <option value="ADMIN">ADMIN</option>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Checkbox
                      id="admin-auto-sync-roles"
                      checked={autoSyncUserRoles}
                      disabled={togglingAutoSync || Boolean(busyKey)}
                      onChange={(checked) => void handleToggleAutoSyncUserRoles(checked)}
                      label={
                        lang === 'en'
                          ? 'Automatically sync user role changes with Firebase database'
                          : 'مزامنة تغييرات أدوار المستخدمين تلقائياً مع قاعدة بيانات Firebase'
                      }
                    />
                  </div>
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
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleSyncAllPendingRoles()}
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${busyKey === 'users-sync-batch' ? 'animate-spin' : ''}`}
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
                        disabled={Boolean(busyKey)}
                        onClick={() => setPendingRoleChanges({})}
                      >
                        {lang === 'en' ? 'Discard' : 'تجاهل'}
                      </Button>
                    </div>
                  </div>
                )}

                {selectedUserTargets.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        {lang === 'en'
                          ? `${selectedUserTargets.length} user(s) selected`
                          : `تم تحديد ${selectedUserTargets.length} مستخدم`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserUids([]);
                          setConfirmBulkDelete(false);
                        }}
                        className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      >
                        {lang === 'en' ? 'Clear selection' : 'إلغاء التحديد'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleBulkToggleVerified(selectedUserTargets)}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {busyKey === 'users-bulk-verify'
                            ? lang === 'en'
                              ? 'Updating Verified...'
                              : 'جارٍ التحديث...'
                            : lang === 'en'
                              ? `Toggle Verified (${selectedUserTargets.length})`
                              : `تبديل التوثيق (${selectedUserTargets.length})`}
                        </span>
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleBulkSuspendUsers(selectedUserTargets)}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {busyKey === 'users-bulk-suspend'
                            ? lang === 'en'
                              ? 'Suspending...'
                              : 'جارٍ الإيقاف...'
                            : lang === 'en'
                              ? `Suspend (${selectedUserTargets.length})`
                              : `إيقاف (${selectedUserTargets.length})`}
                        </span>
                      </Button>

                      {confirmBulkDelete ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={Boolean(busyKey)}
                            onClick={() => void handleBulkDeleteUsers(selectedUserTargets)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {busyKey === 'users-bulk-delete'
                                ? lang === 'en'
                                  ? 'Deleting...'
                                  : 'جارٍ الحذف...'
                                : lang === 'en'
                                  ? `Confirm Delete (${selectedUserTargets.length})`
                                  : `تأكيد الحذف (${selectedUserTargets.length})`}
                            </span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={Boolean(busyKey)}
                            onClick={() => setConfirmBulkDelete(false)}
                          >
                            {lang === 'en' ? 'Cancel' : 'إلغاء'}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={Boolean(busyKey)}
                          onClick={() => setConfirmBulkDelete(true)}
                          className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {lang === 'en'
                              ? `Delete (${selectedUserTargets.length})`
                              : `حذف (${selectedUserTargets.length})`}
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {filteredUsers.length === 0 ? (
                  <EmptyState
                    icon={<Users className="h-5 w-5" />}
                    title={lang === 'en' ? 'No user accounts matched' : 'لا توجد حسابات مطابقة'}
                    description={
                      lang === 'en'
                        ? 'Users appear here once verified members complete authentication.'
                        : 'تظهر الحسابات هنا فور تسجيل المستخدمين وتأكيد بريدهم.'
                    }
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <input
                            type="checkbox"
                            className="h-4 w-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                            checked={allSelectableChecked}
                            disabled={selectableFilteredUsers.length === 0}
                            ref={(el) => {
                              if (el) {
                                el.indeterminate = someSelectableChecked;
                              }
                            }}
                            onChange={toggleSelectAllUsers}
                            aria-label={
                              lang === 'en'
                                ? 'Select all user accounts'
                                : 'تحديد كل حسابات المستخدمين'
                            }
                          />
                        </TableHead>
                        <TableHead>{lang === 'en' ? 'User' : 'المستخدم'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Specialization' : 'التخصص'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Role' : 'الدور'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Verified' : 'التوثيق'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Status' : 'الحالة'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Moderation' : 'إجراءات'}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUsers.map((u) => {
                        const accountStatus: UserAccountStatus = u.accountStatus ?? 'ACTIVE';
                        const displayStatus = getUserDisplayStatus(u);
                        const isSelf = u.uid === actorUid;
                        const isChecked = selectedUserUidSet.has(u.uid);
                        return (
                          <TableRow key={u.uid} className={isChecked ? 'bg-primary/5' : undefined}>
                            <TableCell>
                              <input
                                type="checkbox"
                                className="h-4 w-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                                checked={isChecked}
                                disabled={isSelf || Boolean(busyKey)}
                                onChange={() => toggleSelectUser(u.uid)}
                                aria-label={
                                  lang === 'en'
                                    ? `Select user ${u.displayName}`
                                    : `تحديد المستخدم ${u.displayName}`
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <div className="space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => openUserDetails(u.uid, 'profile')}
                                  className="text-start font-semibold text-foreground hover:text-primary hover:underline"
                                >
                                  {u.displayName}
                                </button>
                                {u.email && (
                                  <p className="text-xs text-muted-foreground">{u.email}</p>
                                )}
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
                                  disabled={isSelf || busyKey === `user-${u.uid}` || busyKey === 'users-sync-batch'}
                                  value={pendingRoleChanges[u.uid]?.nextRole ?? u.primaryRole}
                                  onChange={(e) =>
                                    void handleUserUpdate(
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
                                      disabled={Boolean(busyKey)}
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
                              <StatusMarker tone={u.verified ? 'verified' : 'neutral'}>
                                {u.verified
                                  ? lang === 'en'
                                    ? 'Verified'
                                    : 'موثق'
                                  : lang === 'en'
                                    ? 'Unverified'
                                    : 'غير موثق'}
                              </StatusMarker>
                            </TableCell>
                            <TableCell>
                              <StatusMarker
                                tone={
                                  displayStatus === 'ACTIVE'
                                    ? 'verified'
                                    : displayStatus === 'PENDING'
                                      ? 'urgent'
                                      : 'danger'
                                }
                              >
                                {displayStatus}
                              </StatusMarker>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => openUserDetails(u.uid, 'activity')}
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{lang === 'en' ? 'Details' : 'التفاصيل'}</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isSelf || busyKey === `user-${u.uid}`}
                                  onClick={() =>
                                    void handleUserUpdate(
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
                                        ? 'Reactivate'
                                        : 'إعادة تفعيل'}
                                  </span>
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </section>
            )}

            {/* TAB 2: JOB SEEKERS' PROFILE MODERATION */}
            {activeTab === 'seekers' && (
              <AdminSeekerProfilesSection
                lang={lang}
                profiles={snapshot?.seekerProfiles ?? []}
                busyKey={busyKey}
                searchQuery={adminSearch}
                onSearchQueryChange={setAdminSearch}
                onSaveProfile={handleSaveSeekerProfile}
                onSuspendProfiles={handleSuspendSeekerProfiles}
                onReactivateProfiles={handleReactivateSeekerProfiles}
                onDeleteProfiles={handleDeleteSeekerProfiles}
              />
            )}

            {/* TAB 3: VERIFY EMPLOYER ACCOUNTS */}
            {activeTab === 'employers' && (
              <section id="admin-employers" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-foreground">
                      {lang === 'en'
                        ? 'Employer Account Verification Queue'
                        : 'طابور توثيق حسابات أصحاب العمل'}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en'
                        ? 'Audit company safety records and approve or reject verified contractor badges.'
                        : 'مراجعة سجل السلامة للشركات والموافقة على شارة المقاول الموثق أو رفضها.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1">
                    {(['ALL', 'PENDING', 'VERIFIED', 'REJECTED'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setEmployerFilter(st)}
                        className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          employerFilter === st
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredEmployers.length === 0 ? (
                  <EmptyState
                    icon={<Building2 className="h-5 w-5" />}
                    title={lang === 'en' ? 'No employer records in this filter' : 'لا توجد شركات مطابقة'}
                    description={
                      lang === 'en'
                        ? 'Click "Seed Operations Data" above to load sample pending contractor organizations, or wait for new employer signups.'
                        : 'اضغط على "تعبئة بيانات الإدارة" أعلاه لإضافة شركات مقاولات تجريبية للمراجعة.'
                    }
                    action={
                      <Button size="sm" onClick={() => void handleSeedOperations()}>
                        {lang === 'en' ? 'Seed Operations Data' : 'تعبئة بيانات الإدارة'}
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {filteredEmployers.map((emp) => (
                      <Card key={emp.id}>
                        <CardHeader className="flex flex-row items-start justify-between gap-3">
                          <div className="space-y-1">
                            <CardTitle>{emp.name}</CardTitle>
                            <CardDescription className="text-xs">
                              {emp.industrySector} · {emp.headquarters} · {emp.companySize}{' '}
                              {lang === 'en' ? 'staff' : 'موظف'}
                            </CardDescription>
                          </div>
                          <StatusMarker
                            tone={
                              emp.verificationStatus === 'VERIFIED'
                                ? 'verified'
                                : emp.verificationStatus === 'PENDING'
                                  ? 'urgent'
                                  : 'danger'
                            }
                          >
                            {emp.verificationStatus}
                          </StatusMarker>
                        </CardHeader>

                        <CardContent className="space-y-4">
                          <div className="rounded-lg border border-border bg-secondary/40 p-3 text-xs leading-relaxed text-muted-foreground">
                            <span className="font-semibold text-foreground">
                              {lang === 'en' ? 'HSE Safety Statement: ' : 'بيان السلامة المهنية: '}
                            </span>
                            {emp.safetyRecordText || (lang === 'en' ? 'Not provided.' : 'غير متوفر.')}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              disabled={
                                emp.verificationStatus === 'VERIFIED' ||
                                busyKey === `emp-${emp.id}`
                              }
                              onClick={() =>
                                void handleVerifyEmployer(emp.id, emp.name, 'VERIFIED')
                              }
                            >
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{lang === 'en' ? 'Verify Employer' : 'توثيق الشركة'}</span>
                            </Button>

                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                emp.verificationStatus === 'REJECTED' ||
                                busyKey === `emp-${emp.id}`
                              }
                              onClick={() =>
                                void handleVerifyEmployer(emp.id, emp.name, 'REJECTED')
                              }
                              className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{lang === 'en' ? 'Reject' : 'رفض'}</span>
                            </Button>

                            {emp.verificationStatus !== 'PENDING' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busyKey === `emp-${emp.id}`}
                                onClick={() =>
                                  void handleVerifyEmployer(emp.id, emp.name, 'PENDING')
                                }
                              >
                                {lang === 'en' ? 'Reset Pending' : 'إرجاع للمراجعة'}
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: MODERATE JOB POSTINGS */}
            {activeTab === 'jobs' && (
              <section id="admin-jobs" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-foreground">
                      {lang === 'en' ? 'Job Postings Moderation' : 'مراجعة وإدارة الوظائف المنشورة'}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en'
                        ? 'Approve, pause, flag urgent mobilization, archive, or remove non-compliant job postings.'
                        : 'نشر أو إيقاف مؤقت أو تمييز كعاجل أو أرشفة وحذف إعلانات الوظائف.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      inputSize="sm"
                      className="w-40"
                      value={jobStatusFilter}
                      onChange={(e) => setJobStatusFilter(e.target.value as 'ALL' | JobStatus)}
                    >
                      <option value="ALL">{lang === 'en' ? 'All Statuses' : 'كل الحالات'}</option>
                      <option value="PUBLISHED">PUBLISHED</option>
                      <option value="DRAFT">DRAFT</option>
                      <option value="PAUSED">PAUSED</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </Select>
                  </div>
                </div>

                {jobSelection.selectedCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        {lang === 'en'
                          ? `${jobSelection.selectedCount} job(s) selected`
                          : `تم تحديد ${jobSelection.selectedCount} وظيفة`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJobIds([]);
                          setConfirmBulkDeleteJobs(false);
                        }}
                        className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      >
                        {lang === 'en' ? 'Clear selection' : 'إلغاء التحديد'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={jobSelection.pausableCount === 0 || Boolean(busyKey)}
                        onClick={() => void handleBulkPauseJobs(jobSelection.selectedTargets)}
                      >
                        <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {busyKey === 'jobs-bulk-pause'
                            ? lang === 'en'
                              ? 'Pausing...'
                              : 'جارٍ الإيقاف...'
                            : lang === 'en'
                              ? `Bulk Pause (${jobSelection.pausableCount})`
                              : `إيقاف جماعي (${jobSelection.pausableCount})`}
                        </span>
                      </Button>

                      {confirmBulkDeleteJobs ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={Boolean(busyKey)}
                            onClick={() => void handleBulkDeleteJobs(jobSelection.selectedTargets)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {busyKey === 'jobs-bulk-delete'
                                ? lang === 'en'
                                  ? 'Deleting...'
                                  : 'جارٍ الحذف...'
                                : lang === 'en'
                                  ? `Confirm Delete (${jobSelection.selectedCount})`
                                  : `تأكيد الحذف (${jobSelection.selectedCount})`}
                            </span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={Boolean(busyKey)}
                            onClick={() => setConfirmBulkDeleteJobs(false)}
                          >
                            {lang === 'en' ? 'Cancel' : 'إلغاء'}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={Boolean(busyKey)}
                          onClick={() => setConfirmBulkDeleteJobs(true)}
                          className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {lang === 'en'
                              ? `Bulk Delete (${jobSelection.selectedCount})`
                              : `حذف جماعي (${jobSelection.selectedCount})`}
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {filteredJobs.length === 0 ? (
                  <EmptyState
                    icon={<Briefcase className="h-5 w-5" />}
                    title={lang === 'en' ? 'No matching job postings' : 'لا توجد وظائف مطابقة'}
                    description={
                      lang === 'en'
                        ? 'Adjust the search keyword or status filter above.'
                        : 'قم بتعديل كلمات البحث أو حالة الوظيفة.'
                    }
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <input
                            type="checkbox"
                            className="h-4 w-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                            checked={jobSelection.allVisibleSelected}
                            disabled={filteredJobs.length === 0 || Boolean(busyKey)}
                            ref={(el) => {
                              if (el) {
                                el.indeterminate = jobSelection.someVisibleSelected;
                              }
                            }}
                            onChange={handleToggleSelectAllJobs}
                            aria-label={
                              lang === 'en'
                                ? 'Select all visible job postings'
                                : 'تحديد كل الوظائف المعروضة'
                            }
                          />
                        </TableHead>
                        <TableHead>{lang === 'en' ? 'Role & Company' : 'الوظيفة والشركة'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Location' : 'الموقع'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Compensation' : 'الراتب'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Status' : 'الحالة'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Moderation Actions' : 'إجراءات المراجعة'}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredJobs.map((job) => {
                        const isJobChecked = selectedJobIdSet.has(job.id);
                        return (
                        <TableRow key={job.id} className={isJobChecked ? 'bg-primary/5' : undefined}>
                          <TableCell>
                            <input
                              type="checkbox"
                              className="h-4 w-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                              checked={isJobChecked}
                              disabled={Boolean(busyKey)}
                              onChange={() => handleToggleSelectJob(job.id)}
                              aria-label={
                                lang === 'en'
                                  ? `Select job ${job.title}`
                                  : `تحديد الوظيفة ${job.title}`
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <div className="space-y-0.5">
                              <p className="font-semibold text-foreground">{job.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {job.companyName} · {job.source === 'firestore' ? 'Firestore' : 'Catalog'}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {job.siteLocation}, {job.country}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {job.salaryCurrency} {job.salaryMin.toLocaleString()}–
                            {job.salaryMax.toLocaleString()}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusMarker
                                tone={
                                  job.status === 'PUBLISHED'
                                    ? 'verified'
                                    : job.status === 'PAUSED'
                                      ? 'urgent'
                                      : 'neutral'
                                }
                              >
                                {job.status}
                              </StatusMarker>
                              {job.isUrgent && <StatusMarker tone="danger">Urgent</StatusMarker>}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {job.status !== 'PUBLISHED' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyKey === `job-${job.id}` || Boolean(busyKey)}
                                  onClick={() =>
                                    void handleModerateJob(job, 'PUBLISHED', job.isUrgent)
                                  }
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{lang === 'en' ? 'Publish' : 'نشر'}</span>
                                </Button>
                              )}
                              {job.status === 'PUBLISHED' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyKey === `job-${job.id}` || Boolean(busyKey)}
                                  onClick={() =>
                                    void handleModerateJob(job, 'PAUSED', job.isUrgent)
                                  }
                                >
                                  <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{lang === 'en' ? 'Pause' : 'إيقاف'}</span>
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busyKey === `job-${job.id}` || Boolean(busyKey)}
                                onClick={() =>
                                  void handleModerateJob(job, job.status, !job.isUrgent)
                                }
                              >
                                {job.isUrgent
                                  ? lang === 'en'
                                    ? 'Unflag Urgent'
                                    : 'إلغاء العاجل'
                                  : lang === 'en'
                                    ? 'Mark Urgent'
                                    : 'تمييز عاجل'}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyKey === `job-del-${job.id}` || Boolean(busyKey)}
                                onClick={() => void handleDeleteJob(job)}
                                aria-label={
                                  lang === 'en' ? `Delete ${job.title}` : `حذف ${job.title}`
                                }
                                className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </section>
            )}

            {/* TAB 5: SITE-WIDE ACTIVITY LOGS */}
            {activeTab === 'logs' && (
              <section id="admin-logs" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-foreground">
                      {lang === 'en' ? 'Site-Wide Activity & Audit Logs' : 'سجل النشاط والمراجعة الشامل'}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en'
                        ? 'Immutable append-only Firestore audit trail for role updates, employer verifications, job moderation, and CMS edits.'
                        : 'سجل تدقيق غير قابل للتعديل في Firestore لتوثيق تعديلات الأدوار والشركات والوظائف والمحتوى.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-56">
                      <Search
                        className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        inputSize="sm"
                        className="ps-8"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder={lang === 'en' ? 'Filter logs...' : 'تصفية السجل...'}
                      />
                    </div>
                    <Select
                      inputSize="sm"
                      className="w-36"
                      value={logSeverityFilter}
                      onChange={(e) => setLogSeverityFilter(e.target.value as 'ALL' | AuditSeverity)}
                    >
                      <option value="ALL">{lang === 'en' ? 'All Levels' : 'كل المستويات'}</option>
                      <option value="INFO">INFO</option>
                      <option value="WARNING">WARNING</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </Select>
                  </div>
                </div>

                {filteredLogs.length === 0 ? (
                  <EmptyState
                    icon={<Activity className="h-5 w-5" />}
                    title={lang === 'en' ? 'No activity logs recorded yet' : 'لا توجد سجلات نشاط بعد'}
                    description={
                      lang === 'en'
                        ? 'Every admin moderation action, employer verification, and CMS change automatically logs here.'
                        : 'كل إجراء إداري أو توثيق شركة أو تعديل محتوى يتم تسجيله هنا تلقائياً.'
                    }
                    action={
                      <Button size="sm" onClick={() => void handleSeedOperations()}>
                        {lang === 'en' ? 'Seed Operations Data' : 'تعبئة بيانات الإدارة'}
                      </Button>
                    }
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{lang === 'en' ? 'Timestamp' : 'الوقت'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Actor' : 'المنفذ'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Action' : 'الإجراء'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Severity' : 'الأهمية'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Target & Summary' : 'الهدف والملخص'}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredLogs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="font-mono text-xs whitespace-nowrap tabular-nums text-muted-foreground">
                            {log.createdAt?.toDate
                              ? log.createdAt.toDate().toISOString().slice(0, 16).replace('T', ' ')
                              : lang === 'en'
                                ? 'Just now'
                                : 'الآن'}
                          </TableCell>
                          <TableCell className="text-xs">
                            <span className="font-semibold text-foreground">{log.actorName}</span>
                            <span className="block font-mono text-[11px] text-muted-foreground">
                              {log.actorRole}
                            </span>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-medium text-foreground">
                            {log.action}
                          </TableCell>
                          <TableCell>
                            <StatusMarker
                              tone={
                                log.severity === 'CRITICAL'
                                  ? 'danger'
                                  : log.severity === 'WARNING'
                                    ? 'urgent'
                                    : 'featured'
                              }
                            >
                              {log.severity}
                            </StatusMarker>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            <span className="font-mono text-[11px] text-foreground">
                              {log.targetCollection}/{log.targetId}
                            </span>
                            <p className="mt-0.5 text-foreground">{log.summary}</p>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </section>
            )}

            {/* TAB 6: BILINGUAL CMS */}
            {activeTab === 'cms' && snapshot && (
              <AdminCmsManager
                lang={lang}
                blocks={snapshot.cmsBlocks}
                actorUid={actorUid}
                actorName={actorName}
                onReload={loadSnapshot}
                onOpenLiveSlug={onOpenLiveSlug}
                onPushToast={onPushToast}
              />
            )}

            {/* TAB 7: EDITABLE DROPDOWN LISTS */}
            {activeTab === 'dropdowns' && (
              <AdminDropdownsEditor
                lang={lang}
                actorUid={actorUid}
                actorName={actorName}
                initialActiveKey={initialDropdownKey}
                onPushToast={onPushToast}
              />
            )}

            {/* TAB 8: EMAIL NOTIFICATIONS & ENV SETUP */}
            {activeTab === 'email' && (
              <AdminEmailSetupPanel
                lang={lang}
                actorUid={actorUid}
                actorName={actorName}
                adminEmail={user?.email || ''}
                onPushToast={onPushToast}
              />
            )}

            {/* TAB 9: PLATFORM SETTINGS */}
            {activeTab === 'settings' && (
              <section id="admin-settings">
                <SettingsCenter
                  lang={lang}
                  initialTab={initialSettingsTab}
                  onPushToast={onPushToast}
                  onJumpToAuth={onJumpToAuth}
                />
              </section>
            )}

            {/* TAB 10: DANGEROUS DATA RESET ZONE (ADMIN ONLY) */}
            {activeTab === 'dangerous' && canAccessDangerSection && (
              <AdminDangerResetSection
                lang={lang}
                actorUid={actorUid}
                actorName={actorName}
                onReloadDashboard={loadSnapshot}
                onPushToast={onPushToast}
              />
            )}
          </>
        )}

        <AdminUserDetailsDialog
          open={Boolean(detailUser)}
          user={detailUser}
          displayStatus={detailUser ? getUserDisplayStatus(detailUser) : 'ACTIVE'}
          isSelf={Boolean(detailUser && detailUser.uid === actorUid)}
          lang={lang}
          auditLogs={snapshot?.auditLogs ?? []}
          actorUid={actorUid}
          actorName={actorName}
          busyKey={busyKey}
          initialTab={detailInitialTab}
          autoSyncUserRoles={autoSyncUserRoles}
          pendingRoleChange={detailUser ? pendingRoleChanges[detailUser.uid] ?? null : null}
          onSyncPendingChange={handleSyncSinglePendingRole}
          onClose={() => setDetailUserUid(null)}
          onUpdateUser={handleUserUpdate}
          onToggleVerified={handleSingleToggleVerified}
          onRefreshDashboard={loadSnapshot}
          onPushToast={onPushToast}
        />
      </div>
    </ProtectedRoute>
  );
}
