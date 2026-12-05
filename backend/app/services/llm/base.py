"""
Abstract Base Interface for LLM Providers.

Decouples the application services from provider-specific SDK details,
enabling easy unit testing, mocking, and provider substitution.
"""

from abc import ABC, abstractmethod
from typing import Optional


class BaseLLMProvider(ABC):
    """Abstract interface defining required capabilities of any LLM provider."""

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Name of the provider (e.g. 'Google Gemini')."""
        pass

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Configured model ID (e.g. 'gemini-3.8-flash')."""
        pass

    @abstractmethod
    async def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
    ) -> str:
        """
        Generate a text response given a prompt and optional system instructions.
        Raises domain-specific LLMProviderError on failures.
        """
        pass

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if required API credentials exist."""
        pass
