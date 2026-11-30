from pathlib import Path

import pytest

from services import audio_providers


def test_kokoro_provider_writes_wav_atomically(tmp_path, monkeypatch):
    class FakeResponse:
        content = b"RIFF" + b"fake-wav-data"

        @staticmethod
        def raise_for_status():
            return None

    captured = {}

    def fake_post(url, **kwargs):
        captured["url"] = url
        captured["json"] = kwargs["json"]
        return FakeResponse()

    monkeypatch.setattr(audio_providers, "KOKORO_BASE_URL", "http://localhost:8880/")
    monkeypatch.setattr(audio_providers.httpx, "post", fake_post)

    target = tmp_path / "page" / "0.kokoro.wav"
    audio_providers._synthesize_with_kokoro("Hello reader.", target)

    assert target.read_bytes() == FakeResponse.content
    assert captured["url"] == "http://localhost:8880/v1/audio/speech"
    assert captured["json"]["response_format"] == "wav"
    assert captured["json"]["voice"] == audio_providers.KOKORO_VOICE


def test_synthesis_falls_back_to_piper_when_kokoro_fails(tmp_path, monkeypatch):
    calls = []

    def fail_kokoro(_text, _target):
        raise RuntimeError("Kokoro is offline")

    def fake_piper(_text, target: Path):
        calls.append(target)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"piper-wav")
        return target

    monkeypatch.setattr(audio_providers, "_synthesize_with_kokoro", fail_kokoro)
    monkeypatch.setattr(audio_providers, "_synthesize_with_piper", fake_piper)

    target = tmp_path / "fallback.wav"
    result = audio_providers.synthesize_audio("Hello reader.", target)

    assert calls == [tmp_path / "fallback.piper.wav"]
    assert result == tmp_path / "fallback.piper.wav"
    assert result.read_bytes() == b"piper-wav"
