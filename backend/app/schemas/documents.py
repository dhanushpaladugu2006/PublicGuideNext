"""
Document Summarization Schemas.
"""

from typing import Optional
from pydantic import BaseModel, Field
from app.schemas.common import ResponseSource


class DocumentSummaryResponse(BaseModel):
    """Structured citizen-centric extraction and summary of an uploaded document."""
    filename: str = Field(..., description="Uploaded original file name")
    file_type: str = Field(..., description="'pdf' or 'docx'")
    page_count: int = Field(default=1, description="Page count (PDF) or section count (DOCX)")
    word_count: int = Field(..., description="Total word count in extracted text")
    language: str = Field(default="en", description="Detected/primary language")
    summary: str = Field(..., description="Clear executive summary")
    summary_te: Optional[str] = Field(None, description="Telugu executive summary")
    key_points: list[str] = Field(default=[], description="Important clauses or takeaways")
    action_items: list[str] = Field(default=[], description="Actionable next steps required from citizen")
    deadlines_or_fees: list[str] = Field(default=[], description="Identified dates, amounts, or fee requirements")
    source_type: ResponseSource = Field(..., description="'gemini' or 'local_retrieval'")
    disclaimer: str = Field(
        default="This summary is generated for citizen informational purposes and does not replace official gazette notifications, government orders, or judicial rulings.",
        description="Public advisory"
    )
