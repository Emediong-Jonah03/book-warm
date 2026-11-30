import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Headphones,
  ListTree,
  Loader2,
  Minus,
  PanelRight,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { useStore } from "@/lib/store";
import { useNarration } from "@/lib/narration";
import { chapterForPage, pageParagraphs } from "@/lib/books";
import { explainPassage, pdfUrl } from "@/lib/api";
import { NarrationBar } from "@/components/reader/narration-bar";
import { ListeningView } from "@/components/reader/listening-view";
import {
  CompanionPanel,
  type CompanionTab,
  type ExplainState,
} from "@/components/reader/companion-panel";
import { ChapterDrawer } from "@/components/reader/chapter-drawer";
import { SelectionBubble, type Bubble } from "@/components/reader/selection-bubble";
import type { AskMessage } from "@/components/reader/ask-panel";

export const Route = createFileRoute("/read/$bookId")({
  validateSearch: (s: Record<string, unknown>): { mode?: "listen" } =>
    s["mode"] === "listen" ? { mode: "listen" } : {},
  head: () => ({
    meta: [
      { title: "Reading · Book Warm" },
      { name: "description", content: "Read, listen and ask about your book." },
      { property: "og:title", content: "Reading · Book Warm" },
      { property: "og:description", content: "Read, listen and ask about your book." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reader,
});

const EMPTY_EXPLAIN: ExplainState = {
  passage: "",
  text: "",
  status: "idle",
  saved: false,
  error: "",
};
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(t.tagName) ||
    t.getAttribute("role") === "slider" ||
    t.getAttribute("role") === "tab");

function Reader() {
  const { bookId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { getBook, saveReadingPosition, updateBook, saveExplanation } = useStore();
  const narration = useNarration();
  const book = getBook(bookId);
  const [page, setPage] = useState(book?.currentPage ?? 1);
  const [zoom, setZoom] = useState(1);
  const [panelOpen, setPanelOpen] = useState(false);
  const [tab, setTab] = useState<CompanionTab>("insights");
  const [drawer, setDrawer] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [messages, setMessages] = useState<AskMessage[]>([]);
  const [passage, setPassage] = useState("");
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [explain, setExplain] = useState<ExplainState>(EMPTY_EXPLAIN);
  const [pdfError, setPdfError] = useState("");
  const [Pdf, setPdf] = useState<{
    Document: React.ComponentType<any>;
    Page: React.ComponentType<any>;
  } | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const listening = search.mode === "listen";
  const chapterIndex = book ? chapterForPage(book, page) : 0;
  const demo = !book?.backend;

  useEffect(() => {
    if (demo) return;
    let live = true;
    void import("react-pdf")
      .then((mod) => {
        mod.pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        if (live) setPdf({ Document: mod.Document, Page: mod.Page });
      })
      .catch(() => setPdfError("The PDF viewer could not load."));
    return () => {
      live = false;
    };
  }, [demo]);
  useEffect(() => {
    setPage(book?.currentPage ?? 1);
    if (book) updateBook(book.id, { lastOpened: Date.now() });
  }, [book?.id]);
  useEffect(() => {
    if (book && page !== book.currentPage) void saveReadingPosition(book.id, page).catch(() => {});
  }, [page]);
  // Chapter-scoped conversation: cleared whenever the reading chapter changes.
  useEffect(() => {
    setMessages([]);
    setPassage("");
    setExplain(EMPTY_EXPLAIN);
  }, [bookId, chapterIndex]);
  // Leaving the reader stops audio so nothing plays invisibly.
  useEffect(
    () => () => {
      narration.stopAnswer();
      narration.pause();
    },
    [],
  );

  const openTab = useCallback(
    (t: CompanionTab) => {
      setTab(t);
      setPanelOpen(true);
      if (t === "ask") narration.holdForQuestion();
    },
    [narration],
  );
  const go = useCallback(
    (p: number) => {
      if (book) setPage(Math.max(1, Math.min(book.totalPages, p)));
    },
    [book],
  );
  const openListening = useCallback(() => {
    if (!book) return;
    if (narration.bookId !== book.id || narration.status === "idle") {
      const ch = book.listen.chapter;
      void narration.start(book, ch, { at: book.listen.position, autoplay: false });
    }
    setBubble(null);
    void navigate({ search: { mode: "listen" } });
  }, [book, narration, navigate]);
  const closeListening = useCallback(() => {
    setAskOpen(false);
    void navigate({ search: {} });
  }, [navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (bubble) {
          setBubble(null);
          return;
        }
        if (listening && !askOpen) {
          closeListening();
          return;
        }
        if (panelOpen && !listening) {
          setPanelOpen(false);
          return;
        }
        return;
      }
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey || drawer || askOpen) return;
      if (e.key === " ") {
        e.preventDefault();
        if (book && (narration.bookId !== book.id || narration.status === "idle"))
          void narration.start(book, chapterIndex);
        else void narration.toggle();
      } else if (listening && e.key === "ArrowLeft") narration.skip(-15);
      else if (listening && e.key === "ArrowRight") narration.skip(15);
      else if (!listening && (e.key === "ArrowLeft" || e.key === "PageUp")) {
        e.preventDefault();
        go(page - 1);
      } else if (!listening && (e.key === "ArrowRight" || e.key === "PageDown")) {
        e.preventDefault();
        go(page + 1);
      }
    };
    // Capture phase: runs before Radix dismiss handlers, so an Escape that closes a sheet doesn't also exit a view.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [
    bubble,
    listening,
    askOpen,
    panelOpen,
    drawer,
    book,
    narration,
    chapterIndex,
    go,
    page,
    closeListening,
  ]);

  useEffect(() => {
    const onUp = () => {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      if (!sel || !text || sel.rangeCount === 0 || !pageRef.current?.contains(sel.anchorNode)) {
        setBubble(null);
        return;
      }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      setBubble({ text: text.slice(0, 4000), x: r.left + r.width / 2, y: r.top });
    };
    const hide = () => setBubble(null);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("keyup", onUp);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("keyup", onUp);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!book)
    return (
      <div className="mx-auto max-w-md px-6 py-32 text-center">
        <h1 className="text-2xl">This book isn't on your shelf</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been removed.</p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/library">Back to library</Link>
        </Button>
      </div>
    );

  const chapter = book.chapters[chapterIndex];
  const runExplain = async (text: string) => {
    setBubble(null);
    window.getSelection()?.removeAllRanges();
    openTab("notes");
    setExplain({ passage: text, text: "", status: "loading", saved: false, error: "" });
    try {
      const result = demo
        ? `This passage restates a central idea of “${chapter?.title ?? "the chapter"}” in compact form, linking the scene on the page to the chapter's larger argument.`
        : (await explainPassage(book, chapterIndex, text)).explanation;
      setExplain({ passage: text, text: result, status: "done", saved: false, error: "" });
    } catch (e) {
      setExplain({
        passage: text,
        text: "",
        status: "error",
        saved: false,
        error: e instanceof Error ? e.message : "Could not explain this passage.",
      });
    }
  };
  const saveExplain = async () => {
    try {
      await saveExplanation(book, chapterIndex, explain.passage, explain.text);
      setExplain((x) => ({ ...x, saved: true }));
    } catch (e) {
      setExplain((x) => ({
        ...x,
        error: e instanceof Error ? e.message : "Could not save the explanation.",
      }));
    }
  };

  return (
    <div className="flex h-svh flex-col">
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-3 py-2 sm:px-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/library" aria-label="Back to library">
            <ArrowLeft />
            <span className="hidden sm:inline">Library</span>
          </Link>
        </Button>
        <button
          type="button"
          onClick={() => setDrawer(true)}
          className="min-w-0 rounded-md px-2 py-1 text-center hover:bg-accent/50"
          aria-label="Open chapter list"
        >
          <span className="block truncate font-serif text-[15px]">{book.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {chapter?.title} · page {page} of {book.totalPages}
          </span>
        </button>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Chapters" onClick={() => setDrawer(true)}>
            <ListTree />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open Listening mode"
            onClick={openListening}
          >
            <Headphones />
          </Button>
          <Button
            variant={panelOpen ? "secondary" : "ghost"}
            size="icon"
            aria-label={panelOpen ? "Close companion panel" : "Open companion panel"}
            aria-pressed={panelOpen}
            onClick={() => (panelOpen ? setPanelOpen(false) : openTab(tab))}
          >
            <PanelRight />
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1 overflow-auto bg-muted/60">
            <div ref={pageRef} className="px-4 py-8 sm:px-10">
              {demo ? (
                <article
                  className="mx-auto max-w-2xl rounded-sm bg-paper px-8 py-12 text-paper-foreground shadow-book sm:px-14 sm:py-16"
                  style={{ fontSize: `${zoom}rem` }}
                >
                  <p className="mb-10 text-center text-xs uppercase tracking-[.2em] opacity-60">
                    {chapter?.title}
                  </p>
                  {pageParagraphs(book.id, page).map((p, i) => (
                    <p key={i} className="mb-6 font-serif leading-8">
                      {p}
                    </p>
                  ))}
                  <p className="mt-14 text-center text-xs opacity-50">
                    {page} · sample page, no PDF loaded
                  </p>
                </article>
              ) : pdfError ? (
                <p role="alert" className="py-24 text-center text-sm text-destructive">
                  {pdfError}
                </p>
              ) : Pdf ? (
                <Pdf.Document
                  file={pdfUrl(book.id)}
                  onLoadError={(e: Error) =>
                    setPdfError(`This PDF could not be opened: ${e.message}`)
                  }
                  loading={
                    <div className="grid min-h-96 place-items-center">
                      <Loader2 className="animate-spin text-muted-foreground" />
                    </div>
                  }
                >
                  <Pdf.Page
                    pageNumber={page}
                    scale={zoom * 1.2}
                    renderTextLayer
                    renderAnnotationLayer
                    className="mx-auto w-fit shadow-book"
                    loading={
                      <div className="grid min-h-96 w-[600px] place-items-center bg-paper">
                        <Loader2 className="animate-spin text-muted-foreground" />
                      </div>
                    }
                  />
                </Pdf.Document>
              ) : (
                <div className="grid min-h-96 place-items-center" role="status">
                  <Loader2 className="animate-spin text-muted-foreground" />
                  <span className="sr-only">Loading page</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center justify-center gap-1 border-t border-border bg-background px-3 py-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => go(page - 1)}
            >
              <ChevronLeft />
            </Button>
            <span
              className="min-w-24 text-center text-xs tabular-nums text-muted-foreground"
              aria-live="polite"
            >
              Page {page} / {book.totalPages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next page"
              disabled={page >= book.totalPages}
              onClick={() => go(page + 1)}
            >
              <ChevronRight />
            </Button>
            <span className="mx-2 h-4 w-px bg-border" />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Zoom out"
              disabled={zoom <= 0.7}
              onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.1).toFixed(1)))}
            >
              <Minus />
            </Button>
            <span className="w-10 text-center text-xs tabular-nums text-muted-foreground">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Zoom in"
              disabled={zoom >= 1.6}
              onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(1)))}
            >
              <Plus />
            </Button>
          </div>
          <NarrationBar book={book} pageChapter={chapterIndex} onOpenListening={openListening} />
        </div>
        {panelOpen && (
          <>
            <div
              className="fixed inset-0 z-30 bg-foreground/20 lg:hidden"
              aria-hidden="true"
              onClick={() => setPanelOpen(false)}
            />
            <CompanionPanel
              book={book}
              chapter={chapterIndex}
              tab={tab}
              setTab={openTab}
              onClose={() => setPanelOpen(false)}
              messages={messages}
              setMessages={setMessages}
              passage={passage}
              clearPassage={() => setPassage("")}
              explain={explain}
              onSaveExplain={() => void saveExplain()}
            />
          </>
        )}
      </div>

      {bubble && !listening && (
        <SelectionBubble
          bubble={bubble}
          onExplain={() => void runExplain(bubble.text)}
          onAsk={() => {
            setPassage(bubble.text);
            setBubble(null);
            window.getSelection()?.removeAllRanges();
            openTab("ask");
          }}
        />
      )}
      <ChapterDrawer
        book={book}
        open={drawer}
        onOpenChange={setDrawer}
        chapter={chapterIndex}
        onGoTo={go}
      />
      {listening && (
        <ListeningView
          book={book}
          onBack={closeListening}
          askOpen={askOpen}
          setAskOpen={setAskOpen}
          messages={messages}
          setMessages={setMessages}
        />
      )}
    </div>
  );
}
