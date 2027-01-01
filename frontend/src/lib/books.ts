export type Chapter = {
  id?: string;
  title: string;
  start: number;
  end: number;
  extractedText?: string;
};
export type Book = {
  id: string;
  title: string;
  author?: string;
  chapters: Chapter[];
  totalPages: number;
  currentPage: number;
  cover: number;
  lastOpened: number;
  fileName: string;
  listen: {
    chapter: number;
    chapterId?: string;
    position: number;
    pageNumber?: number;
    segmentIndex?: number;
  };
  backend?: boolean;
};
export type InsightContent = {
  summary: string;
  keyPoints: string[];
  concepts: { term: string; def: string }[];
  takeaways: string[];
  explanations: { q: string; a: string }[];
};
export type ChapterInsight = {
  key: string;
  bookId: string;
  chapter: number;
  generatedAt: number;
  saved: boolean;
  content: InsightContent;
};

function chapters(titles: string[], pagesEach: number[]): Chapter[] {
  let p = 1;
  return titles.map((title, i) => {
    const n = pagesEach[i % pagesEach.length] ?? 12;
    const c = { title, start: p, end: p + n - 1 };
    p += n;
    return c;
  });
}

function make(
  id: string,
  title: string,
  author: string | undefined,
  titles: string[],
  sizes: number[],
  cover: number,
  currentPage: number,
  lastOpened: number,
): Book {
  const ch = chapters(titles, sizes);
  const total = ch[ch.length - 1]?.end ?? 1;
  return {
    id,
    title,
    ...(author ? { author } : {}),
    chapters: ch,
    totalPages: total,
    currentPage,
    cover,
    lastOpened,
    fileName: `${id}.pdf`,
    listen: { chapter: 0, position: 0 },
  };
}

// lastOpened values are fixed offsets so server and browser render the same order.
export const SAMPLE_BOOKS: Book[] = [
  make(
    "the-quiet-orchard",
    "The Quiet Orchard",
    "Mara Ellison",
    [
      "Before the Frost",
      "A Ledger of Seasons",
      "The Grafting",
      "Letters Under Bark",
      "What the Bees Knew",
      "Harvest Without Hands",
      "Fallow",
    ],
    [14, 18, 16, 20],
    1,
    61,
    9,
  ),
  make(
    "notes-on-slow-thinking",
    "Notes on Slow Thinking",
    "Idris Calloway",
    [
      "The Case for Delay",
      "Attention as a Garden",
      "Small Rooms, Large Ideas",
      "The Patience Machine",
      "Unfinished Thoughts",
    ],
    [22, 18, 20],
    4,
    23,
    8,
  ),
  make(
    "salt-and-cartography",
    "Salt & Cartography",
    "Wren Halvorsen",
    [
      "Coastlines",
      "The First Map",
      "Errors of the Compass",
      "Islands That Moved",
      "A Sea of Names",
      "Return",
    ],
    [16, 14, 18],
    3,
    88,
    7,
  ),
  make(
    "the-lamplighters-year",
    "The Lamplighter's Year",
    undefined,
    ["January Wicks", "The Oil Merchant", "Midsummer Without Dark", "A Street Remembers", "Embers"],
    [18, 20],
    6,
    1,
    3,
  ),
  make(
    "houses-of-paper",
    "Houses of Paper",
    "Teodor Wilk",
    [
      "Foundations",
      "On Folding",
      "The Architect's Daughter",
      "Weightless Walls",
      "Rain",
      "Renovation",
      "Last Light",
    ],
    [12, 16, 14],
    5,
    40,
    5,
  ),
  make(
    "a-grammar-of-rivers",
    "A Grammar of Rivers",
    "Seren Achebe-Lund",
    ["Source", "Tributaries", "The Long Bend", "Delta"],
    [24, 20],
    2,
    0,
    1,
  ),
];

