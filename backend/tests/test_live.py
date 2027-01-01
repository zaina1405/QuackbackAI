"""Live Sam: opening the call, the limits, and when the hidden checker may interrupt."""

from types import SimpleNamespace

import pytest

from app import config, live, store, tutor
from tests.helpers import start

OFFER = {"sdp": "v=0 offer"}


class FakeOpenAI:
    def __init__(self):
        self.created, self.parsed, self.finding, self.error = [], [], None, None
        self.live = SimpleNamespace(create=self._create)
        self.chat = SimpleNamespace(completions=SimpleNamespace(parse=self._parse))

    def _create(self, **kwargs):
        if self.error:
            raise self.error
        self.created.append(kwargs)
        return SimpleNamespace(
            session=SimpleNamespace(id="live_1"), transport=SimpleNamespace(type="webrtc", sdp="v=0 answer")
        )

    def _parse(self, **kwargs):
        self.parsed.append(kwargs)
        message = SimpleNamespace(parsed=self.finding, refusal=None)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])


@pytest.fixture
def ai(client, monkeypatch):
    fake = FakeOpenAI()
    fake.sid = start(client)["session_id"]  # started in mock mode, so no fake reply is needed
    monkeypatch.setattr(config, "MOCK_LLM", False)
    monkeypatch.setattr(config, "LIVE_ENABLED", True)
    monkeypatch.setattr(tutor, "_client", fake)
    monkeypatch.setattr(live.threading, "Timer", lambda *a: SimpleNamespace(start=lambda: None, daemon=True))
    live.reset_limit()
    yield fake
    live.reset_limit()


def said(*lines, raised=()):
    return {"lines": [{"role": r, "text": t} for r, t in lines], "raised": list(raised)}


def mistake(quote):
    return live.Finding(has_mistake=True, quote=quote, problem="Plants take in CO2, they don't release it.")


def test_off_by_default(client):
    sid = start(client)["session_id"]
    assert client.get("/health").json()["live"] is False
    assert client.post(f"/sessions/{sid}/live", json=OFFER).status_code == 403


def test_opens_a_call_and_returns_the_answer(client, ai):
    reply = client.post(f"/sessions/{ai.sid}/live", json=OFFER)
    assert reply.json() == {"sdp": "v=0 answer", "max_seconds": config.LIVE_MAX_SECONDS}
    sent = ai.created[0]
    assert sent["transport"] == {"type": "webrtc", "sdp": "v=0 offer"}
    assert sent["session"]["model"] == config.LIVE_MODEL
    assert "Photosynthesis" in sent["session"]["instructions"]
    for heading in ("Backchannel policy", "Interruption policy", "Delegation policy"):
        assert heading in sent["session"]["instructions"]
    assert "session.update" not in sent["session"]["client"]["data_channel"]["allowed_client_events"]


def test_daily_limit_and_failed_calls_do_not_count(client, ai, monkeypatch):
    monkeypatch.setattr(config, "LIVE_MAX_CALLS_PER_DAY", 1)
    ai.error = tutor.AIUnavailable("down")
    assert client.post(f"/sessions/{ai.sid}/live", json=OFFER).status_code == 502
    ai.error = None
    assert client.post(f"/sessions/{ai.sid}/live", json=OFFER).status_code == 200
    assert client.post(f"/sessions/{ai.sid}/live", json=OFFER).status_code == 429


def test_checker_interrupts_on_a_real_quote(client, ai, monkeypatch):
    monkeypatch.setattr(config, "CHECKER_MODEL", "smart-model")
    ai.finding = mistake("plants breathe out carbon dioxide")
    body = said(("student", "Hi!"), ("teacher", "So, plants breathe out carbon dioxide to make sugar."))
    nudge = client.post(f"/sessions/{ai.sid}/live/check", json=body).json()["nudge"]
    assert "plants breathe out carbon dioxide" in nudge["instruction"]
    assert ai.parsed[0]["model"] == "smart-model"


@pytest.mark.parametrize(
    "finding, raised",
    [
        (live.Finding(has_mistake=False, quote="", problem=""), []),
        (mistake("the moon makes sugar"), []),  # words the user never said
        (mistake(""), []),
        (mistake("plants breathe out carbon dioxide"), ["Plants breathe out carbon dioxide."]),
    ],
)
def test_checker_stays_quiet(client, ai, finding, raised):
    ai.finding = finding
    body = said(("teacher", "Plants breathe out carbon dioxide."), raised=raised)
    assert client.post(f"/sessions/{ai.sid}/live/check", json=body).json() == {"nudge": None}


def test_checker_ignores_a_call_where_only_sam_spoke(client, ai):
    reply = client.post(f"/sessions/{ai.sid}/live/check", json=said(("student", "Hi!")))
    assert reply.json() == {"nudge": None}
    assert ai.parsed == []


def test_saved_transcript_can_be_scored(client, ai, monkeypatch):
    body = said(("student", "Hi!"), ("teacher", "Light splits water."))
    assert client.put(f"/sessions/{ai.sid}/live/transcript", json=body).status_code == 200
    assert [t.text for t in store.get(ai.sid).turns] == ["Hi!", "Light splits water."]
    monkeypatch.setattr(config, "MOCK_LLM", True)
    assert client.post(f"/sessions/{ai.sid}/finish").json()["gaps"][0]["quote"] == "Light splits water."
