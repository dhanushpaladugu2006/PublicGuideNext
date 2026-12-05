"""
Bilingual Translation Service (English <-> Telugu).

Translates official notices, statutory terms, and citizen communications.
Uses Gemini when available and a domain term dictionary fallback when offline.
"""

from typing import Optional
from app.core.logging import logger
from app.schemas.common import Language, ResponseSource
from app.schemas.translation import TranslationRequest, TranslationResponse
from app.services.llm.base import BaseLLMProvider
from app.services.llm.google_provider import GoogleGeminiProvider
from app.services.llm.provider_health import (
    ProviderHealthManager,
    get_provider_health_manager,
)

# Common administrative and citizen terms dictionary for offline translation
DOMAIN_DICTIONARY: dict[str, str] = {
    # English to Telugu
    "government": "ప్రభుత్వం",
    "scheme": "పథకం",
    "rights": "హక్కులు",
    "citizen": "పౌరుడు",
    "farmer": "రైతు",
    "pension": "పింఛను",
    "health insurance": "ఆరోగ్య బీమా",
    "hospital": "ఆసుపత్రి",
    "police station": "పోలీస్ స్టేషన్",
    "complaint": "ఫిర్యాదు",
    "information": "సమాచారం",
    "consumer": "వినియోగదారుడు",
    "education": "విద్య",
    "school": "పాఠశాల",
    "documents": "పత్రాలు",
    "application": "దరఖాస్తు",
    "eligibility": "అర్హత",
    "benefits": "ప్రయోజనాలు",
    "court": "న్యాయస్థానం / కోర్టు",
    "lawyer": "న్యాయవాది",
    # Telugu to English
    "ప్రభుత్వం": "government",
    "పథకం": "scheme",
    "హక్కులు": "rights",
    "పౌరుడు": "citizen",
    "రైతు": "farmer",
    "పింఛను": "pension",
    "ఆరోగ్యం": "health",
    "దరఖాస్తు": "application",
    "అర్హత": "eligibility",
    "సమాచారం": "information",
}


from app.services.llm.backup_provider import BackupLLMProvider
from app.services.llm.base import BaseLLMProvider
from app.services.llm.google_provider import GoogleGeminiProvider
from app.services.llm.provider_health import (
    ProviderHealthManager,
    get_provider_health_manager,
)


class TranslationService:
    """Service handling English-Telugu translation with multi-tier fallback."""

    def __init__(
        self,
        provider: Optional[BaseLLMProvider] = None,
        backup_provider: Optional[BaseLLMProvider] = None,
        health_manager: Optional[ProviderHealthManager] = None,
    ):
        self._provider = provider or GoogleGeminiProvider()
        self._backup_provider = backup_provider or BackupLLMProvider()
        self._health_manager = health_manager or get_provider_health_manager()

    async def translate(self, request: TranslationRequest) -> TranslationResponse:
        """Translate between English and Telugu."""
        source_lang = request.source_language
        target_lang = request.target_language
        text = request.text.strip()

        if source_lang == target_lang:
            return TranslationResponse(
                original_text=text,
                translated_text=text,
                source_language=source_lang,
                target_language=target_lang,
                provider_used=ResponseSource.NONE,
                note="Source and target languages are identical.",
            )

        target_name = "Telugu" if target_lang == Language.TE else "English"
        source_name = "English" if source_lang == Language.EN else "Telugu"
        prompt = (
            f"Translate the following {source_name} text accurately into natural, clear {target_name}. "
            f"Maintain proper legal and administrative context for Indian public services. "
            f"Provide only the direct translation with no explanations or preamble.\n\n"
            f"TEXT:\n{text}"
        )

        # 1. Tier 1: Primary LLM (Gemini)
        can_invoke_gemini = (
            self._provider.is_configured()
            and self._health_manager.is_call_permitted()
        )

        if can_invoke_gemini:
            try:
                translated = await self._provider.generate_text(prompt=prompt)
                self._health_manager.record_success()

                return TranslationResponse(
                    original_text=text,
                    translated_text=translated.strip(),
                    source_language=source_lang,
                    target_language=target_lang,
                    provider_used=ResponseSource.GEMINI,
                    note="High-fidelity translation generated via Gemini 3.8 Flash.",
                )
            except Exception as e:
                logger.warning("Tier 1 Gemini translation failed (%s). Checking Tier 2...", e)
                self._health_manager.record_failure(e)

        # 2. Tier 2: Backup LLM (Groq / Llama)
        if self._backup_provider.is_configured():
            try:
                backup_translated = await self._backup_provider.generate_text(prompt=prompt)
                return TranslationResponse(
                    original_text=text,
                    translated_text=backup_translated.strip(),
                    source_language=source_lang,
                    target_language=target_lang,
                    provider_used=ResponseSource.BACKUP_LLM,
                    note=f"High-fidelity translation generated via {self._backup_provider.provider_name}.",
                )
            except Exception as backup_err:
                logger.warning("Tier 2 Backup LLM translation failed (%s). Using dictionary fallback.", backup_err)

        # Fallback: Dictionary / word-by-word replacement where known
        translated_fallback = self._fallback_translate(text, source_lang, target_lang)

        return TranslationResponse(
            original_text=text,
            translated_text=translated_fallback,
            source_language=source_lang,
            target_language=target_lang,
            provider_used=ResponseSource.LOCAL_RETRIEVAL,
            note="Offline fallback dictionary used. Full AI translation is active when Gemini is connected.",
        )

    def _fallback_translate(self, text: str, src: Language, tgt: Language) -> str:
        """Basic substitution of known domain phrases."""
        lower = text.lower().strip()
        if lower in DOMAIN_DICTIONARY:
            return DOMAIN_DICTIONARY[lower]

        words = text.split()
        translated_words = []
        for w in words:
            clean = w.strip(".,!?:;\"'()").lower()
            if clean in DOMAIN_DICTIONARY:
                translated_words.append(DOMAIN_DICTIONARY[clean])
            else:
                translated_words.append(w)

        return " ".join(translated_words)


# Singleton accessor
_translation_service = TranslationService()


def get_translation_service() -> TranslationService:
    """Singleton getter for TranslationService."""
    return _translation_service
