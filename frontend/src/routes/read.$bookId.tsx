import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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
  answerAudio,
  pageAudioUrl,
  explainPassage,
  pdfUrl,
  preparePageAudio,
} from "@/lib/api";

export const Route = createFileRoute("/read/$bookId")({ component: Reader });

type BookAudioSnapshot = {
  src: string;
  time: number;
  pageNumber: number;
  chunkIndex: number;
  chunks: number[];
};

function Reader() {
  const { bookId } = Route.useParams();
  const { getBook, source, getInsight, generateInsight, saveReadingPosition, saveListeningPosition, saveExplanation: saveExplanationToStore } = useStore();
  const book = getBook(bookId);
  const [page, setPage] = useState(book?.currentPage ?? 1);
  const [insight, setInsight] = useState<ChapterInsight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selection, setSelection] = useState("");
  const [explanation, setExplanation] = useState("");
  const [explanationSaved, setExplanationSaved] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioPreparing, setAudioPreparing] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [audioTime, setAudioTime] = useState(book?.listen.position ?? 0);
  const [audioChunks, setAudioChunks] = useState<number[]>([]);
  const [audioChunkIndex, setAudioChunkIndex] = useState(0);
  const [audioPageNumber, setAudioPageNumber] = useState<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [answerAudioLoading, setAnswerAudioLoading] = useState(false);
  const [answerAudioError, setAnswerAudioError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [Pdf, setPdf] = useState<{
    Document: React.ComponentType<any>;
    Page: React.ComponentType<any>;
  } | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const lastAudioSave = useRef(-1);
  const audioChunksRef = useRef<number[]>([]);
  const audioChunkIndexRef = useRef(0);
  const audioPageRef = useRef<number | null>(null);
  const audioRequestId = useRef(0);
  const answerRequestId = useRef(0);
  const audioSource = useRef<"book" | "answer" | null>(null);
  const bookAudioSnapshot = useRef<BookAudioSnapshot | null>(null);
  const answerAudioUrl = useRef<string | null>(null);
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
      if (text.length > 0) {
        setSelection(text.slice(0, 10000));
        setExplanation("");
        setExplanationSaved(false);
      }
    };
    document.addEventListener("mouseup", onSelect);
    return () => document.removeEventListener("mouseup", onSelect);
  }, []);

  useEffect(() => {
    if (!playing || audioSource.current !== "book" || audioPageNumber === null || audioPageNumber === page) return;
    void startPageNarration(page);
  }, [page, playing, audioPageNumber]);
  useEffect(() => () => {
    audio.current?.pause();
    if (answerAudioUrl.current) URL.revokeObjectURL(answerAudioUrl.current);
  }, []);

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
        setExplanationSaved(false);
        setExplanation(
          "Demo explanation: this passage connects the chapter’s central idea to its surrounding context. Connect the backend to generate a source-grounded explanation.",
        );
      } else {
        const result = await explainPassage(book, chapterIndex, selection);
        setExplanationSaved(false);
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
    try {
      await saveExplanationToStore(book, chapterIndex, selection, explanation);
      setExplanationSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save explanation");
    }
  };
  const ask = async () => {
    const q = question.trim();
    if (!q || !book) return;
    answerRequestId.current += 1;
    setAnswerAudioLoading(false);
    pauseBookForQuestion();
    if (audioSource.current === "answer") {
      audio.current?.pause();
      audioSource.current = bookAudioSnapshot.current ? "book" : null;
      setPlaying(false);
    }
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
  const pauseBookForQuestion = () => {
    const element = audio.current;
    if (!element || audioSource.current !== "book") return;
    if (audioPageRef.current !== null && element.currentSrc) {
      bookAudioSnapshot.current = {
        src: element.currentSrc,
        time: element.currentTime,
        pageNumber: audioPageRef.current,
        chunkIndex: audioChunkIndexRef.current,
        chunks: [...audioChunksRef.current],
      };
    }
    element.pause();
    const locatorPage = audioPageRef.current;
    if (locatorPage !== null && !demo) {
      void saveListeningPosition(book.id, chapterForPage(book, locatorPage), element.currentTime, locatorPage, audioChunkIndexRef.current).catch(() => {});
    }
    setPlaying(false);
  };
  const playAnswer = async (text: string) => {
    const element = audio.current;
    if (!element || !book) return;
    setAnswerAudioLoading(true);
    const requestId = ++answerRequestId.current;
    setAnswerAudioError("");
    pauseBookForQuestion();
    if (audioSource.current === "answer") {
      element.pause();
      setPlaying(false);
    }
    try {
      const url = demo
        ? null
        : await answerAudio(book, chapterIndex, text);
      if (requestId !== answerRequestId.current) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (!url) throw new Error("Connect the backend to listen to AI answers.");
      if (answerAudioUrl.current) URL.revokeObjectURL(answerAudioUrl.current);
      answerAudioUrl.current = url;
      audioSource.current = "answer";
      element.src = url;
      element.load();
      await element.play();
      setPlaying(true);
    } catch (e) {
      if (requestId !== answerRequestId.current) return;
      audioSource.current = bookAudioSnapshot.current ? "book" : null;
      setAnswerAudioError(e instanceof Error ? e.message : "Answer audio could not start");
      setPlaying(false);
    } finally {
      if (requestId === answerRequestId.current) setAnswerAudioLoading(false);
    }
  };
  const continueListening = async () => {
    const snapshot = bookAudioSnapshot.current;
    const element = audio.current;
    if (!snapshot || !element) return;
    answerRequestId.current += 1;
    setAnswerAudioLoading(false);
    audioSource.current = "book";
    audioChunksRef.current = snapshot.chunks;
    audioChunkIndexRef.current = snapshot.chunkIndex;
    audioPageRef.current = snapshot.pageNumber;
    setAudioChunks(snapshot.chunks);
    setAudioChunkIndex(snapshot.chunkIndex);
    setAudioPageNumber(snapshot.pageNumber);
    setPage(snapshot.pageNumber);
    setAudioTime(snapshot.time);
    lastAudioSave.current = snapshot.time;
    if (element.src !== snapshot.src) {
      element.src = snapshot.src;
      element.load();
    }
    element.currentTime = snapshot.time;
    try {
      await element.play();
      bookAudioSnapshot.current = null;
      setPlaying(true);
      setAnswerAudioError("");
    } catch (e) {
      setAnswerAudioError(e instanceof Error ? e.message : "Book narration could not resume");
    }
  };
  const stopAnswerAudio = () => {
    answerRequestId.current += 1;
    setAnswerAudioLoading(false);
    if (audioSource.current !== "answer") return;
    audio.current?.pause();
    audioSource.current = null;
    setPlaying(false);
  };
  const playPageChunk = async (pageNumber: number, chunks: number[], index: number, offset = 0) => {
    const element = audio.current;
    const segment = chunks[index];
    if (!element || segment === undefined) {
      setPlaying(false);
      return;
    }
    audioChunksRef.current = chunks;
    audioChunkIndexRef.current = index;
    audioPageRef.current = pageNumber;
    audioSource.current = "book";
    setAudioChunks(chunks);
    setAudioChunkIndex(index);
    setAudioPageNumber(pageNumber);
    setAudioTime(offset);
    lastAudioSave.current = offset;
    element.src = pageAudioUrl(book.id, pageNumber, segment);
    element.playbackRate = playbackRate;
    element.load();
    if (offset > 0) {
      await new Promise<void>((resolve, reject) => {
        const onReady = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error("The saved narration segment could not be loaded.")); };
        const cleanup = () => {
          element.removeEventListener("loadedmetadata", onReady);
          element.removeEventListener("error", onError);
        };
        element.addEventListener("loadedmetadata", onReady, { once: true });
        element.addEventListener("error", onError, { once: true });
        if (element.readyState >= 1) onReady();
      });
      element.currentTime = Number.isFinite(element.duration)
        ? Math.min(offset, Math.max(0, element.duration - 0.1))
        : offset;
    }
    await element.play();
    if (!demo) {
      void saveListeningPosition(book.id, chapterForPage(book, pageNumber), offset, pageNumber, index).catch(() => {});
    }
    setPlaying(true);
  };

  const startPageNarration = async (pageNumber: number, chunkIndex = 0, offset = 0) => {
    if (demo) {
      setAudioError("Connect the backend to prepare narration.");
      return;
    }
    // Stop the current page immediately while the next page is prepared.
    audio.current?.pause();
    setPlaying(false);
    const requestId = ++audioRequestId.current;
    setAudioPreparing(true);
    setAudioError("");
    try {
      const result = await preparePageAudio(book.id, pageNumber);
      if (requestId !== audioRequestId.current) return;
      if (result.total_chunks === 0)
        throw new Error(`Page ${pageNumber} does not contain readable text for narration.`);
      const chunks = Array.from({ length: result.total_chunks }, (_, index) => index);
      if (chunkIndex >= chunks.length) throw new Error("The saved narration segment no longer exists.");
      await playPageChunk(pageNumber, chunks, chunkIndex, offset);
      setAudioPreparing(false);
      setAudioError("");
    } catch (e) {
      if (requestId !== audioRequestId.current) return;
      setAudioPreparing(false);
      setPlaying(false);
      setAudioError(e instanceof Error ? e.message : "Narration could not start");
    }
  };

  const startListening = async () => {
    setAudioError("");
    if (audioSource.current === "book" && audioPageRef.current === page && audio.current?.src) {
      if (!playing) {
        try {
          await audio.current.play();
          setPlaying(true);
        } catch (e) {
          setAudioError(e instanceof Error ? e.message : "Narration could not resume");
        }
      }
      return;
    }
    await startPageNarration(page);
  };
  const resumeSavedListening = async () => {
    const savedPage = book.listen.pageNumber;
    if (!savedPage || savedPage > book.totalPages) return;
    if (savedPage !== page) setPage(savedPage);
    await startPageNarration(savedPage, book.listen.segmentIndex ?? 0, book.listen.position);
  };
  const cancelNarrationPreparation = () => {
    audioRequestId.current += 1;
    audio.current?.pause();
    setAudioPreparing(false);
    setPlaying(false);
  };

  const moveChapter = (direction: -1 | 1) => {
    const nextIndex = chapterIndex + direction;
    const nextChapter = book.chapters[nextIndex];
    if (nextChapter) setPage(nextChapter.start);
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
      const locatorPage = audioPageRef.current;
      if (audioSource.current === "book" && locatorPage !== null && !demo) {
        void saveListeningPosition(book.id, chapterForPage(book, locatorPage), audio.current.currentTime, locatorPage, audioChunkIndexRef.current).catch(() => {});
      }
      setPlaying(false);
    } else {
      try {
        if (bookAudioSnapshot.current && audioSource.current !== "book") {
          await continueListening();
          return;
        }
        if (audioSource.current !== "book" || audioPageRef.current !== page) {
          await startPageNarration(page);
          return;
        }
        await audio.current.play();
        setPlaying(true);
      } catch (e) {
        setAudioError(e instanceof Error ? e.message : "Playback failed");
      }
    }
  };

  const hasAudioForCurrentPage = audioSource.current === "book" && audioPageNumber === page;

  return (
    <div className={`mx-auto max-w-7xl px-5 py-6 lg:px-8 ${audioSource.current === "book" && audioPageNumber !== null && !listening ? "pb-28" : ""}`}>
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/library">
            <ArrowLeft className="mr-1 h-4 w-4" />
            Library
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-serif">{book.title}</span>
        <select aria-label="Select chapter" value={chapterIndex} onChange={(event) => {const selected=book.chapters[Number(event.target.value)];if(selected)setPage(selected.start);}} className="max-w-48 truncate rounded border bg-background px-2 py-1 text-sm">
          {book.chapters.map((item, index) => <option key={item.id ?? item.title} value={index}>{item.title}</option>)}
        </select>
        <span className="flex-1" />
        <Button
          variant={audioSource.current === "book" && playing ? "secondary" : "outline"}
          size="sm"
          disabled={audioSource.current === "answer" || audioPreparing}
          onClick={() => hasAudioForCurrentPage ? void togglePlay() : void startListening()}
        >
          <Headphones className="mr-2 h-4 w-4" />
          {hasAudioForCurrentPage ? (playing ? "Pause audio" : "Resume audio") : "Listen along"}
        </Button>
        {book.listen.pageNumber !== undefined && (
          <Button variant="ghost" size="sm" disabled={audioPreparing || audioSource.current === "answer"} onClick={() => void resumeSavedListening()}>
            Resume saved audio · p. {book.listen.pageNumber}
          </Button>
        )}
      </div>
      <audio
        ref={audio}
        preload="auto"
        onTimeUpdate={() => {
          const seconds = audio.current?.currentTime ?? 0;
          setAudioTime(seconds);
          if (audioSource.current === "book" && !demo && Math.floor(seconds) !== Math.floor(lastAudioSave.current)) {
            lastAudioSave.current = seconds;
            const locatorPage = audioPageRef.current;
            if (locatorPage !== null) void saveListeningPosition(book.id, chapterForPage(book, locatorPage), seconds, locatorPage, audioChunkIndexRef.current).catch(() => {});
          }
        }}
        onEnded={() => {
          if (audioSource.current === "answer") {
            audioSource.current = null;
            setPlaying(false);
          } else {
            void advanceAudioChunk();
          }
        }}
        onError={() => {
          if (playing) {
            setPlaying(false);
            if (audioSource.current === "answer") setAnswerAudioError("Answer audio could not be loaded.");
            else setAudioError("This narration segment could not be loaded.");
          }
        }}
        className="hidden"
      />
      {audioPreparing && (
        <div role="status" className="my-3 flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span className="flex-1">Preparing narration for page {page}…</span>
          <Button variant="ghost" size="sm" onClick={cancelNarrationPreparation}>Cancel</Button>
        </div>
      )}
      {audioError && !listening && (
        <div role="alert" className="my-3 flex items-center gap-3 rounded-lg border border-destructive/30 bg-card px-4 py-3 text-sm">
          <span className="flex-1 text-destructive">{audioError}</span>
          {audioPageNumber !== null && <Button variant="outline" size="sm" onClick={() => void startPageNarration(audioPageNumber, audioChunkIndexRef.current, audio.current?.currentTime ?? 0)}>Retry</Button>}
        </div>
      )}
      {listening ? (
        <section className="mx-auto max-w-xl py-16 text-center">
          <div className="mx-auto mb-6 grid h-36 w-36 place-items-center rounded-full bg-primary/10 text-primary">
            <Volume2 className={`h-12 w-12 ${playing ? "animate-pulse motion-reduce:animate-none" : ""}`} />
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
                Back to page
            </Button>
            <Button onClick={togglePlay}>{playing ? "Pause" : "Play"}</Button>
            <Button variant="outline" onClick={() => { if (audio.current) audio.current.currentTime = Math.max(0, audio.current.currentTime - 15); }}>-15 sec</Button>
            <Button variant="outline" onClick={() => { if (audio.current) audio.current.currentTime = Math.min(audio.current.duration || Infinity, audio.current.currentTime + 15); }}>+15 sec</Button>
            <label className="flex items-center gap-2 text-xs">Speed<select aria-label="Playback speed" value={playbackRate} onChange={e => {const rate=Number(e.target.value);setPlaybackRate(rate);if(audio.current)audio.current.playbackRate=rate;}} className="rounded border bg-background px-2 py-1"><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>
            <Button variant="outline" disabled={chapterIndex <= 0} onClick={() => moveChapter(-1)}>Previous chapter</Button>
            <Button variant="outline" disabled={chapterIndex >= book.chapters.length - 1} onClick={() => moveChapter(1)}>Next chapter</Button>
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
              <label className="flex items-center gap-1 text-sm">Page <input aria-label="Jump to page" type="number" min={1} max={book.totalPages} value={page} onChange={(event) => {const next=Number(event.target.value);if(Number.isInteger(next)&&next>=1&&next<=book.totalPages)setPage(next);}} className="w-16 rounded border bg-background px-2 py-1"/> of {book.totalPages}</label>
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
                    <Button size="sm" variant="outline" onClick={saveExplanation} disabled={explanationSaved}>
                      {explanationSaved ? "Saved" : "Save explanation"}
                    </Button>
                  )}
                </div>
                {explanation && (
                  <>
                    <p className="mt-3 text-sm">{explanation}</p>
                    {explanationSaved && <p className="mt-1 text-xs text-muted-foreground">Saved to this chapter’s insights.</p>}
                  </>
                )}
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
                  <div key={i} className={`rounded p-3 text-sm ${m.role === "user" ? "bg-muted" : "bg-primary/5"}`}>
                    <p>{m.content}</p>
                    {m.role === "assistant" && <Button variant="ghost" size="sm" className="mt-2" disabled={answerAudioLoading} onClick={() => void playAnswer(m.content)}>{answerAudioLoading ? "Preparing audio…" : "Listen"}</Button>}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onFocus={pauseBookForQuestion}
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
              {answerAudioError && <p role="alert" className="mt-2 text-xs text-destructive">{answerAudioError}</p>}
              {audioSource.current === "answer" && <Button variant="outline" size="sm" className="mt-2" onClick={stopAnswerAudio}>Stop answer audio</Button>}
              {bookAudioSnapshot.current && audioSource.current !== "answer" && !answerAudioLoading && <Button className="mt-2" onClick={() => void continueListening()}>Continue listening</Button>}
            </div>
          </aside>
        </div>
      )}
      {audioSource.current === "book" && audioPageNumber !== null && !listening && !answerAudioLoading && (
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-3xl items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur">
          <span className="min-w-0 flex-1 truncate text-sm">Playing · {book.title}</span>
          <span className="text-xs tabular-nums text-muted-foreground">{formatTime(audioTime)}</span>
          <input aria-label="Narration position" type="range" min="0" max={Math.max(audio.current?.duration || audioTime + 1, 1)} value={Math.min(audioTime, audio.current?.duration || audioTime + 1)} onChange={event => {const seconds=Number(event.target.value);if(audio.current)audio.current.currentTime=seconds;setAudioTime(seconds);}} className="w-24 accent-primary sm:w-40" />
          <Button size="sm" variant="outline" onClick={() => {if(audio.current)audio.current.currentTime=Math.max(0,audio.current.currentTime-15);}}>−15</Button>
          <Button size="sm" onClick={() => void togglePlay()}>{playing ? "Pause" : "Play"}</Button>
          <Button size="sm" variant="outline" onClick={() => {if(audio.current)audio.current.currentTime=Math.min(audio.current.duration||Infinity,audio.current.currentTime+15);}}>+15</Button>
          <select aria-label="Playback speed" value={playbackRate} onChange={event=>{const rate=Number(event.target.value);setPlaybackRate(rate);if(audio.current)audio.current.playbackRate=rate;}} className="rounded border bg-background px-2 py-1 text-xs"><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>
          <Button size="sm" variant="outline" onClick={() => setListening(true)}>Open Listening</Button>
        </div>
      )}
    </div>
  );
}
