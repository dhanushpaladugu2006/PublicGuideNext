"""
Chat Application Service.

Coordinates citizen question answering, logging, and performance auditing.
"""

from typing import Optional
from app.core.logging import logger
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.llm.orchestrator import LLMOrchestrator, get_llm_orchestrator


class ChatService:
    """Service handling citizen conversational inquiries."""

    def __init__(self, orchestrator: Optional[LLMOrchestrator] = None):
        self._orchestrator = orchestrator or get_llm_orchestrator()

    async def process_chat(self, request: ChatRequest) -> ChatResponse:
        """Process question and return transparent source-backed response."""
        logger.info(
            "Processing chat question (language=%s, length=%d)",
            request.language.value,
            len(request.question),
        )

        response = await self._orchestrator.answer_citizen_query(
            question=request.question,
            language=request.language,
            history=request.history,
        )

        logger.info(
            "Chat response produced via '%s' (sources=%d)",
            response.source_type.value,
            len(response.sources),
        )
        return response


# Singleton accessor
_chat_service = ChatService()


def get_chat_service() -> ChatService:
    """Singleton getter for ChatService."""
    return _chat_service
