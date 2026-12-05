# PublicGuide Next — Final Viva & Review Preparation Master Guide

This document prepares you for your final-year project viva and technical review. It contains the complete project narrative, architectural justifications, and **32 realistic faculty questions with student-friendly, precise answers** referencing the exact files and functions in the codebase.

---

## 1. Project Introduction Script (1 Minute Pitch)

> *"Good morning, esteemed faculty members. My final-year project is **PublicGuide Next** (Tagline: 'Know Your Rights. Discover Your Benefits.').*
> 
> *In India, millions of citizens—particularly those in rural areas or non-English speaking households—struggle to understand what government welfare schemes they are eligible for, how to file an RTI or FIR, and how to read complex official gazettes. Most government portals are fragmented, difficult to navigate, and full of bureaucratic jargon.*
> 
> *PublicGuide Next is a bilingual citizen-services intelligence platform built in English and Telugu. It provides context-grounded AI question answering, structured welfare scheme discovery, an India Code legal guide, document summarization for PDF/DOCX circulars, and bilingual translation.*
> 
> *The most critical engineering achievement of this project is its **resilient fallback architecture**: rather than being a brittle wrapper around an external API, PublicGuide Next integrates Google Gemini 3.8 Flash as its primary model with an in-memory Okapi BM25 lexical retrieval engine. If the external LLM is offline, quota-exhausted, or unconfigured, the application seamlessly answers using verified local knowledge without crashing."*

---

## 2. 32 Realistic Faculty Viva Questions & Answers

### Architecture & Technology Stack

#### Q1: Why did you choose FastAPI over Flask or Django?
**Answer**: 
*"FastAPI provides three major advantages for this application:*
1. *Native asynchronous I/O (`async/await`), which prevents thread blocking when calling external LLMs or processing files.*
2. *Automatic data validation and serialization through Pydantic v2 schemas, which guarantees typed contracts and rejects malformed inputs automatically.*
3. *Automated interactive documentation generation (OpenAPI/Swagger UI at `/docs`), which makes testing and review straightforward without third-party plugins."*
- *File Reference: `backend/app/main.py`*

#### Q2: Why is the frontend separate from the backend instead of using server-rendered templates (like Jinja2)?
**Answer**: 
*"Separating the React frontend from the FastAPI backend enforces a clean client-server boundary. The backend acts strictly as an API service returning structured JSON data. This means the backend can independently serve a web app, a future mobile app (React Native or Flutter), or a public service kiosk without rewriting business logic. Furthermore, it completely protects our API keys because the browser never executes Python backend code."*
- *File Reference: `frontend/src/lib/api.ts`*

#### Q3: What is the architectural design pattern of this application?
**Answer**: 
*"It is a **Modular Monolith** with a Layered Clean Architecture:*
1. *Presentation Layer: React TypeScript with Apple-inspired design tokens.*
2. *API Transport Layer: FastAPI endpoints with Pydantic schemas.*
3. *Application Service Layer: Domain services (`ChatService`, `SchemeService`, `DocumentService`).*
4. *Orchestration & Retrieval Layer: `LLMOrchestrator`, `ProviderHealthManager`, and Okapi BM25 engine.*
5. *Repository Layer: In-memory `KnowledgeRepository` backed by validated JSON.*
*Data flows strictly downwards; higher layers never depend on low-level implementation details."*

#### Q4: Why did you choose React with TypeScript and Vite instead of plain JavaScript?
**Answer**: 
*"TypeScript gives us compile-time type safety that mirrors our backend Pydantic models (located in `frontend/src/types/index.ts`). If an API contract field changes, the TypeScript compiler catches it during `npm run build` before deployment. Vite provides near-instant Hot Module Replacement (HMR) and optimized rollup production bundles (our total bundle is only 308 kB)."*

---

### AI & Retrieval-Augmented Generation (RAG)

#### Q5: What exactly happens when I type a question and click Send?
**Answer**: 
*"The complete lifecycle is:*
1. *The React client calls `api.askQuestion()` in `lib/api.ts` via HTTP POST to `/api/v1/chat`.*
2. *FastAPI validates the payload using `ChatRequest` schema in `app/schemas/chat.py`.*
3. *`ChatService` invokes `LLMOrchestrator.answer_citizen_query()`.*
4. *The BM25 retrieval service tokenizes the query, expands it with bilingual synonyms, searches the local inverted index, and extracts the top verified passages above a 0.15 relevance threshold.*
5. *The orchestrator checks `ProviderHealthManager.is_call_permitted()`.*
6. *If permitted and Gemini is configured, it sends a strictly grounded prompt to Gemini 3.8 Flash via the `google-genai` SDK.*
7. *If Gemini fails or is offline, the orchestrator immediately invokes the local fallback synthesis method, generating an answer from the retrieved passages.*
8. *A validated `ChatResponse` with source citations and follow-up suggestions is returned to the browser."*
- *File Reference: `backend/app/services/llm/orchestrator.py`*

