import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]
BOOKS_DIR = Path(os.getenv("BOOKS_DIR", BACKEND_ROOT / "storage" / "books"))
AUDIO_DIR = Path(os.getenv("AUDIO_DIR", BACKEND_ROOT / "storage" / "audio"))
MAX_PDF_SIZE_BYTES = int(os.getenv("MAX_PDF_SIZE_BYTES", str(100 * 1024 * 1024)))
