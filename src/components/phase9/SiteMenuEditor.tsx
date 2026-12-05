import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  DEFAULT_MENU_ITEMS,
  makeBlockId,
  mergeMenuItemsWithShowInMenuPages,
  type MenuTargetType,
  type SiteMenuItem,
} from '../../lib/cmsWebsite';
import { saveCmsPage, saveSiteMenus } from '../../lib/cmsWebsiteFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Input, Label, Select } from '../ui/form-controls';

interface SiteMenuEditorProps {
  lang: Lang;
  actorUid: string;
  actorName: string;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function SiteMenuEditor({
  lang,
  actorUid,
  actorName,
  onPushToast,
}: SiteMenuEditorProps) {
  const { menus, pages, setMenusLocal, setPagesLocal } = useSiteConfig();
  const [items, setItems] = useState<SiteMenuItem[]>(() =>
    mergeMenuItemsWithShowInMenuPages(menus.items, pages)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setItems(mergeMenuItemsWithShowInMenuPages(menus.items, pages));
  }, [menus.items, pages]);

  const moveItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    setItems(copy.map((item, i) => ({ ...item, order: i + 1 })));
  };

  const addMenuItem = () => {
    const firstCmsPage = pages.find((p) => p.kind === 'PAGE' && p.slug !== 'home');
    setItems((prev) => [
      ...prev,
      {
        id: makeBlockId('menu'),
        labelEn: firstCmsPage ? firstCmsPage.titleEn.slice(0, 28) : 'Custom Page',
        labelAr: firstCmsPage ? firstCmsPage.titleAr.slice(0, 28) : 'صفحة مخصصة',
        targetType: firstCmsPage ? 'CMS_PAGE' : 'BLOG',
        targetValue: firstCmsPage ? firstCmsPage.slug : 'blog',
        visible: true,
        order: prev.length + 1,
      },
    ]);
  };

  const handleDeleteMenuItem = async (item: SiteMenuItem) => {
    setItems((prev) =>
      prev
        .filter((m) => m.id !== item.id)
        .map((m, idx) => ({ ...m, order: idx + 1 }))
    );

    if (item.targetType === 'CMS_PAGE') {
      const matchingPage = pages.find(
        (p) => p.kind === 'PAGE' && p.slug === item.targetValue && p.showInMenu
      );
      if (matchingPage && actorUid) {
        try {
          const updated = await saveCmsPage({
            page: { ...matchingPage, showInMenu: false },
            actorUid,
            actorName,
          });
          setPagesLocal((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          );
        } catch {
          // Non-fatal if page wasn't writable yet
        }
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await saveSiteMenus({
        items,
        actorUid,
        actorName,
      });
      setMenusLocal(saved);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Navigation menu updated' : 'تم تحديث القائمة الرئيسية',
        message: `${saved.items.filter((i) => i.visible).length} visible links`,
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
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              {lang === 'en' ? 'Main Menu & Navigation Editor' : 'محرر القوائم والروابط الرئيسية'}
            </CardTitle>
            <CardDescription>
              {lang === 'en'
                ? 'Rename, reorder, show/hide navigation tabs, or link custom CMS pages, the Blog, or external URLs.'
                : 'إعادة تسمية أو ترتيب أو إخفاء عناصر القائمة أو ربط الصفحات المخصصة والمدونة.'}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setItems(mergeMenuItemsWithShowInMenuPages(DEFAULT_MENU_ITEMS, pages))}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Reset Default Menu' : 'استعادة الافتراضي'}</span>
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={addMenuItem}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Add Menu Link' : 'إضافة رابط'}</span>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.map((item, idx) => (
          <div
            key={item.id}
            className="grid gap-3 rounded-xl border border-border bg-secondary/20 p-3 md:grid-cols-12 md:items-end"
          >
            <div className="space-y-1 md:col-span-3">
              <Label>{lang === 'en' ? 'Label (EN)' : 'الاسم (EN)'}</Label>
              <Input
                inputSize="sm"
                value={item.labelEn}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((m) => (m.id === item.id ? { ...m, labelEn: e.target.value } : m))
                  )
                }
              />
            </div>

            <div className="space-y-1 md:col-span-3">
              <Label>{lang === 'en' ? 'Label (AR)' : 'الاسم (AR)'}</Label>
              <Input
                inputSize="sm"
                dir="rtl"
                value={item.labelAr}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((m) => (m.id === item.id ? { ...m, labelAr: e.target.value } : m))
                  )
                }
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <Label>{lang === 'en' ? 'Target Type' : 'نوع الوجهة'}</Label>
              <Select
                inputSize="sm"
                value={item.targetType}
                onChange={(e) => {
                  const targetType = e.target.value as MenuTargetType;
                  const defaultVal =
                    targetType === 'BLOG'
                      ? 'blog'
                      : targetType === 'CMS_PAGE'
                        ? pages.find((p) => p.kind === 'PAGE')?.slug ?? 'egypt-contractors'
                        : targetType === 'EXTERNAL_URL'
                          ? 'https://buildhire.app'
                          : 'home';
                  setItems((prev) =>
                    prev.map((m) =>
                      m.id === item.id ? { ...m, targetType, targetValue: defaultVal } : m
                    )
                  );
                }}
              >
                <option value="PHASE">{lang === 'en' ? 'App Section' : 'قسم بالمنصة'}</option>
                <option value="BLOG">{lang === 'en' ? 'Blog' : 'المدونة'}</option>
                <option value="CMS_PAGE">{lang === 'en' ? 'CMS Page' : 'صفحة مخصصة'}</option>
                <option value="EXTERNAL_URL">{lang === 'en' ? 'External URL' : 'رابط خارجي'}</option>
              </Select>
            </div>

            <div className="space-y-1 md:col-span-2">
              <Label>{lang === 'en' ? 'Destination' : 'الوجهة'}</Label>
              {item.targetType === 'PHASE' ? (
                <Select
                  inputSize="sm"
                  value={item.targetValue}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((m) =>
                        m.id === item.id ? { ...m, targetValue: e.target.value } : m
                      )
                    )
                  }
                >
                  <option value="home">Home</option>
                  <option value="phase4">Auth & Onboarding</option>
                  <option value="phase5">Jobs & Sharing</option>
                  <option value="phase6">Resumes & Ats</option>
                  <option value="resume-bank">Resume Bank</option>
                  <option value="phase7">Talent & Pipeline</option>
                  <option value="phase8">Assessments</option>
                  <option value="phase9">Admin & CMS</option>
                </Select>
              ) : item.targetType === 'CMS_PAGE' ? (
                <Select
                  inputSize="sm"
                  value={item.targetValue}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((m) =>
                        m.id === item.id ? { ...m, targetValue: e.target.value } : m
                      )
                    )
                  }
                >
                  {pages.map((pg) => (
                    <option key={pg.id} value={pg.slug}>
                      /{pg.slug} ({pg.titleEn.slice(0, 22)})
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  inputSize="sm"
                  value={item.targetValue}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((m) =>
                        m.id === item.id ? { ...m, targetValue: e.target.value } : m
                      )
                    )
                  }
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-1 md:col-span-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
                aria-label="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={idx === items.length - 1}
                onClick={() => moveItem(idx, 1)}
                aria-label="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setItems((prev) =>
                    prev.map((m) => (m.id === item.id ? { ...m, visible: !m.visible } : m))
                  )
                }
                aria-label={item.visible ? 'Hide link' : 'Show link'}
              >
                {item.visible ? (
                  <Eye className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={items.length <= 1}
                onClick={() => void handleDeleteMenuItem(item)}
                className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                aria-label="Delete menu link"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}

        <div className="flex justify-end pt-2">
          <Button type="button" disabled={saving} onClick={() => void handleSave()}>
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>
              {saving
                ? lang === 'en'
                  ? 'Saving Menu...'
                  : 'جارٍ الحفظ...'
                : lang === 'en'
                  ? 'Save Navigation Menu'
                  : 'حفظ القائمة الرئيسية'}
            </span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
