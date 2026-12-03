import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Check, HardHat, Save, ShieldCheck } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  getEmployerCompany,
  getSeekerProfile,
  saveEmployerCompany,
  saveSeekerProfile,
  type AvailabilityStatus,
  type EmployerCompanyDoc,
  type ProfilePrivacy,
  type SeekerProfileInput,
  type SpecializationTrack,
} from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Input, Label, Select, Switch, Textarea } from '../ui/form-controls';
import { Skeleton, type ToastItem } from '../ui/feedback-data';
import { ProtectedRoute } from './ProtectedRoute';

interface OnboardingWizardsProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onScrollToAuth?: () => void;
}

type WizardTab = 'seeker' | 'employer';

function computeSeekerCompleteness(draft: Omit<SeekerProfileInput, 'completenessScore'>): number {
  const weights: { met: boolean; points: number }[] = [
    { met: draft.displayName.trim().length >= 2, points: 15 },
    { met: draft.headline.trim().length >= 4, points: 15 },
    { met: Boolean(draft.specialization), points: 10 },
    { met: draft.yearsExperience >= 0 && draft.city.trim().length >= 2, points: 15 },
    { met: Boolean(draft.availability), points: 10 },
    { met: draft.skillsText.trim().length >= 4, points: 15 },
    { met: draft.certificationsText.trim().length >= 3, points: 15 },
    { met: Boolean(draft.privacy), points: 5 },
  ];
  return weights.reduce((acc, item) => acc + (item.met ? item.points : 0), 0);
}

