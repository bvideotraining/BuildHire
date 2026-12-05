import { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  exportResumeBankToXlsx,
  RESUME_BANK_COLUMNS,
  type ResumeBankEditableField,
  type ResumeBankExtractionRow,
} from '../../lib/resumeBankSheet';
import { Button } from '../ui/button';
import { Input } from '../ui/form-controls';

interface ResumeBankSpreadsheetProps {
  lang: Lang;
  rows: ResumeBankExtractionRow[];
  canDeleteRow: (row: ResumeBankExtractionRow) => boolean;
  onUpdateCell: (
    row: ResumeBankExtractionRow,
    field: ResumeBankEditableField,
    nextValue: string
  ) => Promise<void>;
  onDeleteRow: (row: ResumeBankExtractionRow) => Promise<void>;
  onExportComplete?: (filename: string, count: number) => void;
}

const PRE_SKILLS_COLS = RESUME_BANK_COLUMNS.slice(0, 11); // Applicant Name -> Courses
const SKILLS_COLS = RESUME_BANK_COLUMNS.slice(11, 15); // Language, Soft, Software, Technical
const POST_SKILLS_COLS = RESUME_BANK_COLUMNS.slice(15); // Total Years Exp -> Achievements

export function ResumeBankSpreadsheet({
  lang,
  rows,
  canDeleteRow,
  onUpdateCell,
  onDeleteRow,
  onExportComplete,
}: ResumeBankSpreadsheetProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);
  const [deletingRowId, setDeletingRowId] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      RESUME_BANK_COLUMNS.some((col) =>
        (row[col.key] || '').toLowerCase().includes(q)
      ) || row.sourceFileName.toLowerCase().includes(q)
    );
  }, [rows, searchTerm]);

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

  const handleExportExcel = () => {
    const targetRows = filteredRows.length > 0 ? filteredRows : rows;
    if (targetRows.length === 0) return;
    const result = exportResumeBankToXlsx(targetRows);
    onExportComplete?.(result.filename, result.rowCount);
  };

  return (
    <section
      id="resume-bank-sheet"
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      {/* Google Sheets Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              {lang === 'en'
                ? 'Extracted Candidate Data Sheet'
                : 'جدول البيانات المستخرجة (تنسيق Google Sheets)'}
            </h3>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              · {filteredRows.length}/{rows.length} {lang === 'en' ? 'rows' : 'صف'}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Click any cell to edit inline (auto-saves to Firestore). Skills are organized across 4 columns under Skills.'
              : 'انقر على أي خلية للتعديل المباشر (حفظ تلقائي في Firestore). المهارات مقسمة إلى 4 أعمدة تحت المهارات.'}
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
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                lang === 'en' ? 'Filter sheet rows...' : 'تصفية صفوف الجدول...'
              }
              className="ltr:pl-8 rtl:pr-8"
              aria-label={lang === 'en' ? 'Filter extracted sheet rows' : 'تصفية صفوف الجدول'}
            />
          </div>

          <Button
            size="sm"
            variant="outline"
            disabled={rows.length === 0}
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>{lang === 'en' ? 'Export Excel (.xlsx)' : 'تصدير Excel (.xlsx)'}</span>
          </Button>
        </div>
      </div>

      {/* Sheet Grid */}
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
      ) : (
        <div className="max-h-[560px] overflow-auto">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
              {/* Row 1: Grouped Header */}
              <tr>
                <th
                  rowSpan={2}
                  className="sticky z-30 w-10 border border-slate-300 bg-slate-200/80 px-2 py-2 text-center font-mono text-[11px] font-semibold ltr:left-0 rtl:right-0 dark:border-slate-700 dark:bg-slate-800"
                >
                  #
                </th>
                {PRE_SKILLS_COLS.map((col, idx) => (
                  <th
                    key={col.key}
                    rowSpan={2}
                    style={{ minWidth: col.widthPx }}
                    className={`border border-slate-300 px-2.5 py-2 text-start font-semibold whitespace-nowrap dark:border-slate-700 ${
                      idx === 0
                        ? 'sticky z-30 bg-slate-100 ltr:left-10 rtl:right-10 dark:bg-slate-900'
                        : 'bg-slate-100 dark:bg-slate-900'
                    }`}
                  >
                    {lang === 'en' ? col.labelEn : col.labelAr}
                  </th>
                ))}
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
              {filteredRows.map((row, rowIdx) => (
                <tr
                  key={row.id}
                  className={
                    rowIdx % 2 === 0
                      ? 'bg-card'
                      : 'bg-slate-50/70 dark:bg-slate-900/40'
                  }
                >
                  <td className="sticky z-10 w-10 border border-slate-200 bg-slate-100 px-2 py-1.5 text-center font-mono text-[11px] text-muted-foreground tabular-nums ltr:left-0 rtl:right-0 dark:border-slate-800 dark:bg-slate-900">
                    {rowIdx + 1}
                  </td>

                  {RESUME_BANK_COLUMNS.map((col, colIdx) => {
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
                            ? 'sticky z-10 bg-card ltr:left-10 rtl:right-10 font-medium'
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
