"""
Tests for Legal Rights and Procedural Explorer.
"""

from fastapi.testclient import TestClient


def test_list_all_legal_resources(client: TestClient):
    """Verify legal resources are accessible."""
    response = client.get("/api/v1/legal")
    assert response.status_code == 200
    resources = response.json()
    assert len(resources) >= 5
    ids = [r["id"] for r in resources]
    assert "rti-act-2005" in ids
    assert "consumer-protection-act-2019" in ids
    assert "fir-and-police-procedure" in ids


def test_get_single_legal_resource(client: TestClient):
    """Verify single legal resource retrieval."""
    response = client.get("/api/v1/legal/rti-act-2005")
    assert response.status_code == 200
    data = response.json()
    assert "Right to Information" in data["title"]
    assert len(data["citizen_rights"]) > 0
    assert len(data["step_by_step_procedure"]) > 0
    assert "indiacode.nic.in" in data["source_url"]


def test_legal_search_filter(client: TestClient):
    """Test category and keyword filtering."""
    payload = {"search_term": "police", "category": "All"}
    response = client.post("/api/v1/legal/search", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["total"] >= 1
    assert any("fir" in r["id"] for r in data["resources"])
