import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/insights")({
  head: () => ({ meta: [{ title: "Saved Insights · Book Warm" }, { name: "description", content: "Chapter insights you saved." },
    { property: "og:title", content: "Saved Insights · Book Warm" }, { property: "og:description", content: "Chapter insights you saved." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Saved,
});

function Saved() {
  const { insights, books, refreshBackendInsights, source } = useStore();
  const [q, setQ] = useState("");
  useEffect(() => { if (source === "backend") void refreshBackendInsights().catch(() => {}); }, [source]);
  const list = Object.values(insights).filter((i) => i.saved).map((i) => {
    const b = books.find((x) => x.id === i.bookId);
    return { i, b, ch: b?.chapters[i.chapter]?.title ?? "" };
  }).filter(({ i, b, ch }) => `${b?.title} ${ch} ${i.content.summary}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="mx-auto max-w-3xl px-8 py-12">
      <h1 className="text-3xl">Saved Insights</h1>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search saved insights" className="mt-6" />
      {list.length === 0 ? <p className="py-20 text-center text-muted-foreground">{q ? "Nothing matches your search." : "No saved insights yet. Generate insights in the reader and save them."}</p> : (
        <ul className="mt-6 divide-y divide-border">
          {list.map(({ i, b, ch }) => (
            <li key={i.key} className="py-5">
              <p className="text-xs text-muted-foreground">{b?.title ?? "Removed book"}</p>
              <p className="font-serif text-lg">{ch}</p>
              <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{i.content.summary}</p>
              {b && <Link to="/read/$bookId" params={{ bookId: b.id }} className="mt-2 inline-block text-sm text-primary">Open in reader</Link>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
