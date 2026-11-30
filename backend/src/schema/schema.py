import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ProcessingStatus = Literal["pending", "processing", "completed", "failed"]


class BookBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    author: str = Field(..., min_length=1, max_length=255)
    file_path: str = Field(..., min_length=1)
    total_pages: int | None = Field(default=None, ge=1)
    current_page: int = Field(default=1, ge=1)
    chapter_id: uuid.UUID | None = None
    listening_chapter_id: uuid.UUID | None = None
    listening_position_seconds: float = Field(default=0.0, ge=0.0)


class BookCreate(BookBase):
    pass


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    author: str | None = Field(default=None, min_length=1, max_length=255)
    file_path: str | None = Field(default=None, min_length=1)
    total_pages: int | None = Field(default=None, ge=1)
    current_page: int | None = Field(default=None, ge=1)
    chapter_id: uuid.UUID | None = None
    listening_chapter_id: uuid.UUID | None = None
    listening_position_seconds: float | None = Field(default=None, ge=0.0)


class BookRead(BookBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime


# --- Chapter ---


class ChapterBase(BaseModel):
    book_id: uuid.UUID
    title: str = Field(..., min_length=1, max_length=255)
    chapter_number: int = Field(..., ge=1)
    start_page: int | None = Field(default=None, ge=1)
    end_page: int | None = Field(default=None, ge=1)
    extracted_text: str | None = None
    processing_status: ProcessingStatus = "pending"
    total_chunks: int = Field(default=0, ge=0)
    processed_chunks: int = Field(default=0, ge=0)


class ChapterCreate(ChapterBase):
    pass


class ChapterUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    chapter_number: int | None = Field(default=None, ge=1)
    start_page: int | None = Field(default=None, ge=1)
    end_page: int | None = Field(default=None, ge=1)
    extracted_text: str | None = None
    processing_status: ProcessingStatus | None = None
    total_chunks: int | None = Field(default=None, ge=0)
    processed_chunks: int | None = Field(default=None, ge=0)


class ChapterRead(ChapterBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID


class ChapterInsightBase(BaseModel):
    chapter_id: uuid.UUID
    summary: str | None = None
    key_points: list[dict[str, Any]] = Field(default_factory=list)
    concepts: list[dict[str, Any]] = Field(default_factory=list)
    takeaways: list[dict[str, Any]] = Field(default_factory=list)
    saved_explanations: list[dict[str, Any]] = Field(default_factory=list)


class ChapterInsightCreate(ChapterInsightBase):
    pass


class ChapterInsightUpdate(BaseModel):
    summary: str | None = None
    key_points: list[dict[str, Any]] | None = None
    concepts: list[dict[str, Any]] | None = None
    takeaways: list[dict[str, Any]] | None = None
    saved_explanations: list[dict[str, Any]] | None = None


class ChapterInsightRead(ChapterInsightBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    updated_at: datetime