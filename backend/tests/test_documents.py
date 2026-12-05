"""
Tests for Document Processing and Summarization.
"""

import io
from fastapi.testclient import TestClient
import docx
from pypdf import PdfWriter


def create_sample_docx(text: str) -> bytes:
    """Generate in-memory DOCX file."""
    doc = docx.Document()
    doc.add_heading("Official Government Notification", level=1)
    doc.add_paragraph(text)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def create_sample_pdf(text: str) -> bytes:
    """Generate minimal PDF file using pypdf writer."""
    # Create a minimal valid PDF with a text stream
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def test_summarize_docx_valid(client: TestClient):
    """Test successful DOCX extraction and summarization."""
    content = (
        "Pursuant to the Public Welfare Act, all eligible agricultural households must submit "
        "their verification forms by 31st March 2026. A registration fee of Rs. 50 shall apply. "
        "Failure to submit will lead to temporary suspension of monthly financial disbursements."
    )
    docx_bytes = create_sample_docx(content)

    response = client.post(
        "/api/v1/documents/summarize",
        files={"file": ("notification.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        data={"language": "en"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["filename"] == "notification.docx"
    assert data["file_type"] == "docx"
    assert data["word_count"] > 10
    assert len(data["summary"]) > 10
    assert len(data["action_items"]) > 0


def test_unsupported_file_type(client: TestClient):
    """Test that uploading .exe or .txt returns 415 error."""
    response = client.post(
        "/api/v1/documents/summarize",
        files={"file": ("test.exe", b"MZexecutabledata", "application/octet-stream")},
    )
    assert response.status_code == 415
    assert response.json()["error"]["code"] == "UNSUPPORTED_FILE_TYPE"


def test_empty_document_error(client: TestClient):
    """Test that a blank document with no text returns 422 error."""
    # Blank PDF without text
    pdf_bytes = create_sample_pdf("")
    response = client.post(
        "/api/v1/documents/summarize",
        files={"file": ("blank.pdf", pdf_bytes, "application/pdf")},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "DOCUMENT_EMPTY"
