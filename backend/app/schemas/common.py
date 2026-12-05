"""
Common Schemas and Enums for PublicGuide Next.
"""

from enum import Enum
from typing import Any, Optional
from pydantic import BaseModel, Field


class Language(str, Enum):
    """Supported user and response languages."""
    EN = "en"
    TE = "te"


class ResponseSource(str, Enum):
    """Identifies transparently how an answer was produced."""
    GEMINI = "gemini"
    BACKUP_LLM = "backup_llm"
    LOCAL_RETRIEVAL = "local_retrieval"
    NONE = "none"


class SourceReference(BaseModel):
    """Verifiable source citation attached to an AI or retrieval response."""
    id: str = Field(..., description="Unique resource identifier")
    title: str = Field(..., description="Title of the official scheme or legal act")
    title_te: Optional[str] = Field(None, description="Telugu title if available")
    source_name: str = Field(..., description="Name of the government body or portal")
    source_url: str = Field(..., description="Official government web link")
    category: str = Field(..., description="Resource category")
    relevance_snippet: Optional[str] = Field(None, description="Extracted context passage")
    confidence: float = Field(default=0.0, ge=0.0, le=1.0, description="Relevance score")
    is_official: bool = Field(default=True, description="True for official government sources")


class ErrorDetail(BaseModel):
    """Structured error information."""
    code: str
    message: str
    details: Optional[dict[str, Any]] = None
