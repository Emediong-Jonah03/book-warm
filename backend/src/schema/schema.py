
import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ProcessingStatus = Literal["pending", "processing", "completed", "failed"]


class SchemaBase(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

class BookBase(SchemaBase):
    title: str = Field(..., min_length=1, max_length=255)
    author: str | None = Field(default=None, max_length=255)
    total_pages: int | None = Field(default=None, ge=1)
    current_page: int = Field(default=1, ge=1)
    current_chapter_id: uuid.UUID | None = None
    listening_chapter_id: uuid.UUID | None = None
    listening_position_seconds: float = Field(default=0.0, ge=0.0)
    listening_page_number: int | None = Field(default=None, ge=1)
    listening_chunk_index: int | None = Field(default=None, ge=0)


class BookCreate(SchemaBase):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    author: str | None = Field(default=None, max_length=255)


class BookUpdate(SchemaBase):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    author: str | None = Field(default=None, max_length=255)
    file_path: str | None = Field(default=None, min_length=1)
    total_pages: int | None = Field(default=None, ge=1)
    current_page: int | None = Field(default=None, ge=1)
    current_chapter_id: uuid.UUID | None = None
    listening_chapter_id: uuid.UUID | None = None
    listening_position_seconds: float | None = Field(default=None, ge=0.0)
    listening_page_number: int | None = Field(default=None, ge=1)
    listening_chunk_index: int | None = Field(default=None, ge=0)


class BookRead(BookBase):
    id: uuid.UUID
    created_at: datetime

class ChapterBase(SchemaBase):
    title: str = Field(..., min_length=1, max_length=255)
    chapter_number: int = Field(..., ge=1)
    start_page: int | None = Field(default=None, ge=1)
    end_page: int | None = Field(default=None, ge=1)
    extracted_text: str | None = None
    processing_status: ProcessingStatus = "pending"
    total_chunks: int = Field(default=0, ge=0)
    processed_chunks: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_page_range(self):
        if (
            self.start_page is not None
            and self.end_page is not None
            and self.end_page < self.start_page
        ):
            raise ValueError("end_page cannot be before start_page")

        return self


class ChapterCreate(ChapterBase):
    book_id: uuid.UUID


class ChapterUpdate(SchemaBase):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    chapter_number: int | None = Field(default=None, ge=1)
    start_page: int | None = Field(default=None, ge=1)
    end_page: int | None = Field(default=None, ge=1)
    extracted_text: str | None = None
    processing_status: ProcessingStatus | None = None
    total_chunks: int | None = Field(default=None, ge=0)
    processed_chunks: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def validate_chunk_progress(self):
        if (
            self.total_chunks is not None
            and self.processed_chunks is not None
            and self.processed_chunks > self.total_chunks
        ):
            raise ValueError("processed_chunks cannot exceed total_chunks")

        return self


class ChapterRead(ChapterBase):
    id: uuid.UUID
    book_id: uuid.UUID


class KeyPoint(SchemaBase):
    text: str
    explanation: str
    source_pages: list[int]


class Concept(SchemaBase):
    term: str
    definition: str
    example: str


class ChapterInsightBase(SchemaBase):
    summary: str | None = None
    key_points: list["KeyPoint"] = Field(default_factory=list)
    concepts: list["Concept"] = Field(default_factory=list)
    takeaways: list[str] = Field(default_factory=list)
    saved_explanations: list[dict[str, Any]] = Field(default_factory=list)


class ChapterInsightCreate(ChapterInsightBase):
    chapter_id: uuid.UUID


class ChapterInsightUpdate(SchemaBase):
    summary: str | None = None
    key_points: list["KeyPoint"] | None = None
    concepts: list["Concept"] | None = None
    takeaways: list[str] | None = None
    saved_explanations: list[dict[str, Any]] | None = None


class ChapterInsightRead(ChapterInsightBase):
    id: uuid.UUID
    chapter_id: uuid.UUID
    updated_at: datetime


class ConversationMessage(SchemaBase):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


class ChapterQuestionRequest(SchemaBase):
    question: str = Field(..., min_length=1, max_length=2000)
    selected_passage: str | None = Field(default=None, max_length=10000)
    conversation_history: list[ConversationMessage] = Field(default_factory=list, max_length=12)


class ChapterQuestionResponse(SchemaBase):
    answer: str


class ReadingPositionUpdate(SchemaBase):
    current_page: int = Field(..., ge=1)
    current_chapter_id: uuid.UUID | None = None


class ListeningPositionUpdate(SchemaBase):
    listening_chapter_id: uuid.UUID | None = None
    listening_position_seconds: float = Field(..., ge=0.0)
    listening_page_number: int | None = Field(default=None, ge=1)
    listening_chunk_index: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def validate_page_chunk_pair(self):
        if (self.listening_page_number is None) != (self.listening_chunk_index is None):
            raise ValueError("listening_page_number and listening_chunk_index must be set together")
        return self
