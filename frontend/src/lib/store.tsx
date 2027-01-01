import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SAMPLE_BOOKS, mockInsight, type Book, type ChapterInsight } from "./books";
import {
  generateChapterInsights,
  getChapterInsights,
  deleteBook as deleteBookFromApi,
  listBooks,
  savePassageExplanation as savePassageToApi,
  saveListeningPosition as saveListeningToApi,
  saveReadingPosition as saveReadingToApi,
} from "./api";

type Theme = "light" | "dark";
type Source = "demo" | "backend";
type State = {
  books: Book[];
  insights: Record<string, ChapterInsight>;
  theme: Theme;
  narrationRate: number;
};
const KEY = "book-warm-state-v1";
const LEGACY_KEY = "book-one-state-v1";
const initial: State = { books: SAMPLE_BOOKS, insights: {}, theme: "light", narrationRate: 1 };

type Ctx = State & {
  source: Source;
  backendMessage: string | null;
  getBook: (id: string) => Book | undefined;
  updateBook: (id: string, patch: Partial<Book>) => void;
  addBook: (b: Book) => void;
  removeBook: (id: string) => Promise<void>;
  setTheme: (t: Theme) => void;
  getInsight: (book: Book, chapter: number) => Promise<ChapterInsight | null>;
  generateInsight: (book: Book, chapter: number) => Promise<ChapterInsight>;
  saveReadingPosition: (bookId: string, page: number) => Promise<void>;
  saveListeningPosition: (
    bookId: string,
    chapter: number,
    seconds: number,
    pageNumber?: number,
    segmentIndex?: number,
  ) => Promise<void>;
  saveExplanation: (
    book: Book,
    chapter: number,
    selectedText: string,
    explanation: string,
  ) => Promise<void>;
  refreshBackendInsights: () => Promise<void>;
  toggleSaved: (key: string) => void;
  setNarrationRate: (rate: number) => void;
  resetDemo: () => void;
  clearLibrary: () => void;
};

const StoreCtx = createContext<Ctx | null>(null);
export const insightKey = (bookId: string, ch: number) => `${bookId}:${ch}`;

function compactStateForStorage(state: State): State {
  return {
    ...state,
    books: state.books.map((book) => ({
      ...book,
      chapters: book.chapters.map(({ extractedText: _extractedText, ...chapter }) => chapter),
    })),
  };
}

