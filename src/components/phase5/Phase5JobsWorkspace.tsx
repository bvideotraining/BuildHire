import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { testConnection } from '../../lib/firebase';
import {
  fetchMyApplications,
  fetchPublishedJobs,
  fetchSavedJobs,
  removeSavedJobBookmark,
  saveJobBookmark,
  type JobApplicationDoc,
  type JobDoc,
} from '../../lib/jobsFirestore';
import { deriveSalaryCeiling } from '../../lib/salaryFilter';
import type { ToastItem } from '../ui/feedback-data';
import { CategorySalaryTrendsChart } from './CategorySalaryTrendsChart';
import { EmployerJobManager } from './EmployerJobManager';
import { JobDetailAndApply } from './JobDetailAndApply';
import { JobFeed } from './JobFeed';
import { SalaryFilterSidebar } from './SalaryFilterSidebar';

interface Phase5JobsWorkspaceProps {
  lang: Lang;
  initialSelectedJobId?: string | null;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
  onOpenCareerHub?: () => void;
}

export function Phase5JobsWorkspace({
  lang,
  initialSelectedJobId = null,
  onPushToast,
  onJumpToAuth,
  onOpenCareerHub,
}: Phase5JobsWorkspaceProps) {
  const { user, userDoc } = useAuth();
  const [jobs, setJobs] = useState<JobDoc[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobDoc | null>(null);
  const [myApplications, setMyApplications] = useState<JobApplicationDoc[]>([]);
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());
  const [salaryBounds, setSalaryBounds] = useState<{ min: number; max: number | null }>({
    min: 0,
    max: null,
  });

  const loadJobs = useCallback(async () => {
    setLoadingJobs(true);
    setJobsError(null);
    try {
      const online = await testConnection();
      if (!online) {
        setJobsError(
          lang === 'en'
            ? 'Firestore is currently unreachable. Displaying local catalog until connection restores.'
            : 'تعذر الاتصال بقاعدة البيانات حالياً.'
        );
      }
      const list = await fetchPublishedJobs();
      setJobs(list);

      const urlJobSlug =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('job')
          : null;

      setSelectedJob((prev) => {
        if (urlJobSlug) {
          const deepLinked = list.find((j) => j.slug === urlJobSlug);
          if (deepLinked) return deepLinked;
        }
        if (initialSelectedJobId) {
          const preselected = list.find((j) => j.id === initialSelectedJobId);
          if (preselected) return preselected;
        }
        if (prev) {
          const updated = list.find((j) => j.id === prev.id);
          if (updated) return updated;
        }
        return list[0] ?? null;
      });
    } catch (err) {
      setJobsError(err instanceof Error ? err.message : 'Unable to load job postings.');
    } finally {
      setLoadingJobs(false);
    }
  }, [initialSelectedJobId, lang]);

  const loadApplications = useCallback(async () => {
    if (!user || !user.emailVerified || !userDoc) {
      setMyApplications([]);
      setSavedJobIds(new Set());
      return;
    }
    try {
      const [apps, saved] = await Promise.all([
        fetchMyApplications(user.uid),
        fetchSavedJobs(user.uid),
      ]);
      setMyApplications(apps);
      setSavedJobIds(new Set(saved.map((s) => s.jobId)));
    } catch {
      // Non-blocking
    }
  }, [user, userDoc]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const appliedJobIds = useMemo(
    () => new Set(myApplications.map((a) => a.jobId)),
    [myApplications]
  );

  const salaryCeiling = useMemo(() => deriveSalaryCeiling(jobs), [jobs]);

  const handleResetSalary = useCallback(() => {
    setSalaryBounds({ min: 0, max: null });
  }, []);

  const handleToggleSaveJob = useCallback(
    async (job: JobDoc) => {
      if (!user || !user.emailVerified || !userDoc) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Sign in required' : 'يلزم تسجيل الدخول',
          message:
            lang === 'en'
              ? 'Verify your account in Auth & Onboarding to save jobs in Career Hub.'
              : 'قم بتأكيد حسابك لحفظ الوظائف في مركزك الوظيفي.',
        });
        return;
      }
      const alreadySaved = savedJobIds.has(job.id);
      try {
        if (alreadySaved) {
          await removeSavedJobBookmark(user.uid, job.id);
          setSavedJobIds((prev) => {
            const next = new Set(prev);
            next.delete(job.id);
            return next;
          });
          onPushToast({
            tone: 'info',
            title: lang === 'en' ? 'Removed from Saved Jobs' : 'تمت الإزالة من المحفوظات',
            message: job.title,
          });
        } else {
          await saveJobBookmark(user.uid, job);
          setSavedJobIds((prev) => new Set([...prev, job.id]));
          onPushToast({
            tone: 'success',
            title: lang === 'en' ? 'Saved to Career Hub' : 'تم الحفظ في مركزي الوظيفي',
            message: job.title,
          });
        }
      } catch (err) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Bookmark failed' : 'تعذر حفظ الوظيفة',
          message: err instanceof Error ? err.message : 'Error',
        });
      }
    },
    [user, userDoc, savedJobIds, lang, onPushToast]
  );

  return (
    <div className="space-y-16">
      <section id="job-feed" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <aside
          aria-label={lang === 'en' ? 'Salary compensation filters' : 'فلاتر الراتب المتوقع'}
          className="lg:col-span-3 lg:sticky lg:top-20"
        >
          <SalaryFilterSidebar
            lang={lang}
            jobs={jobs}
            salaryMin={salaryBounds.min}
            salaryMax={salaryBounds.max}
            salaryCeiling={salaryCeiling}
            onChangeRange={(min, max) => setSalaryBounds({ min, max })}
            onReset={handleResetSalary}
          />
        </aside>

        <div className="grid grid-cols-1 items-start gap-6 lg:col-span-9 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <JobFeed
              lang={lang}
              jobs={jobs}
              loading={loadingJobs}
              error={jobsError}
              selectedJobId={selectedJob?.id ?? null}
              appliedJobIds={appliedJobIds}
              savedJobIds={savedJobIds}
              salaryMinFilter={salaryBounds.min}
              salaryMaxFilter={salaryBounds.max}
              salaryCeiling={salaryCeiling}
              onResetSalaryFilter={handleResetSalary}
              onSelectJob={(job) => setSelectedJob(job)}
              onToggleSaveJob={(job) => void handleToggleSaveJob(job)}
              onOpenCareerHub={onOpenCareerHub}
              onRefresh={() => void loadJobs()}
              onPushToast={onPushToast}
            />
          </div>

          <div id="job-detail" className="xl:col-span-5">
            <JobDetailAndApply
              lang={lang}
              job={selectedJob}
              alreadyApplied={selectedJob ? appliedJobIds.has(selectedJob.id) : false}
              isSaved={selectedJob ? savedJobIds.has(selectedJob.id) : false}
              myApplications={myApplications}
              onApplicationSubmitted={(created) =>
                setMyApplications((prev) => [created, ...prev])
              }
              onToggleSave={(job) => void handleToggleSaveJob(job)}
              onOpenCareerHub={onOpenCareerHub}
              onPushToast={onPushToast}
            />
          </div>
        </div>
      </section>

      <CategorySalaryTrendsChart lang={lang} jobs={jobs} loading={loadingJobs} />

      <EmployerJobManager
        lang={lang}
        onJobsChanged={() => void loadJobs()}
        onPushToast={onPushToast}
        onScrollToAuth={onJumpToAuth}
      />
    </div>
  );
}
