import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]
BOOKS_DIR = Path(os.getenv("BOOKS_DIR", BACKEND_ROOT / "storage" / "books"))
AUDIO_DIR = Path(os.getenv("AUDIO_DIR", BACKEND_ROOT / "storage" / "audio"))
MAX_PDF_SIZE_BYTES = int(os.getenv("MAX_PDF_SIZE_BYTES", str(100 * 1024 * 1024)))

# Kokoro-FastAPI is the primary TTS service; Piper is the local fallback.
KOKORO_BASE_URL = os.getenv("KOKORO_BASE_URL", "http://127.0.0.1:8880").rstrip("/")
KOKORO_API_KEY = os.getenv("KOKORO_API_KEY", "")
KOKORO_VOICE = os.getenv("KOKORO_VOICE", "af_heart")
KOKORO_SPEED = float(os.getenv("KOKORO_SPEED", "1.0"))
KOKORO_TIMEOUT_SECONDS = float(os.getenv("KOKORO_TIMEOUT_SECONDS", "120"))
