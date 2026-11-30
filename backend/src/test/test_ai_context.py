from services.insight_service import InsightChunk, _text_chunks
from services.question_service import _relevant_context


def test_insight_chunks_respect_provider_input_limit():
    text = "A" * 10250 + "\n\n" + "B" * 300

    chunks = _text_chunks(text)

    assert len(chunks) == 2
    assert all(len(chunk) <= 10000 for chunk in chunks)
    assert "A" * 1000 in chunks[0]
    assert "B" * 100 in chunks[1]


def test_structured_insight_response_validates_required_fields():
    result = InsightChunk.model_validate(
        {
            "summary": "A short summary",
            "key_points": [{"text": "Point", "explanation": "Why", "source_pages": [2]}],
            "concepts": [{"term": "Focus", "definition": "Attention", "example": "Reading"}],
            "takeaways": ["Read with care"],
        }
    )

    assert result.key_points[0].source_pages == [2]
    assert result.concepts[0].term == "Focus"


def test_selected_passage_context_stays_near_selected_text():
    chapter = "Opening scene. " + "distant text. " * 300 + "The selected idea matters. " + "nearby explanation. " * 15

    context = _relevant_context(chapter, "idea", "The selected idea matters.")

    assert "The selected idea matters." in context
    assert "nearby explanation" in context
    assert "Opening scene." not in context
