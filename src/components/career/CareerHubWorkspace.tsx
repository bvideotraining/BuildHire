import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  Bookmark,
  BookmarkX,
  Briefcase,
  Check,
  CheckCircle2,
  Eye,
  Inbox,
  Mail,
  MailCheck,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { getEgyptCityLabel } from '../../data/egyptLocations';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import {
  APPLICATION_TIMELINE_STEPS,
  findMatchingJobsForAlert,
  getApplicationTimelineState,
} from '../../lib/careerHub';
import {
  getDropdownOptionLabel,
  getVisibleDropdownOptions,
} from '../../lib/dropdownCatalog';
import { maskEmailAddress } from '../../lib/emailTemplates';
import { formatPackageDisclosureLabel } from '../../lib/jobShareMedia';
import {
  createSavedSearch,
  deleteSavedSearch,
  fetchPublishedJobs,
  fetchSavedJobs,
  fetchSavedSearches,
  removeSavedJobById,
  saveJobBookmark,
  subscribeMyApplications,
  toggleSavedSearchAlert,
  updateSavedJobNote,
  updateSavedSearchAlert,
  withdrawMyApplication,
  type JobApplicationDoc,
  type JobDoc,
  type SavedJobDoc,
  type SavedSearchDoc,
} from '../../lib/jobsFirestore';
import {
  fetchEmailNotificationServiceStatus,
  fetchEmailNotificationsForUser,
  fetchServerOutboxPreviews,
  sendInstantJobAlertDigestViaApi,
  type EmailNotificationLogDoc,
  type EmailProviderStatusResponse,
  type ServerOutboxPreviewItem,
} from '../../lib/notificationService';
import {
  createOrOpenMessageThread,
  markThreadAsRead,
  respondToInvitation,
  sendThreadMessage,
  subscribeCandidateInvitations,
  subscribeMyMessageThreads,
  subscribeThreadMessages,
  type JobInvitationDoc,
  type MessageThreadDoc,
  type ThreadMessageDoc,
} from '../../lib/phase7Firestore';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, Skeleton, type ToastItem } from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Switch, Textarea } from '../ui/form-controls';

export type CareerHubTab = 'applications' | 'inbox' | 'saved' | 'alerts';

interface CareerHubWorkspaceProps {
  lang: Lang;
  initialTab?: CareerHubTab;
  tabSyncNonce?: number;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
  onOpenJobWorkspace: (jobId?: string) => void;
}

const CANDIDATE_QUICK_REPLIES = {
  en: [
    'Thank you for reaching out — I am available for a call this week.',
    'Can you share the project site location and expected mobilization date?',
    'My safety/technical certificates and updated CV are ready for review.',
  ],
  ar: [
    'شكراً لتواصلكم — أنا متاح لمكالمة أو مقابلة خلال هذا الأسبوع.',
    'هل يمكن مشاركة موقع المشروع وموعد المباشرة المتوقع؟',
    'شهاداتي الفنية وشهادات السلامة وسيرتي المحدثة جاهزة للمراجعة.',
  ],
};

