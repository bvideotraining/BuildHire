import { useMemo } from 'react';
import { AlertTriangle, Building2, ExternalLink, MapPin } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import type { JobDoc } from '../../lib/jobsFirestore';
import { resolveLocalizedJob } from '../../lib/jobLocalization';
import { useJobTranslations } from '../../hooks/useJobTranslations';
import { formatPackageDisclosureLabel } from '../../lib/jobShareMedia';
import { dispatchOpenSharedJob } from '../../lib/socialShare';
import { Button } from '../ui/button';
import { StatusMarker } from '../ui/card';
import { Dialog, type ToastItem } from '../ui/feedback-data';
import { SocialShareStudio } from './SocialShareStudio';

interface ShareJobDialogProps {
  lang: Lang;
  job: JobDoc | null;
  onClose: () => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onShareLogged?: () => void;
  onJobUpdated?: (job: JobDoc) => void;
}

export function ShareJobDialog({
  lang,
  job,
  onClose,
  onPushToast,
  onShareLogged,
  onJobUpdated,
}: ShareJobDialogProps) {
  const { dropdowns } = useSiteConfig();
  const jobList = useMemo(() => (job ? [job] : []), [job]);
  const { translationsByJobId } = useJobTranslations(jobList, lang);
  const localized = useMemo(() => {
    if (!job) return null;
    return resolveLocalizedJob(job, lang, translationsByJobId[job.id], dropdowns.cities);
  }, [job, lang, translationsByJobId, dropdowns.cities]);

  return (
    <Dialog
      open={Boolean(job)}
      onClose={onClose}
      size="lg"
      title={
        job
          ? lang === 'en'
            ? `Share Job Post: ${localized?.title || job.title}`
            : `مشاركة الوظيفة: ${localized?.title || job.title}`
          : lang === 'en'
            ? 'Share Job Post'
            : 'مشاركة الوظيفة'
      }
      description={
        lang === 'en'
          ? 'Share this specific job posting across social networks with UTM tracking and a QR code or custom graphic.'
          : 'شارك هذا الإعلان الوظيفي عبر شبكات التواصل مع تتبع UTM وبطاقة رمز QR أو صورة مخصصة.'
      }
    >
      {job && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/35 px-3.5 py-2.5 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">{localized?.title || job.title}</span>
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
                  {localized?.companyName || job.companyName}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {localized?.location || `${job.siteLocation}, ${job.country}`}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={
                  job.includeMonthlyPackage === false
                    ? 'text-xs font-medium text-muted-foreground'
                    : 'font-mono text-xs font-semibold tabular-nums text-foreground'
                }
              >
                {formatPackageDisclosureLabel(job, lang, 'full')}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  dispatchOpenSharedJob(job.slug || job.id, job.id);
                  onClose();
                }}
              >
                <ExternalLink className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{lang === 'en' ? 'Open Shared Page' : 'فتح صفحة المشاركة'}</span>
              </Button>
            </div>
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
            onJobUpdated={onJobUpdated}
          />
        </div>
      )}
    </Dialog>
  );
}
