import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToBytes,
  bytesToBase64,
  computeSha256Hex,
  isAllowedMediaBinaryFile,
  isAllowedResumeBinaryFile,
  reassembleBase64Chunks,
  sanitizeBinaryFileName,
  splitBase64IntoChunks,
} from '../../src/lib/binaryStorage';
import {
  getResumeFileExtension,
  MAX_RESUME_FILE_BYTES,
  validateResumeBinaryBuffer,
} from '../../src/lib/resumeFileSecurity';

describe('Binary Storage & Resume Magic-Byte Security Helpers', () => {
  it('roundtrips bytes -> base64 -> chunk split -> reassemble -> bytes cleanly', async () => {
    const sample = new Uint8Array(64_000);
    for (let i = 0; i < sample.length; i++) {
      sample[i] = (i * 31 + 7) % 256;
    }

    const base64 = bytesToBase64(sample);
    const chunks = splitBase64IntoChunks(base64, 10_000);
    assert.ok(chunks.length > 4);

    // Shuffle chunk order before reassembly to verify chunkIndex ordering
    const outOfOrder = chunks
      .map((data, chunkIndex) => ({ chunkIndex, data }))
      .reverse();

    const joined = reassembleBase64Chunks(outOfOrder);
    const decoded = base64ToBytes(joined);
    assert.deepEqual(decoded, sample);

    const shaA = await computeSha256Hex(sample);
    const shaB = await computeSha256Hex(decoded);
    assert.equal(shaA.length, 64);
    assert.equal(shaA, shaB);
  });

  it('sanitizes filenames and restricts allowed resume/media extensions & MIME types', () => {
    assert.equal(
      sanitizeBinaryFileName('../../secrets/my:cv*file?.pdf\n'),
      '.._.._secrets_my_cv_file_.pdf_'
    );
    assert.equal(sanitizeBinaryFileName('   '), 'resume-file.pdf');

    assert.equal(isAllowedResumeBinaryFile('engineer-cv.pdf', 'application/pdf'), true);
    assert.equal(
      isAllowedResumeBinaryFile(
        'profile.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ),
      true
    );
    assert.equal(isAllowedResumeBinaryFile('resume.txt', 'text/plain'), true);
    assert.equal(isAllowedResumeBinaryFile('payload.exe', 'application/octet-stream'), false);

    assert.equal(isAllowedMediaBinaryFile('avatar.png', 'image/png'), true);
    assert.equal(isAllowedMediaBinaryFile('site-hero.webp', 'image/webp'), true);
    assert.equal(isAllowedMediaBinaryFile('script.svg', 'image/svg+xml'), false);
  });

  it('validates real PDF/DOCX/TXT buffers and rejects spoofed/oversized/empty payloads', () => {
    assert.equal(getResumeFileExtension(' Ahmed.CV.PDF '), '.pdf');

    const validPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\n', 'ascii');
    assert.deepEqual(validateResumeBinaryBuffer('cv.pdf', validPdf), { valid: true, ext: '.pdf' });

    const bomPrefixedPdf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), validPdf]);
    assert.deepEqual(validateResumeBinaryBuffer('bom-cv.pdf', bomPrefixedPdf), {
      valid: true,
      ext: '.pdf',
    });

    const spoofedPdf = Buffer.from('MZ\x90\x00not really a pdf', 'binary');
    const badPdf = validateResumeBinaryBuffer('cv.pdf', spoofedPdf);
    assert.equal(badPdf.valid, false);

    const validDocx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    assert.deepEqual(validateResumeBinaryBuffer('cv.docx', validDocx), {
      valid: true,
      ext: '.docx',
    });

    const badDocx = Buffer.from('<html>fake docx</html>', 'utf-8');
    assert.equal(validateResumeBinaryBuffer('cv.docx', badDocx).valid, false);

    const validTxt = Buffer.from('Senior Civil Engineer with 8 years in Cairo infrastructure.', 'utf-8');
    assert.equal(validateResumeBinaryBuffer('cv.txt', validTxt).valid, true);

    const binaryTxt = Buffer.from([0x41, 0x42, 0x00, 0x43]);
    assert.equal(validateResumeBinaryBuffer('cv.txt', binaryTxt).valid, false);

    assert.equal(validateResumeBinaryBuffer('cv.pdf', new Uint8Array(0)).valid, false);

    const oversized = new Uint8Array(MAX_RESUME_FILE_BYTES + 1);
    oversized[0] = 0x25;
    assert.equal(validateResumeBinaryBuffer('big.pdf', oversized).valid, false);
  });
});
