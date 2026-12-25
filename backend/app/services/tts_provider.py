from __future__ import annotations

import asyncio
import io
import re
from typing import Final

SUPPORTED_VOICES: Final[dict[str, str]] = {
    "en-IN-NeerjaNeural": "Neerja (Indian English, Female)",
    "en-IN-PrabhatNeural": "Prabhat (Indian English, Male)",
    "en-US-AriaNeural": "Aria (US English, Female)",
    "en-US-GuyNeural": "Guy (US English, Male)",
    "en-GB-SoniaNeural": "Sonia (UK English, Female)",
}

DEFAULT_VOICE: Final[str] = "en-IN-NeerjaNeural"
TTS_TIMEOUT_SECONDS: Final[float] = 20.0
MAX_AUDIO_BYTES: Final[int] = 8 * 1024 * 1024
_XML_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


async def synthesize_mp3(text: str, voice: str = DEFAULT_VOICE) -> bytes:
    """
    Swappable TTS adapter streaming MP3 bytes strictly in memory (zero /tmp writes).
    Currently backed by edge-tts; swap implementation here to migrate to Piper/Kokoro.
    """
    resolved_voice = voice if voice in SUPPORTED_VOICES else DEFAULT_VOICE
    cleaned = _XML_CTRL_RE.sub("", text).strip()
    if not cleaned:
        raise ValueError("Text must not be empty.")
    if len(cleaned) > 1500:
        raise ValueError("Text exceeds 1,500 character limit.")

    import edge_tts  # imported lazily so tests/environments without network stay lightweight

    async def _stream_audio() -> bytes:
        communicate = edge_tts.Communicate(cleaned, resolved_voice)
        buffer = io.BytesIO()
        total_bytes = 0
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio":
                data = chunk.get("data")
                if isinstance(data, (bytes, bytearray)):
                    total_bytes += len(data)
                    if total_bytes > MAX_AUDIO_BYTES:
                        raise RuntimeError("TTS provider audio exceeded maximum allowed size.")
                    buffer.write(data)
        audio = buffer.getvalue()
        if not audio:
            raise RuntimeError("TTS provider returned empty audio.")
        return audio

    return await asyncio.wait_for(_stream_audio(), timeout=TTS_TIMEOUT_SECONDS)
