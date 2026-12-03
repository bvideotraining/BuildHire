import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HardHat,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  FIREBASE_PROJECT_ID,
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
import { Input, Label, Select } from '../ui/form-controls';
import { Dialog, type ToastItem } from '../ui/feedback-data';

type AuthMode = 'login' | 'register';

interface AuthFormsProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ROLE_CARDS: {
  role: 'JOB_SEEKER' | 'EMPLOYER';
  title: { en: string; ar: string };
  subtitle: { en: string; ar: string };
}[] = [
  {
    role: 'JOB_SEEKER',
    title: { en: 'Job Seeker', ar: 'باحث عن عمل' },
    subtitle: {
      en: 'Engineers, trades, HSE, HR, finance, procurement & office support',
      ar: 'مهندسون، حرفيون، سلامة، موارد بشرية، محاسبة، مشتريات ودعم مكتبي',
    },
  },
  {
    role: 'EMPLOYER',
    title: { en: 'Employer', ar: 'صاحب عمل' },
    subtitle: {
      en: 'Contractors, developers, consultancies & staffing teams',
      ar: 'شركات المقاولات والتطوير العقاري والمكاتب الاستشارية',
    },
  },
];

export function AuthForms({ lang, onPushToast }: AuthFormsProps) {
  const {
    user,
    userDoc,
    effectiveRole,
    isAdmin,
    busy,
    authError,
    emailProviderDisabled,
    clearError,
    loginWithGoogle,
    registerWithEmail,
    loginWithEmail,
    resendVerification,
    refreshVerification,
    sendPasswordReset,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('register');
  const [role, setRole] = useState<'JOB_SEEKER' | 'EMPLOYER'>('JOB_SEEKER');
  const [specialization, setSpecialization] = useState<SpecializationTrack>('SITE_ENGINEERING');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const { dropdowns } = useSiteConfig();
  const visibleSpecializations = getVisibleDropdownOptions(dropdowns.specializations);
  const fieldTracks = visibleSpecializations.filter(
    (opt) => (opt.meta || '').trim().toLowerCase() === 'field'
  );
  const officeTracks = visibleSpecializations.filter(
    (opt) => (opt.meta || '').trim().toLowerCase() === 'office'
  );
  const customTracks = visibleSpecializations.filter((opt) => {
    const group = (opt.meta || '').trim().toLowerCase();
    return group !== 'field' && group !== 'office';
  });

  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const openForgotModal = () => {
    setResetEmail(email.trim());
    setResetError(null);
    setResetSent(false);
    clearError();
    setForgotOpen(true);
  };

  const closeForgotModal = () => {
    setForgotOpen(false);
    setResetError(null);
    clearError();
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSent(false);
    clearError();

    if (!validateEmail(resetEmail)) {
      setResetError(
        lang === 'en' ? 'Enter a valid email address.' : 'يرجى إدخال بريد إلكتروني صحيح.'
      );
      return;
    }

    try {
      await sendPasswordReset(resetEmail);
      setResetSent(true);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Reset link sent' : 'تم إرسال الرابط',
        message: resetEmail.trim(),
      });
    } catch {
      // Error surfaced in authError inside modal
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setInfoNotice(null);
    clearError();

    if (!validateEmail(email)) {
      setFieldError(
        lang === 'en' ? 'Enter a valid email address.' : 'يرجى إدخال بريد إلكتروني صحيح.'
      );
      return;
    }

    if (password.length < 8) {
      setFieldError(
        lang === 'en'
          ? 'Password must be at least 8 characters.'
          : 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.'
      );
      return;
    }

    if (mode === 'register') {
      if (displayName.trim().length < 2) {
        setFieldError(
          lang === 'en'
            ? 'Enter your full name or company contact name (min 2 chars).'
            : 'أدخل الاسم الكامل أو اسم مسؤول الشركة (حرفان على الأقل).'
        );
        return;
      }

      try {
        await registerWithEmail({
          email,
          password,
          displayName,
          primaryRole: role,
          specialization,
          locale: lang,
        });
        setInfoNotice(
          lang === 'en'
            ? 'Account created! A verification email has been sent. Verify your inbox, then click Refresh Status.'
            : 'تم إنشاء الحساب وإرسال رابط التفعيل. يرجى تأكيد بريدك ثم الضغط على تحديث الحالة.'
        );
        onPushToast({
          tone: 'info',
          title: lang === 'en' ? 'Verify your email' : 'تأكيد البريد الإلكتروني',
          message: email.trim(),
        });
      } catch {
        // Error surfaced in authError
      }
      return;
    }

    try {
      await loginWithEmail(email, password);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Signed in' : 'تم تسجيل الدخول',
        message: email.trim(),
      });
    } catch {
      // Error surfaced in authError
    }
  };

  const handleGoogleAuth = async () => {
    setFieldError(null);
    setInfoNotice(null);
    clearError();
    try {
      await loginWithGoogle(role, specialization, lang);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Google Sign-In complete' : 'تم تسجيل الدخول عبر Google',
        message:
          role === 'EMPLOYER'
            ? lang === 'en'
              ? 'Employer workspace ready'
              : 'مساحة صاحب العمل جاهزة'
            : lang === 'en'
              ? 'Job Seeker workspace ready'
              : 'مساحة الباحث عن عمل جاهزة',
      });
    } catch {
      // Error surfaced in authError
    }
  };

  if (user) {
    const activeSpecLabel = getDropdownOptionLabel(
      dropdowns.specializations,
      userDoc?.specialization ?? specialization,
      lang
    );
    return (
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>
                  {lang === 'en' ? 'Authenticated BuildHire Session' : 'جلسة BuildHire النشطة'}
                </span>
              </CardTitle>
              <CardDescription>
                {user.displayName || userDoc?.displayName || user.email} · {user.email}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {user.emailVerified ? (
                <StatusMarker tone="verified">
                  {lang === 'en' ? 'Email Verified' : 'بريد مؤكد'}
                </StatusMarker>
              ) : (
                <StatusMarker tone="urgent">
                  {lang === 'en' ? 'Verification Pending' : 'بانتظار التفعيل'}
                </StatusMarker>
              )}
              {effectiveRole && (
                <StatusMarker tone={isAdmin ? 'featured' : 'neutral'}>{effectiveRole}</StatusMarker>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">
                {lang === 'en' ? 'Firebase UID' : 'معرف المستخدم'}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-foreground">{user.uid}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">
                {lang === 'en' ? 'Assigned Role' : 'الدور المعتمد'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-foreground">
                {effectiveRole ?? 'JOB_SEEKER'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">
                {lang === 'en' ? 'Track / Specialization' : 'التخصص'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-foreground">
                {activeSpecLabel}
              </p>
            </div>
          </div>

          {!user.emailVerified && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-semibold">
                {lang === 'en'
                  ? 'Verify your email to unlock Firestore writes'
                  : 'قم بتأكيد بريدك لتمكين الحفظ في قاعدة البيانات'}
              </p>
              <p className="mt-1 opacity-90">
                {lang === 'en'
                  ? 'Click the link sent to your inbox, then press Refresh Status.'
                  : 'افتح رابط التفعيل المرسل لبريدك ثم اضغط تحديث الحالة.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await refreshVerification();
                    onPushToast({
                      tone: ok ? 'success' : 'warning',
                      title: ok
                        ? lang === 'en'
                          ? 'Email verified'
                          : 'تم تأكيد البريد'
                        : lang === 'en'
                          ? 'Still unverified'
                          : 'لم يتم التأكيد بعد',
                      message: ok
                        ? lang === 'en'
                          ? 'Your Firestore profile is now unlocked.'
                          : 'تم تفعيل صلاحية حفظ الملف الشخصي.'
                        : lang === 'en'
                          ? 'Check your email inbox and click the link first.'
                          : 'افتح رابط التفعيل من بريدك أولاً.',
                    });
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Refresh Status' : 'تحديث الحالة'}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    const sent = await resendVerification();
                    if (sent) {
                      onPushToast({
                        tone: 'info',
                        title: lang === 'en' ? 'Verification resent' : 'تمت إعادة الإرسال',
                        message: user.email || '',
                      });
                    }
                  }}
                >
                  {lang === 'en' ? 'Resend Link' : 'إعادة الإرسال'}
                </Button>
              </div>
            </div>
          )}

          {authError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {authError}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              {lang === 'en'
                ? 'Continue to your role-protected onboarding workspace below.'
                : 'تابع إلى مساحة الإعداد المحمية بدورك أدناه.'}
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={async () => {
                await logout();
                onPushToast({
                  tone: 'info',
                  title: lang === 'en' ? 'Signed out' : 'تم تسجيل الخروج',
                  message: lang === 'en' ? 'Session cleared' : 'تم إنهاء الجلسة',
                });
              }}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Sign Out' : 'تسجيل الخروج'}</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <CardTitle>
              {lang === 'en'
                ? 'Firebase Authentication & Role Enrollment'
                : 'المصادقة وتسجيل الأدوار عبر Firebase'}
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Separate Job Seeker and Employer registration with email verification, password reset, and Google OAuth.'
                : 'مسارات منفصلة للباحثين عن عمل وأصحاب العمل مع تأكيد البريد وإعادة التعيين وتسجيل الدخول عبر Google.'}
            </CardDescription>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary p-1">
            {(
              [
                { id: 'register', label: { en: 'Register', ar: 'حساب جديد' } },
                { id: 'login', label: { en: 'Sign In', ar: 'دخول' } },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setFieldError(null);
                  setInfoNotice(null);
                  clearError();
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  mode === tab.id
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label[lang]}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <Label>{lang === 'en' ? '1. Select Account Role' : '1. اختر نوع الحساب'}</Label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ROLE_CARDS.map((card) => {
                  const active = role === card.role;
                  return (
                    <button
                      key={card.role}
                      type="button"
                      onClick={() => setRole(card.role)}
                      className={`flex flex-col items-start rounded-lg border p-3.5 text-start transition-colors ${
                        active
                          ? 'border-primary bg-orange-50/60 dark:bg-orange-950/20'
                          : 'border-border bg-card hover:bg-secondary/50'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          {card.role === 'JOB_SEEKER' ? (
                            <HardHat className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          ) : (
                            <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          )}
                          {card.title[lang]}
                        </span>
                        {active && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        )}
                      </div>
                      <span className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                        {card.subtitle[lang]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="auth-specialization">
                {lang === 'en' ? '2. Primary Track / Specialization' : '2. التخصص الأساسي'}
              </Label>
              <Select
                id="auth-specialization"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value as SpecializationTrack)}
              >
                {fieldTracks.length > 0 && (
                  <optgroup
                    label={
                      lang === 'en' ? 'Field Trades, Engineering & HSE' : 'الميدان والهندسة والسلامة'
                    }
                  >
                    {fieldTracks.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {lang === 'ar' ? opt.labelAr : opt.labelEn}
                      </option>
                    ))}
                  </optgroup>
                )}
                {officeTracks.length > 0 && (
                  <optgroup
                    label={
                      lang === 'en'
                        ? 'Site-Office, HR, Finance & Procurement'
                        : 'الإدارة المكتبية والموارد البشرية والمحاسبة والمشتريات'
                    }
                  >
                    {officeTracks.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {lang === 'ar' ? opt.labelAr : opt.labelEn}
                      </option>
                    ))}
                  </optgroup>
                )}
                {customTracks.length > 0 && (
                  <optgroup
                    label={lang === 'en' ? 'Additional Tracks' : 'تخصصات إضافية'}
                  >
                    {customTracks.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {lang === 'ar' ? opt.labelAr : opt.labelEn}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {lang === 'en'
                  ? 'Covers construction site staff as well as administrative assistants, HR, accounting/finance, procurement, and office support.'
                  : 'يشمل الكوادر الميدانية والهندسية بالإضافة إلى المساعد الإداري والموارد البشرية والمحاسبة والمشتريات وخدمات المكتب.'}
              </p>
            </div>
          </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {mode === 'register' && (
              <div className="space-y-1.5">
                <Label htmlFor="auth-name">
                  {role === 'EMPLOYER'
                    ? lang === 'en'
                      ? 'Contact Full Name'
                      : 'اسم مسؤول التوظيف'
                    : lang === 'en'
                      ? 'Full Name'
                      : 'الاسم الكامل'}
                </Label>
                <Input
                  id="auth-name"
                  type="text"
                  placeholder={lang === 'en' ? 'e.g. Tariq Mansour' : 'مثال: طارق منصور'}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={busy}
                />
              </div>
            )}

            <div className={`space-y-1.5 ${mode === 'login' ? 'md:col-span-2' : ''}`}>
              <Label htmlFor="auth-email">
                {lang === 'en' ? 'Work or Personal Email' : 'البريد الإلكتروني'}
              </Label>
              <Input
                id="auth-email"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="auth-password">
                {lang === 'en' ? 'Password (min 8 chars)' : 'كلمة المرور (8 أحرف+)'}
              </Label>
              <Input
                id="auth-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
            </div>
          </div>

          {(fieldError || (!forgotOpen && authError)) && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1.5">
                  <p className="font-medium">{fieldError || authError}</p>
                  {emailProviderDisabled && (
                    <p className="opacity-90">
                      {lang === 'en'
                        ? `Firebase Console Setup: Open project "${FIREBASE_PROJECT_ID}" -> Authentication -> Sign-in method -> Enable "Email/Password", or click "Continue with Google" below.`
                        : `إعداد Firebase: افتح مشروع "${FIREBASE_PROJECT_ID}" ثم Authentication > Sign-in method وفعّل خيار Email/Password، أو استخدم الدخول عبر Google أدناه.`}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {infoNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              {infoNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="submit" disabled={busy}>
                {mode === 'register' ? (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Mail className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {busy
                    ? lang === 'en'
                      ? 'Processing...'
                      : 'جاري التنفيذ...'
                    : mode === 'register'
                      ? lang === 'en'
                        ? 'Create Account & Send Verification'
                        : 'إنشاء حساب وإرسال التفعيل'
                      : lang === 'en'
                        ? 'Sign In with Email'
                        : 'تسجيل الدخول بالبريد'}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void handleGoogleAuth()}
              >
                <span>
                  {lang === 'en' ? 'Continue with Google' : 'المتابعة عبر Google'}
                </span>
              </Button>
            </div>

            <button
              type="button"
              onClick={openForgotModal}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Forgot Password?' : 'نسيت كلمة المرور؟'}</span>
            </button>
          </div>
        </form>
      </CardContent>

      <Dialog
        open={forgotOpen}
        onClose={closeForgotModal}
        title={lang === 'en' ? 'Reset Your Password' : 'إعادة تعيين كلمة المرور'}
        description={
          lang === 'en'
            ? 'Enter your account email address and Firebase will send a secure password reset link.'
            : 'أدخل بريدك الإلكتروني وسيرسل Firebase رابطاً آمناً لإعادة تعيين كلمة المرور.'
        }
      >
        <form onSubmit={(e) => void handlePasswordResetSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reset-password-email">
              {lang === 'en' ? 'Account Email Address' : 'البريد الإلكتروني للحساب'}
            </Label>
            <Input
              id="reset-password-email"
              type="email"
              placeholder="name@company.com"
              value={resetEmail}
              onChange={(e) => {
                setResetEmail(e.target.value);
                setResetError(null);
              }}
              disabled={busy}
              autoFocus
            />
          </div>

          {(resetError || (forgotOpen && authError)) && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-medium">{resetError || authError}</p>
                  {emailProviderDisabled && (
                    <p className="opacity-90">
                      {lang === 'en'
                        ? `Enable Email/Password in Firebase Console (${FIREBASE_PROJECT_ID}) -> Authentication -> Sign-in method to use password reset.`
                        : `قم بتفعيل Email/Password في وحدة تحكم Firebase (${FIREBASE_PROJECT_ID}) لتشغيل استعادة كلمة المرور.`}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {resetSent && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {lang === 'en'
                      ? 'Password reset email sent!'
                      : 'تم إرسال رابط إعادة تعيين كلمة المرور!'}
                  </p>
                  <p className="opacity-90">
                    {lang === 'en'
                      ? `Check the inbox (and Spam/Junk folder) for ${resetEmail.trim()} to set a new password.`
                      : `راجع صندوق الوارد (أو البريد العشوائي) للبريد ${resetEmail.trim()} لتعيين كلمة مرور جديدة.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-4">
            <Button type="button" variant="outline" size="sm" onClick={closeForgotModal}>
              {resetSent
                ? lang === 'en'
                  ? 'Done'
                  : 'تم'
                : lang === 'en'
                  ? 'Cancel'
                  : 'إلغاء'}
            </Button>
            <Button type="submit" size="sm" disabled={busy}>
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {busy
                  ? lang === 'en'
                    ? 'Sending...'
                    : 'جارٍ الإرسال...'
                  : resetSent
                    ? lang === 'en'
                      ? 'Resend Reset Link'
                      : 'إعادة إرسال الرابط'
                    : lang === 'en'
                      ? 'Send Reset Link'
                      : 'إرسال رابط الاستعادة'}
              </span>
            </Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}
