import { useState } from 'react';
import type { Lang } from '../../data/productPlan';
import type { MessageThreadDoc } from '../../lib/phase7Firestore';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import type { ToastItem } from '../ui/feedback-data';
import { HiringPipelineBoard } from './HiringPipelineBoard';
import { InterviewMonitor } from './InterviewMonitor';
import { MessagingCenter } from './MessagingCenter';
import { TalentSearch } from './TalentSearch';

interface Phase7TalentWorkspaceProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

export function Phase7TalentWorkspace({
  lang,
  onPushToast,
  onJumpToAuth,
}: Phase7TalentWorkspaceProps) {
  const [activeThread, setActiveThread] = useState<MessageThreadDoc | null>(null);

  const handleOpenThread = (thread: MessageThreadDoc) => {
    setActiveThread(thread);
    const el = document.getElementById('messaging-center');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <ProtectedRoute
      lang={lang}
      allowedRoles={['EMPLOYER', 'ADMIN']}
      onRequestAuth={onJumpToAuth}
    >
      <div className="space-y-14">
        <section className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-primary">
              {lang === 'en'
                ? '01. Talent Directory & Job Invitations'
                : '01. دليل البحث عن الكفاءات ودعوات التقديم'}
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {lang === 'en'
                ? 'Search Verified Construction & Site-Office Talent'
                : 'البحث في كفاءات قطاع الإنشاءات والإدارة الهندسية'}
            </h2>
          </div>

          <TalentSearch
            lang={lang}
            onPushToast={onPushToast}
            onJumpToAuth={onJumpToAuth}
            onOpenThread={handleOpenThread}
          />
        </section>

        <section className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-primary">
              {lang === 'en'
                ? '02. Direct Messaging & Job Invitations Inbox'
                : '02. المراسلات المباشرة وصندوق دعوات التوظيف'}
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {lang === 'en'
                ? 'Employer–Candidate Messaging & Invitation Responses'
                : 'المحادثات المباشرة والرد على دعوات التوظيف'}
            </h2>
          </div>

          <MessagingCenter
            lang={lang}
            activeThread={activeThread}
            onSelectThread={setActiveThread}
            onPushToast={onPushToast}
            onJumpToAuth={onJumpToAuth}
          />
        </section>

        <section className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-primary">
              {lang === 'en'
                ? '03. Applicant Tracking & Hiring Stages'
                : '03. تتبع المتقدمين ومراحل التوظيف'}
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {lang === 'en'
                ? 'Hiring Pipeline Board'
                : 'لوحة مراحل التوظيف'}
            </h2>
          </div>

          <HiringPipelineBoard
            lang={lang}
            onPushToast={onPushToast}
            onJumpToAuth={onJumpToAuth}
            onOpenThread={handleOpenThread}
          />
        </section>

        <section className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-primary">
              {lang === 'en'
                ? '04. Post-Screening Interview Monitor'
                : '04. متابعة المقابلات بعد الفرز'}
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {lang === 'en'
                ? 'Interview Monitor & Decision Log'
                : 'سجل متابعة المقابلات والقرارات'}
            </h2>
          </div>

          <InterviewMonitor
            lang={lang}
            onPushToast={onPushToast}
            onJumpToAuth={onJumpToAuth}
          />
        </section>
      </div>
    </ProtectedRoute>
  );
}
