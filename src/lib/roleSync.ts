import type { FirebaseSettingData } from '../db/seedSettingsData';
import type { PrimaryRole } from './firebase';

export type SyncAccountStatus = 'ACTIVE' | 'SUSPENDED';

export interface RoleSyncUserInput {
  uid: string;
  displayName?: string;
  primaryRole: PrimaryRole;
  accountStatus?: SyncAccountStatus;
}

export interface PendingRoleChange {
  uid: string;
  displayName: string;
  previousRole: PrimaryRole;
  previousStatus: SyncAccountStatus;
  nextRole: PrimaryRole;
  nextStatus: SyncAccountStatus;
}

export interface AdminSyncPlan {
  toGrant: string[];
  toRevoke: string[];
  inSyncCount: number;
}

export function shouldGrantAdminRecord(
  primaryRole: PrimaryRole,
  accountStatus: SyncAccountStatus = 'ACTIVE'
): boolean {
  return primaryRole === 'ADMIN' && accountStatus !== 'SUSPENDED';
}

export function computeAdminSyncPlan(
  users: RoleSyncUserInput[],
  existingAdminUids: Iterable<string>
): AdminSyncPlan {
  const existingSet = new Set(
    Array.from(existingAdminUids).filter((uid) => typeof uid === 'string' && uid.trim().length > 0)
  );
  const expectedAdminSet = new Set<string>();
  const toGrant: string[] = [];

  for (const user of users) {
    if (!user.uid) continue;
    const status: SyncAccountStatus = user.accountStatus ?? 'ACTIVE';
    if (shouldGrantAdminRecord(user.primaryRole, status)) {
      expectedAdminSet.add(user.uid);
      if (!existingSet.has(user.uid)) {
        toGrant.push(user.uid);
      }
    }
  }

  const toRevoke: string[] = [];
  for (const adminUid of existingSet) {
    if (!expectedAdminSet.has(adminUid)) {
      toRevoke.push(adminUid);
    }
  }

  const inSyncCount = Math.max(0, users.length - toGrant.length);
  return {
    toGrant,
    toRevoke,
    inSyncCount,
  };
}

export function stagePendingRoleChange(
  currentMap: Record<string, PendingRoleChange>,
  params: {
    uid: string;
    displayName: string;
    currentRole: PrimaryRole;
    currentStatus?: SyncAccountStatus;
    nextRole: PrimaryRole;
    nextStatus?: SyncAccountStatus;
  }
): Record<string, PendingRoleChange> {
  const prevStatus: SyncAccountStatus = params.currentStatus ?? 'ACTIVE';
  const nextStatus: SyncAccountStatus = params.nextStatus ?? prevStatus;
  const nextMap = { ...currentMap };

  if (params.nextRole === params.currentRole && nextStatus === prevStatus) {
    delete nextMap[params.uid];
    return nextMap;
  }

  nextMap[params.uid] = {
    uid: params.uid,
    displayName: params.displayName,
    previousRole: params.currentRole,
    previousStatus: prevStatus,
    nextRole: params.nextRole,
    nextStatus,
  };
  return nextMap;
}

export function normalizeFirebaseSettingsDoc(
  raw: Partial<FirebaseSettingData> | null | undefined,
  defaults: FirebaseSettingData
): FirebaseSettingData {
  return {
    id: 'firebase',
    forceLongPolling:
      typeof raw?.forceLongPolling === 'boolean' ? raw.forceLongPolling : defaults.forceLongPolling,
    enableRealtimeListeners:
      typeof raw?.enableRealtimeListeners === 'boolean'
        ? raw.enableRealtimeListeners
        : defaults.enableRealtimeListeners,
    requireEmailVerification:
      typeof raw?.requireEmailVerification === 'boolean'
        ? raw.requireEmailVerification
        : defaults.requireEmailVerification,
    allowGuestJobBrowsing:
      typeof raw?.allowGuestJobBrowsing === 'boolean'
        ? raw.allowGuestJobBrowsing
        : defaults.allowGuestJobBrowsing,
    maintenanceMode:
      typeof raw?.maintenanceMode === 'boolean' ? raw.maintenanceMode : defaults.maintenanceMode,
    autoSyncUserRoles:
      typeof raw?.autoSyncUserRoles === 'boolean'
        ? raw.autoSyncUserRoles
        : defaults.autoSyncUserRoles,
  };
}
