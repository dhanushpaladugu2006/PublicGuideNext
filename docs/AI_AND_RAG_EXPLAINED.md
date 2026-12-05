# PublicGuide Next — AI and RAG Pipeline Explained

This guide explains how **Retrieval-Augmented Generation (RAG)** is actually implemented in PublicGuide Next, tracing an inquiry from raw user input to context-grounded response.

---

## 1. Why RAG for Citizen Services?

General-purpose Large Language Models (LLMs) suffer from two critical flaws when answering questions about Indian citizen services:
1. **Hallucination**: LLMs can invent plausible-sounding scheme amounts, non-existent deadlines, or incorrect statutory sections.
2. **Knowledge Staleness**: Statutory updates and government thresholds change over time.

**Retrieval-Augmented Generation (RAG)** solves this by separating **knowledge storage** from **language generation**:
- Verified facts are retrieved from the local, curated knowledge repository.
- The LLM is provided with this verified context and instructed to answer *strictly* using the provided evidence.

```mermaid
flowchart LR
    subgraph Ingestion ["1. Verified Corpus Ingestion"]
        A1[schemes.json] --> Ingest[KnowledgeRepository]
        A2[legal_resources.json] --> Ingest
        Ingest --> Docs[SearchableDocument Objects]
    end

    subgraph Indexing ["2. Tokenization & Indexing"]
        Docs --> Tok[Unicode Tokenizer<br/>English + Telugu \u0C00-\u0C7F]
        Tok --> Stop[Stop-word Filtering]
        Stop --> InvIdx[Inverted Index<br/>Term Frequencies & IDF]
    end

    subgraph Retrieval ["3. Query & BM25 Ranking"]
        Query([User Query]) --> QTok[Normalize & Tokenize]
        QTok --> SynExp[Bilingual Synonym Expansion<br/>e.g. రైతు ↔ farmer ↔ kisan]
        SynExp --> Score[Okapi BM25 Scoring<br/>+ Title Term Boost 1.8x]
        InvIdx --> Score
        Score --> Filter[Relevance Threshold >= 0.15<br/>Rank Top 4 Passages]
    end

    subgraph Generation ["4. Grounded Synthesis"]
        Filter --> Context[Construct Prompt with Official Passages]
        Context --> Decision{Gemini Available?}
        Decision -- Yes --> LLM[Gemini 3.8 Flash Generation]
        Decision -- No --> LocalSynth[Deterministic Knowledge Synthesis]
        LLM --> Out([Validated Answer with Official Sources])
        LocalSynth --> Out
    end
```

---

## 2. Why Lexical BM25 was Selected Over Vector Embeddings

In many student projects, developers claim to use FAISS or massive vector databases without understanding why. In PublicGuide Next, we intentionally implemented an **Okapi BM25 lexical retrieval engine** with bilingual synonyms for these concrete engineering reasons:

1. **Exact Statutory Terminology**: In Indian law, exact statutory terms matter (e.g., "RTI Act", "Section 12(1)(c)", "Zero FIR", "PM-KISAN", "MUDRA"). Vector embeddings often dilute exact legislative acronyms into blurry semantic neighborhoods. Lexical search preserves exact match precision.
2. **Zero Model Download Overhead**: A vector embedding model requires downloading hundreds of megabytes on startup and requires GPU or heavy CPU compute. BM25 runs entirely in-memory with sub-millisecond execution.
3. **Complete Explainability**: In an academic viva, you can write the BM25 formula on a whiteboard and explain every variable. A black-box embedding model cannot be explained in this way.

---

## 3. Okapi BM25 Formula and Ranking

