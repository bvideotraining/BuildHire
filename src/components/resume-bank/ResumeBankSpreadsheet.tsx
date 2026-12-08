import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Eye,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { createBulkInterviewMonitorsFromExtractions } from '../../lib/interviewMonitorFirestore';
import { fetchPublishedJobs, type JobDoc } from '../../lib/jobsFirestore';
import { sendJobInvitation, type TalentProfileCard } from '../../lib/phase7Firestore';
import type { EmployerResumeDoc } from '../../lib/resumeBankFirestore';
import {
  buildManualSheetSeedFields,
  countActiveResumeBankSheetFilters,
  createEmptyManualSheetFields,
  createInitialResumeBankSheetFilter,
  exportResumeBankToXlsx,
  extractSheetCityOptions,
  filterResumeBankRows,
  formatResumeBankSheetFilterSummary,
  RESUME_BANK_COLUMNS,
  type ResumeBankEditableField,
  type ResumeBankExtractionFields,
  type ResumeBankExtractionRow,
  type ResumeBankFitScoreMeta,
  type ResumeBankSheetFilterState,
  type ResumeBankSourceSection,
} from '../../lib/resumeBankSheet';
import {
  rankResumeBankRowsViaApi,
  type ResumeBankRankResultItem,
  type ResumeVersionDoc,
} from '../../lib/resumesApi';
import { Button } from '../ui/button';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select } from '../ui/form-controls';

export interface FailedExtractionRecord {
  id: string;
  sourceSection: ResumeBankSourceSection;
  sourceResume: ResumeVersionDoc | EmployerResumeDoc;
  candidateLabel: string;
  fileName: string;
  errorMessage: string;
  failedAt: number;
}

interface ResumeBankSpreadsheetProps {
  lang: Lang;
  rows: ResumeBankExtractionRow[];
  seekerResumes?: ResumeVersionDoc[];
  employerUid?: string;
  employerName?: string;
  employerCompanyName?: string;
  canDeleteRow: (row: ResumeBankExtractionRow) => boolean;
  onUpdateCell: (
    row: ResumeBankExtractionRow,
    field: ResumeBankEditableField,
    nextValue: string
  ) => Promise<void>;
  onDeleteRow: (row: ResumeBankExtractionRow) => Promise<void>;
  failedExtractions?: FailedExtractionRecord[];
  requestedManualResumeId?: string | null;
  onClearRequestedManual?: () => void;
  onSaveManualRow?: (params: {
    sourceSection: ResumeBankSourceSection;
    sourceResume: ResumeVersionDoc | EmployerResumeDoc;
    fields: Partial<ResumeBankExtractionFields>;
  }) => Promise<void>;
  onDismissFailedExtraction?: (resumeId: string) => void;
  onViewFailedResume?: (record: FailedExtractionRecord) => void;
  onExportComplete?: (filename: string, count: number) => void;
  onNotify?: (toast: Omit<ToastItem, 'id'>) => void;
}

const PRE_SKILLS_COLS = RESUME_BANK_COLUMNS.slice(0, 11); // Applicant Name -> Courses
const SKILLS_COLS = RESUME_BANK_COLUMNS.slice(11, 15); // Language, Soft, Software, Technical
const POST_SKILLS_COLS = RESUME_BANK_COLUMNS.slice(15); // Total Years Exp -> Achievements

function getRecommendationLabel(rec: string, lang: Lang): string {
  switch (rec) {
    case 'STRONG_FIT':
      return lang === 'en' ? 'Strong Fit' : 'ملاءمة عالية';
    case 'GOOD_FIT':
      return lang === 'en' ? 'Good Fit' : 'ملاءمة جيدة';
    case 'PARTIAL_FIT':
      return lang === 'en' ? 'Partial Fit' : 'ملاءمة جزئية';
    case 'LOW_FIT':
      return lang === 'en' ? 'Low Fit' : 'ملاءمة منخفضة';
    default:
      return rec;
  }
}

