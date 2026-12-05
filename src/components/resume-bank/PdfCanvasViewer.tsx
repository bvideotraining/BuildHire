import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Lang } from '../../data/productPlan';
import { Button } from '../ui/button';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  bytes: Uint8Array;
  fileName: string;
  lang: Lang;
  onDownloadPdf?: () => void;
}

export function PdfCanvasViewer({
  bytes,
  fileName,
  lang,
  onDownloadPdf,
}: PdfCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [renderingPages, setRenderingPages] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedProxy: pdfjsLib.PDFDocumentProxy | null = null;

    setLoadingDoc(true);
    setRenderError(null);
    setPdfDoc(null);
    setPageCount(0);

    // Clone bytes because PDF.js transfers the buffer to its worker thread
    const dataCopy = new Uint8Array(bytes.byteLength);
    dataCopy.set(bytes);

    activeTask = pdfjsLib.getDocument({
      data: dataCopy,
      useWorkerFetch: false,
    });

    activeTask.promise
      .then((docProxy) => {
        if (cancelled) {
          void docProxy.cleanup().catch(() => undefined);
          void activeTask?.destroy().catch(() => undefined);
          return;
        }
        loadedProxy = docProxy;
        setPdfDoc(docProxy);
        setPageCount(docProxy.numPages || 1);
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Unable to render this PDF document inline.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDoc(false);
        }
      });

    return () => {
      cancelled = true;
      if (loadedProxy) {
        void loadedProxy.cleanup().catch(() => undefined);
      }
      if (activeTask) {
        void activeTask.destroy().catch(() => undefined);
      }
    };
  }, [bytes]);

  useEffect(() => {
    const host = containerRef.current;
    if (!pdfDoc || !host) return;

    let cancelled = false;
    const activeTasks: pdfjsLib.RenderTask[] = [];
    host.innerHTML = '';
    setRenderingPages(true);

    const renderAllPages = async () => {
      try {
        const availableWidth = Math.max(320, Math.min(host.clientWidth - 24, 900));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const fitScale = (availableWidth / baseViewport.width) * zoom;
          const viewport = page.getViewport({ scale: fitScale });

          const pageWrapper = document.createElement('div');
          pageWrapper.className =
            'mx-auto overflow-hidden rounded-lg border border-border bg-white shadow-sm';
          pageWrapper.style.width = `${Math.floor(viewport.width)}px`;

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = 'block';

          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          pageWrapper.appendChild(canvas);

          const pageFooter = document.createElement('div');
          pageFooter.className =
            'border-t border-slate-100 bg-slate-50 px-3 py-1 text-right font-mono text-[11px] text-slate-500';
          pageFooter.textContent = `${pageNum} / ${pdfDoc.numPages}`;
          pageWrapper.appendChild(pageFooter);

          host.appendChild(pageWrapper);

          const renderTask = page.render({
            canvasContext: ctx,
            canvas,
            viewport,
            transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
          });
          activeTasks.push(renderTask);
          await renderTask.promise;
        }
      } catch (err) {
        if (!cancelled) {
          const name = err instanceof Error ? err.name : '';
          if (name !== 'RenderingCancelledException') {
            setRenderError(
              err instanceof Error ? err.message : 'PDF page rendering failed.'
            );
          }
        }
      } finally {
        if (!cancelled) {
          setRenderingPages(false);
        }
      }
    };

    void renderAllPages();

    return () => {
      cancelled = true;
      for (const t of activeTasks) {
        try {
          t.cancel();
        } catch {
          // Ignore cancellation cleanup errors
        }
      }
    };
  }, [pdfDoc, zoom]);

  if (renderError) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-border bg-card p-6 text-center shadow-xs space-y-3">
        <p className="text-sm font-medium text-foreground">
          {lang === 'en'
            ? `Inline PDF preview could not render "${fileName}".`
            : `تعذر عرض معاينة PDF للملف "${fileName}".`}
        </p>
        <p className="text-xs text-muted-foreground">{renderError}</p>
        {onDownloadPdf && (
          <Button size="sm" onClick={onDownloadPdf}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Download PDF' : 'تحميل PDF'}</span>
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card/95 px-3.5 py-2 backdrop-blur-xs shadow-2xs">
        <span className="text-xs font-medium text-muted-foreground">
          {loadingDoc
            ? lang === 'en'
              ? 'Loading PDF...'
              : 'جاري تحميل ملف PDF...'
            : lang === 'en'
              ? `${pageCount} page${pageCount === 1 ? '' : 's'} · ${Math.round(zoom * 100)}%`
              : `${pageCount} صفحة · ${Math.round(zoom * 100)}%`}
        </span>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            disabled={loadingDoc || zoom <= 0.7}
            aria-label={lang === 'en' ? 'Zoom out' : 'تصغير'}
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loadingDoc || zoom === 1}
            aria-label={lang === 'en' ? 'Reset zoom' : 'إعادة الضبط'}
            onClick={() => setZoom(1)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loadingDoc || zoom >= 1.9}
            aria-label={lang === 'en' ? 'Zoom in' : 'تكبير'}
            onClick={() => setZoom((z) => Math.min(1.9, Number((z + 0.15).toFixed(2))))}
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {(loadingDoc || renderingPages) && (
        <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          <span>
            {lang === 'en' ? 'Rendering PDF pages...' : 'جاري عرض صفحات PDF...'}
          </span>
        </div>
      )}

      <div ref={containerRef} className="space-y-4 pb-4" />
    </div>
  );
}
