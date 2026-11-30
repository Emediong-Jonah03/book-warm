from types import SimpleNamespace

import pytest

from services import audio_service


@pytest.mark.asyncio
async def test_chapter_audio_generates_segments_as_requested(tmp_path, monkeypatch):
    chapter = SimpleNamespace(
        id="chapter-id",
        book_id="book-id",
        extracted_text="A useful sentence for narration. " * 80,
    )
    generated = []

    async def get_chapter_by_id(*, db, chapter_id):
        return chapter if chapter_id == chapter.id else None

    def synthesize(text, target):
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(text.encode("utf-8"))
        generated.append(target)

    monkeypatch.setattr(audio_service, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(audio_service, "get_chapter_by_id", get_chapter_by_id)
    monkeypatch.setattr(audio_service, "_synthesize", synthesize)

    result = await audio_service.prepare_chapter_audio(db=None, chapter_id=chapter.id)
    next_chunk = await audio_service.get_audio_chunk_path(
        db=None,
        chapter_id=chapter.id,
        chunk_index=1,
    )

    assert result["status"] == "processing"
    assert result["available_chunks"] == [0]
    assert result["total_chunks"] > 1
    assert next_chunk is not None and next_chunk.is_file()
    assert len(generated) == 2


@pytest.mark.asyncio
async def test_answer_audio_uses_book_scoped_cache(tmp_path, monkeypatch):
    def synthesize(_text, target):
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"wav")

    monkeypatch.setattr(audio_service, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(audio_service, "_synthesize", synthesize)

    target = await audio_service.synthesize_answer_text("An answer", book_id="book-id")

    assert target.is_file()
    assert target.parent.parent.name == "book-id"
    assert target.parent.name == "answers"
