import React, { useState, useRef, useMemo } from 'react';
import {
  Upload,
  Search,
  Bookmark,
  Trash2,
  Pin,
  RotateCcw,
  ArrowUpRight,
  Plus,
  Pencil,
  Check,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { BookCategory, BookItem, SnipItem, SortOption } from '../types/reader';
import { WindowControls } from './WindowControls';
import { EditBookModal } from './EditBookModal';

interface LibraryViewProps {
  books: BookItem[];
  categories: string[];
  snips: SnipItem[];
  onOpenBook: (book: BookItem) => void;
  onImportFiles: (files: FileList, defaultCategory?: BookCategory) => void;
  onDeleteBook: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onToggleFinished: (id: string) => void;
  onUpdateBookDetails: (
    id: string,
    updates: {
      title: string;
      author: string;
      category: string;
      coverDataUrl?: string;
      isFinished: boolean;
    },
    newCategoryToCreate?: string
  ) => void;
  onAddCategory: (name: string) => void;
  onDeleteCategory: (name: string) => void;
  onRestoreSamples: () => void;
  onOpenSnipsDrawer: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  categories,
  snips,
  onOpenBook,
  onImportFiles,
  onDeleteBook,
  onToggleFavorite,
  onToggleFinished,
  onUpdateBookDetails,
  onAddCategory,
  onDeleteCategory,
  onRestoreSamples,
  onOpenSnipsDrawer,
}) => {
  const [filter, setFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingBook, setEditingBook] = useState<BookItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books
      .filter((b) => {
        if (q) {
          const matchesSearch =
            b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
          if (!matchesSearch) return false;
        }
        if (filter === 'favorites') return !!b.isFavorite;
        if (filter === 'finished') return !!b.isFinished;
        if (filter === 'all') return true;
        return b.category === filter;
      })
      .sort((a, b) => {
        if (sortBy === 'recent') {
          return (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0);
        }
        if (sortBy === 'title') {
          return a.title.localeCompare(b.title);
        }
        if (sortBy === 'author') {
          return a.author.localeCompare(b.author);
        }
        if (sortBy === 'progress') {
          return (b.progress || 0) - (a.progress || 0);
        }
        return (b.addedAt || 0) - (a.addedAt || 0);
      });
  }, [books, searchQuery, filter, sortBy]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const activeCat =
        filter !== 'all' && filter !== 'favorites' && filter !== 'finished'
          ? filter
          : undefined;
      onImportFiles(e.dataTransfer.files, activeCat);
    }
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed) {
      onAddCategory(trimmed);
      setFilter(trimmed);
    }
    setNewCategoryName('');
    setIsAddingCategory(false);
  };

  const finishedCount = useMemo(
    () => books.reduce((acc, b) => acc + (b.isFinished ? 1 : 0), 0),
    [books]
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col selection:bg-black/10"
    >
      {/* Frameless Modern Top Window Bar (Integrated Window Controls, No OS Title Bar) */}
      <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-2xl border-b border-black/[0.06] px-6 py-3 app-drag-region">
        <div className="w-full flex items-center justify-between gap-4">
          {/* Left: Subtle Search Bar */}
          <div className="flex items-center gap-3 app-no-drag">
            <div className="relative">
              <Search
                strokeWidth={1.5}
                className="w-3.5 h-3.5 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or author..."
                className="pl-8 pr-3.5 py-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.06] focus:bg-white border border-transparent focus:border-black/15 text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none transition-all w-52 sm:w-64"
              />
            </div>
          </div>

          {/* Right: Snips, Import & Integrated Window Controls */}
          <div className="flex items-center gap-2.5 app-no-drag">
            <button
              onClick={onOpenSnipsDrawer}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-black/[0.02] border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-xs font-medium text-[#1D1D1F] transition"
            >
              <Pin strokeWidth={1.5} className="w-3.5 h-3.5 text-[#1D1D1F]" />
              <span>Snips</span>
              {snips.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-black/[0.06] text-[#1D1D1F] text-[10px] font-mono">
                  {snips.length}
                </span>
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".epub,.pdf"
              multiple
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  const activeCat =
                    filter !== 'all' && filter !== 'favorites' && filter !== 'finished'
                      ? filter
                      : undefined;
                  onImportFiles(e.target.files, activeCat);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-white text-xs font-medium shadow-[0_1px_3px_rgba(0,0,0,0.12)] transition"
            >
              <Upload strokeWidth={1.5} className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>

            <div className="h-4 w-[1px] bg-black/[0.08] mx-1" />

            <WindowControls />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-8 py-8 space-y-8">
        {/* Category Bar (With Custom Categories, Finished Section, and Sort Selector) */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex flex-wrap items-center p-1 rounded-full bg-[#E8E8ED] border border-black/[0.04]">
              <button
                onClick={() => setFilter('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
                  filter === 'all'
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-[#86868B] hover:text-[#1D1D1F]'
                }`}
              >
                All
              </button>

              {categories.map((cat) => {
                const active = filter === cat;
                return (
                  <div key={cat} className="relative inline-flex items-center group">
                    <button
                      onClick={() => setFilter(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                        active
                          ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                          : 'text-[#86868B] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <span>{cat}</span>
                      {active && categories.length > 1 && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCategory(cat);
                            setFilter('all');
                          }}
                          title={`Delete "${cat}" category`}
                          className="p-0.5 rounded-full hover:bg-black/[0.08] text-[#86868B] hover:text-[#1D1D1F]"
                        >
                          <X strokeWidth={1.5} className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}

              <button
                onClick={() => setFilter('favorites')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
                  filter === 'favorites'
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-[#86868B] hover:text-[#1D1D1F]'
                }`}
              >
                Saved
              </button>

              <button
                onClick={() => setFilter('finished')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ${
                  filter === 'finished'
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-[#86868B] hover:text-[#1D1D1F]'
                }`}
              >
                <span>Finished</span>
                {finishedCount > 0 && (
                  <span className="text-[10px] font-mono opacity-65">
                    {finishedCount}
                  </span>
                )}
              </button>
            </div>

            {isAddingCategory ? (
              <form onSubmit={handleCreateCategory} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Category name..."
                  autoFocus
                  className="px-3 py-1.5 rounded-full bg-white border border-black/15 text-xs text-[#1D1D1F] focus:outline-none w-36"
                />
                <button
                  type="submit"
                  className="p-1.5 rounded-full bg-[#1D1D1F] text-white"
                  title="Add"
                >
                  <Check strokeWidth={1.5} className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingCategory(false);
                    setNewCategoryName('');
                  }}
                  className="p-1.5 rounded-full hover:bg-black/[0.05] text-[#86868B]"
                >
                  <X strokeWidth={1.5} className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <button
                onClick={() => setIsAddingCategory(true)}
                title="Create new category"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-black/[0.02] border border-black/[0.06] text-xs font-medium text-[#86868B] hover:text-[#1D1D1F] transition shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
              >
                <Plus strokeWidth={1.5} className="w-3.5 h-3.5" />
                <span>Category</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-[#86868B]">
            <ArrowUpDown strokeWidth={1.5} className="w-3.5 h-3.5 text-[#86868B]" />
            <span>Sort</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="px-3 py-1.5 rounded-full bg-white border border-black/[0.08] text-[#1D1D1F] text-xs font-medium focus:outline-none shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
            >
              <option value="recent">Last Seen</option>
              <option value="title">Alphabetical (A–Z)</option>
              <option value="author">Author (A–Z)</option>
              <option value="added">Date Added</option>
              <option value="progress">Progress</option>
            </select>
          </div>
        </div>

        {/* Full-Window Drop Overlay */}
        {isDraggingOver && (
          <div className="fixed inset-6 z-50 rounded-3xl border border-black/15 bg-white/90 backdrop-blur-xl flex flex-col items-center justify-center gap-2 text-[#1D1D1F] pointer-events-none shadow-2xl">
            <Upload strokeWidth={1.25} className="w-8 h-8 text-[#1D1D1F]" />
            <p className="text-sm font-medium">Drop .EPUB or .PDF files to add to library</p>
          </div>
        )}

        {/* Empty State */}
        {filteredBooks.length === 0 ? (
          <div className="rounded-3xl bg-white border border-black/[0.06] p-16 text-center space-y-4 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
            <div className="space-y-1">
              <h3 className="font-serif text-lg font-medium text-[#1D1D1F]">
                {filter === 'finished'
                  ? 'No finished books yet'
                  : 'No books in this view'}
              </h3>
              <p className="text-xs text-[#86868B] max-w-sm mx-auto leading-relaxed">
                {filter === 'finished'
                  ? 'Click the checkmark button on any book card once you finish reading it to move it to your Finished shelf.'
                  : 'Drop any EPUB or PDF file onto the window, or restore the sample editions.'}
              </p>
            </div>
            {filter !== 'finished' && (
              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-white text-xs font-medium transition"
                >
                  Choose File
                </button>
                <button
                  onClick={onRestoreSamples}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-black/[0.03] border border-black/[0.08] text-[#1D1D1F] text-xs font-medium transition"
                >
                  <RotateCcw strokeWidth={1.5} className="w-3.5 h-3.5" />
                  <span>Restore Sample Editions</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Minimalist Apple Books Gallery Grid with CSS Containment for 60FPS Scrolling */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-7">
            {filteredBooks.map((book) => (
              <div
                key={book.id}
                className="book-card-contain group flex flex-col rounded-2xl bg-white border border-black/[0.06] hover:border-black/[0.12] p-4 shadow-[0_2px_10px_rgba(0,0,0,0.02)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.06)] transition-shadow duration-200"
              >
                {/* Book Cover Pedestal */}
                <div
                  onClick={() => onOpenBook(book)}
                  className="relative h-64 w-full rounded-xl bg-[#F5F5F7] flex items-center justify-center p-5 cursor-pointer overflow-hidden"
                >
                  {book.coverDataUrl ? (
                    <div className="relative h-full flex items-center justify-center">
                      <img
                        src={book.coverDataUrl}
                        alt={book.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-auto object-contain rounded-[3px] shadow-[0_10px_24px_-4px_rgba(0,0,0,0.18),0_2px_6px_-1px_rgba(0,0,0,0.08)]"
                      />
                      <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-white/30 via-black/10 to-transparent pointer-events-none rounded-l-[3px]" />
                    </div>
                  ) : (
                    <div className="w-36 h-48 rounded-[4px] bg-white border border-black/10 shadow-[0_8px_20px_rgba(0,0,0,0.08)] p-4 flex flex-col justify-between">
                      <span className="text-[9px] font-mono uppercase tracking-widest text-[#86868B]">
                        {book.category}
                      </span>
                      <span className="font-serif text-sm font-medium text-[#1D1D1F] line-clamp-3">
                        {book.title}
                      </span>
                      <span className="text-[10px] text-[#86868B] truncate">{book.author}</span>
                    </div>
                  )}

                  {/* Top-Left Status / Format Pill */}
                  <div className="absolute top-3 left-3 flex items-center gap-1">
                    <span className="px-2 py-0.5 rounded-full bg-white/95 border border-black/[0.06] text-[9px] font-mono uppercase tracking-wider text-[#1D1D1F]">
                      {book.format}
                    </span>
                    {book.isFinished && (
                      <span className="px-2 py-0.5 rounded-full bg-[#1D1D1F] text-white text-[9px] font-medium tracking-wide">
                        Finished
                      </span>
                    )}
                  </div>

                  {/* Top-Right Hover Actions: Finished, Save & Edit */}
                  <div className="absolute top-3 right-3 flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingBook(book);
                      }}
                      title="Edit title, author, cover, or category"
                      className="p-1.5 rounded-full bg-white/95 border border-black/[0.06] text-[#86868B] opacity-0 group-hover:opacity-100 hover:text-[#1D1D1F] transition-opacity"
                    >
                      <Pencil strokeWidth={1.5} className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFinished(book.id);
                      }}
                      title={book.isFinished ? 'Mark as reading' : 'Mark as finished'}
                      className={`p-1.5 rounded-full border border-black/[0.06] transition-opacity ${
                        book.isFinished
                          ? 'bg-[#1D1D1F] text-white opacity-100'
                          : 'bg-white/95 text-[#86868B] opacity-0 group-hover:opacity-100 hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Check strokeWidth={1.5} className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(book.id);
                      }}
                      title="Save to collection"
                      className={`p-1.5 rounded-full bg-white/95 border border-black/[0.06] transition-opacity ${
                        book.isFavorite
                          ? 'text-[#1D1D1F] opacity-100'
                          : 'text-[#86868B] opacity-0 group-hover:opacity-100 hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Bookmark
                        strokeWidth={1.5}
                        className="w-3.5 h-3.5"
                        fill={book.isFavorite ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                </div>

                {/* Editorial Metadata (Category, Title, and Real Author Name) */}
                <div className="pt-4 flex-1 flex flex-col justify-between space-y-3">
                  <div onClick={() => onOpenBook(book)} className="cursor-pointer">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-[#86868B] truncate">
                        {book.category}
                      </span>
                      <span className="text-[10px] font-mono text-[#86868B] shrink-0">
                        {book.isFinished ? '100%' : `${book.progress || 0}%`}
                      </span>
                    </div>
                    <h3 className="font-serif text-[15px] font-medium text-[#1D1D1F] mt-1 line-clamp-1">
                      {book.title}
                    </h3>
                    <p className="text-xs text-[#86868B] mt-0.5 truncate">
                      {book.author}
                    </p>
                  </div>

                  <div className="space-y-3 pt-1">
                    {/* Hairline Reading Progress */}
                    <div className="w-full h-[2px] rounded-full bg-black/[0.06] overflow-hidden">
                      <div
                        style={{
                          width: `${book.isFinished ? 100 : Math.max(2, book.progress || 0)}%`,
                        }}
                        className="h-full bg-[#1D1D1F]"
                      />
                    </div>

                    {/* Footer Controls */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => setEditingBook(book)}
                        className="text-[11px] px-2.5 py-1 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] border border-black/[0.05] text-[#86868B] hover:text-[#1D1D1F] font-medium transition flex items-center gap-1"
                      >
                        <Pencil strokeWidth={1.5} className="w-2.5 h-2.5" />
                        <span>Edit</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => onOpenBook(book)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F5F5F7] group-hover:bg-[#1D1D1F] text-[#1D1D1F] group-hover:text-white text-xs font-medium transition"
                        >
                          <span>Read</span>
                          <ArrowUpRight strokeWidth={1.5} className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => onDeleteBook(book.id)}
                          title="Remove from library"
                          className="p-1.5 rounded-full text-[#86868B] hover:text-[#1D1D1F] hover:bg-black/[0.05] transition"
                        >
                          <Trash2 strokeWidth={1.5} className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Edit Book Cover, Title, Author & Category Modal */}
      {editingBook && (
        <EditBookModal
          book={editingBook}
          categories={categories}
          onSave={onUpdateBookDetails}
          onClose={() => setEditingBook(null)}
        />
      )}
    </div>
  );
};
