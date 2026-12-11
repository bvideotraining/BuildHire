import { useEffect, useState } from 'react';
import { FileEdit, UploadCloud } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { Lang } from '../../data/productPlan';
import type { ResumeVersionDoc, ResumeVersionInput } from '../../lib/resumesApi';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import type { ToastItem } from '../ui/feedback-data';
import { CvScreeningPanel } from './CvScreeningPanel';
import { LiveExcelExtractorPanel } from './LiveExcelExtractorPanel';
import { ResumeBuilderAts } from './ResumeBuilderAts';
import { ResumeUploadZone } from './ResumeUploadZone';

interface Phase6ResumesWorkspaceProps {
  lang: Lang;
  initialStudioTab?: 'upload' | 'manual';
  studioTabSyncNonce?: number;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

type StudioTab = 'upload' | 'manual';

export function Phase6ResumesWorkspace({
  lang,
  initialStudioTab,
  studioTabSyncNonce,
  onPushToast,
  onJumpToAuth,
}: Phase6ResumesWorkspaceProps) {
  const { effectiveRole, isAdmin } = useAuth();
  const [studioTab, setStudioTab] = useState<StudioTab>(initialStudioTab ?? 'manual');
  const [selectedResume, setSelectedResume] = useState<
    ResumeVersionInput | ResumeVersionDoc | null
  >(null);

  useEffect(() => {
    if (initialStudioTab) {
      setStudioTab(initialStudioTab);
    }
  }, [initialStudioTab, studioTabSyncNonce]);

  const isEmployerOnly = effectiveRole === 'EMPLOYER' && !isAdmin;
  const isJobSeekerBlockedFromExcel =
    (effectiveRole === 'JOB_SEEKER' || effectiveRole === 'BLOGGER') && !isAdmin;

  const handleSelectForBuilder = (resume: ResumeVersionInput | ResumeVersionDoc) => {
    setSelectedResume(resume);
    setStudioTab('manual');
    window.setTimeout(() => {
      const builderEl = document.getElementById('ats-builder');
      if (builderEl) {
        builderEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const employerSection = (
    <section className="space-y-6">
      <div className="space-y-1">
        <p className="text-xs font-semibold text-primary">
          {lang === 'en'
            ? isJobSeekerBlockedFromExcel
              ? 'Employer Screening Console · AI Fit Scoring'
              : 'Employer & Admin Console · AI Fit Scoring & Live Excel Extractor'
            : isJobSeekerBlockedFromExcel
              ? 'منصة أصحاب العمل · فرز السير الذاتية بالذكاء الاصطناعي'
              : 'منصة أصحاب العمل والإدارة · فرز المرشحين واستخراج Excel بالذكاء الاصطناعي'}
        </p>
        <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
          {lang === 'en'
            ? isJobSeekerBlockedFromExcel
              ? 'Automated Candidate-to-Job CV Screening'
              : 'Candidate CV Screening & Live Excel (AI) Extraction'
            : isJobSeekerBlockedFromExcel
              ? 'الفرز الذكي للمرشحين ومطابقة الشهادات'
              : 'الفرز الذكي للمرشحين واستخراج السير إلى جدول Excel المباشر'}
        </h2>
      </div>

      {!isJobSeekerBlockedFromExcel && (
        <LiveExcelExtractorPanel
          lang={lang}
          onPushToast={onPushToast}
          onJumpToAuth={onJumpToAuth}
        />
      )}

      <CvScreeningPanel
        lang={lang}
        onPushToast={onPushToast}
        onJumpToAuth={onJumpToAuth}
      />
    </section>
  );

  const seekerSection = (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-primary">
            {lang === 'en'
              ? 'Job Seeker Studio · Manual Resume Builder, CV Parsing & ATS Readiness'
              : 'استوديو الباحثين عن عمل · منشئ السيرة اليدوي وتحليل الملفات وفحص ATS'}
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
            {lang === 'en'
              ? 'Build Your Resume Manually, Upload CV, or Import from LinkedIn'
              : 'أنشئ سيرتك الذاتية يدوياً، أو ارفع ملفك، أو استورد من لينكدإن'}
          </h2>
        </div>

        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Resume Studio Mode' : 'وضع استوديو السيرة الذاتية'}
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-secondary p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'manual'}
            onClick={() => setStudioTab('manual')}
            className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              studioTab === 'manual'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {lang === 'en'
                ? 'Build Manually & Detailed Profile'
                : 'إنشاء يدوي وملف شخصي تفصيلي'}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'upload'}
            onClick={() => setStudioTab('upload')}
            className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              studioTab === 'upload'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {lang === 'en'
                ? 'Upload CV / LinkedIn & Saved Files'
                : 'رفع السيرة / لينكدإن والملفات المحفوظة'}
            </span>
          </button>
        </div>
      </div>

      <ProtectedRoute
        lang={lang}
        allowedRoles={['JOB_SEEKER', 'ADMIN']}
        onRequestAuth={onJumpToAuth}
      >
        <div className="space-y-10">
          {studioTab === 'upload' ? (
            <ResumeUploadZone
              lang={lang}
              onPushToast={onPushToast}
              onSelectForBuilder={handleSelectForBuilder}
            />
          ) : (
            <ResumeBuilderAts
              lang={lang}
              selectedResume={selectedResume}
              onPushToast={onPushToast}
              onSavedVersion={(saved) => setSelectedResume(saved)}
            />
          )}
        </div>
      </ProtectedRoute>
    </section>
  );

  return (
    <div className="space-y-14">
      {isEmployerOnly ? (
        <>
          {employerSection}
          {seekerSection}
        </>
      ) : (
        <>
          {seekerSection}
          {employerSection}
        </>
      )}
    </div>
  );
}
