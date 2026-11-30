import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { BookCover } from "@/components/book-cover";
import { BookCard } from "@/components/book-card";
import { AddBookDialog } from "@/components/add-book-dialog";
import { useStore } from "@/lib/store";
import { chapterForPage, readingProgress } from "@/lib/books";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Continue Reading · Book Warm" },
      { name: "description", content: "Pick up where you left off." },
      { property: "og:title", content: "Book Warm" },
      { property: "og:description", content: "Your personal reading companion." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function Home() {
  const { books } = useStore();
  const sorted = [...books].sort((a, b) => b.lastOpened - a.lastOpened);
  const cur = sorted[0];
  if (!cur)
    return (
      <div className="mx-auto max-w-md px-6 py-32 text-center">
        <BookOpen className="mx-auto h-8 w-8 text-primary" />
        <h1 className="mt-4 text-3xl">Your shelf is empty</h1>
        <p className="mt-2 text-muted-foreground">Add a PDF to begin reading.</p>
        <div className="mt-6">
          <AddBookDialog />
        </div>
      </div>
    );
  const ch = cur.chapters[chapterForPage(cur, cur.currentPage)];
  return (
    <div className="mx-auto max-w-5xl px-8 py-12">
      <p className="text-sm text-muted-foreground">Continue reading</p>
      <section className="mt-4 flex flex-col gap-10 border-b border-border pb-12 sm:flex-row sm:items-center">
        <BookCover book={cur} size="lg" className="w-40 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
          <h1 className="text-4xl">{cur.title}</h1>
          <p className="text-muted-foreground">{cur.author ?? "Unknown author"}</p>
          <p className="text-sm">
            Last chapter: <span className="font-medium">{ch?.title}</span> · page {cur.currentPage}{" "}
            of {cur.totalPages}
          </p>
          <div className="flex items-center gap-3">
            <Progress value={readingProgress(cur)} className="h-1.5 max-w-xs" />
            <span className="text-sm text-muted-foreground">{readingProgress(cur)}%</span>
          </div>
          <Button asChild className="mt-2 w-fit">
            <Link to="/read/$bookId" params={{ bookId: cur.id }}>
              Continue Reading
            </Link>
          </Button>
        </div>
      </section>
      <div className="mt-12 flex items-center justify-between">
        <h2 className="text-xl">Recently read</h2>
        <Link to="/library" className="text-sm text-primary">
          View library
        </Link>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
        {sorted.slice(1, 5).map((b) => (
          <BookCard key={b.id} book={b} />
        ))}
      </div>
    </div>
  );
}
