import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Eye,
  MapPin,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { SEED_JOBS } from '../../db/seedData';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import {
  getEmployerCompany,
  type AvailabilityStatus,
} from '../../lib/firebase';
import { fetchEmployerJobs, type JobDoc } from '../../lib/jobsFirestore';
import {
  createOrOpenMessageThread,
  fetchEmployerInvitations,
  fetchTalentDirectory,
  sendJobInvitation,
  type JobInvitationDoc,
  type MessageThreadDoc,
  type TalentProfileCard,
} from '../../lib/phase7Firestore';
import {
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
} from '../../lib/resumeProfileBuilder';
import {
  buildPublicProfileUrl,
  dispatchOpenPublicProfile,
  resolveEffectiveProfileSlug,
} from '../../lib/publicProfile';
import { formatNotificationOutcomeSummary } from '../../lib/notificationService';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Dialog, Skeleton, type ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';

interface TalentSearchProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
  onOpenThread?: (thread: MessageThreadDoc) => void;
}

const DEFAULT_AVAILABILITY_META: Record<
  string,
  { tone: 'verified' | 'featured' | 'urgent' | 'neutral'; en: string; ar: string }
> = {
  IMMEDIATE: { tone: 'verified', en: 'Immediate', ar: 'فوري' },
  TWO_WEEKS: { tone: 'featured', en: '2 Weeks Notice', ar: 'خلال أسبوعين' },
  ONE_MONTH: { tone: 'urgent', en: '1 Month Notice', ar: 'خلال شهر' },
  NOT_LOOKING: { tone: 'neutral', en: 'Passive', ar: 'غير متاح حالياً' },
};

const VALID_BADGE_TONES = new Set(['verified', 'featured', 'urgent', 'neutral']);

function normalizeBadgeTone(rawTone: string | undefined): 'verified' | 'featured' | 'urgent' | 'neutral' {
  const clean = (rawTone || '').trim().toLowerCase();
  if (VALID_BADGE_TONES.has(clean)) {
    return clean as 'verified' | 'featured' | 'urgent' | 'neutral';
  }
  return 'neutral';
}

