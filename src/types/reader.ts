export type BookFormat = 'epub' | 'pdf';

export type BookCategory = string;

export type SortOption = 'recent' | 'title' | 'author' | 'added' | 'progress';

export type ReaderTheme = 'light' | 'sepia' | 'dark' | 'oled';

export type FontFamily = 'serif' | 'sans' | 'mono';

export interface BookmarkItem {
  id: string;
  label: string;
  location: string | number;
  createdAt: number;
}

export interface ChapterItem {
  id: string;
  label: string;
  target: string | number; // href/CFI for EPUB, page number (1-indexed) for PDF
  subitems?: ChapterItem[];
}

export interface SnipItem {
  id: string;
  bookId: string;
  bookTitle: string;
  pageLabel: string;
  imageDataUrl: string;
  note: string;
  createdAt: number;
  naturalWidth?: number;
  naturalHeight?: number;
  isPinned?: boolean;
  pinPosition?: { x: number; y: number; width: number };
}

export interface BookItem {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  category: BookCategory;
  coverDataUrl?: string;
  filePath?: string;
  fileData?: ArrayBuffer;
  fileSize: number;
  addedAt: number;
  lastOpenedAt: number;
  progress: number; // 0 to 100
  currentPage?: number;
  totalPages?: number;
  currentCfi?: string;
  isFavorite?: boolean;
  isFinished?: boolean;
  bookmarks: BookmarkItem[];
}

export interface ReaderSettings {
  theme: ReaderTheme;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  epubSpread: 'none' | 'auto';
  stemTableMode: boolean;
  pdfPagesPerView: 1 | 2;
  pdfCoverOffset: boolean;
  pdfHalfTurn: boolean;
  pdfFitMode: 'height' | 'width' | 'custom';
  pdfZoom: number;
  pdfDarkModeFilter: 'none' | 'smart-contrast' | 'invert';
}

export type AiExplanationStyle = 'intuitive' | 'analogy' | 'step-by-step' | 'esl-vocab';

export interface PageReadingContext {
  pageLabel: string;
  currentChapter: string;
  tocSummary: string;
  visibleText: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  pageLabel?: string;
  chapterLabel?: string;
  style?: AiExplanationStyle;
  createdAt: number;
  tokenEstimate?: number;
}

export interface BookAiMemoryNote {
  id: string;
  term: string;
  pageLabel: string;
  createdAt: number;
}

export type BookNoteKind = 'exercise' | 'note' | 'review';

export interface BookUserNote {
  id: string;
  kind: BookNoteKind;
  content: string;
  pageNumber?: number;
  pageLabel: string;
  chapterLabel?: string;
  isCompleted?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BookAiSession {
  bookId: string;
  messages: AiChatMessage[];
  rollingSummary: string;
  memoryNotes: BookAiMemoryNote[];
  userNotes?: BookUserNote[];
  scratchpad?: string;
  preferredStyle: AiExplanationStyle;
  preferredModel: string;
}

declare global {
  interface Window {
    electronWindow?: {
      minimize: () => void;
      toggleMaximize: () => void;
      close: () => void;
      captureRect?: (rect: {
        x: number;
        y: number;
        width: number;
        height: number;
      }) => Promise<string | null>;
      readFile?: (filePath: string) => Promise<ArrayBuffer | null>;
      askAgy?: (payload: {
        requestId: string;
        prompt: string;
        model: string;
      }) => Promise<{ ok: boolean; response?: string; error?: string }>;
      cancelAgy?: (requestId: string) => void;
      onAgyStream?: (
        callback: (data: { requestId: string; delta?: string; done?: boolean; error?: string }) => void
      ) => () => void;
    };
  }
}