The ranking engine in [ranking.py](file:///f:/PG2/PublicGuideNext/backend/app/services/retrieval/ranking.py) implements the standard Okapi BM25 algorithm:

$$\text{BM25}(D, Q) = \sum_{t \in Q} \text{IDF}(t) \cdot \frac{\text{TF}(t, D) \cdot (k_1 + 1)}{\text{TF}(t, D) + k_1 \cdot \left(1 - b + b \cdot \frac{|D|}{\text{avgdl}}\right)}$$

Where:
- $\text{TF}(t, D)$: Term frequency of query word $t$ in document $D$.
- $|D|$: Length of document $D$ in tokens.
- $\text{avgdl}$: Average document length across the repository.
- $k_1 = 1.5$: Calibrates term frequency saturation.
- $b = 0.75$: Penalizes excessively long documents.
- $\text{IDF}(t)$: Inverse Document Frequency calculated as:
  $$\text{IDF}(t) = \ln\left(\frac{N - \text{DF}(t) + 0.5}{\text{DF}(t) + 0.5} + 1\right)$$

### Title Boost Multiplier
If an expanded query term appears in the official title of the scheme or legal act, its BM25 score receives an extra **1.8x multiplier**, ensuring authoritative headline matches rank at the top.

---

## 4. Bilingual English-Telugu Query Expansion

Because citizens in Andhra Pradesh and Telangana often query in Telugu while official Acts are codified in English, the retrieval engine features a **domain synonym expansion matrix** in [ranking.py](file:///f:/PG2/PublicGuideNext/backend/app/services/retrieval/ranking.py):

| Telugu Query Term | Expanded Search Tokens |
|---|---|
| **రైతు (Rythu)** | `farmer`, `kisan`, `pm-kisan`, `agriculture`, `land` |
| **ఆరోగ్యం (Arogyam)** | `health`, `hospital`, `ayushman`, `pmjay`, `medical` |
| **పింఛను (Pension)** | `pension`, `ignoaps`, `nsap`, `senior`, `elderly` |
| **రుణం (Runam)** | `loan`, `mudra`, `svanidhi`, `credit`, `business` |
| **పోలీస్ (Police)** | `police`, `fir`, `complaint`, `bnss`, `crime` |
| **సమాచారం (Samacharam)** | `rti`, `information`, `transparency`, `cic`, `pio` |
| **వినియోగదారు (Consumer)** | `consumer`, `edaakhil`, `complaint`, `fraud` |

---

## 5. End-to-End Walkthrough of an Example Query

### Citizen Input:
```
"How much financial support do farmers receive under PM-KISAN?"
```

### Stage 1: Query Normalization & Tokenization
- Input text is cleaned and converted to lowercase.
- Stop words (`"how"`, `"much"`, `"do"`, `"under"`) are filtered.
- Extracted tokens: `["financial", "support", "farmers", "receive", "pm-kisan"]`.
- Synonym expansion adds: `["farmer", "రైతు", "kisan", "agriculture"]`.

### Stage 2: Inverted Index Lookup & BM25 Scoring
- Token `pm-kisan` hits Document ID `pm-kisan` with high IDF and title boost.
- Token `farmer` reinforces the match score.
- Normalized score: `0.98` (well above the `RELEVANCE_THRESHOLD = 0.15`).
- The passage containing `₹6,000 per year in three equal installments` is selected.

### Stage 3: Prompt Construction
The orchestrator combines the retrieved official passage into a grounded prompt:
```text
VERIFIED OFFICIAL CONTEXT:
[Source 1] Title: Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)
Official Portal: https://pmkisan.gov.in/
Details: Direct income support of ₹6,000 per year in three equal installments...

CITIZEN QUESTION:
How much financial support do farmers receive under PM-KISAN?

INSTRUCTION:
Answer in English. Strictly base your response on verified context. Never invent facts.
```

### Stage 4: Generation or Fallback
- If Gemini is active: Gemini 3.8 Flash synthesizes a polite, natural explanation.
- If Gemini is unavailable or rate-limited: The local fallback engine automatically formats the verified passage, attaches the official link, and marks `source_type: "local_retrieval"`.
- Response is delivered to the citizen in < 500ms with verified source links.
