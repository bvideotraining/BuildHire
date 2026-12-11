import {
  BUILT_IN_ADMIN_SECRETS,
  BUILT_IN_SECRET_MAP,
  isConfiguredEnvValue,
  maskSecretValue,
  normalizeSecretCategory,
  validateSecretKeyName,
  validateSecretValue,
  type AdminSecretSummary,
  type SecretCategory,
  type SecretConfigSource,
} from '../src/lib/adminSecretsCatalog.ts';

export interface PersistedAdminSecretRecord {
  key: string;
  value: string;
  category: SecretCategory;
  description: string;
  isCustom: boolean;
  isSensitive: boolean;
  updatedByUid: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export interface FirestoreTargetConfig {
  projectId: string;
  databaseId: string;
}

const BOOT_ENV_SNAPSHOT = new Map<string, string>();
for (const def of BUILT_IN_ADMIN_SECRETS) {
  const initial = process.env[def.key];
  if (typeof initial === 'string' && initial.trim()) {
    BOOT_ENV_SNAPSHOT.set(def.key, initial);
  }
}

const runtimeOverrides = new Map<string, PersistedAdminSecretRecord>();
let hasHydratedFromFirestore = false;

function getFirestoreDocumentsBaseUrl(cfg: FirestoreTargetConfig): string {
  const dbId = cfg.databaseId || '(default)';
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents`;
}

function decodeFirestoreSecretDoc(docObj: {
  name?: string;
  updateTime?: string;
  fields?: Record<
    string,
    { stringValue?: string; booleanValue?: boolean; timestampValue?: string }
  >;
}): PersistedAdminSecretRecord | null {
  const fields = docObj.fields;
  if (!fields) return null;
  const docId = docObj.name ? docObj.name.split('/').pop() || '' : '';
  const rawKey = fields.key?.stringValue || docId;
  const keyCheck = validateSecretKeyName(rawKey);
  if (!keyCheck.valid) return null;

  const rawValue = fields.value?.stringValue ?? '';
  const valCheck = validateSecretValue(keyCheck.normalizedKey, rawValue);
  if (!valCheck.valid) return null;

  const builtIn = BUILT_IN_SECRET_MAP.get(keyCheck.normalizedKey);
  const category = normalizeSecretCategory(
    fields.category?.stringValue,
    keyCheck.normalizedKey
  );
  const isCustom = builtIn ? false : Boolean(fields.isCustom?.booleanValue ?? true);
  const isSensitive = builtIn
    ? builtIn.isSensitive
    : Boolean(fields.isSensitive?.booleanValue ?? true);

  return {
    key: keyCheck.normalizedKey,
    value: valCheck.cleanValue,
    category,
    description: (fields.description?.stringValue || '').trim().slice(0, 300),
    isCustom,
    isSensitive,
    updatedByUid: (fields.updatedByUid?.stringValue || '').trim().slice(0, 128),
    updatedByName: (fields.updatedByName?.stringValue || '').trim().slice(0, 120) || undefined,
    updatedAtIso:
      fields.updatedAt?.timestampValue || docObj.updateTime || new Date().toISOString(),
  };
}

async function persistSecretToFirestore(params: {
  cfg: FirestoreTargetConfig;
  idToken: string;
  record: PersistedAdminSecretRecord;
}): Promise<void> {
  const dbId = params.cfg.databaseId || '(default)';
  const docName = `projects/${params.cfg.projectId}/databases/${dbId}/documents/adminSecrets/${params.record.key}`;
  const commitUrl = `${getFirestoreDocumentsBaseUrl(params.cfg)}:commit`;

  const response = await fetch(commitUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${params.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields: {
              key: { stringValue: params.record.key },
              value: { stringValue: params.record.value },
              category: { stringValue: params.record.category },
              description: { stringValue: params.record.description.slice(0, 300) },
              isCustom: { booleanValue: params.record.isCustom },
              isSensitive: { booleanValue: params.record.isSensitive },
              updatedByUid: { stringValue: params.record.updatedByUid.slice(0, 128) },
              updatedByName: {
                stringValue: (params.record.updatedByName || 'Platform Admin').slice(0, 120),
              },
            },
          },
          updateTransforms: [
            {
              fieldPath: 'updatedAt',
              setToServerValue: 'REQUEST_TIME',
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      errPayload.error?.message ||
        `Failed to save secret "${params.record.key}" to Firestore (${response.status}).`
    );
  }
}

async function deleteSecretFromFirestore(params: {
  cfg: FirestoreTargetConfig;
  idToken: string;
  key: string;
}): Promise<void> {
  const url = `${getFirestoreDocumentsBaseUrl(params.cfg)}/adminSecrets/${encodeURIComponent(
    params.key
  )}`;
  const response = await fetch(url, {
    method: 'DELETE',
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${params.idToken}`,
    },
  });

  if (!response.ok && response.status !== 404) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      errPayload.error?.message ||
        `Failed to remove secret "${params.key}" from Firestore (${response.status}).`
    );
  }
}

