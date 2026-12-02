
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    UUID,
    VARCHAR,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database.db import Base


class Book(Base):
    __tablename__ = "books"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    title: Mapped[str] = mapped_column(
        VARCHAR(255),
        nullable=False,
    )

    author: Mapped[str | None] = mapped_column(
        VARCHAR(255),
        nullable=True,
    )

    file_path: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    total_pages: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    current_page: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
        server_default=text("1"),
    )

    current_chapter_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("chapters.id", ondelete="SET NULL", use_alter=True, name="fk_books_current_chapter_id"),
        nullable=True,
    )

    listening_chapter_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("chapters.id", ondelete="SET NULL", use_alter=True, name="fk_books_listening_chapter_id"),
        nullable=True,
    )

    listening_position_seconds: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
        server_default=text("0"),
    )

    # Page-based narration needs these alongside the within-segment offset.
    listening_page_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    listening_chunk_index: Mapped[int | None] = mapped_column(Integer, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # All chapters belonging to this book
    chapters: Mapped[list[Chapter]] = relationship(
        back_populates="book",
        cascade="all, delete-orphan",
        foreign_keys="Chapter.book_id",
    )

    # The chapter currently being read
    current_chapter: Mapped[Chapter | None] = relationship(
        foreign_keys=[current_chapter_id],
        post_update=True,
    )

    # The chapter currently being narrated
    listening_chapter: Mapped[Chapter | None] = relationship(
        foreign_keys=[listening_chapter_id],
        post_update=True,
    )


class Chapter(Base):
    __tablename__ = "chapters"

    __table_args__ = (
        UniqueConstraint(
            "book_id",
            "chapter_number",
            name="uq_book_chapter_number",
        ),
        Index("ix_chapters_book_id", "book_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    book_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("books.id", ondelete="CASCADE"),
        nullable=False,
    )

    title: Mapped[str] = mapped_column(
        VARCHAR(255),
        nullable=False,
    )

    chapter_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    start_page: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    end_page: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    extracted_text: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    processing_status: Mapped[str] = mapped_column(
        VARCHAR(20),
        nullable=False,
        default="pending",
        server_default=text("'pending'"),
    )

    total_chunks: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    processed_chunks: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    # Parent book
    book: Mapped[Book] = relationship(
        back_populates="chapters",
        foreign_keys=[book_id],
    )

    # One insight record per chapter
    insight: Mapped[ChapterInsight | None] = relationship(
        back_populates="chapter",
        cascade="all, delete-orphan",
        uselist=False,
    )


class ChapterInsight(Base):
    __tablename__ = "chapter_insights"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    chapter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("chapters.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )

    summary: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    key_points: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )

    concepts: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )

    takeaways: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )

    saved_explanations: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    chapter: Mapped[Chapter] = relationship(
        back_populates="insight",
    )
