import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SAMPLE_BOOKS, mockInsight, type Book, type ChapterInsight } from "./books";

type Theme = "light" | "dark";
type State = { books: Book[]; insights: Record<string, ChapterInsight>; theme: Theme };
const KEY = "book-one-state-v1";
const initial: State = { books: SAMPLE_BOOKS, insights: {}, theme: "light" };

type Ctx = State & {
  getBook: (id: string) => Book | undefined;
  updateBook: (id: string, patch: Partial<Book>) => void;
  addBook: (b: Book) => void;
  removeBook: (id: string) => void;
  setTheme: (t: Theme) => void;
  generateInsight: (book: Book, chapter: number) => void;
  toggleSaved: (key: string) => void;
  resetDemo: () => void;
  clearLibrary: () => void;
};

const StoreCtx = createContext<Ctx | null>(null);
export const insightKey = (bookId: string, ch: number) => `${bookId}:${ch}`;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setState({ ...initial, ...(JSON.parse(raw) as Partial<State>) });
    } catch { /* ignore corrupt state */ }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (loaded.current) localStorage.setItem(KEY, JSON.stringify(state));
    document.documentElement.classList.toggle("dark", state.theme === "dark");
  }, [state]);

  const updateBook = useCallback((id: string, patch: Partial<Book>) =>
    setState((s) => ({ ...s, books: s.books.map((b) => (b.id === id ? { ...b, ...patch } : b)) })), []);

  const value = useMemo<Ctx>(() => ({
    ...state,
    getBook: (id) => state.books.find((b) => b.id === id),
    updateBook,
    addBook: (b) => setState((s) => ({ ...s, books: [b, ...s.books] })),
    removeBook: (id) => setState((s) => ({ ...s, books: s.books.filter((b) => b.id !== id) })),
    setTheme: (theme) => setState((s) => ({ ...s, theme })),
    generateInsight: (book, chapter) => {
      const key = insightKey(book.id, chapter);
      setState((s) => ({ ...s, insights: { ...s.insights, [key]: {
        key, bookId: book.id, chapter, generatedAt: Date.now(), saved: false, content: mockInsight(book, chapter),
      } } }));
    },
    toggleSaved: (key) => setState((s) => {
      const i = s.insights[key];
      return i ? { ...s, insights: { ...s.insights, [key]: { ...i, saved: !i.saved } } } : s;
    }),
    resetDemo: () => setState((s) => ({ ...initial, theme: s.theme })),
    clearLibrary: () => setState((s) => ({ ...s, books: [] })),
  }), [state, updateBook]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("useStore outside provider");
  return c;
}
