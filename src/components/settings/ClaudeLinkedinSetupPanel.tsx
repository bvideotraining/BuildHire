import { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Linkedin,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  CLAUDE_MODEL_PRESETS,
  CLAUDE_SETUP_STEPS,
  LINKEDIN_OAUTH_SETUP_STEPS,
} from '../../db/seedSettingsData';
import type { ServerSettingsStatus } from '../../lib/settingsFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Label, Select } from '../ui/form-controls';
import { SetupGuideList } from './SetupGuideList';

const DEV_LINKEDIN_CALLBACK_URL =
  'https://ais-dev-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app/auth/linkedin/callback';
const SHARED_LINKEDIN_CALLBACK_URL =
  'https://ais-pre-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app/auth/linkedin/callback';

interface ClaudeLinkedinSetupPanelProps {
  lang: Lang;
  serverStatus: ServerSettingsStatus | null;
  loadingStatus: boolean;
  onRefreshStatus: () => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function ClaudeLinkedinSetupPanel({
  lang,
  serverStatus,
  loadingStatus,
  onRefreshStatus,
  onPushToast,
}: ClaudeLinkedinSetupPanelProps) {
  const [selectedClaudeModel, setSelectedClaudeModel] = useState<string>(
    serverStatus?.anthropicModel || 'claude-sonnet-4-20250514'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Copied' : 'تم النسخ',
        message: label,
      });
    } catch {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Copy failed' : 'تعذر النسخ',
        message: lang === 'en' ? 'Please copy the text manually.' : 'يرجى نسخ النص يدوياً.',
      });
    }
  };

  const hasAnthropicApiKey = Boolean(
    serverStatus?.hasAnthropicApiKey ?? serverStatus?.anthropicConfigured
  );
  const hasAnthropicModelEnv = Boolean(serverStatus?.hasAnthropicModelEnv);
  const activeAnthropicModel = serverStatus?.anthropicModel || 'claude-sonnet-4-20250514';

  const hasLinkedinClientId = Boolean(
    serverStatus?.hasLinkedinClientId ?? serverStatus?.linkedinOAuthConfigured
  );
  const hasLinkedinClientSecret = Boolean(
    serverStatus?.hasLinkedinClientSecret ?? serverStatus?.linkedinOAuthConfigured
  );

  const callbackUrls = useMemo(() => {
    const urls: Array<{ id: string; labelEn: string; labelAr: string; url: string }> = [];
    const seen = new Set<string>();

    const addUrl = (id: string, labelEn: string, labelAr: string, url?: string) => {
      const normalized = url?.trim();
      if (!normalized || seen.has(normalized)) return;
      seen.add(normalized);
      urls.push({ id, labelEn, labelAr, url: normalized });
    };

    if (typeof window !== 'undefined' && window.location?.origin) {
      addUrl(
        'browser-origin',
        'Current Browser Origin Callback',
        'رابط معاينة المتصفح الحالي',
        `${window.location.origin}/auth/linkedin/callback`
      );
    }

    addUrl(
      'server-active',
      'Active Server Callback (APP_URL)',
      'رابط الخادم النشط (APP_URL)',
      serverStatus?.linkedinRedirectUri
    );
    addUrl(
      'dev-app',
      'Development App Callback',
      'رابط بيئة التطوير (Dev)',
      DEV_LINKEDIN_CALLBACK_URL
    );
    addUrl(
      'shared-app',
      'Shared / Production App Callback',
      'رابط النسخة المشتركة (Shared)',
      SHARED_LINKEDIN_CALLBACK_URL
    );
    addUrl(
      'localhost',
      'Localhost Callback (Optional for local dev)',
      'رابط الجهاز المحلي (اختياري)',
      'http://localhost:3000/auth/linkedin/callback'
    );

    return urls;
  }, [serverStatus?.linkedinRedirectUri]);

  const claudeEnvSnippet = [
    'ANTHROPIC_API_KEY=sk-ant-api03-your-key-from-console.anthropic.com',
    `ANTHROPIC_MODEL=${selectedClaudeModel}`,
  ].join('\n');

  const linkedinEnvSnippet = [
    'LINKEDIN_CLIENT_ID=your-client-id-from-linkedin-auth-tab',
    'LINKEDIN_CLIENT_SECRET=your-primary-client-secret-from-linkedin-auth-tab',
  ].join('\n');

  const selectedPreset =
    CLAUDE_MODEL_PRESETS.find((m) => m.id === selectedClaudeModel) ?? CLAUDE_MODEL_PRESETS[0];

  const envCards = [
    {
      name: 'ANTHROPIC_API_KEY',
      configured: hasAnthropicApiKey,
      badgeEn: hasAnthropicApiKey ? 'Configured' : 'Not Set',
      badgeAr: hasAnthropicApiKey ? 'مضبوط' : 'غير مضبوط',
      sourceEn: 'console.anthropic.com -> API Keys -> Create Key',
      sourceAr: 'console.anthropic.com -> API Keys -> Create Key',
      detailEn: 'Powers Live Excel CV extraction (/api/resumes/extract-excel).',
      detailAr: 'يشغّل استخراج السير الذاتية إلى Excel المباشر.',
    },
    {
      name: 'ANTHROPIC_MODEL',
      configured: true,
      explicitlySet: hasAnthropicModelEnv,
      badgeEn: hasAnthropicModelEnv ? `Set (${activeAnthropicModel})` : `Default (${activeAnthropicModel})`,
      badgeAr: hasAnthropicModelEnv ? `مضبوط (${activeAnthropicModel})` : `افتراضي (${activeAnthropicModel})`,
      sourceEn: 'docs.anthropic.com/en/docs/about-claude/models',
      sourceAr: 'docs.anthropic.com/en/docs/about-claude/models',
      detailEn: 'Optional override; falls back to claude-sonnet-4-20250514.',
      detailAr: 'اختياري؛ يستخدم claude-sonnet-4-20250514 تلقائياً عند تركه فارغاً.',
    },
    {
      name: 'LINKEDIN_CLIENT_ID',
      configured: hasLinkedinClientId,
      badgeEn: hasLinkedinClientId ? 'Configured' : 'Not Set',
      badgeAr: hasLinkedinClientId ? 'مضبوط' : 'غير مضبوط',
      sourceEn: 'linkedin.com/developers/apps -> Auth -> Application credentials',
      sourceAr: 'linkedin.com/developers/apps -> Auth -> Application credentials',
      detailEn: 'Public Client ID for LinkedIn OpenID Connect popup.',
      detailAr: 'معرّف التطبيق العام لتسجيل الدخول عبر LinkedIn.',
    },
    {
      name: 'LINKEDIN_CLIENT_SECRET',
      configured: hasLinkedinClientSecret,
      badgeEn: hasLinkedinClientSecret ? 'Configured' : 'Not Set',
      badgeAr: hasLinkedinClientSecret ? 'مضبوط' : 'غير مضبوط',
      sourceEn: 'linkedin.com/developers/apps -> Auth -> Primary Client Secret',
      sourceAr: 'linkedin.com/developers/apps -> Auth -> Primary Client Secret',
      detailEn: 'Server-only secret used to exchange OAuth codes for profile tokens.',
      detailAr: 'السر الخادمي لاستبدال رمز التحقق ببيانات الملف الشخصي.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Security & Live Env Readiness Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>
                {lang === 'en'
                  ? 'Claude AI & LinkedIn OAuth Server Environment Readiness'
                  : 'جاهزية متغيرات الخادم لـ Claude AI وLinkedIn OAuth'}
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Live check from GET /api/settings/status. All 4 keys live strictly in AI Studio Settings > Secrets (server process.env) — never entered in browser forms.'
                  : 'فحص مباشر من الخادم. تُحفظ جميع المفاتيح في Settings > Secrets على الخادم فقط ولا تُدخل في نماذج المتصفح.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusMarker
                tone={
                  hasAnthropicApiKey && hasLinkedinClientId && hasLinkedinClientSecret
                    ? 'verified'
                    : 'urgent'
                }
              >
                {hasAnthropicApiKey && hasLinkedinClientId && hasLinkedinClientSecret
                  ? lang === 'en'
                    ? 'All Integrations Ready'
                    : 'جميع الربطات جاهزة'
                  : lang === 'en'
                    ? 'Action Needed in Secrets'
                    : 'يتطلب إكمال المفاتيح'}
              </StatusMarker>
              <Button
                size="sm"
                variant="outline"
                disabled={loadingStatus}
                onClick={onRefreshStatus}
                className="whitespace-nowrap shrink-0"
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
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {envCards.map((item) => (
              <div
                key={item.name}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-secondary/40 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                    <code className="font-mono text-xs font-semibold text-foreground">
                      {item.name}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopy(`key-${item.name}`, item.name, item.name)}
                      aria-label={`${lang === 'en' ? 'Copy' : 'نسخ'} ${item.name}`}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      {copiedId === `key-${item.name}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <StatusMarker tone={item.configured ? 'verified' : 'urgent'}>
                    {lang === 'en' ? item.badgeEn : item.badgeAr}
                  </StatusMarker>
                </div>
                <p className="text-xs text-muted-foreground">
                  {lang === 'en' ? item.detailEn : item.detailAr}
                </p>
                <p className="font-mono text-[11px] text-foreground/80">
                  {lang === 'en' ? 'Where to get:' : 'المصدر:'}{' '}
                  {lang === 'en' ? item.sourceEn : item.sourceAr}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-800/60 dark:bg-emerald-950/25">
            <Lock
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                {lang === 'en'
                  ? 'Where to paste these 4 variables (Server Secrets Only)'
                  : 'أين تضيف هذه المتغيرات الأربعة (إعدادات الأسرار بالخادم فقط)'}
              </p>
              <p className="text-muted-foreground">
                {lang === 'en'
                  ? 'Open AI Studio -> Settings (gear icon) -> Secrets, add each variable name and value, then restart the server and click "Refresh Status". For self-hosted Node/Cloud Run, add them to your server .env or Cloud Run environment variables.'
                  : 'افتح AI Studio -> الإعدادات -> الأسرار (Secrets)، وأضف اسم كل متغير وقيمته، ثم أعد تشغيل الخادم واضغط "تحديث الحالة". في الاستضافة الذاتية أضفها في ملف .env أو متغيرات Cloud Run.'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SECTION A: CLAUDE AI SETUP (ANTHROPIC_API_KEY & ANTHROPIC_MODEL) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="h-5 w-5 text-primary" aria-hidden="true" />
                  <div>
                    <CardTitle>
                      {lang === 'en'
                        ? 'Claude AI Setup (Anthropic)'
                        : 'إعداد Claude AI (Anthropic)'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'Powers Resumes & ATS -> Live 11-column Excel extraction from PDF/DOCX CVs.'
                        : 'يشغّل ميزة استخراج السير الذاتية (PDF/DOCX) إلى جدول Excel مكوّن من 11 عموداً.'}
                    </CardDescription>
                  </div>
                </div>
                <StatusMarker tone={hasAnthropicApiKey ? 'verified' : 'urgent'}>
                  {hasAnthropicApiKey
                    ? lang === 'en'
                      ? 'Claude Ready'
                      : 'Claude جاهز'
                    : lang === 'en'
                      ? 'Key Missing'
                      : 'المفتاح مفقود'}
                </StatusMarker>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <a
                  href="https://console.anthropic.com/settings/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-border bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  <span>
                    {lang === 'en'
                      ? 'Get ANTHROPIC_API_KEY (Anthropic Console)'
                      : 'الحصول على ANTHROPIC_API_KEY'}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <a
                  href="https://docs.anthropic.com/en/docs/about-claude/models"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary/80"
                >
                  <span>
                    {lang === 'en' ? 'Browse ANTHROPIC_MODEL IDs' : 'تصفح معرفات نماذج Claude'}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-secondary/35 p-4">
                <Label htmlFor="claude-model-preset">
                  {lang === 'en'
                    ? 'Preview ANTHROPIC_MODEL Value for Secrets Snippet'
                    : 'اختر قيمة ANTHROPIC_MODEL لنسخها في الأسرار'}
                </Label>
                <Select
                  id="claude-model-preset"
                  value={selectedClaudeModel}
                  onChange={(e) => setSelectedClaudeModel(e.target.value)}
                >
                  {CLAUDE_MODEL_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.id} — {lang === 'en' ? preset.labelEn : preset.labelAr}
                    </option>
                  ))}
                </Select>
                <p className="text-xs text-muted-foreground">
                  {lang === 'en' ? selectedPreset.noteEn : selectedPreset.noteAr}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-muted-foreground">
                    {lang === 'en' ? 'Currently active on server:' : 'النموذج النشط على الخادم:'}{' '}
                    <code className="font-mono font-semibold text-foreground">
                      {activeAnthropicModel}
                    </code>
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void handleCopy('claude-model-id', 'ANTHROPIC_MODEL value', selectedClaudeModel)
                    }
                    className="whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'claude-model-id' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{lang === 'en' ? 'Copy Model ID' : 'نسخ معرّف النموذج'}</span>
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? 'Secrets / .env Template for Claude AI'
                      : 'قالب المتغيرات لـ Claude AI'}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void handleCopy('claude-env', 'Claude AI Secrets Template', claudeEnvSnippet)
                    }
                    className="whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'claude-env' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{lang === 'en' ? 'Copy Env Block' : 'نسخ القالب'}</span>
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground">
                  {claudeEnvSnippet}
                </pre>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-6">
          <SetupGuideList
            lang={lang}
            titleEn="How & Where to Get Claude AI Credentials (Step-by-Step)"
            titleAr="كيفية ومكان الحصول على مفاتيح Claude AI (خطوة بخطوة)"
            subtitleEn="Follow these 5 steps to obtain ANTHROPIC_API_KEY and configure ANTHROPIC_MODEL securely."
            subtitleAr="اتبع هذه الخطوات الخمس للحصول على ANTHROPIC_API_KEY وضبط ANTHROPIC_MODEL بأمان."
            steps={CLAUDE_SETUP_STEPS}
          />
        </div>
      </div>

      {/* SECTION B: LINKEDIN OAUTH SETUP (LINKEDIN_CLIENT_ID & LINKEDIN_CLIENT_SECRET) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Linkedin className="h-5 w-5 text-primary" aria-hidden="true" />
                  <div>
                    <CardTitle>
                      {lang === 'en'
                        ? 'LinkedIn OAuth 2.0 / OpenID Connect Setup'
                        : 'إعداد تسجيل الدخول واستيراد LinkedIn OAuth'}
                    </CardTitle>
                    <CardDescription>
                      {lang === 'en'
                        ? 'Lets job seekers click "Import via LinkedIn OAuth" inside the Manual Resume Builder.'
                        : 'يمكّن الباحثين عن عمل من استيراد بياناتهم مباشرة إلى منشئ السيرة اليدوي.'}
                    </CardDescription>
                  </div>
                </div>
                <StatusMarker
                  tone={hasLinkedinClientId && hasLinkedinClientSecret ? 'verified' : 'urgent'}
                >
                  {hasLinkedinClientId && hasLinkedinClientSecret
                    ? lang === 'en'
                      ? 'LinkedIn OAuth Ready'
                      : 'LinkedIn OAuth جاهز'
                    : lang === 'en'
                      ? 'Credentials Missing'
                      : 'بيانات الاعتماد مفقودة'}
                </StatusMarker>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <a
                  href="https://www.linkedin.com/developers/apps"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-border bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  <span>
                    {lang === 'en'
                      ? 'Open LinkedIn Developer Portal (Create App)'
                      : 'فتح بوابة مطوري LinkedIn (إنشاء تطبيق)'}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              {/* Exact Authorized Redirect URLs to copy into LinkedIn -> Auth tab */}
              <div className="space-y-2.5 rounded-xl border border-border bg-secondary/35 p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  <p className="text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? 'Authorized Redirect URLs (Paste in LinkedIn App -> Auth Tab)'
                      : 'روابط إعادة التوجيه المعتمدة (تُضاف في تبويب Auth في LinkedIn)'}
                  </p>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {lang === 'en'
                    ? 'Copy and add BOTH the Development and Shared URLs under OAuth 2.0 settings -> Authorized redirect URLs for your app so OAuth works in preview and shared links.'
                    : 'انسخ وأضف كلاً من رابط التطوير والرابط المشترك في قسم Authorized redirect URLs داخل تطبيق LinkedIn.'}
                </p>

                <div className="space-y-2">
                  {callbackUrls.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col gap-1 rounded-lg border border-border bg-card p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {lang === 'en' ? entry.labelEn : entry.labelAr}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void handleCopy(`cb-${entry.id}`, entry.labelEn, entry.url)
                          }
                          className="h-7 px-2 text-[11px] whitespace-nowrap shrink-0"
                        >
                          {copiedId === `cb-${entry.id}` ? (
                            <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{lang === 'en' ? 'Copy URL' : 'نسخ الرابط'}</span>
                        </Button>
                      </div>
                      <code className="break-all font-mono text-[11px] text-foreground">
                        {entry.url}
                      </code>
                    </div>
                  ))}
                </div>
              </div>

              {/* Required LinkedIn Product & Scopes */}
              <div className="rounded-xl border border-border bg-secondary/25 p-3.5 text-xs space-y-1.5">
                <p className="font-semibold text-foreground">
                  {lang === 'en'
                    ? 'Required Product & OAuth Scopes'
                    : 'المنتج والصلاحيات المطلوبة في LinkedIn'}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {lang === 'en' ? 'Product:' : 'المنتج:'}{' '}
                    <strong className="text-foreground">
                      Sign In with LinkedIn using OpenID Connect
                    </strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {lang === 'en' ? 'Scopes:' : 'الصلاحيات:'}{' '}
                    <code className="font-mono font-semibold text-foreground">
                      openid profile email
                    </code>
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? 'Secrets / .env Template for LinkedIn OAuth'
                      : 'قالب المتغيرات لـ LinkedIn OAuth'}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void handleCopy(
                        'linkedin-env',
                        'LinkedIn OAuth Secrets Template',
                        linkedinEnvSnippet
                      )
                    }
                    className="whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'linkedin-env' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{lang === 'en' ? 'Copy Env Block' : 'نسخ القالب'}</span>
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground">
                  {linkedinEnvSnippet}
                </pre>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-6">
          <SetupGuideList
            lang={lang}
            titleEn="How & Where to Get LinkedIn OAuth Credentials (Step-by-Step)"
            titleAr="كيفية ومكان الحصول على مفاتيح LinkedIn OAuth (خطوة بخطوة)"
            subtitleEn="Follow these 6 steps starting from the LinkedIn Developers 'Create app' screen."
            subtitleAr="اتبع هذه الخطوات الست بدءاً من شاشة Create app في بوابة مطوري LinkedIn."
            steps={LINKEDIN_OAUTH_SETUP_STEPS}
          />
        </div>
      </div>
    </div>
  );
}
