import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  MapPin,
  Send,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { getEgyptCityLabel } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getDropdownOptionLabel } from '../../lib/dropdownCatalog';
import { db, getSeekerProfile } from '../../lib/firebase';
import {
  deriveJobStructuredDetails,
  submitJobApplication,
  type ApplicationStatus,
  type JobApplicationDoc,
  type JobDoc,
} from '../../lib/jobsFirestore';
import { fetchMyResumes, type ResumeVersionDoc } from '../../lib/resumesApi';
import { formatPackageDisclosureLabel } from '../../lib/jobShareMedia';
import { resolveLocalizedJob } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import { dispatchOpenSharedJob, extractUrlUtmSource } from '../../lib/socialShare';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Input, Label, Select, Textarea } from '../ui/form-controls';
import type { ToastItem } from '../ui/feedback-data';
import { ShareJobDialog } from './ShareJobDialog';
import { SocialShareStudio } from './SocialShareStudio';

interface JobDetailAndApplyProps {
  lang: Lang;
  job: JobDoc | null;
  alreadyApplied: boolean;
  isSaved?: boolean;
  myApplications: JobApplicationDoc[];
  onApplicationSubmitted: (app: JobApplicationDoc) => void;
  onToggleSave?: (job: JobDoc) => void;
  onOpenCareerHub?: () => void;
  onJumpToAuth?: () => void;
  hideSocialShareStudio?: boolean;
  showSharedPageLink?: boolean;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onShareLogged?: () => void;
}

const APP_STATUS_TONE: Record<ApplicationStatus, 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger'> = {
  SUBMITTED: 'neutral',
  UNDER_REVIEW: 'featured',
  SHORTLISTED: 'urgent',
  INTERVIEW: 'featured',
  HIRED: 'verified',
  REJECTED: 'danger',
};

