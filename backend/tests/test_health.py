"""
Tests for Application Startup and Health Diagnostics.
"""

from fastapi.testclient import TestClient


def test_root_endpoint(client: TestClient):
    """Verify application root metadata endpoint."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["app"] == "PublicGuide Next"
    assert "/api/v1" in data["api_v1"]
    assert data["docs"] == "/docs"


def test_health_endpoint(client: TestClient):
    """Verify system health endpoint and provider diagnostics."""
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] in ["healthy", "degraded"]
    assert "ai_provider" in data
    assert data["ai_provider"]["provider_name"] == "Google Gemini"
    assert "gemini" in data["ai_provider"]["model_name"].lower()
    assert "backup_ai_provider" in data
    assert "local_knowledge_base" in data
    assert data["local_knowledge_base"]["schemes_count"] > 0
    assert data["local_knowledge_base"]["legal_resources_count"] > 0
