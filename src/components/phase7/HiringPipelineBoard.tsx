import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Columns3,
  Download,
  ExternalLink,
  Kanban,
  List,
  MessageSquare,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { downloadResumeBinaryFile } from '../../lib/binaryStorage';
import {
  buildGoogleCalendarUrl,
  downloadInterviewIcsFile,
} from '../../lib/calendarInvite';
import {
  bulkUpdateApplicationStatus,
  subscribeEmployerApplications,
  updateApplicationStatus,
  type ApplicationStatus,
  type JobApplicationDoc,
} from '../../lib/jobsFirestore';
import { createOrOpenMessageThread, type MessageThreadDoc } from '../../lib/phase7Firestore';
import { formatNotificationOutcomeSummary } from '../../lib/notificationService';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Select } from '../ui/form-controls';

interface HiringPipelineBoardProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
  onOpenThread?: (thread: MessageThreadDoc) => void;
}

const PIPELINE_STAGES: Array<{
  status: ApplicationStatus;
  tone: 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger';
  en: string;
  ar: string;
}> = [
  { status: 'SUBMITTED', tone: 'neutral', en: 'Submitted', ar: 'مقدم' },
  { status: 'UNDER_REVIEW', tone: 'featured', en: 'Under Review', ar: 'قيد المراجعة' },
  { status: 'SHORTLISTED', tone: 'urgent', en: 'Shortlisted', ar: 'القائمة المختصرة' },
  { status: 'INTERVIEW', tone: 'featured', en: 'Interview', ar: 'مقابلة' },
  { status: 'HIRED', tone: 'verified', en: 'Hired', ar: 'تم التعيين' },
  { status: 'REJECTED', tone: 'danger', en: 'Rejected', ar: 'مرفوض' },
];

