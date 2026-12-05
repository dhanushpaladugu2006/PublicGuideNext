"""
Citizen Chat and Question Answering Endpoint.
"""

from fastapi import APIRouter, Depends
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.chat_service import ChatService, get_chat_service

router = APIRouter()


@router.post("", response_model=ChatResponse)
async def ask_question(
    request: ChatRequest,
    service: ChatService = Depends(get_chat_service),
) -> ChatResponse:
    """
    Primary conversational endpoint for citizens.
    Dispatches question to ChatService, retrieving local context and
    transparently utilizing Gemini 3.8 Flash or resilient local fallback.
    """
    return await service.process_chat(request)
