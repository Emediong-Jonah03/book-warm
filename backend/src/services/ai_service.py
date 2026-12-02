"""Google AI Studio (Gemini API) client used by Book Warm's AI features."""

import logging
import os
import re
from dataclasses import dataclass

from fastapi import HTTPException, status
import httpx

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class GeminiClient:
    api_key: str
    model: str


def log_inference_error(operation: str, exc: Exception) -> None:
    """Log actionable Gemini diagnostics without exposing API credentials."""
    response = getattr(exc, "response", None)
    status_code = getattr(response, "status_code", None)
    detail = ""

    if response is not None:
        try:
            payload = response.json()
            if isinstance(payload, dict):
                error = payload.get("error") or payload.get("message") or payload.get("detail")
                if isinstance(error, dict):
                    error = error.get("message") or error.get("detail") or str(error)
                if error is not None:
                    detail = str(error)
        except Exception:
            pass
        if not detail:
            try:
                detail = str(response.text or "").strip()
            except Exception:
                pass

    if not detail:
        detail = str(exc)

    api_key = os.getenv("GEMINI_API_KEY", "")
    if api_key:
        detail = detail.replace(api_key, "[REDACTED]")
    detail = re.sub(r"AIza[A-Za-z0-9_-]{20,}", "[REDACTED_GOOGLE_API_KEY]", detail)
    detail = " ".join(detail.split())[:600] or "No provider detail returned"

    logger.error(
        "Google AI Studio request failed: operation=%s model=%s status=%s error_type=%s detail=%s",
        operation,
        os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
        status_code or "unknown",
        type(exc).__name__,
        detail,
    )


def get_inference_client() -> GeminiClient:
    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
    if not api_key or not model:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google AI Studio is not configured. Set GEMINI_API_KEY and GEMINI_MODEL.",
        )

    return GeminiClient(api_key=api_key, model=model)


def complete_chat(
    client: GeminiClient,
    messages,
    *,
    max_tokens: int = 1400,
    response_format=None,
) -> str:
    system_instruction = "\n\n".join(
        message["content"]
        for message in messages
        if message.get("role") == "system" and isinstance(message.get("content"), str)
    )
    contents = [
        {
            "role": "model" if message.get("role") == "assistant" else "user",
            "parts": [{"text": message["content"]}],
        }
        for message in messages
        if message.get("role") in {"user", "assistant"}
        and isinstance(message.get("content"), str)
    ]

    config = {"max_output_tokens": max_tokens}
    if system_instruction:
        config["system_instruction"] = system_instruction
    if response_format and response_format.get("type") == "json_schema":
        config["response_mime_type"] = "application/json"
        config["response_json_schema"] = response_format["json_schema"]["schema"]

    payload = {
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": config["max_output_tokens"],
        },
    }
    if system_instruction:
        payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}
    if response_format and response_format.get("type") == "json_schema":
        payload["generationConfig"].update(
            {
                "responseMimeType": "application/json",
                "responseJsonSchema": response_format["json_schema"]["schema"],
            }
        )

    response = httpx.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{client.model}:generateContent",
        headers={"x-goog-api-key": client.api_key},
        json=payload,
        timeout=90,
    )
    response.raise_for_status()
    body = response.json()
    content = "".join(
        part.get("text", "")
        for candidate in body.get("candidates", [])[:1]
        for part in candidate.get("content", {}).get("parts", [])
    )
    if not isinstance(content, str) or not content.strip():
        raise ValueError("Google AI Studio returned an empty response")
    return content.strip()
