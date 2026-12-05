"""
Knowledge Repository for PublicGuide Next.

Loads verified JSON-backed data files and provides unified access for
services and retrieval algorithms. No bulky external database is required.
"""

import json
from pathlib import Path
from typing import Optional
from app.core.config import get_settings
from app.core.logging import logger
from app.schemas.schemes import SchemeItem
from app.schemas.legal import LegalResourceItem


class SearchableDocument:
    """Unified document representation for the local retrieval engine."""

    def __init__(
        self,
        doc_id: str,
        title: str,
        title_te: Optional[str],
        category: str,
        content: str,
        content_te: Optional[str],
        source_name: str,
        source_url: str,
        last_verified_at: str,
        doc_type: str,  # "scheme" or "legal"
    ):
        self.doc_id = doc_id
        self.title = title
        self.title_te = title_te
        self.category = category
        self.content = content
        self.content_te = content_te
        self.source_name = source_name
        self.source_url = source_url
        self.last_verified_at = last_verified_at
        self.doc_type = doc_type

    def full_search_text(self, language: str = "en") -> str:
        """Combine fields into an indexable string."""
        if language == "te":
            te_parts = [self.title_te or self.title, self.category, self.content_te or self.content]
            return " ".join([p for p in te_parts if p])
        return f"{self.title} {self.category} {self.content}"


class KnowledgeRepository:
    """In-memory, validated repository for verified schemes and legal rights."""

    def __init__(self, data_dir: Optional[Path] = None):
        self._settings = get_settings()
        self._data_dir = data_dir or self._settings.data_path
        self._schemes: dict[str, SchemeItem] = {}
        self._legal_resources: dict[str, LegalResourceItem] = {}
        self._source_catalog: list[dict] = []
        self._searchable_docs: list[SearchableDocument] = []
        self._load_data()

    def _load_data(self) -> None:
        """Load and validate JSON data files."""
        schemes_file = self._data_dir / "schemes.json"
        legal_file = self._data_dir / "legal_resources.json"
        sources_file = self._data_dir / "source_catalog.json"

        # Load schemes
        if schemes_file.exists():
            try:
                with open(schemes_file, "r", encoding="utf-8") as f:
                    raw_schemes = json.load(f)
                    for item in raw_schemes:
                        scheme = SchemeItem(**item)
                        self._schemes[scheme.id] = scheme
                        # Create searchable doc
                        doc = SearchableDocument(
                            doc_id=scheme.id,
                            title=scheme.title,
                            title_te=scheme.title_te,
                            category=scheme.category,
                            content=f"{scheme.short_description} Benefits: {scheme.benefits_summary} Ministry: {scheme.ministry}. How to apply: {scheme.application_process} Documents: {', '.join(scheme.documents_required)}",
                            content_te=f"{scheme.short_description_te or ''} ప్రయోజనాలు: {scheme.benefits_summary_te or ''} పత్రాలు: {', '.join(scheme.documents_required)}",
                            source_name=scheme.source_name,
                            source_url=scheme.source_url,
                            last_verified_at=scheme.last_verified_at,
                            doc_type="scheme",
                        )
                        self._searchable_docs.append(doc)
                logger.info("Loaded %d schemes from %s", len(self._schemes), schemes_file)
            except Exception as e:
                logger.error("Failed to load schemes: %s", e)

        # Load legal resources
        if legal_file.exists():
            try:
                with open(legal_file, "r", encoding="utf-8") as f:
                    raw_legal = json.load(f)
                    for item in raw_legal:
                        legal = LegalResourceItem(**item)
                        self._legal_resources[legal.id] = legal
                        # Create searchable doc
                        rights_str = " ".join(legal.citizen_rights)
                        steps_str = " ".join(legal.step_by_step_procedure)
                        rights_te_str = " ".join(legal.citizen_rights_te)
                        steps_te_str = " ".join(legal.step_by_step_procedure_te)
                        doc = SearchableDocument(
                            doc_id=legal.id,
                            title=legal.title,
                            title_te=legal.title_te,
                            category=legal.category,
                            content=f"{legal.applicable_act}. {legal.summary} Citizen Rights: {rights_str}. Steps: {steps_str}",
                            content_te=f"{legal.summary_te or ''} హక్కులు: {rights_te_str}. విధానం: {steps_te_str}",
                            source_name=legal.source_name,
                            source_url=legal.source_url,
                            last_verified_at=legal.last_verified_at,
                            doc_type="legal",
                        )
                        self._searchable_docs.append(doc)
                logger.info("Loaded %d legal resources from %s", len(self._legal_resources), legal_file)
            except Exception as e:
                logger.error("Failed to load legal resources: %s", e)

        # Load source catalog
        if sources_file.exists():
            try:
                with open(sources_file, "r", encoding="utf-8") as f:
                    self._source_catalog = json.load(f)
                logger.info("Loaded %d catalog sources", len(self._source_catalog))
            except Exception as e:
                logger.error("Failed to load source catalog: %s", e)

    def get_all_schemes(self) -> list[SchemeItem]:
        """Return all validated scheme items."""
        return list(self._schemes.values())

    def get_scheme_by_id(self, scheme_id: str) -> Optional[SchemeItem]:
        """Return single scheme by ID."""
        return self._schemes.get(scheme_id)

    def get_all_legal_resources(self) -> list[LegalResourceItem]:
        """Return all validated legal resources."""
        return list(self._legal_resources.values())

    def get_legal_resource_by_id(self, resource_id: str) -> Optional[LegalResourceItem]:
        """Return single legal resource by ID."""
        return self._legal_resources.get(resource_id)

    def get_source_catalog(self) -> list[dict]:
        """Return source catalog references."""
        return self._source_catalog

    def get_searchable_documents(self) -> list[SearchableDocument]:
        """Return searchable documents for retrieval indexing."""
        return self._searchable_docs

    def get_stats(self) -> dict[str, int]:
        """Return counts of loaded knowledge objects."""
        return {
            "schemes_count": len(self._schemes),
            "legal_resources_count": len(self._legal_resources),
            "sources_count": len(self._source_catalog),
            "searchable_documents_count": len(self._searchable_docs),
        }


# Singleton instance
_instance: Optional[KnowledgeRepository] = None


def get_knowledge_repository() -> KnowledgeRepository:
    """Provide singleton KnowledgeRepository."""
    global _instance
    if _instance is None:
        _instance = KnowledgeRepository()
    return _instance
