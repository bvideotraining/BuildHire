import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  type PrimaryRole,
} from './firebase';
import {
  isValidEmailAddress,
  maskEmailAddress,
  renderNotificationEmail,
  sanitizeSingleLineHeader,
  type EmailDeliveryStatus,
  type EmailLocale,
  type EmailNotificationEventType,
  type EmailProviderKind,
  type JobAlertDigestItem,
  type OutboxEmailEventType,
  type PipelineStageCode,
} from './emailTemplates';

export interface EmailProviderStatusResponse {
  ok: boolean;
  configured: boolean;
  activeProvider: EmailProviderKind;
  hasResend: boolean;
  hasSmtp: boolean;
  hasWebhook: boolean;
  fromAddressConfigured: boolean;
  timestamp?: string;
}

export interface EmailNotificationLogDoc {
  id: string;
  eventType: EmailNotificationEventType;
  senderUid: string;
  senderName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  recipientEmail: string;
  jobId: string;
  jobTitle: string;
  stage: string;
  subject: string;
  previewText: string;
  deliveryStatus: EmailDeliveryStatus;
  provider: EmailProviderKind;
  locale: EmailLocale;
  providerMessageId: string;
  errorDetail: string;
  createdAt?: Timestamp;
}

export interface ServerOutboxPreviewItem {
  id: string;
  eventType: OutboxEmailEventType;
  senderUid: string;
  candidateUid: string;
  candidateName: string;
  companyName: string;
  jobId: string;
  jobTitle: string;
  deliveryStatus: EmailDeliveryStatus;
  provider: EmailProviderKind;
  recipientEmail: string;
  subject: string;
  previewText: string;
  htmlBody: string;
  textBody: string;
  providerMessageId: string;
  errorDetail: string;
  sentAtIso: string;
}

export interface NotificationDispatchOutcome {
  deliveryStatus: EmailDeliveryStatus;
  provider: EmailProviderKind;
  recipientEmail: string;
  recipientEmailMasked: string;
  subject: string;
  previewText: string;
  errorDetail: string;
  logRecord: EmailNotificationLogDoc | null;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `ntf-${Date.now().toString(36)}`;
}

