import React, { useEffect, useRef, useState, useCallback } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  Sparkles,
  Send,
  X,
  ChevronRight,
  ChevronLeft,
  Brain,
  Trash2,
  Plus,
  StopCircle,
  BookOpen,
  Lightbulb,
  Globe,
  ListOrdered,
  Languages,
  Copy,
  Check,
  BookmarkPlus,
  SlidersHorizontal,
  NotebookPen,
  CheckSquare,
  Square,
  Pencil,
  FileText,
} from 'lucide-react';
import {
  AiChatMessage,
  AiExplanationStyle,
  BookAiMemoryNote,
  BookAiSession,
  BookItem,
  BookNoteKind,
  BookUserNote,
  PageReadingContext,
  ReaderTheme,
} from '../types/reader';
import { loadBookAiSession, saveBookAiSession } from '../services/storage';
import {
  AGY_MODELS,
  EXPLANATION_STYLES,
  buildTutorPrompt,
  extractMemoryNoteFromResponse,
  streamAgyTutorResponse,
  updateRollingSummaryIfNeeded,
} from '../services/aiTutor';

interface BookAiChatPanelProps {
  book: BookItem;
  theme: ReaderTheme;
  pageContext: PageReadingContext;
  isOpen: boolean;
  onToggleOpen: () => void;
  onJumpToPage?: (page: number) => void;
}

function renderKatexHtml(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return latex;
  }
}

/**
 * Lightweight, safe Markdown + KaTeX LaTeX renderer for textbook explanations
 * (supports $$...$$, \[...\], $...$, \(...\), headings, bold, code blocks, and lists).
 */
