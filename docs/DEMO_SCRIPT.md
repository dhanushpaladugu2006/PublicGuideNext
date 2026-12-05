# PublicGuide Next — 5 to 7 Minute Final Review Demonstration Script

Follow this exact walkthrough during your viva or project review. It is structured so that you hit every major feature, demonstrate technical depth, and maintain complete confidence even if internet access is slow or disconnected.

---

## Pre-Demo Checklist (3 Minutes Before Review)

1. Open PowerShell and navigate to the project directory:
   ```powershell
   cd F:\PG2\PublicGuideNext
   powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1
   ```
2. Confirm the browser opens at `http://localhost:5173`.
3. Open a second browser tab at `http://localhost:8000/docs` (Interactive Swagger API documentation).
4. Have your IDE (VS Code / Antigravity) open showing the `PublicGuideNext` folder.

---

## Demonstration Timeline (5 to 7 Minutes)

### Minute 0:00 – 1:00: Introduction & System Status
- **What to say**: 
  > *"Good morning. This is **PublicGuide Next**, a bilingual citizen-services intelligence platform for India. Its purpose is to help citizens understand government welfare schemes, statutory citizen protections, and official administrative procedures in English and Telugu."*
- **What to click**:
  - Point to the **Status Pill** in the top right header (`Gemini 3.8 Active` or `Local Fallback Ready`).
  - Click on the Status Pill to open the **System Health & AI Diagnostics Modal**.
- **What to say**:
  > *"Notice this diagnostic status. We separate application health from external AI provider health. The backend monitors our primary model, Gemini 3.8 Flash, through an automated circuit breaker. If the external LLM is offline or unconfigured, the application runs uninterrupted via our local BM25 knowledge repository."*
- **What to click**: Close the modal.

---

### Minute 1:00 – 2:30: Citizen Chat & Grounded RAG
- **What to click**: Click **Citizen Chat** in the top navigation.
- **What to do**:
  - Type or click a popular prompt:
    `"What is PM-KISAN and how much financial assistance do farmers receive?"`
  - Press **Enter** to submit.
- **What to show the faculty**:
  - Point to the **Model Badge** above the answer (`Gemini 3.8 Flash` or `Verified Local Fallback`).
  - Point to the **Verified Official References** card below the answer (`PM-KISAN Official Portal, Government of India` with link `pmkisan.gov.in`).
  - Click the **Copy Response** button (shows green checkmark "Copied").
  - Click one of the proactive **Follow-up Chips** (e.g., *"What documents are required to apply?"*).
- **What to say**:
  > *"Notice how the answer is strictly grounded in verified criteria from the Ministry of Agriculture. The system cites the official portal, and offers contextual follow-up questions."*
- **What to do (Bilingual Demo)**:
  - Click the **Language Toggle** in the header (`తెలుగు`).
  - Type: `"రైతులకు పీఎం కిసాన్ పథకం కింద ఎంత ఆర్థిక సాయం అందుతుంది?"`
  - Show the response rendered fluently in Telugu with Telugu source cards.

---

### Minute 2:30 – 3:45: Government Scheme Eligibility Matcher
- **What to click**: Click **Schemes** in the top navigation.
- **What to do**:
  - In the filter drawer, select:
    - **Occupation**: `Farmer / Landholder`
    - **State**: `Andhra Pradesh`
    - **Age**: `35`
  - Click **Find Matching Schemes**.
- **What to show the faculty**:
  - The top recommendations: **PM-KISAN** and **Rythu Bharosa** (95% Match, `Provisionally Eligible`).
  - Point out the **Matched Criteria list** (green checkmarks for age, state, and occupation).
  - Point out the **Required Documents** tags (Aadhaar Card, RoR/Patta Passbook).
- **What to say**:
  > *"Unlike brittle LLM prompts, our scheme recommendation engine runs on an explicit, testable mathematical matching algorithm implemented in `scheme_service.py`. It compares citizen attributes against explicit scheme rules and explains why a citizen matches."*

---

### Minute 3:45 – 4:45: Legal Rights Explorer
- **What to click**: Click **Legal Rights** in the top navigation.
- **What to do**:
  - Click the **Consumer Rights** or **Citizen Rights** category filter.
  - Expand the **Right to Information (RTI) Act, 2005** card.
- **What to show the faculty**:
  - Governing Act citation: `Act No. 22 of 2005`.
  - The statutory timeline (30 days for general queries; 48 hours for life/liberty).
  - The **Step-by-Step Procedure** to submit an application.
  - Official helpline number: `011-26183053` and `rtionline.gov.in` link.
- **What to say**:
  > *"All 6 statutory guides are verified against the official India Code repository (`indiacode.nic.in`), covering consumer protection, Zero FIR filing, and public service guarantees."*

---

### Minute 4:45 – 5:45: Document Summarizer
- **What to click**: Click **Documents** in the top navigation.
- **What to do**:
  - Click or drag a sample file, or create a quick test document.
- **What to show the faculty**:
  - The dropzone enforces file extension (`.pdf` or `.docx`) and validates maximum size (10 MB).
  - Point out the structured output: **Executive Overview**, **Key Points**, **Required Action Items for Citizen**, and **Identified Deadlines & Fees**.
- **What to say**:
  > *"Official circulars are dense. `DocumentService` parses text directly using `pypdf` and `python-docx`, extracts actionable obligations for the citizen, and flags penalties or fee deadlines."*

---

### Minute 5:45 – 6:30: Bilingual Translation & Fallback Architecture
- **What to click**: Click **Translate** in the top navigation.
- **What to do**:
  - Click a sample text chip (e.g., *"Under PM-KISAN, eligible landholder farmer families receive ₹6,000 annually..."*).
  - Click **Translate**.
  - Show the clean translation into Telugu.
  - Click **Swap** to demonstrate Telugu-to-English translation.

---

### Minute 6:30 – 7:00: Code Architecture & Conclusion
- **What to show in the IDE**:
  - Open `backend/app/services/llm/orchestrator.py` and show lines 60–120 (where Gemini call is intercepted and routed to local fallback).
  - Open `backend/tests/` and show the 23 passing tests.
- **Concluding words**:
  > *"To summarize, PublicGuide Next is not a superficial demo. It is a full-stack, production-style, bilingual citizen services platform with 23 passing automated tests, a verified local BM25 fallback engine, an Apple-inspired design system, and full documentation. Thank you, and I look forward to your questions."*
