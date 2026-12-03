import { useEffect, useMemo, useState } from 'react';
import { Check, Code2, Download, Eye, FileCheck2, Loader2, X } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  buildResumePdfFilename,
  containsArabicScript,
  generateBrandedResumePdf,
  getResumeTemplate,
  normalizeResumeForPdf,
  RESUME_TEMPLATES,
  resolveResumeTemplateId,
  type BrandedResumeData,
  type ResumePdfTemplate,
  type ResumeTemplateDefinition,
} from '../../lib/resumePdf';
import type { ParsedResumeProfile, ResumeVersionDoc, ResumeVersionInput } from '../../lib/resumesApi';
import { Button } from '../ui/button';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox } from '../ui/form-controls';

interface ResumePdfPreviewDialogProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  resume: ResumeVersionInput | ResumeVersionDoc | null;
  parsedJson?: ParsedResumeProfile | null;
  initialTemplate?: ResumePdfTemplate;
  onSelectTemplate?: (template: ResumePdfTemplate) => void;
  onFinalize?: (template: ResumePdfTemplate) => Promise<void> | void;
  finalizing?: boolean;
  finalizeLabel?: string;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

type PreviewViewMode = 'template' | 'json';

function TemplateMiniThumbnail({
  tpl,
  selected,
}: {
  tpl: ResumeTemplateDefinition;
  selected: boolean;
}) {
  const isSidebarLeft = tpl.layout === 'sidebar_left';
  const isSidebarRight = tpl.layout === 'sidebar_right';

  return (
    <div
      className={`relative h-14 w-11 shrink-0 overflow-hidden rounded border bg-white ${
        selected ? 'border-primary ring-1 ring-primary/40' : 'border-slate-300'
      }`}
      aria-hidden="true"
    >
      {isSidebarLeft || isSidebarRight ? (
        <div className={`flex h-full w-full ${isSidebarRight ? 'flex-row-reverse' : 'flex-row'}`}>
          <div className="h-full w-4 p-1" style={{ backgroundColor: tpl.surface }}>
            <div className="h-1 w-full rounded-xs" style={{ backgroundColor: tpl.accent }} />
            <div className="mt-1.5 space-y-1">
              <div className="h-0.5 w-full bg-slate-300" />
              <div className="h-0.5 w-2/3 bg-slate-300" />
              <div className="h-0.5 w-full bg-slate-300" />
            </div>
          </div>
          <div className="flex-1 p-1.5">
            <div className="h-1.5 w-4/5 rounded-xs" style={{ backgroundColor: tpl.headerBg }} />
            <div className="mt-1 h-0.5 w-full" style={{ backgroundColor: tpl.accent }} />
            <div className="mt-1.5 space-y-1">
              <div className="h-0.5 w-full bg-slate-300" />
              <div className="h-0.5 w-5/6 bg-slate-200" />
              <div className="h-0.5 w-full bg-slate-300" />
              <div className="h-0.5 w-3/4 bg-slate-200" />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-full w-full flex-col">
          <div
            className="px-1.5 py-1.5"
            style={{
              backgroundColor: tpl.headerBg,
              borderTop: `2px solid ${tpl.accent}`,
              borderBottom: `1px solid ${tpl.border}`,
            }}
          >
            <div
              className="h-1.5 w-4/5 rounded-xs"
              style={{ backgroundColor: tpl.headerDark ? '#ffffff' : '#0f172a' }}
            />
            <div
              className="mt-1 h-0.5 w-1/2"
              style={{ backgroundColor: tpl.headerDark ? '#cbd5e1' : '#64748b' }}
            />
          </div>
          <div className="flex-1 space-y-1 p-1.5">
            <div className="h-0.5 w-1/3" style={{ backgroundColor: tpl.accent }} />
            <div className="h-0.5 w-full bg-slate-300" />
            <div className="h-0.5 w-5/6 bg-slate-200" />
            <div className="h-0.5 w-1/3" style={{ backgroundColor: tpl.accent }} />
            <div className="h-0.5 w-full bg-slate-300" />
          </div>
        </div>
      )}
    </div>
  );
}

function ResumeA4Paper({
  data,
  tpl,
  lang,
  showAts,
  contactItems,
}: {
  data: BrandedResumeData;
  tpl: ResumeTemplateDefinition;
  lang: Lang;
  showAts: boolean;
  contactItems: string[];
}) {
  const isRtl = lang === 'ar' || containsArabicScript(`${data.fullName} ${data.summary}`);
  const isSidebar = tpl.layout === 'sidebar_left' || tpl.layout === 'sidebar_right';
  const isRightRail = tpl.layout === 'sidebar_right';
  const isMinimal = tpl.layout === 'minimal';
  const isDense = tpl.layout === 'dense_grid';

  const headingFontClass =
    tpl.fontStyle === 'serif'
      ? 'font-serif'
      : tpl.fontStyle === 'mono_accent'
        ? 'font-mono'
        : 'font-display';

  const labels = isRtl
    ? {
        kicker: 'BUILDHIRE · ملف مرشح معتمد',
        contact: 'بيانات التواصل',
        summary: 'الملخص المهني',
        coreCompetencies: 'الكفاءات الأساسية',
        skills: 'المهارات والكفاءات الأساسية',
        certifications: 'الشهادات والرخص المهنية',
        educationAndCerts: 'التعليم والشهادات',
        experience: 'الخبرة العملية',
        responsibilities: 'المسؤوليات',
        achievements: 'الإنجازات',
        education: 'التعليم والمؤهلات',
        languages: 'اللغات',
        technicalSkills: 'المهارات التقنية',
        computerSkills: 'مهارات الحاسوب',
        softSkills: 'المهارات الشخصية',
        ats: 'جاهزية ATS',
        footer: 'تم الإنشاء عبر استوديو BuildHire للسير الذاتية',
      }
    : {
        kicker: 'BUILDHIRE · VERIFIED CANDIDATE DOSSIER',
        contact: 'CONTACT & PROFILE',
        summary: 'PROFESSIONAL SUMMARY',
        coreCompetencies: 'CORE COMPETENCIES',
        skills: 'CORE COMPETENCIES & SKILLS',
        certifications: 'CERTIFICATIONS & LICENSES',
        educationAndCerts: 'EDUCATION & CERTIFICATIONS',
        experience: 'PROFESSIONAL EXPERIENCE',
        responsibilities: 'Responsibilities',
        achievements: 'Achievements',
        education: 'EDUCATION',
        languages: 'LANGUAGES',
        technicalSkills: 'TECHNICAL SKILLS',
        computerSkills: 'COMPUTER SKILLS',
        softSkills: 'SOFT SKILLS',
        ats: 'ATS SCORE',
        footer: 'BuildHire Construction Talent Network · Candidate Dossier',
      };

  const hasCategorizedSkills =
    data.technicalSkills.length > 0 ||
    data.computerSkills.length > 0 ||
    data.softSkills.length > 0;

  const renderSectionHeading = (title: string) => (
    <div
      className="flex items-center gap-2 pb-1.5"
      style={{ borderBottom: `1px solid ${tpl.border}` }}
    >
      {!isMinimal && (
        <span
          className="inline-block h-3.5 w-1 shrink-0"
          style={{ backgroundColor: tpl.accent }}
          aria-hidden="true"
        />
      )}
      <h5 className={`text-xs font-bold tracking-wider text-slate-900 ${headingFontClass}`}>
        {title}
      </h5>
    </div>
  );

  if (isSidebar) {
    return (
      <article
        dir={isRtl ? 'rtl' : 'ltr'}
        aria-label={lang === 'en' ? 'A4 PDF Resume Preview' : 'معاينة صفحة A4'}
        className="mx-auto w-full max-w-[794px] overflow-hidden border border-slate-300 bg-white text-slate-900 shadow-lg"
      >
        <div className="h-1.5 w-full" style={{ backgroundColor: tpl.accent }} />
        <div
          className={`grid grid-cols-1 md:grid-cols-12 ${
            isRightRail ? 'md:flex-row-reverse' : ''
          }`}
        >
          <aside
            className={`space-y-5 p-6 text-xs md:col-span-4 ${
              isRightRail ? 'md:order-2 md:border-s' : 'md:order-1 md:border-e'
            }`}
            style={{
              backgroundColor: tpl.surface,
              borderColor: tpl.border,
            }}
          >
            {data.profileImageUrl && (
              <div className="flex justify-center">
                <img
                  src={data.profileImageUrl}
                  alt={data.fullName}
                  referrerPolicy="no-referrer"
                  className="h-24 w-24 rounded-lg border-2 object-cover shadow-xs"
                  style={{ borderColor: tpl.accent }}
                />
              </div>
            )}

            {showAts && (
              <div
                className="rounded-md px-3.5 py-2.5 text-white"
                style={{ backgroundColor: tpl.headerBg }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold tracking-wider text-slate-200">
                    {labels.ats}
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums">
                    {data.atsScore}/100
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p
                className="text-[11px] font-bold tracking-wider"
                style={{ color: tpl.headerBg }}
              >
                {labels.contact}
              </p>
              <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
              <div className="space-y-1 pt-1 text-slate-700 tabular-nums">
                {contactItems.map((item, idx) => (
                  <p key={idx} className="break-words leading-relaxed">
                    {item}
                  </p>
                ))}
                {data.linkedinUrl && (
                  <p className="break-all leading-relaxed">
                    <a
                      href={data.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                      style={{ color: tpl.accent }}
                    >
                      {data.linkedinUrl}
                    </a>
                  </p>
                )}
              </div>
            </div>

            {data.coreCompetencies.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold tracking-wider" style={{ color: tpl.headerBg }}>
                  {labels.coreCompetencies}
                </p>
                <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
                <ul className="space-y-1 pt-1 text-slate-700">
                  {data.coreCompetencies.map((item) => (
                    <li key={item} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.languages.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold tracking-wider" style={{ color: tpl.headerBg }}>
                  {labels.languages}
                </p>
                <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
                <p className="pt-1 leading-relaxed text-slate-700">{data.languages.join(' · ')}</p>
              </div>
            )}

            {data.technicalSkills.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold tracking-wider" style={{ color: tpl.headerBg }}>
                  {labels.technicalSkills}
                </p>
                <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
                <ul className="space-y-1 pt-1 text-slate-700">
                  {data.technicalSkills.map((skill) => (
                    <li key={skill} className="leading-relaxed">
                      • {skill}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.computerSkills.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold tracking-wider" style={{ color: tpl.headerBg }}>
                  {labels.computerSkills}
                </p>
                <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
                <ul className="space-y-1 pt-1 text-slate-700">
                  {data.computerSkills.map((skill) => (
                    <li key={skill} className="leading-relaxed">
                      • {skill}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.softSkills.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold tracking-wider" style={{ color: tpl.headerBg }}>
                  {labels.softSkills}
                </p>
                <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
                <ul className="space-y-1 pt-1 text-slate-700">
                  {data.softSkills.map((skill) => (
                    <li key={skill} className="leading-relaxed">
                      • {skill}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!hasCategorizedSkills && data.coreCompetencies.length === 0 && data.skills.length > 0 && (
              <div className="space-y-2">
                <p
                  className="text-[11px] font-bold tracking-wider"
                  style={{ color: tpl.headerBg }}
                >
                  {labels.skills}
                </p>
                <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
                <ul className="space-y-1 pt-1 text-slate-700">
                  {data.skills.map((skill) => (
                    <li key={skill} className="leading-relaxed">
                      • {skill}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(data.educationItems.length > 0 || data.certifications.length > 0) && (
              <div className="space-y-2">
                <p
                  className="text-[11px] font-bold tracking-wider"
                  style={{ color: tpl.headerBg }}
                >
                  {labels.educationAndCerts}
                </p>
                <div className="h-0.5 w-10" style={{ backgroundColor: tpl.accent }} />
                <div className="space-y-1.5 pt-1 text-slate-700">
                  {data.educationItems.map((edu, idx) => (
                    <p key={idx} className="leading-relaxed">
                      {edu}
                    </p>
                  ))}
                  {data.certifications.map((cert) => (
                    <p key={cert} className="leading-relaxed">
                      • {cert}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </aside>

          <main
            className={`space-y-6 p-7 md:col-span-8 ${
              isRightRail ? 'md:order-1' : 'md:order-2'
            }`}
          >
            <header
              className="space-y-1.5 pb-4"
              style={{ borderBottom: `2px solid ${tpl.accent}` }}
            >
              <p
                className="text-[11px] font-bold tracking-wider"
                style={{ color: tpl.accent }}
              >
                {lang === 'ar' ? tpl.nameAr : tpl.nameEn}
              </p>
              <h4
                className={`text-2xl font-bold tracking-tight ${headingFontClass}`}
                style={{ color: tpl.headerBg }}
              >
                {data.fullName}
              </h4>
              {data.jobTitle && (
                <p className="text-sm font-semibold" style={{ color: tpl.accent }}>
                  {data.jobTitle}
                </p>
              )}
              {data.headline && <p className="text-sm text-slate-600">{data.headline}</p>}
            </header>

            {data.summary && (
              <section className="space-y-2">
                {renderSectionHeading(labels.summary)}
                <p className="text-[13px] leading-relaxed text-slate-700">{data.summary}</p>
              </section>
            )}

            {data.experienceEntries.length > 0 ? (
              <section className="space-y-3">
                {renderSectionHeading(labels.experience)}
                <div className="space-y-4">
                  {data.experienceEntries.map((entry, idx) => (
                    <div key={`${entry.jobTitle}-${entry.company}-${idx}`} className="space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-[13px] font-bold text-slate-900">
                          {[entry.jobTitle, entry.company].filter(Boolean).join(' · ')}
                        </p>
                        {(entry.startDate || entry.endDate) && (
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {[entry.startDate, entry.endDate].filter(Boolean).join(' – ')}
                          </span>
                        )}
                      </div>
                      {entry.responsibilities && (
                        <div className="text-[12.5px] leading-relaxed text-slate-700">
                          <span className="font-semibold text-slate-900">{labels.responsibilities}: </span>
                          <span className="whitespace-pre-line">{entry.responsibilities}</span>
                        </div>
                      )}
                      {entry.achievements && (
                        <div className="text-[12.5px] leading-relaxed text-slate-700">
                          <span className="font-semibold" style={{ color: tpl.accent }}>
                            {labels.achievements}:{' '}
                          </span>
                          <span className="whitespace-pre-line">{entry.achievements}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              data.experienceBlocks.length > 0 && (
                <section className="space-y-3">
                  {renderSectionHeading(labels.experience)}
                  <div className="space-y-4">
                    {data.experienceBlocks.map((block, idx) => (
                      <div key={`${block.header}-${idx}`} className="space-y-1">
                        <p className="text-[13px] font-bold text-slate-900">{block.header}</p>
                        {block.details.map((detail, dIdx) => (
                          <p key={dIdx} className="text-[13px] leading-relaxed text-slate-700">
                            {detail}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                </section>
              )
            )}
          </main>
        </div>

        <footer
          className="flex flex-wrap items-center justify-between gap-2 border-t px-7 py-3 text-[11px] text-slate-500"
          style={{ borderColor: tpl.border }}
        >
          <span>{labels.footer}</span>
          <span className="font-mono tabular-nums">
            A4 · {lang === 'ar' ? tpl.nameAr : tpl.nameEn}
          </span>
        </footer>
      </article>
    );
  }

  return (
    <article
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={lang === 'en' ? 'A4 PDF Resume Preview' : 'معاينة صفحة A4'}
      className="mx-auto w-full max-w-[794px] overflow-hidden border border-slate-300 bg-white text-slate-900 shadow-lg"
    >
      {/* Header */}
      {tpl.headerDark ? (
        <header style={{ backgroundColor: tpl.headerBg }} className="text-white">
          <div className="h-1.5 w-full" style={{ backgroundColor: tpl.accent }} />
          <div
            className={`flex flex-wrap items-start justify-between gap-4 px-8 ${
              isDense ? 'py-5' : 'py-6'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-start gap-4">
              {data.profileImageUrl && (
                <img
                  src={data.profileImageUrl}
                  alt={data.fullName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 shrink-0 rounded-lg border-2 object-cover"
                  style={{ borderColor: tpl.accent }}
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p
                  className="text-[11px] font-semibold tracking-wider"
                  style={{ color: tpl.layout === 'banner' ? '#fb923c' : '#cbd5e1' }}
                >
                  {tpl.layout === 'banner'
                    ? labels.kicker
                    : `${lang === 'ar' ? tpl.nameAr : tpl.nameEn} · ${data.specializationLabel}`}
                </p>
                <h4 className={`text-2xl font-bold tracking-tight text-white ${headingFontClass}`}>
                  {data.fullName}
                </h4>
                {data.jobTitle && (
                  <p className="text-sm font-semibold text-amber-300">{data.jobTitle}</p>
                )}
                {data.headline && <p className="text-sm text-slate-200">{data.headline}</p>}
              </div>
            </div>

            {showAts && (
              <div
                className="shrink-0 rounded-md px-3.5 py-2 text-center"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.45)',
                  border: `1px solid ${tpl.accent}`,
                }}
              >
                <p className="text-[10px] font-semibold tracking-wider text-slate-200">
                  {labels.ats}
                </p>
                <p className="font-mono text-lg font-bold tabular-nums text-white">
                  {data.atsScore}/100
                </p>
              </div>
            )}
          </div>
        </header>
      ) : (
        <header
          className="px-8 pt-7 pb-4"
          style={{
            backgroundColor: tpl.headerBg,
          }}
        >
          <div
            className={`mb-3 h-1 ${tpl.layout === 'editorial_serif' ? 'w-full' : 'w-14'}`}
            style={{ backgroundColor: tpl.accent }}
          />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              {data.profileImageUrl && (
                <img
                  src={data.profileImageUrl}
                  alt={data.fullName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 shrink-0 rounded-lg border-2 object-cover"
                  style={{ borderColor: tpl.accent }}
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <h4 className={`text-2xl font-bold tracking-tight text-slate-900 ${headingFontClass}`}>
                  {data.fullName}
                </h4>
                {data.jobTitle && (
                  <p className="text-sm font-semibold" style={{ color: tpl.accent }}>
                    {data.jobTitle}
                  </p>
                )}
                {data.headline && (
                  <p
                    className={`text-sm text-slate-600 ${
                      tpl.layout === 'editorial_serif' ? 'italic' : ''
                    }`}
                  >
                    {data.headline}
                  </p>
                )}
              </div>
            </div>
            {showAts && (
              <p
                className="shrink-0 font-mono text-xs font-semibold tabular-nums"
                style={{ color: tpl.accent }}
              >
                {labels.ats}: {data.atsScore}/100
              </p>
            )}
          </div>
        </header>
      )}

      {/* Contact Bar */}
      <div
        className={
          isMinimal
            ? 'mx-8 border-b pb-3 text-xs text-slate-600'
            : 'border-b px-8 py-3 text-xs text-slate-700'
        }
        style={{
          backgroundColor: isMinimal ? undefined : tpl.surface,
          borderColor: tpl.border,
        }}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 leading-relaxed tabular-nums">
          <span>{contactItems.join('  ·  ')}</span>
          {data.linkedinUrl && (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={data.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
                style={{ color: tpl.accent }}
              >
                {data.linkedinUrl}
              </a>
            </>
          )}
        </div>
      </div>

      {/* Resume Body Sections */}
      <div className={`px-8 ${isDense ? 'space-y-4 py-5' : 'space-y-6 py-7'}`}>
        {data.summary && (
          <section className="space-y-2">
            {renderSectionHeading(labels.summary)}
            <p className="text-[13px] leading-relaxed text-slate-700">{data.summary}</p>
          </section>
        )}

        {data.coreCompetencies.length > 0 && (
          <section className="space-y-2.5">
            {renderSectionHeading(labels.coreCompetencies)}
            <div className="flex flex-wrap gap-1.5">
              {data.coreCompetencies.map((item) => (
                <span
                  key={item}
                  className="rounded-md border px-2.5 py-1 text-xs font-medium text-slate-800"
                  style={{ backgroundColor: tpl.surface, borderColor: tpl.border }}
                >
                  {item}
                </span>
              ))}
            </div>
          </section>
        )}

        {data.experienceEntries.length > 0 ? (
          <section className="space-y-3">
            {renderSectionHeading(labels.experience)}
            <div className="space-y-4">
              {data.experienceEntries.map((entry, idx) => (
                <div key={`${entry.jobTitle}-${entry.company}-${idx}`} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[13px] font-bold text-slate-900">
                      {[entry.jobTitle, entry.company].filter(Boolean).join(' · ')}
                    </p>
                    {(entry.startDate || entry.endDate) && (
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {[entry.startDate, entry.endDate].filter(Boolean).join(' – ')}
                      </span>
                    )}
                  </div>
                  {entry.responsibilities && (
                    <div className="text-[13px] leading-relaxed text-slate-700">
                      <span className="font-semibold text-slate-900">{labels.responsibilities}: </span>
                      <span className="whitespace-pre-line">{entry.responsibilities}</span>
                    </div>
                  )}
                  {entry.achievements && (
                    <div className="text-[13px] leading-relaxed text-slate-700">
                      <span className="font-semibold" style={{ color: tpl.accent }}>
                        {labels.achievements}:{' '}
                      </span>
                      <span className="whitespace-pre-line">{entry.achievements}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ) : (
          data.experienceBlocks.length > 0 && (
            <section className="space-y-3">
              {renderSectionHeading(labels.experience)}
              <div className="space-y-3.5">
                {data.experienceBlocks.map((block, idx) => (
                  <div key={`${block.header}-${idx}`} className="space-y-1">
                    <p className="text-[13px] font-bold text-slate-900">{block.header}</p>
                    {block.details.map((detail, dIdx) => (
                      <p key={dIdx} className="text-[13px] leading-relaxed text-slate-700">
                        {detail}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )
        )}

        {(data.educationItems.length > 0 || data.certifications.length > 0) && (
          <section className="space-y-2">
            {renderSectionHeading(labels.educationAndCerts)}
            <div className="space-y-1 text-[13px] text-slate-700">
              {data.educationItems.map((item, idx) => (
                <p key={idx}>{item}</p>
              ))}
            </div>
            {data.certifications.length > 0 && (
              <ul className="space-y-1 text-[13px] text-slate-700">
                {data.certifications.map((cert) => (
                  <li key={cert} className="flex items-baseline gap-2">
                    {!isMinimal ? (
                      <span
                        className="inline-block h-1.5 w-1.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: tpl.accent }}
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="shrink-0 text-slate-500" aria-hidden="true">
                        •
                      </span>
                    )}
                    <span>{cert}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {data.languages.length > 0 && (
          <section className="space-y-2">
            {renderSectionHeading(labels.languages)}
            <p className="text-[13px] leading-relaxed text-slate-700">
              {data.languages.join('  ·  ')}
            </p>
          </section>
        )}

        {(data.technicalSkills.length > 0 ||
          data.computerSkills.length > 0 ||
          data.softSkills.length > 0) && (
          <div className="grid gap-4 sm:grid-cols-3">
            {data.technicalSkills.length > 0 && (
              <section className="space-y-2">
                {renderSectionHeading(labels.technicalSkills)}
                <p className="text-[12.5px] leading-relaxed text-slate-700">
                  {data.technicalSkills.join(' · ')}
                </p>
              </section>
            )}
            {data.computerSkills.length > 0 && (
              <section className="space-y-2">
                {renderSectionHeading(labels.computerSkills)}
                <p className="text-[12.5px] leading-relaxed text-slate-700">
                  {data.computerSkills.join(' · ')}
                </p>
              </section>
            )}
            {data.softSkills.length > 0 && (
              <section className="space-y-2">
                {renderSectionHeading(labels.softSkills)}
                <p className="text-[12.5px] leading-relaxed text-slate-700">
                  {data.softSkills.join(' · ')}
                </p>
              </section>
            )}
          </div>
        )}

        {!hasCategorizedSkills && data.coreCompetencies.length === 0 && data.skills.length > 0 && (
          <section className="space-y-2.5">
            {renderSectionHeading(labels.skills)}
            {tpl.layout === 'banner' || tpl.layout === 'split_header' || tpl.layout === 'dense_grid' ? (
              <div className="flex flex-wrap gap-1.5">
                {data.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border px-2.5 py-1 text-xs font-medium text-slate-800"
                    style={{ backgroundColor: tpl.surface, borderColor: tpl.border }}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[13px] leading-relaxed text-slate-700">
                {data.skills.join('  ·  ')}
              </p>
            )}
          </section>
        )}
      </div>

      {/* Footer */}
      <footer
        className="flex flex-wrap items-center justify-between gap-2 border-t px-8 py-3 text-[11px] text-slate-500"
        style={{ borderColor: tpl.border }}
      >
        <span>{labels.footer}</span>
        <span className="font-mono tabular-nums">
          A4 · {lang === 'ar' ? tpl.nameAr : tpl.nameEn}
        </span>
      </footer>
    </article>
  );
}

export function ResumePdfPreviewDialog({
  open,
  onClose,
  lang,
  resume,
  parsedJson,
  initialTemplate,
  onSelectTemplate,
  onFinalize,
  finalizing = false,
  finalizeLabel,
  onPushToast,
}: ResumePdfPreviewDialogProps) {
  const [template, setTemplate] = useState<ResumePdfTemplate>(
    resolveResumeTemplateId(initialTemplate || resume?.templateId)
  );
  const [viewMode, setViewMode] = useState<PreviewViewMode>('template');
  const [includeAtsBadge, setIncludeAtsBadge] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (open) {
      setTemplate(resolveResumeTemplateId(initialTemplate || resume?.templateId));
      setViewMode('template');
    }
  }, [open, initialTemplate, resume?.templateId]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const data = useMemo(
    () => (resume ? normalizeResumeForPdf(resume, lang) : null),
    [resume, lang]
  );

  const activeTemplateDef = useMemo(() => getResumeTemplate(template), [template]);

  const jsonPreviewPayload = useMemo(() => {
    if (parsedJson) return parsedJson;
    if (!data) return null;
    return {
      templateId: template,
      fullName: data.fullName,
      jobTitle: data.jobTitle,
      headline: data.headline,
      profileImageUrl: data.profileImageUrl ? '[Attached Profile Image]' : '',
      city: data.city,
      phone: data.phone,
      phone2: data.phone2,
      email: data.email,
      linkedinUrl: data.linkedinUrl,
      specialization: data.specialization,
      yearsExperience: data.yearsExperience,
      summary: data.summary,
      coreCompetencies: data.coreCompetencies,
      experienceEntries: data.experienceEntries,
      experience: data.experienceBlocks,
      education: data.educationItems,
      certifications: data.certifications,
      languages: data.languages,
      computerSkills: data.computerSkills,
      softSkills: data.softSkills,
      technicalSkills: data.technicalSkills,
      skills: data.skills,
      atsScore: data.atsScore,
    };
  }, [parsedJson, data, template]);

  if (!open || !resume || !data) return null;

  const filename = buildResumePdfFilename(data.fullName);
  const showAts = includeAtsBadge && data.atsScore > 0;

  const contactItems = [
    data.city,
    data.phone ? (lang === 'ar' ? `جوال 1: ${data.phone}` : `Mob 1: ${data.phone}`) : '',
    data.phone2 ? (lang === 'ar' ? `جوال 2: ${data.phone2}` : `Mob 2: ${data.phone2}`) : '',
    data.email,
    lang === 'en'
      ? `${data.yearsExperience} ${data.yearsExperience === 1 ? 'yr' : 'yrs'} experience`
      : `${data.yearsExperience} سنوات خبرة`,
    data.specializationLabel,
  ].filter(Boolean);

  const handleChooseTemplate = (nextTemplate: ResumePdfTemplate) => {
    setTemplate(nextTemplate);
    onSelectTemplate?.(nextTemplate);
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const result = generateBrandedResumePdf(
        { ...resume, templateId: template },
        {
          template,
          includeAtsBadge,
          lang,
        }
      );
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'PDF Resume Downloaded' : 'تم تنزيل السيرة الذاتية بصيغة PDF',
        message: `${result.filename} · ${lang === 'ar' ? activeTemplateDef.nameAr : activeTemplateDef.nameEn} · ${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'PDF Export Failed' : 'فشل تصدير ملف PDF',
        message: err instanceof Error ? err.message : 'Unable to generate PDF.',
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bh-pdf-preview-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <h3
              id="bh-pdf-preview-title"
              className="flex items-center gap-2 font-display text-base font-semibold text-foreground"
            >
              <FileCheck2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">
                {lang === 'en'
                  ? 'Resume PDF Template Preview'
                  : 'معاينة قوالب السيرة الذاتية PDF'}
              </span>
            </h3>
            <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
              <span className="font-mono">{filename}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {lang === 'ar' ? activeTemplateDef.nameAr : activeTemplateDef.nameEn}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1">
              <button
                type="button"
                onClick={() => setViewMode('template')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'template'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'PDF Template' : 'معاينة القالب'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('json')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'json'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Parsed JSON' : 'بيانات JSON'}</span>
              </button>
            </div>

            {data.atsScore > 0 && (
              <Checkbox
                id="pdf-ats-badge"
                checked={includeAtsBadge}
                onChange={setIncludeAtsBadge}
                label={lang === 'en' ? 'Show ATS Score' : 'إظهار ATS'}
              />
            )}

            <Button
              size="sm"
              variant={onFinalize ? 'outline' : 'default'}
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {downloading
                  ? lang === 'en'
                    ? 'Generating...'
                    : 'جاري الإنشاء...'
                  : lang === 'en'
                    ? 'Download PDF'
                    : 'تنزيل PDF'}
              </span>
            </Button>

            {onFinalize && (
              <Button
                size="sm"
                disabled={finalizing}
                onClick={() => void onFinalize(template)}
              >
                {finalizing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {finalizing
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جاري الحفظ...'
                    : finalizeLabel ||
                      (lang === 'en' ? 'Finalize & Save CV' : 'اعتماد وحفظ السيرة')}
                </span>
              </Button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'en' ? 'Close preview' : 'إغلاق المعاينة'}
              className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body: Left 10-Template Picker + Right A4 PDF / JSON Viewport */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          <aside className="max-h-56 overflow-y-auto border-b border-border bg-secondary/25 p-3 lg:col-span-4 lg:max-h-none lg:border-b-0 lg:border-e">
            <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
              <p className="text-xs font-semibold text-foreground">
                {lang === 'en' ? 'Choose Resume Template (10)' : 'اختر قالب السيرة الذاتية (10)'}
              </p>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {activeTemplateDef.order}/10
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {RESUME_TEMPLATES.map((tpl) => {
                const selected = tpl.id === template;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleChooseTemplate(tpl.id)}
                    aria-pressed={selected}
                    className={`flex items-start gap-3 rounded-lg border p-2.5 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      selected
                        ? 'border-primary bg-card shadow-xs'
                        : 'border-border bg-card/70 hover:bg-card'
                    }`}
                  >
                    <TemplateMiniThumbnail tpl={tpl} selected={selected} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="truncate text-xs font-semibold text-foreground">
                          <span className="font-mono text-muted-foreground tabular-nums">
                            {String(tpl.order).padStart(2, '0')}.
                          </span>{' '}
                          {lang === 'ar' ? tpl.nameAr : tpl.nameEn}
                        </p>
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                        {lang === 'ar' ? tpl.categoryAr : tpl.categoryEn}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                        {lang === 'ar' ? tpl.descriptionAr : tpl.descriptionEn}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Scrollable A4 Paper or Parsed JSON Viewport */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-200/80 p-4 dark:bg-slate-950/90 sm:p-7 lg:col-span-8">
            {viewMode === 'json' ? (
              <div className="mx-auto max-w-[794px] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-xs">
                  <span className="font-medium text-foreground">
                    {lang === 'en'
                      ? 'Parsed Resume JSON Source'
                      : 'بيانات السيرة الذاتية المستخرجة بصيغة JSON'}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setViewMode('template')}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Back to PDF Preview' : 'العودة لمعاينة PDF'}</span>
                  </Button>
                </div>
                <pre className="overflow-auto rounded-lg border border-border bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  {JSON.stringify(jsonPreviewPayload, null, 2)}
                </pre>
              </div>
            ) : (
              <ResumeA4Paper
                data={data}
                tpl={activeTemplateDef}
                lang={lang}
                showAts={showAts}
                contactItems={contactItems}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