#### Q6: What is RAG and why did you use it instead of just asking Gemini directly?
**Answer**: 
*"RAG stands for Retrieval-Augmented Generation. Directly asking a general LLM carries high risk of hallucination—an LLM might invent non-existent scheme deadlines or inaccurate financial numbers. In RAG, we first retrieve verified, official passages from our local database (like India Code or PM-KISAN portal data) and inject them into the LLM's prompt. We instruct the model to answer strictly using that evidence. This grounds the answer in truth and allows us to provide verified source citations."*
- *File Reference: `docs/AI_AND_RAG_EXPLAINED.md`*

#### Q7: Why did you choose BM25 lexical retrieval instead of dense vector embeddings (like FAISS or ChromaDB)?
**Answer**: 
*"We evaluated both and deliberately chose Okapi BM25 with bilingual synonym expansion for three concrete engineering reasons:*
1. *Exact Legal Terminology: Legal acronyms (like 'RTI', 'BNSS', 'FIR', 'PM-KISAN') require exact keyword precision. Dense embeddings can blur these specific legal identifiers.*
2. *Zero Heavy Downloads: Vector models require downloading 400MB+ models and require heavy GPU compute. BM25 runs in-memory with sub-millisecond execution.*
3. *Explainability: In a viva, I can explain the exact BM25 mathematical formula (TF-IDF with document length normalization). An embedding model is a black box."*
- *File Reference: `backend/app/services/retrieval/ranking.py`*

#### Q8: What is the mathematical formula behind Okapi BM25?
**Answer**: 
*"BM25 scores a document $D$ for query terms $Q$ by calculating:*
$$\text{BM25}(D, Q) = \sum_{t \in Q} \text{IDF}(t) \cdot \frac{\text{TF}(t, D) \cdot (k_1 + 1)}{\text{TF}(t, D) + k_1 \cdot \left(1 - b + b \cdot \frac{|D|}{\text{avgdl}}\right)}$$
*Where $k_1 = 1.5$ controls term frequency saturation, $b = 0.75$ controls document length normalization, and $\text{IDF}$ scales inverse document rarity. In addition, our implementation applies a 1.8x boost if the term matches the document title."*
- *File Reference: `backend/app/services/retrieval/ranking.py` (lines 80-95)*

---

### Fault Tolerance & Fallback

#### Q9: How does the application work if the internet is disconnected or Gemini is down?
**Answer**: 
*"We implemented a resilient **3-Tier Cascade Fallback Architecture**:
1. **Tier 1 (Primary LLM)**: Google Gemini (`gemini-3.8-flash` with auto-fallback to `gemini-2.5-flash` or `gemini-1.5-flash`).
2. **Tier 2 (Secondary Backup LLM)**: If Gemini experiences an authentication failure, quota exhaustion, or timeout, the orchestrator immediately catches the error and queries our secondary backup LLM (Groq running `llama-3.3-70b-versatile` or any OpenAI-compatible provider).
3. **Tier 3 (Local Deterministic Fallback)**: If both external LLMs are down, unconfigured, or the user is offline, the system invokes `_synthesize_local_fallback()`. It formats the top retrieved local BM25 passages into a clean markdown answer with source citations and marks `source_type: 'local_retrieval'`.
The user always gets an accurate, source-backed answer in under 50 milliseconds without an application crash."*
- *File Reference: `backend/app/services/llm/orchestrator.py` (lines 50-135)*

#### Q10: How does your Circuit Breaker work?
**Answer**: 
*"Our circuit breaker in `provider_health.py` tracks consecutive failures. If 3 consecutive failures occur (such as 3 consecutive timeouts), the circuit trips **OPEN**. When OPEN, subsequent citizen queries do not waste time attempting external network calls; they immediately take the local fallback. After a 60-second cooldown period, the circuit enters a half-open state and permits a single trial probe to check if Gemini has recovered."*
- *File Reference: `backend/app/services/llm/provider_health.py`*

#### Q11: How did you test the fallback mechanism?
**Answer**: 
*"In `backend/tests/test_llm_fallback.py`, we use Python's `unittest.mock.patch` to simulate Gemini authentication errors (`LLMAuthenticationError`) and timeouts (`LLMTimeoutError`). We assert that the endpoint returns HTTP 200 OK with `source_type == 'local_retrieval'` and contains verified source citations."*
- *File Reference: `backend/tests/test_llm_fallback.py`*

