import { recordAuditLog } from './adminFirestore';
import type { AdminSecretSummary, SecretCategory } from './adminSecretsCatalog';
import { auth } from './firebase';

export const SECRETS_UPDATED_EVENT = 'buildhire:secrets-updated';

export interface AdminSecretsListResponse {
  ok: boolean;
  hydrated: boolean;
  hydrationWarning?: string;
  secrets: AdminSecretSummary[];
  timestamp: string;
}

export interface UpsertAdminSecretPayload {
  key: string;
  value: string;
  category?: SecretCategory;
  description?: string;
  isSensitive?: boolean;
  actorUid?: string;
  actorName?: string;
}

function notifySecretsUpdated(key?: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SECRETS_UPDATED_EVENT, {
        detail: { key, updatedAt: Date.now() },
      })
    );
  }
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Admin sign-in is required to access server secrets.');
  }
  const token = await currentUser.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchAdminSecrets(): Promise<AdminSecretsListResponse> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/secrets', {
    method: 'GET',
    headers,
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<AdminSecretsListResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || `Unable to load server secrets (${res.status}).`);
  }
  return {
    ok: Boolean(payload.ok),
    hydrated: Boolean(payload.hydrated),
    hydrationWarning: payload.hydrationWarning,
    secrets: Array.isArray(payload.secrets) ? payload.secrets : [],
    timestamp: payload.timestamp || new Date().toISOString(),
  };
}

export async function hydrateAdminSecrets(force = false): Promise<{
  hydratedCount: number;
  alreadyHydrated: boolean;
  secrets: AdminSecretSummary[];
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/secrets/hydrate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ force }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    hydratedCount?: number;
    alreadyHydrated?: boolean;
    secrets?: AdminSecretSummary[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || `Unable to sync server secrets (${res.status}).`);
  }
  if ((payload.hydratedCount || 0) > 0) {
    notifySecretsUpdated();
  }
  return {
    hydratedCount: payload.hydratedCount ?? 0,
    alreadyHydrated: Boolean(payload.alreadyHydrated),
    secrets: Array.isArray(payload.secrets) ? payload.secrets : [],
  };
}

export async function saveAdminSecret(payload: UpsertAdminSecretPayload): Promise<{
  secret: AdminSecretSummary;
  secrets: AdminSecretSummary[];
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/secrets', {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      key: payload.key,
      value: payload.value,
      category: payload.category,
      description: payload.description,
      isSensitive: payload.isSensitive,
      actorName: payload.actorName,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    secret?: AdminSecretSummary;
    secrets?: AdminSecretSummary[];
    error?: string;
  };
  if (!res.ok || !json.secret) {
    throw new Error(json.error || `Unable to save secret (${res.status}).`);
  }

  const actorUid = payload.actorUid || auth.currentUser?.uid || '';
  if (actorUid) {
    void recordAuditLog({
      actorUid,
      actorName: payload.actorName || auth.currentUser?.displayName || 'Platform Admin',
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'adminSecrets',
      targetId: json.secret.key,
      summary: `Updated server runtime secret "${json.secret.key}" (${json.secret.category}). Value redacted.`,
      severity: 'INFO',
    });
  }

  notifySecretsUpdated(json.secret.key);

  return {
    secret: json.secret,
    secrets: Array.isArray(json.secrets) ? json.secrets : [],
  };
}

export async function deleteAdminSecret(params: {
  key: string;
  actorUid?: string;
  actorName?: string;
}): Promise<{
  key: string;
  restoredBootDefault: boolean;
  secrets: AdminSecretSummary[];
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/secrets/${encodeURIComponent(params.key)}`, {
    method: 'DELETE',
    headers,
  });
  const json = (await res.json().catch(() => ({}))) as {
    key?: string;
    restoredBootDefault?: boolean;
    secrets?: AdminSecretSummary[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `Unable to clear secret (${res.status}).`);
  }

  const actorUid = params.actorUid || auth.currentUser?.uid || '';
  if (actorUid) {
    void recordAuditLog({
      actorUid,
      actorName: params.actorName || auth.currentUser?.displayName || 'Platform Admin',
      actorRole: 'ADMIN',
      action: 'SETTINGS_UPDATED',
      targetCollection: 'adminSecrets',
      targetId: params.key,
      summary: json.restoredBootDefault
        ? `Reset admin override for "${params.key}" back to server environment default.`
        : `Deleted server secret "${params.key}".`,
      severity: 'WARNING',
    });
  }

  notifySecretsUpdated(params.key);

  return {
    key: json.key || params.key,
    restoredBootDefault: Boolean(json.restoredBootDefault),
    secrets: Array.isArray(json.secrets) ? json.secrets : [],
  };
}

export async function resetAllAdminSecrets(params?: {
  skipAuditLog?: boolean;
  actorUid?: string;
  actorName?: string;
}): Promise<{
  clearedKeys: string[];
  restoredBootCount: number;
  secrets: AdminSecretSummary[];
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/secrets/reset', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const json = (await res.json().catch(() => ({}))) as {
    clearedKeys?: string[];
    restoredBootCount?: number;
    secrets?: AdminSecretSummary[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `Unable to reset server secrets (${res.status}).`);
  }

  const clearedKeys = Array.isArray(json.clearedKeys) ? json.clearedKeys : [];
  const actorUid = params?.actorUid || auth.currentUser?.uid || '';
  if (!params?.skipAuditLog && actorUid) {
    void recordAuditLog({
      actorUid,
      actorName: params?.actorName || auth.currentUser?.displayName || 'Platform Admin',
      actorRole: 'ADMIN',
      action: 'SYSTEM_DATA_RESET',
      targetCollection: 'adminSecrets',
      targetId: 'reset-secrets',
      summary: `Reset ${clearedKeys.length} persisted server secret override(s) in Firestore and restored boot defaults.`,
      severity: 'CRITICAL',
    });
  }

  notifySecretsUpdated('*');

  return {
    clearedKeys,
    restoredBootCount: json.restoredBootCount ?? 0,
    secrets: Array.isArray(json.secrets) ? json.secrets : [],
  };
}