function HiringPipelineInner({
  lang,
  onPushToast,
  onOpenThread,
}: {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onOpenThread?: (thread: MessageThreadDoc) => void;
}) {
  const { user, userDoc, effectiveRole } = useAuth();
  const [applications, setApplications] = useState<JobApplicationDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<'ALL' | ApplicationStatus>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTarget, setBulkTarget] = useState<ApplicationStatus>('SHORTLISTED');
  const [applyingBulk, setApplyingBulk] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'columns'>('list');

  const getNextDayIso = () => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!user?.uid) return;
    setLoading(true);
    return subscribeEmployerApplications(user.uid, (list) => {
      setApplications(list);
      setLoading(false);
    });
  }, [user?.uid]);

  useEffect(() => {
    const valid = new Set(applications.map((a) => a.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [applications]);

  const stageCounts = useMemo(() => {
    const counts = new Map<ApplicationStatus, number>();
    PIPELINE_STAGES.forEach((s) => counts.set(s.status, 0));
    applications.forEach((app) => {
      counts.set(app.status, (counts.get(app.status) ?? 0) + 1);
    });
    return counts;
  }, [applications]);

  const filteredApps = useMemo(() => {
    if (stageFilter === 'ALL') return applications;
    return applications.filter((a) => a.status === stageFilter);
  }, [applications, stageFilter]);

  const handleStageChange = async (app: JobApplicationDoc, nextStatus: ApplicationStatus) => {
    if (!user?.uid || app.status === nextStatus) return;
    setUpdatingId(app.id);
    try {
      const outcome = await updateApplicationStatus(app.id, nextStatus, {
        application: app,
        actorUid: user.uid,
        actorName: userDoc?.displayName || user.displayName || user.email || 'Employer',
        locale: lang,
      });
      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? { ...item, status: nextStatus } : item))
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('buildhire:notifications-updated'));
      }
      const emailSummary = formatNotificationOutcomeSummary(outcome, lang);
      onPushToast({
        tone: nextStatus === 'HIRED' ? 'success' : 'info',
        title: lang === 'en' ? `Moved to ${nextStatus}` : `تم النقل إلى ${nextStatus}`,
        message: emailSummary
          ? `${app.applicantName} · ${app.jobTitle} — ${emailSummary}`
          : `${app.applicantName} · ${app.jobTitle}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Stage Update Failed' : 'فشل تحديث المرحلة',
        message: err instanceof Error ? err.message : 'Unable to update application status.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMessageApplicant = async (app: JobApplicationDoc) => {
    if (!user?.uid) return;
    try {
      const thread = await createOrOpenMessageThread({
        employerUid: user.uid,
        employerName: userDoc?.displayName || user.displayName || 'Employer',
        companyName: app.companyName,
        candidateUid: app.applicantUid,
        candidateName: app.applicantName,
        jobId: app.jobId,
        jobTitle: app.jobTitle,
        actorUid: user.uid,
        actorName: userDoc?.displayName || user.displayName || 'Employer',
        actorRole: effectiveRole === 'ADMIN' ? 'ADMIN' : 'EMPLOYER',
        initialBody:
          lang === 'en'
            ? `Hi ${app.applicantName}, we are reviewing your application for "${app.jobTitle}" (Stage: ${app.status}).`
            : `مرحباً ${app.applicantName}، نراجع طلبك لوظيفة "${app.jobTitle}".`,
      });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Applicant Thread Opened' : 'تم فتح المحادثة مع المتقدم',
        message: app.applicantName,
      });
      onOpenThread?.(thread);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could Not Open Thread' : 'فشل فتح المحادثة',
        message: err instanceof Error ? err.message : 'Unable to message applicant.',
      });
    }
  };

  return (
    <Card id="hiring-pipeline">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Kanban className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'Employer Hiring Pipeline & Applicant Tracker'
                  : 'مراحل التوظيف ومتابعة المتقدمين'}
              </span>
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Move incoming applications across recruitment stages, review UTM attribution & screening notes, and message candidates.'
                : 'انقل المتقدمين بين مراحل التوظيف وراجع إجابات الفرز ومصدر التقديم وابدأ المراسلة.'}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {applications.length} {lang === 'en' ? 'applicants' : 'متقدم'}
            </span>
            <div className="inline-flex items-center rounded-lg border border-border bg-secondary p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'list'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'List' : 'قائمة'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('columns')}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'columns'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Columns' : 'أعمدة'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1">
          <button
            type="button"
            onClick={() => setStageFilter('ALL')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
              stageFilter === 'ALL'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {lang === 'en' ? 'All' : 'الكل'} ({applications.length})
          </button>
          {PIPELINE_STAGES.map((stage) => (
            <button
              key={stage.status}
              type="button"
              onClick={() => setStageFilter(stage.status)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                stageFilter === stage.status
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {stage[lang]} ({stageCounts.get(stage.status) ?? 0})
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">
            {lang === 'en' ? 'Loading applicant pipeline...' : 'جاري تحميل المتقدمين...'}
          </p>
        ) : filteredApps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-secondary/30 p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              {lang === 'en'
                ? 'No applications in this pipeline stage yet.'
                : 'لا توجد طلبات توظيف في هذه المرحلة بعد.'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {lang === 'en'
                ? 'Publish a job in Jobs & Sharing and submit a candidate application (or invite talent above) to manage applicants through Shortlisted, Interview, and Hired.'
                : 'انشر وظيفة في سوق الوظائف وقدّم طلباً أو ادعُ مرشحاً لإدارة مراحل الفرز والمقابلة والتعيين.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const visible = filteredApps.map((a) => a.id);
                    const allSelected =
                      visible.length > 0 && visible.every((id) => selectedIds.includes(id));
                    setSelectedIds(allSelected ? [] : visible);
                  }}
                >
                  {filteredApps.length > 0 &&
                  filteredApps.every((a) => selectedIds.includes(a.id))
                    ? lang === 'en'
                      ? 'Clear Selection'
                      : 'إلغاء التحديد'
                    : lang === 'en'
                      ? `Select Visible (${filteredApps.length})`
                      : `تحديد الظاهر (${filteredApps.length})`}
                </Button>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {selectedIds.length} {lang === 'en' ? 'selected' : 'محدد'}
                </span>
              </div>

              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    inputSize="sm"
                    value={bulkTarget}
                    onChange={(e) => setBulkTarget(e.target.value as ApplicationStatus)}
                  >
                    {PIPELINE_STAGES.map((st) => (
                      <option key={st.status} value={st.status}>
                        {st[lang]}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    disabled={applyingBulk}
                    onClick={async () => {
                      if (!user?.uid) return;
                      const chosen = applications.filter((a) => selectedIds.includes(a.id));
                      if (chosen.length === 0) return;
                      setApplyingBulk(true);
                      try {
                        const res = await bulkUpdateApplicationStatus({
                          applications: chosen,
                          status: bulkTarget,
                          actorUid: user.uid,
                          actorName:
                            userDoc?.displayName || user.displayName || user.email || 'Employer',
                          locale: lang,
                        });
                        setSelectedIds([]);
                        onPushToast({
                          tone: 'success',
                          title: lang === 'en' ? 'Bulk Pipeline Updated' : 'تم تحديث المراحل جماعياً',
                          message: `${res.updatedCount} ${lang === 'en' ? 'moved to' : 'نُقل إلى'} ${bulkTarget}`,
                        });
                      } finally {
                        setApplyingBulk(false);
                      }
                    }}
                  >
                    {lang === 'en' ? 'Apply to Selected' : 'تطبيق على المحدد'}
                  </Button>
                </div>
              )}
            </div>

            {viewMode === 'columns' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {PIPELINE_STAGES.filter(
                  (stage) => stageFilter === 'ALL' || stage.status === stageFilter
                ).map((stage) => {
                  const stageApps = filteredApps.filter((a) => a.status === stage.status);
                  return (
                    <div
                      key={stage.status}
                      className="flex flex-col gap-2.5 rounded-xl border border-border bg-secondary/30 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                        <StatusMarker tone={stage.tone}>{stage[lang]}</StatusMarker>
                        <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">
                          {stageApps.length}
                        </span>
                      </div>

                      {stageApps.length === 0 ? (
                        <p className="py-4 text-center text-xs text-muted-foreground">
                          {lang === 'en' ? 'No candidates' : 'لا يوجد متقدمون'}
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {stageApps.map((app) => {
                            const checked = selectedIds.includes(app.id);
                            const defaultInvite = {
                              id: app.id,
                              candidateName: app.applicantName,
                              jobTitle: app.jobTitle,
                              area: app.companyName,
                              interviewDate: getNextDayIso(),
                              interviewTime: '10:00',
                              mode: 'Interview',
                              notes: app.screeningAnswer || undefined,
                            };
                            return (
                              <div
                                key={app.id}
                                className={`space-y-2.5 rounded-lg border bg-card p-3 ${
                                  checked ? 'border-primary bg-primary/5' : 'border-border'
                                }`}
                              >
                                <div className="flex items-start gap-2">
                                  <div className="pt-0.5">
                                    <Checkbox
                                      ariaLabel={`Select ${app.applicantName}`}
                                      checked={checked}
                                      onChange={() =>
                                        setSelectedIds((prev) =>
                                          prev.includes(app.id)
                                            ? prev.filter((id) => id !== app.id)
                                            : [...prev, app.id]
                                        )
                                      }
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="truncate font-display text-sm font-semibold text-foreground">
                                      {app.applicantName}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                      {app.jobTitle}
                                    </p>
                                    <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                      {app.expectedSalary.toLocaleString()} L.E. · UTM: {app.utmSource}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Select
                                    inputSize="sm"
                                    className="min-w-[120px] flex-1"
                                    aria-label={lang === 'en' ? 'Update hiring stage' : 'تغيير مرحلة التوظيف'}
                                    disabled={updatingId === app.id}
                                    value={app.status}
                                    onChange={(e) =>
                                      void handleStageChange(app, e.target.value as ApplicationStatus)
                                    }
                                  >
                                    {PIPELINE_STAGES.map((st) => (
                                      <option key={st.status} value={st.status}>
                                        {st[lang]}
                                      </option>
                                    ))}
                                  </Select>
                                  {app.status !== 'INTERVIEW' && app.status !== 'HIRED' && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={updatingId === app.id}
                                      onClick={() => void handleStageChange(app, 'INTERVIEW')}
                                    >
                                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>{lang === 'en' ? 'Interview' : 'مقابلة'}</span>
                                    </Button>
                                  )}
                                  {app.status === 'INTERVIEW' && (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                          const fileName = downloadInterviewIcsFile(defaultInvite);
                                          onPushToast({
                                            tone: 'success',
                                            title:
                                              lang === 'en'
                                                ? 'Calendar Invite Downloaded'
                                                : 'تم تنزيل دعوة التقويم',
                                            message: fileName,
                                          });
                                        }}
                                      >
                                        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>.ics</span>
                                      </Button>
                                      <a
                                        href={buildGoogleCalendarUrl(defaultInvite)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex h-8 items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-border bg-card px-2 text-xs font-medium text-foreground hover:bg-secondary"
                                      >
                                        <span>{lang === 'en' ? 'Google Cal' : 'تقويم جوجل'}</span>
                                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                      </a>
                                    </>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => void handleMessageApplicant(app)}
                                  >
                                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              filteredApps.map((app) => {
                const stageMeta =
                  PIPELINE_STAGES.find((s) => s.status === app.status) || PIPELINE_STAGES[0];
                const checked = selectedIds.includes(app.id);
                const defaultInvite = {
                  id: app.id,
                  candidateName: app.applicantName,
                  jobTitle: app.jobTitle,
                  area: app.companyName,
                  interviewDate: getNextDayIso(),
                  interviewTime: '10:00',
                  mode: 'Interview',
                  notes: app.screeningAnswer || undefined,
                };
                return (
                  <div
                    key={app.id}
                    className={`flex flex-col justify-between gap-4 rounded-xl border p-4 md:flex-row md:items-center ${
                      checked ? 'border-primary bg-primary/5' : 'border-border bg-secondary/20'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="pt-1">
                        <Checkbox
                          ariaLabel={`Select ${app.applicantName}`}
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(app.id)
                                ? prev.filter((id) => id !== app.id)
                                : [...prev, app.id]
                            )
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display text-sm font-semibold text-foreground">
                            {app.applicantName}
                          </p>
                          <StatusMarker tone={stageMeta.tone}>{stageMeta[lang]}</StatusMarker>
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {app.jobTitle} · {app.applicantSpecialization} · {app.expectedSalary.toLocaleString()} L.E. · UTM:{' '}
                          {app.utmSource}
                        </p>
                        {app.screeningAnswer && (
                          <p className="text-xs text-foreground">
                            <span className="font-semibold">
                              {lang === 'en' ? 'Screening: ' : 'إجابة الفرز: '}
                            </span>
                            {app.screeningAnswer}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {app.resumeId && app.hasStoredFile && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            if (!app.resumeId) return;
                            try {
                              const res = await downloadResumeBinaryFile({
                                resumeId: app.resumeId,
                                fileName: app.resumeFileName,
                              });
                              onPushToast({
                                tone: 'success',
                                title: lang === 'en' ? 'CV Downloaded' : 'تم تنزيل السيرة',
                                message: res.fileName,
                              });
                            } catch (err) {
                              onPushToast({
                                tone: 'warning',
                                title: lang === 'en' ? 'Download Failed' : 'فشل التنزيل',
                                message:
                                  err instanceof Error ? err.message : 'Unable to download CV.',
                              });
                            }
                          }}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Download CV' : 'تنزيل CV'}</span>
                        </Button>
                      )}

                      {app.status !== 'INTERVIEW' && app.status !== 'HIRED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={updatingId === app.id}
                          onClick={() => void handleStageChange(app, 'INTERVIEW')}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {lang === 'en' ? 'Move to Interview' : 'نقل للمقابلة'}
                          </span>
                        </Button>
                      )}

                      {app.status === 'INTERVIEW' && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const fileName = downloadInterviewIcsFile(defaultInvite);
                              onPushToast({
                                tone: 'success',
                                title:
                                  lang === 'en'
                                    ? 'Calendar Invite Downloaded'
                                    : 'تم تنزيل دعوة التقويم',
                                message: fileName,
                              });
                            }}
                          >
                            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>.ics</span>
                          </Button>
                          <a
                            href={buildGoogleCalendarUrl(defaultInvite)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-secondary"
                          >
                            <span>{lang === 'en' ? 'Google Cal' : 'تقويم جوجل'}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </>
                      )}

                      <Select
                        inputSize="sm"
                        aria-label={lang === 'en' ? 'Update hiring stage' : 'تغيير مرحلة التوظيف'}
                        disabled={updatingId === app.id}
                        value={app.status}
                        onChange={(e) =>
                          void handleStageChange(app, e.target.value as ApplicationStatus)
                        }
                      >
                        {PIPELINE_STAGES.map((stage) => (
                          <option key={stage.status} value={stage.status}>
                            {stage[lang]}
                          </option>
                        ))}
                      </Select>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleMessageApplicant(app)}
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Message' : 'مراسلة'}</span>
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function HiringPipelineBoard(props: HiringPipelineBoardProps) {
  return (
    <section id="pipeline-board" className="space-y-4">
      <ProtectedRoute
        lang={props.lang}
        allowedRoles={['EMPLOYER', 'ADMIN']}
        onRequestAuth={props.onJumpToAuth}
      >
        <HiringPipelineInner
          lang={props.lang}
          onPushToast={props.onPushToast}
          onOpenThread={props.onOpenThread}
        />
      </ProtectedRoute>
    </section>
  );
}
