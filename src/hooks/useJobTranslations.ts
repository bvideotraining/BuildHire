import { useEffect, useMemo, useState } from 'react';
import type { Lang } from '../data/productPlan';
import {
  computeJobContentFingerprint,
  getCachedJobTranslation,
  jobNeedsRemoteTranslation,
  translateJobsBatch,
  type JobLocalizationSource,
  type PartialJobTranslation,
} from '../lib/jobLocalization';

export function useJobTranslations(
  jobs: ReadonlyArray<JobLocalizationSource | null | undefined>,
  lang: Lang
): {
  translationsByJobId: Record<string, PartialJobTranslation>;
  translating: boolean;
} {
  const validJobs = useMemo(
    () => jobs.filter((job): job is JobLocalizationSource => Boolean(job && job.id)),
    [jobs]
  );

  const jobsSignature = useMemo(
    () =>
      validJobs
        .map((job) => `${job.id}:${computeJobContentFingerprint(job, lang)}`)
        .join('|'),
    [validJobs, lang]
  );

  const [translationsByJobId, setTranslationsByJobId] = useState<
    Record<string, PartialJobTranslation>
  >({});
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    const initialFromCache: Record<string, PartialJobTranslation> = {};
    const pendingJobs: JobLocalizationSource[] = [];

    for (const job of validJobs) {
      const cached = getCachedJobTranslation(job, lang);
      if (cached) {
        initialFromCache[job.id] = cached;
      }
      if (jobNeedsRemoteTranslation(job, lang, cached)) {
        pendingJobs.push(job);
      }
    }

    setTranslationsByJobId(initialFromCache);

    if (pendingJobs.length === 0) {
      setTranslating(false);
      return;
    }

    let cancelled = false;
    setTranslating(true);

    void translateJobsBatch(pendingJobs, lang)
      .then((fetched) => {
        if (cancelled) return;
        if (Object.keys(fetched).length > 0) {
          setTranslationsByJobId((prev) => ({
            ...initialFromCache,
            ...prev,
            ...fetched,
          }));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTranslating(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, jobsSignature]);

  return { translationsByJobId, translating };
}
