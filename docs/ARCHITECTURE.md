# PublicGuide Next — System Architecture Documentation

## 1. Executive Architecture Overview

**PublicGuide Next** is an architectural evolution of civic technology for India, designed as a **clean, modular monolith**. It solves a fundamental problem in real-world public service applications: **external LLM providers can experience outages, exhausted quotas, or network degradation**. 

PublicGuide Next guarantees continuous citizen accessibility through a **dual-engine resilient architecture**:
- **Primary Intelligence Engine**: Google Gemini 3.8 Flash (`gemini-3.8-flash`) via the modern `google-genai` SDK.
- **Resilient Fallback Engine**: An explainable, in-memory Okapi BM25 lexical retrieval engine with bilingual English-Telugu tokenization and domain synonym expansion.

```mermaid
graph TB
    subgraph Client ["Frontend Client (React + TypeScript + Vite)"]
        UI["Apple-Inspired UI Shell"]
        APIClient["Typed API Client (lib/api.ts)"]
    end

    subgraph BackendGateway ["FastAPI Gateway (Port 8000)"]
        CORS["CORS & Security Middleware"]
        Router["API v1 Master Router"]
        Sanitizer["Credential Sanitizing Logger"]
        Handler["Global Domain Exception Handler"]
    end

    subgraph ServiceLayer ["Modular Domain Services"]
        ChatSvc["ChatService (chat_service.py)"]
        SchemeSvc["SchemeService (scheme_service.py)"]
        LegalSvc["LegalService (legal_service.py)"]
        DocSvc["DocumentService (document_service.py)"]
        TransSvc["TranslationService (translation_service.py)"]
    end

    subgraph OrchestrationLayer ["AI & Resilient Fallback Engine"]
        Orchestrator["LLM Orchestrator (orchestrator.py)"]
        CB["Circuit Breaker & Health Manager (provider_health.py)"]
        GeminiProvider["Google Gemini Provider (google_provider.py)"]
        SearchSvc["BM25 Retrieval Engine (retrieval/search.py)"]
    end

    subgraph DataLayer ["Verified Local Repository"]
        Repo["KnowledgeRepository (knowledge_repository.py)"]
        SchemesJSON[("schemes.json")]
        LegalJSON[("legal_resources.json")]
        SourceCatalog[("source_catalog.json")]
    end

    subgraph ExternalServices ["External Cloud AI"]
        GeminiCloud["Google Gen AI (gemini-3.8-flash)"]
    end

    UI --> APIClient
    APIClient -->|HTTP REST / JSON| CORS
    CORS --> Router
    Router --> ChatSvc
    Router --> SchemeSvc
    Router --> LegalSvc
    Router --> DocSvc
    Router --> TransSvc

    ChatSvc --> Orchestrator
    DocSvc --> Orchestrator
    TransSvc --> GeminiProvider

    Orchestrator --> CB
    CB -->|Permitted| GeminiProvider
    GeminiProvider -->|SDK API| GeminiCloud
    Orchestrator -->|Fallback / Grounding| SearchSvc

    SchemeSvc --> Repo
    LegalSvc --> Repo
    SearchSvc --> Repo
    Repo --> SchemesJSON
    Repo --> LegalJSON
    Repo --> SourceCatalog
```

---

## 2. Frontend-Backend Separation & Contract

