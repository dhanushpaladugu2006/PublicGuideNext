"""
Tests for Citizen Chat, Language Selection, and Source Citations.
"""

from fastapi.testclient import TestClient


def test_chat_english_query(client: TestClient):
    """Test citizen question in English about farmer support."""
    payload = {
        "question": "What is PM-KISAN and how much financial assistance do farmers receive?",
        "language": "en"
    }
    response = client.post("/api/v1/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "answer" in data
    assert len(data["answer"]) > 20
    assert data["language"] == "en"
    assert data["source_type"] in ["gemini", "backup_llm", "local_retrieval"]
    assert len(data["sources"]) > 0
    assert any("pm-kisan" in s["id"] or "kisan" in s["title"].lower() for s in data["sources"])
    assert len(data["follow_up_suggestions"]) > 0


def test_chat_telugu_query(client: TestClient):
    """Test citizen question in Telugu with proper Telugu response and sources."""
    payload = {
        "question": "రైతులకు ఇచ్చే పీఎం కిసాన్ పథకం గురించి వివరాలు చెప్పండి",
        "language": "te"
    }
    response = client.post("/api/v1/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["language"] == "te"
    assert "answer" in data
    assert data["source_type"] in ["gemini", "backup_llm", "local_retrieval"]
    assert len(data["sources"]) > 0
    assert len(data["follow_up_suggestions"]) > 0


def test_chat_validation_error(client: TestClient):
    """Test that empty or 1-character query returns 422 validation error."""
    payload = {"question": "a", "language": "en"}
    response = client.post("/api/v1/chat", json=payload)
    assert response.status_code == 422
