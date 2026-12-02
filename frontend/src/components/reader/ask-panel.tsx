import { useState } from "react";
import { Loader2, Play, Send, Square, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useNarration } from "@/lib/narration";
import { askChapterQuestion, type QuestionMessage } from "@/lib/api";
import { formatTime, type Book } from "@/lib/books";

export type AskMessage = QuestionMessage & { id: string };

/** Chapter-scoped Q&A. History lives only in the reader's memory for this chapter. */
export function AskPanel({
  book,
  chapter,
  messages,
  setMessages,
  passage,
  clearPassage,
}: {
  book: Book;
  chapter: number;
  messages: AskMessage[];
  setMessages: (fn: (m: AskMessage[]) => AskMessage[]) => void;
  passage: string;
  clearPassage: () => void;
}) {
  const n = useNarration();
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const demo = !book.backend;
  const title = book.chapters[chapter]?.title ?? "this chapter";

  const ask = async () => {
    const q = question.trim();
    if (!q || asking) return;
    n.holdForQuestion();
    setQuestion("");
    setError("");
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: "user", content: q }]);
    setAsking(true);
    try {
      const answer = demo
        ? `Demo answer (not AI-generated): in the full app this question would be answered using only the text of “${title}”${passage ? " and the passage you selected" : ""}.`
        : (await askChapterQuestion(book, chapter, q, history, passage || undefined)).answer;
      setMessages((m) => [...m, { id: `a${Date.now()}`, role: "assistant", content: answer }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not answer the question.");
    } finally {
      setAsking(false);
    }
  };

  const showContinue =
    n.bookId === book.id &&
    n.held &&
    n.answer?.status !== "playing" &&
    n.answer?.status !== "loading";
  return (
    <div className="flex h-full flex-col">
      <p className="text-xs text-muted-foreground">
        Questions stay within “{title}”. This conversation isn't saved.
      </p>
      {showContinue && n.held && (
        <div className="mt-3 flex items-center justify-between gap-3 border-y border-border py-2 text-sm">
          <span className="text-muted-foreground">
            Book paused at {formatTime(n.held.position)}
          </span>
          <Button size="sm" onClick={() => void n.continueListening()}>
            <Play /> Continue Listening
          </Button>
        </div>
      )}
      <div className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && !asking && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Ask anything about this chapter.
          </p>
        )}
        {messages.map((m) => {
          const a = n.answer?.id === m.id ? n.answer : null;
          const active = a?.status === "playing" || a?.status === "loading";
          return m.role === "user" ? (
            <p key={m.id} className="ml-8 rounded-lg bg-muted px-3 py-2 text-sm">
              {m.content}
            </p>
          ) : (
            <div key={m.id} className="text-sm leading-6">
              <p className="font-serif">{m.content}</p>
              <div className="mt-1 flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2 h-7"
                  aria-label={active ? "Stop answer audio" : "Listen to answer"}
                  onClick={() =>
                    active ? n.stopAnswer() : void n.playAnswer(m.id, book, chapter, m.content)
                  }
                >
                  {a?.status === "loading" ? (
                    <Loader2 className="animate-spin" />
                  ) : active ? (
                    <Square />
                  ) : (
                    <Volume2 />
                  )}
                  {active ? "Stop" : "Listen"}
                </Button>
                {a?.status === "playing" && a.demo && (
                  <span className="text-xs text-muted-foreground">Demo · simulated, no sound</span>
                )}
                {a?.status === "error" && (
                  <span role="alert" className="text-xs text-destructive">
                    {a.error}
                  </span>
                )}
              </div>
            </div>
          );
        })}
        {asking && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Thinking…
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {passage && (
        <div className="mt-3 flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-xs">
          <span className="line-clamp-2 flex-1 italic">“{passage}”</span>
          <button type="button" aria-label="Remove selected passage" onClick={clearPassage}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <Textarea
          aria-label="Your question"
          value={question}
          rows={2}
          placeholder="Ask about this chapter…"
          onFocus={() => n.holdForQuestion()}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask();
            }
          }}
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Send question"
          disabled={asking || !question.trim()}
        >
          <Send />
        </Button>
      </form>
    </div>
  );
}
