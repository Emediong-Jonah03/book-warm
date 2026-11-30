import os

from fastapi import HTTPException, status


def get_inference_client():
    token = os.getenv("HF_TOKEN")
    model = os.getenv("HF_MODEL_ID")
    if not token or not model:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Hugging Face inference is not configured",
        )
    from huggingface_hub import InferenceClient

    return InferenceClient(model=model, provider="auto", token=token, timeout=90)


def complete_chat(client, messages, *, max_tokens: int = 1400, response_format=None) -> str:
    response = client.chat_completion(
        messages=messages,
        max_tokens=max_tokens,
        temperature=0.2,
        response_format=response_format,
    )
    content = response.choices[0].message.content
    if not isinstance(content, str) or not content.strip():
        raise ValueError("The inference provider returned an empty response")
    return content.strip()
