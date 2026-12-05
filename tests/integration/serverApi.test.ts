import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

process.env.BUILDHIRE_NO_LISTEN = '1';

describe('Express Backend API Integration Tests', () => {
  let server: Server;
  let baseUrl = '';

  before(async () => {
    const { createBuildHireApp } = await import('../../server.ts');
    const app = await createBuildHireApp({ includeStaticOrVite: false });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('returns 200 OK for GET /api/health and GET /api/settings/status', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; service: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.service, 'buildhire-api');

    const prevModel = process.env.ANTHROPIC_MODEL;
    process.env.ANTHROPIC_MODEL = 'Sonnet';
    const statusRes = await fetch(`${baseUrl}/api/settings/status`);
    if (prevModel === undefined) delete process.env.ANTHROPIC_MODEL;
    else process.env.ANTHROPIC_MODEL = prevModel;

    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      ok: boolean;
      defaultModel: string;
      anthropicModel: string;
      hasFirebaseApiKey: boolean;
      resumeBankClaudeModel: string;
      resumeBankClaudeEffort: string;
    };
    assert.equal(statusJson.ok, true);
    assert.equal(statusJson.defaultModel, 'gemini-4-hydrogen');
    assert.equal(statusJson.anthropicModel, 'claude-sonnet-4-5-20250929');
    assert.equal(statusJson.resumeBankClaudeModel, 'claude-sonnet-5-5');
    assert.equal(statusJson.resumeBankClaudeEffort, 'medium');
    assert.equal(typeof statusJson.hasFirebaseApiKey, 'boolean');
  });

  it('rejects unauthenticated requests to protected resume, AI, and email routes with 401', async () => {
    const protectedEndpoints = [
      '/api/resumes/parse',
      '/api/resumes/extract-excel',
      '/api/resume-bank/extract',
      '/api/resumes/ats-analyze',
      '/api/notifications/send',
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 401, `Expected 401 on unauthenticated POST ${endpoint}`);
    }

    const forgedRes = await fetch(`${baseUrl}/api/resumes/extract-excel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid-token-value',
      },
      body: JSON.stringify({ fileName: 'cv.pdf', fileBase64: 'JVBERi0xLjQK' }),
    });
    assert.equal(forgedRes.status, 401, 'Expected 401 for invalid token on /api/resumes/extract-excel');

    const forgedBankRes = await fetch(`${baseUrl}/api/resume-bank/extract`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid-token-value',
      },
      body: JSON.stringify({ fileName: 'cv.pdf', fileBase64: 'JVBERi0xLjQK' }),
    });
    assert.equal(forgedBankRes.status, 401, 'Expected 401 for invalid token on /api/resume-bank/extract');
  });

  it('validates LinkedIn OAuth callback query parameters and returns 404 JSON on unknown /api routes', async () => {
    const cbRes = await fetch(`${baseUrl}/auth/linkedin/callback`);
    assert.equal(cbRes.status, 400);
    const html = await cbRes.text();
    assert.ok(html.includes('Missing LinkedIn authorization code or security state'));

    const missingApi = await fetch(`${baseUrl}/api/nonexistent-route`);
    assert.equal(missingApi.status, 404);
    const body = (await missingApi.json()) as { error: string };
    assert.equal(body.error, 'API endpoint not found.');
  });
});
