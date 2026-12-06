"""
Knowledge Repository for PublicGuide Next.

Loads verified JSON-backed data files (schemes, legal guides, bilingual FAQs,
Telangana state services, citizen document handbooks, and source catalog) and
provides unified access for services and local offline retrieval.
"""

import json
from pathlib import Path
from typing import Optional
from app.core.config import get_settings
from app.core.logging import logger
from app.schemas.knowledge import CitizenDocumentGuide, FAQEntry, RegionalServiceItem
from app.schemas.legal import LegalResourceItem
from app.schemas.schemes import SchemeItem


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
        doc_type: str,  # "scheme", "legal", "faq", "telangana_service", "citizen_guide"
        government_level: str = "Central Government",
        keywords: Optional[list[str]] = None,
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
        self.government_level = government_level
        self.keywords = keywords or []

    def full_search_text(self, language: str = "en") -> str:
        """Combine fields into an indexable string."""
        kw = " ".join(self.keywords)
        if language == "te":
            te_parts = [
                self.title_te or self.title,
                self.category,
                self.government_level,
                self.content_te or self.content,
                kw,
            ]
            return " ".join([p for p in te_parts if p])
        return f"{self.title} {self.category} {self.government_level} {self.content} {kw}"


class KnowledgeRepository:
    """In-memory, validated repository for verified schemes, legal rights, FAQs, and Telangana services."""

    def __init__(self, data_dir: Optional[Path] = None):
        self._settings = get_settings()
        self._data_dir = data_dir or self._settings.data_path
        self._schemes: dict[str, SchemeItem] = {}
        self._legal_resources: dict[str, LegalResourceItem] = {}
        self._faqs: dict[str, FAQEntry] = {}
        self._telangana_services: dict[str, RegionalServiceItem] = {}
        self._citizen_guides: dict[str, CitizenDocumentGuide] = {}
        self._source_catalog: list[dict] = []
        self._searchable_docs: list[SearchableDocument] = []
        self._load_errors: list[str] = []
        self._load_data()

    def _load_data(self) -> None:
        """Load and validate all local JSON knowledge datasets."""
        schemes_file = self._data_dir / "schemes.json"
        legal_file = self._data_dir / "legal_resources.json"
        sources_file = self._data_dir / "source_catalog.json"
        faqs_file = self._data_dir / "faqs" / "citizen_faqs.json"
        telangana_file = self._data_dir / "telangana" / "telangana_services.json"
        guides_file = self._data_dir / "documents" / "citizen_guides.json"

        # 1. Load Government Welfare Schemes
        if schemes_file.exists():
            try:
                with open(schemes_file, "r", encoding="utf-8") as f:
                    raw_schemes = json.load(f)
                    for item in raw_schemes:
                        scheme = SchemeItem(**item)
                        self._schemes[scheme.id] = scheme
                        conds_en = " ".join(scheme.important_conditions)
                        conds_te = " ".join(scheme.important_conditions_te)
                        doc = SearchableDocument(
                            doc_id=scheme.id,
                            title=scheme.title,
                            title_te=scheme.title_te,
                            category=scheme.category,
                            content=(
                                f"{scheme.short_description} Benefits: {scheme.benefits_summary} "
                                f"Ministry: {scheme.ministry}. Level: {scheme.government_level}. "
                                f"How to apply: {scheme.application_process} "
                                f"Documents: {', '.join(scheme.documents_required)}. {conds_en}"
                            ),
                            content_te=(
                                f"{scheme.short_description_te or ''} ప్రయోజనాలు: {scheme.benefits_summary_te or ''} "
                                f"పత్రాలు: {', '.join(scheme.documents_required)}. {conds_te}"
                            ),
                            source_name=scheme.source_name,
                            source_url=scheme.source_url,
                            last_verified_at=scheme.last_verified_at,
                            doc_type="scheme",
                            government_level=scheme.government_level,
                            keywords=scheme.keywords,
                        )
                        self._searchable_docs.append(doc)
                logger.info("Loaded %d schemes from %s", len(self._schemes), schemes_file)
            except Exception as e:
                self._load_errors.append(f"schemes.json: {e}")
                logger.error("Failed to load schemes: %s", e)

        # 2. Load Legal Rights & Citizen Awareness Guides
        if legal_file.exists():
            try:
                with open(legal_file, "r", encoding="utf-8") as f:
                    raw_legal = json.load(f)
                    for item in raw_legal:
                        legal = LegalResourceItem(**item)
                        self._legal_resources[legal.id] = legal
                        rights_str = " ".join(legal.citizen_rights)
                        steps_str = " ".join(legal.step_by_step_procedure)
                        rights_te_str = " ".join(legal.citizen_rights_te)
                        steps_te_str = " ".join(legal.step_by_step_procedure_te)
                        lim_str = " ".join(legal.limitations)
                        doc = SearchableDocument(
                            doc_id=legal.id,
                            title=legal.title,
                            title_te=legal.title_te,
                            category=legal.category,
                            content=(
                                f"{legal.applicable_act}. {legal.summary} Citizen Rights: {rights_str}. "
                                f"Steps: {steps_str}. {lim_str}"
                            ),
                            content_te=f"{legal.summary_te or ''} హక్కులు: {rights_te_str}. విధానం: {steps_te_str}",
                            source_name=legal.source_name,
                            source_url=legal.source_url,
                            last_verified_at=legal.last_verified_at,
                            doc_type="legal",
                            government_level="Central Statutory Law",
                            keywords=legal.keywords,
                        )
                        self._searchable_docs.append(doc)
                logger.info("Loaded %d legal resources from %s", len(self._legal_resources), legal_file)
            except Exception as e:
                self._load_errors.append(f"legal_resources.json: {e}")
                logger.error("Failed to load legal resources: %s", e)

        # 3. Load Citizen FAQs
        if faqs_file.exists():
            try:
                with open(faqs_file, "r", encoding="utf-8") as f:
                    raw_faqs = json.load(f)
                    for item in raw_faqs:
                        faq_item = FAQEntry(**item)
                        self._faqs[faq_item.id] = faq_item
                        steps_str = " ".join(faq_item.steps)
                        steps_te_str = " ".join(faq_item.steps_te)
                        docs_str = ", ".join(faq_item.documents_required)
                        doc = SearchableDocument(
                            doc_id=faq_item.id,
                            title=faq_item.question,
                            title_te=faq_item.question_te,
                            category=faq_item.category,
                            content=(
                                f"{faq_item.answer} Steps: {steps_str} "
                                f"Documents: {docs_str} Helplines: {' '.join(faq_item.helplines)}"
                            ),
                            content_te=f"{faq_item.answer_te or ''} {steps_te_str}",
                            source_name=faq_item.source_name,
                            source_url=faq_item.source_url,
                            last_verified_at=faq_item.last_verified_at,
                            doc_type="faq",
                            government_level=faq_item.government_level,
                            keywords=faq_item.keywords,
                        )
                        self._searchable_docs.append(doc)
                logger.info("Loaded %d citizen FAQs from %s", len(self._faqs), faqs_file)
            except Exception as e:
                self._load_errors.append(f"citizen_faqs.json: {e}")
                logger.error("Failed to load citizen FAQs: %s", e)

        # 4. Load Telangana State Citizen Services
        if telangana_file.exists():
            try:
                with open(telangana_file, "r", encoding="utf-8") as f:
                    raw_tg = json.load(f)
                    for item in raw_tg:
                        tg_item = RegionalServiceItem(**item)
                        self._telangana_services[tg_item.id] = tg_item
                        doc = SearchableDocument(
                            doc_id=tg_item.id,
                            title=tg_item.title,
                            title_te=tg_item.title_te,
                            category=tg_item.category,
                            content=(
                                f"{tg_item.department}. {tg_item.summary} Eligibility: {tg_item.eligibility_or_scope} "
                                f"Procedure: {' '.join(tg_item.procedure)} Documents: {', '.join(tg_item.documents_required)} "
                                f"{tg_item.fees_and_timeline or ''}"
                            ),
                            content_te=(
                                f"{tg_item.summary_te or ''} {tg_item.eligibility_or_scope_te or ''} "
                                f"{' '.join(tg_item.procedure_te)}"
                            ),
                            source_name=tg_item.source_name,
                            source_url=tg_item.source_url,
                            last_verified_at=tg_item.last_verified_at,
                            doc_type="telangana_service",
                            government_level=tg_item.government_level,
                            keywords=tg_item.keywords,
                        )
                        self._searchable_docs.append(doc)
                logger.info("Loaded %d Telangana citizen services from %s", len(self._telangana_services), telangana_file)
            except Exception as e:
                self._load_errors.append(f"telangana_services.json: {e}")
                logger.error("Failed to load Telangana services: %s", e)

        # 5. Load Citizen Procedural Document Handbooks
        if guides_file.exists():
            try:
                with open(guides_file, "r", encoding="utf-8") as f:
                    raw_guides = json.load(f)
                    for item in raw_guides:
                        guide = CitizenDocumentGuide(**item)
                        self._citizen_guides[guide.id] = guide
                        doc = SearchableDocument(
                            doc_id=guide.id,
                            title=guide.title,
                            title_te=guide.title_te,
                            category=guide.category,
                            content=(
                                f"{guide.summary} Key Points: {' '.join(guide.key_points)} "
                                f"Checklist: {', '.join(guide.checklist)} Procedure: {' '.join(guide.procedure)}"
                            ),
                            content_te=(
                                f"{guide.summary_te or ''} {' '.join(guide.key_points_te)} "
                                f"{' '.join(guide.procedure_te)}"
                            ),
                            source_name=guide.source_name,
                            source_url=guide.source_url,
                            last_verified_at=guide.last_verified_at,
                            doc_type="citizen_guide",
                            government_level=guide.government_level,
                            keywords=guide.keywords,
                        )
                        self._searchable_docs.append(doc)
                logger.info("Loaded %d citizen document guides from %s", len(self._citizen_guides), guides_file)
            except Exception as e:
                self._load_errors.append(f"citizen_guides.json: {e}")
                logger.error("Failed to load citizen guides: %s", e)

        # 6. Load Source Catalog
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

    def get_all_faqs(self) -> list[FAQEntry]:
        """Return all validated FAQ entries."""
        return list(self._faqs.values())

    def get_faq_by_id(self, faq_id: str) -> Optional[FAQEntry]:
        """Return single FAQ by ID."""
        return self._faqs.get(faq_id)

    def get_all_telangana_services(self) -> list[RegionalServiceItem]:
        """Return all validated Telangana citizen service items."""
        return list(self._telangana_services.values())

    def get_telangana_service_by_id(self, service_id: str) -> Optional[RegionalServiceItem]:
        """Return single Telangana service guide by ID."""
        return self._telangana_services.get(service_id)

    def get_all_citizen_guides(self) -> list[CitizenDocumentGuide]:
        """Return all validated citizen procedural guides."""
        return list(self._citizen_guides.values())

    def get_citizen_guide_by_id(self, guide_id: str) -> Optional[CitizenDocumentGuide]:
        """Return single citizen procedural guide by ID."""
        return self._citizen_guides.get(guide_id)

    def get_source_catalog(self) -> list[dict]:
        """Return source catalog references."""
        return self._source_catalog

    def get_searchable_documents(self) -> list[SearchableDocument]:
        """Return searchable documents for retrieval indexing."""
        return self._searchable_docs

    def get_load_errors(self) -> list[str]:
        """Return any dataset loading errors encountered on startup."""
        return list(self._load_errors)

    def get_data_dir(self) -> Path:
        """Return active knowledge data directory."""
        return self._data_dir

    def get_stats(self) -> dict[str, int]:
        """Return verified counts of loaded and indexed knowledge objects."""
        english_count = sum(1 for d in self._searchable_docs if d.title and d.content)
        telugu_count = sum(
            1
            for d in self._searchable_docs
            if (d.title_te and d.title_te.strip()) and (d.content_te and d.content_te.strip())
        )
        total_docs = len(self._searchable_docs)
        processed_docs = len(self._citizen_guides) + len(self._telangana_services)
        return {
            "schemes_count": len(self._schemes),
            "legal_resources_count": len(self._legal_resources),
            "sources_count": len(self._source_catalog),
            "faq_count": len(self._faqs),
            "telangana_services_count": len(self._telangana_services),
            "document_guides_count": len(self._citizen_guides),
            "processed_documents_count": processed_docs,
            "searchable_documents_count": total_docs,
            "english_entries_count": english_count,
            "telugu_entries_count": telugu_count,
            "index_ready": 1 if (total_docs > 0 and not self._load_errors) else 0,
            "offline_fallback_ready": 1 if total_docs > 0 else 0,
        }


# Singleton instance
_instance: Optional[KnowledgeRepository] = None


def get_knowledge_repository() -> KnowledgeRepository:
    """Provide singleton KnowledgeRepository."""
    global _instance
    if _instance is None:
        _instance = KnowledgeRepository()
    return _instance
