import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const MAX_BINARY_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const BINARY_CHUNK_CHAR_LIMIT = 450_000; // ~450 KB per Firestore doc
export const MAX_BINARY_CHUNKS = 20;

export type BinaryStorageMode = 'firestore-chunks' | 'firebase-storage' | 'none';

export interface BinaryChunkRecord {
  id: string;
  parentId: string;
  ownerUid: string;
  chunkIndex: number;
  totalChunks: number;
  data: string;
  createdAt?: Timestamp;
}

export interface BinaryUploadResult {
  binaryStorageMode: BinaryStorageMode;
  binaryChunkCount: number;
  fileSha256: string;
  fileSizeBytes: number;
  mimeType: string;
  fileName: string;
}

export interface MediaAssetDoc {
  id: string;
  ownerUid: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileSha256: string;
  binaryChunkCount: number;
  visibility: 'PUBLIC' | 'PRIVATE';
  createdAt?: Timestamp;
}

export function sanitizeBinaryFileName(rawName: string): string {
  const cleaned = rawName
    .replace(/[\r\n\t/\\:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  return cleaned || 'resume-file.pdf';
}

export function isAllowedResumeBinaryFile(fileName: string, mimeType: string): boolean {
  const lower = fileName.trim().toLowerCase();
  const hasAllowedExt =
    lower.endsWith('.pdf') || lower.endsWith('.docx') || lower.endsWith('.txt');
  if (!hasAllowedExt) return false;
  if (!mimeType) return true;
  const lowerMime = mimeType.toLowerCase();
  return (
    lowerMime === 'application/pdf' ||
    lowerMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerMime === 'text/plain' ||
    lowerMime === 'application/octet-stream' ||
    lowerMime.includes('pdf') ||
    lowerMime.includes('wordprocessingml')
  );
}

export function isAllowedMediaBinaryFile(fileName: string, mimeType: string): boolean {
  const lower = fileName.trim().toLowerCase();
  const hasImageExt =
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp');
  if (!hasImageExt) return false;
  if (!mimeType) return true;
  return /^image\/(png|jpeg|jpg|webp)$/i.test(mimeType.trim());
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function splitBase64IntoChunks(
  base64Data: string,
  chunkLimit = BINARY_CHUNK_CHAR_LIMIT
): string[] {
  const clean = base64Data.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!clean) return [];
  const safeLimit = Math.max(1024, Math.min(750_000, Math.round(chunkLimit)));
  const chunks: string[] = [];
  for (let offset = 0; offset < clean.length; offset += safeLimit) {
    chunks.push(clean.slice(offset, offset + safeLimit));
  }
  return chunks;
}

export function reassembleBase64Chunks(
  chunks: Array<{ chunkIndex: number; data: string }>
): string {
  if (chunks.length === 0) return '';
  return [...chunks]
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .map((c) => c.data)
    .join('');
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  try {
    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
      const digestInput = new Uint8Array(bytes.byteLength);
      digestInput.set(bytes);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', digestInput.buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if subtle crypto is unavailable in context
  }

  // Deterministic non-cryptographic fallback fingerprint only when WebCrypto is absent
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv32_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildChunkDocId(index: number): string {
  return `chunk_${String(index).padStart(3, '0')}`;
}

export function inferMimeTypeFromFileName(fileName: string, fallback = 'application/octet-stream'): string {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.txt')) return 'text/plain;charset=utf-8';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return fallback;
}

async function writeChunkCollection(params: {
  parentCollection: 'resumes' | 'employerResumes' | 'mediaAssets';
  parentId: string;
  ownerUid: string;
  chunks: string[];
}): Promise<void> {
  const existingSnap = await getDocs(
    collection(db, params.parentCollection, params.parentId, 'fileChunks')
  );

  // Delete stale chunks first if overwriting an existing file version
  if (!existingSnap.empty) {
    const deleteBatches: Array<ReturnType<typeof writeBatch>> = [];
    let currentDeleteBatch = writeBatch(db);
    let opCount = 0;
    existingSnap.docs.forEach((docSnap) => {
      currentDeleteBatch.delete(docSnap.ref);
      opCount++;
      if (opCount >= 400) {
        deleteBatches.push(currentDeleteBatch);
        currentDeleteBatch = writeBatch(db);
        opCount = 0;
      }
    });
    if (opCount > 0) {
      deleteBatches.push(currentDeleteBatch);
    }
    for (const batch of deleteBatches) {
      await batch.commit();
    }
  }

  // Commit in batches of up to 8 chunks (~3.6 MB per batch, well under Firestore 10 MB batch limit)
  const totalChunks = params.chunks.length;
  for (let start = 0; start < totalChunks; start += 8) {
    const slice = params.chunks.slice(start, start + 8);
    const batch = writeBatch(db);
    slice.forEach((data, idx) => {
      const chunkIndex = start + idx;
      const chunkId = buildChunkDocId(chunkIndex);
      const ref = doc(db, params.parentCollection, params.parentId, 'fileChunks', chunkId);
      batch.set(ref, {
        id: chunkId,
        parentId: params.parentId,
        ownerUid: params.ownerUid,
        chunkIndex,
        totalChunks,
        data,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
  }
}

export async function uploadResumeBinaryFile(params: {
  resumeId: string;
  ownerUid: string;
  file: File;
}): Promise<BinaryUploadResult> {
  const cleanFileName = sanitizeBinaryFileName(params.file.name);
  if (!isAllowedResumeBinaryFile(cleanFileName, params.file.type)) {
    throw new Error('Only PDF, DOCX, or TXT resume files can be stored.');
  }
  if (params.file.size <= 0 || params.file.size > MAX_BINARY_FILE_BYTES) {
    throw new Error('Resume file size must be between 1 byte and 5 MB.');
  }

  const arrayBuffer = await params.file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const fileSha256 = await computeSha256Hex(bytes);
  const base64 = bytesToBase64(bytes);
  const chunks = splitBase64IntoChunks(base64);

  if (chunks.length === 0 || chunks.length > MAX_BINARY_CHUNKS) {
    throw new Error('Resume file exceeds supported storage chunk limit.');
  }

  const path = `resumes/${params.resumeId}/fileChunks`;
  try {
    await writeChunkCollection({
      parentCollection: 'resumes',
      parentId: params.resumeId,
      ownerUid: params.ownerUid,
      chunks,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    binaryStorageMode: 'firestore-chunks',
    binaryChunkCount: chunks.length,
    fileSha256,
    fileSizeBytes: bytes.byteLength,
    mimeType: inferMimeTypeFromFileName(cleanFileName, params.file.type || 'application/pdf'),
    fileName: cleanFileName,
  };
}

export async function prepareBinaryFileForChunkUpload(file: File): Promise<{
  cleanFileName: string;
  mimeType: string;
  bytes: Uint8Array;
  fileSha256: string;
  chunks: string[];
}> {
  const cleanFileName = sanitizeBinaryFileName(file.name);
  if (!isAllowedResumeBinaryFile(cleanFileName, file.type)) {
    throw new Error('Only PDF, DOCX, or TXT resume files can be stored.');
  }
  if (file.size <= 0 || file.size > MAX_BINARY_FILE_BYTES) {
    throw new Error('Resume file size must be between 1 byte and 5 MB.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const fileSha256 = await computeSha256Hex(bytes);
  const base64 = bytesToBase64(bytes);
  const chunks = splitBase64IntoChunks(base64);

  if (chunks.length === 0 || chunks.length > MAX_BINARY_CHUNKS) {
    throw new Error('Resume file exceeds supported storage chunk limit.');
  }

  return {
    cleanFileName,
    mimeType: inferMimeTypeFromFileName(cleanFileName, file.type || 'application/pdf'),
    bytes,
    fileSha256,
    chunks,
  };
}

export async function writeEmployerResumeBinaryChunks(params: {
  resumeId: string;
  ownerUid: string;
  chunks: string[];
}): Promise<void> {
  const path = `employerResumes/${params.resumeId}/fileChunks`;
  try {
    await writeChunkCollection({
      parentCollection: 'employerResumes',
      parentId: params.resumeId,
      ownerUid: params.ownerUid,
      chunks: params.chunks,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function fetchBinaryBlobFromCollection(params: {
  parentCollection: 'resumes' | 'employerResumes';
  resumeId: string;
  fileName?: string;
  mimeType?: string;
}): Promise<{ blob: Blob; fileName: string; mimeType: string; bytes: Uint8Array; base64: string }> {
  const path = `${params.parentCollection}/${params.resumeId}/fileChunks`;
  try {
    const resumeSnap = await getDoc(doc(db, params.parentCollection, params.resumeId));
    const resumeData = resumeSnap.exists()
      ? (resumeSnap.data() as {
          fileName?: string;
          mimeType?: string;
          fileSha256?: string;
        })
      : null;

    const chunksSnap = await getDocs(
      collection(db, params.parentCollection, params.resumeId, 'fileChunks')
    );
    if (chunksSnap.empty) {
      throw new Error('No original binary CV file is stored for this resume.');
    }

    const records = chunksSnap.docs.map((d) => d.data() as BinaryChunkRecord);
    const base64 = reassembleBase64Chunks(records);
    const bytes = base64ToBytes(base64);

    if (resumeData?.fileSha256 && resumeData.fileSha256.length === 64) {
      const actualSha = await computeSha256Hex(bytes);
      if (actualSha.length === 64 && actualSha !== resumeData.fileSha256) {
        throw new Error('Stored resume file integrity check failed.');
      }
    }

    const fileName = sanitizeBinaryFileName(
      params.fileName || resumeData?.fileName || 'candidate-cv.pdf'
    );
    const mimeType = inferMimeTypeFromFileName(
      fileName,
      params.mimeType || resumeData?.mimeType || 'application/pdf'
    );

    const blobCopy = new Uint8Array(bytes.byteLength);
    blobCopy.set(bytes);
    const blob = new Blob([blobCopy.buffer], { type: mimeType });
    return { blob, fileName, mimeType, bytes, base64 };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('No original binary') || error.message.includes('integrity'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchResumeBinaryBlob(params: {
  resumeId: string;
  fileName?: string;
  mimeType?: string;
}): Promise<{ blob: Blob; fileName: string; mimeType: string; bytes: Uint8Array; base64: string }> {
  return fetchBinaryBlobFromCollection({
    parentCollection: 'resumes',
    ...params,
  });
}

export async function fetchEmployerResumeBinaryBlob(params: {
  resumeId: string;
  fileName?: string;
  mimeType?: string;
}): Promise<{ blob: Blob; fileName: string; mimeType: string; bytes: Uint8Array; base64: string }> {
  return fetchBinaryBlobFromCollection({
    parentCollection: 'employerResumes',
    ...params,
  });
}

export async function downloadResumeBinaryFile(params: {
  resumeId: string;
  fileName?: string;
  mimeType?: string;
}): Promise<{ fileName: string; sizeBytes: number }> {
  const result = await fetchResumeBinaryBlob(params);
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(result.blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = result.fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return {
    fileName: result.fileName,
    sizeBytes: result.bytes.byteLength,
  };
}

export async function deleteResumeBinaryChunks(resumeId: string): Promise<void> {
  const path = `resumes/${resumeId}/fileChunks`;
  try {
    const snap = await getDocs(collection(db, 'resumes', resumeId, 'fileChunks'));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteEmployerResumeBinaryChunks(resumeId: string): Promise<void> {
  const path = `employerResumes/${resumeId}/fileChunks`;
  try {
    const snap = await getDocs(collection(db, 'employerResumes', resumeId, 'fileChunks'));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadMediaAsset(params: {
  assetId: string;
  ownerUid: string;
  file: File;
  visibility?: 'PUBLIC' | 'PRIVATE';
}): Promise<MediaAssetDoc> {
  const cleanFileName = sanitizeBinaryFileName(params.file.name);
  if (!isAllowedMediaBinaryFile(cleanFileName, params.file.type)) {
    throw new Error('Only PNG, JPEG, or WebP images are permitted.');
  }
  if (params.file.size <= 0 || params.file.size > MAX_BINARY_FILE_BYTES) {
    throw new Error('Image size must be under 5 MB.');
  }

  const arrayBuffer = await params.file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const fileSha256 = await computeSha256Hex(bytes);
  const base64 = bytesToBase64(bytes);
  const chunks = splitBase64IntoChunks(base64);
  if (chunks.length === 0 || chunks.length > MAX_BINARY_CHUNKS) {
    throw new Error('Image exceeds chunk capacity.');
  }

  const assetPayload: Omit<MediaAssetDoc, 'createdAt'> = {
    id: params.assetId,
    ownerUid: params.ownerUid,
    fileName: cleanFileName,
    mimeType: inferMimeTypeFromFileName(cleanFileName, params.file.type || 'image/webp'),
    fileSizeBytes: bytes.byteLength,
    fileSha256,
    binaryChunkCount: chunks.length,
    visibility: params.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'mediaAssets', params.assetId), {
      ...assetPayload,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    await writeChunkCollection({
      parentCollection: 'mediaAssets',
      parentId: params.assetId,
      ownerUid: params.ownerUid,
      chunks,
    });
    return assetPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `mediaAssets/${params.assetId}`);
  }
}

export async function deleteMediaAsset(assetId: string): Promise<void> {
  try {
    const chunksSnap = await getDocs(collection(db, 'mediaAssets', assetId, 'fileChunks'));
    if (!chunksSnap.empty) {
      const batch = writeBatch(db);
      chunksSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'mediaAssets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `mediaAssets/${assetId}`);
  }
}
