import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Cpu,
  FileSpreadsheet,
  Play,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { type SeedTestTrack } from '../../db/seedData';
import {
  SEED_ASSESSMENT_QUESTIONS,
  type AssessmentTrackId,
} from '../../db/seedAssessmentQuestions';
import { useAuth } from '../../context/AuthContext';
import {
  buildDefaultTrackConfigs,
  buildRandomizedTestSession,
  fetchMyAttempts,
  fetchMyCertificates,
  fetchQuestionBank,
  fetchTestTrackConfigs,
  revokeCertificate,
  submitAssessmentAttempt,
  verifyCertificateById,
  type AssessmentAttemptDoc,
  type AssessmentCertificateDoc,
  type AssessmentQuestionDoc,
  type RandomizedSessionQuestion,
  type TestTrackConfigDoc,
} from '../../lib/assessmentsFirestore';
import {
  DEFAULT_ASSESSMENT_MINUTES,
  resolveEffectiveSessionConfig,
} from '../../lib/scoringEngine';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, StatusMarker } from '../ui/card';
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
import { Input, Label } from '../ui/form-controls';
import { AdminQuestionBank } from './AdminQuestionBank';
import { CertificatePreviewCard } from './CertificatePreviewCard';

interface AssessmentCenterProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

type AssessmentTab = 'catalog' | 'certificates' | 'admin';

const DEFAULT_DURATION_SECONDS = DEFAULT_ASSESSMENT_MINUTES * 60;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTrackIcon(track: AssessmentTrackId) {
  switch (track) {
    case 'ENGLISH_CEFR':
      return <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'MICROSOFT_EXCEL':
      return <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'COGNITIVE_APTITUDE':
      return <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />;
    default:
      return <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />;
  }
}

