import React, { useState } from 'react';
import {
  Edit3,
  FileText,
  Inbox,
  LayoutTemplate,
  ListChecks,
  ListTree,
  Newspaper,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { CmsSectionType, CmsStatus } from '../../db/seedAdminData';
import { deleteCmsBlock, saveCmsBlock, type CmsBlockDoc } from '../../lib/adminFirestore';
import type { CmsPageDoc, CmsPageKind } from '../../lib/cmsWebsite';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, ToastItem } from '../ui/feedback-data';
import { Input, Label, Select, Textarea } from '../ui/form-controls';
import { AdminDropdownsEditor } from './AdminDropdownsEditor';
import { CmsBlogStudio } from './CmsBlogStudio';
import { CmsPageBuilder } from './CmsPageBuilder';
import { CmsSubmissionsInbox } from './CmsSubmissionsInbox';
import { SiteAppearanceCustomizer } from './SiteAppearanceCustomizer';
import { SiteMenuEditor } from './SiteMenuEditor';

interface AdminCmsManagerProps {
  lang: Lang;
  blocks: CmsBlockDoc[];
  actorUid: string;
  actorName: string;
  onReload: () => Promise<void>;
  onOpenLiveSlug?: (slug: string, kind: CmsPageKind) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

type CmsStudioTab =
  | 'builder'
  | 'blog'
  | 'appearance'
  | 'menus'
  | 'dropdowns'
  | 'inbox'
  | 'notices';

interface CmsFormState {
  id?: string;
  slug: string;
  section: CmsSectionType;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  ctaLabelEn: string;
  ctaLabelAr: string;
  status: CmsStatus;
  displayOrder: number;
}

const EMPTY_FORM: CmsFormState = {
  slug: '',
  section: 'SITE_NOTICE',
  titleEn: '',
  titleAr: '',
  bodyEn: '',
  bodyAr: '',
  ctaLabelEn: 'Learn More',
  ctaLabelAr: 'اعرف المزيد',
  status: 'PUBLISHED',
  displayOrder: 5,
};

const SECTION_LABELS: Record<CmsSectionType, { en: string; ar: string }> = {
  HERO_BANNER: { en: 'Hero Banner', ar: 'بانر رئيسي' },
  SITE_NOTICE: { en: 'Site Announcement', ar: 'إعلان للموقع' },
  SAFETY_ADVISORY: { en: 'HSE Safety Advisory', ar: 'تنويه سلامة HSE' },
  PRICING_PLAN: { en: 'Contractor Pricing Plan', ar: 'باقة اشتراك مقاولين' },
  BLOG_ARTICLE: { en: 'Blogger Career Article', ar: 'مقال مدونة الإنشاءات' },
};

export function AdminCmsManager({
  lang,
  blocks,
  actorUid,
  actorName,
  onReload,
  onOpenLiveSlug,
  onPushToast,
}: AdminCmsManagerProps) {
  const [studioTab, setStudioTab] = useState<CmsStudioTab>('builder');
  const [pendingEditPage, setPendingEditPage] = useState<CmsPageDoc | null>(null);
  const [pendingCreateKind, setPendingCreateKind] = useState<CmsPageKind | null>(null);

  const [form, setForm] = useState<CmsFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titleEn.trim() || !form.bodyEn.trim()) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Missing CMS fields' : 'حقول ناقصة',
        message:
          lang === 'en'
            ? 'Provide an English title and body copy for this CMS block.'
            : 'يرجى إدخال العنوان والنص الإنجليزي لهذا المحتوى.',
      });
      return;
    }

    setSaving(true);
    try {
      await saveCmsBlock({
        ...form,
        actorUid,
        actorName,
      });
      await onReload();
      onPushToast({
        tone: 'success',
        title: form.id
          ? lang === 'en'
            ? 'CMS block updated'
            : 'تم تحديث المحتوى'
          : lang === 'en'
            ? 'CMS block published'
            : 'تم نشر المحتوى',
        message: form.titleEn,
      });
      setForm(EMPTY_FORM);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'CMS save failed' : 'فشل حفظ المحتوى',
        message: err instanceof Error ? err.message : 'Admin permission required.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (block: CmsBlockDoc) => {
    setDeletingId(block.id);
    try {
      await deleteCmsBlock({
        blockId: block.id,
        title: block.titleEn,
        actorUid,
        actorName,
      });
      await onReload();
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'CMS block deleted' : 'تم حذف المحتوى',
        message: block.titleEn,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Unable to delete block.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const tabs: Array<{ id: CmsStudioTab; en: string; ar: string; icon: React.ReactNode }> = [
    {
      id: 'builder',
      en: 'Pages & Templates',
      ar: 'الصفحات والقوالب',
      icon: <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'blog',
      en: 'Blog & Sidebar',
      ar: 'المدونة والشريط الجانبي',
      icon: <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'appearance',
      en: 'Logo, Brand & Colors',
      ar: 'الشعار والاسم والألوان',
      icon: <Palette className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'menus',
      en: 'Menus Editor',
      ar: 'محرر القوائم',
      icon: <ListTree className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'dropdowns',
      en: 'Job Titles & Lists',
      ar: 'المسميات والقوائم',
      icon: <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'inbox',
      en: 'Forms & Newsletter',
      ar: 'النماذج والنشرة',
      icon: <Inbox className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'notices',
      en: `Site Notices (${blocks.length})`,
      ar: `الإعلانات (${blocks.length})`,
      icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <div id="admin-cms" className="space-y-6">
      {/* WordPress-Style Studio Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div>
          <h3 className="font-display text-base font-bold text-foreground">
            {lang === 'en'
              ? 'Website Builder, Blog Studio & Theme Customizer'
              : 'استوديو بناء الصفحات والمدونة وتخصيص المظهر'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Design custom pages with visual blocks, customize logo & colors, configure menus, and manage blog sidebar widgets.'
              : 'صمم صفحات مخصصة بالكتل المرئية، وعدّل الشعار والألوان والقوائم، وأدر الشريط الجانبي للمدونة.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={lang === 'en' ? 'CMS studio tabs' : 'أقسام إدارة المحتوى'}
          className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={studioTab === tab.id}
              onClick={() => setStudioTab(tab.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                studioTab === tab.id
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.icon}
              <span>{lang === 'ar' ? tab.ar : tab.en}</span>
            </button>
          ))}
        </div>
      </div>

      {studioTab === 'builder' && (
        <CmsPageBuilder
          lang={lang}
          actorUid={actorUid}
          actorName={actorName}
          initialEditingPage={pendingEditPage}
          initialCreateKind={pendingCreateKind}
          onClearInitialTrigger={() => {
            setPendingEditPage(null);
            setPendingCreateKind(null);
          }}
          onOpenLiveSlug={onOpenLiveSlug}
          onPushToast={onPushToast}
        />
      )}

      {studioTab === 'blog' && (
        <CmsBlogStudio
          lang={lang}
          actorUid={actorUid}
          actorName={actorName}
          onEditPost={(post) => {
            setPendingEditPage(post);
            setStudioTab('builder');
          }}
          onCreatePost={() => {
            setPendingCreateKind('POST');
            setStudioTab('builder');
          }}
          onOpenBlogLive={onOpenLiveSlug ? () => onOpenLiveSlug('blog', 'POST') : undefined}
          onPushToast={onPushToast}
        />
      )}

      {studioTab === 'appearance' && (
        <SiteAppearanceCustomizer
          lang={lang}
          actorUid={actorUid}
          actorName={actorName}
          onPushToast={onPushToast}
        />
      )}

      {studioTab === 'menus' && (
        <SiteMenuEditor
          lang={lang}
          actorUid={actorUid}
          actorName={actorName}
          onPushToast={onPushToast}
        />
      )}

      {studioTab === 'dropdowns' && (
        <AdminDropdownsEditor
          lang={lang}
          actorUid={actorUid}
          actorName={actorName}
          initialActiveKey="interviewJobTitles"
          onPushToast={onPushToast}
        />
      )}

      {studioTab === 'inbox' && (
        <CmsSubmissionsInbox lang={lang} onPushToast={onPushToast} />
      )}

      {studioTab === 'notices' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {form.id
                      ? lang === 'en'
                        ? `Edit CMS Block (${form.id})`
                        : `تعديل محتوى (${form.id})`
                      : lang === 'en'
                        ? 'Create Bilingual CMS Notice Block'
                        : 'إنشاء كتلة إعلان ثنائية اللغة'}
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Manage bilingual banners, HSE advisories, announcements, and contractor tier cards persisted in Firestore.'
                      : 'إدارة البانرات وتنويهات السلامة والإعلانات وباقات المقاولين ثنائية اللغة في Firestore.'}
                  </CardDescription>
                </div>
                {form.id && (
                  <Button size="sm" variant="ghost" onClick={() => setForm(EMPTY_FORM)}>
                    {lang === 'en' ? 'Cancel Edit' : 'إلغاء التعديل'}
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="cms-section">{lang === 'en' ? 'Section' : 'القسم'}</Label>
                    <Select
                      id="cms-section"
                      value={form.section}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, section: e.target.value as CmsSectionType }))
                      }
                    >
                      {(Object.keys(SECTION_LABELS) as CmsSectionType[]).map((s) => (
                        <option key={s} value={s}>
                          {SECTION_LABELS[s][lang]}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cms-status">{lang === 'en' ? 'Publish Status' : 'الحالة'}</Label>
                    <Select
                      id="cms-status"
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as CmsStatus }))}
                    >
                      <option value="PUBLISHED">{lang === 'en' ? 'PUBLISHED' : 'منشور'}</option>
                      <option value="DRAFT">{lang === 'en' ? 'DRAFT' : 'مسودة'}</option>
                      <option value="ARCHIVED">{lang === 'en' ? 'ARCHIVED' : 'مؤرشف'}</option>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cms-slug">{lang === 'en' ? 'Slug' : 'المعرف النصي'}</Label>
                    <Input
                      id="cms-slug"
                      value={form.slug}
                      onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                      placeholder="gcc-q4-advisory"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cms-order">{lang === 'en' ? 'Display Order' : 'الترتيب'}</Label>
                    <Input
                      id="cms-order"
                      type="number"
                      min={0}
                      max={100}
                      value={form.displayOrder}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, displayOrder: Number(e.target.value) || 0 }))
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cms-title-en">{lang === 'en' ? 'Title (English)' : 'العنوان (EN)'}</Label>
                    <Input
                      id="cms-title-en"
                      value={form.titleEn}
                      onChange={(e) => setForm((p) => ({ ...p, titleEn: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cms-title-ar">{lang === 'en' ? 'Title (Arabic)' : 'العنوان (AR)'}</Label>
                    <Input
                      id="cms-title-ar"
                      dir="rtl"
                      value={form.titleAr}
                      onChange={(e) => setForm((p) => ({ ...p, titleAr: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cms-body-en">{lang === 'en' ? 'Body (English)' : 'المحتوى (EN)'}</Label>
                    <Textarea
                      id="cms-body-en"
                      value={form.bodyEn}
                      onChange={(e) => setForm((p) => ({ ...p, bodyEn: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cms-body-ar">{lang === 'en' ? 'Body (Arabic)' : 'المحتوى (AR)'}</Label>
                    <Textarea
                      id="cms-body-ar"
                      dir="rtl"
                      value={form.bodyAr}
                      onChange={(e) => setForm((p) => ({ ...p, bodyAr: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cms-cta-en">{lang === 'en' ? 'CTA Label (EN)' : 'نص الزر (EN)'}</Label>
                    <Input
                      id="cms-cta-en"
                      value={form.ctaLabelEn}
                      onChange={(e) => setForm((p) => ({ ...p, ctaLabelEn: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cms-cta-ar">{lang === 'en' ? 'CTA Label (AR)' : 'نص الزر (AR)'}</Label>
                    <Input
                      id="cms-cta-ar"
                      dir="rtl"
                      value={form.ctaLabelAr}
                      onChange={(e) => setForm((p) => ({ ...p, ctaLabelAr: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {saving
                        ? lang === 'en'
                          ? 'Saving...'
                          : 'جارٍ الحفظ...'
                        : form.id
                          ? lang === 'en'
                            ? 'Update CMS Block'
                            : 'تحديث المحتوى'
                          : lang === 'en'
                            ? 'Save CMS Block'
                            : 'حفظ المحتوى'}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {blocks.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title={lang === 'en' ? 'No CMS blocks yet' : 'لا توجد كتل محتوى بعد'}
                description={
                  lang === 'en'
                    ? 'Create a CMS block above or seed default operations data.'
                    : 'أنشئ كتلة محتوى أعلاه أو قم بتعبئة البيانات الافتراضية.'
                }
              />
            ) : (
              blocks.map((block) => (
                <Card key={block.id}>
                  <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono font-medium text-foreground">#{block.displayOrder}</span>
                        <span>·</span>
                        <span>{SECTION_LABELS[block.section][lang]}</span>
                        <span>·</span>
                        <span className="font-mono">{block.slug}</span>
                        <StatusMarker
                          tone={
                            block.status === 'PUBLISHED'
                              ? 'verified'
                              : block.status === 'DRAFT'
                                ? 'urgent'
                                : 'neutral'
                          }
                        >
                          {block.status}
                        </StatusMarker>
                        <StatusMarker tone={block.source === 'firestore' ? 'featured' : 'neutral'}>
                          {block.source === 'firestore' ? 'Firestore' : 'Catalog'}
                        </StatusMarker>
                      </div>
                      <h4 className="font-display text-base font-semibold text-foreground">
                        {lang === 'ar' ? block.titleAr : block.titleEn}
                      </h4>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {lang === 'ar' ? block.bodyAr : block.bodyEn}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setForm({
                            id: block.id,
                            slug: block.slug,
                            section: block.section,
                            titleEn: block.titleEn,
                            titleAr: block.titleAr,
                            bodyEn: block.bodyEn,
                            bodyAr: block.bodyAr,
                            ctaLabelEn: block.ctaLabelEn,
                            ctaLabelAr: block.ctaLabelAr,
                            status: block.status,
                            displayOrder: block.displayOrder,
                          });
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Edit' : 'تعديل'}</span>
                      </Button>
                      {block.source === 'firestore' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={deletingId === block.id}
                          onClick={() => void handleDelete(block)}
                          className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
