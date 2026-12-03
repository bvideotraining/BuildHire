import React, { useEffect, useState } from 'react';
import { Palette, RotateCcw, Save, Upload } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  CMS_ICON_OPTIONS,
  COLOR_PALETTE_PRESETS,
  DEFAULT_BRANDING,
  type CmsIconName,
  type LogoPosition,
  type LogoSize,
  type LogoType,
  type SiteBrandingConfig,
} from '../../lib/cmsWebsite';
import { resolveCmsMediaUrl } from '../../lib/cmsMediaPresets';
import { resizeImageFileToDataUrl, saveSiteBranding } from '../../lib/cmsWebsiteFirestore';
import { CmsIconRenderer } from '../cms/CmsIconRenderer';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Input, Label, Select } from '../ui/form-controls';

interface SiteAppearanceCustomizerProps {
  lang: Lang;
  actorUid: string;
  actorName: string;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function SiteAppearanceCustomizer({
  lang,
  actorUid,
  actorName,
  onPushToast,
}: SiteAppearanceCustomizerProps) {
  const { branding, setBrandingLocal, applyThemeToDocument } = useSiteConfig();
  const [draft, setDraft] = useState<SiteBrandingConfig>(branding);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(branding);
  }, [branding]);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    applyThemeToDocument(isDark, lang, draft);
  }, [draft, lang, applyThemeToDocument]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360);
      setDraft((prev) => ({
        ...prev,
        logoType: 'IMAGE',
        logoImageUrl: dataUrl,
      }));
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Logo ready' : 'تم تحميل الشعار',
        message: lang === 'en' ? 'Save Appearance to persist in Firestore.' : 'احفظ المظهر لتثبيت الشعار.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Upload failed' : 'تعذر تحميل الصورة',
        message: err instanceof Error ? err.message : 'Invalid image file.',
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await saveSiteBranding({
        branding: draft,
        actorUid,
        actorName,
      });
      setBrandingLocal(saved);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Website appearance updated' : 'تم تحديث هوية وألوان الموقع',
        message: `${saved.siteNameEn} · Logo ${saved.logoPosition}`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Admin permission required.',
      });
    } finally {
      setSaving(false);
    }
  };

  const previewLogoUrl = resolveCmsMediaUrl(draft.logoImageUrl);
  const logoSizeClass =
    draft.logoSize === 'sm' ? 'h-6 w-6' : draft.logoSize === 'lg' ? 'h-10 w-10' : 'h-8 w-8';

  const brandBlock = (
    <div className="flex items-center gap-2.5">
      {draft.logoType === 'IMAGE' && previewLogoUrl ? (
        <img
          src={previewLogoUrl}
          alt={draft.siteNameEn}
          className={`${logoSizeClass} rounded-md object-contain`}
        />
      ) : draft.logoType === 'ICON' ? (
        <div
          className={`${logoSizeClass} flex items-center justify-center rounded-lg text-white`}
          style={{ backgroundColor: draft.primaryColor }}
        >
          <CmsIconRenderer name={draft.logoIcon} className="h-4 w-4" />
        </div>
      ) : null}
      <div>
        <p className="font-display text-sm font-bold text-foreground">
          {lang === 'ar' ? draft.siteNameAr || draft.siteNameEn : draft.siteNameEn}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {lang === 'ar' ? draft.sloganAr || draft.sloganEn : draft.sloganEn}
        </p>
      </div>
    </div>
  );

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      {/* Live Header & Logo Position Preview */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                {lang === 'en' ? 'Live Header, Logo & Brand Preview' : 'معاينة حية للشعار والهوية'}
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Changes preview immediately across the site; click Save Changes to publish to Firestore.'
                  : 'تظهر المعاينة مباشرة؛ اضغط حفظ التغييرات لنشرها لجميع الزوار.'}
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setDraft({ ...DEFAULT_BRANDING })}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Reset Defaults' : 'استعادة الافتراضي'}</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border px-4 py-3"
            style={draft.headerBgColor ? { backgroundColor: draft.headerBgColor } : undefined}
          >
            {draft.logoPosition === 'left' && (
              <>
                {brandBlock}
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span>Home</span>
                  <span>Jobs</span>
                  <span>Blog</span>
                </div>
                <span
                  className="rounded-md px-3 py-1 text-xs font-medium text-white"
                  style={{ backgroundColor: draft.primaryColor }}
                >
                  Action
                </span>
              </>
            )}
            {draft.logoPosition === 'center' && (
              <>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>Home</span>
                  <span>Jobs</span>
                </div>
                {brandBlock}
                <span
                  className="rounded-md px-3 py-1 text-xs font-medium text-white"
                  style={{ backgroundColor: draft.primaryColor }}
                >
                  Action
                </span>
              </>
            )}
            {draft.logoPosition === 'right' && (
              <>
                <span
                  className="rounded-md px-3 py-1 text-xs font-medium text-white"
                  style={{ backgroundColor: draft.primaryColor }}
                >
                  Action
                </span>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span>Home</span>
                  <span>Jobs</span>
                  <span>Blog</span>
                </div>
                {brandBlock}
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Site Name & Slogan */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lang === 'en' ? 'Website Name & Slogan' : 'اسم الموقع والشعار النصي'}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="site-name-en">{lang === 'en' ? 'Website Name (English)' : 'اسم الموقع (EN)'}</Label>
            <Input
              id="site-name-en"
              value={draft.siteNameEn}
              onChange={(e) => setDraft((p) => ({ ...p, siteNameEn: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="site-name-ar">{lang === 'en' ? 'Website Name (Arabic)' : 'اسم الموقع (AR)'}</Label>
            <Input
              id="site-name-ar"
              dir="rtl"
              value={draft.siteNameAr}
              onChange={(e) => setDraft((p) => ({ ...p, siteNameAr: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="site-slogan-en">{lang === 'en' ? 'Website Slogan (English)' : 'شعار الموقع (EN)'}</Label>
            <Input
              id="site-slogan-en"
              value={draft.sloganEn}
              onChange={(e) => setDraft((p) => ({ ...p, sloganEn: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="site-slogan-ar">{lang === 'en' ? 'Website Slogan (Arabic)' : 'شعار الموقع (AR)'}</Label>
            <Input
              id="site-slogan-ar"
              dir="rtl"
              value={draft.sloganAr}
              onChange={(e) => setDraft((p) => ({ ...p, sloganAr: e.target.value }))}
            />
          </div>
        </CardContent>
      </Card>

      {/* Logo & Logo Position */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lang === 'en' ? 'Logo, Icon & Logo Position' : 'الشعار وموضع الشعار في الهيدر'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="logo-type">{lang === 'en' ? 'Logo Style' : 'نوع الشعار'}</Label>
              <Select
                id="logo-type"
                value={draft.logoType}
                onChange={(e) => setDraft((p) => ({ ...p, logoType: e.target.value as LogoType }))}
              >
                <option value="ICON">{lang === 'en' ? 'Icon + Site Name' : 'أيقونة + الاسم'}</option>
                <option value="IMAGE">{lang === 'en' ? 'Custom Image Logo' : 'صورة شعار مخصصة'}</option>
                <option value="TEXT">{lang === 'en' ? 'Text Wordmark Only' : 'نص فقط'}</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logo-position">{lang === 'en' ? 'Logo Position' : 'موضع الشعار'}</Label>
              <Select
                id="logo-position"
                value={draft.logoPosition}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, logoPosition: e.target.value as LogoPosition }))
                }
              >
                <option value="left">{lang === 'en' ? 'Left (Standard)' : 'يسار (قياسي)'}</option>
                <option value="center">{lang === 'en' ? 'Center Aligned' : 'في المنتصف'}</option>
                <option value="right">{lang === 'en' ? 'Right Aligned' : 'يمين'}</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logo-size">{lang === 'en' ? 'Logo Size' : 'حجم الشعار'}</Label>
              <Select
                id="logo-size"
                value={draft.logoSize}
                onChange={(e) => setDraft((p) => ({ ...p, logoSize: e.target.value as LogoSize }))}
              >
                <option value="sm">{lang === 'en' ? 'Compact (SM)' : 'صغير'}</option>
                <option value="md">{lang === 'en' ? 'Balanced (MD)' : 'متوسط'}</option>
                <option value="lg">{lang === 'en' ? 'Prominent (LG)' : 'كبير'}</option>
              </Select>
            </div>
          </div>

          {draft.logoType === 'ICON' && (
            <div className="space-y-2">
              <Label>{lang === 'en' ? 'Select Built-In Logo Icon' : 'اختر أيقونة الشعار'}</Label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {CMS_ICON_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, logoIcon: opt.value as CmsIconName }))}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                      draft.logoIcon === opt.value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-card text-foreground hover:bg-secondary'
                    }`}
                  >
                    <CmsIconRenderer name={opt.value} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{opt.label.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {draft.logoType === 'IMAGE' && (
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="space-y-1.5 sm:col-span-8">
                <Label htmlFor="logo-img-url">{lang === 'en' ? 'Logo Image URL' : 'رابط صورة الشعار'}</Label>
                <Input
                  id="logo-img-url"
                  value={draft.logoImageUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, logoImageUrl: e.target.value }))}
                  placeholder="https://... or upload below"
                />
              </div>
              <div className="flex items-end sm:col-span-4">
                <label className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-3 text-xs font-medium text-foreground hover:bg-secondary/80">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Upload Logo File' : 'رفع ملف شعار'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleLogoUpload(e)}
                  />
                </label>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Theme Colors */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Palette className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              {lang === 'en' ? 'Color System' : 'نظام الألوان'}
            </span>
          </div>
          <CardTitle className="text-base">
            {lang === 'en' ? 'Website Palette & Brand Colors' : 'ألوان الموقع والهوية البصرية'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-2 sm:grid-cols-4">
            {COLOR_PALETTE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    primaryColor: preset.primaryColor,
                    secondaryColor: preset.secondaryColor,
                    headerBgColor: preset.headerBgColor,
                    backgroundTint: preset.backgroundTint,
                  }))
                }
                className="flex items-center gap-2.5 rounded-lg border border-border bg-card p-2.5 text-start text-xs hover:border-primary/50"
              >
                <span
                  className="h-5 w-5 shrink-0 rounded-full border border-border"
                  style={{ backgroundColor: preset.primaryColor }}
                />
                <span className="font-medium text-foreground">
                  {lang === 'ar' ? preset.nameAr : preset.nameEn}
                </span>
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="clr-primary">{lang === 'en' ? 'Primary Color' : 'اللون الأساسي'}</Label>
              <div className="flex items-center gap-2">
                <input
                  id="clr-primary"
                  type="color"
                  value={draft.primaryColor}
                  onChange={(e) => setDraft((p) => ({ ...p, primaryColor: e.target.value }))}
                  className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
                <Input
                  inputSize="sm"
                  value={draft.primaryColor}
                  onChange={(e) => setDraft((p) => ({ ...p, primaryColor: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="clr-secondary">{lang === 'en' ? 'Accent / Steel' : 'اللون الثانوي'}</Label>
              <div className="flex items-center gap-2">
                <input
                  id="clr-secondary"
                  type="color"
                  value={draft.secondaryColor}
                  onChange={(e) => setDraft((p) => ({ ...p, secondaryColor: e.target.value }))}
                  className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
                <Input
                  inputSize="sm"
                  value={draft.secondaryColor}
                  onChange={(e) => setDraft((p) => ({ ...p, secondaryColor: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="clr-header">{lang === 'en' ? 'Header Background' : 'خلفية الهيدر'}</Label>
              <div className="flex items-center gap-2">
                <input
                  id="clr-header"
                  type="color"
                  value={draft.headerBgColor || '#ffffff'}
                  onChange={(e) => setDraft((p) => ({ ...p, headerBgColor: e.target.value }))}
                  className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
                <Input
                  inputSize="sm"
                  value={draft.headerBgColor}
                  placeholder="Default"
                  onChange={(e) => setDraft((p) => ({ ...p, headerBgColor: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="clr-bg">{lang === 'en' ? 'Canvas Tint (Light)' : 'لون الخلفية'}</Label>
              <div className="flex items-center gap-2">
                <input
                  id="clr-bg"
                  type="color"
                  value={draft.backgroundTint || '#f8fafc'}
                  onChange={(e) => setDraft((p) => ({ ...p, backgroundTint: e.target.value }))}
                  className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
                <Input
                  inputSize="sm"
                  value={draft.backgroundTint}
                  placeholder="Default"
                  onChange={(e) => setDraft((p) => ({ ...p, backgroundTint: e.target.value }))}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>
                {saving
                  ? lang === 'en'
                    ? 'Saving...'
                    : 'جارٍ الحفظ...'
                  : lang === 'en'
                    ? 'Save Appearance & Colors'
                    : 'حفظ الهوية والألوان'}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
