"""
In-Memory Inverted Index for Knowledge Documents.

Builds an inverted index mapping tokens across English, Telugu, categories,
government levels, and domain keywords to document occurrences with IDF tracking.
"""

import math
from collections import defaultdict
from app.repositories.knowledge_repository import SearchableDocument
from app.services.retrieval.ranking import tokenize_text


class InvertedIndex:
    """Fast, memory-efficient inverted index for offline BM25 retrieval."""

    def __init__(self, documents: list[SearchableDocument]):
        self.documents = documents
        self.num_docs = len(documents)
        # term -> {doc_index: term_frequency}
        self.postings: dict[str, dict[int, int]] = defaultdict(dict)
        # doc_index -> doc_length (token count)
        self.doc_lengths: dict[int, int] = {}
        # term -> idf
        self.idf: dict[str, float] = {}
        self.avg_doc_len: float = 0.0

        self._build_index()

    def _build_index(self) -> None:
        """Parse all documents and compute corpus statistics."""
        if not self.documents:
            return

        total_length = 0

        for idx, doc in enumerate(self.documents):
            kw_str = " ".join(doc.keywords)
            # Index English, Telugu, category, government level, and domain keywords
            combined_text = (
                f"{doc.title} {doc.title_te or ''} {doc.category} {doc.government_level} "
                f"{kw_str} {doc.content} {doc.content_te or ''}"
            )
            tokens = tokenize_text(combined_text)
            self.doc_lengths[idx] = len(tokens)
            total_length += len(tokens)

            tf_map: dict[str, int] = defaultdict(int)
            for token in tokens:
                tf_map[token] += 1

            for token, freq in tf_map.items():
                self.postings[token][idx] = freq

        self.avg_doc_len = total_length / self.num_docs if self.num_docs > 0 else 0.0

        for term, doc_dict in self.postings.items():
            df = len(doc_dict)
            idf_val = math.log((self.num_docs - df + 0.5) / (df + 0.5) + 1.0)
            self.idf[term] = max(idf_val, 0.01)
