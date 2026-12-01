import React, { useState, useRef } from 'react';
import { X, Upload, Check } from 'lucide-react';
import { BookItem } from '../types/reader';

interface EditBookModalProps {
  book: BookItem;
  categories: string[];
  onSave: (
    bookId: string,
    updates: {
      title: string;
      author: string;
      category: string;
      coverDataUrl?: string;
      isFinished: boolean;
    },
    newCategoryToCreate?: string
  ) => void;
  onClose: () => void;
}

export const EditBookModal: React.FC<EditBookModalProps> = ({
  book,
  categories,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [category, setCategory] = useState(book.category || categories[0] || 'Books');
  const [customCategory, setCustomCategory] = useState('');
  const [isCreatingNewCat, setIsCreatingNewCat] = useState(false);
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(book.coverDataUrl);
  const [isFinished, setIsFinished] = useState<boolean>(!!book.isFinished);

  const coverInputRef = useRef<HTMLInputElement>(null);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCat =
      isCreatingNewCat && customCategory.trim()
        ? customCategory.trim()
        : category;

    onSave(
      book.id,
      {
        title: title.trim() || book.title,
        author: author.trim() || 'Unknown Author',
        category: finalCat,
        coverDataUrl,
        isFinished,
      },
      isCreatingNewCat && customCategory.trim() ? customCategory.trim() : undefined
    );
    onClose();
  };

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/25 backdrop-blur-sm"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-2xl text-[#1D1D1F] border border-black/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.18)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.06]">
          <h3 className="font-serif text-base font-medium text-[#1D1D1F]">
            Edit Details
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-black/[0.05] text-[#86868B]"
          >
            <X strokeWidth={1.5} className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Cover Preview & Upload */}
          <div className="flex items-center gap-5">
            <div className="w-20 h-28 rounded-lg bg-[#F5F5F7] border border-black/[0.08] flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
              {coverDataUrl ? (
                <img
                  src={coverDataUrl}
                  alt={title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[10px] font-mono uppercase text-[#86868B]">
                  {book.format}
                </span>
              )}
            </div>

            <div className="space-y-2">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleCoverUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] border border-black/[0.08] text-xs font-medium text-[#1D1D1F] transition"
              >
                <Upload strokeWidth={1.5} className="w-3.5 h-3.5" />
                <span>Change Cover Image</span>
              </button>
              {coverDataUrl && (
                <div>
                  <button
                    type="button"
                    onClick={() => setCoverDataUrl(undefined)}
                    className="text-[11px] text-[#86868B] hover:text-[#1D1D1F] transition"
                  >
                    Remove custom cover
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Book Title */}
          <div>
            <label className="block text-[11px] font-medium text-[#86868B] mb-1.5">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#F5F5F7] border border-black/[0.06] text-xs text-[#1D1D1F] focus:outline-none focus:bg-white focus:border-black/20 transition"
            />
          </div>

          {/* Author Name */}
          <div>
            <label className="block text-[11px] font-medium text-[#86868B] mb-1.5">
              Author
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Author name"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F5F5F7] border border-black/[0.06] text-xs text-[#1D1D1F] focus:outline-none focus:bg-white focus:border-black/20 transition"
            />
          </div>

          {/* Category Selection or Create New */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium text-[#86868B]">
                Category
              </label>
              <button
                type="button"
                onClick={() => setIsCreatingNewCat((v) => !v)}
                className="text-[11px] font-medium text-[#1D1D1F] hover:underline"
              >
                {isCreatingNewCat ? 'Choose existing' : '+ New category'}
              </button>
            </div>

            {isCreatingNewCat ? (
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Enter new category name..."
                autoFocus
                className="w-full px-3.5 py-2 rounded-xl bg-[#F5F5F7] border border-black/[0.06] text-xs text-[#1D1D1F] focus:outline-none focus:bg-white focus:border-black/20 transition"
              />
            ) : (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F5F5F7] border border-black/[0.06] text-xs text-[#1D1D1F] focus:outline-none focus:bg-white focus:border-black/20 transition"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Reading Status: Finished Toggle */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-[#1D1D1F]">Mark as Finished</span>
            <button
              type="button"
              onClick={() => setIsFinished((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition ${
                isFinished
                  ? 'bg-[#1D1D1F] text-white border-[#1D1D1F]'
                  : 'bg-[#F5F5F7] text-[#86868B] border-black/[0.06]'
              }`}
            >
              <Check strokeWidth={1.5} className="w-3 h-3" />
              <span>{isFinished ? 'Finished' : 'In Progress'}</span>
            </button>
          </div>

          {/* Save / Cancel */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.06]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-xs font-medium text-[#1D1D1F] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-xs font-medium text-white transition"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
