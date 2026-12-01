import React, { useEffect, useRef, useState, useCallback } from 'react';
import ePub, { Book, Rendition, NavItem } from 'epubjs';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { PageReadingContext, ReaderSettings } from '../types/reader';

interface EpubBookViewerProps {
  fileData: ArrayBuffer;
  initialCfi?: string;
  settings: ReaderSettings;
  onLocationChange: (
    cfi: string,
    progressPercent: number,
    chapterLabel: string,
    currentPage: number,
    totalPages: number
  ) => void;
  registerCaptureHandler: (fn: () => Promise<HTMLCanvasElement | null>) => void;
  isTocOpen: boolean;
  onCloseToc: () => void;
  onContextChange?: (context: PageReadingContext) => void;
}

const THEME_PALETTES = {
  light: { bg: '#ffffff', fg: '#1d1d1f', border: '#e5e5ea', codeBg: '#f5f5f7', scheme: 'light' },
  sepia: { bg: '#fbf8f1', fg: '#2c2218', border: '#e2d9c8', codeBg: '#f3ede0', scheme: 'light' },
  dark: { bg: '#1c1c1e', fg: '#f5f5f7', border: '#38383a', codeBg: '#2c2c2e', scheme: 'dark' },
  oled: { bg: '#000000', fg: '#e5e5ea', border: '#2c2c2e', codeBg: '#141416', scheme: 'dark' },
};

