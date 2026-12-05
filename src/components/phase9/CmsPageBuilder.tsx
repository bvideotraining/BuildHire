import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FormInput,
  Image as ImageIcon,
  LayoutTemplate,
  Mail,
  Plus,
  Presentation,
  Save,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Youtube,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  CMS_ICON_OPTIONS,
  createBlocksFromTemplate,
  createDefaultBlock,
  getYouTubeEmbedUrl,
  makeBlockId,
  slugifyCmsSlug,
  type CmsBlockType,
  type CmsIconName,
  type CmsPageBlock,
  type CmsPageDoc,
  type CmsPageKind,
  type CmsPageStatus,
  type CmsPageTemplate,
} from '../../lib/cmsWebsite';
import { CMS_GALLERY_PRESETS, resolveCmsMediaUrl } from '../../lib/cmsMediaPresets';
import { deleteCmsPage, resizeImageFileToDataUrl, saveCmsPage } from '../../lib/cmsWebsiteFirestore';
import { CmsIconRenderer } from '../cms/CmsIconRenderer';
import { CmsPagePublicView } from '../cms/CmsPublicRenderer';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';

interface CmsPageBuilderProps {
  lang: Lang;
  actorUid: string;
  actorName: string;
  initialEditingPage?: CmsPageDoc | null;
  initialCreateKind?: CmsPageKind | null;
  onClearInitialTrigger?: () => void;
  onOpenLiveSlug?: (slug: string, kind: CmsPageKind) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const TEMPLATE_OPTIONS: Array<{
  value: CmsPageTemplate;
  kind: CmsPageKind;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
}> = [
  {
    value: 'LANDING_PAGE',
    kind: 'PAGE',
    labelEn: 'Contractor Landing Page',
    labelAr: 'صفحة هبوط للمقاولين',
    descEn: 'Hero Banner + 3 Feature Columns + Lead Form + Newsletter',
    descAr: 'بانر رئيسي + 3 أعمدة + نموذج تواصل + نشرة بريدية',
  },
  {
    value: 'ABOUT_COMPANY',
    kind: 'PAGE',
    labelEn: 'About / Portfolio Showcase',
    labelAr: 'صفحة تعريفية ومعرض مشاريع',
    descEn: 'Hero Banner + Editorial Copy + Columns + Interactive Slides',
    descAr: 'بانر + نص تحريري + أعمدة مميزات + شرائح صور',
  },
  {
    value: 'CAMPAIGN_VIDEO',
    kind: 'PAGE',
    labelEn: 'YouTube Video Campaign',
    labelAr: 'حملة فيديو يوتيوب',
    descEn: 'Hero Banner + YouTube Video + Icon Callout + Contact Form',
    descAr: 'بانر + فيديو يوتيوب + بطاقة أيقونة + نموذج طلب',
  },
  {
    value: 'BLOG_POST',
    kind: 'POST',
    labelEn: 'Editorial Blog Post',
    labelAr: 'مقال مدونة هندسي',
    descEn: 'Rich Text + Site Image + YouTube Video + Newsletter Signup',
    descAr: 'نص مقال + صورة + فيديو يوتيوب + نشرة بريدية',
  },
  {
    value: 'BLANK',
    kind: 'PAGE',
    labelEn: 'Blank Canvas',
    labelAr: 'صفحة فارغة',
    descEn: 'Start clean with one text block and add any modules',
    descAr: 'ابدأ بكتلة نص واحدة وأضف الكتل بحرية',
  },
];

const BLOCK_PALETTE: Array<{
  type: CmsBlockType;
  labelEn: string;
  labelAr: string;
  icon: React.ReactNode;
}> = [
  { type: 'HERO', labelEn: 'Hero Image', labelAr: 'صورة هيرو', icon: <LayoutTemplate className="h-3.5 w-3.5" /> },
  { type: 'COLUMNS', labelEn: 'Columns', labelAr: 'أعمدة', icon: <Columns3 className="h-3.5 w-3.5" /> },
  { type: 'ICON_FEATURE', labelEn: 'Icon Box', labelAr: 'صندوق أيقونة', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { type: 'TEXT', labelEn: 'Text', labelAr: 'نص', icon: <Type className="h-3.5 w-3.5" /> },
  { type: 'IMAGE', labelEn: 'Image', labelAr: 'صورة', icon: <ImageIcon className="h-3.5 w-3.5" /> },
  { type: 'SLIDES', labelEn: 'Slides', labelAr: 'شرائح عرض', icon: <Presentation className="h-3.5 w-3.5" /> },
  { type: 'FORM', labelEn: 'Form', labelAr: 'نموذج', icon: <FormInput className="h-3.5 w-3.5" /> },
  { type: 'NEWSLETTER', labelEn: 'Newsletter', labelAr: 'نشرة بريدية', icon: <Mail className="h-3.5 w-3.5" /> },
  { type: 'YOUTUBE', labelEn: 'YouTube', labelAr: 'يوتيوب', icon: <Youtube className="h-3.5 w-3.5" /> },
];

function createBlankPageDraft(template: CmsPageTemplate, kind?: CmsPageKind): CmsPageDoc {
  const resolvedKind = kind ?? (template === 'BLOG_POST' ? 'POST' : 'PAGE');
  const stamp = Date.now().toString(36);
  return {
    id: `${resolvedKind === 'POST' ? 'post' : 'page'}_${stamp}`,
    slug: `${resolvedKind === 'POST' ? 'article' : 'custom-page'}-${stamp}`,
    kind: resolvedKind,
    template,
    status: 'PUBLISHED',
    titleEn: resolvedKind === 'POST' ? 'New Construction Career Article' : 'New Custom Website Page',
    titleAr: resolvedKind === 'POST' ? 'مقال جديد في مدونة الإنشاءات' : 'صفحة ويب مخصصة جديدة',
    excerptEn: 'Built with the BuildHire WordPress-style page & block studio.',
    excerptAr: 'تم إنشاؤها باستخدام استوديو الصفحات والكتل.',
    category: resolvedKind === 'POST' ? 'Engineering' : 'Custom Page',
    featuredImageUrl: 'preset:egypt-infra',
    youtubeUrl: '',
    authorName: 'BuildHire Editorial',
    showInMenu: resolvedKind === 'PAGE',
    showSocialShare: true,
    showSidebar: resolvedKind === 'POST',
    blocks: createBlocksFromTemplate(template),
  };
}

export function CmsPageBuilder({
  lang,
  actorUid,
  actorName,
  initialEditingPage,
  initialCreateKind,
  onClearInitialTrigger,
  onOpenLiveSlug,
  onPushToast,
}: CmsPageBuilderProps) {
  const { pages, refreshSiteConfig } = useSiteConfig();
  const [editingPage, setEditingPage] = useState<CmsPageDoc | null>(null);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<'ALL' | CmsPageKind>('ALL');

  useEffect(() => {
    if (initialEditingPage) {
      setEditingPage(structuredClone(initialEditingPage));
      setShowTemplatePicker(false);
      onClearInitialTrigger?.();
    } else if (initialCreateKind) {
      setEditingPage(
        createBlankPageDraft(initialCreateKind === 'POST' ? 'BLOG_POST' : 'LANDING_PAGE', initialCreateKind)
      );
      setShowTemplatePicker(false);
      onClearInitialTrigger?.();
    }
  }, [initialEditingPage, initialCreateKind, onClearInitialTrigger]);

  const updateBlock = (blockId: string, updater: (prev: CmsPageBlock) => CmsPageBlock) => {
    setEditingPage((prev) =>
      prev
        ? {
            ...prev,
            blocks: prev.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
          }
        : prev
    );
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    setEditingPage((prev) => {
      if (!prev) return prev;
      const next = index + dir;
      if (next < 0 || next >= prev.blocks.length) return prev;
      const arr = [...prev.blocks];
      const [item] = arr.splice(index, 1);
      arr.splice(next, 0, item);
      return { ...prev, blocks: arr };
    });
  };

  const duplicateBlock = (index: number) => {
    setEditingPage((prev) => {
      if (!prev) return prev;
      const source = prev.blocks[index];
      if (!source) return prev;
      const copy: CmsPageBlock = {
        ...structuredClone(source),
        id: makeBlockId(source.type.toLowerCase()),
      };
      const arr = [...prev.blocks];
      arr.splice(index + 1, 0, copy);
      return { ...prev, blocks: arr };
    });
  };

  const removeBlock = (blockId: string) => {
    setEditingPage((prev) =>
      prev ? { ...prev, blocks: prev.blocks.filter((b) => b.id !== blockId) } : prev
    );
  };

  const addBlock = (type: CmsBlockType) => {
    setEditingPage((prev) =>
      prev ? { ...prev, blocks: [...prev.blocks, createDefaultBlock(type)] } : prev
    );
  };

  const handleUploadImage = async (
    file: File | undefined,
    onResult: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 900);
      onResult(dataUrl);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Image uploaded to block' : 'تم رفع الصورة إلى الكتلة',
        message: lang === 'en' ? 'Click Save Page to publish.' : 'اضغط حفظ الصفحة للنشر.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Image upload error' : 'خطأ في رفع الصورة',
        message: err instanceof Error ? err.message : 'Unsupported image.',
      });
    }
  };

  const handleSavePage = async () => {
    if (!editingPage) return;
    if (!editingPage.titleEn.trim()) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Page title required' : 'عنوان الصفحة مطلوب',
        message: lang === 'en' ? 'Provide an English page title.' : 'يرجى إدخال عنوان الصفحة.',
      });
      return;
    }

    setSaving(true);
    try {
      const saved = await saveCmsPage({
        page: editingPage,
        actorUid,
        actorName,
      });
      await refreshSiteConfig();
      setEditingPage(saved);
      onPushToast({
        tone: 'success',
        title:
          saved.kind === 'POST'
            ? lang === 'en'
              ? 'Blog post saved'
              : 'تم حفظ المقال'
            : lang === 'en'
              ? 'Custom page saved'
              : 'تم حفظ الصفحة',
        message: `${saved.titleEn} (/${saved.slug})`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Failed to save page' : 'فشل حفظ الصفحة',
        message: err instanceof Error ? err.message : 'Admin permission required.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async (pg: CmsPageDoc) => {
    setDeletingId(pg.id);
    try {
      await deleteCmsPage({
        pageId: pg.id,
        title: pg.titleEn,
        actorUid,
        actorName,
      });
      await refreshSiteConfig();
      if (editingPage?.id === pg.id) setEditingPage(null);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Page deleted' : 'تم حذف الصفحة',
        message: pg.titleEn,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Unable to delete.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const visibleList = pages.filter((p) => kindFilter === 'ALL' || p.kind === kindFilter);

  if (editingPage) {
    return (
      <div className="space-y-6">
        {/* Builder Sticky Toolbar */}
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setEditingPage(null)}>
                {lang === 'en' ? 'All Pages & Posts' : 'كل الصفحات والمقالات'}
              </Button>
              <StatusMarker tone={editingPage.status === 'PUBLISHED' ? 'verified' : 'urgent'}>
                {editingPage.status}
              </StatusMarker>
              <span className="font-mono text-xs text-muted-foreground">/{editingPage.slug}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={showLivePreview ? 'secondary' : 'outline'}
                onClick={() => setShowLivePreview((p) => !p)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showLivePreview
                    ? lang === 'en'
                      ? 'Back to Editor'
                      : 'العودة للمحرر'
                    : lang === 'en'
                      ? 'Live Preview'
                      : 'معاينة حية'}
                </span>
              </Button>
              {onOpenLiveSlug && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenLiveSlug(editingPage.slug, editingPage.kind)}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Open on Site' : 'فتح بالموقع'}</span>
                </Button>
              )}
              <Button type="button" size="sm" disabled={saving} onClick={() => void handleSavePage()}>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {saving
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جارٍ الحفظ...'
                    : lang === 'en'
                      ? 'Publish / Save Page'
                      : 'حفظ ونشر الصفحة'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>

        {showLivePreview ? (
          <Card>
            <CardContent className="p-6">
              <CmsPagePublicView
                lang={lang}
                page={editingPage}
                onNavigateTarget={() => {
                  onPushToast({
                    tone: 'info',
                    title: lang === 'en' ? 'Preview CTA clicked' : 'تم النقر في المعاينة',
                    message: editingPage.slug,
                  });
                }}
                onPushToast={onPushToast}
              />
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Page Document Settings */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {lang === 'en' ? 'Page / Post Details & Template' : 'إعدادات الصفحة والقالب'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Type' : 'النوع'}</Label>
                    <Select
                      inputSize="sm"
                      value={editingPage.kind}
                      onChange={(e) =>
                        setEditingPage((p) =>
                          p ? { ...p, kind: e.target.value as CmsPageKind } : p
                        )
                      }
                    >
                      <option value="PAGE">{lang === 'en' ? 'Custom Page' : 'صفحة موقع'}</option>
                      <option value="POST">{lang === 'en' ? 'Blog Post' : 'مقال مدونة'}</option>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Template' : 'القالب'}</Label>
                    <Select
                      inputSize="sm"
                      value={editingPage.template}
                      onChange={(e) =>
                        setEditingPage((p) =>
                          p ? { ...p, template: e.target.value as CmsPageTemplate } : p
                        )
                      }
                    >
                      {TEMPLATE_OPTIONS.map((tpl) => (
                        <option key={tpl.value} value={tpl.value}>
                          {lang === 'ar' ? tpl.labelAr : tpl.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Status' : 'حالة النشر'}</Label>
                    <Select
                      inputSize="sm"
                      value={editingPage.status}
                      onChange={(e) =>
                        setEditingPage((p) =>
                          p ? { ...p, status: e.target.value as CmsPageStatus } : p
                        )
                      }
                    >
                      <option value="PUBLISHED">PUBLISHED</option>
                      <option value="DRAFT">DRAFT</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'URL Slug' : 'الرابط النصي'}</Label>
                    <Input
                      inputSize="sm"
                      value={editingPage.slug}
                      onChange={(e) =>
                        setEditingPage((p) =>
                          p ? { ...p, slug: slugifyCmsSlug(e.target.value) } : p
                        )
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Title (English)' : 'العنوان (EN)'}</Label>
                    <Input
                      value={editingPage.titleEn}
                      onChange={(e) =>
                        setEditingPage((p) => (p ? { ...p, titleEn: e.target.value } : p))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Title (Arabic)' : 'العنوان (AR)'}</Label>
                    <Input
                      dir="rtl"
                      value={editingPage.titleAr}
                      onChange={(e) =>
                        setEditingPage((p) => (p ? { ...p, titleAr: e.target.value } : p))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Summary / Excerpt (EN)' : 'الملخص (EN)'}</Label>
                    <Input
                      value={editingPage.excerptEn}
                      onChange={(e) =>
                        setEditingPage((p) => (p ? { ...p, excerptEn: e.target.value } : p))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Summary / Excerpt (AR)' : 'الملخص (AR)'}</Label>
                    <Input
                      dir="rtl"
                      value={editingPage.excerptAr}
                      onChange={(e) =>
                        setEditingPage((p) => (p ? { ...p, excerptAr: e.target.value } : p))
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Category' : 'التصنيف'}</Label>
                    <Input
                      inputSize="sm"
                      value={editingPage.category}
                      onChange={(e) =>
                        setEditingPage((p) => (p ? { ...p, category: e.target.value } : p))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Author' : 'الكاتب'}</Label>
                    <Input
                      inputSize="sm"
                      value={editingPage.authorName}
                      onChange={(e) =>
                        setEditingPage((p) => (p ? { ...p, authorName: e.target.value } : p))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{lang === 'en' ? 'Featured Image Preset / URL' : 'الصورة البارزة'}</Label>
                    <Select
                      inputSize="sm"
                      value={editingPage.featuredImageUrl}
                      onChange={(e) =>
                        setEditingPage((p) =>
                          p ? { ...p, featuredImageUrl: e.target.value } : p
                        )
                      }
                    >
                      {CMS_GALLERY_PRESETS.map((img) => (
                        <option key={img.id} value={img.presetKey}>
                          {lang === 'ar' ? img.labelAr : img.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 border-t border-border pt-3">
                  <Checkbox
                    id="pg-show-menu"
                    checked={editingPage.showInMenu}
                    onChange={(v) => setEditingPage((p) => (p ? { ...p, showInMenu: v } : p))}
                    label={lang === 'en' ? 'Show Page in Main Navigation' : 'إظهار في القائمة الرئيسية'}
                  />
                  <Checkbox
                    id="pg-show-share"
                    checked={editingPage.showSocialShare}
                    onChange={(v) => setEditingPage((p) => (p ? { ...p, showSocialShare: v } : p))}
                    label={lang === 'en' ? 'Show Social Media Share Bar' : 'تفعيل المشاركة الاجتماعية'}
                  />
                  <Checkbox
                    id="pg-show-sidebar"
                    checked={editingPage.showSidebar}
                    onChange={(v) => setEditingPage((p) => (p ? { ...p, showSidebar: v } : p))}
                    label={lang === 'en' ? 'Show Blog Sidebar' : 'إظهار الشريط الجانبي'}
                  />
                </div>
              </CardContent>
            </Card>

            {/* WordPress-Style Add Block Palette */}
            <Card className="border-primary/30 bg-accent/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  {lang === 'en'
                    ? 'Add Content Block (Hero, Columns, Icons, Text, Images, Slides, Forms, Newsletter, YouTube)'
                    : 'إضافة كتلة محتوى جديدة للصفحة'}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {BLOCK_PALETTE.map((item) => (
                  <Button
                    key={item.type}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => addBlock(item.type)}
                  >
                    {item.icon}
                    <span>{lang === 'ar' ? item.labelAr : item.labelEn}</span>
                  </Button>
                ))}
              </CardContent>
            </Card>

            {/* Active Blocks Stack */}
            <div className="space-y-4">
              {editingPage.blocks.map((block, index) => (
                <Card key={block.id}>
                  <CardHeader className="border-b border-border bg-secondary/30 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
                          #{index + 1}
                        </span>
                        <StatusMarker tone="featured">{block.type}</StatusMarker>
                        <span className="text-xs font-medium text-muted-foreground">
                          {block.headingEn || block.captionEn || block.id}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={index === 0}
                          onClick={() => moveBlock(index, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={index === editingPage.blocks.length - 1}
                          onClick={() => moveBlock(index, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => duplicateBlock(index)}
                          title={lang === 'en' ? 'Duplicate block' : 'تكرار الكتلة'}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => removeBlock(block.id)}
                          className="text-red-600 hover:bg-red-50 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 p-4">
                    {/* Shared Headings for most blocks */}
                    {block.type !== 'IMAGE' && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-1">
                          <Label>{lang === 'en' ? 'Heading (EN)' : 'العنوان (EN)'}</Label>
                          <Input
                            inputSize="sm"
                            value={block.headingEn}
                            onChange={(e) =>
                              updateBlock(block.id, (b) => ({ ...b, headingEn: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>{lang === 'en' ? 'Heading (AR)' : 'العنوان (AR)'}</Label>
                          <Input
                            inputSize="sm"
                            dir="rtl"
                            value={block.headingAr}
                            onChange={(e) =>
                              updateBlock(block.id, (b) => ({ ...b, headingAr: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* HERO EDITOR */}
                    {block.type === 'HERO' && (
                      <div className="space-y-3">
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Subheading (EN)' : 'النص الفرعي (EN)'}</Label>
                            <Textarea
                              value={block.subheadingEn}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  subheadingEn: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Subheading (AR)' : 'النص الفرعي (AR)'}</Label>
                            <Textarea
                              dir="rtl"
                              value={block.subheadingAr}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  subheadingAr: e.target.value,
                                }))
                              }
                            />
                          </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'CTA Label (EN)' : 'نص الزر (EN)'}</Label>
                            <Input
                              inputSize="sm"
                              value={block.ctaLabelEn}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({ ...b, ctaLabelEn: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'CTA Label (AR)' : 'نص الزر (AR)'}</Label>
                            <Input
                              inputSize="sm"
                              dir="rtl"
                              value={block.ctaLabelAr}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({ ...b, ctaLabelAr: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Button Action' : 'وجهة الزر'}</Label>
                            <Select
                              inputSize="sm"
                              value={block.ctaTarget}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({ ...b, ctaTarget: e.target.value }))
                              }
                            >
                              <option value="phase5">Jobs & Sharing</option>
                              <option value="phase4">Auth & Onboarding</option>
                              <option value="phase6">Resumes & Ats</option>
                              <option value="resume-bank">Resume Bank</option>
                              <option value="phase8">Assessments</option>
                              <option value="blog">Blog</option>
                            </Select>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* IMAGE PICKER FOR HERO & IMAGE */}
                    {(block.type === 'HERO' || block.type === 'IMAGE') && (
                      <div className="grid gap-3 rounded-lg border border-border bg-secondary/20 p-3 sm:grid-cols-12">
                        <div className="space-y-1 sm:col-span-5">
                          <Label>{lang === 'en' ? 'Choose Gallery Image' : 'اختر من المعرض'}</Label>
                          <Select
                            inputSize="sm"
                            value={
                              CMS_GALLERY_PRESETS.some((p) => p.presetKey === block.imageUrl)
                                ? block.imageUrl
                                : ''
                            }
                            onChange={(e) =>
                              updateBlock(block.id, (b) => ({ ...b, imageUrl: e.target.value }))
                            }
                          >
                            <option value="">{lang === 'en' ? 'Custom URL / Upload' : 'رابط مخصص'}</option>
                            {CMS_GALLERY_PRESETS.map((preset) => (
                              <option key={preset.id} value={preset.presetKey}>
                                {lang === 'ar' ? preset.labelAr : preset.labelEn}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div className="space-y-1 sm:col-span-4">
                          <Label>{lang === 'en' ? 'Or Image URL' : 'أو رابط الصورة'}</Label>
                          <Input
                            inputSize="sm"
                            value={block.imageUrl}
                            onChange={(e) =>
                              updateBlock(block.id, (b) => ({ ...b, imageUrl: e.target.value }))
                            }
                          />
                        </div>
                        <div className="flex items-end gap-2 sm:col-span-3">
                          <label className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium hover:bg-secondary">
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{lang === 'en' ? 'Upload' : 'رفع صورة'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              onChange={(e) =>
                                void handleUploadImage(e.target.files?.[0], (url) =>
                                  updateBlock(block.id, (b) => ({ ...b, imageUrl: url }))
                                )
                              }
                            />
                          </label>
                          {resolveCmsMediaUrl(block.imageUrl) && (
                            <img
                              src={resolveCmsMediaUrl(block.imageUrl)}
                              alt=""
                              className="h-8 w-12 shrink-0 rounded border border-border object-cover"
                            />
                          )}
                        </div>
                        {block.type === 'IMAGE' && (
                          <div className="grid gap-3 sm:col-span-12 sm:grid-cols-2">
                            <div className="space-y-1">
                              <Label>{lang === 'en' ? 'Caption (EN)' : 'وصف الصورة (EN)'}</Label>
                              <Input
                                inputSize="sm"
                                value={block.captionEn}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    captionEn: e.target.value,
                                  }))
                                }
                              />
                            </div>
                            <div className="space-y-1">
                              <Label>{lang === 'en' ? 'Caption (AR)' : 'وصف الصورة (AR)'}</Label>
                              <Input
                                inputSize="sm"
                                dir="rtl"
                                value={block.captionAr}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    captionAr: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* COLUMNS EDITOR */}
                    {block.type === 'COLUMNS' && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <Label>{lang === 'en' ? 'Columns Layout:' : 'عدد الأعمدة:'}</Label>
                          <Button
                            type="button"
                            size="sm"
                            variant={block.columnsCount === 2 ? 'default' : 'outline'}
                            onClick={() =>
                              updateBlock(block.id, (b) => ({ ...b, columnsCount: 2 }))
                            }
                          >
                            2 Columns
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={block.columnsCount === 3 ? 'default' : 'outline'}
                            onClick={() =>
                              updateBlock(block.id, (b) => ({ ...b, columnsCount: 3 }))
                            }
                          >
                            3 Columns
                          </Button>
                        </div>
                        <div className="grid gap-3 md:grid-cols-3">
                          {block.columns.slice(0, block.columnsCount).map((col, cIdx) => (
                            <div
                              key={col.id}
                              className="space-y-2 rounded-lg border border-border bg-secondary/20 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">Col #{cIdx + 1}</span>
                                <Select
                                  inputSize="sm"
                                  value={col.iconName}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) => ({
                                      ...b,
                                      columns: b.columns.map((c) =>
                                        c.id === col.id
                                          ? { ...c, iconName: e.target.value as CmsIconName }
                                          : c
                                      ),
                                    }))
                                  }
                                >
                                  {CMS_ICON_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                              <Input
                                inputSize="sm"
                                placeholder="Title EN"
                                value={col.titleEn}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    columns: b.columns.map((c) =>
                                      c.id === col.id ? { ...c, titleEn: e.target.value } : c
                                    ),
                                  }))
                                }
                              />
                              <Input
                                inputSize="sm"
                                dir="rtl"
                                placeholder="العنوان بالعربية"
                                value={col.titleAr}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    columns: b.columns.map((c) =>
                                      c.id === col.id ? { ...c, titleAr: e.target.value } : c
                                    ),
                                  }))
                                }
                              />
                              <Textarea
                                placeholder="Description EN"
                                value={col.textEn}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    columns: b.columns.map((c) =>
                                      c.id === col.id ? { ...c, textEn: e.target.value } : c
                                    ),
                                  }))
                                }
                              />
                              <Textarea
                                dir="rtl"
                                placeholder="الوصف بالعربية"
                                value={col.textAr}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    columns: b.columns.map((c) =>
                                      c.id === col.id ? { ...c, textAr: e.target.value } : c
                                    ),
                                  }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* ICON FEATURE & TEXT */}
                    {(block.type === 'ICON_FEATURE' || block.type === 'TEXT') && (
                      <div className="space-y-3">
                        {block.type === 'ICON_FEATURE' && (
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
                              <CmsIconRenderer name={block.iconName} className="h-4 w-4" />
                            </div>
                            <Select
                              inputSize="sm"
                              className="w-56"
                              value={block.iconName}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  iconName: e.target.value as CmsIconName,
                                }))
                              }
                            >
                              {CMS_ICON_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </Select>
                          </div>
                        )}
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Body Copy (EN)' : 'النص (EN)'}</Label>
                            <Textarea
                              value={block.bodyEn}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({ ...b, bodyEn: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Body Copy (AR)' : 'النص (AR)'}</Label>
                            <Textarea
                              dir="rtl"
                              value={block.bodyAr}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({ ...b, bodyAr: e.target.value }))
                              }
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* SLIDES EDITOR */}
                    {block.type === 'SLIDES' && (
                      <div className="space-y-3">
                        {block.slides.map((slide, sIdx) => (
                          <div
                            key={slide.id}
                            className="grid gap-3 rounded-lg border border-border bg-secondary/20 p-3 md:grid-cols-12"
                          >
                            <div className="space-y-1 md:col-span-3">
                              <Label>Slide #{sIdx + 1} Image</Label>
                              <Select
                                inputSize="sm"
                                value={
                                  CMS_GALLERY_PRESETS.some((p) => p.presetKey === slide.imageUrl)
                                    ? slide.imageUrl
                                    : ''
                                }
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    slides: b.slides.map((s) =>
                                      s.id === slide.id ? { ...s, imageUrl: e.target.value } : s
                                    ),
                                  }))
                                }
                              >
                                <option value="">Custom</option>
                                {CMS_GALLERY_PRESETS.map((p) => (
                                  <option key={p.id} value={p.presetKey}>
                                    {p.labelEn}
                                  </option>
                                ))}
                              </Select>
                            </div>
                            <div className="space-y-1 md:col-span-4">
                              <Label>Title (EN / AR)</Label>
                              <Input
                                inputSize="sm"
                                value={slide.titleEn}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    slides: b.slides.map((s) =>
                                      s.id === slide.id ? { ...s, titleEn: e.target.value } : s
                                    ),
                                  }))
                                }
                              />
                              <Input
                                inputSize="sm"
                                dir="rtl"
                                value={slide.titleAr}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    slides: b.slides.map((s) =>
                                      s.id === slide.id ? { ...s, titleAr: e.target.value } : s
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <div className="space-y-1 md:col-span-4">
                              <Label>Subtitle & CTA</Label>
                              <Input
                                inputSize="sm"
                                value={slide.subtitleEn}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    slides: b.slides.map((s) =>
                                      s.id === slide.id ? { ...s, subtitleEn: e.target.value } : s
                                    ),
                                  }))
                                }
                              />
                              <Input
                                inputSize="sm"
                                placeholder="CTA button text"
                                value={slide.ctaLabelEn}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    slides: b.slides.map((s) =>
                                      s.id === slide.id ? { ...s, ctaLabelEn: e.target.value } : s
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <div className="flex items-center justify-end md:col-span-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={block.slides.length <= 1}
                                onClick={() =>
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    slides: b.slides.filter((s) => s.id !== slide.id),
                                  }))
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                              </Button>
                            </div>
                          </div>
                        ))}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            updateBlock(block.id, (b) => ({
                              ...b,
                              slides: [
                                ...b.slides,
                                {
                                  id: makeBlockId('sld'),
                                  imageUrl: 'preset:site-sunset',
                                  titleEn: 'New Featured Slide',
                                  titleAr: 'شريحة عرض جديدة',
                                  subtitleEn: 'Highlight an infrastructure milestone or hiring drive.',
                                  subtitleAr: 'اعرض إنجازاً هندسياً أو حملة توظيف.',
                                  ctaLabelEn: 'Learn More',
                                  ctaLabelAr: 'اعرف المزيد',
                                },
                              ],
                            }))
                          }
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Add Slide' : 'إضافة شريحة'}</span>
                        </Button>
                      </div>
                    )}

                    {/* FORM / NEWSLETTER EDITOR */}
                    {(block.type === 'FORM' || block.type === 'NEWSLETTER') && (
                      <div className="space-y-3">
                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Subheading (EN)' : 'الوصف (EN)'}</Label>
                            <Input
                              inputSize="sm"
                              value={block.subheadingEn}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  subheadingEn: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Subheading (AR)' : 'الوصف (AR)'}</Label>
                            <Input
                              inputSize="sm"
                              dir="rtl"
                              value={block.subheadingAr}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  subheadingAr: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{lang === 'en' ? 'Submit Button Label' : 'نص زر الإرسال'}</Label>
                            <Input
                              inputSize="sm"
                              value={block.ctaLabelEn}
                              onChange={(e) =>
                                updateBlock(block.id, (b) => ({ ...b, ctaLabelEn: e.target.value }))
                              }
                            />
                          </div>
                        </div>
                        {block.type === 'FORM' && (
                          <div className="flex flex-wrap gap-6">
                            <Checkbox
                              id={`inc-phone-${block.id}`}
                              checked={block.includePhone}
                              onChange={(v) =>
                                updateBlock(block.id, (b) => ({ ...b, includePhone: v }))
                              }
                              label={lang === 'en' ? 'Include Phone field' : 'تضمين حقل الهاتف'}
                            />
                            <Checkbox
                              id={`inc-comp-${block.id}`}
                              checked={block.includeCompany}
                              onChange={(v) =>
                                updateBlock(block.id, (b) => ({ ...b, includeCompany: v }))
                              }
                              label={lang === 'en' ? 'Include Company field' : 'تضمين اسم الشركة'}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* YOUTUBE EDITOR */}
                    {block.type === 'YOUTUBE' && (
                      <div className="grid gap-3 md:grid-cols-3">
                        <div className="space-y-1">
                          <Label>{lang === 'en' ? 'YouTube URL or Video ID' : 'رابط أو معرف يوتيوب'}</Label>
                          <Input
                            inputSize="sm"
                            value={block.youtubeUrl}
                            onChange={(e) =>
                              updateBlock(block.id, (b) => ({ ...b, youtubeUrl: e.target.value }))
                            }
                            placeholder="https://www.youtube.com/watch?v=..."
                          />
                          <p className="text-[11px] text-muted-foreground">
                            {getYouTubeEmbedUrl(block.youtubeUrl)
                              ? lang === 'en'
                                ? 'Valid YouTube embed detected'
                                : 'رابط يوتيوب صالح'
                              : lang === 'en'
                                ? 'Enter a valid youtube.com or youtu.be link'
                                : 'أدخل رابط يوتيوب صحيح'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <Label>{lang === 'en' ? 'Caption (EN)' : 'وصف الفيديو (EN)'}</Label>
                          <Input
                            inputSize="sm"
                            value={block.captionEn}
                            onChange={(e) =>
                              updateBlock(block.id, (b) => ({ ...b, captionEn: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>{lang === 'en' ? 'Caption (AR)' : 'وصف الفيديو (AR)'}</Label>
                          <Input
                            inputSize="sm"
                            dir="rtl"
                            value={block.captionAr}
                            onChange={(e) =>
                              updateBlock(block.id, (b) => ({ ...b, captionAr: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Template Chooser */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                {lang === 'en'
                  ? 'Pages & Posts Visual Builder (WordPress Studio)'
                  : 'استوديو إنشاء وتعديل الصفحات والمقالات'}
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Edit existing website pages (including the Home Showcase) or create custom pages and blog articles from predefined templates.'
                  : 'عدّل صفحات الموقع الحالية أو أنشئ صفحات ومقالات جديدة من قوالب جاهزة مع كتل مرئية متكاملة.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                inputSize="sm"
                className="w-36"
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'ALL' | CmsPageKind)}
              >
                <option value="ALL">{lang === 'en' ? 'All Items' : 'الكل'}</option>
                <option value="PAGE">{lang === 'en' ? 'Pages Only' : 'الصفحات فقط'}</option>
                <option value="POST">{lang === 'en' ? 'Blog Posts Only' : 'المقالات فقط'}</option>
              </Select>
              <Button
                type="button"
                size="sm"
                onClick={() => setShowTemplatePicker((p) => !p)}
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en' ? 'New Page from Template' : 'صفحة جديدة من قالب'}
                </span>
              </Button>
            </div>
          </div>
        </CardHeader>

        {showTemplatePicker && (
          <CardContent className="border-t border-border bg-secondary/20 pt-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-primary">
              {lang === 'en' ? 'Choose a Predefined Starter Template' : 'اختر قالباً جاهزاً للبدء'}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {TEMPLATE_OPTIONS.map((tpl) => (
                <button
                  key={tpl.value}
                  type="button"
                  onClick={() => {
                    setEditingPage(createBlankPageDraft(tpl.value, tpl.kind));
                    setShowTemplatePicker(false);
                  }}
                  className="flex flex-col justify-between rounded-xl border border-border bg-card p-3.5 text-start transition-colors hover:border-primary"
                >
                  <div className="space-y-1.5">
                    <StatusMarker tone={tpl.kind === 'POST' ? 'featured' : 'verified'}>
                      {tpl.kind}
                    </StatusMarker>
                    <p className="font-display text-sm font-semibold text-foreground">
                      {lang === 'ar' ? tpl.labelAr : tpl.labelEn}
                    </p>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {lang === 'ar' ? tpl.descAr : tpl.descEn}
                    </p>
                  </div>
                  <span className="mt-3 text-xs font-medium text-primary">
                    {lang === 'en' ? 'Use Template →' : 'استخدام القالب ←'}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Current Pages & Posts List */}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleList.map((pg) => (
          <Card key={pg.id} className="flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusMarker tone={pg.kind === 'POST' ? 'featured' : 'neutral'}>
                    {pg.kind}
                  </StatusMarker>
                  <StatusMarker tone={pg.status === 'PUBLISHED' ? 'verified' : 'urgent'}>
                    {pg.status}
                  </StatusMarker>
                  {pg.source === 'firestore' && <StatusMarker tone="verified">Live</StatusMarker>}
                </div>
                <span className="font-mono">/{pg.slug}</span>
              </div>
              <CardTitle className="text-base">
                {lang === 'ar' ? pg.titleAr || pg.titleEn : pg.titleEn}
              </CardTitle>
              <CardDescription className="line-clamp-2">
                {lang === 'ar' ? pg.excerptAr || pg.excerptEn : pg.excerptEn}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">
                {pg.blocks.length} {lang === 'en' ? 'blocks' : 'كتل'} · {pg.category}
              </span>
              <div className="flex items-center gap-2">
                {onOpenLiveSlug && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onOpenLiveSlug(pg.slug, pg.kind)}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'View' : 'عرض'}</span>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingPage(structuredClone(pg))}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'Edit Blocks' : 'تعديل الكتل'}</span>
                </Button>
                {pg.source === 'firestore' && pg.slug !== 'home' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={deletingId === pg.id}
                    onClick={() => void handleDeletePage(pg)}
                    className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
