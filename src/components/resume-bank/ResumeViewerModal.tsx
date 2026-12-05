import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, Sparkles, X } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { formatExperienceSpan } from '../../lib/resumeBankIntake';
import {
  downloadResumeBankItemAsPdf,
  resolveResumeDocumentForViewer,
  type ResumeBankDocumentItem,
  type ViewerDocumentPayload,
} from '../../lib/resumeBankPdf';
import { Button } from '../ui/button';
import { PdfCanvasViewer } from './PdfCanvasViewer';

interface ResumeViewerModalProps {
  item: ResumeBankDocumentItem | null;
  lang: Lang;
  onClose: () => void;
  onExtractData?: (item: ResumeBankDocumentItem) => void;
  extractingId?: string | null;
}

export function ResumeViewerModal({
  item,
  lang,
  onClose,
  onExtractData,
  extractingId,
}: ResumeViewerModalProps) {
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payload, setPayload] = useState<ViewerDocumentPayload | null>(null);

  useEffect(() => {
    if (!item) {
      setPayload(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    let activeObjectUrl: string | null = null;
    setLoading(true);
    setErrorMsg(null);
    setPayload(null);

    void resolveResumeDocumentForViewer(item)
      .then((res) => {
        if (cancelled) {
          if (res.mode === 'PDF_BLOB') {
            URL.revokeObjectURL(res.objectUrl);
          }
          return;
        }
        if (res.mode === 'PDF_BLOB') {
          activeObjectUrl = res.objectUrl;
        }
        setPayload(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load resume preview.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const isExtractingCurrent = extractingId === item.resume.id;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadResumeBankItemAsPdf(item, lang);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to export resume as PDF.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'en' ? 'Resume Document Viewer' : 'عارض السيرة الذاتية'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 className="truncate font-display text-base font-semibold text-foreground">
                {payload?.title ||
                  (item.kind === 'SEEKER'
                    ? item.resume.fullName || item.resume.versionName
                    : item.resume.candidateNameHint || item.resume.fileName)}
              </h2>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {item.kind === 'SEEKER'
                ? lang === 'en'
                  ? `Job Seeker Resume · ${item.resume.fileName}`
                  : `سيرة باحث عن عمل · ${item.resume.fileName}`
                : lang === 'en'
                  ? `Employer Upload · ${item.resume.fileName}`
                  : `سيرة مرفوعة من صاحب عمل · ${item.resume.fileName}`}
              {payload?.subtitle ? ` · ${payload.subtitle}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onExtractData && (
              <Button
                size="sm"
                variant="outline"
                disabled={isExtractingCurrent}
                onClick={() => onExtractData(item)}
              >
                {isExtractingCurrent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                )}
                <span>
                  {lang === 'en' ? 'Extract Data' : 'استخراج البيانات'}
                </span>
              </Button>
            )}

            <Button
              size="sm"
              disabled={downloading || loading}
              onClick={() => void handleDownloadPdf()}
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{lang === 'en' ? 'Download PDF' : 'تحميل PDF'}</span>
            </Button>

            <Button
              size="sm"
              variant="ghost"
              aria-label={lang === 'en' ? 'Close viewer' : 'إغلاق العارض'}
              onClick={onClose}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {item.kind === 'EMPLOYER' &&
          (item.resume.jobTitle ||
            item.resume.city ||
            item.resume.educationMajor ||
            item.resume.englishLevel ||
            (item.resume.softwareSkills && item.resume.softwareSkills.length > 0)) && (
            <div className="border-b border-border bg-secondary/20 px-5 py-2.5 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {item.resume.jobTitle && (
                  <span className="font-medium text-foreground">{item.resume.jobTitle}</span>
                )}
                {item.resume.age && (
                  <span className="font-mono tabular-nums">
                    {lang === 'en' ? `Age ${item.resume.age}` : `العمر ${item.resume.age}`}
                    {item.resume.dateOfBirth ? ` (${item.resume.dateOfBirth})` : ''}
                  </span>
                )}
                {(item.resume.area || item.resume.city) && (
                  <span>{[item.resume.area, item.resume.city].filter(Boolean).join(' · ')}</span>
                )}
                {item.resume.educationMajor && (
                  <span>
                    {lang === 'en' ? 'Major: ' : 'التخصص: '}
                    {item.resume.educationMajor}
                  </span>
                )}
                {item.resume.englishLevel && (
                  <span>
                    {lang === 'en' ? 'English: ' : 'الإنجليزية: '}
                    {item.resume.englishLevel}
                  </span>
                )}
                {item.resume.softwareSkills && item.resume.softwareSkills.length > 0 && (
                  <span>
                    {lang === 'en' ? 'Software: ' : 'البرامج: '}
                    {item.resume.softwareSkills.join(', ')}
                  </span>
                )}
              </div>
              {item.resume.experiences && item.resume.experiences.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                  {item.resume.experiences.map((exp, idx) => {
                    const span = formatExperienceSpan(exp);
                    return (
                      <span key={`${exp.job}-${idx}`}>
                        {idx + 1}. {exp.job} · {exp.company}
                        {span ? ` (${span})` : ''}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        <div className="flex-1 overflow-y-auto bg-secondary/40 p-4 sm:p-6">
          {loading ? (
            <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'Reassembling document & running integrity verification...'
                  : 'جاري تجميع المستند والتحقق من سلامة الملف...'}
              </span>
            </div>
          ) : errorMsg ? (
            <div className="mx-auto max-w-xl rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {errorMsg}
            </div>
          ) : payload?.mode === 'PDF_BLOB' ? (
            <PdfCanvasViewer
              bytes={payload.bytes}
              fileName={payload.pdfFileName}
              lang={lang}
              onDownloadPdf={() => void handleDownloadPdf()}
            />
          ) : payload?.mode === 'TEXT_DOCUMENT' ? (
            <div
              dir="auto"
              className="mx-auto max-w-4xl rounded-lg border border-border bg-card p-6 sm:p-8 shadow-xs"
            >
              <div className="mb-5 border-b border-border pb-4">
                <h3 className="font-display text-xl font-bold text-foreground">
                  {payload.title}
                </h3>
                {payload.subtitle ? (
                  <p className="mt-1 text-xs text-muted-foreground">{payload.subtitle}</p>
                ) : null}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground">
                {payload.text}
              </pre>
            </div>
          ) : payload?.mode === 'STRUCTURED_RESUME' ? (
            <div
              dir="auto"
              className="mx-auto max-w-4xl space-y-6 rounded-lg border border-border bg-card p-6 sm:p-8 shadow-xs"
            >
              <div className="border-b border-border pb-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {payload.resume.specialization}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold text-foreground">
                  {payload.resume.fullName}
                </h3>
                {(payload.resume.jobTitle || payload.resume.headline) && (
                  <p className="mt-1 text-sm font-medium text-foreground/90">
                    {[payload.resume.jobTitle, payload.resume.headline].filter(Boolean).join(' · ')}
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  {[
                    payload.resume.city,
                    payload.resume.phone,
                    payload.resume.phone2,
                    payload.resume.email,
                    `${payload.resume.yearsExperience} yrs exp`,
                    payload.resume.linkedinUrl,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              {payload.resume.summary && (
                <section className="space-y-1.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {lang === 'en' ? 'Professional Summary' : 'الملخص المهني'}
                  </h4>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {payload.resume.summary}
                  </p>
                </section>
              )}

              {(payload.resume.experienceEntries?.length || payload.resume.experienceText) && (
                <section className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {lang === 'en' ? 'Work Experience' : 'الخبرة العملية'}
                  </h4>
                  {payload.resume.experienceEntries && payload.resume.experienceEntries.length > 0 ? (
                    <div className="space-y-4">
                      {payload.resume.experienceEntries.map((entry, idx) => (
                        <div
                          key={`${entry.jobTitle}-${idx}`}
                          className="rounded-lg border border-border bg-secondary/30 p-3.5"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-sm font-semibold text-foreground">
                              {[entry.jobTitle, entry.company].filter(Boolean).join(' · ')}
                            </p>
                            <span className="font-mono text-xs text-muted-foreground">
                              {[entry.startDate, entry.endDate].filter(Boolean).join(' – ')}
                            </span>
                          </div>
                          {entry.responsibilities && (
                            <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                              {entry.responsibilities}
                            </p>
                          )}
                          {entry.achievements && (
                            <p className="mt-1.5 whitespace-pre-wrap text-xs font-medium text-primary">
                              {entry.achievements}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                      {payload.resume.experienceText}
                    </p>
                  )}
                </section>
              )}

              {(payload.resume.educationText || payload.resume.certificationsText) && (
                <section className="grid gap-4 sm:grid-cols-2">
                  {payload.resume.educationText && (
                    <div className="space-y-1">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {lang === 'en' ? 'Education' : 'التعليم'}
                      </h4>
                      <p className="whitespace-pre-wrap text-sm text-foreground">
                        {payload.resume.educationText}
                      </p>
                    </div>
                  )}
                  {payload.resume.certificationsText && (
                    <div className="space-y-1">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {lang === 'en' ? 'Certifications & Courses' : 'الشهادات والدورات'}
                      </h4>
                      <p className="whitespace-pre-wrap text-sm text-foreground">
                        {payload.resume.certificationsText}
                      </p>
                    </div>
                  )}
                </section>
              )}

              <section className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                {payload.resume.languagesText && (
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground">
                      {lang === 'en' ? 'Languages' : 'اللغات'}
                    </p>
                    <p className="mt-0.5 text-sm text-foreground">{payload.resume.languagesText}</p>
                  </div>
                )}
                {payload.resume.softSkillsText && (
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground">
                      {lang === 'en' ? 'Soft Skills' : 'المهارات الشخصية'}
                    </p>
                    <p className="mt-0.5 text-sm text-foreground">{payload.resume.softSkillsText}</p>
                  </div>
                )}
                {payload.resume.computerSkillsText && (
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground">
                      {lang === 'en' ? 'Software Skills' : 'مهارات البرمجيات'}
                    </p>
                    <p className="mt-0.5 text-sm text-foreground">{payload.resume.computerSkillsText}</p>
                  </div>
                )}
                {(payload.resume.technicalSkillsText || payload.resume.skillsText) && (
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground">
                      {lang === 'en' ? 'Technical Skills' : 'المهارات التقنية'}
                    </p>
                    <p className="mt-0.5 text-sm text-foreground">
                      {payload.resume.technicalSkillsText || payload.resume.skillsText}
                    </p>
                  </div>
                )}
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
