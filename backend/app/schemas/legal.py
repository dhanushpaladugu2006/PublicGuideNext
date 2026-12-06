"""
Legal Rights and Public Service Guidance Schemas.
"""

from typing import Optional
from pydantic import BaseModel, Field


class LegalResourceItem(BaseModel):
    """Verified citizen legal right, statutory protection, or administrative procedure."""
    id: str = Field(..., description="Unique legal resource identifier")
    title: str = Field(..., description="Title of right or procedural act")
    title_te: Optional[str] = Field(None, description="Telugu title")
    category: str = Field(..., description="Category (Consumer Rights, Fundamental Rights, Police & FIR, Public Services, etc.)")
    applicable_act: str = Field(..., description="Governing Act/Constitution section (e.g., RTI Act 2005)")
    summary: str = Field(..., description="English plain-language explanation")
    summary_te: Optional[str] = Field(None, description="Telugu plain-language explanation")
    citizen_rights: list[str] = Field(default=[], description="Bullet list of citizen entitlements")
    citizen_rights_te: list[str] = Field(default=[], description="Telugu bullet list of entitlements")
    step_by_step_procedure: list[str] = Field(default=[], description="Actionable steps to exercise the right")
    step_by_step_procedure_te: list[str] = Field(default=[], description="Telugu steps")
    helplines_and_remedies: list[str] = Field(default=[], description="National helpline numbers or grievance portals")
    limitations: list[str] = Field(default=[], description="Applicable legal scope, exceptions, or limitations")
    limitations_te: list[str] = Field(default=[], description="Telugu limitations")
    keywords: list[str] = Field(default=[], description="Search aliases and bilingual transliterations")
    source_url: str = Field(..., description="India Code or official ministry URL")
    source_name: str = Field(..., description="Official publisher")
    last_verified_at: str = Field(..., description="Verification timestamp")


class LegalQueryRequest(BaseModel):
    """Filter or search request for legal information."""
    search_term: Optional[str] = Field(None, description="Keyword search query")
    category: Optional[str] = Field(None, description="Filter by category")
    language: str = Field(default="en")


class LegalResourceListResponse(BaseModel):
    """Collection of legal resources with categories."""
    total: int
    categories: list[str]
    resources: list[LegalResourceItem]
    disclaimer: str = Field(
        default="Informational guidance only. This does not constitute certified legal counsel or representation in a court of law.",
        description="Legal disclaimer"
    )
