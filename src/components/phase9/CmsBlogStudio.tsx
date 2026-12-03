import React, { useEffect, useState } from 'react';
import { Eye, Newspaper, Plus, Save, Sidebar, Youtube } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getYouTubeEmbedUrl, type BlogSettingsConfig, type CmsPageDoc } from '../../lib/cmsWebsite';
import { saveBlogSettings } from '../../lib/cmsWebsiteFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Textarea } from '../ui/form-controls';

interface CmsBlogStudioProps {
  lang: Lang;
  actorUid: string;
  actorName: string;
  onEditPost: (post: CmsPageDoc) => void;
  onCreatePost: () => void;
  onOpenBlogLive?: () => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function CmsBlogStudio({
  lang,
  actorUid,
  actorName,
  onEditPost,
  onCreatePost,
  onOpenBlogLive,
  onPushToast,
}: CmsBlogStudioProps) {
  const { blogSettings, pages, setBlogSettingsLocal } = useSiteConfig();
  const [draft, setDraft] = useState<BlogSettingsConfig>(blogSettings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(blogSettings);
  }, [blogSettings]);

  const blogPosts = pages.filter((p) => p.kind === 'POST');
  const youtubeValid = !draft.sidebarYoutubeUrl.trim() || Boolean(getYouTubeEmbedUrl(draft.sidebarYoutubeUrl));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await saveBlogSettings({
        settings: draft,
        actorUid,
        actorName,
      });
      setBlogSettingsLocal(saved);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Blog & sidebar settings saved' : 'تم حفظ إعدادات المدونة والشريط الجانبي',
        message: `${saved.showSidebar ? `Sidebar: ${saved.sidebarPosition}` : 'Sidebar hidden'} · ${saved.postsPerPage} posts/page`,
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

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-primary">
                  <Newspaper className="h-4 w-4" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    {lang === 'en' ? 'Blog Configuration' : 'إعدادات المدونة'}
                  </span>
                </div>
                <CardTitle className="mt-1 text-base">
                  {lang === 'en'
                    ? 'Blog Header, Sidebar Layout & Social Sharing'
                    : 'ترويسة المدونة والشريط الجانبي والمشاركة الاجتماعية'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Enable a left or right sidebar on the Blog section with search, categories, newsletter subscribe, and a YouTube briefing video.'
                    : 'فعّل الشريط الجانبي يميناً أو يساراً مع البحث والتصنيفات والنشرة البريدية وفيديو يوتيوب.'}
                </CardDescription>
              </div>
              {onOpenBlogLive && (
                <Button type="button" size="sm" variant="outline" onClick={onOpenBlogLive}>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'en' ? 'View Live Blog' : 'معاينة المدونة'}</span>
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="blog-title-en">{lang === 'en' ? 'Blog Title (EN)' : 'عنوان المدونة (EN)'}</Label>
                <Input
                  id="blog-title-en"
                  value={draft.blogTitleEn}
                  onChange={(e) => setDraft((p) => ({ ...p, blogTitleEn: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="blog-title-ar">{lang === 'en' ? 'Blog Title (AR)' : 'عنوان المدونة (AR)'}</Label>
                <Input
                  id="blog-title-ar"
                  dir="rtl"
                  value={draft.blogTitleAr}
                  onChange={(e) => setDraft((p) => ({ ...p, blogTitleAr: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="blog-sub-en">{lang === 'en' ? 'Blog Subtitle (EN)' : 'الوصف (EN)'}</Label>
                <Textarea
                  id="blog-sub-en"
                  value={draft.blogSubtitleEn}
                  onChange={(e) => setDraft((p) => ({ ...p, blogSubtitleEn: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="blog-sub-ar">{lang === 'en' ? 'Blog Subtitle (AR)' : 'الوصف (AR)'}</Label>
                <Textarea
                  id="blog-sub-ar"
                  dir="rtl"
                  value={draft.blogSubtitleAr}
                  onChange={(e) => setDraft((p) => ({ ...p, blogSubtitleAr: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-4 rounded-xl border border-border bg-secondary/20 p-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="blog-per-page">{lang === 'en' ? 'Posts Per Page' : 'عدد المقالات بالصفحة'}</Label>
                <Input
                  id="blog-per-page"
                  type="number"
                  min={2}
                  max={24}
                  value={draft.postsPerPage}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, postsPerPage: Number(e.target.value) || 6 }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="blog-sidebar-pos">
                  <span className="inline-flex items-center gap-1.5">
                    <Sidebar className="h-3.5 w-3.5" aria-hidden="true" />
                    {lang === 'en' ? 'Blog Sidebar Position' : 'موضع الشريط الجانبي'}
                  </span>
                </Label>
                <Select
                  id="blog-sidebar-pos"
                  value={draft.sidebarPosition}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      sidebarPosition: e.target.value as 'left' | 'right',
                    }))
                  }
                >
                  <option value="right">{lang === 'en' ? 'Right Sidebar' : 'شريط جانبي يمين'}</option>
                  <option value="left">{lang === 'en' ? 'Left Sidebar' : 'شريط جانبي يسار'}</option>
                </Select>
              </div>

              <div className="flex flex-col justify-end gap-2">
                <Checkbox
                  id="blog-show-sidebar"
                  checked={draft.showSidebar}
                  onChange={(checked) => setDraft((p) => ({ ...p, showSidebar: checked }))}
                  label={lang === 'en' ? 'Enable Blog Sidebar' : 'تفعيل الشريط الجانبي للمدونة'}
                />
                <Checkbox
                  id="blog-enable-share"
                  checked={draft.enableSocialShare}
                  onChange={(checked) => setDraft((p) => ({ ...p, enableSocialShare: checked }))}
                  label={lang === 'en' ? 'Social Media Share Buttons' : 'أزرار المشاركة الاجتماعية'}
                />
              </div>
            </div>

            {draft.showSidebar && (
              <div className="space-y-4 rounded-xl border border-border p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {lang === 'en' ? 'Sidebar Widgets' : 'عناصر الشريط الجانبي'}
                </p>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <Checkbox
                    id="sb-search"
                    checked={draft.sidebarShowSearch}
                    onChange={(v) => setDraft((p) => ({ ...p, sidebarShowSearch: v }))}
                    label={lang === 'en' ? 'Search Bar' : 'شريط البحث'}
                  />
                  <Checkbox
                    id="sb-cats"
                    checked={draft.sidebarShowCategories}
                    onChange={(v) => setDraft((p) => ({ ...p, sidebarShowCategories: v }))}
                    label={lang === 'en' ? 'Categories' : 'التصنيفات'}
                  />
                  <Checkbox
                    id="sb-recent"
                    checked={draft.sidebarShowRecent}
                    onChange={(v) => setDraft((p) => ({ ...p, sidebarShowRecent: v }))}
                    label={lang === 'en' ? 'Recent Posts' : 'أحدث المقالات'}
                  />
                  <Checkbox
                    id="sb-nl"
                    checked={draft.sidebarShowNewsletter}
                    onChange={(v) => setDraft((p) => ({ ...p, sidebarShowNewsletter: v }))}
                    label={lang === 'en' ? 'Newsletter Box' : 'نموذج النشرة'}
                  />
                  <Checkbox
                    id="sb-yt"
                    checked={draft.sidebarShowYoutube}
                    onChange={(v) => setDraft((p) => ({ ...p, sidebarShowYoutube: v }))}
                    label={lang === 'en' ? 'YouTube Video' : 'فيديو يوتيوب'}
                  />
                </div>

                {draft.sidebarShowYoutube && (
                  <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="sb-yt-url">
                        <span className="inline-flex items-center gap-1">
                          <Youtube className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                          {lang === 'en' ? 'Sidebar YouTube URL' : 'رابط يوتيوب'}
                        </span>
                      </Label>
                      <Input
                        id="sb-yt-url"
                        value={draft.sidebarYoutubeUrl}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, sidebarYoutubeUrl: e.target.value }))
                        }
                        placeholder="https://www.youtube.com/watch?v=..."
                      />
                      {!youtubeValid && (
                        <p className="text-[11px] text-red-600">
                          {lang === 'en' ? 'Invalid YouTube URL' : 'رابط يوتيوب غير صالح'}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sb-yt-title-en">
                        {lang === 'en' ? 'Video Title (EN)' : 'عنوان الفيديو (EN)'}
                      </Label>
                      <Input
                        id="sb-yt-title-en"
                        value={draft.sidebarYoutubeTitleEn}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, sidebarYoutubeTitleEn: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sb-yt-title-ar">
                        {lang === 'en' ? 'Video Title (AR)' : 'عنوان الفيديو (AR)'}
                      </Label>
                      <Input
                        id="sb-yt-title-ar"
                        dir="rtl"
                        value={draft.sidebarYoutubeTitleAr}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, sidebarYoutubeTitleAr: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>
                  {saving
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جارٍ الحفظ...'
                    : lang === 'en'
                      ? 'Save Blog & Sidebar Settings'
                      : 'حفظ إعدادات المدونة'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Blog Posts Quick Manager */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                {lang === 'en' ? `Blog Posts (${blogPosts.length})` : `مقالات المدونة (${blogPosts.length})`}
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Write new construction career articles or edit existing posts using the block builder.'
                  : 'اكتب مقالات جديدة أو عدّل المقالات الحالية باستخدام محرر الكتل.'}
              </CardDescription>
            </div>
            <Button type="button" size="sm" onClick={onCreatePost}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'New Blog Post' : 'مقال جديد'}</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {blogPosts.map((post) => (
            <div
              key={post.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-secondary/20 p-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <StatusMarker tone={post.status === 'PUBLISHED' ? 'verified' : 'urgent'}>
                    {post.status}
                  </StatusMarker>
                  <span>·</span>
                  <span>{post.category}</span>
                  <span>·</span>
                  <span>{post.authorName}</span>
                </div>
                <p className="font-display text-sm font-semibold text-foreground">
                  {lang === 'ar' ? post.titleAr || post.titleEn : post.titleEn}
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => onEditPost(post)}>
                {lang === 'en' ? 'Edit in Page Builder' : 'تعديل في المحرر'}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
