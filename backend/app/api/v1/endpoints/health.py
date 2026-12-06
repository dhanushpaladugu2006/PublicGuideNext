"""
Health and AI Provider Diagnostics Endpoint.
"""

from fastapi import APIRouter, Depends
from app.core.config import Settings, get_settings
from app.repositories.knowledge_repository import (
    KnowledgeRepository,
    get_knowledge_repository,
)
from app.schemas.health import AIProviderHealth, SystemHealthResponse
from app.services.llm.backup_provider import BackupLLMProvider
from app.services.llm.google_provider import GoogleGeminiProvider
from app.services.llm.provider_health import (
    ProviderHealthManager,
    get_provider_health_manager,
)
from app.services.retrieval.search import (
    RetrievalSearchService,
    get_retrieval_service,
)

router = APIRouter()


@router.get("", response_model=SystemHealthResponse)
def get_system_health(
    settings: Settings = Depends(get_settings),
    repo: KnowledgeRepository = Depends(get_knowledge_repository),
    health_mgr: ProviderHealthManager = Depends(get_provider_health_manager),
    retrieval: RetrievalSearchService = Depends(get_retrieval_service),
) -> SystemHealthResponse:
    """
    Returns application health status, AI provider readiness, and knowledge base stats.
    Reports Tier 1 Gemini, Tier 2 Backup LLM, and Tier 3 Local Knowledge Base readiness.
    """
    primary_provider = GoogleGeminiProvider()
    ai_status = health_mgr.get_status(
        is_configured=primary_provider.is_configured(),
        model_name=primary_provider.model_name,
    )

    network_ok = health_mgr.is_network_reachable()
    backup_provider = BackupLLMProvider()
    backup_configured = backup_provider.is_configured()
    backup_status = AIProviderHealth(
        provider_name=backup_provider.provider_name,
        model_name=backup_provider.model_name,
        is_configured=backup_configured,
        is_available=backup_configured and network_ok,
        consecutive_failures=0,
        circuit_breaker_open=False,
        cooldown_remaining_seconds=0,
        last_error_message=None if (network_ok or not backup_configured) else "Offline mode / no external internet connectivity.",
    )

    # Determine overall system status
    if ai_status.is_available or backup_status.is_available:
        overall_status = "healthy"
    else:
        overall_status = "degraded"  # Operating reliably on Tier 3 local retrieval

    kb_stats = repo.get_stats()
    idx_diag = retrieval.get_index_diagnostics()
    kb_stats["indexed_documents_count"] = idx_diag["indexed_documents_count"]
    kb_stats["indexed_terms_count"] = idx_diag["unique_terms_count"]

    return SystemHealthResponse(
        status=overall_status,
        app_name=settings.PROJECT_NAME,
        version=settings.PROJECT_VERSION,
        environment=settings.PUBLICGUIDE_ENV,
        ai_provider=ai_status,
        backup_ai_provider=backup_status,
        local_knowledge_base=kb_stats,
        knowledge_index_status=idx_diag["status"],
        knowledge_index_error=idx_diag["error"],
    )
