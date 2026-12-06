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
    # English to Telugu — Core Civic, Welfare, Legal, Digital & Telangana Terms
    "government": "ప్రభుత్వం",
    "scheme": "పథకం",
    "schemes": "పథకాలు",
    "rights": "హక్కులు",
    "right to information": "సమాచార హక్కు",
    "citizen": "పౌరుడు",
    "citizens": "పౌరులు",
    "farmer": "రైతు",
    "farmers": "రైతులు",
    "agriculture": "వ్యవసాయం",
    "pension": "పింఛను",
    "health insurance": "ఆరోగ్య బీమా",
    "health": "ఆరోగ్యం",
    "hospital": "ఆసుపత్రి",
    "police station": "పోలీస్ స్టేషన్",
    "police": "పోలీసు",
    "complaint": "ఫిర్యాదు",
    "grievance": "ఫిర్యాదు / సమస్య",
    "information": "సమాచారం",
    "consumer": "వినియోగదారుడు",
    "education": "విద్య",
    "school": "పాఠశాల",
    "student": "విద్యార్థి",
    "students": "విద్యార్థులు",
    "scholarship": "స్కాలర్‌షిప్ / ఉపకార వేతనం",
    "documents": "పత్రాలు",
    "certificate": "ధృవీకరణ పత్రం",
    "income certificate": "ఆదాయ ధృవీకరణ పత్రం",
    "caste certificate": "కుల ధృవీకరణ పత్రం",
    "residence certificate": "నివాస ధృవీకరణ పత్రం",
    "birth certificate": "జనన ధృవీకరణ పత్రం",
    "ration card": "రేషన్ కార్డు",
    "aadhaar": "ఆధార్",
    "application": "దరఖాస్తు",
    "apply": "దరఖాస్తు చేయండి",
    "eligibility": "అర్హత",
    "eligible": "అర్హులు",
    "benefits": "ప్రయోజనాలు",
    "court": "న్యాయస్థానం / కోర్టు",
    "lawyer": "న్యాయవాది",
    "legal aid": "ఉచిత న్యాయ సహాయం",
    "cybercrime": "సైబర్ నేరం",
    "fraud": "మోసం",
    "bank": "బ్యాంకు",
    "account": "ఖాతా",
    "loan": "రుణం",
    "housing": "గృహ నిర్మాణం / ఇల్లు",
    "electricity": "విద్యుత్ / కరెంట్",
    "water": "తాగునీరు",
    "employment": "ఉపాధి",
    "job": "ఉద్యోగం",
    "women": "మహిళలు",
    "senior citizen": "వయోవృద్ధుడు",
    "child": "బిడ్డ / పిల్లలు",
    "telangana": "తెలంగాణ",
    "meeseva": "మీసేవ",
    "help": "సహాయం",
    "helpline": "హెల్ప్‌లైన్",
    "portal": "పోర్టల్",
    "official": "అధికారిక",
    "free": "ఉచితం",
    "online": "ఆన్‌లైన్",
    "status": "స్థితి",
    "verification": "పరిశీలన / ధృవీకరణ",
    "office": "కార్యాలయం",
    "law": "చట్టం",
    "act": "చట్టం",
    "protection": "రక్షణ",
    "salary": "జీతం",
    "wages": "వేతనాలు",
    "minimum wage": "కనీస వేతనం",
    # Telugu to English
    "ప్రభుత్వం": "government",
    "ప్రభుత్వ": "government",
    "పథకం": "scheme",
    "పథకాలు": "schemes",
    "హక్కులు": "rights",
    "హక్కు": "right",
    "సమాచార హక్కు": "Right to Information",
    "పౌరుడు": "citizen",
    "పౌరులు": "citizens",
    "రైతు": "farmer",
    "రైతులు": "farmers",
    "వ్యవసాయం": "agriculture",
    "పింఛను": "pension",
    "పెన్షన్": "pension",
    "ఆరోగ్యం": "health",
    "ఆరోగ్యశ్రీ": "Aarogyasri",
    "ఆసుపత్రి": "hospital",
    "పోలీస్": "police",
    "ఫిర్యాదు": "complaint",
    "వినియోగదారుడు": "consumer",
    "విద్య": "education",
    "విద్యార్థి": "student",
    "విద్యార్థులు": "students",
    "స్కాలర్‌షిప్": "scholarship",
    "పత్రాలు": "documents",
    "ధృవీకరణ": "verification / certificate",
    "ఆదాయం": "income",
    "కులం": "caste",
    "నివాసం": "residence",
    "రేషన్": "ration",
    "ఆధార్": "Aadhaar",
    "దరఖాస్తు": "application",
    "అర్హత": "eligibility",
    "ప్రయోజనాలు": "benefits",
    "సమాచారం": "information",
    "సహాయం": "assistance",
    "న్యాయవాది": "lawyer",
    "చట్టం": "law / Act",
    "మోసం": "fraud",
    "బ్యాంకు": "bank",
    "రుణం": "loan",
    "ఇల్లు": "house / housing",
    "విద్యుత్": "electricity",
    "ఉద్యోగం": "job / employment",
    "మహిళలు": "women",
    "తెలంగాణ": "Telangana",
    "మీసేవ": "MeeSeva",
    "ఉచితం": "free",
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
