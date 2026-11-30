import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import audio, books, chapters, insights, questions


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    from database.db import dispose_engine

    await dispose_engine()


app = FastAPI(
    title="Book Warm API",
    description="Local-first AI-powered PDF reading companion",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://localhost:8080",
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/health", tags=["health"])
async def health():
    from database.db import _database_url

    try:
        _database_url()
        database_configured = True
    except RuntimeError:
        database_configured = False
    return {"status": "ok", "database_configured": database_configured}

app.include_router(books.router)
app.include_router(chapters.router)
app.include_router(insights.router)
app.include_router(audio.router)\napp.include_router(audio.page_audio_router)
app.include_router(questions.router)
