"""Text-to-speech providers used by Book Warm.

Kokoro-FastAPI is the primary provider. Piper remains an offline fallback so
narration can continue when the Kokoro service is unavailable.
"""
import logging
import threading
import wave
from functools import lru_cache
from pathlib import Path

import httpx

from core.config import (
    BACKEND_ROOT,
    KOKORO_API_KEY,
    KOKORO_BASE_URL,
    KOKORO_SPEED,
    KOKORO_TIMEOUT_SECONDS,
    KOKORO_VOICE,
)

logger = logging.getLogger(__name__)

PIPER_MODEL = BACKEND_ROOT / "models" / "piper" / "ljspeech.onnx"
PIPER_CONFIG = BACKEND_ROOT / "models" / "piper" / "ljspeech.onnx.json"
_piper_lock = threading.Lock()


@lru_cache(maxsize=1)
def _load_piper_voice():
    from piper import PiperVoice

    if not PIPER_MODEL.is_file() or not PIPER_CONFIG.is_file():
        raise FileNotFoundError("The configured Piper voice model is unavailable")
    return PiperVoice.load(PIPER_MODEL, PIPER_CONFIG, use_cuda=False)


def audio_cache_variant() -> str:
    """Return synthesis settings that must participate in audio cache keys."""
    return f"kokoro:{KOKORO_BASE_URL}:{KOKORO_VOICE}:{KOKORO_SPEED}:piper-fallback:ljspeech"


def _synthesize_with_kokoro(text: str, target: Path) -> Path:
    if not KOKORO_BASE_URL:
        raise RuntimeError("Kokoro-FastAPI URL is not configured")

    headers = {"Content-Type": "application/json"}
    if KOKORO_API_KEY:
        headers["Authorization"] = f"Bearer {KOKORO_API_KEY}"

    response = httpx.post(
        f"{KOKORO_BASE_URL.rstrip('/')}/v1/audio/speech",
        headers=headers,
        json={
            "model": "kokoro",
            "input": text,
            "voice": KOKORO_VOICE,
            "speed": KOKORO_SPEED,
            "response_format": "wav",
            "stream": False,
        },
        timeout=KOKORO_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    if not response.content.startswith(b"RIFF"):
        raise RuntimeError("Kokoro-FastAPI returned an invalid WAV response")

    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(".wav.tmp")
    temporary.write_bytes(response.content)
    temporary.replace(target)
    return target


def _synthesize_with_piper(text: str, target: Path) -> Path:
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(".wav.tmp")
    with _piper_lock:
        voice = _load_piper_voice()
        with wave.open(str(temporary), "wb") as wav_file:
            voice.synthesize_wav(text, wav_file)
    temporary.replace(target)
    return target


def synthesize_audio(text: str, target: Path) -> Path:
    """Generate WAV audio with Kokoro, falling back to local Piper on failure."""
    kokoro_target = target.with_name(f"{target.stem}.kokoro.wav")
    piper_target = target.with_name(f"{target.stem}.piper.wav")
    if kokoro_target.is_file():
        return kokoro_target
    if piper_target.is_file():
        return piper_target

    try:
        return _synthesize_with_kokoro(text, kokoro_target)
    except Exception as exc:
        logger.warning(
            "Kokoro-FastAPI synthesis failed; falling back to Piper: %s",
            exc,
        )

    return _synthesize_with_piper(text, piper_target)
