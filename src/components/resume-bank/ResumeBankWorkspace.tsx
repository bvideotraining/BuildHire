import React, { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Filter,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { getEmployerCompany } from '../../lib/firebase';
import {
  deleteEmployerManualResume,
  deleteResumeBankExtractionRow,
  extractResumeAndSaveRow,
  saveManualResumeBankExtractionRow,
  subscribeAllSeekerResumes,
  subscribeEmployerBankResumes,
  subscribeResumeBankExtractions,
  updateEmployerManualResumeIntake,
  updateResumeBankCell,
  uploadEmployerManualResume,
  type EmployerResumeDoc,
} from '../../lib/resumeBankFirestore';
import {
  calculateAgeFromDob,
  createEmptyExperienceEntry,
  createInitialEmployerFilterState,
  createInitialEmployerIntakeForm,
  EMPLOYER_ENGLISH_LEVELS,
  EMPLOYER_SOFTWARE_OPTIONS,
  EMPLOYER_UPLOAD_CITIES,
  filterEmployerManualResumes,
  formatExperienceSpan,
  hasCompleteEmployerIntakeMetadata,
  MAX_EMPLOYER_EXPERIENCES,
  sanitizeEmployerManualIntake,
  toggleEmployerSoftwareSelection,
  validateEmployerManualIntake,
  type EmployerEnglishLevel,
  type EmployerManualIntakeForm,
  type EmployerResumeFilterState,
  type EmployerSoftwareOption,
  type EmployerUploadCity,
  type SanitizedEmployerManualIntake,
} from '../../lib/resumeBankIntake';
import {
  findDuplicateEmployerUpload,
  findDuplicateExtractionCandidate,
  mergePrefillIntoEmployerIntakeForm,
  selectResumesForCountExtraction,
  type BatchExtractScope,
  type CvDetectedLanguage,
  type DuplicateEmployerUploadMatch,
  type DuplicateExtractionMatch,
} from '../../lib/resumeBankWorkflow';
import {
  downloadResumeBankItemAsPdf,
  type ResumeBankDocumentItem,
} from '../../lib/resumeBankPdf';
import {
  RESUME_BANK_CLAUDE_EFFORT,
  RESUME_BANK_CLAUDE_MODEL,
  type ResumeBankEditableField,
  type ResumeBankExtractionFields,
  type ResumeBankExtractionRow,
  type ResumeBankSourceSection,
} from '../../lib/resumeBankSheet';
import {
  fetchAiExtractionStatus,
  prefillEmployerIntakeViaApi,
  type AiExtractionProviderStatus,
  type ResumeVersionDoc,
} from '../../lib/resumesApi';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { EmptyState, Skeleton, type ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select } from '../ui/form-controls';
import { EmployerMetadataInlineEditor } from './EmployerMetadataInlineEditor';
import { ResumeBankSpreadsheet, type FailedExtractionRecord } from './ResumeBankSpreadsheet';
import { ResumeViewerModal } from './ResumeViewerModal';

interface BatchQueueItem {
  id: string;
  section: ResumeBankSourceSection;
  label: string;
  fileName: string;
  status: 'queued' | 'extracting' | 'done' | 'error';
  errorMessage?: string;
  sourceResume: ResumeVersionDoc | EmployerResumeDoc;
}

async function computeFileSha256Hex(file: File): Promise<string> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return '';
    const buffer = await file.arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

interface ResumeBankWorkspaceProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Structured CV';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function BatchExtractCountBar({
  lang,
  totalVisible,
  unextractedCount,
  scope,
  onScopeChange,
  countValue,
  onCountChange,
  eligibleCount,
  effectiveExtractCount,
  disabled,
  isRunningHere,
  batchDoneCount,
  batchTotalCount,
  onExtractCount,
  inputId,
  scopeId,
}: {
  lang: Lang;
  totalVisible: number;
  unextractedCount: number;
  scope: BatchExtractScope;
  onScopeChange: (scope: BatchExtractScope) => void;
  countValue: string;
  onCountChange: (value: string) => void;
  eligibleCount: number;
  effectiveExtractCount: number;
  disabled: boolean;
  isRunningHere: boolean;
  batchDoneCount: number;
  batchTotalCount: number;
  onExtractCount: () => void;
  inputId: string;
  scopeId: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/20 px-5 py-2.5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="font-medium text-foreground">
          {lang === 'en' ? 'Extract Uploaded Resumes' : 'استخراج عدد من السير المرفوعة'}
        </span>
        <span className="font-mono text-[11px] tabular-nums">
          · {lang === 'en' ? `${unextractedCount} unextracted` : `${unextractedCount} غير مستخرج`}
          {' / '}
          {lang === 'en' ? `${totalVisible} matching` : `${totalVisible} مطابق`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="w-44">
          <Select
            id={scopeId}
            inputSize="sm"
            value={scope}
            disabled={disabled}
            onChange={(e) => onScopeChange(e.target.value as BatchExtractScope)}
            aria-label={lang === 'en' ? 'Batch extract resume scope' : 'نطاق السير المراد استخراجها'}
          >
            <option value="UNEXTRACTED">
              {lang === 'en'
                ? `Unextracted only (${unextractedCount})`
                : `غير المستخرجة فقط (${unextractedCount})`}
            </option>
            <option value="ALL">
              {lang === 'en'
                ? `All matching (${totalVisible})`
                : `كل المطابق (${totalVisible})`}
            </option>
          </Select>
        </div>

        <div className="flex items-center gap-1.5">
          <label
            htmlFor={inputId}
            className="text-[11px] font-medium text-muted-foreground whitespace-nowrap"
          >
            {lang === 'en' ? 'Count:' : 'العدد:'}
          </label>
          <Input
            id={inputId}
            inputSize="sm"
            type="number"
            min={1}
            max={Math.max(1, eligibleCount)}
            value={countValue}
            disabled={disabled}
            onChange={(e) => onCountChange(e.target.value)}
            className="w-20 font-mono tabular-nums"
          />
        </div>

        <div className="flex items-center gap-1">
          {[5, 10, 25].map((preset) => (
            <Button
              key={preset}
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || eligibleCount === 0}
              onClick={() => onCountChange(String(Math.min(preset, Math.max(1, eligibleCount))))}
              className="px-2 font-mono text-[11px] tabular-nums"
            >
              {preset}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || eligibleCount === 0}
            onClick={() => onCountChange(String(eligibleCount))}
            className="px-2.5 text-[11px] whitespace-nowrap shrink-0 tabular-nums"
          >
            {lang === 'en' ? `All (${eligibleCount})` : `الكل (${eligibleCount})`}
          </Button>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={disabled || effectiveExtractCount === 0}
          onClick={onExtractCount}
          className="whitespace-nowrap shrink-0"
        >
          {isRunningHere ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="tabular-nums">
            {isRunningHere
              ? lang === 'en'
                ? `Extracting ${batchDoneCount}/${batchTotalCount}...`
                : `جاري الاستخراج ${batchDoneCount}/${batchTotalCount}...`
              : lang === 'en'
                ? `Extract ${effectiveExtractCount} ${effectiveExtractCount === 1 ? 'Resume' : 'Resumes'}`
                : `استخراج ${effectiveExtractCount} سيرة`}
          </span>
        </Button>
      </div>
    </div>
  );
}

function ResumeBankInner({
  lang,
  onPushToast,
}: {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const { user, userDoc, isAdmin } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prefillInputRef = useRef<HTMLInputElement | null>(null);

  const [seekerResumes, setSeekerResumes] = useState<ResumeVersionDoc[]>([]);
  const [employerResumes, setEmployerResumes] = useState<EmployerResumeDoc[]>([]);
  const [extractedRows, setExtractedRows] = useState<ResumeBankExtractionRow[]>([]);
  const [loadingSeekers, setLoadingSeekers] = useState(true);
  const [loadingEmployers, setLoadingEmployers] = useState(true);
  const [aiStatus, setAiStatus] = useState<AiExtractionProviderStatus | null>(null);

  const [sectionView, setSectionView] = useState<'ALL' | 'SEEKERS' | 'EMPLOYERS'>('ALL');
  const [seekerSearch, setSeekerSearch] = useState('');
  const [employerFilter, setEmployerFilter] = useState<EmployerResumeFilterState>(() =>
    createInitialEmployerFilterState()
  );
  const [showEmployerFilters, setShowEmployerFilters] = useState(true);
  const [selectedSeekerIds, setSelectedSeekerIds] = useState<Set<string>>(new Set());
  const [selectedEmployerIds, setSelectedEmployerIds] = useState<Set<string>>(new Set());

  const [dragActive, setDragActive] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [intakeForm, setIntakeForm] = useState<EmployerManualIntakeForm>(() =>
    createInitialEmployerIntakeForm('')
  );
  const [intakeAttempted, setIntakeAttempted] = useState(false);

  const [prefillingCv, setPrefillingCv] = useState(false);
  const [pendingPrefillFile, setPendingPrefillFile] = useState<File | null>(null);
  const [intakePrefilledByCv, setIntakePrefilledByCv] = useState(false);
  const [prefillDetectedLanguage, setPrefillDetectedLanguage] = useState<CvDetectedLanguage | null>(
    null
  );
  const [prefillWarning, setPrefillWarning] = useState<string | null>(null);
  const [pendingDuplicateUpload, setPendingDuplicateUpload] = useState<{
    file: File;
    sanitizedIntake: SanitizedEmployerManualIntake;
    match: DuplicateEmployerUploadMatch<EmployerResumeDoc>;
  } | null>(null);
  const [highlightedEmployerId, setHighlightedEmployerId] = useState<string | null>(null);

  const [viewerItem, setViewerItem] = useState<ResumeBankDocumentItem | null>(null);
  const [editingEmployerId, setEditingEmployerId] = useState<string | null>(null);
  const [savingMetadataId, setSavingMetadataId] = useState<string | null>(null);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [seekerExtractScope, setSeekerExtractScope] = useState<BatchExtractScope>('UNEXTRACTED');
  const [seekerExtractCount, setSeekerExtractCount] = useState('10');
  const [employerExtractScope, setEmployerExtractScope] = useState<BatchExtractScope>('UNEXTRACTED');
  const [employerExtractCount, setEmployerExtractCount] = useState('10');
  const [pendingDuplicateExtract, setPendingDuplicateExtract] = useState<{
    item: ResumeBankDocumentItem;
    match: DuplicateExtractionMatch;
  } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingEmployerId, setDeletingEmployerId] = useState<string | null>(null);
  const [failedExtractions, setFailedExtractions] = useState<FailedExtractionRecord[]>([]);
  const [requestedManualResumeId, setRequestedManualResumeId] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightedEmployerId) return;
    const timer = window.setTimeout(() => {
      setHighlightedEmployerId((curr) => (curr === highlightedEmployerId ? null : curr));
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [highlightedEmployerId]);

  useEffect(() => {
    let active = true;
    void fetchAiExtractionStatus().then((status) => {
      if (active) setAiStatus(status);
    });
    if (user?.uid) {
      void getEmployerCompany(user.uid)
        .then((company) => {
          if (active && company?.name) {
            setIntakeForm((prev) =>
              prev.companyName ? prev : { ...prev, companyName: company.name }
            );
          }
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [user?.uid]);

  useEffect(() => {
    const unsubSeekers = subscribeAllSeekerResumes(
      (list) => {
        setSeekerResumes(list);
        setLoadingSeekers(false);
      },
      (err) => {
        setLoadingSeekers(false);
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Unable to load job seeker resumes' : 'تعذر تحميل سير الباحثين عن عمل',
          message: err.message,
        });
      }
    );

    const unsubEmployers = subscribeEmployerBankResumes(
      (list) => {
        setEmployerResumes(list);
        setLoadingEmployers(false);
      },
      (err) => {
        setLoadingEmployers(false);
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Unable to load employer uploads' : 'تعذر تحميل سير أصحاب العمل',
          message: err.message,
        });
      }
    );

    const unsubRows = subscribeResumeBankExtractions(
      (list) => {
        setExtractedRows(list);
      },
      () => undefined
    );

    return () => {
      unsubSeekers();
      unsubEmployers();
      unsubRows();
    };
  }, [lang, onPushToast]);

  const extractedSourceIdSet = useMemo(
    () => new Set(extractedRows.map((r) => r.sourceResumeId)),
    [extractedRows]
  );

  const extractedRowBySourceId = useMemo(
    () => new Map(extractedRows.map((r) => [r.sourceResumeId, r])),
    [extractedRows]
  );

  const activeFailedExtractions = useMemo(
    () => failedExtractions.filter((f) => !extractedSourceIdSet.has(f.id)),
    [failedExtractions, extractedSourceIdSet]
  );

  const filteredSeekerResumes = useMemo(() => {
    const q = seekerSearch.trim().toLowerCase();
    if (!q) return seekerResumes;
    return seekerResumes.filter((r) =>
      [
        r.fullName,
        r.versionName,
        r.jobTitle || '',
        r.headline,
        r.specialization,
        r.city,
        r.fileName,
        r.skillsText,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [seekerResumes, seekerSearch]);

  const calculatedAge = useMemo(
    () => calculateAgeFromDob(intakeForm.dateOfBirth),
    [intakeForm.dateOfBirth]
  );

  const intakeValidation = useMemo(
    () => validateEmployerManualIntake(intakeForm),
    [intakeForm]
  );

  const incompleteEmployerCount = useMemo(
    () => employerResumes.filter((r) => !hasCompleteEmployerIntakeMetadata(r)).length,
    [employerResumes]
  );

  const hasActiveEmployerFilters = useMemo(
    () =>
      Boolean(
        employerFilter.search.trim() ||
          employerFilter.city !== 'ALL' ||
          employerFilter.area.trim() ||
          employerFilter.jobTitle.trim() ||
          employerFilter.educationMajor.trim() ||
          employerFilter.englishLevel !== 'ALL' ||
          employerFilter.software.length > 0 ||
          employerFilter.ageMin.trim() ||
          employerFilter.ageMax.trim() ||
          employerFilter.metadataStatus === 'INCOMPLETE'
      ),
    [employerFilter]
  );

  const filteredEmployerResumes = useMemo(
    () => filterEmployerManualResumes(employerResumes, employerFilter),
    [employerResumes, employerFilter]
  );

  const seekerBatchSelection = useMemo(
    () =>
      selectResumesForCountExtraction(filteredSeekerResumes, extractedSourceIdSet, {
        count: Number(seekerExtractCount) || 0,
        scope: seekerExtractScope,
      }),
    [filteredSeekerResumes, extractedSourceIdSet, seekerExtractCount, seekerExtractScope]
  );

  const employerBatchSelection = useMemo(
    () =>
      selectResumesForCountExtraction(filteredEmployerResumes, extractedSourceIdSet, {
        count: Number(employerExtractCount) || 0,
        scope: employerExtractScope,
      }),
    [filteredEmployerResumes, extractedSourceIdSet, employerExtractCount, employerExtractScope]
  );

  const activeBatchSection = batchQueue[0]?.section ?? null;
  const batchDoneCount = batchQueue.filter((q) => q.status === 'done').length;

  const resolvedViewerItem = useMemo<ResumeBankDocumentItem | null>(() => {
    if (!viewerItem) return null;
    if (viewerItem.kind === 'EMPLOYER') {
      const latest = employerResumes.find((r) => r.id === viewerItem.resume.id);
      return latest ? { kind: 'EMPLOYER', resume: latest } : viewerItem;
    }
    return viewerItem;
  }, [viewerItem, employerResumes]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const toggleIntakeSoftware = (software: EmployerSoftwareOption, checked: boolean) => {
    setIntakeForm((prev) => ({
      ...prev,
      softwareSkills: toggleEmployerSoftwareSelection(prev.softwareSkills, software, checked),
    }));
  };

  const toggleFilterSoftware = (software: EmployerSoftwareOption, checked: boolean) => {
    setEmployerFilter((prev) => {
      const set = new Set(prev.software);
      if (checked) set.add(software);
      else set.delete(software);
      return { ...prev, software: Array.from(set) };
    });
  };

  const updateExperienceRow = (
    idx: number,
    field: 'job' | 'company' | 'start' | 'end',
    value: string
  ) => {
    setIntakeForm((prev) => ({
      ...prev,
      experiences: prev.experiences.map((item, i) =>
        i === idx ? { ...item, [field]: value } : item
      ),
    }));
  };

  const addExperienceRow = () => {
    setIntakeForm((prev) => {
      if (prev.experiences.length >= MAX_EMPLOYER_EXPERIENCES) return prev;
      return {
        ...prev,
        noPriorExperience: false,
        experiences: [...prev.experiences, createEmptyExperienceEntry()],
      };
    });
  };

  const removeExperienceRow = (idx: number) => {
    setIntakeForm((prev) => {
      const next = prev.experiences.filter((_, i) => i !== idx);
      return {
        ...prev,
        experiences: next.length === 0 ? [createEmptyExperienceEntry()] : next,
      };
    });
  };

  const handleSelectCvButtonClick = () => {
    if (!intakeValidation.valid) {
      setIntakeAttempted(true);
      onPushToast({
        tone: 'warning',
        title:
          lang === 'en'
            ? 'Complete candidate data before uploading'
            : 'يرجى استكمال بيانات المرشح قبل رفع الملف',
        message:
          lang === 'en'
            ? `Missing: ${intakeValidation.missingLabelsEn.join(', ')}`
            : `حقول مطلوبة: ${intakeValidation.missingLabelsAr.join('، ')}`,
      });
      return;
    }
    fileInputRef.current?.click();
  };

  const handlePrefillFromCv = async (file: File) => {
    const lower = file.name.toLowerCase();
    const validExt = lower.endsWith('.pdf') || lower.endsWith('.docx') || lower.endsWith('.txt');
    if (!validExt || file.size <= 0 || file.size > MAX_FILE_BYTES) {
      if (prefillInputRef.current) prefillInputRef.current.value = '';
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Invalid resume file' : 'ملف سيرة ذاتية غير صالح',
        message: `${file.name} (${!validExt ? 'PDF/DOCX/TXT only' : 'max 5 MB'})`,
      });
      return;
    }

    const replacingPreviousCv = Boolean(pendingPrefillFile || intakePrefilledByCv);
    setPendingPrefillFile(file);
    setPendingDuplicateUpload(null);
    setPrefillDetectedLanguage(null);
    setPrefillWarning(null);
    setIntakeAttempted(false);
    if (replacingPreviousCv) {
      setIntakeForm((prev) => createInitialEmployerIntakeForm(prev.companyName));
      setIntakePrefilledByCv(false);
    }
    setPrefillingCv(true);
    try {
      const { intake, detectedLanguage } = await prefillEmployerIntakeViaApi(file);
      setIntakeForm((prev) =>
        mergePrefillIntoEmployerIntakeForm(prev, intake, {
          overwriteExisting: replacingPreviousCv,
        })
      );
      setPrefillDetectedLanguage(detectedLanguage);
      setIntakePrefilledByCv(true);
      setPrefillWarning(null);
      setIntakeAttempted(false);
      const isArabicOrMixed =
        detectedLanguage === 'ARABIC' || detectedLanguage === 'MIXED';
      onPushToast({
        tone: 'success',
        title: isArabicOrMixed
          ? lang === 'en'
            ? 'Arabic CV translated & auto-filled in English'
            : 'تمت ترجمة السيرة العربية وتعبئة الحقول بالإنجليزية'
          : detectedLanguage === 'ENGLISH'
            ? lang === 'en'
              ? 'English CV detected & auto-filled'
              : 'تم اكتشاف سيرة إنجليزية وتعبئة الحقول'
            : lang === 'en'
              ? 'Intake auto-filled from CV'
              : 'تمت تعبئة الحقول من السيرة الذاتية',
        message:
          lang === 'en'
            ? `Review highlighted English fields and click "Upload ${file.name}" below.`
            : `راجع الحقول بالإنجليزية ثم اضغط على زر رفع ${file.name} أدناه.`,
      });
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : lang === 'en'
            ? 'Could not extract readable candidate fields from this file.'
            : 'تعذر استخراج بيانات المرشح من هذا الملف.';
      setPrefillWarning(errMsg);
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Auto-fill partial / unavailable' : 'تعذر الملء التلقائي',
        message: `${errMsg} (${file.name} is still queued for upload below.)`,
      });
    } finally {
      setPrefillingCv(false);
      if (prefillInputRef.current) {
        prefillInputRef.current.value = '';
      }
    }
  };

  const focusEmployerUploadRow = (resumeId: string, clearFilters = true) => {
    if (clearFilters && hasActiveEmployerFilters) {
      setEmployerFilter(createInitialEmployerFilterState());
    }
    setHighlightedEmployerId(resumeId);
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const el = document.getElementById(`rb-employer-row-${resumeId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    });
  };

  const commitEmployerUpload = async (
    file: File,
    sanitizedIntake: SanitizedEmployerManualIntake
  ) => {
    if (!user?.uid) return;
    setUploadingFiles(true);
    try {
      const savedDoc = await uploadEmployerManualResume({
        file,
        uploadedByUid: user.uid,
        uploadedByName: userDoc?.displayName || user.displayName || user.email || 'Verified Employer',
        intake: sanitizedIntake,
      });
      setEmployerResumes((prev) =>
        prev.some((r) => r.id === savedDoc.id) ? prev : [savedDoc, ...prev]
      );
      const hiddenByActiveFilter =
        hasActiveEmployerFilters &&
        filterEmployerManualResumes([savedDoc], employerFilter).length === 0;
      if (hiddenByActiveFilter) {
        setEmployerFilter(createInitialEmployerFilterState());
      }
      setIntakeForm((prev) => createInitialEmployerIntakeForm(prev.companyName));
      setIntakeAttempted(false);
      setPendingPrefillFile(null);
      setIntakePrefilledByCv(false);
      setPrefillDetectedLanguage(null);
      setPrefillWarning(null);
      setPendingDuplicateUpload(null);
      focusEmployerUploadRow(savedDoc.id, false);
      onPushToast({
        tone: 'success',
        title:
          lang === 'en'
            ? `Uploaded ${sanitizedIntake.candidateNameHint}'s CV`
            : `تم رفع السيرة الذاتية لـ ${sanitizedIntake.candidateNameHint}`,
        message:
          lang === 'en'
            ? `${sanitizedIntake.jobTitle} · ${sanitizedIntake.city} (${sanitizedIntake.area}) · Added at top of Uploaded Files.`
            : `${sanitizedIntake.jobTitle} · ${sanitizedIntake.city} (${sanitizedIntake.area}) · تم الحفظ وإظهاره في أعلى الملفات المرفوعة.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Resume upload failed' : 'فشل رفع السيرة الذاتية',
        message: err instanceof Error ? err.message : 'Upload failed',
      });
    } finally {
      setUploadingFiles(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleUploadEmployerFiles = async (fileList: FileList | File[], skipDuplicateCheck = false) => {
    if (!user?.uid) return;
    if (!intakeValidation.valid) {
      setIntakeAttempted(true);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      onPushToast({
        tone: 'warning',
        title:
          lang === 'en'
            ? 'Complete candidate data before uploading'
            : 'يرجى استكمال بيانات المرشح قبل رفع الملف',
        message:
          lang === 'en'
            ? `Required fields: ${intakeValidation.missingLabelsEn.join(', ')}`
            : `الحقول المطلوبة: ${intakeValidation.missingLabelsAr.join('، ')}`,
      });
      return;
    }

    const files = Array.from(fileList).slice(0, 1);
    if (files.length === 0) return;

    const file = files[0];
    const lower = file.name.toLowerCase();
    const validExt = lower.endsWith('.pdf') || lower.endsWith('.docx') || lower.endsWith('.txt');
    if (!validExt || file.size <= 0 || file.size > MAX_FILE_BYTES) {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Invalid resume file' : 'ملف سيرة ذاتية غير صالح',
        message: `${file.name} (${!validExt ? 'PDF/DOCX/TXT only' : 'max 5 MB'})`,
      });
      return;
    }

    const sanitizedIntake = sanitizeEmployerManualIntake(intakeForm);
    if (!skipDuplicateCheck) {
      const fileSha256 = await computeFileSha256Hex(file);
      const duplicateMatch = findDuplicateEmployerUpload(
        {
          candidateName: sanitizedIntake.candidateNameHint,
          fileName: file.name,
          fileSha256,
        },
        employerResumes
      );
      if (duplicateMatch) {
        setPendingDuplicateUpload({
          file,
          sanitizedIntake,
          match: duplicateMatch,
        });
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        return;
      }
    }

    await commitEmployerUpload(file, sanitizedIntake);
  };

  const handleResolveDuplicateUploadUpdate = async () => {
    if (!user?.uid || !pendingDuplicateUpload) return;
    const { match, sanitizedIntake } = pendingDuplicateUpload;
    setUploadingFiles(true);
    try {
      const linkedRow = extractedRowBySourceId.get(match.existing.id) ?? null;
      await updateEmployerManualResumeIntake({
        resumeId: match.existing.id,
        intake: sanitizedIntake,
        actorUid: user.uid,
        syncExtractedRow: linkedRow,
      });
      const updatedPreview: EmployerResumeDoc = {
        ...match.existing,
        candidateNameHint: sanitizedIntake.candidateNameHint,
        companyName: sanitizedIntake.companyName,
        notes: sanitizedIntake.notes,
        jobTitle: sanitizedIntake.jobTitle,
        dateOfBirth: sanitizedIntake.dateOfBirth,
        age: sanitizedIntake.age,
        ageYears: sanitizedIntake.ageYears,
        area: sanitizedIntake.area,
        city: sanitizedIntake.city,
        educationMajor: sanitizedIntake.educationMajor,
        experiences: sanitizedIntake.experiences,
        englishLevel: sanitizedIntake.englishLevel,
        softwareSkills: sanitizedIntake.softwareSkills,
      };
      const hiddenByActiveFilter =
        hasActiveEmployerFilters &&
        filterEmployerManualResumes([updatedPreview], employerFilter).length === 0;
      if (hiddenByActiveFilter) {
        setEmployerFilter(createInitialEmployerFilterState());
      }
      setPendingDuplicateUpload(null);
      setPendingPrefillFile(null);
      setIntakePrefilledByCv(false);
      setPrefillDetectedLanguage(null);
      setPrefillWarning(null);
      setIntakeForm((prev) => createInitialEmployerIntakeForm(prev.companyName));
      setIntakeAttempted(false);
      focusEmployerUploadRow(match.existing.id, false);
      onPushToast({
        tone: 'success',
        title:
          lang === 'en'
            ? `Updated existing CV record for ${sanitizedIntake.candidateNameHint}`
            : `تم تحديث بيانات السيرة الحالية لـ ${sanitizedIntake.candidateNameHint}`,
        message: linkedRow
          ? lang === 'en'
            ? 'Metadata and extracted sheet row synced cleanly.'
            : 'تمت مزامنة البيانات وصف الجدول بنجاح.'
          : lang === 'en'
            ? 'Existing metadata updated without creating a duplicate file.'
            : 'تم تحديث البيانات دون إنشاء ملف مكرر.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not update existing record' : 'تعذر تحديث السجل الحالي',
        message: err instanceof Error ? err.message : 'Update failed.',
      });
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleDownloadPdf = async (item: ResumeBankDocumentItem) => {
    setDownloadingId(item.resume.id);
    try {
      const res = await downloadResumeBankItemAsPdf(item, lang);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'PDF downloaded' : 'تم تنزيل PDF',
        message: res.filename,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'PDF export failed' : 'فشل تصدير PDF',
        message: err instanceof Error ? err.message : 'Could not export PDF.',
      });
    } finally {
      setDownloadingId((curr) => (curr === item.resume.id ? null : curr));
    }
  };

  const recordFailedExtraction = (record: FailedExtractionRecord) => {
    setFailedExtractions((prev) => [
      record,
      ...prev.filter((item) => item.id !== record.id),
    ]);
  };

  const clearFailedExtraction = (resumeId: string) => {
    setFailedExtractions((prev) => prev.filter((item) => item.id !== resumeId));
  };

  const executeSingleExtraction = async (
    item: ResumeBankDocumentItem,
    options?: { targetRowId?: string; createSeparateRow?: boolean }
  ) => {
    if (!user?.uid) return;
    setExtractingId(item.resume.id);
    const section: ResumeBankSourceSection =
      item.kind === 'SEEKER' ? 'SEEKER_RESUMES' : 'EMPLOYER_UPLOADS';
    const candidateLabel =
      item.kind === 'SEEKER'
        ? item.resume.fullName || item.resume.versionName || item.resume.fileName
        : item.resume.candidateNameHint || item.resume.fileName;

    try {
      const saved = await extractResumeAndSaveRow({
        sourceSection: section,
        sourceResume: item.resume,
        actorUid: user.uid,
        providerPref: 'auto',
        targetRowId: options?.targetRowId,
        createSeparateRow: options?.createSeparateRow,
      });
      clearFailedExtraction(item.resume.id);
      setPendingDuplicateExtract(null);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Data extracted to sheet' : 'تم استخراج البيانات إلى الجدول',
        message: `${saved.applicantName || saved.sourceFileName} · ${saved.aiModel} (${saved.aiEffort})`,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unable to extract resume.';
      recordFailedExtraction({
        id: item.resume.id,
        sourceSection: section,
        sourceResume: item.resume,
        candidateLabel,
        fileName: item.resume.fileName,
        errorMessage,
        failedAt: Date.now(),
      });
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Extraction failed' : 'فشل استخراج البيانات',
        message:
          lang === 'en'
            ? `${errorMessage} — You can now add this resume's data manually in Extracted Candidate Data Sheet below.`
            : `${errorMessage} — يمكنك الآن إضافة بيانات هذه السيرة يدوياً في جدول البيانات المستخرجة أدناه.`,
      });
    } finally {
      setExtractingId((curr) => (curr === item.resume.id ? null : curr));
    }
  };

  const handleExtractSingle = async (item: ResumeBankDocumentItem) => {
    if (!user?.uid) return;
    const candidateName =
      item.kind === 'SEEKER'
        ? item.resume.fullName || item.resume.versionName
        : item.resume.candidateNameHint;
    const candidatePhone = item.kind === 'SEEKER' ? item.resume.phone : '';

    const duplicate = findDuplicateExtractionCandidate(
      {
        sourceResumeId: item.resume.id,
        candidateName,
        phone: candidatePhone,
      },
      extractedRows
    );

    if (duplicate) {
      setPendingDuplicateExtract({ item, match: duplicate });
      return;
    }

    await executeSingleExtraction(item);
  };

  const runBatchQueueItems = async (itemsToRun: BatchQueueItem[]) => {
    if (!user?.uid || itemsToRun.length === 0) return;
    setBatchRunning(true);
    let successCount = 0;
    let failCount = 0;
    let firstError = '';

    for (const queueItem of itemsToRun) {
      setExtractingId(queueItem.id);
      setBatchQueue((prev) =>
        prev.map((q) =>
          q.id === queueItem.id ? { ...q, status: 'extracting', errorMessage: undefined } : q
        )
      );
      try {
        await extractResumeAndSaveRow({
          sourceSection: queueItem.section,
          sourceResume: queueItem.sourceResume,
          actorUid: user.uid,
          providerPref: 'auto',
        });
        clearFailedExtraction(queueItem.id);
        successCount += 1;
        setBatchQueue((prev) =>
          prev.map((q) => (q.id === queueItem.id ? { ...q, status: 'done' } : q))
        );
      } catch (err) {
        failCount += 1;
        const msg = err instanceof Error ? err.message : 'Unable to extract resume.';
        if (!firstError) firstError = msg;
        recordFailedExtraction({
          id: queueItem.id,
          sourceSection: queueItem.section,
          sourceResume: queueItem.sourceResume,
          candidateLabel: queueItem.label,
          fileName: queueItem.fileName,
          errorMessage: msg,
          failedAt: Date.now(),
        });
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === queueItem.id ? { ...q, status: 'error', errorMessage: msg } : q
          )
        );
      }
    }

    setExtractingId(null);
    setBatchRunning(false);

    onPushToast({
      tone: failCount > 0 ? 'warning' : 'success',
      title:
        lang === 'en'
          ? `Extracted ${successCount} of ${itemsToRun.length} resumes`
          : `تم استخراج ${successCount} من ${itemsToRun.length} سيرة ذاتية`,
      message:
        failCount > 0
          ? lang === 'en'
            ? `${failCount} failed — retry or add them manually inside Extracted Candidate Data Sheet below${firstError ? ` (${firstError})` : '.'}`
            : `تعذر استخراج ${failCount} ملف — أعد المحاولة أو أضف بياناتها يدوياً في جدول البيانات المستخرجة أدناه.`
          : lang === 'en'
            ? 'Rows saved in the Google Sheets table below.'
            : 'تم حفظ الصفوف في الجدول التفاعلي أدناه.',
    });
  };

  const handleBatchExtract = async (
    section: ResumeBankSourceSection,
    items: Array<ResumeVersionDoc | EmployerResumeDoc>
  ) => {
    if (!user?.uid || items.length === 0 || batchRunning) return;
    const queue: BatchQueueItem[] = items.map((docItem) => ({
      id: docItem.id,
      section,
      label:
        section === 'SEEKER_RESUMES'
          ? (docItem as ResumeVersionDoc).fullName ||
            (docItem as ResumeVersionDoc).versionName ||
            docItem.fileName
          : (docItem as EmployerResumeDoc).candidateNameHint || docItem.fileName,
      fileName: docItem.fileName,
      status: 'queued',
      sourceResume: docItem,
    }));

    setBatchQueue(queue);
    if (section === 'SEEKER_RESUMES') {
      setSelectedSeekerIds(new Set());
    } else {
      setSelectedEmployerIds(new Set());
    }

    await runBatchQueueItems(queue);
  };

  const handleRetryFailedQueue = async () => {
    const failedItems = batchQueue.filter((item) => item.status === 'error');
    if (failedItems.length === 0 || batchRunning) return;
    await runBatchQueueItems(failedItems);
  };

  const handleSaveInlineMetadata = async (
    docItem: EmployerResumeDoc,
    sanitized: SanitizedEmployerManualIntake,
    syncExtractedSheet: boolean
  ) => {
    if (!user?.uid) return;
    setSavingMetadataId(docItem.id);
    try {
      const linkedRow = syncExtractedSheet
        ? extractedRowBySourceId.get(docItem.id) ?? null
        : null;
      await updateEmployerManualResumeIntake({
        resumeId: docItem.id,
        intake: sanitized,
        actorUid: user.uid,
        syncExtractedRow: linkedRow,
      });
      setEditingEmployerId((curr) => (curr === docItem.id ? null : curr));
      onPushToast({
        tone: 'success',
        title:
          lang === 'en'
            ? `Updated metadata for ${sanitized.candidateNameHint}`
            : `تم تحديث بيانات ${sanitized.candidateNameHint}`,
        message: linkedRow
          ? lang === 'en'
            ? `${sanitized.jobTitle} · ${sanitized.city} · Also synced Extracted Sheet row.`
            : `${sanitized.jobTitle} · ${sanitized.city} · وتمت المزامنة مع صف الجدول.`
          : lang === 'en'
            ? `${sanitized.jobTitle} · ${sanitized.city} (${sanitized.area}) · Ready for filtering.`
            : `${sanitized.jobTitle} · ${sanitized.city} (${sanitized.area}) · جاهز للتصفية.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Failed to save metadata' : 'تعذر حفظ البيانات',
        message: err instanceof Error ? err.message : 'Unable to save metadata.',
      });
    } finally {
      setSavingMetadataId((curr) => (curr === docItem.id ? null : curr));
    }
  };

  const handleDeleteEmployerUpload = async (docItem: EmployerResumeDoc) => {
    setDeletingEmployerId(docItem.id);
    try {
      await deleteEmployerManualResume(docItem.id);
      setEditingEmployerId((curr) => (curr === docItem.id ? null : curr));
      setSelectedEmployerIds((prev) => {
        const next = new Set(prev);
        next.delete(docItem.id);
        return next;
      });
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Resume removed' : 'تم حذف السيرة الذاتية',
        message: docItem.fileName,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'تعذر الحذف',
        message: err instanceof Error ? err.message : 'Unable to delete file.',
      });
    } finally {
      setDeletingEmployerId((curr) => (curr === docItem.id ? null : curr));
    }
  };

  const handleUpdateSheetCell = async (
    row: ResumeBankExtractionRow,
    field: ResumeBankEditableField,
    nextValue: string
  ) => {
    if (!user?.uid) return;
    try {
      await updateResumeBankCell({
        row,
        field,
        value: nextValue,
        updatedByUid: user.uid,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Cell save failed' : 'فشل حفظ التعديل',
        message: err instanceof Error ? err.message : 'Could not update cell.',
      });
    }
  };

  const handleDeleteSheetRow = async (row: ResumeBankExtractionRow) => {
    try {
      await deleteResumeBankExtractionRow(row.id);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Row removed' : 'تم حذف الصف',
        message: row.applicantName || row.sourceFileName,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'تعذر الحذف',
        message: err instanceof Error ? err.message : 'Could not delete extracted row.',
      });
    }
  };

  const handleSaveManualSheetRow = async (params: {
    sourceSection: ResumeBankSourceSection;
    sourceResume: ResumeVersionDoc | EmployerResumeDoc;
    fields: Partial<ResumeBankExtractionFields>;
  }) => {
    if (!user?.uid) return;
    try {
      const saved = await saveManualResumeBankExtractionRow({
        sourceSection: params.sourceSection,
        sourceResume: params.sourceResume,
        fields: params.fields,
        actorUid: user.uid,
      });
      clearFailedExtraction(params.sourceResume.id);
      onPushToast({
        tone: 'success',
        title:
          lang === 'en'
            ? 'Manual candidate row saved to sheet'
            : 'تم حفظ بيانات المرشح يدوياً في الجدول',
        message: saved.applicantName || saved.sourceFileName,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not save manual row' : 'تعذر حفظ الصف اليدوي',
        message: err instanceof Error ? err.message : 'Failed to save manual entry.',
      });
      throw err;
    }
  };

  const toggleSeekerSelect = (id: string, checked: boolean) => {
    setSelectedSeekerIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleEmployerSelect = (id: string, checked: boolean) => {
    setSelectedEmployerIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const activeEngineLabel = aiStatus?.anthropicConfigured
    ? `${RESUME_BANK_CLAUDE_MODEL} (${RESUME_BANK_CLAUDE_EFFORT})`
    : lang === 'en'
      ? `${RESUME_BANK_CLAUDE_MODEL} (${RESUME_BANK_CLAUDE_EFFORT}) · Gemini fallback`
      : `${RESUME_BANK_CLAUDE_MODEL} (${RESUME_BANK_CLAUDE_EFFORT}) · بديل Gemini`;

  return (
    <div className="space-y-8">
      {/* KPI / Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            {lang === 'en' ? 'Job Seeker Resumes' : 'سير الباحثين عن عمل'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {seekerResumes.length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            {lang === 'en' ? 'Employer Manual Uploads' : 'سير أصحاب العمل المرفوعة'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {employerResumes.length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            {lang === 'en' ? 'Extracted Sheet Rows' : 'صفوف الجدول المستخرجة'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {extractedRows.length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            {lang === 'en' ? 'AI Extractor Model' : 'نموذج الاستخراج الذكي'}
          </p>
          <p className="mt-1 truncate font-mono text-sm font-semibold text-foreground" title={activeEngineLabel}>
            {activeEngineLabel}
          </p>
        </div>
      </div>

      {/* Section Filter Switcher & Live Queue Panel */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-border bg-secondary p-1">
            {[
              { id: 'ALL', en: 'All Resume Sections', ar: 'جميع الأقسام' },
              { id: 'SEEKERS', en: '1. Job Seeker Resumes', ar: '1. سير الباحثين عن عمل' },
              { id: 'EMPLOYERS', en: '2. Employer Manual Uploads', ar: '2. سير أصحاب العمل' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionView(tab.id as 'ALL' | 'SEEKERS' | 'EMPLOYERS')}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  sectionView === tab.id
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {lang === 'en' ? tab.en : tab.ar}
              </button>
            ))}
          </div>
        </div>

        {batchQueue.length > 0 && (
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                {batchRunning ? (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                )}
                <span>
                  {lang === 'en' ? 'Batch AI Extraction Queue' : 'قائمة انتظار الاستخراج الذكي'}
                </span>
                <span className="font-mono font-normal text-muted-foreground tabular-nums">
                  · {batchQueue.filter((q) => q.status === 'done').length}/{batchQueue.length}{' '}
                  {lang === 'en' ? 'completed' : 'مكتمل'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!batchRunning && batchQueue.some((q) => q.status === 'error') && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleRetryFailedQueue()}
                    className="whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">
                      {lang === 'en'
                        ? `Retry Failed (${batchQueue.filter((q) => q.status === 'error').length})`
                        : `إعادة محاولة الفاشل (${batchQueue.filter((q) => q.status === 'error').length})`}
                    </span>
                  </Button>
                )}
                {!batchRunning && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setBatchQueue([])}
                    className="whitespace-nowrap shrink-0"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Dismiss' : 'إخفاء'}</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{
                  width: `${Math.round(
                    (batchQueue.filter((q) => q.status === 'done').length / batchQueue.length) * 100
                  )}%`,
                }}
              />
            </div>

            <div className="grid max-h-40 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {batchQueue.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/30 px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{item.label}</div>
                    <div className="truncate text-[11px] text-muted-foreground">{item.fileName}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'error' && !extractedSourceIdSet.has(item.id) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRequestedManualResumeId(item.id);
                          window.requestAnimationFrame(() => {
                            document
                              .getElementById('resume-bank-sheet')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          });
                        }}
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Add Manually' : 'إضافة يدوياً'}</span>
                      </Button>
                    )}
                    <span
                      className={`shrink-0 whitespace-nowrap font-mono text-[11px] font-medium ${
                        item.status === 'done'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.status === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : item.status === 'extracting'
                              ? 'text-primary'
                              : 'text-muted-foreground'
                      }`}
                      title={item.errorMessage || ''}
                    >
                      {item.status === 'done'
                        ? lang === 'en'
                          ? 'Done'
                          : 'تم'
                        : item.status === 'error'
                          ? lang === 'en'
                            ? 'Failed'
                            : 'فشل'
                          : item.status === 'extracting'
                            ? lang === 'en'
                              ? 'Extracting...'
                              : 'جاري...'
                            : lang === 'en'
                              ? 'Queued'
                              : 'في الانتظار'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {pendingDuplicateExtract && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold text-foreground">
                  {lang === 'en'
                    ? 'Candidate already exists in Extracted Sheet'
                    : 'المرشح موجود مسبقاً في جدول الاستخراج'}
                </p>
                <p className="text-muted-foreground">
                  {lang === 'en'
                    ? `Matched "${pendingDuplicateExtract.match.existingRow.applicantName || pendingDuplicateExtract.match.existingRow.sourceFileName}" (${pendingDuplicateExtract.match.reason}). Update the existing row or insert as a separate row?`
                    : `تطابق مع "${pendingDuplicateExtract.match.existingRow.applicantName || pendingDuplicateExtract.match.existingRow.sourceFileName}". هل تريد تحديث الصف الحالي أم إضافة صف جديد؟`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={Boolean(extractingId)}
                onClick={() =>
                  void executeSingleExtraction(pendingDuplicateExtract.item, {
                    targetRowId: pendingDuplicateExtract.match.existingRow.id,
                  })
                }
              >
                <span>{lang === 'en' ? 'Overwrite Existing Row' : 'تحديث الصف الحالي'}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={Boolean(extractingId)}
                onClick={() =>
                  void executeSingleExtraction(pendingDuplicateExtract.item, {
                    createSeparateRow: true,
                  })
                }
              >
                <span>{lang === 'en' ? 'Keep as New Row' : 'إضافة كصف جديد'}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setPendingDuplicateExtract(null)}
              >
                <span>{lang === 'en' ? 'Cancel' : 'إلغاء'}</span>
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 1: JOB SEEKER RESUMES */}
      {(sectionView === 'ALL' || sectionView === 'SEEKERS') && (
        <section
          id="resume-bank-seekers"
          className="rounded-xl border border-border bg-card overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                {lang === 'en' ? 'Section 01' : 'القسم 01'}
              </p>
              <h2 className="font-display text-lg font-semibold text-foreground">
                {lang === 'en'
                  ? 'Job Seeker Resumes'
                  : 'السير الذاتية المرفوعة من الباحثين عن عمل'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {lang === 'en'
                  ? 'Shared read access across verified employers and admins. View, download as PDF, or extract into the spreadsheet.'
                  : 'عرض مشترك لجميع أصحاب العمل الموثقين والمديرين. يمكنك المعاينة والتحميل كـ PDF والاستخراج للجدول.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56 sm:w-64">
                <Search
                  className="pointer-events-none absolute top-2.5 h-3.5 w-3.5 text-muted-foreground ltr:left-3 rtl:right-3"
                  aria-hidden="true"
                />
                <Input
                  inputSize="sm"
                  value={seekerSearch}
                  onChange={(e) => setSeekerSearch(e.target.value)}
                  placeholder={lang === 'en' ? 'Search seeker CVs...' : 'بحث في سير الباحثين...'}
                  className="ltr:pl-8 rtl:pr-8"
                />
              </div>
              {selectedSeekerIds.size > 0 && (
                <Button
                  size="sm"
                  disabled={Boolean(extractingId) || batchRunning}
                  onClick={() =>
                    void handleBatchExtract(
                      'SEEKER_RESUMES',
                      seekerResumes.filter((r) => selectedSeekerIds.has(r.id))
                    )
                  }
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? `Extract Selected (${selectedSeekerIds.size})`
                      : `استخراج المحدد (${selectedSeekerIds.size})`}
                  </span>
                </Button>
              )}
            </div>
          </div>

          {!loadingSeekers && filteredSeekerResumes.length > 0 && (
            <BatchExtractCountBar
              lang={lang}
              totalVisible={filteredSeekerResumes.length}
              unextractedCount={seekerBatchSelection.unextractedCount}
              scope={seekerExtractScope}
              onScopeChange={setSeekerExtractScope}
              countValue={seekerExtractCount}
              onCountChange={setSeekerExtractCount}
              eligibleCount={seekerBatchSelection.eligibleItems.length}
              effectiveExtractCount={seekerBatchSelection.selectedItems.length}
              disabled={Boolean(extractingId) || batchRunning}
              isRunningHere={batchRunning && activeBatchSection === 'SEEKER_RESUMES'}
              batchDoneCount={batchDoneCount}
              batchTotalCount={batchQueue.length}
              onExtractCount={() =>
                void handleBatchExtract('SEEKER_RESUMES', seekerBatchSelection.selectedItems)
              }
              inputId="rb-seeker-extract-count"
              scopeId="rb-seeker-extract-scope"
            />
          )}

          {loadingSeekers ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : filteredSeekerResumes.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<FolderOpen className="h-5 w-5" />}
                title={lang === 'en' ? 'No job seeker resumes found' : 'لا توجد سير ذاتية للباحثين'}
                description={
                  lang === 'en'
                    ? 'When job seekers upload or build resumes, they appear here automatically.'
                    : 'عند رفع الباحثين عن عمل لسيرهم الذاتية ستظهر هنا تلقائياً.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th className="w-10 px-4 py-2.5 text-center">
                      <Checkbox
                        checked={
                          filteredSeekerResumes.length > 0 &&
                          filteredSeekerResumes.every((r) => selectedSeekerIds.has(r.id))
                        }
                        onChange={(checked) => {
                          if (checked) {
                            setSelectedSeekerIds(new Set(filteredSeekerResumes.map((r) => r.id)));
                          } else {
                            setSelectedSeekerIds(new Set());
                          }
                        }}
                        ariaLabel={lang === 'en' ? 'Select all seeker resumes' : 'تحديد الكل'}
                      />
                    </th>
                    <th className="px-4 py-2.5 text-start">
                      {lang === 'en' ? 'Candidate & Profile' : 'المرشح والتخصص'}
                    </th>
                    <th className="px-4 py-2.5 text-start">
                      {lang === 'en' ? 'File / Source' : 'الملف / المصدر'}
                    </th>
                    <th className="px-4 py-2.5 text-end">
                      {lang === 'en' ? 'Actions' : 'الإجراءات'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredSeekerResumes.map((resume) => {
                    const isExtracted = extractedSourceIdSet.has(resume.id);
                    const isExtractingRow = extractingId === resume.id;
                    const isDownloadingRow = downloadingId === resume.id;
                    const item: ResumeBankDocumentItem = { kind: 'SEEKER', resume };

                    return (
                      <tr key={resume.id} className="hover:bg-secondary/20">
                        <td className="px-4 py-3 text-center align-middle">
                          <Checkbox
                            checked={selectedSeekerIds.has(resume.id)}
                            onChange={(checked) => toggleSeekerSelect(resume.id, checked)}
                            ariaLabel={`Select ${resume.fullName || resume.fileName}`}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <div className="font-medium text-foreground">
                            {resume.fullName || resume.versionName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {[
                              resume.jobTitle || resume.headline || resume.specialization,
                              resume.city,
                              `${resume.yearsExperience} yrs`,
                              isExtracted ? (lang === 'en' ? 'Extracted' : 'مستخرج') : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle text-xs text-muted-foreground">
                          <div className="flex items-center gap-1.5 font-medium text-foreground">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                            <span className="max-w-[240px] truncate">{resume.fileName}</span>
                          </div>
                          <div className="font-mono text-[11px] tabular-nums">
                            {formatBytes(resume.fileSizeBytes)}
                            {resume.binaryStorageMode === 'firestore-chunks'
                              ? ' · Original binary'
                              : ' · Builder CV'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-end align-middle">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setViewerItem(item)}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{lang === 'en' ? 'View' : 'عرض'}</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isDownloadingRow}
                              onClick={() => void handleDownloadPdf(item)}
                            >
                              {isDownloadingRow ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{lang === 'en' ? 'Download PDF' : 'PDF'}</span>
                            </Button>
                            <Button
                              size="sm"
                              disabled={Boolean(extractingId) || batchRunning}
                              onClick={() => void handleExtractSingle(item)}
                            >
                              {isExtractingRow ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{lang === 'en' ? 'Extract Data' : 'استخراج البيانات'}</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: EMPLOYER MANUAL UPLOADS */}
      {(sectionView === 'ALL' || sectionView === 'EMPLOYERS') && (
        <section
          id="resume-bank-employers"
          className="rounded-xl border border-border bg-card overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                {lang === 'en' ? 'Section 02' : 'القسم 02'}
              </p>
              <h2 className="font-display text-lg font-semibold text-foreground">
                {lang === 'en'
                  ? 'Employer Manual Uploads & Candidate Filtering'
                  : 'السير الذاتية المرفوعة يدوياً والتصفية المتقدمة'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {lang === 'en'
                  ? 'Enter structured candidate metadata before uploading a CV (.pdf, .docx, .txt up to 5 MB) to enable fast filtering and instant AI sheet enrichment.'
                  : 'أدخل بيانات المرشح المطلوبة قبل رفع ملف السيرة الذاتية لتفعيل التصفية السريعة وإثراء جدول الاستخراج.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowEmployerFilters((v) => !v)}
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? showEmployerFilters
                      ? 'Hide Filters'
                      : 'Show Filters'
                    : showEmployerFilters
                      ? 'إخفاء الفلاتر'
                      : 'عرض الفلاتر'}
                </span>
              </Button>
              {selectedEmployerIds.size > 0 && (
                <Button
                  size="sm"
                  disabled={Boolean(extractingId) || batchRunning}
                  onClick={() =>
                    void handleBatchExtract(
                      'EMPLOYER_UPLOADS',
                      employerResumes.filter((r) => selectedEmployerIds.has(r.id))
                    )
                  }
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? `Extract Selected (${selectedEmployerIds.size})`
                      : `استخراج المحدد (${selectedEmployerIds.size})`}
                  </span>
                </Button>
              )}
            </div>
          </div>

          {/* Pre-Upload Candidate Intake Form (CV-First Auto-Fill + Manual Entry) */}
          <div className="border-b border-border bg-secondary/15 p-5 space-y-5">
            {/* Optional CV-First Smart Auto-Fill Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? 'Quick Start: Auto-Fill Intake from CV File (Optional)'
                      : 'بداية سريعة: تعبئة الحقول تلقائياً من السيرة الذاتية (اختياري)'}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {pendingPrefillFile
                    ? prefillWarning
                      ? lang === 'en'
                        ? `Queued "${pendingPrefillFile.name}", but auto-fill could not read candidate fields (${prefillWarning}). Complete the required fields manually below, then click Upload.`
                        : `تم تجهيز "${pendingPrefillFile.name}" لكن تعذر استخراج البيانات تلقائياً (${prefillWarning}). يرجى إكمال الحقول يدوياً ثم الرفع.`
                      : lang === 'en'
                        ? `Loaded "${pendingPrefillFile.name}"${
                            prefillDetectedLanguage === 'ARABIC' || prefillDetectedLanguage === 'MIXED'
                              ? ' (Arabic CV detected — translated & filled in English)'
                              : prefillDetectedLanguage === 'ENGLISH'
                                ? ' (English CV detected)'
                                : ''
                          }. Review the fields below and click "Upload ${pendingPrefillFile.name}" in Step 2.`
                        : `تم تحميل "${pendingPrefillFile.name}"${
                            prefillDetectedLanguage === 'ARABIC' || prefillDetectedLanguage === 'MIXED'
                              ? ' (سيرة عربية — تمت الترجمة والتعبئة بالإنجليزية)'
                              : prefillDetectedLanguage === 'ENGLISH'
                                ? ' (سيرة إنجليزية)'
                                : ''
                          }. راجع الحقول أدناه ثم اضغط على زر الرفع في الخطوة 2.`
                    : lang === 'en'
                      ? 'Pick a PDF, DOCX, or TXT resume once to detect language (Arabic CVs are auto-translated to English) and pre-fill intake fields.'
                      : 'اختر ملف PDF أو DOCX أو TXT مرة واحدة لفحص اللغة (تُترجم السير العربية تلقائياً للإنجليزية) وتعبئة البيانات.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={prefillInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) void handlePrefillFromCv(selected);
                  }}
                />
                {pendingPrefillFile && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setPendingPrefillFile(null);
                      setPendingDuplicateUpload(null);
                      setPrefillDetectedLanguage(null);
                      setPrefillWarning(null);
                      setIntakeAttempted(false);
                      if (intakePrefilledByCv) {
                        setIntakeForm((prev) => createInitialEmployerIntakeForm(prev.companyName));
                        setIntakePrefilledByCv(false);
                      }
                    }}
                  >
                    <span>{lang === 'en' ? 'Clear File' : 'إلغاء الملف'}</span>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={prefillingCv}
                  onClick={() => prefillInputRef.current?.click()}
                  className="whitespace-nowrap shrink-0"
                >
                  {prefillingCv ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  )}
                  <span>
                    {prefillingCv
                      ? lang === 'en'
                        ? 'Reading CV...'
                        : 'جاري قراءة السيرة...'
                      : lang === 'en'
                        ? 'Choose CV to Auto-Fill'
                        : 'اختر السيرة للملء التلقائي'}
                  </span>
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  {lang === 'en'
                    ? 'Step 1 · Candidate Data (Required Before Uploading CV)'
                    : 'الخطوة 1 · بيانات المرشح (إلزامية قبل رفع السيرة الذاتية)'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'Fields marked with * must be entered to unlock the CV file upload below.'
                    : 'الحقول المميزة بعلامة * مطلوبة لتفعيل رفع ملف السيرة الذاتية أدناه.'}
                </p>
              </div>
              <span
                className={`font-mono text-xs tabular-nums ${
                  intakeValidation.valid
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : 'text-muted-foreground'
                }`}
              >
                {intakeValidation.valid
                  ? lang === 'en'
                    ? 'Ready for file upload'
                    : 'البيانات مكتملة لرفع الملف'
                  : lang === 'en'
                    ? `${intakeValidation.missingLabelsEn.length} required remaining`
                    : `متبقي ${intakeValidation.missingLabelsAr.length} حقول`}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Name */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-name">
                  {lang === 'en' ? 'Name *' : 'الاسم *'}
                </Label>
                <Input
                  id="rb-intake-name"
                  inputSize="sm"
                  variant={intakeAttempted && intakeValidation.fieldErrors.candidateName ? 'error' : 'default'}
                  value={intakeForm.candidateName}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({ ...prev, candidateName: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'e.g. Mohamed Sabry' : 'مثال: محمد صبري'}
                />
                {intakeAttempted && intakeValidation.fieldErrors.candidateName && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {intakeValidation.fieldErrors.candidateName}
                  </p>
                )}
              </div>

              {/* Job Title */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-job-title">
                  {lang === 'en' ? 'Job Title *' : 'المسمى الوظيفي *'}
                </Label>
                <Input
                  id="rb-intake-job-title"
                  inputSize="sm"
                  variant={intakeAttempted && intakeValidation.fieldErrors.jobTitle ? 'error' : 'default'}
                  value={intakeForm.jobTitle}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({ ...prev, jobTitle: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'e.g. Senior Site Engineer' : 'مثال: مهندس موقع أول'}
                />
                {intakeAttempted && intakeValidation.fieldErrors.jobTitle && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {intakeValidation.fieldErrors.jobTitle}
                  </p>
                )}
              </div>

              {/* Date of Birth */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-dob">
                  {lang === 'en' ? 'Date of Birth (Optional)' : 'تاريخ الميلاد (اختياري)'}
                </Label>
                <Input
                  id="rb-intake-dob"
                  type="date"
                  max={todayIso}
                  inputSize="sm"
                  variant={intakeAttempted && intakeValidation.fieldErrors.dateOfBirth ? 'error' : 'default'}
                  value={intakeForm.dateOfBirth}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({ ...prev, dateOfBirth: e.target.value }))
                  }
                />
                {intakeAttempted && intakeValidation.fieldErrors.dateOfBirth && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {intakeValidation.fieldErrors.dateOfBirth}
                  </p>
                )}
              </div>

              {/* Age (Calculated by DOB) */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-age">
                  {lang === 'en' ? 'Age (Calculated by DOB)' : 'العمر (محسوب تلقائياً)'}
                </Label>
                <div
                  id="rb-intake-age"
                  className="flex h-9 items-center justify-between rounded-lg border border-input bg-secondary/40 px-3 font-mono text-xs tabular-nums text-foreground"
                >
                  <span>
                    {calculatedAge.valid && calculatedAge.ageYears !== null
                      ? lang === 'en'
                        ? `${calculatedAge.ageYears} years`
                        : `${calculatedAge.ageYears} سنة`
                      : '—'}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {lang === 'en' ? 'Auto' : 'تلقائي'}
                  </span>
                </div>
              </div>

              {/* Area */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-area">
                  {lang === 'en' ? 'Area *' : 'المنطقة / الحي *'}
                </Label>
                <Input
                  id="rb-intake-area"
                  inputSize="sm"
                  variant={intakeAttempted && intakeValidation.fieldErrors.area ? 'error' : 'default'}
                  value={intakeForm.area}
                  onChange={(e) => setIntakeForm((prev) => ({ ...prev, area: e.target.value }))}
                  placeholder={lang === 'en' ? 'e.g. Nasr City, Maadi, Dokki' : 'مثال: مدينة نصر، المعادي'}
                />
                {intakeAttempted && intakeValidation.fieldErrors.area && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {intakeValidation.fieldErrors.area}
                  </p>
                )}
              </div>

              {/* City */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-city">
                  {lang === 'en' ? 'City *' : 'المدينة *'}
                </Label>
                <Select
                  id="rb-intake-city"
                  inputSize="sm"
                  variant={intakeAttempted && intakeValidation.fieldErrors.city ? 'error' : 'default'}
                  value={intakeForm.city}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({
                      ...prev,
                      city: e.target.value as EmployerUploadCity | '',
                    }))
                  }
                >
                  <option value="">
                    {lang === 'en' ? 'Select city...' : 'اختر المدينة...'}
                  </option>
                  {EMPLOYER_UPLOAD_CITIES.map((cityOption) => (
                    <option key={cityOption} value={cityOption}>
                      {cityOption}
                    </option>
                  ))}
                </Select>
                {intakeAttempted && intakeValidation.fieldErrors.city && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {intakeValidation.fieldErrors.city}
                  </p>
                )}
              </div>

              {/* Education Major */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-major">
                  {lang === 'en' ? 'Education Major *' : 'التخصص الدراسي *'}
                </Label>
                <Input
                  id="rb-intake-major"
                  inputSize="sm"
                  variant={intakeAttempted && intakeValidation.fieldErrors.educationMajor ? 'error' : 'default'}
                  value={intakeForm.educationMajor}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({ ...prev, educationMajor: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'e.g. Civil Engineering, HR' : 'مثال: هندسة مدنية، إدارة أعمال'}
                />
                {intakeAttempted && intakeValidation.fieldErrors.educationMajor && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {intakeValidation.fieldErrors.educationMajor}
                  </p>
                )}
              </div>

              {/* English Level */}
              <div className="space-y-1">
                <Label htmlFor="rb-intake-english">
                  {lang === 'en' ? 'English Level *' : 'مستوى اللغة الإنجليزية *'}
                </Label>
                <Select
                  id="rb-intake-english"
                  inputSize="sm"
                  variant={intakeAttempted && intakeValidation.fieldErrors.englishLevel ? 'error' : 'default'}
                  value={intakeForm.englishLevel}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({
                      ...prev,
                      englishLevel: e.target.value as EmployerEnglishLevel | '',
                    }))
                  }
                >
                  <option value="">
                    {lang === 'en' ? 'Select English level...' : 'اختر مستوى الإنجليزية...'}
                  </option>
                  {EMPLOYER_ENGLISH_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </Select>
                {intakeAttempted && intakeValidation.fieldErrors.englishLevel && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {intakeValidation.fieldErrors.englishLevel}
                  </p>
                )}
              </div>
            </div>

            {/* Experience Builder (up to 3 experiences: job, company, start, end) */}
            <div className="space-y-2.5 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? `Experience * (${intakeForm.noPriorExperience ? 0 : intakeForm.experiences.length}/${MAX_EMPLOYER_EXPERIENCES} max)`
                      : `الخبرات العملية * (${intakeForm.noPriorExperience ? 0 : intakeForm.experiences.length}/${MAX_EMPLOYER_EXPERIENCES} حد أقصى)`}
                  </span>
                  <Checkbox
                    id="rb-intake-no-exp"
                    checked={intakeForm.noPriorExperience}
                    onChange={(checked) =>
                      setIntakeForm((prev) => ({
                        ...prev,
                        noPriorExperience: checked,
                      }))
                    }
                    label={
                      lang === 'en'
                        ? 'Fresh graduate / No prior experience'
                        : 'حديث تخرج / بدون خبرة سابقة'
                    }
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    intakeForm.noPriorExperience ||
                    intakeForm.experiences.length >= MAX_EMPLOYER_EXPERIENCES
                  }
                  onClick={addExperienceRow}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? `Add Experience (${intakeForm.experiences.length}/${MAX_EMPLOYER_EXPERIENCES})`
                      : `إضافة خبرة (${intakeForm.experiences.length}/${MAX_EMPLOYER_EXPERIENCES})`}
                  </span>
                </Button>
              </div>

              {!intakeForm.noPriorExperience && (
                <div className="space-y-2">
                  {intakeForm.experiences.map((exp, idx) => {
                    const isPresent = exp.end === 'Present';
                    return (
                      <div
                        key={`exp-row-${idx}`}
                        className="grid gap-2.5 rounded-lg border border-border bg-card p-3 sm:grid-cols-12 sm:items-end"
                      >
                        <div className="space-y-1 sm:col-span-3">
                          <Label htmlFor={`rb-exp-job-${idx}`}>
                            {lang === 'en' ? `Job #${idx + 1} *` : `الوظيفة #${idx + 1} *`}
                          </Label>
                          <Input
                            id={`rb-exp-job-${idx}`}
                            inputSize="sm"
                            value={exp.job}
                            onChange={(e) => updateExperienceRow(idx, 'job', e.target.value)}
                            placeholder={lang === 'en' ? 'e.g. HR Coordinator' : 'مثال: منسق موارد بشرية'}
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-3">
                          <Label htmlFor={`rb-exp-company-${idx}`}>
                            {lang === 'en' ? 'Company *' : 'الشركة *'}
                          </Label>
                          <Input
                            id={`rb-exp-company-${idx}`}
                            inputSize="sm"
                            value={exp.company}
                            onChange={(e) => updateExperienceRow(idx, 'company', e.target.value)}
                            placeholder={lang === 'en' ? 'e.g. Orascom Construction' : 'مثال: أوراسكوم للإنشاءات'}
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                          <Label htmlFor={`rb-exp-start-${idx}`}>
                            {lang === 'en' ? 'Start (Optional)' : 'البداية (اختياري)'}
                          </Label>
                          <Input
                            id={`rb-exp-start-${idx}`}
                            type="month"
                            inputSize="sm"
                            value={exp.start}
                            onChange={(e) => updateExperienceRow(idx, 'start', e.target.value)}
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-3">
                          <div className="flex items-center justify-between gap-2">
                            <Label htmlFor={`rb-exp-end-${idx}`}>
                              {lang === 'en' ? 'End (Optional)' : 'النهاية (اختياري)'}
                            </Label>
                            <Checkbox
                              id={`rb-exp-present-${idx}`}
                              checked={isPresent}
                              onChange={(checked) =>
                                updateExperienceRow(idx, 'end', checked ? 'Present' : '')
                              }
                              label={lang === 'en' ? 'Present' : 'حتى الآن'}
                            />
                          </div>
                          {isPresent ? (
                            <div className="flex h-9 items-center rounded-lg border border-input bg-secondary/40 px-3 text-xs font-medium text-foreground">
                              {lang === 'en' ? 'Present (Current role)' : 'حتى الآن (العمل الحالي)'}
                            </div>
                          ) : (
                            <Input
                              id={`rb-exp-end-${idx}`}
                              type="month"
                              inputSize="sm"
                              value={exp.end}
                              onChange={(e) => updateExperienceRow(idx, 'end', e.target.value)}
                            />
                          )}
                        </div>

                        <div className="flex justify-end sm:col-span-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={intakeForm.experiences.length <= 1}
                            aria-label={lang === 'en' ? 'Remove experience' : 'حذف الخبرة'}
                            onClick={() => removeExperienceRow(idx)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {intakeAttempted && intakeValidation.fieldErrors.experiences && (
                <p className="text-[11px] text-red-600 dark:text-red-400">
                  {intakeValidation.fieldErrors.experiences}
                </p>
              )}
            </div>

            {/* Software Multi-Checkbox & Optional Team/Notes */}
            <div className="grid gap-4 border-t border-border pt-4 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-6">
                <Label>
                  {lang === 'en' ? 'Software Proficiency (Multi-select)' : 'إجادة البرامج (اختيار متعدد)'}
                </Label>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                  {EMPLOYER_SOFTWARE_OPTIONS.map((sw) => (
                    <Checkbox
                      key={sw}
                      id={`rb-intake-sw-${sw}`}
                      checked={intakeForm.softwareSkills.includes(sw)}
                      onChange={(checked) => toggleIntakeSoftware(sw, checked)}
                      label={sw}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1 lg:col-span-3">
                <Label htmlFor="rb-upload-company">
                  {lang === 'en' ? 'Company / Team Tag (Optional)' : 'اسم الشركة / الفريق (اختياري)'}
                </Label>
                <Input
                  id="rb-upload-company"
                  inputSize="sm"
                  value={intakeForm.companyName}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({ ...prev, companyName: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'e.g. Al-Bina Civil Contracting' : 'مثال: شركة البناء للمقاولات'}
                />
              </div>

              <div className="space-y-1 lg:col-span-3">
                <Label htmlFor="rb-upload-notes">
                  {lang === 'en' ? 'Recruiter Notes (Optional)' : 'ملاحظات إضافية (اختياري)'}
                </Label>
                <Input
                  id="rb-upload-notes"
                  inputSize="sm"
                  value={intakeForm.notes}
                  onChange={(e) =>
                    setIntakeForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'e.g. Available immediately, Q2 project' : 'مثال: متاح فوراً'}
                />
              </div>
            </div>

            {/* Duplicate Candidate Warning Before Upload */}
            {pendingDuplicateUpload && (() => {
              const existing = pendingDuplicateUpload.match.existing;
              const matchReason = pendingDuplicateUpload.match.matchReason;
              const reasonLabel =
                matchReason === 'SHA256'
                  ? lang === 'en'
                    ? 'Identical file content (SHA-256)'
                    : 'نفس محتوى الملف (SHA-256)'
                  : matchReason === 'NAME'
                    ? lang === 'en'
                      ? 'Same candidate name'
                      : 'نفس اسم المرشح'
                    : lang === 'en'
                      ? 'Same filename'
                      : 'نفس اسم الملف';
              const visibleIndex = filteredEmployerResumes.findIndex((r) => r.id === existing.id);
              const isHiddenByFilter = hasActiveEmployerFilters && visibleIndex === -1;

              return (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-semibold text-foreground">
                        {lang === 'en'
                          ? `Possible Duplicate CV in Employer Bank · ${reasonLabel}`
                          : `احتمال تكرار السيرة الذاتية · ${reasonLabel}`}
                      </p>
                      <p className="text-muted-foreground">
                        {lang === 'en'
                          ? `Matched existing record: "${existing.candidateNameHint || existing.fileName}" · Stored file: "${existing.fileName}"${existing.uploadedByName ? ` · Uploaded by ${existing.uploadedByName}` : ''}.`
                          : `تطابق مع السجل الحالي: "${existing.candidateNameHint || existing.fileName}" · الملف المحفوظ: "${existing.fileName}"${existing.uploadedByName ? ` · بواسطة ${existing.uploadedByName}` : ''}.`}
                      </p>
                      <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        {isHiddenByFilter
                          ? lang === 'en'
                            ? 'Note: This existing file is currently hidden by your active filters below — click "Locate in Uploaded Files" to reveal it.'
                            : 'ملاحظة: هذا الملف مخفي حالياً بسبب الفلاتر النشطة أدناه — اضغط "عرض موقعه في القائمة" لإظهاره.'
                          : visibleIndex >= 0
                            ? lang === 'en'
                              ? `Currently listed at Row #${visibleIndex + 1} of ${filteredEmployerResumes.length} in Uploaded Files below.`
                              : `موجود حالياً في الصف #${visibleIndex + 1} من ${filteredEmployerResumes.length} في قائمة الملفات المرفوعة أدناه.`
                            : lang === 'en'
                              ? 'Update its metadata, inspect it below, or choose "Upload as Separate Copy" to keep both.'
                              : 'يمكنك تحديث بياناته أو معاينته أو اختيار "رفع كنسخة منفصلة".'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => focusEmployerUploadRow(existing.id, true)}
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Locate in Uploaded Files' : 'عرض موقعه في القائمة'}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setViewerItem({ kind: 'EMPLOYER', resume: existing })}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'View Existing CV' : 'معاينة الملف الحالي'}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={uploadingFiles}
                      onClick={() => void handleResolveDuplicateUploadUpdate()}
                    >
                      <span>{lang === 'en' ? 'Update Existing Metadata' : 'تحديث البيانات الحالية'}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingFiles}
                      onClick={() =>
                        void commitEmployerUpload(
                          pendingDuplicateUpload.file,
                          pendingDuplicateUpload.sanitizedIntake
                        )
                      }
                    >
                      <span>{lang === 'en' ? 'Upload as Separate Copy' : 'رفع كنسخة منفصلة'}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setPendingDuplicateUpload(null)}
                    >
                      <span>{lang === 'en' ? 'Cancel' : 'إلغاء'}</span>
                    </Button>
                  </div>
                </div>
              );
            })()}

            {/* Step 2: CV File Dropzone (Gated on Valid Intake) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (e.dataTransfer.files?.length) {
                  void handleUploadEmployerFiles(e.dataTransfer.files);
                }
              }}
              className={`flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-5 py-5 text-center transition-colors ${
                !intakeValidation.valid
                  ? 'border-border bg-secondary/30'
                  : dragActive
                    ? 'border-primary bg-primary/5'
                    : 'border-primary/50 bg-card hover:border-primary'
              }`}
            >
              <Upload
                className={`h-5 w-5 ${intakeValidation.valid ? 'text-primary' : 'text-muted-foreground'}`}
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  {intakeValidation.valid
                    ? lang === 'en'
                      ? `Step 2 · Drop or upload CV file for ${intakeForm.candidateName.trim()}`
                      : `الخطوة 2 · اسحب أو ارفع ملف السيرة الذاتية لـ ${intakeForm.candidateName.trim()}`
                    : lang === 'en'
                      ? 'Step 2 · Complete the required candidate fields above to upload a CV file'
                      : 'الخطوة 2 · استكمل بيانات المرشح المطلوبة أعلاه لتفعيل رفع السيرة الذاتية'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {intakeValidation.valid
                    ? lang === 'en'
                      ? '.pdf, .docx, or .txt up to 5 MB · Magic-byte verified & SHA-256 archived'
                      : 'ملفات PDF أو DOCX أو TXT حتى 5 ميجابايت · فحص التوقيع الرقمي وحفظ SHA-256'
                    : lang === 'en'
                      ? `Required remaining: ${intakeValidation.missingLabelsEn.join(' · ')}`
                      : `المتبقي: ${intakeValidation.missingLabelsAr.join(' · ')}`}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleUploadEmployerFiles(e.target.files);
                  }
                }}
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                {pendingPrefillFile && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={uploadingFiles}
                    onClick={() => void handleUploadEmployerFiles([pendingPrefillFile])}
                  >
                    {uploadingFiles ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {uploadingFiles
                        ? lang === 'en'
                          ? 'Uploading...'
                          : 'جاري الرفع...'
                        : lang === 'en'
                          ? `Upload "${pendingPrefillFile.name}" Now`
                          : `رفع "${pendingPrefillFile.name}" الآن`}
                    </span>
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant={pendingPrefillFile ? 'outline' : intakeValidation.valid ? 'default' : 'outline'}
                  disabled={uploadingFiles}
                  onClick={handleSelectCvButtonClick}
                >
                  {uploadingFiles && !pendingPrefillFile ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {uploadingFiles && !pendingPrefillFile
                      ? lang === 'en'
                        ? 'Uploading CV...'
                        : 'جاري رفع السيرة...'
                      : pendingPrefillFile
                        ? lang === 'en'
                          ? 'Choose Different File'
                          : 'اختيار ملف آخر'
                        : lang === 'en'
                          ? 'Select CV File & Upload'
                          : 'اختيار ملف السيرة والرفع'}
                  </span>
                </Button>
              </div>
            </div>
          </div>

          {/* Multi-Criteria Filter Panel */}
          {showEmployerFilters && (
            <div className="border-b border-border bg-card px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Filter className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>
                    {lang === 'en' ? 'Filter Employer-Uploaded Candidates' : 'تصفية المرشحين المرفوعين يدوياً'}
                  </span>
                  <span className="font-mono font-normal text-muted-foreground tabular-nums">
                    · {filteredEmployerResumes.length}/{employerResumes.length}{' '}
                    {lang === 'en' ? 'matching' : 'مطابق'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(incompleteEmployerCount > 0 || employerFilter.metadataStatus === 'INCOMPLETE') && (
                    <button
                      type="button"
                      onClick={() =>
                        setEmployerFilter((prev) => ({
                          ...prev,
                          metadataStatus:
                            prev.metadataStatus === 'INCOMPLETE' ? 'ALL' : 'INCOMPLETE',
                        }))
                      }
                      className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums transition-colors ${
                        employerFilter.metadataStatus === 'INCOMPLETE'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-secondary/50 text-foreground hover:bg-secondary'
                      }`}
                    >
                      {lang === 'en'
                        ? `Missing Metadata (${incompleteEmployerCount})`
                        : `بيانات ناقصة (${incompleteEmployerCount})`}
                    </button>
                  )}

                  {hasActiveEmployerFilters && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEmployerFilter(createInitialEmployerFilterState())}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Reset Filters' : 'إعادة تعيين الفلاتر'}</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative sm:col-span-2">
                  <Search
                    className="pointer-events-none absolute top-2.5 h-3.5 w-3.5 text-muted-foreground ltr:left-3 rtl:right-3"
                    aria-hidden="true"
                  />
                  <Input
                    inputSize="sm"
                    value={employerFilter.search}
                    onChange={(e) =>
                      setEmployerFilter((prev) => ({ ...prev, search: e.target.value }))
                    }
                    placeholder={lang === 'en' ? 'Keyword, name, company...' : 'بحث بالاسم أو الشركة...'}
                    className="ltr:pl-8 rtl:pr-8"
                    aria-label={lang === 'en' ? 'Search employer candidates' : 'بحث في مرفوعات الشركات'}
                  />
                </div>

                <Input
                  inputSize="sm"
                  value={employerFilter.jobTitle}
                  onChange={(e) =>
                    setEmployerFilter((prev) => ({ ...prev, jobTitle: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'Filter by Job Title...' : 'تصفية بالمسمى الوظيفي...'}
                  aria-label={lang === 'en' ? 'Filter by job title' : 'تصفية بالمسمى الوظيفي'}
                />

                <Select
                  inputSize="sm"
                  value={employerFilter.city}
                  onChange={(e) =>
                    setEmployerFilter((prev) => ({
                      ...prev,
                      city: e.target.value as 'ALL' | EmployerUploadCity,
                    }))
                  }
                  aria-label={lang === 'en' ? 'Filter by city' : 'تصفية بالمدينة'}
                >
                  <option value="ALL">{lang === 'en' ? 'All Cities' : 'كل المدن'}</option>
                  {EMPLOYER_UPLOAD_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>

                <Input
                  inputSize="sm"
                  value={employerFilter.area}
                  onChange={(e) =>
                    setEmployerFilter((prev) => ({ ...prev, area: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'Filter by Area...' : 'تصفية بالمنطقة...'}
                  aria-label={lang === 'en' ? 'Filter by area' : 'تصفية بالمنطقة'}
                />

                <Input
                  inputSize="sm"
                  value={employerFilter.educationMajor}
                  onChange={(e) =>
                    setEmployerFilter((prev) => ({ ...prev, educationMajor: e.target.value }))
                  }
                  placeholder={lang === 'en' ? 'Filter by Education Major...' : 'تصفية بالتخصص الدراسي...'}
                  aria-label={lang === 'en' ? 'Filter by education major' : 'تصفية بالتخصص'}
                />

                <div className="flex items-center gap-2">
                  <Select
                    inputSize="sm"
                    value={employerFilter.englishLevel}
                    onChange={(e) =>
                      setEmployerFilter((prev) => ({
                        ...prev,
                        englishLevel: e.target.value as 'ALL' | EmployerEnglishLevel,
                      }))
                    }
                    aria-label={lang === 'en' ? 'Filter by English level' : 'تصفية بمستوى الإنجليزية'}
                  >
                    <option value="ALL">
                      {lang === 'en' ? 'All English Levels' : 'كل مستويات الإنجليزية'}
                    </option>
                    {EMPLOYER_ENGLISH_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </Select>
                  <div className="shrink-0">
                    <Checkbox
                      id="rb-filter-eng-min"
                      checked={employerFilter.englishAtLeast}
                      onChange={(checked) =>
                        setEmployerFilter((prev) => ({ ...prev, englishAtLeast: checked }))
                      }
                      label={lang === 'en' ? '+ above' : 'فأعلى'}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Input
                    inputSize="sm"
                    type="number"
                    min={16}
                    max={85}
                    value={employerFilter.ageMin}
                    onChange={(e) =>
                      setEmployerFilter((prev) => ({ ...prev, ageMin: e.target.value }))
                    }
                    placeholder={lang === 'en' ? 'Min Age' : 'أقل عمر'}
                    aria-label={lang === 'en' ? 'Minimum age' : 'أقل عمر'}
                    className="font-mono tabular-nums"
                  />
                  <span className="text-xs text-muted-foreground">–</span>
                  <Input
                    inputSize="sm"
                    type="number"
                    min={16}
                    max={85}
                    value={employerFilter.ageMax}
                    onChange={(e) =>
                      setEmployerFilter((prev) => ({ ...prev, ageMax: e.target.value }))
                    }
                    placeholder={lang === 'en' ? 'Max Age' : 'أقصى عمر'}
                    aria-label={lang === 'en' ? 'Maximum age' : 'أقصى عمر'}
                    className="font-mono tabular-nums"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-input bg-secondary/20 px-3 py-2 sm:col-span-2 lg:col-span-4">
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {lang === 'en' ? 'Software:' : 'البرامج:'}
                  </span>
                  {EMPLOYER_SOFTWARE_OPTIONS.map((sw) => (
                    <Checkbox
                      key={sw}
                      id={`rb-filter-sw-${sw}`}
                      checked={employerFilter.software.includes(sw)}
                      onChange={(checked) => toggleFilterSoftware(sw, checked)}
                      label={sw}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {!loadingEmployers && filteredEmployerResumes.length > 0 && (
            <BatchExtractCountBar
              lang={lang}
              totalVisible={filteredEmployerResumes.length}
              unextractedCount={employerBatchSelection.unextractedCount}
              scope={employerExtractScope}
              onScopeChange={setEmployerExtractScope}
              countValue={employerExtractCount}
              onCountChange={setEmployerExtractCount}
              eligibleCount={employerBatchSelection.eligibleItems.length}
              effectiveExtractCount={employerBatchSelection.selectedItems.length}
              disabled={Boolean(extractingId) || batchRunning}
              isRunningHere={batchRunning && activeBatchSection === 'EMPLOYER_UPLOADS'}
              batchDoneCount={batchDoneCount}
              batchTotalCount={batchQueue.length}
              onExtractCount={() =>
                void handleBatchExtract('EMPLOYER_UPLOADS', employerBatchSelection.selectedItems)
              }
              inputId="rb-employer-extract-count"
              scopeId="rb-employer-extract-scope"
            />
          )}

          {loadingEmployers ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : filteredEmployerResumes.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Upload className="h-5 w-5" />}
                title={
                  hasActiveEmployerFilters
                    ? lang === 'en'
                      ? 'No candidates match the active filters'
                      : 'لا يوجد مرشحون مطابقون للفلاتر المحددة'
                    : lang === 'en'
                      ? 'No employer-uploaded resumes yet'
                      : 'لا توجد سير مرفوعة من أصحاب العمل بعد'
                }
                description={
                  hasActiveEmployerFilters
                    ? lang === 'en'
                      ? 'Try clearing or widening one of your filter criteria above.'
                      : 'جرب مسح أو توسيع معايير التصفية أعلاه.'
                    : lang === 'en'
                      ? 'Fill in the candidate intake fields and upload a CV above to share it with verified employers, view/download as PDF, and filter or extract into Google Sheets.'
                      : 'أدخل بيانات المرشح وارفع ملف السيرة أعلاه للمشاركة والمعاينة والتصفية والاستخراج للجدول.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th className="w-10 px-4 py-2.5 text-center">
                      <Checkbox
                        checked={
                          filteredEmployerResumes.length > 0 &&
                          filteredEmployerResumes.every((r) => selectedEmployerIds.has(r.id))
                        }
                        onChange={(checked) => {
                          if (checked) {
                            setSelectedEmployerIds(
                              new Set(filteredEmployerResumes.map((r) => r.id))
                            );
                          } else {
                            setSelectedEmployerIds(new Set());
                          }
                        }}
                        ariaLabel={lang === 'en' ? 'Select all employer uploads' : 'تحديد الكل'}
                      />
                    </th>
                    <th className="px-4 py-2.5 text-start">
                      {lang === 'en' ? 'Candidate & Profile' : 'المرشح والبيانات'}
                    </th>
                    <th className="px-4 py-2.5 text-start">
                      {lang === 'en' ? 'File & Uploader' : 'الملف والرافع'}
                    </th>
                    <th className="px-4 py-2.5 text-end">
                      {lang === 'en' ? 'Actions' : 'الإجراءات'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredEmployerResumes.map((docItem) => {
                    const isExtracted = extractedSourceIdSet.has(docItem.id);
                    const isMetadataComplete = hasCompleteEmployerIntakeMetadata(docItem);
                    const isEditingRow = editingEmployerId === docItem.id;
                    const isSavingRow = savingMetadataId === docItem.id;
                    const isExtractingRow = extractingId === docItem.id;
                    const isDownloadingRow = downloadingId === docItem.id;
                    const canDelete = isAdmin || docItem.uploadedByUid === user?.uid;
                    const item: ResumeBankDocumentItem = { kind: 'EMPLOYER', resume: docItem };
                    const expSummary =
                      docItem.experiences && docItem.experiences.length > 0
                        ? docItem.experiences
                            .map((exp) => {
                              const span = formatExperienceSpan(exp);
                              return span
                                ? `${exp.job} @ ${exp.company} (${span})`
                                : `${exp.job} @ ${exp.company}`;
                            })
                            .join(' · ')
                        : null;

                    const isHighlightedRow = highlightedEmployerId === docItem.id;
                    return (
                      <Fragment key={docItem.id}>
                        <tr
                          id={`rb-employer-row-${docItem.id}`}
                          className={
                            isHighlightedRow
                              ? 'bg-primary/10 ring-1 ring-inset ring-primary/40 transition-colors'
                              : isEditingRow
                                ? 'bg-secondary/30'
                                : 'hover:bg-secondary/20'
                          }
                        >
                          <td className="px-4 py-3 text-center align-middle">
                            <Checkbox
                              checked={selectedEmployerIds.has(docItem.id)}
                              onChange={(checked) => toggleEmployerSelect(docItem.id, checked)}
                              ariaLabel={`Select ${docItem.candidateNameHint || docItem.fileName}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="font-medium text-foreground">
                              {docItem.candidateNameHint || docItem.fileName}
                              {docItem.jobTitle ? ` · ${docItem.jobTitle}` : ''}
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {[
                                docItem.age ? `${lang === 'en' ? 'Age' : 'العمر'} ${docItem.age}` : null,
                                [docItem.area, docItem.city].filter(Boolean).join(', ') || null,
                                docItem.educationMajor || null,
                                docItem.englishLevel
                                  ? `${lang === 'en' ? 'English' : 'الإنجليزية'}: ${docItem.englishLevel}`
                                  : null,
                                docItem.softwareSkills && docItem.softwareSkills.length > 0
                                  ? `${lang === 'en' ? 'Software' : 'البرامج'}: ${docItem.softwareSkills.join(', ')}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                              {!isMetadataComplete && (
                                <span
                                  className={`${
                                    docItem.age ||
                                    docItem.area ||
                                    docItem.city ||
                                    docItem.educationMajor ||
                                    docItem.englishLevel
                                      ? ' · '
                                      : ''
                                  }font-medium text-amber-700 dark:text-amber-400`}
                                >
                                  {lang === 'en' ? 'Needs metadata' : 'بيانات ناقصة'}
                                </span>
                              )}
                            </div>
                            {expSummary && (
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {expSummary}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 align-middle text-xs text-muted-foreground">
                            <div className="flex items-center gap-1.5 font-medium text-foreground">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                              <span className="max-w-[220px] truncate">{docItem.fileName}</span>
                            </div>
                            <div className="font-mono text-[11px] tabular-nums">
                              {[
                                formatBytes(docItem.fileSizeBytes),
                                docItem.uploadedByName,
                                isExtracted ? (lang === 'en' ? 'Extracted' : 'مستخرج') : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-end align-middle">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant={isEditingRow ? 'default' : 'outline'}
                                onClick={() =>
                                  setEditingEmployerId((curr) =>
                                    curr === docItem.id ? null : docItem.id
                                  )
                                }
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {isEditingRow
                                    ? lang === 'en'
                                      ? 'Close'
                                      : 'إغلاق'
                                    : isMetadataComplete
                                      ? lang === 'en'
                                        ? 'Edit Metadata'
                                        : 'تعديل البيانات'
                                      : lang === 'en'
                                        ? 'Add Metadata'
                                        : 'إضافة البيانات'}
                                </span>
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setViewerItem(item)}
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{lang === 'en' ? 'View' : 'عرض'}</span>
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isDownloadingRow}
                                onClick={() => void handleDownloadPdf(item)}
                              >
                                {isDownloadingRow ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{lang === 'en' ? 'Download PDF' : 'PDF'}</span>
                              </Button>
                              <Button
                                size="sm"
                                disabled={Boolean(extractingId) || batchRunning}
                                onClick={() => void handleExtractSingle(item)}
                              >
                                {isExtractingRow ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{lang === 'en' ? 'Extract Data' : 'استخراج البيانات'}</span>
                              </Button>
                              {canDelete && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={deletingEmployerId === docItem.id}
                                  aria-label={lang === 'en' ? 'Delete resume' : 'حذف السيرة'}
                                  onClick={() => void handleDeleteEmployerUpload(docItem)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isEditingRow && (
                          <tr>
                            <td colSpan={4} className="border-t border-border p-0">
                              <EmployerMetadataInlineEditor
                                key={docItem.id}
                                docItem={docItem}
                                lang={lang}
                                hasExtractedRow={isExtracted}
                                saving={isSavingRow}
                                onCancel={() => setEditingEmployerId(null)}
                                onViewCv={() => setViewerItem(item)}
                                onSave={(sanitized, syncSheet) =>
                                  handleSaveInlineMetadata(docItem, sanitized, syncSheet)
                                }
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* GOOGLE SHEETS EXTRACTED DATA INTERFACE */}
      <ResumeBankSpreadsheet
        lang={lang}
        rows={extractedRows}
        seekerResumes={seekerResumes}
        employerUid={user?.uid}
        employerName={userDoc?.displayName || user?.displayName || user?.email || 'Verified Employer'}
        employerCompanyName={intakeForm.companyName}
        canDeleteRow={(row) => isAdmin || row.extractedByUid === user?.uid}
        onUpdateCell={handleUpdateSheetCell}
        onDeleteRow={handleDeleteSheetRow}
        failedExtractions={activeFailedExtractions}
        requestedManualResumeId={requestedManualResumeId}
        onClearRequestedManual={() => setRequestedManualResumeId(null)}
        onSaveManualRow={handleSaveManualSheetRow}
        onDismissFailedExtraction={clearFailedExtraction}
        onViewFailedResume={(record) =>
          setViewerItem(
            record.sourceSection === 'SEEKER_RESUMES'
              ? { kind: 'SEEKER', resume: record.sourceResume as ResumeVersionDoc }
              : { kind: 'EMPLOYER', resume: record.sourceResume as EmployerResumeDoc }
          )
        }
        onNotify={onPushToast}
        onExportComplete={(filename, count) =>
          onPushToast({
            tone: 'success',
            title:
              lang === 'en'
                ? `Exported ${count} rows to Excel`
                : `تم تصدير ${count} صف إلى Excel`,
            message: filename,
          })
        }
      />

      {/* IN-APP SPECIAL RESUME VIEWER MODAL */}
      <ResumeViewerModal
        item={resolvedViewerItem}
        lang={lang}
        onClose={() => setViewerItem(null)}
        extractingId={extractingId}
        onExtractData={(item) => void handleExtractSingle(item)}
      />
    </div>
  );
}

export function ResumeBankWorkspace({
  lang,
  onPushToast,
  onJumpToAuth,
}: ResumeBankWorkspaceProps) {
  return (
    <ProtectedRoute
      lang={lang}
      allowedRoles={['EMPLOYER', 'ADMIN']}
      onRequestAuth={onJumpToAuth}
    >
      <ResumeBankInner lang={lang} onPushToast={onPushToast} />
    </ProtectedRoute>
  );
}
