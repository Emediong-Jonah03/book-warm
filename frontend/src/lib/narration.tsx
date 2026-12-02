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
import { chapterDuration, type Book } from "./books";
import { answerAudio, chapterAudioUrl, prepareChapterAudio } from "./api";
import { useStore } from "./store";

export type NarrationStatus = "idle" | "loading" | "playing" | "paused" | "ended" | "error";
export type AnswerPlayback = {
  id: string;
  status: "loading" | "playing" | "done" | "error";
  demo: boolean;
  error?: string;
};
export type NarrationState = {
  bookId: string | null;
  chapter: number;
  status: NarrationStatus;
  position: number;
  duration: number;
  rate: number;
  demo: boolean;
  error: string;
  /** Exact offset captured when narration was paused for a question. Only continueListening clears it. */
  held: { position: number; segment: number } | null;
  answer: AnswerPlayback | null;
};
export type NarrationApi = NarrationState & {
  start: (book: Book, chapter: number, opts?: { at?: number; autoplay?: boolean }) => Promise<void>;
  play: () => Promise<void>;
  pause: () => void;
  toggle: () => Promise<void>;
  seek: (seconds: number) => void;
  skip: (delta: number) => void;
  setRate: (rate: number) => void;
  changeChapter: (book: Book, delta: number) => Promise<void>;
  holdForQuestion: () => void;
  continueListening: () => Promise<void>;
  playAnswer: (id: string, book: Book, chapter: number, text: string) => Promise<void>;
  stopAnswer: () => void;
};

export const RATES = [0.75, 1, 1.25, 1.5, 2];
const TICK = 0.25;
const initial: NarrationState = {
  bookId: null,
  chapter: 0,
  status: "idle",
  position: 0,
  duration: 0,
  rate: 1,
  demo: true,
  error: "",
  held: null,
  answer: null,
};

const Ctx = createContext<NarrationApi | null>(null);