export async function hydrateAdminSecretsFromFirestore(params: {
  cfg: FirestoreTargetConfig;
  idToken: string;
  force?: boolean;
}): Promise<{ hydratedCount: number; alreadyHydrated: boolean }> {
  if (hasHydratedFromFirestore && !params.force) {
    return { hydratedCount: runtimeOverrides.size, alreadyHydrated: true };
  }

  const listUrl = `${getFirestoreDocumentsBaseUrl(params.cfg)}/adminSecrets?pageSize=200`;
  const response = await fetch(listUrl, {
    method: 'GET',
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${params.idToken}`,
    },
  });

  if (!response.ok) {
    if (response.status === 404) {
      hasHydratedFromFirestore = true;
      return { hydratedCount: 0, alreadyHydrated: false };
    }
    const errPayload = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      errPayload.error?.message ||
        `Unable to load admin secrets from Firestore (${response.status}).`
    );
  }

  const payload = (await response.json()) as {
    documents?: Array<{
      name?: string;
      updateTime?: string;
      fields?: Record<
        string,
        { stringValue?: string; booleanValue?: boolean; timestampValue?: string }
      >;
    }>;
  };

  let applied = 0;
  for (const docObj of payload.documents || []) {
    const record = decodeFirestoreSecretDoc(docObj);
    if (!record) continue;
    if (!BOOT_ENV_SNAPSHOT.has(record.key) && typeof process.env[record.key] === 'string') {
      const bootVal = process.env[record.key];
      if (bootVal) BOOT_ENV_SNAPSHOT.set(record.key, bootVal);
    }
    runtimeOverrides.set(record.key, record);
    process.env[record.key] = record.value;
    applied += 1;
  }

  hasHydratedFromFirestore = true;
  return { hydratedCount: applied, alreadyHydrated: false };
}

export async function upsertRuntimeAdminSecret(params: {
  rawKey: string;
  rawValue: string;
  category?: SecretCategory;
  description?: string;
  isSensitive?: boolean;
  actorUid: string;
  actorName?: string;
  firestore?: { cfg: FirestoreTargetConfig; idToken: string };
}): Promise<AdminSecretSummary> {
  const keyCheck = validateSecretKeyName(params.rawKey);
  if (!keyCheck.valid) {
    throw new Error(keyCheck.error || 'Invalid secret key name.');
  }

  const key = keyCheck.normalizedKey;
  const valCheck = validateSecretValue(key, params.rawValue);
  if (!valCheck.valid) {
    throw new Error(valCheck.error || 'Invalid secret value.');
  }

  const builtIn = BUILT_IN_SECRET_MAP.get(key);
  const category = builtIn ? builtIn.category : normalizeSecretCategory(params.category, key);
  const isCustom = !builtIn;
  const isSensitive = builtIn
    ? builtIn.isSensitive
    : params.isSensitive !== undefined
      ? Boolean(params.isSensitive)
      : true;
  const description = builtIn
    ? builtIn.descriptionEn
    : (params.description || '').trim().slice(0, 300) || 'Custom server runtime secret.';

  if (!BOOT_ENV_SNAPSHOT.has(key) && typeof process.env[key] === 'string' && process.env[key]?.trim()) {
    BOOT_ENV_SNAPSHOT.set(key, process.env[key] as string);
  }

  const record: PersistedAdminSecretRecord = {
    key,
    value: valCheck.cleanValue,
    category,
    description,
    isCustom,
    isSensitive,
    updatedByUid: params.actorUid,
    updatedByName: (params.actorName || 'Platform Admin').trim().slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };

  if (params.firestore) {
    await persistSecretToFirestore({
      cfg: params.firestore.cfg,
      idToken: params.firestore.idToken,
      record,
    });
  }

  runtimeOverrides.set(key, record);
  process.env[key] = record.value;

  return toSecretSummary(key, process.env);
}

export async function deleteRuntimeAdminSecret(params: {
  rawKey: string;
  firestore?: { cfg: FirestoreTargetConfig; idToken: string };
}): Promise<{ key: string; restoredBootDefault: boolean }> {
  const keyCheck = validateSecretKeyName(params.rawKey);
  if (!keyCheck.valid) {
    throw new Error(keyCheck.error || 'Invalid secret key name.');
  }

  const key = keyCheck.normalizedKey;

  if (params.firestore) {
    await deleteSecretFromFirestore({
      cfg: params.firestore.cfg,
      idToken: params.firestore.idToken,
      key,
    });
  }

  runtimeOverrides.delete(key);
  const bootVal = BOOT_ENV_SNAPSHOT.get(key);
  if (bootVal !== undefined && isConfiguredEnvValue(key, bootVal)) {
    process.env[key] = bootVal;
    return { key, restoredBootDefault: true };
  }

  delete process.env[key];
  return { key, restoredBootDefault: false };
}

export async function clearAllRuntimeAdminSecrets(params?: {
  firestore?: { cfg: FirestoreTargetConfig; idToken: string };
}): Promise<{ clearedKeys: string[]; restoredBootCount: number }> {
  const keysToClear = new Set<string>(Array.from(runtimeOverrides.keys()));

  if (params?.firestore) {
    const listUrl = `${getFirestoreDocumentsBaseUrl(params.firestore.cfg)}/adminSecrets?pageSize=200`;
    const listRes = await fetch(listUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${params.firestore.idToken}`,
      },
    });
    if (listRes.ok) {
      const payload = (await listRes.json().catch(() => ({}))) as {
        documents?: Array<{ name?: string }>;
      };
      const docNames: string[] = [];
      for (const docObj of payload.documents || []) {
        if (!docObj.name) continue;
        docNames.push(docObj.name);
        const key = docObj.name.split('/').pop() || '';
        if (key) keysToClear.add(key);
      }

      if (docNames.length > 0) {
        const commitUrl = `${getFirestoreDocumentsBaseUrl(params.firestore.cfg)}:commit`;
        const commitRes = await fetch(commitUrl, {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: {
            Authorization: `Bearer ${params.firestore.idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            writes: docNames.map((name) => ({ delete: name })),
          }),
        });
        if (!commitRes.ok) {
          const errPayload = (await commitRes.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          throw new Error(
            errPayload.error?.message ||
              `Failed to clear persisted admin secrets in Firestore (${commitRes.status}).`
          );
        }
      }
    } else if (listRes.status !== 404) {
      const errPayload = (await listRes.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      throw new Error(
        errPayload.error?.message ||
          `Unable to list persisted admin secrets (${listRes.status}).`
      );
    }
  }

  let restoredBootCount = 0;
  for (const key of keysToClear) {
    runtimeOverrides.delete(key);
    const bootVal = BOOT_ENV_SNAPSHOT.get(key);
    if (bootVal !== undefined && isConfiguredEnvValue(key, bootVal)) {
      process.env[key] = bootVal;
      restoredBootCount += 1;
    } else {
      delete process.env[key];
    }
  }

  runtimeOverrides.clear();
  hasHydratedFromFirestore = true;

  return {
    clearedKeys: Array.from(keysToClear).sort((a, b) => a.localeCompare(b)),
    restoredBootCount,
  };
}

export function toSecretSummary(
  key: string,
  env: NodeJS.ProcessEnv = process.env
): AdminSecretSummary {
  const builtIn = BUILT_IN_SECRET_MAP.get(key);
  const override = runtimeOverrides.get(key);
  const rawVal = env[key];
  const configured = isConfiguredEnvValue(key, rawVal);
  const isSensitive = builtIn ? builtIn.isSensitive : override?.isSensitive ?? true;
  const bootVal = BOOT_ENV_SNAPSHOT.get(key);
  const hasBootDefault = isConfiguredEnvValue(key, bootVal);

  let source: SecretConfigSource = 'unset';
  if (override) {
    source = 'admin_override';
  } else if (configured) {
    source = 'environment';
  }

  return {
    key,
    labelEn: builtIn ? builtIn.labelEn : key,
    labelAr: builtIn ? builtIn.labelAr : key,
    descriptionEn: builtIn
      ? builtIn.descriptionEn
      : override?.description || 'Custom server environment variable.',
    descriptionAr: builtIn
      ? builtIn.descriptionAr
      : override?.description || 'متغير بيئة مخصص على الخادم.',
    category: builtIn ? builtIn.category : override?.category ?? 'CUSTOM',
    isCustom: !builtIn,
    isSensitive,
    configured,
    source,
    hasBootDefault,
    previewValue: configured ? maskSecretValue(rawVal, isSensitive) : '',
    placeholder: builtIn?.placeholder || 'Enter secret value...',
    updatedByUid: override?.updatedByUid,
    updatedByName: override?.updatedByName,
    updatedAtIso: override?.updatedAtIso,
  };
}

export function buildAdminSecretSummaries(
  env: NodeJS.ProcessEnv = process.env
): AdminSecretSummary[] {
  const items: AdminSecretSummary[] = [];
  const seen = new Set<string>();

  for (const def of BUILT_IN_ADMIN_SECRETS) {
    seen.add(def.key);
    items.push(toSecretSummary(def.key, env));
  }

  const customKeys = Array.from(runtimeOverrides.keys())
    .filter((key) => !seen.has(key))
    .sort((a, b) => a.localeCompare(b));

  for (const key of customKeys) {
    items.push(toSecretSummary(key, env));
  }

  return items;
}

export function isSecretsStoreHydrated(): boolean {
  return hasHydratedFromFirestore;
}

export function resetRuntimeSecretsForTests(restoreBoot = true): void {
  for (const key of Array.from(runtimeOverrides.keys())) {
    if (restoreBoot && BOOT_ENV_SNAPSHOT.has(key)) {
      process.env[key] = BOOT_ENV_SNAPSHOT.get(key);
    } else {
      delete process.env[key];
    }
  }
  runtimeOverrides.clear();
  hasHydratedFromFirestore = false;
}
