import {
  AiChatMessage,
  AiExplanationStyle,
  BookAiMemoryNote,
  BookItem,
  PageReadingContext,
} from '../types/reader';

export interface AvailableAgyModel {
  id: string;
  label: string;
  badge: string;
  description: string;
}

export const AGY_MODELS: AvailableAgyModel[] = [
  {
    id: 'gemini-4-hydrogen-low',
    label: 'Gemini 4 Hydrogen (Low)',
    badge: 'Default • Ultra-Fast',
    description: 'Latest Gemini 4 Hydrogen — fast, intuitive textbook explanations & low quota.',
  },
  {
    id: 'gemini-4-hydrogen-medium',
    label: 'Gemini 4 Hydrogen (Medium)',
    badge: 'Balanced',
    description: 'Balanced speed and deeper step-by-step math & concept breakdown.',
  },
  {
    id: 'gemini-4-hydrogen-high',
    label: 'Gemini 4 Hydrogen (High)',
    badge: 'High Reasoning',
    description: 'High-effort Hydrogen reasoning for complex derivations & proofs.',
  },
  {
    id: 'gemini-4-argon-low',
    label: 'Gemini 4 Argon (Low)',
    badge: 'Argon • Fast',
    description: 'High-precision Argon reasoning with low latency.',
  },
  {
    id: 'gemini-4-argon-medium',
    label: 'Gemini 4 Argon (Medium)',
    badge: 'Argon • Deep',
    description: 'Heavyweight reasoning for advanced chapters & tricky theory.',
  },
  {
    id: 'claude-sonnet-5-5-low',
    label: 'Claude Sonnet 5.5 (Low)',
    badge: 'Alternative',
    description: 'Natural editorial style for humanities & conceptual chapters.',
  },
];

export const EXPLANATION_STYLES: {
  id: AiExplanationStyle;
  label: string;
  shortDesc: string;
}[] = [
  {
    id: 'intuitive',
    label: 'Intuitive',
    shortDesc: 'Simple everyday English + big-picture intuition first',
  },
  {
    id: 'analogy',
    label: 'Analogy',
    shortDesc: 'Real-world mental models & concrete examples',
  },
  {
    id: 'step-by-step',
    label: 'Step-by-Step',
    shortDesc: 'Unpack formulas, symbols & logic line by line',
  },
  {
    id: 'esl-vocab',
    label: 'Plain English & Vocab',
    shortDesc: 'Rephrase chunky sentences & define hard academic words',
  },
];

function getStyleInstructions(style: AiExplanationStyle): string {
  switch (style) {
    case 'intuitive':
      return [
        '- Primary Goal: Explain the concept intuitively in clear, natural, everyday English (the reader is studying a dense textbook and English is not their first language).',
        '- Start with "The Big Idea" in 1–2 plain sentences before touching technical jargon.',
        '- Then connect that intuition back to what the textbook page is saying so the reader can follow the page easily.',
      ].join('\n');
    case 'analogy':
      return [
        '- Primary Goal: Teach through a vivid, concrete real-world analogy or everyday scenario.',
        '- Map each piece of the analogy back to the textbook terms on the current page.',
        '- Use warm, simple English without stiff academic phrasing.',
      ].join('\n');
    case 'step-by-step':
      return [
        '- Primary Goal: Break down the dense argument, formula, or table step-by-step.',
        '- If there are mathematical symbols or financial terms, list what each symbol/variable means in plain English first, then walk through how they interact.',
        '- Keep each step short and easy to scan.',
      ].join('\n');
    case 'esl-vocab':
      return [
        '- Primary Goal: Help a non-native English reader unpack dense academic prose.',
        '- 1) Rewrite the core point in simple, direct English.',
        '- 2) Highlight 3–5 tricky academic words, idioms, or technical terms from the passage and explain their exact meaning in this context.',
      ].join('\n');
  }
}

