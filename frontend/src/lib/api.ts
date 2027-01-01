import type { Book, Chapter, ChapterInsight, InsightContent } from "./books";

const API_BASE = (import.meta.env["VITE_BOOKWARM_API_URL"] || "http://localhost:8000").replace(
  /\/$/,
  "",
);

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type ApiBook = {
  id: string;
  title: string;
  author: string | null;
  total_pages: number | null;
  current_page: number;
  current_chapter_id: string | null;
  listening_chapter_id: string | null;
  listening_position_seconds: number;
  listening_page_number: number | null;
  listening_chunk_index: number | null;
  created_at: string;
};

type ApiChapter = {
  id: string;
  book_id: string;
  title: string;
  chapter_number: number;
  start_page: number | null;
  end_page: number | null;
  extracted_text: string | null;
};

type ApiInsights = {
  summary: string | null;
  key_points: { text: string; explanation: string; source_pages: number[] }[];
  concepts: { term: string; definition: string; example: string }[];
  takeaways: string[];
  saved_explanations: { selected_text: string; explanation: string }[];
};

export type QuestionMessage = { role: "user" | "assistant"; content: string };

export async function getBackendHealth(): Promise<{
  status: string;
  database_configured: boolean;
}> {
  return request<{ status: string; database_configured: boolean }>("/health");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new Error("Book Warm backend is unavailable. Start the backend or use demo mode.");
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) message = body.detail;
    } catch {
      /* use status text */
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function coverFor(id: string) {
  return ([...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6) + 1;
}

function mapInsights(bookId: string, chapterIndex: number, api: ApiInsights): ChapterInsight {
  const content: InsightContent = {
    summary: api.summary ?? "",
    keyPoints: api.key_points.map((point) =>
      point.explanation ? `${point.text} — ${point.explanation}` : point.text,
    ),
    concepts: api.concepts.map(({ term, definition, example }) => ({
      term,
      def: example ? `${definition} Example: ${example}` : definition,
    })),
    takeaways: api.takeaways,
    explanations: api.saved_explanations.map(({ selected_text, explanation }) => ({
      q: selected_text,
      a: explanation,
    })),
  };
  return {
    key: `${bookId}:${chapterIndex}`,
    bookId,
    chapter: chapterIndex,
    generatedAt: Date.now(),
    saved: true,
    content,
  };
}

async function getApiChapters(bookId: string): Promise<ApiChapter[]> {
  return request<ApiChapter[]>(`/api/books/${bookId}/chapters`);
}

export async function getChapterDetails(chapterId: string): Promise<ApiChapter> {
  return request<ApiChapter>(`/api/chapters/${chapterId}`);
}

export async function updateChapterDetails(
  chapterId: string,
  patch: { title: string },
): Promise<ApiChapter> {
  return request<ApiChapter>(`/api/chapters/${chapterId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

function mapBook(apiBook: ApiBook, apiChapters: ApiChapter[]): Book {
  const chapters: Chapter[] = apiChapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    start: chapter.start_page ?? 1,
    end: chapter.end_page ?? chapter.start_page ?? 1,
    extractedText: chapter.extracted_text ?? "",
  }));
  const listeningIndex = apiChapters.findIndex(
    (chapter) => chapter.id === apiBook.listening_chapter_id,
  );
  return {
    id: apiBook.id,
    title: apiBook.title,
    ...(apiBook.author ? { author: apiBook.author } : {}),
    chapters,
    totalPages: apiBook.total_pages ?? Math.max(1, ...chapters.map((chapter) => chapter.end)),
    currentPage: apiBook.current_page,
    cover: coverFor(apiBook.id),
    lastOpened: Date.parse(apiBook.created_at) || Date.now(),
    fileName: `${apiBook.title}.pdf`,
    listen: {
      chapter: Math.max(0, listeningIndex),
      ...(apiBook.listening_chapter_id ? { chapterId: apiBook.listening_chapter_id } : {}),
      position: apiBook.listening_position_seconds,
      ...(apiBook.listening_page_number !== null
        ? { pageNumber: apiBook.listening_page_number }
        : {}),
      ...(apiBook.listening_chunk_index !== null
        ? { segmentIndex: apiBook.listening_chunk_index }
        : {}),
    },
    backend: true,
  };
}

export async function listBooks(): Promise<Book[]> {
  const books = await request<ApiBook[]>("/api/books/");
  return Promise.all(books.map(async (book) => mapBook(book, await getApiChapters(book.id))));
}

export async function getBookDetails(bookId: string): Promise<Book> {
  const book = await request<ApiBook>(`/api/books/${bookId}`);
  return mapBook(book, await getApiChapters(bookId));
}

export async function deleteBook(bookId: string): Promise<void> {
  await request<void>(`/api/books/${bookId}`, { method: "DELETE" });
}

export async function importPdf(file: File): Promise<Book> {
  const body = new FormData();
  body.set("file", file);
  const created = await request<ApiBook>("/api/books/", { method: "POST", body });
  return mapBook(created, await getApiChapters(created.id));
}

export function pdfUrl(bookId: string) {
  return `${API_BASE}/api/books/${bookId}/file`;
}

export async function saveReadingPosition(book: Book, page: number) {
  const chapterIndex = book.chapters.findIndex(
    (chapter) => page >= chapter.start && page <= chapter.end,
  );
  const chapterId = book.chapters[Math.max(0, chapterIndex)]?.id ?? null;
  await request(`/api/books/${book.id}/reading-position`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ current_page: page, current_chapter_id: chapterId }),
  });
}

export async function saveListeningPosition(
  book: Book,
  chapterIndex: number,
  seconds: number,
  pageNumber?: number,
  segmentIndex?: number,
) {
  const chapterId = book.chapters[chapterIndex]?.id ?? null;
  await request(`/api/books/${book.id}/listening-position`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      listening_chapter_id: chapterId,
      listening_position_seconds: seconds,
      listening_page_number: pageNumber ?? null,
      listening_chunk_index: segmentIndex ?? null,
    }),
  });
}

export async function getChapterInsights(
  book: Book,
  chapterIndex: number,
): Promise<ChapterInsight | null> {
  const chapterId = book.chapters[chapterIndex]?.id;
  if (!chapterId) return null;
  try {
    const result = await request<ApiInsights>(`/api/chapters/${chapterId}/insights`);
    return mapInsights(book.id, chapterIndex, result);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function generateChapterInsights(
  book: Book,
  chapterIndex: number,
): Promise<ChapterInsight> {
  const chapterId = book.chapters[chapterIndex]?.id;
  if (!chapterId) throw new Error("Chapter details are not available from the backend.");
  const result = await request<ApiInsights>(`/api/chapters/${chapterId}/insights/generate`, {
    method: "POST",
  });
  return mapInsights(book.id, chapterIndex, result);
}

export async function explainPassage(book: Book, chapterIndex: number, selectedText: string) {
  const chapterId = book.chapters[chapterIndex]?.id;
  if (!chapterId) throw new Error("Chapter details are not available from the backend.");
  return request<{ explanation: string; saved: boolean }>(`/api/chapters/${chapterId}/explain`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ selected_text: selectedText, save: false }),
  });
}

export async function savePassageExplanation(
  book: Book,
  chapterIndex: number,
  selectedText: string,
  explanation: string,
) {
  const chapterId = book.chapters[chapterIndex]?.id;
  if (!chapterId) throw new Error("Chapter details are not available from the backend.");
  const current = await getChapterInsights(book, chapterIndex);
  const saved = [...(current?.content.explanations ?? []), { q: selectedText, a: explanation }];
  const currentApi = current
    ? await request<ApiInsights>(`/api/chapters/${chapterId}/insights`)
    : null;
  const savedExplanations = [
    ...(currentApi?.saved_explanations ?? []),
    { selected_text: selectedText, explanation },
  ];
  await request(`/api/chapters/${chapterId}/insights`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ saved_explanations: savedExplanations }),
  });
  return saved;
}

export async function askChapterQuestion(
  book: Book,
  chapterIndex: number,
  question: string,
  conversationHistory: QuestionMessage[],
  selectedPassage?: string,
) {
  const chapterId = book.chapters[chapterIndex]?.id;
  if (!chapterId) throw new Error("Chapter details are not available from the backend.");
  return request<{ answer: string }>(`/api/chapters/${chapterId}/questions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      selected_passage: selectedPassage ?? null,
      conversation_history: conversationHistory,
    }),
  });
}

