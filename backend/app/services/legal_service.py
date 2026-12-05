"""
Legal Rights and Public Services Explorer Service.

Provides structured access to verified citizen rights, statutory steps,
and administrative procedures under India Code.
"""

from typing import Optional
from app.core.exceptions import KnowledgeNotFoundError
from app.repositories.knowledge_repository import (
    KnowledgeRepository,
    get_knowledge_repository,
)
from app.schemas.legal import (
    LegalQueryRequest,
    LegalResourceItem,
    LegalResourceListResponse,
)


class LegalService:
    """Service providing legal protections and procedural guidance."""

    def __init__(self, repository: Optional[KnowledgeRepository] = None):
        self._repository = repository or get_knowledge_repository()

    def get_all_resources(self) -> list[LegalResourceItem]:
        """Fetch all legal resources."""
        return self._repository.get_all_legal_resources()

    def get_resource_by_id(self, resource_id: str) -> LegalResourceItem:
        """Fetch single legal resource or raise 404."""
        item = self._repository.get_legal_resource_by_id(resource_id)
        if not item:
            raise KnowledgeNotFoundError(resource_id)
        return item

    def search_and_filter(self, request: LegalQueryRequest) -> LegalResourceListResponse:
        """Filter legal resources by category or keyword search."""
        all_items = self._repository.get_all_legal_resources()
        filtered: list[LegalResourceItem] = []

        search_kw = request.search_term.strip().lower() if request.search_term else None
        category_filter = request.category.strip().lower() if request.category else None

        # Extract unique categories
        categories = sorted(list({item.category for item in all_items}))

        for item in all_items:
            # Category match
            if category_filter and category_filter != "all" and item.category.lower() != category_filter:
                continue

            # Search keyword match
            if search_kw:
                rights_text = " ".join(item.citizen_rights + item.step_by_step_procedure)
                corpus = f"{item.title} {item.title_te or ''} {item.applicable_act} {item.summary} {rights_text}".lower()
                if search_kw not in corpus:
                    continue

            filtered.append(item)

        return LegalResourceListResponse(
            total=len(filtered),
            categories=["All"] + categories,
            resources=filtered,
        )


# Singleton accessor
_legal_service = LegalService()


def get_legal_service() -> LegalService:
    """Singleton getter for LegalService."""
    return _legal_service
