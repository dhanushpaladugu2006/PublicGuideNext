"""
Pytest configuration and common fixtures for PublicGuide Next tests.
"""

import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

# Ensure backend root is in sys.path
backend_root = Path(__file__).resolve().parent.parent
if str(backend_root) not in sys.path:
    sys.path.insert(0, str(backend_root))

from app.main import app
from app.repositories.knowledge_repository import get_knowledge_repository
from app.services.llm.provider_health import get_provider_health_manager


@pytest.fixture
def client() -> TestClient:
    """FastAPI TestClient fixture."""
    return TestClient(app)


@pytest.fixture(autouse=True)
def reset_health_manager():
    """Reset circuit breaker and failure counts before each test."""
    mgr = get_provider_health_manager()
    mgr.record_success()
    mgr._consecutive_failures = 0
    mgr._circuit_breaker_open = False
