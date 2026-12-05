# PublicGuide Next — Data Architecture and Provenance

## 1. Architectural Decision: Why File-Backed Repository?

During system design, we evaluated two architectural paths:
1. **Option A (Relational/Document DB)**: Running a local PostgreSQL, MySQL, or MongoDB container.
2. **Option B (Validated File-Backed Knowledge Repository)**: Using structured, validated JSON files loaded into an in-memory repository with Pydantic validation.

**We chose Option B for these critical engineering reasons:**
1. **Zero External Operational Burden**: Reviewers and evaluators do not need Docker, database services, or migration tools to test the project locally.
2. **Deterministic Provenance**: In citizen services and legal tech, knowledge documents (statutes, gazette notifications) are reference materials. Storing them in version-controlled JSON guarantees complete auditability.
3. **Sub-Millisecond Read Performance**: Data is indexed directly into memory at server startup, providing sub-millisecond retrieval speed without database connection pool overhead.
4. **Clean Abstraction**: The `KnowledgeRepository` interface encapsulates data access. If an enterprise deployment later requires PostgreSQL, only `KnowledgeRepository` needs to be updated without changing any domain service or API endpoint.

---

## 2. Knowledge Base Data Models

### A. Schemes (`backend/app/data/schemes.json`)
Each scheme record conforms to the `SchemeItem` Pydantic model:
```json
{
  "id": "pm-kisan",
  "title": "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
  "title_te": "ప్రధాన మంత్రి కిసాన్ సమ్మాన్ నిధి (PM-KISAN)",
  "ministry": "Ministry of Agriculture and Farmers Welfare",
  "category": "Agriculture & Rural Support",
  "short_description": "Direct income support of ₹6,000 per year...",
  "short_description_te": "భూమి ఉన్న రైతు కుటుంబాలందరికీ...",
  "eligibility": {
    "min_age": 18,
    "max_age": null,
    "gender": "all",
    "states": ["All India"],
    "occupations": ["Farmer", "Agricultural Landholder"],
    "max_annual_income": null,
    "categories": ["All"]
  },
  "benefits_summary": "₹6,000 annually credited directly into Aadhaar-seeded bank accounts in 3 installments.",
  "benefits_summary_te": "సంవత్సరానికి ₹6,000 మూడు విడతల్లో నేరుగా...",
  "documents_required": ["Aadhaar Card", "Land Ownership Documents (RoR/Patta Passbook)", "Bank Account"],
  "application_process": "Register online via PM-KISAN Portal (pmkisan.gov.in)...",
  "source_url": "https://pmkisan.gov.in/",
  "source_name": "PM-KISAN Official Portal, Government of India",
  "last_verified_at": "2026-01-15"
}
```

### B. Legal Resources (`backend/app/data/legal_resources.json`)
Each statutory guide conforms to `LegalResourceItem`:
```json
{
  "id": "rti-act-2005",
  "title": "Right to Information (RTI) Act, 2005",
  "title_te": "సమాచార హక్కు చట్టం (RTI చట్టం, 2005)",
  "category": "Citizen Rights & Transparency",
  "applicable_act": "Right to Information Act, 2005 (Act No. 22 of 2005)",
  "summary": "Empowers Indian citizens to secure access to information...",
  "citizen_rights": [
    "Right to inspect works, documents, and records of any public authority.",
    "Mandatory statutory response timeline: 30 days..."
  ],
  "step_by_step_procedure": [
    "Identify the relevant Public Authority...",
    "Submit online via rtionline.gov.in..."
  ],
  "helplines_and_remedies": [
    "Central RTI Portal: https://rtionline.gov.in",
    "Helpline: 011-26183053"
  ],
  "source_url": "https://www.indiacode.nic.in/handle/123456789/2065",
  "source_name": "India Code, Ministry of Law and Justice, Government of India",
  "last_verified_at": "2026-01-10"
}
```

---

## 3. Official Source Provenance Catalog

Tracked in `backend/app/data/source_catalog.json`:
- **India Code (`indiacode.nic.in`)**: Primary legislative source for Acts and Statutes.
- **National Portal of India (`india.gov.in`)**: Official government directory.
- **National Government Services Portal (`services.india.gov.in`)**: Official catalog of over 14,000 online services.
- **PM-KISAN (`pmkisan.gov.in`)**: Agriculture and farmer welfare gateway.
- **National Health Authority (`nha.gov.in/PM-JAY`)**: Ayushman Bharat health insurance directory.
- **RTI Online (`rtionline.gov.in`)**: Central RTI filing portal.
- **e-Daakhil (`edaakhil.nic.in`)**: Online Consumer Court filing system.
