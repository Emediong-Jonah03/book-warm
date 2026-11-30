# Book Warm backend

FastAPI application for local PDF import, chapter storage, on-demand AI, and
page-aware narration through Kokoro-FastAPI, with offline Piper fallback. Run commands from this directory.

## Local setup

1. Install Python 3.14 and `uv`.
2. Run `uv sync` to install the locked dependencies.
3. Start PostgreSQL with `docker compose up -d`.
4. Copy `.env.example` to `.env` and set `DATABASE_URL` to the credentials for
   the local PostgreSQL service. The example deliberately contains no password.
5. Apply schema changes with `uv run alembic upgrade head`.
6. Start the API with `PYTHONPATH=src uv run uvicorn main:app --reload`.

Run Kokoro-FastAPI as a separate service (default URL
`http://127.0.0.1:8880`) and configure `KOKORO_BASE_URL`, `KOKORO_VOICE`,
and optionally `KOKORO_API_KEY` in `.env`. Book Warm calls its
OpenAI-compatible `POST /v1/audio/speech` endpoint and requests WAV output.
Kokoro is the primary narrator. If it is unreachable or returns an error, the
backend falls back to the local LJSpeech Piper model. The Piper model and its
matching JSON config belong in `models/piper/`; keep them installed for
offline fallback. Audio cache keys include the selected voice/speed settings
so changing narration settings does not reuse audio generated with old settings. PDF copies and generated audio are stored in `storage/` and are
ignored by Git. Text-based PDFs are supported; scanned PDFs without an embedded
text layer need OCR, which is not included in v1.

## API surface

- `POST /api/books` accepts multipart PDF upload with optional `title` and
  `author` fields. Import stores a managed copy and extracts chapter text; it
  does not call an AI provider.
- `GET /api/books`, `GET /api/books/{book_id}`, and
  `GET /api/books/{book_id}/chapters` read imported content.
- `PUT /api/books/{book_id}/reading-position` and
  `PUT /api/books/{book_id}/listening-position` update independent progress.
- `DELETE /api/books/{book_id}` removes the managed PDF and its book audio cache.
- Chapter insight, passage explanation, and chapter question endpoints call
  Hugging Face only after an explicit request. Set `HF_TOKEN` and choose
  `HF_MODEL_ID` after benchmarking `Qwen/Qwen3-30B-A3B-Instruct-2507` and
  `Qwen/Qwen3-4B-Thinking-2507` on the same real chapter. No model is selected
  automatically, and no AI request is made during import or chapter opening.
- Chapter and PDF-page audio endpoints use the shared TTS provider service.
Kokoro-FastAPI is primary; Piper is the local fallback.

## Checks

Run the backend tests with `uv run pytest`. If `DATABASE_URL` is set, the suite
also performs a read-only connection check. Use `uv run alembic check` to verify
that the database schema matches the SQLAlchemy models.