function TalentDirectoryInner({
  lang,
  onPushToast,
  onOpenThread,
}: {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onOpenThread?: (thread: MessageThreadDoc) => void;
}) {
  const { user, userDoc, effectiveRole } = useAuth();
  const { dropdowns } = useSiteConfig();

  const visibleSpecializations = useMemo(
    () => getVisibleDropdownOptions(dropdowns.specializations),
    [dropdowns.specializations]
  );
  const visibleAvailability = useMemo(
    () => getVisibleDropdownOptions(dropdowns.availabilityOptions),
    [dropdowns.availabilityOptions]
  );
  const visibleCertifications = useMemo(
    () => getVisibleDropdownOptions(dropdowns.certifications),
    [dropdowns.certifications]
  );

  const [candidates, setCandidates] = useState<TalentProfileCard[]>([]);
  const [activeJobs, setActiveJobs] = useState<Array<{ id: string; title: string; companyName: string; isLive: boolean }>>([]);
  const [invitations, setInvitations] = useState<JobInvitationDoc[]>([]);
  const [companyName, setCompanyName] = useState('BuildHire Partner');
  const [loading, setLoading] = useState(true);

  const [keyword, setKeyword] = useState('');
  const [specialization, setSpecialization] = useState('ALL');
  const [availability, setAvailability] = useState<'ALL' | AvailabilityStatus>('ALL');
  const [certFilter, setCertFilter] = useState<string>('ALL');
  const [relocateOnly, setRelocateOnly] = useState(false);

  const [inviteCandidate, setInviteCandidate] = useState<TalentProfileCard | null>(null);
  const [detailCandidate, setDetailCandidate] = useState<TalentProfileCard | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [inviteCandidateEmail, setInviteCandidateEmail] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [inviteMessageEdited, setInviteMessageEdited] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [openingThreadUid, setOpeningThreadUid] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    setLoading(true);
    const isEmployerOrAdmin = effectiveRole === 'EMPLOYER' || effectiveRole === 'ADMIN';

    Promise.all([
      fetchTalentDirectory(isEmployerOrAdmin),
      fetchEmployerJobs(user.uid),
      fetchEmployerInvitations(user.uid),
      getEmployerCompany(user.uid),
    ])
      .then(([directory, myJobs, myInvites, companyDoc]) => {
        if (!active) return;
        setCandidates(directory);
        setInvitations(myInvites);
        if (companyDoc?.name) {
          setCompanyName(companyDoc.name);
        }

        const publishedMine = myJobs
          .filter((j: JobDoc) => j.status === 'PUBLISHED')
          .map((j) => ({
            id: j.id,
            title: j.title,
            companyName: j.companyName,
            isLive: true,
          }));

        const liveIds = new Set(publishedMine.map((j) => j.id));
        const catalogJobs = SEED_JOBS.filter((j) => !liveIds.has(j.id)).map((j) => ({
          id: j.id,
          title: j.title,
          companyName: companyDoc?.name || j.companyName,
          isLive: false,
        }));

        const combinedJobs = [...publishedMine, ...catalogJobs];
        setActiveJobs(combinedJobs);
        if (combinedJobs.length > 0) {
          setSelectedJobId(combinedJobs[0].id);
        }
      })
      .catch(() => {
        // Handled cleanly
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.uid, effectiveRole]);

  const specLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    dropdowns.specializations.forEach((opt) =>
      map.set(opt.value, lang === 'ar' ? opt.labelAr : opt.labelEn)
    );
    return map;
  }, [dropdowns.specializations, lang]);

  const getAvailabilityMeta = (value: string) => {
    const configured = dropdowns.availabilityOptions.find(
      (opt) => opt.value.toLowerCase() === value.toLowerCase()
    );
    if (configured) {
      const fallbackTone = DEFAULT_AVAILABILITY_META[configured.value]?.tone;
      return {
        tone: configured.meta ? normalizeBadgeTone(configured.meta) : fallbackTone ?? 'neutral',
        label: lang === 'ar' ? configured.labelAr : configured.labelEn,
      };
    }
    const fallback = DEFAULT_AVAILABILITY_META[value];
    if (fallback) {
      return { tone: fallback.tone, label: fallback[lang] };
    }
    return { tone: 'neutral' as const, label: value };
  };

  const filteredCandidates = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return candidates.filter((cand) => {
      if (specialization !== 'ALL' && cand.specialization !== specialization) return false;
      if (availability !== 'ALL' && cand.availability !== availability) return false;
      if (relocateOnly && !cand.willingToRelocate) return false;
      if (certFilter !== 'ALL') {
        const selectedCert = dropdowns.certifications.find((c) => c.value === certFilter);
        const matchTokens = [
          certFilter,
          selectedCert?.meta ?? '',
          selectedCert?.labelEn ?? '',
        ]
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        const haystackCerts = cand.certificationsText.toLowerCase();
        const hasCert = matchTokens.some((token) => haystackCerts.includes(token));
        if (!hasCert) return false;
      }
      if (q) {
        const haystack = [
          cand.displayName,
          cand.jobTitle || '',
          cand.headline,
          cand.city,
          cand.coreCompetenciesText || '',
          cand.skillsText,
          cand.technicalSkillsText || '',
          cand.computerSkillsText || '',
          cand.certificationsText,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    candidates,
    keyword,
    specialization,
    availability,
    certFilter,
    relocateOnly,
    dropdowns.certifications,
  ]);

  const invitedLookup = useMemo(() => {
    const map = new Map<string, JobInvitationDoc>();
    invitations.forEach((inv) => {
      map.set(`${inv.candidateUid}::${inv.jobId}`, inv);
    });
    return map;
  }, [invitations]);

  const buildDefaultInviteMessage = (
    cand: TalentProfileCard,
    job?: { id: string; title: string; companyName: string }
  ) => {
    const jobTitle = job?.title || (lang === 'en' ? 'Construction Role' : 'الوظيفة النشطة');
    const compName = job?.companyName || companyName;
    const certNote =
      cand.certifications.length > 0
        ? lang === 'en'
          ? ` (${cand.certifications.slice(0, 2).join(', ')})`
          : ` (${cand.certifications.slice(0, 2).join('، ')})`
        : '';

    return lang === 'en'
      ? `Hi ${cand.displayName}, your ${cand.yearsExperience}+ years of experience in ${cand.headline}${certNote} is a great match for our active "${jobTitle}" opening at ${compName}. We invite you to apply directly.`
      : `مرحباً ${cand.displayName}، خبرتك (${cand.yearsExperience} سنوات) في ${cand.headline}${certNote} مناسبة جداً لوظيفتنا النشطة "${jobTitle}" في ${compName}. ندعوك للتقديم الآن.`;
  };

  const openQuickInviteModal = (cand: TalentProfileCard) => {
    const defaultJob = activeJobs.find((j) => j.id === selectedJobId) || activeJobs[0];
    if (defaultJob) {
      setSelectedJobId(defaultJob.id);
    }
    setInviteCandidate(cand);
    setInviteCandidateEmail('');
    setInviteMessageEdited(false);
    setInviteMessage(buildDefaultInviteMessage(cand, defaultJob));
  };

  const handleJobSelectionInModal = (nextJobId: string) => {
    setSelectedJobId(nextJobId);
    if (inviteCandidate && !inviteMessageEdited) {
      const nextJob = activeJobs.find((j) => j.id === nextJobId);
      setInviteMessage(buildDefaultInviteMessage(inviteCandidate, nextJob));
    }
  };

  const handleSendInvite = async (cand: TalentProfileCard) => {
    if (!user?.uid) return;
    const job = activeJobs.find((j) => j.id === selectedJobId) || activeJobs[0];
    if (!job) return;

    setSendingInvite(true);
    try {
      const saved = await sendJobInvitation({
        employerUid: user.uid,
        employerName: userDoc?.displayName || user.displayName || 'Employer',
        companyName: job.companyName || companyName,
        candidate: cand,
        candidateEmail: inviteCandidateEmail.trim() || undefined,
        jobId: job.id,
        jobTitle: job.title,
        message: inviteMessage,
        locale: lang,
      });

      setInvitations((prev) => {
        const filtered = prev.filter((item) => item.id !== saved.id);
        return [saved, ...filtered];
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('buildhire:notifications-updated'));
      }
      setInviteCandidate(null);
      setInviteCandidateEmail('');
      setInviteMessageEdited(false);
      const emailSummary = formatNotificationOutcomeSummary(saved.notificationOutcome, lang);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Invitation Sent' : 'تم إرسال الدعوة',
        message: emailSummary
          ? `${cand.displayName} · ${job.title} — ${emailSummary}`
          : `${cand.displayName} · ${job.title}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Invitation Failed' : 'فشل إرسال الدعوة',
        message: err instanceof Error ? err.message : 'Unable to send invitation.',
      });
    } finally {
      setSendingInvite(false);
    }
  };

  const handleMessageCandidate = async (cand: TalentProfileCard) => {
    if (!user?.uid) return;
    const job = activeJobs.find((j) => j.id === selectedJobId) || activeJobs[0];
    setOpeningThreadUid(cand.uid);
    try {
      const thread = await createOrOpenMessageThread({
        employerUid: user.uid,
        employerName: userDoc?.displayName || user.displayName || 'Employer',
        companyName: job?.companyName || companyName,
        candidateUid: cand.uid,
        candidateName: cand.displayName,
        jobId: job?.id || 'general-inquiry',
        jobTitle: job?.title || 'Direct Talent Inquiry',
        actorUid: user.uid,
        actorName: userDoc?.displayName || user.displayName || 'Employer',
        actorRole: effectiveRole === 'ADMIN' ? 'ADMIN' : 'EMPLOYER',
        initialBody:
          lang === 'en'
            ? `Hello ${cand.displayName}, we reviewed your BuildHire profile and would like to discuss ${job?.title || 'an upcoming project role'}.`
            : `مرحباً ${cand.displayName}، اطلعنا على ملفك في BuildHire ونود مناقشة فرصة العمل لدينا.`,
      });

      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Conversation Ready' : 'تم فتح المحادثة',
        message: cand.displayName,
      });
      onOpenThread?.(thread);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Messaging Failed' : 'فشل فتح المحادثة',
        message: err instanceof Error ? err.message : 'Unable to open message thread.',
      });
    } finally {
      setOpeningThreadUid(null);
    }
  };

  const resetFilters = () => {
    setKeyword('');
    setSpecialization('ALL');
    setAvailability('ALL');
    setCertFilter('ALL');
    setRelocateOnly(false);
  };

  return (
    <div id="talent-search" className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Search className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Employer Talent Search Directory'
                    : 'دليل البحث عن الكفاءات لأصحاب العمل'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Filter verified field engineers, trades, HSE officers, and site-office specialists by credentials and availability, then invite them to apply.'
                  : 'ابحث في ملفات المهندسين والفنيين وموظفي الإدارة والمحاسبة والمشتريات حسب الشهادات والتوافر وادعُهم للتقديم.'}
              </CardDescription>
            </div>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {filteredCandidates.length} / {candidates.length}{' '}
              {lang === 'en' ? 'profiles' : 'مرشح'}
            </span>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="space-y-1.5 md:col-span-4">
              <Label htmlFor="ts-keyword">
                {lang === 'en' ? 'Keyword, Skill, or City' : 'الكلمة المفتاحية أو المهارة أو المدينة'}
              </Label>
              <Input
                id="ts-keyword"
                placeholder={lang === 'en' ? 'e.g. Primavera, CIPS, Crane, Cairo...' : 'مثال: Primavera، OSHA، القاهرة...'}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="ts-spec">{lang === 'en' ? 'Specialization Track' : 'التخصص'}</Label>
              <Select
                id="ts-spec"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
              >
                <option value="ALL">
                  {lang === 'en'
                    ? `All ${visibleSpecializations.length} Construction & Office Tracks`
                    : 'كل التخصصات'}
                </option>
                {visibleSpecializations.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {lang === 'ar' ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="ts-avail">{lang === 'en' ? 'Availability Status' : 'حالة التوافر'}</Label>
              <Select
                id="ts-avail"
                value={availability}
                onChange={(e) => setAvailability(e.target.value as 'ALL' | AvailabilityStatus)}
              >
                <option value="ALL">{lang === 'en' ? 'Any Availability' : 'كل الحالات'}</option>
                {visibleAvailability.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {lang === 'ar' ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="ts-cert">{lang === 'en' ? 'Certification' : 'الشهادة'}</Label>
              <Select
                id="ts-cert"
                value={certFilter}
                onChange={(e) => setCertFilter(e.target.value)}
              >
                <option value="ALL">{lang === 'en' ? 'Any Cert' : 'كل الشهادات'}</option>
                {visibleCertifications.map((cert) => (
                  <option key={cert.value} value={cert.value}>
                    {lang === 'ar' ? cert.labelAr || cert.labelEn : cert.labelEn}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <Checkbox
              id="ts-relocate"
              checked={relocateOnly}
              onChange={setRelocateOnly}
              label={
                lang === 'en'
                  ? 'Willing to relocate / mobilize to project site'
                  : 'مستعد للانتقال أو العمل في المواقع الميدانية'
              }
            />

            <Button size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Reset Filters' : 'إعادة تعيين'}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : filteredCandidates.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-8 text-center">
            <p className="text-sm font-medium text-foreground">
              {lang === 'en'
                ? 'No candidate profiles match your current filters.'
                : 'لا توجد ملفات مطابقة لمعايير البحث الحالية.'}
            </p>
            <Button size="sm" variant="outline" className="mt-3" onClick={resetFilters}>
              {lang === 'en' ? 'Show All Talent' : 'عرض جميع المرشحين'}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredCandidates.map((cand) => {
            const availMeta = getAvailabilityMeta(cand.availability);
            const currentInvite = invitedLookup.get(`${cand.uid}::${selectedJobId}`);
            const anyInviteForCandidate = invitations.find((i) => i.candidateUid === cand.uid);

            return (
              <Card key={cand.uid} className="flex flex-col justify-between">
                <CardHeader className="space-y-2 pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                      {sanitizeProfileImageUrl(cand.profileImageUrl) && (
                        <img
                          src={sanitizeProfileImageUrl(cand.profileImageUrl)}
                          alt={cand.displayName}
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 shrink-0 rounded-lg border border-border object-cover"
                        />
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <CardTitle className="text-base">{cand.displayName}</CardTitle>
                        {cand.jobTitle && (
                          <p className="text-xs font-semibold text-primary">{cand.jobTitle}</p>
                        )}
                        <p className="text-xs font-medium text-foreground">{cand.headline}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {cand.source === 'firestore' && (
                        <StatusMarker tone="featured">
                          {lang === 'en' ? 'Live Profile' : 'ملف مباشر'}
                        </StatusMarker>
                      )}
                      <StatusMarker tone={availMeta.tone}>{availMeta.label}</StatusMarker>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {cand.city}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{specLabelMap.get(cand.specialization) || cand.specialization}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {cand.yearsExperience} {lang === 'en' ? 'yrs exp' : 'سنة خبرة'}
                    </span>
                    {cand.willingToRelocate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'en' ? 'Relocation OK' : 'متاح للانتقال'}</span>
                      </>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-0">
                  <div className="space-y-1.5 border-t border-border pt-3 text-xs">
                    <div>
                      <span className="font-semibold text-foreground">
                        {lang === 'en' ? 'Skills: ' : 'المهارات: '}
                      </span>
                      <span className="text-muted-foreground">
                        {cand.skills.join(' · ') || '—'}
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <ShieldCheck
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <div>
                        <span className="font-semibold text-foreground">
                          {lang === 'en' ? 'Certifications: ' : 'الشهادات: '}
                        </span>
                        <span className="text-muted-foreground">
                          {cand.certifications.join(' · ') || (lang === 'en' ? 'None listed' : 'غير محددة')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {lang === 'en'
                          ? `Profile ${cand.completenessScore}%`
                          : `اكتمال ${cand.completenessScore}%`}
                      </span>
                      {(currentInvite || anyInviteForCandidate) && (
                        <StatusMarker tone="verified">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {lang === 'en'
                              ? `Invited (${(currentInvite || anyInviteForCandidate)?.status})`
                              : 'تمت الدعوة'}
                          </span>
                        </StatusMarker>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={buildPublicProfileUrl(
                          resolveEffectiveProfileSlug({
                            profileSlug: cand.profileSlug,
                            displayName: cand.displayName,
                            uid: cand.uid,
                          })
                        )}
                        onClick={(e) => {
                          if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                            e.preventDefault();
                            dispatchOpenPublicProfile(
                              resolveEffectiveProfileSlug({
                                profileSlug: cand.profileSlug,
                                displayName: cand.displayName,
                                uid: cand.uid,
                              })
                            );
                          }
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-secondary/50 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Full CV Page' : 'صفحة السيرة'}</span>
                      </a>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetailCandidate(cand)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Detailed Profile' : 'الملف التفصيلي'}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={openingThreadUid === cand.uid}
                        onClick={() => void handleMessageCandidate(cand)}
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {openingThreadUid === cand.uid
                            ? lang === 'en'
                              ? 'Opening...'
                              : 'جاري الفتح...'
                            : lang === 'en'
                              ? 'Message'
                              : 'مراسلة'}
                        </span>
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => openQuickInviteModal(cand)}
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Quick Invite' : 'دعوة سريعة'}</span>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(inviteCandidate)}
        onClose={() => {
          if (!sendingInvite) {
            setInviteCandidate(null);
            setInviteMessageEdited(false);
          }
        }}
        title={
          inviteCandidate
            ? lang === 'en'
              ? `Quick Invite · ${inviteCandidate.displayName}`
              : `دعوة سريعة · ${inviteCandidate.displayName}`
            : ''
        }
        description={
          inviteCandidate
            ? `${inviteCandidate.headline} · ${inviteCandidate.city} · ${inviteCandidate.yearsExperience} ${lang === 'en' ? 'yrs exp' : 'سنة خبرة'}`
            : undefined
        }
        size="md"
      >
        {inviteCandidate && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendInvite(inviteCandidate);
            }}
          >
            <div className="space-y-1.5 rounded-lg border border-border bg-secondary/40 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {specLabelMap.get(inviteCandidate.specialization) || inviteCandidate.specialization}
                </span>
                <StatusMarker tone={getAvailabilityMeta(inviteCandidate.availability).tone}>
                  {getAvailabilityMeta(inviteCandidate.availability).label}
                </StatusMarker>
              </div>
              <p className="text-muted-foreground">
                <strong className="text-foreground">
                  {lang === 'en' ? 'Skills: ' : 'المهارات: '}
                </strong>
                {inviteCandidate.skills.join(' · ') || '—'}
              </p>
              <p className="text-muted-foreground">
                <strong className="text-foreground">
                  {lang === 'en' ? 'Certifications: ' : 'الشهادات: '}
                </strong>
                {inviteCandidate.certifications.join(' · ') ||
                  (lang === 'en' ? 'None listed' : 'غير محددة')}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quick-invite-job-select">
                {lang === 'en' ? 'Active Job Posting' : 'الوظيفة النشطة'}
              </Label>
              <Select
                id="quick-invite-job-select"
                value={selectedJobId}
                onChange={(e) => handleJobSelectionInModal(e.target.value)}
              >
                {activeJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.isLive
                      ? lang === 'en'
                        ? '[Your Active Job] '
                        : '[وظيفتك النشطة] '
                      : ''}
                    {job.title} — {job.companyName}
                  </option>
                ))}
              </Select>
              {invitedLookup.get(`${inviteCandidate.uid}::${selectedJobId}`) && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {lang === 'en'
                    ? `Previously invited (${invitedLookup.get(`${inviteCandidate.uid}::${selectedJobId}`)?.status}). Sending again updates the invitation note.`
                    : `تمت دعوة هذا المرشح مسبقاً لهذه الوظيفة (${invitedLookup.get(`${inviteCandidate.uid}::${selectedJobId}`)?.status}). الإرسال مجدداً سيحدّث نص الدعوة.`}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quick-invite-email">
                {lang === 'en'
                  ? 'Candidate Notification Email (Optional)'
                  : 'البريد الإلكتروني لإشعار المرشح (اختياري)'}
              </Label>
              <Input
                id="quick-invite-email"
                type="email"
                placeholder={
                  lang === 'en'
                    ? 'candidate@example.com — leave blank for in-app or admin lookup'
                    : 'candidate@example.com — اتركه فارغاً للإشعار داخل المنصة'
                }
                value={inviteCandidateEmail}
                onChange={(e) => setInviteCandidateEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="quick-invite-message">
                  {lang === 'en' ? 'Pre-filled Invitation Message' : 'رسالة الدعوة المعدّة مسبقاً'}
                </Label>
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {inviteMessage.length} / 600
                </span>
              </div>
              <Textarea
                id="quick-invite-message"
                rows={4}
                maxLength={600}
                value={inviteMessage}
                onChange={(e) => {
                  setInviteMessageEdited(true);
                  setInviteMessage(e.target.value);
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={sendingInvite}
                onClick={() => {
                  setInviteCandidate(null);
                  setInviteMessageEdited(false);
                }}
              >
                {lang === 'en' ? 'Cancel' : 'إلغاء'}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={sendingInvite || activeJobs.length === 0 || !inviteMessage.trim()}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {sendingInvite
                    ? lang === 'en'
                      ? 'Sending Invitation...'
                      : 'جاري إرسال الدعوة...'
                    : lang === 'en'
                      ? 'Send Quick Invite'
                      : 'إرسال الدعوة السريعة'}
                </span>
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <Dialog
        open={Boolean(detailCandidate)}
        onClose={() => setDetailCandidate(null)}
        title={detailCandidate ? detailCandidate.displayName : ''}
        description={
          detailCandidate
            ? [
                detailCandidate.jobTitle,
                detailCandidate.headline,
                detailCandidate.city,
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        size="lg"
      >
        {detailCandidate && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-secondary/30 p-4">
              <div className="flex items-start gap-3.5">
                {sanitizeProfileImageUrl(detailCandidate.profileImageUrl) && (
                  <img
                    src={sanitizeProfileImageUrl(detailCandidate.profileImageUrl)}
                    alt={detailCandidate.displayName}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 shrink-0 rounded-lg border border-border object-cover"
                  />
                )}
                <div className="space-y-1">
                  <p className="font-display text-base font-bold text-foreground">
                    {detailCandidate.displayName}
                  </p>
                  {detailCandidate.jobTitle && (
                    <p className="text-xs font-semibold text-primary">{detailCandidate.jobTitle}</p>
                  )}
                  <p className="text-muted-foreground">{detailCandidate.headline}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-muted-foreground tabular-nums">
                    <span>{detailCandidate.city}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {specLabelMap.get(detailCandidate.specialization) ||
                        detailCandidate.specialization}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {detailCandidate.yearsExperience}{' '}
                      {lang === 'en' ? 'yrs experience' : 'سنوات خبرة'}
                    </span>
                  </div>
                  {sanitizeLinkedinProfileUrl(detailCandidate.linkedinUrl) && (
                    <a
                      href={sanitizeLinkedinProfileUrl(detailCandidate.linkedinUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 pt-1 font-medium text-primary underline"
                    >
                      <span>{lang === 'en' ? 'LinkedIn Profile' : 'ملف لينكدإن'}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
              <StatusMarker tone={getAvailabilityMeta(detailCandidate.availability).tone}>
                {getAvailabilityMeta(detailCandidate.availability).label}
              </StatusMarker>
            </div>

            {detailCandidate.summary && (
              <div className="space-y-1.5">
                <p className="font-bold uppercase tracking-wider text-foreground">
                  {lang === 'en' ? 'Professional Summary' : 'الملخص المهني'}
                </p>
                <p className="leading-relaxed text-muted-foreground whitespace-pre-line">
                  {detailCandidate.summary}
                </p>
              </div>
            )}

            {detailCandidate.coreCompetenciesText && (
              <div className="space-y-1.5">
                <p className="font-bold uppercase tracking-wider text-foreground">
                  {lang === 'en' ? 'Core Competencies' : 'الكفاءات الأساسية'}
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  {detailCandidate.coreCompetenciesText}
                </p>
              </div>
            )}

            {detailCandidate.experienceEntries && detailCandidate.experienceEntries.length > 0 ? (
              <div className="space-y-2.5">
                <p className="font-bold uppercase tracking-wider text-foreground">
                  {lang === 'en' ? 'Professional Experience' : 'الخبرة العملية'}
                </p>
                <div className="space-y-3">
                  {detailCandidate.experienceEntries.map((entry, idx) => (
                    <div
                      key={`${entry.jobTitle}-${entry.company}-${idx}`}
                      className="space-y-1.5 rounded-lg border border-border bg-secondary/20 p-3"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold text-foreground">
                          {[entry.jobTitle, entry.company].filter(Boolean).join(' · ')}
                        </p>
                        {(entry.startDate || entry.endDate) && (
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {[entry.startDate, entry.endDate].filter(Boolean).join(' – ')}
                          </span>
                        )}
                      </div>
                      {entry.responsibilities && (
                        <p className="leading-relaxed text-muted-foreground whitespace-pre-line">
                          <strong className="text-foreground">
                            {lang === 'en' ? 'Responsibilities: ' : 'المسؤوليات: '}
                          </strong>
                          {entry.responsibilities}
                        </p>
                      )}
                      {entry.achievements && (
                        <p className="leading-relaxed text-muted-foreground whitespace-pre-line">
                          <strong className="text-primary">
                            {lang === 'en' ? 'Achievements: ' : 'الإنجازات: '}
                          </strong>
                          {entry.achievements}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              detailCandidate.experienceText && (
                <div className="space-y-1.5">
                  <p className="font-bold uppercase tracking-wider text-foreground">
                    {lang === 'en' ? 'Professional Experience' : 'الخبرة العملية'}
                  </p>
                  <p className="leading-relaxed text-muted-foreground whitespace-pre-line">
                    {detailCandidate.experienceText}
                  </p>
                </div>
              )
            )}

            {(detailCandidate.educationText || detailCandidate.certificationsText) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {detailCandidate.educationText && (
                  <div className="space-y-1 rounded-lg border border-border p-3">
                    <p className="font-bold uppercase tracking-wider text-foreground">
                      {lang === 'en' ? 'Education' : 'التعليم'}
                    </p>
                    <p className="leading-relaxed text-muted-foreground whitespace-pre-line">
                      {detailCandidate.educationText}
                    </p>
                  </div>
                )}
                {detailCandidate.certificationsText && (
                  <div className="space-y-1 rounded-lg border border-border p-3">
                    <p className="font-bold uppercase tracking-wider text-foreground">
                      {lang === 'en' ? 'Certifications' : 'الشهادات'}
                    </p>
                    <p className="leading-relaxed text-muted-foreground">
                      {detailCandidate.certificationsText}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {detailCandidate.languagesText && (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {lang === 'en' ? 'Languages' : 'اللغات'}
                  </p>
                  <p className="text-muted-foreground">{detailCandidate.languagesText}</p>
                </div>
              )}
              {detailCandidate.technicalSkillsText && (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {lang === 'en' ? 'Technical Skills' : 'المهارات التقنية'}
                  </p>
                  <p className="text-muted-foreground">{detailCandidate.technicalSkillsText}</p>
                </div>
              )}
              {detailCandidate.computerSkillsText && (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {lang === 'en' ? 'Computer Skills' : 'مهارات الحاسوب'}
                  </p>
                  <p className="text-muted-foreground">{detailCandidate.computerSkillsText}</p>
                </div>
              )}
              {detailCandidate.softSkillsText && (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {lang === 'en' ? 'Soft Skills' : 'المهارات الشخصية'}
                  </p>
                  <p className="text-muted-foreground">{detailCandidate.softSkillsText}</p>
                </div>
              )}
            </div>

            {!detailCandidate.technicalSkillsText &&
              !detailCandidate.computerSkillsText &&
              !detailCandidate.softSkillsText &&
              detailCandidate.skillsText && (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {lang === 'en' ? 'Skills' : 'المهارات'}
                  </p>
                  <p className="text-muted-foreground">{detailCandidate.skillsText}</p>
                </div>
              )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
              <a
                href={buildPublicProfileUrl(
                  resolveEffectiveProfileSlug({
                    profileSlug: detailCandidate.profileSlug,
                    displayName: detailCandidate.displayName,
                    uid: detailCandidate.uid,
                  })
                )}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    setDetailCandidate(null);
                    dispatchOpenPublicProfile(
                      resolveEffectiveProfileSlug({
                        profileSlug: detailCandidate.profileSlug,
                        displayName: detailCandidate.displayName,
                        uid: detailCandidate.uid,
                      })
                    );
                  }
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-secondary/50 px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{lang === 'en' ? 'Open Full-Page CV' : 'فتح صفحة السيرة الكاملة'}</span>
              </a>
              <Button
                size="sm"
                variant="outline"
                disabled={openingThreadUid === detailCandidate.uid}
                onClick={() => void handleMessageCandidate(detailCandidate)}
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Message Candidate' : 'مراسلة المرشح'}</span>
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const target = detailCandidate;
                  setDetailCandidate(null);
                  openQuickInviteModal(target);
                }}
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Quick Invite' : 'دعوة سريعة'}</span>
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

export function TalentSearch({
  lang,
  onPushToast,
  onJumpToAuth,
  onOpenThread,
}: TalentSearchProps) {
  return (
    <section id="talent-directory" className="space-y-4">
      <ProtectedRoute
        lang={lang}
        allowedRoles={['EMPLOYER', 'ADMIN']}
        onRequestAuth={onJumpToAuth}
      >
        <TalentDirectoryInner
          lang={lang}
          onPushToast={onPushToast}
          onOpenThread={onOpenThread}
        />
      </ProtectedRoute>
    </section>
  );
}
