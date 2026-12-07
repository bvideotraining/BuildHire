import { jsPDF } from 'jspdf';
import type { Lang } from '../data/productPlan';
import {
  fetchEmployerResumeBinaryBlob,
  fetchResumeBinaryBlob,
} from './binaryStorage';
import { containsArabicScript, generateBrandedResumePdf } from './resumePdf';
import { buildStructuredResumeBankSourceText } from './resumeBankSheet';
import type { ResumeVersionDoc } from './resumesApi';
import type { EmployerResumeDoc } from './resumeBankFirestore';

export type ResumeBankDocumentItem =
  | {
      kind: 'SEEKER';
      resume: ResumeVersionDoc;
    }
  | {
      kind: 'EMPLOYER';
      resume: EmployerResumeDoc;
    };

export type ViewerDocumentPayload =
  | {
      mode: 'PDF_BLOB';
      title: string;
      subtitle: string;
      fileName: string;
      pdfFileName: string;
      blob: Blob;
      bytes: Uint8Array;
      objectUrl: string;
    }
  | {
      mode: 'TEXT_DOCUMENT';
      title: string;
      subtitle: string;
      fileName: string;
      pdfFileName: string;
      text: string;
    }
  | {
      mode: 'STRUCTURED_RESUME';
      title: string;
      subtitle: string;
      fileName: string;
      pdfFileName: string;
      resume: ResumeVersionDoc;
    };

