"""
Secondary Backup LLM Provider Implementation.

Universal OpenAI-compatible client supporting Groq, OpenRouter, Mistral,
or any OpenAI-compatible API. Acts as Tier 2 intelligence when Gemini is
unavailable or unconfigured, before falling back to local BM25 retrieval.
"""

from typing import Optional
import httpx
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


class BackupLLMProvider(BaseLLMProvider):
    """Secondary LLM provider using OpenAI-compatible chat completions API."""

    def __init__(self):
        self._settings = get_settings()
        self._api_key = self._settings.PUBLICGUIDE_BACKUP_LLM_API_KEY.strip()
        self._provider_name = self._settings.PUBLICGUIDE_BACKUP_LLM_PROVIDER
        self._model = self._settings.PUBLICGUIDE_BACKUP_LLM_MODEL
        self._base_url = self._settings.PUBLICGUIDE_BACKUP_LLM_BASE_URL.rstrip("/")

    @property
    def provider_name(self) -> str:
        return self._provider_name

    @property
    def model_name(self) -> str:
        return self._model

    def is_configured(self) -> bool:
        """Return True if backup API key is present."""
        return bool(self._api_key and len(self._api_key) > 5)

    async def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
    ) -> str:
        """Invoke secondary LLM via OpenAI-compatible chat completions."""
        if not self.is_configured():
            raise LLMAuthenticationError(f"{self.provider_name} API key is not configured.")

        health_mgr = get_provider_health_manager()
        if not health_mgr.is_network_reachable():
            raise LLMTimeoutError("Offline mode / no external internet connectivity detected.")

        messages = []
        if system_instruction:
            messages.append({"role": "system", "content": system_instruction})
        messages.append({"role": "user", "content": prompt})

        candidate_models = [self._model]
        for candidate in ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"]:
            if candidate not in candidate_models:
                candidate_models.append(candidate)

        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        url = f"{self._base_url}/chat/completions"

        last_error = None
        async with httpx.AsyncClient(timeout=self._settings.BACKUP_LLM_TIMEOUT_SECONDS) as client:
            for model_id in candidate_models:
                payload = {
                    "model": model_id,
                    "messages": messages,
                    "temperature": 0.2,
                    "max_tokens": 1500,
                }
                try:
                    response = await client.post(url, json=payload, headers=headers)

                    if response.status_code in (401, 403):
                        raise LLMAuthenticationError(f"{self.provider_name} authentication failed: {response.text}")
                    elif response.status_code == 429:
                        raise LLMQuotaExhaustedError(f"{self.provider_name} rate limit or quota exceeded.")
                    elif response.status_code == 404 or "model_not_found" in response.text:
                        logger.warning("%s model '%s' not found, trying candidate models...", self.provider_name, model_id)
                        last_error = response.text
                        continue
                    elif response.status_code != 200:
                        raise LLMProviderError(f"{self.provider_name} returned status {response.status_code}: {response.text}")

                    data = response.json()
                    choices = data.get("choices", [])
                    if not choices:
                        raise LLMProviderError(f"{self.provider_name} returned no response choices.")

                    content = choices[0].get("message", {}).get("content", "").strip()
                    if not content:
                        raise LLMProviderError(f"{self.provider_name} returned empty message text.")

                    if model_id != self._model:
                        logger.info("Backup LLM automatically switched to active model '%s'", model_id)
                        self._model = model_id

                    return content

                except (httpx.ConnectError, httpx.TimeoutException) as conn_err:
                    logger.warning("%s model '%s' network/timeout failure: %s", self.provider_name, model_id, conn_err)
                    if isinstance(conn_err, httpx.ConnectError):
                        get_provider_health_manager().mark_network_offline()
                        break
                    last_error = str(conn_err)
                    continue

        raise LLMProviderError(f"All backup models failed. Last error: {last_error}")

