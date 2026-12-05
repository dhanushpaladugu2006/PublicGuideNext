"""
Local Retrieval Search Engine.

Executes lexical search over the local knowledge repository with BM25 scoring,
query expansion, title boost, and score normalization.
"""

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
    """Service responsible for searching the citizen knowledge repository."""

    def __init__(self, repository: Optional[KnowledgeRepository] = None):
        self._settings = get_settings()
        self._repository = repository or get_knowledge_repository()
        self._documents = self._repository.get_searchable_documents()
        self._index = InvertedIndex(self._documents)

    def search(
        self,
        query: str,
        language: str = "en",
        top_k: int = 4,
        threshold: Optional[float] = None,
    ) -> list[RetrievalResult]:
        """
        Execute BM25 lexical search with bilingual query expansion.
        """
        min_threshold = threshold if threshold is not None else self._settings.RELEVANCE_THRESHOLD
        query_tokens = tokenize_text(query)
        if not query_tokens:
            return []

        expanded_tokens = expand_query_with_synonyms(query_tokens)

        # Accumulate BM25 scores per document
        scores: dict[int, float] = {}
        for token in expanded_tokens:
            if token not in self._index.postings:
                continue

            idf = self._index.idf[token]
            for doc_idx, tf in self._index.postings[token].items():
                doc_len = self._index.doc_lengths.get(doc_idx, 0)
                term_score = compute_bm25_score(
                    tf=tf,
                    doc_len=doc_len,
                    avg_doc_len=self._index.avg_doc_len,
                    idf=idf,
                )

                # Title boost: If term appears in the document title, grant extra weight
                doc = self._documents[doc_idx]
                title_lower = (f"{doc.title} {doc.title_te or ''}").lower()
                if token in title_lower:
                    term_score *= 1.8

                scores[doc_idx] = scores.get(doc_idx, 0.0) + term_score

        if not scores:
            return []

        # Find maximum score for safe min-max normalization
        max_score = max(scores.values()) if scores else 1.0

        # Sort documents by descending score
        ranked_doc_indices = sorted(scores.keys(), key=lambda i: scores[i], reverse=True)

        results: list[RetrievalResult] = []
        for idx in ranked_doc_indices[:top_k]:
            raw_score = scores[idx]
            norm_score = raw_score / max_score if max_score > 0 else 0.0

            if norm_score < min_threshold:
                continue

            doc = self._documents[idx]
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
            "Query '%s' returned %d passages (threshold=%.2f)",
            query,
            len(results),
            min_threshold,
        )
        return results

    def _extract_snippet(
        self,
        doc: SearchableDocument,
        tokens: list[str],
        language: str = "en",
        max_chars: int = 300,
    ) -> str:
        """Extract a relevant text excerpt highlighting query terms."""
        content = (
            doc.content_te
            if language == "te" and doc.content_te
            else doc.content
        )
        if not content:
            content = doc.content

        # Simple snippet truncation around first matching token or start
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
