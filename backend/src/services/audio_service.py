import asyncio
import hashlib
import re
import threading
import wave
from functools import lru_cache
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

import pymupdf

from core.config import AUDIO_DIR, BACKEND_ROOT, BOOKS_DIR
from models.data_tables import Book, Chapter
from services.book_service import get_chapter_by_id, get_book_by_id

VOICE_MODEL = BACKEND_ROOT / "models" / "piper" / "ljspeech.onnx"
VOICE_CONFIG = BACKEND_ROOT / "models" / "piper" / "ljspeech.onnx.json"
_voice_lock = threading.Lock()


@lru_cache(maxsize=1)
def _load_voice():
    from piper import PiperVoice

    if not VOICE_MODEL.is_file() or not VOICE_CONFIG.is_file():
        raise FileNotFoundError("The configured voice model is unavailable")
    return PiperVoice.load(VOICE_MODEL, VOICE_CONFIG, use_cuda=False)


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


def _synthesize(text: str, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(".wav.tmp")
    with _voice_lock:
        voice = _load_voice()
        with wave.open(str(temporary), "wb") as wav_file:
            voice.synthesize_wav(text, wav_file)
    temporary.replace(target)


def _chapter_audio_paths(chapter: Chapter) -> tuple[str, list[Path]]:
    chunks = _split_text(chapter.extracted_text or "")
    fingerprint = hashlib.sha256((chapter.extracted_text or "").encode("utf-8")).hexdigest()[:16]
    directory = AUDIO_DIR / str(chapter.book_id) / str(chapter.id)
    return fingerprint, [directory / f"{fingerprint}-{index}.wav" for index in range(len(chunks))]


async def prepare_chapter_audio(db: AsyncSession, *, chapter_id):
    chapter = await get_chapter_by_id(db=db, chapter_id=chapter_id)
    if chapter is None:
        return None
    chunks = _split_text(chapter.extracted_text or "")
    _, paths = _chapter_audio_paths(chapter)
    try:
        if chunks and not paths[0].is_file():
            await asyncio.to_thread(_synthesize, chunks[0], paths[0])
    except FileNotFoundError as exc:
        raise RuntimeError("Piper voice model is not installed") from exc
    available_chunks = [index for index, path in enumerate(paths) if path.is_file()]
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
    path = paths[chunk_index]
    if not path.is_file():
        try:
            await asyncio.to_thread(_synthesize, chunks[chunk_index], path)
        except FileNotFoundError as exc:
            raise RuntimeError("Piper voice model is not installed") from exc
    return path


async def synthesize_answer_text(answer: str, *, book_id: str | None = None) -> Path:
    normalized = answer.strip()
    if not normalized:
        raise ValueError("Answer text cannot be empty")
    digest = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
    if book_id:
        target = AUDIO_DIR / str(book_id) / "answers" / f"{digest}.wav"
    else:
        target = AUDIO_DIR / "answers" / f"{digest}.wav"
    if not target.is_file():
        try:
            await asyncio.to_thread(_synthesize, normalized, target)
        except FileNotFoundError as exc:
            raise RuntimeError("Piper voice model is not installed") from exc
    return target



def _page_audio_paths(book_id: str, page_number: int, text: str) -> tuple[list[str], list[Path]]:
    chunks = _split_text(text)
    fingerprint = hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]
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
        if chunks and not paths[0].is_file():
            await asyncio.to_thread(_synthesize, chunks[0], paths[0])
    except FileNotFoundError as exc:
        raise RuntimeError("Piper voice model is not installed") from exc
    available_chunks = [index for index, path in enumerate(paths) if path.is_file()]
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
    path = paths[chunk_index]
    if not path.is_file():
        try:
            await asyncio.to_thread(_synthesize, chunks[chunk_index], path)
        except FileNotFoundError as exc:
            raise RuntimeError("Piper voice model is not installed") from exc
    return path
