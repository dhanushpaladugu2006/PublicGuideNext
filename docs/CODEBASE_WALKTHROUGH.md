# PublicGuide Next — Comprehensive Codebase Walkthrough

This document is your complete, file-by-file technical companion. If a faculty member or reviewer points to any directory or file during your viva, use this guide to explain its purpose, dependencies, data flow, and failure handling.

---

## 1. Backend Core Architecture

### `backend/app/core/config.py`
- **Responsibility**: Loads and validates all application settings using Pydantic `BaseSettings`.
- **Why here**: Centralizes configuration to prevent scattered `os.getenv()` calls and prevents API key leaks.
- **Called by**: Every service needing configuration (`google_provider.py`, `provider_health.py`, `document_service.py`, `main.py`).
- **Dependencies**: `pydantic-settings`, `pathlib`.
- **Inputs**: `.env` file or environment variables (`PUBLICGUIDE_GEMINI_API_KEY`, `PUBLICGUIDE_GEMINI_MODEL`, `PUBLICGUIDE_DATA_DIR`).
- **Outputs**: Cached `Settings` object via `@lru_cache() def get_settings()`.
- **If it breaks**: Check if `.env` exists in `backend/` and environment variables are properly formatted.
- **Viva Explanation**: *"We use Pydantic BaseSettings to enforce type-safe configuration. Notice that default values allow the application to start and run even if no API key is supplied."*

### `backend/app/core/logging.py`
- **Responsibility**: Configures structured logging with an automated regex-based credential sanitizer.
- **Why here**: Part of core cross-cutting concerns (security and auditability).
- **Called by**: All routers, services, and repositories.
- **Dependencies**: Python standard `logging`, `re`, `sys`.
- **Rule**: Never logs raw Google AI Studio keys (`AIzaSy...`) or user authentication headers.
- **If it breaks**: Check regex substitution in `SanitizingFormatter`.
- **Viva Explanation**: *"This custom formatter intercepts log records before they are printed. If a prompt or error contains an API key pattern, it is masked with `[REDACTED]`."*

### `backend/app/core/exceptions.py`
- **Responsibility**: Defines the domain exception hierarchy with explicit error codes and HTTP status codes.
- **Why here**: Decouples domain errors from transport layer HTTP status codes.
- **Exceptions**: `LLMProviderError`, `LLMAuthenticationError`, `LLMQuotaExhaustedError`, `LLMTimeoutError`, `DocumentProcessingError`, `FileTooLargeError`, `DocumentEmptyError`, `KnowledgeNotFoundError`.
- **Viva Explanation**: *"By mapping domain exceptions to specific error codes, we return clean JSON error payloads to users and avoid leaking raw Python tracebacks."*

---

## 2. API Transport Layer

### `backend/app/main.py`
- **Responsibility**: FastAPI application entry point, CORS middleware, lifespan events, and global exception handlers.
- **Why here**: Top-level assembly file for the ASGI application.
- **Called by**: Uvicorn server (`uvicorn app.main:app`).
- **Inputs**: Incoming HTTP requests.
- **Outputs**: JSON responses, OpenAPI interactive docs (`/docs`).
- **Viva Explanation**: *"FastAPI's lifespan context manager verifies that the knowledge repository is preloaded into memory on startup and checks the AI provider status before accepting traffic."*

### `backend/app/api/v1/router.py`
- **Responsibility**: Mounts sub-routers (`/health`, `/chat`, `/schemes`, `/legal`, `/documents`, `/translation`) under `/api/v1`.
- **Why here**: Standard API versioning pattern.

### `backend/app/api/v1/endpoints/chat.py`
- **Responsibility**: Handles `POST /api/v1/chat`. Validates input `ChatRequest` schema and delegates to `ChatService`.
- **Rule**: Endpoints remain thin (under 30 lines) and contain no raw business logic or SDK calls.

### `backend/app/api/v1/endpoints/schemes.py`
- **Responsibility**: Exposes `GET /schemes`, `GET /schemes/{id}`, and `POST /schemes/recommend`.
- **Viva Explanation**: *"This endpoint allows citizens to filter welfare schemes or submit demographic characteristics to receive explainable eligibility recommendations."*

