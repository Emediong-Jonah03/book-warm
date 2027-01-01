import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { BookCover } from "./book-cover";
import { chapterForPage, readingProgress, type Book } from "@/lib/books";
import { useStore } from "@/lib/store";

export function BookCard({ book }: { book: Book }) {
  const { removeBook } = useStore();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const pct = readingProgress(book);
  const ch = book.chapters[chapterForPage(book, book.currentPage)];

  const confirmDelete = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDeleting(true);
    setDeleteError("");
    try {
      await removeBook(book.id);
      setDeleteOpen(false);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not remove this book.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="relative">
      <Link to="/read/$bookId" params={{ bookId: book.id }} className="group block">
        <BookCover book={book} className="transition-transform group-hover:-translate-y-1" />
        <div className="mt-3 space-y-1">
          <p className="truncate font-serif text-base">{book.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {book.author ?? "Unknown author"}
          </p>
          <Progress value={pct} className="h-1" />
          <p className="flex justify-between text-xs text-muted-foreground">
            <span className="truncate">{pct === 0 ? "Not started" : ch?.title}</span>
            <span className="text-primary">{pct === 0 ? "Open" : "Continue"}</span>
          </p>
        </div>
      </Link>
      {book.backend && (
        <Link
          to="/books/$bookId"
          params={{ bookId: book.id }}
          className="mt-2 inline-block text-xs text-primary hover:underline"
        >
          Book details
        </Link>
      )}
      {book.backend && (
        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogTrigger asChild>
            <Button
              variant="secondary"
              size="icon"
              aria-label={`Remove ${book.title} from library`}
              title="Remove book"
              className="absolute right-2 top-2 z-10 shadow"
              onClick={() => setDeleteError("")}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove this book?</AlertDialogTitle>
              <AlertDialogDescription>
                “{book.title}” and its saved PDF and narration files will be deleted from this
                library.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {deleteError && (
              <p role="alert" className="text-sm text-destructive">
                {deleteError}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={(event) => void confirmDelete(event)} disabled={deleting}>
                {deleting ? "Removing…" : "Remove book"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </article>
  );
}
