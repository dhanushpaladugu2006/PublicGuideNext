"""
Tests for Scheme Listing and Explainable Eligibility Recommendation Engine.
"""

from fastapi.testclient import TestClient


def test_list_all_schemes(client: TestClient):
    """Verify schemes endpoint returns genuine schemes."""
    response = client.get("/api/v1/schemes")
    assert response.status_code == 200
    schemes = response.json()
    assert len(schemes) >= 6
    ids = [s["id"] for s in schemes]
    assert "pm-kisan" in ids
    assert "pm-jay" in ids
    assert "sukanya-samriddhi" in ids


def test_get_single_scheme(client: TestClient):
    """Verify single scheme by ID."""
    response = client.get("/api/v1/schemes/pm-kisan")
    assert response.status_code == 200
    scheme = response.json()
    assert scheme["title"] == "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)"
    assert "pmkisan.gov.in" in scheme["source_url"]


def test_scheme_not_found(client: TestClient):
    """Verify 404 for nonexistent scheme."""
    response = client.get("/api/v1/schemes/non-existent-scheme")
    assert response.status_code == 404
    err = response.json()["error"]
    assert err["code"] == "RESOURCE_NOT_FOUND"


def test_scheme_recommendation_farmer(client: TestClient):
    """Test recommendation matching for an adult farmer."""
    profile = {
        "age": 35,
        "gender": "male",
        "occupation": "Farmer",
        "state": "Andhra Pradesh",
        "annual_income": 150000,
    }
    response = client.post("/api/v1/schemes/recommend", json=profile)
    assert response.status_code == 200
    data = response.json()
    assert data["total"] > 0
    top_rec = data["recommendations"][0]
    # Farmer in AP should match PM-KISAN or Rythu Bharosa
    assert top_rec["scheme"]["id"] in ["pm-kisan", "ysr-rythu-bharosa"]
    assert top_rec["match_score"] >= 0.75
    assert len(top_rec["matched_criteria"]) > 0


def test_scheme_recommendation_girl_child(client: TestClient):
    """Test recommendation matching for a young girl child."""
    profile = {
        "age": 6,
        "gender": "female",
        "state": "Telangana"
    }
    response = client.post("/api/v1/schemes/recommend", json=profile)
    assert response.status_code == 200
    data = response.json()
    ssy_match = next((r for r in data["recommendations"] if r["scheme"]["id"] == "sukanya-samriddhi"), None)
    assert ssy_match is not None
    assert ssy_match["match_score"] >= 0.70
