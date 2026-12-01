import { get, set, del } from 'idb-keyval';
import { BookAiSession, BookItem, ReaderSettings, SnipItem } from '../types/reader';
import seedBooksData from '../data/seedBooks.json';
import defaultCategoriesData from '../data/categories.json';

const LEGACY_BOOKS_KEY = 'folio_books_v1';
const OLD_BOOKS_META_KEY_V2 = 'folio_books_meta_v2';
const BOOKS_META_KEY = 'folio_books_meta_v3';
const DELETED_BOOKS_KEY = 'folio_deleted_book_keys_v1';
const BOOK_FILE_PREFIX = 'folio_file_';
const SETTINGS_KEY = 'folio_settings_v1';
const SNIPS_KEY = 'folio_snips_v1';
const CATEGORIES_KEY = 'folio_categories_v2';
const AI_TUTOR_SESSION_PREFIX = 'folio_ai_tutor_v1_';

export const DEFAULT_CATEGORIES: string[] = defaultCategoriesData as string[];

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: 'light',
  fontFamily: 'serif',
  fontSize: 115,
  lineHeight: 1.65,
  epubSpread: 'auto',
  stemTableMode: true,
  pdfPagesPerView: 2,
  pdfCoverOffset: false,
  pdfHalfTurn: false,
  pdfFitMode: 'height',
  pdfZoom: 1.0,
  pdfDarkModeFilter: 'none',
};

const EXCLUDED_CATEGORIES = new Set([
  'Philosophy',
  'Economy',
  'Finance',
  'Sheet Music',
  'STEM & Finance',
  'Books',
]);

function normalizeCategoryName(cat: string): string {
  if (cat === 'sheet-music') return 'Classic & Fiction';
  if (cat === 'stem-finance') return 'Math';
  if (cat === 'book') return 'Classic & Fiction';
  return cat || 'Classic & Fiction';
}

function stripBinaryFromBook(book: BookItem): BookItem {
  const { fileData: _ignored, ...metaOnly } = book;
  return {
    ...metaOnly,
    category: normalizeCategoryName(metaOnly.category),
    author:
      metaOnly.author === 'PDF Edition' ||
      metaOnly.author === 'EPUB Edition' ||
      metaOnly.author === 'PDF Document'
        ? 'Unknown Author'
        : metaOnly.author,
  };
}

export async function getDeletedBookKeys(): Promise<Set<string>> {
  try {
    const list = await get<string[]>(DELETED_BOOKS_KEY);
    return new Set(list || []);
  } catch {
    return new Set();
  }
}

export async function recordDeletedBook(book: { id: string; filePath?: string; title: string }): Promise<void> {
  try {
    const current = (await get<string[]>(DELETED_BOOKS_KEY)) || [];
    const keysToAdd = [book.id, book.title.toLowerCase().trim()];
    if (book.filePath) {
      keysToAdd.push(book.filePath.trim());
    }
    const updated = Array.from(new Set([...current, ...keysToAdd]));
    await set(DELETED_BOOKS_KEY, updated);
  } catch (err) {
    console.error('Failed to record deleted book:', err);
  }
}

export async function clearDeletedBooks(): Promise<void> {
  try {
    await del(DELETED_BOOKS_KEY);
  } catch (err) {
    console.error('Failed to clear deleted books:', err);
  }
}

function isBookDeleted(book: BookItem, deleted: Set<string>): boolean {
  if (deleted.has(book.id)) return true;
  if (book.filePath && deleted.has(book.filePath.trim())) return true;
  if (book.title && deleted.has(book.title.toLowerCase().trim())) return true;
  return false;
}

function isBookExcluded(book: BookItem): boolean {
  return EXCLUDED_CATEGORIES.has(book.category);
}

/**
 * Loads book metadata into memory.
 * Excludes deleted books and categories (Philosophy, Economy, Finance).
 * Never auto-resurrects deleted books upon reopening.
 */
export async function loadBooks(): Promise<BookItem[]> {
  try {
    const deletedKeys = await getDeletedBookKeys();
    const storedBooks = await get<BookItem[]>(BOOKS_META_KEY);
    const seeds = (seedBooksData as unknown) as BookItem[];

    // If already initialized with v3 schema
    if (storedBooks) {
      const cleanBooks = storedBooks.filter(
        (b) => !isBookExcluded(b) && !isBookDeleted(b, deletedKeys)
      );

      if (cleanBooks.length !== storedBooks.length) {
        await set(BOOKS_META_KEY, cleanBooks);
      }

      return cleanBooks.map(stripBinaryFromBook);
    }

    // Fresh initialization of v3 catalog (only the 26 real books from user's folder)
    const initial = seeds
      .filter((s) => !isBookDeleted(s, deletedKeys) && !isBookExcluded(s))
      .map(stripBinaryFromBook);

    await set(BOOKS_META_KEY, initial);
    return initial;
  } catch (err) {
    console.error('Failed to load books from IndexedDB:', err);
    return (seedBooksData as unknown) as BookItem[];
  }
}

let saveMetaTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Saves lightweight metadata list (debounced so rapid page turns never block the main thread).
 */
export async function saveBooks(books: BookItem[], immediate = false): Promise<void> {
  const cleanMeta = books.map(stripBinaryFromBook);
  if (saveMetaTimer) {
    clearTimeout(saveMetaTimer);
    saveMetaTimer = null;
  }

  if (immediate) {
    try {
      await set(BOOKS_META_KEY, cleanMeta);
    } catch (err) {
      console.error('Failed to save books metadata:', err);
    }
    return;
  }

  saveMetaTimer = setTimeout(async () => {
    try {
      await set(BOOKS_META_KEY, cleanMeta);
    } catch (err) {
      console.error('Failed to save books metadata:', err);
    }
  }, 220);
}

export async function saveBookFileData(bookId: string, fileData: ArrayBuffer): Promise<void> {
  try {
    await set(`${BOOK_FILE_PREFIX}${bookId}`, fileData);
  } catch (err) {
    console.error(`Failed to save binary file for ${bookId}:`, err);
  }
}

export async function loadBookFileData(bookId: string, filePath?: string): Promise<ArrayBuffer | null> {
  if (filePath && window.electronWindow?.readFile) {
    try {
      const data = await window.electronWindow.readFile(filePath);
      if (data && data.byteLength > 0) return data;
    } catch (e) {
      console.warn('Failed to read from filePath via electron:', e);
    }
  }
  try {
    const data = await get<ArrayBuffer>(`${BOOK_FILE_PREFIX}${bookId}`);
    return data || null;
  } catch (err) {
    console.error(`Failed to load binary file for ${bookId}:`, err);
    return null;
  }
}

export async function deleteBookFileData(bookId: string): Promise<void> {
  try {
    await del(`${BOOK_FILE_PREFIX}${bookId}`);
  } catch (err) {
    console.error(`Failed to delete binary file for ${bookId}:`, err);
  }
}

export async function loadCategories(): Promise<string[]> {
  try {
    const saved = await get<string[]>(CATEGORIES_KEY);
    const obsolete = new Set([
      'Sheet Music',
      'STEM & Finance',
      'Books',
      'Philosophy',
      'Economy',
      'Finance',
    ]);
    if (saved && saved.length > 0) {
      const userCategories = saved.filter((c) => !obsolete.has(c));
      const merged = Array.from(new Set([...DEFAULT_CATEGORIES, ...userCategories]));
      await set(CATEGORIES_KEY, merged);
      return merged;
    }
    await set(CATEGORIES_KEY, DEFAULT_CATEGORIES);
    return DEFAULT_CATEGORIES;
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export async function saveCategories(categories: string[]): Promise<void> {
  try {
    await set(CATEGORIES_KEY, categories);
  } catch (err) {
    console.error('Failed to save categories:', err);
  }
}

export async function loadSettings(): Promise<ReaderSettings> {
  try {
    const saved = await get<Partial<ReaderSettings>>(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(saved || {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: ReaderSettings): Promise<void> {
  try {
    await set(SETTINGS_KEY, settings);
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
}

export async function loadSnips(): Promise<SnipItem[]> {
  try {
    const snips = await get<SnipItem[]>(SNIPS_KEY);
    return snips || [];
  } catch {
    return [];
  }
}

export async function saveSnips(snips: SnipItem[]): Promise<void> {
  try {
    await set(SNIPS_KEY, snips);
  } catch (err) {
    console.error('Failed to save snips:', err);
  }
}

export async function loadBookAiSession(bookId: string): Promise<BookAiSession> {
  const defaultSession: BookAiSession = {
    bookId,
    messages: [],
    rollingSummary: '',
    memoryNotes: [],
    userNotes: [],
    scratchpad: '',
    preferredStyle: 'intuitive',
    preferredModel: 'gemini-4-hydrogen-low',
  };
  try {
    const saved = await get<BookAiSession>(`${AI_TUTOR_SESSION_PREFIX}${bookId}`);
    if (!saved) return defaultSession;
    const migratedModel =
      !saved.preferredModel || saved.preferredModel.startsWith('gemini-3.8-flash')
        ? 'gemini-4-hydrogen-low'
        : saved.preferredModel;
    return {
      ...defaultSession,
      ...saved,
      preferredModel: migratedModel,
      bookId,
      messages: Array.isArray(saved.messages) ? saved.messages : [],
      memoryNotes: Array.isArray(saved.memoryNotes) ? saved.memoryNotes : [],
      userNotes: Array.isArray(saved.userNotes) ? saved.userNotes : [],
      scratchpad: typeof saved.scratchpad === 'string' ? saved.scratchpad : '',
    };
  } catch {
    return defaultSession;
  }
}

export async function saveBookAiSession(session: BookAiSession): Promise<void> {
  try {
    await set(`${AI_TUTOR_SESSION_PREFIX}${session.bookId}`, session);
  } catch (err) {
    console.error('Failed to save book AI session:', err);
  }
}
