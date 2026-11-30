import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from database.db import async_session_factory
from fastapi import APIRouter, HTTPException, Query, status
from schema.schema import BookCreate, BookRead, ChapterRead
from services import book_service
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(
    prefix="/api/books",
    tags=["books"],
)


@asynccontextmanager
async def get_session() -> AsyncIterator[AsyncSession]:
    async with async_session_factory() as session:
        yield session


@router.post("/", response_model=BookRead, status_code=status.HTTP_201_CREATED)
async def import_book(book_in: BookCreate) -> BookRead:
    async with get_session() as db:
        return await book_service.import_pdf_book(db=db, book_in=book_in)


@router.get("/", response_model=list[BookRead])
async def list_books(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
) -> list[BookRead]:
    async with get_session() as db:
        return await book_service.list_books(db=db, skip=skip, limit=limit)


@router.get("/{book_id}", response_model=BookRead)
async def get_book(book_id: uuid.UUID) -> BookRead:
    async with get_session() as db:
        book = await book_service.get_book_by_id(db=db, book_id=book_id)
    if book is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found",
        )
    return book


@router.delete("/{book_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_book(book_id: uuid.UUID) -> None:
    async with get_session() as db:
        deleted = await book_service.delete_book_and_artifacts(
            db=db, book_id=book_id
        )
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found",
        )


@router.get("/{book_id}/chapters", response_model=list[ChapterRead])
async def list_book_chapters(book_id: uuid.UUID) -> list[ChapterRead]:
    async with get_session() as db:
        chapters = await book_service.list_chapters_for_book(
            db=db, book_id=book_id
        )
    if chapters is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found",
        )
    return chapters