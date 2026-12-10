import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, Loader2, Plus, Trash2 } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { mapManualResumeToTalentCard } from '../../lib/manualTalentMapper';
import type { TalentProfileCard } from '../../lib/phase7Firestore';
import {
  saveEmployerManualApplicantFromDirectory,
  type EmployerManualExtendedDetailsInput,
  type EmployerResumeDoc,
} from '../../lib/resumeBankFirestore';
import {
  calculateAgeFromDob,
  createEmptyExperienceEntry,
  createEmployerIntakeFormFromRecord,
  EMPLOYER_ENGLISH_LEVELS,
  EMPLOYER_SOFTWARE_OPTIONS,
  EMPLOYER_UPLOAD_CITIES,
  MAX_EMPLOYER_EXPERIENCES,
  sanitizeEmployerManualIntake,
  toggleEmployerSoftwareSelection,
  validateEmployerManualIntake,
  type EmployerEnglishLevel,
  type EmployerManualIntakeForm,
  type EmployerSoftwareOption,
  type EmployerUploadCity,
} from '../../lib/resumeBankIntake';
import { Button } from '../ui/button';
import { Dialog, type ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';

interface ManualTalentEditDialogProps {
  candidate: TalentProfileCard | null;
  lang: Lang;
  actorUid: string;
  onClose: () => void;
  onViewCv: (resumeDoc: EmployerResumeDoc) => void;
  onSaved: (updatedCard: TalentProfileCard) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

function buildExtendedDefaults(cand: TalentProfileCard): EmployerManualExtendedDetailsInput {
  const ext = cand.manualExtractionRow;
  return {
    phoneNo: ext?.phoneNo ?? cand.phoneNo ?? '',
    educationDegree: ext?.educationDegree ?? cand.educationDegree ?? '',
    universityName: ext?.universityName ?? cand.universityName ?? '',
    graduationYear: ext?.graduationYear ?? cand.graduationYear ?? '',
    courses: ext?.courses ?? cand.coursesText ?? '',
    totalYearsExperience:
      ext?.totalYearsExperience ??
      (cand.yearsExperience > 0 ? String(cand.yearsExperience) : ''),
    skillsLanguage: ext?.skillsLanguage ?? cand.languagesText ?? '',
    skillsSoft: ext?.skillsSoft ?? cand.softSkillsText ?? '',
    skillsTechnical: ext?.skillsTechnical ?? cand.technicalSkillsText ?? '',
    duties: ext?.duties ?? cand.dutiesText ?? '',
    achievements: ext?.achievements ?? cand.achievementsText ?? '',
  };
}

export function ManualTalentEditDialog({
  candidate,
  lang,
  actorUid,
  onClose,
  onViewCv,
  onSaved,
  onPushToast,
}: ManualTalentEditDialogProps) {
  const manualDoc = candidate?.manualResumeDoc ?? null;

  const [form, setForm] = useState<EmployerManualIntakeForm>(() =>
    manualDoc
      ? createEmployerIntakeFormFromRecord(manualDoc)
      : createEmployerIntakeFormFromRecord({
          id: '',
          fileName: '',
          uploadedByName: '',
          companyName: '',
          candidateNameHint: '',
          extractedPreviewText: '',
          notes: '',
        })
  );
  const [extended, setExtended] = useState<EmployerManualExtendedDetailsInput>(() =>
    candidate
      ? buildExtendedDefaults(candidate)
      : {
          phoneNo: '',
          educationDegree: '',
          universityName: '',
          graduationYear: '',
          courses: '',
          totalYearsExperience: '',
          skillsLanguage: '',
          skillsSoft: '',
          skillsTechnical: '',
          duties: '',
          achievements: '',
        }
  );
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!candidate || !candidate.manualResumeDoc) return;
    setForm(createEmployerIntakeFormFromRecord(candidate.manualResumeDoc));
    setExtended(buildExtendedDefaults(candidate));
    setAttempted(false);
    setSaving(false);
  }, [candidate]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const calculatedAge = useMemo(
    () => calculateAgeFromDob(form.dateOfBirth),
    [form.dateOfBirth]
  );
  const validation = useMemo(
    () => validateEmployerManualIntake(form),
    [form]
  );

  const updateExperience = (
    idx: number,
    field: 'job' | 'company' | 'start' | 'end',
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      experiences: prev.experiences.map((entry, i) =>
        i === idx ? { ...entry, [field]: value } : entry
      ),
    }));
  };

  const addExperience = () => {
    setForm((prev) => {
      if (prev.experiences.length >= MAX_EMPLOYER_EXPERIENCES) return prev;
      return {
        ...prev,
        noPriorExperience: false,
        experiences: [...prev.experiences, createEmptyExperienceEntry()],
      };
    });
  };

  const removeExperience = (idx: number) => {
    setForm((prev) => {
      const next = prev.experiences.filter((_, i) => i !== idx);
      return {
        ...prev,
        experiences: next.length === 0 ? [createEmptyExperienceEntry()] : next,
      };
    });
  };

  const toggleSoftware = (sw: EmployerSoftwareOption, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      softwareSkills: toggleEmployerSoftwareSelection(prev.softwareSkills, sw, checked),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidate || !manualDoc || !actorUid) return;
    if (!validation.valid) {
      setAttempted(true);
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Complete required fields' : 'أكمل الحقول المطلوبة',
        message:
          lang === 'en'
            ? validation.missingLabelsEn.join(', ')
            : validation.missingLabelsAr.join('، '),
      });
      return;
    }

    setSaving(true);
    try {
      const sanitizedIntake = sanitizeEmployerManualIntake(form);
      const { updatedResumeDoc, updatedExtractionRow } =
        await saveEmployerManualApplicantFromDirectory({
          resumeDoc: manualDoc,
          existingExtraction: candidate.manualExtractionRow,
          intake: sanitizedIntake,
          extendedFields: extended,
          actorUid,
        });

      const updatedCard = mapManualResumeToTalentCard(
        updatedResumeDoc,
        updatedExtractionRow
      );
      onSaved(updatedCard);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Applicant Updated' : 'تم تحديث بيانات المتقدم',
        message:
          lang === 'en'
            ? `${updatedCard.displayName} saved and synced with Resume Bank.`
            : `تم حفظ وتحديث بيانات ${updatedCard.displayName} ومزامنتها مع بنك السير.`,
      });
      onClose();
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save Failed' : 'تعذر حفظ التعديلات',
        message: err instanceof Error ? err.message : 'Unable to save applicant changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const idPrefix = manualDoc ? `td-edit-${manualDoc.id}` : 'td-edit';

  return (
    <Dialog
      open={Boolean(candidate && manualDoc)}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={
        candidate
          ? lang === 'en'
            ? `Edit Manual Applicant · ${candidate.displayName}`
            : `تعديل بيانات المتقدم · ${candidate.displayName}`
          : ''
      }
      description={
        manualDoc
          ? lang === 'en'
            ? `Source CV: ${manualDoc.fileName} · Changes sync directly with Resume Bank`
            : `ملف السيرة: ${manualDoc.fileName} · تتزامن التعديلات مباشرة مع بنك السير`
          : undefined
      }
      size="lg"
    >
      {candidate && manualDoc && (
        <form className="space-y-6 text-xs" onSubmit={(e) => void handleSubmit(e)}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <p className="text-muted-foreground">
              {validation.valid
                ? lang === 'en'
                  ? 'All required Resume Bank fields are complete.'
                  : 'جميع حقول التصفية المطلوبة مكتملة.'
                : lang === 'en'
                  ? `Required fields missing: ${validation.missingLabelsEn.join(', ')}`
                  : `حقول مطلوبة متبقية: ${validation.missingLabelsAr.join('، ')}`}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onViewCv(manualDoc)}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'View Original CV' : 'عرض السيرة الأصلية'}</span>
            </Button>
          </div>

          <div className="space-y-3">
            <p className="font-semibold text-foreground">
              {lang === 'en' ? '01. Core Profile & Location' : '01. البيانات الأساسية والموقع'}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-name`}>
                  {lang === 'en' ? 'Full Name *' : 'الاسم بالكامل *'}
                </Label>
                <Input
                  id={`${idPrefix}-name`}
                  inputSize="sm"
                  variant={attempted && validation.fieldErrors.candidateName ? 'error' : 'default'}
                  value={form.candidateName}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, candidateName: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-job`}>
                  {lang === 'en' ? 'Job Title *' : 'المسمى الوظيفي *'}
                </Label>
                <Input
                  id={`${idPrefix}-job`}
                  inputSize="sm"
                  variant={attempted && validation.fieldErrors.jobTitle ? 'error' : 'default'}
                  value={form.jobTitle}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, jobTitle: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-phone`}>
                  {lang === 'en' ? 'Phone No.' : 'رقم الهاتف'}
                </Label>
                <Input
                  id={`${idPrefix}-phone`}
                  inputSize="sm"
                  value={extended.phoneNo}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, phoneNo: e.target.value }))
                  }
                  placeholder="+20 10..."
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-english`}>
                  {lang === 'en' ? 'English Level *' : 'مستوى الإنجليزية *'}
                </Label>
                <Select
                  id={`${idPrefix}-english`}
                  inputSize="sm"
                  variant={attempted && validation.fieldErrors.englishLevel ? 'error' : 'default'}
                  value={form.englishLevel}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      englishLevel: e.target.value as EmployerEnglishLevel | '',
                    }))
                  }
                >
                  <option value="">
                    {lang === 'en' ? 'Select level...' : 'اختر المستوى...'}
                  </option>
                  {EMPLOYER_ENGLISH_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-dob`}>
                  {lang === 'en' ? 'Date of Birth' : 'تاريخ الميلاد'}
                </Label>
                <Input
                  id={`${idPrefix}-dob`}
                  type="date"
                  max={todayIso}
                  inputSize="sm"
                  variant={attempted && validation.fieldErrors.dateOfBirth ? 'error' : 'default'}
                  value={form.dateOfBirth}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dateOfBirth: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-age`}>
                  {lang === 'en' ? 'Calculated Age' : 'العمر المحسوب'}
                </Label>
                <div
                  id={`${idPrefix}-age`}
                  className="flex h-9 items-center justify-between rounded-lg border border-input bg-secondary/30 px-3 font-mono text-xs tabular-nums text-foreground"
                >
                  <span>
                    {calculatedAge.valid && calculatedAge.ageYears !== null
                      ? lang === 'en'
                        ? `${calculatedAge.ageYears} years`
                        : `${calculatedAge.ageYears} سنة`
                      : candidate.ageDisplay || '—'}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {lang === 'en' ? 'Auto' : 'تلقائي'}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-area`}>
                  {lang === 'en' ? 'Area / District *' : 'المنطقة / الحي *'}
                </Label>
                <Input
                  id={`${idPrefix}-area`}
                  inputSize="sm"
                  variant={attempted && validation.fieldErrors.area ? 'error' : 'default'}
                  value={form.area}
                  onChange={(e) => setForm((prev) => ({ ...prev, area: e.target.value }))}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-city`}>
                  {lang === 'en' ? 'City *' : 'المدينة *'}
                </Label>
                <Select
                  id={`${idPrefix}-city`}
                  inputSize="sm"
                  variant={attempted && validation.fieldErrors.city ? 'error' : 'default'}
                  value={form.city}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      city: e.target.value as EmployerUploadCity | '',
                    }))
                  }
                >
                  <option value="">{lang === 'en' ? 'Select city...' : 'اختر المدينة...'}</option>
                  {EMPLOYER_UPLOAD_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <p className="font-semibold text-foreground">
              {lang === 'en' ? '02. Education & Credentials' : '02. التعليم والشهادات'}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-major`}>
                  {lang === 'en' ? 'Education Major *' : 'التخصص الدراسي *'}
                </Label>
                <Input
                  id={`${idPrefix}-major`}
                  inputSize="sm"
                  variant={attempted && validation.fieldErrors.educationMajor ? 'error' : 'default'}
                  value={form.educationMajor}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, educationMajor: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-degree`}>
                  {lang === 'en' ? 'Education Degree' : 'الدرجة العلمية'}
                </Label>
                <Input
                  id={`${idPrefix}-degree`}
                  inputSize="sm"
                  value={extended.educationDegree}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, educationDegree: e.target.value }))
                  }
                  placeholder="e.g. Bachelor of Engineering"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-university`}>
                  {lang === 'en' ? 'University Name' : 'اسم الجامعة'}
                </Label>
                <Input
                  id={`${idPrefix}-university`}
                  inputSize="sm"
                  value={extended.universityName}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, universityName: e.target.value }))
                  }
                  placeholder="e.g. Cairo University"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-gradyear`}>
                  {lang === 'en' ? 'Graduation Year' : 'سنة التخرج'}
                </Label>
                <Input
                  id={`${idPrefix}-gradyear`}
                  inputSize="sm"
                  value={extended.graduationYear}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, graduationYear: e.target.value }))
                  }
                  placeholder="e.g. 2018"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor={`${idPrefix}-courses`}>
                {lang === 'en' ? 'Courses & Certifications' : 'الدورات والشهادات'}
              </Label>
              <Input
                id={`${idPrefix}-courses`}
                inputSize="sm"
                value={extended.courses}
                onChange={(e) =>
                  setExtended((prev) => ({ ...prev, courses: e.target.value }))
                }
                placeholder="e.g. PMP, CIPS, OSHA 30-Hour, Primavera P6"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-semibold text-foreground">
                  {lang === 'en'
                    ? `03. Work Experience * (${form.noPriorExperience ? 0 : form.experiences.length}/${MAX_EMPLOYER_EXPERIENCES})`
                    : `03. الخبرة العملية * (${form.noPriorExperience ? 0 : form.experiences.length}/${MAX_EMPLOYER_EXPERIENCES})`}
                </span>
                <Checkbox
                  id={`${idPrefix}-no-exp`}
                  checked={form.noPriorExperience}
                  onChange={(checked) =>
                    setForm((prev) => ({ ...prev, noPriorExperience: checked }))
                  }
                  label={
                    lang === 'en'
                      ? 'Fresh graduate / No prior experience'
                      : 'حديث تخرج / بدون خبرة'
                  }
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor={`${idPrefix}-total-yrs`} className="whitespace-nowrap">
                    {lang === 'en' ? 'Total Years:' : 'إجمالي السنوات:'}
                  </Label>
                  <Input
                    id={`${idPrefix}-total-yrs`}
                    inputSize="sm"
                    value={extended.totalYearsExperience}
                    onChange={(e) =>
                      setExtended((prev) => ({ ...prev, totalYearsExperience: e.target.value }))
                    }
                    className="w-24 font-mono tabular-nums"
                    placeholder="e.g. 7"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    form.noPriorExperience ||
                    form.experiences.length >= MAX_EMPLOYER_EXPERIENCES
                  }
                  onClick={addExperience}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Add Role' : 'إضافة خبرة'}</span>
                </Button>
              </div>
            </div>

            {!form.noPriorExperience && (
              <div className="space-y-2.5">
                {form.experiences.map((exp, idx) => {
                  const isPresent = exp.end === 'Present';
                  return (
                    <div
                      key={`${idPrefix}-exp-${idx}`}
                      className="grid gap-2 rounded-lg border border-border bg-secondary/20 p-3 sm:grid-cols-12 sm:items-end"
                    >
                      <div className="space-y-1 sm:col-span-3">
                        <Label htmlFor={`${idPrefix}-exp-job-${idx}`}>
                          {lang === 'en' ? `Job #${idx + 1} *` : `الوظيفة #${idx + 1} *`}
                        </Label>
                        <Input
                          id={`${idPrefix}-exp-job-${idx}`}
                          inputSize="sm"
                          value={exp.job}
                          onChange={(e) => updateExperience(idx, 'job', e.target.value)}
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-3">
                        <Label htmlFor={`${idPrefix}-exp-co-${idx}`}>
                          {lang === 'en' ? 'Company *' : 'الشركة *'}
                        </Label>
                        <Input
                          id={`${idPrefix}-exp-co-${idx}`}
                          inputSize="sm"
                          value={exp.company}
                          onChange={(e) => updateExperience(idx, 'company', e.target.value)}
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label htmlFor={`${idPrefix}-exp-start-${idx}`}>
                          {lang === 'en' ? 'Start' : 'البداية'}
                        </Label>
                        <Input
                          id={`${idPrefix}-exp-start-${idx}`}
                          type="month"
                          inputSize="sm"
                          value={exp.start}
                          onChange={(e) => updateExperience(idx, 'start', e.target.value)}
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-3">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor={`${idPrefix}-exp-end-${idx}`}>
                            {lang === 'en' ? 'End' : 'النهاية'}
                          </Label>
                          <Checkbox
                            id={`${idPrefix}-exp-present-${idx}`}
                            checked={isPresent}
                            onChange={(checked) =>
                              updateExperience(idx, 'end', checked ? 'Present' : '')
                            }
                            label={lang === 'en' ? 'Present' : 'حتى الآن'}
                          />
                        </div>
                        {isPresent ? (
                          <div className="flex h-9 items-center rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground">
                            {lang === 'en' ? 'Present (Current)' : 'حتى الآن'}
                          </div>
                        ) : (
                          <Input
                            id={`${idPrefix}-exp-end-${idx}`}
                            type="month"
                            inputSize="sm"
                            value={exp.end}
                            onChange={(e) => updateExperience(idx, 'end', e.target.value)}
                          />
                        )}
                      </div>
                      <div className="flex justify-end sm:col-span-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={form.experiences.length <= 1}
                          aria-label={lang === 'en' ? 'Remove experience' : 'حذف الخبرة'}
                          onClick={() => removeExperience(idx)}
                        >
                          <Trash2
                            className="h-3.5 w-3.5 text-red-600 dark:text-red-400"
                            aria-hidden="true"
                          />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {attempted && validation.fieldErrors.experiences && (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {validation.fieldErrors.experiences}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-duties`}>
                  {lang === 'en' ? 'Key Duties & Responsibilities' : 'المهام والمسؤوليات'}
                </Label>
                <Textarea
                  id={`${idPrefix}-duties`}
                  rows={3}
                  value={extended.duties}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, duties: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-achievements`}>
                  {lang === 'en' ? 'Key Achievements' : 'الإنجازات الرئيسية'}
                </Label>
                <Textarea
                  id={`${idPrefix}-achievements`}
                  rows={3}
                  value={extended.achievements}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, achievements: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <p className="font-semibold text-foreground">
              {lang === 'en' ? '04. Skills, Software & Recruiter Notes' : '04. المهارات والبرامج وملاحظات المسؤول'}
            </p>
            <div className="space-y-1.5">
              <Label>
                {lang === 'en' ? 'Software Proficiency (Multi-select)' : 'إجادة البرامج'}
              </Label>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {EMPLOYER_SOFTWARE_OPTIONS.map((sw) => (
                  <Checkbox
                    key={sw}
                    id={`${idPrefix}-sw-${sw}`}
                    checked={form.softwareSkills.includes(sw)}
                    onChange={(checked) => toggleSoftware(sw, checked)}
                    label={sw}
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-tech-skills`}>
                  {lang === 'en' ? 'Technical Skills' : 'المهارات التقنية'}
                </Label>
                <Input
                  id={`${idPrefix}-tech-skills`}
                  inputSize="sm"
                  value={extended.skillsTechnical}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, skillsTechnical: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-soft-skills`}>
                  {lang === 'en' ? 'Soft Skills' : 'المهارات الشخصية'}
                </Label>
                <Input
                  id={`${idPrefix}-soft-skills`}
                  inputSize="sm"
                  value={extended.skillsSoft}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, skillsSoft: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-lang-skills`}>
                  {lang === 'en' ? 'Languages' : 'اللغات'}
                </Label>
                <Input
                  id={`${idPrefix}-lang-skills`}
                  inputSize="sm"
                  value={extended.skillsLanguage}
                  onChange={(e) =>
                    setExtended((prev) => ({ ...prev, skillsLanguage: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-company`}>
                  {lang === 'en' ? 'Company / Team Tag' : 'وسم الشركة / الفريق'}
                </Label>
                <Input
                  id={`${idPrefix}-company`}
                  inputSize="sm"
                  value={form.companyName}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, companyName: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${idPrefix}-notes`}>
                  {lang === 'en' ? 'Recruiter Notes' : 'ملاحظات مسؤول التوظيف'}
                </Label>
                <Input
                  id={`${idPrefix}-notes`}
                  inputSize="sm"
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              <span>{lang === 'en' ? 'Cancel' : 'إلغاء'}</span>
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {saving
                  ? lang === 'en'
                    ? 'Saving Changes...'
                    : 'جاري حفظ التعديلات...'
                  : lang === 'en'
                    ? 'Save All Changes'
                    : 'حفظ جميع التعديلات'}
              </span>
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
