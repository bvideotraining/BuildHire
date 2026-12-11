import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SEED_JOBS } from '../../src/db/seedData';
import {
  getJobSelectionSummary,
  isCatalogJobId,
  mergeDeletedJobIds,
  toggleJobSelectionId,
  toggleSelectAllJobIds,
} from '../../src/lib/jobModeration';

describe('Job Moderation Bulk Selection & Catalog Sync', () => {
  it('identifies seeded catalog job IDs vs custom Firestore job IDs', () => {
    const sampleCatalogId = SEED_JOBS[0].id;
    assert.equal(isCatalogJobId(sampleCatalogId), true);
    assert.equal(isCatalogJobId('job-custom-abc123'), false);
    assert.equal(isCatalogJobId(''), false);
  });

  it('merges pausedJobIds and deletedJobIds while preserving seeker moderation lists', () => {
    const base = {
      hiddenSeekerUids: ['cat-seeker-1'],
      deletedSeekerUids: ['cat-seeker-2'],
      pausedJobIds: ['job-seed-1'],
      deletedJobIds: ['job-seed-2'],
    };

    const afterPause = mergeDeletedJobIds(base, {
      pauseIds: ['job-seed-3', ' job-seed-1 '],
    });
    assert.deepEqual(afterPause.hiddenSeekerUids, ['cat-seeker-1']);
    assert.deepEqual(afterPause.deletedSeekerUids, ['cat-seeker-2']);
    assert.deepEqual(afterPause.pausedJobIds, ['job-seed-1', 'job-seed-3']);
    assert.deepEqual(afterPause.deletedJobIds, ['job-seed-2']);

    const afterDelete = mergeDeletedJobIds(afterPause, {
      addIds: ['job-seed-3'],
    });
    assert.deepEqual(afterDelete.pausedJobIds, ['job-seed-1']);
    assert.deepEqual(afterDelete.deletedJobIds, ['job-seed-2', 'job-seed-3']);

    const afterRestore = mergeDeletedJobIds(afterDelete, {
      unpauseIds: ['job-seed-1'],
      removeIds: ['job-seed-2'],
    });
    assert.deepEqual(afterRestore.pausedJobIds, []);
    assert.deepEqual(afterRestore.deletedJobIds, ['job-seed-3']);
  });

  it('toggles individual and select-all job checkboxes without disturbing off-filter selections', () => {
    let selected: string[] = [];
    selected = toggleJobSelectionId(selected, 'job-a');
    selected = toggleJobSelectionId(selected, 'job-b');
    assert.deepEqual(selected, ['job-a', 'job-b']);

    selected = toggleJobSelectionId(selected, 'job-a');
    assert.deepEqual(selected, ['job-b']);

    const visibleJobs = [
      { id: 'job-b', status: 'PUBLISHED' },
      { id: 'job-c', status: 'PAUSED' },
      { id: 'job-d', status: 'DRAFT' },
    ];
    selected = toggleSelectAllJobIds(['off-filter-job', 'job-b'], visibleJobs);
    assert.deepEqual(selected, ['off-filter-job', 'job-b', 'job-c', 'job-d']);

    selected = toggleSelectAllJobIds(selected, visibleJobs);
    assert.deepEqual(selected, ['off-filter-job']);
  });

  it('computes accurate selection summary, indeterminate flags, and pausable counts', () => {
    const visibleJobs = [
      { id: 'j1', status: 'PUBLISHED' },
      { id: 'j2', status: 'PAUSED' },
      { id: 'j3', status: 'DRAFT' },
    ];

    const none = getJobSelectionSummary(visibleJobs, []);
    assert.equal(none.selectedCount, 0);
    assert.equal(none.pausableCount, 0);
    assert.equal(none.allVisibleSelected, false);
    assert.equal(none.someVisibleSelected, false);

    const partial = getJobSelectionSummary(visibleJobs, ['j1', 'j2', 'hidden-id']);
    assert.equal(partial.selectedCount, 2);
    assert.equal(partial.pausableCount, 1);
    assert.equal(partial.allVisibleSelected, false);
    assert.equal(partial.someVisibleSelected, true);

    const all = getJobSelectionSummary(visibleJobs, ['j1', 'j2', 'j3']);
    assert.equal(all.selectedCount, 3);
    assert.equal(all.pausableCount, 2);
    assert.equal(all.allVisibleSelected, true);
    assert.equal(all.someVisibleSelected, false);
  });
});
