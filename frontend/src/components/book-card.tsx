import { Link } from "@tanstack/react-router";
import { Progress } from "@/components/ui/progress";
import { BookCover } from "./book-cover";
import { chapterForPage, readingProgress, type Book } from "@/lib/books";

export function BookCard({ book }: { book: Book }) {
  const pct = readingProgress(book);
  const ch = book.chapters[chapterForPage(book, book.currentPage)];
  return (
    <Link to="/read/$bookId" params={{ bookId: book.id }} className="group block">
      <BookCover book={book} className="transition-transform group-hover:-translate-y-1" />
      <div className="mt-3 space-y-1">
        <p className="truncate font-serif text-base">{book.title}</p>
        <p className="truncate text-xs text-muted-foreground">{book.author ?? "Unknown author"}</p>
        <Progress value={pct} className="h-1" />
        <p className="flex justify-between text-xs text-muted-foreground">
          <span className="truncate">{pct === 0 ? "Not started" : ch?.title}</span>
          <span className="text-primary">{pct === 0 ? "Open" : "Continue"}</span>
        </p>
      </div>
    </Link>
  );
}
