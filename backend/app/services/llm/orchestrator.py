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
                    f"అధికారిక వెబ్‌సైట్ ({scheme.source_url}) లేదా సమీప గ్రామ/వార్డు సచివాలయం / రైతు భరోసా కేంద్రాన్ని సందర్శించండి.",
                    "మీ ఆధార్ నంబర్ మరియు ప్రాథమిక వివరాలతో పౌర నమోదు (Citizen Registration) పూర్తి చేయండి.",
                    f"అవసరమైన పత్రాలు ({', '.join(scheme.documents_required[:3])}) జతచేసి దరఖాస్తును సమర్పించండి.",
                    "రసీదు రికార్డు (Acknowledgement ID) ను భద్రపరుచుకుని, ఆన్‌లైన్ ద్వారా లేదా మొబైల్ నంబర్ ద్వారా స్థితిని తనిఖీ చేయండి.",
                ]
            else:
                steps = [
                    f"Visit the official portal ({scheme.source_url}) or approach your nearest Common Service Centre (CSC) / Ward Sachivalayam.",
                    "Select the Citizen Application link and enter your Aadhaar-linked verification details.",
                    f"Upload/submit the required documents: {', '.join(scheme.documents_required[:3])}.",
                    "Retain your registration acknowledgement number to track processing, eligibility sanction, and bank credit online.",
                ]

            documents_required = scheme.documents_required
            action_links.append(
                ActionLink(
                    title=f"Official {scheme.title} Portal",
                    url=scheme.source_url,
                    description=f"Submit online application, check beneficiary status, and download guidelines ({scheme.source_name})",
                )
            )

            # Helplines for schemes
            if "kisan" in doc_id or "rythu" in doc_id:
                helplines = [
                    "Kisan Call Centre: 1800-180-1551 (Toll-Free)",
                    "PM-KISAN Helpline: 155261 / 011-24300606",
                ]
            elif "jay" in doc_id or "ayushman" in doc_id:
                helplines = [
                    "National Health Authority Toll-Free: 14555",
                    "Ayushman Bharat Support: 1800-111-565",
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
            elif "fir" in doc_id or "police" in doc_id:
                action_links.extend([
                    ActionLink(
                        title="National Citizen Police Portal (CCTNS)",
                        url="https://digitalpolice.gov.in",
                        description="Report crimes online, check police jurisdiction, and track FIR progress",
                    ),
                    ActionLink(
                        title="National Cyber Crime Reporting Portal",
                        url="https://cybercrime.gov.in",
                        description="Report financial fraud or cyber harassment (Helpline 1930)",
                    ),
                ])
                documents_required = [
                    "Written incident summary with exact date, time, and location",
                    "Identity proof (Aadhaar / Voter ID / Driving License)",
                    "Any physical or digital evidence (Screenshots, transaction slips, witness details)",
                ]
            else:
                action_links.append(
                    ActionLink(
                        title=f"Official {legal.title} Repository",
                        url=legal.source_url,
                        description=f"Statutory provisions and legal text on {legal.source_name}",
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
        is_telugu = language == "te"

        sections: list[str] = []

        if scheme:
            title = scheme.title_te if is_telugu and scheme.title_te else scheme.title
            desc = scheme.short_description_te if is_telugu and scheme.short_description_te else scheme.short_description
            benefits = scheme.benefits_summary_te if is_telugu and scheme.benefits_summary_te else scheme.benefits_summary

            # Section 1: Overview
            sections.append(f"## {title}\n**{'శాఖ/మంత్రిత్వ శాఖ' if is_telugu else 'Ministry'}:** {scheme.ministry} • **{'వర్గం' if is_telugu else 'Category'}:** {scheme.category}")
            sections.append(f"### 📌 {'సంక్షిప్త అవలోకనం' if is_telugu else 'Overview'}\n{desc}")

            # Section 2: Key Benefits
            sections.append(f"### 💡 {'ముఖ్య ప్రయోజనాలు & ఆర్థిక సహాయం' if is_telugu else 'Key Benefits & Financial Assistance'}\n- {benefits}")

            # Section 3: Eligibility
            el = scheme.eligibility
            age_str = f"{el.min_age or 0} to {el.max_age or 100}+ years" if el.min_age or el.max_age else "All ages"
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
                    f"### 📋 Who is Eligible? (Eligibility Criteria)\n"
                    f"- **Age Range:** {age_str}\n"
                    f"- **Target Occupations:** {occ_str}\n"
                    f"- **Income Ceiling:** {inc_str}\n"
                    f"- **Applicable States:** {states_str}"
                )

            # Section 4: Application Procedure
            app_text = scheme.application_process
            if is_telugu:
                sections.append(
                    f"### 🚀 దరఖాస్తు చేసుకునే విధానం (Step-by-Step Procedure)\n"
                    f"1. **పోర్టల్ నమోదు:** అధికారిక వెబ్‌సైట్ ([{scheme.source_name}]({scheme.source_url})) సందర్శించండి లేదా సమీప సచివాలయం/CSC కేంద్రాన్ని సంప్రదించండి.\n"
                    f"2. **దరఖాస్తు సమర్పణ:** {app_text}\n"
                    f"3. **ట్రాకింగ్:** ఆధార్ లేదా రిజిస్ట్రేషన్ నంబర్ ద్వారా దరఖాస్తు స్థితిని ఆన్‌లైన్‌లో తనిఖీ చేసుకోండి."
                )
            else:
                sections.append(
                    f"### 🚀 Step-by-Step Application Procedure\n"
                    f"1. **Access Point:** Visit the official portal ([{scheme.source_name}]({scheme.source_url})) or approach your nearest Common Service Centre (CSC) / Panchayat.\n"
                    f"2. **Form Submission:** {app_text}\n"
                    f"3. **Status Tracking:** Keep your application reference number handy to track approval and direct benefit transfer (DBT) disbursals."
                )

            # Section 5: Documents Required
            if scheme.documents_required:
                docs_list = "\n".join([f"- {d}" for d in scheme.documents_required])
                sections.append(f"### 📑 {'అవసరమైన పత్రాల చెక్‌లిస్ట్' if is_telugu else 'Required Documents Checklist'}\n{docs_list}")

            # Section 6: Official Portal
            sections.append(
                f"### 🔗 {'అధికారిక పోర్టల్ & లింకులు' if is_telugu else 'Official Portals & Action Links'}\n"
                f"- **[{scheme.source_name}]({scheme.source_url})** — Direct online registration, guidelines, and beneficiary status."
            )

        elif legal:
            title = legal.title_te if is_telugu and legal.title_te else legal.title
            summary = legal.summary_te if is_telugu and legal.summary_te else legal.summary
            rights = legal.citizen_rights_te if is_telugu and legal.citizen_rights_te else legal.citizen_rights
            steps = legal.step_by_step_procedure_te if is_telugu and legal.step_by_step_procedure_te else legal.step_by_step_procedure

            sections.append(f"## {title}\n**{'వర్తించే చట్టం' if is_telugu else 'Applicable Act'}:** {legal.applicable_act}")
            sections.append(f"### 📌 {'చట్టపరమైన అవలోకనం' if is_telugu else 'Legal Overview'}\n{summary}")

            # Rights
            if rights:
                rights_list = "\n".join([f"- {r}" for r in rights])
                sections.append(f"### 💡 {'పౌర హక్కులు & చట్టపరమైన రక్షణలు' if is_telugu else 'Citizen Rights & Statutory Protections'}\n{rights_list}")

            # Steps
            if steps:
                steps_list = "\n".join([f"{idx}. {s}" for idx, s in enumerate(steps, 1)])
                sections.append(f"### 🚀 {'హక్కులను పొందే / ఫిర్యాదు చేసే దశలు' if is_telugu else 'Step-by-Step Procedure to Claim Rights / File Complaint'}\n{steps_list}")

            # Helplines
            if legal.helplines_and_remedies:
                hl_list = "\n".join([f"- {h}" for h in legal.helplines_and_remedies])
                sections.append(f"### 🔗 {'అధికారిక హెల్ప్‌లైన్లు & పోర్టల్స్' if is_telugu else 'Official Helplines & Redressal Portals'}\n{hl_list}")

        else:
            title = doc.title_te if is_telugu and doc.title_te else doc.title
            content = doc.content_te if is_telugu and doc.content_te else doc.content
            sections.append(f"## {title}")
            sections.append(f"### 📌 {'సమాచారం' if is_telugu else 'Summary'}\n{content}")
            sections.append(f"### 🔗 {'అధికారిక మూలం' if is_telugu else 'Official Reference'}\n[{doc.source_name}]({doc.source_url})")

        # Mention other related sources
        if len(results) > 1:
            other_titles = []
            for r in results[1:3]:
                t = r.document.title_te if is_telugu and r.document.title_te else r.document.title
                other_titles.append(f"- [{t}]({r.document.source_url}) ({r.document.category})")
            header = "### 📚 సంబంధిత ఇతర పథకాలు / చట్టాలు:" if is_telugu else "### 📚 Related Schemes & Legal Provisions:"
            sections.append(f"{header}\n" + "\n".join(other_titles))

        sections.append("\n*(గమనిక: ఈ సమాధానం లోకల్ నాలెడ్జ్ బేస్ నుండి నేరుగా నిర్మించబడింది)*" if is_telugu else "\n*(Note: This structured response was synthesized directly from the local verified knowledge repository)*")

        return "\n\n".join(sections), ResponseSource.LOCAL_RETRIEVAL

    def _generate_follow_ups(
        self,
        question: str,
        language: str,
        retrieval_results: list[RetrievalResult],
    ) -> list[str]:
        """Generate proactive, context-aware follow-up questions."""
        if language == "te":
            if retrieval_results:
                return [
                    "ఈ పథకానికి ఏ పత్రాలు అవసరం?",
                    "ఆన్‌లైన్‌లో ఎలా దరఖాస్తు చేసుకోవాలి?",
                    "దీనికి ఆదాయ పరిమితి ఎంత?"
                ]
            return [
                "రైతులకు ఉన్న సంక్షేమ పథకాలు ఏమిటి?",
                "ఆయుష్మాన్ భారత్ కార్డ్ ఎలా పొందాలి?",
                "సమాచార హక్కు చట్టం (RTI) కింద ఎలా దరఖాస్తు చేయాలి?"
            ]

        if retrieval_results:
            return [
                "What documents are required to apply?",
                "How do I apply online through the official portal?",
                "What is the income or age eligibility criteria?"
            ]
        return [
            "What benefits are available under PM-KISAN for farmers?",
            "How can I apply for Ayushman Bharat health insurance?",
            "What are my rights when filing an FIR at a police station?"
        ]


# Singleton accessor
_orchestrator_instance: Optional[LLMOrchestrator] = None


def get_llm_orchestrator() -> LLMOrchestrator:
    """Singleton getter for orchestrator."""
    global _orchestrator_instance
    if _orchestrator_instance is None:
        _orchestrator_instance = LLMOrchestrator()
    return _orchestrator_instance
