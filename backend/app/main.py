"""
Main FastAPI Application Entrypoint for PublicGuide Next.
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.exceptions import PublicGuideBaseException
from app.core.logging import logger
from app.repositories.knowledge_repository import get_knowledge_repository
from app.services.llm.google_provider import GoogleGeminiProvider
from app.services.retrieval.search import get_retrieval_service

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifecycle events: startup checks and clean shutdown."""
    logger.info("Starting %s v%s in %s mode...", settings.PROJECT_NAME, settings.PROJECT_VERSION, settings.PUBLICGUIDE_ENV)

    # Preload knowledge repository and build verified offline BM25 index
    repo = get_knowledge_repository()
    stats = repo.get_stats()
    retrieval = get_retrieval_service()
    idx_diag = retrieval.get_index_diagnostics()
    logger.info(
        "Knowledge Base initialized with %d schemes, %d legal resources, %d FAQs, and %d indexed docs (status=%s, terms=%d).",
        stats["schemes_count"],
        stats["legal_resources_count"],
        stats["faq_count"],
        idx_diag["indexed_documents_count"],
        idx_diag["status"],
        idx_diag["unique_terms_count"],
    )

    # Check AI provider configuration
    provider = GoogleGeminiProvider()
    if provider.is_configured():
        logger.info("Primary AI Provider configured: %s (%s)", provider.provider_name, provider.model_name)
    else:
        logger.warning(
            "Primary AI Provider not configured. Application will operate reliably using verified local retrieval fallback."
        )

    yield

    logger.info("Shutting down %s...", settings.PROJECT_NAME)


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.PROJECT_VERSION,
    description="Bilingual AI-Assisted Citizen Services & Legal Rights Platform for India.",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# Configure CORS for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(PublicGuideBaseException)
async def publicguide_exception_handler(request: Request, exc: PublicGuideBaseException):
    """Handle domain exceptions with explicit error codes and no stack traces."""
    logger.warning("Domain exception on %s %s: [%s] %s", request.method, request.url.path, exc.error_code, exc.message)
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.error_code,
                "message": exc.message,
                "details": exc.details,
            }
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Catch-all handler preventing traceback leakage in production responses."""
    logger.error("Unhandled server exception on %s %s: %s", request.method, request.url.path, exc, exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An internal server error occurred. Please try again or check the system status.",
            }
        },
    )


# Mount API v1
app.include_router(api_router, prefix="/api/v1")


@app.get("/", tags=["Root"])
def root():
    """Root health and discovery endpoint."""
    return {
        "app": settings.PROJECT_NAME,
        "version": settings.PROJECT_VERSION,
        "tagline": settings.TAGLINE,
        "api_v1": "/api/v1",
        "docs": "/docs",
        "health": "/api/v1/health",
    }
