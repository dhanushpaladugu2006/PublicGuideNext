"""
Domain-Specific Exceptions and Error Hierarchy.

Every known exception in PublicGuide Next maps to an explicit error code and
appropriate HTTP status code, preventing raw traceback leakage to end users.
"""

from typing import Any, Optional


class PublicGuideBaseException(Exception):
    """Base class for all application domain exceptions."""

    def __init__(
        self,
        message: str,
        error_code: str = "INTERNAL_ERROR",
        status_code: int = 500,
        details: Optional[dict[str, Any]] = None,
    ):
        super().__init__(message)
        self.message = message
        self.error_code = error_code
        self.status_code = status_code
        self.details = details or {}


class LLMProviderError(PublicGuideBaseException):
    """Raised when the primary LLM fails to generate a response."""

    def __init__(
        self,
        message: str,
        error_code: str = "LLM_PROVIDER_ERROR",
        status_code: int = 502,
        details: Optional[dict[str, Any]] = None,
    ):
        super().__init__(message, error_code, status_code, details)


class LLMAuthenticationError(LLMProviderError):
    """Raised when API credentials are missing, rejected, or invalid."""

    def __init__(self, message: str = "Gemini API credentials invalid or missing."):
        super().__init__(message, error_code="LLM_AUTH_FAILED", status_code=503)


class LLMQuotaExhaustedError(LLMProviderError):
    """Raised when Gemini API rate limit or quota is exhausted."""

    def __init__(self, message: str = "Gemini API quota or rate limit exceeded."):
        super().__init__(message, error_code="LLM_QUOTA_EXHAUSTED", status_code=429)


class LLMTimeoutError(LLMProviderError):
    """Raised when Gemini API request times out."""

    def __init__(self, message: str = "Gemini API request timed out."):
        super().__init__(message, error_code="LLM_TIMEOUT", status_code=504)


class DocumentProcessingError(PublicGuideBaseException):
    """Raised when an uploaded document cannot be read or parsed."""

    def __init__(
        self,
        message: str,
        error_code: str = "DOCUMENT_PROCESSING_FAILED",
        status_code: int = 400,
        details: Optional[dict[str, Any]] = None,
    ):
        super().__init__(message, error_code, status_code, details)


class UnsupportedFileTypeError(DocumentProcessingError):
    """Raised when the uploaded file extension or MIME type is not allowed."""

    def __init__(self, message: str = "Only PDF and DOCX files are supported."):
        super().__init__(message, error_code="UNSUPPORTED_FILE_TYPE", status_code=415)


class FileTooLargeError(DocumentProcessingError):
    """Raised when file size exceeds maximum upload limit."""

    def __init__(self, max_mb: int):
        super().__init__(
            f"File size exceeds maximum permitted limit of {max_mb} MB.",
            error_code="FILE_TOO_LARGE",
            status_code=413,
            details={"max_mb": max_mb},
        )


class DocumentEmptyError(DocumentProcessingError):
    """Raised when a PDF/DOCX file has no extractable text (e.g. scanned image)."""

    def __init__(
        self,
        message: str = "Document contains no extractable digital text. Scanned image documents are not supported.",
    ):
        super().__init__(message, error_code="DOCUMENT_EMPTY", status_code=422)


class KnowledgeNotFoundError(PublicGuideBaseException):
    """Raised when requested scheme or legal item is not found."""

    def __init__(self, item_id: str):
        super().__init__(
            f"Knowledge resource with ID '{item_id}' not found.",
            error_code="RESOURCE_NOT_FOUND",
            status_code=404,
            details={"resource_id": item_id},
        )