const FormattedMessageContent: React.FC<{ content: string; isDark: boolean }> = ({
  content,
  isDark,
}) => {
  const normalized = content
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => `\n$$${inner}$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner) => `$${inner}$`);

  const blocks = normalized.split(/(```[\s\S]*?```|\$\$[\s\S]*?\$\$)/g);

  const renderInline = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\$[^$\n]+\$)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold">
            {renderInline(part.slice(2, -2))}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${
              isDark ? 'bg-white/10 text-amber-200' : 'bg-black/[0.06] text-[#1D1D1F]'
            }`}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        const latex = part.slice(1, -1);
        const html = renderKatexHtml(latex, false);
        return (
          <span
            key={idx}
            className="inline-block align-baseline mx-0.5"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2 text-[13px] leading-[1.65] break-words">
      {blocks.map((block, bIdx) => {
        if (!block) return null;

        if (block.startsWith('```') && block.endsWith('```')) {
          const lines = block.slice(3, -3).trim().split('\n');
          const firstLine = lines[0]?.trim() || '';
          const codeBody =
            /^[a-zA-Z0-9_-]+$/.test(firstLine) && lines.length > 1
              ? lines.slice(1).join('\n')
              : lines.join('\n');
          return (
            <pre
              key={bIdx}
              className={`p-2.5 rounded-xl text-[11.5px] font-mono overflow-x-auto border ${
                isDark
                  ? 'bg-black/40 border-white/10 text-[#E5E5EA]'
                  : 'bg-black/[0.04] border-black/[0.08] text-[#1D1D1F]'
              }`}
            >
              <code>{codeBody}</code>
            </pre>
          );
        }

        if (block.startsWith('$$') && block.endsWith('$$') && block.length >= 4) {
          const latex = block.slice(2, -2);
          const html = renderKatexHtml(latex, true);
          return (
            <div
              key={bIdx}
              className={`my-2 py-2.5 px-3 rounded-xl border overflow-x-auto text-center ${
                isDark
                  ? 'bg-black/30 border-white/10 text-[#F5F5F7]'
                  : 'bg-white/80 border-black/[0.07] text-[#1D1D1F]'
              }`}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        const paragraphs = block.split('\n');
        return (
          <div key={bIdx} className="space-y-1.5">
            {paragraphs.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;

              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={lIdx} className="font-serif font-semibold text-sm pt-1">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
                const clean = trimmed.replace(/^#+\s*/, '');
                return (
                  <h3 key={lIdx} className="font-serif font-semibold text-[14px] pt-1">
                    {renderInline(clean)}
                  </h3>
                );
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="opacity-60 select-none mt-0.5">•</span>
                    <span className="flex-1">{renderInline(trimmed.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
              if (numMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="font-mono text-[11px] opacity-70 select-none mt-0.5 shrink-0">
                      {numMatch[1]}
                    </span>
                    <span className="flex-1">{renderInline(numMatch[2])}</span>
                  </div>
                );
              }
              if (trimmed.startsWith('> ')) {
                return (
                  <blockquote
                    key={lIdx}
                    className={`pl-3 border-l-2 italic opacity-90 ${
                      isDark ? 'border-white/30' : 'border-black/25'
                    }`}
                  >
                    {renderInline(trimmed.slice(2))}
                  </blockquote>
                );
              }
              return <p key={lIdx}>{renderInline(trimmed)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
};

export const BookAiChatPanel: React.FC<BookAiChatPanelProps> = ({
  book,
  theme,
  pageContext,
  isOpen,
  onToggleOpen,
  onJumpToPage,
}) => {
  const [session, setSession] = useState<BookAiSession>({
    bookId: book.id,
    messages: [],
    rollingSummary: '',
    memoryNotes: [],
    userNotes: [],
    scratchpad: '',
    preferredStyle: 'intuitive',
    preferredModel: 'gemini-4-hydrogen-low',
  });

  const [activeTab, setActiveTab] = useState<'chat' | 'notes'>('chat');
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showMemoryDrawer, setShowMemoryDrawer] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [newMemoryTerm, setNewMemoryTerm] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = useState<number>(415);
  const [isResizing, setIsResizing] = useState<boolean>(false);

  // Notes & Exercises tab state
  const [noteKind, setNoteKind] = useState<BookNoteKind>('exercise');
  const [noteDraft, setNoteDraft] = useState('');
  const [notesFilter, setNotesFilter] = useState<'all' | 'exercise' | 'note' | 'page'>('all');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [showScratchpad, setShowScratchpad] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isDark = theme === 'dark' || theme === 'oled';

  // Load saved AI + Notes session for this book without touching any book metadata
  useEffect(() => {
    let active = true;
    loadBookAiSession(book.id).then((loaded) => {
      if (active) {
        setSession(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, [book.id]);

  // Scroll to bottom when messages or streaming content update
  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [session.messages.length, streamingContent, isOpen, activeTab]);

  // Handle horizontal resizing of the docked chat panel
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const nextWidth = Math.max(320, Math.min(620, window.innerWidth - e.clientX));
      setPanelWidth(nextWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const persistSession = useCallback((updated: BookAiSession) => {
    setSession(updated);
    saveBookAiSession(updated);
  }, []);

  const handleStyleChange = (style: AiExplanationStyle) => {
    persistSession({ ...session, preferredStyle: style });
  };

  const handleModelChange = (modelId: string) => {
    persistSession({ ...session, preferredModel: modelId });
    setShowModelMenu(false);
  };

  const handleAddMemoryNote = (termText: string) => {
    const clean = termText.trim();
    if (!clean) return;
    const note: BookAiMemoryNote = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      term: clean,
      pageLabel: pageContext.pageLabel || `p. ${book.currentPage || 1}`,
      createdAt: Date.now(),
    };
    const updatedNotes = [...session.memoryNotes, note];
    persistSession({ ...session, memoryNotes: updatedNotes });
    setNewMemoryTerm('');
  };

  const handleDeleteMemoryNote = (id: string) => {
    persistSession({
      ...session,
      memoryNotes: session.memoryNotes.filter((n) => n.id !== id),
    });
  };

  // User Notes & Exercises handlers
  const userNotes = session.userNotes || [];

  const handleAddUserNote = (customContent?: string, customKind?: BookNoteKind) => {
    const content = (customContent ?? noteDraft).trim();
    if (!content) return;
    const kind = customKind || noteKind;
    const newNote: BookUserNote = {
      id: `unote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      content,
      pageNumber: book.currentPage || 1,
      pageLabel: pageContext.pageLabel || `Page ${book.currentPage || 1}`,
      chapterLabel: pageContext.currentChapter || undefined,
      isCompleted: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const nextNotes = [newNote, ...userNotes];
    persistSession({ ...session, userNotes: nextNotes });
    if (customContent === undefined) {
      setNoteDraft('');
    }
  };

  const handleToggleUserNoteCompleted = (id: string) => {
    const nextNotes = userNotes.map((n) =>
      n.id === id ? { ...n, isCompleted: !n.isCompleted, updatedAt: Date.now() } : n
    );
    persistSession({ ...session, userNotes: nextNotes });
  };

  const handleDeleteUserNote = (id: string) => {
    const nextNotes = userNotes.filter((n) => n.id !== id);
    persistSession({ ...session, userNotes: nextNotes });
  };

  const handleSaveEditedUserNote = (id: string) => {
    const trimmed = editingNoteText.trim();
    if (!trimmed) return;
    const nextNotes = userNotes.map((n) =>
      n.id === id ? { ...n, content: trimmed, updatedAt: Date.now() } : n
    );
    persistSession({ ...session, userNotes: nextNotes });
    setEditingNoteId(null);
    setEditingNoteText('');
  };

  const handleScratchpadChange = (text: string) => {
    persistSession({ ...session, scratchpad: text });
  };

  const handleClearChat = () => {
    persistSession({
      ...session,
      messages: [],
      rollingSummary: '',
    });
    setErrorMsg(null);
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  };

  const handleSendQuestion = async (overrideQuestion?: string, overrideStyle?: AiExplanationStyle) => {
    const questionText = (overrideQuestion ?? inputText).trim();
    if (!questionText || isStreaming) return;

    if (!overrideQuestion) {
      setInputText('');
    }
    setErrorMsg(null);

    const activeStyle = overrideStyle || session.preferredStyle;
    const userMsg: AiChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: questionText,
      pageLabel: pageContext.pageLabel,
      chapterLabel: pageContext.currentChapter,
      style: activeStyle,
      createdAt: Date.now(),
    };

    const { recentMessages, updatedSummary } = updateRollingSummaryIfNeeded(
      session.messages,
      session.rollingSummary
    );

    const { prompt, estimatedTokens } = buildTutorPrompt({
      book,
      pageContext,
      style: activeStyle,
      memoryNotes: session.memoryNotes,
      rollingSummary: updatedSummary,
      recentMessages,
      userQuestion: questionText,
    });

    const nextMessagesWithUser = [...session.messages, userMsg];
    persistSession({
      ...session,
      preferredStyle: activeStyle,
      rollingSummary: updatedSummary,
      messages: nextMessagesWithUser,
    });

    setIsStreaming(true);
    setStreamingContent('');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const rawReply = await streamAgyTutorResponse({
        prompt,
        model: session.preferredModel,
        signal: controller.signal,
        onDelta: (partial) => {
          setStreamingContent(partial.replace(/\[MEMORY_NOTE:[^\]]*\]/gi, '').trim());
        },
      });

      const { cleanedText, extractedNote } = extractMemoryNoteFromResponse(
        rawReply || streamingContent || 'No response received.'
      );

      const assistantMsg: AiChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: cleanedText,
        pageLabel: pageContext.pageLabel,
        chapterLabel: pageContext.currentChapter,
        style: activeStyle,
        createdAt: Date.now(),
        tokenEstimate: estimatedTokens,
      };

      let updatedMemoryNotes = session.memoryNotes;
      if (
        extractedNote &&
        !session.memoryNotes.some((n) => n.term.toLowerCase() === extractedNote.toLowerCase())
      ) {
        updatedMemoryNotes = [
          ...session.memoryNotes,
          {
            id: `mem-${Date.now()}`,
            term: extractedNote,
            pageLabel: pageContext.pageLabel,
            createdAt: Date.now(),
          },
        ];
      }

      persistSession({
        ...session,
        preferredStyle: activeStyle,
        rollingSummary: updatedSummary,
        memoryNotes: updatedMemoryNotes,
        messages: [...nextMessagesWithUser, assistantMsg],
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Could not reach agy CLI.');
      }
    } finally {
      setIsStreaming(false);
      setStreamingContent('');
      abortControllerRef.current = null;
    }
  };

  const quickActions = [
    {
      label: 'Explain page simply',
      icon: Lightbulb,
      style: 'intuitive' as AiExplanationStyle,
      prompt:
        'Explain what this page is teaching in simple, intuitive everyday English. Start with the big picture before any technical details.',
    },
    {
      label: 'Real-world analogy',
      icon: Globe,
      style: 'analogy' as AiExplanationStyle,
      prompt:
        'Give me an intuitive real-world analogy or mental model for the main concept on this page, then show how it maps to the textbook terms.',
    },
    {
      label: 'Unpack math / terms',
      icon: ListOrdered,
      style: 'step-by-step' as AiExplanationStyle,
      prompt:
        'Break down the formulas, symbols, or technical arguments on this page step-by-step in plain English.',
    },
    {
      label: 'Hard English & vocab',
      icon: Languages,
      style: 'esl-vocab' as AiExplanationStyle,
      prompt:
        'Rephrase the dense sentences on this page into clear, simple English and explain the hardest academic words or phrases used here.',
    },
  ];

  // Theme-matched surfaces
  const surfaceClass =
    theme === 'light'
      ? 'bg-white/95 text-[#1D1D1F] border-black/[0.08]'
      : theme === 'sepia'
      ? 'bg-[#FAF6EE]/95 text-[#2C2218] border-[#D8CBB8]'
      : theme === 'dark'
      ? 'bg-[#1C1C1E]/95 text-[#F5F5F7] border-white/[0.08]'
      : 'bg-[#0A0A0C]/95 text-[#E5E5EA] border-white/[0.1]';

  const subtleCardClass =
    theme === 'light'
      ? 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
      : theme === 'sepia'
      ? 'bg-[#F1EAE0] border-[#D8CBB8]/70 text-[#2C2218]'
      : theme === 'dark'
      ? 'bg-white/[0.06] border-white/[0.08] text-[#F5F5F7]'
      : 'bg-white/[0.05] border-white/[0.08] text-[#E5E5EA]';

  const userBubbleClass = isDark
    ? 'bg-[#F5F5F7] text-[#1D1D1F]'
    : 'bg-[#1D1D1F] text-white';

  const currentModelInfo =
    AGY_MODELS.find((m) => m.id === session.preferredModel) || AGY_MODELS[0];

  const pendingExercisesCount = userNotes.filter(
    (n) => n.kind === 'exercise' && !n.isCompleted
  ).length;

  const filteredNotes = userNotes.filter((n) => {
    if (notesFilter === 'exercise') return n.kind === 'exercise';
    if (notesFilter === 'note') return n.kind !== 'exercise';
    if (notesFilter === 'page') {
      return (
        n.pageNumber === (book.currentPage || 1) ||
        n.pageLabel === pageContext.pageLabel
      );
    }
    return true;
  });

  // When collapsed: render sleek docked side-tabs (AI Tutor + Notes/Exercises) along the right edge
  if (!isOpen) {
    return (
      <div
        data-ai-chat-panel="true"
        className={`shrink-0 h-full flex flex-col items-center justify-center gap-3 border-l px-1.5 select-none transition-colors ${surfaceClass}`}
      >
        <button
          onClick={() => {
            setActiveTab('chat');
            onToggleOpen();
          }}
          title="Open AI Book Tutor"
          className={`group flex flex-col items-center gap-2.5 py-4 px-1.5 rounded-2xl border transition-all ${
            isDark
              ? 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.08] text-[#F5F5F7]'
              : 'bg-black/[0.03] hover:bg-black/[0.08] border-black/[0.08] text-[#1D1D1F]'
          }`}
        >
          <ChevronLeft strokeWidth={1.75} className="w-4 h-4 opacity-70 group-hover:opacity-100" />
          <Sparkles strokeWidth={1.6} className="w-4 h-4" />
          <span
            style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
            className="text-[11px] font-medium tracking-wide rotate-180"
          >
            AI Tutor
          </span>
          {session.messages.length > 0 && (
            <span
              className={`w-5 h-5 rounded-full text-[10px] font-mono flex items-center justify-center ${
                isDark ? 'bg-white text-[#1D1D1F]' : 'bg-[#1D1D1F] text-white'
              }`}
            >
              {session.messages.filter((m) => m.role === 'assistant').length}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab('notes');
            onToggleOpen();
          }}
          title="Open Saved Notes & Exercise List"
          className={`group flex flex-col items-center gap-2 py-3.5 px-1.5 rounded-2xl border transition-all ${
            isDark
              ? 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.08] text-[#F5F5F7]'
              : 'bg-black/[0.03] hover:bg-black/[0.08] border-black/[0.08] text-[#1D1D1F]'
          }`}
        >
          <NotebookPen strokeWidth={1.6} className="w-4 h-4" />
          <span
            style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
            className="text-[11px] font-medium tracking-wide rotate-180"
          >
            Notes
          </span>
          {userNotes.length > 0 && (
            <span
              className={`w-5 h-5 rounded-full text-[10px] font-mono flex items-center justify-center ${
                pendingExercisesCount > 0
                  ? 'bg-amber-500 text-black font-semibold'
                  : isDark
                  ? 'bg-white/20 text-white'
                  : 'bg-black/15 text-[#1D1D1F]'
              }`}
            >
              {pendingExercisesCount > 0 ? pendingExercisesCount : userNotes.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <aside
      data-ai-chat-panel="true"
      style={{ width: `${panelWidth}px` }}
      className={`relative shrink-0 h-full flex flex-col border-l backdrop-blur-2xl select-text transition-colors ${surfaceClass}`}
    >
      {/* Left edge drag-resize handle */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        title="Drag to resize side panel"
        className="absolute left-0 top-0 bottom-0 w-1.5 -translate-x-1/2 cursor-col-resize z-30 hover:bg-sky-500/40 transition-colors"
      />

      {/* Top Header */}
      <div
        className={`flex items-center justify-between gap-2 px-4 py-3 border-b shrink-0 ${
          isDark ? 'border-white/[0.08]' : 'border-black/[0.06]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
              isDark ? 'bg-white text-[#1D1D1F]' : 'bg-[#1D1D1F] text-white'
            }`}
          >
            {activeTab === 'chat' ? (
              <Sparkles strokeWidth={1.6} className="w-3.5 h-3.5" />
            ) : (
              <NotebookPen strokeWidth={1.6} className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="font-serif text-sm font-medium truncate">
                {activeTab === 'chat' ? 'AI Book Tutor' : 'Notes & Exercises'}
              </h2>
              {activeTab === 'chat' && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full opacity-70 border border-current/15">
                  agy
                </span>
              )}
            </div>
            <p className="text-[10px] opacity-65 truncate">
              {pageContext.pageLabel}
              {pageContext.currentChapter ? ` • ${pageContext.currentChapter}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTab === 'chat' && (
            <>
              {/* Model Selector Button */}
              <div className="relative">
                <button
                  onClick={() => setShowModelMenu((v) => !v)}
                  title={`Model: ${currentModelInfo.label}`}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-mono transition ${subtleCardClass}`}
                >
                  <SlidersHorizontal strokeWidth={1.5} className="w-3 h-3" />
                  <span className="max-w-[78px] truncate">
                    {currentModelInfo.label.replace('Gemini ', '').replace('Claude ', '')}
                  </span>
                </button>

                {showModelMenu && (
                  <div
                    className={`absolute right-0 mt-1.5 w-64 rounded-2xl border p-1.5 z-50 shadow-2xl ${surfaceClass}`}
                  >
                    <div className="px-2.5 py-1 text-[10px] font-medium opacity-60">
                      Antigravity Model (via agy)
                    </div>
                    {AGY_MODELS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => handleModelChange(m.id)}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition flex flex-col gap-0.5 ${
                          session.preferredModel === m.id
                            ? isDark
                              ? 'bg-white/15 font-medium'
                              : 'bg-black/[0.06] font-medium'
                            : 'hover:opacity-80'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{m.label}</span>
                          <span className="text-[9px] font-mono opacity-65">{m.badge}</span>
                        </div>
                        <span className="text-[10px] opacity-60">{m.description}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Book Memory Drawer Toggle */}
              <button
                onClick={() => setShowMemoryDrawer((v) => !v)}
                title="AI Book Memory (Key Terms & Notation)"
                className={`relative flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-mono transition ${
                  showMemoryDrawer
                    ? isDark
                      ? 'bg-white text-[#1D1D1F] border-white'
                      : 'bg-[#1D1D1F] text-white border-[#1D1D1F]'
                    : subtleCardClass
                }`}
              >
                <Brain strokeWidth={1.5} className="w-3.5 h-3.5" />
                <span>{session.memoryNotes.length}</span>
              </button>
            </>
          )}

          {/* Collapse to Side Tab */}
          <button
            onClick={onToggleOpen}
            title="Collapse to Side Tab"
            className="p-1.5 rounded-lg opacity-65 hover:opacity-100 transition"
          >
            <ChevronRight strokeWidth={1.6} className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top Mode Switcher: AI Tutor vs. My Notes & Exercises */}
      <div
        className={`px-3 pt-2 pb-1.5 border-b shrink-0 ${
          isDark ? 'border-white/[0.06]' : 'border-black/[0.05]'
        }`}
      >
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl border border-current/10">
          <button
            onClick={() => setActiveTab('chat')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition ${
              activeTab === 'chat'
                ? isDark
                  ? 'bg-white text-[#1D1D1F] shadow-sm'
                  : 'bg-[#1D1D1F] text-white shadow-sm'
                : 'opacity-65 hover:opacity-100'
            }`}
          >
            <Sparkles strokeWidth={1.6} className="w-3.5 h-3.5" />
            <span>AI Tutor</span>
          </button>

          <button
            onClick={() => setActiveTab('notes')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition ${
              activeTab === 'notes'
                ? isDark
                  ? 'bg-white text-[#1D1D1F] shadow-sm'
                  : 'bg-[#1D1D1F] text-white shadow-sm'
                : 'opacity-65 hover:opacity-100'
            }`}
          >
            <NotebookPen strokeWidth={1.6} className="w-3.5 h-3.5" />
            <span>Notes &amp; Exercises</span>
            {userNotes.length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  activeTab === 'notes'
                    ? isDark
                      ? 'bg-black/15 text-[#1D1D1F]'
                      : 'bg-white/20 text-white'
                    : 'bg-current/10'
                }`}
              >
                {pendingExercisesCount > 0
                  ? `${pendingExercisesCount} todo`
                  : userNotes.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'notes' ? (
        /* ==================== NOTES & EXERCISES VIEW ==================== */
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Quick Add Exercise / Page Note Form */}
          <div
            className={`p-3 border-b space-y-2 shrink-0 ${
              isDark ? 'border-white/[0.06]' : 'border-black/[0.06]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'exercise', label: 'Exercise / To-Do' },
                    { id: 'note', label: 'Page Note' },
                    { id: 'review', label: 'To Review' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    onClick={() => setNoteKind(k.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition border ${
                      noteKind === k.id
                        ? isDark
                          ? 'bg-white text-[#1D1D1F] border-white'
                          : 'bg-[#1D1D1F] text-white border-[#1D1D1F]'
                        : `${subtleCardClass} opacity-75 hover:opacity-100`
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              <span className="text-[10px] font-mono opacity-60 shrink-0">
                {pageContext.pageLabel}
              </span>
            </div>

            <div className={`rounded-2xl border p-2.5 space-y-2 ${subtleCardClass}`}>
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
                    e.preventDefault();
                    handleAddUserNote();
                  }
                }}
                placeholder={
                  noteKind === 'exercise'
                    ? 'e.g. Do Section 3.2 Exercises: #1, 3, 5, 7(a-c), 12...'
                    : noteKind === 'review'
                    ? 'e.g. Re-read proof of Theorem 2.1 & compare with p. 45...'
                    : 'Write a note or LaTeX formula (e.g. $\\int_a^b f(x)dx$) for this page...'
                }
                className="w-full bg-transparent text-xs leading-relaxed resize-none focus:outline-none placeholder:opacity-50"
              />
              <div className="flex items-center justify-between pt-1 border-t border-current/10">
                <span className="text-[10px] opacity-55">
                  Supports LaTeX (`$...$`) • Press Enter to save
                </span>
                <button
                  onClick={() => handleAddUserNote()}
                  disabled={!noteDraft.trim()}
                  className={`px-3 py-1 rounded-xl text-xs font-medium flex items-center gap-1 transition disabled:opacity-30 ${
                    isDark ? 'bg-white text-[#1D1D1F]' : 'bg-[#1D1D1F] text-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            </div>
          </div>

          {/* Filter Bar + Scratchpad Toggle */}
          <div
            className={`px-3 py-2 border-b flex items-center justify-between gap-1 shrink-0 ${
              isDark ? 'border-white/[0.06]' : 'border-black/[0.05]'
            }`}
          >
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: `All (${userNotes.length})` },
                  {
                    id: 'exercise',
                    label: `Exercises (${userNotes.filter((n) => n.kind === 'exercise').length})`,
                  },
                  {
                    id: 'note',
                    label: `Notes (${userNotes.filter((n) => n.kind !== 'exercise').length})`,
                  },
                  { id: 'page', label: 'This Page' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setNotesFilter(f.id)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap transition ${
                    notesFilter === f.id
                      ? isDark
                        ? 'bg-white/20 text-white'
                        : 'bg-black/10 text-[#1D1D1F]'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowScratchpad((v) => !v)}
              title="Toggle General Book Scratchpad"
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-medium border transition shrink-0 ${
                showScratchpad
                  ? isDark
                    ? 'bg-white text-[#1D1D1F] border-white'
                    : 'bg-[#1D1D1F] text-white border-[#1D1D1F]'
                  : subtleCardClass
              }`}
            >
              <FileText className="w-3 h-3" />
              <span>Scratchpad</span>
            </button>
          </div>

          {/* Optional Auto-Saving Freeform Scratchpad */}
          {showScratchpad && (
            <div
              className={`p-3 border-b space-y-1.5 shrink-0 ${
                isDark ? 'border-white/[0.08] bg-black/20' : 'border-black/[0.06] bg-black/[0.02]'
              }`}
            >
              <div className="flex items-center justify-between text-[10.5px] opacity-65">
                <span className="font-medium">General Book Scratchpad (Auto-Saved)</span>
                <span className="font-mono">Saved per book</span>
              </div>
              <textarea
                rows={4}
                value={session.scratchpad || ''}
                onChange={(e) => handleScratchpadChange(e.target.value)}
                placeholder="Jot down syllabus, overall chapter checklist, homework deadlines, or quick scratch notes..."
                className={`w-full p-2.5 rounded-xl border text-xs leading-relaxed resize-y focus:outline-none ${subtleCardClass}`}
              />
            </div>
          )}

          {/* Saved Notes & Exercises List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
            {filteredNotes.length === 0 ? (
              <div className={`p-4 rounded-2xl border text-center space-y-1.5 ${subtleCardClass}`}>
                <NotebookPen className="w-5 h-5 mx-auto opacity-50" />
                <p className="text-xs font-medium">No saved notes or exercises yet</p>
                <p className="text-[11px] opacity-65 leading-relaxed">
                  Save exercise numbers to complete (e.g. <em>&ldquo;Ch 3: #1, 4, 7–9&rdquo;</em>) or
                  page notes above. Click any note&apos;s page badge to jump straight back to that
                  page.
                </p>
              </div>
            ) : (
              filteredNotes.map((note) => {
                const isEditing = editingNoteId === note.id;
                const badgeStyle =
                  note.kind === 'exercise'
                    ? isDark
                      ? 'bg-amber-400/20 text-amber-200 border-amber-400/30'
                      : 'bg-amber-500/15 text-amber-900 border-amber-500/30'
                    : note.kind === 'review'
                    ? isDark
                      ? 'bg-purple-400/20 text-purple-200 border-purple-400/30'
                      : 'bg-purple-500/15 text-purple-900 border-purple-500/30'
                    : isDark
                    ? 'bg-sky-400/20 text-sky-200 border-sky-400/30'
                    : 'bg-sky-500/15 text-sky-900 border-sky-500/30';

                return (
                  <div
                    key={note.id}
                    className={`rounded-2xl border p-3 space-y-2 transition ${subtleCardClass} ${
                      note.isCompleted ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          onClick={() => handleToggleUserNoteCompleted(note.id)}
                          title={
                            note.isCompleted
                              ? 'Mark as incomplete'
                              : 'Check off as completed'
                          }
                          className="shrink-0 opacity-80 hover:opacity-100 transition"
                        >
                          {note.isCompleted ? (
                            <CheckSquare className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${badgeStyle}`}
                        >
                          {note.kind === 'exercise'
                            ? 'Exercise'
                            : note.kind === 'review'
                            ? 'Review'
                            : 'Note'}
                        </span>

                        {note.pageNumber && onJumpToPage ? (
                          <button
                            onClick={() => onJumpToPage(note.pageNumber!)}
                            title={`Jump to Page ${note.pageNumber}`}
                            className="px-2 py-0.5 rounded-md text-[10px] font-mono border border-current/15 hover:bg-current/10 transition truncate"
                          >
                            p. {note.pageNumber}
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono opacity-65 truncate">
                            {note.pageLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            if (isEditing) {
                              setEditingNoteId(null);
                            } else {
                              setEditingNoteId(note.id);
                              setEditingNoteText(note.content);
                            }
                          }}
                          title="Edit note"
                          className="p-1 rounded-lg opacity-60 hover:opacity-100 transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteUserNote(note.id)}
                          title="Delete note"
                          className="p-1 rounded-lg opacity-60 hover:opacity-100 hover:text-red-500 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={3}
                          value={editingNoteText}
                          onChange={(e) => setEditingNoteText(e.target.value)}
                          className={`w-full p-2 rounded-xl border text-xs bg-transparent focus:outline-none ${
                            isDark ? 'border-white/20' : 'border-black/20'
                          }`}
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => setEditingNoteId(null)}
                            className="px-2.5 py-1 rounded-lg text-xs opacity-70 hover:opacity-100"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleSaveEditedUserNote(note.id)}
                            className={`px-3 py-1 rounded-lg text-xs font-medium ${
                              isDark ? 'bg-white text-[#1D1D1F]' : 'bg-[#1D1D1F] text-white'
                            }`}
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className={note.isCompleted ? 'line-through opacity-75' : ''}>
                        <FormattedMessageContent content={note.content} isDark={isDark} />
                      </div>
                    )}

                    {note.chapterLabel && (
                      <div className="text-[10px] opacity-50 truncate">
                        {note.chapterLabel}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* ==================== AI TUTOR CHAT VIEW ==================== */
        <>
          {/* Explanation Style Selector Bar */}
          <div
            className={`px-3 py-2 border-b shrink-0 space-y-1.5 ${
              isDark ? 'border-white/[0.06]' : 'border-black/[0.05]'
            }`}
          >
            <div className="grid grid-cols-4 gap-1 p-0.5 rounded-xl border border-current/10">
              {EXPLANATION_STYLES.map((st) => {
                const active = session.preferredStyle === st.id;
                return (
                  <button
                    key={st.id}
                    onClick={() => handleStyleChange(st.id)}
                    title={st.shortDesc}
                    className={`py-1 px-1.5 rounded-lg text-[11px] font-medium truncate transition ${
                      active
                        ? isDark
                          ? 'bg-white text-[#1D1D1F] shadow-sm'
                          : 'bg-[#1D1D1F] text-white shadow-sm'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Book Memory / Key Concepts Drawer */}
          {showMemoryDrawer && (
            <div
              className={`px-3.5 py-3 border-b space-y-2.5 max-h-60 overflow-y-auto shrink-0 ${subtleCardClass}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5" />
                    <span>Book Memory &amp; Key Notation</span>
                  </h3>
                  <p className="text-[10px] opacity-65">
                    Carried across chapters so the AI remembers this textbook&apos;s symbols &amp;
                    terms with minimal tokens.
                  </p>
                </div>
                {session.messages.length > 0 && (
                  <button
                    onClick={handleClearChat}
                    title="Clear chat messages (keeps saved concepts)"
                    className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] text-red-500 hover:bg-red-500/10 transition shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear Chat</span>
                  </button>
                )}
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newMemoryTerm}
                  onChange={(e) => setNewMemoryTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddMemoryNote(newMemoryTerm);
                    }
                  }}
                  placeholder="Save symbol or rule (e.g. r = risk-free rate)..."
                  className={`flex-1 px-2.5 py-1 rounded-lg text-xs border bg-transparent focus:outline-none ${
                    isDark ? 'border-white/15' : 'border-black/15'
                  }`}
                />
                <button
                  onClick={() => handleAddMemoryNote(newMemoryTerm)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 ${
                    isDark ? 'bg-white text-[#1D1D1F]' : 'bg-[#1D1D1F] text-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {session.memoryNotes.length === 0 ? (
                <p className="text-[11px] opacity-60 italic py-1">
                  No saved concepts yet. Important definitions are added automatically or when you
                  click &ldquo;Save Concept&rdquo; on an explanation.
                </p>
              ) : (
                <div className="space-y-1">
                  {session.memoryNotes.map((note) => (
                    <div
                      key={note.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] border ${
                        isDark ? 'bg-black/20 border-white/10' : 'bg-white border-black/[0.06]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 flex items-baseline gap-1.5">
                        <span className="font-mono text-[10px] opacity-55 shrink-0">
                          [{note.pageLabel}]
                        </span>
                        <div className="flex-1 min-w-0">
                          <FormattedMessageContent content={note.term} isDark={isDark} />
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteMemoryNote(note.id)}
                        className="opacity-50 hover:opacity-100 p-0.5"
                        title="Remove concept"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Main Messages Area */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
            {session.messages.length === 0 && !isStreaming && (
              <div className="space-y-3 py-2">
                <div className={`p-3.5 rounded-2xl border space-y-1.5 ${subtleCardClass}`}>
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <BookOpen className="w-3.5 h-3.5 opacity-75" />
                    <span>Reading {pageContext.pageLabel}</span>
                  </div>
                  <p className="text-xs opacity-75 leading-relaxed">
                    Ask anything about the current page or click a quick action below. Only the
                    active page, chapter outline, and saved notes (~800 tokens) are sent—keeping
                    responses fast and quota-friendly.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-medium uppercase tracking-wider opacity-55 px-1">
                    One-Click Textbook Helpers ({pageContext.pageLabel})
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {quickActions.map((qa) => {
                      const Icon = qa.icon;
                      return (
                        <button
                          key={qa.label}
                          onClick={() => handleSendQuestion(qa.prompt, qa.style)}
                          className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between transition hover:scale-[0.995] ${subtleCardClass}`}
                        >
                          <span className="flex items-center gap-2">
                            <Icon strokeWidth={1.6} className="w-3.5 h-3.5 opacity-75 shrink-0" />
                            <span>{qa.label}</span>
                          </span>
                          <span className="text-[10px] font-mono opacity-50">{qa.style}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {session.messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[94%] rounded-2xl px-3.5 py-2.5 ${
                      isUser ? userBubbleClass : `border ${subtleCardClass}`
                    }`}
                  >
                    {isUser ? (
                      <p className="text-xs leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <FormattedMessageContent content={msg.content} isDark={isDark} />
                    )}
                  </div>

                  {/* Metadata & Action row under message */}
                  <div className="flex flex-wrap items-center gap-2 mt-1 px-1 text-[10px] opacity-55">
                    {msg.pageLabel && <span className="font-mono">{msg.pageLabel}</span>}
                    {!isUser && msg.tokenEstimate && (
                      <span className="font-mono">• ~{msg.tokenEstimate} tok</span>
                    )}
                    {!isUser && (
                      <>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(msg.content).catch(() => {});
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="flex items-center gap-0.5 hover:opacity-100 transition"
                          title="Copy explanation"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          onClick={() => {
                            const firstSentence = msg.content
                              .replace(/[#*_`]/g, '')
                              .split('\n')
                              .map((l) => l.trim())
                              .find((l) => l.length > 10);
                            if (firstSentence) {
                              handleAddMemoryNote(firstSentence.slice(0, 120));
                            }
                          }}
                          className="flex items-center gap-0.5 hover:opacity-100 transition"
                          title="Save key takeaway to AI Book Memory"
                        >
                          <BookmarkPlus className="w-3 h-3" />
                          <span>Save Concept</span>
                        </button>
                        <button
                          onClick={() => {
                            handleAddUserNote(msg.content, 'note');
                            setActiveTab('notes');
                          }}
                          className="flex items-center gap-0.5 hover:opacity-100 transition"
                          title="Save this explanation to your Notes & Exercises tab"
                        >
                          <NotebookPen className="w-3 h-3" />
                          <span>+ Note</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {isStreaming && (
              <div className="flex flex-col items-start">
                <div
                  className={`max-w-[94%] w-full rounded-2xl px-3.5 py-2.5 border ${subtleCardClass}`}
                >
                  {streamingContent ? (
                    <FormattedMessageContent content={streamingContent} isDark={isDark} />
                  ) : (
                    <div className="flex items-center gap-2 text-xs opacity-70 py-1">
                      <span className="w-2 h-2 rounded-full bg-current animate-ping" />
                      <span>
                        Reading {pageContext.pageLabel} &amp; formulating intuitive explanation...
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs text-red-500">
                {errorMsg}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Compact Quick-Action Pills when conversation is already underway */}
          {session.messages.length > 0 && !isStreaming && (
            <div
              className={`px-3 py-1.5 border-t flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0 ${
                isDark ? 'border-white/[0.06]' : 'border-black/[0.05]'
              }`}
            >
              {quickActions.map((qa) => (
                <button
                  key={qa.label}
                  onClick={() => handleSendQuestion(qa.prompt, qa.style)}
                  className={`px-2.5 py-1 rounded-full border text-[10px] font-medium whitespace-nowrap transition shrink-0 ${subtleCardClass}`}
                >
                  {qa.label}
                </button>
              ))}
            </div>
          )}

          {/* Bottom Input Box */}
          <div
            className={`p-3 border-t shrink-0 ${
              isDark ? 'border-white/[0.08]' : 'border-black/[0.06]'
            }`}
          >
            <div className={`flex items-end gap-2 rounded-2xl border px-3 py-2 ${subtleCardClass}`}>
              <textarea
                ref={textareaRef}
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendQuestion();
                  }
                }}
                placeholder={`Ask about ${pageContext.pageLabel || 'this page'} (or paste a dense sentence)...`}
                className="flex-1 bg-transparent text-xs leading-relaxed resize-none focus:outline-none placeholder:opacity-50"
              />

              {isStreaming ? (
                <button
                  onClick={handleStopStreaming}
                  title="Stop response"
                  className="p-2 rounded-xl bg-red-500 text-white hover:bg-red-600 transition shrink-0"
                >
                  <StopCircle strokeWidth={1.75} className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => handleSendQuestion()}
                  disabled={!inputText.trim()}
                  title="Ask AI Tutor (Enter)"
                  className={`p-2 rounded-xl transition shrink-0 disabled:opacity-30 ${
                    isDark
                      ? 'bg-white text-[#1D1D1F] hover:bg-white/90'
                      : 'bg-[#1D1D1F] text-white hover:bg-[#333336]'
                  }`}
                >
                  <Send strokeWidth={1.75} className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  );
};
