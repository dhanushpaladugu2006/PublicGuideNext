"""
Local Retrieval Search Engine.

Executes offline BM25 lexical search over the local knowledge repository with
bilingual query expansion, phrase/title/keyword boosting, regional affinity,
and score normalization.
"""

from datetime import datetime, timezone
import json
from typing import Optional
from app.core.config import get_settings
from app.core.logging import logger
from app.repositories.knowledge_repository import (
    KnowledgeRepository,
    SearchableDocument,
    get_knowledge_repository,
)
from app.schemas.common import SourceReference
from app.services.retrieval.index import InvertedIndex
from app.services.retrieval.ranking import (
    compute_bm25_score,
    expand_query_with_synonyms,
    tokenize_text,
)


class RetrievalResult:
    """Encapsulates a scored document match with extracted context snippet."""

    def __init__(
        self,
        document: SearchableDocument,
        raw_score: float,
        normalized_score: float,
        relevance_snippet: str,
    ):
        self.document = document
        self.raw_score = raw_score
        self.normalized_score = normalized_score
        self.relevance_snippet = relevance_snippet

    def to_source_reference(self, language: str = "en") -> SourceReference:
        """Convert into API-ready SourceReference schema."""
        title = (
            self.document.title_te
            if language == "te" and self.document.title_te
            else self.document.title
        )
        return SourceReference(
            id=self.document.doc_id,
            title=title,
            title_te=self.document.title_te,
            source_name=self.document.source_name,
            source_url=self.document.source_url,
            category=self.document.category,
            relevance_snippet=self.relevance_snippet,
            confidence=round(self.normalized_score, 2),
            is_official=True,
        )


