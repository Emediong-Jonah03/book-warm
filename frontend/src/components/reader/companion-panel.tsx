import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, Check, Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { insightKey, useStore } from "@/lib/store";
import type { Book } from "@/lib/books";
import { AskPanel, type AskMessage } from "./ask-panel";

export type CompanionTab = "insights" | "ask" | "notes";
export type ExplainState = {
  passage: string;
  text: string;
  status: "idle" | "loading" | "done" | "error";
  saved: boolean;
  error: string;
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border pt-4">
      <h3 className="mb-2 text-xs font-sans font-medium uppercase tracking-[.14em] text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

function InsightsTab({ book, chapter }: { book: Book; chapter: number }) {
  const { insights, getInsight, generateInsight, toggleSaved } = useStore();
  const key = insightKey(book.id, chapter);
  const insight = insights[key];
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setError("");
    if (insight || !book.backend) return;
    let live = true;
    setChecking(true);
    void getInsight(book, chapter)
      .catch(() => null)
      .finally(() => {
        if (live) setChecking(false);
      });
    return () => {
      live = false;
    };
  }, [key]);
  const generate = async () => {
    setLoading(true);
    setError("");
    try {
      await generateInsight(book, chapter);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Insights could not be generated.");
    } finally {
      setLoading(false);
    }
  };
  const c = insight?.content;
  const hasMain = !!c && (c.summary || c.keyPoints.length > 0);
  return (
    <div className="space-y-4">
      {!hasMain && !loading && (
        <div className="py-6 text-center">
          <p className="text-sm text-muted-foreground">
            {checking
              ? "Checking for saved insights…"
              : "No insights for this chapter yet. They're only created when you ask."}
          </p>
          <Button className="mt-4" onClick={() => void generate()} disabled={checking}>
            <Sparkles /> Generate insights
          </Button>
          {!book.backend && (
            <p className="mt-2 text-xs text-muted-foreground">
              Demo mode creates sample text, not AI output.
            </p>
          )}
        </div>
      )}
      {loading && (
        <p
          role="status"
          className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin" /> Generating insights for this chapter…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {hasMain && c && insight && !loading && (
        <>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={insight.saved ? "secondary" : "default"}
              onClick={() => toggleSaved(key)}
              aria-pressed={insight.saved}
            >
              {insight.saved ? <BookmarkCheck /> : <Bookmark />}
              {insight.saved ? "Saved to journal" : "Save to journal"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void generate()}>
              Regenerate
            </Button>
          </div>
          {!book.backend && (
            <p className="text-xs text-muted-foreground">
              Demo insight · sample text, not AI-generated.
            </p>
          )}
          <Section title="Summary">
            <p className="font-serif text-[15px] leading-7">{c.summary}</p>
          </Section>
          <Section title="Key Points">
            <ul className="space-y-2 text-sm leading-6">
              {c.keyPoints.map((p, i) => (
                <li key={i} className="border-l-2 border-primary/40 pl-3">
                  {p}
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Concepts">
            <dl className="space-y-2 text-sm leading-6">
              {c.concepts.map((x) => (
                <div key={x.term}>
                  <dt className="font-medium">{x.term}</dt>
                  <dd className="text-muted-foreground">{x.def}</dd>
                </div>
              ))}
            </dl>
          </Section>
          <Section title="Takeaways">
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
              {c.takeaways.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </Section>
          {c.explanations.length > 0 && (
            <Section title="Explanations">
              <div className="space-y-3 text-sm leading-6">
                {c.explanations.map((x, i) => (
                  <div key={i}>
                    <p className="font-medium">{x.q}</p>
                    <p className="text-muted-foreground">{x.a}</p>
                  </div>
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  );
}

function NotesTab({
  book,
  chapter,
  explain,
  onSaveExplain,
}: {
  book: Book;
  chapter: number;
  explain: ExplainState;
  onSaveExplain: () => void;
}) {
  const { insights } = useStore();
  const saved = insights[insightKey(book.id, chapter)]?.content.explanations ?? [];
  return (
    <div className="space-y-5">
      {explain.status === "idle" && saved.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Select text on the page and choose Explain to add a note here.
        </p>
      )}
      {explain.status !== "idle" && (
        <div className="space-y-3">
          <blockquote className="border-l-2 border-primary pl-3 font-serif text-sm italic">
            “{explain.passage}”
          </blockquote>
          {explain.status === "loading" && (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Explaining…
            </p>
          )}
          {explain.status === "error" && (
            <p role="alert" className="text-sm text-destructive">
              {explain.error}
            </p>
          )}
          {explain.status === "done" && (
            <>
              <p className="text-sm leading-6">{explain.text}</p>
              {!book.backend && (
                <p className="text-xs text-muted-foreground">
                  Demo explanation · sample text, not AI-generated.
                </p>
              )}
              <Button
                size="sm"
                variant={explain.saved ? "secondary" : "default"}
                disabled={explain.saved}
                onClick={onSaveExplain}
              >
                {explain.saved ? (
                  <>
                    <Check /> Saved
                  </>
                ) : (
                  <>
                    <Bookmark /> Save explanation
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      )}
      {saved.length > 0 && (
        <Section title="Saved explanations">
          <ul className="space-y-4">
            {saved.map((x, i) => (
              <li key={i} className="text-sm leading-6">
                <p className="font-serif italic">“{x.q}”</p>
                <p className="text-muted-foreground">{x.a}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

export function CompanionPanel(props: {
  book: Book;
  chapter: number;
  tab: CompanionTab;
  setTab: (t: CompanionTab) => void;
  onClose: () => void;
  messages: AskMessage[];
  setMessages: (fn: (m: AskMessage[]) => AskMessage[]) => void;
  passage: string;
  clearPassage: () => void;
  explain: ExplainState;
  onSaveExplain: () => void;
}) {
  const { book, chapter, tab, setTab, onClose } = props;
  return (
    <aside
      aria-label="Reading companion"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-border bg-background shadow-book lg:static lg:z-auto lg:h-full lg:w-[380px] lg:max-w-none lg:shadow-none"
    >
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as CompanionTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
          <TabsList className="h-8 bg-transparent p-0">
            <TabsTrigger value="insights">Insights</TabsTrigger>
            <TabsTrigger value="ask">Ask</TabsTrigger>
            <TabsTrigger value="notes">Notes</TabsTrigger>
          </TabsList>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto"
            aria-label="Close companion panel"
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
        <p className="px-5 pt-4 font-serif text-lg leading-snug">{book.chapters[chapter]?.title}</p>
        <TabsContent value="insights" className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-2">
          <InsightsTab book={book} chapter={chapter} />
        </TabsContent>
        <TabsContent value="ask" className="min-h-0 flex-1 px-5 pb-4 pt-2">
          <AskPanel
            book={book}
            chapter={chapter}
            messages={props.messages}
            setMessages={props.setMessages}
            passage={props.passage}
            clearPassage={props.clearPassage}
          />
        </TabsContent>
        <TabsContent value="notes" className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-2">
          <NotesTab
            book={book}
            chapter={chapter}
            explain={props.explain}
            onSaveExplain={props.onSaveExplain}
          />
        </TabsContent>
      </Tabs>
    </aside>
  );
}
