"""Runtime settings, read from environment variables (see .env.example)."""

import os

from dotenv import load_dotenv

load_dotenv()


def _truthy(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def mock_mode(api_key: str, flag: str | None) -> bool:
    """Mock when explicitly asked, or when there is no key to call the AI with.

    A copied .env with MOCK_LLM=false and no key must still run, so a missing key wins.
    """
    return _truthy(flag) or not api_key


OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()

# MOCK_LLM=true returns canned replies so the frontend team can build without an API key.
MOCK_LLM = mock_mode(OPENAI_API_KEY, os.getenv("MOCK_LLM"))

# OpenAI model used for Sam, the lesson, and scoring.
AI_MODEL = os.getenv("AI_MODEL", "gpt-6-luna")

# Optional reasoning effort for Sam's turns (e.g. "low" for faster voice replies).
# Empty means it isn't sent, because not every model accepts it.
STUDENT_EFFORT = os.getenv("STUDENT_EFFORT", "").strip()

# Live Sam (GPT-Live voice calls). Off by default because calls are billed by the minute.
LIVE_ENABLED = _truthy(os.getenv("LIVE_ENABLED"))
LIVE_MODEL = os.getenv("LIVE_MODEL", "gpt-live-1.2")
LIVE_VOICE = os.getenv("LIVE_VOICE", "marin")
# The hidden checker that listens for mistakes. Worth a smarter model than Sam's.
CHECKER_MODEL = os.getenv("CHECKER_MODEL", "").strip() or AI_MODEL
LIVE_MAX_SECONDS = int(os.getenv("LIVE_MAX_SECONDS", "600"))
# Across everyone, counted in memory, so a restart resets it.
LIVE_MAX_CALLS_PER_DAY = int(os.getenv("LIVE_MAX_CALLS_PER_DAY", "10"))

# Comma-separated list of origins allowed to call the API (the Lovable preview URL, localhost, ...).
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

# After this many teaching turns the student says it feels ready for a quiz.
TURNS_BEFORE_QUIZ = int(os.getenv("TURNS_BEFORE_QUIZ", "4"))
