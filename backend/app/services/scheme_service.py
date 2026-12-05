"""
Scheme Discovery and Explainable Eligibility Evaluation Service.

Evaluates citizen profiles against explicit scheme eligibility metadata,
providing transparent rationale for matched, unverified, and unmet criteria.
"""

from typing import Optional
from app.core.exceptions import KnowledgeNotFoundError
from app.core.logging import logger
from app.repositories.knowledge_repository import (
    KnowledgeRepository,
    get_knowledge_repository,
)
from app.schemas.schemes import (
    SchemeFilterRequest,
    SchemeItem,
    SchemeListResponse,
    SchemeRecommendation,
)


class SchemeService:
    """Service for discovering and evaluating government welfare schemes."""

    def __init__(self, repository: Optional[KnowledgeRepository] = None):
        self._repository = repository or get_knowledge_repository()

    def get_all_schemes(self) -> list[SchemeItem]:
        """Fetch all schemes in catalog."""
        return self._repository.get_all_schemes()

    def get_scheme_by_id(self, scheme_id: str) -> SchemeItem:
        """Fetch single scheme or raise 404."""
        scheme = self._repository.get_scheme_by_id(scheme_id)
        if not scheme:
            raise KnowledgeNotFoundError(scheme_id)
        return scheme

    def filter_and_recommend(self, request: SchemeFilterRequest) -> SchemeListResponse:
        """
        Evaluate all schemes against the citizen's profile and keyword search.
        Calculates explainable match scores without hallucination.
        """
        all_schemes = self._repository.get_all_schemes()
        recommendations: list[SchemeRecommendation] = []

        search_kw = request.search_term.strip().lower() if request.search_term else None

        for scheme in all_schemes:
            # If search term provided, filter basic text match first
            if search_kw:
                text_corpus = f"{scheme.title} {scheme.title_te or ''} {scheme.category} {scheme.short_description} {scheme.benefits_summary}".lower()
                if search_kw not in text_corpus:
                    continue

            # Evaluate eligibility criteria
            rec = self._evaluate_eligibility(scheme, request)
            recommendations.append(rec)

        # Sort recommendations: highest match score first
        recommendations.sort(key=lambda r: r.match_score, reverse=True)

        return SchemeListResponse(
            total=len(recommendations),
            recommendations=recommendations,
        )

    def _evaluate_eligibility(
        self,
        scheme: SchemeItem,
        profile: SchemeFilterRequest,
    ) -> SchemeRecommendation:
        """
        Compare user inputs against scheme metadata with explainable tracking.
        """
        matched: list[str] = []
        unverified: list[str] = []
        rejections: list[str] = []
        score_weight = 0.0
        total_evaluations = 0

        crit = scheme.eligibility

        # 1. Age Evaluation
        if crit.min_age is not None or crit.max_age is not None:
            total_evaluations += 1
            if profile.age is not None:
                min_ok = crit.min_age is None or profile.age >= crit.min_age
                max_ok = crit.max_age is None or profile.age <= crit.max_age
                if min_ok and max_ok:
                    matched.append(f"Age {profile.age} satisfies criterion ({crit.min_age or 0} to {crit.max_age or 'no max'} years)")
                    score_weight += 1.0
                else:
                    rejections.append(f"Age {profile.age} is outside the allowed window ({crit.min_age or 0} to {crit.max_age or 'no max'} years)")
            else:
                unverified.append(f"Age requirement ({crit.min_age or 0}-{crit.max_age or 'any'}) unverified (age not provided)")

        # 2. Gender Evaluation
        if crit.gender and crit.gender.lower() != "all":
            total_evaluations += 1
            if profile.gender:
                if profile.gender.lower() == crit.gender.lower():
                    matched.append(f"Gender matches targeted group ({crit.gender})")
                    score_weight += 1.0
                else:
                    rejections.append(f"Scheme specifically targets {crit.gender} applicants")
            else:
                unverified.append(f"Target gender ({crit.gender}) unverified")

        # 3. State Evaluation
        if crit.states and "All India" not in crit.states:
            total_evaluations += 1
            if profile.state:
                if any(profile.state.lower() in s.lower() for s in crit.states):
                    matched.append(f"State '{profile.state}' is eligible")
                    score_weight += 1.0
                else:
                    rejections.append(f"Scheme applies only in: {', '.join(crit.states)}")
            else:
                unverified.append(f"State applicability ({', '.join(crit.states)}) unverified")
        else:
            matched.append("Applicable nationwide (All India)")
            score_weight += 0.5
            total_evaluations += 0.5

        # 4. Income Evaluation
        if crit.max_annual_income is not None:
            total_evaluations += 1
            if profile.annual_income is not None:
                if profile.annual_income <= crit.max_annual_income:
                    matched.append(f"Annual income ₹{profile.annual_income:,} is within ceiling of ₹{crit.max_annual_income:,}")
                    score_weight += 1.0
                else:
                    rejections.append(f"Income ₹{profile.annual_income:,} exceeds ceiling of ₹{crit.max_annual_income:,}")
            else:
                unverified.append(f"Income ceiling of ₹{crit.max_annual_income:,}/year unverified")

        # 5. Occupation Evaluation
        if crit.occupations:
            total_evaluations += 1
            if profile.occupation:
                if any(profile.occupation.lower() in o.lower() for o in crit.occupations):
                    matched.append(f"Occupation '{profile.occupation}' matches targeted category")
                    score_weight += 1.0
                else:
                    rejections.append(f"Targeted occupations: {', '.join(crit.occupations)}")
            else:
                unverified.append(f"Occupations ({', '.join(crit.occupations)}) unverified")

        # Calculate final match score
        if rejections:
            # If any strict disqualifier exists, cap score
            match_score = max(0.0, min(0.35, score_weight / (total_evaluations or 1.0)))
            status = "NEEDS_VERIFICATION"
        elif total_evaluations == 0:
            match_score = 0.85
            status = "POTENTIALLY_RELEVANT"
        else:
            match_score = min(1.0, score_weight / total_evaluations)
            if match_score >= 0.75 and not unverified:
                status = "PROVISIONALLY_ELIGIBLE"
            elif match_score >= 0.50:
                status = "POTENTIALLY_RELEVANT"
            else:
                status = "NEEDS_VERIFICATION"

        return SchemeRecommendation(
            scheme=scheme,
            match_score=round(match_score, 2),
            eligibility_status=status,
            matched_criteria=matched,
            unverified_criteria=unverified,
            rejection_reasons=rejections,
        )


# Singleton accessor
_scheme_service = SchemeService()


def get_scheme_service() -> SchemeService:
    """Singleton getter for SchemeService."""
    return _scheme_service
