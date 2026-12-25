from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.core.security import verify_internal_secret
from app.services.tts_provider import DEFAULT_VOICE, SUPPORTED_VOICES, synthesize_mp3

router = APIRouter(tags=["voice"])

VoiceId = Literal[
    "en-IN-NeerjaNeural",
    "en-IN-PrabhatNeural",
    "en-US-AriaNeural",
    "en-US-GuyNeural",
    "en-GB-SoniaNeural",
]


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    voice: VoiceId = DEFAULT_VOICE  # type: ignore[assignment]


@router.get("/tts/voices", dependencies=[Depends(verify_internal_secret)])
async def list_voices() -> dict[str, dict[str, str]]:
    return {"voices": SUPPORTED_VOICES}


@router.post("/tts", dependencies=[Depends(verify_internal_secret)])
async def generate_tts(payload: TtsRequest) -> Response:
    try:
        audio_bytes = await synthesize_mp3(payload.text, payload.voice)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Speech synthesis failed.") from exc

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={
            "Content-Disposition": 'attachment; filename="astras-voice.mp3"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )
