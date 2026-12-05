"""
Document Processing and Summarization Service.

Extracts text from PDF and DOCX files using pypdf and python-docx.
Generates structured summaries with primary LLM and deterministic local fallback.
"""

import io
import re
from pathlib import Path
from typing import Optional
from app.core.config import get_settings
from app.core.exceptions import (
    DocumentEmptyError,
    DocumentProcessingError,
    FileTooLargeError,
    UnsupportedFileTypeError,
)
from app.core.logging import logger
from app.schemas.common import ResponseSource
from app.schemas.documents import DocumentSummaryResponse
from app.services.llm.backup_provider import BackupLLMProvider
from app.services.llm.base import BaseLLMProvider
from app.services.llm.google_provider import GoogleGeminiProvider
from app.services.llm.provider_health import (
    ProviderHealthManager,
    get_provider_health_manager,
)


class DocumentService:
    """Service handling citizen document extraction and summarization."""

    def __init__(
        self,
        provider: Optional[BaseLLMProvider] = None,
        backup_provider: Optional[BaseLLMProvider] = None,
        health_manager: Optional[ProviderHealthManager] = None,
    ):
        self._settings = get_settings()
        self._provider = provider or GoogleGeminiProvider()
        self._backup_provider = backup_provider or BackupLLMProvider()
        self._health_manager = health_manager or get_provider_health_manager()

    async def summarize_uploaded_file(
        self,
        filename: str,
        file_bytes: bytes,
        language: str = "en",
    ) -> DocumentSummaryResponse:
        """
        Validate, extract text from PDF/DOCX, and generate structured summary.
        """
        # 1. Validation
        self._validate_upload(filename, len(file_bytes))

        # 2. Text Extraction
        ext = Path(filename).suffix.lower()
        if ext == ".pdf":
            extracted_text, page_count = self._extract_pdf(file_bytes)
            file_type = "pdf"
        elif ext == ".docx":
            extracted_text, page_count = self._extract_docx(file_bytes)
            file_type = "docx"
        else:
            raise UnsupportedFileTypeError()

        cleaned_text = extracted_text.strip()
        word_count = len(cleaned_text.split())

        if word_count < 10 or not cleaned_text:
            raise DocumentEmptyError(
                "Document contains insufficient extractable text. Scanned or image-only documents require OCR, which is not supported."
            )

        # Truncate content for LLM safety if extremely long
        truncated_text = cleaned_text[:12000]

        # 3. AI Summarization Attempt
        can_invoke_ai = (
            self._provider.is_configured()
            and self._health_manager.is_call_permitted()
        )

        if can_invoke_ai:
            try:
                summary, key_points, action_items, deadlines = await self._summarize_with_ai(
                    truncated_text,
                    self._provider,
                    language=language,
                )
                self._health_manager.record_success()
                return DocumentSummaryResponse(
                    filename=filename,
                    file_type=file_type,
                    page_count=page_count,
                    word_count=word_count,
                    language=language,
                    summary=summary,
                    summary_te=None,
                    key_points=key_points,
                    action_items=action_items,
                    deadlines_or_fees=deadlines,
                    source_type=ResponseSource.GEMINI,
                )
            except Exception as e:
                logger.warning("Tier 1 Gemini document summarization failed (%s). Checking Tier 2...", e)
                self._health_manager.record_failure(e)

        # 3. Tier 2: Backup LLM Summarization
        if self._backup_provider.is_configured():
            try:
                summary, key_points, action_items, deadlines = await self._summarize_with_ai(
                    truncated_text,
                    self._backup_provider,
                    language=language,
                )
                return DocumentSummaryResponse(
                    filename=filename,
                    file_type=file_type,
                    page_count=page_count,
                    word_count=word_count,
                    language=language,
                    summary=summary,
                    summary_te=None,
                    key_points=key_points,
                    action_items=action_items,
                    deadlines_or_fees=deadlines,
                    source_type=ResponseSource.BACKUP_LLM,
                )
            except Exception as backup_err:
                logger.warning("Tier 2 Backup LLM document summarization failed (%s). Using local fallback.", backup_err)

        # 4. Tier 3: Local Deterministic Fallback Summarization
        summary, key_points, action_items, deadlines = self._summarize_locally(
            cleaned_text,
            language=language,
        )

        return DocumentSummaryResponse(
            filename=filename,
            file_type=file_type,
            page_count=page_count,
            word_count=word_count,
            language=language,
            summary=summary,
            summary_te=None,
            key_points=key_points,
            action_items=action_items,
            deadlines_or_fees=deadlines,
            source_type=ResponseSource.LOCAL_RETRIEVAL,
        )

    def _validate_upload(self, filename: str, file_size: int) -> None:
        """Verify extension and file size limit."""
        ext = Path(filename).suffix.lower()
        if ext not in self._settings.ALLOWED_EXTENSIONS:
            raise UnsupportedFileTypeError(
                f"File '{filename}' has unsupported extension '{ext}'. Only .pdf and .docx are supported."
            )

        max_bytes = self._settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        if file_size > max_bytes:
            raise FileTooLargeError(self._settings.MAX_UPLOAD_SIZE_MB)

    def _extract_pdf(self, file_bytes: bytes) -> tuple[str, int]:
        """Extract plain text from PDF using pypdf."""
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(file_bytes))
            page_count = len(reader.pages)
            pages_text = []
            for page in reader.pages:
                text = page.extract_text()
                if text:
                    pages_text.append(text)
            return "\n\n".join(pages_text), page_count
        except Exception as e:
            logger.error("pypdf parsing failed: %s", e)
            raise DocumentProcessingError(f"Failed to read PDF document: {e}")

    def _extract_docx(self, file_bytes: bytes) -> tuple[str, int]:
        """Extract plain text from DOCX using python-docx."""
        try:
            import docx
            doc = docx.Document(io.BytesIO(file_bytes))
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                    if row_text:
                        paragraphs.append(row_text)
            page_estimate = max(1, len(paragraphs) // 15)
            return "\n\n".join(paragraphs), page_estimate
        except Exception as e:
            logger.error("python-docx parsing failed: %s", e)
            raise DocumentProcessingError(f"Failed to read DOCX document: {e}")

    async def _summarize_with_ai(
        self,
        text: str,
        provider: BaseLLMProvider,
        language: str = "en",
    ) -> tuple[str, list[str], list[str], list[str]]:
        """Ask LLM provider to extract structured executive overview."""
        lang_str = "Telugu" if language == "te" else "English"
        prompt = (
            f"You are a legal and administrative document summarizer for Indian citizens.\n"
            f"Analyze the following document and provide an objective summary in {lang_str}.\n"
            f"Structure your response strictly into these 4 sections:\n"
            f"SUMMARY: (2-3 clear sentences explaining the purpose of the document)\n"
            f"KEY_POINTS: (3-5 bullet points starting with '- ')\n"
            f"ACTION_ITEMS: (2-4 concrete next steps for the citizen starting with '- ')\n"
            f"DEADLINES_OR_FEES: (any dates, deadlines, or monetary fees mentioned, starting with '- ')\n\n"
            f"DOCUMENT CONTENT:\n{text}"
        )

        response = await provider.generate_text(prompt=prompt)
        return self._parse_structured_ai_summary(response)

    def _parse_structured_ai_summary(
        self,
        ai_text: str,
    ) -> tuple[str, list[str], list[str], list[str]]:
        """Parse structured sections from AI output."""
        summary = ""
        key_points: list[str] = []
        action_items: list[str] = []
        deadlines: list[str] = []

        current_section = None
        for line in ai_text.splitlines():
            line_str = line.strip()
            if not line_str:
                continue

            upper = line_str.upper()
            if "SUMMARY:" in upper:
                current_section = "SUMMARY"
                summary = line_str.split(":", 1)[-1].strip()
            elif "KEY_POINTS:" in upper or "KEY POINTS:" in upper:
                current_section = "KEY_POINTS"
            elif "ACTION_ITEMS:" in upper or "ACTION ITEMS:" in upper:
                current_section = "ACTION_ITEMS"
            elif "DEADLINES_OR_FEES:" in upper or "DEADLINES:" in upper:
                current_section = "DEADLINES"
            elif current_section == "SUMMARY":
                summary += " " + line_str
            elif current_section == "KEY_POINTS":
                clean_item = line_str.lstrip("*-•123456789. ")
                if clean_item:
                    key_points.append(clean_item)
            elif current_section == "ACTION_ITEMS":
                clean_item = line_str.lstrip("*-•123456789. ")
                if clean_item:
                    action_items.append(clean_item)
            elif current_section == "DEADLINES":
                clean_item = line_str.lstrip("*-•123456789. ")
                if clean_item:
                    deadlines.append(clean_item)

        if not summary:
            summary = ai_text[:400] + "..."

        return summary, key_points, action_items, deadlines

    def _summarize_locally(
        self,
        text: str,
        language: str = "en",
    ) -> tuple[str, list[str], list[str], list[str]]:
        """Deterministic heuristic summarizer for fallback operation."""
        sentences = [s.strip() for s in re.split(r"[.!?\n]+", text) if len(s.strip()) > 25]

        # First 2 representative sentences
        summary = " ".join(sentences[:2]) if sentences else text[:250]

        # Extract sentences with action or requirement keywords
        key_points = []
        action_items = []
        deadlines = []

        for s in sentences[2:20]:
            s_lower = s.lower()
            if any(k in s_lower for k in ["deadline", "date", "fee", "rupees", "rs.", "penalty", "due"]):
                if len(deadlines) < 3:
                    deadlines.append(s)
            elif any(k in s_lower for k in ["shall", "must", "required", "submit", "apply", "contact"]):
                if len(action_items) < 3:
                    action_items.append(s)
            elif len(key_points) < 4:
                key_points.append(s)

        if not key_points:
            key_points = sentences[2:5]
        if not action_items:
            action_items = [
                "Review the highlighted requirements and verify submission criteria with the issuing department."
            ]
        if not deadlines:
            deadlines = ["No specific fee or deadline clauses detected in the analyzed excerpt."]

        if language == "te":
            summary = f"(లోకల్ విశ్లేషణ) {summary}"

        return summary, key_points, action_items, deadlines


# Singleton accessor
_doc_service = DocumentService()


def get_document_service() -> DocumentService:
    """Singleton getter for DocumentService."""
    return _doc_service
