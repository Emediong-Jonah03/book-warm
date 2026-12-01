
import uuid
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.responses import FileResponse

from core.config import BOOKS_DIR
from database.db import get_db
from schema.schema import (
    BookRead,
    ChapterRead,
    ListeningPositionUpdate,
    ReadingPositionUpdate,
)
from services import book_service

router = APIRouter(
    prefix="/api/books",
    tags=["books"],
)


@router.post(
    "/",
    response_model=BookRead,
    status_code=status.HTTP_201_CREATED,
)
async def import_book(
    file: UploadFile = File(...),
    title: str | None = Form(default=None, max_length=255),
    author: str | None = Form(default=None, max_length=255),
    db: AsyncSession = Depends(get_db),
) -> BookRead:
    from core.config import MAX_PDF_SIZE_BYTES

    if file.content_type not in {"application/pdf", "application/octet-stream"}:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Upload a PDF file",
        )
    content = await file.read(MAX_PDF_SIZE_BYTES + 1)
    if len(content) > MAX_PDF_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="PDF exceeds the configured upload limit",
        )
    try:
        return await book_service.import_pdf_book(
            db=db,
            content=content,
            filename=file.filename or "book.pdf",
            title=title,
            author=author,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc


@router.get(
    "/",
    response_model=list[BookRead],
)
async def list_books(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> list[BookRead]:
    return await book_service.list_books(
        db=db,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/{book_id}",
    response_model=BookRead,
)
async def get_book(
    book_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> BookRead:
    book = await book_service.get_book_by_id(
        db=db,
        book_id=book_id,
    )

    if book is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found",
        )

    return book


@router.get("/{book_id}/file")
async def get_book_file(
    book_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    book = await book_service.get_book_by_id(db=db, book_id=book_id)
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")
    path = Path(book.file_path).resolve()
    try:
        path.relative_to(BOOKS_DIR.resolve())
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF not found") from exc
    if not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF not found")
    return FileResponse(
        path=path,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{path.name}"'},
    )


@router.delete(
    "/{book_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_book(
    book_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> Response:
    deleted = await book_service.delete_book_and_artifacts(
        db=db,
        book_id=book_id,
    )

    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found",
        )

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/{book_id}/chapters",
    response_model=list[ChapterRead],
)
async def list_book_chapters(
    book_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> list[ChapterRead]:
    chapters = await book_service.list_chapters_for_book(
        db=db,
        book_id=book_id,
    )
    if chapters is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found",
        )
    return chapters


@router.put("/{book_id}/reading-position", response_model=BookRead)
async def save_reading_position(
    book_id: uuid.UUID,
    position: ReadingPositionUpdate,
    db: AsyncSession = Depends(get_db),
) -> BookRead:
    try:
        book = await book_service.update_reading_position(
            db=db,
            book_id=book_id,
            current_page=position.current_page,
            current_chapter_id=position.current_chapter_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")
    return book

@router.put("/{book_id}/listening-position", response_model=BookRead)
async def save_listening_position(
    book_id: uuid.UUID,
    position: ListeningPositionUpdate,
    db: AsyncSession = Depends(get_db),
) -> BookRead:
    try:
        book = await book_service.update_listening_position(
            db=db,
            book_id=book_id,
            listening_chapter_id=position.listening_chapter_id,
            listening_position_seconds=position.listening_position_seconds,
            listening_page_number=position.listening_page_number,
            listening_chunk_index=position.listening_chunk_index,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")
    return book
