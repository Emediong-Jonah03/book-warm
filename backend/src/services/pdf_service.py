import re
from dataclasses import dataclass

import pymupdf


@dataclass(frozen=True)
class ExtractedChapter:
    title: str
    chapter_number: int
    start_page: int
    end_page: int
    extracted_text: str


@dataclass(frozen=True)
class ExtractedPdf:
    title: str | None
    author: str | None
    total_pages: int
    chapters: list[ExtractedChapter]


_CHAPTER_HEADING = re.compile(
    r"^\s*(chapter|part)\s+([0-9]+|[ivxlcdm]+|[a-z]+)\b\s*[:.\-–—]?\s*(.*?)\s*$",
    re.IGNORECASE,
)


def _split_into_chapters(pages: list[str]) -> list[ExtractedChapter]:
    sections: list[tuple[str | None, list[str], list[int]]] = []
    current_heading: str | None = None
    current_lines: list[str] = []
    current_pages: list[int] = []
    found_heading = False

    for page_index, page_text in enumerate(pages):
        for line in page_text.splitlines():
            match = _CHAPTER_HEADING.match(line)
            if match:
                if current_lines and any(part.strip() for part in current_lines):
                    sections.append((current_heading, current_lines, current_pages))
                current_heading = line.strip()
                current_lines = [line]
                current_pages = [page_index + 1]
                found_heading = True
            else:
                current_lines.append(line)
                if current_lines and (not current_pages or current_pages[-1] != page_index + 1):
                    current_pages.append(page_index + 1)

    if current_lines and any(part.strip() for part in current_lines):
        sections.append((current_heading, current_lines, current_pages))

    if not found_heading:
        text = "\n\n".join(text.strip() for text in pages if text.strip())
        return [
            ExtractedChapter(
                title="Full book",
                chapter_number=1,
                start_page=1,
                end_page=max(1, len(pages)),
                extracted_text=text,
            )
        ]

    chapters: list[ExtractedChapter] = []
    for heading, lines, page_numbers in sections:
        chapter_text = "\n".join(lines).strip()
        if not chapter_text:
            continue
        title = "Introduction" if heading is None else heading
        title_match = _CHAPTER_HEADING.match(title)
        if title_match:
            title = " ".join(part for part in title_match.groups() if part).strip()
        chapters.append(
            ExtractedChapter(
                title=title[:255] or f"Chapter {len(chapters) + 1}",
                chapter_number=len(chapters) + 1,
                start_page=min(page_numbers) if page_numbers else 1,
                end_page=max(page_numbers) if page_numbers else max(1, len(pages)),
                extracted_text=chapter_text,
            )
        )

    return chapters


def extract_pdf(content: bytes) -> ExtractedPdf:
    try:
        with pymupdf.open(stream=content, filetype="pdf") as document:
            if document.is_encrypted and not document.authenticate(""):
                raise ValueError("Password-protected PDFs are not supported")
            page_texts = [page.get_text("text") for page in document]
            metadata = document.metadata or {}
            title = (metadata.get("title") or "").strip() or None
            author = (metadata.get("author") or "").strip() or None
            if not page_texts:
                raise ValueError("The PDF does not contain any pages")
            chapters = _split_into_chapters(page_texts)
            if not any(chapter.extracted_text for chapter in chapters):
                raise ValueError("No readable text was found in the PDF")
            return ExtractedPdf(
                title=title,
                author=author,
                total_pages=len(page_texts),
                chapters=chapters,
            )
    except (pymupdf.FileDataError, pymupdf.EmptyFileError) as exc:
        raise ValueError("The uploaded file is not a readable PDF") from exc
