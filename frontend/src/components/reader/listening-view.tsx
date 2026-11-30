import {
  ArrowLeft,
  Loader2,
  MessageCircleQuestion,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useNarration } from "@/lib/narration";
import { formatTime, type Book } from "@/lib/books";
import { SpeedMenu } from "./narration-bar";
import { AskPanel, type AskMessage } from "./ask-panel";

/** Distraction-free listening. No PDF, no captions. Uses the shared narration controller only. */
export function ListeningView({
  book,
  onBack,
  askOpen,
  setAskOpen,
  messages,
  setMessages,
}: {
  book: Book;
  onBack: () => void;
  askOpen: boolean;
  setAskOpen: (o: boolean) => void;
  messages: AskMessage[];
  setMessages: (fn: (m: AskMessage[]) => AskMessage[]) => void;
}) {
  const n = useNarration();
  const ch = book.chapters[n.chapter];
  const playing = n.status === "playing";
  const busy = n.status === "loading";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Listening mode"
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      <div className="flex items-center gap-2 px-5 py-4">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft /> Back to page
        </Button>
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            n.holdForQuestion();
            setAskOpen(true);
          }}
        >
          <MessageCircleQuestion /> Ask about this
        </Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-16 text-center">
        <div
          className={`relative grid h-52 w-52 place-items-center ${playing ? "orb-playing" : ""}`}
          aria-hidden="true"
        >
          <span className="orb-ring absolute inset-6 rounded-full" />
          <span className="orb-ring delay absolute inset-6 rounded-full" />
          <span className="orb-core h-36 w-36 rounded-full" />
        </div>
        <p className="mt-12 text-xs uppercase tracking-[.2em] text-muted-foreground">
          Chapter {n.chapter + 1} of {book.chapters.length}
        </p>
        <h1 className="mt-2 text-3xl sm:text-4xl">{ch?.title}</h1>
        <p className="mt-1 text-muted-foreground">{book.title}</p>
        <p className="mt-2 h-5 text-xs text-muted-foreground" aria-live="polite">
          {n.status === "error" ? (
            <span className="text-destructive">{n.error}</span>
          ) : n.held ? (
            `Paused for your question at ${formatTime(n.held.position)}`
          ) : busy ? (
            "Preparing narration…"
          ) : n.demo ? (
            "Demo · simulated narration, no sound"
          ) : (
            ""
          )}
        </p>
        <div className="mt-8 flex w-full max-w-md items-center gap-3">
          <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
            {formatTime(n.position)}
          </span>
          <Slider
            aria-label="Narration position"
            min={0}
            max={Math.max(1, n.duration)}
            step={1}
            value={[Math.min(n.position, n.duration || n.position)]}
            onValueChange={(v) => n.seek(v[0] ?? 0)}
          />
          <span className="w-10 text-xs tabular-nums text-muted-foreground">
            {n.duration ? formatTime(n.duration) : "–:––"}
          </span>
        </div>
        <div className="mt-6 flex items-center gap-2 sm:gap-4">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous chapter"
            disabled={n.chapter <= 0}
            onClick={() => void n.changeChapter(book, -1)}
          >
            <SkipBack />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back 15 seconds"
            onClick={() => n.skip(-15)}
          >
            <RotateCcw />
          </Button>
          <Button
            className="h-16 w-16 rounded-full [&_svg]:size-6"
            aria-label={
              n.held ? "Continue listening" : playing ? "Pause narration" : "Play narration"
            }
            onClick={() => void n.toggle()}
          >
            {busy ? <Loader2 className="animate-spin" /> : playing ? <Pause /> : <Play />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Forward 15 seconds"
            onClick={() => n.skip(15)}
          >
            <RotateCw />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next chapter"
            disabled={n.chapter >= book.chapters.length - 1}
            onClick={() => void n.changeChapter(book, 1)}
          >
            <SkipForward />
          </Button>
        </div>
        <SpeedMenu className="mt-4" />
        {n.held && n.answer?.status !== "playing" && n.answer?.status !== "loading" && (
          <Button className="mt-4" variant="outline" onClick={() => void n.continueListening()}>
            <Play /> Continue Listening
          </Button>
        )}
      </div>
      <Sheet open={askOpen} onOpenChange={setAskOpen}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-serif font-normal">Ask about this chapter</SheetTitle>
            <SheetDescription>
              Narration stays paused until you choose Continue Listening.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1">
            <AskPanel
              book={book}
              chapter={n.chapter}
              messages={messages}
              setMessages={setMessages}
              passage=""
              clearPassage={() => {}}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
