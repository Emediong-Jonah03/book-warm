import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, FileText, FolderOpen, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { useStore } from "@/lib/store";
import type { Book } from "@/lib/books";
import { importPdf } from "@/lib/api";

const STEPS = [
  "Copying into your Book Warm folder",
  "Reading pages",
  "Detecting chapters",
  "Preparing your book",
];
type Phase =
  | { kind: "idle" }
  | { kind: "error"; msg: string }
  | { kind: "working"; file: string; pct: number }
  | { kind: "uploading"; file: string }
  | { kind: "ready"; book: Book };

function titleFromFile(name: string) {
  return (
    name
      .replace(/\.pdf$/i, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim() || "Untitled Book"
  );
}

export function AddBookDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const { addBook, source } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (phase.kind !== "working") return;
    if (phase.pct >= 100) {
      const title = titleFromFile(phase.file);
      const names = ["Opening", "The Middle Distance", "Turning Point", "Afterward", "Notes"];
      let p = 1;
      const chapters = names.map((t) => {
        const c = { title: t, start: p, end: p + 13 };
        p += 14;
        return c;
      });
      const book: Book = {
        id: `${title.toLowerCase().replace(/\s+/g, "-")}-${Date.now().toString(36)}`,
        title,
        chapters,
        totalPages: p - 1,
        currentPage: 1,
        cover: Math.floor(Math.random() * 6) + 1,
        lastOpened: Date.now(),
        fileName: phase.file,
        listen: { chapter: 0, position: 0 },
      };
      addBook(book);
      setPhase({ kind: "ready", book });
      return;
    }
    const t = setTimeout(
      () => setPhase({ ...phase, pct: Math.min(100, phase.pct + 4 + Math.random() * 6) }),
      120,
    );
    return () => clearTimeout(t);
  }, [phase, addBook]);

  const start = (file: File) => {
    if (!/\.pdf$/i.test(file.name)) {
      setPhase({
        kind: "error",
        msg: `“${file.name}” isn't a PDF. Book Warm can only add PDF files.`,
      });
      return;
    }
    if (source === "backend") {
      setPhase({ kind: "uploading", file: file.name });
      void importPdf(file)
        .then((book) => {
          addBook(book);
          setPhase({ kind: "ready", book });
        })
        .catch((error: unknown) => {
          setPhase({
            kind: "error",
            msg: error instanceof Error ? error.message : "The PDF could not be imported.",
          });
        });
      return;
    }
    setPhase({ kind: "working", file: file.name, pct: 0 });
  };
  const step =
    phase.kind === "working" ? Math.min(STEPS.length - 1, Math.floor(phase.pct / 25)) : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o && phase.kind !== "working") setPhase({ kind: "idle" });
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus /> Add Book
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl font-normal">Add a book</DialogTitle>
          <DialogDescription>
            Choose a PDF. Book Warm keeps a managed copy on this device. Nothing is sent to cloud
            storage.
          </DialogDescription>
        </DialogHeader>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          data-testid="pdf-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) start(f);
            e.target.value = "";
          }}
        />

        {(phase.kind === "idle" || phase.kind === "error") && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-input bg-muted/40 px-6 py-10 text-center transition-colors hover:border-primary hover:bg-accent/40"
            >
              <FolderOpen className="h-7 w-7 text-primary" />
              <span className="font-medium">Choose a PDF file</span>
              <span className="text-xs text-muted-foreground">
                It stays in this app's local book library
              </span>
            </button>
            {phase.kind === "error" && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {phase.msg}
              </p>
            )}
            <p className="text-center text-xs text-muted-foreground">
              {source === "demo" ? (
                <>
                  Demo mode: no file is actually read.{" "}
                  <button
                    type="button"
                    className="underline underline-offset-2 hover:text-foreground"
                    onClick={() =>
                      setPhase({ kind: "working", file: "The Winter Almanac.pdf", pct: 0 })
                    }
                  >
                    Use a sample PDF
                  </button>
                </>
              ) : (
                "PDF pages and chapters will be processed on this device."
              )}
            </p>
          </div>
        )}

        {phase.kind === "working" && (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-3">
              <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate text-sm font-medium">{phase.file}</span>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {Math.round(phase.pct)}%
              </span>
            </div>
            <Progress value={phase.pct} className="h-1.5" />
            <ul className="space-y-1.5 text-sm">
              {STEPS.map((s, i) => (
                <li
                  key={s}
                  className={
                    i <= step
                      ? "flex items-center gap-2"
                      : "flex items-center gap-2 text-muted-foreground/60"
                  }
                >
                  {i < step ? (
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                  ) : i === step ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : (
                    <span className="h-4 w-4" />
                  )}
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}

        {phase.kind === "uploading" && (
          <div className="flex items-center gap-3 py-10" role="status">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <div>
              <p className="text-sm font-medium">Importing {phase.file}</p>
              <p className="text-sm text-muted-foreground">
                Copying the PDF and extracting its pages and chapters locally…
              </p>
            </div>
          </div>
        )}

        {phase.kind === "ready" && (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-primary" />
            <div>
              <p className="font-serif text-lg">{phase.book.title} is ready</p>
              <p className="text-sm text-muted-foreground">
                {phase.book.totalPages} pages · {phase.book.chapters.length} chapters found
              </p>
            </div>
            <div className="flex justify-center gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  setPhase({ kind: "idle" });
                }}
              >
                Done
              </Button>
              <Button
                onClick={() => {
                  setOpen(false);
                  setPhase({ kind: "idle" });
                  void navigate({ to: "/read/$bookId", params: { bookId: phase.book.id } });
                }}
              >
                Open book
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
