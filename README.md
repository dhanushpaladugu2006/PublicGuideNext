# PublicGuide Next

> **Know Your Rights. Discover Your Benefits.**  
> A Bilingual AI-Assisted Citizen-Services Platform for India in English and Telugu.

[![Python](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x%2F6.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Gemini 3.8 Flash](https://img.shields.io/badge/AI_Model-Gemini_3.8_Flash-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)
[![Tests](https://img.shields.io/badge/Tests-23%20Passed%20(100%25)-34C759?logo=pytest&logoColor=white)](https://docs.pytest.org/)

---

## 1. Project Overview

**PublicGuide Next** is an independent, production-style, bilingual citizen-services intelligence platform designed to help people in India understand government welfare schemes, common statutory rights, administrative procedures, and official gazette notifications in **English** and **Telugu**.

### Key Highlights
- **Context-Grounded Citizen Chat**: Grounded Q&A backed by Google Gemini 3.8 Flash and verified government sources.
- **Resilient Fallback Engine**: If Gemini is offline, unconfigured, or rate-limited, an in-memory **Okapi BM25** lexical retrieval engine synthesizes responses directly from verified local records without crashing.
- **Scheme Discovery & Eligibility Evaluation**: Transparent profile matcher comparing citizen age, occupation, state, and income against genuine scheme criteria with explainable match scores.
- **India Code Statutory Rights Guide**: Plain-language guides for the RTI Act 2005, Consumer Protection Act 2019, Zero FIR procedures under BNSS 2023, RTE Act, and senior citizens protections.
- **Document Summarizer**: Text extraction from PDF and DOCX circulars with structured action items, deadlines, and fee alerts.
- **Bilingual Translation**: High-fidelity translation between English and Telugu tailored for legal and administrative notices.
- **Apple-Inspired Interface**: Clean, minimalist UI with warm canvas tones, system-blue accents, and zero visual clutter.
- **100% Student Explainability**: Modular architecture where every module, class, and function has a clear, documented purpose for review viva defense.

---

## 2. Architecture at a Glance

PublicGuide Next uses a **Modular Monolith** architecture:

```
PublicGuideNext/
├── backend/                  # FastAPI Application
│   ├── app/
│   │   ├── api/v1/           # Thin REST Endpoints (health, chat, schemes, legal, documents, translation)
│   │   ├── core/             # Central Config, Logging Sanitizer, Domain Exceptions
│   │   ├── domain/           # Business entities
│   │   ├── repositories/     # JSON-backed KnowledgeRepository
│   │   ├── schemas/          # Typed Pydantic request & response contracts
│   │   ├── services/         # Application Services
│   │   │   ├── llm/          # Gemini 3.8 Flash Provider, Circuit Breaker, Orchestrator
│   │   │   └── retrieval/    # Okapi BM25 Ranking, Inverted Index, Bilingual Synonyms
│   │   ├── data/             # Verified Schemes, Legal Resources, Source Catalog
│   │   └── main.py           # Application Entrypoint, CORS, Exception Handlers
│   └── tests/                # 23 Automated pytest Unit & Fallback Tests
│
├── frontend/                 # React 19 + TypeScript + Vite Application
│   ├── src/
│   │   ├── components/       # Header, Footer, StatusModal, SourceCard
│   │   ├── pages/            # HomePage, ChatPage, SchemesPage, LegalGuidePage, DocumentsPage, TranslationPage
│   │   ├── lib/api.ts        # Central Typed API Client
│   │   ├── types/            # TypeScript interfaces matching backend schemas
│   │   └── index.css         # Apple-inspired Design System CSS tokens
│   └── dist/                 # Production build bundle
│
├── docs/                     # Comprehensive Documentation Suite
│   ├── ARCHITECTURE.md       # Detailed Architecture & System Design
│   ├── CODEBASE_WALKTHROUGH.md # File-by-file Guide for Reviewers
│   ├── API_REFERENCE.md      # REST Endpoint Contracts & Examples
│   ├── DATABASE_AND_DATA.md  # Data Architecture & Provenance Tracking
│   ├── AI_AND_RAG_EXPLAINED.md # Okapi BM25 & Grounded AI Pipeline
│   ├── SETUP_AND_TROUBLESHOOTING.md # Windows & PowerShell Run Guide
│   ├── TESTING.md            # Automated Test Suite Verification
│   ├── VIVA_PREPARATION.md   # 32 Faculty Questions & Answers
│   ├── DEMO_SCRIPT.md        # 5-7 Minute Demonstration Script
│   └── diagrams/             # Mermaid Architecture Diagrams
│
└── scripts/                  # Automated PowerShell Helpers
    ├── start-dev.ps1         # Launches backend and frontend together
    ├── check-project.ps1     # Runs all tests and verifies production build
    └── smoke-test.ps1        # Live API smoke tests
```

---

## 3. Quick Start (Windows & PowerShell)

### Prerequisites
- Python 3.10+ (tested on Python 3.14)
- Node.js 18+ (tested on Node v20)
- PowerShell

### Launch in One Command
```powershell
cd F:\PG2\PublicGuideNext
powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1
```

- **Frontend Interface**: [http://localhost:5173](http://localhost:5173)
- **Backend API**: [http://localhost:8000](http://localhost:8000)
- **Interactive API Docs (Swagger UI)**: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## 4. Automated Testing & Quality Verification

Run the complete 23-test automated backend test suite:
```powershell
cd F:\PG2\PublicGuideNext\backend
.\.venv\Scripts\pytest.exe -v
```

Run pre-viva end-to-end verification (Pytest + TypeScript Build):
```powershell
cd F:\PG2\PublicGuideNext
powershell -ExecutionPolicy Bypass -File scripts\check-project.ps1
```

**Results:**
- **Backend Tests**: 23 Passed, 0 Failed (100% Pass Rate).
- **Frontend Build**: Zero TypeScript errors; production bundle built cleanly in 266ms.

---

## 5. Primary AI Model & Fallback

- **Configured Model**: Google Gemini 3.8 Flash (`gemini-3.8-flash`) via the modern `google-genai` Python SDK.
- **Circuit Breaker**: Automatically trips OPEN after 3 consecutive errors and enforces a 60-second cooldown period.
- **Local Fallback**: An in-memory **Okapi BM25** search engine with bilingual Telugu-English query expansion (`రైతు` ↔ `farmer` ↔ `kisan`) that operates independently of external API access.

---

## 6. Documentation Index

For in-depth explanations, consult the `docs/` folder:
- [Architecture Guide](file:///f:/PG2/PublicGuideNext/docs/ARCHITECTURE.md)
- [File-by-File Codebase Walkthrough](file:///f:/PG2/PublicGuideNext/docs/CODEBASE_WALKTHROUGH.md)
- [REST API Reference](file:///f:/PG2/PublicGuideNext/docs/API_REFERENCE.md)
- [AI & RAG Pipeline Explained](file:///f:/PG2/PublicGuideNext/docs/AI_AND_RAG_EXPLAINED.md)
- [32 Viva Questions & Answers](file:///f:/PG2/PublicGuideNext/docs/VIVA_PREPARATION.md)
- [5–7 Minute Demo Script](file:///f:/PG2/PublicGuideNext/docs/DEMO_SCRIPT.md)
- [Setup & Troubleshooting](file:///f:/PG2/PublicGuideNext/docs/SETUP_AND_TROUBLESHOOTING.md)

---

## 7. License & Provenance

PublicGuide Next uses open statutory data sourced from **India Code** (`indiacode.nic.in`), the **National Portal of India** (`india.gov.in`), and official ministry portals. Created for academic review defense and citizen empowerment.
