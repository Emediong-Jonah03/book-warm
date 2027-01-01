import { cn } from "@/lib/utils";
import type { Book } from "@/lib/books";

const MOTIFS = [
  (c: string) => <circle cx="50" cy="50" r="22" fill="none" stroke={c} strokeWidth="1.2" />,
  (c: string) => <path d="M20 70 Q50 20 80 70" fill="none" stroke={c} strokeWidth="1.2" />,
  (c: string) => (
    <g stroke={c} strokeWidth="1.2" fill="none">
      <path d="M50 25 L50 75" />
      <path d="M35 40 L50 25 L65 40" />
    </g>
  ),
  (c: string) => (
    <g fill="none" stroke={c} strokeWidth="1.2">
      <rect x="30" y="30" width="40" height="40" />
      <rect x="38" y="38" width="24" height="24" />
    </g>
  ),
  (c: string) => (
    <g fill={c}>
      <circle cx="35" cy="50" r="3" />
      <circle cx="50" cy="50" r="3" />
      <circle cx="65" cy="50" r="3" />
    </g>
  ),
  (c: string) => (
    <path d="M15 55 C30 40, 45 70, 60 52 S85 45, 85 45" fill="none" stroke={c} strokeWidth="1.2" />
  ),
];

export function BookCover({
  book,
  className,
  size = "md",
}: {
  book: Pick<Book, "title" | "author" | "cover">;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const n = ((book.cover - 1) % 6) + 1;
  const bg = `var(--cover-${n})`;
  const ink = `var(--cover-${n}-ink)`;
  const motif = MOTIFS[(n - 1) % MOTIFS.length];
  return (
    <div
      className={cn(
        "relative aspect-[2/3] overflow-hidden rounded-[3px] rounded-r-md shadow-book",
        className,
      )}
      style={{ background: bg, color: ink }}
      aria-hidden
    >
      <div className="absolute inset-y-0 left-0 w-2 bg-foreground/10" />
      <div className="absolute inset-3 flex flex-col items-center justify-between border border-current/25 px-2 py-3 text-center">
        <span
          className={cn(
            "font-sans uppercase tracking-[0.2em] opacity-75",
            size === "sm" ? "text-[6px]" : "text-[8px]",
          )}
        >
          {book.author ?? "Unknown author"}
        </span>
        <svg viewBox="0 0 100 100" className="w-1/2 opacity-80">
          {motif?.(ink)}
        </svg>
        <span
          className={cn(
            "font-serif leading-tight",
            size === "sm" ? "text-[10px]" : size === "lg" ? "text-xl" : "text-sm",
          )}
        >
          {book.title}
        </span>
      </div>
    </div>
  );
}
