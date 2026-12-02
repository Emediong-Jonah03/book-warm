import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Library as LibIcon, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { BookCard } from "@/components/book-card";
import { AddBookDialog } from "@/components/add-book-dialog";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "My Library · Book Warm" },
      { name: "description", content: "Your PDF bookshelf." },
      { property: "og:title", content: "My Library · Book Warm" },
      { property: "og:description", content: "Your PDF bookshelf." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Library,
});

function Library() {
  const { books } = useStore();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"recent" | "title" | "progress">("recent");
  const list = books
    .filter((b) => `${b.title} ${b.author ?? ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "progress"
          ? b.currentPage / b.totalPages - a.currentPage / a.totalPages
          : b.lastOpened - a.lastOpened,
    );
  return (
    <div className="mx-auto max-w-6xl px-6 py-12 sm:px-8">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="mr-auto text-3xl">My Library</h1>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search books"
            aria-label="Search books"
            className="w-full pl-9 sm:w-60"
          />
        </div>
        <select
          aria-label="Sort books"
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm text-muted-foreground"
        >
          <option value="recent">Recently opened</option>
          <option value="title">Title</option>
          <option value="progress">Progress</option>
        </select>
        <AddBookDialog />
      </div>
      {books.length === 0 ? (
        <div className="py-24 text-center">
          <LibIcon className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-4 font-serif text-xl">No books yet</p>
          <p className="mt-1 text-muted-foreground">Add a PDF to start your shelf.</p>
        </div>
      ) : list.length === 0 ? (
        <p className="py-24 text-center text-muted-foreground">No books match “{q}”.</p>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
          {list.map((b) => (
            <BookCard key={b.id} book={b} />
          ))}
        </div>
      )}
    </div>
  );
}
