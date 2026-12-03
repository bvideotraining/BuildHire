import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardCheck,
  FileSearch,
  Save,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { SEED_JOBS } from '../../db/seedData';
import { useAuth } from '../../context/AuthContext';
import {
  fetchEmployerApplications,
  fetchEmployerJobs,
  type JobApplicationDoc,
  type JobDoc,
} from '../../lib/jobsFirestore';
import {
  deleteScreeningReport,
  fetchScreeningReports,
  saveScreeningReport,
  screenCandidateViaApi,
  type CvScreeningReportDoc,
  type CvScreeningResult,
  type FitRecommendation,
} from '../../lib/resumesApi';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Input, Label, Select, Textarea } from '../ui/form-controls';

interface CvScreeningPanelProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

const RECOMMENDATION_TONE: Record<
  FitRecommendation,
  'verified' | 'featured' | 'urgent' | 'danger'
> = {
  STRONG_FIT: 'verified',
  GOOD_FIT: 'featured',
  PARTIAL_FIT: 'urgent',
  LOW_FIT: 'danger',
};

const DEFAULT_CANDIDATE_PROFILE = `Name: Nadia Hassan
Role: Construction Project Accountant & Cost Control Specialist (7 years)
Skills: Subcontractor IPC verification, Accounts Payable/Receivable, Excel financial modeling, ERP cost ledgers, retention & VAT reconciliation, letter of credit tracking.
Certifications: CMA Part 1, IFRS Diploma`;

