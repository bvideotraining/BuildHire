import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Copy,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Languages,
  Pause,
  Play,
  Plus,
  QrCode,
  Ruler,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { getEgyptCityLabel } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  BULK_APPLICATION_STAGE_OPTIONS,
  exportApplicantsToXlsx,
  filterEmployerApplicants,
} from '../../lib/applicantsExport';
import { downloadResumeBinaryFile } from '../../lib/binaryStorage';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import {
  bulkUpdateApplicationStatus,
  deleteEmployerJob,
  fetchEmployerJobs,
  fetchShareEventsForOwner,
  sanitizeCompanyUrl,
  saveEmployerJob,
  subscribeEmployerApplications,
  updateApplicationStatus,
  updateJobStatus,
  type ApplicationStatus,
  type EmploymentType,
  type ExperienceLevel,
  type JobApplicationDoc,
  type JobDoc,
  type JobInput,
  type JobStatus,
  type ShareEventDoc,
} from '../../lib/jobsFirestore';
import { formatNotificationOutcomeSummary } from '../../lib/notificationService';
import {
  evaluateShareImageDimensions,
  formatPackageDisclosureLabel,
  normalizeShareImageMode,
  processCustomShareImageFile,
  sanitizeShareImageUrl,
  SOCIAL_IMAGE_DIMENSION_GUIDES,
} from '../../lib/jobShareMedia';
import { resolveLocalizedJob, translateJobsBatch } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import { SHARE_LOGGED_EVENT } from '../../lib/socialShare';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';
import {
  EmptyState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type ToastItem,
} from '../ui/feedback-data';
import { ShareJobDialog } from './ShareJobDialog';

interface EmployerJobManagerProps {
  lang: Lang;
  onJobsChanged: () => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onScrollToAuth?: () => void;
}

type ManagerSubTab = 'editor' | 'listings' | 'applicants';

const INITIAL_FORM: JobInput = {
  companyName: '',
  categorySlug: 'site-civil-engineering',
  title: '',
  siteLocation: 'Cairo',
  country: 'EG',
  employmentType: 'FULL_TIME',
  experienceLevel: 'MID',
  salaryMin: 15000,
  salaryMax: 25000,
  salaryCurrency: 'L.E.',
  includeMonthlyPackage: true,
  accommodationProvided: false,
  transportProvided: true,
  isUrgent: false,
  status: 'PUBLISHED',
  description: '',
  requirements: '',
  noticePeriod: '15 – 30 Days',
  benefits: '',
  companyUrl: '',
  openings: 2,
  deadline: '',
  screeningQuestion: '',
  titleAr: '',
  companyNameAr: '',
  descriptionAr: '',
  requirementsAr: '',
  noticePeriodAr: '',
  benefitsAr: '',
  screeningQuestionAr: '',
  shareImageMode: 'QR_CODE',
  shareImageUrl: '',
  shareImageWidth: 0,
  shareImageHeight: 0,
};

