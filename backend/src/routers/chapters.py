
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from database.db import get_db
from schema.schema import ChapterRead, ChapterUpdate
from services import book_service

router = APIRouter(
    prefix="/api/chapters",
    tags=["chapters"],
)


@router.get(
    "/{chapter_id}",
    response_model=ChapterRead,
)
async def get_chapter(
    chapter_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ChapterRead:
    chapter = await book_service.get_chapter_by_id(
        db=db,
        chapter_id=chapter_id,
    )

    if chapter is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter not found",
        )

    return chapter


@router.patch(
    "/{chapter_id}",
    response_model=ChapterRead,
)
async def update_chapter(
    chapter_id: uuid.UUID,
    chapter_in: ChapterUpdate,
    db: AsyncSession = Depends(get_db),
) -> ChapterRead:
    chapter = await book_service.update_chapter(
        db=db,
        chapter_id=chapter_id,
        chapter_in=chapter_in,
    )

    if chapter is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter not found",
        )

    return chapter
