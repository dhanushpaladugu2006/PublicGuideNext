"""
Bilingual English-Telugu Translation Endpoint.
"""

from fastapi import APIRouter, Depends
from app.schemas.translation import TranslationRequest, TranslationResponse
from app.services.translation_service import (
    TranslationService,
    get_translation_service,
)

router = APIRouter()


@router.post("", response_model=TranslationResponse)
async def translate_text(
    request: TranslationRequest,
    service: TranslationService = Depends(get_translation_service),
) -> TranslationResponse:
    """
    Translate public service notices and legal text between English and Telugu.
    """
    return await service.translate(request)
