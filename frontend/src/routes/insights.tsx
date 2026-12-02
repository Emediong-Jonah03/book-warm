import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/insights")({
  head: () => ({
    meta: [
      { title: "Saved Insights · Book Warm" },
      { name: "description", content: "Your reading journal of saved chapter insights." },
      { property: "og:title", content: "Saved Insights · Book Warm" },
      { property: "og:description", content: "Your reading journal of saved chapter insights." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Saved,
});

function Saved() {
  const { insights, books, refreshBackendInsights, source } = useStore();
  const [q, setQ] = useState("");
  useEffect(() => {
    if (source === "backend") void refreshBackendInsights().catch(() => {});
  }, [source]);
  const needle = q.toLowerCase();
  const list = Object.values(insights)
    .filter((i) => i.saved)
    .map((i) => {
      const b = books.find((x) => x.id === i.bookId);
      return { i, b, ch: b?.chapters[i.chapter]?.title ?? `Chapter ${i.chapter + 1}` };
    })
    .filter(({ i, b, ch }) =>
      `${b?.title} ${ch} ${i.content.summary} ${i.content.explanations.map((e) => `${e.q} ${e.a}`).join(" ")}`
        .toLowerCase()
        .includes(needle),
    );
  const groups = new Map<string, typeof list>();
  for (const item of list.sort((a, b) => a.i.chapter - b.i.chapter)) {
    const k = item.i.bookId;
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return (
    <div className="mx-auto max-w-3xl px-6 py-12 sm:px-8">
      <h1 className="text-3xl">Saved Insights</h1>
      <p className="mt-1 text-sm text-muted-foreground">Your reading journal, by book.</p>
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search your journal"
        aria-label="Search saved insights"
        className="mt-6 max-w-sm"
      />
      {list.length === 0 ? (
        <p className="py-20 text-center text-muted-foreground">
          {q
            ? "Nothing matches your search."
            : "Nothing saved yet. In the reader, generate a chapter's insights or explain a passage, then save it."}
        </p>
      ) : (
        <div className="mt-10 space-y-14">
          {[...groups.entries()].map(([bookId, items]) => {
            const b = items[0]?.b;
            return (
              <section key={bookId} aria-label={b?.title ?? "Removed book"}>
                <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
                  <h2 className="text-2xl">{b?.title ?? "Removed book"}</h2>
                  {b && (
                    <Link
                      to="/read/$bookId"
                      params={{ bookId: b.id }}
                      className="shrink-0 text-sm text-primary"
                    >
                      Open book
                    </Link>
                  )}
                </div>
                <ol className="divide-y divide-border">
                  {items.map(({ i, ch }) => (
                    <li key={i.key} className="py-5">
                      <p className="text-xs uppercase tracking-[.14em] text-muted-foreground">
                        Chapter {i.chapter + 1}
                      </p>
                      <h3 className="mt-1 text-lg">{ch}</h3>
                      {i.content.summary && (
                        <p className="mt-2 line-clamp-3 font-serif text-[15px] leading-7">
                          {i.content.summary}
                        </p>
                      )}
                      {i.content.explanations.map((e, n) => (
                        <blockquote
                          key={n}
                          className="mt-3 border-l-2 border-primary/50 pl-3 text-sm"
                        >
                          <p className="font-serif italic">“{e.q}”</p>
                          <p className="text-muted-foreground">{e.a}</p>
                        </blockquote>
                      ))}
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
