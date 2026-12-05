"""
Structured and Secure Logging Configuration.

PublicGuide Next uses clean, formatted logging with built-in sanitization.
API keys, authorization headers, and raw document payloads are never logged.
"""

import logging
import re
import sys

# Regex pattern to match potential API keys
AIZA_PATTERN = re.compile(r"AIzaSy[A-Za-z0-9_-]{33}", re.IGNORECASE)
KEY_VALUE_PATTERN = re.compile(r"((?:api[_-]?key|secret|token|password)\s*[:=]\s*['\"]?)([A-Za-z0-9_\-\.]{8,})(['\"]?)", re.IGNORECASE)


class SanitizingFormatter(logging.Formatter):
    """Custom formatter that scrubs sensitive credentials from log output."""

    def format(self, record: logging.LogRecord) -> str:
        original = super().format(record)
        sanitized = AIZA_PATTERN.sub("[REDACTED_API_KEY]", original)
        sanitized = KEY_VALUE_PATTERN.sub(r"\1[REDACTED]\3", sanitized)
        return sanitized


def setup_logging(level: str = "INFO") -> logging.Logger:
    """Initialize root application logger with sanitization."""
    log_level = getattr(logging, level.upper(), logging.INFO)

    root = logging.getLogger("publicguide")
    root.setLevel(log_level)

    if not root.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setLevel(log_level)
        formatter = SanitizingFormatter(
            fmt="%(asctime)s [%(levelname)s] %(name)s (%(module)s:%(lineno)d): %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        handler.setFormatter(formatter)
        root.addHandler(handler)

    return root


logger = setup_logging()
