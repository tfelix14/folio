import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';
import { ChapterItem, PageReadingContext, ReaderSettings } from '../types/reader';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface PdfSpreadViewerProps {
  fileData: ArrayBuffer;
  currentPage: number;
  settings: ReaderSettings;
  onPageChange: (page: number, totalPages: number) => void;
  onUpdateSettings?: (partial: Partial<ReaderSettings>) => void;
  registerCaptureHandler: (fn: () => Promise<HTMLCanvasElement | null>) => void;
  isTocOpen: boolean;
  onCloseToc: () => void;
  onContextChange?: (context: PageReadingContext) => void;
}

export const PdfSpreadViewer: React.FC<PdfSpreadViewerProps> = ({
  fileData,
  currentPage,
  settings,
  onPageChange,
  onUpdateSettings,
  registerCaptureHandler,
  isTocOpen,
  onCloseToc,
  onContextChange,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const spreadWrapperRef = useRef<HTMLDivElement>(null);
  const leftCanvasRef = useRef<HTMLCanvasElement>(null);
  const rightCanvasRef = useRef<HTMLCanvasElement>(null);
  const leftTextLayerRef = useRef<HTMLDivElement>(null);
  const rightTextLayerRef = useRef<HTMLDivElement>(null);
  const lastWheelTurnRef = useRef<number>(0);
  const liveZoomRef = useRef<number>(settings.pdfZoom);
  const rasterZoomTimerRef = useRef<number | null>(null);
  const panOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragPanRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    origScrollLeft: number;
    origScrollTop: number;
  } | null>(null);
  const baseCanvasDimRef = useRef<{
    left: { w: number; h: number };
    right: { w: number; h: number };
    rasterZoom: number;
  }>({
    left: { w: 0, h: 0 },
    right: { w: 0, h: 0 },
    rasterZoom: settings.pdfZoom,
  });

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [rasterZoom, setRasterZoom] = useState<number>(settings.pdfZoom);
  const [devicePixelRatio, setDevicePixelRatio] = useState<number>(() => window.devicePixelRatio || 1);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: window.innerWidth,
    height: window.innerHeight - 100,
  });

  const applyPanTransform = useCallback((x: number, y: number) => {
    panOffsetRef.current = { x, y };
    if (spreadWrapperRef.current) {
      if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
        spreadWrapperRef.current.style.transform = '';
      } else {
        spreadWrapperRef.current.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      }
    }
  }, []);

  useEffect(() => {
    // Reset free pan offset when resetting to 100% zoom or switching pages
    if (Math.abs(settings.pdfZoom - 1) < 0.01) {
      applyPanTransform(0, 0);
    }
    // Only sync externally-triggered zoom changes (e.g. toolbar buttons) when no active wheel zoom is pending
    if (rasterZoomTimerRef.current === null && Math.abs(settings.pdfZoom - liveZoomRef.current) > 0.001) {
      liveZoomRef.current = settings.pdfZoom;
      setRasterZoom(settings.pdfZoom);
    }
  }, [settings.pdfZoom, applyPanTransform]);

  useEffect(() => {
    applyPanTransform(0, 0);
  }, [currentPage, settings.pdfFitMode, settings.pdfPagesPerView, applyPanTransform]);

  useEffect(() => {
    return () => {
      if (rasterZoomTimerRef.current !== null) {
        window.clearTimeout(rasterZoomTimerRef.current);
      }
    };
  }, []);

  const getVisiblePair = useCallback(
    (page: number, total: number): [number, number | null] => {
      const safePage = Math.max(1, Math.min(total, page));
      if (settings.pdfPagesPerView === 1) {
        return [safePage, null];
      }

      if (settings.pdfHalfTurn) {
        const second = safePage + 1 <= total ? safePage + 1 : null;
        return [safePage, second];
      }

      if (settings.pdfCoverOffset) {
        if (safePage === 1) {
          return [1, null];
        }
        const leftPage = safePage % 2 === 0 ? safePage : safePage - 1;
        const rightPage = leftPage + 1 <= total ? leftPage + 1 : null;
        return [leftPage, rightPage];
      }

      const leftPage = safePage % 2 === 1 ? safePage : safePage - 1;
      const rightPage = leftPage + 1 <= total ? leftPage + 1 : null;
      return [leftPage, rightPage];
    },
    [settings.pdfPagesPerView, settings.pdfCoverOffset, settings.pdfHalfTurn]
  );

  // Extract PDF Outline (Chapters / Table of Contents)
  const extractPdfChapters = async (doc: pdfjsLib.PDFDocumentProxy): Promise<ChapterItem[]> => {
    try {
      const outline = await doc.getOutline();
      if (!outline || outline.length === 0) {
        // Fallback: generate clean page milestones if PDF has no embedded outline
        const generated: ChapterItem[] = [];
        const step = doc.numPages <= 15 ? 1 : Math.max(5, Math.round(doc.numPages / 12));
        for (let p = 1; p <= doc.numPages; p += step) {
          generated.push({
            id: `p-${p}`,
            label: `Page ${p}`,
            target: p,
          });
        }
        return generated;
      }

      const resolveDestPage = async (dest: any): Promise<number> => {
        try {
          let explicitDest = dest;
          if (typeof dest === 'string') {
            explicitDest = await doc.getDestination(dest);
          }
          if (Array.isArray(explicitDest) && explicitDest[0]) {
            const pageIndex = await doc.getPageIndex(explicitDest[0]);
            return pageIndex + 1;
          }
        } catch {
          // Ignore destination lookup errors
        }
        return 1;
      };

      const convertNodes = async (nodes: any[]): Promise<ChapterItem[]> => {
        const result: ChapterItem[] = [];
        for (let i = 0; i < nodes.length; i++) {
          const node = nodes[i];
          const pageNum = await resolveDestPage(node.dest);
          const subitems =
            node.items && node.items.length > 0 ? await convertNodes(node.items) : undefined;
          result.push({
            id: `ch-${pageNum}-${i}`,
            label: node.title || `Section ${i + 1}`,
            target: pageNum,
            subitems,
          });
        }
        return result;
      };

      return await convertNodes(outline);
    } catch {
      return [];
    }
  };

  useEffect(() => {
    let isCancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setLoading(true);

    const clonedBuffer = fileData.slice(0);
    const loadingTask = pdfjsLib.getDocument({ data: clonedBuffer });

    loadingTask.promise
      .then(async (doc) => {
        if (isCancelled) {
          doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setLoading(false);
        onPageChange(Math.min(currentPage || 1, doc.numPages), doc.numPages);

        const extracted = await extractPdfChapters(doc);
        if (!isCancelled) {
          setChapters(extracted);
        }
      })
      .catch((err) => {
        console.error('Error loading PDF:', err);
        if (!isCancelled) setLoading(false);
      });

    return () => {
      isCancelled = true;
      loadingTask.destroy();
      if (loadedDoc) {
        loadedDoc.destroy();
      }
    };
  }, [fileData]);

  useEffect(() => {
    const updateDpr = () => {
      setDevicePixelRatio(window.devicePixelRatio || 1);
    };
    window.addEventListener('resize', updateDpr);
    return () => window.removeEventListener('resize', updateDpr);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const observer = new ResizeObserver((entries) => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        for (const entry of entries) {
          setStageSize({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      });
    });
    observer.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    const renderTasks: pdfjsLib.RenderTask[] = [];
    const textLayers: pdfjsLib.TextLayer[] = [];

    const [leftPageNum, rightPageNum] = getVisiblePair(currentPage, totalPages);

    const renderSingleCanvas = async (
      pageNum: number | null,
      canvas: HTMLCanvasElement | null,
      textLayerDiv: HTMLDivElement | null,
      isTwoPageSpread: boolean
    ) => {
      if (!canvas || !pageNum) {
        if (textLayerDiv) textLayerDiv.replaceChildren();
        return;
      }
      const page = await pdfDoc.getPage(pageNum);
      if (cancelled) return;

      const unscaledViewport = page.getViewport({ scale: 1 });
      const paddingX = isTwoPageSpread ? 56 : 40;
      const paddingY = 16;

      const availW = Math.max(
        280,
        (stageSize.width - paddingX) / (isTwoPageSpread ? 2 : 1)
      );
      const availH = Math.max(260, stageSize.height - paddingY);

      let targetScale = 1.2;
      if (settings.pdfFitMode === 'height') {
        targetScale = Math.min(availH / unscaledViewport.height, availW / unscaledViewport.width);
      } else if (settings.pdfFitMode === 'width') {
        targetScale = availW / unscaledViewport.width;
      } else {
        targetScale = rasterZoom * 1.25;
      }

      if (settings.pdfFitMode !== 'custom') {
        targetScale *= rasterZoom;
      }

      // Snap CSS width to an integer pixel and recompute exact scale to prevent aspect ratio distortion
      const cssWidth = Math.max(1, Math.round(unscaledViewport.width * targetScale));
      const exactScale = cssWidth / unscaledViewport.width;
      const cssViewport = page.getViewport({ scale: exactScale });
      const cssHeight = Math.max(1, Math.round(cssViewport.height));

      // Use exact integer multiple of devicePixelRatio (2x supersampling on 1x displays, up to 3x on HiDPI)
      // Capped safely so canvas backing store never exceeds browser GPU texture limits
      const nativeDpr = devicePixelRatio || 1;
      const supersampleFactor = nativeDpr < 1.75 ? 2 : 1;
      const maxBackingDim = 4096;
      const maxAllowedScale = Math.min(
        3,
        maxBackingDim / Math.max(1, cssWidth),
        maxBackingDim / Math.max(1, cssHeight)
      );
      const outputScale = Math.min(nativeDpr * supersampleFactor, maxAllowedScale);

      const backingWidth = Math.max(1, Math.round(cssWidth * outputScale));
      const backingHeight = Math.max(1, Math.round(cssHeight * outputScale));

      // Render into an offscreen buffer first so the visible canvas is NEVER cleared/blanked
      // while PDF.js rasterizes — eliminates white blinking/flashing during smooth zoom & page turns
      const offscreen = document.createElement('canvas');
      offscreen.width = backingWidth;
      offscreen.height = backingHeight;
      const offCtx = offscreen.getContext('2d', { alpha: false });
      if (!offCtx) return;

      offCtx.imageSmoothingEnabled = true;
      offCtx.imageSmoothingQuality = 'high';

      // Scale transform maps cssViewport coordinates directly onto the high-DPI backing buffer
      const transform: [number, number, number, number, number, number] | undefined =
        outputScale !== 1
          ? [outputScale / (cssWidth / cssViewport.width), 0, 0, outputScale / (cssHeight / cssViewport.height), 0, 0]
          : undefined;

      const task = page.render({
        canvasContext: offCtx,
        viewport: cssViewport,
        transform,
      });
      renderTasks.push(task);
      await task.promise;
      if (cancelled) return;

      // Atomic synchronous swap onto the visible canvas in a single frame (zero blink)
      canvas.width = backingWidth;
      canvas.height = backingHeight;
      const liveRatio = liveZoomRef.current / (rasterZoom || 1);
      const displayW = Math.max(1, Math.round(cssWidth * liveRatio));
      const displayH = Math.max(1, Math.round(cssHeight * liveRatio));
      canvas.style.width = `${displayW}px`;
      canvas.style.height = `${displayH}px`;

      const visibleCtx = canvas.getContext('2d', { alpha: false });
      if (visibleCtx) {
        visibleCtx.imageSmoothingEnabled = true;
        visibleCtx.imageSmoothingQuality = 'high';
        visibleCtx.drawImage(offscreen, 0, 0);
      }

      if (canvas === leftCanvasRef.current) {
        baseCanvasDimRef.current.left = { w: cssWidth, h: cssHeight };
        baseCanvasDimRef.current.rasterZoom = rasterZoom;
      } else if (canvas === rightCanvasRef.current) {
        baseCanvasDimRef.current.right = { w: cssWidth, h: cssHeight };
      }

      if (cancelled || !textLayerDiv) return;

      try {
        textLayerDiv.replaceChildren();
        textLayerDiv.style.width = `${displayW}px`;
        textLayerDiv.style.height = `${displayH}px`;
        textLayerDiv.style.setProperty('--scale-factor', `${exactScale}`);

        const textContent = await page.getTextContent();
        if (cancelled) return;

        const textLayer = new pdfjsLib.TextLayer({
          textContentSource: textContent,
          container: textLayerDiv,
          viewport: cssViewport,
        });
        textLayers.push(textLayer);
        await textLayer.render();
      } catch {
        // Ignore non-critical text layer errors
      }
    };

    const isDualActive = rightPageNum !== null;
    Promise.all([
      renderSingleCanvas(leftPageNum, leftCanvasRef.current, leftTextLayerRef.current, isDualActive),
      renderSingleCanvas(rightPageNum, rightCanvasRef.current, rightTextLayerRef.current, isDualActive),
    ]).catch((err) => {
      if (err?.name !== 'RenderingCancelledException') {
        console.error('PDF render error:', err);
      }
    });

    return () => {
      cancelled = true;
      renderTasks.forEach((t) => t.cancel());
      textLayers.forEach((tl) => tl.cancel());
    };
  }, [
    pdfDoc,
    currentPage,
    totalPages,
    stageSize,
    devicePixelRatio,
    settings.pdfPagesPerView,
    settings.pdfCoverOffset,
    settings.pdfHalfTurn,
    settings.pdfFitMode,
    rasterZoom,
    getVisiblePair,
  ]);

  useEffect(() => {
    registerCaptureHandler(async () => {
      const leftC = leftCanvasRef.current;
      const rightC = rightCanvasRef.current;
      const [, rightPageNum] = getVisiblePair(currentPage, totalPages);

      if (!leftC) return null;

      if (!rightPageNum || !rightC) {
        const copy = document.createElement('canvas');
        copy.width = leftC.width;
        copy.height = leftC.height;
        copy.getContext('2d')?.drawImage(leftC, 0, 0);
        return copy;
      }

      const gap = 24;
      const combined = document.createElement('canvas');
      combined.width = leftC.width + rightC.width + gap;
      combined.height = Math.max(leftC.height, rightC.height);
      const ctx = combined.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#F5F5F7';
        ctx.fillRect(0, 0, combined.width, combined.height);
        ctx.drawImage(leftC, 0, 0);
        ctx.drawImage(rightC, leftC.width + gap, 0);
      }
      return combined;
    });
  }, [registerCaptureHandler, currentPage, totalPages, getVisiblePair]);

  const stepPage = useCallback(
    (direction: -1 | 1) => {
      if (settings.pdfPagesPerView === 1 || settings.pdfHalfTurn) {
        const next = Math.max(1, Math.min(totalPages, currentPage + direction));
        onPageChange(next, totalPages);
        return;
      }

      if (settings.pdfCoverOffset) {
        if (currentPage === 1 && direction === 1) {
          onPageChange(Math.min(totalPages, 2), totalPages);
          return;
        }
        if (currentPage <= 3 && direction === -1) {
          onPageChange(1, totalPages);
          return;
        }
      }

      const [leftPage] = getVisiblePair(currentPage, totalPages);
      const next = Math.max(1, Math.min(totalPages, leftPage + direction * 2));
      onPageChange(next, totalPages);
    },
    [
      currentPage,
      totalPages,
      settings.pdfPagesPerView,
      settings.pdfHalfTurn,
      settings.pdfCoverOffset,
      getVisiblePair,
      onPageChange,
    ]
  );

  // Native non-passive wheel listener for cursor-anchored smooth Ctrl+Wheel zoom
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const onNativeWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();

      const prevZoom = liveZoomRef.current || settings.pdfZoom || 1;
      // Exponential zoom factor gives smooth, gradual zooming for both mouse wheels and trackpad pinch
      const rawDelta = Math.max(-120, Math.min(120, e.deltaY));
      const zoomFactor = Math.exp(-rawDelta * 0.0022);
      const nextZoom = Math.min(4.0, Math.max(0.6, Number((prevZoom * zoomFactor).toFixed(3))));
      if (Math.abs(nextZoom - prevZoom) < 0.001) return;

      const leftC = leftCanvasRef.current;
      const rightC = rightCanvasRef.current;
      const leftT = leftTextLayerRef.current;
      const rightT = rightTextLayerRef.current;

      // Determine which page (or spread container) the mouse cursor is hovering over
      const targetEl =
        rightC && rightC.offsetWidth > 0 && e.clientX >= rightC.getBoundingClientRect().left
          ? rightC
          : leftC || spreadWrapperRef.current;

      const stageRect = stageEl.getBoundingClientRect();
      const beforeRect = targetEl?.getBoundingClientRect();
      const relX =
        beforeRect && beforeRect.width > 0
          ? (e.clientX - beforeRect.left) / beforeRect.width
          : 0.5;
      const relY =
        beforeRect && beforeRect.height > 0
          ? (e.clientY - beforeRect.top) / beforeRect.height
          : 0.5;

      liveZoomRef.current = nextZoom;

      // 1. Synchronously resize canvas CSS dimensions so the layout updates in the same frame (60fps)
      const base = baseCanvasDimRef.current;
      const scaleFromRaster = nextZoom / (base.rasterZoom || prevZoom);

      if (leftC && base.left.w > 0) {
        const nextW = Math.max(1, Math.round(base.left.w * scaleFromRaster));
        const nextH = Math.max(1, Math.round(base.left.h * scaleFromRaster));
        leftC.style.width = `${nextW}px`;
        leftC.style.height = `${nextH}px`;
        if (leftT) {
          leftT.style.width = `${nextW}px`;
          leftT.style.height = `${nextH}px`;
        }
      }
      if (rightC && base.right.w > 0) {
        const nextW = Math.max(1, Math.round(base.right.w * scaleFromRaster));
        const nextH = Math.max(1, Math.round(base.right.h * scaleFromRaster));
        rightC.style.width = `${nextW}px`;
        rightC.style.height = `${nextH}px`;
        if (rightT) {
          rightT.style.width = `${nextW}px`;
          rightT.style.height = `${nextH}px`;
        }
      }

      // 2. Measure the target element's new bounding box and adjust scrollLeft/scrollTop
      // PLUS residual translate3d pan so the exact point under the mouse cursor stays locked in place
      // even at the bottom/top/corners where scrollTop/scrollLeft hits its limits
      if (targetEl) {
        const afterRect = targetEl.getBoundingClientRect();
        const cursorX = e.clientX - stageRect.left;
        const cursorY = e.clientY - stageRect.top;
        const newPointXInStage = afterRect.left - stageRect.left + relX * afterRect.width;
        const newPointYInStage = afterRect.top - stageRect.top + relY * afterRect.height;

        const neededScrollDx = newPointXInStage - cursorX;
        const neededScrollDy = newPointYInStage - cursorY;

        const prevScrollLeft = stageEl.scrollLeft;
        const prevScrollTop = stageEl.scrollTop;

        stageEl.scrollLeft = Math.max(0, prevScrollLeft + neededScrollDx);
        stageEl.scrollTop = Math.max(0, prevScrollTop + neededScrollDy);

        const actualScrollDx = stageEl.scrollLeft - prevScrollLeft;
        const actualScrollDy = stageEl.scrollTop - prevScrollTop;

        // Any remainder that scrollLeft/scrollTop couldn't absorb (e.g., at the bottom or top edge,
        // or before the page overflows the viewport) is absorbed by panOffsetRef!
        const residualPanDx = actualScrollDx - neededScrollDx;
        const residualPanDy = actualScrollDy - neededScrollDy;

        let nextPanX = panOffsetRef.current.x + residualPanDx;
        let nextPanY = panOffsetRef.current.y + residualPanDy;

        // When zooming back out toward 1.0x, smoothly decay the free pan offset back to centered (0, 0)
        if (nextZoom < prevZoom) {
          if (nextZoom <= 1.02) {
            nextPanX = 0;
            nextPanY = 0;
          } else {
            const decay = Math.max(0, Math.min(1, (nextZoom - 1) / Math.max(0.05, prevZoom - 1)));
            nextPanX *= decay;
            nextPanY *= decay;
          }
        }

        applyPanTransform(nextPanX, nextPanY);
      }

      // 3. Debounce the high-DPI PDF.js vector re-rasterization until wheel scrolling pauses
      if (rasterZoomTimerRef.current !== null) {
        window.clearTimeout(rasterZoomTimerRef.current);
      }
      rasterZoomTimerRef.current = window.setTimeout(() => {
        rasterZoomTimerRef.current = null;
        const finalZoom = liveZoomRef.current;
        setRasterZoom(finalZoom);
        onUpdateSettings?.({ pdfZoom: finalZoom });
      }, 150);
    };

    stageEl.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => stageEl.removeEventListener('wheel', onNativeWheel);
  }, [onUpdateSettings, settings.pdfZoom, applyPanTransform]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey || e.metaKey) {
        return;
      }

      const el = stageRef.current;
      // When zoomed in or panned with residual offset, allow smooth vertical/horizontal panning with the wheel
      // before triggering a page turn at the boundaries
      if (Math.abs(panOffsetRef.current.y) > 1 || Math.abs(panOffsetRef.current.x) > 1) {
        const nextPanX = panOffsetRef.current.x - e.deltaX;
        const nextPanY = panOffsetRef.current.y - e.deltaY;
        // Clamp pan within reasonable bounds of the stage
        const maxPan = el ? Math.max(el.clientHeight, el.clientWidth) * 0.75 : 600;
        if (Math.abs(nextPanY) <= maxPan && Math.abs(nextPanX) <= maxPan) {
          applyPanTransform(nextPanX, nextPanY);
          return;
        }
      }

      if (el) {
        const hasVerticalScroll = el.scrollHeight > el.clientHeight + 8;
        if (hasVerticalScroll) {
          const atTop = el.scrollTop <= 2;
          const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
          if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBottom)) {
            return;
          }
        }
      }

      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(delta) < 12) return;

      const now = performance.now();
      if (now - lastWheelTurnRef.current < 190) return;
      lastWheelTurnRef.current = now;

      if (delta > 0) {
        stepPage(1);
        if (el) el.scrollTop = 0;
      } else if (delta < 0) {
        stepPage(-1);
        if (el) el.scrollTop = 0;
      }
    },
    [stepPage, onUpdateSettings, settings.pdfZoom]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.closest('[data-ai-chat-panel]')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && onUpdateSettings) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          onUpdateSettings({
            pdfZoom: Math.min(3.0, Number((settings.pdfZoom + 0.15).toFixed(2))),
          });
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          onUpdateSettings({
            pdfZoom: Math.max(0.6, Number((settings.pdfZoom - 0.15).toFixed(2))),
          });
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          onUpdateSettings({ pdfZoom: 1.0, pdfFitMode: 'height' });
          return;
        }
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        stepPage(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        stepPage(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stepPage, onUpdateSettings, settings.pdfZoom]);

  const [leftPageNum, rightPageNum] = getVisiblePair(currentPage, totalPages);
  const effectiveCurrentPage = rightPageNum || leftPageNum;
  const progressPct = Math.min(
    100,
    Math.round((effectiveCurrentPage / Math.max(1, totalPages)) * 100)
  );

  // Extract lightweight text & chapter context for the currently visible page(s) only
  useEffect(() => {
    if (!pdfDoc || !onContextChange) return;
    let cancelled = false;

    const extractPageText = async (pageNum: number): Promise<string> => {
      try {
        const page = await pdfDoc.getPage(pageNum);
        const textContent = await page.getTextContent();
        const parts: string[] = [];
        let lastY: number | null = null;
        for (const item of textContent.items as any[]) {
          if (typeof item.str !== 'string') continue;
          const y = Array.isArray(item.transform) ? item.transform[5] : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 8) {
            parts.push('\n');
          }
          parts.push(item.str);
          if (item.hasEOL) {
            parts.push('\n');
          } else {
            parts.push(' ');
          }
          if (y !== null) lastY = y;
        }
        return parts
          .join('')
          .replace(/[ \t]+/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      } catch {
        return '';
      }
    };

    const resolveActiveChapter = (): string => {
      let best = '';
      for (const ch of chapters) {
        if (typeof ch.target === 'number' && ch.target <= leftPageNum) {
          best = ch.label;
        }
        if (ch.subitems) {
          for (const sub of ch.subitems) {
            if (typeof sub.target === 'number' && sub.target <= leftPageNum) {
              best = `${ch.label} › ${sub.label}`;
            }
          }
        }
      }
      return best;
    };

    const tocSummary = chapters
      .slice(0, 28)
      .map((c) => `${c.label} (p.${c.target})`)
      .join(' | ');

    Promise.all([
      extractPageText(leftPageNum),
      rightPageNum ? extractPageText(rightPageNum) : Promise.resolve(''),
    ]).then(([leftText, rightText]) => {
      if (cancelled) return;
      const combinedText = rightPageNum
        ? `[Page ${leftPageNum}]\n${leftText}\n\n[Page ${rightPageNum}]\n${rightText}`.trim()
        : leftText;
      const pageLabel = rightPageNum
        ? `Page ${leftPageNum}–${rightPageNum} of ${totalPages}`
        : `Page ${leftPageNum} of ${totalPages}`;
      onContextChange({
        pageLabel,
        currentChapter: resolveActiveChapter(),
        tocSummary,
        visibleText: combinedText,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, leftPageNum, rightPageNum, totalPages, chapters, onContextChange]);

  const getCanvasFilterClass = () => {
    if (settings.pdfDarkModeFilter === 'invert') {
      return 'invert hue-rotate-180 contrast-95';
    }
    if (settings.pdfDarkModeFilter === 'smart-contrast') {
      return 'brightness-95 contrast-105 sepia-[0.08]';
    }
    if (settings.theme === 'sepia') {
      return 'sepia-[0.18] brightness-[0.98]';
    }
    return '';
  };

  return (
    <div className="relative flex-1 min-w-0 min-h-0 w-full h-full flex flex-col overflow-hidden select-none">
      {/* Main PDF Stage Wrapper (keeps Prev/Next buttons anchored inside the reading pane) */}
      <div className="relative flex-1 min-w-0 min-h-0 w-full flex overflow-hidden">
        {/* Left / Previous Click Button */}
        <button
          onClick={() => stepPage(-1)}
          disabled={leftPageNum <= 1}
          aria-label="Previous Page"
          className="absolute left-4 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-white/80 hover:bg-white text-[#1D1D1F] border border-black/[0.08] opacity-60 hover:opacity-100 disabled:hidden transition-all shadow-md backdrop-blur-xl"
        >
          <ChevronLeft strokeWidth={1.5} className="w-5 h-5" />
        </button>

        {/* Scrollable PDF Canvas Stage (m-auto safely centers when normal and scrolls cleanly when zoomed) */}
        <div
          id="folio-reader-stage"
          ref={stageRef}
          onWheel={handleWheel}
          className="relative flex-1 min-w-0 min-h-0 w-full h-full overflow-auto flex"
        >
          {loading && (
            <div className="m-auto flex flex-col items-center gap-3 text-[#86868B]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D1D1F]" />
              <span className="text-xs font-medium">Opening document...</span>
            </div>
          )}

          {/* Main 1-Page or 2-Page Spread Stage */}
          <div
            ref={spreadWrapperRef}
            className={`m-auto flex items-center justify-center gap-3 md:gap-4 px-4 py-1.5 ${getCanvasFilterClass()}`}
          >
            <div className="relative group rounded-[3px] shadow-[0_12px_36px_rgba(0,0,0,0.12),0_2px_8px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06] bg-white shrink-0">
              <canvas ref={leftCanvasRef} className="block rounded-[3px] pdf-crisp-canvas" />
              <div ref={leftTextLayerRef} className="textLayer select-text" />
            </div>

            {rightPageNum !== null && (
              <div className="relative group rounded-[3px] shadow-[0_12px_36px_rgba(0,0,0,0.12),0_2px_8px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06] bg-white shrink-0">
                <canvas ref={rightCanvasRef} className="block rounded-[3px] pdf-crisp-canvas" />
                <div ref={rightTextLayerRef} className="textLayer select-text" />
              </div>
            )}
          </div>
        </div>

        {/* Right / Next Click Button */}
        <button
          onClick={() => stepPage(1)}
          disabled={(rightPageNum || leftPageNum) >= totalPages}
          aria-label="Next Page"
          className="absolute right-4 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-white/80 hover:bg-white text-[#1D1D1F] border border-black/[0.08] opacity-60 hover:opacity-100 disabled:hidden transition-all shadow-md backdrop-blur-xl"
        >
          <ChevronRight strokeWidth={1.5} className="w-5 h-5" />
        </button>
      </div>

      {/* Bottom Scrubber Slider Bar (Page X of Y • Z%) */}
      <div className="w-full px-8 sm:px-14 pt-1.5 pb-2.5 flex flex-col items-center gap-1 shrink-0 bg-transparent">
        <input
          type="range"
          min={1}
          max={Math.max(1, totalPages)}
          value={leftPageNum}
          onChange={(e) => {
            const target = parseInt(e.target.value, 10);
            if (!Number.isNaN(target)) {
              onPageChange(target, totalPages);
            }
          }}
          className="w-full max-w-5xl h-1 cursor-pointer"
        />
        <div className="text-[11px] font-medium tracking-tight opacity-75 font-mono">
          {rightPageNum
            ? `Page ${leftPageNum}–${rightPageNum} of ${totalPages}  •  ${progressPct}%`
            : `Page ${leftPageNum} of ${totalPages}  •  ${progressPct}%`}
        </div>
      </div>

      {/* PDF Chapters / Contents Slide-over Drawer */}
      {isTocOpen && (
        <div className="fixed inset-y-0 left-0 z-40 w-80 bg-white/95 backdrop-blur-2xl text-[#1D1D1F] border-r border-black/[0.08] shadow-[0_0_48px_rgba(0,0,0,0.1)] flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.06]">
            <span className="font-serif text-base font-medium">Chapters &amp; Sections</span>
            <button
              onClick={onCloseToc}
              className="p-1.5 rounded-full hover:bg-black/[0.05] text-[#86868B]"
            >
              <X strokeWidth={1.5} className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-0.5">
            {chapters.map((ch) => (
              <React.Fragment key={ch.id}>
                <button
                  onClick={() => {
                    if (typeof ch.target === 'number') {
                      onPageChange(ch.target, totalPages);
                    }
                    onCloseToc();
                  }}
                  className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition ${
                    currentPage === ch.target
                      ? 'bg-[#1D1D1F] text-white'
                      : 'text-[#1D1D1F] hover:bg-black/[0.04]'
                  }`}
                >
                  <span className="truncate pr-2">{ch.label}</span>
                  <span className="text-[10px] font-mono opacity-60 shrink-0">
                    p. {ch.target}
                  </span>
                </button>
                {ch.subitems?.map((sub) => (
                  <button
                    key={sub.id}
                    onClick={() => {
                      if (typeof sub.target === 'number') {
                        onPageChange(sub.target, totalPages);
                      }
                      onCloseToc();
                    }}
                    className="w-full text-left pl-7 pr-3.5 py-1.5 rounded-xl text-xs text-[#86868B] hover:text-[#1D1D1F] hover:bg-black/[0.04] flex items-center justify-between transition"
                  >
                    <span className="truncate pr-2">{sub.label}</span>
                    <span className="text-[10px] font-mono opacity-60 shrink-0">
                      p. {sub.target}
                    </span>
                  </button>
                ))}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
