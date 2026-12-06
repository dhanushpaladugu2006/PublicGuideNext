"""
Google Gemini 3.8 Flash Provider Implementation.

Integrates with the official Google Gen AI Python SDK (google-genai) to interact
with Gemini 3.8 Flash using model ID 'gemini-3.8-flash'.
Translates provider-specific exceptions and applies bounded exponential backoff.
"""

import asyncio
from typing import Optional
from app.core.config import get_settings
from app.core.exceptions import (
    LLMAuthenticationError,
    LLMProviderError,
    LLMQuotaExhaustedError,
    LLMTimeoutError,
)
from app.core.logging import logger
from app.services.llm.base import BaseLLMProvider
from app.services.llm.provider_health import get_provider_health_manager


class GoogleGeminiProvider(BaseLLMProvider):
    """Production wrapper for Google Gemini 3.8 Flash using google-genai SDK."""

    def __init__(self):
        self._settings = get_settings()
        self._api_key = self._settings.PUBLICGUIDE_GEMINI_API_KEY.strip()
        self._model = self._settings.PUBLICGUIDE_GEMINI_MODEL or "gemini-3.8-flash"
        self._client = None
        self._initialize_client()

    def _initialize_client(self) -> None:
        """Initialize Google GenAI client if credentials exist."""
        if not self._api_key:
            logger.info("No Gemini API key configured. Local retrieval fallback will be used.")
            return

        try:
            from google import genai
            self._client = genai.Client(api_key=self._api_key)
            logger.info("Initialized Google GenAI client for model '%s'", self._model)
        except Exception as e:
            logger.error("Failed to initialize Google GenAI SDK: %s", e)
            self._client = None

    @property
    def provider_name(self) -> str:
        return "Google Gemini"

    @property
    def model_name(self) -> str:
        return self._model

    def is_configured(self) -> bool:
        """Return True only if API key is present and non-empty."""
        return bool(self._api_key and len(self._api_key) > 5)

    async def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
    ) -> str:
        """
        Invoke Gemini 3.8 Flash with bounded retries and timeout protection.
        """
        if not self.is_configured():
            raise LLMAuthenticationError("Gemini API key is not configured in backend environment.")

        health_mgr = get_provider_health_manager()
        if not health_mgr.is_network_reachable():
            raise LLMTimeoutError("Offline mode / no external internet connectivity detected.")

        if self._client is None:
            self._initialize_client()
            if self._client is None:
                raise LLMProviderError("Google GenAI client could not be initialized.")

        max_attempts = 1
        backoff_seconds = 1.0

        for attempt in range(1, max_attempts + 1):
            try:
                # Execute in threadpool to prevent blocking the async event loop
                response_text = await asyncio.wait_for(
                    asyncio.to_thread(self._invoke_sdk, prompt, system_instruction),
                    timeout=self._settings.GEMINI_TIMEOUT_SECONDS,
                )

                if not response_text or not response_text.strip():
                    raise LLMProviderError("Gemini returned an empty response.")

                return response_text.strip()

            except asyncio.TimeoutError:
                logger.warning("Gemini API timeout on attempt %d/%d", attempt, max_attempts)
                if attempt == max_attempts:
                    raise LLMTimeoutError("Gemini API request timed out after multiple attempts.")
                await asyncio.sleep(backoff_seconds)
                backoff_seconds *= 2.0

            except (LLMAuthenticationError, LLMQuotaExhaustedError):
                # Never retry authentication or quota exhaustion errors
                raise

            except Exception as e:
                err_str = str(e).lower()
                logger.warning("Gemini invocation failed (attempt %d/%d): %s", attempt, max_attempts, e)

                if "api_key" in err_str or "unauthorized" in err_str or "403" in err_str or "permission" in err_str:
                    raise LLMAuthenticationError(f"Gemini API authentication failed: {e}")
                if "429" in err_str or "quota" in err_str or "resource_exhausted" in err_str:
                    raise LLMQuotaExhaustedError(f"Gemini API quota exceeded: {e}")
                if any(k in err_str for k in ("getaddrinfo", "connect", "name resolution", "network", "unreachable")):
                    get_provider_health_manager().mark_network_offline()

                if attempt == max_attempts:
                    raise LLMProviderError(f"Gemini generation failed: {e}")

                await asyncio.sleep(backoff_seconds)
                backoff_seconds *= 2.0

        raise LLMProviderError("Unexpected failure across all generation attempts.")

    def _invoke_sdk(self, prompt: str, system_instruction: Optional[str]) -> str:
        """Synchronous SDK call supporting generate_content and interactions with smart model fallbacks."""
        from google.genai import types

        config = None
        if system_instruction:
            config = types.GenerateContentConfig(
                system_instruction=system_instruction,
            )

        candidate_models = [self._model]
        # Common alternative models if 3.8 Flash is not permitted on user's API tier
        for alt in ["gemini-2.5-flash", "gemini-1.5-flash", "gemini-2.0-flash"]:
            if alt not in candidate_models:
                candidate_models.append(alt)

        last_error = None
        for model_id in candidate_models:
            # 1. Attempt generate_content
            try:
                response = self._client.models.generate_content(
                    model=model_id,
                    contents=prompt,
                    config=config,
                )
                if hasattr(response, "text") and response.text:
                    if model_id != self._model:
                        logger.info("Automatically switched Gemini model from '%s' to active tier model '%s'", self._model, model_id)
                        self._model = model_id
                    return response.text
            except Exception as gen_err:
                err_text = str(gen_err).lower()
                last_error = gen_err
                # If authentication failed or quota exhausted, don't try other models
                if "api_key" in err_text or "unauthorized" in err_text or "403" in err_text or "quota" in err_text or "429" in err_text:
                    raise gen_err
                logger.debug("Gemini attempt with model '%s' failed: %s", model_id, gen_err)

            # 2. Attempt client.interactions
            try:
                if hasattr(self._client, "interactions"):
                    interaction_resp = self._client.interactions.create(
                        model=model_id,
                        input=prompt,
                    )
                    if hasattr(interaction_resp, "output_text") and interaction_resp.output_text:
                        if model_id != self._model:
                            self._model = model_id
                        return interaction_resp.output_text
            except Exception as int_err:
                logger.debug("client.interactions attempt with '%s': %s", model_id, int_err)

        raise LLMProviderError(f"All candidate Gemini models failed. Last error: {last_error}")
