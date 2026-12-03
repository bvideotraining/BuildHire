import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_FIREBASE_SETTING } from '../../src/db/seedSettingsData.ts';
import {
  computeAdminSyncPlan,
  normalizeFirebaseSettingsDoc,
  shouldGrantAdminRecord,
  stagePendingRoleChange,
  type PendingRoleChange,
} from '../../src/lib/roleSync.ts';

test('shouldGrantAdminRecord grants admin access only to active ADMIN accounts', () => {
  assert.equal(shouldGrantAdminRecord('ADMIN', 'ACTIVE'), true);
  assert.equal(shouldGrantAdminRecord('ADMIN'), true);
  assert.equal(shouldGrantAdminRecord('ADMIN', 'SUSPENDED'), false);
  assert.equal(shouldGrantAdminRecord('EMPLOYER', 'ACTIVE'), false);
  assert.equal(shouldGrantAdminRecord('JOB_SEEKER', 'ACTIVE'), false);
  assert.equal(shouldGrantAdminRecord('BLOGGER', 'ACTIVE'), false);
});

test('computeAdminSyncPlan computes missing grants and stale revocations accurately', () => {
  const plan = computeAdminSyncPlan(
    [
      { uid: 'u-admin-existing', primaryRole: 'ADMIN', accountStatus: 'ACTIVE' },
      { uid: 'u-admin-new', primaryRole: 'ADMIN', accountStatus: 'ACTIVE' },
      { uid: 'u-admin-suspended', primaryRole: 'ADMIN', accountStatus: 'SUSPENDED' },
      { uid: 'u-employer', primaryRole: 'EMPLOYER', accountStatus: 'ACTIVE' },
      { uid: 'u-seeker', primaryRole: 'JOB_SEEKER', accountStatus: 'ACTIVE' },
    ],
    ['u-admin-existing', 'u-admin-suspended', 'u-employer', 'u-orphan-removed']
  );

  assert.deepEqual(plan.toGrant, ['u-admin-new']);
  assert.deepEqual(plan.toRevoke.sort(), ['u-admin-suspended', 'u-employer', 'u-orphan-removed']);
  assert.equal(plan.inSyncCount, 4);
});

test('stagePendingRoleChange stages diffs and clears entry when reverted to original state', () => {
  let staged: Record<string, PendingRoleChange> = {};

  staged = stagePendingRoleChange(staged, {
    uid: 'u-1',
    displayName: 'Karim Mansour',
    currentRole: 'JOB_SEEKER',
    currentStatus: 'ACTIVE',
    nextRole: 'ADMIN',
  });

  assert.equal(Object.keys(staged).length, 1);
  assert.equal(staged['u-1'].previousRole, 'JOB_SEEKER');
  assert.equal(staged['u-1'].nextRole, 'ADMIN');
  assert.equal(staged['u-1'].nextStatus, 'ACTIVE');

  // Re-editing to EMPLOYER updates the staged record
  staged = stagePendingRoleChange(staged, {
    uid: 'u-1',
    displayName: 'Karim Mansour',
    currentRole: 'JOB_SEEKER',
    currentStatus: 'ACTIVE',
    nextRole: 'EMPLOYER',
  });
  assert.equal(staged['u-1'].nextRole, 'EMPLOYER');

  // Reverting back to JOB_SEEKER removes it from staged changes
  staged = stagePendingRoleChange(staged, {
    uid: 'u-1',
    displayName: 'Karim Mansour',
    currentRole: 'JOB_SEEKER',
    currentStatus: 'ACTIVE',
    nextRole: 'JOB_SEEKER',
  });
  assert.equal(Object.keys(staged).length, 0);
});

test('normalizeFirebaseSettingsDoc defaults autoSyncUserRoles to true for legacy Firestore docs', () => {
  const legacyDoc = normalizeFirebaseSettingsDoc(
    {
      forceLongPolling: false,
      maintenanceMode: true,
    },
    DEFAULT_FIREBASE_SETTING
  );

  assert.equal(legacyDoc.id, 'firebase');
  assert.equal(legacyDoc.forceLongPolling, false);
  assert.equal(legacyDoc.maintenanceMode, true);
  assert.equal(legacyDoc.autoSyncUserRoles, true);

  const manualDoc = normalizeFirebaseSettingsDoc(
    {
      autoSyncUserRoles: false,
    },
    DEFAULT_FIREBASE_SETTING
  );
  assert.equal(manualDoc.autoSyncUserRoles, false);
});
