import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import {
  FUTURE_SECRET_SUGGESTIONS,
  validateSecretKeyName,
  validateSecretValue,
  type AdminSecretSummary,
  type SecretCategory,
} from '../../lib/adminSecretsCatalog';
import {
  deleteAdminSecret,
  fetchAdminSecrets,
  hydrateAdminSecrets,
  saveAdminSecret,
} from '../../lib/secretsClient';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select } from '../ui/form-controls';

interface AdminSecretsPanelProps {
  lang: Lang;
  isAdmin: boolean;
  actorUid: string;
  actorName: string;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

type CategoryFilter = 'ALL' | SecretCategory;

const CATEGORY_LABELS: Record<CategoryFilter, { en: string; ar: string }> = {
  ALL: { en: 'All Variables', ar: 'جميع المتغيرات' },
  EMAIL: { en: 'Email & SMTP', ar: 'البريد وSMTP' },
  AI: { en: 'Gemini & Claude AI', ar: 'الذكاء الاصطناعي' },
  OAUTH: { en: 'LinkedIn OAuth', ar: 'تسجيل LinkedIn' },
  CUSTOM: { en: 'Custom & Future', ar: 'متغيرات مخصصة' },
};

export function AdminSecretsPanel({
  lang,
  isAdmin,
  actorUid,
  actorName,
  onPushToast,
  onJumpToAuth,
}: AdminSecretsPanelProps) {
  const [secrets, setSecrets] = useState<AdminSecretSummary[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [hydrationWarning, setHydrationWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline edit state for existing / built-in secret
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [showEditValue, setShowEditValue] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Confirm reset/delete state
  const [confirmClearKey, setConfirmClearKey] = useState<string | null>(null);

  // Add future/custom secret form state
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customKey, setCustomKey] = useState('');
  const [customValue, setCustomValue] = useState('');
  const [customCategory, setCustomCategory] = useState<SecretCategory>('CUSTOM');
  const [customDescription, setCustomDescription] = useState('');
  const [customSensitive, setCustomSensitive] = useState(true);
  const [showCustomValue, setShowCustomValue] = useState(false);
  const [creatingCustom, setCreatingCustom] = useState(false);

  const loadSecrets = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const data = await fetchAdminSecrets();
      setSecrets(data.secrets);
      setHydrated(data.hydrated);
      setHydrationWarning(data.hydrationWarning || null);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Unable to load server secrets' : 'تعذر تحميل الأسرار',
        message: err instanceof Error ? err.message : 'Please verify admin permissions.',
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, lang, onPushToast]);

  useEffect(() => {
    if (isAdmin) {
      void loadSecrets();
    }
  }, [isAdmin, loadSecrets]);