### `backend/app/api/v1/endpoints/legal.py`
- **Responsibility**: Exposes `GET /legal`, `GET /legal/{id}`, and `POST /legal/search`.
- **Inputs**: Optional category and search term.
- **Outputs**: List of statutory rights and step-by-step procedures under India Code.

### `backend/app/api/v1/endpoints/documents.py`
- **Responsibility**: Exposes `POST /documents/summarize` for PDF and DOCX uploads using multipart/form-data.

### `backend/app/api/v1/endpoints/translation.py`
- **Responsibility**: Exposes `POST /translation` for bidirectional English <-> Telugu translation.

### `backend/app/api/v1/endpoints/health.py`
- **Responsibility**: Exposes `GET /health` detailing application status, primary LLM connectivity, circuit breaker state, and knowledge base document counts.

---

## 3. Repositories and Data

### `backend/app/repositories/knowledge_repository.py`
- **Responsibility**: Reads and validates `schemes.json`, `legal_resources.json`, and `source_catalog.json` into typed objects and creates `SearchableDocument` records.
- **Why JSON and not SQL**: For a verified, curated knowledge base of citizen rights, JSON files provide immutable, auditable, zero-latency in-memory data without requiring an external database server to run.
- **Methods**: `get_all_schemes()`, `get_all_legal_resources()`, `get_searchable_documents()`, `get_stats()`.
- **Viva Explanation**: *"We intentionally chose a file-backed repository. It requires zero database setup on the evaluator's machine, runs entirely in memory, and provides deterministic provenance."*

### `backend/app/data/schemes.json`
- **Content**: 8 verified Indian government schemes (PM-KISAN, Ayushman Bharat PM-JAY, Sukanya Samriddhi Yojana, PM MUDRA Yojana, PM SVANidhi, Rythu Bharosa, PMAY, IGNOAPS).
- **Provenance**: Verified against official government portals (`pmkisan.gov.in`, `nha.gov.in`, `mudra.org.in`, `pmsvanidhi.mohua.gov.in`).

### `backend/app/data/legal_resources.json`
- **Content**: 6 statutory rights and administrative procedures backed by India Code (RTI Act 2005, Consumer Protection Act 2019, Filing an FIR under BNSS, RTE Act 2009, Senior Citizens Maintenance Act 2007, Public Service Delivery Guarantees).
- **Provenance**: Sourced from India Code legislative repository (`indiacode.nic.in`).

---

## 4. Local Retrieval Engine (RAG)

### `backend/app/services/retrieval/ranking.py`
- **Responsibility**: Text normalization, Unicode-aware tokenization for English and Telugu (`\u0C00-\u0C7F`), bilingual synonym expansion, and Okapi BM25 scoring.
- **Why it exists**: Enables cross-lingual lexical matching without downloading gigabytes of embedding models.
- **Formula**:
  $$\text{BM25}(D, Q) = \sum_{t \in Q} \text{IDF}(t) \cdot \frac{\text{TF}(t, D) \cdot (k_1 + 1)}{\text{TF}(t, D) + k_1 \cdot (1 - b + b \cdot \frac{|D|}{\text{avgdl}})}$$
  with $k_1 = 1.5$ and $b = 0.75$.
- **Title Boost**: Terms matching document titles receive a 1.8x multiplier.

### `backend/app/services/retrieval/index.py`
- **Responsibility**: Inverted index data structure mapping tokens to document frequencies and lengths.

### `backend/app/services/retrieval/search.py`
- **Responsibility**: Executes BM25 search over the indexed knowledge documents, filters against `RELEVANCE_THRESHOLD = 0.15`, extracts contextual snippets, and returns `RetrievalResult` objects.

---

## 5. LLM Provider and Circuit Breaker

### `backend/app/services/llm/base.py`
- **Responsibility**: Abstract base class `BaseLLMProvider` defining `generate_text()` and `is_configured()`.

