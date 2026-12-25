from __future__ import annotations

import io
from typing import Final

SUPPORTED_VOICES: Final[dict[str, str]] = {
    "en-IN-NeerjaNeural": "Neerja (Indian English, Female)",
    "en-IN-PrabhatNeural": "Prabhat (Indian English, Male)",
    "en-US-AriaNeural": "Aria (US English, Female)",
    "en-US-GuyNeural": "Guy (US English, Male)",
    "en-GB-SoniaNeural": "Sonia (UK English, Female)",
}

DEFAULT_VOICE: Final[str] = "en-IN-NeerjaNeural"


async def synthesize_mp3(text: str, voice: str = DEFAULT_VOICE) -> bytes:
    """
    Swappable TTS adapter streaming MP3 bytes strictly in memory (zero /tmp writes).
    Currently backed by edge-tts; swap implementation here to migrate to Piper/Kokoro.
    """
    resolved_voice = voice if voice in SUPPORTED_VOICES else DEFAULT_VOICE
    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Text must not be empty.")
    if len(cleaned) > 1500:
        raise ValueError("Text exceeds 1,500 character limit.")

    import edge_tts  # imported lazily so tests/environments without network stay lightweight

    communicate = edge_tts.Communicate(cleaned, resolved_voice)
    buffer = io.BytesIO()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            data = chunk.get("data")
            if isinstance(data, (bytes, bytearray)):
                buffer.write(data)
    audio = buffer.getvalue()
    if not audio:
        raise RuntimeError("TTS provider returned empty audio.")
    return audio
