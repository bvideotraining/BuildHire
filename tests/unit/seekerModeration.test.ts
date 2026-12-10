import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReactivatedProfilePatch,
  buildSuspendedProfilePatch,
  computeSeekerProfileCompleteness,
  isCatalogSeekerUid,
  isSeekerProfileVisibleInDirectory,
  joinAdminSeekerProfiles,
  mergeCatalogModerationIds,
  type SeekerProfileLike,
} from '../../src/lib/seekerModeration.ts';

function makeProfile(overrides: Partial<SeekerProfileLike> = {}): SeekerProfileLike {
  return {
    uid: 'user-101',
    displayName: 'Tariq Hassan',
    headline: 'Senior Civil Site Engineer',
    specialization: 'SITE_ENGINEERING',
    yearsExperience: 8,
    city: 'Cairo',
    availability: 'IMMEDIATE',
    willingToRelocate: true,
    remoteSiteOk: true,
    shiftWorkOk: false,
    privacy: 'PUBLIC',
    completenessScore: 95,
    certificationsText: 'PMP, OSHA 30-Hr',
    skillsText: 'AutoCAD, Primavera P6, Concrete QA/QC',
    ...overrides,
  };
}

describe('seekerModeration helpers', () => {
  it('hides suspended and HIDDEN profiles from Talent Directory visibility', () => {
    assert.equal(
      isSeekerProfileVisibleInDirectory({ privacy: 'PUBLIC', moderationStatus: 'ACTIVE' }),
      true
    );
    assert.equal(
      isSeekerProfileVisibleInDirectory({ privacy: 'EMPLOYERS_ONLY', moderationStatus: undefined }),
      true
    );
    assert.equal(
      isSeekerProfileVisibleInDirectory({ privacy: 'HIDDEN', moderationStatus: 'ACTIVE' }),
      false
    );
    assert.equal(
      isSeekerProfileVisibleInDirectory({ privacy: 'PUBLIC', moderationStatus: 'SUSPENDED' }),
      false
    );
    assert.equal(
      isSeekerProfileVisibleInDirectory({
        privacy: 'EMPLOYERS_ONLY',
        moderationStatus: 'SUSPENDED',
      }),
      false
    );
  });

  it('builds suspend and reactivate patches while preserving pre-suspend privacy', () => {
    const suspendPatch = buildSuspendedProfilePatch(
      'EMPLOYERS_ONLY',
      undefined,
      'Pending document verification'
    );
    assert.equal(suspendPatch.privacy, 'HIDDEN');
    assert.equal(suspendPatch.moderationStatus, 'SUSPENDED');
    assert.equal(suspendPatch.preSuspendPrivacy, 'EMPLOYERS_ONLY');
    assert.equal(suspendPatch.moderationNote, 'Pending document verification');

    const reactivatePatch = buildReactivatedProfilePatch(
      suspendPatch.preSuspendPrivacy,
      suspendPatch.privacy
    );
    assert.equal(reactivatePatch.privacy, 'EMPLOYERS_ONLY');
    assert.equal(reactivatePatch.moderationStatus, 'ACTIVE');
    assert.equal(reactivatePatch.moderationNote, '');

    const fallbackReactivate = buildReactivatedProfilePatch('HIDDEN', 'HIDDEN');
    assert.equal(fallbackReactivate.privacy, 'PUBLIC');
  });

  it('tracks hidden and deleted catalog seeker UIDs without overlaps', () => {
    let state = { hiddenSeekerUids: [] as string[], deletedSeekerUids: [] as string[] };
    state = mergeCatalogModerationIds(state, { hideUid: 'cand-01' });
    assert.deepEqual(state.hiddenSeekerUids, ['cand-01']);
    assert.deepEqual(state.deletedSeekerUids, []);

    state = mergeCatalogModerationIds(state, { deleteUid: 'cand-01' });
    assert.deepEqual(state.hiddenSeekerUids, []);
    assert.deepEqual(state.deletedSeekerUids, ['cand-01']);

    state = mergeCatalogModerationIds(state, { restoreUid: 'cand-01' });
    assert.deepEqual(state.hiddenSeekerUids, []);
    assert.deepEqual(state.deletedSeekerUids, []);
  });

  it('joins live seekerProfiles, user records, and catalog fallback cleanly', () => {
    const live = [
      makeProfile({ uid: 'user-live-1', displayName: 'Nadia Mansour', privacy: 'PUBLIC' }),
      makeProfile({ uid: 'cand-01', displayName: 'Edited Catalog One', moderationStatus: 'SUSPENDED', privacy: 'HIDDEN' }),
      makeProfile({ uid: 'user-deleted', displayName: 'Deleted User' }),
    ];
    const users = [
      {
        uid: 'user-live-1',
        email: 'nadia@example.com',
        accountStatus: 'ACTIVE' as const,
        verified: true,
      },
    ];
    const joined = joinAdminSeekerProfiles(live, users, {
      hiddenSeekerUids: ['cand-02'],
      deletedSeekerUids: ['cand-03', 'user-deleted'],
    });

    const liveItem = joined.find((item) => item.uid === 'user-live-1');
    assert.ok(liveItem);
    assert.equal(liveItem.source, 'firestore');
    assert.equal(liveItem.userEmail, 'nadia@example.com');
    assert.equal(liveItem.userVerified, true);

    const editedCatalog = joined.find((item) => item.uid === 'cand-01');
    assert.ok(editedCatalog);
    assert.equal(editedCatalog.moderationStatus, 'SUSPENDED');
    assert.equal(editedCatalog.source, 'firestore');

    const hiddenCatalog = joined.find((item) => item.uid === 'cand-02');
    assert.ok(hiddenCatalog);
    assert.equal(hiddenCatalog.source, 'catalog');
    assert.equal(hiddenCatalog.moderationStatus, 'SUSPENDED');
    assert.equal(hiddenCatalog.privacy, 'HIDDEN');

    assert.equal(joined.some((item) => item.uid === 'cand-03'), false);
    assert.equal(joined.some((item) => item.uid === 'user-deleted'), false);
    assert.equal(isCatalogSeekerUid('cand-01'), true);
    assert.equal(isCatalogSeekerUid('user-live-1'), false);
  });

  it('computes completeness score from 0 to 100', () => {
    const fullScore = computeSeekerProfileCompleteness(makeProfile());
    assert.equal(fullScore, 100);

    const partialScore = computeSeekerProfileCompleteness(
      makeProfile({
        skillsText: '',
        certificationsText: '',
      })
    );
    assert.equal(partialScore, 70);
  });
});
