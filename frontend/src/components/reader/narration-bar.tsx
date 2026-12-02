import { Headphones, Loader2, Maximize2, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RATES, useNarration } from "@/lib/narration";
import { formatTime, type Book } from "@/lib/books";

export function SpeedMenu({ className }: { className?: string }) {
  const n = useNarration();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={className}
          aria-label={`Narration speed ${n.rate}×`}
        >
          {n.rate}×
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={String(n.rate)} onValueChange={(v) => n.setRate(Number(v))}>
          {RATES.map((r) => (
            <DropdownMenuRadioItem key={r} value={String(r)}>
              {r}×
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Compact inline player for Reading mode. Reads the shared narration controller; owns no audio. */
export function NarrationBar({
  book,
  pageChapter,
  onOpenListening,
}: {
  book: Book;
  pageChapter: number;
  onOpenListening: () => void;
}) {
  const n = useNarration();
  const mine = n.bookId === book.id;

  if (!mine || n.status === "idle") {
    const resume = book.listen.chapter === pageChapter && book.listen.position > 0;
    return (
      <div className="flex items-center justify-center gap-3 border-t border-border bg-background/95 px-4 py-2.5">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void n.start(book, pageChapter, { at: resume ? book.listen.position : 0 })}
        >
          <Headphones />{" "}
          {resume
            ? `Resume narration at ${formatTime(book.listen.position)}`
            : "Listen to this chapter"}
        </Button>
        {!book.backend && (
          <span className="text-xs text-muted-foreground">
            Demo · simulated narration, no sound
          </span>
        )}
      </div>
    );
  }

  const playing = n.status === "playing";
  const busy = n.status === "loading";
  const ch = book.chapters[n.chapter];
  const playLabel = n.held ? "Continue listening" : playing ? "Pause narration" : "Play narration";
  return (
    <div role="region" aria-label="Narration" className="border-t border-border bg-background/95">
      {n.held && n.answer?.status !== "playing" && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-border px-4 py-1.5 text-sm">
          <span className="text-muted-foreground">
            Narration paused for your question at {formatTime(n.held.position)}
          </span>
          <Button size="sm" onClick={() => void n.continueListening()}>
            <Play /> Continue Listening
          </Button>
        </div>
      )}
      <div className="flex items-center gap-1 px-3 py-1.5 sm:gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Back 15 seconds"
          onClick={() => n.skip(-15)}
        >
          <RotateCcw />
        </Button>
        <Button
          size="icon"
          className="rounded-full"
          aria-label={playLabel}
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
        <div className="hidden min-w-0 max-w-48 flex-col md:flex">
          <span className="truncate text-xs font-medium">{ch?.title ?? "Narration"}</span>
          <span className="truncate text-[11px] text-muted-foreground">
            {n.status === "error"
              ? n.error
              : busy
                ? "Preparing narration…"
                : n.demo
                  ? "Demo · simulated, no sound"
                  : `Chapter ${n.chapter + 1}`}
          </span>
        </div>
        <span className="ml-1 w-10 text-right text-xs tabular-nums text-muted-foreground">
          {formatTime(n.position)}
        </span>
        <Slider
          aria-label="Narration position"
          className="mx-2 min-w-16 flex-1"
          min={0}
          max={Math.max(1, n.duration)}
          step={1}
          value={[Math.min(n.position, n.duration || n.position)]}
          onValueChange={(v) => n.seek(v[0] ?? 0)}
        />
        <span className="w-10 text-xs tabular-nums text-muted-foreground">
          {n.duration ? formatTime(n.duration) : "–:––"}
        </span>
        <SpeedMenu />
        <Button
          variant="ghost"
          size="sm"
          onClick={onOpenListening}
          aria-label="Open Listening mode"
        >
          <Maximize2 />
          <span className="hidden sm:inline">Listening</span>
        </Button>
      </div>
      {n.status === "error" && (
        <p role="alert" className="px-4 pb-2 text-center text-xs text-destructive md:hidden">
          {n.error}
        </p>
      )}
    </div>
  );
}