---

### Language & Bilingual Support

#### Q12: How are English and Telugu handled without mixing them up?
**Answer**: 
*"Language handling is centralized:*
1. *The frontend maintains an active language state (`en` or `te`) that toggles interface labels and is sent with every API request.*
2. *The backend Unicode tokenizer preserves Telugu Unicode range `\u0C00-\u0C7F`.*
3. *Our bilingual synonym dictionary maps Telugu query terms (like 'రైతు') to English statutory terms (like 'farmer', 'kisan').*
4. *Both the LLM prompt and the local fallback synthesize responses in the requested language."*
- *File Reference: `backend/app/services/retrieval/ranking.py`*

#### Q13: Why did you not include Hindi?
**Answer**: 
*"Per our architectural project specifications, English and Telugu are the dedicated target languages. Rather than claiming shallow multilingual coverage across 20 languages, we focused on building deep, high-fidelity support for Telugu with dedicated Unicode tokenization, Telugu statutory labels, and Andhra Pradesh / Telangana welfare schemes."*

---

### Government Schemes & Eligibility Matching

#### Q14: How does the Scheme Recommendation Engine work? Is it an LLM prompt?
**Answer**: 
*"No, it is **not** an LLM prompt. Relying on an LLM to evaluate numerical eligibility is prone to hallucination. Instead, our `SchemeService` implements an explicit deterministic evaluation algorithm in Python:*
- *It compares user inputs (age, gender, state, income, occupation) against explicit metadata fields in `schemes.json`.*
- *It categorizes each rule into: `matched_criteria`, `unverified_criteria`, and `rejection_reasons`.*
- *It computes a mathematical match score between 0.0 and 1.0.*
- *It marks the scheme as `PROVISIONALLY_ELIGIBLE`, `POTENTIALLY_RELEVANT`, or `NEEDS_VERIFICATION`."*
- *File Reference: `backend/app/services/scheme_service.py`*

#### Q15: Why does the system say 'Provisionally Eligible' instead of 'You are Eligible'?
**Answer**: 
*"Because of statutory responsibility. Public criteria can indicate that an applicant matches public qualifications, but official sanction requires physical verification of original certificates, land passbooks, or biometrics by government officers. Claiming guaranteed eligibility would mislead citizens."*

---

### Legal Guide & Document Summarization

#### Q16: What legal acts are covered and where did the data come from?
**Answer**: 
*"We included genuine Indian legislation sourced directly from India Code (`indiacode.nic.in`):*
1. *Right to Information (RTI) Act, 2005 (Act No. 22 of 2005).*
2. *Consumer Protection Act, 2019 (Act No. 35 of 2019).*
3. *FIR & Citizen Police Rights under Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023.*
4. *Right of Children to Free and Compulsory Education (RTE) Act, 2009.*
5. *Maintenance and Welfare of Parents and Senior Citizens Act, 2007.*
6. *Public Services Delivery Guarantee Acts.*
*All records link back to official gazettes or statutory URLs."*
- *File Reference: `backend/app/data/legal_resources.json`*

#### Q17: How does Document Summarization work?
**Answer**: 
*"The citizen uploads a `.pdf` or `.docx` file. `DocumentService`:*
1. *Validates that the file size is <= 10 MB and extension is allowed.*
2. *Extracts raw text using `pypdf` for PDFs or `python-docx` for Word documents.*
3. *If the document contains no digital text (e.g. scanned photocopy), it immediately raises `DocumentEmptyError` (HTTP 422).*
4. *It generates a structured 4-part summary: Executive Overview, Key Points, Action Items for the citizen, and Deadlines/Fees."*
- *File Reference: `backend/app/services/document_service.py`*

#### Q18: Does your document summarizer support scanned images (OCR)?
**Answer**: 
*"No, and we explicitly disclose this. Real OCR (like Tesseract or Google Cloud Vision) adds significant latency and external dependencies. Our system processes digital text PDF and DOCX documents and honestly discloses that scanned image documents require external OCR."*

---

### Security, Logging, and Data

#### Q19: Where is the Gemini API key stored? Could a user inspect the React bundle and steal it?
**Answer**: 
*"No. The API key is stored exclusively on the backend in the server environment or `.env` file. It is never included in the Vite build bundle, never sent in HTTP headers to the browser, and never logged in server traces. The frontend only communicates with our backend endpoints."*
- *File Reference: `backend/app/core/config.py`*

#### Q20: How do you prevent sensitive credentials from leaking into log files?
**Answer**: 
*"In `app/core/logging.py`, we created a custom `SanitizingFormatter`. Before any log line is emitted to stdout or file, regular expressions scan for patterns like `AIzaSy...` or `api_key: ...` and replace them with `[REDACTED]`."*
- *File Reference: `backend/app/core/logging.py`*

