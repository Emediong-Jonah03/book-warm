import pymupdf
import pytest

from services.pdf_service import extract_pdf


def make_pdf(*page_text: str) -> bytes:
    document = pymupdf.open()
    for text in page_text:
        page = document.new_page()
        page.insert_text((72, 72), text)
    result = document.tobytes()
    document.close()
    return result


def test_extract_pdf_splits_chapters_and_preserves_page_ranges():
    content = make_pdf("A preface", "Chapter 1: Beginnings\nFirst chapter text", "Chapter 2: Next\nSecond chapter text")

    extracted = extract_pdf(content)

    assert extracted.total_pages == 3
    assert [chapter.title for chapter in extracted.chapters] == [
        "Introduction",
        "Chapter 1 Beginnings",
        "Chapter 2 Next",
    ]
    assert extracted.chapters[0].start_page == 1
    assert extracted.chapters[0].end_page == 1
    assert extracted.chapters[1].start_page == 2
    assert extracted.chapters[1].end_page == 2
    assert "First chapter text" in extracted.chapters[1].extracted_text


def test_extract_pdf_uses_full_book_fallback_without_headings():
    extracted = extract_pdf(make_pdf("A whole book without named chapters"))

    assert len(extracted.chapters) == 1
    assert extracted.chapters[0].title == "Full book"
    assert "without named chapters" in extracted.chapters[0].extracted_text


def test_extract_pdf_rejects_invalid_data():
    with pytest.raises(ValueError, match="readable PDF"):
        extract_pdf(b"not a PDF")
