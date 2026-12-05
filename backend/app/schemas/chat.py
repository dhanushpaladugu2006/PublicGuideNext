"""
Chat and Conversational Schemas.
"""

from typing import Optional
from pydantic import BaseModel, Field
from app.schemas.common import Language, ResponseSource, SourceReference


class ChatMessage(BaseModel):
    """Single turn in a conversation."""
    role: str = Field(..., description="'user' or 'assistant'")
    content: str = Field(..., min_length=1)


class ChatRequest(BaseModel):
    """Citizen query request payload."""
    question: str = Field(..., min_length=2, max_length=1500, description="Citizen inquiry")
    language: Language = Field(default=Language.EN, description="Preferred language (en or te)")
    conversation_id: Optional[str] = Field(None, description="Optional client session identifier")
    history: list[ChatMessage] = Field(default=[], max_length=10, description="Recent conversation turns")


class ActionLink(BaseModel):
    """Direct official link for application or grievance filing."""
    title: str = Field(..., description="Action title, e.g. Apply Online or File RTI")
    url: str = Field(..., description="Official verified URL")
    description: Optional[str] = Field(None, description="Guidance or portal name")


class ProceduralGuide(BaseModel):
    """Structured compartment for application steps, complaints, documents, and portal links."""
    has_procedure: bool = Field(default=False)
    title: str = Field(default="Application / Complaint Procedure")
    steps: list[str] = Field(default_factory=list, description="Ordered step-by-step instructions")
    documents_required: list[str] = Field(default_factory=list, description="Required documents checklist")
    action_links: list[ActionLink] = Field(default_factory=list, description="Direct application/complaint links")
    helplines: list[str] = Field(default_factory=list, description="Official telephone or email helplines")


class ChatResponse(BaseModel):
    """Transparent citizen answer with sources, verification status, and dedicated action guide."""
    answer: str = Field(..., description="Grounded response text")
    language: Language = Field(..., description="Response language")
    source_type: ResponseSource = Field(..., description="'gemini', 'backup_llm', 'local_retrieval', or 'none'")
    model_used: Optional[str] = Field(None, description="Exact model ID if external LLM answered")
    sources: list[SourceReference] = Field(default_factory=list, description="Attributed citations")
    follow_up_suggestions: list[str] = Field(default_factory=list, description="Suggested next questions")
    procedural_guide: Optional[ProceduralGuide] = Field(None, description="Dedicated step-by-step application and links compartment")
    disclaimer: str = Field(
        default="This is AI-assisted citizen information, not official legal advice or guaranteed scheme sanction.",
        description="Public notice disclaimer"
    )
