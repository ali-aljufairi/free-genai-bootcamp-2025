"""Exercise the pinned Groq SDK with a local transport and synthetic OCR."""

import json
import os
import unittest
from unittest.mock import patch

import httpx
from PIL import Image

with patch("dotenv.load_dotenv"):
    from core import JapaneseApp


class WritingGroqTests(unittest.TestCase):
    def app(self, **settings):
        self.requests = []
        self.answers = []

        def send(client, request, **kwargs):
            self.requests.append(json.loads(request.content))
            content, finish_reason = self.answers.pop(0)
            return httpx.Response(
                200,
                request=request,
                json={
                    "id": "fixture",
                    "object": "chat.completion",
                    "created": 1,
                    "model": self.requests[-1]["model"],
                    "choices": [
                        {
                            "index": 0,
                            "finish_reason": finish_reason,
                            "message": {
                                "role": "assistant",
                                "content": content,
                                "reasoning": "private",
                            },
                        }
                    ],
                },
            )

        transport = patch.object(httpx.Client, "send", send)
        transport.start()
        self.addCleanup(transport.stop)
        env = {"GOOGLE_API_KEY": "fixture", "GROQ_API_KEY": "fixture", **settings}
        with (
            patch.dict(os.environ, env, clear=True),
            patch("core.vision.ImageAnnotatorClient"),
        ):
            app = JapaneseApp()
        self.addCleanup(app.client.close)
        return app

    def check_requests(self, expected):
        self.assertEqual(len(self.requests), expected)
        for body in self.requests:
            self.assertEqual(body["model"], "openai/gpt-oss-20b")
            self.assertEqual(body["max_completion_tokens"], 1536)
            self.assertEqual(body["reasoning_effort"], "low")
            self.assertIs(body["include_reasoning"], False)
            self.assertNotIn("reasoning_format", body)
            self.assertNotIn("max_tokens", body)
            self.assertNotIn("private", json.dumps(body))

    def test_sentence_json_is_validated_and_fallback_is_plain_text(self):
        app = self.app()
        sentence = {
            "sentence": "空が青い。",
            "english": "The sky is blue.",
            "kanji": "空",
            "romaji": "sora ga aoi.",
        }
        self.answers = [
            (json.dumps(sentence), "stop"),
            ("{}", "stop"),
            ("山です。", "stop"),
        ]
        self.assertEqual(app.generate_sentence({"japanese": "空"}), "空が青い。")
        self.assertEqual(app.current_sentence_data.model_dump(), sentence)
        self.assertEqual(app.generate_sentence({"japanese": "山"}), "山です。")
        self.assertEqual(app.current_sentence_data.sentence, "山です。")
        self.check_requests(3)
        self.assertEqual(self.requests[0]["response_format"], {"type": "json_object"})
        self.assertNotIn("response_format", self.requests[-1])

    def test_chikuchiku_uses_the_prickling_example(self):
        app = self.app()
        for word in ("ちくちく", "ちくちくと"):
            with self.subTest(word=word):
                sentence = app.generate_sentence({"japanese": word})
                self.assertIn(word, sentence)
                self.assertEqual(
                    app.current_sentence_data.english,
                    "My skin prickles when I wear this sweater.",
                )
        self.check_requests(0)

    def test_word_and_sentence_feedback_use_only_final_content(self):
        app = self.app()
        self.answers = [
            ("Good effort.", "stop"),
            ("Mountain", "stop"),
            ("Grade: B\nFeedback: Check the last stroke.", "stop"),
        ]
        app.current_word = {"japanese": "川"}
        app.current_sentence = "山です。"
        with patch.object(app, "ocr_image", return_value="山"):
            word = app.grade_word_submission(None)
            sentence = app.grade_sentence_submission(None)
        self.assertEqual(word, ("山", "川", "B", "Good effort."))
        self.assertEqual(sentence, ("山", "Mountain", "B", "Check the last stroke."))
        self.check_requests(3)

    def test_kanji_tip_uses_same_budget(self):
        app = self.app()
        self.answers = [("Check spacing.", "stop")]
        with patch.object(app, "ocr_image", return_value="日本人"):
            result = app.process_kanji_image(
                Image.new("RGB", (32, 32), "black"), 1, "日本語"
            )
        self.assertIn("Check spacing.", result[2])
        self.assertNotIn("private", result[2])
        self.check_requests(1)

    def test_reasoning_only_or_truncated_answers_cannot_be_used(self):
        app = self.app()
        self.answers = [(None, "stop"), ("partial", "length")]
        with self.assertRaisesRegex(
            ValueError, "Could not generate a practice sentence"
        ):
            app.generate_sentence({"japanese": "山"})
        self.check_requests(2)

    def test_ocr_debug_keeps_handwriting_out_of_logs(self):
        app = self.app(KANJI_OCR_DEBUG="true")
        with (
            self.assertLogs("japanese_app", level="DEBUG") as logs,
            patch.object(app, "ocr_image", return_value="空"),
        ):
            result = app.process_kanji_image(
                Image.new("RGB", (32, 32), "black"), 1, "空"
            )
        self.assertEqual(result[4], "空")
        self.assertNotIn("空", "".join(logs.output))

    def test_custom_model_and_limits(self):
        app = self.app(
            LLM_MODEL="fixture-model", LLM_MAX_TOKENS="2048", LLM_TEMPERATURE="0.2"
        )
        self.answers = [("Example.", "stop")]
        self.assertEqual(app._word_feedback("空", "山"), "Example.")
        body = self.requests[0]
        self.assertEqual(body["model"], "fixture-model")
        self.assertEqual(body["max_completion_tokens"], 2048)
        self.assertEqual(body["temperature"], 0.2)
        self.assertNotIn("reasoning_effort", body)
        self.assertNotIn("include_reasoning", body)
