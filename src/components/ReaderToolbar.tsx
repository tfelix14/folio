import React, { useState } from 'react';
import {
  ChevronLeft,
  BookOpen,
  Columns,
  Scissors,
  Camera,
  ZoomIn,
  ZoomOut,
  Maximize,
  Minimize,
  List,
  Bookmark,
  Pin,
  SlidersHorizontal,
  Check,
  Sparkles,
} from 'lucide-react';
import { BookItem, ReaderSettings, ReaderTheme } from '../types/reader';
import { WindowControls } from './WindowControls';

interface ReaderToolbarProps {
  book: BookItem;
  settings: ReaderSettings;
  onUpdateSettings: (partial: Partial<ReaderSettings>) => void;
  onBackToLibrary: () => void;
  onStartRegionSnip: () => void;
  onTakeFullPageScreenshot: () => void;
  onToggleSnipsDrawer: () => void;
  snipsCount: number;
  pinnedCount: number;
  onToggleToc: () => void;
  onToggleBookmark: () => void;
  onToggleFinished: () => void;
  isCurrentPageBookmarked: boolean;
  onJumpToPage: (page: number) => void;
  isAiChatOpen?: boolean;
  onToggleAiChat?: () => void;
}

export const ReaderToolbar: React.FC<ReaderToolbarProps> = ({
  book,
  settings,
  onUpdateSettings,
  onBackToLibrary,
  onStartRegionSnip,
  onTakeFullPageScreenshot,
  onToggleSnipsDrawer,
  snipsCount,
  pinnedCount,
  onToggleToc,
  onToggleBookmark,
  onToggleFinished,
  isCurrentPageBookmarked,
  onJumpToPage,
  isAiChatOpen,
  onToggleAiChat,
}) => {
  const [showTypographyMenu, setShowTypographyMenu] = useState(false);
  const [showBookmarksMenu, setShowBookmarksMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const isDarkSurface = settings.theme === 'dark' || settings.theme === 'oled';

  const themes: { id: ReaderTheme; label: string; dot: string }[] = [
    { id: 'light', label: 'Paper', dot: 'bg-white border-black/15' },
    { id: 'sepia', label: 'Warm', dot: 'bg-[#F6F1E6] border-[#D8CBB8]' },
    { id: 'dark', label: 'Graphite', dot: 'bg-[#1C1C1E] border-white/20' },
    { id: 'oled', label: 'Pure Black', dot: 'bg-black border-white/20' },
  ];

  const headerClass = isDarkSurface
    ? 'bg-[#1C1C1E]/85 text-[#F5F5F7] border-white/[0.08]'
    : 'bg-white/80 text-[#1D1D1F] border-black/[0.06]';

  const pillTrackClass = isDarkSurface
    ? 'bg-white/[0.08] border-white/[0.06]'
    : 'bg-[#E8E8ED]/90 border-black/[0.04]';

  const activeSegmentClass = isDarkSurface
    ? 'bg-[#3A3A3C] text-white shadow-sm'
    : 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]';

  const inactiveSegmentClass = isDarkSurface
    ? 'text-[#98989D] hover:text-white'
    : 'text-[#86868B] hover:text-[#1D1D1F]';

  const buttonClass = isDarkSurface
    ? 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F5F5F7] border-white/[0.06]'
    : 'bg-white/90 hover:bg-white text-[#1D1D1F] border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)]';

  return (
    <header
      className={`relative z-30 flex flex-wrap items-center justify-between gap-3 px-6 py-2.5 border-b backdrop-blur-2xl transition-colors app-drag-region ${headerClass}`}
    >
      {/* Left: Back & Book Info */}
      <div className="flex items-center gap-2.5 min-w-0 app-no-drag">
        <button
          onClick={onBackToLibrary}
          className={`flex items-center gap-1 pr-3 pl-2 py-1.5 rounded-full border text-xs font-medium transition shrink-0 ${buttonClass}`}
        >
          <ChevronLeft strokeWidth={1.5} className="w-4 h-4" />
          <span>Library</span>
        </button>

        <button
          onClick={onToggleToc}
          title="Select a Chapter or Section"
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition shrink-0 ${buttonClass}`}
        >
          <List strokeWidth={1.5} className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Chapters</span>
        </button>

        <div className="min-w-0 pl-1.5">
          <h1 className="font-serif text-sm font-medium truncate max-w-[160px] md:max-w-[240px]">
            {book.title}
          </h1>
          <p className="text-[10px] opacity-60 truncate max-w-[160px] md:max-w-[240px]">
            {book.author}
          </p>
        </div>
      </div>

      {/* Center: Segmented Apple Controls for PDF Spread / Sheet Music OR EPUB */}
      {book.format === 'pdf' ? (
        <div className="flex flex-wrap items-center gap-2 app-no-drag">
          <div className={`inline-flex items-center p-0.5 rounded-full border ${pillTrackClass}`}>
            <button
              onClick={() => onUpdateSettings({ pdfPagesPerView: 1 })}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
                settings.pdfPagesPerView === 1 ? activeSegmentClass : inactiveSegmentClass
              }`}
            >
              <BookOpen strokeWidth={1.5} className="w-3.5 h-3.5" />
              <span>Single</span>
            </button>
            <button
              onClick={() => onUpdateSettings({ pdfPagesPerView: 2 })}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
                settings.pdfPagesPerView === 2 ? activeSegmentClass : inactiveSegmentClass
              }`}
            >
              <Columns strokeWidth={1.5} className="w-3.5 h-3.5" />
              <span>Two-Page</span>
            </button>
          </div>

          {settings.pdfPagesPerView === 2 && (
            <div className={`inline-flex items-center p-0.5 rounded-full border ${pillTrackClass}`}>
              <button
                onClick={() =>
                  onUpdateSettings({
                    pdfCoverOffset: !settings.pdfCoverOffset,
                    pdfHalfTurn: false,
                  })
                }
                title="Switch between immediate pairing (1-2, 3-4) or standalone cover page (1, 2-3, 4-5)"
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                  settings.pdfCoverOffset ? activeSegmentClass : inactiveSegmentClass
                }`}
              >
                {settings.pdfCoverOffset ? 'Cover Solo (1, 2–3)' : 'Paired (1–2, 3–4)'}
              </button>

              <button
                onClick={() => onUpdateSettings({ pdfHalfTurn: !settings.pdfHalfTurn })}
                title="Rolling Half-Turn shifts 1 page at a time (1-2 to 2-3) for continuous score reading"
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                  settings.pdfHalfTurn ? activeSegmentClass : inactiveSegmentClass
                }`}
              >
                {settings.pdfHalfTurn ? 'Half-Turn (+1)' : 'Full Turn (+2)'}
              </button>
            </div>
          )}

          <div
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-xs font-mono ${buttonClass}`}
          >
            <span className="opacity-60 text-[10px]">Page</span>
            <input
              type="number"
              min={1}
              max={book.totalPages || 1}
              value={book.currentPage || 1}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                if (!Number.isNaN(val)) onJumpToPage(val);
              }}
              className="w-10 text-center bg-transparent focus:outline-none"
            />
            <span className="opacity-40">/</span>
            <span className="opacity-70">{book.totalPages || 1}</span>
          </div>

          <div
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border ${buttonClass}`}
          >
            <button
              onClick={() =>
                onUpdateSettings({
                  pdfZoom: Math.max(0.6, Number((settings.pdfZoom - 0.15).toFixed(2))),
                })
              }
              title="Zoom Out"
              className="p-1 rounded-full hover:bg-black/[0.05]"
            >
              <ZoomOut strokeWidth={1.5} className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onUpdateSettings({ pdfZoom: 1.0, pdfFitMode: 'height' })}
              title="Reset Zoom to Fit Height"
              className="px-1.5 text-[11px] font-mono"
            >
              {Math.round(settings.pdfZoom * 100)}%
            </button>
            <button
              onClick={() =>
                onUpdateSettings({
                  pdfZoom: Math.min(3.0, Number((settings.pdfZoom + 0.15).toFixed(2))),
                })
              }
              title="Zoom In"
              className="p-1 rounded-full hover:bg-black/[0.05]"
            >
              <ZoomIn strokeWidth={1.5} className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 app-no-drag">
          <div className={`inline-flex items-center p-0.5 rounded-full border ${pillTrackClass}`}>
            <button
              onClick={() => onUpdateSettings({ epubSpread: 'none' })}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                settings.epubSpread === 'none' ? activeSegmentClass : inactiveSegmentClass
              }`}
            >
              Single Column
            </button>
            <button
              onClick={() => onUpdateSettings({ epubSpread: 'auto' })}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                settings.epubSpread === 'auto' ? activeSegmentClass : inactiveSegmentClass
              }`}
            >
              Two Columns
            </button>
          </div>

          <div
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-xs font-mono ${buttonClass}`}
          >
            <span className="opacity-60 text-[10px]">Page</span>
            <span>{book.currentPage || 1}</span>
            <span className="opacity-40">/</span>
            <span className="opacity-70">{book.totalPages || 1}</span>
          </div>

          <div
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${buttonClass}`}
          >
            <button
              onClick={() =>
                onUpdateSettings({ fontSize: Math.max(80, settings.fontSize - 10) })
              }
              className="px-2 py-0.5 text-xs font-serif"
            >
              A−
            </button>
            <span className="text-[11px] font-mono opacity-60 w-9 text-center">
              {settings.fontSize}%
            </span>
            <button
              onClick={() =>
                onUpdateSettings({ fontSize: Math.min(200, settings.fontSize + 10) })
              }
              className="px-2 py-0.5 text-xs font-serif"
            >
              A+
            </button>
          </div>
        </div>
      )}

      {/* Right: Capture, Snip, Bookmarks, Finished, Appearance & Integrated Window Controls */}
      <div className="flex items-center gap-1.5 app-no-drag">
        {onToggleAiChat && (
          <button
            onClick={onToggleAiChat}
            title="Toggle AI Book Tutor Side Panel"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition ${
              isAiChatOpen
                ? isDarkSurface
                  ? 'bg-white text-[#1D1D1F] border-white'
                  : 'bg-[#1D1D1F] text-white border-[#1D1D1F]'
                : buttonClass
            }`}
          >
            <Sparkles strokeWidth={1.6} className="w-3.5 h-3.5" />
            <span>AI Tutor</span>
          </button>
        )}

        <button
          onClick={onTakeFullPageScreenshot}
          title="Capture Full Page or Two-Page Spread"
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition ${buttonClass}`}
        >
          <Camera strokeWidth={1.5} className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Capture</span>
        </button>

        <button
          onClick={onStartRegionSnip}
          title="Select a formula, financial table, or measure to snip or pin"
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
            isDarkSurface
              ? 'bg-white text-[#1D1D1F] hover:bg-white/90'
              : 'bg-[#1D1D1F] text-white hover:bg-[#333336]'
          }`}
        >
          <Scissors strokeWidth={1.5} className="w-3.5 h-3.5" />
          <span>Snip</span>
        </button>

        <button
          onClick={onToggleSnipsDrawer}
          title="View Saved Snips & Pinned References"
          className={`relative flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium transition ${buttonClass}`}
        >
          <Pin strokeWidth={1.5} className="w-3.5 h-3.5" />
          {snipsCount > 0 && (
            <span className="font-mono text-[10px] opacity-80">{snipsCount}</span>
          )}
          {pinnedCount > 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#1D1D1F] dark:bg-white" />
          )}
        </button>

        <button
          onClick={onToggleFinished}
          title={book.isFinished ? 'Finished (click to mark in progress)' : 'Mark book as finished'}
          className={`p-1.5 rounded-full border transition ${
            book.isFinished
              ? isDarkSurface
                ? 'bg-white text-[#1D1D1F] border-white'
                : 'bg-[#1D1D1F] text-white border-[#1D1D1F]'
              : buttonClass
          }`}
        >
          <Check strokeWidth={1.5} className="w-3.5 h-3.5" />
        </button>

        {/* Bookmarks */}
        <div className="relative">
          <div className={`inline-flex items-center rounded-full border overflow-hidden ${buttonClass}`}>
            <button
              onClick={onToggleBookmark}
              title="Bookmark Page"
              className="p-1.5 transition"
            >
              <Bookmark
                strokeWidth={1.5}
                className="w-3.5 h-3.5"
                fill={isCurrentPageBookmarked ? 'currentColor' : 'none'}
              />
            </button>
            {book.bookmarks.length > 0 && (
              <button
                onClick={() => setShowBookmarksMenu((v) => !v)}
                className="px-2 py-1 text-[10px] font-mono border-l border-black/[0.06]"
              >
                {book.bookmarks.length}
              </button>
            )}
          </div>

          {showBookmarksMenu && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white/95 backdrop-blur-2xl text-[#1D1D1F] border border-black/[0.08] shadow-[0_12px_36px_rgba(0,0,0,0.12)] p-2 z-50">
              <div className="text-[11px] font-medium text-[#86868B] px-2.5 py-1">
                Bookmarks
              </div>
              {book.bookmarks.map((bm) => (
                <button
                  key={bm.id}
                  onClick={() => {
                    if (typeof bm.location === 'number') {
                      onJumpToPage(bm.location);
                    }
                    setShowBookmarksMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-[#1D1D1F] hover:bg-black/[0.04] flex items-center justify-between transition"
                >
                  <span className="truncate">{bm.label}</span>
                  <span className="text-[10px] font-mono text-[#86868B] ml-2">
                    {typeof bm.location === 'number' ? `p. ${bm.location}` : 'Go'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Appearance & Typography Popover */}
        <div className="relative">
          <button
            onClick={() => setShowTypographyMenu((v) => !v)}
            title="Appearance & Layout"
            className={`p-1.5 rounded-full border transition ${buttonClass}`}
          >
            <SlidersHorizontal strokeWidth={1.5} className="w-3.5 h-3.5" />
          </button>

          {showTypographyMenu && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white/95 backdrop-blur-2xl text-[#1D1D1F] border border-black/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.14)] p-4 z-50 space-y-4">
              <div>
                <label className="block text-[11px] font-medium text-[#86868B] mb-2">
                  Surface Theme
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {themes.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => onUpdateSettings({ theme: t.id })}
                      className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border text-xs transition ${
                        settings.theme === t.id
                          ? 'border-[#1D1D1F] bg-black/[0.04] text-[#1D1D1F] font-medium'
                          : 'border-black/[0.06] text-[#86868B] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full border ${t.dot}`} />
                      <span className="text-[10px]">{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {book.format === 'pdf' ? (
                <div className="space-y-3 pt-3 border-t border-black/[0.06]">
                  <div>
                    <label className="block text-[11px] font-medium text-[#86868B] mb-1.5">
                      Scaling
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-0.5 rounded-xl bg-[#E8E8ED]">
                      <button
                        onClick={() => onUpdateSettings({ pdfFitMode: 'height', pdfZoom: 1.0 })}
                        className={`py-1.5 rounded-lg text-xs font-medium transition ${
                          settings.pdfFitMode === 'height'
                            ? 'bg-white text-[#1D1D1F] shadow-sm'
                            : 'text-[#86868B]'
                        }`}
                      >
                        Fit Height
                      </button>
                      <button
                        onClick={() => onUpdateSettings({ pdfFitMode: 'width', pdfZoom: 1.0 })}
                        className={`py-1.5 rounded-lg text-xs font-medium transition ${
                          settings.pdfFitMode === 'width'
                            ? 'bg-white text-[#1D1D1F] shadow-sm'
                            : 'text-[#86868B]'
                        }`}
                      >
                        Fit Width
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#86868B] mb-1.5">
                      Page Tone
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[#E8E8ED]">
                      {(
                        [
                          { id: 'none', label: 'Natural' },
                          { id: 'smart-contrast', label: 'Warm' },
                          { id: 'invert', label: 'Inverted' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => onUpdateSettings({ pdfDarkModeFilter: opt.id })}
                          className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
                            settings.pdfDarkModeFilter === opt.id
                              ? 'bg-white text-[#1D1D1F] shadow-sm'
                              : 'text-[#86868B]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-3 border-t border-black/[0.06]">
                  <div>
                    <label className="block text-[11px] font-medium text-[#86868B] mb-1.5">
                      Typeface
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[#E8E8ED]">
                      {(
                        [
                          { id: 'serif', label: 'Editorial' },
                          { id: 'sans', label: 'Sans' },
                          { id: 'mono', label: 'Mono' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => onUpdateSettings({ fontFamily: f.id })}
                          className={`py-1.5 rounded-lg text-xs font-medium transition ${
                            settings.fontFamily === f.id
                              ? 'bg-white text-[#1D1D1F] shadow-sm'
                              : 'text-[#86868B]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-[#1D1D1F]">
                      Tabular Financial Numerals
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.stemTableMode}
                      onChange={(e) =>
                        onUpdateSettings({ stemTableMode: e.target.checked })
                      }
                      className="rounded"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Fullscreen */}
        <button
          onClick={toggleFullscreen}
          title="Fullscreen"
          className={`p-1.5 rounded-full border transition ${buttonClass}`}
        >
          {isFullscreen ? (
            <Minimize strokeWidth={1.5} className="w-3.5 h-3.5" />
          ) : (
            <Maximize strokeWidth={1.5} className="w-3.5 h-3.5" />
          )}
        </button>

        <div className="h-4 w-[1px] bg-black/[0.08] mx-1" />

        <WindowControls isDark={isDarkSurface} />
      </div>
    </header>
  );
};