/**
 * Compresses older chat messages into a compact rolling summary locally so we never
 * burn extra API calls or let conversation history grow unbounded across a 600-page book.
 */
export function updateRollingSummaryIfNeeded(
  messages: AiChatMessage[],
  existingSummary: string
): { recentMessages: AiChatMessage[]; updatedSummary: string } {
  const MAX_RECENT = 6;
  if (messages.length <= MAX_RECENT) {
    return { recentMessages: messages, updatedSummary: existingSummary };
  }

  const older = messages.slice(0, messages.length - MAX_RECENT);
  const recentMessages = messages.slice(-MAX_RECENT);

  // Build compact bullet digest of older questions & key answers (capped to ~700 chars)
  const digestLines: string[] = [];
  for (let i = 0; i < older.length; i++) {
    const m = older[i];
    if (m.role === 'user') {
      const nextAssistant = older[i + 1]?.role === 'assistant' ? older[i + 1] : null;
      const qSnippet = m.content.replace(/\s+/g, ' ').slice(0, 80);
      const aSnippet = nextAssistant
        ? nextAssistant.content
            .replace(/\[MEMORY_NOTE:[^\]]*\]/g, '')
            .replace(/[#*_`]/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 130)
        : '';
      const pageTag = m.pageLabel ? `[${m.pageLabel}] ` : '';
      digestLines.push(`• ${pageTag}Q: ${qSnippet} -> ${aSnippet}`);
    }
  }

  const combined = [existingSummary, ...digestLines]
    .filter(Boolean)
    .join('\n')
    .slice(-900);

  return {
    recentMessages,
    updatedSummary: combined,
  };
}

export function buildTutorPrompt(params: {
  book: BookItem;
  pageContext: PageReadingContext;
  style: AiExplanationStyle;
  memoryNotes: BookAiMemoryNote[];
  rollingSummary: string;
  recentMessages: AiChatMessage[];
  userQuestion: string;
}): { prompt: string; estimatedTokens: number } {
  const {
    book,
    pageContext,
    style,
    memoryNotes,
    rollingSummary,
    recentMessages,
    userQuestion,
  } = params;

  const tocBlock = pageContext.tocSummary
    ? `Book Outline (TOC): ${pageContext.tocSummary.slice(0, 900)}`
    : '';

  const memoryBlock =
    memoryNotes.length > 0
      ? `Saved Book Concepts & Notation:\n${memoryNotes
          .slice(-12)
          .map((n) => `- (${n.pageLabel}) ${n.term}`)
          .join('\n')}`
      : '';

  const historyBlock =
    recentMessages.length > 0
      ? recentMessages
          .slice(-6)
          .map((m) => {
            const roleName = m.role === 'user' ? 'Reader' : 'Tutor';
            const cleanText = m.content.replace(/\s+/g, ' ').trim().slice(0, 480);
            return `${roleName}: ${cleanText}`;
          })
          .join('\n')
      : '';

  const visibleExcerpt = pageContext.visibleText
    ? pageContext.visibleText.slice(0, 2600)
    : '(No selectable text extracted on this page — rely on book/chapter context or ask the reader to describe the diagram/formula.)';

  const prompt = [
    `You are an intuitive, patient Book & Textbook AI Tutor embedded inside the Folio e-reader.`,
    `CRITICAL RULE: Do NOT invoke or execute any tools, shell commands, or file searches. Answer directly and immediately using ONLY the context below and your knowledge.`,
    ``,
    `=== BOOK CONTEXT ===`,
    `Title: "${book.title}" by ${book.author} (${book.category})`,
    `Current Location: ${pageContext.pageLabel}${
      pageContext.currentChapter ? ` | Section: ${pageContext.currentChapter}` : ''
    }`,
    tocBlock,
    memoryBlock,
    rollingSummary ? `Earlier Discussion Summary:\n${rollingSummary}` : '',
    ``,
    `=== CURRENT PAGE TEXT (${pageContext.pageLabel}) ===`,
    visibleExcerpt,
    ``,
    historyBlock ? `=== RECENT CHAT ===\n${historyBlock}\n` : '',
    `=== EXPLANATION STYLE (${style.toUpperCase()}) ===`,
    getStyleInstructions(style),
    `- MATH & LATEX FORMATTING: Whenever you write mathematical variables, symbols, formulas, equations, integrals, matrices, or derivations, ALWAYS format them in valid LaTeX: use $...$ for inline math (e.g. $f(x)$, $\\sigma^2$, $\\frac{dy}{dx}$) and $$...$$ on its own line for standalone display equations. Never leave raw LaTeX commands outside of $...$ or $$...$$ delimiters.`,
    `- Keep the response concise (around 120–250 words unless the reader asks for more detail), well-structured with short bullet points or bold key terms.`,
    `- If this page introduces a critical symbol, formula, or recurring definition that future chapters will rely on, you may append ONE line at the very end in this exact format: [MEMORY_NOTE: <term/symbol> = <short 10-word plain-English meaning>]`,
    ``,
    `=== READER QUESTION ===`,
    userQuestion,
  ]
    .filter(Boolean)
    .join('\n');

  const estimatedTokens = Math.max(120, Math.round(prompt.length / 4));
  return { prompt, estimatedTokens };
}

export function extractMemoryNoteFromResponse(rawText: string): {
  cleanedText: string;
  extractedNote: string | null;
} {
  const match = rawText.match(/\[MEMORY_NOTE:\s*([^\]]+)\]/i);
  if (!match) {
    return { cleanedText: rawText.trim(), extractedNote: null };
  }
  const extractedNote = match[1].trim();
  const cleanedText = rawText.replace(/\[MEMORY_NOTE:\s*([^\]]+)\]/gi, '').trim();
  return { cleanedText, extractedNote };
}

