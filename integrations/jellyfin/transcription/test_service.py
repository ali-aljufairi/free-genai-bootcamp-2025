"""Synthetic PCM and a stub engine. No model download or external requests."""

import asyncio
import json
import unittest
from types import SimpleNamespace

from starlette.requests import Request

from service import MAX_BYTES, app, transcribe


class LocalServiceTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.calls = 0
        app.state.token = b"1" * 64
        app.state.model = self
        app.state.busy = asyncio.Lock()

    def transcribe(self, samples, **kwargs):
        self.calls += 1
        self.assertEqual(len(samples), 32000)
        self.assertEqual(kwargs["language"], "ja")
        self.assertTrue(kwargs["vad_filter"])

        def segment(start, end, confidence):
            return SimpleNamespace(
                start=start,
                end=end,
                no_speech_prob=confidence,
                compression_ratio=1.0,
                avg_logprob=-0.3,
                text=" 今日はいい天気です ",
            )

        return [segment(0.2, 1.75, 0.1), segment(0, 1, 0.99), segment(-1, 1, 0)], None

    async def request(
        self, size=64000, auth=True, origin=False, media=b"application/octet-stream"
    ):
        headers = [(b"content-type", media)]
        if auth:
            headers.append((b"authorization", b"Bearer " + app.state.token))
        if origin:
            headers.append((b"origin", b"https://example.test"))

        async def receive():
            return {"type": "http.request", "body": bytes(size)}

        return await transcribe(
            Request({"type": "http", "app": app, "headers": headers}, receive)
        )

    async def test_bounded_private_audio_only(self):
        for kwargs, status in [
            ({"auth": False}, 403),
            ({"origin": True}, 403),
            ({"size": MAX_BYTES + 2}, 413),
            ({"size": 31999}, 400),
            ({"size": 32001}, 400),
            ({"media": b"video/mp4"}, 415),
        ]:
            self.assertEqual((await self.request(**kwargs)).status_code, status)
        async with app.state.busy:
            self.assertEqual((await self.request()).status_code, 429)
        self.assertEqual(self.calls, 0)
        response = await self.request()
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response.headers["cache-control"])
        self.assertEqual(
            json.loads(response.body),
            {
                "segments": [
                    {"start_ms": 200, "end_ms": 1750, "text": "今日はいい天気です"}
                ]
            },
        )
        self.assertEqual(self.calls, 1)
