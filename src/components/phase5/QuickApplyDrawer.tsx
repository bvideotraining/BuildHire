import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  FileText,
  MapPin,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { getEgyptCityLabel } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getDropdownOptionLabel } from '../../lib/dropdownCatalog';
import { db, getSeekerProfile, type SeekerProfileDoc } from '../../lib/firebase';
import {
  submitJobApplication,
  type JobApplicationDoc,
  type JobDoc,
} from '../../lib/jobsFirestore';
import { deriveQuickApplyDefaults } from '../../lib/quickApplyDefaults';
import { formatPackageDisclosureLabel } from '../../lib/jobShareMedia';
import { resolveLocalizedJob } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import { fetchMyResumes, type ResumeVersionDoc } from '../../lib/resumesApi';
import { extractUrlUtmSource } from '../../lib/socialShare';
import { Button } from '../ui/button';
import { StatusMarker } from '../ui/card';
import { Input, Label, Select, Textarea } from '../ui/form-controls';
import type { ToastItem } from '../ui/feedback-data';

interface QuickApplyDrawerProps {
  lang: Lang;
  job: JobDoc | null;
  alreadyApplied: boolean;
  onClose: () => void;
  onApplicationSubmitted: (app: JobApplicationDoc) => void;
  onJumpToAuth?: (mode?: 'login' | 'register') => void;
  onOpenCareerHub?: () => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function QuickApplyDrawer({
  lang,
  job,
  alreadyApplied,
  onClose,
  onApplicationSubmitted,
  onJumpToAuth,
  onOpenCareerHub,
  onPushToast,
}: QuickApplyDrawerProps) {
  const { user, userDoc } = useAuth();
  const { dropdowns } = useSiteConfig();

  const [loadingDefaults, setLoadingDefaults] = useState(false);
  const [savedResumes, setSavedResumes] = useState<ResumeVersionDoc[]>([]);
  const [seekerProfile, setSeekerProfile] = useState<SeekerProfileDoc | null>(null);
  const [accountPhone, setAccountPhone] = useState('');
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [expectedSalary, setExpectedSalary] = useState('');
  const [coverNote, setCoverNote] = useState('');
  const [screeningAnswer, setScreeningAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const utmSource = useMemo(() => {
    if (typeof window === 'undefined') return 'direct';
    return extractUrlUtmSource(window.location.search);
  }, []);

  useEffect(() => {
    if (!job) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [job, onClose]);

  useEffect(() => {
    if (!job) return;
    setErrorMsg(null);
    setScreeningAnswer('');

    if (!user?.uid || !user.emailVerified) {
      setSavedResumes([]);
      setSeekerProfile(null);
      setSelectedResumeId('');
      setExpectedSalary(job.includeMonthlyPackage === false ? '' : String(job.salaryMin));
      setCoverNote('');
      return;
    }

    let active = true;
    setLoadingDefaults(true);

    Promise.all([
      fetchMyResumes(user.uid).catch(() => [] as ResumeVersionDoc[]),
      getSeekerProfile(user.uid).catch(() => null),
      getDoc(doc(db, 'users', user.uid, 'private', 'account')).catch(() => null),
    ])
      .then(([resumes, profile, privSnap]) => {
        if (!active) return;
        setSavedResumes(resumes);
        setSeekerProfile(profile);
        if (privSnap?.exists()) {
          const priv = privSnap.data() as { phone?: string };
          setAccountPhone(priv.phone || '');
        }
        const defaults = deriveQuickApplyDefaults({
          job,
          seekerProfile: profile,
          resumes,
        });
        setSelectedResumeId(defaults.selectedResumeId);
        setExpectedSalary(defaults.expectedSalary);
        setCoverNote(defaults.coverNote);
      })
      .finally(() => {
        if (active) setLoadingDefaults(false);
      });

    return () => {
      active = false;
    };
  }, [job, user?.uid, user?.emailVerified]);

  const selectedResume = useMemo(
    () => savedResumes.find((r) => r.id === selectedResumeId) ?? null,
    [savedResumes, selectedResumeId]
  );

  const jobListForTranslation = useMemo(() => (job ? [job] : []), [job]);
  const { translationsByJobId } = useJobTranslations(jobListForTranslation, lang);

  if (!job) return null;

  const localized = resolveLocalizedJob(
    job,
    lang,
    translationsByJobId[job.id],
    dropdowns.cities
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user || !user.emailVerified) {
      setErrorMsg(
        lang === 'en'
          ? 'Sign in with a verified account to submit your application.'
          : 'سجّل الدخول بحساب مؤكد البريد لإرسال طلب التوظيف.'
      );
      return;
    }

    if (coverNote.trim().length < 10) {
      setErrorMsg(
        lang === 'en'
          ? 'Add a brief cover note (minimum 10 characters).'
          : 'أضف نبذة مختصرة عن خبرتك (10 أحرف على الأقل).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitJobApplication({
        job,
        applicantUid: user.uid,
        applicantName:
          seekerProfile?.displayName ||
          userDoc?.displayName ||
          user.displayName ||
          user.email ||
          'Applicant',
        applicantEmail: user.email || undefined,
        applicantArea: seekerProfile?.city || job.siteLocation,
        applicantPhone: accountPhone,
        applicantSpecialization:
          seekerProfile?.specialization || userDoc?.specialization || 'SITE_ENGINEERING',
        coverNote,
        expectedSalary:
          Number(expectedSalary) || (job.includeMonthlyPackage === false ? 0 : job.salaryMin),
        screeningAnswer,
        utmSource,
        ...(selectedResume
          ? {
              resumeId: selectedResume.id,
              resumeFileName: selectedResume.fileName,
              hasStoredFile:
                selectedResume.binaryStorageMode === 'firestore-chunks' &&
                (selectedResume.binaryChunkCount ?? 0) > 0,
            }
          : {}),
      });

      onApplicationSubmitted(created);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Quick Apply Sent' : 'تم إرسال التقديم السريع',
        message: `${localized.title} · ${localized.companyName}`,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Unable to submit application.'
            : 'تعذر إرسال الطلب.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-apply-title"
      onClick={onClose}
    >
      <div
        className="w-full max-h-[85vh] overflow-y-auto rounded-t-3xl border border-border bg-card shadow-2xl sm:max-w-lg sm:rounded-2xl sm:max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-border sm:hidden" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusMarker tone="featured">
                {lang === 'en' ? 'Quick Apply' : 'تقديم سريع'}
              </StatusMarker>
              {job.isUrgent && (
                <StatusMarker tone="urgent">
                  {lang === 'en' ? 'Urgent' : 'عاجل'}
                </StatusMarker>
              )}
            </div>
            <h2
              id="quick-apply-title"
              className="font-display text-lg font-bold leading-snug text-foreground"
            >
              {localized.title}
            </h2>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Building2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {localized.companyName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {localized.cityLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  job.includeMonthlyPackage === false
                    ? 'text-muted-foreground'
                    : 'font-mono tabular-nums text-foreground'
                }
              >
                {formatPackageDisclosureLabel(job, lang, 'compact')}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close quick apply' : 'إغلاق التقديم السريع'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          {!user || !user.emailVerified ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-secondary/40 p-4 text-sm text-foreground">
                {lang === 'en'
                  ? 'Sign in or create a free verified job seeker account to apply in 2 taps with your saved CV and profile.'
                  : 'سجّل الدخول أو أنشئ حساب باحث عن عمل مجاني للتقديم خلال ثوانٍ بسيرتك الذاتية المحفوظة.'}
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                {onJumpToAuth && (
                  <Button
                    className="h-12 flex-1"
                    onClick={() => {
                      onClose();
                      onJumpToAuth('register');
                    }}
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {lang === 'en' ? 'Register / Sign In to Apply' : 'تسجيل / دخول للتقديم'}
                    </span>
                  </Button>
                )}
                <Button variant="outline" className="h-12" onClick={onClose}>
                  <span>{lang === 'en' ? 'Cancel' : 'إلغاء'}</span>
                </Button>
              </div>
            </div>
          ) : alreadyApplied ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {lang === 'en' ? 'Application already submitted' : 'تم إرسال طلبك مسبقاً'}
                  </p>
                  <p className="mt-0.5 text-xs opacity-90">
                    {lang === 'en'
                      ? 'Track employer review updates and interview scheduling in your Career Hub.'
                      : 'تابع تحديثات المراجعة ومواعيد المقابلات في مركزك الوظيفي.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {onOpenCareerHub && (
                  <Button
                    className="h-12 flex-1"
                    onClick={() => {
                      onClose();
                      onOpenCareerHub();
                    }}
                  >
                    <Briefcase className="h-4 w-4" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Open Career Hub' : 'فتح مركزي الوظيفي'}</span>
                  </Button>
                )}
                <Button variant="outline" className="h-12" onClick={onClose}>
                  <span>{lang === 'en' ? 'Close' : 'إغلاق'}</span>
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {loadingDefaults && (
                <p className="text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'Loading your saved CV & profile defaults...'
                    : 'جاري تحميل سيرتك الذاتية وإعدادات التقديم...'}
                </p>
              )}

              {/* Saved CV Picker */}
              <div className="space-y-1.5">
                <Label htmlFor="qa-resume" className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Attached CV' : 'السيرة الذاتية المرفقة'}</span>
                </Label>
                {savedResumes.length > 0 ? (
                  <Select
                    id="qa-resume"
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="min-h-11"
                  >
                    <option value="">
                      {lang === 'en'
                        ? '-- Apply with profile summary only --'
                        : '-- التقديم بملخص الحساب فقط --'}
                    </option>
                    {savedResumes.map((cv) => (
                      <option key={cv.id} value={cv.id}>
                        {cv.isPrimary ? '★ ' : ''}
                        {cv.versionName} ({cv.fileName})
                      </option>
                    ))}
                  </Select>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-secondary/30 px-3 py-2.5 text-xs text-muted-foreground">
                    <span>
                      {lang === 'en'
                        ? 'No CV uploaded yet — applying with your profile summary.'
                        : 'لا توجد سيرة ذاتية مرفوعة بعد — سيتم التقديم بملخص الحساب.'}
                    </span>
                    {onOpenCareerHub && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCareerHub();
                        }}
                        className="font-semibold text-primary hover:underline"
                      >
                        {lang === 'en' ? 'Upload CV' : 'رفع سيرة ذاتية'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Expected Salary */}
              <div className="space-y-1.5">
                <Label htmlFor="qa-salary">
                  {lang === 'en'
                    ? `Expected Monthly Salary (${job.salaryCurrency})`
                    : `الراتب الشهري المتوقع (${job.salaryCurrency})`}
                </Label>
                <Input
                  id="qa-salary"
                  type="number"
                  min={0}
                  className="min-h-11 font-mono tabular-nums"
                  value={expectedSalary}
                  onChange={(e) => setExpectedSalary(e.target.value)}
                />
              </div>

              {/* Optional Screening Question (shown only if job defines one) */}
              {localized.screeningQuestion && localized.screeningQuestion.trim() && (
                <div className="space-y-1.5">
                  <Label htmlFor="qa-screening">{localized.screeningQuestion}</Label>
                  <Input
                    id="qa-screening"
                    className="min-h-11"
                    value={screeningAnswer}
                    onChange={(e) => setScreeningAnswer(e.target.value)}
                    placeholder={
                      lang === 'en' ? 'Your brief answer...' : 'إجابتك المختصرة...'
                    }
                  />
                </div>
              )}

              {/* Cover Pitch */}
              <div className="space-y-1.5">
                <Label htmlFor="qa-cover">
                  {lang === 'en' ? 'Quick Cover Pitch' : 'رسالة تقديم مختصرة'}
                </Label>
                <Textarea
                  id="qa-cover"
                  rows={3}
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Highlight your relevant site or office experience (min 10 chars)...'
                      : 'اكتب نبذة مختصرة عن خبرتك المرتبطة بالوظيفة (10 أحرف على الأقل)...'
                  }
                />
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 sm:w-auto"
                  onClick={onClose}
                >
                  {lang === 'en' ? 'Cancel' : 'إلغاء'}
                </Button>
                <Button
                  type="submit"
                  className="h-12 flex-1 text-sm font-semibold"
                  disabled={submitting}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? lang === 'en'
                        ? 'Sending Application...'
                        : 'جاري إرسال الطلب...'
                      : lang === 'en'
                        ? 'Submit Application Now'
                        : 'إرسال الطلب الآن'}
                  </span>
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
