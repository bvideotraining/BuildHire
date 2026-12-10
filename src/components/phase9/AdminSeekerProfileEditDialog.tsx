import React, { useEffect, useMemo, useState } from 'react';
import { PauseCircle, Save, ShieldCheck } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { AvailabilityStatus, ProfilePrivacy, SpecializationTrack } from '../../lib/firebase';
import type { AdminSeekerProfileEditInput, AdminSeekerProfileRecord } from '../../lib/adminFirestore';
import type { SeekerModerationStatus } from '../../lib/seekerModeration';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getDropdownOptionLabel, getVisibleDropdownOptions } from '../../lib/dropdownCatalog';
import { Button } from '../ui/button';
import { StatusMarker } from '../ui/card';
import { Dialog } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';

interface AdminSeekerProfileEditDialogProps {
  open: boolean;
  profile: AdminSeekerProfileRecord | null;
  lang: Lang;
  busy: boolean;
  onClose: () => void;
  onSave: (profile: AdminSeekerProfileRecord, updates: AdminSeekerProfileEditInput) => Promise<void>;
}

export function AdminSeekerProfileEditDialog({
  open,
  profile,
  lang,
  busy,
  onClose,
  onSave,
}: AdminSeekerProfileEditDialogProps) {
  const { dropdowns } = useSiteConfig();

  const visibleSpecializations = useMemo(
    () => getVisibleDropdownOptions(dropdowns.specializations),
    [dropdowns.specializations]
  );
  const visibleCities = useMemo(
    () => getVisibleDropdownOptions(dropdowns.cities),
    [dropdowns.cities]
  );
  const visibleAvailability = useMemo(
    () => getVisibleDropdownOptions(dropdowns.availabilityOptions),
    [dropdowns.availabilityOptions]
  );

  const [displayName, setDisplayName] = useState('');
  const [headline, setHeadline] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [specialization, setSpecialization] = useState<SpecializationTrack>('SITE_ENGINEERING');
  const [yearsExperience, setYearsExperience] = useState(0);
  const [city, setCity] = useState('Cairo');
  const [availability, setAvailability] = useState<AvailabilityStatus>('IMMEDIATE');
  const [privacy, setPrivacy] = useState<ProfilePrivacy>('PUBLIC');
  const [moderationStatus, setModerationStatus] = useState<SeekerModerationStatus>('ACTIVE');
  const [moderationNote, setModerationNote] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [certificationsText, setCertificationsText] = useState('');
  const [languagesText, setLanguagesText] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [educationText, setEducationText] = useState('');
  const [experienceText, setExperienceText] = useState('');
  const [willingToRelocate, setWillingToRelocate] = useState(false);
  const [remoteSiteOk, setRemoteSiteOk] = useState(false);
  const [shiftWorkOk, setShiftWorkOk] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.displayName || '');
    setHeadline(profile.headline || '');
    setJobTitle(profile.jobTitle || '');
    setSpecialization((profile.specialization as SpecializationTrack) || 'SITE_ENGINEERING');
    setYearsExperience(Number(profile.yearsExperience) || 0);
    setCity(profile.city || 'Cairo');
    setAvailability((profile.availability as AvailabilityStatus) || 'IMMEDIATE');
    setPrivacy(profile.privacy || 'PUBLIC');
    setModerationStatus(profile.moderationStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE');
    setModerationNote(profile.moderationNote || '');
    setSkillsText(profile.skillsText || '');
    setCertificationsText(profile.certificationsText || '');
    setLanguagesText(profile.languagesText || '');
    setLinkedinUrl(profile.linkedinUrl || '');
    setSummary(profile.summary || '');
    setEducationText(profile.educationText || '');
    setExperienceText(profile.experienceText || '');
    setWillingToRelocate(Boolean(profile.willingToRelocate));
    setRemoteSiteOk(Boolean(profile.remoteSiteOk));
    setShiftWorkOk(Boolean(profile.shiftWorkOk));
    setFormError(null);
  }, [open, profile]);

  if (!profile) return null;

  const isSuspended = moderationStatus === 'SUSPENDED';

  const handleModerationStatusChange = (nextStatus: SeekerModerationStatus) => {
    setModerationStatus(nextStatus);
    if (nextStatus === 'SUSPENDED') {
      setPrivacy('HIDDEN');
    } else if (privacy === 'HIDDEN') {
      const restored =
        profile.preSuspendPrivacy && profile.preSuspendPrivacy !== 'HIDDEN'
          ? profile.preSuspendPrivacy
          : 'PUBLIC';
      setPrivacy(restored);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setFormError(
        lang === 'en'
          ? 'Candidate full name must be at least 2 characters.'
          : 'يجب أن يكون الاسم الكامل حرفين على الأقل.'
      );
      return;
    }
    if (headline.trim().length < 3) {
      setFormError(
        lang === 'en'
          ? 'Professional headline must be at least 3 characters.'
          : 'يجب أن يكون المسمى المهني 3 أحرف على الأقل.'
      );
      return;
    }
    setFormError(null);
    await onSave(profile, {
      displayName: displayName.trim(),
      headline: headline.trim(),
      jobTitle: jobTitle.trim(),
      specialization,
      yearsExperience: Math.max(0, Math.min(60, Number(yearsExperience) || 0)),
      city: city.trim() || 'Cairo',
      availability,
      privacy: isSuspended ? 'HIDDEN' : privacy,
      moderationStatus,
      moderationNote: moderationNote.trim(),
      skillsText: skillsText.trim(),
      certificationsText: certificationsText.trim(),
      languagesText: languagesText.trim(),
      linkedinUrl: linkedinUrl.trim(),
      summary: summary.trim(),
      educationText: educationText.trim(),
      experienceText: experienceText.trim(),
      willingToRelocate,
      remoteSiteOk,
      shiftWorkOk,
    });
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      size="lg"
      title={
        lang === 'en'
          ? `Edit Job Seeker Profile · ${profile.displayName}`
          : `تعديل ملف الباحث عن عمل · ${profile.displayName}`
      }
      description={
        lang === 'en'
          ? `${profile.userEmail ? `${profile.userEmail} · ` : ''}${profile.uid} · ${
              profile.source === 'catalog' ? 'Catalog Profile' : 'Registered Profile'
            }`
          : `${profile.userEmail ? `${profile.userEmail} · ` : ''}${profile.uid} · ${
              profile.source === 'catalog' ? 'ملف افتراضي' : 'ملف مسجل'
            }`
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {/* Moderation Status & Directory Visibility Control */}
        <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {lang === 'en'
                ? 'Moderation & Talent Directory Visibility'
                : 'حالة المراجعة والظهور في دليل الكفاءات'}
            </span>
            <StatusMarker tone={isSuspended ? 'danger' : privacy === 'HIDDEN' ? 'urgent' : 'verified'}>
              {isSuspended
                ? lang === 'en'
                  ? 'SUSPENDED · Hidden from Directory'
                  : 'موقوف · مخفي من الدليل'
                : privacy === 'HIDDEN'
                  ? lang === 'en'
                    ? 'ACTIVE · Hidden'
                    : 'نشط · مخفي'
                  : lang === 'en'
                    ? `ACTIVE · ${privacy}`
                    : `نشط · ${privacy}`}
            </StatusMarker>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="adm-seeker-mod-status">
                {lang === 'en' ? 'Moderation Status' : 'حالة المراجعة'}
              </Label>
              <Select
                id="adm-seeker-mod-status"
                inputSize="sm"
                value={moderationStatus}
                onChange={(e) =>
                  handleModerationStatusChange(e.target.value as SeekerModerationStatus)
                }
              >
                <option value="ACTIVE">
                  {lang === 'en' ? 'ACTIVE (Allowed in Talent Directory)' : 'ACTIVE (مسموح في دليل الكفاءات)'}
                </option>
                <option value="SUSPENDED">
                  {lang === 'en' ? 'SUSPENDED (Hide from Talent Directory)' : 'SUSPENDED (إخفاء من دليل الكفاءات)'}
                </option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adm-seeker-privacy">
                {lang === 'en' ? 'Directory Visibility' : 'خصوصية الظهور'}
              </Label>
              <Select
                id="adm-seeker-privacy"
                inputSize="sm"
                disabled={isSuspended}
                value={isSuspended ? 'HIDDEN' : privacy}
                onChange={(e) => setPrivacy(e.target.value as ProfilePrivacy)}
              >
                <option value="PUBLIC">
                  {lang === 'en' ? 'PUBLIC (Visible in Directory & Public Link)' : 'PUBLIC (ظاهر في الدليل والرابط العام)'}
                </option>
                <option value="EMPLOYERS_ONLY">
                  {lang === 'en' ? 'EMPLOYERS_ONLY (Visible in Talent Directory)' : 'EMPLOYERS_ONLY (ظاهر لأصحاب العمل)'}
                </option>
                <option value="HIDDEN">
                  {lang === 'en' ? 'HIDDEN (Excluded from Talent Directory)' : 'HIDDEN (مخفي من دليل الكفاءات)'}
                </option>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="adm-seeker-mod-note">
                {lang === 'en' ? 'Moderation Note (Optional)' : 'سبب التعديل أو الإيقاف (اختياري)'}
              </Label>
              <Input
                id="adm-seeker-mod-note"
                inputSize="sm"
                value={moderationNote}
                onChange={(e) => setModerationNote(e.target.value)}
                maxLength={300}
                placeholder={
                  lang === 'en'
                    ? 'e.g. Unverified credentials pending review, or profile details corrected'
                    : 'مثال: بانتظار مراجعة الشهادات أو تم تحديث البيانات'
                }
              />
            </div>
          </div>

          {isSuspended && (
            <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
              <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'While suspended, this profile is hidden from Talent Directory and Public Profile links, and the owner cannot unhide it.'
                  : 'أثناء الإيقاف يتم إخفاء الملف من دليل الكفاءات والرابط العام ولا يمكن لصاحبه إظهاره.'}
              </span>
            </p>
          )}
        </div>

        {/* Core Identity */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-name">
              {lang === 'en' ? 'Full Name *' : 'الاسم الكامل *'}
            </Label>
            <Input
              id="adm-seeker-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={120}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-job-title">
              {lang === 'en' ? 'Job Title' : 'المسمى الوظيفي'}
            </Label>
            <Input
              id="adm-seeker-job-title"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              maxLength={140}
              placeholder={lang === 'en' ? 'e.g. Senior Site Civil Engineer' : 'مثال: مهندس موقع أول'}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="adm-seeker-headline">
              {lang === 'en' ? 'Professional Headline *' : 'العنوان المهني *'}
            </Label>
            <Input
              id="adm-seeker-headline"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              maxLength={180}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-spec">
              {lang === 'en' ? 'Specialization Track' : 'مسار التخصص'}
            </Label>
            <Select
              id="adm-seeker-spec"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value as SpecializationTrack)}
            >
              {!visibleSpecializations.some((o) => o.value === specialization) && specialization && (
                <option value={specialization}>
                  {getDropdownOptionLabel(dropdowns.specializations, specialization, lang)}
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
            <Label htmlFor="adm-seeker-years">
              {lang === 'en' ? 'Years of Experience' : 'سنوات الخبرة'}
            </Label>
            <Input
              id="adm-seeker-years"
              type="number"
              min={0}
              max={60}
              value={yearsExperience}
              onChange={(e) => setYearsExperience(Number(e.target.value) || 0)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-city">
              {lang === 'en' ? 'City / Base' : 'المدينة'}
            </Label>
            <Select
              id="adm-seeker-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              {!visibleCities.some((o) => o.value === city) && city && (
                <option value={city}>{city}</option>
              )}
              {visibleCities.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {lang === 'ar' ? opt.labelAr : opt.labelEn}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-availability">
              {lang === 'en' ? 'Availability' : 'الجاهزية للعمل'}
            </Label>
            <Select
              id="adm-seeker-availability"
              value={availability}
              onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
            >
              {!visibleAvailability.some((o) => o.value === availability) && availability && (
                <option value={availability}>{availability}</option>
              )}
              {visibleAvailability.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {lang === 'ar' ? opt.labelAr : opt.labelEn}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Credentials & Mobility */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-skills">
              {lang === 'en' ? 'Core Skills' : 'المهارات الأساسية'}
            </Label>
            <Input
              id="adm-seeker-skills"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              maxLength={600}
              placeholder="AutoCAD, Primavera P6, FIDIC"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-certs">
              {lang === 'en' ? 'Certifications' : 'الشهادات المهنية'}
            </Label>
            <Input
              id="adm-seeker-certs"
              value={certificationsText}
              onChange={(e) => setCertificationsText(e.target.value)}
              maxLength={500}
              placeholder="PMP, OSHA 30-Hr, NEBOSH"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-langs">
              {lang === 'en' ? 'Languages' : 'اللغات'}
            </Label>
            <Input
              id="adm-seeker-langs"
              value={languagesText}
              onChange={(e) => setLanguagesText(e.target.value)}
              maxLength={400}
              placeholder="Arabic (Native), English (Fluent)"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-linkedin">
              {lang === 'en' ? 'LinkedIn URL' : 'رابط لينكدإن'}
            </Label>
            <Input
              id="adm-seeker-linkedin"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://linkedin.com/in/..."
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 rounded-lg border border-border bg-card px-4 py-3">
          <Checkbox
            id="adm-seeker-relocate"
            checked={willingToRelocate}
            onChange={setWillingToRelocate}
            label={lang === 'en' ? 'Willing to relocate' : 'متاح للانتقال'}
          />
          <Checkbox
            id="adm-seeker-remote"
            checked={remoteSiteOk}
            onChange={setRemoteSiteOk}
            label={lang === 'en' ? 'Remote site ready' : 'متاح للمواقع النائية'}
          />
          <Checkbox
            id="adm-seeker-shift"
            checked={shiftWorkOk}
            onChange={setShiftWorkOk}
            label={lang === 'en' ? 'Shift work ready' : 'متاح لنظام الورديات'}
          />
        </div>

        {/* Extended Resume Details */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="adm-seeker-summary">
              {lang === 'en' ? 'Professional Summary' : 'الملخص المهني'}
            </Label>
            <Textarea
              id="adm-seeker-summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={1500}
              rows={2}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="adm-seeker-edu">
                {lang === 'en' ? 'Education' : 'التعليم والمؤهلات'}
              </Label>
              <Textarea
                id="adm-seeker-edu"
                value={educationText}
                onChange={(e) => setEducationText(e.target.value)}
                maxLength={1500}
                rows={3}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adm-seeker-exp">
                {lang === 'en' ? 'Work Experience' : 'الخبرات العملية'}
              </Label>
              <Textarea
                id="adm-seeker-exp"
                value={experienceText}
                onChange={(e) => setExperienceText(e.target.value)}
                maxLength={4000}
                rows={3}
              />
            </div>
          </div>
        </div>

        {formError && (
          <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            {formError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-[11px] text-muted-foreground">
            <ShieldCheck className="me-1 inline h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {lang === 'en'
              ? 'Changes sync immediately to Firestore and Talent Directory.'
              : 'تُحفظ التعديلات فوراً في قاعدة البيانات ودليل الكفاءات.'}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onClose}
            >
              {lang === 'en' ? 'Cancel' : 'إلغاء'}
            </Button>
            <Button type="submit" size="sm" disabled={busy}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {busy
                  ? lang === 'en'
                    ? 'Saving...'
                    : 'جارٍ الحفظ...'
                  : lang === 'en'
                    ? 'Save Profile Changes'
                    : 'حفظ التعديلات'}
              </span>
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
