# Book Warm

Book Warm is a personal, local-first PDF reader with user-triggered AI insights
and offline narration. The repository separates the two applications:

- `frontend/` — React, TypeScript, TanStack Start, and Bun.
- `backend/` — FastAPI, PostgreSQL, Alembic, PyMuPDF, Hugging Face Inference
  Providers, and local Piper TTS.

See each folder's README for setup and run instructions. The backend keeps PDFs
and generated audio on this computer; Hugging Face receives chapter text only
when an AI action is explicitly requested.
