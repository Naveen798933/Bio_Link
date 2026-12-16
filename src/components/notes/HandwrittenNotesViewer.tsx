import { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileDown,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { HandwrittenPageAsset } from '../../types/content';

interface HandwrittenNotesViewerProps {
  dayNumber: number;
  title: string;
  pages: HandwrittenPageAsset[];
}

export function HandwrittenNotesViewer({
  dayNumber,
  title,
  pages,
}: HandwrittenNotesViewerProps) {
  const sortedPages = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);

  if (sortedPages.length === 0) {
    return (
      <div className="rounded-3xl border border-[#FFD343]/25 bg-gradient-to-br from-[#101C30]/90 to-[#080F20] p-6 sm:p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FFD343]/40 bg-[#FFD343]/15 text-[#FFD343]">
          <Clock className="h-5 w-5" />
        </div>
        <h2 className="mt-3 font-display text-lg font-bold text-white">
          Handwritten Notes Coming Soon
        </h2>
        <p className="mt-1.5 mx-auto max-w-md text-xs sm:text-sm text-slate-300">
          Official handwritten note pages for Day{' '}
          {String(dayNumber).padStart(2, '0')} will appear here once uploaded
          and published by Python Mama.
        </p>
      </div>
    );
  }

  const currentPage = sortedPages[index] ?? sortedPages[0];

  const prevPage = () => {
    setZoom(1);
    setIndex((i) => Math.max(0, i - 1));
  };

  const nextPage = () => {
    setZoom(1);
    setIndex((i) => Math.min(sortedPages.length - 1, i + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartX.current = e.touches[0].clientX;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || zoom > 1.05) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (dx > 55) prevPage();
    else if (dx < -55) nextPage();
  };

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setZoom((z) => (z > 1 ? 1 : 2));
    }
    lastTapRef.current = now;
  };

  const handleDownloadAllPdf = async () => {
    if (exportingPdf || sortedPages.length === 0) return;
    setExportingPdf(true);
    setExportError(null);
    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: 'a4' });
      for (let i = 0; i < sortedPages.length; i++) {
        if (i > 0) pdf.addPage();
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Image load failed'));
          img.src = sortedPages[i].imageUrl;
        });
        const pageW = pdf.internal.pageSize.getWidth();
        const pageH = pdf.internal.pageSize.getHeight();
        const ratio = Math.min(pageW / img.width, pageH / img.height);
        const w = img.width * ratio;
        const h = img.height * ratio;
        pdf.addImage(img, 'JPEG', (pageW - w) / 2, (pageH - h) / 2, w, h);
      }
      pdf.save(`python-mama-day-${String(dayNumber).padStart(2, '0')}.pdf`);
    } catch {
      setExportError('Could not export PDF cleanly right now. Try downloading the current page image.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#050914]/98 p-3 sm:p-6'
          : 'rounded-3xl border border-white/10 bg-[#101C30]/80 p-4 sm:p-6 backdrop-blur-xl'
      }
    >
      {/* Controls Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-200">
          Page <span className="text-[#FFD343]">{index + 1}</span> of{' '}
          {sortedPages.length}
          {currentPage.caption ? ` — ${currentPage.caption}` : ''}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-200 hover:text-white"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="px-1.5 font-mono text-xs text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-200 hover:text-white"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <a
            href={currentPage.imageUrl}
            download={`day-${dayNumber}-page-${currentPage.pageNumber}.webp`}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Page
          </a>

          <button
            type="button"
            onClick={handleDownloadAllPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1 rounded-full pm-btn-yellow px-3 py-1.5 text-xs font-bold disabled:opacity-60"
          >
            <FileDown className="h-3.5 w-3.5" />
            {exportingPdf ? 'Exporting...' : 'All as PDF'}
          </button>

          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
            className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-200 hover:text-white"
          >
            {fullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="mb-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {exportError}
        </div>
      )}

      {/* Image Canvas */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={handleDoubleTap}
        className="relative flex flex-1 items-center justify-center overflow-auto rounded-2xl border border-white/10 bg-[#080F20] p-2 min-h-[260px]"
      >
        <img
          src={currentPage.imageUrl}
          alt={`Day ${dayNumber} ${title} handwritten note page ${currentPage.pageNumber}`}
          loading="lazy"
          decoding="async"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
          className="max-h-[72vh] w-auto object-contain transition-transform duration-150 select-none"
        />
      </div>

      {/* Prev / Next Footer */}
      {sortedPages.length > 1 && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={prevPage}
            disabled={index === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous Page
          </button>
          <button
            type="button"
            onClick={nextPage}
            disabled={index === sortedPages.length - 1}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            Next Page
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
