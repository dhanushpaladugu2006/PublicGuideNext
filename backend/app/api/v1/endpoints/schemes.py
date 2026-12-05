"""
Government Schemes and Eligibility Recommendations Endpoint.
"""

from fastapi import APIRouter, Depends
from app.schemas.schemes import (
    SchemeFilterRequest,
    SchemeItem,
    SchemeListResponse,
)
from app.services.scheme_service import SchemeService, get_scheme_service

router = APIRouter()


@router.get("", response_model=list[SchemeItem])
def list_all_schemes(
    service: SchemeService = Depends(get_scheme_service),
) -> list[SchemeItem]:
    """Retrieve all verified welfare schemes in the knowledge repository."""
    return service.get_all_schemes()


@router.get("/{scheme_id}", response_model=SchemeItem)
def get_scheme(
    scheme_id: str,
    service: SchemeService = Depends(get_scheme_service),
) -> SchemeItem:
    """Retrieve details for a specific scheme by ID."""
    return service.get_scheme_by_id(scheme_id)


@router.post("/recommend", response_model=SchemeListResponse)
def recommend_schemes(
    request: SchemeFilterRequest,
    service: SchemeService = Depends(get_scheme_service),
) -> SchemeListResponse:
    """
    Evaluate citizen profile (age, occupation, income, state) against
    scheme eligibility rules and return ranked, explainable recommendations.
    """
    return service.filter_and_recommend(request)
