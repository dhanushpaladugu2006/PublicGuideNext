"""
Translation Schemas for English <-> Telugu.
"""

from pydantic import BaseModel, Field
from app.schemas.common import Language, ResponseSource


class TranslationRequest(BaseModel):
    """Payload to translate text between English and Telugu."""
    text: str = Field(..., min_length=1, max_length=5000, description="Source text to translate")
    source_language: Language = Field(..., description="'en' or 'te'")
    target_language: Language = Field(..., description="'en' or 'te'")


class TranslationResponse(BaseModel):
    """Translation result."""
    original_text: str
    translated_text: str
    source_language: Language
    target_language: Language
    provider_used: ResponseSource = Field(..., description="'gemini' or 'local_retrieval'")
    note: str = Field(
        default="Official legal and administrative terminology may vary based on statutory jurisdiction.",
        description="Disclaimer"
    )