function ScreeningWorkspace({
  lang,
  onPushToast,
}: {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const { user } = useAuth();
  const [employerJobs, setEmployerJobs] = useState<JobDoc[]>([]);
  const [applications, setApplications] = useState<JobApplicationDoc[]>([]);
  const [reports, setReports] = useState<CvScreeningReportDoc[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedJobId, setSelectedJobId] = useState<string>(SEED_JOBS[8]?.id || SEED_JOBS[0].id);
  const [selectedAppId, setSelectedAppId] = useState<string>('custom');
  const [candidateName, setCandidateName] = useState('Nadia Hassan');
  const [candidateProfileText, setCandidateProfileText] = useState(DEFAULT_CANDIDATE_PROFILE);

  const [screeningBusy, setScreeningBusy] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [screenResult, setScreenResult] = useState<CvScreeningResult | null>(null);

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    setLoadingData(true);
    Promise.all([
      fetchEmployerJobs(user.uid),
      fetchEmployerApplications(user.uid),
      fetchScreeningReports(user.uid),
    ])
      .then(([jobs, apps, savedReports]) => {
        if (!active) return;
        setEmployerJobs(jobs);
        setApplications(apps);
        setReports(savedReports);
        if (jobs.length > 0) {
          setSelectedJobId(jobs[0].id);
        }
      })
      .catch(() => {
        // Handled cleanly
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [user?.uid]);

  const selectableJobs = useMemo(() => {
    const liveIds = new Set(employerJobs.map((j) => j.id));
    const catalogFallback = SEED_JOBS.filter((j) => !liveIds.has(j.id)).map((j) => ({
      id: j.id,
      title: j.title,
      companyName: j.companyName,
      requirements: `${j.experienceLevel} level in ${j.siteLocation}, ${j.country}. Required certs: ${j.requiredCerts.join(', ') || 'Role-standard credentials'}.`,
      isLive: false,
    }));

    const liveMapped = employerJobs.map((j) => ({
      id: j.id,
      title: j.title,
      companyName: j.companyName,
      requirements: `${j.experienceLevel} level in ${j.siteLocation}, ${j.country}. ${j.description || ''} Screening: ${j.screeningQuestion || ''}`.trim(),
      isLive: true,
    }));

    return [...liveMapped, ...catalogFallback];
  }, [employerJobs]);

  const activeJob = useMemo(
    () => selectableJobs.find((j) => j.id === selectedJobId) || selectableJobs[0],
    [selectableJobs, selectedJobId]
  );

  const handleApplicationChange = (appId: string) => {
    setSelectedAppId(appId);
    if (appId === 'custom') return;
    const match = applications.find((a) => a.id === appId);
    if (!match) return;
    setCandidateName(match.applicantName);
    setCandidateProfileText(
      [
        `Applicant: ${match.applicantName}`,
        `Specialization: ${match.applicantSpecialization}`,
        `Expected Salary: ${match.expectedSalary.toLocaleString()} L.E.`,
        `Screening Answer: ${match.screeningAnswer || 'N/A'}`,
        `Cover Note: ${match.coverNote || 'N/A'}`,
      ].join('\n')
    );
    setSelectedJobId(match.jobId);
  };

  const handleRunScreening = async () => {
    if (!activeJob) return;
    setScreeningBusy(true);
    setScreenError(null);
    try {
      const { result } = await screenCandidateViaApi({
        jobTitle: activeJob.title,
        jobRequirements: activeJob.requirements,
        candidateName: candidateName.trim() || 'Candidate',
        candidateProfileText,
      });
      setScreenResult(result);
      onPushToast({
        tone: result.matchScore >= 75 ? 'success' : 'info',
        title:
          lang === 'en'
            ? `Screening Match: ${result.matchScore}% (${result.recommendation})`
            : `نسبة التوافق: ${result.matchScore}%`,
        message: candidateName,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Candidate screening failed.';
      setScreenError(msg);
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Screening Error' : 'خطأ في الفحص',
        message: msg,
      });
    } finally {
      setScreeningBusy(false);
    }
  };

  const handleSaveReport = async () => {
    if (!user?.uid || !screenResult || !activeJob) return;
    setSavingReport(true);
    try {
      const saved = await saveScreeningReport(user.uid, {
        jobId: activeJob.id,
        jobTitle: activeJob.title,
        candidateName: candidateName.trim() || 'Candidate',
        matchScore: screenResult.matchScore,
        recommendation: screenResult.recommendation,
        matchedSkillsText: screenResult.matchedSkills.join(', '),
        missingGapsText: screenResult.missingCertsOrSkills.join(', '),
        rationale: screenResult.rationale,
      });
      setReports((prev) => [saved, ...prev]);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Screening Report Saved' : 'تم حفظ تقرير الفرز',
        message: `${saved.candidateName} · ${saved.matchScore}%`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save Failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save report.',
      });
    } finally {
      setSavingReport(false);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      await deleteScreeningReport(reportId);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Report Removed' : 'تم حذف التقرير',
        message: reportId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete Failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Unable to delete report.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <FileSearch className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{lang === 'en' ? 'Employer CV Match Screener' : 'فرز السير الذاتية لأصحاب العمل'}</span>
              </CardTitle>
              <StatusMarker tone="featured">Gemini AI</StatusMarker>
            </div>
            <CardDescription>
              {lang === 'en'
                ? 'Evaluate incoming applicants or pasted CV summaries against job certifications and experience requirements.'
                : 'قيّم المتقدمين أو ملخصات السير الذاتية مقابل متطلبات الشهادات والخبرة لكل وظيفة.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="scr-job">{lang === 'en' ? 'Target Job Posting' : 'الوظيفة المستهدفة'}</Label>
              <Select
                id="scr-job"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
              >
                {selectableJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.isLive ? '[Live] ' : ''}
                    {job.title} — {job.companyName}
                  </option>
                ))}
              </Select>
            </div>

            {applications.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="scr-app">
                  {lang === 'en' ? 'Load Incoming Applicant (Optional)' : 'اختيار متقدم حالي (اختياري)'}
                </Label>
                <Select
                  id="scr-app"
                  value={selectedAppId}
                  onChange={(e) => handleApplicationChange(e.target.value)}
                >
                  <option value="custom">
                    {lang === 'en' ? 'Custom Candidate Summary / CV Text' : 'إدخال نص مرشح مخصص'}
                  </option>
                  {applications.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.applicantName} · {app.jobTitle} ({app.status})
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="scr-cand-name">{lang === 'en' ? 'Candidate Name' : 'اسم المرشح'}</Label>
              <Input
                id="scr-cand-name"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="scr-cand-text">
                {lang === 'en' ? 'Candidate CV Summary & Credentials' : 'ملخص السيرة الذاتية والشهادات'}
              </Label>
              <Textarea
                id="scr-cand-text"
                rows={5}
                value={candidateProfileText}
                onChange={(e) => setCandidateProfileText(e.target.value)}
              />
            </div>

            <Button className="w-full" disabled={screeningBusy} onClick={() => void handleRunScreening()}>
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {screeningBusy
                  ? lang === 'en'
                    ? 'Screening Candidate with Gemini...'
                    : 'جاري تقييم المرشح...'
                  : lang === 'en'
                    ? 'Run AI Candidate Screening'
                    : 'تشغيل فحص التوافق بالذكاء الاصطناعي'}
              </span>
            </Button>

            {screenError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{screenError}</span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{lang === 'en' ? 'Screening Assessment Output' : 'نتيجة تقييم المرشح'}</span>
              </CardTitle>
              {screenResult && (
                <StatusMarker tone={RECOMMENDATION_TONE[screenResult.recommendation]}>
                  {screenResult.recommendation}
                </StatusMarker>
              )}
            </div>
            <CardDescription>
              {lang === 'en'
                ? 'Review objective match score, credential gaps, and save immutable hiring notes to Firestore.'
                : 'راجع نسبة التطابق والفجوات التدريبية واحفظ تقرير الفرز في Firestore.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!screenResult ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/30 p-8 text-center">
                <FileSearch className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-foreground">
                  {lang === 'en' ? 'Ready to screen candidate' : 'جاهز لفرز المرشح'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'Select a role and run AI screening to score skills, licenses, and technical fit.'
                    : 'اختر الوظيفة وشغّل الفحص لعرض نسبة التطابق والتوصية.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 p-4">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{candidateName}</p>
                    <p className="font-mono text-3xl font-bold tabular-nums text-foreground">
                      {screenResult.matchScore}% Match
                    </p>
                  </div>
                  <StatusMarker tone={RECOMMENDATION_TONE[screenResult.recommendation]}>
                    {screenResult.recommendation}
                  </StatusMarker>
                </div>

                <div className="rounded-lg border border-border p-3 text-xs leading-relaxed text-foreground">
                  {screenResult.rationale}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {lang === 'en' ? 'Matched Skills & Certs' : 'المهارات والشهادات المتطابقة'}
                    </p>
                    <p className="mt-1 text-xs text-foreground">
                      {screenResult.matchedSkills.join(' · ') || '—'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      {lang === 'en' ? 'Missing Gaps / Requirements' : 'المتطلبات الناقصة'}
                    </p>
                    <p className="mt-1 text-xs text-foreground">
                      {screenResult.missingCertsOrSkills.join(' · ') || 'None'}
                    </p>
                  </div>
                </div>

                <Button
                  size="sm"
                  disabled={savingReport}
                  onClick={() => void handleSaveReport()}
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {savingReport
                      ? lang === 'en'
                        ? 'Saving Report...'
                        : 'جاري الحفظ...'
                      : lang === 'en'
                        ? 'Save Screening Report to Firestore'
                        : 'حفظ تقرير الفرز'}
                  </span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{lang === 'en' ? 'Saved CV Screening Reports' : 'تقارير الفرز المحفوظة'}</CardTitle>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {loadingData
                ? lang === 'en'
                  ? 'Loading...'
                  : 'جاري التحميل...'
                : `${reports.length} ${lang === 'en' ? 'reports' : 'تقارير'}`}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {lang === 'en'
                ? 'No screening reports saved yet.'
                : 'لا توجد تقارير فرز محفوظة بعد.'}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {reports.map((report) => (
                <div
                  key={report.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-secondary/30 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-sm font-semibold text-foreground">
                        {report.candidateName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {report.jobTitle} · {report.matchScore}%
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusMarker tone={RECOMMENDATION_TONE[report.recommendation]}>
                        {report.recommendation}
                      </StatusMarker>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={lang === 'en' ? 'Delete report' : 'حذف التقرير'}
                        onClick={() => void handleDeleteReport(report.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{report.rationale}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function CvScreeningPanel({ lang, onPushToast, onJumpToAuth }: CvScreeningPanelProps) {
  return (
    <section id="cv-screening" className="space-y-4">
      <ProtectedRoute
        lang={lang}
        allowedRoles={['EMPLOYER', 'ADMIN']}
        onRequestAuth={onJumpToAuth}
      >
        <ScreeningWorkspace lang={lang} onPushToast={onPushToast} />
      </ProtectedRoute>
    </section>
  );
}