const SENTENCES = [
  "The morning arrived without ceremony, the way most important mornings do, quietly and with a faint smell of rain.",
  "She had kept the notebook for eleven years, and in all that time it had never once asked her to be anyone else.",
  "There is a particular patience required of people who tend to things that grow slowly.",
  "He argued that attention is not a spotlight but a kind of soil, and that what we plant there eventually becomes us.",
  "Nobody in the village could say exactly when the old road had stopped leading anywhere.",
  "The map was beautiful precisely because it was wrong, and its errors told a truer story than its lines.",
  "Every season keeps its own ledger, and the debts of winter are always paid in spring.",
  "It is tempting to measure a life by its arrivals, but most of it is spent in the long middle of journeys.",
  "The letters were written in a careful, upright hand, as though the writer expected them to be read aloud.",
  "What we call intuition is often memory that has forgotten its own origin.",
  "By evening the light had softened into something almost edible, amber and slow.",
  "She understood then that the house had never been about walls; it had always been about who returned to it.",
  "To think slowly is not to think less, but to allow an idea the dignity of its full shape.",
  "The river did not hurry, and yet it had carved the valley that held them all.",
  "In the archive, the silence was dense and companionable, like a room full of sleeping dogs.",
  "He kept returning to the same question, not because it lacked an answer, but because it kept offering new ones.",
  "A good boundary, she wrote, is a door rather than a wall.",
  "The lamplighter walked the same route each night, and each night the street was a little different.",
];

export function pageParagraphs(bookId: string, page: number): string[] {
  let h = 0;
  for (const c of bookId) h = (h * 31 + c.charCodeAt(0)) % 997;
  return Array.from({ length: 4 }, (_, i) =>
    Array.from(
      { length: 4 },
      (_, j) => SENTENCES[(h + page * 7 + i * 5 + j * 3) % SENTENCES.length] ?? "",
    ).join(" "),
  );
}

export function chapterForPage(book: Book, page: number): number {
  const i = book.chapters.findIndex((c) => page >= c.start && page <= c.end);
  return i < 0 ? 0 : i;
}

export function readingProgress(book: Book): number {
  return Math.round((book.currentPage / book.totalPages) * 100);
}

export function chapterDuration(ch: Chapter): number {
  return (ch.end - ch.start + 1) * 75; // mock seconds of narration
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function mockInsight(book: Book, chapter: number): InsightContent {
  const ch = book.chapters[chapter];
  const t = ch?.title ?? "this chapter";
  return {
    summary: `In “${t}”, ${book.author ?? "the author"} slows the narrative down to examine how small, repeated acts accumulate into meaning. The chapter moves between close observation and wider reflection, suggesting that what looks like stillness is often a form of preparation. By the final pages, the opening image returns with a changed weight, inviting the reader to reconsider what came before.`,
    keyPoints: [
      `“${t}” frames patience as an active choice rather than a passive state.`,
      "Repetition is used deliberately — the same images return with new significance.",
      "The chapter contrasts measured time (ledgers, seasons) with felt time (memory, attention).",
      "Characters are defined less by what they decide than by what they return to.",
    ],
    concepts: [
      {
        term: "Slow attention",
        def: "Staying with an idea long enough for its full shape to appear, instead of resolving it quickly.",
      },
      {
        term: "The long middle",
        def: "The extended, unremarkable stretch between beginnings and endings where most change actually happens.",
      },
      {
        term: "Returning image",
        def: "A motif reintroduced late in a chapter so that the reader feels the distance travelled.",
      },
    ],
    takeaways: [
      "Notice which ideas you keep coming back to — they are quietly shaping you.",
      "Treat unfinished thoughts as living material, not failures.",
      "A routine can be a way of seeing, not just a way of doing.",
    ],
    explanations: [
      {
        q: "Why does the chapter open and close on the same scene?",
        a: "The repetition lets the reader feel change without being told about it: the scene is identical, but our understanding of it is not.",
      },
      {
        q: `What is the role of the setting in “${t}”?`,
        a: "The setting works as a mirror of the inner life — its seasons and textures echo the characters' shifts in attention and mood.",
      },
    ],
  };
}
