import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  GraduationCap,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { getSeekerProfile, type SeekerProfileDoc } from '../../lib/firebase';
import {
  buildPublicProfileUrl,
  dispatchOpenPublicProfile,
  resolveEffectiveProfileSlug,
} from '../../lib/publicProfile';
import { fetchMyResumes, type ResumeVersionDoc } from '../../lib/resumesApi';
import {
  computeDashboardProfileCompletion,
  PROFILE_UPDATED_EVENT,
  type ProfileCompletionKey,
} from '../../lib/scoringEngine';
import { Button } from '../ui/button';

export type ProfileTargetPhase = 'phase4' | 'phase6';

interface ProfileCompletionBarProps {
  lang: Lang;
  activePhase: string;
  onNavigate: (phase: ProfileTargetPhase, sectionId: string) => void;
}

export function ProfileCompletionBar({
  lang,
  activePhase,
  onNavigate,
}: ProfileCompletionBarProps) {
  const { user, userDoc } = useAuth();
  const [seekerProfile, setSeekerProfile] = useState<SeekerProfileDoc | null>(null);
  const [resumes, setResumes] = useState<ResumeVersionDoc[]>([]);
  const [loading, setLoading] = useState(false);

  const isVerifiedReady = Boolean(user && user.emailVerified && userDoc);

  const refreshProfileProgress = useCallback(async () => {
    if (!user || !user.emailVerified || !userDoc) {
      setSeekerProfile(null);
      setResumes([]);
      return;
    }

    setLoading(true);
    try {
      const [profileDoc, resumeList] = await Promise.all([
        getSeekerProfile(user.uid),
        fetchMyResumes(user.uid),
      ]);
      setSeekerProfile(profileDoc);
      setResumes(resumeList);
    } catch {
      // Errors are surfaced via handleFirestoreError / UI fallback; keep header resilient
    } finally {
      setLoading(false);
    }
  }, [user, userDoc]);

  useEffect(() => {
    void refreshProfileProgress();
  }, [refreshProfileProgress, activePhase]);

  useEffect(() => {
    const handleProfileUpdate = () => {
      void refreshProfileProgress();
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdate);
    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdate);
    };
  }, [refreshProfileProgress]);

  const breakdown = useMemo(
    () =>
      computeDashboardProfileCompletion({
        resumes,
        seekerSkillsText: seekerProfile?.skillsText ?? '',
      }),
    [resumes, seekerProfile]
  );

  if (!user) {
    return null;
  }

  if (!isVerifiedReady) {
    return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs">
        <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>
            {lang === 'en'
              ? 'Verify your email address to track Profile Completion (Resume, Skills, and Education).'
              : 'فعّل بريدك الإلكتروني لتتبع نسبة اكتمال الملف الشخصي (السيرة الذاتية، المهارات، والتعليم).'}
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onNavigate('phase4', 'auth-panel')}
        >
          <span>{lang === 'en' ? 'Verify Account' : 'تفعيل الحساب'}</span>
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
        </Button>
      </div>
    );
  }

  const items: Array<{
    key: ProfileCompletionKey;
    done: boolean;
    label: { en: string; ar: string };
    icon: typeof FileText;
    targetPhase: ProfileTargetPhase;
    targetSection: string;
  }> = [
    {
      key: 'resume',
      done: breakdown.hasResume,
      label: { en: 'Resume', ar: 'السيرة الذاتية' },
      icon: FileText,
      targetPhase: 'phase6',
      targetSection: 'resume-upload',
    },
    {
      key: 'skills',
      done: breakdown.hasSkills,
      label: { en: 'Skills', ar: 'المهارات' },
      icon: Wrench,
      targetPhase: breakdown.hasResume ? 'phase6' : 'phase4',
      targetSection: breakdown.hasResume ? 'ats-builder' : 'onboarding',
    },
    {
      key: 'education',
      done: breakdown.hasEducation,
      label: { en: 'Education', ar: 'التعليم' },
      icon: GraduationCap,
      targetPhase: 'phase6',
      targetSection: 'ats-builder',
    },
  ];

  const nextMissingItem = items.find((item) => !item.done) ?? items[0];
  const isComplete = breakdown.percent === 100;

  return (
    <section
      aria-label={lang === 'en' ? 'Profile completion progress' : 'تقدم اكتمال الملف الشخصي'}
      className="mt-4 rounded-xl border border-border bg-card/95 px-4 py-3.5 shadow-xs"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-md ${
                  isComplete
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-primary/15 text-primary'
                }`}
              >
                {isComplete ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
                {lang === 'en' ? 'Profile Completion' : 'اكتمال الملف الشخصي'}
              </span>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {isComplete
                  ? lang === 'en'
                    ? '— Your resume, skills, and education are ready for employers.'
                    : '— سيرتك الذاتية ومهاراتك وتعليمك جاهزة لأصحاب العمل.'
                  : lang === 'en'
                    ? '— Add your resume, skills, and education to boost job matches.'
                    : '— أضف سيرتك الذاتية ومهاراتك وتعليمك لزيادة فرص التوظيف.'}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {loading && resumes.length === 0 && !seekerProfile
                  ? '...'
                  : `${breakdown.percent}%`}
              </span>
              <span className="font-mono text-muted-foreground tabular-nums">
                ({breakdown.completedCount}/{breakdown.totalCount})
              </span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label={lang === 'en' ? 'Profile completion percentage' : 'نسبة اكتمال الملف الشخصي'}
            aria-valuenow={breakdown.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                breakdown.completedCount === 0
                  ? 'w-0'
                  : breakdown.completedCount === 1
                    ? 'w-1/3'
                    : breakdown.completedCount === 2
                      ? 'w-2/3'
                      : 'w-full'
              } ${
                isComplete
                  ? 'bg-emerald-600 dark:bg-emerald-500'
                  : breakdown.percent >= 67
                    ? 'bg-primary'
                    : 'bg-amber-500 dark:bg-amber-400'
              }`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.map((item) => {
            const ItemIcon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.targetPhase, item.targetSection)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  item.done
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-border bg-secondary/70 text-foreground hover:border-primary/50 hover:bg-secondary'
                }`}
              >
                {item.done ? (
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400"
                    aria-hidden="true"
                  />
                )}
                <ItemIcon className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>{item.label[lang]}</span>
              </button>
            );
          })}

          {seekerProfile && (
            <a
              href={buildPublicProfileUrl(
                resolveEffectiveProfileSlug({
                  profileSlug: seekerProfile.profileSlug,
                  displayName: seekerProfile.displayName,
                  uid: seekerProfile.uid,
                })
              )}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault();
                  dispatchOpenPublicProfile(
                    resolveEffectiveProfileSlug({
                      profileSlug: seekerProfile.profileSlug,
                      displayName: seekerProfile.displayName,
                      uid: seekerProfile.uid,
                    })
                  );
                }
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15 whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'View LinkedIn CV' : 'عرض السيرة كصفحة'}</span>
            </a>
          )}

          {!isComplete && (
            <Button
              size="sm"
              onClick={() => onNavigate(nextMissingItem.targetPhase, nextMissingItem.targetSection)}
              className="whitespace-nowrap shrink-0"
            >
              <span>
                {lang === 'en'
                  ? `Add ${nextMissingItem.label.en}`
                  : `إضافة ${nextMissingItem.label.ar}`}
              </span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