function persistState(state: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(compactStateForStorage(state)));
  } catch {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          books: [],
          insights: {},
          theme: state.theme,
          narrationRate: state.narrationRate,
        } satisfies State),
      );
    } catch {
      /* ignore storage quota or availability errors */
    }
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const [source, setSource] = useState<Source>("demo");
  const [backendMessage, setBackendMessage] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
      if (raw) setState({ ...initial, ...(JSON.parse(raw) as Partial<State>) });
    } catch {
      /* ignore corrupt state */
    }
    loaded.current = true;
    let cancelled = false;
    void listBooks()
      .then((books) => {
        if (cancelled) return;
        setState((s) => ({ ...s, books }));
        setSource("backend");
        setBackendMessage(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSource("demo");
        setBackendMessage(
          error instanceof Error ? error.message : "Backend unavailable; using sample data.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (loaded.current) persistState(state);
    document.documentElement.classList.toggle("dark", state.theme === "dark");
  }, [state]);

  const updateBook = useCallback(
    (id: string, patch: Partial<Book>) =>
      setState((s) => ({
        ...s,
        books: s.books.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      })),
    [],
  );

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      source,
      backendMessage,
      getBook: (id) => state.books.find((b) => b.id === id),
      updateBook,
      addBook: (b) => setState((s) => ({ ...s, books: [b, ...s.books] })),
      removeBook: async (id) => {
        const book = state.books.find((item) => item.id === id);
        if (source === "backend" && book?.backend) await deleteBookFromApi(id);
        setState((s) => ({ ...s, books: s.books.filter((b) => b.id !== id) }));
      },
      setTheme: (theme) => setState((s) => ({ ...s, theme })),
      getInsight: async (book, chapter) => {
        const key = insightKey(book.id, chapter);
        const cached = state.insights[key];
        if (cached) return cached;
        if (source !== "backend" || !book.backend) return null;
        const insight = await getChapterInsights(book, chapter);
        if (insight) setState((s) => ({ ...s, insights: { ...s.insights, [key]: insight } }));
        return insight;
      },
      generateInsight: async (book, chapter) => {
        const key = insightKey(book.id, chapter);
        const insight =
          source === "backend" && book.backend
            ? await generateChapterInsights(book, chapter)
            : {
                key,
                bookId: book.id,
                chapter,
                generatedAt: Date.now(),
                saved: false,
                content: mockInsight(book, chapter),
              };
        setState((s) => ({ ...s, insights: { ...s.insights, [key]: insight } }));
        return insight;
      },
      saveReadingPosition: async (bookId, page) => {
        const book = state.books.find((item) => item.id === bookId);
        if (!book) return;
        setState((s) => ({
          ...s,
          books: s.books.map((item) =>
            item.id === bookId ? { ...item, currentPage: page } : item,
          ),
        }));
        if (source === "backend" && book.backend) await saveReadingToApi(book, page);
      },
      saveListeningPosition: async (bookId, chapter, seconds, pageNumber, segmentIndex) => {
        const book = state.books.find((item) => item.id === bookId);
        if (!book) return;
        const {
          pageNumber: _previousPage,
          segmentIndex: _previousSegment,
          ...previousListen
        } = book.listen;
        const position = {
          ...previousListen,
          chapter,
          position: seconds,
          ...(pageNumber !== undefined ? { pageNumber } : {}),
          ...(segmentIndex !== undefined ? { segmentIndex } : {}),
        };
        setState((s) => ({
          ...s,
          books: s.books.map((item) => (item.id === bookId ? { ...item, listen: position } : item)),
        }));
        if (source === "backend" && book.backend)
          await saveListeningToApi(book, chapter, seconds, pageNumber, segmentIndex);
      },
      saveExplanation: async (book, chapter, selectedText, explanation) => {
        const key = insightKey(book.id, chapter);
        const existing = state.insights[key];
        const explanations =
          source === "backend" && book.backend
            ? await savePassageToApi(book, chapter, selectedText, explanation)
            : [...(existing?.content.explanations ?? []), { q: selectedText, a: explanation }];
        setState((s) => {
          const previous = s.insights[key];
          const content = previous?.content ?? {
            summary: "",
            keyPoints: [],
            concepts: [],
            takeaways: [],
            explanations: [],
          };
          return {
            ...s,
            insights: {
              ...s.insights,
              [key]: {
                key,
                bookId: book.id,
                chapter,
                generatedAt: previous?.generatedAt ?? Date.now(),
                saved: true,
                content: { ...content, explanations },
              },
            },
          };
        });
      },
      refreshBackendInsights: async () => {
        if (source !== "backend") return;
        const found: Record<string, ChapterInsight> = {};
        for (const book of state.books) {
          for (let index = 0; index < book.chapters.length; index += 1) {
            const insight = await getChapterInsights(book, index);
            if (insight) found[insight.key] = insight;
          }
        }
        setState((s) => ({ ...s, insights: { ...s.insights, ...found } }));
      },
      toggleSaved: (key) =>
        setState((s) => {
          const i = s.insights[key];
          return i ? { ...s, insights: { ...s.insights, [key]: { ...i, saved: !i.saved } } } : s;
        }),
      setNarrationRate: (narrationRate) => setState((s) => ({ ...s, narrationRate })),
      resetDemo: () => setState((s) => ({ ...initial, theme: s.theme })),
      clearLibrary: () => setState((s) => ({ ...s, books: [] })),
    }),
    [state, updateBook, source, backendMessage],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("useStore outside provider");
  return c;
}
