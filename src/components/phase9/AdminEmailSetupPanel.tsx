import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  KeyRound,
  Mail,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  DEFAULT_EMAIL_SETTING,
  EMAIL_SETUP_STEPS,
  type EmailSettingData,
} from '../../db/seedSettingsData';
import type {
  EmailLocale,
  EmailNotificationEventType,
  PipelineStageCode,
} from '../../lib/emailTemplates';
import {
  fetchEmailNotificationServiceStatus,
  sendTestNotificationEmail,
  type EmailProviderStatusResponse,
  type TestNotificationResponse,
} from '../../lib/notificationService';
import { fetchEmailSettings, saveEmailSettings } from '../../lib/settingsFirestore';
import { SECRETS_UPDATED_EVENT } from '../../lib/secretsClient';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select } from '../ui/form-controls';
import { SetupGuideList } from '../settings/SetupGuideList';

interface AdminEmailSetupPanelProps {
  lang: Lang;
  actorUid: string;
  actorName: string;
  adminEmail: string;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

type ProviderPreset = 'RESEND' | 'SMTP' | 'WEBHOOK';

const ENV_TEMPLATES: Record<
  ProviderPreset,
  {
    titleEn: string;
    titleAr: string;
    noteEn: string;
    noteAr: string;
    vars: string;
  }
> = {
  RESEND: {
    titleEn: 'Option A — Resend API (Recommended)',
    titleAr: 'الخيار أ — واجهة Resend (موصى به)',
    noteEn: 'Fastest setup with domain verification or onboarding@resend.dev sandbox testing.',
    noteAr: 'أسرع إعداد لإرسال البريد عبر HTTP API بمفتاح واحد.',
    vars: [
      'EMAIL_FROM=recruitment@yourdomain.com',
      'RESEND_API_KEY=re_your_api_key_here',
    ].join('\n'),
  },
  SMTP: {
    titleEn: 'Option B — Standard SMTP (Gmail / SES / SendGrid / Postmark)',
    titleAr: 'الخيار ب — خادم SMTP قياسي (Gmail / SES / SendGrid)',
    noteEn: 'Works with any SMTP relay. Use port 587 with SMTP_SECURE=false or port 465 with SMTP_SECURE=true.',
    noteAr: 'يعمل مع أي خادم بريد SMTP مثل Gmail App Password أو Amazon SES.',
    vars: [
      'EMAIL_FROM=recruitment@yourdomain.com',
      'SMTP_HOST=smtp.gmail.com',
      'SMTP_PORT=587',
      'SMTP_SECURE=false',
      'SMTP_USER=your-smtp-username',
      'SMTP_PASS=your-smtp-app-password',
    ].join('\n'),
  },
  WEBHOOK: {
    titleEn: 'Option C — HTTPS Automation Webhook (Optional Fallback)',
    titleAr: 'الخيار ج — رابط Webhook خارجي عبر HTTPS (بديل اختياري)',
    noteEn:
      'Only used if RESEND_API_KEY and SMTP_* are NOT set (priority: Resend -> SMTP -> Webhook). Paste a webhook trigger URL created in n8n, Make, Zapier, or Google Apps Script that accepts POST JSON { from, to, subject, text, html, eventType, jobId, candidateUid }.',
    noteAr:
      'يُستخدم فقط في حال عدم ضبط RESEND_API_KEY أو SMTP_* (الأولوية: Resend ثم SMTP ثم Webhook). الصق رابط Webhook أنشأته في n8n أو Make أو Zapier.',
    vars: [
      'EMAIL_FROM=recruitment@yourdomain.com',
      'EMAIL_WEBHOOK_URL=https://hook.eu2.make.com/your-webhook-id',
    ].join('\n'),
  },
};

export function AdminEmailSetupPanel({
  lang,
  actorUid,
  actorName,
  adminEmail,
  onPushToast,
}: AdminEmailSetupPanelProps) {
  const [providerStatus, setProviderStatus] = useState<EmailProviderStatusResponse | null>(null);
  const [emailForm, setEmailForm] = useState<EmailSettingData>(DEFAULT_EMAIL_SETTING);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [selectedPreset, setSelectedPreset] = useState<ProviderPreset>('RESEND');
  const [copiedPreset, setCopiedPreset] = useState<ProviderPreset | null>(null);

  // Test notification form state
  const [testRecipient, setTestRecipient] = useState(adminEmail || '');
  const [testEventType, setTestEventType] = useState<EmailNotificationEventType>('JOB_INVITATION');
  const [testStage, setTestStage] = useState<PipelineStageCode>('SHORTLISTED');
  const [testLocale, setTestLocale] = useState<EmailLocale>(lang);
  const [sendingTest, setSendingTest] = useState(false);
  const [lastTestResult, setLastTestResult] = useState<TestNotificationResponse['result'] | null>(
    null
  );
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!testRecipient && adminEmail) {
      setTestRecipient(adminEmail);
    }
  }, [adminEmail, testRecipient]);

  const loadPanelData = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const [status, savedPolicy] = await Promise.all([
        fetchEmailNotificationServiceStatus(),
        fetchEmailSettings(),
      ]);
      if (status) {
        setProviderStatus(status);
      }
      setEmailForm({
        id: 'email',
        enabledOnInvite: savedPolicy.enabledOnInvite,
        enabledOnStageChange: savedPolicy.enabledOnStageChange,
        defaultLocale: savedPolicy.defaultLocale,
        defaultSenderName: savedPolicy.defaultSenderName,
        replyToEmail: savedPolicy.replyToEmail,
        includePortalCta: savedPolicy.includePortalCta,
      });
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadPanelData();
    const handleSecretsUpdated = () => {
      void loadPanelData();
    };
    window.addEventListener(SECRETS_UPDATED_EVENT, handleSecretsUpdated);
    return () => {
      window.removeEventListener(SECRETS_UPDATED_EVENT, handleSecretsUpdated);
    };
  }, [loadPanelData]);

  const handleCopySnippet = async (preset: ProviderPreset) => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATES[preset].vars);
      setCopiedPreset(preset);
      setTimeout(() => setCopiedPreset((p) => (p === preset ? null : p)), 1800);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Environment variables copied' : 'تم نسخ متغيرات البيئة',
        message:
          lang === 'en'
            ? 'Paste these into AI Studio Settings -> Secrets (or your server .env) and restart.'
            : 'الصقها في Settings -> Secrets أو ملف .env ثم أعد تشغيل الخادم.',
      });
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleSavePolicy = async () => {
    if (!actorUid) return;
    setSavingPolicy(true);
    try {
      await saveEmailSettings({
        data: emailForm,
        actorUid,
        actorName,
      });
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Email notification policy saved' : 'تم حفظ سياسة الإشعارات',
        message: `Invites=${emailForm.enabledOnInvite ? 'ON' : 'OFF'} · Stage=${emailForm.enabledOnStageChange ? 'ON' : 'OFF'}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Failed to save email policy' : 'تعذر حفظ الإعدادات',
        message: err instanceof Error ? err.message : 'Admin Firestore permission required.',
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      const response = await sendTestNotificationEmail({
        eventType: testEventType,
        locale: testLocale,
        recipientEmail: testRecipient.trim(),
        senderName: emailForm.defaultSenderName,
        newStage: testStage,
      });

      if (response.providerStatus) {
        setProviderStatus(response.providerStatus);
      }

      if (response.result) {
        setLastTestResult(response.result);
      }

      if (!response.ok) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Test email failed' : 'فشل اختبار البريد',
          message:
            response.error ||
            response.result?.errorDetail ||
            'Verify server environment variables and recipient email.',
        });
        return;
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('buildhire:notifications-updated'));
      }

      onPushToast({
        tone: response.result?.deliveryStatus === 'DELIVERED' ? 'success' : 'info',
        title:
          response.result?.deliveryStatus === 'DELIVERED'
            ? lang === 'en'
              ? 'Test email delivered'
              : 'تم إرسال البريد التجريبي بنجاح'
            : lang === 'en'
              ? 'Test email captured in Outbox Sandbox'
              : 'تم حفظ البريد التجريبي في صندوق المعاينة',
        message: `${response.result?.provider || 'OUTBOX_SANDBOX'} · ${response.result?.recipientEmail || testRecipient}`,
      });
    } finally {
      setSendingTest(false);
    }
  };

  const usingResendSandboxSender =
    providerStatus?.activeProvider === 'RESEND' && !providerStatus?.fromAddressConfigured;
  const hasPrimaryProvider = Boolean(providerStatus?.hasResend || providerStatus?.hasSmtp);

  const envFlags = [
    {
      key: 'EMAIL_FROM',
      active: Boolean(providerStatus?.fromAddressConfigured) || usingResendSandboxSender,
      badgeEn: providerStatus?.fromAddressConfigured
        ? 'Set'
        : usingResendSandboxSender
          ? 'Sandbox'
          : 'Unset',
      badgeAr: providerStatus?.fromAddressConfigured
        ? 'مُفعّل'
        : usingResendSandboxSender
          ? 'تجريبي'
          : 'غير محدد',
      descEn: usingResendSandboxSender
        ? 'Defaults to onboarding@resend.dev for Resend sandbox tests until you verify a custom domain.'
        : 'Sender email address shown on outgoing candidate notifications.',
      descAr: usingResendSandboxSender
        ? 'يستخدم onboarding@resend.dev افتراضياً لاختبارات Resend حتى توثق نطاقك المخصص.'
        : 'عنوان المرسل الظاهر في رسائل البريد الصادرة للمرشحين.',
    },
    {
      key: 'RESEND_API_KEY',
      active: Boolean(providerStatus?.hasResend),
      badgeEn: providerStatus?.hasResend
        ? 'Set'
        : providerStatus?.configured
          ? 'Optional'
          : 'Unset',
      badgeAr: providerStatus?.hasResend
        ? 'مُفعّل'
        : providerStatus?.configured
          ? 'اختياري'
          : 'غير محدد',
      descEn: 'Resend API key for zero-SMTP HTTP email delivery.',
      descAr: 'مفتاح Resend لإرسال البريد عبر واجهة برمجية مباشرة.',
    },
    {
      key: 'SMTP_HOST / USER / PASS',
      active: Boolean(providerStatus?.hasSmtp),
      badgeEn: providerStatus?.hasSmtp
        ? 'Set'
        : providerStatus?.hasResend || providerStatus?.hasWebhook
          ? 'Optional'
          : 'Unset',
      badgeAr: providerStatus?.hasSmtp
        ? 'مُفعّل'
        : providerStatus?.hasResend || providerStatus?.hasWebhook
          ? 'اختياري'
          : 'غير محدد',
      descEn: 'Standard SMTP relay credentials (port 587 or 465).',
      descAr: 'بيانات خادم SMTP القياسي (منفذ 587 أو 465).',
    },
    {
      key: 'EMAIL_WEBHOOK_URL',
      active: Boolean(providerStatus?.hasWebhook),
      badgeEn: providerStatus?.hasWebhook
        ? 'Set'
        : hasPrimaryProvider
          ? 'Optional'
          : 'Unset',
      badgeAr: providerStatus?.hasWebhook
        ? 'مُفعّل'
        : hasPrimaryProvider
          ? 'اختياري'
          : 'غير محدد',
      descEn: hasPrimaryProvider
        ? `Not needed while ${providerStatus?.activeProvider} is active. Only for custom external n8n/Zapier/Make pipelines.`
        : 'Optional external HTTPS webhook URL (n8n, Make, Zapier) when not using Resend or SMTP.',
      descAr: hasPrimaryProvider
        ? `غير مطلوب طالما أن ${providerStatus?.activeProvider} نشط. مخصص فقط لربط n8n أو Zapier أو Make.`
        : 'رابط HTTPS خارجي اختياري (n8n أو Make أو Zapier) عند عدم استخدام Resend أو SMTP.',
    },
  ];

  return (
    <section id="admin-email-setup" className="space-y-6">
      {/* Live Server Environment Variable Status */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Email Transport Environment Status (Server-Side)'
                    : 'حالة متغيرات بيئة البريد الإلكتروني (على الخادم)'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'All secret API keys and SMTP passwords stay strictly in server process.env (AI Studio Settings > Secrets) and are never exposed to browser inputs.'
                  : 'تُحفظ جميع مفاتيح API وكلمات مرور SMTP في متغيرات الخادم process.env فقط ولا تظهر أو تُخزن في المتصفح.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusMarker tone={providerStatus?.configured ? 'verified' : 'urgent'}>
                {providerStatus?.activeProvider || 'OUTBOX_SANDBOX'}
              </StatusMarker>
              <Button
                size="sm"
                variant="outline"
                disabled={loadingStatus}
                onClick={() => void loadPanelData()}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingStatus ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{lang === 'en' ? 'Refresh Status' : 'تحديث الحالة'}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {envFlags.map((flag) => (
              <div
                key={flag.key}
                className="rounded-xl border border-border bg-secondary/25 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-xs font-semibold text-foreground">
                    {flag.key}
                  </code>
                  <StatusMarker
                    tone={
                      flag.badgeEn === 'Sandbox'
                        ? 'featured'
                        : flag.active
                          ? 'verified'
                          : 'neutral'
                    }
                  >
                    {lang === 'en' ? flag.badgeEn : flag.badgeAr}
                  </StatusMarker>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {lang === 'en' ? flag.descEn : flag.descAr}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-secondary/20 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-sm font-semibold text-foreground">
                  {lang === 'en'
                    ? 'Copyable Environment Variable Templates (.env / Secrets)'
                    : 'قوالب متغيرات البيئة الجاهزة للنسخ'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'Select a provider below, copy the variables into AI Studio Settings -> Secrets (or .env), then restart the server.'
                    : 'اختر المزود أدناه وانسخ المتغيرات إلى Settings -> Secrets أو ملف .env ثم أعد تشغيل الخادم.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1">
                {(['RESEND', 'SMTP', 'WEBHOOK'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSelectedPreset(preset)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      selectedPreset === preset
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? ENV_TEMPLATES[selectedPreset].titleEn
                      : ENV_TEMPLATES[selectedPreset].titleAr}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {lang === 'en'
                      ? ENV_TEMPLATES[selectedPreset].noteEn
                      : ENV_TEMPLATES[selectedPreset].noteAr}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopySnippet(selectedPreset)}
                >
                  {copiedPreset === selectedPreset ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {copiedPreset === selectedPreset
                      ? lang === 'en'
                        ? 'Copied'
                        : 'تم النسخ'
                      : lang === 'en'
                        ? 'Copy Env Vars'
                        : 'نسخ المتغيرات'}
                  </span>
                </Button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-border bg-secondary/40 p-3 font-mono text-xs text-foreground">
                {ENV_TEMPLATES[selectedPreset].vars}
              </pre>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Non-Secret Policy Toggles + Test Email Verification */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'Automated Dispatch Preferences'
                  : 'تفضيلات الإرسال الآلي (بدون أسرار)'}
              </span>
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Configure non-secret sender identity and automated triggers stored in Firestore platformSettings/email.'
                : 'تخصيص اسم المرسل الافتراضي وتفعيل الإشعارات الآلية في قاعدة البيانات.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2.5 rounded-lg border border-border bg-secondary/20 p-3.5">
              <Checkbox
                id="email-on-invite"
                checked={emailForm.enabledOnInvite}
                onChange={(val) => setEmailForm((p) => ({ ...p, enabledOnInvite: val }))}
                label={
                  lang === 'en'
                    ? 'Send email automatically when an employer invites a candidate'
                    : 'إرسال بريد تلقائي عند دعوة مرشح للتقديم على وظيفة'
                }
              />
              <Checkbox
                id="email-on-stage"
                checked={emailForm.enabledOnStageChange}
                onChange={(val) => setEmailForm((p) => ({ ...p, enabledOnStageChange: val }))}
                label={
                  lang === 'en'
                    ? 'Send email automatically when hiring pipeline stage changes'
                    : 'إرسال بريد تلقائي عند تغيير مرحلة طلب التوظيف'
                }
              />
              <Checkbox
                id="email-portal-cta"
                checked={emailForm.includePortalCta}
                onChange={(val) => setEmailForm((p) => ({ ...p, includePortalCta: val }))}
                label={
                  lang === 'en'
                    ? 'Include direct BuildHire portal link in notification templates'
                    : 'إضافة رابط مباشر لبوابة BuildHire داخل الرسائل'
                }
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="email-default-sender">
                  {lang === 'en' ? 'Default Sender Display Name' : 'اسم المرسل الافتراضي'}
                </Label>
                <Input
                  id="email-default-sender"
                  value={emailForm.defaultSenderName}
                  onChange={(e) =>
                    setEmailForm((p) => ({ ...p, defaultSenderName: e.target.value }))
                  }
                  placeholder="BuildHire Recruitment Team"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email-default-locale">
                  {lang === 'en' ? 'Default Email Language' : 'لغة البريد الافتراضية'}
                </Label>
                <Select
                  id="email-default-locale"
                  value={emailForm.defaultLocale}
                  onChange={(e) =>
                    setEmailForm((p) => ({
                      ...p,
                      defaultLocale: e.target.value === 'ar' ? 'ar' : 'en',
                    }))
                  }
                >
                  <option value="en">English (LTR)</option>
                  <option value="ar">العربية (RTL)</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email-reply-to">
                {lang === 'en' ? 'Public Reply-To Address (Optional)' : 'بريد الرد العام (اختياري)'}
              </Label>
              <Input
                id="email-reply-to"
                type="email"
                value={emailForm.replyToEmail}
                onChange={(e) => setEmailForm((p) => ({ ...p, replyToEmail: e.target.value }))}
                placeholder="hr@yourcompany.com"
              />
            </div>

            <div className="flex justify-end">
              <Button disabled={savingPolicy} onClick={() => void handleSavePolicy()}>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {savingPolicy
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جاري الحفظ...'
                    : lang === 'en'
                      ? 'Save Email Preferences'
                      : 'حفظ تفضيلات البريد'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? 'Verify Configuration & Send Test Email'
                  : 'اختبار الإعدادات وإرسال بريد تجريبي'}
              </span>
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Dispatch a sample notification through /api/notifications/test to confirm your server environment variables.'
                : 'أرسل إشعاراً تجريبياً عبر الخادم للتحقق من عمل متغيرات البيئة.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="test-email-recipient">
                {lang === 'en' ? 'Test Recipient Email' : 'البريد المستلم للاختبار'}
              </Label>
              <Input
                id="test-email-recipient"
                type="email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="admin@yourdomain.com"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="test-email-event">
                  {lang === 'en' ? 'Notification Trigger' : 'نوع الإشعار'}
                </Label>
                <Select
                  id="test-email-event"
                  value={testEventType}
                  onChange={(e) =>
                    setTestEventType(e.target.value as EmailNotificationEventType)
                  }
                >
                  <option value="JOB_INVITATION">
                    {lang === 'en' ? 'Job Invitation' : 'دعوة للتقديم على وظيفة'}
                  </option>
                  <option value="PIPELINE_STAGE_CHANGED">
                    {lang === 'en' ? 'Pipeline Stage Changed' : 'تحديث مرحلة التوظيف'}
                  </option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="test-email-locale">
                  {lang === 'en' ? 'Template Language' : 'لغة القالب'}
                </Label>
                <Select
                  id="test-email-locale"
                  value={testLocale}
                  onChange={(e) => setTestLocale(e.target.value === 'ar' ? 'ar' : 'en')}
                >
                  <option value="en">English</option>
                  <option value="ar">العربية</option>
                </Select>
              </div>
            </div>

            {testEventType === 'PIPELINE_STAGE_CHANGED' && (
              <div className="space-y-1.5">
                <Label htmlFor="test-email-stage">
                  {lang === 'en' ? 'Simulated Pipeline Stage' : 'مرحلة التوظيف التجريبية'}
                </Label>
                <Select
                  id="test-email-stage"
                  value={testStage}
                  onChange={(e) => setTestStage(e.target.value as PipelineStageCode)}
                >
                  <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                  <option value="SHORTLISTED">SHORTLISTED</option>
                  <option value="INTERVIEW">INTERVIEW</option>
                  <option value="HIRED">HIRED</option>
                  <option value="REJECTED">REJECTED</option>
                </Select>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                disabled={sendingTest || !testRecipient.trim()}
                onClick={() => void handleSendTest()}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {sendingTest
                    ? lang === 'en'
                      ? 'Dispatching...'
                      : 'جاري الإرسال...'
                    : lang === 'en'
                      ? 'Send Test Email'
                      : 'إرسال بريد تجريبي'}
                </span>
              </Button>

              {lastTestResult && (
                <Button size="sm" variant="outline" onClick={() => setPreviewOpen(true)}>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Preview HTML' : 'معاينة البريد'}</span>
                </Button>
              )}
            </div>

            {lastTestResult && (
              <div className="rounded-xl border border-border bg-secondary/25 p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{lastTestResult.subject}</span>
                  </span>
                  <StatusMarker
                    tone={
                      lastTestResult.deliveryStatus === 'DELIVERED'
                        ? 'verified'
                        : lastTestResult.deliveryStatus === 'OUTBOX_SIMULATED'
                          ? 'featured'
                          : 'danger'
                    }
                  >
                    {lastTestResult.deliveryStatus}
                  </StatusMarker>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {lastTestResult.provider}
                  {lastTestResult.providerMessageId ? ` · ID: ${lastTestResult.providerMessageId}` : ''}
                </p>
                {lastTestResult.errorDetail && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-destructive">{lastTestResult.errorDetail}</p>
                    <button
                      type="button"
                      onClick={() => {
                        window.location.hash = '#settings-secrets';
                      }}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      {lang === 'en' ? 'Open Settings -> Secrets' : 'فتح الإعدادات -> الأسرار والمفاتيح'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Interactive Step-by-Step Environment Variable Guide */}
      <SetupGuideList
        lang={lang}
        titleEn="Step-by-Step Environment Variable Setup Guide"
        titleAr="دليل إعداد متغيرات البيئة خطوة بخطوة"
        subtitleEn="Follow these 6 steps to switch automated candidate notifications from Outbox Sandbox to live delivery via Resend, SMTP, or Webhook."
        subtitleAr="اتبع هذه الخطوات الست لتفعيل الإرسال الفعلي لإشعارات المرشحين عبر Resend أو SMTP أو Webhook."
        steps={EMAIL_SETUP_STEPS}
      />

      {previewOpen && lastTestResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lastTestResult.subject}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-foreground">
                  {lastTestResult.subject}
                </p>
                <p className="text-xs text-muted-foreground">
                  {lastTestResult.deliveryStatus} · {lastTestResult.provider} ·{' '}
                  {lastTestResult.recipientEmail}
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setPreviewOpen(false)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex-1 overflow-auto bg-secondary/20 p-4">
              <iframe
                sandbox=""
                srcDoc={lastTestResult.htmlBody}
                title={lastTestResult.subject}
                className="h-[460px] w-full rounded-lg border border-border bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
