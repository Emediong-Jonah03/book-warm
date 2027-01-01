import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { BookCover } from "@/components/book-cover";
import { getBookDetails } from "@/lib/api";
import { readingProgress, type Book } from "@/lib/books";

export const Route = createFileRoute("/books/$bookId")({
  head: () => ({ meta: [{ title: "Book Details · Book Warm" }] }),
  component: BookDetails,
});

function BookDetails() {
  const { bookId } = Route.useParams();
  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void getBookDetails(bookId)
      .then((value) => {
        if (active) setBook(value);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Could not load this book.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookId]);

  if (loading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-8 py-16 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading book…
      </div>
    );
  }
  if (error || !book) {
    return (
      <div className="mx-auto max-w-5xl px-8 py-12">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/library">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Library
          </Link>
        </Button>
        <p role="alert" className="mt-8 text-destructive">
          {error || "Book not found."}
        </p>
      </div>
    );
  }

  const progress = readingProgress(book);
  return (
    <main className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/library">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Library
        </Link>
      </Button>
      <section className="mt-6 grid gap-8 rounded-2xl border bg-card p-6 sm:grid-cols-[200px_1fr] sm:p-8">
        <BookCover book={book} className="mx-auto w-full max-w-48" />
        <div className="flex flex-col">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Book details</p>
          <h1 className="mt-2 font-serif text-3xl">{book.title}</h1>
          <p className="mt-2 text-muted-foreground">{book.author || "Unknown author"}</p>
          <p className="mt-5 text-sm">
            {book.totalPages} pages · {book.chapters.length} chapters
          </p>
          <div className="mt-5 max-w-xl">
            <div className="mb-2 flex justify-between text-xs text-muted-foreground">
              <span>Reading progress</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} />
          </div>
          <div className="mt-auto pt-7">
            <Button asChild>
              <Link to="/read/$bookId" params={{ bookId: book.id }}>
                <BookOpen className="mr-2 h-4 w-4" />
                {progress ? "Continue reading" : "Start reading"}
              </Link>
            </Button>
          </div>
        </div>
      </section>
      <section className="mt-10">
        <h2 className="font-serif text-2xl">Chapters</h2>
        {book.chapters.length ? (
          <ol className="mt-4 divide-y rounded-xl border bg-card">
            {book.chapters.map((chapter, index) => (
              <li key={chapter.id ?? `${chapter.title}-${index}`}>
                <Link
                  to="/read/$bookId"
                  params={{ bookId: book.id }}
                  search={{ page: chapter.start }}
                  className="flex items-center justify-between gap-4 px-4 py-4 hover:bg-muted/50 sm:px-5"
                >
                  <span className="min-w-0">
                    <span className="mr-3 text-xs text-muted-foreground">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="font-medium">{chapter.title}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    pp. {chapter.start}–{chapter.end}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 rounded-xl border p-5 text-sm text-muted-foreground">
            No chapters were detected for this book.
          </p>
        )}
      </section>
    </main>
  );
}
