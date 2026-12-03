import { useEffect, useMemo, useState } from 'react';
import {
  Kanban,
  MessageSquare,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import {
  fetchEmployerApplications,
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
import { Select } from '../ui/form-controls';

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

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    setLoading(true);
    fetchEmployerApplications(user.uid)
      .then((list) => {
        if (active) setApplications(list);
      })
      .catch(() => {
        // Handled cleanly
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.uid]);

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
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {applications.length} {lang === 'en' ? 'applicants' : 'متقدم'}
          </span>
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
                ? 'Publish a job in Phase 05 and submit a candidate application (or invite talent above) to manage applicants through Shortlisted, Interview, and Hired.'
                : 'انشر وظيفة في المرحلة الخامسة وقدّم طلباً أو ادعُ مرشحاً لإدارة مراحل الفرز والمقابلة والتعيين.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredApps.map((app) => {
              const stageMeta =
                PIPELINE_STAGES.find((s) => s.status === app.status) || PIPELINE_STAGES[0];
              return (
                <div
                  key={app.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-secondary/20 p-4 md:flex-row md:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-semibold text-foreground">
                        {app.applicantName}
                      </p>
                      <StatusMarker tone={stageMeta.tone}>{stageMeta[lang]}</StatusMarker>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {app.jobTitle} · {app.applicantSpecialization} · ${app.expectedSalary} · UTM:{' '}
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

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            })}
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
