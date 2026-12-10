import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  PauseCircle,
  Pencil,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { AdminSeekerProfileEditInput, AdminSeekerProfileRecord } from '../../lib/adminFirestore';
import { isSeekerProfileVisibleInDirectory } from '../../lib/seekerModeration';
import { dispatchOpenPublicProfile } from '../../lib/publicProfile';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { getDropdownOptionLabel, getVisibleDropdownOptions } from '../../lib/dropdownCatalog';
import { Button } from '../ui/button';
import { StatusMarker } from '../ui/card';
import {
  Dialog,
  EmptyState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/feedback-data';
import { Input, Label, Select } from '../ui/form-controls';
import { AdminSeekerProfileEditDialog } from './AdminSeekerProfileEditDialog';

type SeekerStatusFilter = 'ALL' | 'VISIBLE' | 'SUSPENDED' | 'HIDDEN';

interface AdminSeekerProfilesSectionProps {
  lang: Lang;
  profiles: AdminSeekerProfileRecord[];
  busyKey: string | null;
  searchQuery: string;
  onSearchQueryChange: (next: string) => void;
  onSaveProfile: (
    target: AdminSeekerProfileRecord,
    updates: AdminSeekerProfileEditInput
  ) => Promise<void>;
  onSuspendProfiles: (targets: AdminSeekerProfileRecord[], reason: string) => Promise<void>;
  onReactivateProfiles: (targets: AdminSeekerProfileRecord[]) => Promise<void>;
  onDeleteProfiles: (targets: AdminSeekerProfileRecord[]) => Promise<void>;
}

export function AdminSeekerProfilesSection({
  lang,
  profiles,
  busyKey,
  searchQuery,
  onSearchQueryChange,
  onSaveProfile,
  onSuspendProfiles,
  onReactivateProfiles,
  onDeleteProfiles,
}: AdminSeekerProfilesSectionProps) {
  const { dropdowns } = useSiteConfig();
  const visibleSpecializations = useMemo(
    () => getVisibleDropdownOptions(dropdowns.specializations),
    [dropdowns.specializations]
  );

  const [statusFilter, setStatusFilter] = useState<SeekerStatusFilter>('ALL');
  const [specFilter, setSpecFilter] = useState<string>('ALL');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [editingProfile, setEditingProfile] = useState<AdminSeekerProfileRecord | null>(null);

  const [suspendTargets, setSuspendTargets] = useState<AdminSeekerProfileRecord[]>([]);
  const [suspendReason, setSuspendReason] = useState('');
  const [deleteTargets, setDeleteTargets] = useState<AdminSeekerProfileRecord[]>([]);

  useEffect(() => {
    const valid = new Set(profiles.map((p) => p.uid));
    setSelectedUids((prev) => prev.filter((uid) => valid.has(uid)));
  }, [profiles]);

  const counts = useMemo(() => {
    let visible = 0;
    let suspended = 0;
    let hidden = 0;
    for (const p of profiles) {
      if (p.moderationStatus === 'SUSPENDED') {
        suspended += 1;
      } else if (isSeekerProfileVisibleInDirectory(p)) {
        visible += 1;
      } else {
        hidden += 1;
      }
    }
    return { total: profiles.length, visible, suspended, hidden };
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (specFilter !== 'ALL' && p.specialization !== specFilter) return false;
      if (statusFilter === 'SUSPENDED' && p.moderationStatus !== 'SUSPENDED') return false;
      if (statusFilter === 'VISIBLE' && !isSeekerProfileVisibleInDirectory(p)) return false;
      if (
        statusFilter === 'HIDDEN' &&
        (p.moderationStatus === 'SUSPENDED' || p.privacy !== 'HIDDEN')
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.headline.toLowerCase().includes(q) ||
        (p.jobTitle ?? '').toLowerCase().includes(q) ||
        (p.userEmail ?? '').toLowerCase().includes(q) ||
        p.uid.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.skillsText.toLowerCase().includes(q)
      );
    });
  }, [profiles, statusFilter, specFilter, searchQuery]);

  const selectedSet = useMemo(() => new Set(selectedUids), [selectedUids]);
  const selectedFilteredCount = useMemo(
    () => filteredProfiles.filter((p) => selectedSet.has(p.uid)).length,
    [filteredProfiles, selectedSet]
  );
  const allChecked =
    filteredProfiles.length > 0 && selectedFilteredCount === filteredProfiles.length;
  const someChecked =
    selectedFilteredCount > 0 && selectedFilteredCount < filteredProfiles.length;

  const selectedTargets = useMemo(
    () => profiles.filter((p) => selectedSet.has(p.uid)),
    [profiles, selectedSet]
  );

  const toggleSelectAll = () => {
    const filteredIds = filteredProfiles.map((p) => p.uid);
    if (allChecked) {
      const idSet = new Set(filteredIds);
      setSelectedUids((prev) => prev.filter((id) => !idSet.has(id)));
    } else {
      setSelectedUids((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const toggleSelectOne = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((item) => item !== uid) : [...prev, uid]
    );
  };

  const openSuspendModal = (targets: AdminSeekerProfileRecord[]) => {
    setSuspendReason('');
    setSuspendTargets(targets);
  };

  const handleConfirmSuspend = async () => {
    if (suspendTargets.length === 0) return;
    const targets = suspendTargets;
    await onSuspendProfiles(targets, suspendReason);
    setSuspendTargets([]);
    setSelectedUids([]);
  };

  const handleConfirmDelete = async () => {
    if (deleteTargets.length === 0) return;
    const targets = deleteTargets;
    await onDeleteProfiles(targets);
    setDeleteTargets([]);
    setSelectedUids([]);
  };

  const isAnyBusy = Boolean(busyKey);

  return (
    <section id="admin-seekers" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-foreground">
            {lang === 'en'
              ? "Job Seekers' Profile Moderation"
              : 'مراجعة وإدارة ملفات الباحثين عن عمل'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Edit candidate details, suspend profiles to hide them from the Talent Directory, or delete profiles permanently.'
              : 'تعديل بيانات المرشحين أو إيقاف ملفاتهم لإخفائها من دليل الكفاءات أو حذفها نهائياً.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1">
            {(
              [
                {
                  id: 'ALL' as const,
                  en: `All (${counts.total})`,
                  ar: `الكل (${counts.total})`,
                },
                {
                  id: 'VISIBLE' as const,
                  en: `Visible (${counts.visible})`,
                  ar: `ظاهر بالدليل (${counts.visible})`,
                },
                {
                  id: 'SUSPENDED' as const,
                  en: `Suspended (${counts.suspended})`,
                  ar: `موقوف (${counts.suspended})`,
                },
                {
                  id: 'HIDDEN' as const,
                  en: `Owner Hidden (${counts.hidden})`,
                  ar: `مخفي (${counts.hidden})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {lang === 'en' ? tab.en : tab.ar}
              </button>
            ))}
          </div>

          <Select
            inputSize="sm"
            className="w-48"
            value={specFilter}
            onChange={(e) => setSpecFilter(e.target.value)}
            aria-label={lang === 'en' ? 'Filter by specialization' : 'تصفية حسب التخصص'}
          >
            <option value="ALL">
              {lang === 'en' ? 'All Specializations' : 'كل التخصصات'}
            </option>
            {visibleSpecializations.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'ar' ? opt.labelAr : opt.labelEn}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Section-local quick search (synced with Admin global search) */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          inputSize="sm"
          className="ps-9 pe-8"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          placeholder={
            lang === 'en'
              ? 'Filter seeker profiles by candidate name, email, headline, city, or skill...'
              : 'تصفية ملفات الباحثين بالاسم أو البريد أو المسمى الوظيفي أو المدينة أو المهارة...'
          }
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchQueryChange('')}
            aria-label={lang === 'en' ? 'Clear filter' : 'مسح التصفية'}
            className="absolute top-1/2 end-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bulk Moderation Toolbar */}
      {selectedTargets.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-foreground tabular-nums">
              {lang === 'en'
                ? `${selectedTargets.length} profile(s) selected`
                : `تم تحديد ${selectedTargets.length} ملف`}
            </span>
            <button
              type="button"
              onClick={() => setSelectedUids([])}
              className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              {lang === 'en' ? 'Clear selection' : 'إلغاء التحديد'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isAnyBusy}
              onClick={() => openSuspendModal(selectedTargets)}
            >
              <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? `Suspend & Hide (${selectedTargets.length})`
                  : `إيقاف وإخفاء (${selectedTargets.length})`}
              </span>
            </Button>

            <Button
              size="sm"
              variant="secondary"
              disabled={isAnyBusy}
              onClick={() => void onReactivateProfiles(selectedTargets).then(() => setSelectedUids([]))}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? `Reactivate (${selectedTargets.length})`
                  : `إعادة تفعيل (${selectedTargets.length})`}
              </span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              disabled={isAnyBusy}
              onClick={() => setDeleteTargets(selectedTargets)}
              className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {lang === 'en'
                  ? `Delete (${selectedTargets.length})`
                  : `حذف (${selectedTargets.length})`}
              </span>
            </Button>
          </div>
        </div>
      )}

      {filteredProfiles.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="h-5 w-5" />}
          title={
            lang === 'en'
              ? 'No job seeker profiles matched'
              : 'لا توجد ملفات باحثين مطابقة'
          }
          description={
            lang === 'en'
              ? 'Adjust the search keyword, visibility status filter, or specialization filter above.'
              : 'قم بتعديل كلمات البحث أو حالة الظهور أو التخصص أعلاه.'
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input
                  type="checkbox"
                  className="h-4 w-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                  checked={allChecked}
                  disabled={filteredProfiles.length === 0}
                  ref={(el) => {
                    if (el) el.indeterminate = someChecked;
                  }}
                  onChange={toggleSelectAll}
                  aria-label={
                    lang === 'en'
                      ? 'Select all seeker profiles'
                      : 'تحديد كل ملفات الباحثين'
                  }
                />
              </TableHead>
              <TableHead>{lang === 'en' ? 'Candidate Profile' : 'ملف المرشح'}</TableHead>
              <TableHead>{lang === 'en' ? 'Track & Experience' : 'التخصص والخبرة'}</TableHead>
              <TableHead>{lang === 'en' ? 'Directory Visibility' : 'الظهور بالدليل'}</TableHead>
              <TableHead>{lang === 'en' ? 'Moderation Status' : 'حالة المراجعة'}</TableHead>
              <TableHead>{lang === 'en' ? 'Actions' : 'الإجراءات'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredProfiles.map((profile) => {
              const isSuspended = profile.moderationStatus === 'SUSPENDED';
              const isVisible = isSeekerProfileVisibleInDirectory(profile);
              const isChecked = selectedSet.has(profile.uid);
              const rowBusy = busyKey === `seeker-${profile.uid}` || busyKey === 'seeker-bulk';

              return (
                <TableRow key={profile.uid} className={isChecked ? 'bg-primary/5' : undefined}>
                  <TableCell>
                    <input
                      type="checkbox"
                      className="h-4 w-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed disabled:opacity-40"
                      checked={isChecked}
                      disabled={isAnyBusy}
                      onChange={() => toggleSelectOne(profile.uid)}
                      aria-label={
                        lang === 'en'
                          ? `Select ${profile.displayName}`
                          : `تحديد ${profile.displayName}`
                      }
                    />
                  </TableCell>

                  <TableCell>
                    <div className="space-y-0.5 max-w-xs">
                      <p className="font-semibold text-foreground">{profile.displayName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {profile.jobTitle || profile.headline}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {profile.userEmail ? `${profile.userEmail} · ` : ''}
                        {profile.source === 'catalog'
                          ? lang === 'en'
                            ? 'Catalog'
                            : 'افتراضي'
                          : lang === 'en'
                            ? 'Firestore'
                            : 'مسجل'}{' '}
                        · {profile.uid}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground">
                    <div className="space-y-0.5">
                      <p className="font-medium text-foreground">
                        {getDropdownOptionLabel(
                          dropdowns.specializations,
                          profile.specialization,
                          lang
                        )}
                      </p>
                      <p className="tabular-nums">
                        {profile.yearsExperience} {lang === 'en' ? 'yrs' : 'سنة'} · {profile.city}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-1">
                      <StatusMarker tone={isVisible ? 'verified' : 'neutral'}>
                        {isVisible
                          ? `${profile.privacy} · ${lang === 'en' ? 'In Directory' : 'ظاهر'}`
                          : lang === 'en'
                            ? 'Hidden from Directory'
                            : 'مخفي من الدليل'}
                      </StatusMarker>
                      <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {lang === 'en'
                          ? `${profile.completenessScore}% complete`
                          : `اكتمال ${profile.completenessScore}%`}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="space-y-1 max-w-[200px]">
                      <StatusMarker tone={isSuspended ? 'danger' : 'verified'}>
                        {isSuspended
                          ? lang === 'en'
                            ? 'SUSPENDED'
                            : 'موقوف'
                          : lang === 'en'
                            ? 'ACTIVE'
                            : 'نشط'}
                      </StatusMarker>
                      {profile.moderationNote && (
                        <p
                          title={profile.moderationNote}
                          className="truncate text-[11px] text-muted-foreground"
                        >
                          {profile.moderationNote}
                        </p>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isAnyBusy}
                        onClick={() => setEditingProfile(profile)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Edit' : 'تعديل'}</span>
                      </Button>

                      {isSuspended ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={rowBusy || isAnyBusy}
                          onClick={() => void onReactivateProfiles([profile])}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Reactivate' : 'تفعيل'}</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={rowBusy || isAnyBusy}
                          onClick={() => openSuspendModal([profile])}
                        >
                          <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Suspend' : 'إيقاف'}</span>
                        </Button>
                      )}

                      {!isSuspended && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isAnyBusy}
                          onClick={() =>
                            dispatchOpenPublicProfile(profile.profileSlug || profile.uid)
                          }
                          title={lang === 'en' ? 'View public profile' : 'عرض الملف العام'}
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'View' : 'عرض'}</span>
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={rowBusy || isAnyBusy}
                        onClick={() => setDeleteTargets([profile])}
                        aria-label={
                          lang === 'en'
                            ? `Delete ${profile.displayName}`
                            : `حذف ${profile.displayName}`
                        }
                        className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {/* Edit Seeker Profile Modal */}
      <AdminSeekerProfileEditDialog
        open={Boolean(editingProfile)}
        profile={editingProfile}
        lang={lang}
        busy={Boolean(editingProfile && busyKey === `seeker-${editingProfile.uid}`)}
        onClose={() => setEditingProfile(null)}
        onSave={async (target, updates) => {
          await onSaveProfile(target, updates);
          setEditingProfile(null);
        }}
      />

      {/* Suspend Confirmation Modal */}
      <Dialog
        open={suspendTargets.length > 0}
        onClose={() => {
          if (!isAnyBusy) setSuspendTargets([]);
        }}
        title={
          suspendTargets.length === 1
            ? lang === 'en'
              ? `Suspend Profile · ${suspendTargets[0].displayName}`
              : `إيقاف ملف · ${suspendTargets[0].displayName}`
            : lang === 'en'
              ? `Suspend ${suspendTargets.length} Seeker Profiles`
              : `إيقاف ${suspendTargets.length} ملف باحث`
        }
        description={
          lang === 'en'
            ? 'Suspended profiles are immediately hidden from the Talent Directory and Public Profile links until an admin reactivates them.'
            : 'سيتم إخفاء الملفات الموقوفة فوراً من دليل الكفاءات والروابط العامة حتى يعيد المدير تفعيلها.'
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="adm-suspend-reason">
              {lang === 'en' ? 'Moderation Reason (Optional)' : 'سبب الإيقاف (اختياري)'}
            </Label>
            <Input
              id="adm-suspend-reason"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              maxLength={300}
              placeholder={
                lang === 'en'
                  ? 'e.g. Duplicate profile or incomplete credentials'
                  : 'مثال: ملف مكرر أو بيانات غير مكتملة'
              }
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAnyBusy}
              onClick={() => setSuspendTargets([])}
            >
              {lang === 'en' ? 'Cancel' : 'إلغاء'}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isAnyBusy}
              onClick={() => void handleConfirmSuspend()}
            >
              <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isAnyBusy
                  ? lang === 'en'
                    ? 'Suspending...'
                    : 'جارٍ الإيقاف...'
                  : lang === 'en'
                    ? 'Suspend & Hide from Directory'
                    : 'تأكيد الإيقاف والإخفاء'}
              </span>
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={deleteTargets.length > 0}
        onClose={() => {
          if (!isAnyBusy) setDeleteTargets([]);
        }}
        title={
          deleteTargets.length === 1
            ? lang === 'en'
              ? `Delete Profile · ${deleteTargets[0].displayName}`
              : `حذف ملف · ${deleteTargets[0].displayName}`
            : lang === 'en'
              ? `Delete ${deleteTargets.length} Seeker Profiles`
              : `حذف ${deleteTargets.length} ملف باحث`
        }
        description={
          lang === 'en'
            ? 'This permanently removes the selected job seeker profile(s) from the Talent Directory and Public Profile viewer.'
            : 'سيؤدي هذا إلى حذف ملفات الباحثين المحددة نهائياً من دليل الكفاءات وعارض الملفات العامة.'
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-red-300 bg-red-50/70 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
            {deleteTargets.length === 1
              ? lang === 'en'
                ? `Profile "${deleteTargets[0].displayName}" (${deleteTargets[0].uid}) will be removed.`
                : `سيتم حذف ملف "${deleteTargets[0].displayName}" (${deleteTargets[0].uid}).`
              : lang === 'en'
                ? `${deleteTargets.length} selected seeker profile(s) will be removed from Talent Directory.`
                : `سيتم حذف ${deleteTargets.length} ملف محدد من دليل الكفاءات.`}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAnyBusy}
              onClick={() => setDeleteTargets([])}
            >
              {lang === 'en' ? 'Cancel' : 'إلغاء'}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isAnyBusy}
              onClick={() => void handleConfirmDelete()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isAnyBusy
                  ? lang === 'en'
                    ? 'Deleting...'
                    : 'جارٍ الحذف...'
                  : lang === 'en'
                    ? 'Delete Permanently'
                    : 'تأكيد الحذف النهائي'}
              </span>
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}
