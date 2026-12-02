import asyncio
import hashlib
import re
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

import pymupdf

from core.config import AUDIO_DIR, BOOKS_DIR
from models.data_tables import Book, Chapter
from services.book_service import get_chapter_by_id, get_book_by_id
from services.audio_providers import audio_cache_variant, synthesize_audio

_audio_locks: dict[Path, asyncio.Lock] = {}


def _split_text(text: str, max_chars: int = 700) -> list[str]:
    normalized = re.sub(r"\s+", " ", text).strip()
    if not normalized:
        return []
    sentences = re.split(r"(?<=[.!?])\s+", normalized)
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        while len(sentence) > max_chars:
            cut = sentence.rfind(" ", 0, max_chars + 1)
            cut = cut if cut > 0 else max_chars
            part, sentence = sentence[:cut].strip(), sentence[cut:].strip()
            if current:
                chunks.append(current)
                current = ""
            chunks.append(part)
        candidate = f"{current} {sentence}".strip()
        if current and len(candidate) > max_chars:
            chunks.append(current)
            current = sentence
        else:
            current = candidate
    if current:
        chunks.append(current)
    return chunks


def _cached_audio_path(target: Path) -> Path | None:
    for provider in ("kokoro", "piper"):
        candidate = target.with_name(f"{target.stem}.{provider}.wav")
        if candidate.is_file():
            return candidate
    return target if target.is_file() else None


def _synthesize(text: str, target: Path) -> Path:
    return synthesize_audio(text, target)


async def _ensure_audio(text: str, target: Path) -> Path:
    lock = _audio_locks.setdefault(target, asyncio.Lock())
    async with lock:
        cached = _cached_audio_path(target)
        if cached is not None:
            return cached
        await asyncio.to_thread(_synthesize, text, target)
        return _cached_audio_path(target) or target


async def _prepare_remaining_audio(chunks: list[str], paths: list[Path]) -> None:
    """Generate later segments while the first segment is already playing."""
    for text, path in zip(chunks[1:], paths[1:]):
        if _cached_audio_path(path) is None:
            try:
                await _ensure_audio(text, path)
            except Exception:
                # The audio endpoint can retry a failed segment when it is requested.
                return


def _chapter_audio_paths(chapter: Chapter) -> tuple[str, list[Path]]:
    chunks = _split_text(chapter.extracted_text or "")
    fingerprint = hashlib.sha256(
        f"{audio_cache_variant()}:{chapter.extracted_text or ''}".encode("utf-8")
    ).hexdigest()[:16]
    directory = AUDIO_DIR / str(chapter.book_id) / str(chapter.id)
    return fingerprint, [directory / f"{fingerprint}-{index}.wav" for index in range(len(chunks))]


async def prepare_chapter_audio(db: AsyncSession, *, chapter_id):
    chapter = await get_chapter_by_id(db=db, chapter_id=chapter_id)
    if chapter is None:
        return None
    chunks = _split_text(chapter.extracted_text or "")
    _, paths = _chapter_audio_paths(chapter)
    try:
        if chunks and _cached_audio_path(paths[0]) is None:
            await _ensure_audio(chunks[0], paths[0])
    except FileNotFoundError as exc:
        raise RuntimeError("Piper voice model is not installed") from exc
    if len(chunks) > 1 and any(_cached_audio_path(path) is None for path in paths[1:]):
        asyncio.create_task(_prepare_remaining_audio(chunks, paths))
    available_chunks = [
        index for index, path in enumerate(paths)
        if _cached_audio_path(path) is not None
    ]
    return {
        "chapter_id": chapter.id,
        "status": (
            "failed" if not paths else
            "completed" if len(available_chunks) == len(paths) else
            "processing"
        ),
        "total_chunks": len(paths),
        "available_chunks": available_chunks,
    }


async def get_audio_chunk_path(
    db: AsyncSession,
    *,
    chapter_id,
    chunk_index: int,
) -> Path | None:
    chapter = await get_chapter_by_id(db=db, chapter_id=chapter_id)
    if chapter is None:
        return None
    chunks = _split_text(chapter.extracted_text or "")
    _, paths = _chapter_audio_paths(chapter)
    if chunk_index >= len(paths):
        return None
    path = _cached_audio_path(paths[chunk_index])
    if path is None:
        try:
            path = await _ensure_audio(chunks[chunk_index], paths[chunk_index])
        except FileNotFoundError as exc:
            raise RuntimeError("Piper voice model is not installed") from exc
    return path


