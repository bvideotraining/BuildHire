import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  extractResumeToExcelViaApi,
  fetchAiExtractionStatus,
  type AiExtractionProviderStatus,
} from '../../lib/resumesApi';
import {
  exportResumeRowsToXlsx,
  RESUME_EXCEL_COLUMNS,
  type ExcelExtractionProviderPreference,
  type ResumeExcelRowRecord,
} from '../../lib/resumeExcelExport';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Input, Label, Select, Textarea } from '../ui/form-controls';

interface LiveExcelExtractorPanelProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

const MAX_BYTES = 5 * 1024 * 1024;

const SAMPLE_CANDIDATE_CV = `KAREEM EL-MASRY
Senior Site Civil Engineer | Cairo & New Capital Mega-Projects
Email: kareem.elmasry@buildhire.example | Phone: +20 100 555 0194 | City: New Cairo, Egypt

PROFESSIONAL SUMMARY
Site Civil Engineer with 9 years of experience leading reinforced concrete, structural steel, and infrastructure packages across commercial towers and industrial plants in Egypt. Strong command of QA/QC inspections, Primavera P6 tracking, AutoCAD shop drawings, and zero-LTI HSE compliance.

CORE SKILLS
Reinforced Concrete, Structural Inspection, Primavera P6, AutoCAD 2D/3D, Quantity Surveying (BOQ), Subcontractor Coordination, QA/QC Method Statements, Site Safety Supervision

CERTIFICATIONS
PMP (Project Management Professional), OSHA 30-Hour Construction Safety, NEBOSH IGC

WORK EXPERIENCE
Senior Site Civil Engineer | Al-Bina Civil Contracting | 2021 - Present
Directed daily structural concrete pours (1,800+ m3/week), coordinated MEP sleeve clearances, and reduced rework punch-list items by 28% across a 24-story commercial complex.

Site Civil Engineer | Nile Delta Infrastructure | 2017 - 2021
Supervised foundation piling, rebar bending schedules, and subcontractor interim payment certificates (IPCs) for municipal highway bridge packages.

EDUCATION
B.Sc. in Civil Engineering | Cairo University | 2016
`;