#### Q21: Why did you not use a relational database like PostgreSQL?
**Answer**: 
*"Because our knowledge base consists of verified reference documents (schemes and statutes) that do not require transactional user writes. Loading validated JSON into memory at startup provides deterministic provenance, zero deployment overhead for examiners, and sub-millisecond retrieval latency."*
- *File Reference: `docs/DATABASE_AND_DATA.md`*

---

### Testing & Quality Assurance

#### Q22: How many automated tests do you have and did you run them?
**Answer**: 
*"We have **23 automated tests** written in pytest, located in `backend/tests/`. All 23 tests pass with 100% pass rate. We test health endpoints, chat in English and Telugu, mocked Gemini success, authentication failure fallback, circuit breaker tripping, scheme recommendation criteria, legal filtering, document extraction, and translation."*
- *File Reference: `docs/TESTING.md`*

#### Q23: How do you know the frontend has no syntax or type errors?
**Answer**: 
*"We executed `npm run build` using the TypeScript compiler (`tsc -b`). It strictly validated all components, interfaces, and JSX against TypeScript 6 with zero errors, producing an optimized production bundle in `frontend/dist`."*

---

### Project Limitations & Future Scope

#### Q24: What are the current limitations of the project?
**Answer**: 
*"Three honest limitations:*
1. *Knowledge Breadth: We seeded 8 major schemes and 6 legal acts to verify quality over quantity; expanding to all 14,000 national services requires a continuous web scraper pipeline.*
2. *Document OCR: Scanned handwritten image documents require an OCR pipeline.*
3. *Hybrid Search: While lexical BM25 is excellent for statutory terms, combining it with dense semantic vectors (Hybrid RAG) would handle more colloquial phrasing."*

#### Q25: What future enhancements would you propose?
**Answer**: 
*"In the future, we could add:*
1. *Voice I/O in Telugu for illiterate citizens using Whisper and Indic TTS.*
2. *Direct integration with DigiLocker API to automatically pull Aadhaar and caste certificates for instant eligibility verification.*
3. *WhatsApp chatbot gateway so citizens can interact without installing a browser."*

---

### Practical Code Questions (Point-and-Explain)

#### Q26: Show me where Pydantic validates the chat request.
**Answer**: 
*"In `backend/app/schemas/chat.py`, the `ChatRequest` class defines `question: str = Field(..., min_length=2, max_length=1500)`. If a user sends a 1-character string, FastAPI automatically rejects it with HTTP 422 before the service is even called."*

#### Q27: Show me where the circuit breaker decides whether to call Gemini.
**Answer**: 
*"In `backend/app/services/llm/orchestrator.py`, line 62: `can_invoke_gemini = self._provider.is_configured() and self._health_manager.is_call_permitted()`. If false, execution skips directly to `_synthesize_local_fallback()`."*

#### Q28: Show me where Telugu Unicode characters are tokenized.
**Answer**: 
*"In `backend/app/services/retrieval/ranking.py`, the regex `re.findall(r"[\u0C00-\u0C7F\w]+", text.lower())` matches Latin letters and Telugu Unicode codepoints between `\u0C00` and `\u0C7F`."*

#### Q29: Show me where official source citations are attached.
**Answer**: 
*"In `backend/app/services/retrieval/search.py`, `to_source_reference()` creates a `SourceReference` model including `source_name`, `source_url`, and confidence score."*

#### Q30: How does the UI distinguish whether an answer came from Gemini or Local Fallback?
**Answer**: 
*"Every response contains `source_type: 'gemini' | 'local_retrieval' | 'none'`. In `frontend/src/pages/ChatPage.tsx`, we render a blue badge `<Cpu /> Gemini 3.8 Flash` or an amber badge `<Database /> Verified Local Fallback`."*

#### Q31: How do you prevent endless retries on invalid API keys?
**Answer**: 
*"In `backend/app/services/llm/google_provider.py`, we explicitly catch `LLMAuthenticationError` and `LLMQuotaExhaustedError` and re-raise them immediately without entering the retry loop."*

#### Q32: What makes PublicGuide Next different from your previous repository?
**Answer**: 
*"The original project was an exploratory prototype. PublicGuide Next is a ground-up re-architecture with: (1) strict separation of endpoints, domain services, and repositories; (2) Google's official `google-genai` SDK with model `gemini-3.8-flash`; (3) an independent in-memory BM25 retrieval engine; (4) an active circuit breaker with cooldown; (5) a custom Apple-inspired design system; and (6) a 23-test automated test suite."*
