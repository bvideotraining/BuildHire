import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileDown,
  Globe,
  GraduationCap,
  Languages,
  Linkedin,
  Lock,
  Mail,
  MapPin,
  Moon,
  Palette,
  Phone,
  Printer,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  db,
  getPublicSeekerProfileBySlugOrUid,
  getUserPrivateContact,
  saveSeekerProfile,
  type SeekerProfileDoc,
} from '../../lib/firebase';
import type { AssessmentCertificateDoc } from '../../lib/assessmentsFirestore';
import {
  buildProfileSocialShareLinks,
  buildPublicProfileUrl,
  getInitialsFromName,
  getPublicProfileTheme,
  PUBLIC_PROFILE_THEMES,
  resolveEffectiveProfileSlug,
  resolvePublicProfileThemeId,
  splitProfileTokens,
  type PublicProfileThemeId,
} from '../../lib/publicProfile';
import {
  generateBrandedResumePdf,
  getSpecializationLabel,
  parseEducationLines,
  parseExperienceBlocks,
} from '../../lib/resumePdf';
import {
  formatStructuredExperienceText,
  sanitizeExperienceEntries,
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
} from '../../lib/resumeProfileBuilder';
import { Button } from '../ui/button';
import { EmptyState, Skeleton, type ToastItem } from '../ui/feedback-data';

