import React from 'react';
import { Lock, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { PrimaryRole } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { Skeleton } from '../ui/feedback-data';

interface ProtectedRouteProps {
  lang: Lang;
  allowedRoles: PrimaryRole[];
  requireVerified?: boolean;
  onRequestAuth?: () => void;
  onVerificationComplete?: () => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<PrimaryRole, { en: string; ar: string }> = {
  JOB_SEEKER: { en: 'Job Seeker', ar: 'باحث عن عمل' },
  EMPLOYER: { en: 'Employer', ar: 'صاحب عمل' },
  BLOGGER: { en: 'Blogger / CMS Editor', ar: 'محرر المدونة والمحتوى' },
  ADMIN: { en: 'Platform Admin', ar: 'مدير المنصة' },
};

export function ProtectedRoute({
  lang,
  allowedRoles,
  requireVerified = true,
  onRequestAuth,
  onVerificationComplete,
  children,
}: ProtectedRouteProps) {
  const {
    user,
    effectiveRole,
    loading,
    busy,
    loginWithGoogle,
    resendVerification,
    refreshVerification,
    logout,
  } = useAuth();

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!user) {
    const allowedText = allowedRoles.map((r) => ROLE_LABELS[r][lang]).join(' · ');
    const quickRole: 'JOB_SEEKER' | 'EMPLOYER' = allowedRoles.includes('EMPLOYER')
      ? 'EMPLOYER'
      : 'JOB_SEEKER';
    return (
      <Card className="border-dashed">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en' ? 'Protected Role Workspace' : 'مساحة عمل محمية بالدور'}
              </span>
            </CardTitle>
            <StatusMarker tone="neutral">{allowedText}</StatusMarker>
          </div>
          <CardDescription>
            {lang === 'en'
              ? `Sign in or register as (${allowedText}) to unlock this workspace and persist data to Firestore.`
              : `سجل الدخول أو أنشئ حساباً بدور (${allowedText}) لفتح مساحة العمل وحفظ البيانات في Firestore.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2.5">
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              void loginWithGoogle(quickRole, 'SITE_ENGINEERING', lang).catch(() => {});
            }}
          >
            {lang === 'en' ? 'Continue with Google' : 'المتابعة عبر Google'}
          </Button>
          {onRequestAuth && (
            <Button size="sm" variant="outline" onClick={onRequestAuth}>
              {lang === 'en' ? 'Go to Sign In / Register' : 'الانتقال إلى تسجيل الدخول'}
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  if (requireVerified && !user.emailVerified) {
    return (
      <Card className="border-amber-300 dark:border-amber-900/60">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <MailCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                {lang === 'en' ? 'Email Verification Required' : 'مطلوب تأكيد البريد الإلكتروني'}
              </span>
            </CardTitle>
            <StatusMarker tone="urgent">
              {lang === 'en' ? 'Unverified' : 'غير مؤكد'}
            </StatusMarker>
          </div>
          <CardDescription>
            {lang === 'en'
              ? `Firestore security rules require a verified email before saving profile records. Check the inbox for ${user.email ?? 'your email'}.`
              : `تتطلب قواعد الأمان تأكيد البريد الإلكتروني قبل حفظ الملف الشخصي. راجع بريد ${user.email ?? 'الحساب'}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2.5">
          <Button
            size="sm"
            disabled={busy}
            onClick={async () => {
              const verified = await refreshVerification();
              if (verified && onVerificationComplete) {
                onVerificationComplete();
              }
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {lang === 'en' ? "I've Verified — Refresh Status" : 'تم التأكيد — تحديث الحالة'}
            </span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              void resendVerification();
            }}
          >
            {lang === 'en' ? 'Resend Verification Link' : 'إعادة إرسال رابط التفعيل'}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void logout()}>
            {lang === 'en' ? 'Sign Out' : 'تسجيل الخروج'}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const hasAccess = effectiveRole !== null && allowedRoles.includes(effectiveRole);

  if (!hasAccess) {
    const currentLabel = effectiveRole ? ROLE_LABELS[effectiveRole][lang] : 'Unknown';
    const requiredLabel = allowedRoles.map((r) => ROLE_LABELS[r][lang]).join(' / ');
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
              <span>
                {lang === 'en' ? 'Role Access Restricted' : 'الوصول مقيد حسب الدور'}
              </span>
            </CardTitle>
            <StatusMarker tone="danger">{currentLabel}</StatusMarker>
          </div>
          <CardDescription>
            {lang === 'en'
              ? `Your current account role is ${currentLabel}. This workspace is restricted to ${requiredLabel}.`
              : `دور حسابك الحالي هو ${currentLabel}. هذه المساحة مخصصة فقط لدور ${requiredLabel}.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void logout()}>
            {lang === 'en' ? 'Sign Out to Switch Account' : 'تسجيل الخروج لتبديل الحساب'}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
