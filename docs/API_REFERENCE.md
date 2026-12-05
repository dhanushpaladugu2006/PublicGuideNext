# PublicGuide Next — REST API Reference Specification

All endpoints are hosted by default at `http://localhost:8000/api/v1`.
Interactive Swagger UI documentation is available at `http://localhost:8000/docs`.

---

## 1. System Health & Diagnostics

### `GET /api/v1/health`
- **Purpose**: Returns application status, primary LLM connectivity, circuit breaker health, and knowledge base inventory.
- **Request**: None.
- **Response `200 OK`**:
```json
{
  "status": "healthy",
  "app_name": "PublicGuide Next",
  "version": "1.0.0",
  "environment": "development",
  "ai_provider": {
    "provider_name": "Google Gemini",
    "model_name": "gemini-3.8-flash",
    "is_configured": true,
    "is_available": true,
    "consecutive_failures": 0,
    "circuit_breaker_open": false,
    "cooldown_remaining_seconds": 0,
    "last_error_message": null,
    "last_checked_at": "2026-10-27T05:30:00Z"
  },
  "local_knowledge_base": {
    "schemes_count": 8,
    "legal_resources_count": 6,
    "sources_count": 7,
    "searchable_documents_count": 14
  }
}
```
- **Test Command**:
```powershell
Invoke-RestMethod -Uri "http://localhost:8000/api/v1/health" -Method Get
```

---

## 2. Citizen Chat & RAG

### `POST /api/v1/chat`
- **Purpose**: Processes citizen inquiries using context-grounded retrieval and Gemini 3.8 Flash or local fallback.
- **Request Headers**: `Content-Type: application/json`
- **Request Body**:
```json
{
  "question": "What is PM-KISAN and what financial benefits do farmers get?",
  "language": "en",
  "history": []
}
```
- **Response `200 OK`**:
```json
{
  "answer": "Under the Pradhan Mantri Kisan Samman Nidhi (PM-KISAN), eligible landholding farmer families receive ₹6,000 per year...",
  "language": "en",
  "source_type": "gemini",
  "model_used": "gemini-3.8-flash",
  "sources": [
    {
      "id": "pm-kisan",
      "title": "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
      "source_name": "PM-KISAN Official Portal, Government of India",
      "source_url": "https://pmkisan.gov.in/",
      "category": "Agriculture & Rural Support",
      "confidence": 0.95,
      "is_official": true
    }
  ],
  "follow_up_suggestions": [
    "What documents are required to apply?",
    "How do I apply online through the official portal?"
  ],
  "disclaimer": "This is AI-assisted citizen information, not official legal advice or guaranteed scheme sanction."
}
```
- **Error Codes**:
  - `422 Unprocessable Entity`: Question length < 2 or > 1500 characters.
- **Test Command**:
```powershell
Invoke-RestMethod -Uri "http://localhost:8000/api/v1/chat" -Method Post -Body '{"question":"What is PM-KISAN?","language":"en"}' -ContentType "application/json"
```

---

## 3. Government Schemes & Recommendations

### `GET /api/v1/schemes`
- **Purpose**: List all verified welfare schemes in the knowledge repository.
- **Response**: Array of `SchemeItem` objects.

### `GET /api/v1/schemes/{scheme_id}`
- **Purpose**: Retrieve single scheme details by ID (e.g. `/api/v1/schemes/pm-kisan`).
- **Error Codes**: `404 Not Found` with `RESOURCE_NOT_FOUND`.

### `POST /api/v1/schemes/recommend`
- **Purpose**: Evaluates demographic and socioeconomic profile against scheme eligibility criteria.
- **Request Body**:
```json
{
  "age": 35,
  "gender": "male",
  "occupation": "Farmer",
  "state": "Andhra Pradesh",
  "annual_income": 180000,
  "search_term": null,
  "language": "en"
}
```
- **Response `200 OK`**:
```json
{
  "total": 8,
  "recommendations": [
    {
      "scheme": {
        "id": "pm-kisan",
        "title": "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
        "ministry": "Ministry of Agriculture and Farmers Welfare",
        "category": "Agriculture & Rural Support",
        "benefits_summary": "₹6,000 annually credited directly into Aadhaar-seeded bank accounts in 3 installments.",
        "source_url": "https://pmkisan.gov.in/"
      },
      "match_score": 0.95,
      "eligibility_status": "PROVISIONALLY_ELIGIBLE",
      "matched_criteria": [
        "Age 35 satisfies criterion (18 to no max years)",
        "Applicable nationwide (All India)",
        "Occupation 'Farmer' matches targeted category"
      ],
      "unverified_criteria": [],
      "rejection_reasons": []
    }
  ],
  "disclaimer": "Scheme recommendations are provisional estimates based on public criteria..."
}
```
- **Test Command**:
```powershell
Invoke-RestMethod -Uri "http://localhost:8000/api/v1/schemes/recommend" -Method Post -Body '{"age":35,"occupation":"Farmer","state":"Andhra Pradesh"}' -ContentType "application/json"
```

---

## 4. Legal Rights & Procedures

### `GET /api/v1/legal`
- **Purpose**: Lists all verified legal rights and administrative procedures under India Code.

### `POST /api/v1/legal/search`
- **Purpose**: Filters legal rights by keyword and category.
- **Request Body**:
```json
{
  "search_term": "FIR",
  "category": "All",
  "language": "en"
}
```
- **Response `200 OK`**: Returns `LegalResourceListResponse` containing matching acts, citizen entitlements, step-by-step procedures, and statutory helplines.

---

## 5. Document Summarization

### `POST /api/v1/documents/summarize`
- **Purpose**: Uploads and extracts key points from a PDF or DOCX gazette/notification.
- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  - `file`: Binary file stream (max 10 MB, `.pdf` or `.docx`).
  - `language`: `en` or `te`.
- **Response `200 OK`**:
```json
{
  "filename": "welfare_notification.pdf",
  "file_type": "pdf",
  "page_count": 2,
  "word_count": 480,
  "language": "en",
  "summary": "Executive overview of the circular...",
  "key_points": ["Point 1...", "Point 2..."],
  "action_items": ["Submit form by 31st March...", "Attach Aadhaar card..."],
  "deadlines_or_fees": ["Registration fee: Rs. 50", "Due date: 31st March 2026"],
  "source_type": "gemini",
  "disclaimer": "This summary is generated for citizen informational purposes..."
}
```
- **Error Codes**:
  - `413 Payload Too Large`: File exceeds 10 MB limit (`FILE_TOO_LARGE`).
  - `415 Unsupported Media Type`: File is not `.pdf` or `.docx` (`UNSUPPORTED_FILE_TYPE`).
  - `422 Unprocessable Entity`: Document has no extractable digital text (`DOCUMENT_EMPTY`).

---

## 6. Bilingual Translation

### `POST /api/v1/translation`
- **Purpose**: Translates public service text between English and Telugu (`en` <-> `te`).
- **Request Body**:
```json
{
  "text": "government welfare scheme",
  "source_language": "en",
  "target_language": "te"
}
```
- **Response `200 OK`**:
```json
{
  "original_text": "government welfare scheme",
  "translated_text": "ప్రభుత్వ సంక్షేమ పథకం",
  "source_language": "en",
  "target_language": "te",
  "provider_used": "gemini",
  "note": "High-fidelity translation generated via Gemini 3.8 Flash."
}
```
