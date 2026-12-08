export type EmailNotificationEventType = 'JOB_INVITATION' | 'PIPELINE_STAGE_CHANGED';
export type OutboxEmailEventType = EmailNotificationEventType | 'JOB_ALERT_DIGEST';

export type EmailDeliveryStatus =
  | 'DELIVERED'
  | 'OUTBOX_SIMULATED'
  | 'SKIPPED_NO_EMAIL'
  | 'FAILED';

export type EmailProviderKind = 'RESEND' | 'SMTP' | 'WEBHOOK' | 'OUTBOX_SANDBOX';

export type EmailLocale = 'en' | 'ar';

export type PipelineStageCode =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'REJECTED'
  | 'HIRED';

export interface JobInvitationEmailInput {
  eventType: 'JOB_INVITATION';
  locale?: EmailLocale;
  candidateName: string;
  candidateSpecialization?: string;
  employerName: string;
  companyName: string;
  jobId: string;
  jobTitle: string;
  invitationMessage: string;
}

export interface PipelineStageEmailInput {
  eventType: 'PIPELINE_STAGE_CHANGED';
  locale?: EmailLocale;
  candidateName: string;
  employerName?: string;
  companyName: string;
  jobId: string;
  jobTitle: string;
  previousStage?: PipelineStageCode | string;
  newStage: PipelineStageCode;
  employerNote?: string;
}

export type NotificationTemplateInput = JobInvitationEmailInput | PipelineStageEmailInput;

export interface RenderedEmailContent {
  subject: string;
  textBody: string;
  htmlBody: string;
  previewSnippet: string;
  stageTone: 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger';
}

const STAGE_COPY: Record<
  PipelineStageCode,
  {
    tone: 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger';
    badgeBg: string;
    badgeFg: string;
    labelEn: string;
    labelAr: string;
    headlineEn: string;
    headlineAr: string;
    summaryEn: string;
    summaryAr: string;
    nextStepsEn: string;
    nextStepsAr: string;
  }