async def synthesize_answer_text(answer: str, *, book_id: str | None = None) -> Path:
    normalized = answer.strip()
    if not normalized:
        raise ValueError("Answer text cannot be empty")
    digest = hashlib.sha256(
        f"{audio_cache_variant()}:{normalized}".encode("utf-8")
    ).hexdigest()
    if book_id:
        target = AUDIO_DIR / str(book_id) / "answers" / f"{digest}.wav"
    else:
        target = AUDIO_DIR / "answers" / f"{digest}.wav"
    cached_path = _cached_audio_path(target)
    if cached_path is not None:
        return cached_path
    try:
        await asyncio.to_thread(_synthesize, normalized, target)
        return _cached_audio_path(target) or target
    except FileNotFoundError as exc:
        raise RuntimeError("Piper voice model is not installed") from exc



def _page_audio_paths(book_id: str, page_number: int, text: str) -> tuple[list[str], list[Path]]:
    chunks = _split_text(text)
    fingerprint = hashlib.sha256(
        f"{audio_cache_variant()}:{text}".encode("utf-8")
    ).hexdigest()[:16]
    directory = AUDIO_DIR / str(book_id) / "pages" / str(page_number)
    return chunks, [directory / f"{fingerprint}-{index}.wav" for index in range(len(chunks))]


async def get_book_page_text(
    db: AsyncSession,
    *,
    book_id,
    page_number: int,
) -> str | None:
    book = await get_book_by_id(db=db, book_id=book_id)
    if book is None:
        return None
    if book.total_pages is not None and page_number > book.total_pages:
        raise ValueError("Page number exceeds the book's page count")

    pdf_path = Path(book.file_path).resolve()
    try:
        pdf_path.relative_to(BOOKS_DIR.resolve())
    except ValueError:
        return None
    if not pdf_path.is_file():
        return None

    def extract_page() -> str:
        with pymupdf.open(pdf_path) as document:
            if page_number < 1 or page_number > document.page_count:
                raise ValueError("Page number is outside the PDF")
            return document.load_page(page_number - 1).get_text("text").strip()

    return await asyncio.to_thread(extract_page)


async def prepare_page_audio(
    db: AsyncSession,
    *,
    book_id,
    page_number: int,
):
    text = await get_book_page_text(db, book_id=book_id, page_number=page_number)
    if text is None:
        return None
    chunks, paths = _page_audio_paths(str(book_id), page_number, text)
    try:
        if chunks and _cached_audio_path(paths[0]) is None:
            await _ensure_audio(chunks[0], paths[0])
    except FileNotFoundError as exc:
        raise RuntimeError("Piper voice model is not installed") from exc
    if len(chunks) > 1 and any(_cached_audio_path(path) is None for path in paths[1:]):
        asyncio.create_task(_prepare_remaining_audio(chunks, paths))
    available_chunks = [
        index for index, path in enumerate(paths)
        if _cached_audio_path(path) is not None
    ]
    return {
        "book_id": book_id,
        "page_number": page_number,
        "status": (
            "failed" if not paths else
            "completed" if len(available_chunks) == len(paths) else
            "processing"
        ),
        "total_chunks": len(paths),
        "available_chunks": available_chunks,
    }


async def get_page_audio_chunk_path(
    db: AsyncSession,
    *,
    book_id,
    page_number: int,
    chunk_index: int,
) -> Path | None:
    text = await get_book_page_text(db, book_id=book_id, page_number=page_number)
    if text is None:
        return None
    chunks, paths = _page_audio_paths(str(book_id), page_number, text)
    if chunk_index < 0 or chunk_index >= len(paths):
        return None
    path = _cached_audio_path(paths[chunk_index])
    if path is None:
        try:
            path = await _ensure_audio(chunks[chunk_index], paths[chunk_index])
        except FileNotFoundError as exc:
            raise RuntimeError("Piper voice model is not installed") from exc
    return path