function makeNotificationId(prefix: string): string {
  return sanitizeId(`${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
}

async function getVerifiedIdTokenOrNull(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function fetchEmailNotificationServiceStatus(): Promise<EmailProviderStatusResponse | null> {
  const idToken = await getVerifiedIdTokenOrNull();
  if (!idToken) return null;

  try {
    const res = await fetch('/api/notifications/status', {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as EmailProviderStatusResponse;
  } catch {
    return null;
  }
}

export async function fetchServerOutboxPreviews(): Promise<ServerOutboxPreviewItem[]> {
  const idToken = await getVerifiedIdTokenOrNull();
  if (!idToken) return [];

  try {
    const res = await fetch('/api/notifications/outbox', {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { entries?: ServerOutboxPreviewItem[] };
    return Array.isArray(data.entries) ? data.entries : [];
  } catch {
    return [];
  }
}

export interface TestNotificationResponse {
  ok: boolean;
  error?: string;
  providerStatus?: EmailProviderStatusResponse;
  result?: {
    deliveryStatus: EmailDeliveryStatus;
    provider: EmailProviderKind;
    recipientEmail: string;
    subject: string;
    previewText: string;
    htmlBody: string;
    textBody: string;
    providerMessageId: string;
    errorDetail: string;
    sentAtIso: string;
  };
}

export async function sendTestNotificationEmail(params: {
  eventType: EmailNotificationEventType;
  locale: EmailLocale;
  recipientEmail: string;
  senderName?: string;
  newStage?: PipelineStageCode;
}): Promise<TestNotificationResponse> {
  const idToken = await getVerifiedIdTokenOrNull();
  if (!idToken) {
    return {
      ok: false,
      error: 'Verified Admin session is required to send test notifications.',
    };
  }

  try {
    const res = await fetch('/api/notifications/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as TestNotificationResponse;
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `Notification test returned HTTP ${res.status}.`,
        providerStatus: data.providerStatus,
        result: data.result,
      };
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error sending test email.',
    };
  }
}

export async function sendInstantJobAlertDigestViaApi(params: {
  candidateName: string;
  alertName: string;
  categoryLabel?: string;
  cityLabel?: string;
  minSalary?: number;
  locale: EmailLocale;
  jobs: JobAlertDigestItem[];
}): Promise<TestNotificationResponse> {
  const idToken = await getVerifiedIdTokenOrNull();
  if (!idToken) {
    return {
      ok: false,
      error:
        params.locale === 'ar'
          ? 'يلزم تسجيل الدخول بحساب مؤكد البريد لإرسال تنبيه الوظائف.'
          : 'Verified user sign-in is required to send job alert emails.',
    };
  }

  try {
    const res = await fetch('/api/alerts/job-match-digest', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as TestNotificationResponse;
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `Job alert service returned HTTP ${res.status}.`,
        providerStatus: data.providerStatus,
        result: data.result,
      };
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error sending job alert digest.',
    };
  }
}

async function persistEmailNotificationLog(params: {
  eventType: EmailNotificationEventType;
  senderUid: string;
  senderName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  recipientEmail: string;
  jobId: string;
  jobTitle: string;
  stage: string;
  subject: string;
  previewText: string;
  deliveryStatus: EmailDeliveryStatus;
  provider: EmailProviderKind;
  locale: EmailLocale;
  providerMessageId: string;
  errorDetail: string;
}): Promise<EmailNotificationLogDoc | null> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid !== params.senderUid) {
    return null;
  }

  const notificationId = makeNotificationId('ntf');
  const cleanCompany = sanitizeSingleLineHeader(params.companyName, 140);
  const cleanJobTitle = sanitizeSingleLineHeader(params.jobTitle, 180);
  const cleanSubject = sanitizeSingleLineHeader(params.subject, 220);
  const cleanPreview = sanitizeSingleLineHeader(params.previewText, 500);

  const record: Omit<EmailNotificationLogDoc, 'createdAt'> = {
    id: notificationId,
    eventType: params.eventType,
    senderUid: sanitizeId(params.senderUid),
    senderName: (sanitizeSingleLineHeader(params.senderName, 120) || 'BuildHire Employer').slice(0, 120),
    companyName: cleanCompany.length >= 2 ? cleanCompany : 'BuildHire Partner',
    candidateUid: sanitizeId(params.candidateUid),
    candidateName: (sanitizeSingleLineHeader(params.candidateName, 120) || 'Candidate').slice(0, 120),
    recipientEmail: params.recipientEmail.trim().slice(0, 200),
    jobId: sanitizeId(params.jobId),
    jobTitle: cleanJobTitle.length >= 2 ? cleanJobTitle : 'Construction Role',
    stage: params.stage.trim().slice(0, 40),
    subject: cleanSubject.length >= 2 ? cleanSubject : 'BuildHire Candidate Update',
    previewText: cleanPreview.length >= 2 ? cleanPreview : 'Candidate notification dispatched.',
    deliveryStatus: params.deliveryStatus,
    provider: params.provider,
    locale: params.locale,
    providerMessageId: params.providerMessageId.trim().slice(0, 180),
    errorDetail: params.errorDetail.trim().slice(0, 300),
  };

  try {
    await setDoc(doc(db, 'emailNotifications', notificationId), {
      ...record,
      createdAt: serverTimestamp(),
    });
    return record;
  } catch {
    return null;
  }
}

async function sendViaBackendNotificationApi(payload: {
  eventType: EmailNotificationEventType;
  locale: EmailLocale;
  senderName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  candidateSpecialization?: string;
  recipientEmail?: string;
  jobId: string;
  jobTitle: string;
  invitationMessage?: string;
  previousStage?: string;
  newStage?: PipelineStageCode;
  employerNote?: string;
}): Promise<{
  deliveryStatus: EmailDeliveryStatus;
  provider: EmailProviderKind;
  recipientEmail: string;
  subject: string;
  previewText: string;
  providerMessageId: string;
  errorDetail: string;
}> {
  const idToken = await getVerifiedIdTokenOrNull();
  const renderedFallback = renderNotificationEmail(
    payload.eventType === 'JOB_INVITATION'
      ? {
          eventType: 'JOB_INVITATION',
          locale: payload.locale,
          candidateName: payload.candidateName,
          candidateSpecialization: payload.candidateSpecialization,
          employerName: payload.senderName,
          companyName: payload.companyName,
          jobId: payload.jobId,
          jobTitle: payload.jobTitle,
          invitationMessage: payload.invitationMessage || '',
        }
      : {
          eventType: 'PIPELINE_STAGE_CHANGED',
          locale: payload.locale,
          candidateName: payload.candidateName,
          employerName: payload.senderName,
          companyName: payload.companyName,
          jobId: payload.jobId,
          jobTitle: payload.jobTitle,
          previousStage: payload.previousStage,
          newStage: payload.newStage || 'UNDER_REVIEW',
          employerNote: payload.employerNote,
        }
  );

  if (!idToken) {
    return {
      deliveryStatus: 'FAILED',
      provider: 'OUTBOX_SANDBOX',
      recipientEmail: '',
      subject: renderedFallback.subject,
      previewText: renderedFallback.previewSnippet,
      providerMessageId: '',
      errorDetail: 'Verified user session is required to send candidate email notifications.',
    };
  }

  try {
    const res = await fetch('/api/notifications/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      result?: {
        deliveryStatus?: EmailDeliveryStatus;
        provider?: EmailProviderKind;
        recipientEmail?: string;
        subject?: string;
        previewText?: string;
        providerMessageId?: string;
        errorDetail?: string;
      };
    };

    if (!res.ok || !data.result) {
      return {
        deliveryStatus: 'FAILED',
        provider: 'OUTBOX_SANDBOX',
        recipientEmail: (payload.recipientEmail || '').trim(),
        subject: renderedFallback.subject,
        previewText: renderedFallback.previewSnippet,
        providerMessageId: '',
        errorDetail: data.error || `Notification service returned HTTP ${res.status}.`,
      };
    }

    return {
      deliveryStatus: data.result.deliveryStatus || 'OUTBOX_SIMULATED',
      provider: data.result.provider || 'OUTBOX_SANDBOX',
      recipientEmail: data.result.recipientEmail || '',
      subject: data.result.subject || renderedFallback.subject,
      previewText: data.result.previewText || renderedFallback.previewSnippet,
      providerMessageId: data.result.providerMessageId || '',
      errorDetail: data.result.errorDetail || '',
    };
  } catch (err) {
    return {
      deliveryStatus: 'FAILED',
      provider: 'OUTBOX_SANDBOX',
      recipientEmail: (payload.recipientEmail || '').trim(),
      subject: renderedFallback.subject,
      previewText: renderedFallback.previewSnippet,
      providerMessageId: '',
      errorDetail: err instanceof Error ? err.message : 'Network error calling email notification API.',
    };
  }
}

export async function notifyCandidateJobInvitation(params: {
  employerUid: string;
  employerName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  candidateSpecialization?: string;
  candidateEmail?: string;
  jobId: string;
  jobTitle: string;
  invitationMessage: string;
  locale?: EmailLocale;
}): Promise<NotificationDispatchOutcome> {
  const locale: EmailLocale = params.locale === 'ar' ? 'ar' : 'en';
  const cleanRecipient =
    params.candidateEmail && isValidEmailAddress(params.candidateEmail)
      ? params.candidateEmail.trim()
      : '';

  const dispatch = await sendViaBackendNotificationApi({
    eventType: 'JOB_INVITATION',
    locale,
    senderName: params.employerName,
    companyName: params.companyName,
    candidateUid: params.candidateUid,
    candidateName: params.candidateName,
    candidateSpecialization: params.candidateSpecialization,
    recipientEmail: cleanRecipient || undefined,
    jobId: params.jobId,
    jobTitle: params.jobTitle,
    invitationMessage: params.invitationMessage,
  });

  const logRecord = await persistEmailNotificationLog({
    eventType: 'JOB_INVITATION',
    senderUid: params.employerUid,
    senderName: params.employerName,
    companyName: params.companyName,
    candidateUid: params.candidateUid,
    candidateName: params.candidateName,
    recipientEmail: dispatch.recipientEmail,
    jobId: params.jobId,
    jobTitle: params.jobTitle,
    stage: 'PENDING',
    subject: dispatch.subject,
    previewText: dispatch.previewText,
    deliveryStatus: dispatch.deliveryStatus,
    provider: dispatch.provider,
    locale,
    providerMessageId: dispatch.providerMessageId,
    errorDetail: dispatch.errorDetail,
  });

  return {
    deliveryStatus: dispatch.deliveryStatus,
    provider: dispatch.provider,
    recipientEmail: dispatch.recipientEmail,
    recipientEmailMasked: dispatch.recipientEmail
      ? maskEmailAddress(dispatch.recipientEmail)
      : '',
    subject: dispatch.subject,
    previewText: dispatch.previewText,
    errorDetail: dispatch.errorDetail,
    logRecord,
  };
}

export async function notifyCandidatePipelineStageChange(params: {
  employerUid: string;
  employerName: string;
  companyName: string;
  candidateUid: string;
  candidateName: string;
  candidateEmail?: string;
  jobId: string;
  jobTitle: string;
  previousStage?: string;
  newStage: PipelineStageCode;
  employerNote?: string;
  locale?: EmailLocale;
}): Promise<NotificationDispatchOutcome> {
  const locale: EmailLocale = params.locale === 'ar' ? 'ar' : 'en';
  const cleanRecipient =
    params.candidateEmail && isValidEmailAddress(params.candidateEmail)
      ? params.candidateEmail.trim()
      : '';

  const dispatch = await sendViaBackendNotificationApi({
    eventType: 'PIPELINE_STAGE_CHANGED',
    locale,
    senderName: params.employerName,
    companyName: params.companyName,
    candidateUid: params.candidateUid,
    candidateName: params.candidateName,
    recipientEmail: cleanRecipient || undefined,
    jobId: params.jobId,
    jobTitle: params.jobTitle,
    previousStage: params.previousStage,
    newStage: params.newStage,
    employerNote: params.employerNote,
  });

  const logRecord = await persistEmailNotificationLog({
    eventType: 'PIPELINE_STAGE_CHANGED',
    senderUid: params.employerUid,
    senderName: params.employerName,
    companyName: params.companyName,
    candidateUid: params.candidateUid,
    candidateName: params.candidateName,
    recipientEmail: dispatch.recipientEmail,
    jobId: params.jobId,
    jobTitle: params.jobTitle,
    stage: params.newStage,
    subject: dispatch.subject,
    previewText: dispatch.previewText,
    deliveryStatus: dispatch.deliveryStatus,
    provider: dispatch.provider,
    locale,
    providerMessageId: dispatch.providerMessageId,
    errorDetail: dispatch.errorDetail,
  });

  return {
    deliveryStatus: dispatch.deliveryStatus,
    provider: dispatch.provider,
    recipientEmail: dispatch.recipientEmail,
    recipientEmailMasked: dispatch.recipientEmail
      ? maskEmailAddress(dispatch.recipientEmail)
      : '',
    subject: dispatch.subject,
    previewText: dispatch.previewText,
    errorDetail: dispatch.errorDetail,
    logRecord,
  };
}

export async function fetchEmailNotificationsForUser(
  uid: string,
  role: PrimaryRole | null
): Promise<EmailNotificationLogDoc[]> {
  const path = 'emailNotifications';
  try {
    const byId = new Map<string, EmailNotificationLogDoc>();

    if (role === 'EMPLOYER' || role === 'ADMIN') {
      const sentSnap = await getDocs(
        query(collection(db, 'emailNotifications'), where('senderUid', '==', uid))
      );
      sentSnap.docs.forEach((d) =>
        byId.set(d.id, { ...(d.data() as EmailNotificationLogDoc), id: d.id })
      );
    }

    if (role === 'JOB_SEEKER' || role === 'ADMIN') {
      const receivedSnap = await getDocs(
        query(collection(db, 'emailNotifications'), where('candidateUid', '==', uid))
      );
      receivedSnap.docs.forEach((d) =>
        byId.set(d.id, { ...(d.data() as EmailNotificationLogDoc), id: d.id })
      );
    }

    return Array.from(byId.values()).sort((a, b) => {
      const aMs = a.createdAt?.toMillis?.() ?? 0;
      const bMs = b.createdAt?.toMillis?.() ?? 0;
      return bMs - aMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function formatNotificationOutcomeSummary(
  outcome: NotificationDispatchOutcome | null | undefined,
  lang: EmailLocale
): string {
  if (!outcome) return '';
  if (outcome.deliveryStatus === 'DELIVERED') {
    return lang === 'en'
      ? `Email delivered to ${outcome.recipientEmailMasked || 'candidate'}`
      : `تم إرسال البريد الإلكتروني إلى ${outcome.recipientEmailMasked || 'المرشح'}`;
  }
  if (outcome.deliveryStatus === 'OUTBOX_SIMULATED') {
    return lang === 'en'
      ? `Email queued in Outbox Preview (${outcome.recipientEmailMasked || 'sandbox'})`
      : `تم حفظ معاينة البريد في صندوق الصادر (${outcome.recipientEmailMasked || 'وضع المعاينة'})`;
  }
  if (outcome.deliveryStatus === 'SKIPPED_NO_EMAIL') {
    return lang === 'en'
      ? 'In-app notification saved (no candidate email on file)'
      : 'تم الحفظ داخل التطبيق (لا يوجد بريد إلكتروني مسجل للمرشح)';
  }
  return lang === 'en'
    ? `Email dispatch failed (${outcome.errorDetail || 'see notification log'})`
    : `تعذر إرسال البريد (${outcome.errorDetail || 'راجع سجل الإشعارات'})`;
}