function CareerHubWorkspaceInner({
  lang,
  initialTab = 'applications',
  tabSyncNonce,
  onPushToast,
  onOpenJobWorkspace,
}: {
  lang: Lang;
  initialTab?: CareerHubTab;
  tabSyncNonce?: number;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onOpenJobWorkspace: (jobId?: string) => void;
}) {
  const { user, userDoc, effectiveRole } = useAuth();
  const { dropdowns } = useSiteConfig();

  const [activeTab, setActiveTab] = useState<CareerHubTab>(initialTab);
  const [loading, setLoading] = useState(true);

  const [jobs, setJobs] = useState<JobDoc[]>([]);
  const [applications, setApplications] = useState<JobApplicationDoc[]>([]);
  const [savedJobs, setSavedJobs] = useState<SavedJobDoc[]>([]);
  const [alerts, setAlerts] = useState<SavedSearchDoc[]>([]);
  const [invitations, setInvitations] = useState<JobInvitationDoc[]>([]);
  const [threads, setThreads] = useState<MessageThreadDoc[]>([]);
  const [activeThread, setActiveThread] = useState<MessageThreadDoc | null>(null);
  const [messages, setMessages] = useState<ThreadMessageDoc[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [emailLogs, setEmailLogs] = useState<EmailNotificationLogDoc[]>([]);
  const [outboxPreviews, setOutboxPreviews] = useState<ServerOutboxPreviewItem[]>([]);
  const [emailStatus, setEmailStatus] = useState<EmailProviderStatusResponse | null>(null);
  const [activePreview, setActivePreview] = useState<ServerOutboxPreviewItem | null>(null);

  // Applications filter & withdraw confirmation state
  const [appKeyword, setAppKeyword] = useState('');
  const [appStageFilter, setAppStageFilter] = useState<string>('ALL');
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [openingThreadId, setOpeningThreadId] = useState<string | null>(null);

  // Candidate Inbox messaging state
  const [composer, setComposer] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);

  // Saved Jobs notes state
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [removingSavedId, setRemovingSavedId] = useState<string | null>(null);

  // Job Alerts create/edit & digest state
  const [editingAlertId, setEditingAlertId] = useState<string | null>(null);
  const [alertName, setAlertName] = useState('');
  const [alertCategory, setAlertCategory] = useState('ALL');
  const [alertCity, setAlertCity] = useState('ALL');
  const [alertMinSalary, setAlertMinSalary] = useState('');
  const [alertKeyword, setAlertKeyword] = useState('');
  const [alertEmploymentType, setAlertEmploymentType] = useState('ALL');
  const [alertExperienceLevel, setAlertExperienceLevel] = useState('ALL');
  const [alertAccommodationOnly, setAlertAccommodationOnly] = useState(false);
  const [alertEmailEnabled, setAlertEmailEnabled] = useState(true);
  const [savingAlert, setSavingAlert] = useState(false);
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);
  const [sendingDigestAlertId, setSendingDigestAlertId] = useState<string | null>(null);

  const visibleCategories = useMemo(
    () => getVisibleDropdownOptions(dropdowns.categories),
    [dropdowns.categories]
  );
  const visibleCities = useMemo(
    () => getVisibleDropdownOptions(dropdowns.cities),
    [dropdowns.cities]
  );
  const visibleEmploymentTypes = useMemo(
    () => getVisibleDropdownOptions(dropdowns.employmentTypes),
    [dropdowns.employmentTypes]
  );
  const visibleExperienceLevels = useMemo(
    () => getVisibleDropdownOptions(dropdowns.experienceLevels),
    [dropdowns.experienceLevels]
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, tabSyncNonce]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const h = window.location.hash;
    if (h === '#career-inbox') setActiveTab('inbox');
    else if (h === '#career-saved') setActiveTab('saved');
    else if (h === '#career-alerts') setActiveTab('alerts');
  }, []);

  const refreshEmailActivity = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const [logs, status, previews] = await Promise.all([
        fetchEmailNotificationsForUser(user.uid, 'JOB_SEEKER'),
        fetchEmailNotificationServiceStatus(),
        fetchServerOutboxPreviews(),
      ]);
      setEmailLogs(logs);
      setEmailStatus(status);
      setOutboxPreviews(previews.filter((p) => p.candidateUid === user.uid));
    } catch {
      // Non-blocking
    }
  }, [user?.uid]);

  const loadWorkspace = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    try {
      const [publishedJobs, mySavedJobs, myAlerts] = await Promise.all([
        fetchPublishedJobs(),
        fetchSavedJobs(user.uid),
        fetchSavedSearches(user.uid),
      ]);

      setJobs(publishedJobs);
      setSavedJobs(mySavedJobs);
      setNoteDrafts(
        Object.fromEntries(mySavedJobs.map((item) => [item.id, item.note ?? '']))
      );
      setAlerts(myAlerts);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Load Warning' : 'تنبيه التحميل',
        message:
          err instanceof Error
            ? err.message
            : lang === 'en'
              ? 'Some career records could not be refreshed.'
              : 'تعذر تحديث بعض بيانات الحساب.',
      });
    } finally {
      setLoading(false);
    }
    void refreshEmailActivity();
  }, [user?.uid, lang, onPushToast, refreshEmailActivity]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsubApps = subscribeMyApplications(user.uid, (myApps) => {
      setApplications(myApps);
    });
    const unsubInvites = subscribeCandidateInvitations(user.uid, (myInvites) => {
      setInvitations(myInvites);
    });
    const unsubThreads = subscribeMyMessageThreads(user.uid, 'JOB_SEEKER', (myThreads) => {
      setThreads(myThreads);
      setActiveThread((prev) => {
        if (prev) {
          const updated = myThreads.find((t) => t.id === prev.id);
          if (updated) return updated;
        }
        return myThreads[0] ?? null;
      });
    });

    return () => {
      unsubApps();
      unsubInvites();
      unsubThreads();
    };
  }, [user?.uid]);

  useEffect(() => {
    const onUpdated = () => {
      void refreshEmailActivity();
    };
    window.addEventListener('buildhire:notifications-updated', onUpdated);
    return () => window.removeEventListener('buildhire:notifications-updated', onUpdated);
  }, [refreshEmailActivity]);

  useEffect(() => {
    if (!activeThread?.id) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    const unsub = subscribeThreadMessages(activeThread.id, (list) => {
      setMessages(list);
      setLoadingMessages(false);
    });
    return () => {
      unsub();
    };
  }, [activeThread?.id]);

  useEffect(() => {
    if (!activeThread?.id || activeTab !== 'inbox') return;
    if ((activeThread.candidateUnreadCount ?? 0) > 0) {
      void markThreadAsRead(activeThread.id, 'CANDIDATE');
    }
  }, [activeThread?.id, activeThread?.candidateUnreadCount, activeTab]);

  const jobById = useMemo(() => {
    const map = new Map<string, JobDoc>();
    for (const j of jobs) map.set(j.id, j);
    return map;
  }, [jobs]);

  const appliedJobIds = useMemo(
    () => new Set(applications.map((a) => a.jobId)),
    [applications]
  );

  const savedJobIdSet = useMemo(
    () => new Set(savedJobs.map((s) => s.jobId)),
    [savedJobs]
  );

  // KPIs for Applications Tracker
  const applicationStats = useMemo(() => {
    const total = applications.length;
    const activeReviews = applications.filter(
      (a) => a.status === 'UNDER_REVIEW' || a.status === 'INTERVIEW'
    ).length;
    const advanced = applications.filter(
      (a) => a.status === 'SHORTLISTED' || a.status === 'HIRED'
    ).length;
    const progressed = applications.filter((a) => a.status !== 'SUBMITTED').length;
    const responseRate = total > 0 ? Math.round((progressed / total) * 100) : 0;
    return { total, activeReviews, advanced, responseRate };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = appKeyword.trim().toLowerCase();
    return applications.filter((app) => {
      if (appStageFilter !== 'ALL' && app.status !== appStageFilter) return false;
      if (q) {
        const hay = `${app.jobTitle} ${app.companyName} ${app.coverNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, appKeyword, appStageFilter]);

  const pendingInvitationsCount = useMemo(
    () => invitations.filter((inv) => inv.status === 'PENDING').length,
    [invitations]
  );

  const unreadMessagesCount = useMemo(
    () => threads.reduce((acc, t) => acc + (t.candidateUnreadCount ?? 0), 0),
    [threads]
  );

  const handleOpenOrStartThread = async (params: {
    employerUid: string;
    employerName: string;
    companyName: string;
    jobId: string;
    jobTitle: string;
    triggerKey: string;
  }) => {
    if (!user?.uid) return;
    setOpeningThreadId(params.triggerKey);
    try {
      const existing = threads.find(
        (t) => t.jobId === params.jobId && t.employerUid === params.employerUid
      );
      if (existing) {
        setActiveThread(existing);
        setActiveTab('inbox');
        return;
      }

      const thread = await createOrOpenMessageThread({
        employerUid: params.employerUid,
        employerName: params.employerName || params.companyName,
        companyName: params.companyName,
        candidateUid: user.uid,
        candidateName: userDoc?.displayName || user.displayName || user.email || 'Candidate',
        jobId: params.jobId,
        jobTitle: params.jobTitle,
        actorUid: user.uid,
        actorName: userDoc?.displayName || user.displayName || 'Candidate',
        actorRole: effectiveRole ?? 'JOB_SEEKER',
      });
      setThreads((prev) =>
        prev.some((t) => t.id === thread.id) ? prev : [thread, ...prev]
      );
      setActiveThread(thread);
      setActiveTab('inbox');
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Unable to open thread' : 'تعذر فتح المحادثة',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setOpeningThreadId(null);
    }
  };

  const handleWithdrawApplication = async (applicationId: string) => {
    setWithdrawingId(applicationId);
    try {
      await withdrawMyApplication(applicationId);
      setApplications((prev) => prev.filter((a) => a.id !== applicationId));
      setConfirmWithdrawId(null);
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Application withdrawn' : 'تم سحب الطلب',
        message:
          lang === 'en'
            ? 'Your application was removed before employer review.'
            : 'تمت إزالة طلب التقديم بنجاح.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Withdraw failed' : 'تعذر سحب الطلب',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setWithdrawingId(null);
    }
  };

  const handleRespondInvite = async (
    invitationId: string,
    status: 'ACCEPTED' | 'DECLINED'
  ) => {
    setRespondingInviteId(invitationId);
    try {
      await respondToInvitation(invitationId, status);
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === invitationId ? { ...inv, status } : inv))
      );
      onPushToast({
        tone: status === 'ACCEPTED' ? 'success' : 'info',
        title:
          status === 'ACCEPTED'
            ? lang === 'en'
              ? 'Invitation Accepted'
              : 'تم قبول الدعوة'
            : lang === 'en'
              ? 'Invitation Declined'
              : 'تم رفض الدعوة',
        message:
          status === 'ACCEPTED'
            ? lang === 'en'
              ? 'You can now message the hiring manager directly below.'
              : 'يمكنك الآن مراسلة مسؤول التوظيف مباشرة أدناه.'
            : lang === 'en'
              ? 'Response recorded.'
              : 'تم تسجيل ردك.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Update Failed' : 'فشل التحديث',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setRespondingInviteId(null);
    }
  };

  const handleSendMessage = async () => {
    if (!user?.uid || !activeThread || !composer.trim()) return;
    setSendingMessage(true);
    try {
      await sendThreadMessage({
        threadId: activeThread.id,
        senderUid: user.uid,
        senderName: userDoc?.displayName || user.displayName || 'Candidate',
        senderRole: effectiveRole ?? 'JOB_SEEKER',
        body: composer,
        thread: activeThread,
      });
      setComposer('');
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Message failed' : 'فشل الإرسال',
        message: err instanceof Error ? err.message : 'Unable to send reply.',
      });
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSaveJobNote = async (savedId: string) => {
    const draft = (noteDrafts[savedId] ?? '').trim();
    setSavingNoteId(savedId);
    try {
      await updateSavedJobNote(savedId, draft);
      setSavedJobs((prev) =>
        prev.map((s) => (s.id === savedId ? { ...s, note: draft } : s))
      );
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Note saved' : 'تم حفظ الملاحظة',
        message:
          lang === 'en'
            ? 'Your bookmark note was updated.'
            : 'تم تحديث ملاحظتك على الوظيفة المحفوظة.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Note save failed' : 'تعذر حفظ الملاحظة',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleRemoveSavedJob = async (savedId: string) => {
    setRemovingSavedId(savedId);
    try {
      await removeSavedJobById(savedId);
      setSavedJobs((prev) => prev.filter((s) => s.id !== savedId));
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Removed from saved jobs' : 'تمت الإزالة من المحفوظات',
        message: lang === 'en' ? 'Bookmark removed.' : 'تم حذف الوظيفة من قائمة المحفوظات.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Remove failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setRemovingSavedId(null);
    }
  };

  const handleBookmarkJob = async (job: JobDoc) => {
    if (!user?.uid) return;
    try {
      if (savedJobIdSet.has(job.id)) {
        const target = savedJobs.find((s) => s.jobId === job.id);
        if (target) {
          await removeSavedJobById(target.id);
          setSavedJobs((prev) => prev.filter((s) => s.id !== target.id));
        }
        onPushToast({
          tone: 'info',
          title: lang === 'en' ? 'Bookmark removed' : 'تمت الإزالة',
          message: job.title,
        });
      } else {
        const created = await saveJobBookmark(user.uid, job);
        setSavedJobs((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
        setNoteDrafts((prev) => ({ ...prev, [created.id]: created.note ?? '' }));
        onPushToast({
          tone: 'success',
          title: lang === 'en' ? 'Job bookmarked' : 'تم حفظ الوظيفة',
          message: job.title,
        });
      }
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bookmark error' : 'خطأ في الحفظ',
        message: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const resetAlertForm = () => {
    setEditingAlertId(null);
    setAlertName('');
    setAlertCategory('ALL');
    setAlertCity('ALL');
    setAlertMinSalary('');
    setAlertKeyword('');
    setAlertEmploymentType('ALL');
    setAlertExperienceLevel('ALL');
    setAlertAccommodationOnly(false);
    setAlertEmailEnabled(true);
  };

  const startEditAlert = (alert: SavedSearchDoc) => {
    setEditingAlertId(alert.id);
    setAlertName(alert.name);
    setAlertCategory(alert.categorySlug || 'ALL');
    setAlertCity(alert.city || 'ALL');
    setAlertMinSalary(alert.minSalary ? String(alert.minSalary) : '');
    setAlertKeyword(alert.keyword || '');
    setAlertEmploymentType(alert.employmentType || 'ALL');
    setAlertExperienceLevel(alert.experienceLevel || 'ALL');
    setAlertAccommodationOnly(Boolean(alert.accommodationOnly));
    setAlertEmailEnabled(Boolean(alert.emailAlerts));
  };

  const handleSubmitAlertForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;

    const minSalNum = Math.max(0, Math.round(Number(alertMinSalary) || 0));
    const catLabel =
      alertCategory !== 'ALL'
        ? getDropdownOptionLabel(dropdowns.categories, alertCategory, lang)
        : lang === 'en'
          ? 'All Specializations'
          : 'كل التخصصات';
    const cityLabel =
      alertCity !== 'ALL'
        ? getDropdownOptionLabel(
            dropdowns.cities,
            alertCity,
            lang,
            getEgyptCityLabel(alertCity, lang)
          )
        : lang === 'en'
          ? 'All Egypt Cities'
          : 'كل مدن مصر';
    const resolvedName =
      alertName.trim() || `${catLabel} · ${cityLabel}${minSalNum > 0 ? ` · ${minSalNum.toLocaleString()}+ L.E.` : ''}`;

    setSavingAlert(true);
    try {
      if (editingAlertId) {
        const patch = {
          name: resolvedName,
          keyword: alertKeyword.trim(),
          categorySlug: alertCategory,
          city: alertCity === 'ALL' ? '' : alertCity,
          minSalary: minSalNum,
          employmentType: alertEmploymentType,
          experienceLevel: alertExperienceLevel,
          accommodationOnly: alertAccommodationOnly,
          emailAlerts: alertEmailEnabled,
        };
        await updateSavedSearchAlert(editingAlertId, patch);
        setAlerts((prev) =>
          prev.map((a) => (a.id === editingAlertId ? { ...a, ...patch } : a))
        );
        onPushToast({
          tone: 'success',
          title: lang === 'en' ? 'Job alert updated' : 'تم تحديث تنبيه الوظائف',
          message: resolvedName,
        });
        resetAlertForm();
      } else {
        const created = await createSavedSearch(user.uid, {
          name: resolvedName,
          keyword: alertKeyword.trim(),
          categorySlug: alertCategory,
          country: 'EG',
          city: alertCity === 'ALL' ? undefined : alertCity,
          minSalary: minSalNum > 0 ? minSalNum : undefined,
          employmentType: alertEmploymentType,
          experienceLevel: alertExperienceLevel,
          accommodationOnly: alertAccommodationOnly,
          emailAlerts: alertEmailEnabled,
        });
        setAlerts((prev) => [created, ...prev]);
        setExpandedAlertId(created.id);
        onPushToast({
          tone: 'success',
          title: lang === 'en' ? 'Job alert created' : 'تم إنشاء تنبيه الوظائف',
          message: resolvedName,
        });
        resetAlertForm();
      }
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Alert save failed' : 'فشل حفظ التنبيه',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingAlert(false);
    }
  };

  const handleToggleAlertEmail = async (alert: SavedSearchDoc, next: boolean) => {
    try {
      await toggleSavedSearchAlert(alert.id, next);
      setAlerts((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, emailAlerts: next } : a))
      );
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Toggle failed' : 'تعذر التحديث',
        message: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleDeleteAlert = async (alertId: string) => {
    try {
      await deleteSavedSearch(alertId);
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      if (editingAlertId === alertId) resetAlertForm();
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Job alert deleted' : 'تم حذف التنبيه',
        message: lang === 'en' ? 'Alert removed.' : 'تمت إزالة تنبيه الوظائف.',
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'تعذر الحذف',
        message: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleSendInstantDigest = async (alert: SavedSearchDoc, matchedJobs: JobDoc[]) => {
    if (matchedJobs.length === 0) {
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'No open roles matched' : 'لا توجد وظائف مطابقة حالياً',
        message:
          lang === 'en'
            ? 'Broaden your specialization, city, or minimum salary filter to include roles.'
            : 'قم بتوسيع التخصص أو المدينة أو الحد الأدنى للراتب لمطابقة وظائف متاحة.',
      });
      return;
    }

    setSendingDigestAlertId(alert.id);
    try {
      const catLabel =
        alert.categorySlug && alert.categorySlug !== 'ALL'
          ? getDropdownOptionLabel(dropdowns.categories, alert.categorySlug, lang)
          : undefined;
      const cityLabel =
        alert.city && alert.city !== 'ALL'
          ? getDropdownOptionLabel(
              dropdowns.cities,
              alert.city,
              lang,
              getEgyptCityLabel(alert.city, lang)
            )
          : undefined;

      const resp = await sendInstantJobAlertDigestViaApi({
        candidateName: userDoc?.displayName || user?.displayName || 'Candidate',
        alertName: alert.name,
        categoryLabel: catLabel,
        cityLabel,
        minSalary: alert.minSalary,
        locale: lang,
        jobs: matchedJobs.slice(0, 10).map((j) => ({
          id: j.id,
          title: j.title,
          companyName: j.companyName,
          siteLocation: getDropdownOptionLabel(
            dropdowns.cities,
            j.siteLocation,
            lang,
            getEgyptCityLabel(j.siteLocation, lang)
          ),
          salaryMin: j.salaryMin,
          salaryMax: j.salaryMax,
          salaryCurrency: j.salaryCurrency || 'L.E.',
          includeMonthlyPackage: j.includeMonthlyPackage !== false,
          noticePeriod: j.noticePeriod,
        })),
      });

      if (!resp.ok || !resp.result) {
        onPushToast({
          tone: 'warning',
          title: lang === 'en' ? 'Digest failed' : 'تعذر إرسال التنبيه',
          message: resp.error || 'Error',
        });
        return;
      }

      window.dispatchEvent(new CustomEvent('buildhire:notifications-updated'));
      void refreshEmailActivity();
      onPushToast({
        tone: 'success',
        title:
          resp.result.deliveryStatus === 'DELIVERED'
            ? lang === 'en'
              ? 'Job Alert Email Sent'
              : 'تم إرسال تنبيه الوظائف لبريدك'
            : lang === 'en'
              ? 'Job Alert Digest Ready in Inbox'
              : 'تم حفظ ملخص التنبيه في صندوق الصادر',
        message: `${matchedJobs.slice(0, 10).length} ${
          lang === 'en' ? 'matching jobs included' : 'وظائف مطابقة مرفقة'
        }`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Digest failed' : 'تعذر إرسال التنبيه',
        message: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSendingDigestAlertId(null);
    }
  };

  const tabs: Array<{
    id: CareerHubTab;
    labelEn: string;
    labelAr: string;
    count: number;
    icon: typeof Briefcase;
  }> = [
    {
      id: 'applications',
      labelEn: 'My Applications',
      labelAr: 'طلباتي المقدمة',
      count: applications.length,
      icon: Briefcase,
    },
    {
      id: 'inbox',
      labelEn: 'Invitations & Inbox',
      labelAr: 'الدعوات والرسائل',
      count: pendingInvitationsCount + unreadMessagesCount,
      icon: Inbox,
    },
    {
      id: 'saved',
      labelEn: 'Saved Jobs',
      labelAr: 'الوظائف المحفوظة',
      count: savedJobs.length,
      icon: Bookmark,
    },
    {
      id: 'alerts',
      labelEn: 'Job Alerts',
      labelAr: 'تنبيهات الوظائف',
      count: alerts.length,
      icon: BellRing,
    },
  ];

  return (
    <div id="career-hub" className="space-y-8">
      {/* Top Action & Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Job Seeker Career Hub sections' : 'أقسام مركز الباحث عن عمل'}
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-secondary p-1"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{lang === 'en' ? tab.labelEn : tab.labelAr}</span>
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void loadWorkspace()}
            className="whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{lang === 'en' ? 'Sync Hub' : 'تحديث المركز'}</span>
          </Button>
          <Button
            size="sm"
            onClick={() => onOpenJobWorkspace()}
            className="whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Browse Jobs' : 'تصفح الوظائف'}</span>
          </Button>
        </div>
      </div>

      {/* TAB 1: MY APPLICATIONS TRACKER */}
      {activeTab === 'applications' && (
        <section id="career-applications" className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                {applicationStats.total}
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {lang === 'en' ? 'Submitted Applications' : 'إجمالي الطلبات المقدمة'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-2xl font-semibold tabular-nums text-primary">
                {applicationStats.activeReviews}
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {lang === 'en' ? 'Under Review & Interview' : 'قيد المراجعة والمقابلة'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {applicationStats.advanced}
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {lang === 'en' ? 'Shortlisted & Hired' : 'القائمة المختصرة والتعيين'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                {applicationStats.responseRate}%
              </p>
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {lang === 'en' ? 'Employer Review Rate' : 'معدل استجابة أصحاب العمل'}
              </p>
            </div>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>
                    {lang === 'en' ? 'Live Application Timeline Tracker' : 'متتبع مراحل التقديم المباشر'}
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Follow every application stage from initial submission through technical review, shortlist, interview, and final decision.'
                      : 'تابع كل طلب توظيف خطوة بخطوة من التقديم وحتى المراجعة والمقابلة والقرار النهائي.'}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    inputSize="sm"
                    className="w-56"
                    value={appKeyword}
                    onChange={(e) => setAppKeyword(e.target.value)}
                    placeholder={lang === 'en' ? 'Search job or company...' : 'ابحث بالوظيفة أو الشركة...'}
                  />
                  <Select
                    inputSize="sm"
                    className="w-44"
                    value={appStageFilter}
                    onChange={(e) => setAppStageFilter(e.target.value)}
                  >
                    <option value="ALL">{lang === 'en' ? 'All Stages' : 'جميع المراحل'}</option>
                    <option value="SUBMITTED">{lang === 'en' ? 'Submitted' : 'تم التقديم'}</option>
                    <option value="UNDER_REVIEW">{lang === 'en' ? 'Under Review' : 'قيد المراجعة'}</option>
                    <option value="SHORTLISTED">{lang === 'en' ? 'Shortlisted' : 'القائمة المختصرة'}</option>
                    <option value="INTERVIEW">{lang === 'en' ? 'Interview' : 'المقابلة'}</option>
                    <option value="HIRED">{lang === 'en' ? 'Hired' : 'تم التعيين'}</option>
                    <option value="REJECTED">{lang === 'en' ? 'Not Selected' : 'غير مقبول'}</option>
                  </Select>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {loading ? (
                <div className="space-y-3">
                  {[1, 2].map((n) => (
                    <Skeleton key={n} className="h-36 w-full" />
                  ))}
                </div>
              ) : filteredApplications.length === 0 ? (
                <EmptyState
                  icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
                  title={
                    applications.length === 0
                      ? lang === 'en'
                        ? 'No job applications submitted yet'
                        : 'لم تقدّم على أي وظيفة بعد'
                      : lang === 'en'
                        ? 'No applications match this filter'
                        : 'لا توجد طلبات مطابقة للتصفية'
                  }
                  description={
                    applications.length === 0
                      ? lang === 'en'
                        ? 'Explore live construction and engineering openings to submit your first application.'
                        : 'تصفح فرص الإنشاءات والهندسة المتاحة لإرسال أول طلب توظيف.'
                      : lang === 'en'
                        ? 'Clear your search or stage filter above to see all submitted applications.'
                        : 'أعد ضبط البحث أو تصفية المراحل لعرض جميع الطلبات.'
                  }
                  action={
                    applications.length === 0 ? (
                      <Button size="sm" onClick={() => onOpenJobWorkspace()}>
                        <span>{lang === 'en' ? 'Find Open Roles' : 'استكشف الوظائف'}</span>
                        <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAppKeyword('');
                          setAppStageFilter('ALL');
                        }}
                      >
                        {lang === 'en' ? 'Reset Filters' : 'إعادة ضبط'}
                      </Button>
                    )
                  }
                />
              ) : (
                <div className="space-y-4">
                  {filteredApplications.map((app) => {
                    const timeline = getApplicationTimelineState(app.status, lang);
                    const linkedJob = jobById.get(app.jobId);
                    const isConfirmingWithdraw = confirmWithdrawId === app.id;
                    const createdLabel = app.createdAt?.toDate
                      ? app.createdAt.toDate().toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')
                      : lang === 'en'
                        ? 'Recent'
                        : 'حديث';

                    return (
                      <div
                        key={app.id}
                        className="space-y-4 rounded-xl border border-border bg-card p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-semibold text-foreground">
                                {app.jobTitle}
                              </h3>
                              <StatusMarker tone={timeline.tone}>{timeline.stageLabel}</StatusMarker>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">{app.companyName}</span>
                              {linkedJob && (
                                <>
                                  {' · '}
                                  {getDropdownOptionLabel(
                                    dropdowns.cities,
                                    linkedJob.siteLocation,
                                    lang,
                                    getEgyptCityLabel(linkedJob.siteLocation, lang)
                                  )}
                                </>
                              )}
                              {' · '}
                              <span className="font-mono tabular-nums">
                                {lang === 'en' ? 'Expected' : 'المتوقع'}:{' '}
                                {app.expectedSalary.toLocaleString()} {linkedJob?.salaryCurrency || 'L.E.'}
                              </span>
                              {' · '}
                              <span className="font-mono tabular-nums">{createdLabel}</span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onOpenJobWorkspace(app.jobId)}
                              className="whitespace-nowrap shrink-0"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{lang === 'en' ? 'View Job' : 'عرض الوظيفة'}</span>
                            </Button>

                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={openingThreadId === `app_${app.id}`}
                              onClick={() =>
                                void handleOpenOrStartThread({
                                  employerUid: app.jobOwnerUid,
                                  employerName: app.companyName,
                                  companyName: app.companyName,
                                  jobId: app.jobId,
                                  jobTitle: app.jobTitle,
                                  triggerKey: `app_${app.id}`,
                                })
                              }
                              className="whitespace-nowrap shrink-0"
                            >
                              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {lang === 'en' ? 'Message Employer' : 'مراسلة الشركة'}
                              </span>
                            </Button>

                            {timeline.canWithdraw && !isConfirmingWithdraw && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmWithdrawId(app.id)}
                                className="whitespace-nowrap shrink-0 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{lang === 'en' ? 'Withdraw' : 'سحب الطلب'}</span>
                              </Button>
                            )}
                          </div>
                        </div>

                        {isConfirmingWithdraw && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/80 px-4 py-2.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200">
                            <span>
                              {lang === 'en'
                                ? 'Confirm withdrawing this submitted application? You can re-apply later while the role stays open.'
                                : 'تأكيد سحب طلب التقديم؟ يمكنك التقديم مجدداً لاحقاً ما دامت الوظيفة متاحة.'}
                            </span>
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={withdrawingId === app.id}
                                onClick={() => setConfirmWithdrawId(null)}
                              >
                                {lang === 'en' ? 'Cancel' : 'إلغاء'}
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                disabled={withdrawingId === app.id}
                                onClick={() => void handleWithdrawApplication(app.id)}
                              >
                                {withdrawingId === app.id
                                  ? lang === 'en'
                                    ? 'Withdrawing...'
                                    : 'جاري السحب...'
                                  : lang === 'en'
                                    ? 'Confirm Withdraw'
                                    : 'تأكيد السحب'}
                              </Button>
                            </div>
                          </div>
                        )}

                        {/* 5-Stage Progression Timeline */}
                        <div className="space-y-2 border-t border-border pt-3.5">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                            {APPLICATION_TIMELINE_STEPS.map((step, idx) => {
                              const isDecisionStep = idx === APPLICATION_TIMELINE_STEPS.length - 1;
                              const isCompleted = idx < timeline.currentStepIndex || (isDecisionStep && timeline.isHired);
                              const isCurrent = idx === timeline.currentStepIndex && !timeline.isHired && !timeline.isRejected;
                              const isFailedDecision = isDecisionStep && timeline.isRejected;

                              return (
                                <div
                                  key={step.key}
                                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                                    isFailedDecision
                                      ? 'border-red-200 bg-red-50/70 text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
                                      : isCompleted
                                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                                        : isCurrent
                                          ? 'border-primary bg-primary/10 font-semibold text-foreground'
                                          : 'border-border bg-secondary/25 text-muted-foreground'
                                  }`}
                                >
                                  {isFailedDecision ? (
                                    <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
                                  ) : isCompleted ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                  ) : (
                                    <span
                                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold tabular-nums ${
                                        isCurrent
                                          ? 'bg-primary text-primary-foreground'
                                          : 'bg-secondary text-muted-foreground'
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                  )}
                                  <span className="truncate">
                                    {isDecisionStep && timeline.isRejected
                                      ? lang === 'en'
                                        ? 'Not Selected'
                                        : 'غير مقبول'
                                      : isDecisionStep && timeline.isHired
                                        ? lang === 'en'
                                          ? 'Hired'
                                          : 'تم التعيين'
                                        : step.label[lang]}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                          <p className="text-xs text-muted-foreground">{timeline.stageSummary}</p>
                        </div>

                        {(app.coverNote || app.screeningAnswer) && (
                          <div className="grid grid-cols-1 gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground md:grid-cols-2">
                            {app.coverNote && (
                              <p className="line-clamp-2">
                                <strong className="font-medium text-foreground">
                                  {lang === 'en' ? 'Cover Note: ' : 'ملاحظة التقديم: '}
                                </strong>
                                {app.coverNote}
                              </p>
                            )}
                            {app.screeningAnswer && (
                              <p className="line-clamp-2">
                                <strong className="font-medium text-foreground">
                                  {lang === 'en' ? 'Screening Answer: ' : 'إجابة الفرز: '}
                                </strong>
                                {app.screeningAnswer}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* TAB 2: JOB INVITATIONS & CANDIDATE INBOX */}
      {activeTab === 'inbox' && (
        <section id="career-inbox" className="space-y-6">
          {/* Employer Job Invitations */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>
                      {lang === 'en' ? 'Employer Job Invitations' : 'دعوات التقديم الواردة من الشركات'}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Contractors and engineering offices inviting you directly to apply or interview.'
                      : 'دعوات مباشرة من شركات المقاولات والمكاتب الهندسية للتقديم أو المقابلة.'}
                  </CardDescription>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {invitations.length} {lang === 'en' ? 'invitations' : 'دعوة'}
                </span>
              </div>
            </CardHeader>

            <CardContent>
              {loading ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                </div>
              ) : invitations.length === 0 ? (
                <EmptyState
                  icon={<Mail className="h-5 w-5" aria-hidden="true" />}
                  title={
                    lang === 'en' ? 'No job invitations received yet' : 'لا توجد دعوات تقديم واردة بعد'
                  }
                  description={
                    lang === 'en'
                      ? 'Keep your skills, safety certifications, and resume visibility active so verified employers can invite you.'
                      : 'حافظ على تحديث مهاراتك وشهادات السلامة وظهور ملفك ليتمكن أصحاب العمل من دعوتك.'
                  }
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {invitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-secondary/25 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-display text-sm font-semibold text-foreground">
                            {inv.jobTitle}
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            {inv.companyName} · {inv.employerName}
                          </p>
                        </div>
                        <StatusMarker
                          tone={
                            inv.status === 'ACCEPTED'
                              ? 'verified'
                              : inv.status === 'DECLINED'
                                ? 'danger'
                                : 'urgent'
                          }
                        >
                          {inv.status}
                        </StatusMarker>
                      </div>

                      <p className="text-xs leading-relaxed text-foreground">{inv.message}</p>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                        {inv.status === 'PENDING' && (
                          <>
                            <Button
                              size="sm"
                              disabled={respondingInviteId === inv.id}
                              onClick={() => void handleRespondInvite(inv.id, 'ACCEPTED')}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{lang === 'en' ? 'Accept Invite' : 'قبول الدعوة'}</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={respondingInviteId === inv.id}
                              onClick={() => void handleRespondInvite(inv.id, 'DECLINED')}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{lang === 'en' ? 'Decline' : 'رفض'}</span>
                            </Button>
                          </>
                        )}

                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={openingThreadId === `inv_${inv.id}`}
                          onClick={() =>
                            void handleOpenOrStartThread({
                              employerUid: inv.employerUid,
                              employerName: inv.employerName,
                              companyName: inv.companyName,
                              jobId: inv.jobId,
                              jobTitle: inv.jobTitle,
                              triggerKey: `inv_${inv.id}`,
                            })
                          }
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Message Employer' : 'مراسلة الشركة'}</span>
                        </Button>

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onOpenJobWorkspace(inv.jobId)}
                        >
                          <span>{lang === 'en' ? 'View Job' : 'عرض الوظيفة'}</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Direct Candidate Conversations */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-4">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Candidate Conversations' : 'محادثات المرشح'}</span>
                  </CardTitle>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {threads.length}
                  </span>
                </div>
                <CardDescription>
                  {lang === 'en'
                    ? 'Private threads with hiring teams for your applications and invitations.'
                    : 'محادثات خاصة مع مسؤولي التوظيف للطلبات والدعوات الخاصة بك.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-2">
                {threads.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                    {lang === 'en'
                      ? 'No direct employer messages yet. Click "Message Employer" on any submitted application or invitation.'
                      : 'لا توجد محادثات بعد. اضغط "مراسلة الشركة" من أي طلب تقديم أو دعوة.'}
                  </p>
                ) : (
                  threads.map((thread) => {
                    const isSelected = activeThread?.id === thread.id;
                    const unreadCount = thread.candidateUnreadCount ?? 0;
                    return (
                      <button
                        key={thread.id}
                        type="button"
                        onClick={() => setActiveThread(thread)}
                        className={`w-full rounded-lg border p-3 text-start transition-colors ${
                          isSelected
                            ? 'border-primary bg-primary/5'
                            : 'border-border bg-card hover:bg-secondary/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display text-sm font-semibold text-foreground">
                            {thread.companyName}
                          </p>
                          {unreadCount > 0 && (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 font-mono text-[10px] font-bold text-primary-foreground tabular-nums">
                              {unreadCount}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-primary">{thread.jobTitle}</p>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {thread.lastMessagePreview}
                        </p>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>
                  {activeThread
                    ? `${activeThread.companyName} · ${activeThread.jobTitle}`
                    : lang === 'en'
                      ? 'Select a Conversation'
                      : 'اختر محادثة'}
                </CardTitle>
                <CardDescription>
                  {activeThread
                    ? `${lang === 'en' ? 'Hiring Contact' : 'جهة التوظيف'}: ${activeThread.employerName}`
                    : lang === 'en'
                      ? 'Messages are verified exclusively for thread participants.'
                      : 'الرسائل محمية ومقتصرة على أطراف المحادثة فقط.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {!activeThread ? (
                  <div className="rounded-xl border border-dashed border-border bg-secondary/25 p-8 text-center text-xs text-muted-foreground">
                    {lang === 'en'
                      ? 'Choose a thread on the left or open one from My Applications or Invitations.'
                      : 'اختر محادثة من القائمة أو ابدأ محادثة من طلباتك أو دعواتك.'}
                  </div>
                ) : (
                  <>
                    <div className="max-h-[300px] space-y-2.5 overflow-y-auto rounded-xl border border-border bg-secondary/20 p-4">
                      {loadingMessages ? (
                        <p className="text-xs text-muted-foreground">
                          {lang === 'en' ? 'Loading messages...' : 'جاري تحميل الرسائل...'}
                        </p>
                      ) : messages.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {lang === 'en'
                            ? 'Start the conversation with the hiring manager below.'
                            : 'ابدأ المحادثة مع مسؤول التوظيف أدناه.'}
                        </p>
                      ) : (
                        messages.map((msg) => {
                          const isMine = msg.senderUid === user?.uid;
                          return (
                            <div
                              key={msg.id}
                              className={`max-w-[85%] rounded-lg border p-3 text-xs ${
                                isMine
                                  ? 'ms-auto border-primary/40 bg-primary/10 text-foreground'
                                  : 'me-auto border-border bg-card text-foreground'
                              }`}
                            >
                              <p className="font-semibold text-foreground">
                                {msg.senderName} ·{' '}
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {msg.senderRole}
                                </span>
                              </p>
                              <p className="mt-1 whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {CANDIDATE_QUICK_REPLIES[lang].map((reply) => (
                        <Button
                          key={reply}
                          size="sm"
                          variant="outline"
                          onClick={() => setComposer(reply)}
                        >
                          {reply}
                        </Button>
                      ))}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <Textarea
                        rows={2}
                        placeholder={
                          lang === 'en'
                            ? 'Reply regarding interview availability, expected package, or site mobilization...'
                            : 'اكتب ردك حول موعد المقابلة أو الراتب المتوقع أو الاستعداد للمباشرة...'
                        }
                        value={composer}
                        onChange={(e) => setComposer(e.target.value)}
                      />
                      <Button
                        disabled={sendingMessage || !composer.trim()}
                        onClick={() => void handleSendMessage()}
                        className="shrink-0"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Send Reply' : 'إرسال الرد'}</span>
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Candidate Email Updates & Job Alert Digests */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <MailCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>
                      {lang === 'en'
                        ? 'Candidate Email Updates & Alert Digests'
                        : 'تحديثات البريد الإلكتروني وملخصات التنبيهات'}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Stage updates, employer invitations, and job-alert emails delivered to your verified address.'
                      : 'تحديثات مراحل التوظيف ودعوات الشركات ورسائل تنبيهات الوظائف المرسلة لبريدك.'}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  {emailStatus && (
                    <StatusMarker tone={emailStatus.configured ? 'verified' : 'urgent'}>
                      {emailStatus.activeProvider}
                    </StatusMarker>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void refreshEmailActivity()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Refresh' : 'تحديث'}</span>
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {emailLogs.length === 0 && outboxPreviews.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {lang === 'en'
                    ? 'No candidate email updates recorded yet. Send an instant Job Alert Digest from the Job Alerts tab or wait for employer updates.'
                    : 'لا توجد تحديثات بريد مسجلة بعد. يمكنك إرسال ملخص فوري من تبويب تنبيهات الوظائف.'}
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {outboxPreviews.map((preview) => (
                    <div
                      key={preview.id}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-secondary/25 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate font-display text-sm font-semibold text-foreground">
                            {preview.subject}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {preview.companyName}
                            {preview.recipientEmail
                              ? ` · ${maskEmailAddress(preview.recipientEmail)}`
                              : ''}
                          </p>
                        </div>
                        <StatusMarker
                          tone={
                            preview.deliveryStatus === 'DELIVERED' ? 'verified' : 'featured'
                          }
                        >
                          {preview.deliveryStatus}
                        </StatusMarker>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {preview.previewText}
                      </p>
                      <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                        <span className="font-mono">
                          {preview.eventType} · {preview.provider}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActivePreview(preview)}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Preview Email' : 'معاينة البريد'}</span>
                        </Button>
                      </div>
                    </div>
                  ))}

                  {emailLogs
                    .filter(
                      (log) =>
                        !outboxPreviews.some(
                          (p) => p.jobId === log.jobId && p.subject === log.subject
                        )
                    )
                    .map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-secondary/20 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-display text-sm font-semibold text-foreground">
                              {log.subject}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {log.companyName} · {log.jobTitle}
                            </p>
                          </div>
                          <StatusMarker
                            tone={
                              log.deliveryStatus === 'DELIVERED'
                                ? 'verified'
                                : log.deliveryStatus === 'OUTBOX_SIMULATED'
                                  ? 'featured'
                                  : 'neutral'
                            }
                          >
                            {log.deliveryStatus}
                          </StatusMarker>
                        </div>
                        <p className="text-xs text-muted-foreground">{log.previewText}</p>
                      </div>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* TAB 3: SAVED JOBS */}
      {activeTab === 'saved' && (
        <section id="career-saved" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Bookmark className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Bookmarked Construction & Engineering Roles' : 'الوظائف المحفوظة للمتابعة'}</span>
                  </CardTitle>
                  <CardDescription>
                    {lang === 'en'
                      ? 'Save promising openings from Home or Job Feed, keep private application prep notes, and apply anytime.'
                      : 'احفظ الوظائف المناسبة من الصفحة الرئيسية أو قائمة الوظائف وأضف ملاحظاتك الشخصية للتجهيز.'}
                  </CardDescription>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {savedJobs.length} {lang === 'en' ? 'saved' : 'محفوظة'}
                </span>
              </div>
            </CardHeader>

            <CardContent>
              {loading ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <Skeleton className="h-40 w-full" />
                  <Skeleton className="h-40 w-full" />
                </div>
              ) : savedJobs.length === 0 ? (
                <EmptyState
                  icon={<Bookmark className="h-5 w-5" aria-hidden="true" />}
                  title={lang === 'en' ? 'No saved jobs yet' : 'لا توجد وظائف محفوظة بعد'}
                  description={
                    lang === 'en'
                      ? 'Click the bookmark icon on any role in Home or Jobs & Sharing to shortlist it here.'
                      : 'اضغط على أيقونة الحفظ في أي وظيفة بالصفحة الرئيسية أو سوق الوظائف لإضافتها هنا.'
                  }
                  action={
                    <Button size="sm" onClick={() => onOpenJobWorkspace()}>
                      <span>{lang === 'en' ? 'Browse Open Roles' : 'تصفح الوظائف المتاحة'}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                    </Button>
                  }
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {savedJobs.map((saved) => {
                    const liveJob = jobById.get(saved.jobId);
                    const hasApplied = appliedJobIds.has(saved.jobId);
                    const cityLabel = getDropdownOptionLabel(
                      dropdowns.cities,
                      saved.siteLocation,
                      lang,
                      getEgyptCityLabel(saved.siteLocation, lang)
                    );
                    const catLabel = getDropdownOptionLabel(
                      dropdowns.categories,
                      saved.categorySlug,
                      lang
                    );

                    return (
                      <div
                        key={saved.id}
                        className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="font-display text-base font-semibold text-foreground">
                                {saved.jobTitle}
                              </h4>
                              <p className="text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  {saved.companyName}
                                </span>
                                {' · '}
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3" aria-hidden="true" />
                                  {cityLabel}
                                </span>
                                {' · '}
                                <span>{catLabel}</span>
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {hasApplied && (
                                <StatusMarker tone="verified">
                                  {lang === 'en' ? 'Applied' : 'تم التقديم'}
                                </StatusMarker>
                              )}
                              <StatusMarker tone={liveJob ? 'featured' : 'neutral'}>
                                {liveJob
                                  ? lang === 'en'
                                    ? 'Open'
                                    : 'متاحة'
                                  : lang === 'en'
                                    ? 'Check Status'
                                    : 'تحقق من الحالة'}
                              </StatusMarker>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span
                              className={
                                saved.includeMonthlyPackage === false
                                  ? 'font-medium text-muted-foreground'
                                  : 'font-mono font-semibold tabular-nums text-foreground'
                              }
                            >
                              {formatPackageDisclosureLabel(saved, lang, 'compact')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {getDropdownOptionLabel(
                                dropdowns.employmentTypes,
                                saved.employmentType,
                                lang
                              )}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {getDropdownOptionLabel(
                                dropdowns.experienceLevels,
                                saved.experienceLevel,
                                lang
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-border/70 pt-3">
                          <Label htmlFor={`note-${saved.id}`}>
                            {lang === 'en' ? 'Personal Prep Note' : 'ملاحظة شخصية للتجهيز'}
                          </Label>
                          <div className="flex gap-2">
                            <Input
                              id={`note-${saved.id}`}
                              inputSize="sm"
                              value={noteDrafts[saved.id] ?? ''}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({ ...prev, [saved.id]: e.target.value }))
                              }
                              placeholder={
                                lang === 'en'
                                  ? 'e.g. Attach NEBOSH cert, confirm site transport...'
                                  : 'مثال: إرفاق شهادة NEBOSH وتأكيد مواصلات الموقع...'
                              }
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={savingNoteId === saved.id}
                              onClick={() => void handleSaveJobNote(saved.id)}
                              className="shrink-0"
                            >
                              {savingNoteId === saved.id
                                ? lang === 'en'
                                  ? 'Saving...'
                                  : 'حفظ...'
                                : lang === 'en'
                                  ? 'Save Note'
                                  : 'حفظ'}
                            </Button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                          <Button
                            size="sm"
                            onClick={() => onOpenJobWorkspace(saved.jobId)}
                          >
                            <span>
                              {hasApplied
                                ? lang === 'en'
                                  ? 'View Application'
                                  : 'عرض الطلب'
                                : lang === 'en'
                                  ? 'Apply / View Job'
                                  : 'التقديم / عرض الوظيفة'}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                          </Button>

                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={removingSavedId === saved.id}
                            onClick={() => void handleRemoveSavedJob(saved.id)}
                            className="text-destructive hover:text-destructive"
                          >
                            <BookmarkX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{lang === 'en' ? 'Remove' : 'إزالة'}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* TAB 4: JOB ALERTS */}
      {activeTab === 'alerts' && (
        <section id="career-alerts" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Create / Edit Alert Form */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>
                    {editingAlertId
                      ? lang === 'en'
                        ? 'Edit Job Alert'
                        : 'تعديل تنبيه الوظائف'
                      : lang === 'en'
                        ? 'Create Job Alert Subscription'
                        : 'إنشاء تنبيه وظائف مخصص'}
                  </span>
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Match preferred specialization, Egypt city, and minimum monthly package in L.E., then trigger instant email alerts.'
                    : 'حدد التخصص والمدينة في مصر والحد الأدنى للراتب الشهري بالجنيه لاستلام تنبيهات بريدية فورية.'}
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={(e) => void handleSubmitAlertForm(e)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="alert-name">
                      {lang === 'en' ? 'Alert Name' : 'اسم التنبيه'}
                    </Label>
                    <Input
                      id="alert-name"
                      value={alertName}
                      onChange={(e) => setAlertName(e.target.value)}
                      placeholder={
                        lang === 'en'
                          ? 'e.g. New Capital Civil & BIM >= 25k'
                          : 'مثال: وظائف مهندس مدني العاصمة الإدارية'
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="alert-category">
                      {lang === 'en' ? 'Preferred Specialization' : 'التخصص المفضل'}
                    </Label>
                    <Select
                      id="alert-category"
                      value={alertCategory}
                      onChange={(e) => setAlertCategory(e.target.value)}
                    >
                      <option value="ALL">
                        {lang === 'en' ? 'All Specializations & Trades' : 'جميع التخصصات'}
                      </option>
                      {visibleCategories.map((c) => (
                        <option key={c.value} value={c.value}>
                          {lang === 'ar' ? c.labelAr : c.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="alert-city">
                        {lang === 'en' ? 'Preferred City (Egypt)' : 'المدينة المفضلة (مصر)'}
                      </Label>
                      <Select
                        id="alert-city"
                        value={alertCity}
                        onChange={(e) => setAlertCity(e.target.value)}
                      >
                        <option value="ALL">
                          {lang === 'en' ? 'All Egypt Cities' : 'كل مدن مصر'}
                        </option>
                        {visibleCities.map((c) => (
                          <option key={c.value} value={c.value}>
                            {lang === 'ar' ? c.labelAr : c.labelEn}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="alert-min-salary">
                        {lang === 'en' ? 'Minimum Package (L.E./mo)' : 'الحد الأدنى للراتب (ج.م)'}
                      </Label>
                      <Input
                        id="alert-min-salary"
                        type="number"
                        min={0}
                        step={500}
                        value={alertMinSalary}
                        onChange={(e) => setAlertMinSalary(e.target.value)}
                        placeholder="20000"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="alert-type">
                        {lang === 'en' ? 'Employment Type' : 'نوع التعاقد'}
                      </Label>
                      <Select
                        id="alert-type"
                        inputSize="sm"
                        value={alertEmploymentType}
                        onChange={(e) => setAlertEmploymentType(e.target.value)}
                      >
                        <option value="ALL">{lang === 'en' ? 'Any Contract' : 'الكل'}</option>
                        {visibleEmploymentTypes.map((t) => (
                          <option key={t.value} value={t.value}>
                            {lang === 'ar' ? t.labelAr : t.labelEn}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="alert-level">
                        {lang === 'en' ? 'Career Level' : 'المستوى الوظيفي'}
                      </Label>
                      <Select
                        id="alert-level"
                        inputSize="sm"
                        value={alertExperienceLevel}
                        onChange={(e) => setAlertExperienceLevel(e.target.value)}
                      >
                        <option value="ALL">{lang === 'en' ? 'Any Level' : 'الكل'}</option>
                        {visibleExperienceLevels.map((l) => (
                          <option key={l.value} value={l.value}>
                            {lang === 'ar' ? l.labelAr : l.labelEn}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="alert-keyword">
                      {lang === 'en' ? 'Optional Keyword / Credential' : 'كلمة مفتاحية أو شهادة (اختياري)'}
                    </Label>
                    <Input
                      id="alert-keyword"
                      value={alertKeyword}
                      onChange={(e) => setAlertKeyword(e.target.value)}
                      placeholder={
                        lang === 'en' ? 'e.g. Primavera, NEBOSH, Revit...' : 'مثال: بريمافيرا، NEBOSH، ريفيت...'
                      }
                    />
                  </div>

                  <div className="space-y-3 border-t border-border pt-3">
                    <Checkbox
                      id="alert-accommodation"
                      checked={alertAccommodationOnly}
                      onChange={setAlertAccommodationOnly}
                      label={lang === 'en' ? 'Site accommodation provided only' : 'يتضمن سكناً ميدانياً فقط'}
                    />
                    <div>
                      <Switch
                        id="alert-email-switch"
                        checked={alertEmailEnabled}
                        onChange={setAlertEmailEnabled}
                        label={
                          lang === 'en'
                            ? 'Subscribe to instant email alerts'
                            : 'تفعيل تنبيهات البريد الإلكتروني الفورية'
                        }
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button type="submit" disabled={savingAlert}>
                      {editingAlertId ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {savingAlert
                          ? lang === 'en'
                            ? 'Saving...'
                            : 'جاري الحفظ...'
                          : editingAlertId
                            ? lang === 'en'
                              ? 'Update Alert'
                              : 'حفظ التعديلات'
                            : lang === 'en'
                              ? 'Save Job Alert'
                              : 'حفظ تنبيه الوظائف'}
                      </span>
                    </Button>
                    {editingAlertId && (
                      <Button type="button" variant="ghost" onClick={resetAlertForm}>
                        {lang === 'en' ? 'Cancel Edit' : 'إلغاء التعديل'}
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Saved Alerts & Live Matching Jobs */}
            <div className="space-y-4 lg:col-span-7">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
                        <span>
                          {lang === 'en' ? 'Active Job Alerts & Live Matches' : 'تنبيهات الوظائف النشطة والمطابقات'}
                        </span>
                      </CardTitle>
                      <CardDescription>
                        {lang === 'en'
                          ? 'Inspect open roles matching each saved alert or send an instant digest to your verified email.'
                          : 'استعرض الوظائف المتاحة المطابقة لكل تنبيه أو أرسل ملخصاً فورياً إلى بريدك الإلكتروني.'}
                      </CardDescription>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {alerts.length} {lang === 'en' ? 'alerts' : 'تنبيهات'}
                    </span>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {loading ? (
                    <Skeleton className="h-36 w-full" />
                  ) : alerts.length === 0 ? (
                    <EmptyState
                      icon={<BellRing className="h-5 w-5" aria-hidden="true" />}
                      title={lang === 'en' ? 'No job alerts configured yet' : 'لم يتم إعداد تنبيهات وظائف بعد'}
                      description={
                        lang === 'en'
                          ? 'Use the form on the left to subscribe to alerts by specialization, Egypt city, and minimum package.'
                          : 'استخدم النموذج المجاور للاشتراك في تنبيهات الوظائف حسب التخصص والمدينة والراتب.'
                      }
                    />
                  ) : (
                    alerts.map((alert) => {
                      const matches = findMatchingJobsForAlert(jobs, alert);
                      const isExpanded = expandedAlertId === alert.id;
                      const catDisplay =
                        alert.categorySlug && alert.categorySlug !== 'ALL'
                          ? getDropdownOptionLabel(dropdowns.categories, alert.categorySlug, lang)
                          : lang === 'en'
                            ? 'All Tracks'
                            : 'كل التخصصات';
                      const cityDisplay =
                        alert.city && alert.city !== 'ALL'
                          ? getDropdownOptionLabel(
                              dropdowns.cities,
                              alert.city,
                              lang,
                              getEgyptCityLabel(alert.city, lang)
                            )
                          : lang === 'en'
                            ? 'All Egypt'
                            : 'كل مصر';

                      return (
                        <div
                          key={alert.id}
                          className="space-y-3 rounded-xl border border-border bg-card p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="font-display text-sm font-semibold text-foreground">
                                  {alert.name}
                                </h4>
                                <StatusMarker tone={matches.length > 0 ? 'verified' : 'neutral'}>
                                  {matches.length} {lang === 'en' ? 'matches' : 'مطابقة'}
                                </StatusMarker>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {catDisplay}
                                {' · '}
                                {cityDisplay}
                                {alert.minSalary && alert.minSalary > 0 ? (
                                  <>
                                    {' · '}
                                    <span className="font-mono tabular-nums text-foreground">
                                      ≥ {alert.minSalary.toLocaleString()} L.E.
                                    </span>
                                  </>
                                ) : null}
                                {alert.keyword ? ` · "${alert.keyword}"` : ''}
                              </p>
                            </div>

                            <Switch
                              id={`alert-sw-${alert.id}`}
                              checked={Boolean(alert.emailAlerts)}
                              onChange={(next) => void handleToggleAlertEmail(alert, next)}
                              label={lang === 'en' ? 'Email' : 'البريد'}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setExpandedAlertId(isExpanded ? null : alert.id)
                                }
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {isExpanded
                                    ? lang === 'en'
                                      ? 'Hide Matches'
                                      : 'إخفاء المطابقات'
                                    : lang === 'en'
                                      ? `Preview Matches (${matches.length})`
                                      : `معاينة المطابقات (${matches.length})`}
                                </span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                disabled={sendingDigestAlertId === alert.id}
                                onClick={() => void handleSendInstantDigest(alert, matches)}
                              >
                                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {sendingDigestAlertId === alert.id
                                    ? lang === 'en'
                                      ? 'Sending...'
                                      : 'جاري الإرسال...'
                                    : lang === 'en'
                                      ? 'Send Email Alert Now'
                                      : 'إرسال تنبيه فوري'}
                                </span>
                              </Button>
                            </div>

                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditAlert(alert)}
                                aria-label={lang === 'en' ? 'Edit alert' : 'تعديل التنبيه'}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleDeleteAlert(alert.id)}
                                aria-label={lang === 'en' ? 'Delete alert' : 'حذف التنبيه'}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="space-y-2 border-t border-border pt-3">
                              {matches.length === 0 ? (
                                <p className="text-xs text-muted-foreground">
                                  {lang === 'en'
                                    ? 'No currently published jobs meet all criteria for this alert.'
                                    : 'لا توجد وظائف منشورة حالياً تطابق جميع شروط هذا التنبيه.'}
                                </p>
                              ) : (
                                matches.slice(0, 5).map((job) => {
                                  const isSaved = savedJobIdSet.has(job.id);
                                  return (
                                    <div
                                      key={job.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/25 px-3.5 py-2.5 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-semibold text-foreground">{job.title}</p>
                                        <p className="text-muted-foreground">
                                          {job.companyName} ·{' '}
                                          {getDropdownOptionLabel(
                                            dropdowns.cities,
                                            job.siteLocation,
                                            lang,
                                            getEgyptCityLabel(job.siteLocation, lang)
                                          )}{' '}
                                          ·{' '}
                                          <span
                                            className={
                                              job.includeMonthlyPackage === false
                                                ? 'text-muted-foreground'
                                                : 'font-mono tabular-nums text-foreground'
                                            }
                                          >
                                            {formatPackageDisclosureLabel(job, lang, 'compact')}
                                          </span>
                                        </p>
                                      </div>

                                      <div className="flex items-center gap-1.5">
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => void handleBookmarkJob(job)}
                                          aria-label={
                                            isSaved
                                              ? lang === 'en'
                                                ? 'Remove bookmark'
                                                : 'إزالة الحفظ'
                                              : lang === 'en'
                                                ? 'Bookmark job'
                                                : 'حفظ الوظيفة'
                                          }
                                        >
                                          <Bookmark
                                            className={`h-3.5 w-3.5 ${
                                              isSaved ? 'fill-primary text-primary' : ''
                                            }`}
                                            aria-hidden="true"
                                          />
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => onOpenJobWorkspace(job.id)}
                                        >
                                          {lang === 'en' ? 'Inspect' : 'عرض'}
                                        </Button>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </section>
      )}

      {/* Sandboxed Email Digest / Notification Preview Modal */}
      {activePreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePreview.subject}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-foreground">
                  {activePreview.subject}
                </p>
                <p className="text-xs text-muted-foreground">
                  {activePreview.deliveryStatus} · {activePreview.provider}
                  {activePreview.recipientEmail
                    ? ` · ${maskEmailAddress(activePreview.recipientEmail)}`
                    : ''}
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setActivePreview(null)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex-1 overflow-auto bg-secondary/20 p-4">
              <iframe
                sandbox=""
                srcDoc={activePreview.htmlBody}
                title={activePreview.subject}
                className="h-[460px] w-full rounded-lg border border-border bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CareerHubWorkspace(props: CareerHubWorkspaceProps) {
  return (
    <ProtectedRoute
      lang={props.lang}
      allowedRoles={['JOB_SEEKER', 'ADMIN']}
      onRequestAuth={props.onJumpToAuth}
    >
      <CareerHubWorkspaceInner
        lang={props.lang}
        initialTab={props.initialTab}
        tabSyncNonce={props.tabSyncNonce}
        onPushToast={props.onPushToast}
        onOpenJobWorkspace={props.onOpenJobWorkspace}
      />
    </ProtectedRoute>
  );
}
