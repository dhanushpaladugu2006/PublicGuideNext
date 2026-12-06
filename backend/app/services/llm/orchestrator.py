"""
LLM and Fallback Orchestration Engine.

Orchestrates the lifecycle of an inquiry:
1. Lexical retrieval of verified local knowledge.
2. Context grounding and primary LLM generation (Gemini 3.8 Flash).
3. Circuit breaker & failure interception.
4. Seamless fallback to local retrieval synthesis when Gemini is unavailable.
"""

from typing import Optional
from app.core.config import get_settings
from app.core.logging import logger
from app.schemas.chat import ActionLink, ChatMessage, ChatResponse, ProceduralGuide
from app.schemas.common import Language, ResponseSource, SourceReference
from app.services.llm.backup_provider import BackupLLMProvider
from app.services.llm.base import BaseLLMProvider
from app.services.llm.google_provider import GoogleGeminiProvider
from app.services.llm.provider_health import (
    ProviderHealthManager,
    get_provider_health_manager,
)
from app.services.retrieval.search import (
    RetrievalResult,
    RetrievalSearchService,
    get_retrieval_service,
)


class LLMOrchestrator:
    """Core orchestrator managing primary generation (Gemini), backup LLM, and resilient local fallback."""

    def __init__(
        self,
        provider: Optional[BaseLLMProvider] = None,
        backup_provider: Optional[BaseLLMProvider] = None,
        health_manager: Optional[ProviderHealthManager] = None,
        retrieval_service: Optional[RetrievalSearchService] = None,
    ):
        self._settings = get_settings()
        self._provider = provider or GoogleGeminiProvider()
        self._backup_provider = backup_provider or BackupLLMProvider()
        self._health_manager = health_manager or get_provider_health_manager()
        self._retrieval = retrieval_service or get_retrieval_service()

    async def answer_citizen_query(
        self,
        question: str,
        language: Language = Language.EN,
        history: Optional[list[ChatMessage]] = None,
    ) -> ChatResponse:
        """
        Execute grounded citizen inquiry pipeline with multi-tier fallback:
        Tier 1: Google Gemini 3.8 Flash
        Tier 2: Backup LLM (Groq / OpenRouter / OpenAI-compatible)
        Tier 3: Local BM25 Knowledge Synthesis
        """
        history = history or []
        lang_code = language.value

        # 1. Retrieve relevant local knowledge passages for grounding
        retrieval_results = self._retrieval.search(
            query=question,
            language=lang_code,
            top_k=self._settings.MAX_RETRIEVAL_PASSAGES,
        )

        sources: list[SourceReference] = [
            r.to_source_reference(language=lang_code) for r in retrieval_results
        ]

        system_instruction = self._build_system_instruction(language=lang_code)
        prompt = self._construct_prompt(
            question=question,
            language=lang_code,
            sources=retrieval_results,
            history=history,
        )
        follow_ups = self._generate_follow_ups(question, language=lang_code, retrieval_results=retrieval_results)

        # Extract structured procedural guide and action links compartment
        procedural_guide = self._extract_procedural_guide(
            question=question,
            language=lang_code,
            results=retrieval_results,
        )

        # 2. Tier 1: Check and invoke Primary LLM (Google Gemini)
        can_invoke_gemini = (
            self._provider.is_configured()
            and self._health_manager.is_call_permitted()
        )

        if can_invoke_gemini:
            try:
                logger.info("Attempting generation via Tier 1: %s (%s)", self._provider.provider_name, self._provider.model_name)
                generated_text = await self._provider.generate_text(
                    prompt=prompt,
                    system_instruction=system_instruction,
                )

                self._health_manager.record_success()

                return ChatResponse(
                    answer=generated_text,
                    language=language,
                    source_type=ResponseSource.GEMINI,
                    model_used=self._provider.model_name,
                    sources=sources,
                    follow_up_suggestions=follow_ups,
                    procedural_guide=procedural_guide,
                )

            except Exception as e:
                logger.warning(
                    "Primary LLM generation failed (%s). Checking Tier 2 Backup LLM...",
                    e,
                )
                self._health_manager.record_failure(e)

        # 3. Tier 2: Check and invoke Backup LLM (Groq / OpenRouter / Llama)
        if self._backup_provider.is_configured():
            try:
                logger.info("Attempting generation via Tier 2 Backup: %s (%s)", self._backup_provider.provider_name, self._backup_provider.model_name)
                backup_text = await self._backup_provider.generate_text(
                    prompt=prompt,
                    system_instruction=system_instruction,
                )

                return ChatResponse(
                    answer=backup_text,
                    language=language,
                    source_type=ResponseSource.BACKUP_LLM,
                    model_used=f"{self._backup_provider.provider_name} ({self._backup_provider.model_name})",
                    sources=sources,
                    follow_up_suggestions=follow_ups,
                    procedural_guide=procedural_guide,
                )
            except Exception as backup_err:
                logger.warning(
                    "Tier 2 Backup LLM generation failed (%s). Falling back to Tier 3 Local Retrieval...",
                    backup_err,
                )

        # 4. Tier 3: Local Retrieval Fallback (BM25 Knowledge Synthesis)
        logger.info("Generating response using verified Tier 3 local retrieval fallback.")
        fallback_answer, source_type = self._synthesize_local_fallback(
            question=question,
            language=lang_code,
            results=retrieval_results,
        )

        return ChatResponse(
            answer=fallback_answer,
            language=language,
            source_type=source_type,
            model_used=None,
            sources=sources,
            follow_up_suggestions=follow_ups,
            procedural_guide=procedural_guide,
        )

    def _extract_procedural_guide(
        self,
        question: str,
        language: str,
        results: list[RetrievalResult],
    ) -> Optional[ProceduralGuide]:
        """
        Build dedicated procedural action plan, checklist, and direct links compartment
        for inquiries related to government applications, complaints, procedures, and schemes.
        """
        if not results:
            return None

        from app.repositories.knowledge_repository import get_knowledge_repository
        repo = get_knowledge_repository()

        top_res = results[0]
        doc = top_res.document
        doc_id = doc.doc_id

        steps: list[str] = []
        documents_required: list[str] = []
        action_links: list[ActionLink] = []
        helplines: list[str] = []

        is_telugu = language == "te"

        # 1. Government Scheme Processing
        scheme = repo.get_scheme_by_id(doc_id)
        if scheme:
            title = (
                f"Application Procedure & Official Portals: {scheme.title}"
                if not is_telugu
                else f"దరఖాస్తు విధానం & అధికారిక లింకులు: {scheme.title_te or scheme.title}"
            )

            if is_telugu:
                steps = [
                    f"అధికారిక వెబ్‌సైట్ ({scheme.source_url}) లేదా సమీప మీసేవ / CSC కేంద్రాన్ని సందర్శించండి.",
                    f"దరఖాస్తు విధానం: {scheme.application_process}",
                    f"అవసరమైన పత్రాలు ({', '.join(scheme.documents_required[:3])}) జతచేసి సమర్పించండి.",
                    "రసీదు / రిజిస్ట్రేషన్ నంబర్ భద్రపరుచుకుని ఆన్‌లైన్‌లో స్థితిని తనిఖీ చేయండి.",
                ]
            else:
                steps = [
                    f"Visit the official portal ({scheme.source_url}) or approach your nearest Common Service Centre (CSC) / MeeSeva.",
                    scheme.application_process,
                    f"Keep required documents ready: {', '.join(scheme.documents_required[:4])}.",
                    "Retain your registration acknowledgement number to verify approval and benefit status online.",
                ]

            documents_required = scheme.documents_required
            action_links.append(
                ActionLink(
                    title=f"Official {scheme.title} Portal",
                    url=scheme.source_url,
                    description=f"Submit application, check status, and view guidelines ({scheme.source_name})",
                )
            )

            if "kisan" in doc_id or "rythu" in doc_id or "fasal" in doc_id:
                helplines = [
                    "Kisan Call Centre: 1800-180-1551 (Toll-Free)",
                    "PM-KISAN Helpline: 155261 / 011-24300606",
                ]
            elif "jay" in doc_id or "ayushman" in doc_id:
                helplines = [
                    "National Health Authority Toll-Free: 14555",
                    "Ayushman Bharat Support: 1800-111-565",
                ]
            elif "scholarship" in doc_id or "epass" in doc_id or "nmmss" in doc_id:
                helplines = [
                    "National Scholarship Portal Helpdesk: 0120-6619540",
                    "Telangana ePASS Helpline: 040-23390228",
                ]
            elif "telangana" in doc_id:
                helplines = [
                    "Telangana MeeSeva Citizen Helpline: 1100",
                    "Aarogyasri / Health Support: 104",
                ]

        # 2. Legal Resource Processing
        legal = repo.get_legal_resource_by_id(doc_id)
        if legal:
            title = (
                f"Procedural Action Steps & Legal Redressal: {legal.title}"
                if not is_telugu
                else f"చట్టపరమైన దరఖాస్తు / ఫిర్యాదు విధానం: {legal.title_te or legal.title}"
            )
            steps = legal.step_by_step_procedure_te if is_telugu and legal.step_by_step_procedure_te else legal.step_by_step_procedure
            helplines = legal.helplines_and_remedies

            if "rti" in doc_id:
                action_links.extend([
                    ActionLink(
                        title="Submit RTI Application Online",
                        url="https://rtionline.gov.in",
                        description="Central RTI Online Portal (Department of Personnel & Training)",
                    ),
                    ActionLink(
                        title="Central Information Commission (CIC)",
                        url="https://cic.gov.in",
                        description="File and track Second Appeals, complaints, and statutory orders",
                    ),
                ])
                documents_required = [
                    "Drafted RTI Application with specific query points",
                    "Application fee receipt (₹10 online or IPO/DD for Central authorities)",
                    "BPL Ration Card (for fee exemption, if applicable)",
                ]
            elif "consumer" in doc_id:
                action_links.extend([
                    ActionLink(
                        title="E-Daakhil Online Consumer Filing Portal",
                        url="https://edaakhil.nic.in",
                        description="E-file consumer disputes directly from home with District/State Commissions",
                    ),
                    ActionLink(
                        title="National Consumer Helpline (NCH)",
                        url="https://consumerhelpline.gov.in",
                        description="Register instant grievance online or dial toll-free 1915",
                    ),
                ])
                documents_required = [
                    "Purchase bill / Tax invoice or Service contract",
                    "Proof of payment (Bank statement / UPI transaction receipt)",
                    "Written legal notice previously served to vendor or company",
                ]
            elif "fir" in doc_id or "police" in doc_id or "cyber" in doc_id:
                action_links.extend([
                    ActionLink(
                        title="National Cyber Crime Reporting Portal",
                        url="https://cybercrime.gov.in",
                        description="Report UPI/financial fraud or cyber harassment (Helpline 1930)",
                    ),
                    ActionLink(
                        title="Official Statutory Reference",
                        url=legal.source_url,
                        description=f"Authoritative legal text ({legal.source_name})",
                    ),
                ])
                documents_required = [
                    "Written incident summary with exact date, time, and reference IDs",
                    "Identity proof (Aadhaar / Voter ID / Driving License)",
                    "Evidence (Transaction UTR, screenshots, bank statement, or witness details)",
                ]
            else:
                action_links.append(
                    ActionLink(
                        title=f"Official {legal.title} Portal",
                        url=legal.source_url,
                        description=f"Statutory provisions and official guidance ({legal.source_name})",
                    )
                )

        # 3. FAQ, Telangana State Service, or Citizen Procedural Guide Processing
        faq_item = repo.get_faq_by_id(doc_id)
        if faq_item:
            title = (
                f"Citizen Action Checklist: {faq_item.question_te or faq_item.question}"
                if is_telugu
                else f"Citizen Action Checklist: {faq_item.question}"
            )
            steps = (faq_item.steps_te if is_telugu and faq_item.steps_te else faq_item.steps) or []
            documents_required = faq_item.documents_required
            helplines = faq_item.helplines
            action_links.append(
                ActionLink(
                    title=faq_item.source_name,
                    url=faq_item.source_url,
                    description=f"Official portal reference ({faq_item.category})",
                )
            )

        tg_service = repo.get_telangana_service_by_id(doc_id)
        if tg_service:
            title = (
                f"తెలంగాణ సేవా విధానం: {tg_service.title_te or tg_service.title}"
                if is_telugu
                else f"Telangana State Service Procedure: {tg_service.title}"
            )
            steps = tg_service.procedure_te if is_telugu and tg_service.procedure_te else tg_service.procedure
            documents_required = tg_service.documents_required
            helplines = tg_service.helplines
            action_links.append(
                ActionLink(
                    title=tg_service.source_name,
                    url=tg_service.source_url,
                    description=f"{tg_service.department} — Official Telangana State Portal",
                )
            )

        citizen_guide = repo.get_citizen_guide_by_id(doc_id)
        if citizen_guide:
            title = (
                f"దశలవారీ మార్గదర్శి: {citizen_guide.title_te or citizen_guide.title}"
                if is_telugu
                else f"Official Procedure Guide: {citizen_guide.title}"
            )
            steps = citizen_guide.procedure_te if is_telugu and citizen_guide.procedure_te else citizen_guide.procedure
            documents_required = citizen_guide.checklist
            helplines = citizen_guide.helplines
            action_links.append(
                ActionLink(
                    title=citizen_guide.source_name,
                    url=citizen_guide.source_url,
                    description=f"Verified procedure and checklist ({citizen_guide.category})",
                )
            )

        # 3. Add General Grievance Portal for complaint-related queries
        q_lower = question.lower()
        if any(w in q_lower for w in ["grievance", "complaint", "portal", "ఫిర్యాదు", "సమస్య"]):
            action_links.append(
                ActionLink(
                    title="CPGRAMS Central Public Grievance Redressal",
                    url="https://pgportal.gov.in",
                    description="Official Government of India portal for filing grievances against any ministry or department",
                )
            )

        if not steps and not action_links:
            return None

        return ProceduralGuide(
            has_procedure=True,
            title=title if 'title' in locals() else ("Action Steps & Direct Portals" if not is_telugu else "దరఖాస్తు & ఫిర్యాదు విధానం"),
            steps=steps,
            documents_required=documents_required,
            action_links=action_links,
            helplines=helplines,
        )

    def _build_system_instruction(self, language: str) -> str:
        """Create strict grounding and structured presentation instruction."""
        if language == "te":
            return (
                "మీరు పబ్లిక్‌గైడ్ నెక్స్ట్ (PublicGuide Next) అనే భారతీయ పౌర సహాయ వేదికకు చెందిన అధీకృత AI సహాయకులు. "
                "సామాన్య పౌరులకు సులభంగా అర్థమయ్యే రీతిలో సమాధానం ఇవ్వండి. పొడవైన గజిబిజి పేరాగ్రాఫ్‌లు రాయవద్దు. "
                "సమాధానాన్ని క్రింది స్పష్టమైన శీర్షికలతో పాయింట్ల రూపంలో అమర్చండి:\n"
                "### 📌 సంక్షిప్త వివరణ (Overview) - 1 లేదా 2 సూటి వాక్యాలు\n"
                "### 💡 ముఖ్య ప్రయోజనాలు & హక్కులు (Key Benefits) - బోల్డ్ బుల్లెట్ పాయింట్లు\n"
                "### 📋 అర్హత ప్రమాణాలు (Eligibility) - స్పష్టమైన నిబంధనలు\n"
                "### 🚀 దరఖాస్తు / ఫిర్యాదు విధానం (Step-by-Step Procedure) - 1, 2, 3 దశల రూపంలో\n"
                "### 📑 అవసరమైన పత్రాల జాబితా (Documents Required) - చెక్‌లిస్ట్\n"
                "### 🔗 అధికారిక పోర్టల్స్ & హెల్ప్‌లైన్లు (Official Links & Helplines) - స్పష్టమైన లింకులు\n"
                "ఊహాజనిత సమాచారం ఇవ్వవద్దు. అందించిన అధికారిక ఆధారాలపై మాత్రమే ఆధారపడండి."
            )
        return (
            "You are PublicGuide Next, an authoritative citizen-services AI assistant for India. "
            "Help citizens understand government welfare schemes, statutory rights, public services, and complaint procedures. "
            "Never write dense, unbroken walls of text. Format every response into clean, highly readable sections using these EXACT headings:\n"
            "### 📌 Overview\n"
            "(1-2 direct, plain-language sentences answering the citizen's inquiry)\n\n"
            "### 💡 Key Benefits & Entitlements\n"
            "(Bulleted points with bold keywords explaining exact financial aid, subsidies, or legal rights)\n\n"
            "### 📋 Who is Eligible?\n"
            "(Clear age, income, state, and category criteria)\n\n"
            "### 🚀 Step-by-Step Procedure (How to Apply or File Complaint)\n"
            "(Numbered 1, 2, 3 actionable steps explaining where to go, what form to fill, and how to track)\n\n"
            "### 📑 Required Documents Checklist\n"
            "(Bulleted checklist of necessary proofs like Aadhaar, Land records, or Invoices)\n\n"
            "### 🔗 Official Portals & Helplines\n"
            "(Clear markdown links with portal names and helpline numbers)\n\n"
            "Strictly ground all answers in the provided verified context. Never invent benefits, fees, or deadlines."
        )

    def _construct_prompt(
        self,
        question: str,
        language: str,
        sources: list[RetrievalResult],
        history: list[ChatMessage],
    ) -> str:
        """Format the RAG prompt with context passages and conversation history."""
        context_blocks: list[str] = []
        for idx, res in enumerate(sources, 1):
            doc = res.document
            title = doc.title_te if language == "te" and doc.title_te else doc.title
            content = doc.content_te if language == "te" and doc.content_te else doc.content
            context_blocks.append(
                f"[Source {idx}] Title: {title}\nCategory: {doc.category}\nOfficial Portal: {doc.source_url}\nDetails: {content}"
            )

        context_str = "\n\n".join(context_blocks) if context_blocks else "No local reference passages found for this specific query."

        # Format recent history if present
        history_str = ""
        if history:
            turns = [f"{m.role.capitalize()}: {m.content}" for m in history[-3:]]
            history_str = "Recent Conversation History:\n" + "\n".join(turns) + "\n\n"

        target_lang_str = "Telugu (తెలుగు)" if language == "te" else "English"

        return (
            f"{history_str}"
            f"VERIFIED OFFICIAL CONTEXT:\n{context_str}\n\n"
            f"CITIZEN QUESTION:\n{question}\n\n"
            f"INSTRUCTION:\n"
            f"Please answer the citizen's question in {target_lang_str} using the structured sections: "
            f"### 📌 Overview, ### 💡 Key Benefits & Entitlements, ### 📋 Who is Eligible?, "
            f"### 🚀 Step-by-Step Procedure, ### 📑 Required Documents Checklist, and ### 🔗 Official Portals & Helplines. "
            f"Ensure every step and link is clear, structured, and easy for a common citizen to understand."
        )

    def _synthesize_local_fallback(
        self,
        question: str,
        language: str,
        results: list[RetrievalResult],
    ) -> tuple[str, ResponseSource]:
        """
        Synthesize answer deterministically from verified local passages without external LLM,
        formatted into clean, readable citizen sections.
        """
        if not results:
            if language == "te":
                msg = (
                    "### 📌 శోధన ఫలితం\n"
                    "క్షమించండి, మీ ప్రశ్నకు సరిపోయే నిర్దిష్ట ప్రభుత్వ పథకం లేదా చట్టపరమైన సమాచారం మా స్థానిక డేటాబేస్‌లో కనుగొనబడలేదు.\n\n"
                    "### 🔗 అధికారిక జాతీయ పోర్టల్స్:\n"
                    "- [జాతీయ సేవల పోర్టల్ (National Services Portal)](https://services.india.gov.in) — కేంద్ర, రాష్ట్ర పథకాలు మరియు దరఖాస్తులు\n"
                    "- [ఇండియా కోడ్ (India Code)](https://www.indiacode.nic.in) — భారతీయ చట్టాలు మరియు న్యాయపరమైన హక్కులు\n"
                    "- [CPGRAMS పౌర సమస్యల పరిష్కార పోర్టల్](https://pgportal.gov.in) — ప్రభుత్వ శాఖలపై ఆన్‌లైన్ ఫిర్యాదులు"
                )
            else:
                msg = (
                    "### 📌 Search Result\n"
                    "We could not find an exact verified scheme or legal entitlement matching your query in the local knowledge base.\n\n"
                    "### 🔗 Official National Portals for Public Services:\n"
                    "- [National Government Services Portal](https://services.india.gov.in) — Comprehensive central & state welfare directory\n"
                    "- [India Code Legislative Repository](https://www.indiacode.nic.in) — Authentic digital repository of Indian statutory laws\n"
                    "- [CPGRAMS Central Public Grievance Portal](https://pgportal.gov.in) — File grievances directly with ministries and departments"
                )
            return msg, ResponseSource.NONE

        from app.repositories.knowledge_repository import get_knowledge_repository
        repo = get_knowledge_repository()

        top_res = results[0]
        doc = top_res.document
        doc_id = doc.doc_id

        scheme = repo.get_scheme_by_id(doc_id)
        legal = repo.get_legal_resource_by_id(doc_id)
        faq_item = repo.get_faq_by_id(doc_id)
        tg_service = repo.get_telangana_service_by_id(doc_id)
        citizen_guide = repo.get_citizen_guide_by_id(doc_id)
        is_telugu = language == "te"

        sections: list[str] = []

        if scheme:
            title = scheme.title_te if is_telugu and scheme.title_te else scheme.title
            desc = scheme.short_description_te if is_telugu and scheme.short_description_te else scheme.short_description
            benefits = scheme.benefits_summary_te if is_telugu and scheme.benefits_summary_te else scheme.benefits_summary

            sections.append(
                f"## {title}\n"
                f"**{'శాఖ' if is_telugu else 'Ministry/Dept'}:** {scheme.ministry} • "
                f"**{'స్థాయి' if is_telugu else 'Level'}:** {scheme.government_level} • "
                f"**{'వర్గం' if is_telugu else 'Category'}:** {scheme.category}"
            )
            sections.append(f"### 📌 {'సంక్షిప్త అవలోకనం' if is_telugu else 'Overview'}\n{desc}")
            sections.append(f"### 💡 {'ముఖ్య ప్రయోజనాలు & ఆర్థిక సహాయం' if is_telugu else 'Key Benefits & Entitlements'}\n- {benefits}")

            el = scheme.eligibility
            age_str = f"{el.min_age or 0} to {el.max_age or 'any'} years" if el.min_age or el.max_age else "All ages"
            inc_str = f"Up to ₹{el.max_annual_income:,}" if el.max_annual_income else "No specific income cap"
            occ_str = ", ".join(el.occupations) if el.occupations else "All occupations"
            states_str = ", ".join(el.states) if el.states else "All India"

            if is_telugu:
                sections.append(
                    f"### 📋 అర్హత ప్రమాణాలు (Eligibility Criteria)\n"
                    f"- **వయస్సు:** {age_str}\n"
                    f"- **వృత్తి/వర్గం:** {occ_str}\n"
                    f"- **ఆదాయ పరిమితి:** {inc_str}\n"
                    f"- **వర్తించే ప్రాంతాలు:** {states_str}"
                )
            else:
                sections.append(
                    f"### 📋 Who is Eligible?\n"
                    f"- **Age Range:** {age_str}\n"
                    f"- **Target Occupations:** {occ_str}\n"
                    f"- **Income Ceiling:** {inc_str}\n"
                    f"- **Applicable States:** {states_str}"
                )

            conds = scheme.important_conditions_te if is_telugu and scheme.important_conditions_te else scheme.important_conditions
            if conds:
                cond_list = "\n".join(f"- {c}" for c in conds)
                sections.append(f"### ⚠️ {'ముఖ్య నిబంధనలు & మినహాయింపులు' if is_telugu else 'Important Conditions & Exclusions'}\n{cond_list}")

            app_text = scheme.application_process
            if is_telugu:
                sections.append(
                    f"### 🚀 దరఖాస్తు చేసుకునే విధానం\n"
                    f"1. **పోర్టల్ నమోదు:** అధికారిక వెబ్‌సైట్ ([{scheme.source_name}]({scheme.source_url})) లేదా సమీప మీసేవ/CSC కేంద్రాన్ని సంప్రదించండి.\n"
                    f"2. **దరఖాస్తు విధానం:** {app_text}\n"
                    f"3. **ట్రాకింగ్:** రసీదు/రిజిస్ట్రేషన్ నంబర్ ద్వారా ఆన్‌లైన్‌లో స్థితిని తనిఖీ చేసుకోండి."
                )
            else:
                sections.append(
                    f"### 🚀 How to Apply (Step-by-Step)\n"
                    f"1. **Access Point:** Visit the official portal ([{scheme.source_name}]({scheme.source_url})) or your nearest CSC / MeeSeva centre.\n"
                    f"2. **Application Submission:** {app_text}\n"
                    f"3. **Status Tracking:** Save your acknowledgement ID to track approval and DBT status online."
                )

            if scheme.documents_required:
                docs_list = "\n".join(f"- {d}" for d in scheme.documents_required)
                sections.append(f"### 📑 {'అవసరమైన పత్రాల జాబితా' if is_telugu else 'Required Documents'}\n{docs_list}")

            sections.append(
                f"### 🔗 {'అధికారిక మూలం' if is_telugu else 'Official Source'}\n"
                f"- **[{scheme.source_name}]({scheme.source_url})** (Last verified: {scheme.last_verified_at})"
            )

        elif legal:
            title = legal.title_te if is_telugu and legal.title_te else legal.title
            summary = legal.summary_te if is_telugu and legal.summary_te else legal.summary
            rights = legal.citizen_rights_te if is_telugu and legal.citizen_rights_te else legal.citizen_rights
            steps = legal.step_by_step_procedure_te if is_telugu and legal.step_by_step_procedure_te else legal.step_by_step_procedure
            limits = legal.limitations_te if is_telugu and legal.limitations_te else legal.limitations

            sections.append(f"## {title}\n**{'వర్తించే చట్టం' if is_telugu else 'Applicable Law / Provision'}:** {legal.applicable_act}")
            sections.append(f"### 📌 {'చట్టపరమైన వివరణ' if is_telugu else 'Legal Overview'}\n{summary}")

            if rights:
                rights_list = "\n".join(f"- {r}" for r in rights)
                sections.append(f"### 💡 {'పౌరుల హక్కులు & రక్షణలు' if is_telugu else 'Citizen Rights & Protections'}\n{rights_list}")

            if steps:
                steps_list = "\n".join(f"{idx}. {s}" for idx, s in enumerate(steps, 1))
                sections.append(f"### 🚀 {'హక్కులు పొందే / ఫిర్యాదు చేసే విధానం' if is_telugu else 'Important Procedures'}\n{steps_list}")

            if limits:
                lim_list = "\n".join(f"- {l}" for l in limits)
                sections.append(f"### ⚠️ {'వర్తించే పరిమితులు' if is_telugu else 'Applicable Limitations'}\n{lim_list}")

            if legal.helplines_and_remedies:
                hl_list = "\n".join(f"- {h}" for h in legal.helplines_and_remedies)
                sections.append(f"### 🔗 {'అధికారిక సహాయ కేంద్రాలు & లింకులు' if is_telugu else 'Where to Seek Assistance & Official Links'}\n{hl_list}\n- **[{legal.source_name}]({legal.source_url})** (Last verified: {legal.last_verified_at})")

        elif tg_service:
            title = tg_service.title_te if is_telugu and tg_service.title_te else tg_service.title
            summary = tg_service.summary_te if is_telugu and tg_service.summary_te else tg_service.summary
            scope = tg_service.eligibility_or_scope_te if is_telugu and tg_service.eligibility_or_scope_te else tg_service.eligibility_or_scope
            steps = tg_service.procedure_te if is_telugu and tg_service.procedure_te else tg_service.procedure
            fees = tg_service.fees_and_timeline_te if is_telugu and tg_service.fees_and_timeline_te else tg_service.fees_and_timeline

            sections.append(
                f"## {title}\n"
                f"**{'విభాగం' if is_telugu else 'Department'}:** {tg_service.department} • "
                f"**{'స్థాయి' if is_telugu else 'Government Level'}:** {tg_service.government_level}"
            )
            sections.append(f"### 📌 {'ప్రత్యక్ష సమాచారం' if is_telugu else 'Direct Answer & Overview'}\n{summary}")
            sections.append(f"### 📋 {'ఎవరు దరఖాస్తు చేయవచ్చు?' if is_telugu else 'Eligibility & Scope'}\n{scope}")

            if fees:
                sections.append(f"### 💡 {'రుసుము & కాలపరిమితి' if is_telugu else 'Fees & Processing Timeline'}\n- {fees}")

            if steps:
                steps_list = "\n".join(f"{idx}. {s}" for idx, s in enumerate(steps, 1))
                sections.append(f"### 🚀 {'దరఖాస్తు విధానం' if is_telugu else 'How to Apply (Step-by-Step)'}\n{steps_list}")

            if tg_service.documents_required:
                docs_list = "\n".join(f"- {d}" for d in tg_service.documents_required)
                sections.append(f"### 📑 {'అవసరమైన పత్రాలు' if is_telugu else 'Required Documents'}\n{docs_list}")

            hl_lines = [f"- {h}" for h in tg_service.helplines]
            hl_lines.append(f"- **[{tg_service.source_name}]({tg_service.source_url})** (Last verified: {tg_service.last_verified_at})")
            sections.append(f"### 🔗 {'అధికారిక పోర్టల్ & హెల్ప్‌లైన్లు' if is_telugu else 'Official Telangana Portal & Helplines'}\n" + "\n".join(hl_lines))

        elif faq_item:
            title = faq_item.question_te if is_telugu and faq_item.question_te else faq_item.question
            ans = faq_item.answer_te if is_telugu and faq_item.answer_te else faq_item.answer
            steps = faq_item.steps_te if is_telugu and faq_item.steps_te else faq_item.steps
            conds = faq_item.important_conditions_te if is_telugu and faq_item.important_conditions_te else faq_item.important_conditions

            sections.append(f"## {title}\n**{'వర్గం' if is_telugu else 'Category'}:** {faq_item.category} • **{'స్థాయి' if is_telugu else 'Jurisdiction'}:** {faq_item.government_level}")
            sections.append(f"### 📌 {'ప్రత్యక్ష సమాధానం' if is_telugu else 'Direct Answer'}\n{ans}")

            if steps:
                steps_list = "\n".join(f"{idx}. {s}" for idx, s in enumerate(steps, 1))
                sections.append(f"### 🚀 {'దశలవారీ విధానం' if is_telugu else 'Step-by-Step Procedure'}\n{steps_list}")

            if faq_item.documents_required:
                docs_list = "\n".join(f"- {d}" for d in faq_item.documents_required)
                sections.append(f"### 📑 {'అవసరమైన పత్రాలు' if is_telugu else 'Required Documents'}\n{docs_list}")

            if conds:
                cond_list = "\n".join(f"- {c}" for c in conds)
                sections.append(f"### ⚠️ {'ముఖ్య సూచనలు' if is_telugu else 'Important Conditions'}\n{cond_list}")

            hl_lines = [f"- {h}" for h in faq_item.helplines]
            hl_lines.append(f"- **[{faq_item.source_name}]({faq_item.source_url})** (Last verified: {faq_item.last_verified_at})")
            sections.append(f"### 🔗 {'అధికారిక మూలం & హెల్ప్‌లైన్లు' if is_telugu else 'Official Source & Helplines'}\n" + "\n".join(hl_lines))

        elif citizen_guide:
            title = citizen_guide.title_te if is_telugu and citizen_guide.title_te else citizen_guide.title
            summary = citizen_guide.summary_te if is_telugu and citizen_guide.summary_te else citizen_guide.summary
            kps = citizen_guide.key_points_te if is_telugu and citizen_guide.key_points_te else citizen_guide.key_points
            steps = citizen_guide.procedure_te if is_telugu and citizen_guide.procedure_te else citizen_guide.procedure

            sections.append(f"## {title}\n**{'వర్గం' if is_telugu else 'Category'}:** {citizen_guide.category}")
            sections.append(f"### 📌 {'అవలోకనం' if is_telugu else 'Overview'}\n{summary}")
            if kps:
                sections.append(f"### 💡 {'ముఖ్య అంశాలు' if is_telugu else 'Key Guidelines'}\n" + "\n".join(f"- {k}" for k in kps))
            if citizen_guide.checklist:
                sections.append(f"### 📑 {'అవసరమైన పత్రాల చెక్‌లిస్ట్' if is_telugu else 'Required Checklist'}\n" + "\n".join(f"- {c}" for c in citizen_guide.checklist))
            if steps:
                sections.append(f"### 🚀 {'విధానం' if is_telugu else 'Step-by-Step Procedure'}\n" + "\n".join(f"{i}. {s}" for i, s in enumerate(steps, 1)))
            hl_lines = [f"- {h}" for h in citizen_guide.helplines]
            hl_lines.append(f"- **[{citizen_guide.source_name}]({citizen_guide.source_url})** (Last verified: {citizen_guide.last_verified_at})")
            sections.append(f"### 🔗 {'అధికారిక మూలం' if is_telugu else 'Official Reference'}\n" + "\n".join(hl_lines))

        else:
            title = doc.title_te if is_telugu and doc.title_te else doc.title
            content = doc.content_te if is_telugu and doc.content_te else doc.content
            sections.append(f"## {title}")
            sections.append(f"### 📌 {'సమాచారం' if is_telugu else 'Summary'}\n{content}")
            sections.append(f"### 🔗 {'అధికారిక మూలం' if is_telugu else 'Official Reference'}\n[{doc.source_name}]({doc.source_url})")

        # Mention complementary related local records
        if len(results) > 1:
            other_titles = []
            for r in results[1:4]:
                t = r.document.title_te if is_telugu and r.document.title_te else r.document.title
                other_titles.append(f"- [{t}]({r.document.source_url}) ({r.document.category} · {r.document.government_level})")
            header = "### 📚 సంబంధిత స్థానిక రికార్డులు & పథకాలు:" if is_telugu else "### 📚 Related Verified Schemes, FAQs & Guides:"
            sections.append(f"{header}\n" + "\n".join(other_titles))

        if is_telugu:
            sections.append(
                f"\n*(ఆఫ్‌లైన్ లోకల్ నాలెడ్జ్ మోడ్: స్థానికంగా నిల్వ చేసిన అధికారిక సమాచారం నుండి నేరుగా రూపొందించబడింది · చివరి పరిశీలన: {doc.last_verified_at}. "
                "ఈ సమాధానం అవగాహన కోసం మాత్రమే — దరఖాస్తు సమర్పించబడిందని లేదా ఆమోదించబడిందని భావించవద్దు; తాజా నిబంధనలకు అధికారిక పోర్టల్ చూడండి.)*"
            )
        else:
            sections.append(
                f"\n*(Offline Local Knowledge Mode: Synthesized directly from locally indexed official records · Last verified: {doc.last_verified_at}. "
                "This guidance is informational only and does not submit or approve any application — confirm live deadlines/rules on the official portal when online.)*"
            )

        return "\n\n".join(sections), ResponseSource.LOCAL_RETRIEVAL

    def _generate_follow_ups(
        self,
        question: str,
        language: str,
        retrieval_results: list[RetrievalResult],
    ) -> list[str]:
        """Generate proactive, context-aware follow-up questions in EN or TE."""
        is_te = language == "te"
        if not retrieval_results:
            return (
                [
                    "రైతులకు ప్రభుత్వం అందించే పథకాలు ఏమిటి?",
                    "సమాచార హక్కు చట్టం (RTI) అంటే ఏమిటి?",
                    "తెలంగాణలో ఆదాయ ధృవీకరణ పత్రం ఎలా పొందాలి?",
                ]
                if is_te
                else [
                    "What is PM-KISAN and who is eligible?",
                    "What government scholarships are available for students?",
                    "How can I apply for an income certificate in Telangana?",
                ]
            )

        top_doc = retrieval_results[0].document
        cat = top_doc.category.lower()
        doc_id = top_doc.doc_id.lower()

        if "cyber" in cat or "upi" in doc_id or "fraud" in cat or "banking" in cat:
            return (
                [
                    "సైబర్ మోసంలో 1930 కు ఫిర్యాదు చేసిన తర్వాత డబ్బు తిరిగి ఎలా వస్తుంది?",
                    "అనుమానాస్పద లింక్ క్లిక్ చేసిన వెంటనే ఏమి చేయాలి?",
                    "బ్యాంకు 30 రోజుల్లో స్పందించకపోతే RBI అంబుడ్స్‌మన్‌కు ఎలా ఫిర్యాదు చేయాలి?",
                ]
                if is_te
                else [
                    "What evidence should I preserve for a cybercrime or UPI fraud report?",
                    "What should a citizen do immediately after clicking a suspicious link?",
                    "How do I escalate an unresolved bank complaint to the RBI Ombudsman?",
                ]
            )
        if "telangana" in cat or "tg-" in doc_id:
            return (
                [
                    "తెలంగాణలో కుల ధృవీకరణ పత్రానికి ఏ పత్రాలు అవసరం?",
                    "తెలంగాణ రేషన్ కార్డు (EPDS) స్టేటస్ ఎలా చెక్ చేయాలి?",
                    "తెలంగాణ చేయూత పింఛను మరియు రాజీవ్ ఆరోగ్యశ్రీ వివరాలు ఏమిటి?",
                ]
                if is_te
                else [
                    "How do I apply for a Caste Certificate via Telangana MeeSeva?",
                    "How do I check my Telangana Ration Card / FSC status on EPDS?",
                    "What are Telangana Cheyutha Pension and Rajiv Aarogyasri benefits?",
                ]
            )
        if "education" in cat or "scholarship" in doc_id:
            return (
                [
                    "స్కాలర్‌షిప్ దరఖాస్తుకు ఏ పత్రాలు అవసరం?",
                    "తెలంగాణ ePASS స్కాలర్‌షిప్‌కు ఎలా దరఖాస్తు చేయాలి?",
                    "స్కాలర్‌షిప్ పేమెంట్ స్టేటస్ ఎలా చెక్ చేయాలి?",
                ]
                if is_te
                else [
                    "What documents are commonly required for scholarships?",
                    "How do students apply for Telangana ePASS scholarships?",
                    "How do I check scholarship DBT payment status on PFMS?",
                ]
            )
        if "consumer" in cat:
            return (
                [
                    "వినియోగదారుల ఫిర్యాదు కోసం ఏ ఆధారాలు భద్రపరచాలి?",
                    "నేషనల్ కన్స్యూమర్ హెల్ప్‌లైన్ (1915) లో ఎలా ఫిర్యాదు చేయాలి?",
                    "లాయర్ లేకుండా E-Daakhil లో కేసు వేయవచ్చా?",
                ]
                if is_te
                else [
                    "What evidence should a consumer preserve before filing a complaint?",
                    "How do I contact the National Consumer Helpline (1915)?",
                    "Do I need a lawyer to file a case on E-Daakhil?",
                ]
            )
        if "agriculture" in cat or "kisan" in doc_id:
            return (
                [
                    "పీఎం కిసాన్ eKYC ని ఎలా పూర్తి చేయాలి?",
                    "పీఎం కిసాన్ పేమెంట్ స్టేటస్ ఎలా చెక్ చేయాలి?",
                    "రైతులకు కిసాన్ క్రెడిట్ కార్డ్ & ఫసల్ బీమా వివరాలు ఏమిటి?",
                ]
                if is_te
                else [
                    "How do I complete PM-KISAN eKYC?",
                    "How do I check my PM-KISAN payment status?",
                    "How do farmers get crop insurance under PMFBY or a KCC loan?",
                ]
            )
        return (
            [
                "దీనికి అవసరమైన పత్రాలు ఏమిటి?",
                "ఉచిత న్యాయ సహాయం (NALSA 15100) ఎవరికి లభిస్తుంది?",
                "సమాచార హక్కు చట్టం (RTI) కింద ఎలా దరఖాస్తు చేయాలి?",
            ]
            if is_te
            else [
                "What documents are required to apply or file a request?",
                "Who is eligible for free legal aid under NALSA?",
                "How do I file a complaint on CPGRAMS for delayed public services?",
            ]
        )


# Singleton accessor
_orchestrator_instance: Optional[LLMOrchestrator] = None


def get_llm_orchestrator() -> LLMOrchestrator:
    """Singleton getter for orchestrator."""
    global _orchestrator_instance
    if _orchestrator_instance is None:
        _orchestrator_instance = LLMOrchestrator()
    return _orchestrator_instance
