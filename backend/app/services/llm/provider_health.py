"""
Circuit Breaker, Offline Connectivity Monitor, and Health Status for AI Providers.

Guarantees application resilience by tracking provider errors, opening
a circuit breaker during repeated failures, detecting offline environments fast,
and enforcing a cooldown period.
"""

import socket
import time
from datetime import datetime, timezone
from typing import Optional
from app.core.config import get_settings
from app.core.logging import logger
from app.schemas.health import AIProviderHealth


class ProviderHealthManager:
    """Manages failure cooldowns, connectivity detection, and circuit breaker state."""

    def __init__(self):
        self._settings = get_settings()
        self._consecutive_failures: int = 0
        self._circuit_breaker_open: bool = False
        self._last_failure_time: float = 0.0
        self._last_error_message: Optional[str] = None
        self._last_checked_at: Optional[str] = None
        self._last_known_success: bool = False
        self._network_online: Optional[bool] = None
        self._network_cache_ts: float = 0.0
        self._network_cache_ttl: float = 8.0

    def is_network_reachable(self, force: bool = False) -> bool:
        """
        Fast, cached check for external internet reachability so offline presentations
        fall back to local retrieval immediately without waiting on multi-second SDK timeouts.
        """
        if self._settings.PUBLICGUIDE_OFFLINE_MODE:
            return False

        now = time.time()
        if not force and self._network_online is not None and (now - self._network_cache_ts) < self._network_cache_ttl:
            return self._network_online

        try:
            with socket.create_connection(("generativelanguage.googleapis.com", 443), timeout=0.6):
                self._network_online = True
        except OSError:
            self._network_online = False

        self._network_cache_ts = now
        return self._network_online

    def mark_network_offline(self) -> None:
        """Cache immediate offline state after a connection/DNS failure."""
        self._network_online = False
        self._network_cache_ts = time.time()

    def is_call_permitted(self) -> bool:
        """
        Check if a call is allowed. If circuit is open, checks if cooldown expired
        to allow a trial probe (half-open state).
        """
        if not self._circuit_breaker_open:
            return True

        elapsed = time.time() - self._last_failure_time
        if elapsed >= self._settings.CIRCUIT_BREAKER_COOLDOWN_SECONDS:
            logger.info("Circuit breaker cooldown expired; attempting trial probe.")
            return True

        return False

    def get_cooldown_remaining(self) -> int:
        """Return remaining seconds in cooldown period, or 0 if closed."""
        if not self._circuit_breaker_open:
            return 0
        elapsed = time.time() - self._last_failure_time
        remaining = self._settings.CIRCUIT_BREAKER_COOLDOWN_SECONDS - elapsed
        return max(0, int(remaining))

    def record_success(self) -> None:
        """Reset failures and close circuit upon a successful response."""
        self._consecutive_failures = 0
        self._circuit_breaker_open = False
        self._last_error_message = None
        self._last_known_success = True
        self._network_online = True
        self._network_cache_ts = time.time()
        self._last_checked_at = datetime.now(timezone.utc).isoformat()
        logger.debug("AI Provider call succeeded; circuit breaker closed.")

    def record_failure(self, error: Exception) -> None:
        """Increment failure count, update timestamp, and trip circuit if needed."""
        self._consecutive_failures += 1
        self._last_failure_time = time.time()
        self._last_error_message = str(error)
        self._last_known_success = False
        self._last_checked_at = datetime.now(timezone.utc).isoformat()

        if self._consecutive_failures >= self._settings.CIRCUIT_BREAKER_FAILURE_THRESHOLD:
            self._circuit_breaker_open = True
            logger.warning(
                "Circuit breaker tripped OPEN for primary LLM after %d consecutive failures: %s",
                self._consecutive_failures,
                error,
            )
        else:
            logger.warning(
                "AI Provider failure recorded (%d/%d): %s",
                self._consecutive_failures,
                self._settings.CIRCUIT_BREAKER_FAILURE_THRESHOLD,
                error,
            )

    def get_status(self, is_configured: bool, model_name: str) -> AIProviderHealth:
        """Return structured diagnostic status."""
        cooldown_rem = self.get_cooldown_remaining()
        network_ok = self.is_network_reachable()
        is_available = (
            is_configured
            and network_ok
            and not (self._circuit_breaker_open and cooldown_rem > 0)
        )
        err_msg = self._last_error_message
        if is_configured and not network_ok and not err_msg:
            err_msg = "Offline mode / no internet connectivity; Local Knowledge Fallback active."

        return AIProviderHealth(
            provider_name="Google Gemini",
            model_name=model_name,
            is_configured=is_configured,
            is_available=is_available,
            consecutive_failures=self._consecutive_failures,
            circuit_breaker_open=self._circuit_breaker_open and cooldown_rem > 0,
            cooldown_remaining_seconds=cooldown_rem,
            last_error_message=err_msg,
            last_checked_at=self._last_checked_at,
        )


# Global singleton health manager
_health_manager = ProviderHealthManager()


def get_provider_health_manager() -> ProviderHealthManager:
    """Return singleton health manager."""
    return _health_manager