export function EmployerJobManager({
  lang,
  onJobsChanged,
  onPushToast,
  onScrollToAuth,
}: EmployerJobManagerProps) {
  const { user, userDoc, effectiveRole } = useAuth();
  const { dropdowns } = useSiteConfig();

  const visibleCategories = useMemo(
    () => getVisibleDropdownOptions(dropdowns.categories),
    [dropdowns.categories]
  );
  const visibleEmploymentTypes = useMemo(
    () => getVisibleDropdownOptions(dropdowns.employmentTypes),
    [dropdowns.employmentTypes]
  );
  const visibleExperienceLevels = useMemo(
    () => getVisibleDropdownOptions(dropdowns.experienceLevels),
    [dropdowns.experienceLevels]
  );
  const visibleCities = useMemo(
    () => getVisibleDropdownOptions(dropdowns.cities),
    [dropdowns.cities]
  );

  const [subTab, setSubTab] = useState<ManagerSubTab>('editor');
  const [editingJob, setEditingJob] = useState<JobDoc | null>(null);
  const [form, setForm] = useState<JobInput>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [myJobs, setMyJobs] = useState<JobDoc[]>([]);
  const [applicants, setApplicants] = useState<JobApplicationDoc[]>([]);
  const [shareEvents, setShareEvents] = useState<ShareEventDoc[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [applicantQuery, setApplicantQuery] = useState('');
  const [applicantStageFilter, setApplicantStageFilter] = useState('ALL');
  const [selectedApplicantIds, setSelectedApplicantIds] = useState<string[]>([]);
  const [bulkStageTarget, setBulkStageTarget] = useState<ApplicationStatus>('SHORTLISTED');
  const [applyingBulkStage, setApplyingBulkStage] = useState(false);
  const [downloadingCvAppId, setDownloadingCvAppId] = useState<string | null>(null);
  const [sharingJob, setSharingJob] = useState<JobDoc | null>(null);
  const [processingShareImage, setProcessingShareImage] = useState(false);
  const [translatingToAr, setTranslatingToAr] = useState(false);
  const shareImageInputRef = useRef<HTMLInputElement | null>(null);
  const { translationsByJobId } = useJobTranslations(myJobs, lang);

  const loadEmployerWorkspace = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    if (effectiveRole !== 'EMPLOYER' && effectiveRole !== 'ADMIN') return;

    setLoadingData(true);
    try {
      const [jobsList, sharesList] = await Promise.all([
        fetchEmployerJobs(user.uid),
        fetchShareEventsForOwner(user.uid),
      ]);
      setMyJobs(jobsList);
      setShareEvents(sharesList);
    } catch {
      // Errors logged via handleFirestoreError
    } finally {
      setLoadingData(false);
    }
  }, [user, effectiveRole]);

  useEffect(() => {
    void loadEmployerWorkspace();
  }, [loadEmployerWorkspace]);

  useEffect(() => {
    if (!user?.uid || !user.emailVerified) return;
    if (effectiveRole !== 'EMPLOYER' && effectiveRole !== 'ADMIN') return;
    return subscribeEmployerApplications(user.uid, (list) => {
      setApplicants(list);
    });
  }, [user?.uid, user?.emailVerified, effectiveRole]);

  const refreshShareEvents = useCallback(async () => {
    if (!user?.uid || !user.emailVerified) return;
    if (effectiveRole !== 'EMPLOYER' && effectiveRole !== 'ADMIN') return;
    try {
      const sharesList = await fetchShareEventsForOwner(user.uid);
      setShareEvents(sharesList);
    } catch {
      // Non-blocking telemetry refresh
    }
  }, [user?.uid, user?.emailVerified, effectiveRole]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => {
      void refreshShareEvents();
    };
    window.addEventListener(SHARE_LOGGED_EVENT, handler);
    return () => window.removeEventListener(SHARE_LOGGED_EVENT, handler);
  }, [refreshShareEvents]);

  const filteredApplicants = useMemo(
    () =>
      filterEmployerApplicants(applicants, {
        stageFilter: applicantStageFilter,
        searchQuery: applicantQuery,
      }),
    [applicants, applicantStageFilter, applicantQuery]
  );

  useEffect(() => {
    const validIds = new Set(applicants.map((a) => a.id));
    setSelectedApplicantIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [applicants]);

  const toggleApplicantSelection = (appId: string) => {
    setSelectedApplicantIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  };

  const handleBulkStageUpdate = async () => {
    if (!user?.uid || selectedApplicantIds.length === 0) return;
    const selectedSet = new Set(selectedApplicantIds);
    const targets = applicants.filter((a) => selectedSet.has(a.id));
    if (targets.length === 0) return;

    setApplyingBulkStage(true);
    try {
      const result = await bulkUpdateApplicationStatus({
        applications: targets,
        status: bulkStageTarget,
        actorUid: user.uid,
        actorName: userDoc?.displayName || user.displayName || user.email || 'Employer',
        locale: lang,
      });
      setSelectedApplicantIds([]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('buildhire:notifications-updated'));
      }
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Bulk Stage Update Complete' : 'تم تحديث المراحل بنجاح',
        message:
          lang === 'en'
            ? `Updated ${result.updatedCount} applicants to ${bulkStageTarget}${result.skippedCount > 0 ? ` (${result.skippedCount} already in stage)` : ''}.`
            : `تم تحديث ${result.updatedCount} متقدم إلى ${bulkStageTarget}.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bulk Update Failed' : 'فشل التحديث الجماعي',
        message: err instanceof Error ? err.message : 'Unable to update selected applicants.',
      });
    } finally {
      setApplyingBulkStage(false);
    }
  };

  const utmBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of shareEvents) {
      counts.set(ev.platform, (counts.get(ev.platform) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [shareEvents]);

  const sharesByJobId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of shareEvents) {
      counts.set(ev.jobId, (counts.get(ev.jobId) || 0) + 1);
    }
    return counts;
  }, [shareEvents]);

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    if (form.title.trim().length < 3 || form.companyName.trim().length < 2) {
      setFormError(
        lang === 'en'
          ? 'Job title (min 3 chars) and company name (min 2 chars) are required.'
          : 'المسمى الوظيفي واسم الشركة مطلوبان.'
      );
      return;
    }

    if (form.companyUrl.trim() && !sanitizeCompanyUrl(form.companyUrl)) {
      setFormError(
        lang === 'en'
          ? 'Enter a valid company website URL (e.g. https://yourcompany.com) or leave blank.'
          : 'أدخل رابط شركة صحيح (مثل https://yourcompany.com) أو اتركه فارغاً.'
      );
      return;
    }

    if (form.shareImageMode === 'CUSTOM_IMAGE' && !sanitizeShareImageUrl(form.shareImageUrl)) {
      setFormError(
        lang === 'en'
          ? 'Upload a custom share image or switch back to QR Code Card mode.'
          : 'يرجى رفع صورة مخصصة للمشاركة أو التبديل إلى بطاقة رمز QR.'
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await saveEmployerJob(user.uid, form, editingJob);
      setMyJobs((prev) => {
        const idx = prev.findIndex((j) => j.id === saved.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });
      setEditingJob(null);
      setForm(INITIAL_FORM);
      setSubTab('listings');
      onJobsChanged();
      onPushToast({
        tone: 'success',
        title: editingJob
          ? lang === 'en'
            ? 'Job updated'
            : 'تم تحديث الوظيفة'
          : lang === 'en'
            ? 'Job created'
            : 'تم إنشاء الوظيفة',
        message: `${saved.title} · ${saved.status}`,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save job posting.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = (job: JobDoc) => {
    setEditingJob(null);
    setForm({
      companyName: job.companyName,
      categorySlug: job.categorySlug,
      title: `${job.title} (Copy)`,
      siteLocation: job.siteLocation,
      country: 'EG',
      employmentType: job.employmentType,
      experienceLevel: job.experienceLevel,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: 'L.E.',
      includeMonthlyPackage: job.includeMonthlyPackage !== false,
      accommodationProvided: job.accommodationProvided,
      transportProvided: job.transportProvided,
      isUrgent: job.isUrgent,
      status: 'DRAFT',
      description: job.description || '',
      requirements: job.requirements || '',
      noticePeriod: job.noticePeriod || '',
      benefits: job.benefits || '',
      companyUrl: job.companyUrl || '',
      openings: job.openings || 1,
      deadline: job.deadline || '',
      screeningQuestion: job.screeningQuestion || '',
      titleAr: job.titleAr ? `${job.titleAr} (نسخة)` : '',
      companyNameAr: job.companyNameAr || '',
      descriptionAr: job.descriptionAr || '',
      requirementsAr: job.requirementsAr || '',
      noticePeriodAr: job.noticePeriodAr || '',
      benefitsAr: job.benefitsAr || '',
      screeningQuestionAr: job.screeningQuestionAr || '',
      shareImageMode: normalizeShareImageMode(job.shareImageMode),
      shareImageUrl: sanitizeShareImageUrl(job.shareImageUrl),
      shareImageWidth: job.shareImageWidth || 0,
      shareImageHeight: job.shareImageHeight || 0,
    });
    setSubTab('editor');
  };

  const handleEdit = (job: JobDoc) => {
    setEditingJob(job);
    setForm({
      id: job.id,
      companyName: job.companyName,
      categorySlug: job.categorySlug,
      title: job.title,
      siteLocation: job.siteLocation,
      country: 'EG',
      employmentType: job.employmentType,
      experienceLevel: job.experienceLevel,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: 'L.E.',
      includeMonthlyPackage: job.includeMonthlyPackage !== false,
      accommodationProvided: job.accommodationProvided,
      transportProvided: job.transportProvided,
      isUrgent: job.isUrgent,
      status: job.status,
      description: job.description || '',
      requirements: job.requirements || '',
      noticePeriod: job.noticePeriod || '',
      benefits: job.benefits || '',
      companyUrl: job.companyUrl || '',
      openings: job.openings || 1,
      deadline: job.deadline || '',
      screeningQuestion: job.screeningQuestion || '',
      titleAr: job.titleAr || '',
      companyNameAr: job.companyNameAr || '',
      descriptionAr: job.descriptionAr || '',
      requirementsAr: job.requirementsAr || '',
      noticePeriodAr: job.noticePeriodAr || '',
      benefitsAr: job.benefitsAr || '',
      screeningQuestionAr: job.screeningQuestionAr || '',
      shareImageMode: normalizeShareImageMode(job.shareImageMode),
      shareImageUrl: sanitizeShareImageUrl(job.shareImageUrl),
      shareImageWidth: job.shareImageWidth || 0,
      shareImageHeight: job.shareImageHeight || 0,
    });
    setSubTab('editor');
  };

  const handleAutoTranslateToArabic = async () => {
    if (!form.title.trim() && !form.description.trim()) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Enter Job Fields First' : 'أدخل بيانات الوظيفة أولاً',
        message:
          lang === 'en'
            ? 'Fill in the English title or description before translating to Arabic.'
            : 'اكتب المسمى الوظيفي أو الوصف قبل تشغيل الترجمة التلقائية.',
      });
      return;
    }
    setTranslatingToAr(true);
    try {
      const draftId = form.id || 'draft-job';
      const result = await translateJobsBatch(
        [
          {
            id: draftId,
            title: form.title,
            companyName: form.companyName,
            siteLocation: form.siteLocation,
            country: form.country,
            description: form.description,
            requirements: form.requirements,
            benefits: form.benefits,
            noticePeriod: form.noticePeriod,
            screeningQuestion: form.screeningQuestion,
          },
        ],
        'ar',
        { force: true }
      );
      const translated = result[draftId];
      if (!translated) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Translation Unavailable' : 'تعذرت الترجمة حالياً',
          message:
            lang === 'en'
              ? 'You can still enter the Arabic fields manually below.'
              : 'يمكنك إدخال الحقول العربية يدوياً في القسم أدناه.',
        });
        return;
      }
      setForm((prev) => ({
        ...prev,
        titleAr: translated.title ?? prev.titleAr ?? '',
        companyNameAr: translated.companyName ?? prev.companyNameAr ?? '',
        descriptionAr: translated.description ?? prev.descriptionAr ?? '',
        requirementsAr: translated.requirements ?? prev.requirementsAr ?? '',
        benefitsAr: translated.benefits ?? prev.benefitsAr ?? '',
        noticePeriodAr: translated.noticePeriod ?? prev.noticePeriodAr ?? '',
        screeningQuestionAr: translated.screeningQuestion ?? prev.screeningQuestionAr ?? '',
      }));
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Arabic Fields Populated' : 'تمت الترجمة للعربية',
        message:
          lang === 'en'
            ? 'Review the translated Arabic fields and save the job posting.'
            : 'راجع الحقول العربية المترجمة ثم احفظ الإعلان.',
      });
    } finally {
      setTranslatingToAr(false);
    }
  };

  const handleCustomShareImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setFormError(null);
    setProcessingShareImage(true);
    try {
      const processed = await processCustomShareImageFile(file);
      setForm((prev) => ({
        ...prev,
        shareImageMode: 'CUSTOM_IMAGE',
        shareImageUrl: processed.dataUrl,
        shareImageWidth: processed.width,
        shareImageHeight: processed.height,
      }));
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Custom Share Image Ready' : 'تم تجهيز صورة المشاركة',
        message: lang === 'en' ? processed.assessment.messageEn : processed.assessment.messageAr,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to process custom share image.');
    } finally {
      setProcessingShareImage(false);
    }
  };

  return (
    <section id="employer-jobs" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {lang === 'en'
              ? 'Employer Job Post Manager & UTM Analytics'
              : 'إدارة إعلانات الوظائف وتحليلات المتقدمين'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {lang === 'en'
              ? 'Create, edit, duplicate, pause, or archive construction & site-office jobs and track applicants by UTM source.'
              : 'إنشاء وتعديل وتكرار وإيقاف الوظائف ومتابعة المتقدمين ومصادر الزيارة UTM.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1">
          {(
            [
              { id: 'editor', label: { en: 'Post / Edit Job', ar: 'نشر / تعديل' } },
              {
                id: 'listings',
                label: { en: `Listings (${myJobs.length})`, ar: `الإعلانات (${myJobs.length})` },
              },
              {
                id: 'applicants',
                label: {
                  en: `Applicants (${applicants.length})`,
                  ar: `المتقدمون (${applicants.length})`,
                },
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === tab.id
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label[lang]}
            </button>
          ))}
        </div>
      </div>

      <ProtectedRoute
        lang={lang}
        allowedRoles={['EMPLOYER', 'ADMIN']}
        onRequestAuth={onScrollToAuth}
        onVerificationComplete={() => void loadEmployerWorkspace()}
      >
        {subTab === 'editor' && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>
                    {editingJob
                      ? lang === 'en'
                        ? `Editing: ${editingJob.title}`
                        : `تعديل: ${resolveLocalizedJob(editingJob, lang, translationsByJobId[editingJob.id], dropdowns.cities).title}`
                      : lang === 'en'
                        ? 'Create Structured Job Posting'
                        : 'إنشاء إعلان وظيفي جديد'}
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Published postings immediately sync into the live JobFeed.'
                      : 'الإعلانات المنشورة تظهر فوراً في قائمة الوظائف الحية.'}
                  </CardDescription>
                </div>
                {editingJob && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSharingJob(editingJob)}
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Share Post' : 'مشاركة الإعلان'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingJob(null);
                        setForm(INITIAL_FORM);
                      }}
                    >
                      {lang === 'en' ? 'Cancel Edit' : 'إلغاء التعديل'}
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={(e) => void handleSaveJob(e)} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="ej-title">
                      {lang === 'en' ? 'Job Title' : 'المسمى الوظيفي'}
                    </Label>
                    <Input
                      id="ej-title"
                      value={form.title}
                      onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder={
                        lang === 'en'
                          ? 'e.g. Site Quantity Surveyor / Procurement Officer'
                          : 'مثال: مهندس حصر كميات / أخصائي مشتريات'
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-company">
                      {lang === 'en' ? 'Company Name' : 'اسم الشركة'}
                    </Label>
                    <Input
                      id="ej-company"
                      value={form.companyName}
                      onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                      placeholder="e.g. Al-Bina Civil Contracting"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-cat">{lang === 'en' ? 'Category' : 'التخصص'}</Label>
                    <Select
                      id="ej-cat"
                      value={form.categorySlug}
                      onChange={(e) => setForm((p) => ({ ...p, categorySlug: e.target.value }))}
                    >
                      {!visibleCategories.some((c) => c.value === form.categorySlug) &&
                        form.categorySlug && (
                          <option value={form.categorySlug}>
                            {getDropdownOptionLabel(dropdowns.categories, form.categorySlug, lang)}
                          </option>
                        )}
                      {visibleCategories.map((c) => (
                        <option key={c.value} value={c.value}>
                          {lang === 'en' ? c.labelEn : c.labelAr}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ej-type">
                      {lang === 'en' ? 'Employment Type' : 'نوع التعاقد'}
                    </Label>
                    <Select
                      id="ej-type"
                      value={form.employmentType}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          employmentType: e.target.value as EmploymentType,
                        }))
                      }
                    >
                      {!visibleEmploymentTypes.some((t) => t.value === form.employmentType) &&
                        form.employmentType && (
                          <option value={form.employmentType}>
                            {getDropdownOptionLabel(
                              dropdowns.employmentTypes,
                              form.employmentType,
                              lang
                            )}
                          </option>
                        )}
                      {visibleEmploymentTypes.map((t) => (
                        <option key={t.value} value={t.value}>
                          {lang === 'ar' ? t.labelAr : t.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ej-exp">
                      {lang === 'en' ? 'Experience Level' : 'الخبرة'}
                    </Label>
                    <Select
                      id="ej-exp"
                      value={form.experienceLevel}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          experienceLevel: e.target.value as ExperienceLevel,
                        }))
                      }
                    >
                      {!visibleExperienceLevels.some((l) => l.value === form.experienceLevel) &&
                        form.experienceLevel && (
                          <option value={form.experienceLevel}>
                            {getDropdownOptionLabel(
                              dropdowns.experienceLevels,
                              form.experienceLevel,
                              lang
                            )}
                          </option>
                        )}
                      {visibleExperienceLevels.map((lvl) => (
                        <option key={lvl.value} value={lvl.value}>
                          {lang === 'ar' ? lvl.labelAr : lvl.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ej-status">{lang === 'en' ? 'Post State' : 'حالة النشر'}</Label>
                    <Select
                      id="ej-status"
                      value={form.status}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, status: e.target.value as JobStatus }))
                      }
                    >
                      <option value="PUBLISHED">Published</option>
                      <option value="DRAFT">Draft</option>
                      <option value="PAUSED">Paused</option>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-city">{lang === 'en' ? 'City (Egypt)' : 'المدينة (مصر)'}</Label>
                    <Select
                      id="ej-city"
                      value={form.siteLocation}
                      onChange={(e) => setForm((p) => ({ ...p, siteLocation: e.target.value }))}
                    >
                      {!visibleCities.some(
                        (c) => c.value.toLowerCase() === form.siteLocation.trim().toLowerCase()
                      ) &&
                        form.siteLocation && (
                          <option value={form.siteLocation}>
                            {getDropdownOptionLabel(
                              dropdowns.cities,
                              form.siteLocation,
                              lang,
                              getEgyptCityLabel(form.siteLocation, lang)
                            )}
                          </option>
                        )}
                      {visibleCities.map((city) => (
                        <option key={city.value} value={city.value}>
                          {lang === 'ar' ? city.labelAr : city.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-country">{lang === 'en' ? 'Hiring Region' : 'نطاق التوظيف'}</Label>
                    <Input
                      id="ej-country"
                      readOnly
                      value={lang === 'en' ? 'Egypt Only (EG)' : 'مصر فقط (EG)'}
                      className="bg-secondary/60 text-muted-foreground"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-smin">
                      {lang === 'en' ? 'Salary Min (L.E.)' : 'الحد الأدنى (L.E.)'}
                    </Label>
                    <Input
                      id="ej-smin"
                      type="number"
                      min={0}
                      disabled={form.includeMonthlyPackage === false}
                      className={form.includeMonthlyPackage === false ? 'opacity-50' : ''}
                      value={form.salaryMin}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, salaryMin: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-smax">
                      {lang === 'en' ? 'Salary Max (L.E.)' : 'الحد الأعلى (L.E.)'}
                    </Label>
                    <Input
                      id="ej-smax"
                      type="number"
                      min={0}
                      disabled={form.includeMonthlyPackage === false}
                      className={form.includeMonthlyPackage === false ? 'opacity-50' : ''}
                      value={form.salaryMax}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, salaryMax: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-openings">{lang === 'en' ? 'Openings' : 'الشواغر'}</Label>
                    <Input
                      id="ej-openings"
                      type="number"
                      min={1}
                      max={500}
                      value={form.openings}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, openings: Number(e.target.value) || 1 }))
                      }
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <Checkbox
                    id="ej-include-pkg"
                    checked={form.includeMonthlyPackage !== false}
                    onChange={(v) => setForm((p) => ({ ...p, includeMonthlyPackage: v }))}
                    label={
                      lang === 'en'
                        ? 'Include monthly salary package on public job post & social shares'
                        : 'تضمين الباقة الشهرية في إعلان الوظيفة والمشاركة عبر التواصل الاجتماعي'
                    }
                  />
                  <span className="text-xs text-muted-foreground">
                    {form.includeMonthlyPackage !== false
                      ? lang === 'en'
                        ? 'Publicly displays monthly salary range'
                        : 'يظهر نطاق الراتب الشهري للعامة'
                      : lang === 'en'
                        ? 'Excluded — displays "Competitive / Undisclosed" publicly'
                        : 'مستبعد — يظهر "يُحدد بعد المقابلة" للعامة'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-notice">
                      {lang === 'en' ? 'Notice Period' : 'فترة الإشعار'}
                    </Label>
                    <Input
                      id="ej-notice"
                      list="ej-notice-presets"
                      maxLength={80}
                      value={form.noticePeriod}
                      onChange={(e) => setForm((p) => ({ ...p, noticePeriod: e.target.value }))}
                      placeholder={
                        lang === 'en'
                          ? 'e.g. Immediate / 15 Days / 30 Days Notice'
                          : 'مثال: فوري / 15 يوماً / 30 يوماً'
                      }
                    />
                    <datalist id="ej-notice-presets">
                      <option value="Immediate / Max 15 Days" />
                      <option value="15 – 30 Days" />
                      <option value="30 Days Notice" />
                      <option value="60 Days Notice" />
                      {getVisibleDropdownOptions(dropdowns.availabilityOptions).map((opt) => (
                        <option key={opt.id} value={lang === 'ar' ? opt.labelAr : opt.labelEn} />
                      ))}
                    </datalist>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ej-company-url">
                      {lang === 'en' ? 'Company Website URL' : 'رابط موقع الشركة'}
                    </Label>
                    <Input
                      id="ej-company-url"
                      type="url"
                      maxLength={300}
                      value={form.companyUrl}
                      onChange={(e) => setForm((p) => ({ ...p, companyUrl: e.target.value }))}
                      placeholder="https://yourcompany.com"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-desc">
                      {lang === 'en' ? 'Role Scope & Deliverables' : 'نطاق الدور والمهام'}
                    </Label>
                    <Textarea
                      id="ej-desc"
                      value={form.description}
                      onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                      placeholder={
                        lang === 'en'
                          ? 'Outline site responsibilities, daily deliverables, and reporting structure...'
                          : 'وضح المهام اليومية ومسؤوليات الموقع وهيكل التقارير...'
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-req">
                      {lang === 'en' ? 'Requirements & Qualifications' : 'المتطلبات والمؤهلات'}
                    </Label>
                    <Textarea
                      id="ej-req"
                      maxLength={1500}
                      value={form.requirements}
                      onChange={(e) => setForm((p) => ({ ...p, requirements: e.target.value }))}
                      placeholder={
                        lang === 'en'
                          ? 'Degree/diploma, years of experience, software/site tools, and safety certificates...'
                          : 'المؤهل العلمي، سنوات الخبرة، البرامج المطلوبة، وشهادات السلامة...'
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-benefits">
                      {lang === 'en' ? 'Benefits & Allowances' : 'المزايا والبدلات'}
                    </Label>
                    <Textarea
                      id="ej-benefits"
                      maxLength={800}
                      value={form.benefits}
                      onChange={(e) => setForm((p) => ({ ...p, benefits: e.target.value }))}
                      placeholder={
                        lang === 'en'
                          ? 'Medical & social insurance, site allowance, camp meals, annual bonus...'
                          : 'تأمين طبي واجتماعي، بدل موقع، إقامة أو انتقالات، ومكافآت...'
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ej-screen">
                      {lang === 'en' ? 'Applicant Screening Question' : 'سؤال فرز المتقدمين'}
                    </Label>
                    <Textarea
                      id="ej-screen"
                      value={form.screeningQuestion}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, screeningQuestion: e.target.value }))
                      }
                      placeholder={
                        lang === 'en'
                          ? 'e.g. Confirm valid OSHA 30 / NEBOSH certificate and notice period.'
                          : 'مثال: هل تحمل شهادة OSHA 30 سارية وما فترة الإشعار؟'
                      }
                    />
                  </div>
                </div>

                <details className="rounded-lg border border-border bg-secondary/20 p-4">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-semibold text-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Languages className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>
                        {lang === 'en'
                          ? 'Arabic Translation Fields (Optional)'
                          : 'بيانات الإعلان باللغة العربية (اختياري)'}
                      </span>
                    </span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {lang === 'en'
                        ? 'Auto-translated for visitors if left blank'
                        : 'تُترجم تلقائياً عند التصفح بالعربية إذا تُركت فارغة'}
                    </span>
                  </summary>

                  <div className="mt-4 space-y-4 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        {lang === 'en'
                          ? 'Provide exact Arabic wording or generate an AI translation draft from the English fields.'
                          : 'أدخل الصياغة العربية المعتمدة أو قم بتوليد ترجمة تلقائية من الحقول الإنجليزية.'}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={translatingToAr}
                        onClick={() => void handleAutoTranslateToArabic()}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>
                          {translatingToAr
                            ? lang === 'en'
                              ? 'Translating...'
                              : 'جاري الترجمة...'
                            : lang === 'en'
                              ? 'Auto-Translate to Arabic'
                              : 'ترجمة تلقائية للعربية'}
                        </span>
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="ej-title-ar">
                          {lang === 'en' ? 'Job Title (Arabic)' : 'المسمى الوظيفي (بالعربية)'}
                        </Label>
                        <Input
                          id="ej-title-ar"
                          dir="rtl"
                          maxLength={220}
                          value={form.titleAr ?? ''}
                          onChange={(e) => setForm((p) => ({ ...p, titleAr: e.target.value }))}
                          placeholder="مثال: مدير المشتريات"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ej-company-ar">
                          {lang === 'en' ? 'Company Name (Arabic)' : 'اسم الشركة (بالعربية)'}
                        </Label>
                        <Input
                          id="ej-company-ar"
                          dir="rtl"
                          maxLength={180}
                          value={form.companyNameAr ?? ''}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, companyNameAr: e.target.value }))
                          }
                          placeholder="مثال: مجموعة الشرق الأوسط للمقاولات"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ej-notice-ar">
                          {lang === 'en' ? 'Notice Period (Arabic)' : 'فترة الإشعار (بالعربية)'}
                        </Label>
                        <Input
                          id="ej-notice-ar"
                          dir="rtl"
                          maxLength={120}
                          value={form.noticePeriodAr ?? ''}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, noticePeriodAr: e.target.value }))
                          }
                          placeholder="مثال: 15 – 30 يوماً"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="ej-desc-ar">
                          {lang === 'en' ? 'Role Scope (Arabic)' : 'الدور الوظيفي (بالعربية)'}
                        </Label>
                        <Textarea
                          id="ej-desc-ar"
                          dir="rtl"
                          maxLength={2400}
                          value={form.descriptionAr ?? ''}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, descriptionAr: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ej-req-ar">
                          {lang === 'en' ? 'Requirements (Arabic)' : 'المتطلبات (بالعربية)'}
                        </Label>
                        <Textarea
                          id="ej-req-ar"
                          dir="rtl"
                          maxLength={1800}
                          value={form.requirementsAr ?? ''}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, requirementsAr: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="ej-benefits-ar">
                          {lang === 'en' ? 'Benefits (Arabic)' : 'المزايا (بالعربية)'}
                        </Label>
                        <Textarea
                          id="ej-benefits-ar"
                          dir="rtl"
                          maxLength={1000}
                          value={form.benefitsAr ?? ''}
                          onChange={(e) => setForm((p) => ({ ...p, benefitsAr: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ej-screen-ar">
                          {lang === 'en'
                            ? 'Screening Question (Arabic)'
                            : 'سؤال الفرز (بالعربية)'}
                        </Label>
                        <Textarea
                          id="ej-screen-ar"
                          dir="rtl"
                          maxLength={300}
                          value={form.screeningQuestionAr ?? ''}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, screeningQuestionAr: e.target.value }))
                          }
                        />
                      </div>
                    </div>
                  </div>
                </details>

                <div className="flex flex-wrap items-center gap-6 rounded-lg border border-border bg-secondary/40 p-3.5">
                  <Checkbox
                    id="ej-acc"
                    checked={form.accommodationProvided}
                    onChange={(v) => setForm((p) => ({ ...p, accommodationProvided: v }))}
                    label={lang === 'en' ? 'Accommodation provided' : 'توفير السكن'}
                  />
                  <Checkbox
                    id="ej-trans"
                    checked={form.transportProvided}
                    onChange={(v) => setForm((p) => ({ ...p, transportProvided: v }))}
                    label={lang === 'en' ? 'Site transport provided' : 'توفير المواصلات'}
                  />
                  <Checkbox
                    id="ej-urgent"
                    checked={form.isUrgent}
                    onChange={(v) => setForm((p) => ({ ...p, isUrgent: v }))}
                    label={lang === 'en' ? 'Mark Urgent' : 'تعيين كعاجل'}
                  />
                </div>

                <div className="space-y-4 rounded-lg border border-border bg-secondary/25 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {lang === 'en'
                          ? 'Social Media Share Image & Dimension Guide'
                          : 'صورة المشاركة على السوشيال ميديا ودليل المقاسات'}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {lang === 'en'
                          ? 'Choose whether social posts use an auto-generated QR Code Card or your own uploaded graphic.'
                          : 'اختر ما إذا كانت مشاركة الإعلان ستستخدم بطاقة رمز QR تلقائية أو صورة مخصصة من جهازك.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, shareImageMode: 'QR_CODE' }))}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          normalizeShareImageMode(form.shareImageMode) === 'QR_CODE'
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'QR Code Image' : 'صورة رمز QR'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, shareImageMode: 'CUSTOM_IMAGE' }))}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          normalizeShareImageMode(form.shareImageMode) === 'CUSTOM_IMAGE'
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Custom Upload Image' : 'صورة مخصصة'}</span>
                      </button>
                    </div>
                  </div>

                  {normalizeShareImageMode(form.shareImageMode) === 'QR_CODE' ? (
                    <div className="rounded-lg border border-border bg-card px-3.5 py-3 text-xs text-muted-foreground">
                      {lang === 'en'
                        ? 'QR Code mode automatically renders a branded 1080×1080 (Feed) or 1080×1920 (Story) card with a scannable UTM link to this job.'
                        : 'وضع رمز QR ينشئ تلقائياً بطاقة 1080×1080 أو 1080×1920 تحتوي على رمز مسح ضوئي مرتبط بهذه الوظيفة.'}
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          ref={shareImageInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.currentTarget.value = '';
                            void handleCustomShareImageUpload(file);
                          }}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={processingShareImage}
                            onClick={() => shareImageInputRef.current?.click()}
                          >
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {processingShareImage
                                ? lang === 'en'
                                  ? 'Processing Image...'
                                  : 'جاري معالجة الصورة...'
                                : form.shareImageUrl
                                  ? lang === 'en'
                                    ? 'Replace Custom Image'
                                    : 'تغيير الصورة'
                                  : lang === 'en'
                                    ? 'Upload Custom Image'
                                    : 'رفع صورة مخصصة'}
                            </span>
                          </Button>
                          {form.shareImageUrl && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setForm((p) => ({
                                  ...p,
                                  shareImageUrl: '',
                                  shareImageWidth: 0,
                                  shareImageHeight: 0,
                                }))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                              <span>{lang === 'en' ? 'Remove' : 'إزالة'}</span>
                            </Button>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {lang === 'en' ? 'PNG, JPG, WebP · Max 5 MB' : 'PNG أو JPG أو WebP · بحد أقصى 5 ميجابايت'}
                        </span>
                      </div>

                      {form.shareImageUrl ? (
                        (() => {
                          const assessment =
                            form.shareImageWidth && form.shareImageHeight
                              ? evaluateShareImageDimensions(
                                  form.shareImageWidth,
                                  form.shareImageHeight
                                )
                              : null;
                          return (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr] sm:items-center">
                              <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg border border-border bg-slate-950 p-2">
                                <img
                                  src={form.shareImageUrl}
                                  alt={form.title || 'Custom share graphic'}
                                  referrerPolicy="no-referrer"
                                  className="max-h-full max-w-full rounded object-contain"
                                />
                              </div>
                              <div className="space-y-1.5 text-xs">
                                <p className="font-semibold text-foreground">
                                  {lang === 'en' ? 'Uploaded Social Graphic' : 'صورة المشاركة المرفوعة'}
                                </p>
                                {assessment && (
                                  <p
                                    className={
                                      assessment.status === 'LOW_RES'
                                        ? 'text-amber-700 dark:text-amber-300'
                                        : 'text-emerald-700 dark:text-emerald-300'
                                    }
                                  >
                                    {lang === 'en' ? assessment.messageEn : assessment.messageAr}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {lang === 'en'
                            ? 'No custom image uploaded yet. Use the recommended dimensions below for sharp social previews.'
                            : 'لم يتم رفع صورة مخصصة بعد. راجع دليل المقاسات أدناه للحصول على أفضل جودة عرض.'}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="space-y-2 border-t border-border/70 pt-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Ruler className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>
                        {lang === 'en'
                          ? 'Recommended Social Image Dimension Guide'
                          : 'دليل المقاسات الموصى بها لصور التواصل الاجتماعي'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {SOCIAL_IMAGE_DIMENSION_GUIDES.map((guide) => (
                        <div
                          key={guide.id}
                          className="rounded-lg border border-border bg-card px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-foreground">
                              {lang === 'en' ? guide.titleEn : guide.titleAr}
                            </span>
                            <span className="font-mono text-[11px] font-medium tabular-nums text-primary">
                              {guide.aspectRatioLabel}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-foreground">
                            {guide.recommendedWidth} × {guide.recommendedHeight} px
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {lang === 'en' ? guide.platformsEn : guide.platformsAr}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {formError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    {formError}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {saving
                        ? lang === 'en'
                          ? 'Saving...'
                          : 'جاري الحفظ...'
                        : editingJob
                          ? lang === 'en'
                            ? 'Save Changes'
                            : 'حفظ التعديلات'
                          : lang === 'en'
                            ? 'Publish / Save Job Post'
                            : 'نشر / حفظ الوظيفة'}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {subTab === 'listings' && (
          <Card>
            <CardHeader>
              <CardTitle>
                {lang === 'en' ? 'Employer Job Listings' : 'قائمة وظائف الشركة'}
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Pause, publish, duplicate, edit, or archive listings directly in Firestore.'
                  : 'إدارة حالة الإعلانات وتكرارها وتعديلها مباشرة في Firestore.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {myJobs.length === 0 ? (
                <EmptyState
                  icon={<Plus className="h-5 w-5" aria-hidden="true" />}
                  title={
                    loadingData
                      ? lang === 'en'
                        ? 'Loading listings...'
                        : 'جاري التحميل...'
                      : lang === 'en'
                        ? 'No employer job posts yet'
                        : 'لا توجد وظائف منشورة بعد'
                  }
                  description={
                    lang === 'en'
                      ? 'Create your first job posting in the Post / Edit Job tab.'
                      : 'أنشئ أول إعلان وظيفي من تبويب نشر / تعديل.'
                  }
                  action={
                    <Button size="sm" onClick={() => setSubTab('editor')}>
                      {lang === 'en' ? 'Create Job Post' : 'إنشاء وظيفة'}
                    </Button>
                  }
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{lang === 'en' ? 'Title' : 'المسمى'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Location' : 'الموقع'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Salary' : 'الراتب'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Status' : 'الحالة'}</TableHead>
                      <TableHead>{lang === 'en' ? 'Actions' : 'الإجراءات'}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {myJobs.map((job) => {
                      const localizedRow = resolveLocalizedJob(
                        job,
                        lang,
                        translationsByJobId[job.id],
                        dropdowns.cities
                      );
                      return (
                      <TableRow key={job.id}>
                        <TableCell className="font-medium">{localizedRow.title}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {localizedRow.location}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {job.includeMonthlyPackage === false ? (
                            <span className="font-sans text-muted-foreground">
                              {formatPackageDisclosureLabel(job, lang, 'compact')}
                            </span>
                          ) : (
                            <>
                              {job.salaryMin.toLocaleString()}–{job.salaryMax.toLocaleString()}{' '}
                              {job.salaryCurrency}
                            </>
                          )}
                        </TableCell>
                        <TableCell>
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
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSharingJob(job)}
                              title={
                                lang === 'en'
                                  ? 'Share this job post on social media'
                                  : 'مشاركة هذه الوظيفة عبر وسائل التواصل'
                              }
                            >
                              <Share2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              <span>{lang === 'en' ? 'Share' : 'مشاركة'}</span>
                              {(sharesByJobId.get(job.id) ?? 0) > 0 && (
                                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                  ({sharesByJobId.get(job.id)})
                                </span>
                              )}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => handleEdit(job)}>
                              {lang === 'en' ? 'Edit' : 'تعديل'}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title={lang === 'en' ? 'Duplicate' : 'تكرار'}
                              onClick={() => handleDuplicate(job)}
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title={
                                job.status === 'PUBLISHED'
                                  ? lang === 'en'
                                    ? 'Pause'
                                    : 'إيقاف مؤقت'
                                  : lang === 'en'
                                    ? 'Publish'
                                    : 'نشر'
                              }
                              onClick={async () => {
                                const next: JobStatus =
                                  job.status === 'PUBLISHED' ? 'PAUSED' : 'PUBLISHED';
                                await updateJobStatus(job.id, next);
                                setMyJobs((prev) =>
                                  prev.map((j) => (j.id === job.id ? { ...j, status: next } : j))
                                );
                                onJobsChanged();
                              }}
                            >
                              {job.status === 'PUBLISHED' ? (
                                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title={lang === 'en' ? 'Delete' : 'حذف'}
                              onClick={async () => {
                                await deleteEmployerJob(job.id);
                                setMyJobs((prev) => prev.filter((j) => j.id !== job.id));
                                onJobsChanged();
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}

        {subTab === 'applicants' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {lang === 'en' ? 'Incoming Applicants' : 'طلبات التوظيف الواردة'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'Filter, batch-update pipeline stages, download stored CVs, or export to Excel.'
                        : 'تصفية المتقدمين وتحديث المراحل جماعياً وتنزيل السير الذاتية أو تصديرها إلى Excel.'}
                    </CardDescription>
                  </div>
                  {applicants.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const fileName = exportApplicantsToXlsx({
                          applications: filteredApplicants,
                          lang,
                        });
                        onPushToast({
                          tone: 'success',
                          title: lang === 'en' ? 'Applicants Exported' : 'تم تصدير المتقدمين',
                          message: `${fileName} · ${filteredApplicants.length}`,
                        });
                      }}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Export Excel (.xlsx)' : 'تصدير Excel'}</span>
                    </Button>
                  )}
                </div>

                {applicants.length > 0 && (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[200px] flex-1">
                        <Search
                          className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          inputSize="sm"
                          className="ps-8"
                          value={applicantQuery}
                          onChange={(e) => setApplicantQuery(e.target.value)}
                          placeholder={
                            lang === 'en'
                              ? 'Search applicant, job, email, or UTM...'
                              : 'ابحث باسم المتقدم أو الوظيفة...'
                          }
                        />
                      </div>
                      <Select
                        inputSize="sm"
                        className="w-44"
                        value={applicantStageFilter}
                        onChange={(e) => setApplicantStageFilter(e.target.value)}
                      >
                        <option value="ALL">
                          {lang === 'en' ? 'All Stages' : 'جميع المراحل'}
                        </option>
                        {BULK_APPLICATION_STAGE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {lang === 'ar' ? opt.labelAr : opt.labelEn}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const visibleIds = filteredApplicants.map((a) => a.id);
                            const allSelected =
                              visibleIds.length > 0 &&
                              visibleIds.every((id) => selectedApplicantIds.includes(id));
                            setSelectedApplicantIds(allSelected ? [] : visibleIds);
                          }}
                        >
                          {filteredApplicants.length > 0 &&
                          filteredApplicants.every((a) => selectedApplicantIds.includes(a.id))
                            ? lang === 'en'
                              ? 'Clear Selection'
                              : 'إلغاء التحديد'
                            : lang === 'en'
                              ? `Select All (${filteredApplicants.length})`
                              : `تحديد الكل (${filteredApplicants.length})`}
                        </Button>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {selectedApplicantIds.length} {lang === 'en' ? 'selected' : 'محدد'}
                        </span>
                      </div>

                      {selectedApplicantIds.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Select
                            inputSize="sm"
                            className="w-40"
                            value={bulkStageTarget}
                            onChange={(e) =>
                              setBulkStageTarget(e.target.value as ApplicationStatus)
                            }
                          >
                            {BULK_APPLICATION_STAGE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {lang === 'ar' ? opt.labelAr : opt.labelEn}
                              </option>
                            ))}
                          </Select>
                          <Button
                            size="sm"
                            disabled={applyingBulkStage}
                            onClick={() => void handleBulkStageUpdate()}
                          >
                            {applyingBulkStage
                              ? lang === 'en'
                                ? 'Updating...'
                                : 'جارٍ التحديث...'
                              : lang === 'en'
                                ? 'Apply Bulk Stage'
                                : 'تطبيق التحديث الجماعي'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {applicants.length === 0 ? (
                  <EmptyState
                    icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
                    title={lang === 'en' ? 'No applications received yet' : 'لا توجد طلبات بعد'}
                    description={
                      lang === 'en'
                        ? 'Applications submitted to your published postings appear here in real time.'
                        : 'الطلبات المقدمة لوظائفك المنشورة ستظهر هنا مباشرة.'
                    }
                  />
                ) : filteredApplicants.length === 0 ? (
                  <EmptyState
                    icon={<Search className="h-5 w-5" aria-hidden="true" />}
                    title={lang === 'en' ? 'No matching applicants' : 'لا يوجد متقدمون مطابقون'}
                    description={
                      lang === 'en'
                        ? 'Try clearing your search query or stage filter above.'
                        : 'جرّب مسح نص البحث أو تغيير تصفية المرحلة.'
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {filteredApplicants.map((app) => {
                      const isChecked = selectedApplicantIds.includes(app.id);
                      return (
                        <div
                          key={app.id}
                          className={`rounded-lg border p-4 space-y-2 transition-colors ${
                            isChecked ? 'border-primary bg-primary/5' : 'border-border'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-start gap-2.5">
                              <div className="pt-1">
                                <Checkbox
                                  ariaLabel={`Select ${app.applicantName}`}
                                  checked={isChecked}
                                  onChange={() => toggleApplicantSelection(app.id)}
                                />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-foreground">
                                  {app.applicantName} ·{' '}
                                  <span className="text-xs font-normal text-muted-foreground">
                                    {app.jobTitle}
                                  </span>
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {app.applicantSpecialization} · Expected{' '}
                                  {app.expectedSalary.toLocaleString()} L.E. · utm_source=
                                  {app.utmSource}
                                  {app.resumeFileName ? ` · CV: ${app.resumeFileName}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {app.resumeId && app.hasStoredFile && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={downloadingCvAppId === app.id}
                                  onClick={async () => {
                                    if (!app.resumeId) return;
                                    setDownloadingCvAppId(app.id);
                                    try {
                                      const res = await downloadResumeBinaryFile({
                                        resumeId: app.resumeId,
                                        fileName: app.resumeFileName,
                                      });
                                      onPushToast({
                                        tone: 'success',
                                        title:
                                          lang === 'en'
                                            ? 'Candidate CV Downloaded'
                                            : 'تم تنزيل السيرة الذاتية',
                                        message: `${res.fileName}`,
                                      });
                                    } catch (err) {
                                      onPushToast({
                                        tone: 'warning',
                                        title:
                                          lang === 'en' ? 'CV Download Failed' : 'تعذر تنزيل السيرة',
                                        message:
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to download candidate CV.',
                                      });
                                    } finally {
                                      setDownloadingCvAppId(null);
                                    }
                                  }}
                                >
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{lang === 'en' ? 'Download CV' : 'تنزيل CV'}</span>
                                </Button>
                              )}

                              <Select
                                inputSize="sm"
                                className="w-40"
                                value={app.status}
                                onChange={async (e) => {
                                  const nextStatus = e.target.value as ApplicationStatus;
                                  if (!user?.uid || app.status === nextStatus) return;
                                  const outcome = await updateApplicationStatus(app.id, nextStatus, {
                                    application: app,
                                    actorUid: user.uid,
                                    actorName:
                                      userDoc?.displayName ||
                                      user.displayName ||
                                      user.email ||
                                      'Employer',
                                    locale: lang,
                                  });
                                  setApplicants((prev) =>
                                    prev.map((a) =>
                                      a.id === app.id ? { ...a, status: nextStatus } : a
                                    )
                                  );
                                  if (typeof window !== 'undefined') {
                                    window.dispatchEvent(
                                      new CustomEvent('buildhire:notifications-updated')
                                    );
                                  }
                                  const emailSummary = formatNotificationOutcomeSummary(
                                    outcome,
                                    lang
                                  );
                                  onPushToast({
                                    tone: 'success',
                                    title: lang === 'en' ? 'Status updated' : 'تم تحديث الحالة',
                                    message: emailSummary
                                      ? `${app.applicantName} · ${nextStatus} — ${emailSummary}`
                                      : `${app.applicantName} · ${nextStatus}`,
                                  });
                                }}
                              >
                                <option value="SUBMITTED">SUBMITTED</option>
                                <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                                <option value="SHORTLISTED">SHORTLISTED</option>
                                <option value="INTERVIEW">INTERVIEW</option>
                                <option value="HIRED">HIRED</option>
                                <option value="REJECTED">REJECTED</option>
                              </Select>
                            </div>
                          </div>
                          {app.coverNote && (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {app.coverNote}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {lang === 'en' ? 'UTM Share Attribution' : 'تحليلات المشاركة UTM'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Platform share volume recorded across your listings.'
                    : 'توزيع المشاركات حسب المنصة الاجتماعية.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {utmBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {lang === 'en'
                      ? 'Share any of your published postings via SocialShareStudio to track platform performance.'
                      : 'شارك أي وظيفة لتسجيل إحصائيات المنصات الاجتماعية هنا.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {utmBreakdown.map(([platform, count]) => (
                      <div
                        key={platform}
                        className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-foreground">{platform}</span>
                        <span className="font-mono font-semibold tabular-nums text-primary">
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </ProtectedRoute>

      <ShareJobDialog
        lang={lang}
        job={sharingJob}
        onClose={() => setSharingJob(null)}
        onPushToast={onPushToast}
        onShareLogged={() => void refreshShareEvents()}
        onJobUpdated={(updatedJob) => {
          setSharingJob(updatedJob);
          setMyJobs((prev) => prev.map((j) => (j.id === updatedJob.id ? updatedJob : j)));
          if (editingJob?.id === updatedJob.id) {
            setEditingJob(updatedJob);
            setForm((prev) => ({
              ...prev,
              shareImageMode: normalizeShareImageMode(updatedJob.shareImageMode),
              shareImageUrl: sanitizeShareImageUrl(updatedJob.shareImageUrl),
              shareImageWidth: updatedJob.shareImageWidth || 0,
              shareImageHeight: updatedJob.shareImageHeight || 0,
            }));
          }
          onJobsChanged();
        }}
      />
    </section>
  );
}
