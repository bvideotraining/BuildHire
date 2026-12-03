import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Copy, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { getEgyptCityLabel } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import {
  deleteEmployerJob,
  fetchEmployerApplications,
  fetchEmployerJobs,
  fetchShareEventsForOwner,
  sanitizeCompanyUrl,
  saveEmployerJob,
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

  const loadEmployerWorkspace = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    if (effectiveRole !== 'EMPLOYER' && effectiveRole !== 'ADMIN') return;

    setLoadingData(true);
    try {
      const [jobsList, appsList, sharesList] = await Promise.all([
        fetchEmployerJobs(user.uid),
        fetchEmployerApplications(user.uid),
        fetchShareEventsForOwner(user.uid),
      ]);
      setMyJobs(jobsList);
      setApplicants(appsList);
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

  const utmBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of shareEvents) {
      counts.set(ev.platform, (counts.get(ev.platform) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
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
    });
    setSubTab('editor');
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
                        : `تعديل: ${editingJob.title}`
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
                    {myJobs.map((job) => (
                      <TableRow key={job.id}>
                        <TableCell className="font-medium">{job.title}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {getDropdownOptionLabel(
                            dropdowns.cities,
                            job.siteLocation,
                            lang,
                            getEgyptCityLabel(job.siteLocation, lang)
                          )}
                          , {lang === 'en' ? 'Egypt' : 'مصر'}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {job.salaryMin.toLocaleString()}–{job.salaryMax.toLocaleString()} {job.salaryCurrency}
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
                    ))}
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
                <CardTitle>
                  {lang === 'en' ? 'Incoming Applicants' : 'طلبات التوظيف الواردة'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Review candidate notes, UTM sources, and advance application stages.'
                    : 'مراجعة ملاحظات المتقدمين ومصادر التقديم وتحديث حالة الطلب.'}
                </CardDescription>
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
                ) : (
                  <div className="space-y-3">
                    {applicants.map((app) => (
                      <div
                        key={app.id}
                        className="rounded-lg border border-border p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {app.applicantName} ·{' '}
                              <span className="text-xs font-normal text-muted-foreground">
                                {app.jobTitle}
                              </span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {app.applicantSpecialization} · Expected {app.expectedSalary.toLocaleString()} L.E. ·
                              utm_source={app.utmSource}
                            </p>
                          </div>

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
                        {app.coverNote && (
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {app.coverNote}
                          </p>
                        )}
                      </div>
                    ))}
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
    </section>
  );
}
