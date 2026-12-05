import { useMemo, useState } from 'react';
import { Check, Eye, Loader2, Plus, Trash2, X } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { EmployerResumeDoc } from '../../lib/resumeBankFirestore';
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
  type SanitizedEmployerManualIntake,
} from '../../lib/resumeBankIntake';
import { Button } from '../ui/button';
import { Checkbox, Input, Label, Select } from '../ui/form-controls';

interface EmployerMetadataInlineEditorProps {
  docItem: EmployerResumeDoc;
  lang: Lang;
  hasExtractedRow: boolean;
  saving: boolean;
  onCancel: () => void;
  onViewCv: () => void;
  onSave: (
    sanitized: SanitizedEmployerManualIntake,
    syncExtractedSheet: boolean
  ) => Promise<void> | void;
}

export function EmployerMetadataInlineEditor({
  docItem,
  lang,
  hasExtractedRow,
  saving,
  onCancel,
  onViewCv,
  onSave,
}: EmployerMetadataInlineEditorProps) {
  const [form, setForm] = useState<EmployerManualIntakeForm>(() =>
    createEmployerIntakeFormFromRecord(docItem)
  );
  const [attempted, setAttempted] = useState(false);
  const [syncSheet, setSyncSheet] = useState(hasExtractedRow);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const calculatedAge = useMemo(
    () => calculateAgeFromDob(form.dateOfBirth),
    [form.dateOfBirth]
  );
  const validation = useMemo(
    () => validateEmployerManualIntake(form),
    [form]
  );

  const toggleSoftware = (sw: EmployerSoftwareOption, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      softwareSkills: toggleEmployerSoftwareSelection(prev.softwareSkills, sw, checked),
    }));
  };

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) {
      setAttempted(true);
      return;
    }
    const sanitized = sanitizeEmployerManualIntake(form);
    void onSave(sanitized, syncSheet && hasExtractedRow);
  };

  const idPrefix = `rb-edit-${docItem.id}`;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 bg-secondary/20 px-5 py-4 text-start"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-semibold text-foreground">
            {lang === 'en'
              ? `Edit Candidate Metadata · ${docItem.fileName}`
              : `تعديل بيانات المرشح · ${docItem.fileName}`}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {validation.valid
              ? lang === 'en'
                ? 'All required filtering fields are complete.'
                : 'جميع حقول التصفية المطلوبة مكتملة.'
              : lang === 'en'
                ? `Missing required fields: ${validation.missingLabelsEn.join(', ')}`
                : `الحقول المطلوبة المتبقية: ${validation.missingLabelsAr.join('، ')}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onViewCv}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'View CV' : 'عرض السيرة'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={onCancel}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Cancel' : 'إلغاء'}</span>
          </Button>
        </div>
      </div>

      {/* Primary Candidate Fields */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-name`}>
            {lang === 'en' ? 'Name *' : 'الاسم *'}
          </Label>
          <Input
            id={`${idPrefix}-name`}
            inputSize="sm"
            variant={attempted && validation.fieldErrors.candidateName ? 'error' : 'default'}
            value={form.candidateName}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, candidateName: e.target.value }))
            }
            placeholder={lang === 'en' ? 'Full candidate name' : 'اسم المرشح بالكامل'}
          />
          {attempted && validation.fieldErrors.candidateName && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {validation.fieldErrors.candidateName}
            </p>
          )}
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
            placeholder={lang === 'en' ? 'e.g. HR Manager' : 'مثال: مدير موارد بشرية'}
          />
          {attempted && validation.fieldErrors.jobTitle && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {validation.fieldErrors.jobTitle}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-dob`}>
            {lang === 'en' ? 'Date of Birth (Optional)' : 'تاريخ الميلاد (اختياري)'}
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
          {attempted && validation.fieldErrors.dateOfBirth && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {validation.fieldErrors.dateOfBirth}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-age`}>
            {lang === 'en' ? 'Age (Calculated by DOB)' : 'العمر (تلقائي)'}
          </Label>
          <div
            id={`${idPrefix}-age`}
            className="flex h-9 items-center justify-between rounded-lg border border-input bg-card px-3 font-mono text-xs tabular-nums text-foreground"
          >
            <span>
              {calculatedAge.valid && calculatedAge.ageYears !== null
                ? lang === 'en'
                  ? `${calculatedAge.ageYears} years`
                  : `${calculatedAge.ageYears} سنة`
                : '—'}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {lang === 'en' ? 'Auto' : 'تلقائي'}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-area`}>
            {lang === 'en' ? 'Area *' : 'المنطقة / الحي *'}
          </Label>
          <Input
            id={`${idPrefix}-area`}
            inputSize="sm"
            variant={attempted && validation.fieldErrors.area ? 'error' : 'default'}
            value={form.area}
            onChange={(e) => setForm((prev) => ({ ...prev, area: e.target.value }))}
            placeholder={lang === 'en' ? 'e.g. Nasr City, Maadi' : 'مثال: مدينة نصر، المعادي'}
          />
          {attempted && validation.fieldErrors.area && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {validation.fieldErrors.area}
            </p>
          )}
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
          {attempted && validation.fieldErrors.city && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {validation.fieldErrors.city}
            </p>
          )}
        </div>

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
            placeholder={lang === 'en' ? 'e.g. Business Admin, Civil Eng' : 'مثال: إدارة أعمال'}
          />
          {attempted && validation.fieldErrors.educationMajor && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {validation.fieldErrors.educationMajor}
            </p>
          )}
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
              {lang === 'en' ? 'Select English level...' : 'اختر مستوى الإنجليزية...'}
            </option>
            {EMPLOYER_ENGLISH_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </Select>
          {attempted && validation.fieldErrors.englishLevel && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {validation.fieldErrors.englishLevel}
            </p>
          )}
        </div>
      </div>

      {/* Experience Builder (up to 3) */}
      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-xs font-semibold text-foreground">
              {lang === 'en'
                ? `Experience * (${form.noPriorExperience ? 0 : form.experiences.length}/${MAX_EMPLOYER_EXPERIENCES} max)`
                : `الخبرات * (${form.noPriorExperience ? 0 : form.experiences.length}/${MAX_EMPLOYER_EXPERIENCES})`}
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
            <span>
              {lang === 'en'
                ? `Add Experience (${form.experiences.length}/${MAX_EMPLOYER_EXPERIENCES})`
                : `إضافة خبرة (${form.experiences.length}/${MAX_EMPLOYER_EXPERIENCES})`}
            </span>
          </Button>
        </div>

        {!form.noPriorExperience && (
          <div className="space-y-2">
            {form.experiences.map((exp, idx) => {
              const isPresent = exp.end === 'Present';
              return (
                <div
                  key={`${idPrefix}-exp-${idx}`}
                  className="grid gap-2 border-t border-border/60 pt-2 sm:grid-cols-12 sm:items-end"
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
                      placeholder={lang === 'en' ? 'Job role' : 'المسمى الوظيفي'}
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
                      placeholder={lang === 'en' ? 'Company name' : 'اسم الشركة'}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor={`${idPrefix}-exp-start-${idx}`}>
                      {lang === 'en' ? 'Start (Optional)' : 'البداية (اختياري)'}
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
                        {lang === 'en' ? 'End (Optional)' : 'النهاية (اختياري)'}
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
      </div>

      {/* Software Multi-Checkbox & Optional Notes */}
      <div className="grid gap-3 border-t border-border pt-3 lg:grid-cols-12">
        <div className="space-y-1.5 lg:col-span-6">
          <Label>
            {lang === 'en' ? 'Software Proficiency (Multi-select)' : 'إجادة البرامج'}
          </Label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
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

        <div className="space-y-1 lg:col-span-3">
          <Label htmlFor={`${idPrefix}-company`}>
            {lang === 'en' ? 'Company / Team Tag' : 'اسم الشركة / الفريق'}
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

        <div className="space-y-1 lg:col-span-3">
          <Label htmlFor={`${idPrefix}-notes`}>
            {lang === 'en' ? 'Recruiter Notes' : 'ملاحظات'}
          </Label>
          <Input
            id={`${idPrefix}-notes`}
            inputSize="sm"
            value={form.notes}
            onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <div>
          {hasExtractedRow && (
            <Checkbox
              id={`${idPrefix}-sync-sheet`}
              checked={syncSheet}
              onChange={setSyncSheet}
              label={
                lang === 'en'
                  ? 'Also sync updated fields to Extracted Sheet row'
                  : 'مزامنة الحقول المحدثة مع صف جدول الاستخراج'
              }
            />
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={saving}
            onClick={onCancel}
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
                  ? 'Saving...'
                  : 'جاري الحفظ...'
                : lang === 'en'
                  ? 'Save Metadata'
                  : 'حفظ البيانات'}
            </span>
          </Button>
        </div>
      </div>
    </form>
  );
}
