"""Private inference for the Sorami Jellyfin plugin. Serve only on loopback."""

import asyncio
import os
import re
import secrets
from contextlib import asynccontextmanager

import numpy as np
from starlette.applications import Starlette
from starlette.requests import ClientDisconnect, Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

SAMPLE_RATE = 16000
MAX_BYTES = 30 * SAMPLE_RATE * 2
NO_STORE = {"Cache-Control": "private, no-store"}


@asynccontextmanager
async def lifespan(app):
    import onnxruntime
    from faster_whisper import WhisperModel

    onnxruntime.disable_telemetry_events()

    token = os.environ.get("SORAMI_WHISPER_TOKEN", "")
    if not re.fullmatch("[a-f0-9]{64}", token):
        raise RuntimeError(
            "Set SORAMI_WHISPER_TOKEN to 32 random bytes in lowercase hex"
        )
    app.state.token = token.encode("ascii")
    app.state.busy = asyncio.Lock()
    app.state.model = WhisperModel(
        os.environ.get("SORAMI_WHISPER_MODEL", "/model"),
        device="cpu",
        compute_type="int8",
        cpu_threads=4,
        local_files_only=True,
    )
    yield


def recognize(model, pcm):
    samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    segments, _ = model.transcribe(
        samples,
        language="ja",
        task="transcribe",
        vad_filter=True,
        condition_on_previous_text=False,
        temperature=0,
        word_timestamps=True,
        vad_parameters={"min_silence_duration_ms": 450},
    )
    lines = []
    for segment in segments:
        if (
            segment.no_speech_prob > 0.9
            or (segment.no_speech_prob > 0.6 and segment.avg_logprob < -0.7)
            or segment.avg_logprob < -1
            or segment.compression_ratio > 2.4
        ):
            continue
        start = round(segment.start * 1000)
        end = min(round(segment.end * 1000), len(pcm) // 32)
        text = segment.text.strip()
        if 0 <= start < end and 0 < len(text) <= 300:
            lines.append({"start_ms": start, "end_ms": end, "text": text})
    return lines


async def transcribe(request: Request):
    state = request.app.state
    auth = request.headers.get("authorization", "").encode("latin-1")
    if "origin" in request.headers or not secrets.compare_digest(
        auth, b"Bearer " + state.token
    ):
        return Response(status_code=403, headers=NO_STORE)
    if request.headers.get("content-type") != "application/octet-stream":
        return Response(status_code=415, headers=NO_STORE)
    if state.busy.locked():
        return Response(status_code=429, headers=NO_STORE)
    async with state.busy:
        pcm = bytearray()
        try:
            async with asyncio.timeout(15):
                async for chunk in request.stream():
                    if len(pcm) + len(chunk) > MAX_BYTES:
                        return Response(status_code=413, headers=NO_STORE)
                    pcm.extend(chunk)
        except (TimeoutError, ClientDisconnect):
            return Response(status_code=408, headers=NO_STORE)
        if len(pcm) < SAMPLE_RATE * 2 or len(pcm) % 2:
            return Response(status_code=400, headers=NO_STORE)
        try:
            segments = await asyncio.to_thread(recognize, state.model, pcm)
        except (RuntimeError, ValueError, OSError):
            # A decoder exception may contain private data.
            return Response(status_code=503, headers=NO_STORE)
        return JSONResponse({"segments": segments}, headers=NO_STORE)


app = Starlette(
    routes=[Route("/transcribe", transcribe, methods=["POST"])], lifespan=lifespan
)
