import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  FileSpreadsheet,
  FolderSearch,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  fetchEmployerJobs,
  fetchPublishedJobs,
  type JobDoc,
} from '../../lib/jobsFirestore';
import {
  buildInterviewInputFromExtractedResume,
  buildInterviewJobTitleOptions,
  computeInterviewStatusDistribution,
  createBulkInterviewMonitorsFromExtractions,
  createManualInterviewMonitor,
  deleteInterviewMonitor,
  fetchInterviewMonitors,
  filterExtractedResumesForMonitor,
  filterInterviewMonitors,
  formatExtractedResumeArea,
  INTERVIEW_CHANNEL_OPTIONS,
  INTERVIEW_DECISION_OPTIONS,
  INTERVIEW_STAGE_OPTIONS,
  isExtractedResumeAlreadyInMonitor,
  syncAllInterviewSalarySummariesForMonitors,
  syncApplicationsToInterviewMonitor,
  updateInterviewMonitor,
  type InterviewChannelStatus,
  type InterviewDecision,
  type InterviewMonitorDoc,
  type InterviewMonitorInput,
  type InterviewRecruitingStage,
  type InterviewStatusDistributionPoint,
} from '../../lib/interviewMonitorFirestore';
import { fetchResumeBankExtractions } from '../../lib/resumeBankFirestore';
import type { ResumeBankExtractionRow, ResumeBankSourceSection } from '../../lib/resumeBankSheet';
import { exportInterviewMonitorsToXlsx } from '../../lib/interviewMonitorExport';
import { resolveCategorySlugForMonitor } from '../../lib/salaryFilter';
import {
  buildGoogleCalendarUrl,
  downloadInterviewIcsFile,
} from '../../lib/calendarInvite';
import { CategorySalaryTrendsChart } from '../phase5/CategorySalaryTrendsChart';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatusMarker,
} from '../ui/card';
import {
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type ToastItem,
} from '../ui/feedback-data';
import { Input, Label, Select, Textarea } from '../ui/form-controls';

interface InterviewMonitorProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
  onManageJobTitles?: () => void;
}

const EMPTY_FORM: InterviewMonitorInput = {
  candidateName: '',
  jobId: '',
  jobTitle: '',
  categorySlug: '',
  area: '',
  mobileNo: '',
  currentStatus: 'Call',
  stage: 'SCREENING_PASSED',
  currentSalary: 0,
  expectedSalary: 0,
  interviewDate: '',
  interviewTime: '',
  decision: 'PENDING',
  notes: '',
};

function formatTelHref(rawPhone: string): string | null {
  const cleaned = rawPhone.replace(/[^\d+]/g, '');
  return cleaned.replace(/\D/g, '').length >= 6 ? `tel:${cleaned}` : null;
}

function formatWhatsappHref(rawPhone: string): string | null {
  let digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 6) return null;
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `2${digits}`;
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  return `https://wa.me/${digits}`;
}

function StatusDistributionTooltip({
  active,
  payload,
  lang,
}: {
  active?: boolean;
  payload?: Array<{ payload?: InterviewStatusDistributionPoint }>;
  lang: Lang;
}) {
  const item = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!item) return null;

  return (
    <div className="min-w-[170px] rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-50 shadow-md">
      <div className="flex items-center gap-2 font-semibold text-white">
        <span
          className="inline-block h-2.5 w-2.5 rounded-xs"
          style={{ backgroundColor: item.fill }}
          aria-hidden="true"
        />
        <span>{lang === 'ar' ? item.labelAr : item.labelEn}</span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-slate-700/80 pt-1.5 font-mono tabular-nums">
        <span className="text-slate-300">{lang === 'en' ? 'Applicants:' : 'المتقدمون:'}</span>
        <span className="font-semibold text-white">
          {item.count} ({item.percentage}%)
        </span>
      </div>
    </div>
  );
}