function LiveExcelWorkspace({
  lang,
  onPushToast,
}: {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const excelFileInputRef = useRef<HTMLInputElement | null>(null);
  const addMoreFileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [excelProviderPref, setExcelProviderPref] =
    useState<ExcelExtractionProviderPreference>('auto');
  const [aiStatus, setAiStatus] = useState<AiExtractionProviderStatus | null>(null);
  const [excelRows, setExcelRows] = useState<ResumeExcelRowRecord[]>([]);
  const [extractingExcel, setExtractingExcel] = useState(false);
  const [excelProgressLabel, setExcelProgressLabel] = useState<string | null>(null);
  const [excelErrorMsg, setExcelErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchAiExtractionStatus().then((status) => {
      if (active) setAiStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const runExcelExtractionForFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setExcelErrorMsg(null);
    setExtractingExcel(true);

    const addedRows: ResumeExcelRowRecord[] = [];
    const failedFiles: string[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const lowerName = file.name.toLowerCase();
      const validExt =
        lowerName.endsWith('.pdf') || lowerName.endsWith('.docx') || lowerName.endsWith('.txt');

      if (!validExt || file.size === 0 || file.size > MAX_BYTES) {
        failedFiles.push(
          `${file.name} (${!validExt ? 'unsupported format' : 'must be under 5 MB'})`
        );
        continue;
      }

      setExcelProgressLabel(
        lang === 'en'
          ? `Extracting ${i + 1}/${files.length}: ${file.name}...`
          : `جاري استخراج ${i + 1}/${files.length}: ${file.name}...`
      );

      try {
        const res = await extractResumeToExcelViaApi(file, excelProviderPref);
        addedRows.push(res.row);
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Extraction failed.';
        failedFiles.push(`${file.name}: ${reason}`);
      }
    }

    setExtractingExcel(false);
    setExcelProgressLabel(null);

    if (addedRows.length > 0) {
      setExcelRows((prev) => [...prev, ...addedRows]);
      const providersUsed = Array.from(
        new Set(addedRows.map((r) => (r.provider === 'claude' ? 'Claude AI' : 'Gemini AI')))
      ).join(' / ');
      onPushToast({
        tone: 'success',
        title:
          lang === 'en'
            ? `Added ${addedRows.length} Resume Row${addedRows.length === 1 ? '' : 's'} to Live Excel`
            : `تمت إضافة ${addedRows.length} سيرة إلى جدول Excel المباشر`,
        message: `${providersUsed} · ${addedRows.map((r) => r.name || r.sourceFileName).join(', ')}`,
      });
    }

    if (failedFiles.length > 0) {
      const summary = failedFiles.join(' | ');
      setExcelErrorMsg(summary);
      if (addedRows.length === 0) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Excel Extraction Error' : 'تعذر الاستخراج إلى Excel',
          message: summary,
        });
      }
    }
  };

  const handleExcelFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length > 0) {
      void runExcelExtractionForFiles(selected);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      void runExcelExtractionForFiles(files);
    }
  };

  const handleExtractSampleFile = () => {
    const sampleFile = new File([SAMPLE_CANDIDATE_CV], 'sample-construction-engineer-cv.txt', {
      type: 'text/plain',
    });
    void runExcelExtractionForFiles([sampleFile]);
  };

  const handleUpdateExcelCell = (
    rowId: string,
    field: keyof Pick<
      ResumeExcelRowRecord,
      | 'name'
      | 'age'
      | 'areaCity'
      | 'email'
      | 'phone'
      | 'education'
      | 'professionalExperiences'
      | 'skillsOrCompetencies'
      | 'courses'
      | 'certifications'
      | 'language'
    >,
    value: string
  ) => {
    setExcelRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveExcelRow = (rowId: string) => {
    setExcelRows((prev) => prev.filter((row) => row.id !== rowId));
  };

  const handleDownloadLiveExcel = () => {
    if (excelRows.length === 0) return;
    try {
      const result = exportResumeRowsToXlsx(excelRows);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Excel File Downloaded' : 'تم تنزيل ملف Excel',
        message: `${result.filename} · ${result.rowCount} ${result.rowCount === 1 ? 'row' : 'rows'}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Excel Export Failed' : 'فشل تصدير Excel',
        message: err instanceof Error ? err.message : 'Unable to generate .xlsx file.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-emerald-500/30">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>
                {lang === 'en'
                  ? 'Live Excel (AI) · Bulk Candidate Resume Extractor'
                  : 'جدول Excel المباشر (AI) · استخراج السير الذاتية للمرشحين'}
              </span>
            </CardTitle>
            <StatusMarker tone="featured">Employer &amp; Admin · XLSX</StatusMarker>
          </div>
          <CardDescription>
            {lang === 'en'
              ? 'Upload one or multiple candidate CVs (.pdf, .docx, .txt) to extract 11 structured recruitment columns live on the page using Claude AI (or Gemini fallback) and export .xlsx.'
              : 'ارفع سيرة ذاتية أو عدة سير للمرشحين (PDF أو DOCX أو TXT) لاستخراج 11 عمود توظيف منظم مباشرة في جدول Excel على الموقع وتنزيل ملف .xlsx.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5 rounded-lg border border-border bg-secondary/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="excel-ai-provider">
                {lang === 'en' ? 'AI Extraction Engine' : 'محرك الاستخراج بالذكاء الاصطناعي'}
              </Label>
              <span className="text-[11px] font-medium text-muted-foreground">
                {aiStatus?.anthropicConfigured
                  ? lang === 'en'
                    ? `Claude Ready (${aiStatus.anthropicModel})`
                    : `Claude جاهز (${aiStatus.anthropicModel})`
                  : lang === 'en'
                    ? 'Auto uses Gemini until ANTHROPIC_API_KEY is set'
                    : 'الوضع التلقائي يستخدم Gemini حتى تفعيل مفتاح Claude'}
              </span>
            </div>
            <Select
              id="excel-ai-provider"
              value={excelProviderPref}
              onChange={(e) =>
                setExcelProviderPref(e.target.value as ExcelExtractionProviderPreference)
              }
            >
              <option value="auto">
                {lang === 'en'
                  ? 'Auto (Claude AI primary, Gemini fallback)'
                  : 'تلقائي (Claude AI أولاً ثم Gemini)'}
              </option>
              <option value="claude">
                {lang === 'en'
                  ? 'Claude AI (Anthropic API — requires ANTHROPIC_API_KEY)'
                  : 'Claude AI (يتطلب ANTHROPIC_API_KEY على الخادم)'}
              </option>
              <option value="gemini">
                {lang === 'en' ? 'Gemini AI (Built-in fallback)' : 'Gemini AI'}
              </option>
            </Select>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => excelFileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                excelFileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              dragActive
                ? 'border-emerald-600 bg-emerald-500/5'
                : 'border-border bg-secondary/40 hover:border-emerald-600/60'
            }`}
          >
            <input
              ref={excelFileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              className="hidden"
              onChange={handleExcelFileInputChange}
            />
            <FileSpreadsheet
              className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-foreground">
              {lang === 'en'
                ? 'Upload 1 or more Candidate CVs (.pdf, .docx, .txt) to extract into Excel'
                : 'ارفع سيرة ذاتية أو عدة سير للاستخراج المباشر إلى جدول Excel'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {lang === 'en'
                ? 'Extracts Name, Age (DOB/Grad Year), Area/City, Email, Phone, Education, Experiences, Skills, Courses, Certifications & Language'
                : 'يستخرج الاسم، العمر (من الميلاد أو التخرج)، المنطقة، البريد، الهاتف، التعليم، الخبرات، المهارات، الدورات، الشهادات، واللغات'}
            </p>
          </div>

          {excelProgressLabel && (
            <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
              <span>{excelProgressLabel}</span>
            </div>
          )}

          {excelErrorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{excelErrorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
            <span className="text-xs text-muted-foreground">
              {lang === 'en'
                ? 'Test live 11-column extraction immediately:'
                : 'اختبر استخراج الـ 11 عموداً الآن:'}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={extractingExcel}
              onClick={handleExtractSampleFile}
            >
              {extractingExcel ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {lang === 'en' ? 'Extract Sample CV to Excel' : 'استخراج نموذج إلى Excel'}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-emerald-500/30">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex flex-wrap items-center gap-2">
                <FileSpreadsheet
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  {lang === 'en'
                    ? 'Live Resume-to-Excel Extraction Sheet'
                    : 'جدول استخراج السير الذاتية المباشر (Excel)'}
                </span>
                <StatusMarker tone="verified">
                  {excelRows.length} {lang === 'en' ? 'Rows' : 'صفوف'}
                </StatusMarker>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Live 11-column Excel table extracted via Claude AI (or Gemini fallback). Edit any cell directly on screen before downloading .xlsx.'
                  : 'جدول Excel مباشر من 11 عموداً مستخرج بالذكاء الاصطناعي. يمكنك تعديل أي خلية مباشرة قبل تنزيل ملف .xlsx.'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={addMoreFileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="hidden"
                onChange={handleExcelFileInputChange}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={extractingExcel}
                onClick={() => addMoreFileInputRef.current?.click()}
                className="whitespace-nowrap shrink-0"
              >
                {extractingExcel ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{lang === 'en' ? 'Add CV to Excel' : 'إضافة سيرة للجدول'}</span>
              </Button>
              {excelRows.length > 0 && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={extractingExcel}
                    onClick={() => setExcelRows([])}
                    className="whitespace-nowrap shrink-0 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Clear Sheet' : 'مسح الجدول'}</span>
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleDownloadLiveExcel}
                    className="whitespace-nowrap shrink-0 bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Download Excel (.xlsx)' : 'تنزيل Excel (.xlsx)'}</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {excelRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-6 text-center text-xs text-muted-foreground">
              {lang === 'en'
                ? 'Upload any .pdf, .docx, or .txt resume above (or click "Extract Sample CV to Excel") to populate the 11-column live Excel table.'
                : 'ارفع أي سيرة ذاتية (PDF أو DOCX أو TXT) أعلاه لتعبئة جدول Excel المباشر المكون من 11 عموداً.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[1680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/70 text-[11px] font-semibold text-foreground">
                    <th className="w-10 border-r border-border px-2.5 py-2.5 text-center">#</th>
                    <th className="min-w-[170px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[0]}
                    </th>
                    <th className="min-w-[170px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[1]}
                    </th>
                    <th className="min-w-[150px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[2]}
                    </th>
                    <th className="min-w-[190px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[3]}
                    </th>
                    <th className="min-w-[140px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[4]}
                    </th>
                    <th className="min-w-[260px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[5]}
                    </th>
                    <th className="min-w-[340px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[6]}
                    </th>
                    <th className="min-w-[240px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[7]}
                    </th>
                    <th className="min-w-[190px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[8]}
                    </th>
                    <th className="min-w-[200px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[9]}
                    </th>
                    <th className="min-w-[150px] border-r border-border px-2.5 py-2.5">
                      {RESUME_EXCEL_COLUMNS[10]}
                    </th>
                    <th className="w-24 px-2.5 py-2.5 text-center">
                      {lang === 'en' ? 'Source' : 'المصدر'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {excelRows.map((row, idx) => (
                    <tr key={row.id} className="align-top hover:bg-secondary/20">
                      <td className="border-r border-border px-2 py-2 text-center font-mono text-[11px] text-muted-foreground tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Input
                          aria-label={`${RESUME_EXCEL_COLUMNS[0]} row ${idx + 1}`}
                          value={row.name}
                          onChange={(e) => handleUpdateExcelCell(row.id, 'name', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Input
                          aria-label={`${RESUME_EXCEL_COLUMNS[1]} row ${idx + 1}`}
                          value={row.age}
                          placeholder={lang === 'en' ? 'e.g. 31' : 'مثال: 31'}
                          onChange={(e) => handleUpdateExcelCell(row.id, 'age', e.target.value)}
                          className="h-8 text-xs"
                        />
                        <p
                          className="mt-1 px-1 text-[10px] text-muted-foreground"
                          title={row.ageBasisNote}
                        >
                          {row.ageBasisNote}
                        </p>
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Input
                          aria-label={`${RESUME_EXCEL_COLUMNS[2]} row ${idx + 1}`}
                          value={row.areaCity}
                          onChange={(e) =>
                            handleUpdateExcelCell(row.id, 'areaCity', e.target.value)
                          }
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Input
                          aria-label={`${RESUME_EXCEL_COLUMNS[3]} row ${idx + 1}`}
                          dir="ltr"
                          value={row.email}
                          onChange={(e) => handleUpdateExcelCell(row.id, 'email', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Input
                          aria-label={`${RESUME_EXCEL_COLUMNS[4]} row ${idx + 1}`}
                          dir="ltr"
                          value={row.phone}
                          onChange={(e) => handleUpdateExcelCell(row.id, 'phone', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Textarea
                          aria-label={`${RESUME_EXCEL_COLUMNS[5]} row ${idx + 1}`}
                          rows={3}
                          value={row.education}
                          onChange={(e) =>
                            handleUpdateExcelCell(row.id, 'education', e.target.value)
                          }
                          className="min-h-[72px] text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Textarea
                          aria-label={`${RESUME_EXCEL_COLUMNS[6]} row ${idx + 1}`}
                          rows={3}
                          value={row.professionalExperiences}
                          onChange={(e) =>
                            handleUpdateExcelCell(
                              row.id,
                              'professionalExperiences',
                              e.target.value
                            )
                          }
                          className="min-h-[72px] text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Textarea
                          aria-label={`${RESUME_EXCEL_COLUMNS[7]} row ${idx + 1}`}
                          rows={3}
                          value={row.skillsOrCompetencies}
                          onChange={(e) =>
                            handleUpdateExcelCell(row.id, 'skillsOrCompetencies', e.target.value)
                          }
                          className="min-h-[72px] text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Textarea
                          aria-label={`${RESUME_EXCEL_COLUMNS[8]} row ${idx + 1}`}
                          rows={3}
                          value={row.courses}
                          onChange={(e) =>
                            handleUpdateExcelCell(row.id, 'courses', e.target.value)
                          }
                          className="min-h-[72px] text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Textarea
                          aria-label={`${RESUME_EXCEL_COLUMNS[9]} row ${idx + 1}`}
                          rows={3}
                          value={row.certifications}
                          onChange={(e) =>
                            handleUpdateExcelCell(row.id, 'certifications', e.target.value)
                          }
                          className="min-h-[72px] text-xs"
                        />
                      </td>
                      <td className="border-r border-border p-1.5">
                        <Textarea
                          aria-label={`${RESUME_EXCEL_COLUMNS[10]} row ${idx + 1}`}
                          rows={3}
                          value={row.language}
                          onChange={(e) =>
                            handleUpdateExcelCell(row.id, 'language', e.target.value)
                          }
                          className="min-h-[72px] text-xs"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          <span
                            className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              row.provider === 'claude'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            }`}
                            title={row.model}
                          >
                            {row.provider === 'claude' ? 'Claude' : 'Gemini'}
                          </span>
                          <span
                            className="max-w-[78px] truncate text-[10px] text-muted-foreground"
                            title={row.sourceFileName}
                          >
                            {row.sourceFileName}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={lang === 'en' ? 'Remove row' : 'حذف الصف'}
                            onClick={() => handleRemoveExcelRow(row.id)}
                            className="h-7 px-2 text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function LiveExcelExtractorPanel({
  lang,
  onPushToast,
  onJumpToAuth,
}: LiveExcelExtractorPanelProps) {
  return (
    <section id="live-excel-extractor" className="space-y-4">
      <ProtectedRoute
        lang={lang}
        allowedRoles={['EMPLOYER', 'ADMIN']}
        onRequestAuth={onJumpToAuth}
      >
        <LiveExcelWorkspace lang={lang} onPushToast={onPushToast} />
      </ProtectedRoute>
    </section>
  );
}