> = {
  SUBMITTED: {
    tone: 'neutral',
    badgeBg: '#e2e8f0',
    badgeFg: '#1e293b',
    labelEn: 'Submitted',
    labelAr: 'تم التقديم',
    headlineEn: 'Your application has been received',
    headlineAr: 'تم استلام طلب التوظيف الخاص بك',
    summaryEn: 'Our recruitment team has logged your profile and will review your credentials shortly.',
    summaryAr: 'قام فريق التوظيف بتسجيل ملفك وسيتم مراجعة مؤهلاتك قريباً.',
    nextStepsEn: 'Keep your certifications and resume up to date in your BuildHire workspace.',
    nextStepsAr: 'تأكد من تحديث شهاداتك وسيرتك الذاتية في منصة BuildHire.',
  },
  UNDER_REVIEW: {
    tone: 'featured',
    badgeBg: '#dbeafe',
    badgeFg: '#1d4ed8',
    labelEn: 'Under Review',
    labelAr: 'قيد المراجعة',
    headlineEn: 'Your application is now under review',
    headlineAr: 'طلبك الآن قيد المراجعة الفنية',
    summaryEn: 'The hiring manager is actively evaluating your project experience and safety certifications.',
    summaryAr: 'يقوم مدير التوظيف حالياً بتقييم خبرتك الميدانية وشهاداتك المهنية.',
    nextStepsEn: 'Watch your BuildHire messaging inbox for any quick follow-up questions.',
    nextStepsAr: 'تابع صندوق رسائلك في BuildHire للرد على أي استفسارات سريعة.',
  },
  SHORTLISTED: {
    tone: 'urgent',
    badgeBg: '#fef3c7',
    badgeFg: '#b45309',
    labelEn: 'Shortlisted',
    labelAr: 'القائمة المختصرة',
    headlineEn: 'Great news — you have been shortlisted',
    headlineAr: 'تهانينا — تم إدراجك في القائمة المختصرة',
    summaryEn: 'Your credentials stood out for this role and you have advanced to the shortlisted group.',
    summaryAr: 'تميزت خبراتك لهذه الوظيفة وتم اختيارك ضمن القائمة المختصرة للمرشحين.',
    nextStepsEn: 'Ensure your availability status and contact details are current ahead of interview scheduling.',
    nextStepsAr: 'يرجى التأكد من جاهزيتك وحالة توافرك تمهيداً لتحديد موعد المقابلة.',
  },
  INTERVIEW: {
    tone: 'featured',
    badgeBg: '#e0e7ff',
    badgeFg: '#4338ca',
    labelEn: 'Interview Stage',
    labelAr: 'مرحلة المقابلة',
    headlineEn: 'You have progressed to the Interview stage',
    headlineAr: 'تأهلت إلى مرحلة المقابلة الشخصية',
    summaryEn: 'The employer has moved your application to the Interview stage for direct technical evaluation.',
    summaryAr: 'نقل صاحب العمل طلبك إلى مرحلة المقابلة لإجراء التقييم الفني المباشر.',
    nextStepsEn: 'Open your BuildHire Direct Messaging thread to confirm interview slots and mobilization details.',
    nextStepsAr: 'افتح المحادثة المباشرة في BuildHire لتأكيد موعد المقابلة وتفاصيل العمل.',
  },
  HIRED: {
    tone: 'verified',
    badgeBg: '#d1fae5',
    badgeFg: '#047857',
    labelEn: 'Hired / Selected',
    labelAr: 'تم القبول والتعيين',
    headlineEn: 'Congratulations — you have been selected for this role',
    headlineAr: 'مبارك — تم اختيارك للتعيين في هذه الوظيفة',
    summaryEn: 'The hiring team has marked your application as Hired and will coordinate onboarding next.',
    summaryAr: 'أكّد فريق التوظيف اختيارك لهذه الوظيفة وسيتم التواصل لتنسيق إجراءات المباشرة.',
    nextStepsEn: 'Review your messages for mobilization documentation and start-date confirmation.',
    nextStepsAr: 'راجع رسائلك للاطلاع على مستندات التعيين وتأكيد تاريخ المباشرة.',
  },
  REJECTED: {
    tone: 'danger',
    badgeBg: '#fee2e2',
    badgeFg: '#b91c1c',
    labelEn: 'Not Selected',
    labelAr: 'لم يتم الاختيار',
    headlineEn: 'Update regarding your job application',
    headlineAr: 'تحديث بخصوص طلب التوظيف الخاص بك',
    summaryEn: 'Thank you for applying. The employer has chosen to move forward with other candidates for this cycle.',
    summaryAr: 'نشكرك على التقديم. قرر صاحب العمل المضي قدماً مع مرشحين آخرين في هذه المرحلة.',
    nextStepsEn: 'Explore other active construction and corporate roles matching your profile on BuildHire.',
    nextStepsAr: 'استكشف المزيد من الفرص النشطة المناسبة لتخصصك عبر منصة BuildHire.',
  },
};

export function sanitizeSingleLineHeader(value: string, maxLen = 180): string {
  return value.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, maxLen);
}

