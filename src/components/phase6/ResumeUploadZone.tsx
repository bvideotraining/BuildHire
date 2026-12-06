import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  FileCheck2,
  FileDown,
  FileText,
  Linkedin,
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { downloadResumeBinaryFile } from '../../lib/binaryStorage';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import {
  getSeekerProfile,
  saveSeekerProfile,
  type SpecializationTrack,
} from '../../lib/firebase';
import {
  buildLinkedInSourceFileName,
  parseLinkedInProfileUrl,
  SAMPLE_LINKEDIN_PROFILE_TEXT,
  SAMPLE_LINKEDIN_URL,
} from '../../lib/linkedinParser';
import {
  getResumeTemplate,
  generateBrandedResumePdf,
  RESUME_TEMPLATES,
  resolveResumeTemplateId,
  type ResumePdfTemplate,
} from '../../lib/resumePdf';
import {
  buildResumeFromLinkedInViaApi,
  deleteResumeVersion,
  fetchMyResumes,
  formatEducationLines,
  formatExperienceLines,
  parseResumeViaApi,
  saveResumeVersion,
  setPrimaryResume,
  type ParsedResumeProfile,
  type ResumeVersionDoc,
  type ResumeVersionInput,
} from '../../lib/resumesApi';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';
import { ResumePdfPreviewDialog } from './ResumePdfPreviewDialog';

interface ResumeUploadZoneProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onSelectForBuilder: (resume: ResumeVersionInput | ResumeVersionDoc) => void;
  onResumesChanged?: (resumes: ResumeVersionDoc[]) => void;
}

type AnalysisStep = 'idle' | 'validating' | 'scanning' | 'extracting' | 'ready' | 'error';
type InputSourceMode = 'FILE' | 'LINKEDIN';

const MAX_BYTES = 5 * 1024 * 1024;

const SAMPLE_CONSTRUCTION_CV = `KAREEM EL-MASRY
Senior Site Civil Engineer | Cairo & New Capital Mega-Projects
Email: kareem.elmasry@buildhire.example | Phone: +20 100 555 0194 | City: New Cairo, Egypt

PROFESSIONAL SUMMARY
Site Civil Engineer with 9 years of experience leading reinforced concrete, structural steel, and infrastructure packages across commercial towers and industrial plants in Egypt. Strong command of QA/QC inspections, Primavera P6 tracking, AutoCAD shop drawings, and zero-LTI HSE compliance.

CORE SKILLS
Reinforced Concrete, Structural Inspection, Primavera P6, AutoCAD 2D/3D, Quantity Surveying (BOQ), Subcontractor Coordination, QA/QC Method Statements, Site Safety Supervision

CERTIFICATIONS
PMP (Project Management Professional), OSHA 30-Hour Construction Safety, NEBOSH IGC

WORK EXPERIENCE
Senior Site Civil Engineer | Al-Bina Civil Contracting | 2021 - Present
Directed daily structural concrete pours (1,800+ m3/week), coordinated MEP sleeve clearances, and reduced rework punch-list items by 28% across a 24-story commercial complex.

Site Civil Engineer | Nile Delta Infrastructure | 2017 - 2021
Supervised foundation piling, rebar bending schedules, and subcontractor interim payment certificates (IPCs) for municipal highway bridge packages.

EDUCATION
B.Sc. in Civil Engineering | Cairo University | 2016
`;

