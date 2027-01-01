"""Live Sam: a full-duplex voice call (GPT-Live) plus a hidden checker that catches mistakes.

The browser talks to OpenAI directly over WebRTC. The backend only opens the call, so the API
key never leaves the server, and runs the checker on the running transcript. When the checker
finds a mistake, the browser passes its instruction to Sam, who cuts in with a question.

Why two models: Sam has to sound like he knows nothing, which makes him agreeable. The checker
has no character to keep, so it can be strict.
"""

import hashlib
import logging
import re
import threading
from datetime import date, datetime, timezone

import openai
from pydantic import BaseModel, Field

from . import config, prompts, tutor
from .schemas import LiveLine, Nudge, Session, Turn

log = logging.getLogger("tutor.live")

# The browser may only do these over the data channel. Everything else is set here, server-side.
ALLOWED_CLIENT_EVENTS = ["session.instructions.append", "session.close"]
ALLOWED_SERVER_EVENTS = [
    "session.started",
    "session.input_transcript.delta",
    "session.output_transcript.delta",
    "session.instructions.appended",
    "session.usage.updated",
    "session.closed",
    "error",
]


class Finding(BaseModel):
    """What the checker returns."""

    has_mistake: bool = Field(..., description="True only for a clear factual error or self-contradiction.")
    quote: str = Field(..., description="The user's exact words that are wrong. Empty if has_mistake is false.")
    problem: str = Field(..., description="One sentence on what is wrong. Empty if has_mistake is false.")


class DailyLimit(tutor.AIUnavailable):
    """Too many live calls today."""


_lock = threading.Lock()
_calls: dict[date, int] = {}


def reset_limit() -> None:
    """Forget today's calls. Used by the tests."""
    with _lock:
        _calls.clear()


def _take_call() -> date:
    today = datetime.now(timezone.utc).date()
    with _lock:
        used = _calls.get(today, 0)
        if used >= config.LIVE_MAX_CALLS_PER_DAY:
            raise DailyLimit("Live Sam has reached today's limit. Try again tomorrow, or teach by text.")
        _calls.clear()  # only today matters
        _calls[today] = used + 1
    return today


def _refund_call(day: date) -> None:
    with _lock:
        if _calls.get(day):
            _calls[day] -= 1


def available() -> bool:
    return config.LIVE_ENABLED and not config.MOCK_LLM


def call_config(session: Session) -> dict:
    """The GPT-Live session settings for this study session."""
    instructions = prompts.LIVE_SYSTEM.format(
        persona=prompts.persona_prompt(session.persona, session.personality, session.level),
        topic=session.topic,
    )
    return {
        "model": config.LIVE_MODEL,
        "instructions": instructions,
        # "low" gives people time to think. Cutting in on mistakes comes from the checker instead.
        "speech_eagerness": "low",
        "audio": {"output": {"voice": config.LIVE_VOICE}},
        "input": [
            {
                "type": "message",
                "role": "developer",
                "content": [{"type": "input_text", "text": prompts.LIVE_GREETING.format(topic=session.topic)}],
            }
        ],
        "client": {
            "data_channel": {
                "allowed_client_events": ALLOWED_CLIENT_EVENTS,
                "allowed_server_events": [{"type": name} for name in ALLOWED_SERVER_EVENTS],
            }
        },
        "safety_identifier": hashlib.sha256(session.session_id.encode()).hexdigest()[:32],
        "store": False,
    }


def _hang_up(live_id: str) -> None:
    """Backstop for a browser that never ends its call. Usually the call is already over."""
    try:
        tutor.client().live.sessions.hangup(live_id)
    except openai.OpenAIError as exc:
        log.info("Hang up after the time limit: %r", exc)


def open_call(session: Session, sdp: str) -> str:
    """Trade the browser's WebRTC offer for OpenAI's answer."""
    day = _take_call()
    try:
        created = tutor.client().live.create(
            session=call_config(session), transport={"type": "webrtc", "sdp": sdp}
        )
    except (openai.NotFoundError, openai.PermissionDeniedError) as exc:
        _refund_call(day)
        raise tutor.AIUnavailable(f"This OpenAI key can't use {config.LIVE_MODEL}. Check LIVE_MODEL.") from exc
    except Exception:
        _refund_call(day)
        raise
    # A little later than the browser's own limit, so the browser normally ends it first.
    timer = threading.Timer(config.LIVE_MAX_SECONDS + 15, _hang_up, [created.session.id])
    timer.daemon = True
    timer.start()
    return created.transport.sdp


def save_transcript(session: Session, lines: list[LiveLine]) -> None:
    """Replace the transcript with the call so far, so the normal scoring works on it."""
    now = datetime.now(timezone.utc)
    session.turns = [Turn(role=line.role, text=line.text, at=now) for line in lines]


def _plain(text: str) -> str:
    return " ".join(re.findall(r"\w+", text.lower()))


def check(session: Session, lines: list[LiveLine], raised: list[str]) -> Nudge | None:
    """Look for a mistake in what the user just said. None means let them keep talking."""
    spoken = _plain(" ".join(line.text for line in lines if line.role == "teacher"))
    if not spoken:
        return None
    transcript = "\n".join(f"{'USER' if line.role == 'teacher' else 'SAM'}: {line.text}" for line in lines)
    already = "\n".join(f"- {quote}" for quote in raised) or "(none)"
    found = tutor._parse(
        prompts.CHECKER_SYSTEM.format(
            topic=session.topic, source_block=prompts.source_block(session.source_material)
        ),
        f"<transcript>\n{transcript}\n</transcript>\n\n<already_raised>\n{already}\n</already_raised>",
        Finding,
        model=config.CHECKER_MODEL,
    )
    if found is None or not found.has_mistake:
        return None
    quote = _plain(found.quote)
    # Never interrupt over words the user didn't say, or twice over the same ones.
    if not quote or quote not in spoken or any(quote in _plain(r) or _plain(r) in quote for r in raised if _plain(r)):
        return None
    return Nudge(
        quote=found.quote,
        problem=found.problem,
        instruction=prompts.LIVE_INTERRUPT.format(quote=found.quote[:300], problem=found.problem[:400]),
    )
