import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILT_IN_ADMIN_SECRETS,
  isAllowedPublicWebhookUrl,
  maskSecretValue,
  validateSecretKeyName,
  validateSecretValue,
} from '../../src/lib/adminSecretsCatalog.ts';
import {
  buildAdminSecretSummaries,
  clearAllRuntimeAdminSecrets,
  deleteRuntimeAdminSecret,
  resetRuntimeSecretsForTests,
  upsertRuntimeAdminSecret,
} from '../../server/adminSecretsStore.ts';

const REQUIRED_SECRET_KEYS = [
  'EMAIL_WEBHOOK_URL',
  'RESEND_API_KEY',
  'SMTP_PORT',
  'EMAIL_FROM',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_HOST',
  'LINKEDIN_CLIENT_SECRET',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_MODEL',
  'GEMINI_API_KEY',
];

describe('Admin Secrets Catalog & Runtime Store Unit Tests', () => {
  afterEach(() => {
    resetRuntimeSecretsForTests(true);
  });

  it('includes all 11 requested server secret keys in BUILT_IN_ADMIN_SECRETS', () => {
    const definedKeys = new Set(BUILT_IN_ADMIN_SECRETS.map((item) => item.key));
    for (const key of REQUIRED_SECRET_KEYS) {
      assert.ok(definedKeys.has(key), `Missing built-in secret definition for ${key}`);
    }
  });

  it('validates custom future key names and blocks client/system-reserved env variables', () => {
    assert.deepEqual(validateSecretKeyName('stripe_secret_key'), {
      valid: true,
      normalizedKey: 'STRIPE_SECRET_KEY',
    });
    assert.equal(validateSecretKeyName('VITE_GEMINI_KEY').valid, false);
    assert.equal(validateSecretKeyName('NEXT_PUBLIC_FOO').valid, false);
    assert.equal(validateSecretKeyName('PORT').valid, false);
    assert.equal(validateSecretKeyName('NODE_OPTIONS').valid, false);
    assert.equal(validateSecretKeyName('APP_URL').valid, false);
    assert.equal(validateSecretKeyName('1_INVALID').valid, false);
    assert.equal(validateSecretKeyName('A').valid, false);
  });

  it('enforces value hygiene, port bounds, email format, and public HTTPS webhook SSRF guard', () => {
    assert.equal(validateSecretValue('RESEND_API_KEY', 're_live_123456\r\nBcc:evil').valid, false);
    assert.equal(validateSecretValue('GEMINI_API_KEY', 'MY_GEMINI_API_KEY').valid, false);
    assert.equal(validateSecretValue('SMTP_PORT', '587').valid, true);
    assert.equal(validateSecretValue('SMTP_PORT', '70000').valid, false);
    assert.equal(validateSecretValue('EMAIL_FROM', 'hr@buildhire.example').valid, true);
    assert.equal(validateSecretValue('EMAIL_FROM', 'not-an-email').valid, false);

    assert.equal(isAllowedPublicWebhookUrl('https://hooks.example.com/email'), true);
    assert.equal(isAllowedPublicWebhookUrl('http://127.0.0.1:8080/hook'), false);
    assert.equal(isAllowedPublicWebhookUrl('http://169.254.169.254/latest/meta-data'), false);
    assert.equal(isAllowedPublicWebhookUrl('https://10.0.0.5/webhook'), false);
    assert.equal(validateSecretValue('EMAIL_WEBHOOK_URL', 'http://localhost:3000/hook').valid, false);
  });

  it('masks sensitive secret values while exposing non-sensitive config previews', () => {
    assert.equal(maskSecretValue('re_1234567890abcdef', true), 're••••••••cdef');
    assert.equal(maskSecretValue('abcd', true), '••••');
    assert.equal(maskSecretValue('smtp.gmail.com', false), 'smtp.gmail.com');
    assert.equal(maskSecretValue('MY_GEMINI_API_KEY', true), '');
  });

  it('upserts built-in and custom secrets into runtime process.env and restores cleanly on delete', async () => {
    const prevSmtpHost = process.env.SMTP_HOST;

    const smtpSummary = await upsertRuntimeAdminSecret({
      rawKey: 'SMTP_HOST',
      rawValue: 'smtp.postmarkapp.com',
      actorUid: 'admin-1',
      actorName: 'Platform Admin',
    });
    assert.equal(smtpSummary.configured, true);
    assert.equal(smtpSummary.source, 'admin_override');
    assert.equal(process.env.SMTP_HOST, 'smtp.postmarkapp.com');

    const customSummary = await upsertRuntimeAdminSecret({
      rawKey: 'STRIPE_SECRET_KEY',
      rawValue: 'sk_live_abc123xyz789',
      category: 'CUSTOM',
      description: 'Future billing secret',
      isSensitive: true,
      actorUid: 'admin-1',
      actorName: 'Platform Admin',
    });
    assert.equal(customSummary.isCustom, true);
    assert.equal(customSummary.previewValue, 'sk••••••••z789');
    assert.equal(process.env.STRIPE_SECRET_KEY, 'sk_live_abc123xyz789');

    const allSummaries = buildAdminSecretSummaries(process.env);
    assert.ok(allSummaries.some((s) => s.key === 'STRIPE_SECRET_KEY'));
    const resendEntry = allSummaries.find((s) => s.key === 'RESEND_API_KEY');
    assert.ok(resendEntry);

    await deleteRuntimeAdminSecret({ rawKey: 'STRIPE_SECRET_KEY' });
    assert.equal(process.env.STRIPE_SECRET_KEY, undefined);

    const smtpReset = await deleteRuntimeAdminSecret({ rawKey: 'SMTP_HOST' });
    assert.equal(smtpReset.key, 'SMTP_HOST');
    if (prevSmtpHost === undefined) {
      assert.equal(process.env.SMTP_HOST, undefined);
    }
  });

  it('clears all runtime secret overrides cleanly via clearAllRuntimeAdminSecrets', async () => {
    await upsertRuntimeAdminSecret({
      rawKey: 'RESEND_API_KEY',
      rawValue: 're_test_999888777',
      actorUid: 'admin-1',
      actorName: 'Platform Admin',
    });
    await upsertRuntimeAdminSecret({
      rawKey: 'CUSTOM_GATEWAY_TOKEN',
      rawValue: 'gw_secret_123456',
      category: 'CUSTOM',
      actorUid: 'admin-1',
      actorName: 'Platform Admin',
    });

    assert.equal(process.env.RESEND_API_KEY, 're_test_999888777');
    assert.equal(process.env.CUSTOM_GATEWAY_TOKEN, 'gw_secret_123456');

    const cleared = await clearAllRuntimeAdminSecrets();
    assert.ok(cleared.clearedKeys.includes('RESEND_API_KEY'));
    assert.ok(cleared.clearedKeys.includes('CUSTOM_GATEWAY_TOKEN'));
    assert.equal(process.env.CUSTOM_GATEWAY_TOKEN, undefined);
  });
});
