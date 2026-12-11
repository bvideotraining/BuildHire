import nodemailer from 'nodemailer';
import {
  isValidEmailAddress,
  renderJobAlertDigestEmail,
  renderNotificationEmail,
  sanitizeSingleLineHeader,
  type EmailDeliveryStatus,
  type EmailLocale,
  type EmailNotificationEventType,
  type EmailProviderKind,
  type JobAlertDigestItem,
  type NotificationTemplateInput,
  type OutboxEmailEventType,
  type PipelineStageCode,
} from '../src/lib/emailTemplates.ts';

export interface EmailProviderStatus {
  configured: boolean;
  activeProvider: EmailProviderKind;
  hasResend: boolean;
  hasSmtp: boolean;
  hasWebhook: boolean;
  fromAddressConfigured: boolean;
}

export interface DispatchEmailRequest {
  eventType: EmailNotificationEventType;
  locale?: EmailLocale;
  senderUid: string;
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
}

export interface DispatchEmailResult {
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

export interface OutboxPreviewEntry extends DispatchEmailResult {
  id: string;
  eventType: OutboxEmailEventType;
  senderUid: string;
  candidateUid: string;
  candidateName: string;
  companyName: string;
  jobId: string;
  jobTitle: string;
}

const MAX_OUTBOX_ENTRIES = 50;
const serverOutboxPreview: OutboxPreviewEntry[] = [];

function recordOutboxPreview(entry: OutboxPreviewEntry): void {
  serverOutboxPreview.unshift(entry);
  if (serverOutboxPreview.length > MAX_OUTBOX_ENTRIES) {
    serverOutboxPreview.length = MAX_OUTBOX_ENTRIES;
  }
}

export function listOutboxPreviewsForUser(uid: string, isAdmin: boolean): OutboxPreviewEntry[] {
  if (isAdmin) return [...serverOutboxPreview];
  return serverOutboxPreview.filter(
    (item) => item.senderUid === uid || item.candidateUid === uid
  );
}

export function isAllowedWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    const octets = host.split('.');
    if (octets.length === 4 && octets[0] === '172') {
      const second = Number(octets[1]);
      if (second >= 16 && second <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getEmailProviderStatus(env: NodeJS.ProcessEnv = process.env): EmailProviderStatus {
  const hasResend = Boolean(env.RESEND_API_KEY?.trim());
  const hasSmtp = Boolean(env.SMTP_HOST?.trim() && env.SMTP_USER?.trim() && env.SMTP_PASS?.trim());
  const webhookUrl = env.EMAIL_WEBHOOK_URL?.trim() || '';
  const hasWebhook = Boolean(webhookUrl && isAllowedWebhookUrl(webhookUrl));
  const fromAddressConfigured = Boolean(env.EMAIL_FROM?.trim());

  let activeProvider: EmailProviderKind = 'OUTBOX_SANDBOX';
  if (hasResend) {
    activeProvider = 'RESEND';
  } else if (hasSmtp) {
    activeProvider = 'SMTP';
  } else if (hasWebhook) {
    activeProvider = 'WEBHOOK';
  }

  return {
    configured: hasResend || hasSmtp || hasWebhook,
    activeProvider,
    hasResend,
    hasSmtp,
    hasWebhook,
    fromAddressConfigured,
  };
}

function isPlaceholderLocalEmail(email: string): boolean {
  const lower = email.trim().toLowerCase();
  const atIdx = lower.lastIndexOf('@');
  if (atIdx < 0) return false;
  const domain = lower.slice(atIdx + 1).replace(/>.*$/, '').trim();
  return domain.endsWith('.local') || domain.endsWith('.internal') || domain === 'localhost';
}

export function resolveFromAddress(
  companyName: string,
  env: NodeJS.ProcessEnv,
  activeProvider: EmailProviderKind = 'OUTBOX_SANDBOX'
): string {
  const safeCompany = sanitizeSingleLineHeader(companyName, 80).replace(/["<>]/g, '') || 'BuildHire';
  const configured = env.EMAIL_FROM?.trim();

  if (configured && isValidEmailAddress(configured) && !isPlaceholderLocalEmail(configured)) {
    return `${safeCompany} via BuildHire <${configured}>`;
  }
  if (configured && configured.includes('<') && configured.includes('>') && !isPlaceholderLocalEmail(configured)) {
    return sanitizeSingleLineHeader(configured, 180);
  }

  if (activeProvider === 'RESEND') {
    return `${safeCompany} via BuildHire <onboarding@resend.dev>`;
  }

  const smtpUser = env.SMTP_USER?.trim() || '';
  if (activeProvider === 'SMTP' && isValidEmailAddress(smtpUser)) {
    return `${safeCompany} via BuildHire <${smtpUser}>`;
  }

  return `${safeCompany} via BuildHire <onboarding@resend.dev>`;
}

async function sendViaResend(params: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ messageId: string }> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: params.from,
      to: [params.to],
      subject: params.subject,
      text: params.text,
      html: params.html,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok) {
    const rawMsg = payload.message || `Resend returned HTTP ${res.status}`;
    if (/domain is not verified/i.test(rawMsg)) {
      throw new Error(
        `${rawMsg} — Set EMAIL_FROM to a verified Resend domain in Admin -> Settings -> Secrets, or clear EMAIL_FROM (or use onboarding@resend.dev) for sandbox testing.`
      );
    }
    throw new Error(rawMsg);
  }
  return { messageId: payload.id || `resend-${Date.now()}` };
}

async function sendViaSmtp(params: {
  env: NodeJS.ProcessEnv;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ messageId: string }> {
  const port = Number(params.env.SMTP_PORT) || 587;
  const secure =
    params.env.SMTP_SECURE === 'true' || params.env.SMTP_SECURE === '1' || port === 465;

  const transporter = nodemailer.createTransport({
    host: params.env.SMTP_HOST?.trim(),
    port,
    secure,
    auth: {
      user: params.env.SMTP_USER?.trim(),
      pass: params.env.SMTP_PASS?.trim(),
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  });

  const info = await transporter.sendMail({
    from: params.from,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });

  return { messageId: String(info.messageId || `smtp-${Date.now()}`) };
}

async function sendViaWebhook(params: {
  webhookUrl: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  eventType: OutboxEmailEventType;
  jobId: string;
  candidateUid: string;
}): Promise<{ messageId: string }> {
  if (!isAllowedWebhookUrl(params.webhookUrl)) {
    throw new Error('Configured EMAIL_WEBHOOK_URL is not an allowed external HTTPS endpoint.');
  }

  const res = await fetch(params.webhookUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: params.from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
      eventType: params.eventType,
      jobId: params.jobId,
      candidateUid: params.candidateUid,
    }),
  });

  if (!res.ok) {
    throw new Error(`Email webhook returned HTTP ${res.status}`);
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string; messageId?: string };
  return { messageId: data.messageId || data.id || `webhook-${Date.now()}` };
}

export async function dispatchAutomatedCandidateEmail(
  req: DispatchEmailRequest,
  options?: {
    env?: NodeJS.ProcessEnv;
    baseUrl?: string;
    webhookTransport?: typeof sendViaWebhook;
    resendTransport?: typeof sendViaResend;
  }
): Promise<DispatchEmailResult> {
  const env = options?.env ?? process.env;
  const status = getEmailProviderStatus(env);
  const templateInput: NotificationTemplateInput =
    req.eventType === 'JOB_INVITATION'
      ? {
          eventType: 'JOB_INVITATION',
          locale: req.locale,
          candidateName: req.candidateName,
          candidateSpecialization: req.candidateSpecialization,
          employerName: req.senderName,
          companyName: req.companyName,
          jobId: req.jobId,
          jobTitle: req.jobTitle,
          invitationMessage: req.invitationMessage || '',
        }
      : {
          eventType: 'PIPELINE_STAGE_CHANGED',
          locale: req.locale,
          candidateName: req.candidateName,
          employerName: req.senderName,
          companyName: req.companyName,
          jobId: req.jobId,
          jobTitle: req.jobTitle,
          previousStage: req.previousStage,
          newStage: req.newStage || 'UNDER_REVIEW',
          employerNote: req.employerNote,
        };

  const rendered = renderNotificationEmail(templateInput, options?.baseUrl || env.APP_URL);
  const rawRecipient = (req.recipientEmail || '').trim();
  const sentAtIso = new Date().toISOString();

  if (!rawRecipient) {
    const skipped: DispatchEmailResult = {
      deliveryStatus: 'SKIPPED_NO_EMAIL',
      provider: status.activeProvider,
      recipientEmail: '',
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: '',
      errorDetail: 'No candidate email address on file; recorded in BuildHire inbox only.',
      sentAtIso,
    };
    recordOutboxPreview({
      ...skipped,
      id: `out_${Date.now().toString(36)}`,
      eventType: req.eventType,
      senderUid: req.senderUid,
      candidateUid: req.candidateUid,
      candidateName: req.candidateName,
      companyName: req.companyName,
      jobId: req.jobId,
      jobTitle: req.jobTitle,
    });
    return skipped;
  }

  if (!isValidEmailAddress(rawRecipient)) {
    return {
      deliveryStatus: 'FAILED',
      provider: status.activeProvider,
      recipientEmail: '',
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: '',
      errorDetail: 'Candidate email address format is invalid.',
      sentAtIso,
    };
  }

  const from = resolveFromAddress(req.companyName, env, status.activeProvider);

  if (!status.configured) {
    const simulated: DispatchEmailResult = {
      deliveryStatus: 'OUTBOX_SIMULATED',
      provider: 'OUTBOX_SANDBOX',
      recipientEmail: rawRecipient,
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: `sandbox_${Date.now().toString(36)}`,
      errorDetail: '',
      sentAtIso,
    };
    recordOutboxPreview({
      ...simulated,
      id: `out_${Date.now().toString(36)}`,
      eventType: req.eventType,
      senderUid: req.senderUid,
      candidateUid: req.candidateUid,
      candidateName: req.candidateName,
      companyName: req.companyName,
      jobId: req.jobId,
      jobTitle: req.jobTitle,
    });
    return simulated;
  }

  try {
    let sent: { messageId: string };
    if (status.activeProvider === 'RESEND' && env.RESEND_API_KEY) {
      const resendFn = options?.resendTransport ?? sendViaResend;
      sent = await resendFn({
        apiKey: env.RESEND_API_KEY.trim(),
        from,
        to: rawRecipient,
        subject: rendered.subject,
        text: rendered.textBody,
        html: rendered.htmlBody,
      });
    } else if (status.activeProvider === 'SMTP') {
      sent = await sendViaSmtp({
        env,
        from,
        to: rawRecipient,
        subject: rendered.subject,
        text: rendered.textBody,
        html: rendered.htmlBody,
      });
    } else if (status.activeProvider === 'WEBHOOK' && env.EMAIL_WEBHOOK_URL) {
      const fn = options?.webhookTransport ?? sendViaWebhook;
      sent = await fn({
        webhookUrl: env.EMAIL_WEBHOOK_URL.trim(),
        from,
        to: rawRecipient,
        subject: rendered.subject,
        text: rendered.textBody,
        html: rendered.htmlBody,
        eventType: req.eventType,
        jobId: req.jobId,
        candidateUid: req.candidateUid,
      });
    } else {
      sent = { messageId: `sandbox_${Date.now().toString(36)}` };
    }

    const delivered: DispatchEmailResult = {
      deliveryStatus: 'DELIVERED',
      provider: status.activeProvider,
      recipientEmail: rawRecipient,
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: sent.messageId.slice(0, 180),
      errorDetail: '',
      sentAtIso,
    };
    recordOutboxPreview({
      ...delivered,
      id: `out_${Date.now().toString(36)}`,
      eventType: req.eventType,
      senderUid: req.senderUid,
      candidateUid: req.candidateUid,
      candidateName: req.candidateName,
      companyName: req.companyName,
      jobId: req.jobId,
      jobTitle: req.jobTitle,
    });
    return delivered;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Email provider transport failed.';
    return {
      deliveryStatus: 'FAILED',
      provider: status.activeProvider,
      recipientEmail: rawRecipient,
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: '',
      errorDetail: message.slice(0, 300),
      sentAtIso,
    };
  }
}

export interface DispatchJobAlertDigestRequest {
  userUid: string;
  candidateName: string;
  recipientEmail: string;
  alertName: string;
  categoryLabel?: string;
  cityLabel?: string;
  minSalary?: number;
  locale?: EmailLocale;
  jobs: JobAlertDigestItem[];
}

export async function dispatchJobAlertDigestEmail(
  req: DispatchJobAlertDigestRequest,
  options?: {
    env?: NodeJS.ProcessEnv;
    baseUrl?: string;
    webhookTransport?: typeof sendViaWebhook;
    resendTransport?: typeof sendViaResend;
  }
): Promise<DispatchEmailResult> {
  const env = options?.env ?? process.env;
  const status = getEmailProviderStatus(env);
  const rendered = renderJobAlertDigestEmail(
    {
      locale: req.locale,
      candidateName: req.candidateName,
      alertName: req.alertName,
      categoryLabel: req.categoryLabel,
      cityLabel: req.cityLabel,
      minSalary: req.minSalary,
      jobs: req.jobs,
    },
    options?.baseUrl || env.APP_URL
  );
  const rawRecipient = (req.recipientEmail || '').trim();
  const sentAtIso = new Date().toISOString();

  if (!rawRecipient || !isValidEmailAddress(rawRecipient)) {
    return {
      deliveryStatus: 'FAILED',
      provider: status.activeProvider,
      recipientEmail: '',
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: '',
      errorDetail: 'A valid verified email address is required for job alert digests.',
      sentAtIso,
    };
  }

  const from = resolveFromAddress('BuildHire Career Alerts', env, status.activeProvider);
  const primaryJobId = req.jobs[0]?.id || 'job-alert-digest';

  if (!status.configured) {
    const simulated: DispatchEmailResult = {
      deliveryStatus: 'OUTBOX_SIMULATED',
      provider: 'OUTBOX_SANDBOX',
      recipientEmail: rawRecipient,
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: `sandbox_${Date.now().toString(36)}`,
      errorDetail: '',
      sentAtIso,
    };
    recordOutboxPreview({
      ...simulated,
      id: `out_${Date.now().toString(36)}`,
      eventType: 'JOB_ALERT_DIGEST',
      senderUid: req.userUid,
      candidateUid: req.userUid,
      candidateName: req.candidateName,
      companyName: 'BuildHire Job Alerts',
      jobId: primaryJobId,
      jobTitle: req.alertName,
    });
    return simulated;
  }

  try {
    let sent: { messageId: string };
    if (status.activeProvider === 'RESEND' && env.RESEND_API_KEY) {
      const resendFn = options?.resendTransport ?? sendViaResend;
      sent = await resendFn({
        apiKey: env.RESEND_API_KEY.trim(),
        from,
        to: rawRecipient,
        subject: rendered.subject,
        text: rendered.textBody,
        html: rendered.htmlBody,
      });
    } else if (status.activeProvider === 'SMTP') {
      sent = await sendViaSmtp({
        env,
        from,
        to: rawRecipient,
        subject: rendered.subject,
        text: rendered.textBody,
        html: rendered.htmlBody,
      });
    } else if (status.activeProvider === 'WEBHOOK' && env.EMAIL_WEBHOOK_URL) {
      const fn = options?.webhookTransport ?? sendViaWebhook;
      sent = await fn({
        webhookUrl: env.EMAIL_WEBHOOK_URL.trim(),
        from,
        to: rawRecipient,
        subject: rendered.subject,
        text: rendered.textBody,
        html: rendered.htmlBody,
        eventType: 'JOB_ALERT_DIGEST',
        jobId: primaryJobId,
        candidateUid: req.userUid,
      });
    } else {
      sent = { messageId: `sandbox_${Date.now().toString(36)}` };
    }

    const delivered: DispatchEmailResult = {
      deliveryStatus: 'DELIVERED',
      provider: status.activeProvider,
      recipientEmail: rawRecipient,
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: sent.messageId.slice(0, 180),
      errorDetail: '',
      sentAtIso,
    };
    recordOutboxPreview({
      ...delivered,
      id: `out_${Date.now().toString(36)}`,
      eventType: 'JOB_ALERT_DIGEST',
      senderUid: req.userUid,
      candidateUid: req.userUid,
      candidateName: req.candidateName,
      companyName: 'BuildHire Job Alerts',
      jobId: primaryJobId,
      jobTitle: req.alertName,
    });
    return delivered;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Email provider transport failed.';
    return {
      deliveryStatus: 'FAILED',
      provider: status.activeProvider,
      recipientEmail: rawRecipient,
      subject: rendered.subject,
      previewText: rendered.previewSnippet,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      providerMessageId: '',
      errorDetail: message.slice(0, 300),
      sentAtIso,
    };
  }
}
