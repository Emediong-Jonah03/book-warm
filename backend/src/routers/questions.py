import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from database.db import get_db
from schema.schema import ChapterQuestionRequest, ChapterQuestionResponse
from services.question_service import answer_chapter_question

router = APIRouter(prefix="/api/chapters", tags=["questions"])


@router.post(
    "/{chapter_id}/questions",
    response_model=ChapterQuestionResponse,
)
async def ask_chapter_question(
    chapter_id: uuid.UUID,
    request: ChapterQuestionRequest,
    db: AsyncSession = Depends(get_db),
) -> ChapterQuestionResponse:
    answer = await answer_chapter_question(
        db=db,
        chapter_id=chapter_id,
        request=request,
    )
    if answer is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found")
    return ChapterQuestionResponse(answer=answer)