function InterviewMonitorInner({
  lang,
  onPushToast,
  onManageJobTitles,
}: {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onManageJobTitles?: () => void;
}) {
  const { user, isAdmin } = useAuth();
  const { dropdowns } = useSiteConfig();

  const [monitors, setMonitors] = useState<InterviewMonitorDoc[]>([]);
  const [jobs, setJobs] = useState<JobDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [analyticsTab, setAnalyticsTab] = useState<'status' | 'salary'>('status');

  const categoryMetaOptions = useMemo(
    () =>
      dropdowns.categories.map((cat) => ({
        slug: cat.value,
        nameEn: cat.labelEn,
        nameAr: cat.labelAr,
      })),
    [dropdowns.categories]
  );

  // Filters
  const [stageFilter, setStageFilter] = useState<'ALL' | InterviewRecruitingStage>('ALL');
  const [channelFilter, setChannelFilter] = useState<'ALL' | InterviewChannelStatus>('ALL');
  const [jobTitleFilter, setJobTitleFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<InterviewMonitorDoc | null>(null);
  const [addSourceMode, setAddSourceMode] = useState<'manual' | 'single_bank' | 'bulk_bank'>('manual');
  const [form, setForm] = useState<InterviewMonitorInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [showSalaryAndNotes, setShowSalaryAndNotes] = useState(false);

  // Resume Bank extraction picker state (used inside Add modal)
  const [bankRows, setBankRows] = useState<ResumeBankExtractionRow[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [bankSearch, setBankSearch] = useState('');
  const [bankSectionFilter, setBankSectionFilter] = useState<'ALL' | ResumeBankSourceSection>('ALL');
  const [hideAlreadyAddedBank, setHideAlreadyAddedBank] = useState(false);
  const [selectedSingleBankId, setSelectedSingleBankId] = useState<string | null>(null);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([]);
  const [bulkPreferExtractedJobTitle, setBulkPreferExtractedJobTitle] = useState(true);
  const [bulkSkipDuplicates, setBulkSkipDuplicates] = useState(true);

  const jobOptions = useMemo(
    () =>
      buildInterviewJobTitleOptions({
        cmsJobTitles: dropdowns.interviewJobTitles,
        jobs,
        lang,
      }),
    [dropdowns.interviewJobTitles, jobs, lang]
  );

  const loadMonitorData = useCallback(
    async (runBackfill = true) => {
      if (!user?.uid) return;
      setLoading(true);
      try {
        const [publishedJobs, employerJobs, currentMonitors] = await Promise.all([
          fetchPublishedJobs().catch(() => [] as JobDoc[]),
          fetchEmployerJobs(user.uid).catch(() => [] as JobDoc[]),
          fetchInterviewMonitors(user.uid, isAdmin),
        ]);

        const mergedJobsMap = new Map<string, JobDoc>();
        for (const j of [...employerJobs, ...publishedJobs]) {
          if (!mergedJobsMap.has(j.id)) mergedJobsMap.set(j.id, j);
        }
        const mergedJobs = Array.from(mergedJobsMap.values());
        setJobs(mergedJobs);

        let finalMonitors = currentMonitors;
        if (runBackfill) {
          const jobLocationById = new Map(mergedJobs.map((j) => [j.id, j.siteLocation]));
          const backfilled = await syncApplicationsToInterviewMonitor({
            uid: user.uid,
            isAdmin,
            existingMonitors: currentMonitors,
            jobLocationById,
          });
          if (backfilled.length > 0) {
            finalMonitors = await fetchInterviewMonitors(user.uid, isAdmin);
          }
        }
        setMonitors(finalMonitors);
        if (finalMonitors.some((m) => m.currentSalary > 0 || m.expectedSalary > 0)) {
          void syncAllInterviewSalarySummariesForMonitors({
            actorUid: user.uid,
            isAdmin,
            monitors: finalMonitors,
            jobs: mergedJobs,
            categories: categoryMetaOptions,
          });
        }
      } catch (err) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Interview Monitor load notice' : 'تنبيه تحميل متابعة المقابلات',
          message: err instanceof Error ? err.message : 'Could not fetch interview records.',
        });
      } finally {
        setLoading(false);
      }
    },
    [user?.uid, isAdmin, lang, onPushToast, categoryMetaOptions]
  );

  useEffect(() => {
    void loadMonitorData(true);
  }, [loadMonitorData]);

  useEffect(() => {
    const handleExternalUpdate = () => {
      void loadMonitorData(false);
    };
    window.addEventListener('buildhire:interviews-updated', handleExternalUpdate);
    return () => window.removeEventListener('buildhire:interviews-updated', handleExternalUpdate);
  }, [loadMonitorData]);

  const handleManualSync = async () => {
    if (!user?.uid) return;
    setSyncing(true);
    try {
      const jobLocationById = new Map(jobs.map((j) => [j.id, j.siteLocation]));
      const existing = await fetchInterviewMonitors(user.uid, isAdmin);
      const added = await syncApplicationsToInterviewMonitor({
        uid: user.uid,
        isAdmin,
        existingMonitors: existing,
        jobLocationById,
      });
      await loadMonitorData(false);
      onPushToast({
        tone: added.length > 0 ? 'success' : 'info',
        title:
          lang === 'en'
            ? added.length > 0
              ? `Synced ${added.length} web applicant(s)`
              : 'All web applicants up to date'
            : added.length > 0
              ? `تمت مزامنة ${added.length} متقدم من الموقع`
              : 'جميع المتقدمين محدثون بالفعل',
        message:
          lang === 'en'
            ? 'Every web application automatically feeds the post-screening monitor.'
            : 'تُضاف طلبات التقديم من الموقع تلقائياً لجدول المتابعة.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const loadResumeBankPickerRows = useCallback(async () => {
    setBankLoading(true);
    setBankError(null);
    try {
      const rows = await fetchResumeBankExtractions();
      setBankRows(rows);
    } catch (err) {
      setBankError(
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Could not load extracted resumes from Resume Bank.'
            : 'تعذر تحميل السير الذاتية المستخرجة من بنك السير الذاتية.'
      );
    } finally {
      setBankLoading(false);
    }
  }, [lang]);

  const openAddModal = () => {
    const defaultJob = jobOptions[0];
    const matchedJobObj = defaultJob ? jobs.find((j) => j.id === defaultJob.id) : undefined;
    setEditingDoc(null);
    setAddSourceMode('manual');
    setSelectedSingleBankId(null);
    setBulkSelectedIds([]);
    setBankSearch('');
    setBankSectionFilter('ALL');
    setHideAlreadyAddedBank(false);
    setBulkPreferExtractedJobTitle(true);
    setBulkSkipDuplicates(true);
    setForm({
      ...EMPTY_FORM,
      jobId: defaultJob?.id ?? '',
      jobTitle: defaultJob?.title ?? '',
      categorySlug: matchedJobObj?.categorySlug ?? defaultJob?.categorySlug ?? '',
      area: defaultJob?.location ?? '',
    });
    setShowSalaryAndNotes(false);
    setFormError(null);
    setModalOpen(true);
    void loadResumeBankPickerRows();
  };

  const openEditModal = (docItem: InterviewMonitorDoc) => {
    setEditingDoc(docItem);
    setAddSourceMode('manual');
    setSelectedSingleBankId(null);
    setBulkSelectedIds([]);
    setForm({
      candidateName: docItem.candidateName,
      jobId: docItem.jobId,
      jobTitle: docItem.jobTitle,
      categorySlug:
        docItem.categorySlug ||
        resolveCategorySlugForMonitor(docItem, jobs, categoryMetaOptions),
      area: docItem.area,
      mobileNo: docItem.mobileNo,
      currentStatus: docItem.currentStatus,
      stage: docItem.stage,
      currentSalary: docItem.currentSalary,
      expectedSalary: docItem.expectedSalary,
      interviewDate: docItem.interviewDate,
      interviewTime: docItem.interviewTime,
      decision: docItem.decision,
      notes: docItem.notes,
    });
    setShowSalaryAndNotes(
      Boolean(docItem.currentSalary || docItem.expectedSalary || docItem.notes?.trim())
    );
    setFormError(null);
    setModalOpen(true);
  };

  const handleSelectSingleBankApplicant = (row: ResumeBankExtractionRow) => {
    setSelectedSingleBankId(row.id);
    setFormError(null);
    setForm((prev) => {
      const next = buildInterviewInputFromExtractedResume(row, {
        jobId: prev.jobId,
        jobTitle: prev.jobTitle,
        area: prev.area,
        currentStatus: prev.currentStatus,
        stage: prev.stage,
        currentSalary: prev.currentSalary,
        expectedSalary: prev.expectedSalary,
        interviewDate: prev.interviewDate,
        interviewTime: prev.interviewTime,
        decision: prev.decision,
        preferExtractedJobTitle: true,
        jobOptions,
      });
      return {
        ...next,
        categorySlug: resolveCategorySlugForMonitor(next, jobs, categoryMetaOptions),
      };
    });
  };

  const toggleBulkBankSelection = (rowId: string) => {
    setFormError(null);
    setBulkSelectedIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
    );
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    setFormError(null);

    if (!editingDoc && addSourceMode === 'bulk_bank') {
      const selectedRows = bankRows.filter((row) => bulkSelectedIds.includes(row.id));
      if (selectedRows.length === 0) {
        setFormError(
          lang === 'en'
            ? 'Select at least one extracted applicant from the Resume Bank list.'
            : 'يرجى تحديد متقدم واحد على الأقل من قائمة بنك السير الذاتية.'
        );
        return;
      }

      if (!bulkPreferExtractedJobTitle && (!form.jobTitle.trim() || form.jobTitle.trim().length < 2)) {
        setFormError(
          lang === 'en'
            ? 'Select a target job title or enable extracted job titles.'
            : 'يرجى اختيار المسمى الوظيفي المستهدف أو تفعيل استخدام المسمى المستخرج.'
        );
        return;
      }

      setSavingForm(true);
      try {
        const result = await createBulkInterviewMonitorsFromExtractions({
          employerUid: user.uid,
          rows: selectedRows,
          defaults: {
            jobId: form.jobId,
            jobTitle: form.jobTitle,
            area: form.area,
            currentStatus: form.currentStatus,
            stage: form.stage,
            currentSalary: form.currentSalary,
            expectedSalary: form.expectedSalary,
            interviewDate: form.interviewDate,
            interviewTime: form.interviewTime,
            decision: form.decision,
            notes: form.notes,
            preferExtractedJobTitle: bulkPreferExtractedJobTitle,
            jobOptions,
          },
          existingMonitors: monitors,
          skipDuplicates: bulkSkipDuplicates,
        });

        if (result.created.length === 0) {
          setFormError(
            lang === 'en'
              ? 'All selected applicants are already tracked in Interview Monitor. Uncheck "Skip already added" to add them again.'
              : 'كل المتقدمين المحددين موجودون بالفعل في متابعة المقابلات. ألغِ تفعيل خيار تخطي المضافين لإضافتهم مجدداً.'
          );
          return;
        }

        const nextMonitors = [...result.created, ...monitors];
        setMonitors(nextMonitors);
        void syncAllInterviewSalarySummariesForMonitors({
          actorUid: user.uid,
          isAdmin,
          monitors: nextMonitors,
          jobs,
          categories: categoryMetaOptions,
        });
        onPushToast({
          tone: 'success',
          title:
            lang === 'en'
              ? `Added ${result.created.length} applicant(s) from Resume Bank`
              : `تمت إضافة ${result.created.length} متقدم من بنك السير الذاتية`,
          message:
            result.skippedDuplicateIds.length > 0
              ? lang === 'en'
                ? `${result.skippedDuplicateIds.length} duplicate(s) skipped.`
                : `تم تخطي ${result.skippedDuplicateIds.length} سجل مكرر.`
              : result.created
                  .slice(0, 3)
                  .map((c) => c.candidateName)
                  .join(' · '),
        });
        setModalOpen(false);
      } catch (err) {
        setFormError(
          err instanceof Error ? err.message : 'Unable to save bulk applicants to Firestore.'
        );
      } finally {
        setSavingForm(false);
      }
      return;
    }

    if (!form.candidateName.trim()) {
      setFormError(
        lang === 'en' ? 'Applicant name is required.' : 'يرجى إدخال اسم المتقدم.'
      );
      return;
    }
    if (!form.jobTitle.trim() || form.jobTitle.trim().length < 2) {
      setFormError(
        lang === 'en' ? 'Please choose a job title from the list.' : 'يرجى اختيار المسمى الوظيفي.'
      );
      return;
    }

    setSavingForm(true);
    try {
      if (editingDoc) {
        const updated = await updateInterviewMonitor(editingDoc.id, editingDoc, form);
        const nextMonitors = monitors.map((m) => (m.id === editingDoc.id ? updated : m));
        setMonitors(nextMonitors);
        void syncAllInterviewSalarySummariesForMonitors({
          actorUid: user.uid,
          isAdmin,
          monitors: nextMonitors,
          jobs,
          categories: categoryMetaOptions,
        });
        onPushToast({
          tone: 'success',
          title: lang === 'en' ? 'Interview record updated' : 'تم تحديث بيانات المقابلة',
          message: `${updated.candidateName} · ${updated.jobTitle}`,
        });
      } else {
        const created = await createManualInterviewMonitor(
          user.uid,
          form,
          addSourceMode === 'single_bank' && selectedSingleBankId
            ? { applicantUid: selectedSingleBankId }
            : undefined
        );
        const nextMonitors = [created, ...monitors];
        setMonitors(nextMonitors);
        void syncAllInterviewSalarySummariesForMonitors({
          actorUid: user.uid,
          isAdmin,
          monitors: nextMonitors,
          jobs,
          categories: categoryMetaOptions,
        });
        onPushToast({
          tone: 'success',
          title: lang === 'en' ? 'Applicant added to Interview Monitor' : 'تمت إضافة المتقدم للمتابعة',
          message: `${created.candidateName} · ${created.jobTitle}`,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save interview record to Firestore.'
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleQuickPatch = async (
    docItem: InterviewMonitorDoc,
    patch: Partial<InterviewMonitorInput>,
    toastTitle: string
  ) => {
    setBusyId(docItem.id);
    try {
      const updated = await updateInterviewMonitor(docItem.id, docItem, patch);
      const nextMonitors = monitors.map((m) => (m.id === docItem.id ? updated : m));
      setMonitors(nextMonitors);
      if (user?.uid) {
        void syncAllInterviewSalarySummariesForMonitors({
          actorUid: user.uid,
          isAdmin,
          monitors: nextMonitors,
          jobs,
          categories: categoryMetaOptions,
        });
      }
      onPushToast({
        tone: updated.decision === 'HIRED' || updated.stage === 'HIRED' ? 'success' : 'info',
        title: toastTitle,
        message: `${updated.candidateName} · ${updated.jobTitle}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Update failed' : 'فشل التحديث',
        message: err instanceof Error ? err.message : 'Could not update interview record.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (docItem: InterviewMonitorDoc) => {
    setBusyId(docItem.id);
    try {
      await deleteInterviewMonitor(docItem.id);
      const nextMonitors = monitors.filter((m) => m.id !== docItem.id);
      setMonitors(nextMonitors);
      if (user?.uid) {
        void syncAllInterviewSalarySummariesForMonitors({
          actorUid: user.uid,
          isAdmin,
          monitors: nextMonitors,
          jobs,
          categories: categoryMetaOptions,
        });
      }
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Record removed' : 'تم حذف السجل',
        message: docItem.candidateName,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Could not delete record.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const stageCounts = useMemo(() => {
    const counts = new Map<InterviewRecruitingStage, number>();
    INTERVIEW_STAGE_OPTIONS.forEach((s) => counts.set(s.value, 0));
    monitors.forEach((m) => {
      counts.set(m.stage, (counts.get(m.stage) ?? 0) + 1);
    });
    return counts;
  }, [monitors]);

  const distinctJobTitles = useMemo(() => {
    const titleMap = new Map<string, string>();
    jobOptions.forEach((opt) => {
      const clean = opt.title.trim();
      if (clean && !titleMap.has(clean.toLowerCase())) {
        titleMap.set(clean.toLowerCase(), clean);
      }
    });
    monitors.forEach((m) => {
      const clean = (m.jobTitle || '').trim();
      if (clean && !titleMap.has(clean.toLowerCase())) {
        titleMap.set(clean.toLowerCase(), clean);
      }
    });
    return Array.from(titleMap.values()).sort((a, b) => a.localeCompare(b));
  }, [jobOptions, monitors]);

  const filteredMonitors = useMemo(
    () =>
      filterInterviewMonitors(monitors, {
        stageFilter,
        channelFilter,
        jobTitleFilter,
        dateFrom,
        dateTo,
        searchQuery,
      }),
    [monitors, stageFilter, channelFilter, jobTitleFilter, dateFrom, dateTo, searchQuery]
  );

  const hasActiveFilters =
    stageFilter !== 'ALL' ||
    channelFilter !== 'ALL' ||
    jobTitleFilter !== 'ALL' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(searchQuery.trim());

  const handleResetFilters = () => {
    setStageFilter('ALL');
    setChannelFilter('ALL');
    setJobTitleFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  };

  const handleExportXlsx = () => {
    if (filteredMonitors.length === 0) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'No matching interview records' : 'لا توجد بيانات مطابقة للتصدير',
        message:
          lang === 'en'
            ? 'Adjust the date range, job title, or search filter before exporting.'
            : 'يرجى تعديل نطاق التاريخ أو المسمى الوظيفي قبل التصدير.',
      });
      return;
    }
    const { filename, rowCount } = exportInterviewMonitorsToXlsx({
      monitors: filteredMonitors,
      lang,
      jobTitleFilter,
      channelFilter,
      dateFrom,
      dateTo,
    });
    onPushToast({
      tone: 'success',
      title: lang === 'en' ? 'Excel report exported' : 'تم تصدير ملف الإكسل',
      message:
        lang === 'en'
          ? `Downloaded ${rowCount} record(s) to ${filename}`
          : `تم تنزيل ${rowCount} سجل إلى ${filename}`,
    });
  };

  const summaryCounts = useMemo(() => {
    let webApp = 0;
    let manual = 0;
    let scheduled = 0;
    let hired = 0;
    for (const m of monitors) {
      if (m.sourceType === 'WEB_APP') webApp += 1;
      else manual += 1;
      if (m.interviewDate) scheduled += 1;
      if (m.stage === 'HIRED' || m.decision === 'HIRED') hired += 1;
    }
    return { webApp, manual, scheduled, hired };
  }, [monitors]);

  const statusDistribution = useMemo(
    () => computeInterviewStatusDistribution(monitors),
    [monitors]
  );

  const selectJobTitleOptions = useMemo(() => {
    const list = [...jobOptions];
    if (
      form.jobTitle &&
      !list.some((o) => o.title.toLowerCase() === form.jobTitle.trim().toLowerCase())
    ) {
      list.unshift({
        id: form.jobId || 'custom',
        title: form.jobTitle.trim(),
        location: form.area,
        categorySlug: form.categorySlug,
      });
    }
    return list;
  }, [jobOptions, form.jobTitle, form.jobId, form.area, form.categorySlug]);

  const filteredBankRows = useMemo(
    () =>
      filterExtractedResumesForMonitor(bankRows, {
        searchQuery: bankSearch,
        sourceSection: bankSectionFilter,
        hideAlreadyAdded: hideAlreadyAddedBank,
        existingMonitors: monitors,
      }),
    [bankRows, bankSearch, bankSectionFilter, hideAlreadyAddedBank, monitors]
  );

  const selectedBulkRows = useMemo(
    () => bankRows.filter((row) => bulkSelectedIds.includes(row.id)),
    [bankRows, bulkSelectedIds]
  );

  const bulkDuplicateCount = useMemo(
    () =>
      selectedBulkRows.filter((row) => isExtractedResumeAlreadyInMonitor(row, monitors)).length,
    [selectedBulkRows, monitors]
  );

  const bulkEffectiveCount = bulkSkipDuplicates
    ? Math.max(0, selectedBulkRows.length - bulkDuplicateCount)
    : selectedBulkRows.length;

  const selectedSingleBankRow = useMemo(
    () => bankRows.find((row) => row.id === selectedSingleBankId) ?? null,
    [bankRows, selectedSingleBankId]
  );

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'Post-Screening Interview Monitor'
                  : 'متابعة المقابلات ومراحل ما بعد الفرز'}
              </span>
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Automatically tracks every applicant who applies on the web app and lets employers add external candidates manually across all post-screening recruiting stages.'
                : 'يُضيف تلقائياً كل متقدم عبر الموقع ويتيح لصاحب العمل إضافة مرشحين يدوياً ومتابعة مراحل المقابلات والقرارات والمرتبات.'}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || filteredMonitors.length === 0}
              onClick={handleExportXlsx}
              title={
                lang === 'en'
                  ? 'Download currently filtered interview records as an Excel (.xlsx) report'
                  : 'تنزيل سجلات المقابلات المصفاة كملف إكسل (.xlsx)'
              }
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              <span>
                {lang === 'en' ? 'Export to xlsx' : 'تصدير إلى xlsx'}
                {!loading && filteredMonitors.length > 0 ? ` (${filteredMonitors.length})` : ''}
              </span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={syncing || loading}
              onClick={() => void handleManualSync()}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{lang === 'en' ? 'Sync Web Applicants' : 'مزامنة متقدمي الموقع'}</span>
            </Button>
            <Button type="button" size="sm" onClick={openAddModal}>
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Add Applicant Manually' : 'إضافة متقدم يدوياً'}</span>
            </Button>
          </div>
        </div>

        {/* Summary Counters (unboxed inline metrics with tabular numerals) */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-border py-2.5 text-xs text-muted-foreground">
          <span>
            {lang === 'en' ? 'Total Tracked:' : 'إجمالي المتابعين:'}{' '}
            <strong className="font-mono tabular-nums text-foreground">{monitors.length}</strong>
          </span>
          <span>
            {lang === 'en' ? 'Web App Auto:' : 'تلقائي من الموقع:'}{' '}
            <strong className="font-mono tabular-nums text-foreground">
              {summaryCounts.webApp}
            </strong>
          </span>
          <span>
            {lang === 'en' ? 'Manual Entries:' : 'إضافة يدوية:'}{' '}
            <strong className="font-mono tabular-nums text-foreground">
              {summaryCounts.manual}
            </strong>
          </span>
          <span>
            {lang === 'en' ? 'Interviews Scheduled:' : 'مقابلات مجدولة:'}{' '}
            <strong className="font-mono tabular-nums text-foreground">
              {summaryCounts.scheduled}
            </strong>
          </span>
          <span>
            {lang === 'en' ? 'Hired:' : 'تم التعيين:'}{' '}
            <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {summaryCounts.hired}
            </strong>
          </span>
        </div>

        {/* Interview Monitor Analytics Switcher: Status Distribution | Category Salary Trends */}
        {!loading && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label={lang === 'en' ? 'Interview Monitor Analytics' : 'تحليلات متابعة المقابلات'}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={analyticsTab === 'status'}
                  onClick={() => setAnalyticsTab('status')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    analyticsTab === 'status'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? 'Status Distribution (Call / Online / Office)' : 'توزيع الحالات (اتصال / أونلاين / مقر)'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={analyticsTab === 'salary'}
                  onClick={() => setAnalyticsTab('salary')}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    analyticsTab === 'salary'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? 'Salary Trends by Category' : 'اتجاهات الرواتب حسب التخصص'}
                </button>
              </div>
            </div>

            {analyticsTab === 'status' ? (
              <div className="rounded-xl border border-border bg-secondary/40 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                        {lang === 'en'
                          ? 'Applicants by Current Status'
                          : 'توزيع المتقدمين حسب الحالة الحالية'}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        {lang === 'en'
                          ? 'Click a status summary or bar to filter the monitor table below.'
                          : 'اضغط على أي حالة لتصفية جدول المتابعة أدناه.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {statusDistribution.map((item) => {
                      const isActive = channelFilter === item.status;
                      return (
                        <button
                          key={item.status}
                          type="button"
                          onClick={() =>
                            setChannelFilter((prev) =>
                              prev === item.status ? 'ALL' : item.status
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            isActive
                              ? 'border-primary bg-card text-foreground shadow-xs'
                              : 'border-border bg-card/70 text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-xs"
                            style={{ backgroundColor: item.fill }}
                            aria-hidden="true"
                          />
                          <span>{lang === 'ar' ? item.labelAr : item.labelEn}:</span>
                          <strong className="font-mono tabular-nums text-foreground">
                            {item.count}
                          </strong>
                          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                            ({item.percentage}%)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div dir="ltr" className="h-[190px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart
                      data={statusDistribution}
                      margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                      <XAxis
                        dataKey={lang === 'ar' ? 'labelAr' : 'labelEn'}
                        tick={{ fontSize: 12, fill: '#64748b' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        domain={[0, (max: number) => Math.max(max, 3)]}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        width={36}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                        content={<StatusDistributionTooltip lang={lang} />}
                      />
                      <Bar
                        dataKey="count"
                        name={lang === 'en' ? 'Applicants' : 'المتقدمون'}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={56}
                        onClick={(entry) => {
                          const clickedStatus = (entry as unknown as InterviewStatusDistributionPoint)
                            ?.status;
                          if (clickedStatus) {
                            setChannelFilter((prev) =>
                              prev === clickedStatus ? 'ALL' : clickedStatus
                            );
                          }
                        }}
                        className="cursor-pointer"
                      >
                        {statusDistribution.map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={entry.fill}
                            fillOpacity={
                              channelFilter === 'ALL' || channelFilter === entry.status ? 1 : 0.35
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <CategorySalaryTrendsChart
                lang={lang}
                jobs={jobs}
                monitors={monitors}
                loading={loading}
                embedded
              />
            )}
          </div>
        )}

        {/* Post-Screening Stage Tabs */}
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
            {lang === 'en' ? 'All Post-Screening' : 'كل المراحل'} ({monitors.length})
          </button>
          {INTERVIEW_STAGE_OPTIONS.map((stage) => (
            <button
              key={stage.value}
              type="button"
              onClick={() => setStageFilter(stage.value)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                stageFilter === stage.value
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {stage[lang]} ({stageCounts.get(stage.value) ?? 0})
            </button>
          ))}
        </div>

        {/* Search + Channel + Job Title + Date Range Filter Row */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search
                className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                inputSize="sm"
                className="ps-8"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'en'
                    ? 'Search name, mobile, area, job title, notes...'
                    : 'ابحث بالاسم أو الموبايل أو المنطقة أو الوظيفة...'
                }
              />
            </div>

            <div className="md:col-span-3">
              <Select
                inputSize="sm"
                value={channelFilter}
                onChange={(e) =>
                  setChannelFilter(e.target.value as 'ALL' | InterviewChannelStatus)
                }
                aria-label={lang === 'en' ? 'Filter by current status' : 'تصفية حسب الحالة الحالية'}
              >
                <option value="ALL">
                  {lang === 'en' ? 'All Statuses (Call / Online / Office)' : 'كل الحالات (Call / Online / Office)'}
                </option>
                {INTERVIEW_CHANNEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt[lang]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="md:col-span-4">
              <Select
                inputSize="sm"
                value={jobTitleFilter}
                onChange={(e) => setJobTitleFilter(e.target.value)}
                aria-label={lang === 'en' ? 'Filter by job title' : 'تصفية حسب المسمى الوظيفي'}
              >
                <option value="ALL">
                  {lang === 'en' ? 'All Job Titles' : 'كل المسميات الوظيفية'}
                </option>
                {distinctJobTitles.map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5">
            <div className="space-y-1">
              <Label htmlFor="mon-filter-from" className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Interview Date From' : 'تاريخ المقابلة من'}
              </Label>
              <Input
                id="mon-filter-from"
                inputSize="sm"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-40"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="mon-filter-to" className="text-[11px] text-muted-foreground">
                {lang === 'en' ? 'Interview Date To' : 'تاريخ المقابلة إلى'}
              </Label>
              <Input
                id="mon-filter-to"
                inputSize="sm"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-40"
              />
            </div>

            <div className="flex flex-1 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {lang === 'en'
                  ? 'Date range uses scheduled interview date (or application date if unscheduled).'
                  : 'يستخدم نطاق التاريخ موعد المقابلة المحدد (أو تاريخ التقديم إذا لم يُحدد بعد).'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && onManageJobTitles && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onManageJobTitles}
                    title={
                      lang === 'en'
                        ? 'Add, edit, or delete Job Titles via Admin & CMS Dropdown Lists'
                        : 'إضافة أو تعديل أو حذف المسميات الوظيفية من لوحة الإدارة و CMS'
                    }
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>
                      {lang === 'en' ? 'Manage Job Titles (Admin & CMS)' : 'إدارة المسميات الوظيفية (الإدارة و CMS)'}
                    </span>
                  </Button>
                )}
                {hasActiveFilters && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleResetFilters}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Reset Filters' : 'إعادة تعيين التصفية'}</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-14 w-full" />
            ))}
          </div>
        ) : filteredMonitors.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" />}
            title={
              lang === 'en'
                ? 'No candidates in Interview Monitor yet'
                : 'لا يوجد متقدمون في متابعة المقابلات حالياً'
            }
            description={
              lang === 'en'
                ? 'Anyone who applies on the web app is added automatically here, or you can add an external candidate manually.'
                : 'يُضاف تلقائياً أي شخص يتقدم على الوظائف بالموقع، كما يمكنك إضافة متقدم يدوياً.'
            }
            action={
              <Button size="sm" onClick={openAddModal}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Add Applicant Manually' : 'إضافة متقدم يدوياً'}</span>
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{lang === 'en' ? 'Applicant' : 'المتقدم'}</TableHead>
                <TableHead>{lang === 'en' ? 'Job Title' : 'المسمى الوظيفي'}</TableHead>
                <TableHead>{lang === 'en' ? 'Area & Mobile' : 'المنطقة والموبايل'}</TableHead>
                <TableHead>{lang === 'en' ? 'Stage (Post-Screening)' : 'المرحلة'}</TableHead>
                <TableHead>{lang === 'en' ? 'Current Status' : 'الحالة الحالية'}</TableHead>
                <TableHead>{lang === 'en' ? 'Salary (Curr / Exp)' : 'الراتب (الحالي / المتوقع)'}</TableHead>
                <TableHead>{lang === 'en' ? 'Interview Date & Time' : 'موعد المقابلة'}</TableHead>
                <TableHead>{lang === 'en' ? 'Decision' : 'القرار'}</TableHead>
                <TableHead>{lang === 'en' ? 'Notes & Actions' : 'ملاحظات وإجراءات'}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMonitors.map((item) => {
                const channelMeta =
                  INTERVIEW_CHANNEL_OPTIONS.find((c) => c.value === item.currentStatus) ??
                  INTERVIEW_CHANNEL_OPTIONS[0];
                const decisionMeta =
                  INTERVIEW_DECISION_OPTIONS.find((d) => d.value === item.decision) ??
                  INTERVIEW_DECISION_OPTIONS[0];
                const isBusy = busyId === item.id;

                return (
                  <TableRow key={item.id}>
                    <TableCell className="min-w-[160px]">
                      <p className="font-semibold text-foreground">{item.candidateName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.sourceType === 'WEB_APP'
                          ? lang === 'en'
                            ? 'Web App Auto'
                            : 'تقديم عبر الموقع'
                          : lang === 'en'
                            ? 'Manual Entry'
                            : 'إضافة يدوية'}
                      </p>
                    </TableCell>

                    <TableCell className="min-w-[160px] text-xs font-medium text-foreground">
                      {item.jobTitle}
                    </TableCell>

                    <TableCell className="min-w-[165px] text-xs">
                      <p className="text-foreground">{item.area || '—'}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[11px] text-muted-foreground">
                        {formatTelHref(item.mobileNo) ? (
                          <a
                            href={formatTelHref(item.mobileNo) ?? undefined}
                            className="inline-flex items-center gap-1 text-foreground hover:text-primary hover:underline"
                            title={lang === 'en' ? 'Call candidate' : 'اتصال بالمرشح'}
                          >
                            <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{item.mobileNo}</span>
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{item.mobileNo || '—'}</span>
                          </span>
                        )}
                        {formatWhatsappHref(item.mobileNo) && (
                          <a
                            href={formatWhatsappHref(item.mobileNo) ?? undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-sans text-[10px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                            title={lang === 'en' ? 'Message on WhatsApp' : 'مراسلة عبر واتساب'}
                          >
                            <MessageCircle className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>WA</span>
                          </a>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="min-w-[165px]">
                      <Select
                        inputSize="sm"
                        disabled={isBusy}
                        value={item.stage}
                        aria-label={lang === 'en' ? 'Recruiting stage' : 'مرحلة التوظيف'}
                        onChange={(e) =>
                          void handleQuickPatch(
                            item,
                            { stage: e.target.value as InterviewRecruitingStage },
                            lang === 'en' ? 'Stage updated' : 'تم تحديث المرحلة'
                          )
                        }
                      >
                        {INTERVIEW_STAGE_OPTIONS.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st[lang]}
                          </option>
                        ))}
                      </Select>
                    </TableCell>

                    <TableCell className="min-w-[130px]">
                      <div className="space-y-1">
                        <Select
                          inputSize="sm"
                          disabled={isBusy}
                          value={item.currentStatus}
                          aria-label={lang === 'en' ? 'Current interview status' : 'حالة المقابلة'}
                          onChange={(e) =>
                            void handleQuickPatch(
                              item,
                              { currentStatus: e.target.value as InterviewChannelStatus },
                              lang === 'en' ? 'Status updated' : 'تم تحديث الحالة'
                            )
                          }
                        >
                          {INTERVIEW_CHANNEL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt[lang]}
                            </option>
                          ))}
                        </Select>
                        <StatusMarker tone={channelMeta.tone}>{channelMeta[lang]}</StatusMarker>
                      </div>
                    </TableCell>

                    <TableCell className="min-w-[150px] font-mono text-xs tabular-nums">
                      <p className="text-muted-foreground">
                        {lang === 'en' ? 'Curr:' : 'الحالي:'}{' '}
                        <span className="font-semibold text-foreground">
                          {item.currentSalary > 0
                            ? `${item.currentSalary.toLocaleString()} L.E.`
                            : '—'}
                        </span>
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        {lang === 'en' ? 'Exp:' : 'المتوقع:'}{' '}
                        <span className="font-semibold text-foreground">
                          {item.expectedSalary > 0
                            ? `${item.expectedSalary.toLocaleString()} L.E.`
                            : '—'}
                        </span>
                      </p>
                    </TableCell>

                    <TableCell className="min-w-[130px] font-mono text-xs tabular-nums">
                      <p className="font-medium text-foreground">
                        {item.interviewDate || '—'}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.interviewTime || (lang === 'en' ? 'No time' : 'بدون وقت')}
                      </p>
                    </TableCell>

                    <TableCell className="min-w-[165px]">
                      <div className="space-y-1">
                        <Select
                          inputSize="sm"
                          disabled={isBusy}
                          value={item.decision}
                          aria-label={lang === 'en' ? 'Interview decision' : 'قرار المقابلة'}
                          onChange={(e) =>
                            void handleQuickPatch(
                              item,
                              { decision: e.target.value as InterviewDecision },
                              lang === 'en' ? 'Decision saved' : 'تم حفظ القرار'
                            )
                          }
                        >
                          {INTERVIEW_DECISION_OPTIONS.map((d) => (
                            <option key={d.value} value={d.value}>
                              {d[lang]}
                            </option>
                          ))}
                        </Select>
                        <StatusMarker tone={decisionMeta.tone}>
                          {decisionMeta[lang]}
                        </StatusMarker>
                      </div>
                    </TableCell>

                    <TableCell className="min-w-[180px]">
                      <p
                        className="line-clamp-2 max-w-[200px] text-xs text-muted-foreground"
                        title={item.notes}
                      >
                        {item.notes || (lang === 'en' ? 'No notes' : 'لا توجد ملاحظات')}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => openEditModal(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Edit' : 'تعديل'}</span>
                        </Button>
                        {item.interviewDate && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const fileName = downloadInterviewIcsFile({
                                  id: item.id,
                                  candidateName: item.candidateName,
                                  jobTitle: item.jobTitle,
                                  area: item.area,
                                  interviewDate: item.interviewDate,
                                  interviewTime: item.interviewTime,
                                  mode: item.currentStatus,
                                  notes: item.notes,
                                });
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
                              href={buildGoogleCalendarUrl({
                                id: item.id,
                                candidateName: item.candidateName,
                                jobTitle: item.jobTitle,
                                area: item.area,
                                interviewDate: item.interviewDate,
                                interviewTime: item.interviewTime,
                                mode: item.currentStatus,
                                notes: item.notes,
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-secondary"
                            >
                              <span>{lang === 'en' ? 'Google Cal' : 'تقويم جوجل'}</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item)}
                          aria-label={lang === 'en' ? 'Delete record' : 'حذف السجل'}
                          className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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

      {/* Add / Edit Applicant Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            editingDoc
              ? lang === 'en'
                ? 'Edit Interview Applicant'
                : 'تعديل بيانات المقابلة'
              : lang === 'en'
                ? 'Add Applicant Manually'
                : 'إضافة متقدم يدوياً'
          }
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-foreground">
                  {editingDoc
                    ? lang === 'en'
                      ? 'Edit Interview Candidate'
                      : 'تعديل بيانات المرشح للمقابلة'
                    : lang === 'en'
                      ? 'Add Applicant to Interview Monitor'
                      : 'إضافة متقدم لمتابعة المقابلات'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {editingDoc
                    ? lang === 'en'
                      ? 'Update contact info, channel status (Call/Online/Office), salary expectations, interview schedule, decision, and notes.'
                      : 'حدّث بيانات التواصل، حالة المقابلة، الراتب الحالي والمتوقع، الموعد، القرار والملاحظات.'
                    : lang === 'en'
                      ? 'Enter candidate details manually, pick a single extracted Resume Bank applicant, or bulk-add multiple extracted resumes.'
                      : 'أدخل بيانات المتقدم يدوياً أو اختر متقدماً واحداً أو مجموعة متقدمين مستخرجين من بنك السير الذاتية.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={lang === 'en' ? 'Close modal' : 'إغلاق'}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveForm(e)} className="space-y-4 p-6">
              {!editingDoc && (
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAddSourceMode('manual');
                      setSelectedSingleBankId(null);
                      setFormError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      addSourceMode === 'manual'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Manual Entry' : 'إدخال يدوي'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddSourceMode('single_bank');
                      setFormError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                      addSourceMode === 'single_bank'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <FolderSearch className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {lang === 'en'
                        ? `Select 1 from Resume Bank (${bankRows.length})`
                        : `اختيار متقدم من بنك السير (${bankRows.length})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddSourceMode('bulk_bank');
                      setFormError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                      addSourceMode === 'bulk_bank'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {lang === 'en'
                        ? `Bulk Add from Resume Bank (${bulkSelectedIds.length})`
                        : `إضافة مجمعة من بنك السير (${bulkSelectedIds.length})`}
                    </span>
                  </button>
                </div>
              )}

              {!editingDoc && (addSourceMode === 'single_bank' || addSourceMode === 'bulk_bank') && (
                <div className="space-y-3 rounded-lg border border-border bg-secondary/25 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <p className="font-semibold text-foreground">
                        {addSourceMode === 'single_bank'
                          ? lang === 'en'
                            ? 'Extracted Resume Bank Applicants'
                            : 'المتقدمون المستخرجون من بنك السير الذاتية'
                          : lang === 'en'
                            ? 'Bulk Select Extracted Resume Bank Applicants'
                            : 'تحديد متعدد للمتقدمين المستخرجين'}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {addSourceMode === 'single_bank'
                          ? lang === 'en'
                            ? 'Click an extracted applicant below to pre-fill Name, Area, Mobile, Job Title, and CV summary notes.'
                            : 'اضغط على أي متقدم مستخرج لملء الاسم والمنطقة والموبايل والوظيفة وملاحظات السيرة تلقائياً.'
                          : lang === 'en'
                            ? 'Check multiple extracted applicants to import them together into Interview Monitor.'
                            : 'حدد أكثر من متقدم مستخرج لإضافتهم دفعة واحدة إلى جدول متابعة المقابلات.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={bankLoading}
                      onClick={() => void loadResumeBankPickerRows()}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${bankLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{lang === 'en' ? 'Refresh List' : 'تحديث القائمة'}</span>
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <div className="relative sm:col-span-7">
                      <Search
                        className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        inputSize="sm"
                        className="ps-8"
                        value={bankSearch}
                        onChange={(e) => setBankSearch(e.target.value)}
                        placeholder={
                          lang === 'en'
                            ? 'Search name, job title, city, mobile, major, skills...'
                            : 'ابحث بالاسم أو الوظيفة أو المدينة أو الموبايل أو التخصص...'
                        }
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <Select
                        inputSize="sm"
                        value={bankSectionFilter}
                        onChange={(e) =>
                          setBankSectionFilter(e.target.value as 'ALL' | ResumeBankSourceSection)
                        }
                        aria-label={lang === 'en' ? 'Filter by Resume Bank source' : 'تصفية حسب المصدر'}
                      >
                        <option value="ALL">
                          {lang === 'en' ? 'All Extracted Resumes' : 'كل السير المستخرجة'}
                        </option>
                        <option value="SEEKER_RESUMES">
                          {lang === 'en' ? 'Job Seeker Resumes' : 'سير الباحثين عن عمل'}
                        </option>
                        <option value="EMPLOYER_UPLOADS">
                          {lang === 'en' ? 'Employer Manual Uploads' : 'ملفات أصحاب العمل'}
                        </option>
                      </Select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono tabular-nums">
                        {lang === 'en'
                          ? `${filteredBankRows.length} shown · ${bankRows.length} extracted`
                          : `معروض ${filteredBankRows.length} من ${bankRows.length}`}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-foreground">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-border accent-primary"
                          checked={hideAlreadyAddedBank}
                          onChange={(e) => setHideAlreadyAddedBank(e.target.checked)}
                        />
                        <span>
                          {lang === 'en' ? 'Hide already in Monitor' : 'إخفاء المضافين بالفعل'}
                        </span>
                      </label>
                    </div>

                    {addSourceMode === 'bulk_bank' && (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={filteredBankRows.length === 0}
                          onClick={() => {
                            const visibleIds = filteredBankRows.map((r) => r.id);
                            setBulkSelectedIds((prev) =>
                              Array.from(new Set([...prev, ...visibleIds]))
                            );
                          }}
                        >
                          {lang === 'en'
                            ? `Select All (${filteredBankRows.length})`
                            : `تحديد الكل (${filteredBankRows.length})`}
                        </Button>
                        {bulkSelectedIds.length > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setBulkSelectedIds([])}
                          >
                            {lang === 'en' ? 'Clear' : 'مسح التحديد'}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {bankError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                      {bankError}
                    </div>
                  )}

                  {bankLoading ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((n) => (
                        <Skeleton key={n} className="h-12 w-full" />
                      ))}
                    </div>
                  ) : filteredBankRows.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border bg-card p-4 text-center text-xs text-muted-foreground">
                      {bankRows.length === 0
                        ? lang === 'en'
                          ? 'No extracted resumes found in the Resume Bank Extracted Sheet yet. Extract resumes in Resume Bank first.'
                          : 'لا توجد بيانات مستخرجة في جدول بنك السير الذاتية حتى الآن. قم باستخراج السير أولاً من بنك السير الذاتية.'
                        : lang === 'en'
                          ? 'No extracted applicants match your current search or filter.'
                          : 'لا يوجد متقدمون مستخرجون يطابقون البحث أو التصفية الحالية.'}
                    </div>
                  ) : (
                    <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
                      {filteredBankRows.map((row) => {
                        const alreadyTracked = isExtractedResumeAlreadyInMonitor(row, monitors);
                        const isSelectedSingle =
                          addSourceMode === 'single_bank' && selectedSingleBankId === row.id;
                        const isCheckedBulk =
                          addSourceMode === 'bulk_bank' && bulkSelectedIds.includes(row.id);
                        const areaLabel = formatExtractedResumeArea(row);
                        const sourceLabel =
                          row.sourceSection === 'SEEKER_RESUMES'
                            ? lang === 'en'
                              ? 'Job Seeker CV'
                              : 'باحث عن عمل'
                            : lang === 'en'
                              ? 'Employer Upload'
                              : 'رفع صاحب عمل';

                        if (addSourceMode === 'single_bank') {
                          return (
                            <button
                              key={row.id}
                              type="button"
                              onClick={() => handleSelectSingleBankApplicant(row)}
                              className={`flex w-full items-start justify-between gap-3 px-3 py-2.5 text-start transition-colors hover:bg-secondary/50 ${
                                isSelectedSingle ? 'bg-primary/8' : ''
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                                  <span className="font-semibold text-foreground">
                                    {row.applicantName || row.sourceFileName}
                                  </span>
                                  {row.latestJobTitle && (
                                    <>
                                      <span aria-hidden="true" className="text-muted-foreground">
                                        ·
                                      </span>
                                      <span className="font-medium text-foreground">
                                        {row.latestJobTitle}
                                      </span>
                                    </>
                                  )}
                                  {alreadyTracked && (
                                    <>
                                      <span aria-hidden="true" className="text-muted-foreground">
                                        ·
                                      </span>
                                      <span className="font-medium text-amber-700 dark:text-amber-400">
                                        {lang === 'en' ? 'Already in Monitor' : 'مضاف مسبقاً'}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                                  <span>{sourceLabel}</span>
                                  {areaLabel && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{areaLabel}</span>
                                    </>
                                  )}
                                  {row.phoneNo && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{row.phoneNo}</span>
                                    </>
                                  )}
                                  {row.totalYearsExperience && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {row.totalYearsExperience}{' '}
                                        {lang === 'en' ? 'yrs' : 'سنة'}
                                      </span>
                                    </>
                                  )}
                                  {row.major && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{row.major}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium ${
                                  isSelectedSingle ? 'text-primary' : 'text-muted-foreground'
                                }`}
                              >
                                {isSelectedSingle ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{lang === 'en' ? 'Selected' : 'محدد'}</span>
                                  </>
                                ) : (
                                  <span>{lang === 'en' ? 'Use Applicant' : 'اختيار'}</span>
                                )}
                              </span>
                            </button>
                          );
                        }

                        return (
                          <label
                            key={row.id}
                            className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors hover:bg-secondary/50 ${
                              isCheckedBulk ? 'bg-primary/8' : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
                              checked={isCheckedBulk}
                              onChange={() => toggleBulkBankSelection(row.id)}
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                                <span className="font-semibold text-foreground">
                                  {row.applicantName || row.sourceFileName}
                                </span>
                                {row.latestJobTitle && (
                                  <>
                                    <span aria-hidden="true" className="text-muted-foreground">
                                      ·
                                    </span>
                                    <span className="font-medium text-foreground">
                                      {row.latestJobTitle}
                                    </span>
                                  </>
                                )}
                                {alreadyTracked && (
                                  <>
                                    <span aria-hidden="true" className="text-muted-foreground">
                                      ·
                                    </span>
                                    <span className="font-medium text-amber-700 dark:text-amber-400">
                                      {lang === 'en' ? 'Already in Monitor' : 'مضاف مسبقاً'}
                                    </span>
                                  </>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                                <span>{sourceLabel}</span>
                                {areaLabel && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{areaLabel}</span>
                                  </>
                                )}
                                {row.phoneNo && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">{row.phoneNo}</span>
                                  </>
                                )}
                                {row.totalYearsExperience && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {row.totalYearsExperience} {lang === 'en' ? 'yrs' : 'سنة'}
                                    </span>
                                  </>
                                )}
                                {row.skillsSoftware && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate max-w-[260px]">
                                      {row.skillsSoftware}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {addSourceMode === 'single_bank' && selectedSingleBankRow && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs">
                      <span>
                        {lang === 'en' ? 'Loaded from Resume Bank:' : 'تم التحميل من بنك السير:'}{' '}
                        <strong className="text-foreground">
                          {selectedSingleBankRow.applicantName ||
                            selectedSingleBankRow.sourceFileName}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedSingleBankId(null)}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {lang === 'en' ? 'Unlink' : 'إلغاء الربط'}
                      </button>
                    </div>
                  )}

                  {addSourceMode === 'bulk_bank' && selectedBulkRows.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs">
                      <span className="font-mono tabular-nums text-foreground">
                        {lang === 'en'
                          ? `${selectedBulkRows.length} selected (${bulkEffectiveCount} ready to add${bulkSkipDuplicates && bulkDuplicateCount > 0 ? `, ${bulkDuplicateCount} already in Monitor will be skipped` : ''})`
                          : `تم تحديد ${selectedBulkRows.length} (${bulkEffectiveCount} جاهز للإضافة${bulkSkipDuplicates && bulkDuplicateCount > 0 ? `، سيتم تخطي ${bulkDuplicateCount} مضاف مسبقاً` : ''})`}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-border accent-primary"
                          checked={bulkSkipDuplicates}
                          onChange={(e) => setBulkSkipDuplicates(e.target.checked)}
                        />
                        <span>
                          {lang === 'en'
                            ? 'Skip already added'
                            : 'تخطي المضافين مسبقاً'}
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {!editingDoc && addSourceMode === 'bulk_bank' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5 sm:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Label htmlFor="mon-bulk-job-title">
                            {lang === 'en'
                              ? 'Target / Fallback Job Title *'
                              : 'المسمى الوظيفي المستهدف / الافتراضي *'}
                          </Label>
                          {isAdmin && onManageJobTitles && (
                            <button
                              type="button"
                              onClick={() => {
                                setModalOpen(false);
                                onManageJobTitles();
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                            >
                              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                              <span>{lang === 'en' ? 'Edit in Admin & CMS' : 'تعديل من الإدارة و CMS'}</span>
                            </button>
                          )}
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded border-border accent-primary"
                            checked={bulkPreferExtractedJobTitle}
                            onChange={(e) => setBulkPreferExtractedJobTitle(e.target.checked)}
                          />
                          <span>
                            {lang === 'en'
                              ? "Use each applicant's extracted job title when present"
                              : 'استخدام المسمى الوظيفي المستخرج لكل متقدم عند توفره'}
                          </span>
                        </label>
                      </div>
                      <Select
                        id="mon-bulk-job-title"
                        value={form.jobTitle}
                        onChange={(e) => {
                          const nextTitle = e.target.value;
                          const matched = jobOptions.find((j) => j.title === nextTitle);
                          setForm((p) => ({
                            ...p,
                            jobTitle: nextTitle,
                            jobId: matched?.id ?? p.jobId,
                            categorySlug:
                              matched?.categorySlug ||
                              resolveCategorySlugForMonitor(
                                { jobId: matched?.id ?? p.jobId, jobTitle: nextTitle },
                                jobs,
                                categoryMetaOptions
                              ),
                            area: matched?.location || p.area,
                          }));
                        }}
                      >
                        <option value="">
                          {lang === 'en' ? '-- Select Job Title --' : '-- اختر المسمى الوظيفي --'}
                        </option>
                        {selectJobTitleOptions.map((opt) => (
                          <option key={`${opt.id}-${opt.title}`} value={opt.title}>
                            {opt.title}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="mon-bulk-status">
                        {lang === 'en' ? 'Current Status (Batch Default)' : 'الحالة الحالية للدفعة'}
                      </Label>
                      <Select
                        id="mon-bulk-status"
                        value={form.currentStatus}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            currentStatus: e.target.value as InterviewChannelStatus,
                          }))
                        }
                      >
                        {INTERVIEW_CHANNEL_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt[lang]}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="mon-bulk-stage">
                        {lang === 'en' ? 'Post-Screening Stage (Batch Default)' : 'المرحلة للدفعة'}
                      </Label>
                      <Select
                        id="mon-bulk-stage"
                        value={form.stage}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            stage: e.target.value as InterviewRecruitingStage,
                          }))
                        }
                      >
                        {INTERVIEW_STAGE_OPTIONS.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st[lang]}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="mon-bulk-date">
                        {lang === 'en' ? 'Interview Date (Optional)' : 'تاريخ المقابلة (اختياري)'}
                      </Label>
                      <Input
                        id="mon-bulk-date"
                        type="date"
                        value={form.interviewDate}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, interviewDate: e.target.value }))
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="mon-bulk-time">
                        {lang === 'en' ? 'Interview Time (Optional)' : 'وقت المقابلة (اختياري)'}
                      </Label>
                      <Input
                        id="mon-bulk-time"
                        type="time"
                        value={form.interviewTime}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, interviewTime: e.target.value }))
                        }
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="mon-bulk-decision">
                        {lang === 'en' ? 'Decision (Batch Default)' : 'القرار للدفعة'}
                      </Label>
                      <Select
                        id="mon-bulk-decision"
                        value={form.decision}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            decision: e.target.value as InterviewDecision,
                          }))
                        }
                      >
                        {INTERVIEW_DECISION_OPTIONS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d[lang]}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="mon-bulk-notes">
                        {lang === 'en'
                          ? 'Shared Batch Notes (appended with each CV summary)'
                          : 'ملاحظات عامة للدفعة (تُدمج مع ملخص كل سيرة ذاتية)'}
                      </Label>
                      <Textarea
                        id="mon-bulk-notes"
                        rows={2}
                        value={form.notes}
                        onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                        placeholder={
                          lang === 'en'
                            ? 'Optional note applied to all selected applicants...'
                            : 'ملاحظة اختيارية تُضاف لجميع المتقدمين المحددين...'
                        }
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="mon-name">
                      {lang === 'en' ? 'Name *' : 'الاسم *'}
                    </Label>
                    <Input
                      id="mon-name"
                      required
                      value={form.candidateName}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, candidateName: e.target.value }))
                      }
                      placeholder={
                        lang === 'en' ? 'e.g. Eng. Ahmed Mahmoud' : 'مثال: م. أحمد محمود'
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="mon-job-title">
                        {lang === 'en' ? 'Job Title *' : 'المسمى الوظيفي *'}
                      </Label>
                      {isAdmin && onManageJobTitles && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalOpen(false);
                            onManageJobTitles();
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                        >
                          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Manage via Admin & CMS' : 'إدارة من الإدارة و CMS'}</span>
                        </button>
                      )}
                    </div>
                    <Select
                      id="mon-job-title"
                      value={form.jobTitle}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        const matched = jobOptions.find((j) => j.title === nextTitle);
                        const matchedJobObj = matched
                          ? jobs.find((j) => j.id === matched.id)
                          : undefined;
                        setForm((p) => ({
                          ...p,
                          jobTitle: nextTitle,
                          jobId: matched?.id ?? p.jobId,
                          categorySlug:
                            matchedJobObj?.categorySlug ||
                            matched?.categorySlug ||
                            resolveCategorySlugForMonitor(
                              { jobId: matched?.id ?? p.jobId, jobTitle: nextTitle },
                              jobs,
                              categoryMetaOptions
                            ),
                          area: p.area || matched?.location || '',
                        }));
                      }}
                    >
                      <option value="">
                        {lang === 'en' ? '-- Select Job Title --' : '-- اختر المسمى الوظيفي --'}
                      </option>
                      {selectJobTitleOptions.map((opt) => (
                        <option key={`${opt.id}-${opt.title}`} value={opt.title}>
                          {opt.title}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mon-category">
                      {lang === 'en'
                        ? 'Job Category (for Salary Trends)'
                        : 'التخصص الوظيفي (لاتجاهات الرواتب)'}
                    </Label>
                    <Select
                      id="mon-category"
                      value={form.categorySlug ?? ''}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, categorySlug: e.target.value }))
                      }
                    >
                      <option value="">
                        {lang === 'en'
                          ? 'Auto-detect from Job Title'
                          : 'تحديد تلقائي من المسمى الوظيفي'}
                      </option>
                      {dropdowns.categories.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {lang === 'ar' ? cat.labelAr : cat.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mon-area">
                      {lang === 'en' ? 'Area' : 'المنطقة / المدينة'}
                    </Label>
                    <Input
                      id="mon-area"
                      type="text"
                      value={form.area}
                      onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
                      placeholder={
                        lang === 'en' ? 'e.g. New Cairo / Nasr City' : 'مثال: القاهرة الجديدة / مدينة نصر'
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mon-mobile">
                      {lang === 'en' ? 'Mobile No' : 'رقم الموبايل'}
                    </Label>
                    <Input
                      id="mon-mobile"
                      type="tel"
                      value={form.mobileNo}
                      onChange={(e) => setForm((p) => ({ ...p, mobileNo: e.target.value }))}
                      placeholder="+20 10 0000 0000"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mon-status">
                      {lang === 'en' ? 'Current Status' : 'الحالة الحالية'}
                    </Label>
                    <Select
                      id="mon-status"
                      value={form.currentStatus}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          currentStatus: e.target.value as InterviewChannelStatus,
                        }))
                      }
                    >
                      {INTERVIEW_CHANNEL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt[lang]}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mon-stage">
                      {lang === 'en' ? 'Post-Screening Stage' : 'مرحلة ما بعد الفرز'}
                    </Label>
                    <Select
                      id="mon-stage"
                      value={form.stage}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          stage: e.target.value as InterviewRecruitingStage,
                        }))
                      }
                    >
                      {INTERVIEW_STAGE_OPTIONS.map((st) => (
                        <option key={st.value} value={st.value}>
                          {st[lang]}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mon-date">
                      {lang === 'en' ? 'Interview Date' : 'تاريخ المقابلة'}
                    </Label>
                    <Input
                      id="mon-date"
                      type="date"
                      value={form.interviewDate}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, interviewDate: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mon-time">
                      {lang === 'en' ? 'Interview Time' : 'وقت المقابلة'}
                    </Label>
                    <Input
                      id="mon-time"
                      type="time"
                      value={form.interviewTime}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, interviewTime: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mon-decision">
                      {lang === 'en' ? 'Decision' : 'القرار'}
                    </Label>
                    <Select
                      id="mon-decision"
                      value={form.decision}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          decision: e.target.value as InterviewDecision,
                        }))
                      }
                    >
                      {INTERVIEW_DECISION_OPTIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d[lang]}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="sm:col-span-2 rounded-lg border border-border bg-secondary/25">
                    <button
                      type="button"
                      onClick={() => setShowSalaryAndNotes((prev) => !prev)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs font-semibold text-foreground hover:bg-secondary/50"
                    >
                      <span>
                        {lang === 'en'
                          ? 'Salary & Notes (Optional)'
                          : 'الراتب والملاحظات (اختياري)'}
                      </span>
                      {showSalaryAndNotes ? (
                        <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      )}
                    </button>

                    {showSalaryAndNotes && (
                      <div className="grid grid-cols-1 gap-3 border-t border-border p-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="mon-curr-sal">
                            {lang === 'en' ? 'Current Salary (L.E.)' : 'الراتب الحالي (ج.م)'}
                          </Label>
                          <Input
                            id="mon-curr-sal"
                            type="number"
                            min={0}
                            value={form.currentSalary}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                currentSalary: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="mon-exp-sal">
                            {lang === 'en' ? 'Expected Salary (L.E.)' : 'الراتب المتوقع (ج.م)'}
                          </Label>
                          <Input
                            id="mon-exp-sal"
                            type="number"
                            min={0}
                            value={form.expectedSalary}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                expectedSalary: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                          />
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                          <Label htmlFor="mon-notes">
                            {lang === 'en' ? 'Notes' : 'ملاحظات'}
                          </Label>
                          <Textarea
                            id="mon-notes"
                            rows={3}
                            value={form.notes}
                            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                            placeholder={
                              lang === 'en'
                                ? 'Interview feedback, technical strengths, notice period, compensation notes...'
                                : 'تقييم المقابلة، نقاط القوة الفنية، فترة الإشعار، وملاحظات الراتب...'
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  {addSourceMode !== 'bulk_bank' && form.interviewDate && form.candidateName.trim() && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const fileName = downloadInterviewIcsFile({
                            id: editingDoc?.id || `draft_${Date.now()}`,
                            candidateName: form.candidateName,
                            jobTitle: form.jobTitle || 'Interview',
                            area: form.area,
                            interviewDate: form.interviewDate,
                            interviewTime: form.interviewTime,
                            mode: form.currentStatus,
                            notes: form.notes,
                          });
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
                        <span>{lang === 'en' ? 'Download .ics Invite' : 'تنزيل دعوة .ics'}</span>
                      </Button>
                      <a
                        href={buildGoogleCalendarUrl({
                          id: editingDoc?.id || 'draft',
                          candidateName: form.candidateName,
                          jobTitle: form.jobTitle || 'Interview',
                          area: form.area,
                          interviewDate: form.interviewDate,
                          interviewTime: form.interviewTime,
                          mode: form.currentStatus,
                          notes: form.notes,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-secondary"
                      >
                        <span>{lang === 'en' ? 'Google Calendar' : 'تقويم جوجل'}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setModalOpen(false)}
                  >
                    {lang === 'en' ? 'Cancel' : 'إلغاء'}
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      savingForm ||
                      (!editingDoc &&
                        addSourceMode === 'bulk_bank' &&
                        bulkEffectiveCount === 0)
                    }
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">
                      {savingForm
                        ? lang === 'en'
                          ? 'Saving...'
                          : 'جارٍ الحفظ...'
                        : editingDoc
                          ? lang === 'en'
                            ? 'Save Changes'
                            : 'حفظ التعديلات'
                          : addSourceMode === 'bulk_bank'
                            ? lang === 'en'
                              ? `Add ${bulkEffectiveCount} Applicant(s) to Monitor`
                              : `إضافة ${bulkEffectiveCount} متقدم للمتابعة`
                            : lang === 'en'
                              ? 'Add to Interview Monitor'
                              : 'إضافة لمتابعة المقابلات'}
                    </span>
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </Card>
  );
}

export function InterviewMonitor(props: InterviewMonitorProps) {
  return (
    <section id="interview-monitor" className="space-y-4">
      <ProtectedRoute
        lang={props.lang}
        allowedRoles={['EMPLOYER', 'ADMIN']}
        onRequestAuth={props.onJumpToAuth}
      >
        <InterviewMonitorInner
          lang={props.lang}
          onPushToast={props.onPushToast}
          onManageJobTitles={props.onManageJobTitles}
        />
      </ProtectedRoute>
    </section>
  );
}