export function ResumeBankSpreadsheet({
  lang,
  rows,
  seekerResumes = [],
  employerUid,
  employerName,
  employerCompanyName,
  canDeleteRow,
  onUpdateCell,
  onDeleteRow,
  failedExtractions = [],
  requestedManualResumeId = null,
  onClearRequestedManual,
  onSaveManualRow,
  onDismissFailedExtraction,
  onViewFailedResume,
  onExportComplete,
  onNotify,
}: ResumeBankSpreadsheetProps) {
  const [sheetFilter, setSheetFilter] = useState<ResumeBankSheetFilterState>(() =>
    createInitialResumeBankSheetFilter()
  );
  const [showFilters, setShowFilters] = useState(true);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);
  const [deletingRowId, setDeletingRowId] = useState<string | null>(null);

  const [manualEntryResumeId, setManualEntryResumeId] = useState<string | null>(null);
  const [manualFields, setManualFields] = useState<ResumeBankExtractionFields>(() =>
    createEmptyManualSheetFields()
  );
  const [savingManualRow, setSavingManualRow] = useState(false);

  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [activeJobs, setActiveJobs] = useState<JobDoc[]>([]);
  const [targetJobId, setTargetJobId] = useState<string>('');
  const [rankingFit, setRankingFit] = useState(false);
  const [fitScoresByRowId, setFitScoresByRowId] = useState<
    Record<string, ResumeBankRankResultItem>
  >({});
  const [rankedJobTitle, setRankedJobTitle] = useState('');
  const [sortByFit, setSortByFit] = useState(false);
  const [pushingMonitor, setPushingMonitor] = useState(false);
  const [invitingSeekers, setInvitingSeekers] = useState(false);

  const openManualFormForRecord = (record: FailedExtractionRecord) => {
    setManualEntryResumeId(record.id);
    if (record.sourceSection === 'EMPLOYER_UPLOADS') {
      const emp = record.sourceResume as EmployerResumeDoc;
      setManualFields(
        buildManualSheetSeedFields({
          sourceSection: 'EMPLOYER_UPLOADS',
          candidateName: emp.candidateNameHint,
          dateOfBirth: emp.dateOfBirth,
          age: emp.age,
          area: emp.area,
          city: emp.city,
          educationMajor: emp.educationMajor,
          englishLevel: emp.englishLevel,
          softwareSkills: emp.softwareSkills,
          jobTitle: emp.jobTitle,
          companyName: emp.companyName,
          notes: emp.notes,
          experiences: emp.experiences,
        })
      );
    } else {
      const seeker = record.sourceResume as ResumeVersionDoc;
      setManualFields(
        buildManualSheetSeedFields({
          sourceSection: 'SEEKER_RESUMES',
          candidateName: seeker.fullName || seeker.versionName,
          phone: seeker.phone,
          city: seeker.city,
          languagesText: seeker.languagesText,
          skillsText: seeker.technicalSkillsText || seeker.skillsText,
          jobTitle: seeker.jobTitle || seeker.headline,
          yearsExperience: seeker.yearsExperience,
        })
      );
    }
  };

  const activeManualTarget = useMemo(
    () => failedExtractions.find((f) => f.id === manualEntryResumeId) ?? null,
    [failedExtractions, manualEntryResumeId]
  );

  useEffect(() => {
    if (!requestedManualResumeId) return;
    const match = failedExtractions.find((f) => f.id === requestedManualResumeId);
    if (match) {
      openManualFormForRecord(match);
    }
    onClearRequestedManual?.();
  }, [requestedManualResumeId, failedExtractions, onClearRequestedManual]);

  useEffect(() => {
    if (manualEntryResumeId && !failedExtractions.some((f) => f.id === manualEntryResumeId)) {
      setManualEntryResumeId(null);
    }
  }, [failedExtractions, manualEntryResumeId]);

  useEffect(() => {
    let active = true;
    void fetchPublishedJobs()
      .then((jobs) => {
        if (!active) return;
        setActiveJobs(jobs);
        if (jobs.length > 0) {
          setTargetJobId((curr) => curr || jobs[0].id);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const seekerResumeById = useMemo(
    () => new Map(seekerResumes.map((r) => [r.id, r])),
    [seekerResumes]
  );

  const cityOptions = useMemo(() => extractSheetCityOptions(rows), [rows]);

  const filteredRows = useMemo(
    () => filterResumeBankRows(rows, sheetFilter),
    [rows, sheetFilter]
  );

  const hasFitScores = useMemo(
    () => Object.keys(fitScoresByRowId).length > 0,
    [fitScoresByRowId]
  );

  const displayedRows = useMemo(() => {
    if (!sortByFit || !hasFitScores) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const scoreA = fitScoresByRowId[a.id]?.matchScore ?? -1;
      const scoreB = fitScoresByRowId[b.id]?.matchScore ?? -1;
      return scoreB - scoreA;
    });
  }, [filteredRows, sortByFit, hasFitScores, fitScoresByRowId]);

  const selectedRows = useMemo(
    () => displayedRows.filter((r) => selectedRowIds.has(r.id)),
    [displayedRows, selectedRowIds]
  );

  const selectedSeekerRows = useMemo(
    () =>
      selectedRows.filter(
        (r) => r.sourceSection === 'SEEKER_RESUMES' && seekerResumeById.has(r.sourceResumeId)
      ),
    [selectedRows, seekerResumeById]
  );

  const activeJob = useMemo(
    () => activeJobs.find((j) => j.id === targetJobId) ?? null,
    [activeJobs, targetJobId]
  );

  const activeFilterCount = useMemo(
    () => countActiveResumeBankSheetFilters(sheetFilter),
    [sheetFilter]
  );
  const hasActiveFilters = activeFilterCount > 0;

  const handleResetFilters = () => {
    setSheetFilter(createInitialResumeBankSheetFilter());
  };

  const toggleRowSelect = (rowId: string, checked: boolean) => {
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(rowId);
      else next.delete(rowId);
      return next;
    });
  };

  const toggleSelectAllFiltered = (checked: boolean) => {
    if (checked) {
      setSelectedRowIds(new Set(displayedRows.map((r) => r.id)));
    } else {
      setSelectedRowIds(new Set());
    }
  };

  const handleCellFocus = (rowId: string, field: ResumeBankEditableField, currentValue: string) => {
    const cellKey = `${rowId}:${field}`;
    setDraftValues((prev) =>
      prev[cellKey] !== undefined ? prev : { ...prev, [cellKey]: currentValue }
    );
  };

  const handleCellChange = (rowId: string, field: ResumeBankEditableField, nextValue: string) => {
    const cellKey = `${rowId}:${field}`;
    setDraftValues((prev) => ({ ...prev, [cellKey]: nextValue }));
  };

  const handleCellBlur = async (
    row: ResumeBankExtractionRow,
    field: ResumeBankEditableField,
    maxLen: number
  ) => {
    const cellKey = `${row.id}:${field}`;
    const draft = draftValues[cellKey];
    if (draft === undefined) return;

    const cleanNext = draft.trim().slice(0, maxLen);
    setDraftValues((prev) => {
      const next = { ...prev };
      delete next[cellKey];
      return next;
    });

    if (cleanNext === (row[field] || '').trim()) {
      return;
    }

    setSavingCellKey(cellKey);
    try {
      await onUpdateCell(row, field, cleanNext);
    } finally {
      setSavingCellKey((curr) => (curr === cellKey ? null : curr));
    }
  };

  const handleRankAgainstJob = async () => {
    if (!activeJob) {
      onNotify?.({
        tone: 'warning',
        title: lang === 'en' ? 'Select a target job first' : 'اختر وظيفة مستهدفة أولاً',
        message:
          lang === 'en'
            ? 'Choose an active job opening to score candidates against.'
            : 'يرجى اختيار وظيفة لتقييم المرشحين أمامها.',
      });
      return;
    }

    const sourcePool = selectedRows.length > 0 ? selectedRows : displayedRows;
    if (sourcePool.length === 0) return;

    const batchRows = sourcePool.slice(0, 20);
    setRankingFit(true);
    try {
      const jobReqParts = [
        activeJob.description,
        activeJob.requirements,
        activeJob.siteLocation ? `Location: ${activeJob.siteLocation}` : '',
        activeJob.experienceLevel ? `Level: ${activeJob.experienceLevel}` : '',
      ].filter(Boolean);

      const { rankings } = await rankResumeBankRowsViaApi({
        jobTitle: activeJob.title,
        jobRequirements: jobReqParts.join('\n'),
        rows: batchRows.map((r) => ({
          id: r.id,
          applicantName: r.applicantName || r.sourceFileName,
          latestJobTitle: r.latestJobTitle,
          totalYearsExperience: r.totalYearsExperience,
          educationDegree: r.educationDegree,
          major: r.major,
          addressCity: r.addressCity,
          skillsLanguage: r.skillsLanguage,
          skillsSoftware: r.skillsSoftware,
          skillsTechnical: r.skillsTechnical,
        })),
      });

      const nextScores: Record<string, ResumeBankRankResultItem> = {};
      for (const item of rankings) {
        nextScores[item.id] = item;
      }
      setFitScoresByRowId((prev) => ({ ...prev, ...nextScores }));
      setRankedJobTitle(`${activeJob.title} (${activeJob.siteLocation})`);
      setSortByFit(true);

      onNotify?.({
        tone: 'success',
        title:
          lang === 'en'
            ? `Ranked ${rankings.length} candidate(s) for ${activeJob.title}`
            : `تم تقييم ${rankings.length} مرشح لوظيفة ${activeJob.title}`,
        message:
          sourcePool.length > 20
            ? lang === 'en'
              ? 'Scored top 20 visible rows and sorted highest fit first.'
              : 'تم تقييم أول 20 صف وترتيب الأعلى ملاءمة أولاً.'
            : lang === 'en'
              ? 'Rows are now sorted by AI Fit % descending.'
              : 'تم ترتيب الجدول حسب نسبة الملاءمة تنازلياً.',
      });
    } catch (err) {
      onNotify?.({
        tone: 'warning',
        title: lang === 'en' ? 'AI ranking failed' : 'تعذر التقييم الذكي',
        message: err instanceof Error ? err.message : 'Unable to rank candidates right now.',
      });
    } finally {
      setRankingFit(false);
    }
  };

  const handlePushSelectedToMonitor = async () => {
    if (!employerUid || selectedRows.length === 0) return;
    setPushingMonitor(true);
    try {
      const { created, skippedDuplicateIds } = await createBulkInterviewMonitorsFromExtractions({
        employerUid,
        rows: selectedRows,
        defaults: activeJob ? { jobId: activeJob.id, jobTitle: activeJob.title } : undefined,
        skipDuplicates: true,
      });

      setSelectedRowIds(new Set());
      onNotify?.({
        tone: created.length > 0 ? 'success' : 'info',
        title:
          lang === 'en'
            ? `Added ${created.length} to Interview Monitor`
            : `تمت إضافة ${created.length} إلى متابعة المقابلات`,
        message:
          skippedDuplicateIds.length > 0
            ? lang === 'en'
              ? `${skippedDuplicateIds.length} duplicate candidate(s) skipped.`
              : `تم تخطي ${skippedDuplicateIds.length} مرشح مكرر.`
            : activeJob
              ? `${activeJob.title}`
              : lang === 'en'
                ? 'Open Talent & Pipeline → Interview Monitor to schedule.'
                : 'افتح متابعة المقابلات في لوحة الكفاءات للجدولة.',
      });
    } catch (err) {
      onNotify?.({
        tone: 'warning',
        title: lang === 'en' ? 'Could not add to Interview Monitor' : 'تعذرت الإضافة للمقابلات',
        message: err instanceof Error ? err.message : 'Unable to add selected candidates.',
      });
    } finally {
      setPushingMonitor(false);
    }
  };

  const handleInviteSelectedSeekers = async () => {
    if (!employerUid || !activeJob || selectedSeekerRows.length === 0) return;
    setInvitingSeekers(true);
    let sent = 0;
    try {
      for (const row of selectedSeekerRows) {
        const seekerDoc = seekerResumeById.get(row.sourceResumeId);
        if (!seekerDoc?.ownerUid) continue;
        const candidateCard: TalentProfileCard = {
          uid: seekerDoc.ownerUid,
          displayName: row.applicantName || seekerDoc.fullName || 'Candidate',
          headline: seekerDoc.headline || row.latestJobTitle || activeJob.title,
          jobTitle: row.latestJobTitle || seekerDoc.jobTitle || '',
          specialization: seekerDoc.specialization || 'SITE_ENGINEERING',
          yearsExperience: Number(seekerDoc.yearsExperience) || 0,
          city: seekerDoc.city || row.addressCity || 'Cairo',
          availability: 'OPEN_TO_WORK',
          willingToRelocate: true,
          remoteSiteOk: true,
          shiftWorkOk: true,
          privacy: 'EMPLOYERS_ONLY',
          completenessScore: 85,
          certifications: [],
          skills: (row.skillsTechnical || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          certificationsText: seekerDoc.certificationsText || '',
          skillsText: seekerDoc.skillsText || row.skillsTechnical || '',
          source: 'firestore',
        };

        await sendJobInvitation({
          employerUid,
          employerName: employerName || 'BuildHire Employer',
          companyName: employerCompanyName || activeJob.companyName,
          candidate: candidateCard,
          candidateEmail: seekerDoc.email || undefined,
          jobId: activeJob.id,
          jobTitle: activeJob.title,
          message:
            lang === 'en'
              ? `We reviewed your CV in our Resume Bank and invite you to apply for ${activeJob.title} in ${activeJob.siteLocation}.`
              : `تمت مراجعة سيرتك الذاتية في بنك السير وندعوك للتقديم على وظيفة ${activeJob.title} في ${activeJob.siteLocation}.`,
          locale: lang,
        });
        sent += 1;
      }

      setSelectedRowIds(new Set());
      onNotify?.({
        tone: sent > 0 ? 'success' : 'info',
        title:
          lang === 'en'
            ? `Invited ${sent} job seeker(s)`
            : `تمت دعوة ${sent} باحث عن عمل`,
        message: `${activeJob.title} · ${activeJob.siteLocation}`,
      });
    } catch (err) {
      onNotify?.({
        tone: 'warning',
        title: lang === 'en' ? 'Invitation error' : 'تعذر إرسال الدعوات',
        message: err instanceof Error ? err.message : 'Unable to send invitations.',
      });
    } finally {
      setInvitingSeekers(false);
    }
  };

  const handleExportExcel = () => {
    if (displayedRows.length === 0) return;
    const filterSummary = hasActiveFilters
      ? formatResumeBankSheetFilterSummary(sheetFilter)
      : '';
    const exportFitMap: Record<string, ResumeBankFitScoreMeta> | undefined = hasFitScores
      ? Object.fromEntries(
          Object.entries(fitScoresByRowId).map(([id, item]) => [
            id,
            {
              matchScore: item.matchScore,
              recommendation: item.recommendation,
              rationale: item.rationale,
            },
          ])
        )
      : undefined;

    const result = exportResumeBankToXlsx(displayedRows, {
      totalSourceRows: rows.length,
      filterSummary,
      fitScoresByRowId: exportFitMap,
      targetJobTitle: rankedJobTitle,
    });
    onExportComplete?.(result.filename, result.rowCount);
  };

  const hasSelectedCityInOptions =
    sheetFilter.city === 'ALL' ||
    cityOptions.some((c) => c.toLowerCase() === sheetFilter.city.trim().toLowerCase());

  const rankTargetCount = selectedRows.length > 0 ? selectedRows.length : displayedRows.length;

  return (
    <section
      id="resume-bank-sheet"
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      {/* Google Sheets Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              {lang === 'en'
                ? 'Extracted Candidate Data Sheet'
                : 'جدول البيانات المستخرجة (تنسيق Google Sheets)'}
            </h3>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              · {displayedRows.length}/{rows.length} {lang === 'en' ? 'rows' : 'صف'}
              {hasActiveFilters
                ? ` · ${lang === 'en' ? 'Filtered' : 'مصفّى'}`
                : ''}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Click any cell to edit inline (auto-saves), select rows to push to Interview Monitor, or score fit against an open job.'
              : 'انقر على أي خلية للتعديل المباشر، وحدد الصفوف لإضافتها لمتابعة المقابلات أو تقييمها أمام وظيفة متاحة.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52 sm:w-60">
            <Search
              className="pointer-events-none absolute top-2.5 h-3.5 w-3.5 text-muted-foreground ltr:left-3 rtl:right-3"
              aria-hidden="true"
            />
            <Input
              inputSize="sm"
              value={sheetFilter.search}
              onChange={(e) =>
                setSheetFilter((prev) => ({ ...prev, search: e.target.value }))
              }
              placeholder={
                lang === 'en' ? 'Search sheet rows...' : 'بحث في صفوف الجدول...'
              }
              className="ltr:pl-8 rtl:pr-8"
              aria-label={lang === 'en' ? 'Search extracted sheet rows' : 'بحث في صفوف الجدول'}
            />
          </div>

          <Button
            type="button"
            size="sm"
            variant={showFilters || hasActiveFilters ? 'default' : 'outline'}
            onClick={() => setShowFilters((v) => !v)}
            className="whitespace-nowrap shrink-0"
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              {lang === 'en'
                ? activeFilterCount > 0
                  ? `Filters (${activeFilterCount})`
                  : 'Filters'
                : activeFilterCount > 0
                  ? `تصفية (${activeFilterCount})`
                  : 'تصفية'}
            </span>
          </Button>

          {hasActiveFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleResetFilters}
              className="whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Reset' : 'إعادة تعيين'}</span>
            </Button>
          )}

          {failedExtractions.length > 0 && onSaveManualRow && (
            <Button
              type="button"
              size="sm"
              variant={activeManualTarget ? 'default' : 'outline'}
              onClick={() => {
                if (activeManualTarget) {
                  setManualEntryResumeId(null);
                } else {
                  openManualFormForRecord(failedExtractions[0]);
                }
              }}
              className="whitespace-nowrap shrink-0 border-amber-500/50 text-amber-800 hover:bg-amber-500/10 dark:text-amber-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">
                {lang === 'en'
                  ? `Add Failed Resume Manually (${failedExtractions.length})`
                  : `إضافة سيرة متعثرة يدوياً (${failedExtractions.length})`}
              </span>
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={displayedRows.length === 0}
            onClick={handleExportExcel}
            className="whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span className="tabular-nums">
              {hasActiveFilters
                ? lang === 'en'
                  ? `Export Filtered Excel (${displayedRows.length})`
                  : `تصدير المصفّى (${displayedRows.length})`
                : rows.length > 0
                  ? lang === 'en'
                    ? `Export Excel (${rows.length})`
                    : `تصدير Excel (${rows.length})`
                  : lang === 'en'
                    ? 'Export Excel (.xlsx)'
                    : 'تصدير Excel (.xlsx)'}
            </span>
          </Button>
        </div>
      </div>

      {/* Failed Extraction Manual Entry Section (Shown ONLY when extraction fails) */}
      {failedExtractions.length > 0 && onSaveManualRow && (
        <div className="border-b border-amber-500/30 bg-amber-500/5 px-4 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2 text-xs">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div>
                <p className="font-semibold text-foreground">
                  {lang === 'en'
                    ? `Extraction failed for ${failedExtractions.length} uploaded ${failedExtractions.length === 1 ? 'resume' : 'resumes'} — Add data manually`
                    : `تعذر استخراج البيانات لـ ${failedExtractions.length} سيرة ذاتية — أضف البيانات يدوياً`}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {lang === 'en'
                    ? 'Only resumes that failed automatic AI extraction appear here so you can enter their row directly into the sheet.'
                    : 'تظهر هنا فقط السير الذاتية التي فشل استخراجها تلقائياً لتتمكن من إضافتها يدوياً إلى الجدول.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {failedExtractions.map((item) => {
              const isOpenHere = activeManualTarget?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    isOpenHere
                      ? 'border-primary bg-primary/5'
                      : 'border-amber-500/30 bg-card'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground">
                      {item.candidateLabel}
                    </div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">
                      {item.fileName}
                    </div>
                    {item.errorMessage && (
                      <div className="truncate text-[11px] text-red-600 dark:text-red-400" title={item.errorMessage}>
                        {item.errorMessage}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {onViewFailedResume && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onViewFailedResume(item)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'View CV' : 'عرض السيرة'}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant={isOpenHere ? 'default' : 'outline'}
                      onClick={() => {
                        if (isOpenHere) {
                          setManualEntryResumeId(null);
                        } else {
                          openManualFormForRecord(item);
                        }
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isOpenHere
                          ? lang === 'en'
                            ? 'Editing Below'
                            : 'جاري الإدخال أدناه'
                          : lang === 'en'
                            ? 'Add Manually'
                            : 'إضافة يدوياً'}
                      </span>
                    </Button>
                    {onDismissFailedExtraction && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={lang === 'en' ? 'Dismiss failed item' : 'إزالة'}
                        onClick={() => onDismissFailedExtraction(item.id)}
                      >
                        <X className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {activeManualTarget && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!manualFields.applicantName.trim()) {
                  onNotify?.({
                    tone: 'warning',
                    title:
                      lang === 'en'
                        ? 'Applicant Name is required'
                        : 'اسم المتقدم مطلوب',
                    message:
                      lang === 'en'
                        ? 'Enter at least the applicant name before saving the row.'
                        : 'يرجى إدخال اسم المتقدم قبل حفظ الصف.',
                  });
                  return;
                }
                setSavingManualRow(true);
                try {
                  await onSaveManualRow({
                    sourceSection: activeManualTarget.sourceSection,
                    sourceResume: activeManualTarget.sourceResume,
                    fields: manualFields,
                  });
                  setManualEntryResumeId(null);
                  setManualFields(createEmptyManualSheetFields());
                } finally {
                  setSavingManualRow(false);
                }
              }}
              className="rounded-lg border border-border bg-card p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                <div className="min-w-0">
                  <h4 className="text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? `Manual Row Entry · ${activeManualTarget.candidateLabel}`
                      : `إدخال بيانات الصف يدوياً · ${activeManualTarget.candidateLabel}`}
                  </h4>
                  <p className="font-mono text-[11px] text-muted-foreground truncate">
                    {activeManualTarget.fileName} ·{' '}
                    {activeManualTarget.sourceSection === 'SEEKER_RESUMES'
                      ? lang === 'en'
                        ? 'Job Seeker CV'
                        : 'باحث عن عمل'
                      : lang === 'en'
                        ? 'Employer Upload'
                        : 'مرفوع من صاحب العمل'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {onViewFailedResume && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onViewFailedResume(activeManualTarget)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Open CV File' : 'فتح السيرة'}</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setManualEntryResumeId(null)}
                  >
                    <span>{lang === 'en' ? 'Cancel' : 'إلغاء'}</span>
                  </Button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {RESUME_BANK_COLUMNS.map((col) => {
                  const isName = col.key === 'applicantName';
                  const labelText = col.group === 'skills'
                    ? `${lang === 'en' ? 'Skills · ' : 'مهارات · '}${lang === 'en' ? col.subLabelEn : col.subLabelAr}`
                    : `${lang === 'en' ? col.labelEn : col.labelAr}${isName ? ' *' : ''}`;

                  return (
                    <div
                      key={col.key}
                      className={`space-y-1 ${col.multiline ? 'sm:col-span-2' : ''}`}
                    >
                      <Label htmlFor={`rb-manual-${col.key}`}>{labelText}</Label>
                      {col.multiline ? (
                        <textarea
                          id={`rb-manual-${col.key}`}
                          rows={2}
                          maxLength={col.maxLen}
                          value={manualFields[col.key]}
                          onChange={(e) =>
                            setManualFields((prev) => ({
                              ...prev,
                              [col.key]: e.target.value,
                            }))
                          }
                          className="w-full rounded-md border border-input bg-card px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                      ) : (
                        <Input
                          id={`rb-manual-${col.key}`}
                          inputSize="sm"
                          required={isName}
                          maxLength={col.maxLen}
                          value={manualFields[col.key]}
                          onChange={(e) =>
                            setManualFields((prev) => ({
                              ...prev,
                              [col.key]: e.target.value,
                            }))
                          }
                          className={col.numeric ? 'font-mono tabular-nums' : ''}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setManualEntryResumeId(null)}
                >
                  <span>{lang === 'en' ? 'Cancel' : 'إلغاء'}</span>
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingManualRow || !manualFields.applicantName.trim()}
                >
                  {savingManualRow ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {savingManualRow
                      ? lang === 'en'
                        ? 'Saving to Sheet...'
                        : 'جاري الحفظ...'
                      : lang === 'en'
                        ? 'Save Row to Extracted Sheet'
                        : 'حفظ الصف في الجدول المستخرج'}
                  </span>
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Contextual Target Job Ranking & Bulk Handoff Bar */}
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-secondary/20 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Briefcase className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-[210px] max-w-xs">
              <Select
                inputSize="sm"
                value={targetJobId}
                onChange={(e) => setTargetJobId(e.target.value)}
                aria-label={lang === 'en' ? 'Target job for AI fit ranking' : 'الوظيفة المستهدفة للتقييم'}
              >
                {activeJobs.length === 0 ? (
                  <option value="">
                    {lang === 'en' ? 'No published jobs available' : 'لا توجد وظائف منشورة'}
                  </option>
                ) : (
                  activeJobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} — {job.siteLocation}
                    </option>
                  ))
                )}
              </Select>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!activeJob || rankTargetCount === 0 || rankingFit}
              onClick={() => void handleRankAgainstJob()}
              className="whitespace-nowrap shrink-0"
            >
              {rankingFit ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              )}
              <span className="tabular-nums">
                {lang === 'en'
                  ? `AI Rank vs. Job (${Math.min(20, rankTargetCount)})`
                  : `تقييم الملاءمة (${Math.min(20, rankTargetCount)})`}
              </span>
            </Button>

            {hasFitScores && (
              <Button
                type="button"
                size="sm"
                variant={sortByFit ? 'default' : 'ghost'}
                onClick={() => setSortByFit((v) => !v)}
                className="whitespace-nowrap shrink-0"
              >
                <span>
                  {lang === 'en'
                    ? sortByFit
                      ? 'Sorted by Fit %'
                      : 'Sort by Fit %'
                    : sortByFit
                      ? 'مرتب بالملاءمة'
                      : 'ترتيب بالملاءمة'}
                </span>
              </Button>
            )}
          </div>

          {selectedRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!employerUid || pushingMonitor}
                onClick={() => void handlePushSelectedToMonitor()}
                className="whitespace-nowrap shrink-0"
              >
                {pushingMonitor ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="tabular-nums">
                  {lang === 'en'
                    ? `Push to Interview Monitor (${selectedRows.length})`
                    : `إرسال لمتابعة المقابلات (${selectedRows.length})`}
                </span>
              </Button>

              {selectedSeekerRows.length > 0 && activeJob && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!employerUid || invitingSeekers}
                  onClick={() => void handleInviteSelectedSeekers()}
                  className="whitespace-nowrap shrink-0"
                >
                  {invitingSeekers ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span className="tabular-nums">
                    {lang === 'en'
                      ? `Invite Seekers to Job (${selectedSeekerRows.length})`
                      : `دعوة الباحثين للوظيفة (${selectedSeekerRows.length})`}
                  </span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSelectedRowIds(new Set())}
                className="whitespace-nowrap shrink-0"
              >
                <span>{lang === 'en' ? 'Clear' : 'إلغاء التحديد'}</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Multi-Criteria Sheet Filter Panel */}
      {showFilters && (
        <div className="border-b border-border bg-card px-4 py-3.5">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <Select
              inputSize="sm"
              value={sheetFilter.sourceSection}
              onChange={(e) =>
                setSheetFilter((prev) => ({
                  ...prev,
                  sourceSection: e.target.value as 'ALL' | ResumeBankSourceSection,
                }))
              }
              aria-label={lang === 'en' ? 'Filter by source section' : 'تصفية بالمصدر'}
            >
              <option value="ALL">
                {lang === 'en' ? 'All Sources' : 'كل المصادر'}
              </option>
              <option value="SEEKER_RESUMES">
                {lang === 'en' ? 'Job Seeker CVs' : 'سير الباحثين عن عمل'}
              </option>
              <option value="EMPLOYER_UPLOADS">
                {lang === 'en' ? 'Employer Uploads' : 'مرفوعات أصحاب العمل'}
              </option>
            </Select>

            <Select
              inputSize="sm"
              value={sheetFilter.city}
              onChange={(e) =>
                setSheetFilter((prev) => ({ ...prev, city: e.target.value }))
              }
              aria-label={lang === 'en' ? 'Filter by city' : 'تصفية بالمدينة'}
            >
              <option value="ALL">
                {lang === 'en' ? 'All Cities' : 'كل المدن'}
              </option>
              {!hasSelectedCityInOptions && (
                <option value={sheetFilter.city}>{sheetFilter.city}</option>
              )}
              {cityOptions.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </Select>

            <Input
              inputSize="sm"
              value={sheetFilter.area}
              onChange={(e) =>
                setSheetFilter((prev) => ({ ...prev, area: e.target.value }))
              }
              placeholder={
                lang === 'en' ? 'Filter by Area (e.g. Nasr City)...' : 'تصفية بالمنطقة...'
              }
              aria-label={lang === 'en' ? 'Filter by address area' : 'تصفية بالمنطقة'}
            />

            <Input
              inputSize="sm"
              value={sheetFilter.jobTitle}
              onChange={(e) =>
                setSheetFilter((prev) => ({ ...prev, jobTitle: e.target.value }))
              }
              placeholder={
                lang === 'en' ? 'Filter by Latest Job Title...' : 'تصفية بالمسمى الوظيفي...'
              }
              aria-label={lang === 'en' ? 'Filter by latest job title' : 'تصفية بالمسمى الوظيفي'}
            />

            <Input
              inputSize="sm"
              value={sheetFilter.major}
              onChange={(e) =>
                setSheetFilter((prev) => ({ ...prev, major: e.target.value }))
              }
              placeholder={
                lang === 'en'
                  ? 'Major, Degree, or University...'
                  : 'التخصص أو الدرجة أو الجامعة...'
              }
              aria-label={lang === 'en' ? 'Filter by major or education' : 'تصفية بالتخصص أو الدرجة'}
            />

            <Input
              inputSize="sm"
              value={sheetFilter.language}
              onChange={(e) =>
                setSheetFilter((prev) => ({ ...prev, language: e.target.value }))
              }
              placeholder={
                lang === 'en'
                  ? 'Language (e.g. English, Fluent)...'
                  : 'اللغة (مثال: English، Fluent)...'
              }
              aria-label={lang === 'en' ? 'Filter by language skill' : 'تصفية باللغة'}
            />

            <Input
              inputSize="sm"
              value={sheetFilter.skillsQuery}
              onChange={(e) =>
                setSheetFilter((prev) => ({ ...prev, skillsQuery: e.target.value }))
              }
              placeholder={
                lang === 'en'
                  ? 'Software / Skills (e.g. AutoCAD, ERP)...'
                  : 'البرامج / المهارات (مثال: AutoCAD، ERP)...'
              }
              aria-label={lang === 'en' ? 'Filter by software or technical skills' : 'تصفية بالمهارات والبرامج'}
            />

            <div className="flex items-center gap-1.5">
              <span className="shrink-0 text-[11px] font-medium text-muted-foreground whitespace-nowrap">
                {lang === 'en' ? 'Age:' : 'العمر:'}
              </span>
              <Input
                inputSize="sm"
                type="number"
                min={15}
                max={90}
                value={sheetFilter.ageMin}
                onChange={(e) =>
                  setSheetFilter((prev) => ({ ...prev, ageMin: e.target.value }))
                }
                placeholder={lang === 'en' ? 'Min' : 'من'}
                aria-label={lang === 'en' ? 'Minimum age' : 'أقل عمر'}
                className="font-mono tabular-nums"
              />
              <span className="text-xs text-muted-foreground">–</span>
              <Input
                inputSize="sm"
                type="number"
                min={15}
                max={90}
                value={sheetFilter.ageMax}
                onChange={(e) =>
                  setSheetFilter((prev) => ({ ...prev, ageMax: e.target.value }))
                }
                placeholder={lang === 'en' ? 'Max' : 'إلى'}
                aria-label={lang === 'en' ? 'Maximum age' : 'أقصى عمر'}
                className="font-mono tabular-nums"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="shrink-0 text-[11px] font-medium text-muted-foreground whitespace-nowrap">
                {lang === 'en' ? 'Exp (yrs):' : 'الخبرة:'}
              </span>
              <Input
                inputSize="sm"
                type="number"
                min={0}
                max={60}
                step="0.5"
                value={sheetFilter.expMin}
                onChange={(e) =>
                  setSheetFilter((prev) => ({ ...prev, expMin: e.target.value }))
                }
                placeholder={lang === 'en' ? 'Min' : 'من'}
                aria-label={lang === 'en' ? 'Minimum years of experience' : 'أقل سنوات خبرة'}
                className="font-mono tabular-nums"
              />
              <span className="text-xs text-muted-foreground">–</span>
              <Input
                inputSize="sm"
                type="number"
                min={0}
                max={60}
                step="0.5"
                value={sheetFilter.expMax}
                onChange={(e) =>
                  setSheetFilter((prev) => ({ ...prev, expMax: e.target.value }))
                }
                placeholder={lang === 'en' ? 'Max' : 'إلى'}
                aria-label={lang === 'en' ? 'Maximum years of experience' : 'أقصى سنوات خبرة'}
                className="font-mono tabular-nums"
              />
            </div>
          </div>
        </div>
      )}

      {/* Sheet Grid / Empty States */}
      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <Sparkles className="h-6 w-6 text-primary" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">
            {lang === 'en'
              ? 'No extracted resume rows yet'
              : 'لا توجد بيانات مستخرجة بعد'}
          </p>
          <p className="max-w-lg text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Click "Extract Data" on any Job Seeker or Employer CV above to populate this Google Sheets-style table.'
              : 'اضغط على "استخراج البيانات" على أي سيرة ذاتية أعلاه لتعبئة هذا الجدول التفاعلي.'}
          </p>
        </div>
      ) : displayedRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-12 text-center">
          <Filter className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">
            {lang === 'en'
              ? 'No extracted candidates match your active filters'
              : 'لا يوجد مرشحون مستخرجون مطابقون للفلاتر المحددة'}
          </p>
          <p className="max-w-lg text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Adjust or reset the filters above to view matching rows and enable Excel export.'
              : 'قم بتعديل أو إعادة تعيين الفلاتر أعلاه لعرض الصفوف المطابقة وتفعيل التصدير.'}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleResetFilters}
            className="mt-1 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Reset Filters' : 'إعادة تعيين الفلاتر'}</span>
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
              {/* Row 1: Grouped Header */}
              <tr>
                <th
                  rowSpan={2}
                  className="sticky z-30 w-16 border border-slate-300 bg-slate-200/80 px-2 py-2 text-center font-mono text-[11px] font-semibold ltr:left-0 rtl:right-0 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <Checkbox
                      checked={
                        displayedRows.length > 0 &&
                        displayedRows.every((r) => selectedRowIds.has(r.id))
                      }
                      onChange={toggleSelectAllFiltered}
                      ariaLabel={lang === 'en' ? 'Select all visible extracted rows' : 'تحديد كل الصفوف'}
                    />
                    <span>#</span>
                  </div>
                </th>
                {PRE_SKILLS_COLS.map((col, idx) => (
                  <th
                    key={col.key}
                    rowSpan={2}
                    style={{ minWidth: col.widthPx }}
                    className={`border border-slate-300 px-2.5 py-2 text-start font-semibold whitespace-nowrap dark:border-slate-700 ${
                      idx === 0
                        ? 'sticky z-30 bg-slate-100 ltr:left-16 rtl:right-16 dark:bg-slate-900'
                        : 'bg-slate-100 dark:bg-slate-900'
                    }`}
                  >
                    {lang === 'en' ? col.labelEn : col.labelAr}
                  </th>
                ))}
                {hasFitScores && (
                  <th
                    rowSpan={2}
                    style={{ minWidth: 165 }}
                    className="border border-slate-300 bg-primary/10 px-2.5 py-2 text-start font-semibold whitespace-nowrap text-primary dark:border-slate-700"
                  >
                    {lang === 'en' ? 'AI Fit %' : 'ملاءمة الوظيفة'}
                  </th>
                )}
                <th
                  colSpan={SKILLS_COLS.length}
                  className="border border-slate-300 bg-slate-200/70 px-2.5 py-1.5 text-center font-semibold tracking-wide text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {lang === 'en' ? 'Skills' : 'المهارات'}
                </th>
                {POST_SKILLS_COLS.map((col) => (
                  <th
                    key={col.key}
                    rowSpan={2}
                    style={{ minWidth: col.widthPx }}
                    className="border border-slate-300 bg-slate-100 px-2.5 py-2 text-start font-semibold whitespace-nowrap dark:border-slate-700 dark:bg-slate-900"
                  >
                    {lang === 'en' ? col.labelEn : col.labelAr}
                  </th>
                ))}
                <th
                  rowSpan={2}
                  style={{ minWidth: 160 }}
                  className="border border-slate-300 bg-slate-100 px-2.5 py-2 text-start font-semibold whitespace-nowrap dark:border-slate-700 dark:bg-slate-900"
                >
                  {lang === 'en' ? 'Source / Model' : 'المصدر / النموذج'}
                </th>
                <th
                  rowSpan={2}
                  className="w-12 border border-slate-300 bg-slate-100 px-2 py-2 text-center font-semibold dark:border-slate-700 dark:bg-slate-900"
                >
                  {lang === 'en' ? 'Del' : 'حذف'}
                </th>
              </tr>
              {/* Row 2: Skills Sub-Columns */}
              <tr>
                {SKILLS_COLS.map((col) => (
                  <th
                    key={col.key}
                    style={{ minWidth: col.widthPx }}
                    className="border border-slate-300 bg-slate-100/95 px-2.5 py-1.5 text-start text-[11px] font-semibold text-slate-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {lang === 'en' ? col.subLabelEn : col.subLabelAr}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayedRows.map((row, rowIdx) => {
                const fit = fitScoresByRowId[row.id];
                const isSelected = selectedRowIds.has(row.id);

                return (
                  <tr
                    key={row.id}
                    className={
                      isSelected
                        ? 'bg-primary/5'
                        : rowIdx % 2 === 0
                          ? 'bg-card'
                          : 'bg-slate-50/70 dark:bg-slate-900/40'
                    }
                  >
                    <td className="sticky z-10 w-16 border border-slate-200 bg-slate-100 px-2 py-1.5 text-center font-mono text-[11px] text-muted-foreground tabular-nums ltr:left-0 rtl:right-0 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center justify-center gap-1.5">
                        <Checkbox
                          checked={isSelected}
                          onChange={(checked) => toggleRowSelect(row.id, checked)}
                          ariaLabel={`Select ${row.applicantName || row.sourceFileName}`}
                        />
                        <span>{rowIdx + 1}</span>
                      </div>
                    </td>

                    {PRE_SKILLS_COLS.map((col, colIdx) => {
                      const cellKey = `${row.id}:${col.key}`;
                      const value =
                        draftValues[cellKey] !== undefined
                          ? draftValues[cellKey]
                          : row[col.key] || '';
                      const isSaving = savingCellKey === cellKey;
                      const isStickyName = colIdx === 0;

                      return (
                        <td
                          key={col.key}
                          style={{ minWidth: col.widthPx, maxWidth: col.widthPx + 90 }}
                          className={`border border-slate-200 p-0 align-top dark:border-slate-800 ${
                            isStickyName
                              ? 'sticky z-10 bg-card ltr:left-16 rtl:right-16 font-medium'
                              : ''
                          } ${isSaving ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''}`}
                        >
                          {col.multiline ? (
                            <textarea
                              rows={2}
                              value={value}
                              onFocus={() => handleCellFocus(row.id, col.key, row[col.key] || '')}
                              onChange={(e) => handleCellChange(row.id, col.key, e.target.value)}
                              onBlur={() => void handleCellBlur(row, col.key, col.maxLen)}
                              aria-label={`${col.labelEn} row ${rowIdx + 1}`}
                              className="block w-full resize-y bg-transparent px-2.5 py-1.5 text-xs leading-snug text-foreground focus:bg-primary/5 focus:outline-2 focus:outline-offset-[-2px] focus:outline-primary"
                            />
                          ) : (
                            <input
                              type="text"
                              value={value}
                              onFocus={() => handleCellFocus(row.id, col.key, row[col.key] || '')}
                              onChange={(e) => handleCellChange(row.id, col.key, e.target.value)}
                              onBlur={() => void handleCellBlur(row, col.key, col.maxLen)}
                              aria-label={`${col.labelEn} row ${rowIdx + 1}`}
                              className={`block w-full bg-transparent px-2.5 py-2 text-xs text-foreground focus:bg-primary/5 focus:outline-2 focus:outline-offset-[-2px] focus:outline-primary ${
                                col.numeric ? 'font-mono tabular-nums' : ''
                              }`}
                            />
                          )}
                        </td>
                      );
                    })}

                    {hasFitScores && (
                      <td
                        style={{ minWidth: 165, maxWidth: 220 }}
                        className="border border-slate-200 px-2.5 py-1.5 align-top dark:border-slate-800"
                        title={fit?.rationale || ''}
                      >
                        {fit ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between gap-1 font-mono text-xs font-semibold tabular-nums">
                              <span
                                className={
                                  fit.matchScore >= 75
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : fit.matchScore >= 50
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-muted-foreground'
                                }
                              >
                                {fit.matchScore}%
                              </span>
                              <span className="font-sans text-[10px] font-medium text-muted-foreground">
                                {getRecommendationLabel(fit.recommendation, lang)}
                              </span>
                            </div>
                            {fit.rationale && (
                              <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                                {fit.rationale}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">—</span>
                        )}
                      </td>
                    )}

                    {[...SKILLS_COLS, ...POST_SKILLS_COLS].map((col) => {
                      const cellKey = `${row.id}:${col.key}`;
                      const value =
                        draftValues[cellKey] !== undefined
                          ? draftValues[cellKey]
                          : row[col.key] || '';
                      const isSaving = savingCellKey === cellKey;

                      return (
                        <td
                          key={col.key}
                          style={{ minWidth: col.widthPx, maxWidth: col.widthPx + 90 }}
                          className={`border border-slate-200 p-0 align-top dark:border-slate-800 ${
                            isSaving ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''
                          }`}
                        >
                          {col.multiline ? (
                            <textarea
                              rows={2}
                              value={value}
                              onFocus={() => handleCellFocus(row.id, col.key, row[col.key] || '')}
                              onChange={(e) => handleCellChange(row.id, col.key, e.target.value)}
                              onBlur={() => void handleCellBlur(row, col.key, col.maxLen)}
                              aria-label={`${col.labelEn} row ${rowIdx + 1}`}
                              className="block w-full resize-y bg-transparent px-2.5 py-1.5 text-xs leading-snug text-foreground focus:bg-primary/5 focus:outline-2 focus:outline-offset-[-2px] focus:outline-primary"
                            />
                          ) : (
                            <input
                              type="text"
                              value={value}
                              onFocus={() => handleCellFocus(row.id, col.key, row[col.key] || '')}
                              onChange={(e) => handleCellChange(row.id, col.key, e.target.value)}
                              onBlur={() => void handleCellBlur(row, col.key, col.maxLen)}
                              aria-label={`${col.labelEn} row ${rowIdx + 1}`}
                              className={`block w-full bg-transparent px-2.5 py-2 text-xs text-foreground focus:bg-primary/5 focus:outline-2 focus:outline-offset-[-2px] focus:outline-primary ${
                                col.numeric ? 'font-mono tabular-nums' : ''
                              }`}
                            />
                          )}
                        </td>
                      );
                    })}

                    <td className="border border-slate-200 px-2.5 py-1.5 align-top text-[11px] text-muted-foreground dark:border-slate-800">
                      <div className="font-medium text-foreground truncate max-w-[160px]" title={row.sourceFileName}>
                        {row.sourceSection === 'SEEKER_RESUMES'
                          ? lang === 'en'
                            ? 'Seeker CV'
                            : 'باحث عن عمل'
                          : lang === 'en'
                            ? 'Employer CV'
                            : 'رفع صاحب عمل'}
                      </div>
                      <div className="truncate max-w-[160px] font-mono text-[10px]">
                        {row.aiModel}{row.aiEffort ? ` (${row.aiEffort})` : ''}
                      </div>
                    </td>

                    <td className="border border-slate-200 px-1.5 py-1.5 text-center align-middle dark:border-slate-800">
                      {canDeleteRow(row) ? (
                        <button
                          type="button"
                          disabled={deletingRowId === row.id}
                          aria-label={lang === 'en' ? 'Delete extracted row' : 'حذف الصف'}
                          onClick={async () => {
                            setDeletingRowId(row.id);
                            try {
                              await onDeleteRow(row);
                            } finally {
                              setDeletingRowId((curr) => (curr === row.id ? null : curr));
                            }
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