export const EpubBookViewer: React.FC<EpubBookViewerProps> = ({
  fileData,
  initialCfi,
  settings,
  onLocationChange,
  registerCaptureHandler,
  isTocOpen,
  onCloseToc,
  onContextChange,
}) => {
  const viewerRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const lastWheelTurnRef = useRef<number>(0);
  const locationsReadyRef = useRef<boolean>(false);

  const [toc, setToc] = useState<NavItem[]>([]);
  const [activeHref, setActiveHref] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [progressPct, setProgressPct] = useState<number>(0);

  const handleWheelDelta = useCallback((deltaY: number, deltaX: number) => {
    const delta = Math.abs(deltaY) >= Math.abs(deltaX) ? deltaY : deltaX;
    if (Math.abs(delta) < 12) return;

    const now = performance.now();
    if (now - lastWheelTurnRef.current < 200) return;
    lastWheelTurnRef.current = now;

    if (delta > 0) {
      renditionRef.current?.next();
    } else if (delta < 0) {
      renditionRef.current?.prev();
    }
  }, []);

  useEffect(() => {
    if (!viewerRef.current) return;
    viewerRef.current.innerHTML = '';
    locationsReadyRef.current = false;

    const clonedBuffer = fileData.slice(0);
    const book = ePub(clonedBuffer);
    bookRef.current = book;

    const rendition = book.renderTo(viewerRef.current, {
      width: '100%',
      height: '100%',
      spread: settings.epubSpread,
      flow: 'paginated',
    });
    renditionRef.current = rendition;

    book.loaded.navigation.then((nav) => {
      setToc(nav.toc || []);
    });

    rendition.display(initialCfi || undefined);

    // Generate book-wide locations so the bottom page slider and Page X of Y work across the entire EPUB
    book.ready
      .then(() => book.locations.generate(1100))
      .then((locations: string[]) => {
        locationsReadyRef.current = true;
        const total = Math.max(1, locations.length);
        setTotalPages(total);
        const currentLoc: any = rendition.currentLocation();
        const cfi = currentLoc?.start?.cfi;
        if (cfi) {
          const idx = book.locations.locationFromCfi(cfi);
          const pageNum = Math.max(1, Math.min(total, (typeof idx === 'number' ? idx : 0) + 1));
          const pct = Math.round((pageNum / total) * 100);
          setCurrentPage(pageNum);
          setProgressPct(pct);
          onLocationChange(cfi, pct, `Page ${pageNum} of ${total}`, pageNum, total);
        }
      })
      .catch(() => {});

    rendition.on('relocated', (location: any) => {
      const cfi = location?.start?.cfi || '';
      const href = location?.start?.href || '';
      setActiveHref(href);

      let pageNum = location?.start?.displayed?.page || 1;
      let total = location?.start?.displayed?.total || 1;

      if (locationsReadyRef.current && book.locations.length() > 0 && cfi) {
        total = book.locations.length();
        const locIdx = book.locations.locationFromCfi(cfi);
        if (typeof locIdx === 'number' && locIdx >= 0) {
          pageNum = Math.min(total, locIdx + 1);
        }
      }

      const pct = Math.min(100, Math.max(1, Math.round((pageNum / Math.max(1, total)) * 100)));
      setCurrentPage(pageNum);
      setTotalPages(total);
      setProgressPct(pct);
      onLocationChange(cfi, pct, `Page ${pageNum} of ${total}`, pageNum, total);
    });

    rendition.on('rendered', (_section: any, view: any) => {
      const doc = view?.document as Document | undefined;
      if (!doc) return;

      const onIframeWheel = (e: WheelEvent) => {
        if (e.ctrlKey) return;
        e.preventDefault();
        handleWheelDelta(e.deltaY, e.deltaX);
      };

      const onIframeKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          renditionRef.current?.next();
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          renditionRef.current?.prev();
        }
      };

      doc.addEventListener('wheel', onIframeWheel, { passive: false });
      doc.addEventListener('keydown', onIframeKeyDown);
    });

    return () => {
      try {
        book.destroy();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [fileData, settings.epubSpread]);

  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;

    const palette = THEME_PALETTES[settings.theme];
    const fontStack =
      settings.fontFamily === 'serif'
        ? '"Newsreader", Charter, Georgia, serif'
        : settings.fontFamily === 'sans'
        ? '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
        : '"JetBrains Mono", Consolas, monospace';

    rendition.themes.default({
      ':root': {
        'color-scheme': `${palette.scheme} !important`,
      },
      body: {
        background: `${palette.bg} !important`,
        color: `${palette.fg} !important`,
        'font-family': `${fontStack} !important`,
        'line-height': `${settings.lineHeight} !important`,
        padding: '0 28px !important',
      },
      'p, li': {
        'line-height': `${settings.lineHeight} !important`,
      },
      table: {
        width: '100% !important',
        'border-collapse': 'separate !important',
        'border-spacing': '0 !important',
        'font-variant-numeric': settings.stemTableMode ? 'tabular-nums !important' : 'normal',
        margin: '18px 0 !important',
        border: `1px solid ${palette.border} !important`,
        'border-radius': '8px !important',
        overflow: 'auto !important',
      },
      'th, td': {
        padding: '8px 12px !important',
        'border-bottom': `1px solid ${palette.border} !important`,
        'text-align': 'left !important',
      },
      th: {
        background: `${palette.codeBg} !important`,
        'font-weight': '600 !important',
      },
      'pre, code': {
        background: `${palette.codeBg} !important`,
        'font-family': '"JetBrains Mono", Consolas, monospace !important',
        'border-radius': '6px !important',
      },
    });

    rendition.themes.fontSize(`${settings.fontSize}%`);
  }, [
    settings.theme,
    settings.fontFamily,
    settings.fontSize,
    settings.lineHeight,
    settings.stemTableMode,
  ]);

  useEffect(() => {
    registerCaptureHandler(async () => {
      const container = viewerRef.current;
      if (!container) return null;

      const rect = container.getBoundingClientRect();
      if (window.electronWindow?.captureRect) {
        const dataUrl = await window.electronWindow.captureRect({
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        });
        if (dataUrl) {
          const img = new Image();
          await new Promise<void>((res) => {
            img.onload = () => res();
            img.src = dataUrl;
          });
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d')?.drawImage(img, 0, 0);
          return c;
        }
      }
      return null;
    });
  }, [registerCaptureHandler]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.closest('[data-ai-chat-panel]')
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        renditionRef.current?.next();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        renditionRef.current?.prev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Reflow EPUB columns smoothly when the docked AI Tutor side panel opens, closes, or resizes
  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const observer = new ResizeObserver((entries) => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        for (const entry of entries) {
          const w = Math.floor(entry.contentRect.width);
          const h = Math.floor(entry.contentRect.height);
          if (w > 100 && h > 100) {
            try {
              renditionRef.current?.resize(w, h);
            } catch {
              // Ignore resize during initialization
            }
          }
        }
      });
    });
    observer.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  // Extract lightweight visible text & chapter context for the AI Tutor
  useEffect(() => {
    if (!onContextChange) return;
    const rendition = renditionRef.current;

    let activeChapter = '';
    for (const item of toc) {
      if (activeHref && item.href && activeHref.includes(item.href.split('#')[0])) {
        activeChapter = item.label.trim();
      }
      if (item.subitems) {
        for (const sub of item.subitems) {
          if (activeHref && sub.href && activeHref.includes(sub.href.split('#')[0])) {
            activeChapter = `${item.label.trim()} › ${sub.label.trim()}`;
          }
        }
      }
    }

    const tocSummary = toc
      .slice(0, 25)
      .map((item) => item.label.trim())
      .join(' | ');

    let visibleText = '';
    try {
      const contents = (rendition as any)?.getContents?.() as any[] | undefined;
      if (Array.isArray(contents) && contents.length > 0) {
        const doc = contents[0]?.document as Document | undefined;
        const fullText = (doc?.body?.innerText || '').replace(/\s+/g, ' ').trim();
        if (fullText.length > 0) {
          const loc: any = rendition?.currentLocation?.();
          const displayedPage = loc?.start?.displayed?.page || 1;
          const displayedTotal = Math.max(1, loc?.start?.displayed?.total || 1);
          const ratio = Math.max(0, Math.min(1, (displayedPage - 1) / displayedTotal));
          const approxStart = Math.max(0, Math.floor(fullText.length * ratio) - 250);
          visibleText = fullText.slice(approxStart, approxStart + 2400);
        }
      }
    } catch {
      // Ignore content extraction error
    }

    onContextChange({
      pageLabel: `Page ${currentPage} of ${totalPages}`,
      currentChapter: activeChapter,
      tocSummary,
      visibleText,
    });
  }, [currentPage, totalPages, activeHref, toc, onContextChange]);

  const handleSliderScrub = (targetPage: number) => {
    setCurrentPage(targetPage);
    const book = bookRef.current;
    const rendition = renditionRef.current;
    if (!book || !rendition) return;

    if (locationsReadyRef.current && book.locations.length() > 0) {
      const cfi = book.locations.cfiFromLocation(Math.max(0, targetPage - 1));
      if (cfi) {
        rendition.display(cfi);
      }
    }
  };

  const palette = THEME_PALETTES[settings.theme];

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      className="relative flex-1 min-w-0 min-h-0 w-full h-full flex flex-col overflow-hidden"
    >
      <div
        id="folio-reader-stage"
        onWheel={(e) => {
          if (!e.ctrlKey) {
            handleWheelDelta(e.deltaY, e.deltaX);
          }
        }}
        className="relative flex-1 min-w-0 min-h-0 w-full flex items-center justify-center overflow-hidden"
      >
        <button
          onClick={() => renditionRef.current?.prev()}
          aria-label="Previous Page"
          className="absolute left-4 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-white/80 hover:bg-white text-[#1D1D1F] border border-black/[0.08] opacity-60 hover:opacity-100 transition-all shadow-md backdrop-blur-xl"
        >
          <ChevronLeft strokeWidth={1.5} className="w-5 h-5" />
        </button>

        <div className="w-full max-w-5xl h-full px-12 py-4 flex flex-col min-w-0">
          <div ref={viewerRef} className="flex-1 w-full h-full overflow-hidden rounded-xl" />
        </div>

        <button
          onClick={() => renditionRef.current?.next()}
          aria-label="Next Page"
          className="absolute right-4 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-white/80 hover:bg-white text-[#1D1D1F] border border-black/[0.08] opacity-60 hover:opacity-100 transition-all shadow-md backdrop-blur-xl"
        >
          <ChevronRight strokeWidth={1.5} className="w-5 h-5" />
        </button>
      </div>

      {/* Bottom Scrubber Slider Bar (Page X of Y • Z%) matching user's screenshot */}
      <div className="w-full px-8 sm:px-14 pt-1.5 pb-2.5 flex flex-col items-center gap-1 shrink-0">
        <input
          type="range"
          min={1}
          max={Math.max(1, totalPages)}
          value={currentPage}
          onChange={(e) => {
            const val = parseInt(e.target.value, 10);
            if (!Number.isNaN(val)) {
              handleSliderScrub(val);
            }
          }}
          className="w-full max-w-5xl h-1 cursor-pointer"
        />
        <div className="text-[11px] font-medium tracking-tight opacity-75 font-mono">
          Page {currentPage} of {totalPages}  •  {progressPct}%
        </div>
      </div>

      {/* Frosted White Glass Table of Contents (Supports Subchapters) */}
      {isTocOpen && (
        <div className="fixed inset-y-0 left-0 z-40 w-80 bg-white/95 backdrop-blur-2xl text-[#1D1D1F] border-r border-black/[0.08] shadow-[0_0_48px_rgba(0,0,0,0.1)] flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.06]">
            <span className="font-serif text-base font-medium">Chapters</span>
            <button
              onClick={onCloseToc}
              className="p-1.5 rounded-full hover:bg-black/[0.05] text-[#86868B]"
            >
              <X strokeWidth={1.5} className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-0.5">
            {toc.length === 0 ? (
              <p className="text-xs text-[#86868B] p-4 text-center">No chapters listed</p>
            ) : (
              toc.map((item, idx) => {
                const isActive = activeHref && item.href && activeHref.includes(item.href.split('#')[0]);
                return (
                  <React.Fragment key={item.id || idx}>
                    <button
                      onClick={() => {
                        renditionRef.current?.display(item.href);
                        onCloseToc();
                      }}
                      className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-medium transition ${
                        isActive
                          ? 'bg-[#1D1D1F] text-white'
                          : 'text-[#1D1D1F] hover:bg-black/[0.04]'
                      }`}
                    >
                      {item.label.trim()}
                    </button>
                    {item.subitems?.map((sub, sIdx) => (
                      <button
                        key={sub.id || `${idx}-${sIdx}`}
                        onClick={() => {
                          renditionRef.current?.display(sub.href);
                          onCloseToc();
                        }}
                        className="w-full text-left pl-7 pr-3.5 py-1.5 rounded-xl text-xs text-[#86868B] hover:text-[#1D1D1F] hover:bg-black/[0.04] transition"
                      >
                        {sub.label.trim()}
                      </button>
                    ))}
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
