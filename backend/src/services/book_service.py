import asyncio
import shutil
import uuid
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import AUDIO_DIR, BOOKS_DIR
from models.data_tables import Book, Chapter
from schema.schema import ChapterUpdate
from services.pdf_service import extract_pdf


def _managed_path(path: str, root: Path) -> Path | None:
    candidate = Path(path).resolve()
    try:
        candidate.relative_to(root.resolve())
    except ValueError:
        return None
    return candidate


async def import_pdf_book(
    db: AsyncSession,
    *,
    content: bytes,
    filename: str,
    title: str | None = None,
    author: str | None = None,
) -> Book:
    pdf = await asyncio.to_thread(extract_pdf, content)
    book_id = uuid.uuid4()
    BOOKS_DIR.mkdir(parents=True, exist_ok=True)
    stored_path = BOOKS_DIR / f"{book_id}.pdf"
    await asyncio.to_thread(stored_path.write_bytes, content)

    book = Book(
        id=book_id,
        title=(title or pdf.title or Path(filename).stem or "Untitled book")[:255],
        author=author or pdf.author,
        file_path=str(stored_path),
        total_pages=pdf.total_pages,
    )
    db.add(book)
    db.add_all(
        Chapter(
            book_id=book_id,
            title=chapter.title,
            chapter_number=chapter.chapter_number,
            start_page=chapter.start_page,
            end_page=chapter.end_page,
            extracted_text=chapter.extracted_text,
            processing_status="pending",
        )
        for chapter in pdf.chapters
    )
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        await asyncio.to_thread(stored_path.unlink, missing_ok=True)
        raise
    await db.refresh(book)
    return book


async def list_books(db: AsyncSession, *, skip: int = 0, limit: int = 20):
    result = await db.execute(select(Book).order_by(Book.created_at.desc()).offset(skip).limit(limit))
    return list(result.scalars().all())


async def get_book_by_id(db: AsyncSession, *, book_id: uuid.UUID) -> Book | None:
    return await db.get(Book, book_id)


async def delete_book_and_artifacts(db: AsyncSession, *, book_id: uuid.UUID) -> bool:
    book = await db.get(Book, book_id)
    if book is None:
        return False
    managed_pdf = _managed_path(book.file_path, BOOKS_DIR)
    await db.delete(book)
    await db.commit()
    if managed_pdf is not None:
        await asyncio.to_thread(managed_pdf.unlink, missing_ok=True)
    audio_directory = _managed_path(str(AUDIO_DIR / str(book_id)), AUDIO_DIR)
    if audio_directory is not None and audio_directory.is_dir():
        await asyncio.to_thread(shutil.rmtree, audio_directory, True)
    return True


async def list_chapters_for_book(db: AsyncSession, *, book_id: uuid.UUID):
    if await db.get(Book, book_id) is None:
        return None
    result = await db.execute(
        select(Chapter)
        .where(Chapter.book_id == book_id)
        .order_by(Chapter.chapter_number)
    )
    return list(result.scalars().all())


async def get_chapter_by_id(db: AsyncSession, *, chapter_id: uuid.UUID) -> Chapter | None:
    return await db.get(Chapter, chapter_id)


async def update_chapter(
    db: AsyncSession,
    *,
    chapter_id: uuid.UUID,
    chapter_in: ChapterUpdate,
) -> Chapter | None:
    chapter = await db.get(Chapter, chapter_id)
    if chapter is None:
        return None
    for field, value in chapter_in.model_dump(exclude_unset=True).items():
        setattr(chapter, field, value)
    await db.commit()
    await db.refresh(chapter)
    return chapter


async def update_reading_position(
    db: AsyncSession,
    *,
    book_id: uuid.UUID,
    current_page: int,
    current_chapter_id: uuid.UUID | None,
) -> Book | None:
    book = await db.get(Book, book_id)
    if book is None:
        return None
    if book.total_pages is not None and current_page > book.total_pages:
        raise ValueError("current_page exceeds the book's page count")
    if current_chapter_id is not None:
        chapter = await db.get(Chapter, current_chapter_id)
        if chapter is None or chapter.book_id != book_id:
            raise ValueError("current_chapter_id must belong to this book")
    book.current_page = current_page
    book.current_chapter_id = current_chapter_id
    await db.commit()
    await db.refresh(book)
    return book


async def update_listening_position(
    db: AsyncSession,
    *,
    book_id: uuid.UUID,
    listening_chapter_id: uuid.UUID | None,
    listening_position_seconds: float,
    listening_page_number: int | None = None,
    listening_chunk_index: int | None = None,
) -> Book | None:
    book = await db.get(Book, book_id)
    if book is None:
        return None
    if listening_chapter_id is not None:
        chapter = await db.get(Chapter, listening_chapter_id)
        if chapter is None or chapter.book_id != book_id:
            raise ValueError("listening_chapter_id must belong to this book")
    if listening_page_number is not None:
        if listening_page_number < 1 or (book.total_pages is not None and listening_page_number > book.total_pages):
            raise ValueError("listening_page_number must be within this book")
        if listening_chunk_index is None or listening_chunk_index < 0:
            raise ValueError("listening_chunk_index must be a non-negative integer")
    elif listening_chunk_index is not None:
        raise ValueError("listening_chunk_index requires listening_page_number")
    book.listening_chapter_id = listening_chapter_id
    book.listening_position_seconds = listening_position_seconds
    book.listening_page_number = listening_page_number
    book.listening_chunk_index = listening_chunk_index
    await db.commit()
    await db.refresh(book)
    return book
