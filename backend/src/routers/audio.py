
import uuid
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.responses import FileResponse

from database.db import get_db
from services import audio_service

router = APIRouter(
    prefix="/api/chapters",
    tags=["audio"],
)


class AudioPrepareResponse(BaseModel):
    chapter_id: uuid.UUID
    status: Literal["pending", "processing", "completed", "failed"]
    total_chunks: int
    available_chunks: list[int]


class AnswerAudioRequest(BaseModel):
    text: str = Field(min_length=1, max_length=20000)


@router.post(
    "/{chapter_id}/audio/prepare",
    response_model=AudioPrepareResponse,
)
async def prepare_chapter_audio(
    chapter_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> AudioPrepareResponse:
    try:
        result = await audio_service.prepare_chapter_audio(db=db, chapter_id=chapter_id)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Audio narration is not available",
        ) from exc

    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter not found",
        )

    return AudioPrepareResponse(**result)


@router.post("/{chapter_id}/answers/audio")
async def synthesize_answer_audio(
    chapter_id: uuid.UUID,
    request: AnswerAudioRequest,
    db: AsyncSession = Depends(get_db),
):
    chapter = await audio_service.get_chapter_by_id(db=db, chapter_id=chapter_id)
    if chapter is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found")
    try:
        audio_path = await audio_service.synthesize_answer_text(
            request.text,
            book_id=str(chapter.book_id),
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Audio narration is not available",
        ) from exc
    return FileResponse(path=audio_path, media_type="audio/wav", filename="answer.wav")


@router.get(
    "/{chapter_id}/audio/{chunk_index}",
)
async def get_audio_chunk(
    chapter_id: uuid.UUID,
    chunk_index: int,
    db: AsyncSession = Depends(get_db),
):
    if chunk_index < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chunk index cannot be negative",
        )

    try:
        audio_path: Path | None = await audio_service.get_audio_chunk_path(
            db=db,
            chapter_id=chapter_id,
            chunk_index=chunk_index,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Audio narration is not available",
        ) from exc

    if audio_path is None or not audio_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Audio chunk not found or not ready",
        )

    return FileResponse(
        path=audio_path,
        media_type="audio/wav",
        filename=audio_path.name,
    )



page_audio_router = APIRouter(
    prefix="/api/books",
    tags=["page-audio"],
)


class PageAudioPrepareResponse(BaseModel):
    book_id: uuid.UUID
    page_number: int
    status: Literal["pending", "processing", "completed", "failed"]
    total_chunks: int
    available_chunks: list[int]


@page_audio_router.post(
    "/{book_id}/pages/{page_number}/audio/prepare",
    response_model=PageAudioPrepareResponse,
)
async def prepare_page_audio(
    book_id: uuid.UUID,
    page_number: int,
    db: AsyncSession = Depends(get_db),
) -> PageAudioPrepareResponse:
    if page_number < 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Page number must be positive")
    try:
        result = await audio_service.prepare_page_audio(
            db=db,
            book_id=book_id,
            page_number=page_number,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Audio narration is not available",
        ) from exc
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book or PDF page not found")
    return PageAudioPrepareResponse(**result)


@page_audio_router.get("/{book_id}/pages/{page_number}/audio/{chunk_index}")
async def get_page_audio_chunk(
    book_id: uuid.UUID,
    page_number: int,
    chunk_index: int,
    db: AsyncSession = Depends(get_db),
):
    if page_number < 1 or chunk_index < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Page number must be positive and chunk index cannot be negative",
        )
    try:
        audio_path = await audio_service.get_page_audio_chunk_path(
            db=db,
            book_id=book_id,
            page_number=page_number,
            chunk_index=chunk_index,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Audio narration is not available",
        ) from exc
    if audio_path is None or not audio_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page audio chunk not found")
    return FileResponse(path=audio_path, media_type="audio/wav", filename=audio_path.name)