### `backend/app/services/llm/google_provider.py`
- **Responsibility**: Wrapper around the official Google Gen AI SDK (`from google import genai`).
- **Model**: `gemini-3.8-flash`.
- **Fault Tolerance**: Translates Google errors into `LLMAuthenticationError`, `LLMQuotaExhaustedError`, `LLMTimeoutError`. Applies bounded exponential backoff (2 attempts) for transient errors, but never retries invalid credentials.

### `backend/app/services/llm/provider_health.py`
- **Responsibility**: Circuit breaker and cooldown manager.
- **Rules**:
  - Trips **OPEN** after 3 consecutive failures.
  - Enforces a 60-second cooldown period.
  - Allows a trial probe after cooldown expires (half-open state).

### `backend/app/services/llm/orchestrator.py`
- **Responsibility**: The brain of the RAG pipeline.
- **Logic**:
  1. Searches local knowledge base for relevant passages.
  2. If Gemini is available and circuit is closed, constructs a grounded bilingual prompt and calls Gemini.
  3. If Gemini is unavailable, rate-limited, timed out, or unconfigured, falls back to local knowledge synthesis.
  4. Returns `ChatResponse` transparently labeled with `gemini` or `local_retrieval`.

---

## 6. Domain Services

### `backend/app/services/scheme_service.py`
- **Responsibility**: Evaluates citizen inputs (age, gender, state, income, occupation) against scheme eligibility metadata.
- **Outputs**: Calculates `match_score`, `matched_criteria`, `unverified_criteria`, and `rejection_reasons`.
- **Rule**: Never guarantees eligibility; labels top matches as `PROVISIONALLY_ELIGIBLE` or `POTENTIALLY_RELEVANT`.

### `backend/app/services/document_service.py`
- **Responsibility**: Extracts plain text from `.pdf` using `pypdf` and `.docx` using `python-docx`.
- **Safety**: Validates file size (<= 10MB) and checks for empty extractable text (scanned image documents fail with `DocumentEmptyError`).
- **Summarization**: Generates structured summaries (Executive Summary, Key Points, Action Items, Deadlines/Fees) using Gemini or a deterministic local fallback.

### `backend/app/services/translation_service.py`
- **Responsibility**: Bidirectional translation between English and Telugu (`en` <-> `te`).
- **Engines**: Uses Gemini 3.8 Flash when online; falls back to domain dictionary when offline.

---

## 7. Frontend Application (React + TypeScript)

### `frontend/src/App.tsx`
- **Responsibility**: Root component managing active navigation tab (`home`, `chat`, `schemes`, `legal`, `documents`, `translate`), language state (`en` vs `te`), and periodic health polling.

### `frontend/src/lib/api.ts`
- **Responsibility**: Central typed API client. All network communication with FastAPI happens here.

### `frontend/src/index.css`
- **Responsibility**: Complete Apple-inspired design system tokens: canvas colors, typography, system-blue accents, card geometry, elevation shadows, and status badges.

### `frontend/src/pages/HomePage.tsx`
- **Responsibility**: Hero view with value proposition, immediate question search box, popular query chips, feature entry cards, and architectural transparency notice.

### `frontend/src/pages/ChatPage.tsx`
- **Responsibility**: Interactive citizen chat interface.
- **Features**: Bubble stream, model badge (`Gemini 3.8 Flash` vs `Verified Local Fallback`), source citations, proactive follow-up suggestion chips, copy button, conversation reset modal.

### `frontend/src/pages/SchemesPage.tsx`
- **Responsibility**: Interactive filter drawer and explainable scheme recommendations with match scores and criteria breakdowns.

### `frontend/src/pages/LegalGuidePage.tsx`
- **Responsibility**: Statutory citizen rights directory with category filters, keyword search, entitlements, procedure steps, and official helplines.

### `frontend/src/pages/DocumentsPage.tsx`
- **Responsibility**: Drag-and-drop PDF/DOCX upload zone, client-side size verification, and structured executive summary viewer.

### `frontend/src/pages/TranslationPage.tsx`
- **Responsibility**: Dual-column English <-> Telugu translator with quick-load sample citizen queries and copy button.

### `frontend/src/components/shared/StatusModal.tsx`
- **Responsibility**: Diagnostic modal displaying real-time AI provider connectivity, circuit breaker status, and local knowledge base counts.
