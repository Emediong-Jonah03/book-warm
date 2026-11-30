import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Minus,
  Plus,
  Send,
  Sparkles,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { useStore } from "@/lib/store";
import {
  chapterForPage,
  formatTime,
  mockInsight,
  pageParagraphs,
  type Book,
  type ChapterInsight,
} from "@/lib/books";
import {
  askChapterQuestion,
  pageAudioUrl,
  explainPassage,
  pdfUrl,
  preparePageAudio,
  savePassageExplanation,
} from "@/lib/api";

export const Route = createFileRoute("/read/$bookId")({ component: Reader });

function Reader() {
  const { bookId } = Route.useParams();
  const { getBook, source, getInsight, generateInsight, saveReadingPosition, saveListeningPosition } = useStore();
  const book = getBook(bookId);
  const [page, setPage] = useState(book?.currentPage ?? 1);
  const [insight, setInsight] = useState<ChapterInsight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selection, setSelection] = useState("");
  const [explanation, setExplanation] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [audioTime, setAudioTime] = useState(book?.listen.position ?? 0);
  const [audioChunks, setAudioChunks] = useState<number[]>([]);
  const [audioChunkIndex, setAudioChunkIndex] = useState(0);
  const [audioPageNumber, setAudioPageNumber] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [Pdf, setPdf] = useState<{
    Document: React.ComponentType<any>;
    Page: React.ComponentType<any>;
  } | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const lastAudioSave = useRef(-1);
  const audioChunksRef = useRef<number[]>([]);
  const audioChunkIndexRef = useRef(0);\n  const audioPageRef = useRef<number | null>(null);\n  const audioRequestId = useRef(0);
  const chapterIndex = book ? chapterForPage(book, page) : 0;
  const chapter = book?.chapters[chapterIndex];
  const demo = source === "demo" || !book?.backend;

  useEffect(() => {
    let live = true;
    void import("react-pdf")
      .then((mod) => {
        mod.pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        if (live) setPdf({ Document: mod.Document, Page: mod.Page });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    setPage(book?.currentPage ?? 1);
  }, [book?.id]);
  useEffect(() => {
    setInsight(null);
    setMessages([]);
    setSelection("");
    if (!book || demo) return;
    let live = true;
    void getInsight(book, chapterIndex)
      .then((value) => {
        if (live) setInsight(value);
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : "Could not load saved insights");
      });
    return () => {
      live = false;
    };
  }, [book?.id, chapterIndex, demo]);
  useEffect(() => {
    if (book && !demo) void saveReadingPosition(book.id, page).catch(() => {});
  }, [page]);
  useEffect(() => {
    const onSelect = () => {
      const text = window.getSelection()?.toString().trim() ?? "";
      if (text.length > 0) setSelection(text.slice(0, 10000));
    };
    document.addEventListener("mouseup", onSelect);
    return () => document.removeEventListener("mouseup", onSelect);
  }, []);

  useEffect(() => {
    if (!playing || audioPageNumber === null || audioPageNumber === page) return;
    void startPageNarration(page);
  }, [page, playing, audioPageNumber]);

  if (!book)
    return (
      <div className="p-12">
        <p>Book not found.</p>
        <Link to="/library">Back to library</Link>
      </div>
    );
  const showInsight = async () => {
    setLoading(true);
    setError("");
    try {
      setInsight(
        demo
          ? {
              key: `${book.id}:${chapterIndex}`,
              bookId: book.id,
              chapter: chapterIndex,
              generatedAt: Date.now(),
              saved: false,
              content: mockInsight(book, chapterIndex),
            }
          : await generateInsight(book, chapterIndex),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Insight generation failed");
    } finally {
      setLoading(false);
    }
  };
  const explain = async () => {
    if (!selection) return;
    setLoading(true);
    setError("");
    try {
      if (demo) {
        setExplanation(
          "Demo explanation: this passage connects the chapter’s central idea to its surrounding context. Connect the backend to generate a source-grounded explanation.",
        );
      } else {
        const result = await explainPassage(book, chapterIndex, selection);
        setExplanation(result.explanation);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not explain passage");
    } finally {
      setLoading(false);
    }
  };
  const saveExplanation = async () => {
    if (!selection || !explanation || !book) return;
    if (!demo) {
      try {
        await savePassageExplanation(book, chapterIndex, selection, explanation);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save explanation");
        return;
      }
    }
    setExplanation("Saved to this chapter’s insights.");
  };
  const ask = async () => {
    const q = question.trim();
    if (!q || !book) return;
    setQuestion("");
    setMessages((m) => [...m, { role: "user", content: q }]);
    setAsking(true);
    try {
      const answer = demo
        ? "Demo mode has no chapter AI connection. Start the backend to ask questions grounded in this chapter."
        : (await askChapterQuestion(book, chapterIndex, q, messages, selection || undefined))
            .answer;
      setMessages((m) => [...m, { role: "assistant", content: answer }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not answer question");
    } finally {
      setAsking(false);
    }
  };
  const playPageChunk = async (pageNumber: number, chunks: number[], index: number) => {
    const element = audio.current;
    const segment = chunks[index];
    if (!element || segment === undefined) {
      setPlaying(false);
      return;
    }
    audioChunksRef.current = chunks;
    audioChunkIndexRef.current = index;
    audioPageRef.current = pageNumber;
    setAudioChunks(chunks);
    setAudioChunkIndex(index);
    setAudioPageNumber(pageNumber);
    element.src = pageAudioUrl(book.id, pageNumber, segment);
    element.load();
    await element.play();
    setPlaying(true);
  };

  const startPageNarration = async (pageNumber: number) => {
    if (demo) {
      setAudioError("Connect the backend to prepare narration.");
      return;
    }
    const requestId = ++audioRequestId.current;
    try {
      const result = await preparePageAudio(book.id, pageNumber);
      if (requestId !== audioRequestId.current) return;
      if (result.total_chunks === 0)
        throw new Error(`Page ${pageNumber} does not contain readable text for narration.`);
      const chunks = Array.from({ length: result.total_chunks }, (_, index) => index);
      await playPageChunk(pageNumber, chunks, 0);
      setAudioError("");
    } catch (e) {
      if (requestId !== audioRequestId.current) return;
      setPlaying(false);
      setAudioError(e instanceof Error ? e.message : "Narration could not start");
    }
  };

  const startListening = async () => {
    setListening(true);
    setAudioError("");
    await startPageNarration(page);
  };

  const advanceAudioChunk = async () => {
    const nextIndex = audioChunkIndexRef.current + 1;
    const chunks = audioChunksRef.current;
    const pageNumber = audioPageRef.current;
    if (pageNumber === null) {
      setPlaying(false);
      return;
    }
    if (nextIndex >= chunks.length) {
      const nextPage = pageNumber + 1;
      if (nextPage <= book.totalPages) {
        setPlaying(false);
        setPage(nextPage);
        await startPageNarration(nextPage);
      } else {
        setPlaying(false);
      }
      return;
    }
    try {
      await playPageChunk(pageNumber, chunks, nextIndex);
    } catch (e) {
      setPlaying(false);
      setAudioError(e instanceof Error ? e.message : "The next narration segment could not play");
    }
  };

  const togglePlay = async () => {
    if (!audio.current) return;
    if (playing) {
      audio.current.pause();
      setPlaying(false);
    } else {
      try {
        await audio.current.play();
        setPlaying(true);
      } catch (e) {
        setAudioError(e instanceof Error ? e.message : "Playback failed");
      }
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-6 lg:px-8">
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/library">
            <ArrowLeft className="mr-1 h-4 w-4" />
            Library
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-serif">{book.title}</span>
        <span className="flex-1" />
        <Button variant="outline" size="sm" onClick={startListening}>
          <Headphones className="mr-2 h-4 w-4" />
          Listen
        </Button>
      </div>
      <audio
        ref={audio}
        preload="auto"
        onTimeUpdate={() => {
          const seconds = audio.current?.currentTime ?? 0;
          setAudioTime(seconds);
          if (!demo && Math.floor(seconds / 10) !== Math.floor(lastAudioSave.current / 10)) {
            lastAudioSave.current = seconds;
            void saveListeningPosition(book.id, chapterIndex, seconds).catch(() => {});
          }
        }}
        onEnded={advanceAudioChunk}
        onError={() => {
          if (playing) {
            setPlaying(false);
            setAudioError("This narration segment could not be loaded.");
          }
        }}
        className="hidden"
      />
      {listening ? (
        <section className="mx-auto max-w-xl py-16 text-center">
          <div className="mx-auto mb-6 grid h-36 w-36 place-items-center rounded-full bg-primary/10 text-primary">
            <Volume2 className="h-12 w-12" />
          </div>
          <p className="text-sm text-muted-foreground">Listening mode · {chapter?.title}</p>
          <h1 className="mt-2 font-serif text-3xl">{book.title}</h1>
          <div className="mx-auto mt-7 flex max-w-sm items-center gap-3">
            <span className="text-xs tabular-nums">{formatTime(audioTime)}</span>
            <input aria-label="Narration position" type="range" min="0" max={Math.max(audio.current?.duration || audioTime + 1, 1)} value={Math.min(audioTime, audio.current?.duration || audioTime + 1)} onChange={(event) => { const seconds = Number(event.target.value); if (audio.current) audio.current.currentTime = seconds; setAudioTime(seconds); }} className="flex-1 accent-primary" />
            <span className="text-xs tabular-nums">{formatTime(audio.current?.duration ?? 0)}</span>
          </div>
          <div className="mt-6 flex justify-center gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setListening(false);
              }}
            >
              Exit listening
            </Button>
            <Button onClick={togglePlay}>{playing ? "Pause" : "Play"}</Button>
            <Button variant="outline" onClick={() => { if (audio.current) audio.current.currentTime = Math.max(0, audio.current.currentTime - 15); }}>-15 sec</Button>
            <Button variant="outline" onClick={() => { if (audio.current) audio.current.currentTime = Math.min(audio.current.duration || Infinity, audio.current.currentTime + 15); }}>+15 sec</Button>
          </div>
          {audioError && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {audioError}
            </p>
          )}
        </section>
      ) : (
        <div className="grid gap-6 py-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,.8fr)]">
          <section className="min-w-0">
            <div className="mb-3 flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm">
                Page {page} of {book.totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next page"
                disabled={page >= book.totalPages}
                onClick={() => setPage((p) => Math.min(book.totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <span className="flex-1" />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setZoom((z) => Math.max(0.7, z - 0.1))}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="text-xs">{Math.round(zoom * 100)}%</span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setZoom((z) => Math.min(1.5, z + 0.1))}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {demo ? (
              <article
                className="mx-auto min-h-[700px] max-w-2xl rounded bg-card px-10 py-14 shadow-sm"
                style={{ fontSize: `${zoom}rem` }}
              >
                <p className="mb-10 text-center text-xs uppercase tracking-[.2em] text-muted-foreground">
                  {chapter?.title}
                </p>
                {pageParagraphs(book.id, page).map((p, i) => (
                  <p key={i} className="mb-6 font-serif leading-8">
                    {p}
                  </p>
                ))}
                <p className="mt-16 text-center text-xs text-muted-foreground">
                  Sample reader preview · no PDF content loaded
                </p>
              </article>
            ) : Pdf ? (
              <Pdf.Document
                file={pdfUrl(book.id)}
                onLoadError={(e: Error) => setError(e.message)}
                loading={
                  <div className="grid min-h-96 place-items-center">
                    <Loader2 className="animate-spin" />
                  </div>
                }
              >
                <div className="overflow-auto rounded bg-muted p-4">
                  <Pdf.Page
                    pageNumber={page}
                    scale={zoom}
                    renderTextLayer
                    renderAnnotationLayer
                    className="mx-auto shadow-lg"
                  />
                </div>
              </Pdf.Document>
            ) : (
              <div className="grid min-h-96 place-items-center">
                <Loader2 className="animate-spin" />
              </div>
            )}
            {selection && (
              <div className="mt-4 rounded-lg border bg-card p-4">
                <p className="line-clamp-3 text-sm italic">“{selection}”</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={explain}>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Explain selection
                  </Button>
                  {explanation && (
                    <Button size="sm" variant="outline" onClick={saveExplanation}>
                      Save explanation
                    </Button>
                  )}
                </div>
                {explanation && <p className="mt-3 text-sm">{explanation}</p>}
              </div>
            )}
          </section>
          <aside className="space-y-5">
            <div className="rounded-xl border bg-card p-5">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Chapter {chapterIndex + 1}
              </p>
              <h2 className="mt-1 font-serif text-2xl">{chapter?.title ?? "Reading"}</h2>
              <div className="mt-4 flex gap-2">
                <Button size="sm" onClick={showInsight} disabled={loading}>
                  {loading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 h-4 w-4" />
                  )}
                  {insight ? "Refresh insights" : "Generate insights"}
                </Button>
              </div>
              {demo && (
                <p className="mt-2 text-xs text-muted-foreground">Demo mode uses sample content.</p>
              )}
              {error && (
                <p role="alert" className="mt-3 text-sm text-destructive">
                  {error}
                </p>
              )}
              {insight && (
                <div className="mt-5 space-y-4">
                  <p className="text-sm leading-6">{insight.content.summary}</p>
                  <ul className="list-disc space-y-2 pl-5 text-sm">
                    {insight.content.keyPoints.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                  <h3 className="font-medium">Key concepts</h3>
                  {insight.content.concepts.map((c) => (
                    <p key={c.term} className="text-sm">
                      <b>{c.term}:</b> {c.def}
                    </p>
                  ))}
                  <h3 className="font-medium">Takeaways</h3>
                  {insight.content.takeaways.map((t, i) => (
                    <p key={i} className="text-sm">
                      • {t}
                    </p>
                  ))}
                  {insight.content.explanations.map((x, i) => (
                    <p key={i} className="text-sm">
                      <b>{x.q}</b>
                      <br />
                      {x.a}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-xl border bg-card p-5">
              <h2 className="font-serif text-xl">Ask this chapter</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Questions and follow-ups stay scoped to this chapter.
              </p>
              <div className="mt-3 max-h-64 space-y-3 overflow-auto">
                {messages.map((m, i) => (
                  <p
                    key={i}
                    className={`rounded p-3 text-sm ${m.role === "user" ? "bg-muted" : "bg-primary/5"}`}
                  >
                    {m.content}
                  </p>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask about this chapter…"
                  rows={2}
                />
                <Button
                  aria-label="Send question"
                  disabled={asking || !question.trim()}
                  onClick={ask}
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              {asking && <p className="mt-2 text-xs text-muted-foreground">Thinking…</p>}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