class RetrievalSearchService:
    """Service responsible for searching the citizen knowledge repository offline."""

    def __init__(self, repository: Optional[KnowledgeRepository] = None):
        self._settings = get_settings()
        self._repository = repository or get_knowledge_repository()
        self._documents = self._repository.get_searchable_documents()
        self._index_status: str = "indexing"
        self._index_error: Optional[str] = None
        try:
            self._index = InvertedIndex(self._documents)
            load_errors = self._repository.get_load_errors()
            if self._index.num_docs == 0 or len(self._index.postings) == 0:
                self._index_status = "failed"
                self._index_error = "; ".join(load_errors) if load_errors else "No knowledge documents were indexed."
            elif load_errors:
                self._index_status = "partial"
                self._index_error = "; ".join(load_errors)
            else:
                self._index_status = "ready"
                self._index_error = None
            self._save_index_manifest()
        except Exception as exc:
            self._index = InvertedIndex([])
            self._index_status = "failed"
            self._index_error = str(exc)
            logger.error("Failed to build local inverted index: %s", exc)

    def _save_index_manifest(self) -> None:
        """Persist verified index metadata snapshot alongside the local dataset."""
        try:
            manifest_path = self._repository.get_data_dir() / "index_manifest.json"
            stats = self._repository.get_stats()
            payload = {
                "status": self._index_status,
                "error": self._index_error,
                "indexed_documents_count": self._index.num_docs,
                "unique_terms_count": len(self._index.postings),
                "avg_doc_len": round(self._index.avg_doc_len, 2),
                "schemes_count": stats["schemes_count"],
                "legal_resources_count": stats["legal_resources_count"],
                "faq_count": stats["faq_count"],
                "telangana_services_count": stats["telangana_services_count"],
                "document_guides_count": stats["document_guides_count"],
                "processed_documents_count": stats["processed_documents_count"],
                "english_entries_count": stats["english_entries_count"],
                "telugu_entries_count": stats["telugu_entries_count"],
                "built_at": datetime.now(timezone.utc).isoformat(),
            }
            with open(manifest_path, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
        except Exception as exc:
            logger.warning("Could not write index manifest snapshot: %s", exc)

    def get_index_diagnostics(self) -> dict:
        """Return verified local index readiness, counts, and any indexing errors."""
        return {
            "status": self._index_status,
            "error": self._index_error,
            "indexed_documents_count": self._index.num_docs,
            "unique_terms_count": len(self._index.postings),
        }

    def search(
        self,
        query: str,
        language: str = "en",
        top_k: int = 4,
        threshold: Optional[float] = None,
    ) -> list[RetrievalResult]:
        """
        Execute offline BM25 search with bilingual expansion, phrase matching,
        title/keyword boosts, and regional state affinity.
        """
        min_threshold = threshold if threshold is not None else self._settings.RELEVANCE_THRESHOLD
        query_tokens = tokenize_text(query)
        if not query_tokens:
            return []

        direct_tokens = set(query_tokens)
        expanded_tokens = expand_query_with_synonyms(query_tokens)

        # Build bigrams from non-stopword query tokens for phrase precision
        query_bigrams: list[str] = []
        for i in range(len(query_tokens) - 1):
            if query_tokens[i] != query_tokens[i + 1]:
                query_bigrams.append(f"{query_tokens[i]} {query_tokens[i + 1]}")

        q_lower = query.lower()
        is_telangana_query = any(
            marker in q_lower
            for marker in ("telangana", "meeseva", "mee seva", "ghmc", "hyderabad", "epass", "cheyutha", "aarogyasri", "తెలంగాణ", "మీసేవ")
        )

        # Accumulate BM25 scores per document
        scores: dict[int, float] = {}
        for token in expanded_tokens:
            if token not in self._index.postings:
                continue

            token_weight = 1.0 if token in direct_tokens else 0.55
            idf = self._index.idf[token]

            for doc_idx, tf in self._index.postings[token].items():
                doc_len = self._index.doc_lengths.get(doc_idx, 0)
                term_score = compute_bm25_score(
                    tf=tf,
                    doc_len=doc_len,
                    avg_doc_len=self._index.avg_doc_len,
                    idf=idf,
                ) * token_weight

                doc = self._documents[doc_idx]
                title_and_kw = f"{doc.title} {doc.title_te or ''} {' '.join(doc.keywords)}".lower()
                if token in title_and_kw:
                    term_score *= 1.9 if token in direct_tokens else 1.35

                scores[doc_idx] = scores.get(doc_idx, 0.0) + term_score

        if not scores:
            return []

        # Apply phrase, regional affinity, and primary-doc boosts
        for doc_idx in list(scores.keys()):
            doc = self._documents[doc_idx]
            header_text = f"{doc.title} {doc.title_te or ''} {' '.join(doc.keywords)}".lower()
            body_text = f"{doc.content} {doc.content_te or ''}".lower()

            # Exact bigram phrase match bonus
            for bigram in query_bigrams:
                if bigram in header_text:
                    scores[doc_idx] *= 1.45
                elif bigram in body_text:
                    scores[doc_idx] *= 1.15

            # Regional Telangana boost when query specifically asks about Telangana/MeeSeva
            if is_telangana_query:
                if "telangana" in doc.government_level.lower() or "telangana" in header_text or "తెలంగాణ" in header_text:
                    scores[doc_idx] *= 1.55
            elif doc.doc_type in ("scheme", "legal", "faq") and "central" in doc.government_level.lower():
                scores[doc_idx] *= 1.05

        max_score = max(scores.values()) if scores else 1.0
        # Guard against extremely weak accidental single-stopword/noise hits
        if max_score < 0.35:
            return []

        ranked_doc_indices = sorted(scores.keys(), key=lambda i: scores[i], reverse=True)

        results: list[RetrievalResult] = []
        seen_titles: set[str] = set()
        for idx in ranked_doc_indices:
            if len(results) >= top_k:
                break

            raw_score = scores[idx]
            norm_score = raw_score / max_score if max_score > 0 else 0.0
            if norm_score < min_threshold:
                continue

            doc = self._documents[idx]
            norm_title = doc.title.strip().lower()
            if norm_title in seen_titles:
                continue
            seen_titles.add(norm_title)

            snippet = self._extract_snippet(doc, expanded_tokens, language=language)
            results.append(
                RetrievalResult(
                    document=doc,
                    raw_score=raw_score,
                    normalized_score=norm_score,
                    relevance_snippet=snippet,
                )
            )

        logger.debug(
            "Offline search '%s' returned %d passages (max_raw=%.2f)",
            query,
            len(results),
            max_score,
        )
        return results

    def _extract_snippet(
        self,
        doc: SearchableDocument,
        tokens: list[str],
        language: str = "en",
        max_chars: int = 320,
    ) -> str:
        """Extract a relevant text excerpt highlighting query terms."""
        content = (
            doc.content_te
            if language == "te" and doc.content_te
            else doc.content
        )
        if not content:
            content = doc.content

        lower_content = content.lower()
        earliest_pos = -1
        for token in tokens:
            pos = lower_content.find(token)
            if pos != -1 and (earliest_pos == -1 or pos < earliest_pos):
                earliest_pos = pos

        start = max(0, earliest_pos - 40) if earliest_pos != -1 else 0
        end = min(len(content), start + max_chars)
        snippet = content[start:end].strip()

        if start > 0:
            snippet = "..." + snippet
        if end < len(content):
            snippet = snippet + "..."

        return snippet


# Singleton accessor
_search_service_instance: Optional[RetrievalSearchService] = None


def get_retrieval_service() -> RetrievalSearchService:
    """Singleton getter for search service."""
    global _search_service_instance
    if _search_service_instance is None:
        _search_service_instance = RetrievalSearchService()
    return _search_service_instance
