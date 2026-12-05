"""
Legal Rights and Procedural Guides Endpoint.
"""

from fastapi import APIRouter, Depends
from app.schemas.legal import (
    LegalQueryRequest,
    LegalResourceItem,
    LegalResourceListResponse,
)
from app.services.legal_service import LegalService, get_legal_service

router = APIRouter()


@router.get("", response_model=list[LegalResourceItem])
def list_all_legal_resources(
    service: LegalService = Depends(get_legal_service),
) -> list[LegalResourceItem]:
    """Retrieve all citizen legal rights and procedures."""
    return service.get_all_resources()


@router.get("/{resource_id}", response_model=LegalResourceItem)
def get_legal_resource(
    resource_id: str,
    service: LegalService = Depends(get_legal_service),
) -> LegalResourceItem:
    """Retrieve a specific legal resource by ID."""
    return service.get_resource_by_id(resource_id)


@router.post("/search", response_model=LegalResourceListResponse)
def search_legal_resources(
    request: LegalQueryRequest,
    service: LegalService = Depends(get_legal_service),
) -> LegalResourceListResponse:
    """Search and filter legal protections by keyword or category."""
    return service.search_and_filter(request)