export function OnboardingWizards({ lang, onPushToast, onScrollToAuth }: OnboardingWizardsProps) {
  const { user, userDoc, effectiveRole } = useAuth();
  const { dropdowns } = useSiteConfig();
  const [activeTab, setActiveTab] = useState<WizardTab>('seeker');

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

  useEffect(() => {
    if (effectiveRole === 'EMPLOYER') {
      setActiveTab('employer');
    } else if (effectiveRole === 'JOB_SEEKER') {
      setActiveTab('seeker');
    }
  }, [effectiveRole]);

  // Seeker wizard state
  const [seekerStep, setSeekerStep] = useState<1 | 2 | 3>(1);
  const [seekerLoading, setSeekerLoading] = useState(false);
  const [seekerSaving, setSeekerSaving] = useState(false);
  const [seekerError, setSeekerError] = useState<string | null>(null);
  const [seekerForm, setSeekerForm] = useState<Omit<SeekerProfileInput, 'completenessScore'>>({
    displayName: '',
    headline: '',
    specialization: 'SITE_ENGINEERING',
    yearsExperience: 3,
    city: 'Cairo',
    availability: 'IMMEDIATE',
    willingToRelocate: true,
    remoteSiteOk: true,
    shiftWorkOk: false,
    privacy: 'EMPLOYERS_ONLY',
    certificationsText: '',
    skillsText: '',
  });

  // Employer wizard state
  const [employerStep, setEmployerStep] = useState<1 | 2 | 3>(1);
  const [employerLoading, setEmployerLoading] = useState(false);
  const [employerSaving, setEmployerSaving] = useState(false);
  const [employerError, setEmployerError] = useState<string | null>(null);
  const [savedCompany, setSavedCompany] = useState<EmployerCompanyDoc | null>(null);
  const [employerForm, setEmployerForm] = useState({
    name: '',
    industrySector: 'Commercial & Civil Construction',
    companySize: '51-200',
    headquarters: 'Cairo, Egypt',
    safetyRecordText: '',
  });

  const completenessScore = useMemo(() => computeSeekerCompleteness(seekerForm), [seekerForm]);

  const loadRoleData = useCallback(async () => {
    if (!user || !user.emailVerified) return;

    if (effectiveRole === 'JOB_SEEKER' || effectiveRole === 'ADMIN') {
      setSeekerLoading(true);
      setSeekerError(null);
      try {
        const existing = await getSeekerProfile(user.uid);
        if (existing) {
          setSeekerForm({
            displayName: existing.displayName,
            headline: existing.headline,
            specialization: existing.specialization,
            yearsExperience: existing.yearsExperience,
            city: existing.city,
            availability: existing.availability,
            willingToRelocate: existing.willingToRelocate,
            remoteSiteOk: existing.remoteSiteOk,
            shiftWorkOk: existing.shiftWorkOk,
            privacy: existing.privacy,
            certificationsText: existing.certificationsText,
            skillsText: existing.skillsText,
          });
        } else {
          setSeekerForm((prev) => ({
            ...prev,
            displayName: prev.displayName || userDoc?.displayName || user.displayName || '',
            specialization: userDoc?.specialization ?? prev.specialization,
          }));
        }
      } catch (err) {
        setSeekerError(err instanceof Error ? err.message : 'Unable to load seeker profile.');
      } finally {
        setSeekerLoading(false);
      }
    }

    if (effectiveRole === 'EMPLOYER' || effectiveRole === 'ADMIN') {
      setEmployerLoading(true);
      setEmployerError(null);
      try {
        const company = await getEmployerCompany(user.uid);
        if (company) {
          setSavedCompany(company);
          setEmployerForm({
            name: company.name,
            industrySector: company.industrySector,
            companySize: company.companySize,
            headquarters: company.headquarters,
            safetyRecordText: company.safetyRecordText,
          });
        }
      } catch (err) {
        setEmployerError(err instanceof Error ? err.message : 'Unable to load employer company.');
      } finally {
        setEmployerLoading(false);
      }
    }
  }, [user, userDoc, effectiveRole]);

  useEffect(() => {
    void loadRoleData();
  }, [loadRoleData]);

  const handleSaveSeeker = async () => {
    if (!user) return;
    setSeekerError(null);
    if (seekerForm.displayName.trim().length < 2 || seekerForm.headline.trim().length < 2) {
      setSeekerError(
        lang === 'en'
          ? 'Full name and professional headline are required before saving.'
          : 'الاسم الكامل والمسمى الوظيفي مطلوبان قبل الحفظ.'
      );
      return;
    }

    setSeekerSaving(true);
    try {
      await saveSeekerProfile(user.uid, {
        ...seekerForm,
        completenessScore,
      });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Seeker profile saved' : 'تم حفظ ملف الباحث عن عمل',
        message: `${completenessScore}% ${lang === 'en' ? 'complete' : 'مكتمل'}`,
      });
    } catch (err) {
      setSeekerError(err instanceof Error ? err.message : 'Failed to save seeker profile.');
    } finally {
      setSeekerSaving(false);
    }
  };

  const handleSaveEmployer = async () => {
    if (!user) return;
    setEmployerError(null);
    if (employerForm.name.trim().length < 2 || employerForm.headquarters.trim().length < 2) {
      setEmployerError(
        lang === 'en'
          ? 'Company name and headquarters location are required.'
          : 'اسم الشركة ومقرها الرئيسي مطلوبان.'
      );
      return;
    }

    setEmployerSaving(true);
    try {
      const saved = await saveEmployerCompany(user.uid, employerForm);
      setSavedCompany(saved);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Employer company saved' : 'تم حفظ ملف الشركة',
        message: `${saved.name} · ${saved.verificationStatus}`,
      });
    } catch (err) {
      setEmployerError(err instanceof Error ? err.message : 'Failed to save employer company.');
    } finally {
      setEmployerSaving(false);
    }
  };

  const seekerSteps = [
    { step: 1 as const, label: { en: 'Identity & Track', ar: 'الهوية والتخصص' } },
    { step: 2 as const, label: { en: 'Site Logistics', ar: 'لوجستيات الموقع' } },
    { step: 3 as const, label: { en: 'Credentials & Privacy', ar: 'الشهادات والخصوصية' } },
  ];

  const employerSteps = [
    { step: 1 as const, label: { en: 'Company Identity', ar: 'هوية الشركة' } },
    { step: 2 as const, label: { en: 'Sector & Scale', ar: 'القطاع والحجم' } },
    { step: 3 as const, label: { en: 'Safety & Verification', ar: 'السلامة والاعتماد' } },
  ];

  return (
    <section id="onboarding" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {lang === 'en'
              ? 'Role-Protected Onboarding Wizards'
              : 'معالجات الإعداد المحمية بالأدوار'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {lang === 'en'
              ? 'Wrapped in <ProtectedRoute /> enforcing verified authentication and role isolation in Firestore.'
              : 'مغلّفة بمكون <ProtectedRoute /> لفرض التحقق من البريد وعزل الصلاحيات في Firestore.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1">
          <button
            type="button"
            onClick={() => setActiveTab('seeker')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'seeker'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <HardHat className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{lang === 'en' ? 'Job Seeker Portal' : 'بوابة الباحث عن عمل'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('employer')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'employer'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{lang === 'en' ? 'Employer Portal' : 'بوابة أصحاب العمل'}</span>
          </button>
        </div>
      </div>

      {activeTab === 'seeker' ? (
        <ProtectedRoute
          lang={lang}
          allowedRoles={['JOB_SEEKER', 'ADMIN']}
          onRequestAuth={onScrollToAuth}
          onVerificationComplete={() => void loadRoleData()}
        >
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle>
                    {lang === 'en'
                      ? 'Job Seeker Profile & Logistics Onboarding'
                      : 'إعداد ملف الباحث عن عمل واللوجستيات'}
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Persisted to /seekerProfiles/{uid} with strict owner-or-public privacy rules.'
                      : 'يُحفظ في /seekerProfiles/{uid} مع تطبيق قيود الخصوصية الصارمة.'}
                  </CardDescription>
                </div>

                <div className="min-w-44 space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-muted-foreground">
                      {lang === 'en' ? 'Profile Completeness' : 'اكتمال الملف'}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-foreground">
                      {completenessScore}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{ width: `${completenessScore}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 pt-2">
                {seekerSteps.map((s) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setSeekerStep(s.step)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-start text-xs font-medium transition-colors ${
                      seekerStep === s.step
                        ? 'border-primary bg-orange-50/70 text-foreground dark:bg-orange-950/20'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold ${
                        seekerStep > s.step
                          ? 'bg-emerald-600 text-white'
                          : seekerStep === s.step
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {seekerStep > s.step ? <Check className="h-3 w-3" /> : s.step}
                    </span>
                    <span className="truncate">{s.label[lang]}</span>
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {seekerLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-20 w-full" />
                </div>
              ) : (
                <>
                  {seekerStep === 1 && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="sk-name">
                          {lang === 'en' ? 'Full Name' : 'الاسم الكامل'}
                        </Label>
                        <Input
                          id="sk-name"
                          value={seekerForm.displayName}
                          onChange={(e) =>
                            setSeekerForm((p) => ({ ...p, displayName: e.target.value }))
                          }
                          placeholder={lang === 'en' ? 'e.g. Nadia El-Sayed' : 'مثال: نادية السيد'}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sk-spec">
                          {lang === 'en' ? 'Specialization Track' : 'المسار الوظيفي'}
                        </Label>
                        <Select
                          id="sk-spec"
                          value={seekerForm.specialization}
                          onChange={(e) =>
                            setSeekerForm((p) => ({
                              ...p,
                              specialization: e.target.value as SpecializationTrack,
                            }))
                          }
                        >
                          {!visibleSpecializations.some(
                            (opt) => opt.value === seekerForm.specialization
                          ) &&
                            seekerForm.specialization && (
                              <option value={seekerForm.specialization}>
                                {getDropdownOptionLabel(
                                  dropdowns.specializations,
                                  seekerForm.specialization,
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

                      <div className="space-y-1.5 md:col-span-2">
                        <Label htmlFor="sk-headline">
                          {lang === 'en' ? 'Professional Headline' : 'المسمى والملخص المهني'}
                        </Label>
                        <Input
                          id="sk-headline"
                          value={seekerForm.headline}
                          onChange={(e) =>
                            setSeekerForm((p) => ({ ...p, headline: e.target.value }))
                          }
                          placeholder={
                            lang === 'en'
                              ? 'e.g. Senior Site Civil Engineer · Concrete & Infrastructure / or Construction HR Coordinator'
                              : 'مثال: مهندس موقع مدني أول · خرسانة وبنية تحتية / أو أخصائي موارد بشرية'
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sk-years">
                          {lang === 'en' ? 'Years of Experience' : 'سنوات الخبرة'}
                        </Label>
                        <Input
                          id="sk-years"
                          type="number"
                          min={0}
                          max={60}
                          value={seekerForm.yearsExperience}
                          onChange={(e) =>
                            setSeekerForm((p) => ({
                              ...p,
                              yearsExperience: Number(e.target.value) || 0,
                            }))
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sk-city">
                          {lang === 'en' ? 'Current City (Egypt)' : 'المدينة الحالية (مصر)'}
                        </Label>
                        <Select
                          id="sk-city"
                          value={seekerForm.city}
                          onChange={(e) => setSeekerForm((p) => ({ ...p, city: e.target.value }))}
                        >
                          {!visibleCities.some(
                            (c) => c.value.toLowerCase() === seekerForm.city.trim().toLowerCase()
                          ) &&
                            seekerForm.city && (
                              <option value={seekerForm.city}>
                                {getDropdownOptionLabel(dropdowns.cities, seekerForm.city, lang)}
                              </option>
                            )}
                          {visibleCities.map((city) => (
                            <option key={city.value} value={city.value}>
                              {lang === 'ar' ? city.labelAr : city.labelEn}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>
                  )}

                  {seekerStep === 2 && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="sk-avail">
                            {lang === 'en' ? 'Availability / Notice Period' : 'الجاهزية للالتحاق'}
                          </Label>
                          <Select
                            id="sk-avail"
                            value={seekerForm.availability}
                            onChange={(e) =>
                              setSeekerForm((p) => ({
                                ...p,
                                availability: e.target.value as AvailabilityStatus,
                              }))
                            }
                          >
                            {!visibleAvailability.some(
                              (opt) => opt.value === seekerForm.availability
                            ) &&
                              seekerForm.availability && (
                                <option value={seekerForm.availability}>
                                  {getDropdownOptionLabel(
                                    dropdowns.availabilityOptions,
                                    seekerForm.availability,
                                    lang
                                  )}
                                </option>
                              )}
                            {visibleAvailability.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {lang === 'ar' ? opt.labelAr : opt.labelEn}
                              </option>
                            ))}
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="sk-skills">
                            {lang === 'en' ? 'Core Skills & Software' : 'المهارات والبرامج الأساسية'}
                          </Label>
                          <Input
                            id="sk-skills"
                            value={seekerForm.skillsText}
                            onChange={(e) =>
                              setSeekerForm((p) => ({ ...p, skillsText: e.target.value }))
                            }
                            placeholder={
                              lang === 'en'
                                ? 'AutoCAD, Primavera P6, Excel, SAP ERP, Site Supervision'
                                : 'AutoCAD, Primavera P6, Excel, SAP, إشراف ميداني'
                            }
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-3">
                        <Switch
                          id="sk-relocate"
                          checked={seekerForm.willingToRelocate}
                          onChange={(checked) =>
                            setSeekerForm((p) => ({ ...p, willingToRelocate: checked }))
                          }
                          label={lang === 'en' ? 'Willing to relocate' : 'الاستعداد للانتقال'}
                        />
                        <Switch
                          id="sk-remote"
                          checked={seekerForm.remoteSiteOk}
                          onChange={(checked) =>
                            setSeekerForm((p) => ({ ...p, remoteSiteOk: checked }))
                          }
                          label={lang === 'en' ? 'Remote camp / site OK' : 'مواقع نائية / معسكرات'}
                        />
                        <Switch
                          id="sk-shift"
                          checked={seekerForm.shiftWorkOk}
                          onChange={(checked) =>
                            setSeekerForm((p) => ({ ...p, shiftWorkOk: checked }))
                          }
                          label={lang === 'en' ? 'Night / shift rotation OK' : 'نظام الورديات'}
                        />
                      </div>
                    </div>
                  )}

                  {seekerStep === 3 && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="sk-certs">
                          {lang === 'en'
                            ? 'Licenses & Certifications'
                            : 'التراخيص والشهادات المهنية'}
                        </Label>
                        <Textarea
                          id="sk-certs"
                          value={seekerForm.certificationsText}
                          onChange={(e) =>
                            setSeekerForm((p) => ({ ...p, certificationsText: e.target.value }))
                          }
                          placeholder={
                            lang === 'en'
                              ? 'OSHA 30, NEBOSH IGC, PMP, CIPS Level 4, CMA, SHRM-CP...'
                              : 'OSHA 30, NEBOSH IGC, PMP, CIPS, CMA, SHRM-CP...'
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sk-privacy">
                          {lang === 'en' ? 'Profile Visibility Control' : 'التحكم في الخصوصية'}
                        </Label>
                        <Select
                          id="sk-privacy"
                          value={seekerForm.privacy}
                          onChange={(e) =>
                            setSeekerForm((p) => ({
                              ...p,
                              privacy: e.target.value as ProfilePrivacy,
                            }))
                          }
                        >
                          <option value="PUBLIC">
                            {lang === 'en'
                              ? 'Public — Visible to search & employers'
                              : 'عام — متاح للبحث وأصحاب العمل'}
                          </option>
                          <option value="EMPLOYERS_ONLY">
                            {lang === 'en'
                              ? 'Employers Only — Private from public search'
                              : 'لأصحاب العمل فقط'}
                          </option>
                          <option value="HIDDEN">
                            {lang === 'en'
                              ? 'Hidden — Only visible on direct applications'
                              : 'مخفي — يظهر فقط عند التقديم المباشر'}
                          </option>
                        </Select>
                        <p className="text-[11px] text-muted-foreground">
                          {lang === 'en'
                            ? 'Enforced directly in Firestore rules: non-PUBLIC profiles deny unauthenticated or non-owner reads.'
                            : 'يُفرض مباشرة عبر قواعد Firestore: الملفات غير العامة ترفض القراءة لغير المالك.'}
                        </p>
                      </div>
                    </div>
                  )}

                  {seekerError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                      {seekerError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <div className="flex items-center gap-2">
                      {seekerStep > 1 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSeekerStep((s) => (s === 3 ? 2 : 1))}
                        >
                          {lang === 'en' ? 'Previous Step' : 'السابق'}
                        </Button>
                      )}
                      {seekerStep < 3 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setSeekerStep((s) => (s === 1 ? 2 : 3))}
                        >
                          {lang === 'en' ? 'Next Step' : 'التالي'}
                        </Button>
                      )}
                    </div>

                    <Button
                      size="sm"
                      disabled={seekerSaving}
                      onClick={() => void handleSaveSeeker()}
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {seekerSaving
                          ? lang === 'en'
                            ? 'Saving to Firestore...'
                            : 'جاري الحفظ...'
                          : lang === 'en'
                            ? 'Save Seeker Profile'
                            : 'حفظ ملف الباحث'}
                      </span>
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </ProtectedRoute>
      ) : (
        <ProtectedRoute
          lang={lang}
          allowedRoles={['EMPLOYER', 'ADMIN']}
          onRequestAuth={onScrollToAuth}
          onVerificationComplete={() => void loadRoleData()}
        >
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle>
                    {lang === 'en'
                      ? 'Employer Company & Safety Verification Wizard'
                      : 'معالج إعداد الشركة وسجل السلامة'}
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Persisted to /employerCompanies/{uid}. New companies start PENDING until admin verification.'
                      : 'يُحفظ في /employerCompanies/{uid}. تبدأ الشركات الجديدة بحالة قيد المراجعة حتى الاعتماد.'}
                  </CardDescription>
                </div>

                <StatusMarker
                  tone={
                    savedCompany?.verificationStatus === 'VERIFIED'
                      ? 'verified'
                      : savedCompany?.verificationStatus === 'REJECTED'
                        ? 'danger'
                        : 'urgent'
                  }
                >
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  <span>{savedCompany?.verificationStatus ?? 'PENDING'}</span>
                </StatusMarker>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 pt-2">
                {employerSteps.map((s) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setEmployerStep(s.step)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-start text-xs font-medium transition-colors ${
                      employerStep === s.step
                        ? 'border-primary bg-orange-50/70 text-foreground dark:bg-orange-950/20'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold ${
                        employerStep > s.step
                          ? 'bg-emerald-600 text-white'
                          : employerStep === s.step
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {employerStep > s.step ? <Check className="h-3 w-3" /> : s.step}
                    </span>
                    <span className="truncate">{s.label[lang]}</span>
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {employerLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : (
                <>
                  {employerStep === 1 && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="emp-name">
                          {lang === 'en' ? 'Company Legal / Trade Name' : 'اسم الشركة'}
                        </Label>
                        <Input
                          id="emp-name"
                          value={employerForm.name}
                          onChange={(e) =>
                            setEmployerForm((p) => ({ ...p, name: e.target.value }))
                          }
                          placeholder={
                            lang === 'en'
                              ? 'e.g. Nile Delta Contracting Co.'
                              : 'مثال: شركة دلتا النيل للمقاولات'
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="emp-hq">
                          {lang === 'en' ? 'Headquarters City & Country' : 'المقر الرئيسي'}
                        </Label>
                        <Input
                          id="emp-hq"
                          value={employerForm.headquarters}
                          onChange={(e) =>
                            setEmployerForm((p) => ({ ...p, headquarters: e.target.value }))
                          }
                          placeholder="Cairo, Egypt"
                        />
                      </div>
                    </div>
                  )}

                  {employerStep === 2 && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="emp-sector">
                          {lang === 'en' ? 'Industry Sector' : 'القطاع الهندسي'}
                        </Label>
                        <Select
                          id="emp-sector"
                          value={employerForm.industrySector}
                          onChange={(e) =>
                            setEmployerForm((p) => ({ ...p, industrySector: e.target.value }))
                          }
                        >
                          <option value="Commercial & Civil Construction">
                            {lang === 'en'
                              ? 'Commercial & Civil Construction'
                              : 'الإنشاءات التجارية والمدنية'}
                          </option>
                          <option value="MEP & Electromechanical">
                            {lang === 'en' ? 'MEP & Electromechanical' : 'الأعمال الكهروميكانيكية MEP'}
                          </option>
                          <option value="Infrastructure & Bridges">
                            {lang === 'en' ? 'Infrastructure & Bridges' : 'البنية التحتية والجسور'}
                          </option>
                          <option value="Oil, Gas & Industrial">
                            {lang === 'en' ? 'Oil, Gas & Industrial' : 'النفط والغاز والمنشآت الصناعية'}
                          </option>
                          <option value="Residential Developments">
                            {lang === 'en' ? 'Residential Developments' : 'التطوير السكني'}
                          </option>
                          <option value="Engineering Consultancy">
                            {lang === 'en' ? 'Engineering Consultancy' : 'الاستشارات الهندسية'}
                          </option>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="emp-size">
                          {lang === 'en' ? 'Company Workforce Size' : 'حجم القوى العاملة'}
                        </Label>
                        <Select
                          id="emp-size"
                          value={employerForm.companySize}
                          onChange={(e) =>
                            setEmployerForm((p) => ({ ...p, companySize: e.target.value }))
                          }
                        >
                          <option value="1-10">1–10</option>
                          <option value="11-50">11–50</option>
                          <option value="51-200">51–200</option>
                          <option value="201-1000">201–1,000</option>
                          <option value="1000+">1,000+</option>
                        </Select>
                      </div>
                    </div>
                  )}

                  {employerStep === 3 && (
                    <div className="space-y-3">
                      <Label htmlFor="emp-safety">
                        {lang === 'en'
                          ? 'HSE Safety Record Statement & ISO Credentials'
                          : 'بيان سجل السلامة المهنية وشهادات ISO'}
                      </Label>
                      <Textarea
                        id="emp-safety"
                        value={employerForm.safetyRecordText}
                        onChange={(e) =>
                          setEmployerForm((p) => ({ ...p, safetyRecordText: e.target.value }))
                        }
                        placeholder={
                          lang === 'en'
                            ? 'e.g. ISO 45001 certified, 1.4M safe man-hours LTI-free across metro and industrial packages.'
                            : 'مثال: حاصلون على شهادة ISO 45001 وأكثر من 1.4 مليون ساعة عمل آمنة دون إصابات.'
                        }
                      />
                    </div>
                  )}

                  {employerError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                      {employerError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <div className="flex items-center gap-2">
                      {employerStep > 1 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEmployerStep((s) => (s === 3 ? 2 : 1))}
                        >
                          {lang === 'en' ? 'Previous Step' : 'السابق'}
                        </Button>
                      )}
                      {employerStep < 3 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setEmployerStep((s) => (s === 1 ? 2 : 3))}
                        >
                          {lang === 'en' ? 'Next Step' : 'التالي'}
                        </Button>
                      )}
                    </div>

                    <Button
                      size="sm"
                      disabled={employerSaving}
                      onClick={() => void handleSaveEmployer()}
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {employerSaving
                          ? lang === 'en'
                            ? 'Saving Company...'
                            : 'جاري الحفظ...'
                          : lang === 'en'
                            ? 'Save Employer Profile'
                            : 'حفظ ملف الشركة'}
                      </span>
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </ProtectedRoute>
      )}
    </section>
  );
}
