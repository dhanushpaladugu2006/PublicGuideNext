# PublicGuide Next — Testing Architecture & Verification

## 1. Testing Philosophy

In civic AI applications, reliability cannot be evaluated merely by "it works when the API key is valid." 
Our test suite rigorously validates:
1. **Normal Operational Flow**: Correct request validation, grounded responses, and source citation.
2. **Provider Failures**: How the application behaves when Gemini API credentials are bad, when the network times out, when quota is exhausted, or when the model is unreachable.
3. **Graceful Fallback**: Verifying that the local retrieval engine synthesizes valid answers from local JSON knowledge without crashing.
4. **Bilingual Integrity**: Verifying that Telugu Unicode characters and English queries process accurately.
5. **Zero External Dependence**: All unit tests run entirely offline with mocked external SDK calls.

---

## 2. Test Suite Inventory (23 Automated Tests)

All tests are located in `backend/tests/` and execute using `pytest`.

| Module | Test Name | Purpose | Result |
|---|---|---|---|
| `test_health.py` | `test_root_endpoint` | Verifies root `/` returns application metadata and links | **PASSED** |
| `test_health.py` | `test_health_endpoint` | Verifies `/api/v1/health` reports AI provider diagnostics and stats | **PASSED** |
| `test_chat.py` | `test_chat_english_query` | Tests citizen question in English about farmer assistance | **PASSED** |
| `test_chat.py` | `test_chat_telugu_query` | Tests question in Telugu (`రైతులకు పీఎం కిసాన్...`) | **PASSED** |
| `test_chat.py` | `test_chat_validation_error` | Tests that query < 2 chars returns 422 Unprocessable Entity | **PASSED** |
| `test_llm_fallback.py` | `test_mocked_gemini_success` | Verifies successful generation when Gemini returns valid answer | **PASSED** |
| `test_llm_fallback.py` | `test_fallback_on_auth_failure` | Tests that invalid API key triggers local BM25 fallback | **PASSED** |
| `test_llm_fallback.py` | `test_circuit_breaker_tripping` | Tests that 3 consecutive timeouts trip the circuit breaker OPEN | **PASSED** |
| `test_llm_fallback.py` | `test_unknown_query_handling` | Tests obscure query returns honest disclosure (`source_type: "none"`) | **PASSED** |
| `test_schemes.py` | `test_list_all_schemes` | Verifies retrieval of all 8 verified welfare schemes | **PASSED** |
| `test_schemes.py` | `test_get_single_scheme` | Verifies retrieval of PM-KISAN by ID | **PASSED** |
| `test_schemes.py` | `test_scheme_not_found` | Verifies 404 with structured error code `RESOURCE_NOT_FOUND` | **PASSED** |
| `test_schemes.py` | `test_scheme_recommendation_farmer` | Tests criteria matching for farmer profile (PM-KISAN match >= 0.75) | **PASSED** |
| `test_schemes.py` | `test_scheme_recommendation_girl_child` | Tests criteria matching for 6yo girl (Sukanya Samriddhi match) | **PASSED** |
| `test_legal.py` | `test_list_all_legal_resources` | Verifies listing of all 6 statutory guides under India Code | **PASSED** |
| `test_legal.py` | `test_get_single_legal_resource` | Verifies retrieval of RTI Act 2005 guide | **PASSED** |
| `test_legal.py` | `test_legal_search_filter` | Tests category and keyword search for police and FIR procedures | **PASSED** |
| `test_documents.py` | `test_summarize_docx_valid` | Tests extracting and summarizing an in-memory DOCX notice | **PASSED** |
| `test_documents.py` | `test_unsupported_file_type` | Tests that uploading `.exe` returns 415 `UNSUPPORTED_FILE_TYPE` | **PASSED** |
| `test_documents.py` | `test_empty_document_error` | Tests that blank PDF with no text returns 422 `DOCUMENT_EMPTY` | **PASSED** |
| `test_translation.py` | `test_translate_english_to_telugu` | Tests translating official term from English to Telugu | **PASSED** |
| `test_translation.py` | `test_translate_telugu_to_english` | Tests translating official term from Telugu to English | **PASSED** |
| `test_translation.py` | `test_same_language_passthrough` | Tests that identical source and target language passes through | **PASSED** |

**Total Results**: **23 Passed, 0 Failed (100% Pass Rate)**

---

## 3. Frontend Production Build Verification

Executed via `npm run build` in `frontend/`:
- **TypeScript Compiler (`tsc -b`)**: Validated type safety across all React components, interfaces, and API clients with zero type errors.
- **Vite Bundler**: Successfully bundled client assets:
  - `dist/index.html` (1.06 kB)
  - `dist/assets/index-bVsBvYVl.css` (6.39 kB)
  - `dist/assets/index--rQ7H8CD.js` (308.30 kB)
- **Zero Console Errors**: Verified error-free rendering and navigation.
