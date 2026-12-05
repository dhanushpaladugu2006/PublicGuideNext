"""
Tests for LLM Failure Handling, Circuit Breaker, and Local Retrieval Fallback.
"""

from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from app.core.exceptions import LLMAuthenticationError, LLMQuotaExhaustedError, LLMTimeoutError
from app.schemas.common import ResponseSource
from app.services.llm.orchestrator import LLMOrchestrator
from app.services.llm.provider_health import get_provider_health_manager


def test_mocked_gemini_success(client: TestClient):
    """Test successful generation through mocked Gemini 3.8 Flash provider."""
    mock_answer = "Under PM-KISAN, eligible landholder farmer families receive ₹6,000 annually in three equal installments."
    with patch("app.services.llm.google_provider.GoogleGeminiProvider.is_configured", return_value=True), \
         patch("app.services.llm.google_provider.GoogleGeminiProvider.generate_text", new_callable=AsyncMock, return_value=mock_answer):

        response = client.post("/api/v1/chat", json={"question": "What is PM-KISAN?", "language": "en"})
        assert response.status_code == 200
        data = response.json()
        assert data["source_type"] == ResponseSource.GEMINI.value
        assert "₹6,000" in data["answer"]


def test_fallback_on_auth_failure(client: TestClient):
    """Test that authentication error seamlessly triggers local retrieval fallback when backup is unconfigured."""
    with patch("app.services.llm.google_provider.GoogleGeminiProvider.is_configured", return_value=True), \
         patch("app.services.llm.google_provider.GoogleGeminiProvider.generate_text", new_callable=AsyncMock, side_effect=LLMAuthenticationError("Bad Key")), \
         patch("app.services.llm.backup_provider.BackupLLMProvider.is_configured", return_value=False):

        response = client.post("/api/v1/chat", json={"question": "What is PM-KISAN?", "language": "en"})
        assert response.status_code == 200
        data = response.json()
        assert data["source_type"] == ResponseSource.LOCAL_RETRIEVAL.value
        assert len(data["sources"]) > 0


def test_circuit_breaker_tripping(client: TestClient):
    """Verify circuit breaker opens after consecutive failures and enters cooldown."""
    health_mgr = get_provider_health_manager()
    health_mgr.record_success()

    with patch("app.services.llm.google_provider.GoogleGeminiProvider.is_configured", return_value=True), \
         patch("app.services.llm.google_provider.GoogleGeminiProvider.generate_text", new_callable=AsyncMock, side_effect=LLMTimeoutError("Timeout")):

        # Trigger failures up to threshold (3)
        for _ in range(3):
            client.post("/api/v1/chat", json={"question": "What is PM-KISAN?", "language": "en"})

        assert health_mgr._circuit_breaker_open is True
        assert health_mgr.is_call_permitted() is False
        assert health_mgr.get_cooldown_remaining() > 0


def test_tier2_backup_llm_fallback(client: TestClient):
    """Test that when Gemini fails, system cascades to Tier 2 Backup LLM."""
    mock_backup_answer = "Tier 2 Backup LLM answer: PM-KISAN provides income support of ₹6,000 per year."
    with patch("app.services.llm.google_provider.GoogleGeminiProvider.is_configured", return_value=True), \
         patch("app.services.llm.google_provider.GoogleGeminiProvider.generate_text", new_callable=AsyncMock, side_effect=LLMAuthenticationError("Gemini Key Invalid")), \
         patch("app.services.llm.backup_provider.BackupLLMProvider.is_configured", return_value=True), \
         patch("app.services.llm.backup_provider.BackupLLMProvider.generate_text", new_callable=AsyncMock, return_value=mock_backup_answer):

        response = client.post("/api/v1/chat", json={"question": "What is PM-KISAN?", "language": "en"})
        assert response.status_code == 200
        data = response.json()
        assert data["source_type"] == ResponseSource.BACKUP_LLM.value
        assert "Tier 2 Backup LLM" in data["answer"]


def test_tier3_local_fallback_when_both_llms_fail(client: TestClient):
    """Test that when both Gemini (Tier 1) and Backup LLM (Tier 2) fail, system gracefully falls back to Local BM25."""
    with patch("app.services.llm.google_provider.GoogleGeminiProvider.is_configured", return_value=True), \
         patch("app.services.llm.google_provider.GoogleGeminiProvider.generate_text", new_callable=AsyncMock, side_effect=LLMAuthenticationError("Gemini Key Invalid")), \
         patch("app.services.llm.backup_provider.BackupLLMProvider.is_configured", return_value=True), \
         patch("app.services.llm.backup_provider.BackupLLMProvider.generate_text", new_callable=AsyncMock, side_effect=Exception("Backup LLM Unavailable")):

        response = client.post("/api/v1/chat", json={"question": "What is PM-KISAN?", "language": "en"})
        assert response.status_code == 200
        data = response.json()
        assert data["source_type"] == ResponseSource.LOCAL_RETRIEVAL.value
        assert len(data["sources"]) > 0


def test_unknown_query_handling(client: TestClient):
    """Test that a completely obscure query returns honest disclosure instead of fabricated info."""
    with patch("app.services.llm.google_provider.GoogleGeminiProvider.is_configured", return_value=False), \
         patch("app.services.llm.backup_provider.BackupLLMProvider.is_configured", return_value=False):
        response = client.post(
            "/api/v1/chat",
            json={"question": "xyzzyqwerty nonexistent12345 planetary67890", "language": "en"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["source_type"] == ResponseSource.NONE.value
        assert "could not find an exact verified" in data["answer"]