export function ResumeUploadZone({
  lang,
  onPushToast,
  onSelectForBuilder,
  onResumesChanged,
}: ResumeUploadZoneProps) {
  const { user, userDoc } = useAuth();
  const { dropdowns } = useSiteConfig();
  const visibleSpecializations = getVisibleDropdownOptions(dropdowns.specializations);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [inputSourceMode, setInputSourceMode] = useState<InputSourceMode>('FILE');
  const [linkedInUrl, setLinkedInUrl] = useState('');
  const [linkedInTargetRole, setLinkedInTargetRole] = useState('');
  const [linkedInProfileText, setLinkedInProfileText] = useState('');

  const [dragActive, setDragActive] = useState(false);
  const [step, setStep] = useState<AnalysisStep>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFileMeta, setSelectedFileMeta] = useState<{
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    model: string;
    scannedBytes: number;
  } | null>(null);

  const [parsedProfile, setParsedProfile] = useState<ParsedResumeProfile | null>(null);
  const [versionName, setVersionName] = useState('');
  const [isPrimaryDraft, setIsPrimaryDraft] = useState(true);
  const [autoSyncProfile, setAutoSyncProfile] = useState(true);
  const [showRawJson, setShowRawJson] = useState(false);

  const [skillsDraft, setSkillsDraft] = useState('');
  const [certsDraft, setCertsDraft] = useState('');
  const [experienceDraft, setExperienceDraft] = useState('');
  const [educationDraft, setEducationDraft] = useState('');

  const [savedResumes, setSavedResumes] = useState<ResumeVersionDoc[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(false);
  const [savingVersion, setSavingVersion] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<ResumePdfTemplate>('BRANDED');
  const [pdfPreviewTarget, setPdfPreviewTarget] = useState<
    ResumeVersionInput | ResumeVersionDoc | null
  >(null);
  const [previewFromParsedDraft, setPreviewFromParsedDraft] = useState(false);
  const lastUploadedFileRef = useRef<File | null>(null);

  useEffect(() => {
    if (!user?.uid) {
      setSavedResumes([]);
      return;
    }
    let active = true;
    setLoadingResumes(true);
    fetchMyResumes(user.uid)
      .then((list) => {
        if (!active) return;
        setSavedResumes(list);
        onResumesChanged?.(list);
      })
      .catch(() => {
        // Handled cleanly if unverified or offline
      })
      .finally(() => {
        if (active) setLoadingResumes(false);
      });

    return () => {
      active = false;
    };
  }, [user?.uid, onResumesChanged]);

  const hydrateDraftFromParsed = (
    profile: ParsedResumeProfile,
    fileMeta: { fileName: string; mimeType: string; fileSizeBytes: number; model: string; scannedBytes: number }
  ) => {
    setParsedProfile(profile);
    setSelectedFileMeta(fileMeta);
    setVersionName(`${profile.fullName} — ${fileMeta.fileName}`.slice(0, 110));
    setSkillsDraft(profile.skills.join(', '));
    setCertsDraft(profile.certifications.join(', '));
    setExperienceDraft(formatExperienceLines(profile.experience));
    setEducationDraft(formatEducationLines(profile.education));
    setIsPrimaryDraft(savedResumes.length === 0);
  };

  const processFile = async (file: File) => {
    setErrorMsg(null);
    lastUploadedFileRef.current = file;
    const lowerName = file.name.toLowerCase();
    const validExt = lowerName.endsWith('.pdf') || lowerName.endsWith('.docx') || lowerName.endsWith('.txt');

    setStep('validating');
    if (!validExt) {
      setStep('error');
      setErrorMsg(
        lang === 'en'
          ? 'Unsupported file type. Upload a .pdf, .docx, or .txt resume.'
          : 'صيغة الملف غير مدعومة. يرجى رفع سيرة ذاتية بصيغة PDF أو DOCX أو TXT.'
      );
      return;
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      setStep('error');
      setErrorMsg(
        lang === 'en'
          ? 'File must be smaller than 5 MB.'
          : 'يجب أن يكون حجم الملف أقل من 5 ميجابايت.'
      );
      return;
    }

    setStep('scanning');
    await new Promise((resolve) => setTimeout(resolve, 280));
    setStep('extracting');

    try {
      const response = await parseResumeViaApi(file);
      hydrateDraftFromParsed(response.parsedProfile, {
        fileName: file.name,
        mimeType: file.type || (lowerName.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
        fileSizeBytes: file.size,
        model: response.model,
        scannedBytes: response.virusScan.scannedBytes,
      });
      setStep('ready');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'CV Parsed by Gemini AI' : 'تم تحليل السيرة الذاتية بنجاح',
        message: `${response.parsedProfile.fullName} · ${response.parsedProfile.skills.length} skills`,
      });
    } catch (err) {
      setStep('error');
      const message = err instanceof Error ? err.message : 'Resume parsing failed.';
      setErrorMsg(message);
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'CV Parsing Error' : 'خطأ في تحليل السيرة الذاتية',
        message,
      });
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      void processFile(files[0]);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      void processFile(files[0]);
    }
  };

  const handleDownloadSampleCv = () => {
    const blob = new Blob([SAMPLE_CONSTRUCTION_CV], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-construction-engineer-cv.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAnalyzeSampleFile = () => {
    const sampleFile = new File([SAMPLE_CONSTRUCTION_CV], 'sample-construction-engineer-cv.txt', {
      type: 'text/plain',
    });
    void processFile(sampleFile);
  };

  const handleLoadSampleLinkedIn = () => {
    setErrorMsg(null);
    setLinkedInUrl(SAMPLE_LINKEDIN_URL);
    setLinkedInTargetRole('Senior BIM & Planning Coordinator');
    setLinkedInProfileText(SAMPLE_LINKEDIN_PROFILE_TEXT);
  };

  const handleBuildFromLinkedIn = async () => {
    setErrorMsg(null);
    const trimmedUrl = linkedInUrl.trim();
    const trimmedText = linkedInProfileText.trim();
    const trimmedRole = linkedInTargetRole.trim();

    setStep('validating');

    let parsedUrlCheck: ReturnType<typeof parseLinkedInProfileUrl> | null = null;
    if (trimmedUrl) {
      parsedUrlCheck = parseLinkedInProfileUrl(trimmedUrl);
      if (!parsedUrlCheck.valid) {
        setStep('error');
        setErrorMsg(parsedUrlCheck.error || 'Invalid LinkedIn profile URL.');
        return;
      }
    }

    if (!trimmedUrl && trimmedText.length < 30) {
      setStep('error');
      setErrorMsg(
        lang === 'en'
          ? 'Enter a valid LinkedIn profile URL or paste at least 30 characters of your LinkedIn profile sections.'
          : 'أدخل رابط ملف لينكدإن صحيحاً أو الصق 30 حرفاً على الأقل من بيانات ملفك الشخصي.'
      );
      return;
    }

    setStep('scanning');
    await new Promise((resolve) => setTimeout(resolve, 220));
    setStep('extracting');

    try {
      const response = await buildResumeFromLinkedInViaApi({
        linkedInUrl: parsedUrlCheck?.normalizedUrl || undefined,
        profileText: trimmedText || undefined,
        targetRole: trimmedRole || undefined,
      });

      const fileName = buildLinkedInSourceFileName(
        response.handle || parsedUrlCheck?.handle,
        response.parsedProfile.fullName
      );

      hydrateDraftFromParsed(response.parsedProfile, {
        fileName,
        mimeType: 'text/plain',
        fileSizeBytes: Math.max(1, response.scannedBytes),
        model: response.model,
        scannedBytes: Math.max(1, response.scannedBytes),
      });
      setStep('ready');
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Resume Built from LinkedIn' : 'تم بناء السيرة من لينكدإن',
        message: `${response.parsedProfile.fullName} · ${response.parsedProfile.skills.length} skills`,
      });
    } catch (err) {
      setStep('error');
      const message =
        err instanceof Error ? err.message : 'Unable to build resume from LinkedIn profile.';
      setErrorMsg(message);
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'LinkedIn Import Error' : 'تعذر استيراد ملف لينكدإن',
        message,
      });
    }
  };

  const buildCurrentVersionInput = (
    templateOverride?: ResumePdfTemplate
  ): ResumeVersionInput | null => {
    if (!parsedProfile) return null;
    const activeSourceFile =
      inputSourceMode === 'FILE' &&
      lastUploadedFileRef.current &&
      lastUploadedFileRef.current.name === selectedFileMeta?.fileName
        ? lastUploadedFileRef.current
        : undefined;
    return {
      versionName: versionName.trim() || `${parsedProfile.fullName} CV`,
      fileName: selectedFileMeta?.fileName || 'resume.txt',
      mimeType: selectedFileMeta?.mimeType || 'text/plain',
      fileSizeBytes: selectedFileMeta?.fileSizeBytes ?? 1024,
      virusScanStatus: 'CLEAN',
      isPrimary: isPrimaryDraft,
      fullName: parsedProfile.fullName,
      email: parsedProfile.email,
      phone: parsedProfile.phone,
      city: parsedProfile.city,
      headline: parsedProfile.headline,
      specialization: parsedProfile.specialization,
      yearsExperience: parsedProfile.yearsExperience,
      summary: parsedProfile.summary,
      skillsText: skillsDraft,
      certificationsText: certsDraft,
      experienceText: experienceDraft,
      educationText: educationDraft,
      atsScore: 0,
      templateId: templateOverride || selectedTemplate,
      ...(activeSourceFile ? { sourceFile: activeSourceFile } : {}),
    };
  };

  const handleSaveToFirestore = async (templateOverride?: ResumePdfTemplate) => {
    if (!user?.uid) return;
    if (templateOverride) {
      setSelectedTemplate(templateOverride);
    }
    const input = buildCurrentVersionInput(templateOverride);
    if (!input) return;

    setSavingVersion(true);
    try {
      const saved = await saveResumeVersion(user.uid, input);
      if (autoSyncProfile && parsedProfile) {
        await handleSyncToProfile({ silentToast: true });
      }
      const updated = await fetchMyResumes(user.uid);
      setSavedResumes(updated);
      onResumesChanged?.(updated);
      onSelectForBuilder(saved);
      setPdfPreviewTarget(null);
      setPreviewFromParsedDraft(false);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Resume Version Saved' : 'تم حفظ نسخة السيرة الذاتية',
        message: autoSyncProfile
          ? `${saved.versionName} · ${lang === 'en' ? 'Profile synced' : 'تمت مزامنة الملف'}`
          : saved.versionName,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save CV version.',
      });
    } finally {
      setSavingVersion(false);
    }
  };

  const handleSyncToProfile = async (options?: { silentToast?: boolean }) => {
    if (!user?.uid || !parsedProfile) return;
    setSyncingProfile(true);
    try {
      const existing = await getSeekerProfile(user.uid);
      const nextHeadline = parsedProfile.headline || `${parsedProfile.fullName} — Construction Specialist`;
      const nextCity = parsedProfile.city || existing?.city || 'Cairo';
      const score = [
        parsedProfile.fullName,
        nextHeadline,
        nextCity,
        skillsDraft,
        certsDraft,
      ].filter((v) => v.trim().length > 0).length * 20;

      await saveSeekerProfile(user.uid, {
        displayName: parsedProfile.fullName || userDoc?.displayName || 'BuildHire Member',
        headline: nextHeadline,
        specialization: parsedProfile.specialization,
        yearsExperience: parsedProfile.yearsExperience,
        city: nextCity,
        availability: existing?.availability ?? 'IMMEDIATE',
        willingToRelocate: existing?.willingToRelocate ?? true,
        remoteSiteOk: existing?.remoteSiteOk ?? true,
        shiftWorkOk: existing?.shiftWorkOk ?? true,
        privacy: existing?.privacy ?? 'EMPLOYERS_ONLY',
        completenessScore: Math.max(existing?.completenessScore ?? 0, Math.min(100, score)),
        certificationsText: certsDraft,
        skillsText: skillsDraft,
        ...(existing?.defaultExpectedSalary !== undefined
          ? { defaultExpectedSalary: existing.defaultExpectedSalary }
          : {}),
        ...(existing?.defaultCoverPitch ? { defaultCoverPitch: existing.defaultCoverPitch } : {}),
      });

      if (!options?.silentToast) {
        onPushToast({
          tone: 'success',
          title: lang === 'en' ? 'Seeker Profile Updated' : 'تم تحديث الملف الشخصي',
          message:
            lang === 'en'
              ? 'Parsed skills, certifications, and headline synced to Firestore.'
              : 'تمت مزامنة المهارات والشهادات والعنوان الوظيفي مع ملفك.',
        });
      }
    } catch (err) {
      if (!options?.silentToast) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Profile Sync Failed' : 'فشل تحديث الملف',
          message: err instanceof Error ? err.message : 'Could not update seeker profile.',
        });
      }
    } finally {
      setSyncingProfile(false);
    }
  };

  const handleSetPrimary = async (resumeId: string) => {
    if (!user?.uid) return;
    try {
      await setPrimaryResume(user.uid, resumeId);
      const updated = await fetchMyResumes(user.uid);
      setSavedResumes(updated);
      onResumesChanged?.(updated);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Primary CV Updated' : 'تم تعيين السيرة الرئيسية',
        message: resumeId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Update failed' : 'فشل التحديث',
        message: err instanceof Error ? err.message : 'Unable to set primary resume.',
      });
    }
  };

  const handleDeleteResume = async (resumeId: string) => {
    if (!user?.uid) return;
    try {
      await deleteResumeVersion(resumeId);
      const updated = savedResumes.filter((item) => item.id !== resumeId);
      setSavedResumes(updated);
      onResumesChanged?.(updated);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Resume Deleted' : 'تم حذف السيرة الذاتية',
        message: resumeId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Unable to delete resume.',
      });
    }
  };

  const liveReviewJson: ParsedResumeProfile | null = parsedProfile
    ? {
        ...parsedProfile,
        skills: skillsDraft
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        certifications: certsDraft
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }
    : null;

  const isProcessing =
    step === 'validating' || step === 'scanning' || step === 'extracting';

  const linkedInUrlCheck = linkedInUrl.trim()
    ? parseLinkedInProfileUrl(linkedInUrl)
    : null;

  const pipelineSteps = [
    {
      key: 'validating',
      label:
        inputSourceMode === 'LINKEDIN'
          ? lang === 'en'
            ? '1. LinkedIn URL & Content Check'
            : '1. التحقق من رابط ومحتوى لينكدإن'
          : lang === 'en'
            ? '1. Format & 5 MB Check'
            : '1. التحقق من الصيغة والحجم',
      done: step === 'scanning' || step === 'extracting' || step === 'ready',
      active: step === 'validating',
    },
    {
      key: 'scanning',
      label:
        inputSourceMode === 'LINKEDIN'
          ? lang === 'en'
            ? '2. Profile Text Normalization'
            : '2. تجهيز بيانات الملف الشخصي'
          : lang === 'en'
            ? '2. Signature & Virus Scan'
            : '2. فحص التوقيع والأمان',
      done: step === 'extracting' || step === 'ready',
      active: step === 'scanning',
    },
    {
      key: 'extracting',
      label:
        inputSourceMode === 'LINKEDIN'
          ? lang === 'en'
            ? '3. Gemini ATS Resume Structuring'
            : '3. صياغة السيرة عبر Gemini'
          : lang === 'en'
            ? '3. Gemini AI Extraction'
            : '3. استخراج البيانات عبر Gemini',
      done: step === 'ready',
      active: step === 'extracting',
    },
    {
      key: 'ready',
      label: lang === 'en' ? '4. JSON Profile Review' : '4. مراجعة JSON وحفظه',
      done: step === 'ready',
      active: false,
    },
  ];

  return (
    <div id="resume-upload" className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                {inputSourceMode === 'LINKEDIN' ? (
                  <Linkedin className="h-4 w-4 text-primary" aria-hidden="true" />
                ) : (
                  <UploadCloud className="h-4 w-4 text-primary" aria-hidden="true" />
                )}
                <span>
                  {inputSourceMode === 'LINKEDIN'
                    ? lang === 'en'
                      ? 'Build Resume from LinkedIn'
                      : 'بناء السيرة من لينكدإن'
                    : lang === 'en'
                      ? 'Resume Upload & AI Parser'
                      : 'رفع السيرة الذاتية وتحليلها بالذكاء الاصطناعي'}
                </span>
              </CardTitle>
              <StatusMarker tone="featured">
                {inputSourceMode === 'LINKEDIN' ? 'LinkedIn · AI' : 'PDF · DOCX · TXT'}
              </StatusMarker>
            </div>
            <CardDescription>
              {inputSourceMode === 'LINKEDIN'
                ? lang === 'en'
                  ? 'Import your LinkedIn profile URL or paste your About, Experience, Skills, and Education sections to build an ATS-ready BuildHire resume.'
                  : 'استورد رابط حسابك على لينكدإن أو الصق أقسام النبذة والخبرات والمهارات والتعليم لإنشاء سيرة ذاتية متوافقة مع ATS.'
                : lang === 'en'
                  ? 'Upload a CV up to 5 MB (including LinkedIn Save-to-PDF exports). BuildHire verifies the file signature and extracts structured JSON via AI.'
                  : 'ارفع سيرة ذاتية حتى 5 ميجابايت (بما في ذلك ملفات PDF المصدرة من لينكدإن). تتحقق المنصة من سلامة الملف وتستخرج البيانات إلى JSON.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div
              role="tablist"
              aria-label={lang === 'en' ? 'Resume source' : 'مصدر السيرة الذاتية'}
              className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-secondary/50 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputSourceMode === 'FILE'}
                onClick={() => {
                  setInputSourceMode('FILE');
                  setErrorMsg(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors ${
                  inputSourceMode === 'FILE'
                    ? 'bg-card text-foreground shadow-sm border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <UploadCloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{lang === 'en' ? 'Upload CV' : 'رفع ملف'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputSourceMode === 'LINKEDIN'}
                onClick={() => {
                  setInputSourceMode('LINKEDIN');
                  setErrorMsg(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors ${
                  inputSourceMode === 'LINKEDIN'
                    ? 'bg-card text-foreground shadow-sm border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Linkedin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{lang === 'en' ? 'LinkedIn' : 'لينكدإن'}</span>
              </button>
            </div>

            {inputSourceMode === 'FILE' ? (
              <>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                    dragActive
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-secondary/40 hover:border-primary/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                    className="hidden"
                    onChange={handleFileInputChange}
                  />
                  <UploadCloud className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-foreground">
                    {lang === 'en'
                      ? 'Drop your PDF or DOCX resume here, or click to browse'
                      : 'اسحب السيرة الذاتية (PDF أو DOCX) هنا أو انقر للاختيار'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {lang === 'en'
                      ? 'Max 5 MB · Magic-byte scanned · Supports LinkedIn PDF exports'
                      : 'الحد الأقصى 5 ميجابايت · فحص أمني تلقائي · يدعم ملفات PDF من لينكدإن'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                  <span className="text-xs text-muted-foreground">
                    {lang === 'en' ? 'Need a construction CV to test?' : 'تحتاج سيرة تجريبية للاختبار؟'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={handleDownloadSampleCv}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Download Sample' : 'تنزيل نموذج'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isProcessing}
                      onClick={handleAnalyzeSampleFile}
                    >
                      <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Parse Sample CV' : 'تحليل النموذج الآن'}</span>
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3 rounded-xl border border-border bg-secondary/30 p-4">
                <div className="space-y-1.5">
                  <Label htmlFor="li-profile-url">
                    {lang === 'en' ? 'LinkedIn Profile URL' : 'رابط حساب لينكدإن'}
                  </Label>
                  <Input
                    id="li-profile-url"
                    type="url"
                    dir="ltr"
                    placeholder="https://www.linkedin.com/in/your-name"
                    value={linkedInUrl}
                    onChange={(e) => setLinkedInUrl(e.target.value)}
                  />
                  {linkedInUrlCheck && !linkedInUrlCheck.valid && (
                    <p className="text-[11px] text-destructive">{linkedInUrlCheck.error}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="li-target-role">
                    {lang === 'en'
                      ? 'Target Role (Optional — tailors ATS headline & summary)'
                      : 'المسمى المستهدف (اختياري — لتخصيص الملخص المهني)'}
                  </Label>
                  <Input
                    id="li-target-role"
                    placeholder={
                      lang === 'en'
                        ? 'e.g., Senior Civil Site Engineer, BIM Coordinator'
                        : 'مثال: مهندس موقع مدني أول، منسق BIM'
                    }
                    value={linkedInTargetRole}
                    onChange={(e) => setLinkedInTargetRole(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="li-profile-text">
                      {lang === 'en'
                        ? 'LinkedIn Profile Content (About, Experience, Education, Skills)'
                        : 'محتوى ملف لينكدإن (النبذة، الخبرات، التعليم، المهارات)'}
                    </Label>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {linkedInProfileText.length}/24000
                    </span>
                  </div>
                  <Textarea
                    id="li-profile-text"
                    rows={6}
                    placeholder={
                      lang === 'en'
                        ? 'Copy & paste your LinkedIn Headline, About, Experience, Education, Licenses, and Skills sections here...'
                        : 'انسخ والصق هنا العنوان الوظيفي، النبذة، الخبرات، التعليم، الشهادات، والمهارات من ملف لينكدإن...'
                    }
                    value={linkedInProfileText}
                    onChange={(e) => setLinkedInProfileText(e.target.value)}
                  />
                </div>

                <div className="rounded-lg border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground">
                  {lang === 'en'
                    ? 'Tip: On LinkedIn, either copy & paste your profile sections above or choose More > Save to PDF and '
                    : 'نصيحة: في لينكدإن، انسخ أقسام ملفك أعلاه أو اختر More > Save to PDF ثم '}
                  <button
                    type="button"
                    className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80"
                    onClick={() => setInputSourceMode('FILE')}
                  >
                    {lang === 'en' ? 'upload the LinkedIn PDF.' : 'ارفع ملف PDF من هنا.'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    disabled={isProcessing}
                    onClick={handleLoadSampleLinkedIn}
                  >
                    <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Load Sample LinkedIn' : 'تعبئة نموذج لينكدإن'}</span>
                  </Button>
                  <Button
                    size="sm"
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleBuildFromLinkedIn()}
                  >
                    {isProcessing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isProcessing
                        ? lang === 'en'
                          ? 'Building Resume...'
                          : 'جاري بناء السيرة...'
                        : lang === 'en'
                          ? 'Build Resume from LinkedIn'
                          : 'إنشاء السيرة من لينكدإن'}
                    </span>
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-lg border border-border bg-card p-3.5">
              <p className="text-xs font-semibold text-foreground">
                {lang === 'en' ? 'Analysis Pipeline Status' : 'مراحل فحص وتحليل الملف'}
              </p>
              <div className="space-y-1.5">
                {pipelineSteps.map((item) => (
                  <div key={item.key} className="flex items-center justify-between text-xs">
                    <span className={item.done || item.active ? 'font-medium text-foreground' : 'text-muted-foreground'}>
                      {item.label}
                    </span>
                    {item.active ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
                    ) : item.done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        {lang === 'en' ? 'Pending' : 'قيد الانتظار'}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {selectedFileMeta && step === 'ready' && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground tabular-nums">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>
                      {selectedFileMeta.fileName} · {Math.max(1, Math.round(selectedFileMeta.scannedBytes / 1024))} KB
                    </span>
                  </span>
                  <StatusMarker tone="verified">CLEAN · {selectedFileMeta.model}</StatusMarker>
                </div>
              )}

              {errorMsg && (
                <div className="mt-2 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>
                  {lang === 'en'
                    ? 'Parsed Candidate JSON Profile Review'
                    : 'مراجعة بيانات المرشح المستخرجة (JSON)'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Verify or edit fields extracted by Gemini before saving to Firestore or syncing your seeker profile.'
                    : 'راجع أو عدّل الحقول المستخرجة قبل حفظ نسخة السيرة الذاتية أو تحديث ملفك.'}
                </CardDescription>
              </div>
              {parsedProfile && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const input = buildCurrentVersionInput();
                      if (input) {
                        setPreviewFromParsedDraft(true);
                        setPdfPreviewTarget(input);
                      }
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Preview PDF Template' : 'معاينة قالب PDF'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowRawJson((prev) => !prev)}
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {showRawJson
                        ? lang === 'en'
                          ? 'Edit Fields'
                          : 'تحرير الحقول'
                        : lang === 'en'
                          ? 'View Raw JSON'
                          : 'عرض JSON'}
                    </span>
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent>
            {!parsedProfile ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/30 p-8 text-center">
                <FileText className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-foreground">
                  {lang === 'en'
                    ? 'No CV analyzed yet'
                    : 'لم يتم تحليل أي سيرة ذاتية بعد'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'Upload a PDF/DOCX file, switch to "From LinkedIn" to import your profile, or click "Parse Sample CV" on the left.'
                    : 'ارفع ملف PDF أو DOCX، أو اختر "من لينكدإن" لاستيراد ملفك الشخصي، أو اضغط "تحليل النموذج الآن".'}
                </p>
              </div>
            ) : showRawJson ? (
              <div className="space-y-4">
                <pre className="max-h-[420px] overflow-auto rounded-lg border border-border bg-slate-950 p-4 font-mono text-xs text-slate-100">
                  {JSON.stringify(liveReviewJson, null, 2)}
                </pre>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-version-name">
                      {lang === 'en' ? 'Resume Version Label' : 'اسم نسخة السيرة الذاتية'}
                    </Label>
                    <Input
                      id="rv-version-name"
                      value={versionName}
                      onChange={(e) => setVersionName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-full-name">{lang === 'en' ? 'Full Name' : 'الاسم الكامل'}</Label>
                    <Input
                      id="rv-full-name"
                      value={parsedProfile.fullName}
                      onChange={(e) =>
                        setParsedProfile((prev) => (prev ? { ...prev, fullName: e.target.value } : prev))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-email">{lang === 'en' ? 'Email' : 'البريد الإلكتروني'}</Label>
                    <Input
                      id="rv-email"
                      value={parsedProfile.email}
                      onChange={(e) =>
                        setParsedProfile((prev) => (prev ? { ...prev, email: e.target.value } : prev))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-phone">{lang === 'en' ? 'Phone' : 'الهاتف'}</Label>
                    <Input
                      id="rv-phone"
                      value={parsedProfile.phone}
                      onChange={(e) =>
                        setParsedProfile((prev) => (prev ? { ...prev, phone: e.target.value } : prev))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-city">{lang === 'en' ? 'City' : 'المدينة'}</Label>
                    <Input
                      id="rv-city"
                      value={parsedProfile.city}
                      onChange={(e) =>
                        setParsedProfile((prev) => (prev ? { ...prev, city: e.target.value } : prev))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-years">{lang === 'en' ? 'Years of Experience' : 'سنوات الخبرة'}</Label>
                    <Input
                      id="rv-years"
                      type="number"
                      min={0}
                      max={60}
                      value={parsedProfile.yearsExperience}
                      onChange={(e) =>
                        setParsedProfile((prev) =>
                          prev ? { ...prev, yearsExperience: Number(e.target.value) || 0 } : prev
                        )
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-headline">{lang === 'en' ? 'Professional Headline' : 'المسمى المهني'}</Label>
                    <Input
                      id="rv-headline"
                      value={parsedProfile.headline}
                      onChange={(e) =>
                        setParsedProfile((prev) => (prev ? { ...prev, headline: e.target.value } : prev))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-spec">{lang === 'en' ? 'BuildHire Specialization' : 'التخصص في المنصة'}</Label>
                    <Select
                      id="rv-spec"
                      value={parsedProfile.specialization}
                      onChange={(e) =>
                        setParsedProfile((prev) =>
                          prev
                            ? { ...prev, specialization: e.target.value as SpecializationTrack }
                            : prev
                        )
                      }
                    >
                      {!visibleSpecializations.some(
                        (opt) => opt.value === parsedProfile.specialization
                      ) &&
                        parsedProfile.specialization && (
                          <option value={parsedProfile.specialization}>
                            {getDropdownOptionLabel(
                              dropdowns.specializations,
                              parsedProfile.specialization,
                              lang
                            )}
                          </option>
                        )}
                      {visibleSpecializations.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {lang === 'ar' ? opt.labelAr : opt.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rv-summary">{lang === 'en' ? 'Summary' : 'الملخص المهني'}</Label>
                  <Textarea
                    id="rv-summary"
                    rows={3}
                    value={parsedProfile.summary}
                    onChange={(e) =>
                      setParsedProfile((prev) => (prev ? { ...prev, summary: e.target.value } : prev))
                    }
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-skills">
                      {lang === 'en' ? 'Extracted Skills (comma-separated)' : 'المهارات المستخرجة'}
                    </Label>
                    <Textarea
                      id="rv-skills"
                      rows={2}
                      value={skillsDraft}
                      onChange={(e) => setSkillsDraft(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-certs">
                      {lang === 'en' ? 'Certifications & Licenses' : 'الشهادات والرخص'}
                    </Label>
                    <Textarea
                      id="rv-certs"
                      rows={2}
                      value={certsDraft}
                      onChange={(e) => setCertsDraft(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-exp">{lang === 'en' ? 'Work Experience' : 'الخبرة العملية'}</Label>
                    <Textarea
                      id="rv-exp"
                      rows={4}
                      value={experienceDraft}
                      onChange={(e) => setExperienceDraft(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rv-edu">{lang === 'en' ? 'Education' : 'التعليم'}</Label>
                    <Textarea
                      id="rv-edu"
                      rows={4}
                      value={educationDraft}
                      onChange={(e) => setEducationDraft(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rv-template-select">
                    {lang === 'en'
                      ? 'Resume PDF Template (10 Designs)'
                      : 'قالب السيرة الذاتية PDF (10 تصاميم)'}
                  </Label>
                  <Select
                    id="rv-template-select"
                    value={selectedTemplate}
                    onChange={(e) =>
                      setSelectedTemplate(resolveResumeTemplateId(e.target.value))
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

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <Checkbox
                      id="rv-primary"
                      checked={isPrimaryDraft}
                      onChange={setIsPrimaryDraft}
                      label={lang === 'en' ? 'Set as Primary Application CV' : 'تعيين كسيرة رئيسية للتقديم'}
                    />
                    <Checkbox
                      id="rv-autosync"
                      checked={autoSyncProfile}
                      onChange={setAutoSyncProfile}
                      label={
                        lang === 'en'
                          ? 'Auto-update my searchable profile on save'
                          : 'تحديث ملفي القابل للبحث تلقائياً عند الحفظ'
                      }
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const input = buildCurrentVersionInput();
                        if (input) {
                          setPreviewFromParsedDraft(true);
                          setPdfPreviewTarget(input);
                        }
                      }}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Preview PDF Template' : 'معاينة قالب PDF'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const input = buildCurrentVersionInput();
                        if (!input) return;
                        try {
                          const result = generateBrandedResumePdf(input, {
                            template: selectedTemplate,
                            includeAtsBadge: input.atsScore > 0,
                            lang,
                          });
                          onPushToast({
                            tone: 'success',
                            title:
                              lang === 'en'
                                ? 'PDF Resume Downloaded'
                                : 'تم تنزيل السيرة الذاتية PDF',
                            message: `${result.filename} · ${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'}`,
                          });
                        } catch (err) {
                          onPushToast({
                            tone: 'warning',
                            title: lang === 'en' ? 'PDF Export Failed' : 'فشل تصدير PDF',
                            message: err instanceof Error ? err.message : 'Unable to generate PDF.',
                          });
                        }
                      }}
                    >
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Download PDF' : 'تنزيل PDF'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const input = buildCurrentVersionInput();
                        if (input) onSelectForBuilder(input);
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Open in ATS Builder' : 'فتح في منشئ ATS'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={syncingProfile}
                      onClick={() => void handleSyncToProfile()}
                    >
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {syncingProfile
                          ? lang === 'en'
                            ? 'Syncing...'
                            : 'جاري التحديث...'
                          : lang === 'en'
                            ? 'Sync to Seeker Profile'
                            : 'مزامنة مع الملف الشخصي'}
                      </span>
                    </Button>
                    <Button
                      size="sm"
                      disabled={savingVersion}
                      onClick={() => void handleSaveToFirestore()}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {savingVersion
                          ? lang === 'en'
                            ? 'Saving...'
                            : 'جاري الحفظ...'
                          : lang === 'en'
                            ? 'Save CV Version'
                            : 'حفظ النسخة'}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{lang === 'en' ? 'Saved Resume Versions' : 'نسخ السيرة الذاتية المحفوظة'}</CardTitle>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {loadingResumes
                ? lang === 'en'
                  ? 'Loading...'
                  : 'جاري التحميل...'
                : `${savedResumes.length} ${lang === 'en' ? 'stored' : 'محفوظة'}`}
            </span>
          </div>
          <CardDescription>
            {lang === 'en'
              ? 'Switch your primary application CV, load a saved version into the Resume Builder & ATS Checker, or delete older drafts.'
              : 'اختر السيرة الرئيسية للتقديم، أو حمّل أي نسخة في منشئ السير وفحص ATS.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {savedResumes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {lang === 'en'
                ? 'No saved resume versions yet. Parse a CV above and click "Save CV Version".'
                : 'لا توجد نسخ محفوظة بعد. حلل سيرة ذاتية أعلاه ثم احفظها.'}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {savedResumes.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-sm font-semibold text-foreground">
                        {item.versionName}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusMarker tone="verified">{item.virusScanStatus}</StatusMarker>
                        {item.binaryStorageMode === 'firestore-chunks' && (item.binaryChunkCount ?? 0) > 0 && (
                          <StatusMarker tone="featured">
                            {lang === 'en' ? 'Original File' : 'ملف أصلي'}
                          </StatusMarker>
                        )}
                        {item.isPrimary && (
                          <StatusMarker tone="featured">
                            <Star className="h-3 w-3" aria-hidden="true" />
                            <span>{lang === 'en' ? 'Primary' : 'رئيسية'}</span>
                          </StatusMarker>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {item.fileName} · {Math.max(1, Math.round(item.fileSizeBytes / 1024))} KB · ATS{' '}
                      {item.atsScore}/100 ·{' '}
                      {lang === 'ar'
                        ? getResumeTemplate(item.templateId).nameAr
                        : getResumeTemplate(item.templateId).nameEn}
                    </p>
                    <p className="text-xs text-foreground">
                      {item.fullName} · {item.city || 'Remote / Site'} · {item.yearsExperience} yrs
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <Button size="sm" variant="outline" onClick={() => onSelectForBuilder(item)}>
                      {lang === 'en' ? 'Load in Builder & ATS' : 'فتح في المنشئ وATS'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPreviewFromParsedDraft(false);
                        setPdfPreviewTarget(item);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Preview PDF' : 'معاينة PDF'}</span>
                    </Button>
                    {item.binaryStorageMode === 'firestore-chunks' && (item.binaryChunkCount ?? 0) > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            const res = await downloadResumeBinaryFile({
                              resumeId: item.id,
                              fileName: item.fileName,
                              mimeType: item.mimeType,
                            });
                            onPushToast({
                              tone: 'success',
                              title: lang === 'en' ? 'Original CV Downloaded' : 'تم تنزيل الملف الأصلي',
                              message: `${res.fileName} (${Math.max(1, Math.round(res.sizeBytes / 1024))} KB)`,
                            });
                          } catch (err) {
                            onPushToast({
                              tone: 'warning',
                              title: lang === 'en' ? 'Download Failed' : 'تعذر التنزيل',
                              message: err instanceof Error ? err.message : 'Unable to download CV file.',
                            });
                          }
                        }}
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Download Original' : 'تنزيل الملف الأصلي'}</span>
                      </Button>
                    )}
                    {!item.isPrimary && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleSetPrimary(item.id)}
                      >
                        {lang === 'en' ? 'Make Primary' : 'تعيين كرئيسية'}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={lang === 'en' ? 'Delete resume version' : 'حذف النسخة'}
                      onClick={() => void handleDeleteResume(item.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ResumePdfPreviewDialog
        open={Boolean(pdfPreviewTarget)}
        onClose={() => {
          setPdfPreviewTarget(null);
          setPreviewFromParsedDraft(false);
        }}
        lang={lang}
        resume={pdfPreviewTarget}
        parsedJson={previewFromParsedDraft ? liveReviewJson : null}
        initialTemplate={
          previewFromParsedDraft
            ? selectedTemplate
            : resolveResumeTemplateId(pdfPreviewTarget?.templateId)
        }
        onSelectTemplate={(tpl) => {
          if (previewFromParsedDraft) {
            setSelectedTemplate(tpl);
          }
        }}
        onFinalize={
          previewFromParsedDraft
            ? async (tpl) => {
                await handleSaveToFirestore(tpl);
              }
            : undefined
        }
        finalizing={savingVersion}
        finalizeLabel={lang === 'en' ? 'Finalize & Save CV' : 'اعتماد وحفظ السيرة'}
        onPushToast={onPushToast}
      />
    </div>
  );
}