export function AssessmentCenter({
  lang,
  onPushToast,
  onJumpToAuth,
}: AssessmentCenterProps) {
  const { user, userDoc, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<AssessmentTab>('catalog');

  const [trackConfigs, setTrackConfigs] = useState<TestTrackConfigDoc[]>(() =>
    buildDefaultTrackConfigs()
  );
  const [questionBank, setQuestionBank] = useState<AssessmentQuestionDoc[]>(() =>
    SEED_ASSESSMENT_QUESTIONS.map((q) => ({ ...q, source: 'catalog' as const }))
  );
  const [attempts, setAttempts] = useState<AssessmentAttemptDoc[]>([]);
  const [certificates, setCertificates] = useState<AssessmentCertificateDoc[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Active timed session state
  const [pendingAuthTrack, setPendingAuthTrack] = useState<SeedTestTrack | null>(null);
  const [activeTrack, setActiveTrack] = useState<SeedTestTrack | null>(null);
  const [activeDurationSeconds, setActiveDurationSeconds] = useState(DEFAULT_DURATION_SECONDS);
  const [sessionQuestions, setSessionQuestions] = useState<RandomizedSessionQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersByQuestionId, setAnswersByQuestionId] = useState<
    Record<string, 0 | 1 | 2 | 3 | undefined>
  >({});
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_DURATION_SECONDS);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  // Completed session review state
  const [lastResult, setLastResult] = useState<{
    attempt: AssessmentAttemptDoc;
    certificate: AssessmentCertificateDoc | null;
    sessionQuestions: RandomizedSessionQuestion[];
    answersByQuestionId: Record<string, 0 | 1 | 2 | 3 | undefined>;
  } | null>(null);

  // Public certificate verification lookup
  const [lookupId, setLookupId] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupSearched, setLookupSearched] = useState(false);
  const [verifiedCert, setVerifiedCert] = useState<AssessmentCertificateDoc | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadAssessmentData = useCallback(async () => {
    setLoadingData(true);
    try {
      const configuredTracks = await fetchTestTrackConfigs();
      setTrackConfigs(configuredTracks);

      if (!user || !user.emailVerified) {
        setQuestionBank(
          SEED_ASSESSMENT_QUESTIONS.map((q) => ({ ...q, source: 'catalog' as const }))
        );
        setAttempts([]);
        setCertificates([]);
        return;
      }

      const [bank, myAttempts, myCerts] = await Promise.all([
        fetchQuestionBank(),
        fetchMyAttempts(user.uid),
        fetchMyCertificates(user.uid),
      ]);
      setQuestionBank(bank);
      setAttempts(myAttempts);
      setCertificates(myCerts);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not refresh assessments' : 'تعذر تحديث التقييمات',
        message: err instanceof Error ? err.message : 'Check Firestore connection.',
      });
    } finally {
      setLoadingData(false);
    }
  }, [user, lang, onPushToast]);

  useEffect(() => {
    void loadAssessmentData();
  }, [loadAssessmentData]);

  const reloadQuestionBankOnly = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    const bank = await fetchQuestionBank();
    setQuestionBank(bank);
  }, [user]);

  const reloadTracksOnly = useCallback(async () => {
    const configuredTracks = await fetchTestTrackConfigs();
    setTrackConfigs(configuredTracks);
  }, []);

  const handleFinishSession = useCallback(
    async (reason: 'manual' | 'timeout') => {
      if (!activeTrack || !user || !user.emailVerified || submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);

      const snapshotQuestions = [...sessionQuestions];
      const snapshotAnswers = { ...answersByQuestionId };
      const spent = Math.max(0, activeDurationSeconds - secondsLeft);

      try {
        const result = await submitAssessmentAttempt({
          userUid: user.uid,
          userName:
            userDoc?.displayName ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'BuildHire Candidate',
          track: activeTrack.track,
          trackTitle: lang === 'ar' ? activeTrack.titleAr : activeTrack.titleEn,
          sessionQuestions: snapshotQuestions,
          answersByQuestionId: snapshotAnswers,
          durationSeconds: activeDurationSeconds,
          timeSpentSeconds: spent,
        });

        setLastResult({
          attempt: result.attempt,
          certificate: result.certificate,
          sessionQuestions: snapshotQuestions,
          answersByQuestionId: snapshotAnswers,
        });
        setActiveTrack(null);
        setSessionQuestions([]);
        setAnswersByQuestionId({});
        setAttempts((prev) => [result.attempt, ...prev]);
        if (result.certificate) {
          setCertificates((prev) => [result.certificate!, ...prev]);
        }

        onPushToast({
          tone: result.attempt.passed ? 'success' : 'info',
          title:
            reason === 'timeout'
              ? lang === 'en'
                ? 'Time expired — test auto-submitted'
                : 'انتهى الوقت — تم تسليم الاختبار تلقائياً'
              : result.attempt.passed
                ? lang === 'en'
                  ? 'Assessment passed & certificate issued'
                  : 'تم اجتياز الاختبار وإصدار الشهادة'
                : lang === 'en'
                  ? 'Assessment scored'
                  : 'تم تصحيح الاختبار',
          message: `${result.attempt.scorePercent}% (${result.attempt.correctCount}/${result.attempt.totalQuestions})`,
        });
      } catch (err) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Submission failed' : 'تعذر حفظ النتيجة',
          message: err instanceof Error ? err.message : 'Unable to save assessment attempt.',
        });
      } finally {
        setSubmitting(false);
        submittingRef.current = false;
      }
    },
    [
      activeTrack,
      activeDurationSeconds,
      user,
      userDoc,
      sessionQuestions,
      answersByQuestionId,
      secondsLeft,
      lang,
      onPushToast,
    ]
  );

  // 1-second live countdown timer during active session
  useEffect(() => {
    if (!activeTrack || sessionQuestions.length === 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void handleFinishSession('timeout');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeTrack, sessionQuestions.length, handleFinishSession]);

  const startTestSession = (trackMeta: SeedTestTrack) => {
    if (!user || !user.emailVerified) {
      setPendingAuthTrack(trackMeta);
      setLastResult(null);
      setActiveTrack(null);
      return;
    }

    const pool = questionBank.filter((q) => q.track === trackMeta.track && q.isActive);
    const resolvedConfig = resolveEffectiveSessionConfig({
      configuredQuestions: trackMeta.questionCount,
      configuredMinutes: trackMeta.durationMinutes,
      activeBankCount: pool.length,
    });
    const randomized = buildRandomizedTestSession(pool, resolvedConfig.questionLimit);

    if (randomized.length === 0) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'No active questions' : 'لا توجد أسئلة نشطة',
        message:
          lang === 'en'
            ? 'Ask an administrator to activate questions for this track.'
            : 'يرجى تفعيل أسئلة لهذا المسار من لوحة المدير.',
      });
      return;
    }

    setPendingAuthTrack(null);
    setLastResult(null);
    setActiveTrack(trackMeta);
    setActiveDurationSeconds(resolvedConfig.durationSeconds);
    setSessionQuestions(randomized);
    setCurrentIdx(0);
    setAnswersByQuestionId({});
    setSecondsLeft(resolvedConfig.durationSeconds);
    submittingRef.current = false;

    const el = document.getElementById('active-session');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleVerifyLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupId.trim();
    if (!cleaned) return;
    setLookupBusy(true);
    setLookupSearched(true);
    try {
      const found = await verifyCertificateById(cleaned);
      setVerifiedCert(found);
      if (!found) {
        onPushToast({
          tone: 'info',
          title: lang === 'en' ? 'Certificate not found' : 'لم يتم العثور على الشهادة',
          message: cleaned,
        });
      }
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Lookup failed' : 'فشل التحقق',
        message: err instanceof Error ? err.message : 'Unable to verify certificate ID.',
      });
    } finally {
      setLookupBusy(false);
    }
  };

  const handleRevokeCertificate = async (certificateId: string) => {
    setRevokingId(certificateId);
    try {
      await revokeCertificate(certificateId);
      setCertificates((prev) =>
        prev.map((c) => (c.id === certificateId ? { ...c, status: 'REVOKED' } : c))
      );
      if (verifiedCert?.id === certificateId) {
        setVerifiedCert({ ...verifiedCert, status: 'REVOKED' });
      }
      if (lastResult?.certificate?.id === certificateId) {
        setLastResult({
          ...lastResult,
          certificate: { ...lastResult.certificate, status: 'REVOKED' },
        });
      }
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Certificate revoked' : 'تم إلغاء الشهادة',
        message: certificateId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Revoke failed' : 'فشل الإلغاء',
        message: err instanceof Error ? err.message : 'Admin permission required.',
      });
    } finally {
      setRevokingId(null);
    }
  };

  const bankStatsByTrack = useMemo(() => {
    const map: Record<string, { active: number; total: number }> = {};
    for (const q of questionBank) {
      if (!map[q.track]) map[q.track] = { active: 0, total: 0 };
      map[q.track].total += 1;
      if (q.isActive) map[q.track].active += 1;
    }
    return map;
  }, [questionBank]);

  const answeredCount = useMemo(
    () =>
      sessionQuestions.filter((item) => answersByQuestionId[item.question.id] !== undefined)
        .length,
    [sessionQuestions, answersByQuestionId]
  );

  const currentQuestionItem = sessionQuestions[currentIdx];

  return (
    <div className="space-y-8">
      {/* Sub-navigation tabs inside AssessmentCenter */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Assessment workspace sections' : 'أقسام مركز التقييم'}
          className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
        >
          {(
            [
              {
                id: 'catalog' as const,
                en: 'Test Catalog & Timed Session',
                ar: 'دليل الاختبارات والجلسة المؤقتة',
                icon: <Play className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'certificates' as const,
                en: `Certificates & Verification (${certificates.length})`,
                ar: `الشهادات والتحقق (${certificates.length})`,
                icon: <Award className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: 'admin' as const,
                en: 'Admin Setup & Question Bank',
                ar: 'إعداد الاختبار وبنك الأسئلة',
                icon: <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />,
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

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">
            {attempts.length} {lang === 'en' ? 'attempts' : 'محاولات'}
          </span>
          <span>·</span>
          <span className="font-mono tabular-nums">
            {certificates.filter((c) => c.status === 'VALID').length}{' '}
            {lang === 'en' ? 'valid certificates' : 'شهادات سارية'}
          </span>
        </div>
      </div>

      {/* TAB 1: TEST CATALOG + ACTIVE SESSION + SCORE REVIEW */}
      {activeTab === 'catalog' && (
        <div className="space-y-8">
          {/* Pending auth gate if guest clicked Start Test */}
          {pendingAuthTrack && (!user || !user.emailVerified) && (
            <section id="active-session" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-foreground">
                  {lang === 'en'
                    ? `Sign in to start: ${pendingAuthTrack.titleEn}`
                    : `سجل الدخول لبدء: ${pendingAuthTrack.titleAr}`}
                </h2>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPendingAuthTrack(null)}
                >
                  {lang === 'en' ? 'Dismiss' : 'إغلاق'}
                </Button>
              </div>
              <ProtectedRoute
                lang={lang}
                allowedRoles={['JOB_SEEKER', 'EMPLOYER', 'ADMIN']}
                onRequestAuth={onJumpToAuth}
                onVerificationComplete={() => startTestSession(pendingAuthTrack)}
              >
                <div />
              </ProtectedRoute>
            </section>
          )}

          {/* Active Timed Session Player */}
          {activeTrack && currentQuestionItem && (
            <section id="active-session" className="space-y-4">
              <Card className="border-primary/40">
                <CardHeader className="border-b border-border bg-slate-50/80 dark:bg-slate-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                        {getTrackIcon(activeTrack.track)}
                        <span>
                          {lang === 'en' ? 'TIMED RANDOMIZED SESSION' : 'جلسة اختبار عشوائية مؤقتة'}
                        </span>
                      </div>
                      <CardTitle className="text-lg">
                        {lang === 'ar' ? activeTrack.titleAr : activeTrack.titleEn}
                      </CardTitle>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                          secondsLeft <= 60
                            ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'border-border bg-card text-foreground'
                        }`}
                      >
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        <span>{formatClock(secondsLeft)}</span>
                      </div>
                      <Button
                        size="sm"
                        disabled={submitting}
                        onClick={() => void handleFinishSession('manual')}
                      >
                        {submitting
                          ? lang === 'en'
                            ? 'Grading...'
                            : 'جارٍ التصحيح...'
                          : lang === 'en'
                            ? 'Submit & Score Test'
                            : 'تسليم وتصحيح الاختبار'}
                      </Button>
                    </div>
                  </div>

                  {/* Progress indicators */}
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono tabular-nums">
                        {lang === 'en'
                          ? `Question ${currentIdx + 1} of ${sessionQuestions.length}`
                          : `السؤال ${currentIdx + 1} من ${sessionQuestions.length}`}
                      </span>
                      <span className="font-mono tabular-nums">
                        {answeredCount}/{sessionQuestions.length}{' '}
                        {lang === 'en' ? 'answered' : 'تمت الإجابة'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sessionQuestions.map((sq, idx) => {
                        const isAnswered = answersByQuestionId[sq.question.id] !== undefined;
                        const isCurrent = idx === currentIdx;
                        return (
                          <button
                            key={sq.question.id}
                            type="button"
                            onClick={() => setCurrentIdx(idx)}
                            className={`h-8 w-8 rounded-md border font-mono text-xs font-semibold tabular-nums transition-colors ${
                              isCurrent
                                ? 'border-primary bg-primary text-primary-foreground'
                                : isAnswered
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 pt-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusMarker tone="featured">
                      {currentQuestionItem.question.difficulty}
                    </StatusMarker>
                    <span className="text-xs text-muted-foreground">
                      {lang === 'en'
                        ? 'Options are randomized for this attempt'
                        : 'ترتيب الخيارات عشوائي لهذه المحاولة'}
                    </span>
                  </div>

                  <p className="font-display text-base font-semibold leading-relaxed text-foreground sm:text-lg">
                    {lang === 'ar'
                      ? currentQuestionItem.question.promptAr
                      : currentQuestionItem.question.promptEn}
                  </p>

                  <div className="grid gap-3">
                    {currentQuestionItem.shuffledOptions.map((opt, displayIdx) => {
                      const selected =
                        answersByQuestionId[currentQuestionItem.question.id] === opt.originalIndex;
                      const letter = String.fromCharCode(65 + displayIdx);
                      return (
                        <button
                          key={`${currentQuestionItem.question.id}-${opt.originalIndex}`}
                          type="button"
                          onClick={() =>
                            setAnswersByQuestionId((prev) => ({
                              ...prev,
                              [currentQuestionItem.question.id]: opt.originalIndex,
                            }))
                          }
                          className={`flex items-start gap-3 rounded-lg border p-3.5 text-start text-sm transition-colors ${
                            selected
                              ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary'
                              : 'border-border bg-card text-foreground hover:bg-secondary/60'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border font-mono text-xs font-bold ${
                              selected
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border bg-secondary text-muted-foreground'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="leading-relaxed">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>

                <CardFooter className="justify-between">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Previous' : 'السابق'}</span>
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setActiveTrack(null);
                        setSessionQuestions([]);
                        setAnswersByQuestionId({});
                      }}
                    >
                      {lang === 'en' ? 'Cancel Session' : 'إلغاء الجلسة'}
                    </Button>
                    {currentIdx < sessionQuestions.length - 1 ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          setCurrentIdx((i) => Math.min(sessionQuestions.length - 1, i + 1))
                        }
                      >
                        <span>{lang === 'en' ? 'Next Question' : 'السؤال التالي'}</span>
                        <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={submitting}
                        onClick={() => void handleFinishSession('manual')}
                      >
                        <span>{lang === 'en' ? 'Finish & Grade' : 'إنهاء وتصحيح'}</span>
                      </Button>
                    )}
                  </div>
                </CardFooter>
              </Card>
            </section>
          )}

          {/* Automated Score Report & Certificate Preview */}
          {lastResult && !activeTrack && (
            <section id="active-session" className="space-y-6">
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 border-b border-border">
                  <div>
                    <CardTitle className="text-lg">
                      {lang === 'en' ? 'Automated Assessment Result' : 'نتيجة التقييم التلقائي'}
                    </CardTitle>
                    <CardDescription>{lastResult.attempt.trackTitle}</CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {lastResult.attempt.cefrLevel !== 'N/A' && (
                      <StatusMarker tone="featured">
                        CEFR {lastResult.attempt.cefrLevel}
                      </StatusMarker>
                    )}
                    <StatusMarker tone={lastResult.attempt.passed ? 'verified' : 'urgent'}>
                      {lastResult.attempt.passed
                        ? lang === 'en'
                          ? 'PASSED (>= 70%)'
                          : 'ناجح (>= 70%)'
                        : lang === 'en'
                          ? 'NEEDS RETAKE (< 70%)'
                          : 'يتطلب إعادة (< 70%)'}
                    </StatusMarker>
                  </div>
                </CardHeader>

                <CardContent className="space-y-6 pt-5">
                  <div className="grid gap-4 sm:grid-cols-4">
                    <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                      <p className="text-xs text-muted-foreground">
                        {lang === 'en' ? 'Final Score' : 'الدرجة النهائية'}
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                        {lastResult.attempt.scorePercent}%
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                      <p className="text-xs text-muted-foreground">
                        {lang === 'en' ? 'Correct Answers' : 'الإجابات الصحيحة'}
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                        {lastResult.attempt.correctCount}/{lastResult.attempt.totalQuestions}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                      <p className="text-xs text-muted-foreground">
                        {lang === 'en' ? 'Time Spent' : 'الوقت المستغرق'}
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                        {formatClock(lastResult.attempt.timeSpentSeconds)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                      <p className="text-xs text-muted-foreground">
                        {lang === 'en' ? 'Credential Status' : 'حالة الشهادة'}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-foreground">
                        {lastResult.certificate
                          ? lastResult.certificate.verificationCode
                          : lang === 'en'
                            ? 'Score 70%+ to earn'
                            : 'تتطلب 70% فأعلى'}
                      </p>
                    </div>
                  </div>

                  {lastResult.certificate && (
                    <CertificatePreviewCard
                      lang={lang}
                      certificate={lastResult.certificate}
                      isAdmin={isAdmin}
                      revoking={revokingId === lastResult.certificate.id}
                      onRevoke={(id) => void handleRevokeCertificate(id)}
                    />
                  )}

                  <div className="space-y-3">
                    <h4 className="font-display text-sm font-semibold text-foreground">
                      {lang === 'en' ? 'Question-by-Question Review' : 'مراجعة الإجابات التفصيلية'}
                    </h4>
                    {lastResult.sessionQuestions.map((sq, idx) => {
                      const chosen = lastResult.answersByQuestionId[sq.question.id];
                      const isCorrect = chosen === sq.question.correctIndex;
                      const options = [
                        sq.question.optionA,
                        sq.question.optionB,
                        sq.question.optionC,
                        sq.question.optionD,
                      ];
                      return (
                        <div
                          key={sq.question.id}
                          className="rounded-lg border border-border bg-card p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-semibold text-foreground">
                              <span className="me-1.5 font-mono text-xs text-muted-foreground">
                                #{idx + 1}
                              </span>
                              {lang === 'ar' ? sq.question.promptAr : sq.question.promptEn}
                            </p>
                            {isCorrect ? (
                              <CheckCircle2
                                className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <XCircle
                                className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <div className="mt-2 space-y-1 text-xs">
                            <p className="text-muted-foreground">
                              {lang === 'en' ? 'Your answer:' : 'إجابتك:'}{' '}
                              <span className="font-medium text-foreground">
                                {chosen !== undefined
                                  ? options[chosen]
                                  : lang === 'en'
                                    ? 'Unanswered'
                                    : 'لم تتم الإجابة'}
                              </span>
                            </p>
                            {!isCorrect && (
                              <p className="text-emerald-700 dark:text-emerald-400">
                                {lang === 'en' ? 'Correct answer:' : 'الإجابة الصحيحة:'}{' '}
                                <span className="font-semibold">
                                  {options[sq.question.correctIndex]}
                                </span>
                              </p>
                            )}
                            {sq.question.explanation && (
                              <p className="pt-1 text-muted-foreground">
                                {sq.question.explanation}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>

                <CardFooter className="gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      const trackMeta = trackConfigs.find(
                        (t) => t.track === lastResult.attempt.track
                      );
                      if (trackMeta) startTestSession(trackMeta);
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Retake Randomized Session' : 'إعادة اختبار عشوائي جديد'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setLastResult(null)}
                  >
                    {lang === 'en' ? 'Close Review' : 'إغلاق المراجعة'}
                  </Button>
                </CardFooter>
              </Card>
            </section>
          )}

          {/* 6 Assessment Tracks Catalog */}
          <section id="assessments-catalog" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-foreground">
                  {lang === 'en'
                    ? 'CEFR English & Technical Assessment Catalog'
                    : 'دليل اختبارات اللغة الإنجليزية والمهارات الفنية'}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {lang === 'en'
                    ? 'Randomized timed exams with admin-configured question counts & time limits, shuffled options, and a 70% passing threshold for verified credentials.'
                    : 'اختبارات عشوائية مؤقتة بعدد أسئلة ومدة يحددها المدير مع ترتيب خيارات متغير، واجتياز 70% لإصدار شهادة موثقة.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {lang === 'en'
                    ? '6 Tracks · Instant Grading · Verifiable Certificates'
                    : '6 مسارات · تصحيح فوري · شهادات قابلة للتحقق'}
                </p>
                {isAdmin && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveTab('admin');
                      setTimeout(() => {
                        const el = document.getElementById('admin-assessment-setup');
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 60);
                    }}
                  >
                    <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {lang === 'en'
                        ? 'Configure Questions & Time'
                        : 'إعداد الأسئلة والوقت'}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            {loadingData ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <Card key={n}>
                    <CardHeader>
                      <Skeleton className="h-5 w-44" />
                      <Skeleton className="h-4 w-full" />
                    </CardHeader>
                    <CardContent>
                      <Skeleton className="h-16 w-full" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {trackConfigs.map((track) => {
                  const counts = bankStatsByTrack[track.track] ?? { active: 0, total: 0 };
                  const sessionCfg = resolveEffectiveSessionConfig({
                    configuredQuestions: track.questionCount,
                    configuredMinutes: track.durationMinutes,
                    activeBankCount: counts.active,
                  });
                  const bestAttempt = attempts
                    .filter((a) => a.track === track.track)
                    .sort((a, b) => b.scorePercent - a.scorePercent)[0];

                  return (
                    <Card key={track.id} className="flex flex-col justify-between">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {getTrackIcon(track.track)}
                            <span className="text-xs font-medium text-muted-foreground">
                              {track.track === 'ENGLISH_CEFR'
                                ? 'CEFR A1–C2'
                                : lang === 'en'
                                  ? 'Technical Track'
                                  : 'مسار فني'}
                            </span>
                          </div>
                          {bestAttempt && (
                            <StatusMarker tone={bestAttempt.passed ? 'verified' : 'neutral'}>
                              {lang === 'en' ? 'Best:' : 'أفضل:'}{' '}
                              <span className="font-mono tabular-nums">
                                {bestAttempt.scorePercent}%
                              </span>
                              {bestAttempt.cefrLevel !== 'N/A' && ` (${bestAttempt.cefrLevel})`}
                            </StatusMarker>
                          )}
                        </div>

                        <CardTitle className="pt-1">
                          {lang === 'ar' ? track.titleAr : track.titleEn}
                        </CardTitle>
                        <CardDescription className="text-xs leading-relaxed">
                          {track.sampleQuestion}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="space-y-2 text-xs text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                          <span>
                            {counts.active}{' '}
                            {lang === 'en' ? 'active bank questions' : 'سؤالاً نشطاً بالبنك'}
                          </span>
                          <span>·</span>
                          <span>
                            {sessionCfg.drawnQuestions} {lang === 'en' ? 'Q' : 'س'} /{' '}
                            {sessionCfg.durationMinutes}m{' '}
                            {lang === 'en' ? 'live session' : 'جلسة مؤقتة'}
                          </span>
                        </div>
                      </CardContent>

                      <CardFooter>
                        <Button
                          size="sm"
                          className="w-full"
                          disabled={counts.active === 0}
                          onClick={() => startTestSession(track)}
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {lang === 'en'
                              ? 'Start Timed Randomized Test'
                              : 'بدء الاختبار العشوائي المؤقت'}
                          </span>
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CERTIFICATES, ATTEMPTS HISTORY & PUBLIC VERIFICATION */}
      {activeTab === 'certificates' && (
        <section id="certificates" className="space-y-8">
          {/* Public Certificate Verification Lookup */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Employer & Public Certificate Verification'
                    : 'التحقق العام من صحة الشهادات'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Verify any BuildHire Certificate ID directly against Firestore (works for employers, guests, and recruiters).'
                  : 'تحقق من أي رقم شهادة BuildHire مباشرة عبر Firestore (متاح لأصحاب العمل والزوار).'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleVerifyLookup} className="flex flex-wrap items-end gap-3">
                <div className="min-w-[240px] flex-1 space-y-1.5">
                  <Label htmlFor="cert-lookup-id">
                    {lang === 'en' ? 'Certificate ID' : 'معرّف الشهادة'}
                  </Label>
                  <Input
                    id="cert-lookup-id"
                    value={lookupId}
                    onChange={(e) => setLookupId(e.target.value)}
                    placeholder="cert_..."
                    className="font-mono"
                  />
                </div>
                <Button type="submit" disabled={lookupBusy || !lookupId.trim()}>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {lookupBusy
                      ? lang === 'en'
                        ? 'Verifying...'
                        : 'جارٍ التحقق...'
                      : lang === 'en'
                        ? 'Verify Credential'
                        : 'تحقق من الشهادة'}
                  </span>
                </Button>
              </form>

              {lookupSearched && verifiedCert && (
                <CertificatePreviewCard
                  lang={lang}
                  certificate={verifiedCert}
                  isAdmin={isAdmin}
                  revoking={revokingId === verifiedCert.id}
                  onRevoke={(id) => void handleRevokeCertificate(id)}
                />
              )}

              {lookupSearched && !verifiedCert && !lookupBusy && (
                <EmptyState
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title={lang === 'en' ? 'No certificate matched that ID' : 'لا توجد شهادة بهذا المعرّف'}
                  description={
                    lang === 'en'
                      ? 'Double-check the exact Certificate ID (starts with cert_).'
                      : 'تأكد من إدخال معرّف الشهادة الصحيح (يبدأ بـ cert_).'
                  }
                />
              )}
            </CardContent>
          </Card>

          {/* Signed-in user certificates & attempts */}
          <ProtectedRoute
            lang={lang}
            allowedRoles={['JOB_SEEKER', 'EMPLOYER', 'ADMIN']}
            onRequestAuth={onJumpToAuth}
          >
            <div className="space-y-8">
              <div className="space-y-4">
                <h3 className="font-display text-lg font-bold text-foreground">
                  {lang === 'en' ? 'My Earned Certificates' : 'شهاداتي المعتمدة'}
                </h3>
                {certificates.length === 0 ? (
                  <EmptyState
                    icon={<Award className="h-5 w-5" />}
                    title={lang === 'en' ? 'No certificates earned yet' : 'لم تحصل على شهادات بعد'}
                    description={
                      lang === 'en'
                        ? 'Score 70% or higher on any timed assessment track to automatically mint a verifiable certificate.'
                        : 'احصل على 70% فأعلى في أي مسار اختبار لإصدار شهادة موثقة تلقائياً.'
                    }
                    action={
                      <Button size="sm" onClick={() => setActiveTab('catalog')}>
                        {lang === 'en' ? 'Browse Assessment Tracks' : 'استعرض مسارات الاختبار'}
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {certificates.map((cert) => (
                      <CertificatePreviewCard
                        key={cert.id}
                        lang={lang}
                        certificate={cert}
                        isAdmin={isAdmin}
                        revoking={revokingId === cert.id}
                        onRevoke={(id) => void handleRevokeCertificate(id)}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <h3 className="font-display text-lg font-bold text-foreground">
                  {lang === 'en' ? 'Assessment Attempt History' : 'سجل محاولات الاختبار'}
                </h3>
                {attempts.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardCheck className="h-5 w-5" />}
                    title={lang === 'en' ? 'No attempts recorded' : 'لا توجد محاولات مسجلة'}
                    description={
                      lang === 'en'
                        ? 'Completed timed test sessions appear here with score breakdowns.'
                        : 'تظهر جلسات الاختبار المكتملة هنا مع تفاصيل الدرجات.'
                    }
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{lang === 'en' ? 'Track' : 'المسار'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Score' : 'النتيجة'}</TableHead>
                        <TableHead>{lang === 'en' ? 'CEFR' : 'المستوى'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Time' : 'المدة'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Status' : 'الحالة'}</TableHead>
                        <TableHead>{lang === 'en' ? 'Certificate ID' : 'معرّف الشهادة'}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {attempts.map((att) => (
                        <TableRow key={att.id}>
                          <TableCell className="font-medium">{att.trackTitle}</TableCell>
                          <TableCell className="font-mono tabular-nums">
                            {att.scorePercent}% ({att.correctCount}/{att.totalQuestions})
                          </TableCell>
                          <TableCell>
                            {att.cefrLevel !== 'N/A' ? (
                              <StatusMarker tone="featured">{att.cefrLevel}</StatusMarker>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                            {formatClock(att.timeSpentSeconds)}
                          </TableCell>
                          <TableCell>
                            <StatusMarker tone={att.passed ? 'verified' : 'neutral'}>
                              {att.passed
                                ? lang === 'en'
                                  ? 'Passed'
                                  : 'ناجح'
                                : lang === 'en'
                                  ? 'Not Passed'
                                  : 'لم يجتز'}
                            </StatusMarker>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {att.certificateId ? (
                              <button
                                type="button"
                                className="underline hover:text-foreground"
                                onClick={() => {
                                  setLookupId(att.certificateId);
                                  void verifyCertificateById(att.certificateId).then((cert) => {
                                    setLookupSearched(true);
                                    setVerifiedCert(cert);
                                  });
                                }}
                              >
                                {att.certificateId}
                              </button>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </div>
          </ProtectedRoute>
        </section>
      )}

      {/* TAB 3: ADMIN QUESTION BANK & ASSESSMENT SETUP */}
      {activeTab === 'admin' && (
        <section id="admin-question-bank">
          <AdminQuestionBank
            lang={lang}
            tracks={trackConfigs}
            questions={questionBank}
            onReloadQuestions={reloadQuestionBankOnly}
            onReloadTracks={reloadTracksOnly}
            onPushToast={onPushToast}
            onJumpToAuth={onJumpToAuth}
          />
        </section>
      )}
    </div>
  );
}
