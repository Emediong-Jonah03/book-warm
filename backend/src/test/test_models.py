from database.db import Base
from models import data_tables  # noqa: F401


def test_initial_schema_uses_only_the_three_documented_tables():
    assert set(Base.metadata.tables) == {"books", "chapters", "chapter_insights"}


def test_book_schema_keeps_reading_and_listening_progress_separate():
    columns = Base.metadata.tables["books"].columns

    assert "current_page" in columns
    assert "current_chapter_id" in columns
    assert "listening_chapter_id" in columns
    assert "listening_position_seconds" in columns
