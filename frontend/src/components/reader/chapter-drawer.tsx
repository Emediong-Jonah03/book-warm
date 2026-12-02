import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Book } from "@/lib/books";

export function ChapterDrawer({
  book,
  open,
  onOpenChange,
  chapter,
  onGoTo,
}: {
  book: Book;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  chapter: number;
  onGoTo: (page: number) => void;
}) {
  const [jump, setJump] = useState("");
  const go = (p: number) => {
    onGoTo(p);
    onOpenChange(false);
  };
  const prev = book.chapters[chapter - 1];
  const next = book.chapters[chapter + 1];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="flex w-80 flex-col gap-0 p-0">
        <SheetHeader className="border-b border-border px-5 py-4 text-left">
          <SheetTitle className="font-serif text-lg font-normal">{book.title}</SheetTitle>
          <SheetDescription>
            {book.chapters.length} chapters · {book.totalPages} pages
          </SheetDescription>
        </SheetHeader>
        <nav aria-label="Chapters" className="min-h-0 flex-1 overflow-y-auto py-2">
          <ol>
            {book.chapters.map((c, i) => (
              <li key={`${c.title}-${i}`}>
                <button
                  type="button"
                  onClick={() => go(c.start)}
                  aria-current={i === chapter ? "true" : undefined}
                  className={`flex w-full items-baseline gap-3 border-l-2 px-5 py-2.5 text-left text-sm transition-colors hover:bg-accent/50 ${i === chapter ? "border-primary bg-accent/40 font-medium" : "border-transparent"}`}
                >
                  <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 font-serif">{c.title}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    p. {c.start}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className="space-y-3 border-t border-border p-4">
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={!prev}
              onClick={() => prev && go(prev.start)}
            >
              <ChevronLeft /> Previous chapter
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={!next}
              onClick={() => next && go(next.start)}
            >
              Next chapter <ChevronRight />
            </Button>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const p = Number(jump);
              if (p >= 1 && p <= book.totalPages) {
                go(Math.round(p));
                setJump("");
              }
            }}
          >
            <Input
              aria-label="Jump to page"
              type="number"
              min={1}
              max={book.totalPages}
              value={jump}
              onChange={(e) => setJump(e.target.value)}
              placeholder={`Page 1–${book.totalPages}`}
              className="h-8"
            />
            <Button size="sm" type="submit" variant="secondary">
              Go
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
