import { MessageCircleQuestion, Sparkles } from "lucide-react";

export type Bubble = { text: string; x: number; y: number };

export function SelectionBubble({
  bubble,
  onExplain,
  onAsk,
}: {
  bubble: Bubble;
  onExplain: () => void;
  onAsk: () => void;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Selected text actions"
      onMouseDown={(e) => e.preventDefault()}
      className="fixed z-50 flex -translate-x-1/2 -translate-y-full items-center gap-0.5 rounded-full border border-border bg-popover p-1 text-sm shadow-book"
      style={{ left: bubble.x, top: bubble.y - 8 }}
    >
      <button
        type="button"
        onClick={onExplain}
        className="flex items-center gap-1.5 rounded-full px-3 py-1 hover:bg-accent"
      >
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        Explain
      </button>
      <button
        type="button"
        onClick={onAsk}
        className="flex items-center gap-1.5 rounded-full px-3 py-1 hover:bg-accent"
      >
        <MessageCircleQuestion className="h-3.5 w-3.5 text-primary" />
        Ask
      </button>
    </div>
  );
}