export function isValidEmailAddress(email: string): boolean {
  const cleaned = email.trim();
  if (!cleaned || cleaned.length < 5 || cleaned.length > 200) return false;
  if (/[\r\n\s]/.test(cleaned)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
}

export function maskEmailAddress(email: string): string {
  const cleaned = email.trim();
  const atIndex = cleaned.indexOf('@');
  if (atIndex <= 1) return cleaned ? `***${cleaned.slice(Math.max(0, atIndex))}` : '';
  const local = cleaned.slice(0, atIndex);
  const domain = cleaned.slice(atIndex + 1);
  const visibleLocal = local.slice(0, Math.min(2, local.length));
  return `${visibleLocal}***@${domain}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeBaseUrl(baseUrl?: string): string {
  const fallback = 'https://buildhire.app';
  if (!baseUrl) return fallback;
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Ignore malformed baseUrl
  }
  return fallback;
}

function wrapBrandedEmailHtml(params: {
  locale: EmailLocale;
  eyebrow: string;
  headline: string;
  badgeLabel: string;
  badgeBg: string;
  badgeFg: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
}): string {
  const dir = params.locale === 'ar' ? 'rtl' : 'ltr';
  const align = params.locale === 'ar' ? 'right' : 'left';
  return `<!DOCTYPE html>
<html lang="${params.locale}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.headline)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;direction:${dir};text-align:${align};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background-color:#0f172a;padding:20px 24px;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#f59e0b;font-weight:700;">BuildHire · ${escapeHtml(params.eyebrow)}</div>
        <h1 style="margin:8px 0 0 0;font-size:20px;line-height:1.35;color:#ffffff;">${escapeHtml(params.headline)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;font-size:14px;line-height:1.65;color:#334155;">
        <div style="margin-bottom:16px;">
          <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${params.badgeBg};color:${params.badgeFg};font-size:12px;font-weight:700;">
            ${escapeHtml(params.badgeLabel)}
          </span>
        </div>
        ${params.bodyHtml}
        <div style="margin-top:24px;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:11px 20px;background-color:#d97706;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        ${escapeHtml(params.footerNote)}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildJobInvitationEmail(
  input: JobInvitationEmailInput,
  baseUrl?: string
): RenderedEmailContent {
  const locale: EmailLocale = input.locale === 'ar' ? 'ar' : 'en';
  const candidateName = sanitizeSingleLineHeader(input.candidateName || 'Candidate', 120);
  const employerName = sanitizeSingleLineHeader(input.employerName || 'Hiring Team', 120);
  const companyName = sanitizeSingleLineHeader(input.companyName || 'BuildHire Partner', 140);
  const jobTitle = sanitizeSingleLineHeader(input.jobTitle || 'Open Position', 180);
  const messageClean = input.invitationMessage.trim().slice(0, 600);
  const origin = sanitizeBaseUrl(baseUrl);
  const actionUrl = `${origin}/#messaging-workspace`;

  if (locale === 'ar') {
    const subject = sanitizeSingleLineHeader(
      `دعوة للتقديم: ${jobTitle} في ${companyName}`,
      220
    );
    const previewSnippet = sanitizeSingleLineHeader(
      `قام ${employerName} (${companyName}) بدعوتك للتقديم على وظيفة ${jobTitle}.`,
      500
    );
    const textBody = [
      `مرحباً ${candidateName}،`,
      '',
      `تمت دعوتك من قِبل ${employerName} في شركة ${companyName} للتقديم على الوظيفة التالية:`,
      `المسمى الوظيفي: ${jobTitle}`,
      input.candidateSpecialization ? `التخصص المطابق: ${input.candidateSpecialization}` : '',
      '',
      'رسالة صاحب العمل:',
      messageClean,
      '',
      `للرد على الدعوة والتقديم مباشرة: ${actionUrl}`,
      '',
      'فريق BuildHire',
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    const bodyHtml = `
      <p style="margin:0 0 12px 0;">مرحباً <strong>${escapeHtml(candidateName)}</strong>،</p>
      <p style="margin:0 0 12px 0;">دعاك <strong>${escapeHtml(employerName)}</strong> في <strong>${escapeHtml(companyName)}</strong> للتقديم على الوظيفة النشطة <strong>${escapeHtml(jobTitle)}</strong>.</p>
      <div style="margin:14px 0;padding:14px;border-radius:8px;background-color:#f8fafc;border:1px solid #e2e8f0;color:#0f172a;">
        <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:6px;">رسالة الدعوة</div>
        <div style="white-space:pre-wrap;">${escapeHtml(messageClean)}</div>
      </div>
    `;

    return {
      subject,
      textBody,
      htmlBody: wrapBrandedEmailHtml({
        locale: 'ar',
        eyebrow: 'دعوة توظيف جديدة',
        headline: `فرصة عمل في ${companyName}: ${jobTitle}`,
        badgeLabel: 'دعوة مباشرة للتقديم',
        badgeBg: '#fef3c7',
        badgeFg: '#b45309',
        bodyHtml,
        ctaLabel: 'مراجعة الدعوة والرد في BuildHire',
        ctaUrl: actionUrl,
        footerNote: `تم إرسال هذا الإشعار تلقائياً عبر منصة BuildHire بناءً على دعوة من ${companyName}.`,
      }),
      previewSnippet,
      stageTone: 'urgent',
    };
  }

  const subject = sanitizeSingleLineHeader(
    `Invitation to Apply: ${jobTitle} at ${companyName}`,
    220
  );
  const previewSnippet = sanitizeSingleLineHeader(
    `${employerName} at ${companyName} invited you to apply for ${jobTitle}.`,
    500
  );
  const textBody = [
    `Hi ${candidateName},`,
    '',
    `${employerName} from ${companyName} has invited you to apply for an active opening on BuildHire:`,
    `Role: ${jobTitle}`,
    input.candidateSpecialization ? `Matched Track: ${input.candidateSpecialization}` : '',
    '',
    'Employer Message:',
    messageClean,
    '',
    `Review and respond to this invitation: ${actionUrl}`,
    '',
    '— BuildHire Recruitment Notifications',
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi <strong>${escapeHtml(candidateName)}</strong>,</p>
    <p style="margin:0 0 12px 0;"><strong>${escapeHtml(employerName)}</strong> from <strong>${escapeHtml(companyName)}</strong> reviewed your BuildHire profile and invited you to apply for <strong>${escapeHtml(jobTitle)}</strong>.</p>
    <div style="margin:14px 0;padding:14px;border-radius:8px;background-color:#f8fafc;border:1px solid #e2e8f0;color:#0f172a;">
      <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:6px;">Personal Note from ${escapeHtml(companyName)}</div>
      <div style="white-space:pre-wrap;">${escapeHtml(messageClean)}</div>
    </div>
  `;

  return {
    subject,
    textBody,
    htmlBody: wrapBrandedEmailHtml({
      locale: 'en',
      eyebrow: 'Job Invitation',
      headline: `${jobTitle} — ${companyName}`,
      badgeLabel: 'Direct Talent Invitation',
      badgeBg: '#fef3c7',
      badgeFg: '#b45309',
      bodyHtml,
      ctaLabel: 'Respond to Invitation',
      ctaUrl: actionUrl,
      footerNote: `Sent automatically by BuildHire on behalf of ${companyName}.`,
    }),
    previewSnippet,
    stageTone: 'urgent',
  };
}

export function buildPipelineStageEmail(
  input: PipelineStageEmailInput,
  baseUrl?: string
): RenderedEmailContent {
  const locale: EmailLocale = input.locale === 'ar' ? 'ar' : 'en';
  const candidateName = sanitizeSingleLineHeader(input.candidateName || 'Candidate', 120);
  const companyName = sanitizeSingleLineHeader(input.companyName || 'BuildHire Partner', 140);
  const jobTitle = sanitizeSingleLineHeader(input.jobTitle || 'Construction Role', 180);
  const stageMeta = STAGE_COPY[input.newStage] ?? STAGE_COPY.UNDER_REVIEW;
  const previousLabel = input.previousStage
    ? STAGE_COPY[input.previousStage as PipelineStageCode]?.[
        locale === 'ar' ? 'labelAr' : 'labelEn'
      ] || input.previousStage
    : '';
  const note = (input.employerNote || '').trim().slice(0, 500);
  const origin = sanitizeBaseUrl(baseUrl);
  const actionUrl = `${origin}/#messaging-workspace`;

  if (locale === 'ar') {
    const subject = sanitizeSingleLineHeader(
      `تحديث حالة الطلب (${stageMeta.labelAr}): ${jobTitle} — ${companyName}`,
      220
    );
    const previewSnippet = sanitizeSingleLineHeader(
      `تم تحديث مرحلة طلبك لوظيفة ${jobTitle} في ${companyName} إلى "${stageMeta.labelAr}".`,
      500
    );
    const textBody = [
      `مرحباً ${candidateName}،`,
      '',
      `${stageMeta.headlineAr} لوظيفة "${jobTitle}" في ${companyName}.`,
      previousLabel
        ? `المرحلة السابقة: ${previousLabel} ← المرحلة الحالية: ${stageMeta.labelAr}`
        : `المرحلة الحالية: ${stageMeta.labelAr}`,
      '',
      stageMeta.summaryAr,
      note ? `\nملاحظة فريق التوظيف:\n${note}` : '',
      '',
      `الخطوة التالية: ${stageMeta.nextStepsAr}`,
      `متابعة الطلب والمحادثات: ${actionUrl}`,
    ]
      .filter(Boolean)
      .join('\n');

    const bodyHtml = `
      <p style="margin:0 0 12px 0;">مرحباً <strong>${escapeHtml(candidateName)}</strong>،</p>
      <p style="margin:0 0 12px 0;">${escapeHtml(stageMeta.summaryAr)}</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <tr>
          <td style="padding:12px 14px;font-size:13px;color:#0f172a;">
            <div><strong>الوظيفة:</strong> ${escapeHtml(jobTitle)}</div>
            <div><strong>الشركة:</strong> ${escapeHtml(companyName)}</div>
            ${previousLabel ? `<div><strong>المرحلة السابقة:</strong> ${escapeHtml(previousLabel)}</div>` : ''}
            <div><strong>المرحلة الحالية:</strong> ${escapeHtml(stageMeta.labelAr)}</div>
          </td>
        </tr>
      </table>
      ${
        note
          ? `<div style="margin:14px 0;padding:12px 14px;border-radius:8px;background-color:#fffbeb;border:1px solid #fde68a;color:#92400e;"><strong>ملاحظة:</strong> ${escapeHtml(note)}</div>`
          : ''
      }
      <p style="margin:12px 0 0 0;color:#475569;">${escapeHtml(stageMeta.nextStepsAr)}</p>
    `;

    return {
      subject,
      textBody,
      htmlBody: wrapBrandedEmailHtml({
        locale: 'ar',
        eyebrow: 'تحديث مراحل التوظيف',
        headline: stageMeta.headlineAr,
        badgeLabel: stageMeta.labelAr,
        badgeBg: stageMeta.badgeBg,
        badgeFg: stageMeta.badgeFg,
        bodyHtml,
        ctaLabel: 'عرض حالة الطلب والرسائل',
        ctaUrl: actionUrl,
        footerNote: `تم إرسال هذا التحديث تلقائياً عند تغيير مرحلة طلبك في ${companyName}.`,
      }),
      previewSnippet,
      stageTone: stageMeta.tone,
    };
  }

  const subject = sanitizeSingleLineHeader(
    `Application Update (${stageMeta.labelEn}): ${jobTitle} at ${companyName}`,
    220
  );
  const previewSnippet = sanitizeSingleLineHeader(
    `Your application for ${jobTitle} at ${companyName} moved to ${stageMeta.labelEn}.`,
    500
  );
  const textBody = [
    `Hi ${candidateName},`,
    '',
    `${stageMeta.headlineEn} for "${jobTitle}" at ${companyName}.`,
    previousLabel
      ? `Pipeline Transition: ${previousLabel} -> ${stageMeta.labelEn}`
      : `Current Stage: ${stageMeta.labelEn}`,
    '',
    stageMeta.summaryEn,
    note ? `\nHiring Team Note:\n${note}` : '',
    '',
    `Next Step: ${stageMeta.nextStepsEn}`,
    `Open your BuildHire application & inbox: ${actionUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi <strong>${escapeHtml(candidateName)}</strong>,</p>
    <p style="margin:0 0 12px 0;">${escapeHtml(stageMeta.summaryEn)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
      <tr>
        <td style="padding:12px 14px;font-size:13px;color:#0f172a;">
          <div><strong>Role:</strong> ${escapeHtml(jobTitle)}</div>
          <div><strong>Company:</strong> ${escapeHtml(companyName)}</div>
          ${previousLabel ? `<div><strong>Previous Stage:</strong> ${escapeHtml(previousLabel)}</div>` : ''}
          <div><strong>New Stage:</strong> ${escapeHtml(stageMeta.labelEn)}</div>
        </td>
      </tr>
    </table>
    ${
      note
        ? `<div style="margin:14px 0;padding:12px 14px;border-radius:8px;background-color:#fffbeb;border:1px solid #fde68a;color:#92400e;"><strong>Hiring Note:</strong> ${escapeHtml(note)}</div>`
        : ''
    }
    <p style="margin:12px 0 0 0;color:#475569;">${escapeHtml(stageMeta.nextStepsEn)}</p>
  `;

  return {
    subject,
    textBody,
    htmlBody: wrapBrandedEmailHtml({
      locale: 'en',
      eyebrow: 'Pipeline Stage Update',
      headline: stageMeta.headlineEn,
      badgeLabel: stageMeta.labelEn,
      badgeBg: stageMeta.badgeBg,
      badgeFg: stageMeta.badgeFg,
      bodyHtml,
      ctaLabel: 'View Application & Inbox',
      ctaUrl: actionUrl,
      footerNote: `Automated hiring pipeline notification sent via BuildHire for ${companyName}.`,
    }),
    previewSnippet,
    stageTone: stageMeta.tone,
  };
}

export function renderNotificationEmail(
  input: NotificationTemplateInput,
  baseUrl?: string
): RenderedEmailContent {
  if (input.eventType === 'JOB_INVITATION') {
    return buildJobInvitationEmail(input, baseUrl);
  }
  return buildPipelineStageEmail(input, baseUrl);
}

export interface JobAlertDigestItem {
  id: string;
  title: string;
  companyName: string;
  siteLocation: string;
  salaryMin: number;
  salaryMax: number;
  salaryCurrency: string;
  includeMonthlyPackage?: boolean;
  noticePeriod?: string;
}

export interface JobAlertDigestEmailInput {
  locale?: EmailLocale;
  candidateName: string;
  alertName: string;
  categoryLabel?: string;
  cityLabel?: string;
  minSalary?: number;
  jobs: JobAlertDigestItem[];
}

export function renderJobAlertDigestEmail(
  input: JobAlertDigestEmailInput,
  baseUrl?: string
): RenderedEmailContent {
  const locale: EmailLocale = input.locale === 'ar' ? 'ar' : 'en';
  const candidateName = sanitizeSingleLineHeader(input.candidateName || 'Candidate', 120);
  const alertName = sanitizeSingleLineHeader(input.alertName || 'Saved Job Alert', 100);
  const categoryLabel = sanitizeSingleLineHeader(input.categoryLabel || '', 120);
  const cityLabel = sanitizeSingleLineHeader(input.cityLabel || '', 120);
  const minSalary = Math.max(0, Math.round(Number(input.minSalary) || 0));
  const jobs = input.jobs.slice(0, 10).map((job) => ({
    id: sanitizeSingleLineHeader(job.id || '', 128),
    title: sanitizeSingleLineHeader(job.title || 'Construction Role', 180),
    companyName: sanitizeSingleLineHeader(job.companyName || 'BuildHire Partner', 140),
    siteLocation: sanitizeSingleLineHeader(job.siteLocation || 'Egypt', 120),
    salaryMin: Math.max(0, Math.round(Number(job.salaryMin) || 0)),
    salaryMax: Math.max(0, Math.round(Number(job.salaryMax) || 0)),
    salaryCurrency: sanitizeSingleLineHeader(job.salaryCurrency || 'L.E.', 10),
    includeMonthlyPackage: job.includeMonthlyPackage !== false,
    noticePeriod: sanitizeSingleLineHeader(job.noticePeriod || '', 80),
  }));
  const origin = sanitizeBaseUrl(baseUrl);
  const actionUrl = `${origin}/#career-hub`;

  if (locale === 'ar') {
    const subject = sanitizeSingleLineHeader(
      `تنبيه وظائف (${jobs.length} مطابقة): ${alertName}`,
      220
    );
    const previewSnippet = sanitizeSingleLineHeader(
      `تم العثور على ${jobs.length} وظيفة مطابقة لتنبيه "${alertName}" على منصة BuildHire.`,
      500
    );
    const filterSummaryParts = [
      categoryLabel ? `التخصص: ${categoryLabel}` : '',
      cityLabel ? `المدينة: ${cityLabel}` : '',
      minSalary > 0 ? `الحد الأدنى للراتب: ${minSalary.toLocaleString()} L.E.` : '',
    ].filter(Boolean);

    const textLines = [
      `مرحباً ${candidateName}،`,
      '',
      `إليك أحدث الوظائف المطابقة لتنبيه الوظائف المحفوظ "${alertName}":`,
      filterSummaryParts.length > 0 ? filterSummaryParts.join(' · ') : '',
      '',
      ...jobs.map(
        (j, idx) =>
          `${idx + 1}. ${j.title} — ${j.companyName} (${j.siteLocation}) · ${
            j.includeMonthlyPackage === false
              ? 'الراتب يُحدد بعد المقابلة'
              : `${j.salaryMin.toLocaleString()}–${j.salaryMax.toLocaleString()} ${j.salaryCurrency}/شهرياً`
          }`
      ),
      '',
      `استعراض الوظائف والتقديم في مركزي الوظيفي: ${actionUrl}`,
    ].filter(Boolean);

    const rowsHtml = jobs
      .map(
        (j) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">
          <div style="font-weight:700;color:#0f172a;font-size:14px;">${escapeHtml(j.title)}</div>
          <div style="color:#475569;font-size:12px;margin-top:2px;">${escapeHtml(j.companyName)} · ${escapeHtml(j.siteLocation)}</div>
          <div style="color:#b45309;font-weight:600;font-size:12px;margin-top:4px;">${
            j.includeMonthlyPackage === false
              ? 'الراتب يُحدد بعد المقابلة'
              : `${escapeHtml(j.salaryMin.toLocaleString())} – ${escapeHtml(j.salaryMax.toLocaleString())} ${escapeHtml(j.salaryCurrency)} / شهرياً`
          }</div>
        </td>
      </tr>`
      )
      .join('');

    const bodyHtml = `
      <p style="margin:0 0 12px 0;">مرحباً <strong>${escapeHtml(candidateName)}</strong>،</p>
      <p style="margin:0 0 12px 0;">رصدنا <strong>${jobs.length}</strong> فرصة عمل نشطة تطابق معايير تنبيه <strong>${escapeHtml(alertName)}</strong>.</p>
      ${
        filterSummaryParts.length > 0
          ? `<p style="margin:0 0 14px 0;font-size:12px;color:#64748b;">${escapeHtml(filterSummaryParts.join(' · '))}</p>`
          : ''
      }
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;background-color:#f8fafc;">
        ${rowsHtml}
      </table>
    `;

    return {
      subject,
      textBody: textLines.join('\n'),
      htmlBody: wrapBrandedEmailHtml({
        locale: 'ar',
        eyebrow: 'تنبيه وظائف مخصص',
        headline: `${jobs.length} وظيفة مطابقة لتنبيه ${alertName}`,
        badgeLabel: 'تنبيه فوري للوظائف',
        badgeBg: '#fef3c7',
        badgeFg: '#b45309',
        bodyHtml,
        ctaLabel: 'فتح مركزي الوظيفي في BuildHire',
        ctaUrl: actionUrl,
        footerNote: `تم إرسال ملخص التنبيه بناءً على اشتراكك في تنبيه "${alertName}".`,
      }),
      previewSnippet,
      stageTone: 'featured',
    };
  }

  const subject = sanitizeSingleLineHeader(
    `Job Alert (${jobs.length} match${jobs.length === 1 ? '' : 'es'}): ${alertName}`,
    220
  );
  const previewSnippet = sanitizeSingleLineHeader(
    `${jobs.length} matching construction & site-office job${jobs.length === 1 ? '' : 's'} for "${alertName}".`,
    500
  );
  const filterSummaryParts = [
    categoryLabel ? `Specialization: ${categoryLabel}` : '',
    cityLabel ? `City: ${cityLabel}` : '',
    minSalary > 0 ? `Min package: ${minSalary.toLocaleString()} L.E./mo` : '',
  ].filter(Boolean);

  const textLines = [
    `Hi ${candidateName},`,
    '',
    `Here are ${jobs.length} active job opening${jobs.length === 1 ? '' : 's'} matching your alert "${alertName}":`,
    filterSummaryParts.length > 0 ? filterSummaryParts.join(' · ') : '',
    '',
    ...jobs.map(
      (j, idx) =>
        `${idx + 1}. ${j.title} — ${j.companyName} (${j.siteLocation}) · ${
          j.includeMonthlyPackage === false
            ? 'Competitive / Undisclosed Package'
            : `${j.salaryMin.toLocaleString()}–${j.salaryMax.toLocaleString()} ${j.salaryCurrency}/mo`
        }`
    ),
    '',
    `Open your Career Hub to review & apply: ${actionUrl}`,
  ].filter(Boolean);

  const rowsHtml = jobs
    .map(
      (j) => `
    <tr>
      <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">
        <div style="font-weight:700;color:#0f172a;font-size:14px;">${escapeHtml(j.title)}</div>
        <div style="color:#475569;font-size:12px;margin-top:2px;">${escapeHtml(j.companyName)} · ${escapeHtml(j.siteLocation)}</div>
        <div style="color:#b45309;font-weight:600;font-size:12px;margin-top:4px;">${
          j.includeMonthlyPackage === false
            ? 'Competitive / Undisclosed Package'
            : `${escapeHtml(j.salaryMin.toLocaleString())} – ${escapeHtml(j.salaryMax.toLocaleString())} ${escapeHtml(j.salaryCurrency)} / month`
        }</div>
      </td>
    </tr>`
    )
    .join('');

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">Hi <strong>${escapeHtml(candidateName)}</strong>,</p>
    <p style="margin:0 0 12px 0;">We found <strong>${jobs.length}</strong> active opening${jobs.length === 1 ? '' : 's'} matching your saved job alert <strong>${escapeHtml(alertName)}</strong>.</p>
    ${
      filterSummaryParts.length > 0
        ? `<p style="margin:0 0 14px 0;font-size:12px;color:#64748b;">${escapeHtml(filterSummaryParts.join(' · '))}</p>`
        : ''
    }
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;background-color:#f8fafc;">
      ${rowsHtml}
    </table>
  `;

  return {
    subject,
    textBody: textLines.join('\n'),
    htmlBody: wrapBrandedEmailHtml({
      locale: 'en',
      eyebrow: 'Job Match Alert',
      headline: `${jobs.length} Matching Role${jobs.length === 1 ? '' : 's'} — ${alertName}`,
      badgeLabel: 'Instant Job Alert',
      badgeBg: '#fef3c7',
      badgeFg: '#b45309',
      bodyHtml,
      ctaLabel: 'Open Career Hub',
      ctaUrl: actionUrl,
      footerNote: `Sent via your BuildHire Career Hub alert "${alertName}".`,
    }),
    previewSnippet,
    stageTone: 'featured',
  };
}