export function toPdfDownloadFileName(originalFileName: string, fallbackSlug = 'resume'): string {
  const cleaned = originalFileName
    .trim()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9\u0600-\u06ff_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return `${cleaned || fallbackSlug}.pdf`;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function extractReadableTextFromDocxBytes(bytes: Uint8Array): Promise<string> {
  try {
    const mammothMod = await import('mammoth');
    const extractor = mammothMod.extractRawText ?? mammothMod.default?.extractRawText;
    if (!extractor) return '';
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const result = await extractor({ arrayBuffer: copy.buffer });
    return (result?.value || '').trim();
  } catch {
    return '';
  }
}

export async function extractReadableTextFromPdfBytes(bytes: Uint8Array): Promise<string> {
  try {
    const pdfjsLib = await import('pdfjs-dist');
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    if (workerMod?.default) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const loadingTask = pdfjsLib.getDocument({
      data: copy,
      useWorkerFetch: false,
    });
    const docProxy = await loadingTask.promise;
    const pages: string[] = [];
    const maxPages = Math.min(docProxy.numPages || 1, 15);
    for (let p = 1; p <= maxPages; p += 1) {
      const page = await docProxy.getPage(p);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      for (const item of content.items || []) {
        const str = 'str' in item && typeof item.str === 'string' ? item.str : '';
        if (str) {
          currentLine = currentLine ? `${currentLine} ${str}` : str;
        }
        if ('hasEOL' in item && item.hasEOL) {
          const cleanedLine = currentLine.replace(/[ \t]+/g, ' ').trim();
          if (cleanedLine) lines.push(cleanedLine);
          currentLine = '';
        }
      }
      const trailingLine = currentLine.replace(/[ \t]+/g, ' ').trim();
      if (trailingLine) lines.push(trailingLine);
      const pageText = lines.join('\n').trim();
      if (pageText) pages.push(pageText);
    }
    await docProxy.cleanup().catch(() => undefined);
    await loadingTask.destroy().catch(() => undefined);
    return pages.join('\n\n').trim().slice(0, 24000);
  } catch {
    return '';
  }
}

export function downloadTextAsResumePdf(params: {
  title: string;
  subtitle?: string;
  text: string;
  fileName: string;
}): { filename: string; pageCount: number } {
  const pdfFileName = toPdfDownloadFileName(params.fileName, 'candidate-cv');
  const fullText = (params.text || '').trim() || params.title;

  if (containsArabicScript(`${params.title}\n${params.subtitle || ''}\n${fullText}`)) {
    const pageW = 1240;
    const pageH = 1754;
    const margin = 84;
    const contentW = pageW - margin * 2;
    const maxY = pageH - 96;
    const isRtl = containsArabicScript(fullText);

    const canvases: HTMLCanvasElement[] = [];
    const newPage = (firstPage: boolean): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
      const canvas = document.createElement('canvas');
      canvas.width = pageW;
      canvas.height = pageH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context unavailable for PDF export.');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageW, pageH);
      ctx.textBaseline = 'top';
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = isRtl ? 'right' : 'left';
      canvases.push(canvas);
      if (firstPage) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, pageW, 130);
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(0, 0, pageW, 10);
        const anchorX = isRtl ? pageW - margin : margin;
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 34px "IBM Plex Sans Arabic", "Outfit", sans-serif';
        ctx.fillText(params.title.slice(0, 90), anchorX, 32);
        if (params.subtitle) {
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '400 20px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
          ctx.fillText(params.subtitle.slice(0, 120), anchorX, 82);
        }
        return { canvas, ctx, y: 165 };
      }
      return { canvas, ctx, y: 80 };
    };

    let state = newPage(true);
    const anchorX = isRtl ? pageW - margin : margin;
    state.ctx.font = '400 22px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
    state.ctx.fillStyle = '#0f172a';

    for (const rawLine of fullText.split(/\r?\n/)) {
      const line = rawLine.trimEnd();
      if (!line) {
        state.y += 18;
        if (state.y > maxY) {
          state = newPage(false);
          state.ctx.font = '400 22px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
          state.ctx.fillStyle = '#0f172a';
        }
        continue;
      }

      const words = line.split(/\s+/);
      let current = words[0] || '';
      const wrapped: string[] = [];
      for (let i = 1; i < words.length; i += 1) {
        const next = `${current} ${words[i]}`;
        if (state.ctx.measureText(next).width <= contentW) {
          current = next;
        } else {
          wrapped.push(current);
          current = words[i];
        }
      }
      if (current) wrapped.push(current);

      for (const wLine of wrapped) {
        if (state.y + 34 > maxY) {
          state = newPage(false);
          state.ctx.font = '400 22px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
          state.ctx.fillStyle = '#0f172a';
        }
        state.ctx.fillText(wLine, anchorX, state.y);
        state.y += 32;
      }
    }

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    canvases.forEach((canvas, idx) => {
      if (idx > 0) doc.addPage();
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pw, ph);
    });
    doc.save(pdfFileName);
    return { filename: pdfFileName, pageCount: canvases.length };
  }

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;
  const maxY = pageHeight - 18;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(234, 88, 12);
  doc.rect(0, 0, pageWidth, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(params.title.slice(0, 90), margin, 12);

  if (params.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(params.subtitle.slice(0, 120), margin, 19);
  }

  let y = 36;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);

  for (const rawLine of fullText.split(/\r?\n/)) {
    const trimmed = rawLine.trimEnd();
    if (!trimmed) {
      y += 3.5;
      if (y > maxY) {
        doc.addPage();
        y = 18;
      }
      continue;
    }
    const wrapped = doc.splitTextToSize(trimmed, maxWidth) as string[];
    for (const wLine of wrapped) {
      if (y + 5.5 > maxY) {
        doc.addPage();
        y = 18;
      }
      doc.text(wLine, margin, y);
      y += 5;
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`BuildHire Resume Bank · Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 9, {
      align: 'right',
    });
  }

  doc.save(pdfFileName);
  return { filename: pdfFileName, pageCount };
}

export async function resolveResumeDocumentForViewer(
  item: ResumeBankDocumentItem
): Promise<ViewerDocumentPayload> {
  if (item.kind === 'EMPLOYER') {
    const docItem = item.resume;
    const blobResult = await fetchEmployerResumeBinaryBlob({
      resumeId: docItem.id,
      fileName: docItem.fileName,
      mimeType: docItem.mimeType,
    });
    const lowerName = blobResult.fileName.toLowerCase();
    const isPdf = lowerName.endsWith('.pdf') || blobResult.mimeType.includes('pdf');
    if (isPdf) {
      const objectUrl = URL.createObjectURL(blobResult.blob);
      return {
        mode: 'PDF_BLOB',
        title: docItem.candidateNameHint || docItem.fileName,
        subtitle: `${docItem.uploadedByName}${docItem.companyName ? ` · ${docItem.companyName}` : ''}`,
        fileName: blobResult.fileName,
        pdfFileName: toPdfDownloadFileName(blobResult.fileName),
        blob: blobResult.blob,
        bytes: blobResult.bytes,
        objectUrl,
      };
    }

    let text = '';
    if (lowerName.endsWith('.docx')) {
      text = await extractReadableTextFromDocxBytes(blobResult.bytes);
    } else {
      text = new TextDecoder('utf-8', { fatal: false }).decode(blobResult.bytes).trim();
    }
    if (!text && docItem.extractedPreviewText) {
      text = docItem.extractedPreviewText;
    }
    return {
      mode: 'TEXT_DOCUMENT',
      title: docItem.candidateNameHint || docItem.fileName,
      subtitle: `${docItem.uploadedByName}${docItem.companyName ? ` · ${docItem.companyName}` : ''}`,
      fileName: blobResult.fileName,
      pdfFileName: toPdfDownloadFileName(blobResult.fileName),
      text: text || 'No text preview available.',
    };
  }

  // SEEKER resume
  const seeker = item.resume;
  const hasBinary =
    seeker.binaryStorageMode === 'firestore-chunks' && (seeker.binaryChunkCount ?? 0) > 0;

  if (hasBinary) {
    try {
      const blobResult = await fetchResumeBinaryBlob({
        resumeId: seeker.id,
        fileName: seeker.fileName,
        mimeType: seeker.mimeType,
      });
      const lowerName = blobResult.fileName.toLowerCase();
      const isPdf = lowerName.endsWith('.pdf') || blobResult.mimeType.includes('pdf');
      if (isPdf) {
        const objectUrl = URL.createObjectURL(blobResult.blob);
        return {
          mode: 'PDF_BLOB',
          title: seeker.fullName || seeker.versionName,
          subtitle: `${seeker.jobTitle || seeker.headline || seeker.specialization} · ${seeker.city}`,
          fileName: blobResult.fileName,
          pdfFileName: toPdfDownloadFileName(seeker.fullName || blobResult.fileName),
          blob: blobResult.blob,
          bytes: blobResult.bytes,
          objectUrl,
        };
      }

      const extracted = lowerName.endsWith('.docx')
        ? await extractReadableTextFromDocxBytes(blobResult.bytes)
        : new TextDecoder('utf-8', { fatal: false }).decode(blobResult.bytes).trim();

      return {
        mode: 'TEXT_DOCUMENT',
        title: seeker.fullName || seeker.versionName,
        subtitle: `${seeker.jobTitle || seeker.headline || seeker.specialization} · ${seeker.city}`,
        fileName: blobResult.fileName,
        pdfFileName: toPdfDownloadFileName(seeker.fullName || blobResult.fileName),
        text: extracted || buildStructuredResumeBankSourceText(seeker),
      };
    } catch {
      // Fall back to structured resume dossier when binary chunks cannot be loaded
    }
  }

  return {
    mode: 'STRUCTURED_RESUME',
    title: seeker.fullName || seeker.versionName,
    subtitle: `${seeker.jobTitle || seeker.headline || seeker.specialization} · ${seeker.city}`,
    fileName: seeker.fileName || `${seeker.fullName || 'resume'}.pdf`,
    pdfFileName: toPdfDownloadFileName(seeker.fullName || seeker.versionName),
    resume: seeker,
  };
}

export async function downloadResumeBankItemAsPdf(
  item: ResumeBankDocumentItem,
  lang: Lang
): Promise<{ filename: string }> {
  if (item.kind === 'SEEKER') {
    const seeker = item.resume;
    const hasBinary =
      seeker.binaryStorageMode === 'firestore-chunks' && (seeker.binaryChunkCount ?? 0) > 0;
    if (hasBinary) {
      try {
        const blobResult = await fetchResumeBinaryBlob({
          resumeId: seeker.id,
          fileName: seeker.fileName,
          mimeType: seeker.mimeType,
        });
        const lower = blobResult.fileName.toLowerCase();
        if (lower.endsWith('.pdf') || blobResult.mimeType.includes('pdf')) {
          const pdfName = toPdfDownloadFileName(seeker.fullName || blobResult.fileName);
          triggerBlobDownload(blobResult.blob, pdfName);
          return { filename: pdfName };
        }
        const text = lower.endsWith('.docx')
          ? await extractReadableTextFromDocxBytes(blobResult.bytes)
          : new TextDecoder('utf-8', { fatal: false }).decode(blobResult.bytes).trim();
        const res = downloadTextAsResumePdf({
          title: seeker.fullName || seeker.versionName,
          subtitle: `${seeker.headline || seeker.specialization} · ${seeker.city}`,
          text: text || buildStructuredResumeBankSourceText(seeker),
          fileName: seeker.fullName || blobResult.fileName,
        });
        return { filename: res.filename };
      } catch {
        // Fall back to branded PDF generator below
      }
    }

    const result = await generateBrandedResumePdf(seeker, {
      template: (seeker.templateId as 'BRANDED') || 'BRANDED',
      includeAtsBadge: false,
      lang,
    });
    return { filename: result.filename };
  }

  // EMPLOYER manual upload
  const docItem = item.resume;
  const blobResult = await fetchEmployerResumeBinaryBlob({
    resumeId: docItem.id,
    fileName: docItem.fileName,
    mimeType: docItem.mimeType,
  });
  const lower = blobResult.fileName.toLowerCase();
  const pdfName = toPdfDownloadFileName(docItem.candidateNameHint || blobResult.fileName);
  if (lower.endsWith('.pdf') || blobResult.mimeType.includes('pdf')) {
    triggerBlobDownload(blobResult.blob, pdfName);
    return { filename: pdfName };
  }

  const text = lower.endsWith('.docx')
    ? await extractReadableTextFromDocxBytes(blobResult.bytes)
    : new TextDecoder('utf-8', { fatal: false }).decode(blobResult.bytes).trim();

  const res = downloadTextAsResumePdf({
    title: docItem.candidateNameHint || docItem.fileName,
    subtitle: `${docItem.uploadedByName}${docItem.companyName ? ` · ${docItem.companyName}` : ''}`,
    text: text || docItem.extractedPreviewText || docItem.fileName,
    fileName: pdfName,
  });
  return { filename: res.filename };
}
