import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseZap,
  KeyRound,
  ListRestart,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserX,
  Users,
  Briefcase,
  FileWarning,
  X,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  canAccessDangerousAdminSection,
  DANGER_RESET_OPTIONS,
  executeDangerReset,
  type DangerResetOption,
  type DangerResetResult,
  type DangerResetScope,
} from '../../lib/adminDangerReset';
import { normalizeDropdownsConfig } from '../../lib/dropdownCatalog';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label } from '../ui/form-controls';

interface AdminDangerResetSectionProps {
  lang: Lang;
  actorUid: string;
  actorName: string;
  onReloadDashboard: () => Promise<void>;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const SCOPE_ICONS: Record<DangerResetScope, React.ReactNode> = {
  reset_all_except_cms: <DatabaseZap className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />,
  reset_jobs: <Briefcase className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />,
  reset_job_seekers: <UserX className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />,
  reset_employers: <Users className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />,
  reset_secrets: <KeyRound className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />,
  reset_dropdowns: <ListRestart className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />,
  reset_resumes_talents_profiles: (
    <FileWarning className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
  ),
};

export function AdminDangerResetSection({
  lang,
  actorUid,
  actorName,
  onReloadDashboard,
  onPushToast,
}: AdminDangerResetSectionProps) {
  const { isAdmin, effectiveRole } = useAuth();
  const { refreshSiteConfig, setDropdownsLocal } = useSiteConfig();

  const [pendingOption, setPendingOption] = useState<DangerResetOption | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [runningScope, setRunningScope] = useState<DangerResetScope | null>(null);
  const [progressLabel, setProgressLabel] = useState('');
  const [resultsByScope, setResultsByScope] = useState<
    Partial<Record<DangerResetScope, DangerResetResult>>
  >({});

  const allowed = canAccessDangerousAdminSection({ isAdmin, effectiveRole });

  useEffect(() => {
    if (!pendingOption) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !runningScope) {
        setPendingOption(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingOption, runningScope]);

  // Strictly hidden from Employer, Job Seeker, Blogger, and unauthenticated roles
  if (!allowed) {
    return null;
  }

  const openConfirmModal = (option: DangerResetOption) => {
    setPendingOption(option);
    setConfirmChecked(false);
    setConfirmPhrase('');
    setProgressLabel('');
  };

  const closeConfirmModal = () => {
    if (runningScope) return;
    setPendingOption(null);
    setConfirmChecked(false);
    setConfirmPhrase('');
    setProgressLabel('');
  };

  const requiresPhrase = pendingOption?.scope === 'reset_all_except_cms';
  const canSubmitConfirm =
    Boolean(pendingOption) &&
    confirmChecked &&
    (!requiresPhrase || confirmPhrase.trim().toUpperCase() === 'RESET') &&
    !runningScope;

  const handleExecuteReset = async () => {
    if (!pendingOption || !actorUid || !canSubmitConfirm) return;
    const targetOption = pendingOption;
    setRunningScope(targetOption.scope);
    setProgressLabel(
      lang === 'en' ? 'Synchronizing reset with Cloud Firestore...' : 'جارٍ مزامنة إعادة الضبط مع Firestore...'
    );

    try {
      const result = await executeDangerReset({
        scope: targetOption.scope,
        actorUid,
        actorName,
        onProgress: (msg) => setProgressLabel(msg),
      });

      if (
        targetOption.scope === 'reset_dropdowns' ||
        targetOption.scope === 'reset_all_except_cms'
      ) {
        setDropdownsLocal(normalizeDropdownsConfig(undefined));
      }

      await Promise.all([refreshSiteConfig(), onReloadDashboard()]);

      setResultsByScope((prev) => ({
        ...prev,
        [targetOption.scope]: result,
      }));
      setPendingOption(null);
      setConfirmChecked(false);
      setConfirmPhrase('');

      onPushToast({
        tone: 'success',
        title:
          lang === 'en'
            ? `${targetOption.titleEn} completed`
            : `تم تنفيذ: ${targetOption.titleAr}`,
        message:
          lang === 'en'
            ? `Synced with Firestore (${result.resetOperations} targets processed, ${result.totalDeleted} record(s) cleared/reset).`
            : `تمت المزامنة مع Firestore (معالجة ${result.resetOperations} هدفاً وإعادة ضبط ${result.totalDeleted} سجل).`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Reset failed' : 'فشلت عملية إعادة الضبط',
        message:
          err instanceof Error
            ? err.message
            : lang === 'en'
              ? 'Unable to complete Firestore reset.'
              : 'تعذر إتمام إعادة الضبط في Firestore.',
      });
    } finally {
      setRunningScope(null);
      setProgressLabel('');
    }
  };

  const fullResetOption = DANGER_RESET_OPTIONS[0];
  const targetedOptions = DANGER_RESET_OPTIONS.slice(1);

  return (
    <section id="admin-dangerous" className="space-y-6">
      <Card className="border-red-300 bg-red-50/60 dark:border-red-900/70 dark:bg-red-950/20">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-300">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Dangerous — Data Reset Zone' : 'منطقة الخطر — إعادة ضبط البيانات'}</span>
            </CardTitle>
            <StatusMarker tone="danger">
              {lang === 'en' ? 'Admin Only · Firestore Synced' : 'للمدير فقط · متزامن مع Firestore'}
            </StatusMarker>
          </div>
          <CardDescription className="text-red-900/80 dark:text-red-200/80">
            {lang === 'en'
              ? 'Permanently reset or wipe specific Firestore data domains across the application. Every action requires explicit confirmation, preserves active administrator access and immutable audit logs, and syncs immediately with Cloud Firestore.'
              : 'قم بإعادة ضبط أو مسح نطاقات محددة من بيانات التطبيق بشكل دائم. يتطلب كل إجراء تأكيداً صريحاً، ويحافظ على صلاحيات المديرين وسجل التدقيق غير القابل للتعديل، وتتم المزامنة فوراً مع Cloud Firestore.'}
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Primary Full Non-CMS Reset Card */}
      {(() => {
        const lastResult = resultsByScope[fullResetOption.scope];
        return (
          <Card className="border-red-300 dark:border-red-900/70">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {SCOPE_ICONS[fullResetOption.scope]}
                    <CardTitle className="text-base text-foreground">
                      {lang === 'en' ? fullResetOption.titleEn : fullResetOption.titleAr}
                    </CardTitle>
                    <StatusMarker tone="danger">
                      {lang === 'en' ? 'CRITICAL · PRESERVES CMS' : 'حرج · يحتفظ بـ CMS'}
                    </StatusMarker>
                  </div>
                  <CardDescription>
                    {lang === 'en' ? fullResetOption.descriptionEn : fullResetOption.descriptionAr}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={Boolean(runningScope)}
                  onClick={() => openConfirmModal(fullResetOption)}
                  className="shrink-0 border-red-400 bg-red-600 text-white hover:bg-red-700 hover:text-white dark:border-red-800 dark:bg-red-700 dark:hover:bg-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'en' ? fullResetOption.actionLabelEn : fullResetOption.actionLabelAr}
                  </span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {fullResetOption.collections.map((col) => (
                  <span
                    key={col}
                    className="rounded border border-red-200 bg-red-50/70 px-2 py-0.5 font-mono text-[11px] text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
                  >
                    {col}
                  </span>
                ))}
              </div>
              {lastResult && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? `Synced with Firestore at ${new Date(lastResult.completedAtIso).toLocaleTimeString()} · ${lastResult.totalDeleted} document(s) cleared/reset across ${lastResult.resetOperations} targets.`
                      : `تمت المزامنة مع Firestore الساعة ${new Date(lastResult.completedAtIso).toLocaleTimeString()} · تم مسح/إعادة ضبط ${lastResult.totalDeleted} سجل عبر ${lastResult.resetOperations} هدفاً.`}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })()}

      {/* Targeted Domain Reset Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {targetedOptions.map((option) => {
          const lastResult = resultsByScope[option.scope];
          return (
            <Card key={option.scope} className="flex flex-col justify-between border-border">
              <CardHeader className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {SCOPE_ICONS[option.scope]}
                    <CardTitle className="text-sm font-semibold text-foreground">
                      {lang === 'en' ? option.titleEn : option.titleAr}
                    </CardTitle>
                  </div>
                  <StatusMarker tone="urgent">
                    {lang === 'en' ? 'Firestore Reset' : 'إعادة ضبط Firestore'}
                  </StatusMarker>
                </div>
                <CardDescription className="text-xs leading-relaxed">
                  {lang === 'en' ? option.descriptionEn : option.descriptionAr}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-1">
                  {option.collections.map((col) => (
                    <span
                      key={col}
                      className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      {col}
                    </span>
                  ))}
                </div>

                {lastResult && (
                  <div className="flex items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {lang === 'en'
                        ? `Synced (${new Date(lastResult.completedAtIso).toLocaleTimeString()}) · ${lastResult.totalDeleted} cleared/reset`
                        : `تمت المزامنة (${new Date(lastResult.completedAtIso).toLocaleTimeString()}) · ${lastResult.totalDeleted} سجل`}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-end border-t border-border pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Boolean(runningScope)}
                    onClick={() => openConfirmModal(option)}
                    className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? option.actionLabelEn : option.actionLabelAr}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Confirmation Modal */}
      {pendingOption && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="danger-reset-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeConfirmModal();
          }}
        >
          <Card className="w-full max-w-lg border-red-300 shadow-2xl dark:border-red-900">
            <CardHeader className="border-b border-border pb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle
                    id="danger-reset-dialog-title"
                    className="flex items-center gap-2 text-base text-red-700 dark:text-red-300"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {lang === 'en'
                        ? `Confirm: ${pendingOption.titleEn}`
                        : `تأكيد: ${pendingOption.titleAr}`}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en' ? pendingOption.warningEn : pendingOption.warningAr}
                  </CardDescription>
                </div>
                <button
                  type="button"
                  disabled={Boolean(runningScope)}
                  onClick={closeConfirmModal}
                  aria-label={lang === 'en' ? 'Close confirmation dialog' : 'إغلاق نافذة التأكيد'}
                  className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-4">
              <div className="space-y-1.5 rounded-lg border border-border bg-secondary/40 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {lang === 'en'
                    ? 'Firestore Targets Synced by This Process'
                    : 'نطاقات Firestore التي ستتم مزامنتها'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {pendingOption.collections.map((col) => (
                    <span
                      key={col}
                      className="rounded border border-border bg-card px-2 py-0.5 font-mono text-[11px] text-foreground"
                    >
                      {col}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-border bg-card p-3 text-xs text-foreground">
                <Checkbox
                  id="danger-reset-confirm-checkbox"
                  checked={confirmChecked}
                  disabled={Boolean(runningScope)}
                  onChange={setConfirmChecked}
                  label={
                    lang === 'en'
                      ? 'I confirm that I want to run this reset and sync the changes permanently to Cloud Firestore.'
                      : 'أؤكد رغبتي في تنفيذ إعادة الضبط هذه ومزامنة التغييرات نهائياً مع Cloud Firestore.'
                  }
                />
              </div>

              {requiresPhrase && (
                <div className="space-y-1.5">
                  <Label htmlFor="danger-reset-phrase" className="text-xs">
                    {lang === 'en'
                      ? 'Type RESET to confirm wiping all non-CMS data'
                      : 'اكتب RESET لتأكيد مسح جميع البيانات باستثناء CMS'}
                  </Label>
                  <Input
                    id="danger-reset-phrase"
                    inputSize="sm"
                    value={confirmPhrase}
                    disabled={Boolean(runningScope)}
                    onChange={(e) => setConfirmPhrase(e.target.value)}
                    placeholder="RESET"
                    className="font-mono"
                  />
                </div>
              )}

              {runningScope && (
                <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span>{progressLabel}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(runningScope)}
                  onClick={closeConfirmModal}
                >
                  {lang === 'en' ? 'Cancel' : 'إلغاء'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canSubmitConfirm}
                  onClick={() => void handleExecuteReset()}
                  className="bg-red-600 text-white hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {runningScope
                      ? lang === 'en'
                        ? 'Resetting & Syncing...'
                        : 'جارٍ التنفيذ والمزامنة...'
                      : lang === 'en'
                        ? 'Confirm & Sync with Firestore'
                        : 'تأكيد والمزامنة مع Firestore'}
                  </span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
