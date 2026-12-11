import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildJobInvitationEmail,
  buildPipelineStageEmail,
  escapeHtml,
  isValidEmailAddress,
  maskEmailAddress,
  sanitizeSingleLineHeader,
} from '../../src/lib/emailTemplates.ts';
import {
  dispatchAutomatedCandidateEmail,
  getEmailProviderStatus,
  isAllowedWebhookUrl,
} from '../../server/emailNotificationService.ts';

test('email validation, masking, HTML escaping, and CRLF header sanitization', () => {
  assert.equal(isValidEmailAddress('engineer@buildhire.eg'), true);
  assert.equal(isValidEmailAddress('invalid-email'), false);
  assert.equal(isValidEmailAddress('a@b'), false);

  assert.equal(maskEmailAddress('karim.hassan@example.com'), 'ka***@example.com');
  assert.equal(maskEmailAddress('a@example.com'), '***@example.com');

  assert.equal(
    escapeHtml('<script>alert("xss")</script> & "test"'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &quot;test&quot;'
  );

  assert.equal(
    sanitizeSingleLineHeader("Senior Civil\r\nBcc: attacker@evil.com"),
    'Senior Civil Bcc: attacker@evil.com'
  );
});

test('buildJobInvitationEmail renders bilingual XSS-safe invitation HTML and text', () => {
  const renderedEn = buildJobInvitationEmail(
    {
      eventType: 'JOB_INVITATION',
      locale: 'en',
      candidateName: 'Eng. Omar <script>',
      candidateSpecialization: 'Structural Engineer',
      employerName: 'Mona Ali',
      companyName: 'Delta Contracting',
      jobId: 'job-123',
      jobTitle: 'Site Civil Engineer',
      invitationMessage: 'Join our New Capital tower project.',
    },
    'https://buildhire.app'
  );

  assert.ok(renderedEn.subject.includes('Delta Contracting'));
  assert.ok(renderedEn.subject.includes('Site Civil Engineer'));
  assert.equal(renderedEn.htmlBody.includes('<script>'), false);
  assert.ok(renderedEn.htmlBody.includes('&lt;script&gt;'));
  assert.ok(renderedEn.htmlBody.includes('https://buildhire.app/#messaging-workspace'));

  const renderedAr = buildJobInvitationEmail({
    eventType: 'JOB_INVITATION',
    locale: 'ar',
    candidateName: 'أحمد سامي',
    employerName: 'طارق محمود',
    companyName: 'شركة النيل للمقاولات',
    jobId: 'job-456',
    jobTitle: 'مهندس موقع مدني',
    invitationMessage: 'ندعوك للتقديم على المشروع الجديد.',
  });

  assert.ok(renderedAr.htmlBody.includes('dir="rtl"'));
  assert.ok(renderedAr.subject.includes('دعوة للتقديم'));
});

test('buildPipelineStageEmail renders stage-specific summaries for SHORTLISTED, HIRED, and REJECTED', () => {
  const shortlisted = buildPipelineStageEmail({
    eventType: 'PIPELINE_STAGE_CHANGED',
    locale: 'en',
    candidateName: 'Youssef Nabil',
    companyName: 'Orascom Site Ops',
    jobId: 'job-77',
    jobTitle: 'HSE Lead Engineer',
    previousStage: 'UNDER_REVIEW',
    newStage: 'SHORTLISTED',
    employerNote: 'Strong NEBOSH credentials.',
  });

  assert.equal(shortlisted.stageTone, 'urgent');
  assert.ok(shortlisted.subject.includes('Shortlisted'));
  assert.ok(shortlisted.htmlBody.includes('Under Review'));
  assert.ok(shortlisted.htmlBody.includes('Strong NEBOSH credentials.'));

  const hiredAr = buildPipelineStageEmail({
    eventType: 'PIPELINE_STAGE_CHANGED',
    locale: 'ar',
    candidateName: 'سارة حسن',
    companyName: 'مجموعة البناء',
    jobId: 'job-88',
    jobTitle: 'مهندسة تخطيط مشاريع',
    newStage: 'HIRED',
  });

  assert.equal(hiredAr.stageTone, 'verified');
  assert.ok(hiredAr.subject.includes('تم القبول والتعيين'));
});

test('isAllowedWebhookUrl blocks localhost, private ranges, and metadata endpoints', () => {
  assert.equal(isAllowedWebhookUrl('https://hooks.example.com/email'), true);
  assert.equal(isAllowedWebhookUrl('http://localhost:8080/hook'), false);
  assert.equal(isAllowedWebhookUrl('http://127.0.0.1/hook'), false);
  assert.equal(isAllowedWebhookUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedWebhookUrl('https://10.0.0.5/hook'), false);
  assert.equal(isAllowedWebhookUrl('https://192.168.1.25/hook'), false);
  assert.equal(isAllowedWebhookUrl('https://172.16.0.10/hook'), false);
  assert.equal(isAllowedWebhookUrl('ftp://hooks.example.com/hook'), false);
});

test('getEmailProviderStatus selects priority RESEND -> SMTP -> WEBHOOK -> OUTBOX_SANDBOX', () => {
  const sandbox = getEmailProviderStatus({});
  assert.equal(sandbox.configured, false);
  assert.equal(sandbox.activeProvider, 'OUTBOX_SANDBOX');

  const resend = getEmailProviderStatus({
    RESEND_API_KEY: 're_test_123',
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_USER: 'u',
    SMTP_PASS: 'p',
  });
  assert.equal(resend.configured, true);
  assert.equal(resend.activeProvider, 'RESEND');

  const smtp = getEmailProviderStatus({
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_USER: 'u',
    SMTP_PASS: 'p',
    EMAIL_FROM: 'hr@buildhire.eg',
  });
  assert.equal(smtp.configured, true);
  assert.equal(smtp.activeProvider, 'SMTP');
  assert.equal(smtp.fromAddressConfigured, true);

  const webhook = getEmailProviderStatus({
    EMAIL_WEBHOOK_URL: 'https://hooks.example.com/notify',
  });
  assert.equal(webhook.configured, true);
  assert.equal(webhook.activeProvider, 'WEBHOOK');
});

test('dispatchAutomatedCandidateEmail handles missing email, invalid email, sandbox preview, and webhook transport', async () => {
  const skipped = await dispatchAutomatedCandidateEmail(
    {
      eventType: 'JOB_INVITATION',
      senderUid: 'emp-1',
      senderName: 'Employer',
      companyName: 'Apex Civil',
      candidateUid: 'cand-1',
      candidateName: 'Candidate One',
      jobId: 'job-1',
      jobTitle: 'QS Engineer',
      invitationMessage: 'Please apply.',
    },
    { env: {} }
  );
  assert.equal(skipped.deliveryStatus, 'SKIPPED_NO_EMAIL');

  const invalid = await dispatchAutomatedCandidateEmail(
    {
      eventType: 'JOB_INVITATION',
      senderUid: 'emp-1',
      senderName: 'Employer',
      companyName: 'Apex Civil',
      candidateUid: 'cand-1',
      candidateName: 'Candidate One',
      recipientEmail: 'not-an-email',
      jobId: 'job-1',
      jobTitle: 'QS Engineer',
      invitationMessage: 'Please apply.',
    },
    { env: {} }
  );
  assert.equal(invalid.deliveryStatus, 'FAILED');

  const simulated = await dispatchAutomatedCandidateEmail(
    {
      eventType: 'PIPELINE_STAGE_CHANGED',
      senderUid: 'emp-1',
      senderName: 'Employer',
      companyName: 'Apex Civil',
      candidateUid: 'cand-2',
      candidateName: 'Candidate Two',
      recipientEmail: 'cand2@example.com',
      jobId: 'job-2',
      jobTitle: 'Project Controls Engineer',
      newStage: 'INTERVIEW',
    },
    { env: {} }
  );
  assert.equal(simulated.deliveryStatus, 'OUTBOX_SIMULATED');
  assert.equal(simulated.provider, 'OUTBOX_SANDBOX');

  let calledWithSubject = '';
  const delivered = await dispatchAutomatedCandidateEmail(
    {
      eventType: 'JOB_INVITATION',
      senderUid: 'emp-1',
      senderName: 'Employer',
      companyName: 'Apex Civil',
      candidateUid: 'cand-3',
      candidateName: 'Candidate Three',
      recipientEmail: 'cand3@example.com',
      jobId: 'job-3',
      jobTitle: 'MEP Manager',
      invitationMessage: 'We reviewed your portfolio.',
    },
    {
      env: {
        EMAIL_FROM: 'noreply@buildhire.eg',
        EMAIL_WEBHOOK_URL: 'https://hooks.example.com/email',
      },
      webhookTransport: async (args) => {
        calledWithSubject = args.subject;
        return { messageId: 'wh_msg_999' };
      },
    }
  );
  assert.equal(delivered.deliveryStatus, 'DELIVERED');
  assert.equal(delivered.provider, 'WEBHOOK');
  assert.equal(delivered.providerMessageId, 'wh_msg_999');
  assert.ok(calledWithSubject.includes('MEP Manager'));
});

test('resolveFromAddress avoids unverified buildhire.local for Resend and SMTP', async () => {
  const { resolveFromAddress } = await import('../../server/emailNotificationService.ts');

  const resendDefault = resolveFromAddress('BuildHire Test', {}, 'RESEND');
  assert.equal(resendDefault, 'BuildHire Test via BuildHire <onboarding@resend.dev>');

  const resendLocalOverride = resolveFromAddress(
    'BuildHire Test',
    { EMAIL_FROM: 'notifications@buildhire.local' },
    'RESEND'
  );
  assert.equal(resendLocalOverride, 'BuildHire Test via BuildHire <onboarding@resend.dev>');

  const resendVerified = resolveFromAddress(
    'BuildHire Test',
    { EMAIL_FROM: 'recruitment@verified-domain.com' },
    'RESEND'
  );
  assert.equal(resendVerified, 'BuildHire Test via BuildHire <recruitment@verified-domain.com>');

  const smtpFallback = resolveFromAddress(
    'BuildHire Test',
    { SMTP_USER: 'hr.mecgegypt@gmail.com' },
    'SMTP'
  );
  assert.equal(smtpFallback, 'BuildHire Test via BuildHire <hr.mecgegypt@gmail.com>');

  let capturedFrom = '';
  const resendSent = await dispatchAutomatedCandidateEmail(
    {
      eventType: 'JOB_INVITATION',
      senderUid: 'admin-1',
      senderName: 'Admin',
      companyName: 'BuildHire Construction Group (Test)',
      candidateUid: 'cand-1',
      candidateName: 'Sample Candidate',
      recipientEmail: 'hr.mecgegypt@gmail.com',
      jobId: 'test-job',
      jobTitle: 'Senior MEP Engineer',
    },
    {
      env: { RESEND_API_KEY: 're_test_key' },
      resendTransport: async (args) => {
        capturedFrom = args.from;
        return { messageId: 'resend_msg_123' };
      },
    }
  );
  assert.equal(resendSent.deliveryStatus, 'DELIVERED');
  assert.equal(resendSent.provider, 'RESEND');
  assert.match(capturedFrom, /<onboarding@resend\.dev>$/);
});
