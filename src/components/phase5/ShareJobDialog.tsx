import { AlertTriangle, Building2, MapPin } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { JobDoc } from '../../lib/jobsFirestore';
import { StatusMarker } from '../ui/card';
import { Dialog, type ToastItem } from '../ui/feedback-data';
import { SocialShareStudio } from './SocialShareStudio';

interface ShareJobDialogProps {
  lang: Lang;
  job: JobDoc | null;
  onClose: () => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onShareLogged?: () => void;
}

export function ShareJobDialog({
  lang,
  job,
  onClose,
  onPushToast,
  onShareLogged,
}: ShareJobDialogProps) {
  return (
    <Dialog
      open={Boolean(job)}
      onClose={onClose}
      size="lg"
      title={
        job
          ? lang === 'en'
            ? `Share Job Post: ${job.title}`
            : `مشاركة الوظيفة: ${job.title}`
          : lang === 'en'
            ? 'Share Job Post'
            : 'مشاركة الوظيفة'
      }
      description={
        lang === 'en'
          ? 'Share this specific job posting across social networks with UTM tracking and a scannable QR card.'
          : 'شارك هذا الإعلان الوظيفي عبر شبكات التواصل مع تتبع UTM وبطاقة رمز QR قابلة للمسح.'
      }
    >
      {job && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">{job.title}</span>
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
              </div>
              <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                  {job.companyName}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {job.siteLocation}, {job.country}
                </span>
              </div>
            </div>
            <p className="font-mono text-xs font-semibold tabular-nums text-foreground">
              {job.salaryMin.toLocaleString()}–{job.salaryMax.toLocaleString()} {job.salaryCurrency}/mo
            </p>
          </div>

          {job.status !== 'PUBLISHED' && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? `This posting is currently ${job.status}. Publish it before sharing externally so applicants can view and apply immediately.`
                  : `حالة هذه الوظيفة حالياً ${job.status}. يُرجى نشرها قبل المشاركة الخارجية ليتمكن المتقدمون من فتحها والتقديم.`}
              </span>
            </div>
          )}

          <SocialShareStudio
            lang={lang}
            job={job}
            embedded
            onPushToast={onPushToast}
            onShareLogged={onShareLogged}
          />
        </div>
      )}
    </Dialog>
  );
}
