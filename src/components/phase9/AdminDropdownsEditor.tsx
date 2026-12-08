import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ListChecks,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { makeBlockId } from '../../lib/cmsWebsite';
import { saveSiteDropdowns } from '../../lib/cmsWebsiteFirestore';
import {
  DEFAULT_DROPDOWNS,
  DROPDOWN_LIST_META,
  type DropdownListKey,
  type EditableDropdownOption,
  type SiteDropdownsConfig,
} from '../../lib/dropdownCatalog';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Input, Label } from '../ui/form-controls';

interface AdminDropdownsEditorProps {
  lang: Lang;
  actorUid: string;
  actorName: string;
  initialActiveKey?: DropdownListKey;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function AdminDropdownsEditor({
  lang,
  actorUid,
  actorName,
  initialActiveKey,
  onPushToast,
}: AdminDropdownsEditorProps) {
  const { dropdowns, setDropdownsLocal } = useSiteConfig();
  const [draft, setDraft] = useState<SiteDropdownsConfig>(dropdowns);
  const [activeKey, setActiveKey] = useState<DropdownListKey>(initialActiveKey ?? 'cities');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const [newValue, setNewValue] = useState('');
  const [newLabelEn, setNewLabelEn] = useState('');
  const [newLabelAr, setNewLabelAr] = useState('');
  const [newMeta, setNewMeta] = useState('');

  useEffect(() => {
    setDraft(dropdowns);
  }, [dropdowns]);

  useEffect(() => {
    if (initialActiveKey) {
      setActiveKey(initialActiveKey);
      setSearchQuery('');
    }
  }, [initialActiveKey]);

  const activeMeta = useMemo(
    () => DROPDOWN_LIST_META.find((m) => m.key === activeKey) ?? DROPDOWN_LIST_META[0],
    [activeKey]
  );

  const activeItems = draft[activeKey];

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeItems;
    return activeItems.filter(
      (item) =>
        item.value.toLowerCase().includes(q) ||
        item.labelEn.toLowerCase().includes(q) ||
        item.labelAr.toLowerCase().includes(q) ||
        item.meta.toLowerCase().includes(q)
    );
  }, [activeItems, searchQuery]);

  const updateList = (updater: (prev: EditableDropdownOption[]) => EditableDropdownOption[]) => {
    setDraft((prev) => ({
      ...prev,
      [activeKey]: updater(prev[activeKey]).map((item, idx) => ({
        ...item,
        order: idx + 1,
      })),
    }));
  };

  const moveItem = (itemId: string, dir: -1 | 1) => {
    updateList((list) => {
      const idx = list.findIndex((x) => x.id === itemId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return list;
      const copy = [...list];
      const [removed] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, removed);
      return copy;
    });
  };

  const handleAddOption = () => {
    const cleanEn = newLabelEn.trim();
    const cleanValue =
      newValue.trim() ||
      (activeKey === 'cities' || activeKey === 'interviewJobTitles'
        ? cleanEn.slice(0, 80)
        : cleanEn
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 60));

    if (!cleanValue || !cleanEn) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Missing option details' : 'بيانات الخيار ناقصة',
        message:
          lang === 'en'
            ? 'Enter at least an English label and option value.'
            : 'يرجى إدخال الاسم الإنجليزي وقيمة الخيار.',
      });
      return;
    }

    const duplicate = activeItems.some(
      (item) => item.value.trim().toLowerCase() === cleanValue.toLowerCase()
    );
    if (duplicate) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Duplicate option value' : 'قيمة مكررة',
        message:
          lang === 'en'
            ? `"${cleanValue}" already exists in ${activeMeta.titleEn}.`
            : `"${cleanValue}" موجود بالفعل في ${activeMeta.titleAr}.`,
      });
      return;
    }

    updateList((list) => [
      ...list,
      {
        id: makeBlockId('opt'),
        value: cleanValue.slice(0, 80),
        labelEn: cleanEn.slice(0, 120),
        labelAr: (newLabelAr.trim() || cleanEn).slice(0, 120),
        meta: newMeta.trim().slice(0, 80),
        visible: true,
        order: list.length + 1,
      },
    ]);

    setNewValue('');
    setNewLabelEn('');
    setNewLabelAr('');
    setNewMeta('');
  };

  const handleResetActiveList = () => {
    setDraft((prev) => ({
      ...prev,
      [activeKey]: DEFAULT_DROPDOWNS[activeKey].map((item) => ({ ...item })),
    }));
    onPushToast({
      tone: 'info',
      title: lang === 'en' ? 'List reset to defaults' : 'تمت استعادة الافتراضي',
      message:
        lang === 'en'
          ? `Click Save All Dropdowns to persist ${activeMeta.titleEn}.`
          : `اضغط حفظ القوائم لتثبيت ${activeMeta.titleAr}.`,
    });
  };

  const handleSaveAll = async () => {
    if (!actorUid) return;
    setSaving(true);
    try {
      const saved = await saveSiteDropdowns({
        dropdowns: draft,
        actorUid,
        actorName,
      });
      setDropdownsLocal(saved);
      setDraft(saved);
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Dropdown lists saved' : 'تم حفظ القوائم المنسدلة',
        message:
          lang === 'en'
            ? `${activeMeta.titleEn} and all catalogs updated live.`
            : `تم تحديث ${activeMeta.titleAr} وكافة القوائم مباشرة.`,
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
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ListChecks className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Global Dropdown Lists & Catalog Manager'
                    : 'إدارة القوائم المنسدلة والتصنيفات'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Add, rename, translate, reorder, or hide options across Cities, Specialization Tracks, Certifications, Job Categories, Employment Types, Experience Levels, Availability, and Skills.'
                  : 'إضافة وتعديل وترجمة وترتيب وإخفاء قيم المدن ومسارات التخصص والشهادات وفئات الوظائف وأنواع التعاقد ومستويات الخبرة والتوافر والمهارات.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleResetActiveList}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Reset Active List' : 'استعادة هذه القائمة'}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => void handleSaveAll()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {saving
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'جارٍ الحفظ...'
                    : lang === 'en'
                      ? 'Save All Dropdowns'
                      : 'حفظ كل القوائم'}
                </span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Selector pills for the 8 dropdown lists */}
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-secondary/40 p-1.5">
            {DROPDOWN_LIST_META.map((meta) => {
              const count = draft[meta.key].filter((item) => item.visible).length;
              const isSelected = activeKey === meta.key;
              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => {
                    setActiveKey(meta.key);
                    setSearchQuery('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span>{lang === 'en' ? meta.titleEn : meta.titleAr}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-border bg-secondary/20 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {lang === 'en' ? activeMeta.titleEn : activeMeta.titleAr}
              </p>
              <p className="text-xs text-muted-foreground">
                {lang === 'en' ? activeMeta.descEn : activeMeta.descAr}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                inputSize="sm"
                className="ps-8"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'en' ? 'Filter options...' : 'تصفية الخيارات...'}
              />
            </div>
          </div>

          {/* Add new option bar */}
          <div className="grid gap-3 rounded-xl border border-dashed border-border bg-card p-3 md:grid-cols-12 md:items-end">
            <div className="space-y-1 md:col-span-3">
              <Label>{lang === 'en' ? 'Value / Key' : 'القيمة / الكود'}</Label>
              <Input
                inputSize="sm"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder={
                  activeKey === 'cities'
                    ? 'e.g. Mansoura'
                    : activeKey === 'interviewJobTitles'
                      ? 'e.g. BIM Project Manager'
                      : activeKey === 'specializations'
                        ? 'e.g. MEP_ENGINEERING'
                        : 'e.g. CUSTOM_VALUE'
                }
              />
            </div>
            <div className="space-y-1 md:col-span-3">
              <Label>{lang === 'en' ? 'Label (EN)' : 'الاسم (EN)'}</Label>
              <Input
                inputSize="sm"
                value={newLabelEn}
                onChange={(e) => setNewLabelEn(e.target.value)}
                placeholder={lang === 'en' ? 'English display label' : 'الاسم بالإنجليزية'}
              />
            </div>
            <div className="space-y-1 md:col-span-3">
              <Label>{lang === 'en' ? 'Label (AR)' : 'الاسم (AR)'}</Label>
              <Input
                inputSize="sm"
                dir="rtl"
                value={newLabelAr}
                onChange={(e) => setNewLabelAr(e.target.value)}
                placeholder="الاسم بالعربية"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label>
                {activeMeta.metaLabelEn
                  ? lang === 'en'
                    ? activeMeta.metaLabelEn
                    : activeMeta.metaLabelAr || activeMeta.metaLabelEn
                  : lang === 'en'
                    ? 'Tag / Meta (Optional)'
                    : 'وسم إضافي (اختياري)'}
              </Label>
              <Input
                inputSize="sm"
                value={newMeta}
                onChange={(e) => setNewMeta(e.target.value)}
                placeholder={activeMeta.metaPlaceholder ?? ''}
              />
            </div>
            <div className="flex justify-end md:col-span-1">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="w-full"
                onClick={handleAddOption}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Add' : 'إضافة'}</span>
              </Button>
            </div>
          </div>

          {/* Editable options rows */}
          <div className="space-y-2">
            {filteredItems.map((item) => {
              const actualIdx = activeItems.findIndex((x) => x.id === item.id);
              return (
                <div
                  key={item.id}
                  className={`grid gap-3 rounded-xl border p-3 md:grid-cols-12 md:items-end ${
                    item.visible
                      ? 'border-border bg-secondary/15'
                      : 'border-border/60 bg-muted/40 opacity-75'
                  }`}
                >
                  <div className="space-y-1 md:col-span-3">
                    <Label>{lang === 'en' ? 'Value / Key' : 'القيمة'}</Label>
                    <Input
                      inputSize="sm"
                      className="font-mono text-xs"
                      value={item.value}
                      onChange={(e) =>
                        updateList((list) =>
                          list.map((o) =>
                            o.id === item.id ? { ...o, value: e.target.value } : o
                          )
                        )
                      }
                    />
                  </div>

                  <div className="space-y-1 md:col-span-3">
                    <Label>{lang === 'en' ? 'Label (EN)' : 'الاسم (EN)'}</Label>
                    <Input
                      inputSize="sm"
                      value={item.labelEn}
                      onChange={(e) =>
                        updateList((list) =>
                          list.map((o) =>
                            o.id === item.id ? { ...o, labelEn: e.target.value } : o
                          )
                        )
                      }
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <Label>{lang === 'en' ? 'Label (AR)' : 'الاسم (AR)'}</Label>
                    <Input
                      inputSize="sm"
                      dir="rtl"
                      value={item.labelAr}
                      onChange={(e) =>
                        updateList((list) =>
                          list.map((o) =>
                            o.id === item.id ? { ...o, labelAr: e.target.value } : o
                          )
                        )
                      }
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <Label>
                      {activeMeta.metaLabelEn
                        ? lang === 'en'
                          ? activeMeta.metaLabelEn
                          : activeMeta.metaLabelAr || activeMeta.metaLabelEn
                        : lang === 'en'
                          ? 'Meta'
                          : 'وسم'}
                    </Label>
                    <Input
                      inputSize="sm"
                      value={item.meta}
                      onChange={(e) =>
                        updateList((list) =>
                          list.map((o) =>
                            o.id === item.id ? { ...o, meta: e.target.value } : o
                          )
                        )
                      }
                    />
                  </div>

                  <div className="flex items-center justify-end gap-1 md:col-span-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={actualIdx <= 0}
                      onClick={() => moveItem(item.id, -1)}
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={actualIdx < 0 || actualIdx >= activeItems.length - 1}
                      onClick={() => moveItem(item.id, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateList((list) =>
                          list.map((o) =>
                            o.id === item.id ? { ...o, visible: !o.visible } : o
                          )
                        )
                      }
                      aria-label={item.visible ? 'Hide option' : 'Show option'}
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
                      disabled={activeItems.length <= 1}
                      onClick={() =>
                        updateList((list) => list.filter((o) => o.id !== item.id))
                      }
                      className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                      aria-label="Delete option"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAll()}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>
                {saving
                  ? lang === 'en'
                    ? 'Saving Dropdowns...'
                    : 'جارٍ الحفظ...'
                  : lang === 'en'
                    ? 'Save All Dropdowns'
                    : 'حفظ كل القوائم'}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