interface PublicSeekerProfilePageProps {
  profileParam: string;
  lang: Lang;
  darkMode: boolean;
  onToggleLang: () => void;
  onToggleDarkMode: () => void;
  onBackToApp: (targetPhase?: 'home' | 'phase4' | 'phase6' | 'phase7') => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const AVAILABILITY_LABELS: Record<string, { en: string; ar: string }> = {
  IMMEDIATE: { en: 'Available Immediately', ar: 'متاح فوراً' },
  TWO_WEEKS: { en: '2 Weeks Notice', ar: 'خلال أسبوعين' },
  ONE_MONTH: { en: '1 Month Notice', ar: 'خلال شهر' },
  NOT_LOOKING: { en: 'Open to Select Roles', ar: 'متاح لفرص مختارة' },
};

export function PublicSeekerProfilePage({
  profileParam,
  lang,
  darkMode,
  onToggleLang,
  onToggleDarkMode,
  onBackToApp,
  onPushToast,
}: PublicSeekerProfilePageProps) {
  const { user, effectiveRole, isAdmin } = useAuth();
  const { branding } = useSiteConfig();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<SeekerProfileDoc | null>(null);
  const [visibilityStatus, setVisibilityStatus] = useState<'FOUND' | 'NOT_FOUND' | 'RESTRICTED'>(
    'NOT_FOUND'
  );
  const [previewThemeId, setPreviewThemeId] = useState<PublicProfileThemeId>('cobalt-horizon');
  const [savingTheme, setSavingTheme] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [ownerContact, setOwnerContact] = useState<{
    email: string;
    phone?: string;
    phone2?: string;
  } | null>(null);
  const [certificates, setCertificates] = useState<AssessmentCertificateDoc[]>([]);

  const isEmployerOrAdmin = Boolean(
    user && user.emailVerified && (effectiveRole === 'EMPLOYER' || effectiveRole === 'ADMIN' || isAdmin)
  );
  const isOwner = Boolean(user?.uid && profile?.uid && user.uid === profile.uid);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getPublicSeekerProfileBySlugOrUid(profileParam, {
        currentUid: user?.uid ?? null,
        isEmployerOrAdmin,
      });
      setProfile(result.profile);
      setVisibilityStatus(result.visibilityStatus);
      if (result.profile) {
        setPreviewThemeId(resolvePublicProfileThemeId(result.profile.profileThemeId));
      }
    } catch {
      setProfile(null);
      setVisibilityStatus('NOT_FOUND');
    } finally {
      setLoading(false);
    }
  }, [profileParam, user?.uid, isEmployerOrAdmin]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!profile?.uid) {
      setOwnerContact(null);
      setCertificates([]);
      return;
    }

    let active = true;
    if (user?.uid && user.uid === profile.uid && user.emailVerified) {
      void getUserPrivateContact(profile.uid)
        .then((priv) => {
          if (active && priv) {
            setOwnerContact({
              email: priv.email,
              phone: priv.phone,
              phone2: priv.phone2,
            });
          }
        })
        .catch(() => {
          if (active) setOwnerContact(null);
        });
    } else {
      setOwnerContact(null);
    }

    if (
      user?.uid &&
      user.emailVerified &&
      (user.uid === profile.uid || isEmployerOrAdmin)
    ) {
      void getDocs(
        query(collection(db, 'assessmentCertificates'), where('userUid', '==', profile.uid))
      )
        .then((snap) => {
          if (!active) return;
          const items = snap.docs
            .map((d) => d.data() as AssessmentCertificateDoc)
            .filter((cert) => cert.status === 'VALID');
          setCertificates(items);
        })
        .catch(() => {
          if (active) setCertificates([]);
        });
    } else {
      setCertificates([]);
    }

    return () => {
      active = false;
    };
  }, [profile?.uid, user?.uid, user?.emailVerified, isEmployerOrAdmin]);

  const activeTheme = useMemo(() => getPublicProfileTheme(previewThemeId), [previewThemeId]);

  const effectiveSlug = useMemo(() => {
    if (!profile) return profileParam;
    return resolveEffectiveProfileSlug({
      profileSlug: profile.profileSlug,
      displayName: profile.displayName,
      uid: profile.uid,
    });
  }, [profile, profileParam]);

  const canonicalUrl = useMemo(() => buildPublicProfileUrl(effectiveSlug), [effectiveSlug]);

  useEffect(() => {
    if (!profile) return;
    const prevTitle = document.title;
    document.title = `${profile.displayName} — ${profile.jobTitle || profile.headline} | ${
      branding.siteNameEn || 'BuildHire'
    }`;
    return () => {
      document.title = prevTitle;
    };
  }, [profile, branding.siteNameEn]);

  const safeAvatarUrl = useMemo(
    () => sanitizeProfileImageUrl(profile?.profileImageUrl),
    [profile?.profileImageUrl]
  );
  const safeLinkedinUrl = useMemo(
    () => sanitizeLinkedinProfileUrl(profile?.linkedinUrl),
    [profile?.linkedinUrl]
  );

  const structuredExperiences = useMemo(
    () => sanitizeExperienceEntries(profile?.experienceEntries),
    [profile?.experienceEntries]
  );
  const fallbackExperienceBlocks = useMemo(
    () => (structuredExperiences.length === 0 ? parseExperienceBlocks(profile?.experienceText || '') : []),
    [structuredExperiences.length, profile?.experienceText]
  );
  const educationItems = useMemo(
    () => parseEducationLines(profile?.educationText || ''),
    [profile?.educationText]
  );
  const certifications = useMemo(
    () => splitProfileTokens(profile?.certificationsText),
    [profile?.certificationsText]
  );
  const coreCompetencies = useMemo(
    () => splitProfileTokens(profile?.coreCompetenciesText),
    [profile?.coreCompetenciesText]
  );
  const technicalSkills = useMemo(
    () => splitProfileTokens(profile?.technicalSkillsText),
    [profile?.technicalSkillsText]
  );
  const computerSkills = useMemo(
    () => splitProfileTokens(profile?.computerSkillsText),
    [profile?.computerSkillsText]
  );
  const softSkills = useMemo(
    () => splitProfileTokens(profile?.softSkillsText),
    [profile?.softSkillsText]
  );
  const languages = useMemo(
    () => splitProfileTokens(profile?.languagesText),
    [profile?.languagesText]
  );
  const generalSkills = useMemo(() => splitProfileTokens(profile?.skillsText), [profile?.skillsText]);

  const shareLinks = useMemo(() => {
    if (!profile) return null;
    return buildProfileSocialShareLinks({
      profileUrl: canonicalUrl,
      displayName: profile.displayName,
      headline: profile.jobTitle || profile.headline,
      lang,
    });
  }, [profile, canonicalUrl, lang]);

  const handleCopyProfileUrl = async () => {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2400);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Profile URL Copied' : 'تم نسخ رابط الملف الشخصي',
        message: canonicalUrl,
      });
    } catch {
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Copy Link Manually' : 'انسخ الرابط يدوياً',
        message: canonicalUrl,
      });
    }
  };

  const handleSelectTheme = async (nextThemeId: PublicProfileThemeId) => {
    setPreviewThemeId(nextThemeId);
    if (!isOwner || !profile || !user?.uid) return;

    setSavingTheme(true);
    try {
      const updated = await saveSeekerProfile(user.uid, {
        ...profile,
        profileThemeId: nextThemeId,
        profileSlug: effectiveSlug,
      });
      setProfile(updated);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Profile Template Updated' : 'تم حفظ قالب الملف الشخصي',
        message:
          lang === 'ar'
            ? getPublicProfileTheme(nextThemeId).nameAr
            : getPublicProfileTheme(nextThemeId).nameEn,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could Not Save Template' : 'تعذر حفظ القالب',
        message: err instanceof Error ? err.message : 'Unable to save template choice.',
      });
    } finally {
      setSavingTheme(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!profile) return;
    try {
      const derivedExpText =
        structuredExperiences.length > 0
          ? formatStructuredExperienceText(structuredExperiences)
          : profile.experienceText || '';

      const res = generateBrandedResumePdf(
        {
          versionName: `${profile.displayName} Profile CV`,
          isPrimary: true,
          fullName: profile.displayName,
          jobTitle: profile.jobTitle || '',
          profileImageUrl: safeAvatarUrl,
          email: ownerContact?.email || '',
          phone: ownerContact?.phone || '',
          phone2: ownerContact?.phone2 || '',
          city: profile.city,
          linkedinUrl: safeLinkedinUrl || canonicalUrl,
          headline: profile.headline,
          specialization: profile.specialization,
          yearsExperience: profile.yearsExperience,
          summary: profile.summary || '',
          coreCompetenciesText: profile.coreCompetenciesText || '',
          skillsText: profile.skillsText || '',
          languagesText: profile.languagesText || '',
          computerSkillsText: profile.computerSkillsText || '',
          softSkillsText: profile.softSkillsText || '',
          technicalSkillsText: profile.technicalSkillsText || '',
          certificationsText: profile.certificationsText || '',
          experienceEntries: structuredExperiences,
          experienceText: derivedExpText,
          educationText: profile.educationText || '',
          atsScore: 0,
          templateId: activeTheme.pdfTemplateId,
          fileName: '',
          mimeType: 'application/json',
          fileSizeBytes: 0,
          virusScanStatus: 'CLEAN',
        },
        {
          template: activeTheme.pdfTemplateId,
          includeAtsBadge: false,
          lang,
        }
      );
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'PDF CV Exported' : 'تم تصدير السيرة بصيغة PDF',
        message: `${res.filename} · ${res.pageCount} ${res.pageCount === 1 ? 'page' : 'pages'}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'PDF Export Failed' : 'فشل تصدير PDF',
        message: err instanceof Error ? err.message : 'Unable to generate PDF.',
      });
    }
  };

  const siteTitle =
    (lang === 'ar' ? branding.siteNameAr || branding.siteNameEn : branding.siteNameEn) || 'BuildHire';

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      {/* Standalone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onBackToApp('home')}
              className="min-h-9 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              <span>{lang === 'en' ? `Back to ${siteTitle}` : `العودة إلى ${siteTitle}`}</span>
            </Button>

            <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
              {lang === 'en' ? 'Public CV Profile' : 'ملف السيرة الذاتية العام'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile && (
              <div
                role="group"
                aria-label={lang === 'en' ? 'Switch CV color template' : 'تغيير قالب السيرة'}
                className="flex items-center gap-1.5 rounded-lg border border-border bg-secondary/60 px-2 py-1"
              >
                <Palette className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {PUBLIC_PROFILE_THEMES.map((tpl) => {
                  const selected = tpl.id === activeTheme.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={savingTheme}
                      onClick={() => void handleSelectTheme(tpl.id)}
                      title={`${lang === 'ar' ? tpl.nameAr : tpl.nameEn}${
                        isOwner
                          ? lang === 'en'
                            ? ' (Click to save)'
                            : ' (انقر للحفظ)'
                          : ''
                      }`}
                      aria-label={lang === 'ar' ? tpl.nameAr : tpl.nameEn}
                      aria-pressed={selected}
                      className={`h-5 w-5 rounded-md border transition-transform ${
                        selected
                          ? 'scale-110 border-foreground ring-2 ring-foreground/25'
                          : 'border-white/60 opacity-80 hover:scale-105 hover:opacity-100'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${tpl.swatchPrimary}, ${tpl.swatchSecondary})`,
                      }}
                    />
                  );
                })}
              </div>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onToggleLang}
              className="whitespace-nowrap shrink-0"
            >
              <Languages className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onToggleDarkMode}
              aria-label={lang === 'en' ? 'Toggle color mode' : 'تبديل المظهر'}
              className="whitespace-nowrap shrink-0"
            >
              {darkMode ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              )}
            </Button>

            {profile && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => window.print()}
                  className="hidden sm:inline-flex whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Print' : 'طباعة'}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleDownloadPdf}
                  className={`whitespace-nowrap shrink-0 border-0 ${activeTheme.accentBgClass}`}
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Save PDF' : 'حفظ PDF'}</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {loading ? (
          <div className="space-y-6">
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <Skeleton className="h-44 w-full rounded-none" />
              <div className="space-y-4 p-6">
                <Skeleton className="h-8 w-72" />
                <Skeleton className="h-4 w-96" />
                <Skeleton className="h-4 w-64" />
              </div>
            </div>
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <Skeleton className="h-40 w-full" />
                <Skeleton className="h-64 w-full" />
              </div>
              <div className="space-y-4 lg:col-span-4">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-56 w-full" />
              </div>
            </div>
          </div>
        ) : !profile ? (
          <div className="mx-auto max-w-xl py-12">
            <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-xs">
              <EmptyState
                icon={
                  visibilityStatus === 'RESTRICTED' ? (
                    <Lock className="h-6 w-6 text-amber-600" />
                  ) : (
                    <Globe className="h-6 w-6 text-primary" />
                  )
                }
                title={
                  visibilityStatus === 'RESTRICTED'
                    ? lang === 'en'
                      ? 'This Candidate Profile is Restricted'
                      : 'هذا الملف الشخصي مقيد'
                    : lang === 'en'
                      ? 'Candidate Profile Not Found'
                      : 'لم يتم العثور على الملف الشخصي'
                }
                description={
                  visibilityStatus === 'RESTRICTED'
                    ? lang === 'en'
                      ? 'The owner set this CV to Verified Employers Only or Private. Sign in with a verified employer account or contact the candidate for their public link.'
                      : 'ضبط صاحب الملف الخصوصية لأصحاب العمل المعتمدين أو خاص. سجّل الدخول بحساب صاحب عمل معتمد أو اطلب الرابط العام.'
                    : lang === 'en'
                      ? `No public CV profile was found for "${profileParam}". Verify the custom profile URL or browse open talent on ${siteTitle}.`
                      : `لم يتم العثور على ملف سيرة ذاتية عام للرابط "${profileParam}". تحقق من الرابط أو تصفح المنصة.`
                }
              />
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button type="button" onClick={() => onBackToApp('home')}>
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Return to Home' : 'العودة للرئيسية'}</span>
                </Button>
                {visibilityStatus === 'RESTRICTED' && !user && (
                  <Button type="button" variant="outline" onClick={() => onBackToApp('phase4')}>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Sign In as Employer' : 'تسجيل دخول كصاحب عمل'}</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <article className="space-y-6">
            {/* Hero Profile Card */}
            <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              {/* Colorful Cover Banner */}
              <div
                className={`relative h-40 sm:h-52 ${activeTheme.bannerGradientClass} overflow-hidden`}
              >
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <defs>
                    <pattern
                      id="cv-grid-pattern"
                      width="36"
                      height="36"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 36 0 L 0 0 0 36"
                        fill="none"
                        stroke="white"
                        strokeWidth="0.75"
                      />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#cv-grid-pattern)" />
                </svg>

                <div className="relative flex h-full items-start justify-between p-4 sm:p-6">
                  <div className="rounded-md bg-black/25 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
                    {lang === 'ar' ? activeTheme.nameAr : activeTheme.nameEn}
                  </div>

                  <div className="flex items-center gap-2 print:hidden">
                    {isOwner && profile.privacy !== 'PUBLIC' && (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/90 px-2.5 py-1 text-xs font-semibold text-slate-950">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {profile.privacy === 'EMPLOYERS_ONLY'
                            ? lang === 'en'
                              ? 'Employers Only'
                              : 'لأصحاب العمل فقط'
                            : lang === 'en'
                              ? 'Hidden Draft (Owner Preview)'
                              : 'مسودة مخفية (معاينة المالك)'}
                        </span>
                      </span>
                    )}
                    {profile.privacy === 'PUBLIC' && (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-black/25 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs">
                        <Globe className="h-3 w-3" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Public LinkedIn CV' : 'سيرة عامة قابلة للمشاركة'}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Avatar & Identity Header */}
              <div className="px-5 pb-6 sm:px-8 sm:pb-8">
                <div className="-mt-14 flex flex-wrap items-end justify-between gap-4 sm:-mt-16">
                  <div className="relative">
                    {safeAvatarUrl ? (
                      <img
                        src={safeAvatarUrl}
                        alt={profile.displayName}
                        referrerPolicy="no-referrer"
                        className="h-28 w-28 rounded-2xl border-4 border-card bg-card object-cover shadow-md sm:h-32 sm:w-32"
                      />
                    ) : (
                      <div
                        className={`flex h-28 w-28 items-center justify-center rounded-2xl border-4 border-card font-display text-3xl font-bold shadow-md sm:h-32 sm:w-32 ${activeTheme.avatarRingBgClass}`}
                      >
                        {getInitialsFromName(profile.displayName)}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 print:hidden">
                    {isOwner && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onBackToApp('phase6')}
                        className="whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Edit in CV Studio' : 'تعديل في استوديو السيرة'}</span>
                      </Button>
                    )}

                    {isEmployerOrAdmin && !isOwner && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onBackToApp('phase7')}
                        className="whitespace-nowrap shrink-0"
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Open Talent Pipeline' : 'فتح لوحة المواهب'}</span>
                      </Button>
                    )}

                    {safeLinkedinUrl && (
                      <a
                        href={safeLinkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
                      >
                        <Linkedin className="h-3.5 w-3.5 text-[#0A66C2]" aria-hidden="true" />
                        <span>LinkedIn</span>
                        <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </a>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyProfileUrl()}
                      className="whitespace-nowrap shrink-0"
                    >
                      {copiedUrl ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {copiedUrl
                          ? lang === 'en'
                            ? 'Copied URL'
                            : 'تم النسخ'
                          : lang === 'en'
                            ? 'Copy Profile Link'
                            : 'نسخ رابط الملف'}
                      </span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      onClick={handleDownloadPdf}
                      className={`border-0 whitespace-nowrap shrink-0 ${activeTheme.accentBgClass}`}
                    >
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Download PDF CV' : 'تنزيل السيرة PDF'}</span>
                    </Button>
                  </div>
                </div>

                {/* Candidate Identity & Unboxed Metadata Strip */}
                <div className="mt-5 space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                        {profile.displayName}
                      </h1>
                      {(profile.jobTitle || profile.headline) && (
                        <p className={`mt-1 text-base font-semibold sm:text-lg ${activeTheme.accentTextClass}`}>
                          {profile.jobTitle || profile.headline}
                        </p>
                      )}
                    </div>
                  </div>

                  {profile.jobTitle && profile.headline && (
                    <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                      {profile.headline}
                    </p>
                  )}

                  {/* Zero-pill typographic metadata strip */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-1 text-xs font-medium text-muted-foreground sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 text-foreground">
                      <MapPin className={`h-3.5 w-3.5 ${activeTheme.accentTextClass}`} aria-hidden="true" />
                      <span>{profile.city}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{getSpecializationLabel(profile.specialization, lang)}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-foreground">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      <span>
                        {profile.yearsExperience}{' '}
                        {lang === 'en' ? 'yrs experience' : 'سنوات خبرة'}
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${activeTheme.accentTextClass}`}>
                      {AVAILABILITY_LABELS[profile.availability]?.[lang] || profile.availability}
                    </span>
                    {profile.willingToRelocate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'en' ? 'Open to Relocation' : 'متاح للانتقال'}</span>
                      </>
                    )}
                    {profile.remoteSiteOk && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'en' ? 'Remote Site OK' : 'مواقع نائية OK'}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Main 2-Column CV Canvas */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left Main Column */}
              <div className="space-y-6 lg:col-span-8">
                {/* About / Summary */}
                <section className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-7">
                  <div className="mb-4">
                    <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
                      {lang === 'en' ? 'About & Executive Profile' : 'نبذة مهنية وملخص تنفيذي'}
                    </h2>
                    <div className={`mt-1.5 h-0.5 w-12 rounded-full ${activeTheme.sectionRuleClass}`} />
                  </div>
                  <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                    {profile.summary?.trim()
                      ? profile.summary
                      : lang === 'en'
                        ? `${profile.displayName} is a ${
                            profile.jobTitle || getSpecializationLabel(profile.specialization, 'en')
                          } based in ${profile.city} with ${
                            profile.yearsExperience
                          }+ years of specialized industry experience. ${profile.headline}`
                        : `${profile.displayName} — ${
                            profile.jobTitle || getSpecializationLabel(profile.specialization, 'ar')
                          } مقيم في ${profile.city} بخبرة تمتد لأكثر من ${
                            profile.yearsExperience
                          } سنوات في المجال. ${profile.headline}`}
                  </p>
                </section>

                {/* Experience Timeline */}
                {(structuredExperiences.length > 0 || fallbackExperienceBlocks.length > 0) && (
                  <section className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-7">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
                          {lang === 'en' ? 'Professional Experience' : 'الخبرة العملية والمسار المهني'}
                        </h2>
                        <div className={`mt-1.5 h-0.5 w-12 rounded-full ${activeTheme.sectionRuleClass}`} />
                      </div>
                      <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                        {structuredExperiences.length > 0
                          ? `${structuredExperiences.length} ${lang === 'en' ? 'Roles' : 'مناصب'}`
                          : `${fallbackExperienceBlocks.length} ${lang === 'en' ? 'Roles' : 'مناصب'}`}
                      </span>
                    </div>

                    {structuredExperiences.length > 0 ? (
                      <div className="relative space-y-6 before:absolute before:bottom-2 before:start-2.5 before:top-2 before:w-px before:bg-border">
                        {structuredExperiences.map((entry, idx) => (
                          <div key={`${entry.jobTitle}-${entry.company}-${idx}`} className="relative ps-8">
                            <span
                              aria-hidden="true"
                              className={`absolute start-1 top-1.5 h-3 w-3 rounded-xs ring-4 ${activeTheme.timelineMarkerClass}`}
                            />
                            <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-4">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <div>
                                  <h3 className="font-display text-base font-bold text-foreground">
                                    {entry.jobTitle || (lang === 'en' ? 'Project Role' : 'دور وظيفي')}
                                  </h3>
                                  {entry.company && (
                                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>{entry.company}</span>
                                    </p>
                                  )}
                                </div>
                                {(entry.startDate || entry.endDate) && (
                                  <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
                                    {[entry.startDate, entry.endDate].filter(Boolean).join(' – ')}
                                  </span>
                                )}
                              </div>

                              {entry.responsibilities && (
                                <div className="pt-1 text-sm leading-relaxed text-muted-foreground">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-foreground">
                                    {lang === 'en' ? 'Key Responsibilities' : 'المسؤوليات الرئيسية'}
                                  </p>
                                  <p className="mt-1 whitespace-pre-line">{entry.responsibilities}</p>
                                </div>
                              )}

                              {entry.achievements && (
                                <div
                                  className={`rounded-lg border p-3 text-sm leading-relaxed ${activeTheme.accentSoftSurfaceClass}`}
                                >
                                  <p className={`text-xs font-semibold uppercase tracking-wide ${activeTheme.accentTextClass}`}>
                                    {lang === 'en' ? 'Measurable Achievements' : 'الإنجازات والنتائج'}
                                  </p>
                                  <p className="mt-1 whitespace-pre-line text-foreground">
                                    {entry.achievements}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="relative space-y-5 before:absolute before:bottom-2 before:start-2.5 before:top-2 before:w-px before:bg-border">
                        {fallbackExperienceBlocks.map((block, idx) => (
                          <div key={`${block.header}-${idx}`} className="relative ps-8">
                            <span
                              aria-hidden="true"
                              className={`absolute start-1 top-1.5 h-3 w-3 rounded-xs ring-4 ${activeTheme.timelineMarkerClass}`}
                            />
                            <div className="space-y-1.5 rounded-xl border border-border bg-secondary/20 p-4">
                              <h3 className="font-display text-base font-bold text-foreground">
                                {block.header}
                              </h3>
                              {block.details.length > 0 && (
                                <ul className="space-y-1 text-sm leading-relaxed text-muted-foreground">
                                  {block.details.map((line, lineIdx) => (
                                    <li key={lineIdx}>{line}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Education, Certifications & BuildHire Assessment Credentials */}
                {(educationItems.length > 0 ||
                  certifications.length > 0 ||
                  certificates.length > 0) && (
                  <section className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-7">
                    <div className="mb-5">
                      <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
                        {lang === 'en' ? 'Education & Credentials' : 'التعليم والشهادات المهنية'}
                      </h2>
                      <div className={`mt-1.5 h-0.5 w-12 rounded-full ${activeTheme.sectionRuleClass}`} />
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                      {educationItems.length > 0 && (
                        <div className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                            <GraduationCap
                              className={`h-4 w-4 ${activeTheme.accentTextClass}`}
                              aria-hidden="true"
                            />
                            <span>{lang === 'en' ? 'Academic Education' : 'المؤهلات الأكاديمية'}</span>
                          </div>
                          <ul className="space-y-2 text-sm leading-relaxed text-foreground">
                            {educationItems.map((edu, idx) => (
                              <li key={idx} className="border-b border-border/60 pb-2 last:border-b-0 last:pb-0">
                                {edu}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {certifications.length > 0 && (
                        <div className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                            <ShieldCheck
                              className={`h-4 w-4 ${activeTheme.accentTextClass}`}
                              aria-hidden="true"
                            />
                            <span>{lang === 'en' ? 'Licenses & Certifications' : 'التراخيص والشهادات'}</span>
                          </div>
                          <ul className="space-y-2 text-sm text-foreground">
                            {certifications.map((cert) => (
                              <li key={cert} className="flex items-start gap-2">
                                <CheckCircle2
                                  className={`mt-0.5 h-4 w-4 shrink-0 ${activeTheme.accentTextClass}`}
                                  aria-hidden="true"
                                />
                                <span>{cert}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {certificates.length > 0 && (
                      <div className="mt-5 space-y-3 border-t border-border pt-5">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                          <Award className={`h-4 w-4 ${activeTheme.accentTextClass}`} aria-hidden="true" />
                          <span>
                            {lang === 'en'
                              ? 'Verified BuildHire Assessment Certificates'
                              : 'شهادات اختبارات BuildHire الموثقة'}
                          </span>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {certificates.map((cert) => (
                            <div
                              key={cert.id}
                              className={`rounded-xl border p-3.5 ${activeTheme.accentSoftSurfaceClass}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-bold text-foreground">{cert.trackTitle}</p>
                                <span className={`font-mono text-xs font-bold tabular-nums ${activeTheme.accentTextClass}`}>
                                  {cert.scorePercent}%
                                </span>
                              </div>
                              <p className="mt-1 font-mono text-[11px] text-muted-foreground tabular-nums">
                                {cert.cefrLevel ? `CEFR ${cert.cefrLevel} · ` : ''}
                                ID: {cert.verificationCode}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* Right Sidebar */}
              <aside className="space-y-6 lg:col-span-4">
                {/* Shareable Custom Profile URL Card */}
                <section className="rounded-2xl border border-border bg-card p-5 shadow-xs print:hidden">
                  <div className="flex items-center gap-2">
                    <Share2 className={`h-4 w-4 ${activeTheme.accentTextClass}`} aria-hidden="true" />
                    <h2 className="font-display text-sm font-bold text-foreground">
                      {lang === 'en' ? 'Public Profile URL' : 'رابط الملف الشخصي العام'}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {lang === 'en'
                      ? 'Direct CV link ready for LinkedIn, WhatsApp, or job applications.'
                      : 'رابط سيرة ذاتية مباشر جاهز للمشاركة عبر لينكدإن وواتساب.'}
                  </p>

                  <div className="mt-3 rounded-lg border border-border bg-secondary/40 px-3 py-2 font-mono text-[11px] text-foreground break-all select-all">
                    {canonicalUrl}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyProfileUrl()}
                      className="flex-1 whitespace-nowrap"
                    >
                      {copiedUrl ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedUrl ? (lang === 'en' ? 'Copied' : 'تم النسخ') : lang === 'en' ? 'Copy Link' : 'نسخ الرابط'}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleDownloadPdf}
                      className={`flex-1 border-0 whitespace-nowrap ${activeTheme.accentBgClass}`}
                    >
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'PDF CV' : 'تنزيل PDF'}</span>
                    </Button>
                  </div>

                  {shareLinks && (
                    <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-border pt-3 text-center text-[11px] font-medium">
                      <a
                        href={shareLinks.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-border bg-secondary/40 py-1.5 text-foreground hover:bg-secondary"
                      >
                        LinkedIn
                      </a>
                      <a
                        href={shareLinks.whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-border bg-secondary/40 py-1.5 text-foreground hover:bg-secondary"
                      >
                        WhatsApp
                      </a>
                      <a
                        href={shareLinks.x}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-border bg-secondary/40 py-1.5 text-foreground hover:bg-secondary"
                      >
                        X
                      </a>
                      <a
                        href={shareLinks.facebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-border bg-secondary/40 py-1.5 text-foreground hover:bg-secondary"
                      >
                        Facebook
                      </a>
                    </div>
                  )}
                </section>

                {/* Career Snapshot & Site Logistics */}
                <section className="rounded-2xl border border-border bg-card p-5 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-foreground">
                      {lang === 'en' ? 'Career Snapshot' : 'ملخص الجاهزية والعمل'}
                    </h2>
                    <span className={`font-mono text-xs font-bold tabular-nums ${activeTheme.accentTextClass}`}>
                      {profile.completenessScore}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={`h-full transition-all duration-300 ${activeTheme.accentProgressBarClass}`}
                      style={{ width: `${Math.max(8, Math.min(100, profile.completenessScore))}%` }}
                    />
                  </div>

                  <dl className="mt-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                      <dt className="text-muted-foreground">
                        {lang === 'en' ? 'Specialization' : 'التخصص'}
                      </dt>
                      <dd className="text-end font-semibold text-foreground">
                        {getSpecializationLabel(profile.specialization, lang)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                      <dt className="text-muted-foreground">
                        {lang === 'en' ? 'Experience' : 'سنوات الخبرة'}
                      </dt>
                      <dd className="font-mono font-semibold text-foreground tabular-nums">
                        {profile.yearsExperience} {lang === 'en' ? 'years' : 'سنوات'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                      <dt className="text-muted-foreground">
                        {lang === 'en' ? 'Availability' : 'التوافر'}
                      </dt>
                      <dd className="font-semibold text-foreground">
                        {AVAILABILITY_LABELS[profile.availability]?.[lang] || profile.availability}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                      <dt className="text-muted-foreground">
                        {lang === 'en' ? 'Relocation' : 'الانتقال لمشاريع أخرى'}
                      </dt>
                      <dd className="font-semibold text-foreground">
                        {profile.willingToRelocate
                          ? lang === 'en'
                            ? 'Yes'
                            : 'متاح'
                          : lang === 'en'
                            ? 'Local only'
                            : 'محلي فقط'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                      <dt className="text-muted-foreground">
                        {lang === 'en' ? 'Remote Site / Camp' : 'العمل بالمواقع النائية'}
                      </dt>
                      <dd className="font-semibold text-foreground">
                        {profile.remoteSiteOk ? (lang === 'en' ? 'Yes' : 'نعم') : lang === 'en' ? 'No' : 'لا'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">
                        {lang === 'en' ? 'Shift Rotation' : 'نظام الورديات'}
                      </dt>
                      <dd className="font-semibold text-foreground">
                        {profile.shiftWorkOk ? (lang === 'en' ? 'Yes' : 'نعم') : lang === 'en' ? 'Daytime' : 'صباحي'}
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Categorized Skills Matrix (Zero-pill crisp boxes) */}
                {(coreCompetencies.length > 0 ||
                  technicalSkills.length > 0 ||
                  computerSkills.length > 0 ||
                  softSkills.length > 0 ||
                  languages.length > 0 ||
                  generalSkills.length > 0) && (
                  <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs">
                    <div>
                      <h2 className="font-display text-sm font-bold text-foreground">
                        {lang === 'en' ? 'Skills & Competencies' : 'المهارات والكفاءات'}
                      </h2>
                      <div className={`mt-1.5 h-0.5 w-10 rounded-full ${activeTheme.sectionRuleClass}`} />
                    </div>

                    {coreCompetencies.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {lang === 'en' ? 'Core Competencies' : 'الكفاءات الأساسية'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {coreCompetencies.map((item) => (
                            <span
                              key={item}
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${activeTheme.matrixItemClass}`}
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {technicalSkills.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {lang === 'en' ? 'Technical Skills' : 'المهارات التقنية'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {technicalSkills.map((item) => (
                            <span
                              key={item}
                              className="rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs font-medium text-foreground"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {computerSkills.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {lang === 'en' ? 'Software & Systems' : 'البرامج والحاسوب'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {computerSkills.map((item) => (
                            <span
                              key={item}
                              className="rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs font-medium text-foreground"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {softSkills.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {lang === 'en' ? 'Leadership & Soft Skills' : 'المهارات القيادية والشخصية'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {softSkills.map((item) => (
                            <span
                              key={item}
                              className="rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs font-medium text-foreground"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {languages.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {lang === 'en' ? 'Languages' : 'اللغات'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {languages.map((item) => (
                            <span
                              key={item}
                              className="rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs font-medium text-foreground"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {coreCompetencies.length === 0 &&
                      technicalSkills.length === 0 &&
                      computerSkills.length === 0 &&
                      softSkills.length === 0 &&
                      generalSkills.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {generalSkills.map((item) => (
                              <span
                                key={item}
                                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${activeTheme.matrixItemClass}`}
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </section>
                )}

                {/* Contact Card (Owner PII shown ONLY to owner; visitors see protected BuildHire CTA) */}
                <section className={`rounded-2xl border p-5 ${activeTheme.accentSoftSurfaceClass}`}>
                  <div className="flex items-center gap-2">
                    <UserCheck className={`h-4 w-4 ${activeTheme.accentTextClass}`} aria-hidden="true" />
                    <h2 className="font-display text-sm font-bold text-foreground">
                      {lang === 'en' ? 'Connect & Hire' : 'التواصل والتوظيف'}
                    </h2>
                  </div>

                  {isOwner && ownerContact ? (
                    <div className="mt-3 space-y-2 text-xs text-foreground">
                      <p className="text-[11px] text-muted-foreground">
                        {lang === 'en'
                          ? 'Only visible to you as profile owner (private contact isolation active).'
                          : 'مرئية لك فقط كمالك للملف (حماية البيانات الشخصية مفعّلة).'}
                      </p>
                      {ownerContact.email && (
                        <div className="flex items-center gap-2">
                          <Mail className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                          <span>{ownerContact.email}</span>
                        </div>
                      )}
                      {ownerContact.phone && (
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                          <span>{ownerContact.phone}</span>
                        </div>
                      )}
                      {ownerContact.phone2 && (
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                          <span>{ownerContact.phone2}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-3 text-xs text-muted-foreground">
                      <p className="leading-relaxed">
                        {lang === 'en'
                          ? `Verified employers can invite or message ${profile.displayName} directly inside ${siteTitle} without exposing private phone numbers.`
                          : `يمكن لأصحاب العمل المعتمدين دعوة أو مراسلة ${profile.displayName} مباشرة عبر ${siteTitle} مع حماية بيانات الاتصال الخاصة.`}
                      </p>
                      {safeLinkedinUrl && (
                        <a
                          href={safeLinkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
                        >
                          <Linkedin className="h-3.5 w-3.5 text-[#0A66C2]" aria-hidden="true" />
                          <span>{lang === 'en' ? 'View LinkedIn Profile' : 'زيارة حساب لينكدإن'}</span>
                          <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </a>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onBackToApp(isEmployerOrAdmin ? 'phase7' : 'phase4')}
                        className={`w-full border-0 ${activeTheme.accentBgClass}`}
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isEmployerOrAdmin
                            ? lang === 'en'
                              ? 'Invite or Message Candidate'
                              : 'دعوة أو مراسلة المرشح'
                            : lang === 'en'
                              ? 'Employer Sign In to Connect'
                              : 'دخول صاحب العمل للتواصل'}
                        </span>
                      </Button>
                    </div>
                  )}
                </section>
              </aside>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
