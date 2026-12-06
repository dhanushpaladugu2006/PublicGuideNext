"""
Government Schemes Schemas and Recommendation Models.
"""

from typing import Optional
from pydantic import BaseModel, Field


class SchemeEligibilityCriteria(BaseModel):
    """Explicit parameters used to match citizen criteria against scheme rules."""
    min_age: Optional[int] = Field(None, ge=0, le=120)
    max_age: Optional[int] = Field(None, ge=0, le=120)
    gender: Optional[str] = Field(None, description="'all', 'female', 'male', 'transgender'")
    states: list[str] = Field(default=["All India"], description="Applicable states or 'All India'")
    occupations: list[str] = Field(default=[], description="Target occupations, e.g. Farmer, Student, Artisan")
    max_annual_income: Optional[int] = Field(None, description="Maximum family annual income in INR")
    categories: list[str] = Field(default=[], description="Social categories: General, OBC, SC, ST, EWS, Minority")


class SchemeItem(BaseModel):
    """Structured representation of a government welfare scheme."""
    id: str = Field(..., description="Unique scheme slug")
    title: str = Field(..., description="English official title")
    title_te: Optional[str] = Field(None, description="Telugu official title")
    ministry: str = Field(..., description="Administering Ministry or Department")
    category: str = Field(..., description="Scheme sector (Agriculture, Health, Education, etc.)")
    short_description: str = Field(..., description="English summary")
    short_description_te: Optional[str] = Field(None, description="Telugu summary")
    eligibility: SchemeEligibilityCriteria
    benefits_summary: str = Field(..., description="Key financial or non-financial benefits")
    benefits_summary_te: Optional[str] = Field(None, description="Telugu benefits summary")
    documents_required: list[str] = Field(default=[], description="Key identification documents required")
    application_process: str = Field(..., description="How to apply (online portal or office)")
    government_level: str = Field(default="Central Government", description="Central Government or State Government label")
    important_conditions: list[str] = Field(default=[], description="Important rules, limits, and exclusions")
    important_conditions_te: list[str] = Field(default=[], description="Telugu conditions and exclusions")
    keywords: list[str] = Field(default=[], description="Additional domain terms and transliterations")
    source_url: str = Field(..., description="Verified official government portal link")
    source_name: str = Field(..., description="Portal name, e.g., 'National Portal of India'")
    last_verified_at: str = Field(..., description="Date of last verification")


class SchemeFilterRequest(BaseModel):
    """Citizen profile input for scheme matching."""
    state: Optional[str] = Field(None, description="Citizen's state")
    age: Optional[int] = Field(None, ge=0, le=120, description="Citizen age")
    gender: Optional[str] = Field(None, description="Citizen gender")
    occupation: Optional[str] = Field(None, description="Citizen occupation")
    annual_income: Optional[int] = Field(None, ge=0, description="Annual household income in INR")
    category: Optional[str] = Field(None, description="Social category")
    search_term: Optional[str] = Field(None, description="Keyword search filter")
    language: str = Field(default="en")


class SchemeRecommendation(BaseModel):
    """Evaluated recommendation result with explainable matching reasons."""
    scheme: SchemeItem
    match_score: float = Field(..., ge=0.0, le=1.0, description="Calculated matching confidence")
    eligibility_status: str = Field(
        ...,
        description="'PROVISIONALLY_ELIGIBLE', 'POTENTIALLY_RELEVANT', or 'NEEDS_VERIFICATION'"
    )
    matched_criteria: list[str] = Field(default=[], description="Requirements citizen positively meets")
    unverified_criteria: list[str] = Field(default=[], description="Requirements citizen profile did not specify")
    rejection_reasons: list[str] = Field(default=[], description="Requirements citizen profile clearly misses")


class SchemeListResponse(BaseModel):
    """List of schemes matching filters or recommendations."""
    total: int
    recommendations: list[SchemeRecommendation]
    disclaimer: str = Field(
        default="Scheme recommendations are provisional estimates based on public criteria. Official approval is subject to verifying physical documents at the respective government portal.",
        description="Statutory advisory"
    )