export function JobDetailAndApply({
  lang,
  job,
  alreadyApplied,
  isSaved = false,
  myApplications,
  onApplicationSubmitted,
  onToggleSave,
  onOpenCareerHub,
  onJumpToAuth,
  hideSocialShareStudio = false,
  showSharedPageLink = true,
  onPushToast,
  onShareLogged,
}: JobDetailAndApplyProps) {
  const { user, userDoc } = useAuth();
  const { dropdowns } = useSiteConfig();
  const [showSeoDrawer, setShowSeoDrawer] = useState(false);
  const [coverNote, setCoverNote] = useState('');
  const [expectedSalary, setExpectedSalary] = useState('');
  const [screeningAnswer, setScreeningAnswer] = useState('');
  const [savedResumes, setSavedResumes] = useState<ResumeVersionDoc[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);

  const detectedUtmSource = useMemo(() => {
    if (typeof window === 'undefined') return 'direct';
    return extractUrlUtmSource(window.location.search);
  }, []);

  const jobListForTranslation = useMemo(() => (job ? [job] : []), [job]);
  const { translationsByJobId } = useJobTranslations(jobListForTranslation, lang);
  const cachedTranslation = job ? translationsByJobId[job.id] : undefined;

  const localizedJob = useMemo(() => {
    if (!job) return null;
    return resolveLocalizedJob(job, lang, cachedTranslation, dropdowns.cities);
  }, [job, lang, cachedTranslation, dropdowns.cities]);

  const structuredDetails = useMemo(() => {
    if (!job) return null;
    const cityLabel = getDropdownOptionLabel(
      dropdowns.cities,
      job.siteLocation,
      lang,
      getEgyptCityLabel(job.siteLocation, lang)
    );
    return deriveJobStructuredDetails(job, lang, cityLabel, cachedTranslation);
  }, [job, lang, dropdowns.cities, cachedTranslation]);

  const jobJsonLd = useMemo(() => {
    if (!job || !structuredDetails || !localizedJob) return null;
    return {
      '@context': 'https://schema.org/',
      '@type': 'JobPosting',
      title: localizedJob.title,
      description: `${structuredDetails.role} Requirements: ${structuredDetails.requirements} Benefits: ${structuredDetails.benefits}`,
      employmentType: job.employmentType,
      hiringOrganization: {
        '@type': 'Organization',
        name: localizedJob.companyName,
        ...(structuredDetails.companyUrl ? { sameAs: structuredDetails.companyUrl } : {}),
      },
      jobLocation: {
        '@type': 'Place',
        address: {
          '@type': 'PostalAddress',
          addressLocality: localizedJob.cityLabel,
          addressCountry: job.country,
        },
      },
      ...(job.includeMonthlyPackage !== false
        ? {
            baseSalary: {
              '@type': 'MonetaryAmount',
              currency: job.salaryCurrency,
              value: {
                '@type': 'QuantitativeValue',
                minValue: job.salaryMin,
                maxValue: job.salaryMax,
                unitText: 'MONTH',
              },
            },
          }
        : {}),
    };
  }, [job, structuredDetails, localizedJob]);

  // Sync dynamic Open Graph meta tags & JobPosting JSON-LD script in <head>
  useEffect(() => {
    if (!job || !jobJsonLd || !localizedJob) return;

    const ogTitle = `${localizedJob.title} — ${localizedJob.companyName} | BuildHire`;
    const ogDesc = `${localizedJob.location} · ${formatPackageDisclosureLabel(job, lang, 'full')}`;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[property="og:title"]', ogTitle);
    setMeta('meta[property="og:description"]', ogDesc);

    let ldScript = document.getElementById('buildhire-jobposting-ld') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'buildhire-jobposting-ld';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify(jobJsonLd);
  }, [job, jobJsonLd]);

  useEffect(() => {
    setApplyError(null);
    if (job) {
      setExpectedSalary(job.includeMonthlyPackage === false ? '' : String(job.salaryMin));
    }
  }, [job]);

  useEffect(() => {
    if (!user?.uid || !user.emailVerified) {
      setSavedResumes([]);
      setSelectedResumeId('');
      return;
    }
    let active = true;
    fetchMyResumes(user.uid)
      .then((list) => {
        if (!active) return;
        setSavedResumes(list);
        const primary = list.find((r) => r.isPrimary) ?? list[0];
        if (primary) {
          setSelectedResumeId((prev) => (prev && list.some((r) => r.id === prev) ? prev : primary.id));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user?.uid, user?.emailVerified]);

  const selectedResume = useMemo(
    () => savedResumes.find((r) => r.id === selectedResumeId) ?? null,
    [savedResumes, selectedResumeId]
  );

  const categoryLabel = useMemo(() => {
    if (!job) return '';
    return getDropdownOptionLabel(dropdowns.categories, job.categorySlug, lang);
  }, [job, lang, dropdowns.categories]);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job) return;
    setApplyError(null);

    if (!user || !user.emailVerified) {
      setApplyError(
        lang === 'en'
          ? 'Sign in with a verified account in Account & Onboarding before submitting an application.'
          : 'سجّل الدخول بحساب مؤكد البريد في صفحة الحساب قبل التقديم.'
      );
      return;
    }

    if (coverNote.trim().length < 10) {
      setApplyError(
        lang === 'en'
          ? 'Add a brief cover note (minimum 10 characters) highlighting relevant site or office experience.'
          : 'أضف نبذة مختصرة عن خبرتك (10 أحرف على الأقل).'
      );
      return;
    }

    setSubmitting(true);
    try {
      let applicantArea = job.siteLocation;
      let applicantPhone = '';
      try {
        const [seeker, privSnap] = await Promise.all([
          getSeekerProfile(user.uid).catch(() => null),
          getDoc(doc(db, 'users', user.uid, 'private', 'account')).catch(() => null),
        ]);
        if (seeker?.city) {
          applicantArea = seeker.city;
        }
        if (privSnap?.exists()) {
          const priv = privSnap.data() as { phone?: string };
          if (priv.phone) {
            applicantPhone = priv.phone;
          }
        }
      } catch {
        // Non-blocking enrichment
      }

      const created = await submitJobApplication({
        job,
        applicantUid: user.uid,
        applicantName: userDoc?.displayName || user.displayName || user.email || 'Applicant',
        applicantEmail: user.email || undefined,
        applicantArea,
        applicantPhone,
        applicantSpecialization: userDoc?.specialization || 'SITE_ENGINEERING',
        coverNote,
        expectedSalary:
          Number(expectedSalary) || (job.includeMonthlyPackage === false ? 0 : job.salaryMin),
        screeningAnswer,
        utmSource: detectedUtmSource,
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
      setCoverNote('');
      setScreeningAnswer('');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Application submitted' : 'تم إرسال الطلب',
        message: `${localizedJob?.title || job.title} · ${localizedJob?.companyName || job.companyName}`,
      });
    } catch (err) {
      setApplyError(
        err instanceof Error ? err.message : 'Unable to submit application to Firestore.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!job) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-8 text-center text-sm text-muted-foreground">
          {lang === 'en'
            ? 'Select any job posting from the feed to inspect full specifications, JSON-LD SEO tags, social share cards, and apply.'
            : 'اختر أي وظيفة من القائمة لعرض التفاصيل الكاملة وبيانات SEO وبطاقات المشاركة والتقديم.'}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusMarker tone="featured">{categoryLabel}</StatusMarker>
                {job.isUrgent && (
                  <StatusMarker tone="urgent">
                    {lang === 'en' ? 'Urgent Hiring' : 'توظيف عاجل'}
                  </StatusMarker>
                )}
                {alreadyApplied && (
                  <StatusMarker tone="verified">
                    {lang === 'en' ? 'Applied' : 'تم التقديم'}
                  </StatusMarker>
                )}
              </div>
              <CardTitle className="pt-1 text-xl">{localizedJob?.title || job.title}</CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  {localizedJob?.companyName || job.companyName}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {localizedJob?.location || structuredDetails?.location || `${job.siteLocation}, ${job.country}`}
                </span>
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {showSharedPageLink && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => dispatchOpenSharedJob(job.slug || job.id, job.id)}
                >
                  <ExternalLink className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Shared Job Page' : 'صفحة الوظيفة المستقلة'}</span>
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShareDialogOpen(true)}
              >
                <Share2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{lang === 'en' ? 'Share' : 'مشاركة'}</span>
              </Button>
              {onToggleSave && (
                <Button
                  size="sm"
                  variant={isSaved ? 'secondary' : 'outline'}
                  onClick={() => onToggleSave(job)}
                >
                  <Bookmark
                    className={`h-3.5 w-3.5 ${isSaved ? 'fill-primary text-primary' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isSaved
                      ? lang === 'en'
                        ? 'Saved'
                        : 'محفوظة'
                      : lang === 'en'
                        ? 'Save Job'
                        : 'حفظ الوظيفة'}
                  </span>
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowSeoDrawer((v) => !v)}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'SEO / JSON-LD' : 'بيانات SEO'}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Monthly Package' : 'الباقة الشهرية'}
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-foreground">
                {structuredDetails?.monthlyPackage}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Notice Period' : 'فترة الإشعار'}
              </p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{structuredDetails?.noticePeriod}</span>
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Location' : 'الموقع'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-foreground">
                {structuredDetails?.location}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Contract & Openings' : 'التعاقد والشواغر'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-foreground">
                {getDropdownOptionLabel(dropdowns.employmentTypes, job.employmentType, lang)} ·{' '}
                <span className="font-mono tabular-nums">{job.openings ?? 1}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5 rounded-lg border border-border bg-card p-3.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {lang === 'en' ? 'Role' : 'الدور الوظيفي'}
              </h4>
              <p className="text-sm leading-relaxed text-foreground">
                {structuredDetails?.role}
              </p>
            </div>

            <div className="space-y-1.5 rounded-lg border border-border bg-card p-3.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {lang === 'en' ? 'Requirements' : 'المتطلبات'}
              </h4>
              <p className="text-sm leading-relaxed text-foreground">
                {structuredDetails?.requirements}
              </p>
              {job.requiredCerts && job.requiredCerts.length > 0 && (
                <p className="flex items-center gap-1.5 pt-1 text-xs text-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>
                    {lang === 'en' ? 'Credentials: ' : 'الشهادات: '}
                    <span className="font-mono font-semibold">
                      {job.requiredCerts.map((c) => c.toUpperCase()).join(', ')}
                    </span>
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5 rounded-lg border border-border bg-card p-3.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {lang === 'en' ? 'Benefits' : 'المزايا'}
              </h4>
              <p className="text-sm leading-relaxed text-foreground">
                {structuredDetails?.benefits}
              </p>
            </div>

            <div className="space-y-1.5 rounded-lg border border-border bg-card p-3.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {lang === 'en' ? 'Company URL' : 'رابط الشركة'}
              </h4>
              {structuredDetails?.companyUrl ? (
                <a
                  href={structuredDetails.companyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 break-all text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  <span>{structuredDetails.companyUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {lang === 'en' ? 'Not provided by employer' : 'غير مضاف من جهة العمل'}
                </p>
              )}
            </div>
          </div>

          {showSeoDrawer && jobJsonLd && (
            <div className="space-y-2 rounded-lg border border-border bg-slate-950 p-4 text-slate-100">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Schema.org JobPosting JSON-LD + Open Graph</span>
                <span className="font-mono">/{job.slug}</span>
              </div>
              <pre className="max-h-56 overflow-auto font-mono text-[11px] leading-relaxed text-slate-200">
                {JSON.stringify(jobJsonLd, null, 2)}
              </pre>
            </div>
          )}

          {/* Application Form */}
          <div id="job-apply-form" className="border-t border-border pt-4">
            {alreadyApplied ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? 'You have already applied to this position. Track your status below.'
                      : 'لقد تقدمت لهذه الوظيفة بالفعل. يمكنك متابعة الحالة أدناه.'}
                  </span>
                </div>
                {onOpenCareerHub && (
                  <Button size="sm" variant="outline" onClick={onOpenCareerHub}>
                    {lang === 'en' ? 'Track in Career Hub' : 'المتابعة في مركزي الوظيفي'}
                  </Button>
                )}
              </div>
            ) : (
              <form onSubmit={(e) => void handleApplySubmit(e)} className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    {lang === 'en' ? 'Quick Apply to This Position' : 'التقديم المباشر على الوظيفة'}
                  </h4>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    utm_source={detectedUtmSource}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="app-salary">
                      {lang === 'en'
                        ? `Expected Salary (${job.salaryCurrency}/mo)`
                        : `الراتب المتوقع (${job.salaryCurrency})`}
                    </Label>
                    <Input
                      id="app-salary"
                      type="number"
                      min={0}
                      value={expectedSalary}
                      onChange={(e) => setExpectedSalary(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="app-screening">
                      {lang === 'en' ? 'Screening Question' : 'سؤال الفرز المبدئي'}
                    </Label>
                    <Input
                      id="app-screening"
                      value={screeningAnswer}
                      onChange={(e) => setScreeningAnswer(e.target.value)}
                      placeholder={
                        localizedJob?.screeningQuestion ||
                        job.screeningQuestion ||
                        (lang === 'en' ? 'Notice period & credentials' : 'فترة الإشعار والشهادات')
                      }
                    />
                  </div>
                </div>

                {savedResumes.length > 0 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="app-resume">
                      {lang === 'en' ? 'Attach Saved CV' : 'إرفاق سيرة ذاتية محفوظة'}
                    </Label>
                    <Select
                      id="app-resume"
                      value={selectedResumeId}
                      onChange={(e) => setSelectedResumeId(e.target.value)}
                    >
                      <option value="">
                        {lang === 'en'
                          ? '-- Apply with profile summary only --'
                          : '-- التقديم بملخص الحساب فقط --'}
                      </option>
                      {savedResumes.map((cv) => (
                        <option key={cv.id} value={cv.id}>
                          {cv.versionName} ({cv.fileName}
                          {cv.binaryStorageMode === 'firestore-chunks' && (cv.binaryChunkCount ?? 0) > 0
                            ? lang === 'en'
                              ? ' · Original File Stored'
                              : ' · ملف أصلي محفوظ'
                            : ''}
                          )
                        </option>
                      ))}
                    </Select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="app-cover">
                    {lang === 'en'
                      ? 'Cover Note / Key Project Experience'
                      : 'نبذة عن الخبرة والمشاريع'}
                  </Label>
                  <Textarea
                    id="app-cover"
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    placeholder={
                      lang === 'en'
                        ? 'Summarize your site packages, software tools, or corporate construction experience...'
                        : 'لخّص خبرتك في المشاريع الميدانية أو الإدارة الهندسية...'
                    }
                  />
                </div>

                {applyError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    {applyError}
                  </div>
                )}

                {/* Sticky Apply CTA Bar (compact <= 56px height) */}
                <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/95 px-4 py-2.5 shadow-sm backdrop-blur-xs">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {localizedJob?.title || job.title}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {localizedJob?.companyName || job.companyName}
                    </p>
                  </div>
                  {!user || !user.emailVerified ? (
                    onJumpToAuth ? (
                      <Button type="button" size="sm" onClick={onJumpToAuth}>
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {lang === 'en' ? 'Sign In / Register to Apply' : 'سجّل الدخول للتقديم'}
                        </span>
                      </Button>
                    ) : (
                      <Button type="submit" size="sm" disabled={submitting}>
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Submit Application' : 'إرسال الطلب'}</span>
                      </Button>
                    )
                  ) : (
                    <Button type="submit" size="sm" disabled={submitting}>
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {submitting
                          ? lang === 'en'
                            ? 'Submitting...'
                            : 'جاري الإرسال...'
                          : lang === 'en'
                            ? 'Submit Application'
                            : 'إرسال الطلب'}
                      </span>
                    </Button>
                  )}
                </div>
              </form>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Social Sharing + 1080x1080 / 1080x1920 Branded Card Generator */}
      {!hideSocialShareStudio && (
        <SocialShareStudio
          lang={lang}
          job={job}
          onPushToast={onPushToast}
          onShareLogged={onShareLogged}
        />
      )}

      {/* Candidate Application Tracker */}
      {myApplications.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? `My Submitted Applications (${myApplications.length})`
                  : `طلباتي المقدمة (${myApplications.length})`}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {myApplications.map((app) => (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-foreground">{app.jobTitle}</p>
                  <p className="text-muted-foreground">
                    {app.companyName} · utm_source={app.utmSource}
                  </p>
                </div>
                <StatusMarker tone={APP_STATUS_TONE[app.status]}>{app.status}</StatusMarker>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      <ShareJobDialog
        lang={lang}
        job={shareDialogOpen ? job : null}
        onClose={() => setShareDialogOpen(false)}
        onPushToast={onPushToast}
        onShareLogged={onShareLogged}
      />
    </div>
  );
}
