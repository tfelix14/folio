import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Copy,
  Download,
  Pin,
  X,
  Check,
  BookmarkPlus,
  Trash2,
  Maximize2,
  Minimize2,
  Move,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SnipItem } from '../types/reader';

interface ScreenshotOverlayProps {
  isSnipping: boolean;
  onCancelSnip: () => void;
  bookId: string;
  bookTitle: string;
  currentPageLabel: string;
  captureSourceContainer: () => Promise<HTMLCanvasElement | null>;
  snips: SnipItem[];
  onSaveSnip: (snip: SnipItem) => void;
  onDeleteSnip: (id: string) => void;
  onTogglePin: (id: string) => void;
  onUpdatePinPosition: (id: string, pos: { x: number; y: number; width: number }) => void;
  isSnipsDrawerOpen: boolean;
  onCloseSnipsDrawer: () => void;
  toastMessage: (msg: string) => void;
}

export const ScreenshotOverlay: React.FC<ScreenshotOverlayProps> = ({
  isSnipping,
  onCancelSnip,
  bookId,
  bookTitle,
  currentPageLabel,
  captureSourceContainer,
  snips,
  onSaveSnip,
  onDeleteSnip,
  onTogglePin,
  onUpdatePinPosition,
  isSnipsDrawerOpen,
  onCloseSnipsDrawer,
  toastMessage,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragEnd, setDragEnd] = useState<{ x: number; y: number } | null>(null);
  const [isCapturingCleanFrame, setIsCapturingCleanFrame] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [capturedDimensions, setCapturedDimensions] = useState<{ w: number; h: number }>({
    w: 420,
    h: 260,
  });
  const [snipNote, setSnipNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [minimizedPins, setMinimizedPins] = useState<Record<string, boolean>>({});

  const [draggingPin, setDraggingPin] = useState<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origWidth: number;
  } | null>(null);

  const resetSnipState = () => {
    setDragStart(null);
    setDragEnd(null);
    setIsCapturingCleanFrame(false);
    setCapturedDataUrl(null);
    setSnipNote('');
  };

  // Allow Escape key to cancel snipping immediately
  useEffect(() => {
    if (!isSnipping) {
      resetSnipState();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        resetSnipState();
        onCancelSnip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSnipping, onCancelSnip]);

  const getSelectionRect = () => {
    if (!dragStart || !dragEnd) return null;
    const x = Math.min(dragStart.x, dragEnd.x);
    const y = Math.min(dragStart.y, dragEnd.y);
    const width = Math.abs(dragEnd.x - dragStart.x);
    const height = Math.abs(dragEnd.y - dragStart.y);
    return { x, y, width, height };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (capturedDataUrl || isCapturingCleanFrame) return;
    setDragStart({ x: e.clientX, y: e.clientY });
    setDragEnd({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragStart || capturedDataUrl || isCapturingCleanFrame) return;
    setDragEnd({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = async () => {
    const rect = getSelectionRect();
    if (!rect || rect.width < 12 || rect.height < 12) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }

    const naturalW = Math.round(rect.width);
    const naturalH = Math.round(rect.height);
    setCapturedDimensions({ w: naturalW, h: naturalH });

    // Method 1: Native Electron pixel-perfect screen capture (captures exact region on screen)
    if (window.electronWindow?.captureRect) {
      try {
        setIsCapturingCleanFrame(true);
        // Wait 2 animation frames so the selection overlay is completely hidden before capturing
        await new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r()))
        );
        const dataUrl = await window.electronWindow.captureRect(rect);
        setIsCapturingCleanFrame(false);
        if (dataUrl) {
          setCapturedDataUrl(dataUrl);
          return;
        }
      } catch {
        setIsCapturingCleanFrame(false);
      }
    }

    // Method 2: Stage-mapped high-DPI canvas fallback
    const fullCanvas = await captureSourceContainer();
    if (!fullCanvas) {
      toastMessage('Unable to capture region.');
      resetSnipState();
      onCancelSnip();
      return;
    }

    const containerEl = document.getElementById('folio-reader-stage');
    const stageBounds = containerEl?.getBoundingClientRect() || {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    };

    const scaleX = fullCanvas.width / stageBounds.width;
    const scaleY = fullCanvas.height / stageBounds.height;

    const cropX = Math.max(0, (rect.x - stageBounds.left) * scaleX);
    const cropY = Math.max(0, (rect.y - stageBounds.top) * scaleY);
    const cropW = Math.min(fullCanvas.width - cropX, rect.width * scaleX);
    const cropH = Math.min(fullCanvas.height - cropY, rect.height * scaleY);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = Math.max(1, Math.round(cropW));
    outCanvas.height = Math.max(1, Math.round(cropH));
    const ctx = outCanvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(
        fullCanvas,
        cropX,
        cropY,
        cropW,
        cropH,
        0,
        0,
        outCanvas.width,
        outCanvas.height
      );
      setCapturedDataUrl(outCanvas.toDataURL('image/png'));
    }
  };

  const copyDataUrlToClipboard = async (dataUrl: string, idForFeedback = 'current') => {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedId(idForFeedback);
      toastMessage('Copied to clipboard');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      downloadDataUrl(dataUrl, `${bookTitle}-${currentPageLabel}.png`);
    }
  };

  const downloadDataUrl = (dataUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename.replace(/[^a-z0-9._-]/gi, '_');
    a.click();
    toastMessage('Saved PNG');
  };

  const finalizeSnip = (pinImmediately: boolean) => {
    if (!capturedDataUrl) return;
    // Use the true captured width (clamped sensibly to fit screen) so snips aren't squished or cut off
    const idealPinWidth = Math.min(
      Math.max(240, capturedDimensions.w + 20),
      Math.floor(window.innerWidth * 0.65)
    );

    const newSnip: SnipItem = {
      id: `snip-${Date.now()}`,
      bookId,
      bookTitle,
      pageLabel: currentPageLabel,
      imageDataUrl: capturedDataUrl,
      note: snipNote.trim() || (pinImmediately ? 'Pinned Reference' : 'Saved Snip'),
      createdAt: Date.now(),
      naturalWidth: capturedDimensions.w,
      naturalHeight: capturedDimensions.h,
      isPinned: pinImmediately,
      pinPosition: {
        x: Math.max(20, window.innerWidth - idealPinWidth - 28),
        y: 68,
        width: idealPinWidth,
      },
    };
    onSaveSnip(newSnip);
    toastMessage(pinImmediately ? 'Pinned to screen' : 'Saved to Snips');
    resetSnipState();
    onCancelSnip();
  };

  const handlePinMouseDown = (
    e: React.MouseEvent,
    snip: SnipItem,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const defaultW = snip.naturalWidth ? Math.min(snip.naturalWidth + 20, 680) : 380;
    const pos = snip.pinPosition || {
      x: window.innerWidth - defaultW - 28,
      y: 68,
      width: defaultW,
    };
    setDraggingPin({
      id: snip.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      origWidth: pos.width,
    });
  };

  useEffect(() => {
    if (!draggingPin) return;
    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - draggingPin.startX;
      const dy = e.clientY - draggingPin.startY;
      if (draggingPin.mode === 'move') {
        onUpdatePinPosition(draggingPin.id, {
          x: Math.max(8, Math.min(window.innerWidth - 140, draggingPin.origX + dx)),
          y: Math.max(44, Math.min(window.innerHeight - 80, draggingPin.origY + dy)),
          width: draggingPin.origWidth,
        });
      } else {
        const nextWidth = Math.max(
          180,
          Math.min(window.innerWidth - 40, draggingPin.origWidth + dx)
        );
        onUpdatePinPosition(draggingPin.id, {
          x: draggingPin.origX,
          y: draggingPin.origY,
          width: nextWidth,
        });
      }
    };
    const onUp = () => setDraggingPin(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingPin, onUpdatePinPosition]);

  const rect = getSelectionRect();
  const pinnedSnips = snips.filter((s) => s.isPinned);

  return (
    <>
      {/* 1. True-Size Resizable Floating Reference Cards */}
      {pinnedSnips.map((pin) => {
        const trueWidth = pin.naturalWidth ? pin.naturalWidth + 16 : 380;
        const pos = pin.pinPosition || {
          x: Math.max(20, window.innerWidth - trueWidth - 28),
          y: 68,
          width: Math.min(trueWidth, Math.floor(window.innerWidth * 0.65)),
        };
        const isMin = !!minimizedPins[pin.id];

        return (
          <div
            key={pin.id}
            style={{
              left: `${pos.x}px`,
              top: `${pos.y}px`,
              width: isMin ? '240px' : `${pos.width}px`,
            }}
            className="fixed z-40 rounded-2xl bg-white/95 text-[#1D1D1F] shadow-[0_20px_50px_rgba(0,0,0,0.18)] border border-black/[0.1] backdrop-blur-2xl overflow-hidden flex flex-col"
          >
            {/* Header bar (draggable) */}
            <div
              onMouseDown={(e) => handlePinMouseDown(e, pin, 'move')}
              className="flex items-center justify-between px-3 py-2 bg-[#F5F5F7] border-b border-black/[0.06] cursor-move select-none shrink-0"
            >
              <div className="flex items-center gap-1.5 truncate text-xs font-medium text-[#1D1D1F]">
                <Move strokeWidth={1.5} className="w-3 h-3 text-[#86868B] shrink-0" />
                <span className="truncate">{pin.note || 'Reference'}</span>
                <span className="text-[10px] font-mono text-[#86868B] shrink-0">
                  {pin.pageLabel}
                </span>
              </div>

              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="flex items-center gap-0.5 shrink-0"
              >
                {!isMin && (
                  <>
                    <button
                      onClick={() =>
                        onUpdatePinPosition(pin.id, {
                          ...pos,
                          width: Math.max(180, pos.width - 70),
                        })
                      }
                      title="Smaller"
                      className="p-1 rounded hover:bg-black/[0.06] text-[#86868B] hover:text-[#1D1D1F]"
                    >
                      <ZoomOut strokeWidth={1.5} className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() =>
                        onUpdatePinPosition(pin.id, {
                          ...pos,
                          width: Math.min(window.innerWidth - 40, trueWidth),
                        })
                      }
                      title="Reset to 1:1 True Capture Size"
                      className="px-1.5 py-0.5 rounded hover:bg-black/[0.06] text-[#86868B] hover:text-[#1D1D1F] text-[10px] font-mono"
                    >
                      1:1
                    </button>
                    <button
                      onClick={() =>
                        onUpdatePinPosition(pin.id, {
                          ...pos,
                          width: Math.min(window.innerWidth - 40, pos.width + 70),
                        })
                      }
                      title="Larger"
                      className="p-1 rounded hover:bg-black/[0.06] text-[#86868B] hover:text-[#1D1D1F]"
                    >
                      <ZoomIn strokeWidth={1.5} className="w-3 h-3" />
                    </button>
                  </>
                )}

                <button
                  onClick={() =>
                    setMinimizedPins((prev) => ({ ...prev, [pin.id]: !prev[pin.id] }))
                  }
                  title={isMin ? 'Expand' : 'Minimize'}
                  className="p-1 rounded hover:bg-black/[0.06] text-[#86868B] hover:text-[#1D1D1F]"
                >
                  {isMin ? (
                    <Maximize2 strokeWidth={1.5} className="w-3 h-3" />
                  ) : (
                    <Minimize2 strokeWidth={1.5} className="w-3 h-3" />
                  )}
                </button>
                <button
                  onClick={() => onTogglePin(pin.id)}
                  title="Unpin"
                  className="p-1 rounded hover:bg-black/[0.06] text-[#86868B] hover:text-[#1D1D1F]"
                >
                  <X strokeWidth={1.5} className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!isMin && (
              <div className="relative p-2 bg-white overflow-auto max-h-[78vh]">
                <img
                  src={pin.imageDataUrl}
                  alt={pin.note}
                  className="w-full h-auto block rounded select-none"
                  draggable={false}
                />

                {/* Bottom-Right Drag-to-Resize Handle */}
                <div
                  onMouseDown={(e) => handlePinMouseDown(e, pin, 'resize')}
                  title="Drag corner to resize"
                  className="absolute bottom-1 right-1 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 opacity-50 hover:opacity-100"
                >
                  <div className="w-2.5 h-2.5 border-r-2 border-b-2 border-[#86868B]" />
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* 2. Interactive Drag-to-Snip Overlay */}
      {isSnipping && (
        <div
          ref={overlayRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className={`fixed inset-0 z-50 cursor-crosshair select-none ${
            isCapturingCleanFrame
              ? 'bg-transparent opacity-0 pointer-events-none'
              : !rect
              ? 'bg-black/15'
              : 'bg-transparent'
          }`}
        >
          {/* Top instruction banner — stops mouse events from starting a drag */}
          {!isCapturingCleanFrame && !capturedDataUrl && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2 rounded-full bg-white/95 backdrop-blur-2xl text-[#1D1D1F] text-xs font-medium shadow-[0_8px_30px_rgba(0,0,0,0.16)] border border-black/[0.08] cursor-default"
            >
              <span>Drag across any region to capture or pin (Press Esc to cancel)</span>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onMouseUp={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  resetSnipState();
                  onCancelSnip();
                }}
                className="px-3 py-1 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-white text-[11px] font-medium cursor-pointer transition"
              >
                Cancel
              </button>
            </div>
          )}

          {rect && !capturedDataUrl && !isCapturingCleanFrame && (
            <div
              style={{
                left: rect.x,
                top: rect.y,
                width: rect.width,
                height: rect.height,
              }}
              className="fixed border-[1.5px] border-[#1D1D1F] bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] pointer-events-none"
            />
          )}

          {capturedDataUrl && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              className="fixed inset-0 flex items-center justify-center p-6 bg-black/30 backdrop-blur-sm cursor-default"
            >
              <div className="w-full max-w-2xl rounded-3xl bg-white/95 backdrop-blur-2xl text-[#1D1D1F] border border-black/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.2)] overflow-hidden flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between px-6 py-3.5 border-b border-black/[0.06] shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-sm font-medium">
                      Captured Region ({currentPageLabel})
                    </span>
                    <span className="text-[10px] font-mono text-[#86868B]">
                      {capturedDimensions.w} × {capturedDimensions.h}px
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetSnipState();
                      onCancelSnip();
                    }}
                    className="p-1.5 rounded-full hover:bg-black/[0.05] text-[#86868B]"
                  >
                    <X strokeWidth={1.5} className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto">
                  {/* True-Size Scrollable Preview Container (Never cuts off wide or tall snips) */}
                  <div className="bg-[#F5F5F7] rounded-2xl p-4 max-h-[52vh] overflow-auto flex items-center justify-center border border-black/[0.05]">
                    <img
                      src={capturedDataUrl}
                      alt="Captured Snip"
                      style={{
                        maxWidth: '100%',
                        height: 'auto',
                      }}
                      className="rounded shadow-sm object-contain"
                    />
                  </div>

                  <div>
                    <input
                      type="text"
                      value={snipNote}
                      onChange={(e) => setSnipNote(e.target.value)}
                      placeholder="Add a reference label or note (optional)..."
                      className="w-full px-3.5 py-2 rounded-xl bg-[#F5F5F7] border border-black/[0.06] text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:bg-white focus:border-black/20 transition"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => finalizeSnip(true)}
                      className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-white font-medium text-xs transition"
                    >
                      <Pin strokeWidth={1.5} className="w-3.5 h-3.5" />
                      <span>Pin to Screen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => finalizeSnip(false)}
                      className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] border border-black/[0.08] font-medium text-xs transition"
                    >
                      <BookmarkPlus strokeWidth={1.5} className="w-3.5 h-3.5" />
                      <span>Save to Snips</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => copyDataUrlToClipboard(capturedDataUrl)}
                      className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F5F5F7] text-[#1D1D1F] font-medium text-xs border border-black/[0.08] transition"
                    >
                      {copiedId === 'current' ? (
                        <Check strokeWidth={1.5} className="w-3.5 h-3.5" />
                      ) : (
                        <Copy strokeWidth={1.5} className="w-3.5 h-3.5" />
                      )}
                      <span>Copy</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(capturedDataUrl, `${bookTitle}-${currentPageLabel}-snip.png`)
                      }
                      className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F5F5F7] text-[#1D1D1F] font-medium text-xs border border-black/[0.08] transition"
                    >
                      <Download strokeWidth={1.5} className="w-3.5 h-3.5" />
                      <span>Save PNG</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Frosted White Glass Snip Drawer */}
      {isSnipsDrawerOpen && (
        <div className="fixed inset-y-0 right-0 z-40 w-96 max-w-full bg-white/95 backdrop-blur-2xl text-[#1D1D1F] border-l border-black/[0.08] shadow-[0_0_48px_rgba(0,0,0,0.1)] flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.06]">
            <div>
              <h3 className="font-serif text-base font-medium text-[#1D1D1F]">
                Snips &amp; References
              </h3>
              <p className="text-[11px] text-[#86868B]">
                Pin formulas or tables to float while reading
              </p>
            </div>
            <button
              onClick={onCloseSnipsDrawer}
              className="p-1.5 rounded-full hover:bg-black/[0.05] text-[#86868B]"
            >
              <X strokeWidth={1.5} className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {snips.length === 0 ? (
              <div className="text-center py-16 px-4 text-[#86868B] text-xs space-y-2">
                <Camera strokeWidth={1.25} className="w-7 h-7 mx-auto text-[#86868B]/60" />
                <p className="font-medium text-[#1D1D1F]">No saved snips</p>
                <p className="leading-relaxed">
                  Use <strong>Capture</strong> for a full-page shot, or <strong>Snip</strong> to
                  clip and pin any equation, financial statement, or score.
                </p>
              </div>
            ) : (
              snips.map((snip) => (
                <div
                  key={snip.id}
                  className="rounded-2xl bg-[#F5F5F7] border border-black/[0.06] overflow-hidden space-y-2.5 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#1D1D1F] truncate">
                      {snip.note}
                    </span>
                    <span className="text-[10px] font-mono text-[#86868B] shrink-0">
                      {snip.pageLabel}
                    </span>
                  </div>

                  <div className="bg-white rounded-xl p-2 flex items-center justify-center max-h-48 overflow-auto border border-black/[0.04]">
                    <img
                      src={snip.imageDataUrl}
                      alt={snip.note}
                      className="max-h-44 w-auto object-contain"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-0.5 gap-1.5">
                    <button
                      onClick={() => onTogglePin(snip.id)}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-full text-xs font-medium transition ${
                        snip.isPinned
                          ? 'bg-[#1D1D1F] text-white'
                          : 'bg-white hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.08]'
                      }`}
                    >
                      <Pin strokeWidth={1.5} className="w-3 h-3" />
                      <span>{snip.isPinned ? 'Pinned' : 'Pin'}</span>
                    </button>

                    <button
                      onClick={() => copyDataUrlToClipboard(snip.imageDataUrl, snip.id)}
                      title="Copy PNG"
                      className="p-1.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[#1D1D1F]"
                    >
                      {copiedId === snip.id ? (
                        <Check strokeWidth={1.5} className="w-3.5 h-3.5" />
                      ) : (
                        <Copy strokeWidth={1.5} className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      onClick={() =>
                        downloadDataUrl(
                          snip.imageDataUrl,
                          `${snip.bookTitle}-${snip.pageLabel}.png`
                        )
                      }
                      title="Save PNG"
                      className="p-1.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[#1D1D1F]"
                    >
                      <Download strokeWidth={1.5} className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => onDeleteSnip(snip.id)}
                      title="Delete"
                      className="p-1.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[#86868B] hover:text-[#1D1D1F]"
                    >
                      <Trash2 strokeWidth={1.5} className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
};
