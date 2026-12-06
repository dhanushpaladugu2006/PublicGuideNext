"""
Schemas for Local Citizen FAQs, Telangana State Services, and Citizen Guides.
"""

from typing import Optional
from pydantic import BaseModel, Field


class FAQEntry(BaseModel):
    """Practical bilingual citizen-service FAQ entry."""

    id: str
    category: str
    government_level: str = "Central Government"
    question: str
    question_te: Optional[str] = None
    answer: str
    answer_te: Optional[str] = None
    steps: list[str] = Field(default=[])
    steps_te: list[str] = Field(default=[])
    documents_required: list[str] = Field(default=[])
    helplines: list[str] = Field(default=[])
    important_conditions: list[str] = Field(default=[])
    important_conditions_te: list[str] = Field(default=[])
    keywords: list[str] = Field(default=[])
    source_name: str
    source_url: str
    last_verified_at: str


class RegionalServiceItem(BaseModel):
    """Structured Telangana State citizen service or portal guide."""

    id: str
    title: str
    title_te: Optional[str] = None
    department: str
    category: str
    government_level: str = "Telangana State"
    summary: str
    summary_te: Optional[str] = None
    eligibility_or_scope: str
    eligibility_or_scope_te: Optional[str] = None
    procedure: list[str] = Field(default=[])
    procedure_te: list[str] = Field(default=[])
    documents_required: list[str] = Field(default=[])
    fees_and_timeline: Optional[str] = None
    fees_and_timeline_te: Optional[str] = None
    helplines: list[str] = Field(default=[])
    keywords: list[str] = Field(default=[])
    source_name: str
    source_url: str
    last_verified_at: str


class CitizenDocumentGuide(BaseModel):
    """Local reference summary distilled from official citizen handbooks/portals."""

    id: str
    title: str
    title_te: Optional[str] = None
    category: str
    government_level: str = "Central Government"
    summary: str
    summary_te: Optional[str] = None
    key_points: list[str] = Field(default=[])
    key_points_te: list[str] = Field(default=[])
    checklist: list[str] = Field(default=[])
    procedure: list[str] = Field(default=[])
    procedure_te: list[str] = Field(default=[])
    helplines: list[str] = Field(default=[])
    keywords: list[str] = Field(default=[])
    source_name: str
    source_url: str
    last_verified_at: str
