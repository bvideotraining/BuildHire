import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Briefcase,
  Building2,
  Clock,
  FileText,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCog,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getDropdownOptionLabel } from '../../lib/dropdownCatalog';
import {
  sendAdminUserPasswordReset,
  type AdminUserRecord,
  type AuditLogDoc,
  type UserAccountStatus,
} from '../../lib/adminFirestore';
import type { PrimaryRole } from '../../lib/firebase';
import type { PendingRoleChange } from '../../lib/roleSync';
import {
  fetchUserActivityLog,
  type UserActivityCategory,
  type UserDetailsActivityBundle,
} from '../../lib/userActivityFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Dialog, EmptyState, Skeleton, type ToastItem } from '../ui/feedback-data';
import { Select } from '../ui/form-controls';

interface AdminUserDetailsDialogProps {
  open: boolean;
  user: AdminUserRecord | null;
  displayStatus: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
  isSelf: boolean;
  lang: Lang;
  auditLogs: AuditLogDoc[];
  actorUid: string;
  actorName: string;
  busyKey: string | null;
  initialTab?: 'profile' | 'activity';
  autoSyncUserRoles?: boolean;
  pendingRoleChange?: PendingRoleChange | null;
  onSyncPendingChange?: (uid: string) => Promise<void>;
  onClose: () => void;
  onUpdateUser: (
    target: AdminUserRecord,
    nextRole: PrimaryRole,
    nextStatus: UserAccountStatus
  ) => Promise<void>;
  onToggleVerified: (target: AdminUserRecord) => Promise<void>;
  onRefreshDashboard: () => Promise<void>;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

type DetailTab = 'profile' | 'activity';
type CategoryFilter = 'ALL' | UserActivityCategory;

function getCategoryMeta(category: UserActivityCategory, lang: Lang) {
  switch (category) {
    case 'PROFILE_UPDATE':
      return {
        label: lang === 'en' ? 'Profile Update' : 'تحديث الملف',
        tone: 'featured' as const,
        icon: <UserCog className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'JOB_APPLICATION':
      return {
        label: lang === 'en' ? 'Job Application' : 'تقديم وظيفة',
        tone: 'verified' as const,
        icon: <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'PASSWORD_RESET':
      return {
        label: lang === 'en' ? 'Password Reset' : 'إعادة تعيين كلمة المرور',
        tone: 'urgent' as const,
        icon: <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'RESUME_UPDATE':
      return {
        label: lang === 'en' ? 'Resume / CV' : 'السيرة الذاتية',
        tone: 'featured' as const,
        icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'ASSESSMENT':
      return {
        label: lang === 'en' ? 'Assessment' : 'التقييم',
        tone: 'verified' as const,
        icon: <Award className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'JOB_POST':
      return {
        label: lang === 'en' ? 'Job Activity' : 'نشاط الوظائف',
        tone: 'neutral' as const,
        icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'ACCOUNT_SECURITY':
      return {
        label: lang === 'en' ? 'Account & Security' : 'الأمان والحساب',
        tone: 'neutral' as const,
        icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />,
      };
  }
}

export function AdminUserDetailsDialog({
  open,
  user,
  displayStatus,
  isSelf,
  lang,
  auditLogs,
  actorUid,
  actorName,
  busyKey,
  initialTab = 'profile',
  autoSyncUserRoles = true,
  pendingRoleChange = null,
  onSyncPendingChange,
  onClose,
  onUpdateUser,
  onToggleVerified,
  onRefreshDashboard,
  onPushToast,
}: AdminUserDetailsDialogProps) {
  const { dropdowns } = useSiteConfig();
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [loading, setLoading] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [bundle, setBundle] = useState<UserDetailsActivityBundle | null>(null);

  const loadDetails = useCallback(async () => {
    if (!open || !user) return;
    setLoading(true);
    try {
      const next = await fetchUserActivityLog(user, auditLogs);
      setBundle(next);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not load activity log' : 'تعذر تحميل سجل النشاط',
        message: err instanceof Error ? err.message : 'Unable to query user activity.',
      });
    } finally {
      setLoading(false);
    }
  }, [open, user, auditLogs, lang, onPushToast]);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setCategoryFilter('ALL');
    } else {
      setBundle(null);
    }
  }, [open, user?.uid, initialTab]);

  useEffect(() => {
    if (open && user) {
      void loadDetails();
    }
  }, [open, user, loadDetails]);

  const filteredItems = useMemo(() => {
    const items = bundle?.items ?? [];
    if (categoryFilter === 'ALL') return items;
    return items.filter((item) => item.category === categoryFilter);
  }, [bundle?.items, categoryFilter]);

  const handleSendPasswordReset = async () => {
    if (!user || !actorUid || !user.email) return;
    setSendingReset(true);
    try {
      await sendAdminUserPasswordReset({
        targetUser: user,
        actorUid,
        actorName,
      });
      await onRefreshDashboard();
      await loadDetails();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Password reset sent' : 'تم إرسال رابط إعادة التعيين',
        message:
          lang === 'en'
            ? `Password reset email sent to ${user.email}.`
            : `تم إرسال بريد إعادة تعيين كلمة المرور إلى ${user.email}.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Reset dispatch failed' : 'فشل إرسال إعادة التعيين',
        message: err instanceof Error ? err.message : 'Could not dispatch password reset email.',
      });
    } finally {
      setSendingReset(false);
    }
  };

  if (!user) return null;

  const accountStatus: UserAccountStatus = user.accountStatus ?? 'ACTIVE';

  const specLabel = getDropdownOptionLabel(dropdowns.specializations, user.specialization, lang);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title={user.displayName}
      description={`${user.email || user.uid} · ${user.primaryRole} · ${specLabel}`}
    >
      <div className="space-y-5">
        {/* User Details Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div
            role="tablist"
            aria-label={lang === 'en' ? 'User details tabs' : 'تبويبات تفاصيل المستخدم'}
            className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => setActiveTab('profile')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'profile'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Profile & Account' : 'الملف الشخصي والحساب'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'activity'}
              onClick={() => setActiveTab('activity')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'activity'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? `User Activity Log (${bundle?.items.length ?? 0})`
                  : `سجل نشاط المستخدم (${bundle?.items.length ?? 0})`}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <StatusMarker tone={user.verified ? 'verified' : 'neutral'}>
              {user.verified
                ? lang === 'en'
                  ? 'Verified'
                  : 'موثق'
                : lang === 'en'
                  ? 'Unverified'
                  : 'غير موثق'}
            </StatusMarker>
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
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => void loadDetails()}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{lang === 'en' ? 'Refresh' : 'تحديث'}</span>
            </Button>
          </div>
        </div>

        {/* TAB 1: PROFILE & ACCOUNT */}
        {activeTab === 'profile' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {lang === 'en' ? 'Account Identity' : 'بيانات الحساب'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">UID</span>
                    <span className="font-mono text-[11px] text-foreground">{user.uid}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Email' : 'البريد الإلكتروني'}
                    </span>
                    <span className="text-foreground">{user.email || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Specialization' : 'التخصص'}
                    </span>
                    <span className="text-foreground">{specLabel}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Locale' : 'اللغة'}
                    </span>
                    <span className="font-mono text-foreground">{user.locale.toUpperCase()}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {lang === 'en' ? 'Governance & Security' : 'الإدارة والأمان'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-[11px] font-medium text-muted-foreground">
                        {lang === 'en' ? 'Assigned Role' : 'الدور المعين'}
                      </label>
                      <StatusMarker
                        tone={pendingRoleChange ? 'urgent' : autoSyncUserRoles ? 'verified' : 'neutral'}
                      >
                        {pendingRoleChange
                          ? lang === 'en'
                            ? 'Pending Firebase Sync'
                            : 'بانتظار المزامنة'
                          : autoSyncUserRoles
                            ? lang === 'en'
                              ? 'Auto-Sync Firebase ON'
                              : 'مزامنة Firebase تلقائية'
                            : lang === 'en'
                              ? 'Manual Sync Mode'
                              : 'وضع المزامنة اليدوية'}
                      </StatusMarker>
                    </div>
                    <Select
                      inputSize="sm"
                      disabled={isSelf || busyKey === `user-${user.uid}`}
                      value={pendingRoleChange?.nextRole ?? user.primaryRole}
                      onChange={(e) =>
                        void onUpdateUser(user, e.target.value as PrimaryRole, accountStatus)
                      }
                    >
                      <option value="JOB_SEEKER">JOB_SEEKER</option>
                      <option value="EMPLOYER">EMPLOYER</option>
                      <option value="BLOGGER">BLOGGER</option>
                      <option value="ADMIN">ADMIN</option>
                    </Select>
                    {pendingRoleChange && onSyncPendingChange && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-amber-700 dark:text-amber-300">
                          {lang === 'en'
                            ? `Staged: ${user.primaryRole} -> ${pendingRoleChange.nextRole}`
                            : `معلق: ${user.primaryRole} -> ${pendingRoleChange.nextRole}`}
                        </span>
                        <Button
                          size="sm"
                          disabled={busyKey === `user-${user.uid}` || busyKey === 'users-sync-batch'}
                          onClick={() => void onSyncPendingChange(user.uid)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Sync to Firebase' : 'مزامنة مع Firebase'}</span>
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSelf || busyKey === `user-${user.uid}`}
                      onClick={() =>
                        void onUpdateUser(
                          user,
                          user.primaryRole,
                          accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
                        )
                      }
                    >
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {accountStatus === 'ACTIVE'
                          ? lang === 'en'
                            ? 'Suspend Account'
                            : 'إيقاف الحساب'
                          : lang === 'en'
                            ? 'Reactivate Account'
                            : 'إعادة تفعيل الحساب'}
                      </span>
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSelf || busyKey === `user-${user.uid}`}
                      onClick={() => void onToggleVerified(user)}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {user.verified
                          ? lang === 'en'
                            ? 'Remove Verified'
                            : 'إلغاء التوثيق'
                          : lang === 'en'
                            ? 'Mark Verified'
                            : 'توثيق الحساب'}
                      </span>
                    </Button>

                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!user.email || sendingReset}
                      onClick={() => void handleSendPasswordReset()}
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {sendingReset
                          ? lang === 'en'
                            ? 'Sending...'
                            : 'جارٍ الإرسال...'
                          : lang === 'en'
                            ? 'Send Password Reset'
                            : 'إرسال إعادة تعيين كلمة المرور'}
                      </span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {bundle?.seekerProfile && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {lang === 'en' ? 'Seeker Profile Summary' : 'ملخص ملف الباحث عن عمل'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Headline: ' : 'المسمى: '}
                    </span>
                    <span className="font-medium text-foreground">
                      {bundle.seekerProfile.headline}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Location: ' : 'المدينة: '}
                    </span>
                    <span className="text-foreground">{bundle.seekerProfile.city}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Experience: ' : 'الخبرة: '}
                    </span>
                    <span className="text-foreground">
                      {bundle.seekerProfile.yearsExperience} yrs (
                      {getDropdownOptionLabel(
                        dropdowns.availabilityOptions,
                        bundle.seekerProfile.availability,
                        lang
                      )}
                      )
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Completeness: ' : 'الاكتمال: '}
                    </span>
                    <span className="font-mono text-foreground">
                      {bundle.seekerProfile.completenessScore}%
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}

            {bundle && bundle.employerCompanies.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {lang === 'en' ? 'Employer Organizations' : 'الشركات المسجلة'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {bundle.employerCompanies.map((emp) => (
                    <div
                      key={emp.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/30 px-3 py-2"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{emp.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {emp.industrySector} · {emp.headquarters} · {emp.companySize}
                        </p>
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
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* TAB 2: USER ACTIVITY LOG */}
        {activeTab === 'activity' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL' as const, en: 'All Activity', ar: 'الكل' },
                    { id: 'PROFILE_UPDATE' as const, en: 'Profile Updates', ar: 'تحديثات الملف' },
                    { id: 'JOB_APPLICATION' as const, en: 'Job Applications', ar: 'الطلبات' },
                    { id: 'PASSWORD_RESET' as const, en: 'Password Resets', ar: 'كلمة المرور' },
                    { id: 'RESUME_UPDATE' as const, en: 'Resumes', ar: 'السيرة الذاتية' },
                    { id: 'ASSESSMENT' as const, en: 'Assessments', ar: 'التقييمات' },
                    { id: 'ACCOUNT_SECURITY' as const, en: 'Security', ar: 'الأمان' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      categoryFilter === cat.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {lang === 'en' ? cat.en : cat.ar}
                  </button>
                ))}
              </div>
            </div>

            {loading && !bundle ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <Skeleton key={n} className="h-16 w-full" />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title={
                  lang === 'en' ? 'No activity recorded for this filter' : 'لا يوجد نشاط مسجل لهذا التصفية'
                }
                description={
                  lang === 'en'
                    ? 'Actions such as profile edits, job applications, resume saves, assessments, and password resets appear chronologically here.'
                    : 'تظهر هنا التعديلات على الملف الشخصي وطلبات التوظيف وحفظ السيرة الذاتية وإعادة تعيين كلمة المرور.'
                }
              />
            ) : (
              <ol className="space-y-2.5">
                {filteredItems.map((item) => {
                  const meta = getCategoryMeta(item.category, lang);
                  return (
                    <li
                      key={item.id}
                      className="flex items-start gap-3 rounded-lg border border-border bg-secondary/20 p-3 text-xs"
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground">
                        {meta.icon}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-foreground">{item.title}</span>
                            <StatusMarker tone={meta.tone}>{meta.label}</StatusMarker>
                          </div>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {item.dateLabel}
                          </span>
                        </div>
                        {item.detail && (
                          <p className="leading-relaxed text-muted-foreground">{item.detail}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
