import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Briefcase,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCheck,
  FileDown,
  FilePlus2,
  Gauge,
  Globe,
  Linkedin,
  Loader2,
  Palette,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { SEED_JOBS } from '../../db/seedData';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import {
  getSeekerProfile,
  getUserPrivateContact,
  saveSeekerProfile,
  saveUserPrivateContact,
  type ProfilePrivacy,
  type SeekerProfileDoc,
  type SpecializationTrack,
} from '../../lib/firebase';
import {
  generateBrandedResumePdf,
  getResumeTemplate,
  RESUME_TEMPLATES,
  resolveResumeTemplateId,
} from '../../lib/resumePdf';
import {
  computeDetailedProfileCompleteness,
  createEmptyExperienceEntry,
  formatStructuredExperienceText,
  mergeSkillsSummaryText,
  parseExperienceTextToEntries,
  resizeImageFileToProfileDataUrl,
  sanitizeExperienceEntries,
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
  type StructuredExperienceEntry,
} from '../../lib/resumeProfileBuilder';
import {
  mergeLinkedInOAuthIntoResumeDraft,
  type MappedLinkedInBuilderData,
} from '../../lib/linkedinOAuthMapper';
import {
  analyzeAtsViaApi,
  fetchAiExtractionStatus,
  fetchLinkedInOAuthImportViaApi,
  getLinkedInOAuthUrlViaApi,
  saveResumeVersion,
  type AtsAnalysisResult,
  type ResumeVersionDoc,
  type ResumeVersionInput,
} from '../../lib/resumesApi';
import {
  buildPublicProfileUrl,
  dispatchOpenPublicProfile,
  generateDefaultProfileSlug,
  PUBLIC_PROFILE_THEMES,
  resolveEffectiveProfileSlug,
  resolvePublicProfileThemeId,
  sanitizeCustomProfileSlug,
  type PublicProfileThemeId,
} from '../../lib/publicProfile';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';
import { ResumePdfPreviewDialog } from './ResumePdfPreviewDialog';

interface ResumeBuilderAtsProps {
  lang: Lang;
  selectedResume: ResumeVersionInput | ResumeVersionDoc | null;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onSavedVersion: (saved: ResumeVersionDoc) => void;
}

const DEFAULT_EXPERIENCE_ENTRIES: StructuredExperienceEntry[] = [
  {
    jobTitle: 'Site HSE Officer',
    company: 'Apex Industrial Builders',
    startDate: 'Jan 2021',
    endDate: 'Present',
    responsibilities:
      'Conducted daily hazard inspections for 320+ site crew, reviewed crane lift plans, and enforced permit-to-work systems across industrial zones.',
    achievements:
      'Maintained zero lost-time injuries (LTI) over 1.2M man-hours and improved toolbox audit compliance from 82% to 98%.',
  },
];

const DEFAULT_DRAFT: ResumeVersionInput = {
  versionName: 'Detailed Construction Profile CV',
  fileName: 'manual-profile-cv.txt',
  mimeType: 'text/plain',
  fileSizeBytes: 1800,
  virusScanStatus: 'CLEAN',
  isPrimary: true,
  fullName: 'Tariq El-Mansoury',
  jobTitle: 'Senior HSE Safety Officer',
  profileImageUrl: '',
  email: 'tariq.mansoury@buildhire.example',
  phone: '+20 100 555 0148',
  phone2: '+20 111 440 2910',
  city: 'New Cairo, Egypt',
  linkedinUrl: 'https://www.linkedin.com/in/tariq-mansoury-hse',
  headline: 'HSE Safety Officer · NEBOSH IGC & OSHA 30 · Zero-LTI Mega-Projects',
  specialization: 'SAFETY_HSE',
  yearsExperience: 6,
  summary:
    'Construction HSE Officer with 6 years managing site safety audits, toolbox talks, crane lift plans, and permit-to-work systems across industrial and civil mega-projects.',
  coreCompetenciesText:
    'HSE Site Audits, Risk Assessment (JSA/TRA), Permit-to-Work (PTW), Heavy Crane Lift Plans, Incident Root-Cause Investigation, OSHA & ISO 45001 Compliance',
  skillsText:
    'HSE Site Audits, Risk Assessment (JSA/TRA), Permit-to-Work (PTW), Heavy Crane Lift Plans, AutoCAD Site Plans, MS Excel Reporting, Incident Investigation',
  languagesText: 'Arabic (Native), English (Fluent)',
  computerSkillsText: 'MS Office 365, Excel Safety Dashboards, PowerBI, AutoCAD Viewer',
  softSkillsText: 'Safety Leadership, Crew Coaching, Crisis Communication, Stakeholder Alignment',
  technicalSkillsText: 'ISO 45001 Auditing, Scaffolding Inspection, Confined Space Entry, LOTO',
  certificationsText: 'NEBOSH IGC, OSHA 30-Hour Construction Safety, First Aid & Fire Marshal',
  experienceEntries: DEFAULT_EXPERIENCE_ENTRIES,
  experienceText: formatStructuredExperienceText(DEFAULT_EXPERIENCE_ENTRIES),
  educationText: 'B.Sc. Environmental & Occupational Safety · Cairo University · 2018',
  atsScore: 0,
  templateId: 'BRANDED',
};

function createBlankDraft(userDisplayName?: string | null, userEmail?: string | null): ResumeVersionInput {
  return {
    versionName: 'My Detailed Profile Resume',
    fileName: 'manual-profile-cv.txt',
    mimeType: 'text/plain',
    fileSizeBytes: 1200,
    virusScanStatus: 'CLEAN',
    isPrimary: true,
    fullName: (userDisplayName || '').trim(),
    jobTitle: '',
    profileImageUrl: '',
    email: (userEmail || '').trim(),
    phone: '',
    phone2: '',
    city: '',
    linkedinUrl: '',
    headline: '',
    specialization: 'SITE_ENGINEERING',
    yearsExperience: 0,
    summary: '',
    coreCompetenciesText: '',
    skillsText: '',
    languagesText: '',
    computerSkillsText: '',
    softSkillsText: '',
    technicalSkillsText: '',
    certificationsText: '',
    experienceEntries: [createEmptyExperienceEntry()],
    experienceText: '',
    educationText: '',
    atsScore: 0,
    templateId: 'BRANDED',
  };
}

