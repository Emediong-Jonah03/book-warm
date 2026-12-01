from database.db import Base
from models import data_tables  # noqa: F401
import pytest
from pydantic import ValidationError
from schema.schema import ListeningPositionUpdate


def test_initial_schema_uses_only_the_three_documented_tables():
    assert set(Base.metadata.tables) == {"books", "chapters", "chapter_insights"}


def test_book_schema_keeps_reading_and_listening_progress_separate():
    columns = Base.metadata.tables["books"].columns

    assert "current_page" in columns
    assert "current_chapter_id" in columns
    assert "listening_chapter_id" in columns
    assert "listening_position_seconds" in columns
    assert "listening_page_number" in columns
    assert "listening_chunk_index" in columns


def test_listening_locator_requires_page_and_chunk_together():
    with pytest.raises(ValidationError):
        ListeningPositionUpdate(listening_position_seconds=3.5, listening_page_number=8)

    saved = ListeningPositionUpdate(
        listening_chapter_id=None,
        listening_position_seconds=3.5,
        listening_page_number=8,
        listening_chunk_index=2,
    )
    assert saved.listening_page_number == 8
    assert saved.listening_chunk_index == 2