export async function prepareChapterAudio(chapterId: string) {
  return request<{
    chapter_id: string;
    status: string;
    total_chunks: number;
    available_chunks: number[];
  }>(`/api/chapters/${chapterId}/audio/prepare`, { method: "POST" });
}

export function chapterAudioUrl(chapterId: string, segment: number) {
  return `${API_BASE}/api/chapters/${chapterId}/audio/${segment}`;
}

export async function answerAudio(book: Book, chapterIndex: number, text: string) {
  const chapterId = book.chapters[chapterIndex]?.id;
  if (!chapterId) throw new Error("Chapter details are not available from the backend.");
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/chapters/${chapterId}/answers/audio`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
  } catch {
    throw new Error("Book Warm backend is unavailable. Start the backend or use demo mode.");
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      message = ((await response.json()) as { detail?: string }).detail ?? message;
    } catch {
      /* use status */
    }
    throw new Error(message);
  }
  return URL.createObjectURL(await response.blob());
}

export async function preparePageAudio(bookId: string, pageNumber: number) {
  return request<{
    book_id: string;
    page_number: number;
    status: string;
    total_chunks: number;
    available_chunks: number[];
  }>(`/api/books/${bookId}/pages/${pageNumber}/audio/prepare`, { method: "POST" });
}

export function pageAudioUrl(bookId: string, pageNumber: number, chunkIndex: number) {
  return `${API_BASE}/api/books/${bookId}/pages/${pageNumber}/audio/${chunkIndex}`;
}
