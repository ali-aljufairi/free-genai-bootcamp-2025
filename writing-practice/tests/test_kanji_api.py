import base64
import io
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

os.environ.setdefault("GOOGLE_API_KEY", "test-google-key")
os.environ.setdefault("GROQ_API_KEY", "test-groq-key")

import api as writing_api


class KanjiFeedbackApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(writing_api.api)

    def setUp(self) -> None:
        writing_api.api.dependency_overrides[writing_api.verify_bearer] = lambda: {
            "sub": "test-user"
        }
        self.get_user_id_patch = patch.object(
            writing_api, "get_user_id_from_claims", return_value=1
        )
        self.get_user_id_patch.start()

    def tearDown(self) -> None:
        writing_api.api.dependency_overrides = {}
        self.get_user_id_patch.stop()

    @staticmethod
    def _encoded_png() -> str:
        image = Image.new("RGB", (64, 64), "white")
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return base64.b64encode(buffer.getvalue()).decode("utf-8")

    def test_every_writing_route_requires_a_verified_session(self):
        writing_api.api.dependency_overrides.clear()
        for path in ("random-sentence", "random-word-sentence", "kanji/random"):
            with self.subTest(path=path):
                self.assertEqual(
                    self.client.get("/api/writing/" + path).status_code, 401
                )
        for path in ("feedback-word", "feedback-sentence", "kanji/feedback"):
            with self.subTest(path=path):
                response = self.client.post(
                    "/api/writing/" + path,
                    json={
                        "image": self._encoded_png(),
                        "kanji_id": 1,
                        "character": "雨",
                    },
                )
                self.assertEqual(response.status_code, 401)

    def test_feedback_errors_omit_private_data(self):
        marker = "sensitive-upload-fixture"
        with (
            self.assertLogs("fastapi_app", level="ERROR") as logs,
            patch.object(
                writing_api.japanese_app,
                "process_word_image",
                side_effect=RuntimeError(marker),
            ),
        ):
            response = self.client.post(
                "/api/writing/feedback-word",
                json={"image": self._encoded_png(), "target_word": "雨"},
            )
        self.assertEqual(response.status_code, 500)
        self.assertNotIn(marker, response.text)
        self.assertNotIn(marker, "".join(logs.output))

    def test_feedback_never_uses_a_previous_learners_target(self):
        previous = "previous-learner-fixture"
        app = writing_api.japanese_app
        with (
            patch.object(app, "current_word", {"japanese": previous}),
            patch.object(app, "current_sentence_data", create=True) as sentence,
            patch.object(app, "ocr_image") as ocr,
        ):
            sentence.sentence = previous
            for kind, other in (("word", "sentence"), ("sentence", "word")):
                field = f"target_{kind}"
                for values in (
                    {},
                    {field: None},
                    {field: ""},
                    {field: " 　"},
                    {f"target_{other}": "山"},
                ):
                    with self.subTest(kind=kind, values=values):
                        response = self.client.post(
                            f"/api/writing/feedback-{kind}",
                            json={"image": self._encoded_png(), **values},
                        )
                        self.assertEqual(response.status_code, 400)
                        self.assertIn(field, response.json()["detail"])
                        self.assertNotIn(previous, response.text)
            ocr.assert_not_called()

    def test_word_and_sentence_feedback_keep_the_requested_target(self) -> None:
        for kind, target in (("word", "山"), ("sentence", "山です。")):
            with (
                self.subTest(kind=kind),
                patch.object(
                    writing_api.japanese_app, "ocr_image", return_value=target
                ),
            ):
                response = self.client.post(
                    f"/api/writing/feedback-{kind}",
                    headers={"Authorization": "Bearer test-token"},
                    json={"image": self._encoded_png(), f"target_{kind}": target},
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["target"], target)
                self.assertEqual(response.json()["grade"], "S")

    def test_kanji_lookup_reads_profile_only_once(self) -> None:
        with (
            patch.object(
                writing_api,
                "get_user_profile",
                return_value={"settings": {"current_jlpt_level": 3}},
            ) as profile,
            patch.object(
                writing_api,
                "get_random_kanji",
                return_value={"id": 7, "character": "山"},
            ) as random_kanji,
        ):
            response = self.client.get(
                "/api/writing/kanji/random",
                headers={"Authorization": "Bearer test-token"},
            )
        self.assertEqual(response.status_code, 200)
        profile.assert_called_once_with("test-token")
        random_kanji.assert_called_once_with("test-token", 3)
        writing_api.get_user_id_from_claims.assert_not_called()

    def test_kanji_feedback_blank_canvas_response(self) -> None:
        with patch.object(
            writing_api.japanese_app,
            "process_kanji_image",
            return_value=(
                0.0,
                "C",
                "Canvas appears empty.",
                None,
                "",
                0.0,
                "empty_canvas",
            ),
        ):
            response = self.client.post(
                "/api/writing/kanji/feedback",
                headers={"Authorization": "Bearer test-token"},
                json={
                    "image": self._encoded_png(),
                    "kanji_id": 1,
                    "character": "名",
                },
            )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["accuracy"], 0.0)
        self.assertEqual(payload["detection_mode"], "empty_canvas")

    def test_kanji_feedback_non_blank_no_ocr_is_non_zero(self) -> None:
        with patch.object(
            writing_api.japanese_app,
            "process_kanji_image",
            return_value=(
                15.0,
                "C",
                "Could not confidently recognize a kanji.",
                False,
                "",
                0.1,
                "no_cjk_detected",
            ),
        ):
            response = self.client.post(
                "/api/writing/kanji/feedback",
                headers={"Authorization": "Bearer test-token"},
                json={
                    "image": self._encoded_png(),
                    "kanji_id": 2,
                    "character": "上",
                },
            )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertGreater(payload["accuracy"], 0.0)
        self.assertEqual(payload["detection_mode"], "no_cjk_detected")

    @patch("requests.post")
    def test_kanji_feedback_exact_match(self, save) -> None:
        with patch.object(
            writing_api.japanese_app,
            "process_kanji_image",
            return_value=(100.0, "S", "Perfect!", True, "名", 0.99, "exact_match"),
        ):
            response = self.client.post(
                "/api/writing/kanji/feedback",
                headers={"Authorization": "Bearer test-token"},
                json={
                    "image": self._encoded_png(),
                    "kanji_id": 3,
                    "character": "名",
                },
            )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["grade"], "S")
        self.assertEqual(payload["recognized_text"], "名")
        save.assert_not_called()

    def test_kanji_feedback_rejects_invalid_base64(self) -> None:
        response = self.client.post(
            "/api/writing/kanji/feedback",
            headers={"Authorization": "Bearer test-token"},
            json={
                "image": "%%%NOT_BASE64%%%",
                "kanji_id": 4,
                "character": "名",
            },
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("Invalid base64 image payload", response.json()["detail"])

    def test_kanji_feedback_requires_character(self) -> None:
        response = self.client.post(
            "/api/writing/kanji/feedback",
            headers={"Authorization": "Bearer test-token"},
            json={
                "image": self._encoded_png(),
                "kanji_id": 5,
                "character": "   ",
            },
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("Kanji character is required", response.json()["detail"])

    def test_kanji_feedback_rejects_non_image_payload(self) -> None:
        invalid_image = base64.b64encode(b"not-an-image").decode("utf-8")
        response = self.client.post(
            "/api/writing/kanji/feedback",
            headers={"Authorization": "Bearer test-token"},
            json={
                "image": invalid_image,
                "kanji_id": 6,
                "character": "名",
            },
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("not a valid image", response.json()["detail"])


if __name__ == "__main__":
    unittest.main()