export function ResumeBuilderAts({
  lang,
  selectedResume,
  onPushToast,
  onSavedVersion,
}: ResumeBuilderAtsProps) {
  const { user, userDoc } = useAuth();
  const { dropdowns } = useSiteConfig();
  const visibleSpecializations = useMemo(
    () => getVisibleDropdownOptions(dropdowns.specializations),
    [dropdowns.specializations]
  );

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState<ResumeVersionInput>(DEFAULT_DRAFT);
  const [experienceEntries, setExperienceEntries] = useState<StructuredExperienceEntry[]>(
    DEFAULT_EXPERIENCE_ENTRIES
  );
  const [profilePrivacy, setProfilePrivacy] = useState<ProfilePrivacy>('EMPLOYERS_ONLY');
  const [profileSlug, setProfileSlug] = useState<string>('');
  const [profileThemeId, setProfileThemeId] = useState<PublicProfileThemeId>('cobalt-horizon');
  const [existingProfile, setExistingProfile] = useState<SeekerProfileDoc | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [hydratedUid, setHydratedUid] = useState<string | null>(null);

  const [selectedJobId, setSelectedJobId] = useState<string>(SEED_JOBS[3]?.id || SEED_JOBS[0].id);
  const [customJobTitle, setCustomJobTitle] = useState('');
  const [customRequirements, setCustomRequirements] = useState('');

  const [runningAts, setRunningAts] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [settingProfile, setSettingProfile] = useState(false);
  const [previewPdfOpen, setPreviewPdfOpen] = useState(false);
  const [atsResult, setAtsResult] = useState<AtsAnalysisResult | null>(null);
  const [atsError, setAtsError] = useState<string | null>(null);

  const [linkingLinkedIn, setLinkingLinkedIn] = useState(false);
  const [linkedInConfigured, setLinkedInConfigured] = useState<boolean | null>(null);
  const [linkedInCallbackUri, setLinkedInCallbackUri] = useState('');
  const [linkedInOAuthError, setLinkedInOAuthError] = useState<string | null>(null);
  const [pendingPopupUrl, setPendingPopupUrl] = useState<string | null>(null);
  const [lastLinkedInImport, setLastLinkedInImport] =
    useState<MappedLinkedInBuilderData | null>(null);

  useEffect(() => {
    let active = true;
    void fetchAiExtractionStatus().then((status) => {
      if (!active) return;
      setLinkedInConfigured(status.linkedinOAuthConfigured);
      setLinkedInCallbackUri(status.linkedinRedirectUri);
    });
    return () => {
      active = false;
    };
  }, []);

  const popupPollTimerRef = useRef<number | null>(null);
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    return () => {
      if (popupPollTimerRef.current !== null) {
        window.clearInterval(popupPollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const clearPopupWatcher = () => {
      if (popupPollTimerRef.current !== null) {
        window.clearInterval(popupPollTimerRef.current);
        popupPollTimerRef.current = null;
      }
    };

    const handleOAuthMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const allowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:');
      if (!allowedOrigin) return;

      const data = event.data as
        | { type?: string; importSessionId?: string; error?: string }
        | undefined;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'LINKEDIN_OAUTH_ERROR') {
        clearPopupWatcher();
        setLinkingLinkedIn(false);
        setPendingPopupUrl(null);
        const errText = data.error || 'LinkedIn authentication was cancelled or declined.';
        setLinkedInOAuthError(errText);
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'LinkedIn Import Cancelled' : 'تم إلغاء الاتصال بلينكدإن',
          message: errText,
        });
        return;
      }

      if (data.type === 'LINKEDIN_OAUTH_SUCCESS' && data.importSessionId) {
        clearPopupWatcher();
        const sessionId = data.importSessionId;
        setPendingPopupUrl(null);
        setLinkedInOAuthError(null);
        setLinkingLinkedIn(true);

        void fetchLinkedInOAuthImportViaApi(sessionId)
          .then((imported) => {
            const { nextDraft, nextExperienceEntries } = mergeLinkedInOAuthIntoResumeDraft(
              draftRef.current,
              imported
            );
            setExperienceEntries(nextExperienceEntries);
            setDraft(nextDraft);
            setLastLinkedInImport(imported);
            setAtsResult(null);
            onPushToast({
              tone: 'success',
              title:
                lang === 'en'
                  ? 'LinkedIn Profile Imported to Builder'
                  : 'تم استيراد بيانات لينكدإن إلى المنشئ',
              message:
                imported.importedFields.length > 0
                  ? imported.importedFields.join(' · ')
                  : imported.fullName || 'LinkedIn Connected',
            });
          })
          .catch((err) => {
            const msg =
              err instanceof Error ? err.message : 'Unable to fetch LinkedIn profile data.';
            setLinkedInOAuthError(msg);
            onPushToast({
              tone: 'warning',
              title: lang === 'en' ? 'LinkedIn Import Failed' : 'فشل استيراد بيانات لينكدإن',
              message: msg,
            });
          })
          .finally(() => {
            setLinkingLinkedIn(false);
          });
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [lang, onPushToast]);

  // Sync incoming resume selected from Upload/LinkedIn or Saved List
  useEffect(() => {
    if (!selectedResume) return;
    const parsedEntries =
      selectedResume.experienceEntries && selectedResume.experienceEntries.length > 0
        ? sanitizeExperienceEntries(selectedResume.experienceEntries)
        : parseExperienceTextToEntries(selectedResume.experienceText);

    const nextEntries = parsedEntries.length > 0 ? parsedEntries : [createEmptyExperienceEntry()];
    setExperienceEntries(nextEntries);
    setDraft({
      ...createBlankDraft(userDoc?.displayName || user?.displayName, user?.email),
      ...selectedResume,
      experienceEntries: nextEntries,
      templateId: resolveResumeTemplateId(selectedResume.templateId),
    });
    setAtsResult(null);
    setAtsError(null);
  }, [selectedResume, userDoc?.displayName, user?.displayName, user?.email]);

  // Hydrate user's existing Detailed Profile & private contact numbers when signed in
  useEffect(() => {
    if (!user?.uid) {
      setExistingProfile(null);
      setHydratedUid(null);
      return;
    }
    if (hydratedUid === user.uid) return;

    let active = true;
    Promise.all([
      getSeekerProfile(user.uid).catch(() => null),
      getUserPrivateContact(user.uid).catch(() => null),
    ]).then(([profile, priv]) => {
      if (!active) return;
      setHydratedUid(user.uid);
      if (profile) {
        setExistingProfile(profile);
        setProfilePrivacy(profile.privacy || 'EMPLOYERS_ONLY');
        setProfileSlug(
          profile.profileSlug || generateDefaultProfileSlug(profile.displayName, user.uid)
        );
        setProfileThemeId(resolvePublicProfileThemeId(profile.profileThemeId));
      } else {
        setProfileSlug(
          generateDefaultProfileSlug(userDoc?.displayName || user.displayName || '', user.uid)
        );
      }

      // Only populate builder automatically if user hasn't picked a saved/parsed CV
      if (!selectedResume && profile) {
        const entries =
          profile.experienceEntries && profile.experienceEntries.length > 0
            ? sanitizeExperienceEntries(profile.experienceEntries)
            : parseExperienceTextToEntries(profile.experienceText);
        const safeEntries = entries.length > 0 ? entries : [createEmptyExperienceEntry()];

        setExperienceEntries(safeEntries);
        setDraft((prev) => ({
          ...prev,
          id: profile.detailedResumeId || prev.id,
          versionName: profile.detailedResumeId ? prev.versionName : 'Detailed Profile Resume',
          fullName: profile.displayName || userDoc?.displayName || user.displayName || prev.fullName,
          jobTitle: profile.jobTitle ?? prev.jobTitle,
          profileImageUrl: profile.profileImageUrl ?? '',
          headline: profile.headline || prev.headline,
          city: profile.city || prev.city,
          specialization: profile.specialization || prev.specialization,
          yearsExperience: profile.yearsExperience ?? prev.yearsExperience,
          linkedinUrl: profile.linkedinUrl ?? '',
          email: priv?.email || user.email || prev.email,
          phone: priv?.phone ?? '',
          phone2: priv?.phone2 ?? '',
          summary: profile.summary ?? '',
          coreCompetenciesText: profile.coreCompetenciesText ?? '',
          skillsText: profile.skillsText || '',
          languagesText: profile.languagesText ?? '',
          computerSkillsText: profile.computerSkillsText ?? '',
          softSkillsText: profile.softSkillsText ?? '',
          technicalSkillsText: profile.technicalSkillsText ?? '',
          certificationsText: profile.certificationsText ?? '',
          educationText: profile.educationText ?? '',
          experienceEntries: safeEntries,
          experienceText:
            profile.experienceText || formatStructuredExperienceText(safeEntries),
          templateId: resolveResumeTemplateId(profile.resumeTemplateId || prev.templateId),
        }));
      } else if (!selectedResume && priv) {
        setDraft((prev) => ({
          ...prev,
          fullName: userDoc?.displayName || user.displayName || prev.fullName,
          email: priv.email || user.email || prev.email,
          phone: priv.phone || prev.phone,
          phone2: priv.phone2 || prev.phone2,
        }));
      }
    });

    return () => {
      active = false;
    };
  }, [user?.uid, user?.displayName, user?.email, userDoc?.displayName, hydratedUid, selectedResume]);

  const syncExperienceState = (nextEntries: StructuredExperienceEntry[]) => {
    setExperienceEntries(nextEntries);
    const cleanEntries = sanitizeExperienceEntries(nextEntries);
    const derivedText = formatStructuredExperienceText(cleanEntries);
    setDraft((prev) => ({
      ...prev,
      experienceEntries: cleanEntries,
      experienceText: derivedText,
    }));
  };

  const updateExperienceEntry = (
    index: number,
    field: keyof StructuredExperienceEntry,
    value: string
  ) => {
    const next = experienceEntries.map((item, i) =>
      i === index ? { ...item, [field]: value } : item
    );
    syncExperienceState(next);
  };

  const handleAddExperienceEntry = () => {
    if (experienceEntries.length >= 15) return;
    syncExperienceState([...experienceEntries, createEmptyExperienceEntry()]);
  };

  const handleRemoveExperienceEntry = (index: number) => {
    if (experienceEntries.length <= 1) {
      syncExperienceState([createEmptyExperienceEntry()]);
      return;
    }
    syncExperienceState(experienceEntries.filter((_, i) => i !== index));
  };

  const updateDraftField = <K extends keyof ResumeVersionInput>(
    field: K,
    value: ResumeVersionInput[K]
  ) => {
    setDraft((prev) => {
      const next = { ...prev, [field]: value };
      if (
        field === 'coreCompetenciesText' ||
        field === 'technicalSkillsText' ||
        field === 'computerSkillsText' ||
        field === 'softSkillsText'
      ) {
        const merged = mergeSkillsSummaryText({
          coreCompetenciesText: next.coreCompetenciesText,
          technicalSkillsText: next.technicalSkillsText,
          computerSkillsText: next.computerSkillsText,
          softSkillsText: next.softSkillsText,
        });
        if (merged) {
          next.skillsText = merged;
        }
      }
      return next;
    });
  };

  const handleProfilePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeImageFileToProfileDataUrl(file);
      updateDraftField('profileImageUrl', dataUrl);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Profile Image Ready' : 'تم تجهيز الصورة الشخصية',
        message: lang === 'en' ? 'Optimized for CV PDF & detailed profile.' : 'تم تحسين الصورة للسيرة والملف الشخصي.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Photo Upload Failed' : 'فشل رفع الصورة',
        message: err instanceof Error ? err.message : 'Unable to process image.',
      });
    } finally {
      setUploadingPhoto(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const handleStartBlankManual = () => {
    const blank = createBlankDraft(userDoc?.displayName || user?.displayName, user?.email);
    setExperienceEntries([createEmptyExperienceEntry()]);
    setDraft(blank);
    setAtsResult(null);
    setAtsError(null);
  };

  const handleLoadSampleDemo = () => {
    setExperienceEntries(DEFAULT_EXPERIENCE_ENTRIES);
    setDraft(DEFAULT_DRAFT);
    setAtsResult(null);
    setAtsError(null);
  };

  const openLinkedInPopupUrl = (authUrl: string) => {
    if (popupPollTimerRef.current !== null) {
      window.clearInterval(popupPollTimerRef.current);
      popupPollTimerRef.current = null;
    }
    const authWindow = window.open(
      authUrl,
      'linkedin_oauth_popup',
      'width=600,height=700,noopener=false'
    );
    if (!authWindow) {
      setPendingPopupUrl(authUrl);
      setLinkingLinkedIn(false);
      setLinkedInOAuthError(
        lang === 'en'
          ? 'Popup was blocked by your browser. Click "Open LinkedIn Sign-In" below to launch the authorization window.'
          : 'تم حظر النافذة المنبثقة من المتصفح. انقر على "فتح تسجيل دخول لينكدإن" أدناه.'
      );
      return;
    }
    setPendingPopupUrl(null);
    setLinkingLinkedIn(true);
    popupPollTimerRef.current = window.setInterval(() => {
      if (authWindow.closed) {
        if (popupPollTimerRef.current !== null) {
          window.clearInterval(popupPollTimerRef.current);
          popupPollTimerRef.current = null;
        }
        window.setTimeout(() => {
          setLinkingLinkedIn(false);
        }, 450);
      }
    }, 500);
  };

  const handleImportLinkedInOAuth = async () => {
    setLinkedInOAuthError(null);
    setPendingPopupUrl(null);
    setLinkingLinkedIn(true);
    try {
      const { url, redirectUri } = await getLinkedInOAuthUrlViaApi();
      if (redirectUri) setLinkedInCallbackUri(redirectUri);
      openLinkedInPopupUrl(url);
    } catch (err) {
      setLinkingLinkedIn(false);
      const message =
        err instanceof Error ? err.message : 'Unable to start LinkedIn OAuth flow.';
      setLinkedInOAuthError(message);
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'LinkedIn OAuth Setup Needed' : 'يتطلب إعداد ربط لينكدإن',
        message,
      });
    }
  };

  const activeTemplateId = resolveResumeTemplateId(draft.templateId);
  const activeTemplateDef = useMemo(
    () => getResumeTemplate(activeTemplateId),
    [activeTemplateId]
  );

  const activeBenchmarkJob = useMemo(
    () => SEED_JOBS.find((job) => job.id === selectedJobId) || SEED_JOBS[0],
    [selectedJobId]
  );

  const normalizedDraftForExport = useMemo((): ResumeVersionInput => {
    const cleanEntries = sanitizeExperienceEntries(experienceEntries);
    const derivedExpText =
      cleanEntries.length > 0 ? formatStructuredExperienceText(cleanEntries) : draft.experienceText;
    const mergedSkills = mergeSkillsSummaryText({
      skillsText: draft.skillsText,
      coreCompetenciesText: draft.coreCompetenciesText,
      technicalSkillsText: draft.technicalSkillsText,
      computerSkillsText: draft.computerSkillsText,
      softSkillsText: draft.softSkillsText,
    });
    return {
      ...draft,
      experienceEntries: cleanEntries,
      experienceText: derivedExpText,
      skillsText: mergedSkills || draft.skillsText,
      linkedinUrl: sanitizeLinkedinProfileUrl(draft.linkedinUrl) || draft.linkedinUrl,
      profileImageUrl: sanitizeProfileImageUrl(draft.profileImageUrl),
      templateId: activeTemplateId,
    };
  }, [draft, experienceEntries, activeTemplateId]);

  const liveCompleteness = useMemo(
    () =>
      computeDetailedProfileCompleteness({
        fullName: normalizedDraftForExport.fullName,
        jobTitle: normalizedDraftForExport.jobTitle,
        headline: normalizedDraftForExport.headline,
        city: normalizedDraftForExport.city,
        summary: normalizedDraftForExport.summary,
        coreCompetenciesText: normalizedDraftForExport.coreCompetenciesText,
        experienceEntries: normalizedDraftForExport.experienceEntries,
        experienceText: normalizedDraftForExport.experienceText,
        educationText: normalizedDraftForExport.educationText,
        certificationsText: normalizedDraftForExport.certificationsText,
        languagesText: normalizedDraftForExport.languagesText,
        technicalSkillsText: normalizedDraftForExport.technicalSkillsText,
        computerSkillsText: normalizedDraftForExport.computerSkillsText,
        softSkillsText: normalizedDraftForExport.softSkillsText,
        skillsText: normalizedDraftForExport.skillsText,
      }),
    [normalizedDraftForExport]
  );

  const composedResumeText = useMemo(() => {
    return [
      normalizedDraftForExport.fullName,
      normalizedDraftForExport.jobTitle,
      normalizedDraftForExport.headline,
      [
        normalizedDraftForExport.city,
        normalizedDraftForExport.phone,
        normalizedDraftForExport.phone2,
        normalizedDraftForExport.email,
        normalizedDraftForExport.linkedinUrl,
      ]
        .filter(Boolean)
        .join(' · '),
      `Years of Experience: ${normalizedDraftForExport.yearsExperience}`,
      '',
      'PROFESSIONAL SUMMARY',
      normalizedDraftForExport.summary,
      '',
      'CORE COMPETENCIES',
      normalizedDraftForExport.coreCompetenciesText || normalizedDraftForExport.skillsText,
      '',
      'PROFESSIONAL EXPERIENCE',
      normalizedDraftForExport.experienceText,
      '',
      'EDUCATION & CERTIFICATIONS',
      normalizedDraftForExport.educationText,
      normalizedDraftForExport.certificationsText,
      '',
      'LANGUAGES',
      normalizedDraftForExport.languagesText,
      '',
      'TECHNICAL SKILLS',
      normalizedDraftForExport.technicalSkillsText,
      '',
      'COMPUTER SKILLS',
      normalizedDraftForExport.computerSkillsText,
      '',
      'SOFT SKILLS',
      normalizedDraftForExport.softSkillsText,
    ]
      .filter((line) => line !== undefined && line !== '')
      .join('\n');
  }, [normalizedDraftForExport]);

  const handleRunAtsCheck = async () => {
    setRunningAts(true);
    setAtsError(null);

    const targetJobTitle =
      selectedJobId === 'custom'
        ? customJobTitle.trim() || 'Construction Specialist'
        : activeBenchmarkJob.title;
    const targetRequirements =
      selectedJobId === 'custom'
        ? customRequirements.trim()
        : `Company: ${activeBenchmarkJob.companyName}. Location: ${activeBenchmarkJob.siteLocation}, ${activeBenchmarkJob.country}. Level: ${activeBenchmarkJob.experienceLevel}. Required certs: ${activeBenchmarkJob.requiredCerts.join(', ') || 'Role-relevant industry standards'}.`;

    try {
      const { result } = await analyzeAtsViaApi({
        resumeText: composedResumeText,
        targetJobTitle,
        targetRequirements,
      });
      setAtsResult(result);
      setDraft((prev) => ({ ...prev, atsScore: result.atsScore }));

      if (user?.uid && 'id' in normalizedDraftForExport && normalizedDraftForExport.id) {
        const saved = await saveResumeVersion(user.uid, {
          ...normalizedDraftForExport,
          atsScore: result.atsScore,
        });
        onSavedVersion(saved);
      }

      onPushToast({
        tone: result.atsScore >= 75 ? 'success' : 'info',
        title: lang === 'en' ? `ATS Score: ${result.atsScore}/100` : `نتيجة ATS: ${result.atsScore}/100`,
        message: targetJobTitle,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ATS check failed.';
      setAtsError(msg);
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'ATS Check Failed' : 'فشل فحص ATS',
        message: msg,
      });
    } finally {
      setRunningAts(false);
    }
  };

  const handleSaveBuilderDraft = async () => {
    if (!user?.uid) return;
    if (!normalizedDraftForExport.fullName.trim()) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Name Required' : 'الاسم مطلوب',
        message: lang === 'en' ? 'Please enter your full name before saving.' : 'يرجى إدخال الاسم الكامل قبل الحفظ.',
      });
      return;
    }
    setSavingDraft(true);
    try {
      const saved = await saveResumeVersion(user.uid, normalizedDraftForExport);
      setDraft(saved);
      onSavedVersion(saved);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Manual Resume Saved' : 'تم حفظ السيرة الذاتية اليدوية',
        message: `${saved.versionName} · ${lang === 'ar' ? activeTemplateDef.nameAr : activeTemplateDef.nameEn}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save Failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save resume.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSetAsDetailedProfile = async (overrideTemplate?: ReturnType<typeof resolveResumeTemplateId>) => {
    if (!user?.uid) return;
    const chosenTemplate = overrideTemplate ?? activeTemplateId;

    if (!normalizedDraftForExport.fullName.trim()) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Name Required' : 'الاسم مطلوب',
        message: lang === 'en' ? 'Please enter your full name before setting your detailed profile.' : 'يرجى إدخال الاسم الكامل قبل اعتماد الملف الشخصي.',
      });
      return;
    }

    setSettingProfile(true);
    try {
      const resumePayload: ResumeVersionInput = {
        ...normalizedDraftForExport,
        isPrimary: true,
        templateId: chosenTemplate,
      };
      const savedResume = await saveResumeVersion(user.uid, resumePayload);

      await saveUserPrivateContact(user.uid, {
        email: resumePayload.email || user.email || '',
        phone: resumePayload.phone,
        phone2: resumePayload.phone2,
      });

      const nextProfileSlug =
        sanitizeCustomProfileSlug(profileSlug) ||
        sanitizeCustomProfileSlug(existingProfile?.profileSlug) ||
        generateDefaultProfileSlug(resumePayload.fullName, user.uid);

      const savedProfile = await saveSeekerProfile(user.uid, {
        displayName: resumePayload.fullName,
        jobTitle: resumePayload.jobTitle || '',
        headline:
          resumePayload.headline ||
          resumePayload.jobTitle ||
          existingProfile?.headline ||
          'Construction Specialist',
        profileImageUrl: resumePayload.profileImageUrl || '',
        specialization: resumePayload.specialization,
        yearsExperience: resumePayload.yearsExperience,
        city: resumePayload.city || existingProfile?.city || 'Cairo',
        linkedinUrl: sanitizeLinkedinProfileUrl(resumePayload.linkedinUrl),
        availability: existingProfile?.availability || 'IMMEDIATE',
        willingToRelocate: existingProfile?.willingToRelocate ?? true,
        remoteSiteOk: existingProfile?.remoteSiteOk ?? true,
        shiftWorkOk: existingProfile?.shiftWorkOk ?? true,
        privacy: profilePrivacy,
        completenessScore: Math.max(liveCompleteness, 20),
        certificationsText: resumePayload.certificationsText,
        skillsText:
          resumePayload.skillsText ||
          resumePayload.coreCompetenciesText ||
          existingProfile?.skillsText ||
          'Site Supervision',
        summary: resumePayload.summary,
        coreCompetenciesText: resumePayload.coreCompetenciesText || '',
        experienceText: resumePayload.experienceText,
        experienceEntries: resumePayload.experienceEntries || [],
        educationText: resumePayload.educationText,
        languagesText: resumePayload.languagesText || '',
        computerSkillsText: resumePayload.computerSkillsText || '',
        softSkillsText: resumePayload.softSkillsText || '',
        technicalSkillsText: resumePayload.technicalSkillsText || '',
        detailedResumeId: savedResume.id,
        resumeTemplateId: chosenTemplate,
        profileSlug: nextProfileSlug,
        profileThemeId,
      });

      setExistingProfile(savedProfile);
      setProfileSlug(savedProfile.profileSlug || nextProfileSlug);
      setDraft(savedResume);
      onSavedVersion(savedResume);

      onPushToast({
        tone: 'success',
        title:
          lang === 'en'
            ? 'Detailed Profile & Resume Published'
            : 'تم تعيين السيرة كملف شخصي تفصيلي بنجاح',
        message: `${savedProfile.displayName} · ${lang === 'ar' ? getResumeTemplate(chosenTemplate).nameAr : getResumeTemplate(chosenTemplate).nameEn} (${liveCompleteness}%)`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Profile Update Failed' : 'فشل تحديث الملف الشخصي',
        message: err instanceof Error ? err.message : 'Unable to publish detailed profile.',
      });
    } finally {
      setSettingProfile(false);
    }
  };

  const handleExportTxt = () => {
    const blob = new Blob([composedResumeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${normalizedDraftForExport.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'buildhire'}-cv.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFinalizeFromModal = async (template: ReturnType<typeof resolveResumeTemplateId>) => {
    const nextDraft: ResumeVersionInput = {
      ...normalizedDraftForExport,
      templateId: template,
    };
    setDraft(nextDraft);
    if (!user?.uid) {
      setPreviewPdfOpen(false);
      return;
    }
    setSavingDraft(true);
    try {
      const saved = await saveResumeVersion(user.uid, nextDraft);
      setDraft(saved);
      onSavedVersion(saved);
      setPreviewPdfOpen(false);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Resume Finalized & Saved' : 'تم اعتماد وحفظ السيرة الذاتية',
        message: `${saved.versionName} · ${lang === 'ar' ? getResumeTemplate(template).nameAr : getResumeTemplate(template).nameEn}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save Failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save resume.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDownloadBrandedPdf = () => {
    try {
      const result = generateBrandedResumePdf(normalizedDraftForExport, {
        template: activeTemplateId,
        includeAtsBadge: normalizedDraftForExport.atsScore > 0,
        lang,
      });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'PDF Resume Downloaded' : 'تم تنزيل السيرة الذاتية بصيغة PDF',
        message: `${result.filename} · ${lang === 'ar' ? activeTemplateDef.nameAr : activeTemplateDef.nameEn} · ${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'PDF Export Failed' : 'فشل تصدير PDF',
        message: err instanceof Error ? err.message : 'Unable to generate PDF.',
      });
    }
  };

  const isDetailedProfileActive = Boolean(existingProfile?.detailedResumeId);

  return (
    <div id="ats-builder" className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <FileCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'Manual Resume & Detailed Profile Builder'
                  : 'منشئ السيرة الذاتية اليدوي والملف الشخصي التفصيلي'}
              </span>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {isDetailedProfileActive && (
                <StatusMarker tone="verified">
                  <UserCheck className="h-3 w-3" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Detailed Profile Active' : 'ملف تفصيلي نشط'}</span>
                </StatusMarker>
              )}
              <StatusMarker tone={liveCompleteness >= 80 ? 'verified' : 'featured'}>
                {liveCompleteness}%
              </StatusMarker>
              <StatusMarker
                tone={draft.atsScore >= 75 ? 'verified' : draft.atsScore > 0 ? 'urgent' : 'neutral'}
              >
                ATS {draft.atsScore}/100
              </StatusMarker>
            </div>
          </div>

          <CardDescription>
            {lang === 'en'
              ? 'Enter your complete resume manually, pick from 10 A4 templates, export PDF, or publish directly as your Detailed Profile visible to employers.'
              : 'أدخل بيانات سيرتك الذاتية يدوياً بالكامل، اختر من بين 10 قوالب احترافية، صدّر PDF أو اعتمدها كملف شخصي تفصيلي لأصحاب العمل.'}
          </CardDescription>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              disabled={linkingLinkedIn}
              onClick={() => void handleImportLinkedInOAuth()}
              className="whitespace-nowrap shrink-0 bg-[#0A66C2] text-white hover:bg-[#004182]"
            >
              {linkingLinkedIn ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Linkedin className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {linkingLinkedIn
                  ? lang === 'en'
                    ? 'Connecting LinkedIn...'
                    : 'جاري الربط بلينكدإن...'
                  : lang === 'en'
                    ? 'Import via LinkedIn OAuth'
                    : 'استيراد عبر حساب لينكدإن (OAuth)'}
              </span>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleStartBlankManual}>
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Start Blank Manual CV' : 'بدء سيرة يدوية فارغة'}</span>
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={handleLoadSampleDemo}>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Load Sample Data' : 'تحميل نموذج جاهز'}</span>
            </Button>
          </div>

          {linkedInOAuthError && (
            <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground">
              <div className="flex items-start gap-2">
                <ShieldAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-medium">{linkedInOAuthError}</p>
                  {linkedInConfigured === false && linkedInCallbackUri && (
                    <p className="text-[11px] text-muted-foreground break-all">
                      {lang === 'en' ? 'Authorized Redirect URI: ' : 'رابط إعادة التوجيه (Callback URL): '}
                      <code className="rounded bg-card px-1 py-0.5 font-mono text-[11px]">
                        {linkedInCallbackUri}
                      </code>
                    </p>
                  )}
                </div>
              </div>
              {pendingPopupUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openLinkedInPopupUrl(pendingPopupUrl)}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'en' ? 'Open LinkedIn Sign-In' : 'فتح نافذة تسجيل دخول لينكدإن'}
                  </span>
                </Button>
              )}
            </div>
          )}

          {lastLinkedInImport && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-foreground">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  {lang === 'en'
                    ? `Imported from LinkedIn: ${lastLinkedInImport.importedFields.join(', ') || 'Account connected'}`
                    : `تم الاستيراد من لينكدإن: ${lastLinkedInImport.importedFields.join('، ') || 'تم ربط الحساب'}`}
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground">
                {lang === 'en'
                  ? 'Review or complete remaining sections below'
                  : 'راجع أو استكمل الحقول المتبقية أدناه'}
              </span>
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Section 1: Profile Photo & Personal Identity */}
          <section className="space-y-4 rounded-xl border border-border bg-secondary/20 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">
              {lang === 'en' ? '1. Profile Photo & Personal Header' : '1. الصورة الشخصية والبيانات الأساسية'}
            </p>

            {/* Profile Image Upload + URL */}
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-card p-3">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
                {draft.profileImageUrl ? (
                  <img
                    src={sanitizeProfileImageUrl(draft.profileImageUrl)}
                    alt={draft.fullName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => void handleProfilePhotoUpload(e)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingPhoto}
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {uploadingPhoto
                        ? lang === 'en'
                          ? 'Optimizing...'
                          : 'جاري التحسين...'
                        : lang === 'en'
                          ? 'Upload Profile Image'
                          : 'رفع صورة شخصية'}
                    </span>
                  </Button>
                  {draft.profileImageUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => updateDraftField('profileImageUrl', '')}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Remove' : 'حذف'}</span>
                    </Button>
                  )}
                </div>
                <Input
                  id="bld-photo-url"
                  aria-label={lang === 'en' ? 'Profile Image URL (optional)' : 'رابط الصورة الشخصية'}
                  placeholder={
                    lang === 'en'
                      ? 'Or paste public https:// photo URL (JPG/PNG/WebP)'
                      : 'أو الصق رابط صورة عام https://'
                  }
                  value={draft.profileImageUrl?.startsWith('data:image/') ? '' : draft.profileImageUrl || ''}
                  onChange={(e) => updateDraftField('profileImageUrl', e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bld-fullname">{lang === 'en' ? 'Full Name' : 'الاسم الكامل'}</Label>
                <Input
                  id="bld-fullname"
                  placeholder="e.g. Tariq El-Mansoury"
                  value={draft.fullName}
                  onChange={(e) => updateDraftField('fullName', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-jobtitle">{lang === 'en' ? 'Job Title' : 'المسمى الوظيفي'}</Label>
                <Input
                  id="bld-jobtitle"
                  placeholder="e.g. Senior Site Civil Engineer"
                  value={draft.jobTitle || ''}
                  onChange={(e) => updateDraftField('jobTitle', e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bld-headline">{lang === 'en' ? 'Header / Tagline' : 'العنوان التعريفي (Header)'}</Label>
                <Input
                  id="bld-headline"
                  placeholder="e.g. PMP & NEBOSH Certified · Infrastructure & High-Rise Mega-Projects"
                  value={draft.headline}
                  onChange={(e) => updateDraftField('headline', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-city">{lang === 'en' ? 'Location' : 'الموقع / المدينة'}</Label>
                <Input
                  id="bld-city"
                  placeholder="e.g. New Cairo, Egypt"
                  value={draft.city}
                  onChange={(e) => updateDraftField('city', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-name">{lang === 'en' ? 'CV Version Name' : 'اسم نسخة السيرة'}</Label>
                <Input
                  id="bld-name"
                  value={draft.versionName}
                  onChange={(e) => updateDraftField('versionName', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-phone1">{lang === 'en' ? 'Mobile No. 1' : 'رقم الجوال 1'}</Label>
                <Input
                  id="bld-phone1"
                  type="tel"
                  placeholder="+20 100 555 0148"
                  value={draft.phone}
                  onChange={(e) => updateDraftField('phone', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-phone2">{lang === 'en' ? 'Mobile No. 2' : 'رقم الجوال 2'}</Label>
                <Input
                  id="bld-phone2"
                  type="tel"
                  placeholder="+20 111 440 2910"
                  value={draft.phone2 || ''}
                  onChange={(e) => updateDraftField('phone2', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-email">{lang === 'en' ? 'Email' : 'البريد الإلكتروني'}</Label>
                <Input
                  id="bld-email"
                  type="email"
                  placeholder="name@example.com"
                  value={draft.email}
                  onChange={(e) => updateDraftField('email', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-linkedin">{lang === 'en' ? 'LinkedIn Profile Link' : 'رابط حساب لينكدإن'}</Label>
                <Input
                  id="bld-linkedin"
                  type="url"
                  placeholder="https://www.linkedin.com/in/your-profile"
                  value={draft.linkedinUrl || ''}
                  onChange={(e) => updateDraftField('linkedinUrl', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-spec">{lang === 'en' ? 'Specialization Track' : 'مسار التخصص'}</Label>
                <Select
                  id="bld-spec"
                  value={draft.specialization}
                  onChange={(e) =>
                    updateDraftField('specialization', e.target.value as SpecializationTrack)
                  }
                >
                  {!visibleSpecializations.some((opt) => opt.value === draft.specialization) &&
                    draft.specialization && (
                      <option value={draft.specialization}>
                        {getDropdownOptionLabel(dropdowns.specializations, draft.specialization, lang)}
                      </option>
                    )}
                  {visibleSpecializations.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {lang === 'ar' ? opt.labelAr : opt.labelEn}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-years">{lang === 'en' ? 'Years of Experience' : 'سنوات الخبرة'}</Label>
                <Input
                  id="bld-years"
                  type="number"
                  min={0}
                  max={60}
                  value={draft.yearsExperience}
                  onChange={(e) => updateDraftField('yearsExperience', Number(e.target.value) || 0)}
                />
              </div>
            </div>
          </section>

          {/* Section 2: Professional Summary & Core Competencies */}
          <section className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="bld-summary">
                {lang === 'en' ? 'PROFESSIONAL SUMMARY' : 'الملخص المهني (PROFESSIONAL SUMMARY)'}
              </Label>
              <Textarea
                id="bld-summary"
                rows={3}
                placeholder={
                  lang === 'en'
                    ? 'Summarize your years of experience, core domain impact, and measurable career highlights...'
                    : 'اكتب ملخصاً مهنياً يبرز سنوات الخبرة وأهم المشاريع والإنجازات...'
                }
                value={draft.summary}
                onChange={(e) => updateDraftField('summary', e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bld-competencies">
                {lang === 'en'
                  ? 'CORE COMPETENCIES (comma-separated)'
                  : 'الكفاءات الأساسية (CORE COMPETENCIES - مفصولة بفاصلة)'}
              </Label>
              <Textarea
                id="bld-competencies"
                rows={2}
                placeholder="Project Controls, Risk Management, QA/QC Inspections, Subcontractor Coordination"
                value={draft.coreCompetenciesText || ''}
                onChange={(e) => updateDraftField('coreCompetenciesText', e.target.value)}
              />
            </div>
          </section>

          {/* Section 3: Professional Experience (Structured Entries) */}
          <section className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
                <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {lang === 'en' ? 'PROFESSIONAL EXPERIENCE' : 'الخبرة العملية (PROFESSIONAL EXPERIENCE)'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={experienceEntries.length >= 15}
                onClick={handleAddExperienceEntry}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Add Experience' : 'إضافة خبرة'}</span>
              </Button>
            </div>

            <div className="space-y-4">
              {experienceEntries.map((entry, idx) => (
                <div
                  key={idx}
                  className="space-y-3 rounded-lg border border-border bg-card p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                      {lang === 'en' ? `Role #${idx + 1}` : `الخبرة #${idx + 1}`}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => handleRemoveExperienceEntry(idx)}
                      aria-label={lang === 'en' ? `Remove experience ${idx + 1}` : `حذف الخبرة ${idx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor={`exp-title-${idx}`}>
                        {lang === 'en' ? 'Job Title' : 'المسمى الوظيفي'}
                      </Label>
                      <Input
                        id={`exp-title-${idx}`}
                        placeholder="e.g. Site Civil Engineer"
                        value={entry.jobTitle}
                        onChange={(e) => updateExperienceEntry(idx, 'jobTitle', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`exp-company-${idx}`}>
                        {lang === 'en' ? 'Company' : 'الشركة / الجهة'}
                      </Label>
                      <Input
                        id={`exp-company-${idx}`}
                        placeholder="e.g. Apex Builders"
                        value={entry.company}
                        onChange={(e) => updateExperienceEntry(idx, 'company', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`exp-start-${idx}`}>
                        {lang === 'en' ? 'Start Date' : 'تاريخ البدء'}
                      </Label>
                      <Input
                        id={`exp-start-${idx}`}
                        placeholder="e.g. Jan 2021"
                        value={entry.startDate}
                        onChange={(e) => updateExperienceEntry(idx, 'startDate', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`exp-end-${idx}`}>
                        {lang === 'en' ? 'End Date' : 'تاريخ الانتهاء'}
                      </Label>
                      <Input
                        id={`exp-end-${idx}`}
                        placeholder="e.g. Present or Dec 2024"
                        value={entry.endDate}
                        onChange={(e) => updateExperienceEntry(idx, 'endDate', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor={`exp-resp-${idx}`}>
                      {lang === 'en' ? 'Responsibilities' : 'المسؤوليات والمهام'}
                    </Label>
                    <Textarea
                      id={`exp-resp-${idx}`}
                      rows={2}
                      placeholder={
                        lang === 'en'
                          ? 'Daily site supervision, subcontractor coordination, QA/QC inspections...'
                          : 'الإشراف اليومي على الموقع، تنسيق المقاولين، فحوصات الجودة...'
                      }
                      value={entry.responsibilities}
                      onChange={(e) => updateExperienceEntry(idx, 'responsibilities', e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor={`exp-ach-${idx}`}>
                      {lang === 'en' ? 'Achievements' : 'الإنجازات والنتائج'}
                    </Label>
                    <Textarea
                      id={`exp-ach-${idx}`}
                      rows={2}
                      placeholder={
                        lang === 'en'
                          ? 'Reduced rework by 28%, achieved 1.2M safe man-hours...'
                          : 'تقليل إعادة العمل بنسبة 28%، تحقيق 1.2 مليون ساعة عمل آمنة...'
                      }
                      value={entry.achievements}
                      onChange={(e) => updateExperienceEntry(idx, 'achievements', e.target.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 4: Education & Certifications */}
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bld-edu">
                {lang === 'en' ? 'EDUCATION' : 'التعليم والمؤهلات (EDUCATION)'}
              </Label>
              <Textarea
                id="bld-edu"
                rows={3}
                placeholder="B.Sc. Civil Engineering · Cairo University · 2018"
                value={draft.educationText}
                onChange={(e) => updateDraftField('educationText', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-certs">
                {lang === 'en' ? 'CERTIFICATIONS' : 'الشهادات والرخص (CERTIFICATIONS)'}
              </Label>
              <Textarea
                id="bld-certs"
                rows={3}
                placeholder="PMP, NEBOSH IGC, OSHA 30-Hour"
                value={draft.certificationsText}
                onChange={(e) => updateDraftField('certificationsText', e.target.value)}
              />
            </div>
          </section>

          {/* Section 5: Languages & Skills Categories */}
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bld-languages">{lang === 'en' ? 'Languages' : 'اللغات'}</Label>
              <Input
                id="bld-languages"
                placeholder="Arabic (Native), English (Fluent)"
                value={draft.languagesText || ''}
                onChange={(e) => updateDraftField('languagesText', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-tech-skills">
                {lang === 'en' ? 'Technical Skills' : 'المهارات التقنية'}
              </Label>
              <Input
                id="bld-tech-skills"
                placeholder="Primavera P6, AutoCAD, Revit, Surveying"
                value={draft.technicalSkillsText || ''}
                onChange={(e) => updateDraftField('technicalSkillsText', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-computer-skills">
                {lang === 'en' ? 'Computer Skills' : 'مهارات الحاسوب'}
              </Label>
              <Input
                id="bld-computer-skills"
                placeholder="MS Excel, PowerBI, MS Project, SAP"
                value={draft.computerSkillsText || ''}
                onChange={(e) => updateDraftField('computerSkillsText', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-soft-skills">
                {lang === 'en' ? 'Soft Skills' : 'المهارات الشخصية'}
              </Label>
              <Input
                id="bld-soft-skills"
                placeholder="Leadership, Communication, Negotiation"
                value={draft.softSkillsText || ''}
                onChange={(e) => updateDraftField('softSkillsText', e.target.value)}
              />
            </div>
          </section>

          {/* Section 6: Template Picker & Detailed Profile Settings */}
          <section className="space-y-3 rounded-xl border border-border bg-secondary/25 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bld-template">
                  {lang === 'en'
                    ? 'Choose Resume Template (10 Designs)'
                    : 'اختر قالب السيرة الذاتية (10 تصاميم)'}
                </Label>
                <Select
                  id="bld-template"
                  value={activeTemplateId}
                  onChange={(e) =>
                    updateDraftField('templateId', resolveResumeTemplateId(e.target.value))
                  }
                >
                  {RESUME_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {String(tpl.order).padStart(2, '0')}.{' '}
                      {lang === 'ar' ? tpl.nameAr : tpl.nameEn} —{' '}
                      {lang === 'ar' ? tpl.categoryAr : tpl.categoryEn}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bld-privacy">
                  {lang === 'en' ? 'Detailed Profile Visibility' : 'خصوصية الملف الشخصي التفصيلي'}
                </Label>
                <Select
                  id="bld-privacy"
                  value={profilePrivacy}
                  onChange={(e) => setProfilePrivacy(e.target.value as ProfilePrivacy)}
                >
                  <option value="EMPLOYERS_ONLY">
                    {lang === 'en' ? 'Verified Employers Only' : 'لأصحاب العمل المعتمدين فقط'}
                  </option>
                  <option value="PUBLIC">
                    {lang === 'en' ? 'Public Talent Directory' : 'عام في دليل الكفاءات'}
                  </option>
                  <option value="HIDDEN">
                    {lang === 'en' ? 'Hidden (Private Draft)' : 'مخفي (مسودة خاصة)'}
                  </option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Checkbox
                id="bld-primary-cv"
                checked={Boolean(draft.isPrimary)}
                onChange={(checked) => updateDraftField('isPrimary', checked)}
                label={
                  lang === 'en'
                    ? 'Set as Primary Application CV'
                    : 'تعيين كسيرة ذاتية رئيسية للتقديم'
                }
              />
              <span className="text-xs text-muted-foreground">
                {lang === 'ar' ? activeTemplateDef.nameAr : activeTemplateDef.nameEn}
              </span>
            </div>

            {/* Public LinkedIn-Style Profile URL & Colorful Template */}
            <div className="space-y-3 border-t border-border/70 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Globe className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? 'Public Full-Page LinkedIn CV URL & Colorful Template'
                      : 'رابط صفحة السيرة الذاتية العامة والقالب الملون'}
                  </span>
                </span>
                {existingProfile && (
                  <a
                    href={buildPublicProfileUrl(
                      resolveEffectiveProfileSlug({
                        profileSlug: profileSlug || existingProfile.profileSlug,
                        displayName: existingProfile.displayName,
                        uid: existingProfile.uid,
                      })
                    )}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                        e.preventDefault();
                        dispatchOpenPublicProfile(
                          resolveEffectiveProfileSlug({
                            profileSlug: profileSlug || existingProfile.profileSlug,
                            displayName: existingProfile.displayName,
                            uid: existingProfile.uid,
                          })
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Open Full-Page CV' : 'فتح صفحة السيرة الكاملة'}</span>
                  </a>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bld-profile-slug">
                    {lang === 'en' ? 'Custom Profile URL Slug' : 'معرّف الرابط المخصص'}
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="bld-profile-slug"
                      value={profileSlug}
                      onChange={(e) =>
                        setProfileSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))
                      }
                      placeholder={generateDefaultProfileSlug(draft.fullName, user?.uid)}
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const effective = resolveEffectiveProfileSlug({
                          profileSlug,
                          displayName: draft.fullName,
                          uid: user?.uid,
                        });
                        const shareUrl = buildPublicProfileUrl(effective);
                        void navigator.clipboard.writeText(shareUrl);
                        onPushToast({
                          tone: 'success',
                          title: lang === 'en' ? 'Profile URL Copied' : 'تم نسخ الرابط',
                          message: shareUrl,
                        });
                      }}
                      title={lang === 'en' ? 'Copy profile URL' : 'نسخ الرابط'}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5">
                    <Palette className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>
                      {lang === 'en' ? 'Full-Page Color Template' : 'لون قالب الصفحة الكاملة'}
                    </span>
                  </Label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {PUBLIC_PROFILE_THEMES.map((tpl) => {
                      const selected = profileThemeId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setProfileThemeId(tpl.id)}
                          title={lang === 'ar' ? tpl.nameAr : tpl.nameEn}
                          aria-pressed={selected}
                          className={`flex flex-col items-center gap-1 rounded-md border p-1 text-[10px] font-medium transition-all ${
                            selected
                              ? 'border-foreground bg-card ring-2 ring-primary/35'
                              : 'border-border bg-card/60 hover:border-foreground/40'
                          }`}
                        >
                          <span
                            className="h-4 w-full rounded-xs"
                            style={{
                              background: `linear-gradient(135deg, ${tpl.swatchPrimary}, ${tpl.swatchSecondary})`,
                            }}
                          />
                          <span className="w-full truncate text-center">
                            {(lang === 'ar' ? tpl.nameAr : tpl.nameEn).split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setPreviewPdfOpen(true)}>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Preview & Choose Template' : 'معاينة واختيار القالب'}</span>
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={handleDownloadBrandedPdf}>
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Download PDF' : 'تنزيل PDF'}</span>
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleExportTxt}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Export TXT' : 'تصدير TXT'}</span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingDraft || settingProfile}
                onClick={() => void handleSaveBuilderDraft()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {savingDraft
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جاري الحفظ...'
                    : lang === 'en'
                      ? 'Save CV Draft'
                      : 'حفظ السيرة'}
                </span>
              </Button>

              <Button
                type="button"
                size="sm"
                disabled={settingProfile || savingDraft}
                onClick={() => void handleSetAsDetailedProfile()}
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {settingProfile
                    ? lang === 'en'
                      ? 'Publishing Profile...'
                      : 'جاري النشر...'
                    : lang === 'en'
                      ? 'Set as Detailed Profile'
                      : 'تعيين كملف شخصي تفصيلي'}
                </span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{lang === 'en' ? 'Gemini ATS Keyword & Format Checker' : 'فاحص ATS بالذكاء الاصطناعي'}</span>
            </CardTitle>
            {atsResult && (
              <StatusMarker tone={atsResult.atsScore >= 75 ? 'verified' : atsResult.atsScore >= 50 ? 'urgent' : 'danger'}>
                {atsResult.atsScore}/100
              </StatusMarker>
            )}
          </div>
          <CardDescription>
            {lang === 'en'
              ? 'Benchmark your manual or parsed CV against any BuildHire role or paste custom job requirements to uncover missing certifications and keywords.'
              : 'قارن سيرتك الذاتية بأي وظيفة في BuildHire أو بمتطلبات مخصصة لاكتشاف الكلمات المفتاحية والشهادات الناقصة.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ats-job-target">
              {lang === 'en' ? 'Target Construction / Site-Office Role' : 'الوظيفة المستهدفة'}
            </Label>
            <Select
              id="ats-job-target"
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
            >
              {SEED_JOBS.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} — {job.companyName} ({job.country})
                </option>
              ))}
              <option value="custom">
                {lang === 'en' ? 'Custom Target Role & Requirements' : 'دور وظيفي مخصص'}
              </option>
            </Select>
          </div>

          {selectedJobId === 'custom' && (
            <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3">
              <div className="space-y-1.5">
                <Label htmlFor="ats-custom-title">{lang === 'en' ? 'Custom Job Title' : 'المسمى الوظيفي'}</Label>
                <Input
                  id="ats-custom-title"
                  placeholder="e.g. Construction Procurement Officer"
                  value={customJobTitle}
                  onChange={(e) => setCustomJobTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ats-custom-req">{lang === 'en' ? 'Job Requirements' : 'متطلبات الوظيفة'}</Label>
                <Textarea
                  id="ats-custom-req"
                  rows={2}
                  placeholder="CIPS L4, RFQ negotiation, SAP/ERP, vendor prequalification..."
                  value={customRequirements}
                  onChange={(e) => setCustomRequirements(e.target.value)}
                />
              </div>
            </div>
          )}

          <Button className="w-full" disabled={runningAts} onClick={() => void handleRunAtsCheck()}>
            <Gauge className="h-4 w-4" aria-hidden="true" />
            <span>
              {runningAts
                ? lang === 'en'
                  ? 'Scoring CV with Gemini ATS Auditor...'
                  : 'جاري فحص التوافق عبر Gemini...'
                : lang === 'en'
                  ? 'Run Gemini ATS Score Check'
                  : 'تشغيل فحص ATS الآن'}
            </span>
          </Button>

          {atsError && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{atsError}</span>
            </div>
          )}

          {atsResult && (
            <div className="space-y-4 border-t border-border pt-4">
              <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 p-4">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {lang === 'en' ? 'ATS Readiness Score' : 'درجة جاهزية ATS'}
                  </p>
                  <p className="font-mono text-3xl font-bold tabular-nums text-foreground">
                    {atsResult.atsScore}%
                  </p>
                </div>
                <div className="text-end text-xs text-muted-foreground tabular-nums">
                  <p>{atsResult.matchedKeywords.length} matched</p>
                  <p>{atsResult.missingKeywords.length} missing</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {lang === 'en' ? 'Matched Keywords' : 'الكلمات المتطابقة'}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                    {atsResult.matchedKeywords.join(' · ') || '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {lang === 'en' ? 'Missing Keywords / Certs' : 'الكلمات والشهادات المفقودة'}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                    {atsResult.missingKeywords.join(' · ') || 'None detected'}
                  </p>
                </div>
              </div>

              {atsResult.formattingChecks.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    {lang === 'en' ? 'Structural Formatting Audit' : 'فحص التنسيق والهيكل'}
                  </p>
                  <div className="space-y-1.5">
                    {atsResult.formattingChecks.map((item, idx) => (
                      <div
                        key={`${item.check}-${idx}`}
                        className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-foreground">{item.check}</p>
                          {item.advice && <p className="text-muted-foreground">{item.advice}</p>}
                        </div>
                        <StatusMarker tone={item.passed ? 'verified' : 'urgent'}>
                          {item.passed
                            ? lang === 'en'
                              ? 'Pass'
                              : 'ناجح'
                            : lang === 'en'
                              ? 'Fix'
                              : 'تحسين'}
                        </StatusMarker>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {atsResult.improvements.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">
                    {lang === 'en' ? 'Recommended Bullet Improvements' : 'توصيات تحسين السيرة'}
                  </p>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {atsResult.improvements.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <ResumePdfPreviewDialog
        open={previewPdfOpen}
        onClose={() => setPreviewPdfOpen(false)}
        lang={lang}
        resume={normalizedDraftForExport}
        initialTemplate={activeTemplateId}
        onSelectTemplate={(tpl) => updateDraftField('templateId', tpl)}
        onFinalize={user?.uid ? handleFinalizeFromModal : undefined}
        finalizing={savingDraft}
        finalizeLabel={lang === 'en' ? 'Finalize & Save CV' : 'اعتماد وحفظ السيرة'}
        onPushToast={onPushToast}
      />
    </div>
  );
}
