
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from database.db import get_db
from schema.schema import ChapterInsightRead, ChapterInsightUpdate
from services import insight_service

router = APIRouter(
    prefix="/api/chapters",
    tags=["insights"],
)


class ExplainRequest(BaseModel):
    selected_text: str = Field(..., min_length=1, max_length=10000)
    save: bool = False


class ExplainResponse(BaseModel):
    explanation: str
    saved: bool


@router.get(
    "/{chapter_id}/insights",
    response_model=ChapterInsightRead,
)
async def get_chapter_insights(
    chapter_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ChapterInsightRead:
    insights = await insight_service.get_chapter_insights(
        db=db,
        chapter_id=chapter_id,
    )

    if insights is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter or its insights were not found",
        )

    return insights


@router.post(
    "/{chapter_id}/insights/generate",
    response_model=ChapterInsightRead,
    status_code=status.HTTP_200_OK,
)
async def generate_chapter_insights(
    chapter_id: uuid.UUID,
    regenerate: bool = False,
    db: AsyncSession = Depends(get_db),
) -> ChapterInsightRead:
    insights = await insight_service.generate_chapter_insights(
        db=db,
        chapter_id=chapter_id,
        regenerate=regenerate,
    )

    if insights is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter not found or has no extractable text",
        )

    return insights


@router.patch(
    "/{chapter_id}/insights",
    response_model=ChapterInsightRead,
)
async def update_chapter_insights(
    chapter_id: uuid.UUID,
    insights_in: ChapterInsightUpdate,
    db: AsyncSession = Depends(get_db),
) -> ChapterInsightRead:
    insights = await insight_service.update_chapter_insights(
        db=db,
        chapter_id=chapter_id,
        insights_in=insights_in,
    )

    if insights is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter insights not found",
        )

    return insights


@router.post(
    "/{chapter_id}/explain",
    response_model=ExplainResponse,
)
async def explain_selected_passage(
    chapter_id: uuid.UUID,
    request: ExplainRequest,
    db: AsyncSession = Depends(get_db),
) -> ExplainResponse:
    result = await insight_service.explain_selected_passage(
        db=db,
        chapter_id=chapter_id,
        selected_text=request.selected_text,
        save=request.save,
    )

    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chapter not found",
        )

    return ExplainResponse(
        explanation=result["explanation"],
        saved=result["saved"],
    )
