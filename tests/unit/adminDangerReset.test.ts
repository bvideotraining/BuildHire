import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_BOOTSTRAP_EMAIL_ADDRESS,
  canAccessDangerousAdminSection,
  DANGER_RESET_OPTIONS,
  getDangerResetOption,
  isProtectedAdminUser,
  type DangerResetScope,
} from '../../src/lib/adminDangerCatalog.ts';

const EXPECTED_SCOPES: DangerResetScope[] = [
  'reset_all_except_cms',
  'reset_jobs',
  'reset_job_seekers',
  'reset_employers',
  'reset_secrets',
  'reset_dropdowns',
  'reset_resumes_talents_profiles',
];

describe('Admin Dangerous Section Catalog & Access Guard Tests', () => {
  it('defines all 7 requested destructive reset scopes with bilingual copy and Firestore targets', () => {
    const scopes = DANGER_RESET_OPTIONS.map((item) => item.scope);
    assert.deepEqual(scopes, EXPECTED_SCOPES);

    for (const scope of EXPECTED_SCOPES) {
      const opt = getDangerResetOption(scope);
      assert.ok(opt.titleEn.length > 5);
      assert.ok(opt.titleAr.length > 5);
      assert.ok(opt.descriptionEn.length > 10);
      assert.ok(opt.descriptionAr.length > 10);
      assert.ok(opt.warningEn.length > 10);
      assert.ok(opt.warningAr.length > 10);
      assert.ok(opt.collections.length >= 2);
      assert.equal(opt.preservesCms, true);
    }

    const fullReset = getDangerResetOption('reset_all_except_cms');
    assert.equal(fullReset.severity, 'CRITICAL');
    assert.equal(fullReset.collections.includes('cmsPages'), false);
    assert.equal(fullReset.collections.includes('cmsContent'), false);
    assert.equal(fullReset.collections.includes('siteConfig/branding'), false);
    assert.equal(fullReset.collections.includes('siteConfig/menus'), false);
    assert.equal(fullReset.collections.includes('siteConfig/blog'), false);
    assert.equal(fullReset.collections.includes('jobs'), true);
    assert.equal(fullReset.collections.includes('seekerProfiles'), true);
    assert.equal(fullReset.collections.includes('employerCompanies'), true);
    assert.equal(fullReset.collections.includes('adminSecrets'), true);
    assert.equal(fullReset.collections.includes('siteConfig/dropdowns'), true);
  });

  it('restricts Dangerous section visibility exclusively to ADMIN and hides it from Employer and Job Seeker roles', () => {
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: true, effectiveRole: 'ADMIN' }),
      true
    );
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: false, effectiveRole: 'ADMIN' }),
      false
    );
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: false, effectiveRole: 'EMPLOYER' }),
      false
    );
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: true, effectiveRole: 'EMPLOYER' }),
      false
    );
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: false, effectiveRole: 'JOB_SEEKER' }),
      false
    );
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: true, effectiveRole: 'JOB_SEEKER' }),
      false
    );
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: false, effectiveRole: 'BLOGGER' }),
      false
    );
    assert.equal(
      canAccessDangerousAdminSection({ isAdmin: false, effectiveRole: null }),
      false
    );
  });

  it('always protects active admin accounts, bootstrap admin email, and admins-collection members from user deletion', () => {
    const adminUids = new Set<string>(['adm-99']);

    assert.equal(
      isProtectedAdminUser({
        uid: 'actor-1',
        actorUid: 'actor-1',
        primaryRole: 'JOB_SEEKER',
      }),
      true
    );
    assert.equal(
      isProtectedAdminUser({
        uid: 'user-2',
        actorUid: 'actor-1',
        primaryRole: 'ADMIN',
      }),
      true
    );
    assert.equal(
      isProtectedAdminUser({
        uid: 'user-3',
        actorUid: 'actor-1',
        primaryRole: 'JOB_SEEKER',
        email: ADMIN_BOOTSTRAP_EMAIL_ADDRESS.toUpperCase(),
      }),
      true
    );
    assert.equal(
      isProtectedAdminUser({
        uid: 'adm-99',
        actorUid: 'actor-1',
        primaryRole: 'EMPLOYER',
        adminUids,
      }),
      true
    );
    assert.equal(
      isProtectedAdminUser({
        uid: 'seeker-44',
        actorUid: 'actor-1',
        primaryRole: 'JOB_SEEKER',
        email: 'candidate@example.com',
        adminUids,
      }),
      false
    );
    assert.equal(
      isProtectedAdminUser({
        uid: 'employer-55',
        actorUid: 'actor-1',
        primaryRole: 'EMPLOYER',
        email: 'hr@company.com',
        adminUids,
      }),
      false
    );
  });
});
