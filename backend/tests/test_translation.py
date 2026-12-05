"""
Tests for English <-> Telugu Translation Service.
"""

from fastapi.testclient import TestClient


def test_translate_english_to_telugu(client: TestClient):
    """Test translating official term from English to Telugu."""
    payload = {
        "text": "government scheme",
        "source_language": "en",
        "target_language": "te"
    }
    response = client.post("/api/v1/translation", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["source_language"] == "en"
    assert data["target_language"] == "te"
    assert "ప్రభుత్వ" in data["translated_text"] or "పథకం" in data["translated_text"] or "పథక" in data["translated_text"]



def test_translate_telugu_to_english(client: TestClient):
    """Test translating official term from Telugu to English."""
    payload = {
        "text": "రైతు హక్కులు",
        "source_language": "te",
        "target_language": "en"
    }
    response = client.post("/api/v1/translation", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["source_language"] == "te"
    assert data["target_language"] == "en"
    assert len(data["translated_text"]) > 0
    assert "farmer" in data["translated_text"].lower() or "rights" in data["translated_text"].lower()


def test_same_language_passthrough(client: TestClient):
    """Test that submitting identical source and target returns original text."""
    payload = {
        "text": "Citizen Charter",
        "source_language": "en",
        "target_language": "en"
    }
    response = client.post("/api/v1/translation", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["translated_text"] == "Citizen Charter"
