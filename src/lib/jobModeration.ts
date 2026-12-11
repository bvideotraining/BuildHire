import { SEED_JOBS } from '../db/seedData';

const SEED_JOB_ID_SET = new Set(SEED_JOBS.map((job) => job.id));

export function isCatalogJobId(jobId: string): boolean {
  return SEED_JOB_ID_SET.has(jobId);
}

export interface JobCatalogModerationState {
  hiddenSeekerUids: string[];
  deletedSeekerUids: string[];
  pausedJobIds?: string[];
  deletedJobIds?: string[];
}

export function mergeDeletedJobIds(
  current: JobCatalogModerationState,
  action: {
    addIds?: string[];
    removeIds?: string[];
    pauseIds?: string[];
    unpauseIds?: string[];
  }
): {
  hiddenSeekerUids: string[];
  deletedSeekerUids: string[];
  pausedJobIds: string[];
  deletedJobIds: string[];
} {
  const paused = new Set(current.pausedJobIds ?? []);
  const deleted = new Set(current.deletedJobIds ?? []);

  if (action.pauseIds) {
    for (const id of action.pauseIds) {
      const clean = id.trim();
      if (clean) {
        paused.add(clean);
      }
    }
  }
  if (action.unpauseIds) {
    for (const id of action.unpauseIds) {
      paused.delete(id.trim());
    }
  }
  if (action.addIds) {
    for (const id of action.addIds) {
      const clean = id.trim();
      if (clean) {
        deleted.add(clean);
        paused.delete(clean);
      }
    }
  }
  if (action.removeIds) {
    for (const id of action.removeIds) {
      deleted.delete(id.trim());
    }
  }
  return {
    hiddenSeekerUids: [...current.hiddenSeekerUids],
    deletedSeekerUids: [...current.deletedSeekerUids],
    pausedJobIds: Array.from(paused).slice(0, 200),
    deletedJobIds: Array.from(deleted).slice(0, 200),
  };
}

export function toggleJobSelectionId(selectedIds: string[], jobId: string): string[] {
  if (!jobId) return selectedIds;
  if (selectedIds.includes(jobId)) {
    return selectedIds.filter((id) => id !== jobId);
  }
  return [...selectedIds, jobId];
}

export function toggleSelectAllJobIds(
  selectedIds: string[],
  visibleJobs: ReadonlyArray<{ id: string }>
): string[] {
  if (visibleJobs.length === 0) return selectedIds;
  const visibleIds = visibleJobs.map((j) => j.id);
  const selectedSet = new Set(selectedIds);
  const allVisibleSelected = visibleIds.every((id) => selectedSet.has(id));

  if (allVisibleSelected) {
    const visibleSet = new Set(visibleIds);
    return selectedIds.filter((id) => !visibleSet.has(id));
  }

  for (const id of visibleIds) {
    selectedSet.add(id);
  }
  return Array.from(selectedSet);
}

export function getJobSelectionSummary<T extends { id: string; status: string }>(
  visibleJobs: ReadonlyArray<T>,
  selectedIds: ReadonlyArray<string>
): {
  selectedTargets: T[];
  selectedCount: number;
  pausableCount: number;
  allVisibleSelected: boolean;
  someVisibleSelected: boolean;
} {
  const selectedSet = new Set(selectedIds);
  const selectedTargets = visibleJobs.filter((job) => selectedSet.has(job.id));
  const selectedCount = selectedTargets.length;
  const pausableCount = selectedTargets.filter((job) => job.status !== 'PAUSED').length;
  const allVisibleSelected = visibleJobs.length > 0 && selectedCount === visibleJobs.length;
  const someVisibleSelected = selectedCount > 0 && selectedCount < visibleJobs.length;

  return {
    selectedTargets,
    selectedCount,
    pausableCount,
    allVisibleSelected,
    someVisibleSelected,
  };
}