  const handleForceHydrate = async () => {
    setSyncing(true);
    try {
      const res = await hydrateAdminSecrets(true);
      setSecrets(res.secrets);
      setHydrated(true);
      setHydrationWarning(null);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Secrets synced from Firestore' : 'تمت مزامنة الأسرار',
        message:
          lang === 'en'
            ? `Applied ${res.hydratedCount} persisted secret override(s) to live server runtime.`
            : `تم تطبيق ${res.hydratedCount} متغير محفوظ على بيئة الخادم المباشرة.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Firestore sync failed' : 'فشلت المزامنة',
        message: err instanceof Error ? err.message : 'Unable to sync secrets.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const startEditing = (item: AdminSecretSummary) => {
    setEditingKey(item.key);
    setConfirmClearKey(null);
    // Never pre-fill sensitive secrets; allow editing non-sensitive config strings directly
    setEditValue(!item.isSensitive && item.configured ? item.previewValue : '');
    setEditDescription(item.isCustom ? item.descriptionEn : '');
    setShowEditValue(!item.isSensitive);
  };

  const cancelEditing = () => {
    setEditingKey(null);
    setEditValue('');
    setEditDescription('');
    setShowEditValue(false);
  };

  const handleSaveInline = async (item: AdminSecretSummary) => {
    const valCheck = validateSecretValue(item.key, editValue);
    if (!valCheck.valid) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Invalid value' : 'قيمة غير صالحة',
        message: valCheck.error || 'Check value format.',
      });
      return;
    }

    setSavingKey(item.key);
    try {
      const res = await saveAdminSecret({
        key: item.key,
        value: valCheck.cleanValue,
        category: item.category,
        description: item.isCustom ? editDescription : item.descriptionEn,
        isSensitive: item.isSensitive,
        actorUid,
        actorName,
      });
      setSecrets(res.secrets);
      setHydrated(true);
      cancelEditing();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Secret updated & active' : 'تم تحديث المفتاح وتفعيله',
        message:
          lang === 'en'
            ? `${item.key} is persisted in Firestore and active immediately on the server.`
            : `تم حفظ ${item.key} في قاعدة البيانات وتفعيله مباشرة على الخادم.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Update failed' : 'فشل التحديث',
        message: err instanceof Error ? err.message : 'Unable to save secret.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleConfirmClear = async (item: AdminSecretSummary) => {
    setSavingKey(item.key);
    try {
      const res = await deleteAdminSecret({
        key: item.key,
        actorUid,
        actorName,
      });
      setSecrets(res.secrets);
      setConfirmClearKey(null);
      if (editingKey === item.key) {
        cancelEditing();
      }
      onPushToast({
        tone: 'info',
        title: res.restoredBootDefault
          ? lang === 'en'
            ? 'Override cleared (env default restored)'
            : 'تمت استعادة القيمة الافتراضية'
          : lang === 'en'
            ? 'Secret removed'
            : 'تم حذف المفتاح',
        message: item.key,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Clear failed' : 'تعذر المسح',
        message: err instanceof Error ? err.message : 'Unable to clear secret.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleApplySuggestion = (suggestion: (typeof FUTURE_SECRET_SUGGESTIONS)[number]) => {
    setShowAddCustom(true);
    setCustomKey(suggestion.key);
    setCustomCategory(suggestion.category);
    setCustomSensitive(suggestion.isSensitive);
    setCustomDescription(suggestion.description);
    setCustomValue('');
    setShowCustomValue(!suggestion.isSensitive);
  };

  const handleCreateCustomSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    const keyCheck = validateSecretKeyName(customKey);
    if (!keyCheck.valid) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Invalid variable name' : 'اسم متغير غير صالح',
        message: keyCheck.error || 'Use uppercase letters, digits, and underscores.',
      });
      return;
    }

    const valCheck = validateSecretValue(keyCheck.normalizedKey, customValue);
    if (!valCheck.valid) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Invalid value' : 'قيمة غير صالحة',
        message: valCheck.error || 'Enter a non-empty value.',
      });
      return;
    }

    setCreatingCustom(true);
    try {
      const res = await saveAdminSecret({
        key: keyCheck.normalizedKey,
        value: valCheck.cleanValue,
        category: customCategory,
        description: customDescription.trim(),
        isSensitive: customSensitive,
        actorUid,
        actorName,
      });
      setSecrets(res.secrets);
      setHydrated(true);
      setCustomKey('');
      setCustomValue('');
      setCustomDescription('');
      setCustomCategory('CUSTOM');
      setCustomSensitive(true);
      setShowAddCustom(false);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Secret saved & activated' : 'تم حفظ وتفعيل المفتاح',
        message: `${keyCheck.normalizedKey} (${customCategory})`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not save secret' : 'تعذر حفظ المفتاح',
        message: err instanceof Error ? err.message : 'Save failed.',
      });
    } finally {
      setCreatingCustom(false);
    }
  };

  const configuredCount = useMemo(
    () => secrets.filter((item) => item.configured).length,
    [secrets]
  );
  const customCount = useMemo(
    () => secrets.filter((item) => item.isCustom).length,
    [secrets]
  );

  const filteredSecrets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return secrets.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.key.toLowerCase().includes(q) ||
        item.labelEn.toLowerCase().includes(q) ||
        item.labelAr.toLowerCase().includes(q) ||
        item.descriptionEn.toLowerCase().includes(q)
      );
    });
  }, [secrets, categoryFilter, searchQuery]);

  if (!isAdmin) {
    return (
      <Card>
        <CardContent className="py-10">
          <EmptyState
            icon={<Lock className="h-6 w-6" aria-hidden="true" />}
            title={
              lang === 'en'
                ? 'Platform Admin Access Required for Secrets'
                : 'صلاحية مدير المنصة مطلوبة لإدارة الأسرار'
            }
            description={
              lang === 'en'
                ? 'Server API keys, SMTP credentials, LinkedIn secrets, and custom runtime variables are restricted exclusively to verified Platform Admins.'
                : 'مفاتيح الخادم وبيانات البريد وLinkedIn والمتغيرات المخصصة متاحة فقط لمديري المنصة المعتمدين.'
            }
            action={
              <Button size="sm" onClick={onJumpToAuth}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'en' ? 'Sign In as Admin' : 'تسجيل الدخول كمدير'}</span>
              </Button>
            }
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Summary Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Server Secrets & Environment Variables'
                    : 'أسرار الخادم ومتغيرات البيئة'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Manage email transport, AI provider keys, LinkedIn OAuth secrets, and custom future variables. Updates apply live on the server and persist in admin-only storage; secret values stay masked in the UI.'
                  : 'إدارة مفاتيح البريد والذكاء الاصطناعي وLinkedIn وأي متغيرات مستقبلية مخصصة. تُطبّق التحديثات فوراً على الخادم وتبقى مقنّعة في الواجهة.'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusMarker tone={configuredCount > 0 ? 'verified' : 'neutral'}>
                {lang === 'en'
                  ? `${configuredCount}/${secrets.length} Active`
                  : `${configuredCount}/${secrets.length} مفعّل`}
              </StatusMarker>
              <StatusMarker tone={hydrated ? 'verified' : 'urgent'}>
                {hydrated
                  ? lang === 'en'
                    ? 'Synced with Firestore'
                    : 'متزامن مع Firestore'
                  : lang === 'en'
                    ? 'Pending Sync'
                    : 'بانتظار المزامنة'}
              </StatusMarker>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {hydrationWarning && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-xs dark:border-amber-800/60 dark:bg-amber-950/30">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-foreground">
                    {lang === 'en' ? 'Firestore Sync Notice' : 'تنبيه مزامنة قاعدة البيانات'}
                  </p>
                  <p className="text-muted-foreground">{hydrationWarning}</p>
                </div>
              </div>
              <Button size="sm" variant="outline" disabled={syncing} onClick={() => void handleForceHydrate()}>
                {lang === 'en' ? 'Retry Sync' : 'إعادة المحاولة'}
              </Button>
            </div>
          )}

          {/* Toolbar: Search, Category Filters, Add Custom & Sync */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1">
              {(['ALL', 'EMAIL', 'AI', 'OAUTH', 'CUSTOM'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? CATEGORY_LABELS[cat].en : CATEGORY_LABELS[cat].ar}
                  {cat === 'CUSTOM' && customCount > 0 ? ` (${customCount})` : ''}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search
                  className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  inputSize="sm"
                  className="ps-8"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={lang === 'en' ? 'Filter keys...' : 'بحث عن مفتاح...'}
                />
              </div>

              <Button
                size="sm"
                variant="outline"
                disabled={loading || syncing}
                onClick={() => void handleForceHydrate()}
                className="whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{lang === 'en' ? 'Sync & Refresh' : 'مزامنة وتحديث'}</span>
              </Button>

              <Button
                size="sm"
                onClick={() => setShowAddCustom((prev) => !prev)}
                className="whitespace-nowrap shrink-0"
              >
                {showAddCustom ? (
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showAddCustom
                    ? lang === 'en'
                      ? 'Close Form'
                      : 'إغلاق'
                    : lang === 'en'
                      ? 'Add Custom Secret'
                      : 'إضافة مفتاح مخصص'}
                </span>
              </Button>
            </div>
          </div>

          {/* Add Custom / Future Secret Form */}
          {showAddCustom && (
            <form
              onSubmit={handleCreateCustomSecret}
              className="rounded-xl border border-primary/30 bg-secondary/30 p-4 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-sm font-semibold text-foreground">
                    {lang === 'en'
                      ? 'Add New or Future Runtime Secret'
                      : 'إضافة متغير أو مفتاح سري جديد للمستقبل'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {lang === 'en'
                      ? 'Define any uppercase KEY_NAME (e.g. LINKEDIN_CLIENT_ID, SMTP_SECURE, STRIPE_SECRET_KEY) to store securely and inject into server process.env.'
                      : 'أدخل اسم المتغير بأحرف كبيرة مثل LINKEDIN_CLIENT_ID أو SMTP_SECURE ليُحفظ بأمان ويُفعّل على الخادم.'}
                  </p>
                </div>
              </div>

              {/* Quick Suggestions */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Quick presets:' : 'اختصارات سريعة:'}
                </span>
                {FUTURE_SECRET_SUGGESTIONS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleApplySuggestion(item)}
                    className="rounded-md border border-border bg-card px-2 py-1 font-mono text-[11px] text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                  >
                    + {item.key}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-4">
                  <Label htmlFor="custom-secret-key">
                    {lang === 'en' ? 'Variable Key Name *' : 'اسم المتغير *'}
                  </Label>
                  <Input
                    id="custom-secret-key"
                    value={customKey}
                    onChange={(e) => setCustomKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                    placeholder="STRIPE_SECRET_KEY"
                    className="font-mono"
                    required
                  />
                </div>

                <div className="space-y-1.5 md:col-span-3">
                  <Label htmlFor="custom-secret-cat">
                    {lang === 'en' ? 'Category' : 'التصنيف'}
                  </Label>
                  <Select
                    id="custom-secret-cat"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as SecretCategory)}
                  >
                    <option value="CUSTOM">{lang === 'en' ? 'Custom / Future' : 'مخصص / مستقبلي'}</option>
                    <option value="EMAIL">{lang === 'en' ? 'Email & SMTP' : 'البريد وSMTP'}</option>
                    <option value="AI">{lang === 'en' ? 'AI Integration' : 'الذكاء الاصطناعي'}</option>
                    <option value="OAUTH">{lang === 'en' ? 'OAuth / Auth' : 'المصادقة OAuth'}</option>
                  </Select>
                </div>

                <div className="space-y-1.5 md:col-span-5">
                  <Label htmlFor="custom-secret-val">
                    {lang === 'en' ? 'Secret Value *' : 'القيمة السرية *'}
                  </Label>
                  <div className="relative">
                    <Input
                      id="custom-secret-val"
                      type={showCustomValue || !customSensitive ? 'text' : 'password'}
                      value={customValue}
                      onChange={(e) => setCustomValue(e.target.value)}
                      placeholder="Enter value..."
                      autoComplete="new-password"
                      className="pe-9 font-mono"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowCustomValue((v) => !v)}
                      aria-label={showCustomValue ? 'Hide value' : 'Show value'}
                      className="absolute top-1/2 end-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showCustomValue ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-7">
                  <Label htmlFor="custom-secret-desc">
                    {lang === 'en' ? 'Description / Usage Note (Optional)' : 'وصف أو ملاحظة الاستخدام (اختياري)'}
                  </Label>
                  <Input
                    id="custom-secret-desc"
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder={
                      lang === 'en'
                        ? 'Used by webhook signature validation or third-party integration...'
                        : 'وصف الغرض من المتغير...'
                    }
                  />
                </div>

                <div className="pt-4 md:col-span-5">
                  <Checkbox
                    id="custom-secret-sensitive"
                    checked={customSensitive}
                    onChange={(checked) => setCustomSensitive(checked)}
                    label={
                      lang === 'en'
                        ? 'Mask value in UI (recommended for API keys & tokens)'
                        : 'إخفاء القيمة في الواجهة (موصى به للمفاتيح والأسرار)'
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => setShowAddCustom(false)}>
                  {lang === 'en' ? 'Cancel' : 'إلغاء'}
                </Button>
                <Button type="submit" size="sm" disabled={creatingCustom}>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {creatingCustom
                      ? lang === 'en'
                        ? 'Saving...'
                        : 'جارٍ الحفظ...'
                      : lang === 'en'
                        ? 'Save & Activate Secret'
                        : 'حفظ وتفعيل المفتاح'}
                  </span>
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Secrets List */}
      <Card>
        <CardContent className="p-0">
          {loading && secrets.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              {lang === 'en' ? 'Loading server secrets...' : 'جارٍ تحميل مفاتيح الخادم...'}
            </div>
          ) : filteredSecrets.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<KeyRound className="h-5 w-5" aria-hidden="true" />}
                title={lang === 'en' ? 'No matching secrets found' : 'لا توجد مفاتيح مطابقة'}
                description={
                  lang === 'en'
                    ? 'Clear the filter or click "Add Custom Secret" above to create a new runtime variable.'
                    : 'امسح التصفية أو اضغط "إضافة مفتاح مخصص" لإنشاء متغير جديد.'
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filteredSecrets.map((item) => {
                const isEditing = editingKey === item.key;
                const isConfirmingClear = confirmClearKey === item.key;
                const isBusy = savingKey === item.key;

                return (
                  <div key={item.key} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="font-mono text-sm font-semibold text-foreground">
                            {item.key}
                          </code>
                          <StatusMarker
                            tone={
                              item.source === 'admin_override'
                                ? 'verified'
                                : item.source === 'environment'
                                  ? 'featured'
                                  : 'neutral'
                            }
                          >
                            {item.source === 'admin_override'
                              ? lang === 'en'
                                ? 'Admin Override'
                                : 'تعديل المدير'
                              : item.source === 'environment'
                                ? lang === 'en'
                                  ? 'Server Env'
                                  : 'بيئة الخادم'
                                : lang === 'en'
                                  ? 'Unset'
                                  : 'غير مضبوط'}
                          </StatusMarker>
                          <span className="rounded-md border border-border bg-secondary/50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            {item.category}
                          </span>
                          {item.isCustom && (
                            <span className="rounded-md border border-primary/25 bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-primary">
                              {lang === 'en' ? 'Custom' : 'مخصص'}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-muted-foreground">
                          {lang === 'en' ? item.descriptionEn : item.descriptionAr}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                          <span className="text-muted-foreground">
                            {lang === 'en' ? 'Current:' : 'الحالي:'}{' '}
                            {item.configured ? (
                              <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-foreground">
                                {item.previewValue}
                              </code>
                            ) : (
                              <span className="italic text-muted-foreground/80">
                                {lang === 'en' ? 'Not configured' : 'غير محدد'}
                              </span>
                            )}
                          </span>
                          {item.updatedAtIso && (
                            <span className="text-[11px] text-muted-foreground">
                              {lang === 'en' ? 'Updated by' : 'بواسطة'}{' '}
                              <strong className="font-medium text-foreground">
                                {item.updatedByName || 'Platform Admin'}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row Actions */}
                      {!isEditing && !isConfirmingClear && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant={item.configured ? 'outline' : 'default'}
                            disabled={Boolean(savingKey)}
                            onClick={() => startEditing(item)}
                            className="whitespace-nowrap shrink-0"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {item.configured
                                ? lang === 'en'
                                  ? 'Change'
                                  : 'تغيير'
                                : lang === 'en'
                                  ? 'Set Value'
                                  : 'إضافة قيمة'}
                            </span>
                          </Button>

                          {(item.source === 'admin_override' || item.isCustom) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={Boolean(savingKey)}
                              onClick={() => setConfirmClearKey(item.key)}
                              className="text-destructive hover:text-destructive whitespace-nowrap shrink-0"
                            >
                              {item.isCustom ? (
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {item.isCustom
                                  ? lang === 'en'
                                    ? 'Delete'
                                    : 'حذف'
                                  : item.hasBootDefault
                                    ? lang === 'en'
                                      ? 'Reset'
                                      : 'استعادة'
                                    : lang === 'en'
                                      ? 'Clear'
                                      : 'مسح'}
                              </span>
                            </Button>
                          )}
                        </div>
                      )}

                      {/* Confirm Clear / Delete */}
                      {isConfirmingClear && (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-1.5">
                          <span className="text-xs font-medium text-destructive">
                            {item.isCustom
                              ? lang === 'en'
                                ? 'Delete this custom secret?'
                                : 'حذف هذا المتغير المخصص؟'
                              : item.hasBootDefault
                                ? lang === 'en'
                                  ? 'Revert to server env default?'
                                  : 'العودة لقيمة الخادم الافتراضية؟'
                                : lang === 'en'
                                  ? 'Clear this value?'
                                  : 'مسح هذه القيمة؟'}
                          </span>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={isBusy}
                            onClick={() => void handleConfirmClear(item)}
                            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>{lang === 'en' ? 'Confirm' : 'تأكيد'}</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => setConfirmClearKey(null)}
                            className="h-7 px-2 text-xs whitespace-nowrap shrink-0"
                          >
                            {lang === 'en' ? 'Cancel' : 'إلغاء'}
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Inline Edit Form */}
                    {isEditing && (
                      <div className="rounded-xl border border-primary/30 bg-secondary/30 p-3.5 space-y-3">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                          <div className={item.isCustom ? 'space-y-1.5 md:col-span-7' : 'space-y-1.5 md:col-span-12'}>
                            <Label htmlFor={`edit-${item.key}`}>
                              {lang === 'en'
                                ? `New Value for ${item.key}`
                                : `القيمة الجديدة للمتغير ${item.key}`}
                            </Label>
                            <div className="relative">
                              <Input
                                id={`edit-${item.key}`}
                                type={showEditValue ? 'text' : 'password'}
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                placeholder={item.placeholder}
                                autoComplete="new-password"
                                className="pe-9 font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => setShowEditValue((v) => !v)}
                                aria-label={showEditValue ? 'Hide value' : 'Show value'}
                                className="absolute top-1/2 end-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                              >
                                {showEditValue ? (
                                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </div>

                          {item.isCustom && (
                            <div className="space-y-1.5 md:col-span-5">
                              <Label htmlFor={`edit-desc-${item.key}`}>
                                {lang === 'en' ? 'Usage Description' : 'وصف الاستخدام'}
                              </Label>
                              <Input
                                id={`edit-desc-${item.key}`}
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                placeholder="Optional usage description..."
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-muted-foreground">
                            {item.isSensitive
                              ? lang === 'en'
                                ? 'Existing sensitive values are never sent back to the browser; entering a new value replaces it.'
                                : 'لا تُرسل القيم السرية الموجودة للمتصفح؛ إدخال قيمة جديدة يستبدلها فوراً.'
                              : lang === 'en'
                                ? 'Takes effect immediately across active server APIs.'
                                : 'يسري التغيير فوراً على جميع خدمات الخادم.'}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={cancelEditing}
                            >
                              {lang === 'en' ? 'Cancel' : 'إلغاء'}
                            </Button>
                            <Button
                              size="sm"
                              disabled={isBusy || !editValue.trim()}
                              onClick={() => void handleSaveInline(item)}
                            >
                              <Save className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {isBusy
                                  ? lang === 'en'
                                    ? 'Applying...'
                                    : 'جارٍ الحفظ...'
                                  : lang === 'en'
                                    ? 'Save & Apply'
                                    : 'حفظ وتطبيق'}
                              </span>
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
