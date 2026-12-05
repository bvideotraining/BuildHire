export const MAX_RESUME_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface MagicByteValidationResult {
  valid: boolean;
  ext: '.pdf' | '.docx' | '.txt' | '';
  reason?: string;
}

export function getResumeFileExtension(fileName: string): string {
  const clean = fileName.trim().toLowerCase();
  const dotIdx = clean.lastIndexOf('.');
  return dotIdx >= 0 ? clean.slice(dotIdx) : '';
}

export function validateResumeBinaryBuffer(
  fileName: string,
  buffer: Uint8Array
): MagicByteValidationResult {
  const ext = getResumeFileExtension(fileName);
  if (ext !== '.pdf' && ext !== '.docx' && ext !== '.txt') {
    return {
      valid: false,
      ext: '',
      reason: 'Unsupported file format. Only .pdf, .docx, and .txt resumes are permitted.',
    };
  }

  if (buffer.byteLength === 0) {
    return {
      valid: false,
      ext,
      reason: 'Uploaded file is empty.',
    };
  }

  if (buffer.byteLength > MAX_RESUME_FILE_BYTES) {
    return {
      valid: false,
      ext,
      reason: 'File size exceeds 5 MB limit.',
    };
  }

  if (ext === '.pdf') {
    const isExecutable =
      buffer.byteLength >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a; // MZ
    if (isExecutable) {
      return {
        valid: false,
        ext,
        reason: 'Invalid PDF signature detected during security scan.',
      };
    }
    const scanLimit = Math.min(buffer.byteLength - 4, 64);
    let isPdf = false;
    for (let i = 0; i <= scanLimit; i += 1) {
      if (
        buffer[i] === 0x25 && // %
        buffer[i + 1] === 0x50 && // P
        buffer[i + 2] === 0x44 && // D
        buffer[i + 3] === 0x46 && // F
        buffer[i + 4] === 0x2d // -
      ) {
        isPdf = true;
        break;
      }
    }
    if (!isPdf) {
      return {
        valid: false,
        ext,
        reason: 'Invalid PDF signature detected during security scan.',
      };
    }
    return { valid: true, ext };
  }

  if (ext === '.docx') {
    const isZip =
      buffer.byteLength >= 4 &&
      buffer[0] === 0x50 && // P
      buffer[1] === 0x4b && // K
      (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
    if (!isZip) {
      return {
        valid: false,
        ext,
        reason: 'Invalid DOCX signature detected during security scan.',
      };
    }
    return { valid: true, ext };
  }

  // .txt check: reject obvious binary/null-byte masquerading
  const sampleLen = Math.min(buffer.byteLength, 2048);
  for (let i = 0; i < sampleLen; i++) {
    if (buffer[i] === 0) {
      return {
        valid: false,
        ext,
        reason: 'Text resume contains invalid binary null bytes.',
      };
    }
  }
  return { valid: true, ext };
}
