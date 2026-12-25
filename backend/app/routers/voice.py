from __future__ import annotations

import asyncio
from typing import Awaitable, Callable, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field
from starlette.types import Message

from app.core.security import verify_internal_secret
from app.services.tts_provider import DEFAULT_VOICE, SUPPORTED_VOICES, synthesize_mp3

MAX_TTS_REQUEST_BYTES = 32 * 1024


class BoundedVoiceRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handle = super().get_route_handler()

        async def bounded(request: Request) -> Response:
            declared = request.headers.get("content-length", "").lstrip("0")
            if (
                declared.isascii()
                and declared.isdecimal()
                and (
                    len(declared) > len(str(MAX_TTS_REQUEST_BYTES))
                    or int(declared) > MAX_TTS_REQUEST_BYTES
                )
            ):
                raise HTTPException(status_code=413, detail="TTS request payload is too large.")

            received = 0

            async def limited_receive() -> Message:
                nonlocal received
                message = await request.receive()
                received += len(message.get("body", b""))
                if received > MAX_TTS_REQUEST_BYTES:
                    raise HTTPException(status_code=413, detail="TTS request payload is too large.")
                return message

            return await handle(Request(request.scope, limited_receive))

        return bounded


router = APIRouter(tags=["voice"], route_class=BoundedVoiceRoute)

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
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Speech synthesis timed out.") from exc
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