export async function streamAgyTutorResponse(params: {
  prompt: string;
  model: string;
  onDelta: (deltaText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const { prompt, model, onDelta, signal } = params;

  // 1. If running inside Electron with preload bridge
  if (window.electronWindow?.askAgy && window.electronWindow?.onAgyStream) {
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let accumulated = '';

    const unsubscribe = window.electronWindow.onAgyStream((data) => {
      if (data.requestId !== requestId) return;
      if (typeof data.delta === 'string') {
        accumulated += data.delta;
        onDelta(accumulated);
      }
    });

    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          window.electronWindow?.cancelAgy?.(requestId);
        },
        { once: true }
      );
    }

    try {
      const res = await window.electronWindow.askAgy({ requestId, prompt, model });
      if (!res.ok) {
        throw new Error(res.error || 'agy request failed');
      }
      return accumulated || res.response || '';
    } finally {
      unsubscribe();
    }
  }

  // 2. Otherwise use Vite / HTTP streaming endpoint (/api/agy-chat)
  const response = await fetch('/api/agy-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, model }),
    signal,
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => '');
    throw new Error(errText || `Failed to connect to agy bridge (HTTP ${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let lineBuffer = '';
  let accumulated = '';
  let finalResultText = '';

  const processJsonLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) return;
    let parsed: any;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    if (parsed.event === 'error' && parsed.error) {
      throw new Error(parsed.error);
    }
    if (
      parsed.event === 'step_update' &&
      parsed.step_update?.step_type === 'agent_response' &&
      typeof parsed.step_update?.text_delta === 'string'
    ) {
      accumulated += parsed.step_update.text_delta;
      onDelta(accumulated);
    } else if (parsed.event === 'result' && typeof parsed.result?.response === 'string') {
      finalResultText = parsed.result.response;
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    lineBuffer += decoder.decode(value, { stream: true });
    const lines = lineBuffer.split('\n');
    lineBuffer = lines.pop() || '';
    for (const line of lines) {
      processJsonLine(line);
    }
  }

  if (lineBuffer.trim()) {
    processJsonLine(lineBuffer);
  }

  return (accumulated || finalResultText).trim();
}
