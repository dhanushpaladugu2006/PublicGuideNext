"""
Document Summarization and Information Extraction Endpoint.
"""

from fastapi import APIRouter, Depends, File, Form, UploadFile
from app.schemas.documents import DocumentSummaryResponse
from app.services.document_service import DocumentService, get_document_service

router = APIRouter()


@router.post("/summarize", response_model=DocumentSummaryResponse)
async def summarize_document(
    file: UploadFile = File(..., description="Uploaded PDF or DOCX file"),
    language: str = Form(default="en", description="'en' or 'te'"),
    service: DocumentService = Depends(get_document_service),
) -> DocumentSummaryResponse:
    """
    Extract and summarize key citizen entitlements, deadlines, and action
    items from an uploaded government gazette, notice, or official document.
    """
    file_bytes = await file.read()
    filename = file.filename or "uploaded_document.pdf"

    return await service.summarize_uploaded_file(
        filename=filename,
        file_bytes=file_bytes,
        language=language,
    )
