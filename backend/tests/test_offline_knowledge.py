"""
Comprehensive Offline Knowledge Base & Presentation Tests.

Verifies that when internet connectivity is blocked (socket.create_connection fails)
and Gemini/Groq are unreachable, PublicGuide answers all 8 presentation scenarios
in English and Telugu directly from locally indexed knowledge without making
external network requests.
"""

from unittest.mock import patch
from fastapi.testclient import TestClient
from app.schemas.common import ResponseSource
from app.services.llm.provider_health import get_provider_health_manager


def _reset_offline_network():
    """Force ProviderHealthManager to re-probe network against patched socket."""
    mgr = get_provider_health_manager()
    mgr._network_online = None
    mgr._network_cache_ts = 0.0
    return mgr


def test_offline_catalog_counts_and_health(client: TestClient):
    """Verify expanded verified knowledge counts and degraded/offline health status when disconnected."""
    _reset_offline_network()
    with patch("socket.create_connection", side_effect=OSError("Offline: no internet")):
        res = client.get("/api/v1/health")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "degraded"
        assert data["ai_provider"]["is_available"] is False
        assert data["backup_ai_provider"]["is_available"] is False
        assert data["knowledge_index_status"] == "ready"
        assert data["knowledge_index_error"] is None

        kb = data["local_knowledge_base"]
        assert kb["schemes_count"] >= 25
        assert kb["legal_resources_count"] >= 20
        assert kb["faq_count"] >= 100
        assert kb["telangana_services_count"] >= 15
        assert kb["document_guides_count"] >= 10
        assert kb["processed_documents_count"] >= 26
        assert kb["indexed_documents_count"] >= 180
        assert kb["searchable_documents_count"] == kb["indexed_documents_count"]
        assert kb["english_entries_count"] == kb["searchable_documents_count"]
        assert kb["telugu_entries_count"] == kb["searchable_documents_count"]
        assert kb["index_ready"] == 1
        assert kb["offline_fallback_ready"] == 1

    # Restore network cache cleanly for subsequent tests
    _reset_offline_network()


def test_offline_presentation_scenarios_all_8(client: TestClient):
    """Test all 10 Phase 7 topics and bilingual offline queries with zero external LLM calls."""
    scenarios = [
        ("What is PM-KISAN and who is eligible?", "en", ["kisan", "6,000", "pmkisan.gov.in"]),
        ("What government scholarships are available for students?", "en", ["scholarship", "scholarships.gov.in"]),
        ("How do I check Ayushman Bharat PM-JAY eligibility?", "en", ["ayushman", "5 lakh", "nha.gov.in"]),
        ("What is the Right to Information Act?", "en", ["rti", "30 days", "rtionline.gov.in"]),
        ("How can I complain about a defective product?", "en", ["1915", "edaakhil"]),
        ("How do I report online financial fraud or cybercrime?", "en", ["1930", "cybercrime.gov.in"]),
        ("How can I apply for an income certificate in Telangana?", "en", ["meeseva", "telangana"]),
        ("What agricultural support schemes are available for farmers?", "en", ["kisan", "kcc", "pmfby"]),
        ("What legal protections exist for women facing domestic violence or workplace harassment?", "en", ["181", "pwdva", "posh", "shebox"]),
        ("How can I obtain free legal aid in India?", "en", ["15100", "nalsa"]),
        ("రైతులకు ప్రభుత్వం అందించే పథకాలు ఏమిటి?", "te", ["రైతు", "కిసాన్"]),
        ("సమాచార హక్కు చట్టం అంటే ఏమిటి?", "te", ["సమాచార", "30"]),
    ]

    _reset_offline_network()
    with patch("socket.create_connection", side_effect=OSError("Offline: no internet")), \
         patch("app.services.llm.google_provider.GoogleGeminiProvider._invoke_sdk", side_effect=AssertionError("Must not invoke Gemini SDK offline")), \
         patch("httpx.AsyncClient.post", side_effect=AssertionError("Must not call Groq HTTP API offline")):
        for question, lang, expected_keywords in scenarios:
            resp = client.post("/api/v1/chat", json={"question": question, "language": lang})
            assert resp.status_code == 200, f"Failed for {question}"
            data = resp.json()
            assert data["source_type"] == ResponseSource.LOCAL_RETRIEVAL.value, f"Expected local_retrieval for: {question}"
            assert data["language"] == lang
            assert len(data["sources"]) > 0, f"Missing sources for: {question}"
            combined_text = (data["answer"] + " " + " ".join(s["source_url"] for s in data["sources"])).lower()
            assert any(kw.lower() in combined_text for kw in expected_keywords), (
                f"Expected one of {expected_keywords} for '{question}', got: {data['answer'][:220]}"
            )

    _reset_offline_network()
