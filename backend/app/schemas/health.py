"""
System and AI Provider Health Status Schemas.
"""

from typing import Optional
from pydantic import BaseModel, Field


class AIProviderHealth(BaseModel):
    """Detailed health and circuit-breaker diagnostics for the primary LLM."""
    provider_name: str = "Google Gemini"
    model_name: str
    is_configured: bool
    is_available: bool
    consecutive_failures: int
    circuit_breaker_open: bool
    cooldown_remaining_seconds: int
    last_error_message: Optional[str] = None
    last_checked_at: Optional[str] = None


class SystemHealthResponse(BaseModel):
    """Overall system operational status."""
    status: str = Field(..., description="'healthy', 'degraded', or 'unhealthy'")
    app_name: str
    version: str
    environment: str
    ai_provider: AIProviderHealth
    backup_ai_provider: Optional[AIProviderHealth] = None
    local_knowledge_base: dict[str, int]
    knowledge_index_status: str = Field(default="ready", description="'ready', 'indexing', 'partial', or 'failed'")
    knowledge_index_error: Optional[str] = None