/** Owns the app's single book-narration audio element and a separate answer-audio element. */
export function NarrationProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const [state, setState] = useState<NarrationState>(initial);
  const ref = useRef(state);
  const set = useCallback((patch: Partial<NarrationState>) => {
    ref.current = { ...ref.current, ...patch };
    setState(ref.current);
  }, []);
  const bookAudio = useRef<HTMLAudioElement | null>(null);
  const answerEl = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const answerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answerToken = useRef("");
  const book = useRef<Book | null>(null);
  const seg = useRef<{ chapterId: string; chunks: number[]; index: number; total: number }>({
    chapterId: "",
    chunks: [],
    index: 0,
    total: 0,
  });
  const pendingSeek = useRef<number | null>(null);
  const lastSave = useRef(0);
  const saveRef = useRef(store.saveListeningPosition);
  saveRef.current = store.saveListeningPosition;

  const persist = useCallback((force = false) => {
    const s = ref.current;
    if (!s.bookId) return;
    const now = Date.now();
    if (!force && now - lastSave.current < 5000) return;
    lastSave.current = now;
    void saveRef.current(s.bookId, s.chapter, s.position).catch(() => {});
  }, []);

  const stopTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  const startTimer = useCallback(() => {
    stopTimer();
    timer.current = setInterval(() => {
      const s = ref.current;
      const next = Math.min(s.duration, s.position + TICK * s.rate);
      if (next >= s.duration) {
        stopTimer();
        set({ position: s.duration, status: "ended" });
        persist(true);
        return;
      }
      set({ position: next });
      persist();
    }, TICK * 1000);
  }, [set, persist]);

  const loadSegment = useCallback(
    (index: number, autoplay: boolean) => {
      const el = bookAudio.current;
      const chunk = seg.current.chunks[index];
      if (!el || chunk === undefined) return;
      seg.current.index = index;
      el.src = chapterAudioUrl(seg.current.chapterId, chunk);
      el.playbackRate = ref.current.rate;
      if (autoplay)
        void el
          .play()
          .catch((e: unknown) =>
            set({ status: "error", error: e instanceof Error ? e.message : "Playback failed" }),
          );
    },
    [set],
  );

  const getBookAudio = useCallback(() => {
    if (bookAudio.current) return bookAudio.current;
    const el = new Audio();
    el.preload = "auto";
    el.addEventListener("loadedmetadata", () => {
      set({ duration: Number.isFinite(el.duration) ? el.duration : 0 });
      if (pendingSeek.current !== null) {
        el.currentTime = pendingSeek.current;
        pendingSeek.current = null;
      }
      el.playbackRate = ref.current.rate;
    });
    el.addEventListener("timeupdate", () => {
      set({ position: el.currentTime });
      persist();
    });
    el.addEventListener("play", () => set({ status: "playing", error: "" }));
    el.addEventListener("pause", () => {
      if (ref.current.status === "playing") set({ status: "paused" });
      persist(true);
    });
    el.addEventListener("error", () => {
      if (el.src) set({ status: "error", error: "Narration could not be played." });
    });
    el.addEventListener("ended", () => {
      const next = seg.current.index + 1;
      if (next < seg.current.chunks.length) {
        loadSegment(next, true);
        return;
      }
      if (next < seg.current.total) {
        set({ status: "loading" });
        const poll = async () => {
          try {
            const r = await prepareChapterAudio(seg.current.chapterId);
            seg.current.chunks = r.available_chunks;
            if (next < r.available_chunks.length) loadSegment(next, true);
            else retry.current = setTimeout(() => void poll(), 3000);
          } catch {
            set({ status: "error", error: "Narration stopped: the next part is not available." });
          }
        };
        void poll();
        return;
      }
      set({ status: "ended" });
      persist(true);
    });
    bookAudio.current = el;
    return el;
  }, [set, persist, loadSegment]);

  const stopAnswer = useCallback(() => {
    answerToken.current = "";
    if (answerTimer.current) clearTimeout(answerTimer.current);
    answerTimer.current = null;
    const el = answerEl.current;
    if (el) {
      el.pause();
      el.removeAttribute("src");
    }
    const a = ref.current.answer;
    if (a && (a.status === "playing" || a.status === "loading"))
      set({ answer: { ...a, status: "done" } });
  }, [set]);

  const pauseBook = useCallback(() => {
    stopTimer();
    bookAudio.current?.pause();
    if (ref.current.status === "playing" || ref.current.status === "loading")
      set({ status: "paused" });
    persist(true);
  }, [set, persist]);

  const start = useCallback<NarrationApi["start"]>(
    async (b, chapter, opts = {}) => {
      const autoplay = opts.autoplay ?? true;
      stopAnswer();
      pauseBook();
      if (retry.current) clearTimeout(retry.current);
      book.current = b;
      const ch = b.chapters[chapter];
      const demo = !b.backend;
      const at = Math.max(0, opts.at ?? 0);
      set({
        bookId: b.id,
        chapter,
        position: at,
        status: "loading",
        error: "",
        demo,
        held: null,
        answer: null,
        duration: demo && ch ? chapterDuration(ch) : 0,
      });
      if (demo) {
        set({ status: autoplay ? "playing" : "paused" });
        if (autoplay) startTimer();
        return;
      }
      const el = getBookAudio();
      if (!ch?.id) {
        set({ status: "error", error: "This chapter can't be narrated yet." });
        return;
      }
      const chapterId = ch.id;
      const attempt = async (tries: number): Promise<void> => {
        try {
          const r = await prepareChapterAudio(chapterId);
          if (ref.current.bookId !== b.id || ref.current.chapter !== chapter) return;
          if (r.available_chunks.length === 0) {
            if (tries > 40) {
              set({
                status: "error",
                error: "Narration is taking too long to prepare. Try again later.",
              });
              return;
            }
            retry.current = setTimeout(() => void attempt(tries + 1), 3000);
            return;
          }
          seg.current = { chapterId, chunks: r.available_chunks, index: 0, total: r.total_chunks };
          pendingSeek.current = at > 0 ? at : null;
          set({ status: autoplay ? "loading" : "paused" });
          loadSegment(0, autoplay);
          void el;
        } catch (e) {
          set({
            status: "error",
            error: e instanceof Error ? e.message : "Narration could not start.",
          });
        }
      };
      await attempt(0);
    },
    [set, stopAnswer, pauseBook, startTimer, getBookAudio, loadSegment],
  );

  const resumeBook = useCallback(async () => {
    const s = ref.current;
    if (!s.bookId) return;
    stopAnswer();
    if (s.demo) {
      if (s.status === "ended") set({ position: 0 });
      set({ status: "playing" });
      startTimer();
      return;
    }
    const el = bookAudio.current;
    if (!el || !el.src) {
      if (book.current) await start(book.current, s.chapter, { at: s.position });
      return;
    }
    if (s.status === "ended") loadSegment(0, false);
    try {
      el.playbackRate = s.rate;
      await el.play();
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : "Playback failed" });
    }
  }, [set, stopAnswer, startTimer, start, loadSegment]);

  const seek = useCallback(
    (seconds: number) => {
      const s = ref.current;
      const t = Math.max(0, Math.min(s.duration || seconds, seconds));
      if (!s.demo && bookAudio.current) bookAudio.current.currentTime = t;
      set({ position: t, ...(s.status === "ended" ? { status: "paused" as const } : {}) });
    },
    [set],
  );

  const continueListening = useCallback(async () => {
    const held = ref.current.held;
    stopAnswer();
    if (held) {
      if (!ref.current.demo && seg.current.index !== held.segment) {
        pendingSeek.current = held.position;
        loadSegment(held.segment, false);
      } else seek(held.position);
      set({ held: null });
    }
    await resumeBook();
  }, [stopAnswer, seek, set, resumeBook, loadSegment]);

  const holdForQuestion = useCallback(() => {
    const s = ref.current;
    if (s.status !== "playing" && s.status !== "loading") return;
    const position = !s.demo && bookAudio.current ? bookAudio.current.currentTime : s.position;
    pauseBook();
    set({ held: { position, segment: seg.current.index }, position });
  }, [pauseBook, set]);

  const playAnswer = useCallback<NarrationApi["playAnswer"]>(
    async (id, b, chapter, text) => {
      holdForQuestion();
      pauseBook();
      stopAnswer();
      const token = `${id}:${Date.now()}`;
      answerToken.current = token;
      const demo = !b.backend;
      set({ answer: { id, status: demo ? "playing" : "loading", demo } });
      if (demo) {
        const secs = Math.min(12, Math.max(3, text.split(/\s+/).length / 3));
        answerTimer.current = setTimeout(() => {
          if (answerToken.current === token) set({ answer: { id, status: "done", demo } });
        }, secs * 1000);
        return;
      }
      try {
        const url = await answerAudio(b, chapter, text);
        if (answerToken.current !== token) {
          URL.revokeObjectURL(url);
          return;
        }
        if (!answerEl.current) answerEl.current = new Audio();
        const el = answerEl.current;
        el.onended = () => {
          URL.revokeObjectURL(url);
          if (answerToken.current === token) set({ answer: { id, status: "done", demo } });
        };
        el.src = url;
        bookAudio.current?.pause();
        await el.play();
        set({ answer: { id, status: "playing", demo } });
      } catch (e) {
        if (answerToken.current === token)
          set({
            answer: {
              id,
              status: "error",
              demo,
              error: e instanceof Error ? e.message : "Answer audio failed",
            },
          });
      }
    },
    [holdForQuestion, pauseBook, stopAnswer, set],
  );

  useEffect(
    () => () => {
      stopTimer();
      if (retry.current) clearTimeout(retry.current);
      if (answerTimer.current) clearTimeout(answerTimer.current);
      bookAudio.current?.pause();
      answerEl.current?.pause();
    },
    [],
  );
  useEffect(() => {
    if (ref.current.status === "idle") set({ rate: store.narrationRate });
  }, [store.narrationRate, set]);

  const value = useMemo<NarrationApi>(
    () => ({
      ...state,
      start,
      play: () => (ref.current.held ? continueListening() : resumeBook()),
      pause: pauseBook,
      toggle: () => {
        const st = ref.current.status;
        if (st === "playing" || st === "loading") {
          pauseBook();
          return Promise.resolve();
        }
        return ref.current.held ? continueListening() : resumeBook();
      },
      seek,
      skip: (d) => seek(ref.current.position + d),
      setRate: (rate) => {
        set({ rate });
        if (bookAudio.current) bookAudio.current.playbackRate = rate;
      },
      changeChapter: async (b, delta) => {
        const next = Math.max(0, Math.min(b.chapters.length - 1, ref.current.chapter + delta));
        if (next === ref.current.chapter && ref.current.bookId === b.id) return;
        const wasPlaying = ref.current.status === "playing";
        await start(b, next, { autoplay: wasPlaying });
      },
      holdForQuestion,
      continueListening,
      playAnswer,
      stopAnswer,
    }),
    [
      state,
      start,
      continueListening,
      resumeBook,
      pauseBook,
      seek,
      set,
      holdForQuestion,
      playAnswer,
      stopAnswer,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNarration() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useNarration outside NarrationProvider");
  return c;
}
