"""
API v1 Central Router for PublicGuide Next.
"""

from fastapi import APIRouter
from app.api.v1.endpoints import (
    chat,
    documents,
    health,
    legal,
    schemes,
    translation,
)

api_router = APIRouter()

api_router.include_router(health.router, prefix="/health", tags=["Health & Diagnostics"])
api_router.include_router(chat.router, prefix="/chat", tags=["Citizen Chat & RAG"])
api_router.include_router(schemes.router, prefix="/schemes", tags=["Government Schemes"])
api_router.include_router(legal.router, prefix="/legal", tags=["Legal Rights & Procedures"])
api_router.include_router(documents.router, prefix="/documents", tags=["Document Summarization"])
api_router.include_router(translation.router, prefix="/translation", tags=["Translation"])
