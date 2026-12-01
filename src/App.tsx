import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import ePub from 'epubjs';
import {
  BookCategory,
  BookFormat,
  BookItem,
  PageReadingContext,
  ReaderSettings,
  SnipItem,
} from './types/reader';
import seedBooksData from './data/seedBooks.json';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  deleteBookFileData,
  loadBookFileData,
  loadBooks,
  loadCategories,
  loadSettings,
  loadSnips,
  saveBookFileData,
  saveBooks,
  saveCategories,
  saveSettings,
  saveSnips,
  recordDeletedBook,
  clearDeletedBooks,
} from './services/storage';
import {
  createSampleEpubBook,
  createSampleSheetMusicPdf,
  createSampleStemFinancePdf,
} from './services/sampleGenerator';
import { LibraryView } from './components/LibraryView';
import { ReaderToolbar } from './components/ReaderToolbar';
import { PdfSpreadViewer } from './components/PdfSpreadViewer';
import { EpubBookViewer } from './components/EpubBookViewer';
import { ScreenshotOverlay } from './components/ScreenshotOverlay';
import { BookAiChatPanel } from './components/BookAiChatPanel';

export function App() {
  const [books, setBooks] = useState<BookItem[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeBookBuffer, setActiveBookBuffer] = useState<ArrayBuffer | null>(null);
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);
  const [snips, setSnips] = useState<SnipItem[]>([]);

  const [isSnipping, setIsSnipping] = useState(false);
  const [isSnipsDrawerOpen, setIsSnipsDrawerOpen] = useState(false);
  const [isTocOpen, setIsTocOpen] = useState(false);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [pageContext, setPageContext] = useState<PageReadingContext>({
    pageLabel: 'Page 1',
    currentChapter: '',
    tocSummary: '',
    visibleText: '',
  });
  const [epubChapterLabel, setEpubChapterLabel] = useState('Section 1');
  const [toast, setToast] = useState<string | null>(null);

  const captureHandlerRef = useRef<(() => Promise<HTMLCanvasElement | null>) | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  useEffect(() => {
    (async () => {
      const [loadedBooks, loadedCategories, loadedSettings, loadedSnips] = await Promise.all([
        loadBooks(),
        loadCategories(),
        loadSettings(),
        loadSnips(),
      ]);

      setCategories(loadedCategories);
      setSettings(loadedSettings);
      setSnips(loadedSnips);

      if (loadedBooks.length > 0) {
        setBooks(loadedBooks);
      } else {
        const seeds = (seedBooksData as unknown) as BookItem[];
        setBooks(seeds);
        await saveBooks(seeds, true);
      }
    })();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const handleUpdateSettings = useCallback((partial: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const updated = { ...prev, ...partial };
      saveSettings(updated);
      return updated;
    });
  }, []);

  const activeBook = books.find((b) => b.id === activeBookId) || null;

  // Extract compact cover thumbnail & embedded Author / Title metadata from PDF, then free worker memory
  const extractPdfMetadataAndThumbnail = async (
    buffer: ArrayBuffer
  ): Promise<{ coverDataUrl?: string; numPages: number; author?: string; title?: string }> => {
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    try {
      loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
      const doc = await loadingTask.promise;
      let author: string | undefined;
      let title: string | undefined;

      try {
        const meta = await doc.getMetadata();
        const info = meta?.info as Record<string, any> | undefined;
        if (info?.Author && typeof info.Author === 'string' && info.Author.trim()) {
          author = info.Author.trim();
        }
        if (info?.Title && typeof info.Title === 'string' && info.Title.trim()) {
          title = info.Title.trim();
        }
      } catch {
        // Ignore metadata read errors
      }

      const page = await doc.getPage(1);
      const unscaled = page.getViewport({ scale: 1 });
      const thumbScale = Math.min(0.45, 260 / Math.max(1, unscaled.width));
      const viewport = page.getViewport({ scale: thumbScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d', { alpha: false });
      let coverDataUrl: string | undefined;
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport }).promise;
        coverDataUrl = canvas.toDataURL('image/jpeg', 0.72);
      }
      const numPages = doc.numPages;
      await doc.destroy();
      return { coverDataUrl, numPages, author, title };
    } catch {
      return { numPages: 1 };
    } finally {
      loadingTask?.destroy();
    }
  };

  // Extract Author, Title & Compressed Cover from EPUB
  const extractEpubMetadata = async (
    buffer: ArrayBuffer
  ): Promise<{ author?: string; title?: string; coverDataUrl?: string }> => {
    try {
      const book = ePub(buffer.slice(0));
      const meta = await book.loaded.metadata;
      let coverDataUrl: string | undefined;
      try {
        const coverUrl = await book.coverUrl();
        if (coverUrl) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject();
            img.src = coverUrl;
          });
          const maxW = 260;
          const scale = Math.min(1, maxW / Math.max(1, img.width));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            coverDataUrl = canvas.toDataURL('image/jpeg', 0.75);
          }
        }
      } catch {
        // Ignore cover extraction errors
      }
      book.destroy();
      return {
        author: meta?.creator?.trim() || undefined,
        title: meta?.title?.trim() || undefined,
        coverDataUrl,
      };
    } catch {
      return {};
    }
  };

  const handleImportFiles = async (files: FileList, activeCategory?: BookCategory) => {
    const newMetaItems: BookItem[] = [];
    const fileArray = Array.from(files);

    if (fileArray.length > 1) {
      showToast(`Importing ${fileArray.length} books...`);
    }

    for (const file of fileArray) {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.pdf') && !lower.endsWith('.epub')) {
        continue;
      }

      const format: BookFormat = lower.endsWith('.pdf') ? 'pdf' : 'epub';
      const buffer = await file.arrayBuffer();
      const rawFilename = file.name.replace(/\.(epub|pdf)$/i, '');

      let parsedTitle = rawFilename;
      let parsedAuthor = 'Unknown Author';
      if (rawFilename.includes(' - ')) {
        const parts = rawFilename.split(' - ');
        parsedAuthor = parts[0].trim();
        parsedTitle = parts.slice(1).join(' - ').trim();
      }

      let category: BookCategory = activeCategory || categories[0] || 'Books';
      if (!activeCategory) {
        if (/score|nocturne|sonata|sheet|symphony|op\.|chopin|bach|piano/i.test(rawFilename)) {
          category = categories.find((c) => /music|score/i.test(c)) || category;
        } else if (
          /finance|calculus|math|quant|physics|valuation|accounting|stem|algebra/i.test(
            rawFilename
          )
        ) {
          category = categories.find((c) => /stem|finance|math/i.test(c)) || category;
        } else {
          category = categories.find((c) => /book/i.test(c)) || category;
        }
      }

      let coverDataUrl: string | undefined;
      let totalPages = 1;

      if (format === 'pdf') {
        const meta = await extractPdfMetadataAndThumbnail(buffer);
        coverDataUrl = meta.coverDataUrl;
        totalPages = meta.numPages;
        if (meta.author) parsedAuthor = meta.author;
        if (meta.title && !rawFilename.includes(' - ')) parsedTitle = meta.title;
      } else {
        const meta = await extractEpubMetadata(buffer);
        coverDataUrl = meta.coverDataUrl;
        if (meta.author) parsedAuthor = meta.author;
        if (meta.title) parsedTitle = meta.title;
      }

      const bookId = `book-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      // Save binary ArrayBuffer in its own dedicated IndexedDB key so React state stays fast
      await saveBookFileData(bookId, buffer);

      newMetaItems.push({
        id: bookId,
        title: parsedTitle,
        author: parsedAuthor,
        format,
        category,
        coverDataUrl,
        fileSize: file.size,
        addedAt: Date.now(),
        lastOpenedAt: Date.now(),
        progress: 0,
        currentPage: 1,
        totalPages,
        isFinished: false,
        bookmarks: [],
      });
    }

    if (newMetaItems.length > 0) {
      const updated = [...newMetaItems, ...books];
      setBooks(updated);
      await saveBooks(updated, true);
      showToast(`Added ${newMetaItems.length} book${newMetaItems.length > 1 ? 's' : ''}`);
      if (newMetaItems.length === 1) {
        handleOpenBook(newMetaItems[0]);
      }
    }
  };

  const handleOpenBook = async (book: BookItem) => {
    let buffer = book.fileData || (await loadBookFileData(book.id, book.filePath));

    // If a built-in sample book had its binary cleared, regenerate it on the fly
    if (!buffer && book.id.startsWith('sample-')) {
      if (book.id === 'sample-sheet-music-chopin') {
        buffer = createSampleSheetMusicPdf().fileData || null;
      } else if (book.id === 'sample-stem-finance-pdf') {
        buffer = createSampleStemFinancePdf().fileData || null;
      } else if (book.id === 'sample-epub-algo-finance') {
        buffer = (await createSampleEpubBook()).fileData || null;
      }
      if (buffer) {
        await saveBookFileData(book.id, buffer);
      }
    }

    if (!buffer) {
      showToast('Could not load book file data. Please re-import the file.');
      return;
    }

    setActiveBookBuffer(buffer);
    setActiveBookId(book.id);

    if (/music|score/i.test(book.category) && book.format === 'pdf') {
      handleUpdateSettings({ pdfPagesPerView: 2, pdfFitMode: 'height' });
    }
  };

  const handleCloseBook = useCallback(() => {
    setActiveBookId(null);
    setActiveBookBuffer(null);
  }, []);

  const handleAddCategory = async (name: string) => {
    if (categories.includes(name)) return;
    const next = [...categories, name];
    setCategories(next);
    await saveCategories(next);
    showToast(`Added category "${name}"`);
  };

  const handleDeleteCategory = async (name: string) => {
    const remaining = categories.filter((c) => c !== name);
    const fallback = remaining[0] || 'Books';
    setCategories(remaining.length > 0 ? remaining : ['Books']);
    await saveCategories(remaining.length > 0 ? remaining : ['Books']);

    const updatedBooks = books.map((b) =>
      b.category === name ? { ...b, category: fallback } : b
    );
    setBooks(updatedBooks);
    await saveBooks(updatedBooks, true);
    showToast(`Removed category "${name}"`);
  };

  const handleUpdateBookDetails = async (
    bookId: string,
    updates: {
      title: string;
      author: string;
      category: string;
      coverDataUrl?: string;
      isFinished: boolean;
    },
    newCategoryToCreate?: string
  ) => {
    if (newCategoryToCreate && !categories.includes(newCategoryToCreate)) {
      const nextCats = [...categories, newCategoryToCreate];
      setCategories(nextCats);
      await saveCategories(nextCats);
    }

    const updated = books.map((b) =>
      b.id === bookId
        ? {
            ...b,
            title: updates.title,
            author: updates.author,
            category: updates.category,
            coverDataUrl: updates.coverDataUrl,
            isFinished: updates.isFinished,
            progress: updates.isFinished ? 100 : b.progress,
          }
        : b
    );
    setBooks(updated);
    await saveBooks(updated, true);
    showToast('Book details updated');
  };

  const handleToggleFinished = async (bookId: string) => {
    const target = books.find((b) => b.id === bookId);
    if (!target) return;
    const nextState = !target.isFinished;
    const updated = books.map((b) =>
      b.id === bookId
        ? {
            ...b,
            isFinished: nextState,
            progress: nextState ? 100 : b.progress,
          }
        : b
    );
    setBooks(updated);
    await saveBooks(updated, true);
    showToast(nextState ? 'Marked as Finished' : 'Moved back to reading');
  };

  const handlePdfPageChange = useCallback(
    (page: number, totalPages: number) => {
      setBooks((prev) => {
        const updated = prev.map((b) => {
          if (b.id !== activeBookId) return b;
          const progress = Math.min(100, Math.round((page / Math.max(1, totalPages)) * 100));
          return {
            ...b,
            currentPage: page,
            totalPages,
            progress,
            isFinished: progress >= 100 ? true : b.isFinished,
            lastOpenedAt: Date.now(),
          };
        });
        saveBooks(updated);
        return updated;
      });
    },
    [activeBookId]
  );

  const handleEpubLocationChange = useCallback(
    (
      cfi: string,
      progressPercent: number,
      chapterLabel: string,
      currentPage: number,
      totalPages: number
    ) => {
      setEpubChapterLabel(chapterLabel);
      setBooks((prev) => {
        const updated = prev.map((b) => {
          if (b.id !== activeBookId) return b;
          return {
            ...b,
            currentCfi: cfi,
            currentPage,
            totalPages,
            progress: progressPercent,
            isFinished: progressPercent >= 100 ? true : b.isFinished,
            lastOpenedAt: Date.now(),
          };
        });
        saveBooks(updated);
        return updated;
      });
    },
    [activeBookId]
  );

  const handleTakeFullPageScreenshot = async () => {
    if (!activeBook || !captureHandlerRef.current) return;
    const canvas = await captureHandlerRef.current();
    if (!canvas) {
      showToast('Unable to capture page');
      return;
    }

    const dataUrl = canvas.toDataURL('image/png');
    const pageLabel =
      activeBook.format === 'pdf'
        ? settings.pdfPagesPerView === 2
          ? `Spread p. ${activeBook.currentPage || 1}`
          : `Page ${activeBook.currentPage || 1}`
        : epubChapterLabel;

    const newSnip: SnipItem = {
      id: `snip-${Date.now()}`,
      bookId: activeBook.id,
      bookTitle: activeBook.title,
      pageLabel,
      imageDataUrl: dataUrl,
      note: `${pageLabel}`,
      createdAt: Date.now(),
      isPinned: false,
    };

    const nextSnips = [newSnip, ...snips];
    setSnips(nextSnips);
    await saveSnips(nextSnips);

    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Captured to clipboard & Snips');
    } catch {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${activeBook.title}-${pageLabel}.png`.replace(/[^a-z0-9._-]/gi, '_');
      a.click();
      showToast('Saved PNG & added to Snips');
    }
    setIsSnipsDrawerOpen(true);
  };

  const handleSaveSnip = async (snip: SnipItem) => {
    const updated = [snip, ...snips];
    setSnips(updated);
    await saveSnips(updated);
  };

  const handleDeleteSnip = async (id: string) => {
    const updated = snips.filter((s) => s.id !== id);
    setSnips(updated);
    await saveSnips(updated);
  };

  const handleTogglePin = async (id: string) => {
    const updated = snips.map((s) => (s.id === id ? { ...s, isPinned: !s.isPinned } : s));
    setSnips(updated);
    await saveSnips(updated);
  };

  const handleUpdatePinPosition = useCallback(
    (id: string, pos: { x: number; y: number; width: number }) => {
      setSnips((prev) => {
        const updated = prev.map((s) => (s.id === id ? { ...s, pinPosition: pos } : s));
        saveSnips(updated);
        return updated;
      });
    },
    []
  );

  const handleToggleBookmark = async () => {
    if (!activeBook) return;
    const loc =
      activeBook.format === 'pdf'
        ? activeBook.currentPage || 1
        : activeBook.currentCfi || 'start';
    const exists = activeBook.bookmarks.some((b) => b.location === loc);

    const updatedBooks = books.map((b) => {
      if (b.id !== activeBook.id) return b;
      const nextBookmarks = exists
        ? b.bookmarks.filter((bm) => bm.location !== loc)
        : [
            ...b.bookmarks,
            {
              id: `bm-${Date.now()}`,
              label: b.format === 'pdf' ? `Page ${loc}` : `${epubChapterLabel}`,
              location: loc,
              createdAt: Date.now(),
            },
          ];
      return { ...b, bookmarks: nextBookmarks };
    });

    setBooks(updatedBooks);
    await saveBooks(updatedBooks, true);
    showToast(exists ? 'Bookmark removed' : 'Page bookmarked');
  };

  const handleRestoreSamples = async () => {
    await clearDeletedBooks();
    const seeds = (seedBooksData as unknown) as BookItem[];
    setBooks(seeds);
    setCategories(DEFAULT_CATEGORIES);
    await saveBooks(seeds, true);
    await saveCategories(DEFAULT_CATEGORIES);
    showToast('Library restored (26 books)');
  };

  const currentPageLabel = activeBook
    ? activeBook.format === 'pdf'
      ? `p. ${activeBook.currentPage || 1}`
      : epubChapterLabel
    : '';

  const isCurrentPageBookmarked = activeBook
    ? activeBook.bookmarks.some(
        (bm) =>
          bm.location ===
          (activeBook.format === 'pdf'
            ? activeBook.currentPage || 1
            : activeBook.currentCfi)
      )
    : false;

  const readerBgClass =
    settings.theme === 'light'
      ? 'bg-[#F5F5F7] text-[#1D1D1F]'
      : settings.theme === 'sepia'
      ? 'bg-[#F3EDE0] text-[#2C2218]'
      : settings.theme === 'dark'
      ? 'bg-[#141416] text-[#F5F5F7]'
      : 'bg-black text-[#E5E5EA]';

  return (
    <div className="min-h-screen w-full flex flex-col">
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-white/95 backdrop-blur-xl text-[#1D1D1F] text-xs font-medium shadow-[0_8px_30px_rgba(0,0,0,0.12)] border border-black/[0.08]">
          {toast}
        </div>
      )}

      {!activeBook || !activeBookBuffer ? (
        <LibraryView
          books={books}
          categories={categories}
          snips={snips}
          onOpenBook={handleOpenBook}
          onImportFiles={handleImportFiles}
          onDeleteBook={async (id) => {
            const bookToDelete = books.find((b) => b.id === id);
            if (bookToDelete) {
              await recordDeletedBook(bookToDelete);
            }
            const next = books.filter((b) => b.id !== id);
            setBooks(next);
            await saveBooks(next, true);
            await deleteBookFileData(id);
            showToast('Book removed from library');
          }}
          onToggleFavorite={async (id) => {
            const next = books.map((b) =>
              b.id === id ? { ...b, isFavorite: !b.isFavorite } : b
            );
            setBooks(next);
            await saveBooks(next, true);
          }}
          onToggleFinished={handleToggleFinished}
          onUpdateBookDetails={handleUpdateBookDetails}
          onAddCategory={handleAddCategory}
          onDeleteCategory={handleDeleteCategory}
          onRestoreSamples={handleRestoreSamples}
          onOpenSnipsDrawer={() => setIsSnipsDrawerOpen(true)}
        />
      ) : (
        <div className={`h-screen w-screen overflow-hidden flex flex-col ${readerBgClass}`}>
          <ReaderToolbar
            book={activeBook}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onBackToLibrary={handleCloseBook}
            onStartRegionSnip={() => setIsSnipping(true)}
            onTakeFullPageScreenshot={handleTakeFullPageScreenshot}
            onToggleSnipsDrawer={() => setIsSnipsDrawerOpen((v) => !v)}
            snipsCount={snips.length}
            pinnedCount={snips.filter((s) => s.isPinned).length}
            onToggleToc={() => setIsTocOpen((v) => !v)}
            onToggleBookmark={handleToggleBookmark}
            onToggleFinished={() => handleToggleFinished(activeBook.id)}
            isCurrentPageBookmarked={isCurrentPageBookmarked}
            onJumpToPage={(page) =>
              handlePdfPageChange(page, activeBook.totalPages || 1)
            }
            isAiChatOpen={isAiChatOpen}
            onToggleAiChat={() => setIsAiChatOpen((v) => !v)}
          />

          <div className="flex-1 min-h-0 w-full flex overflow-hidden relative">
            <div className="flex-1 min-w-0 min-h-0 h-full flex flex-col overflow-hidden relative">
              {activeBook.format === 'pdf' ? (
                <PdfSpreadViewer
                  fileData={activeBookBuffer}
                  currentPage={activeBook.currentPage || 1}
                  settings={settings}
                  onPageChange={handlePdfPageChange}
                  onUpdateSettings={handleUpdateSettings}
                  registerCaptureHandler={(fn) => {
                    captureHandlerRef.current = fn;
                  }}
                  isTocOpen={isTocOpen}
                  onCloseToc={() => setIsTocOpen(false)}
                  onContextChange={setPageContext}
                />
              ) : (
                <EpubBookViewer
                  fileData={activeBookBuffer}
                  initialCfi={activeBook.currentCfi}
                  settings={settings}
                  onLocationChange={handleEpubLocationChange}
                  registerCaptureHandler={(fn) => {
                    captureHandlerRef.current = fn;
                  }}
                  isTocOpen={isTocOpen}
                  onCloseToc={() => setIsTocOpen(false)}
                  onContextChange={setPageContext}
                />
              )}
            </div>

            <BookAiChatPanel
              book={activeBook}
              theme={settings.theme}
              pageContext={pageContext}
              isOpen={isAiChatOpen}
              onToggleOpen={() => setIsAiChatOpen((v) => !v)}
              onJumpToPage={(page) =>
                handlePdfPageChange(page, activeBook.totalPages || 1)
              }
            />
          </div>
        </div>
      )}

      <ScreenshotOverlay
        isSnipping={isSnipping}
        onCancelSnip={() => setIsSnipping(false)}
        bookId={activeBook?.id || 'library'}
        bookTitle={activeBook?.title || 'Folio'}
        currentPageLabel={currentPageLabel}
        captureSourceContainer={async () => {
          if (captureHandlerRef.current) {
            return captureHandlerRef.current();
          }
          return null;
        }}
        snips={snips}
        onSaveSnip={handleSaveSnip}
        onDeleteSnip={handleDeleteSnip}
        onTogglePin={handleTogglePin}
        onUpdatePinPosition={handleUpdatePinPosition}
        isSnipsDrawerOpen={isSnipsDrawerOpen}
        onCloseSnipsDrawer={() => setIsSnipsDrawerOpen(false)}
        toastMessage={showToast}
      />
    </div>
  );
}
export default App;