1. **Frontend (`frontend/`)**:
   - Single Page Application built on **React 19 + TypeScript + Vite**.
   - Styled using an Apple-inspired minimalist design system (warm canvas `#FBFBFD`, dark readable text `#1D1D1F`, restrained system-blue accents `#0071E3`).
   - Uses **Lucide React** for crisp, lightweight iconography.
   - Communicates strictly via standard HTTP JSON requests through [api.ts](file:///f:/PG2/PublicGuideNext/frontend/src/lib/api.ts).
   - **Zero Secret Exposure**: The frontend bundle never receives or stores the Google Gemini API key.

2. **Backend (`backend/`)**:
   - High-performance asynchronous API built on **FastAPI (Python 3.14)**.
   - Strict request validation and serialization using **Pydantic v2**.
   - Modular service boundaries preventing monolithic code bloat.

---

## 3. Request Lifecycle

The lifecycle of every incoming citizen question follows a strict deterministic sequence:

```mermaid
sequenceDiagram
    autonumber
    actor Citizen as Citizen User (Browser)
    participant UI as React Frontend
    participant API as FastAPI Router (/api/v1/chat)
    participant ChatSvc as ChatService
    participant Orchestrator as LLMOrchestrator
    participant Retrieval as RetrievalSearchService
    participant CB as ProviderHealthManager
    participant Gemini as GoogleGenAI (Gemini 3.8 Flash)
    participant Repo as KnowledgeRepository

    Citizen->>UI: Types question & selects language (EN/TE)
    UI->>API: POST /api/v1/chat (JSON payload)
    API->>ChatSvc: process_chat(request)
    ChatSvc->>Orchestrator: answer_citizen_query(question, lang)

    rect rgb(240, 248, 255)
        note over Orchestrator,Retrieval: Step 1: Grounding Retrieval
        Orchestrator->>Retrieval: search(query, lang, top_k=4)
        Retrieval->>Repo: Query inverted index (BM25 + Synonyms)
        Repo-->>Retrieval: Ranked documents + metadata
        Retrieval-->>Orchestrator: Filtered passages & citations
    end

    rect rgb(255, 250, 240)
        note over Orchestrator,CB: Step 2: Health & Availability Gate
        Orchestrator->>CB: is_call_permitted()
        CB-->>Orchestrator: True (Closed / Probing)
    end

    alt Tier 1: Gemini Connected & Healthy
        Orchestrator->>Gemini: generate_text(grounded_prompt)
        Gemini-->>Orchestrator: Natural language answer
        Orchestrator->>CB: record_success()
        Orchestrator-->>ChatSvc: ChatResponse (source="gemini", model="gemini-3.8-flash")
    else Tier 1 Fails (Auth / Quota / Timeout)
        Orchestrator->>CB: record_failure(error)
        alt Tier 2: Backup LLM Configured & Healthy (Groq / OpenRouter)
            Orchestrator->>BackupLLM: generate_text(grounded_prompt)
            BackupLLM-->>Orchestrator: Natural language answer
            Orchestrator-->>ChatSvc: ChatResponse (source="backup_llm", model="llama-3.3-70b-versatile")
        else Tier 2 Fails or Unconfigured
            note over Orchestrator: Tier 3: Resilient Local Fallback
            Orchestrator->>Orchestrator: Synthesize response from local BM25 retrieved passages
            Orchestrator-->>ChatSvc: ChatResponse (source="local_retrieval", sources=[...])
        end
    end

    ChatSvc-->>API: Validated ChatResponse model
    API-->>UI: HTTP 200 OK (JSON)
    UI-->>Citizen: Renders grounded answer, badge, and source cards
```

---

## 4. Primary LLM Integration & Circuit Breaker

### A. Model Specification
- **Model ID**: `gemini-3.8-flash`
- **SDK**: `google-genai` (official Google Gen AI Python SDK).
- **Client**: `genai.Client(api_key=...)`

### B. Circuit Breaker Mechanism
Implemented in [provider_health.py](file:///f:/PG2/PublicGuideNext/backend/app/services/llm/provider_health.py):
1. **Failure Counting**: Tracks consecutive errors.
2. **Threshold**: After 3 consecutive failures (`CIRCUIT_BREAKER_FAILURE_THRESHOLD = 3`), the circuit breaker trips **OPEN**.
3. **Cooldown**: When open, external API calls are blocked for 60 seconds (`CIRCUIT_BREAKER_COOLDOWN_SECONDS = 60`), preventing slow hangs or rate-limit exhaustion.
4. **Half-Open Probe**: Once the cooldown expires, a single trial request is permitted. If successful, the circuit resets to **CLOSED**; if failed, the cooldown resets.

```mermaid
flowchart TD
    Start([Citizen Question Received]) --> CheckConfig{API Key Present & Valid?}
    CheckConfig -- No --> LocalFallback[Activate Local BM25 Knowledge Synthesis]
    CheckConfig -- Yes --> CheckCB{Circuit Breaker Open?}
    CheckCB -- Yes (Cooldown Active) --> LocalFallback
    CheckCB -- No (Closed or Trial Probe) --> InvokeGemini[Invoke Google Gen AI SDK<br/>model='gemini-3.8-flash']
    InvokeGemini --> Outcome{Result?}
    Outcome -- 200 Success --> RecordSuccess[HealthManager.record_success()<br/>Reset failure counter]
    RecordSuccess --> ReturnGemini[Return ChatResponse<br/>source_type = 'gemini']
    Outcome -- 401 / 403 Auth Error --> FastFail[Fast Fail: Do NOT retry credentials]
    Outcome -- 429 Rate Limit --> FastFail
    Outcome -- Timeout / 503 Unavailable --> BackoffRetry{Retry Count < 2?}
    BackoffRetry -- Yes --> WaitBackoff[Exponential backoff + jitter]
    WaitBackoff --> InvokeGemini
    BackoffRetry -- No --> TripCircuit[HealthManager.record_failure()<br/>Trip Circuit Breaker after 3 failures]
    FastFail --> TripCircuit
    TripCircuit --> LocalFallback
    LocalFallback --> CheckResults{Local Passages Found?}
    CheckResults -- Passages Exist --> ReturnLocal[Return ChatResponse<br/>source_type = 'local_retrieval'<br/>Include official citations]
    CheckResults -- No Match --> ReturnHonestNone[Return ChatResponse<br/>source_type = 'none'<br/>Disclose limitation honestly]
    ReturnGemini --> End([Display in UI])
    ReturnLocal --> End
    ReturnHonestNone --> End
```

---

## 5. Security & Privacy Guarantees

1. **Backend-Only Credentials**: The Gemini API key is loaded in [config.py](file:///f:/PG2/PublicGuideNext/backend/app/core/config.py) from the host environment or backend `.env`. It is never transmitted across the network to client browsers.
2. **Sanitized Logging**: All application logs pass through `SanitizingFormatter` in [logging.py](file:///f:/PG2/PublicGuideNext/backend/app/core/logging.py), which automatically masks Google AI Studio keys (`AIzaSy...`) and authorization tokens.
3. **Traceback Concealment**: Production errors are intercepted by global exception handlers in [main.py](file:///f:/PG2/PublicGuideNext/backend/app/main.py) and returned as structured JSON error codes (e.g., `RESOURCE_NOT_FOUND`, `FILE_TOO_LARGE`). Raw stack traces are never sent to the browser.
4. **File Size & Type Constraints**: Document upload is restricted to `.pdf` and `.docx` under 10 MB. Scanned image files without digital text fail gracefully with code `DOCUMENT_EMPTY`.
