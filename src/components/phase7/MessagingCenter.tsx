import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Eye,
  Mail,
  MailCheck,
  MessageSquare,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import { useAuth } from '../../context/AuthContext';
import { maskEmailAddress } from '../../lib/emailTemplates';
import {
  fetchEmailNotificationsForUser,
  fetchEmailNotificationServiceStatus,
  fetchServerOutboxPreviews,
  type EmailNotificationLogDoc,
  type EmailProviderStatusResponse,
  type ServerOutboxPreviewItem,
} from '../../lib/notificationService';
import {
  markThreadAsRead,
  respondToInvitation,
  sendThreadMessage,
  subscribeCandidateInvitations,
  subscribeEmployerInvitations,
  subscribeMyMessageThreads,
  subscribeThreadMessages,
  type JobInvitationDoc,
  type MessageThreadDoc,
  type ThreadMessageDoc,
} from '../../lib/phase7Firestore';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import type { ToastItem } from '../ui/feedback-data';
import { Textarea } from '../ui/form-controls';

interface MessagingCenterProps {
  lang: Lang;
  activeThread: MessageThreadDoc | null;
  onSelectThread: (thread: MessageThreadDoc) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

const QUICK_REPLIES = {
  en: [
    'Please upload your latest OSHA / NEBOSH certificate scan.',
    'Are you available for a 20-minute technical call tomorrow?',
    'Project package includes camp accommodation and site transport.',
  ],
  ar: [
    'يرجى مشاركة نسخة محدثة من شهادة السلامة المهنية.',
    'هل أنت متاح لمكالمة فنية مدتها 20 دقيقة غداً؟',
    'يشمل العرض السكن الميداني والمواصلات للموقع.',
  ],
};

function MessagingCenterInner({
  lang,
  activeThread,
  onSelectThread,
  onPushToast,
}: {
  lang: Lang;
  activeThread: MessageThreadDoc | null;
  onSelectThread: (thread: MessageThreadDoc) => void;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const { user, userDoc, effectiveRole } = useAuth();
  const [threads, setThreads] = useState<MessageThreadDoc[]>([]);
  const [messages, setMessages] = useState<ThreadMessageDoc[]>([]);
  const [invitations, setInvitations] = useState<JobInvitationDoc[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationLogDoc[]>([]);
  const [emailStatus, setEmailStatus] = useState<EmailProviderStatusResponse | null>(null);
  const [outboxPreviews, setOutboxPreviews] = useState<ServerOutboxPreviewItem[]>([]);
  const [activePreview, setActivePreview] = useState<ServerOutboxPreviewItem | null>(null);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [composer, setComposer] = useState('');
  const [sending, setSending] = useState(false);

  const loadEmailActivity = useCallback(async () => {
    if (!user?.uid) return;
    setLoadingNotifications(true);
    try {
      const [logs, status, previews] = await Promise.all([
        fetchEmailNotificationsForUser(user.uid, effectiveRole),
        fetchEmailNotificationServiceStatus(),
        fetchServerOutboxPreviews(),
      ]);
      setEmailLogs(logs);
      setEmailStatus(status);
      setOutboxPreviews(previews);
    } catch {
      // Handled cleanly
    } finally {
      setLoadingNotifications(false);
    }
  }, [user?.uid, effectiveRole]);

  useEffect(() => {
    if (!user?.uid) return;
    setLoadingThreads(true);
    const unsubThreads = subscribeMyMessageThreads(user.uid, effectiveRole, (threadList) => {
      setThreads(threadList);
      setLoadingThreads(false);
      if (!activeThread && threadList.length > 0) {
        onSelectThread(threadList[0]);
      }
    });
    const unsubInvites =
      effectiveRole === 'JOB_SEEKER'
        ? subscribeCandidateInvitations(user.uid, setInvitations)
        : subscribeEmployerInvitations(user.uid, setInvitations);

    void loadEmailActivity();
    return () => {
      unsubThreads();
      unsubInvites();
    };
  }, [user?.uid, effectiveRole, activeThread, onSelectThread, loadEmailActivity]);

  useEffect(() => {
    const onUpdated = () => {
      void loadEmailActivity();
    };
    window.addEventListener('buildhire:notifications-updated', onUpdated);
    return () => window.removeEventListener('buildhire:notifications-updated', onUpdated);
  }, [loadEmailActivity]);

  useEffect(() => {
    if (!activeThread?.id) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    const unsub = subscribeThreadMessages(activeThread.id, (list) => {
      setMessages(list);
      setLoadingMsgs(false);
    });
    return () => {
      unsub();
    };
  }, [activeThread?.id]);

  useEffect(() => {
    if (!activeThread?.id || !user?.uid) return;
    const isEmployerParticipant = activeThread.employerUid === user.uid;
    const unread = isEmployerParticipant
      ? activeThread.employerUnreadCount ?? 0
      : activeThread.candidateUnreadCount ?? 0;
    if (unread > 0) {
      void markThreadAsRead(activeThread.id, isEmployerParticipant ? 'EMPLOYER' : 'CANDIDATE');
    }
  }, [
    activeThread?.id,
    activeThread?.employerUid,
    activeThread?.employerUnreadCount,
    activeThread?.candidateUnreadCount,
    user?.uid,
  ]);

  const handleSend = async () => {
    if (!user?.uid || !activeThread || !composer.trim()) return;
    setSending(true);
    try {
      await sendThreadMessage({
        threadId: activeThread.id,
        senderUid: user.uid,
        senderName: userDoc?.displayName || user.displayName || 'BuildHire Member',
        senderRole: effectiveRole ?? 'EMPLOYER',
        body: composer,
        thread: activeThread,
      });
      setComposer('');
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Message Failed' : 'فشل الإرسال',
        message: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleRespondInvite = async (invitationId: string, status: 'ACCEPTED' | 'DECLINED') => {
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
        message: invitationId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Update Failed' : 'فشل التحديث',
        message: err instanceof Error ? err.message : 'Could not update invitation.',
      });
    }
  };

  return (
    <div id="messaging-center" className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{lang === 'en' ? 'Direct Threads' : 'المحادثات المباشرة'}</span>
              </CardTitle>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {threads.length}
              </span>
            </div>
            <CardDescription>
              {lang === 'en'
                ? 'Participant-only threads linked to active construction jobs.'
                : 'محادثات خاصة بين أصحاب العمل والمرشحين مرتبطة بالوظائف.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-2">
            {loadingThreads ? (
              <p className="text-xs text-muted-foreground">
                {lang === 'en' ? 'Loading threads...' : 'جاري التحميل...'}
              </p>
            ) : threads.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                {lang === 'en'
                  ? 'No conversations yet. Click "Message" on any candidate card above or in the Hiring Pipeline.'
                  : 'لا توجد محادثات بعد. اضغط "مراسلة" على أي مرشح أعلاه.'}
              </p>
            ) : (
              threads.map((thread) => {
                const isSelected = activeThread?.id === thread.id;
                const isEmployerParticipant = thread.employerUid === user?.uid;
                const peerName = isEmployerParticipant ? thread.candidateName : thread.companyName;
                const unreadCount = isEmployerParticipant
                  ? thread.employerUnreadCount ?? 0
                  : thread.candidateUnreadCount ?? 0;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => onSelectThread(thread)}
                    className={`w-full rounded-lg border p-3 text-start transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-card hover:bg-secondary/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-sm font-semibold text-foreground">
                        {peerName}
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
                ? `${activeThread.candidateName} · ${activeThread.jobTitle}`
                : lang === 'en'
                  ? 'Select a Conversation'
                  : 'اختر محادثة'}
            </CardTitle>
            <CardDescription>
              {activeThread
                ? `${activeThread.companyName} · ${activeThread.employerName}`
                : lang === 'en'
                  ? 'Messages are guarded by parent-thread participant verification.'
                  : 'الرسائل محمية بالتحقق من أطراف المحادثة في Firestore.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!activeThread ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/30 p-8 text-center text-xs text-muted-foreground">
                {lang === 'en'
                  ? 'Pick a thread from the left or initiate a new conversation from Talent Search.'
                  : 'اختر محادثة من القائمة أو ابدأ محادثة جديدة من البحث عن الكفاءات.'}
              </div>
            ) : (
              <>
                <div className="max-h-[300px] space-y-2.5 overflow-y-auto rounded-xl border border-border bg-secondary/20 p-4">
                  {loadingMsgs ? (
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en' ? 'Loading messages...' : 'جاري تحميل الرسائل...'}
                    </p>
                  ) : messages.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {lang === 'en' ? 'Send the first message below.' : 'أرسل أول رسالة أدناه.'}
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
                            {msg.senderName} · {msg.senderRole}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REPLIES[lang].map((reply) => (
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
                        ? 'Write your message regarding interview slot, certifications, or site mobilization...'
                        : 'اكتب رسالتك حول موعد المقابلة أو الشهادات أو الانتقال للموقع...'
                    }
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                  />
                  <Button
                    disabled={sending || !composer.trim()}
                    onClick={() => void handleSend()}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'en' ? 'Send' : 'إرسال'}</span>
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {effectiveRole === 'JOB_SEEKER'
                  ? lang === 'en'
                    ? 'Received Job Invitations'
                    : 'دعوات التقديم الواردة'
                  : lang === 'en'
                    ? 'Sent Employer Invitations'
                    : 'دعوات التقديم المرسلة'}
              </span>
            </CardTitle>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {invitations.length}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {lang === 'en'
                ? 'No job invitations recorded yet.'
                : 'لا توجد دعوات تقديم مسجلة بعد.'}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-secondary/30 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-sm font-semibold text-foreground">
                        {inv.jobTitle}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {inv.companyName} · {inv.candidateName}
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
                  <p className="text-xs text-foreground">{inv.message}</p>
                  {effectiveRole === 'JOB_SEEKER' && inv.status === 'PENDING' && (
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        onClick={() => void handleRespondInvite(inv.id, 'ACCEPTED')}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Accept Invite' : 'قبول'}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleRespondInvite(inv.id, 'DECLINED')}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Decline' : 'رفض'}</span>
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card id="automated-email-log">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MailCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Automated Email Notifications Log'
                    : 'سجل إشعارات البريد الإلكتروني الآلية'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'en'
                  ? 'Real-time dispatch records for job invitations and hiring pipeline stage updates.'
                  : 'سجل الإشعارات المرسلة تلقائياً عند دعوات التقديم أو تحديث مراحل التوظيف.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {emailStatus && (
                <StatusMarker tone={emailStatus.configured ? 'verified' : 'urgent'}>
                  {emailStatus.activeProvider}
                </StatusMarker>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={loadingNotifications}
                onClick={() => void loadEmailActivity()}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingNotifications ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{lang === 'en' ? 'Refresh' : 'تحديث'}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {emailLogs.length === 0 && outboxPreviews.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {lang === 'en'
                ? 'No automated email notifications logged yet. Invite a candidate or update a pipeline stage to trigger an automated email.'
                : 'لا توجد إشعارات بريد آلية مسجلة بعد. أرسل دعوة أو حدّث مرحلة مرشح لتشغيل الإشعار الآلي.'}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {emailLogs.map((log) => {
                const matchingPreview = outboxPreviews.find(
                  (p) =>
                    p.jobId === log.jobId &&
                    p.candidateUid === log.candidateUid &&
                    p.subject === log.subject
                );
                const statusTone =
                  log.deliveryStatus === 'DELIVERED'
                    ? 'verified'
                    : log.deliveryStatus === 'OUTBOX_SIMULATED'
                      ? 'featured'
                      : log.deliveryStatus === 'SKIPPED_NO_EMAIL'
                        ? 'urgent'
                        : 'danger';

                return (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-secondary/25 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate font-display text-sm font-semibold text-foreground">
                          {log.subject}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {log.companyName} · {log.candidateName}
                          {log.recipientEmail ? ` · ${maskEmailAddress(log.recipientEmail)}` : ''}
                        </p>
                      </div>
                      <StatusMarker tone={statusTone}>{log.deliveryStatus}</StatusMarker>
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">{log.previewText}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                      <span className="font-mono">
                        {log.eventType} · {log.provider} · {log.stage}
                      </span>
                      {matchingPreview && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActivePreview(matchingPreview)}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Preview Email' : 'معاينة البريد'}</span>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}

              {emailLogs.length === 0 &&
                outboxPreviews.map((preview) => (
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
                          {preview.companyName} · {preview.candidateName}
                        </p>
                      </div>
                      <StatusMarker tone="featured">{preview.deliveryStatus}</StatusMarker>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {preview.previewText}
                    </p>
                    <div className="flex justify-end">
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
            </div>
          )}
        </CardContent>
      </Card>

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

export function MessagingCenter(props: MessagingCenterProps) {
  return (
    <section id="messaging-workspace" className="space-y-4">
      <ProtectedRoute
        lang={props.lang}
        allowedRoles={['EMPLOYER', 'ADMIN']}
        onRequestAuth={props.onJumpToAuth}
      >
        <MessagingCenterInner
          lang={props.lang}
          activeThread={props.activeThread}
          onSelectThread={props.onSelectThread}
          onPushToast={props.onPushToast}
        />
      </ProtectedRoute>
    </section>
  );
}
