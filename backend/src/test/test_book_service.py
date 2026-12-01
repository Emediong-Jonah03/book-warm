import os
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock
from pathlib import Path

import pymupdf
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from services import book_service


@pytest.mark.asyncio
async def test_listening_position_persists_page_and_segment_without_database():
    book_id = uuid.uuid4()
    chapter_id = uuid.uuid4()
    book = SimpleNamespace(
        id=book_id,
        total_pages=20,
        listening_chapter_id=None,
        listening_position_seconds=0,
        listening_page_number=None,
        listening_chunk_index=None,
    )
    chapter = SimpleNamespace(id=chapter_id, book_id=book_id)
    db = SimpleNamespace(
        get=AsyncMock(side_effect=[book, chapter]),
        commit=AsyncMock(),
        refresh=AsyncMock(),
    )

    result = await book_service.update_listening_position(
        db,
        book_id=book_id,
        listening_chapter_id=chapter_id,
        listening_position_seconds=4.25,
        listening_page_number=8,
        listening_chunk_index=2,
    )

    assert result is book
    assert book.listening_page_number == 8
    assert book.listening_chunk_index == 2
    assert book.listening_position_seconds == 4.25
    db.commit.assert_awaited_once()


def pdf_bytes() -> bytes:
    document = pymupdf.open()
    page = document.new_page()
    page.insert_text((72, 72), "Chapter 1: First Steps\nA little readable chapter text.")
    result = document.tobytes()
    document.close()
    return result


@pytest.mark.asyncio
async def test_import_progress_and_delete_are_local_and_independent(tmp_path, monkeypatch):
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        pytest.skip("DATABASE_URL is not configured")
    if database_url.startswith("postgresql://"):
        database_url = database_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    books_dir = tmp_path / "books"
    audio_dir = tmp_path / "audio"
    monkeypatch.setattr(book_service, "BOOKS_DIR", books_dir)
    monkeypatch.setattr(book_service, "AUDIO_DIR", audio_dir)
    engine = create_async_engine(database_url, pool_pre_ping=True)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    book = None
    try:
        async with sessions() as db:
            book = await book_service.import_pdf_book(
                db,
                content=pdf_bytes(),
                filename="sample.pdf",
            )
            assert book.title == "sample"
            assert book.author is None
            assert Path(book.file_path).is_file()
            chapters = await book_service.list_chapters_for_book(db, book_id=book.id)
            assert chapters is not None and len(chapters) == 1
            chapter = chapters[0]

            book = await book_service.update_reading_position(
                db,
                book_id=book.id,
                current_page=1,
                current_chapter_id=chapter.id,
            )
            book = await book_service.update_listening_position(
                db,
                book_id=book.id,
                listening_chapter_id=chapter.id,
                listening_position_seconds=12.5,
                listening_page_number=1,
                listening_chunk_index=2,
            )
            assert book.current_page == 1
            assert book.current_chapter_id == chapter.id
            assert book.listening_chapter_id == chapter.id
            assert book.listening_position_seconds == 12.5
            assert book.listening_page_number == 1
            assert book.listening_chunk_index == 2

            pdf_path = Path(book.file_path)
            assert await book_service.delete_book_and_artifacts(db, book_id=book.id)
            assert not pdf_path.exists()
            book = None
    finally:
        if book is not None:
            async with sessions() as db:
                await book_service.delete_book_and_artifacts(db, book_id=book.id)
        await engine.dispose()
