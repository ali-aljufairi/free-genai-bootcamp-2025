import io
import json
import logging
import os
from typing import Any

import numpy as np
import requests
from dotenv import load_dotenv
from google.api_core.exceptions import GoogleAPIError
from google.auth.exceptions import GoogleAuthError
from google.cloud import vision
from groq import Groq, GroqError
from messages import (
    GRADING_SYSTEM_MESSAGE,
    GRADING_USER_TEMPLATE,
    SENTENCE_SYSTEM_MESSAGE,
    SENTENCE_USER_TEMPLATE,
    TRANSLATION_SYSTEM_MESSAGE,
    TRANSLATION_USER_TEMPLATE,
)
from models import Sentence
from PIL import Image, ImageOps
from sentence_data import PRICKLING_SENTENCE

load_dotenv()

logger = logging.getLogger("japanese_app")

INK_PIXEL_THRESHOLD = 245
EMPTY_CANVAS_INK_RATIO_THRESHOLD = 0.003
LANCZOS = getattr(Image, "Resampling", Image).LANCZOS


def parse_bool_env(value: str | None, default: bool = False) -> bool:
    """Parse boolean environment variables consistently."""
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def is_cjk_ideograph(char: str) -> bool:
    """Return True when a character is in Kanji/CJK ideograph ranges."""
    code = ord(char)
    cjk_ranges = (
        (0x3400, 0x4DBF),
        (0x4E00, 0x9FFF),
        (0xF900, 0xFAFF),
        (0x20000, 0x2A6DF),
        (0x2A700, 0x2B73F),
        (0x2B740, 0x2B81F),
        (0x2B820, 0x2CEAF),
        (0x2CEB0, 0x2EBEF),
        (0x2EBF0, 0x2EE5F),
        (0x30000, 0x3134F),
        (0x31350, 0x323AF),
    )
    return any(start <= code <= end for start, end in cjk_ranges)


def extract_cjk_text(text: str) -> str:
    """Extract only CJK ideographs from OCR output."""
    return "".join(char for char in text if is_cjk_ideograph(char))


def flatten_to_white_background(image: Image.Image) -> Image.Image:
    """Normalize images to RGB with a white background (handles transparency)."""
    if image.mode in ("RGBA", "LA") or (
        image.mode == "P" and "transparency" in image.info
    ):
        base = Image.new("RGBA", image.size, (255, 255, 255, 255))
        base.alpha_composite(image.convert("RGBA"))
        return base.convert("RGB")
    if image.mode == "RGB":
        return image.copy()
    return image.convert("RGB")


def preprocess_kanji_for_ocr(image: Image.Image) -> Image.Image:
    """Build a high-contrast OCR-friendly image variant for handwritten kanji."""
    normalized = flatten_to_white_background(image)
    grayscale = ImageOps.grayscale(normalized)
    contrasted = ImageOps.autocontrast(grayscale)
    thresholded = contrasted.point(lambda px: 255 if px > 190 else 0, mode="L")
    return thresholded.resize(
        (thresholded.width * 2, thresholded.height * 2),
        resample=LANCZOS,
    )


def calculate_ink_ratio(image: Image.Image) -> float:
    """Estimate how much of the canvas contains ink."""
    grayscale = ImageOps.grayscale(flatten_to_white_background(image))
    array = np.asarray(grayscale, dtype=np.uint8)
    if array.size == 0:
        return 0.0
    ink_pixels = np.count_nonzero(array < INK_PIXEL_THRESHOLD)
    return ink_pixels / float(array.size)


def rank_ocr_candidate(cjk_text: str, target_character: str) -> tuple[int, int]:
    """Rank OCR candidates: exact > contains > single-char > longest span."""
    if not cjk_text:
        return (0, 0)
    if target_character and cjk_text == target_character:
        return (4, len(cjk_text))
    if target_character and target_character in cjk_text:
        return (3, len(cjk_text))
    if len(cjk_text) == 1:
        return (2, 1)
    return (1, len(cjk_text))


def select_best_kanji_candidate(
    candidates: list[dict[str, str]],
    target_character: str,
) -> dict[str, Any]:
    """Select the best OCR candidate from multiple OCR passes."""
    best_candidate: dict[str, Any] = {
        "variant": "none",
        "raw_text": "",
        "cjk_text": "",
        "rank": (0, 0),
        "ocr_confidence": 0.0,
    }

    for candidate in candidates:
        cjk_text = extract_cjk_text(candidate.get("raw_text", ""))
        rank = rank_ocr_candidate(cjk_text, target_character)
        if rank > best_candidate["rank"]:
            best_candidate = {
                "variant": candidate.get("variant", "unknown"),
                "raw_text": candidate.get("raw_text", ""),
                "cjk_text": cjk_text,
                "rank": rank,
                "ocr_confidence": 0.0,
            }

    rank_level = best_candidate["rank"][0]
    if rank_level == 4:
        best_candidate["ocr_confidence"] = 0.99
    elif rank_level == 3:
        best_candidate["ocr_confidence"] = 0.9
    elif rank_level == 2:
        best_candidate["ocr_confidence"] = 0.7
    elif rank_level == 1:
        best_candidate["ocr_confidence"] = 0.55
    elif best_candidate["raw_text"]:
        best_candidate["ocr_confidence"] = 0.1
    else:
        best_candidate["ocr_confidence"] = 0.0

    return best_candidate


def score_kanji_attempt(
    target_character: str,
    transcription_clean: str,
    ink_ratio: float,
) -> dict[str, Any]:
    """Deterministically score a kanji attempt before optional AI feedback."""
    if ink_ratio < EMPTY_CANVAS_INK_RATIO_THRESHOLD:
        return {
            "accuracy": 0.0,
            "grade": "C",
            "feedback": "Canvas appears empty. Please draw the kanji and submit again.",
            "stroke_order_correct": None,
            "detection_mode": "empty_canvas",
            "should_use_ai_feedback": False,
        }

    if not transcription_clean:
        return {
            "accuracy": 15.0,
            "grade": "C",
            "feedback": (
                "Could not confidently recognize a kanji character. "
                "Try larger strokes with clearer spacing."
            ),
            "stroke_order_correct": False,
            "detection_mode": "no_cjk_detected",
            "should_use_ai_feedback": False,
        }

    if transcription_clean == target_character:
        return {
            "accuracy": 100.0,
            "grade": "S",
            "feedback": (
                f"Perfect! You correctly wrote {target_character}. "
                "Excellent stroke accuracy!"
            ),
            "stroke_order_correct": True,
            "detection_mode": "exact_match",
            "should_use_ai_feedback": False,
        }

    if target_character in transcription_clean:
        return {
            "accuracy": 88.0,
            "grade": "A",
            "feedback": (
                f"Very good! You wrote {target_character} correctly. "
                "The character is clear and recognizable."
            ),
            "stroke_order_correct": True,
            "detection_mode": "contains_target",
            "should_use_ai_feedback": False,
        }

    from Levenshtein import distance

    dist = distance(transcription_clean, target_character)
    max_len = max(len(transcription_clean), len(target_character))
    similarity = 1 - (dist / max_len) if max_len > 0 else 0
    char_similarity = (
        0.75
        if target_character
        and transcription_clean
        and transcription_clean[0] == target_character[0]
        else 0.2
    )
    accuracy = max(
        25.0,
        min(92.0, (similarity * 0.65 + char_similarity * 0.35) * 100),
    )

    if accuracy >= 80:
        return {
            "accuracy": accuracy,
            "grade": "A",
            "feedback": (
                f"Good attempt! Your drawing is close to {target_character}. "
                "Keep practicing to improve accuracy."
            ),
            "stroke_order_correct": True,
            "detection_mode": "high_similarity",
            "should_use_ai_feedback": True,
        }

    if accuracy >= 60:
        return {
            "accuracy": accuracy,
            "grade": "B",
            "feedback": (
                f"Decent attempt. You're getting closer to {target_character}. "
                "Focus on stroke order and proportions."
            ),
            "stroke_order_correct": None,
            "detection_mode": "medium_similarity",
            "should_use_ai_feedback": True,
        }

    return {
        "accuracy": accuracy,
        "grade": "C",
        "feedback": (
            f"Keep practicing! Your drawing doesn't quite match {target_character}. "
            "Try following the stroke guide more carefully."
        ),
        "stroke_order_correct": False,
        "detection_mode": "low_similarity",
        "should_use_ai_feedback": False,
    }


class JapaneseApp:
    def __init__(self):
        self.client = Groq(api_key=os.environ.get("GROQ_API_KEY"))
        self.api_base_url = os.environ.get(
            "API_BASE_URL", os.environ.get("GO_BACKEND_URL", "http://localhost:8080")
        ).rstrip("/")
        self.llm_model = os.environ.get("LLM_MODEL", "openai/gpt-oss-20b")
        self.llm_temperature = float(os.environ.get("LLM_TEMPERATURE", "0.3"))
        self.llm_max_tokens = int(os.environ.get("LLM_MAX_TOKENS", "1536"))
        self.kanji_ocr_v2_enabled = parse_bool_env(
            os.environ.get("KANJI_OCR_V2_ENABLED"),
            default=True,
        )
        self.kanji_ocr_debug = parse_bool_env(
            os.environ.get("KANJI_OCR_DEBUG"),
            default=False,
        )
        self.current_word = None
        self.current_sentence = None

        try:
            api_key = os.environ.get("GOOGLE_API_KEY", "").strip()
            if not api_key:
                raise ValueError("GOOGLE_API_KEY environment variable is not set")

            self.vision_client = vision.ImageAnnotatorClient(
                client_options={"api_key": api_key}
            )
            logger.info(
                "Google Cloud Vision client initialized successfully with API key"
            )
        except (
            GoogleAPIError,
            GoogleAuthError,
            ValueError,
            OSError,
            RuntimeError,
        ) as exc:
            logger.error("Vision initialization failed (%s)", type(exc).__name__)
            raise RuntimeError(
                "Failed to initialize Google Cloud Vision client. Please check your API key."
            ) from None

    def ocr_image(
        self,
        image: Image.Image,
        language_hints: list[str] | None = None,
    ) -> str:
        """Use Google Cloud Vision API to perform OCR on a PIL image."""
        try:
            buffered = io.BytesIO()
            image.save(buffered, format="PNG")
            content = buffered.getvalue()

            vision_image = vision.Image(content=content)

            request_kwargs: dict[str, Any] = {"image": vision_image}
            if language_hints:
                request_kwargs["image_context"] = vision.ImageContext(
                    language_hints=language_hints
                )
            response = self.vision_client.text_detection(**request_kwargs)

            if response.error.message:
                logger.error("Vision could not process the image")
                return ""

            if response.text_annotations:
                return response.text_annotations[0].description.strip()

            return ""
        except (
            GoogleAPIError,
            GoogleAuthError,
            OSError,
            ValueError,
            RuntimeError,
        ) as exc:
            logger.error("OCR failed (%s)", type(exc).__name__)
            return ""

    def grade_submission(self, transcription: str, target: str) -> tuple[str, str]:
        """Grade the submission based on transcription and target text."""
        try:
            transcription = transcription.strip()
            target = target.strip()

            if transcription == target:
                return "S", "Perfect! Your writing matches exactly."

            if target in transcription:
                return "A", "Good job! The target text was found within your writing."

            from Levenshtein import distance

            dist = distance(transcription, target)
            max_len = max(len(transcription), len(target))
            similarity = 1 - (dist / max_len)

            if similarity >= 0.8:
                return (
                    "A",
                    f"Very close! Your writing is {similarity:.0%} similar to the target.",
                )
            elif similarity >= 0.6:
                return (
                    "B",
                    f"Good attempt! Your writing is {similarity:.0%} similar to the target.",
                )
            else:
                return (
                    "C",
                    f"Keep practicing! Your writing is {similarity:.0%} similar to the target.",
                )

        except (TypeError, ValueError, AttributeError, OverflowError) as exc:
            logger.error("Grading failed (%s)", type(exc).__name__)
            return "C", "Error in grading. Please try again."

    def process_word_image(
        self, image: Image.Image, target_word=None
    ) -> tuple[str, str, str, str]:
        """Process a word submission image and return feedback."""
        try:
            target = target_word or (
                self.current_word.get("japanese") if self.current_word else ""
            )
            if not target:
                raise ValueError("No target word provided")

            transcription = self.ocr_image(image)
            if not transcription:
                return (
                    "",
                    target,
                    "C",
                    "Could not recognize any text. Please try writing more clearly.",
                )

            grade, feedback = self.grade_submission(transcription, target)

            return transcription, target, grade, feedback

        except (ValueError, OSError, RuntimeError) as exc:
            logger.error("Failed to grade word image (%s)", type(exc).__name__)
            return "", target, "C", "Error processing submission. Please try again."

    def process_sentence_image(
        self, image: Image.Image, target_sentence=None
    ) -> tuple[str, str, str, str]:
        """Process a sentence submission image and return feedback."""
        try:
            target = target_sentence or (
                self.current_sentence_data.sentence
                if hasattr(self, "current_sentence_data")
                else ""
            )
            if not target:
                raise ValueError("No target sentence provided")

            transcription = self.ocr_image(image)
            if not transcription:
                return (
                    "",
                    target,
                    "C",
                    "Could not recognize any text. Please try writing more clearly.",
                )

            grade, feedback = self.grade_submission(transcription, target)

            return transcription, target, grade, feedback

        except (ValueError, OSError, RuntimeError) as exc:
            logger.error("Failed to grade sentence image (%s)", type(exc).__name__)
            return "", target, "C", "Error processing submission. Please try again."

    def get_random_word(self, token: str | None = None):
        url = f"{self.api_base_url}/api/langportal/words/random"
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code != 200:
            raise ValueError(f"Word service returned HTTP {response.status_code}")

        word = response.json()
        japanese = (
            (word.get("japanese") or word.get("kana"))
            if isinstance(word, dict)
            else None
        )
        if not isinstance(japanese, str) or not japanese.strip():
            raise ValueError("The word has no readable form.")

        self.current_word = {
            "japanese": japanese,
            "english": word.get("english", ""),
            "romaji": word.get("romaji", ""),
            "parts": word.get("parts", {"type": "noun"}),
            "id": word.get("id", 0),
        }
        return (
            japanese,
            self.current_word["english"],
            self.current_word["romaji"],
            "Write this word in Japanese characters",
        )

    def _complete(self, system: str, prompt: str, *, json_mode: bool = False) -> str:
        """Return only a complete final answer from Groq."""
        options: dict[str, Any] = {}
        if json_mode:
            options["response_format"] = {"type": "json_object"}
        if self.llm_model in {"openai/gpt-oss-20b", "openai/gpt-oss-120b"}:
            options["extra_body"] = {
                "reasoning_effort": "low",
                "include_reasoning": False,
            }

        try:
            response = self.client.chat.completions.create(
                model=self.llm_model,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": prompt},
                ],
                temperature=self.llm_temperature,
                max_completion_tokens=self.llm_max_tokens,
                **options,
            )
            choice = response.choices[0]
            content = (choice.message.content or "").strip()
        except (GroqError, ValueError, TypeError, AttributeError, IndexError):
            raise ValueError("Writing feedback unavailable.") from None

        if choice.finish_reason != "stop" or not content:
            raise ValueError("Incomplete writing feedback.")
        return content

    def _word_feedback(self, target: str, transcription: str) -> str:
        return self._complete(
            GRADING_SYSTEM_MESSAGE,
            f"Target word: {target}\nSubmission: {transcription}\n"
            "Provide brief feedback on accuracy and writing quality.",
        )

    def _sentence_feedback(
        self, target: str | None, transcription: str
    ) -> tuple[str, str, str]:
        translation = self._complete(
            TRANSLATION_SYSTEM_MESSAGE,
            TRANSLATION_USER_TEMPLATE.format(text=transcription),
        )
        result = self._complete(
            GRADING_SYSTEM_MESSAGE,
            GRADING_USER_TEMPLATE.format(
                target_sentence=target,
                submission=transcription,
                translation=translation,
            ),
        )
        grade = next((g for g in ("S", "A", "B") if f"Grade: {g}" in result), "C")
        return translation, grade, result.split("Feedback:")[-1].strip()

    def generate_sentence(self, word):
        """Generate a sentence using Groq API with JSON mode"""
        japanese = word.get("japanese")
        if isinstance(japanese, str) and japanese.strip() in {"ちくちく", "ちくちくと"}:
            self.current_sentence_data = PRICKLING_SENTENCE
            return self.current_sentence_data.sentence

        try:
            sentence_schema = json.dumps(Sentence.model_json_schema(), indent=2)

            system_message = (
                SENTENCE_SYSTEM_MESSAGE
                + f"""
The JSON object must exactly follow this schema: {sentence_schema}

Here's a specific example of the expected format:
{{
  "sentence": "彼女は学生です。", 
  "english": "She is a student.",
  "kanji": "学生",  
  "romaji": "kanojo wa gakusei desu."
}}

Make sure all fields are filled with appropriate values. If there are no kanji characters, still include the field with an empty string.
"""
            )

            content = self._complete(
                system_message,
                SENTENCE_USER_TEMPLATE.format(word=word.get("japanese", "")),
                json_mode=True,
            )

            sentence_data = Sentence.model_validate_json(content)

            self.current_sentence_data = sentence_data

            return sentence_data.sentence
        except ValueError:
            logger.warning("Could not generate structured sentence. Trying plain text.")
            try:
                fallback_sentence = self._complete(
                    "You are a Japanese language teacher. Generate a simple Japanese sentence using the provided word.",
                    f"Create a very simple sentence using the Japanese word '{word.get('japanese', '')}'. "
                    "Return only the sentence in Japanese without any explanation.",
                )

                self.current_sentence_data = Sentence(
                    sentence=fallback_sentence,
                    english=f"Sentence with {word.get('english', '')}",
                    kanji=word.get("japanese", ""),
                    romaji=word.get("romaji", ""),
                )

                return fallback_sentence
            except ValueError:
                raise ValueError("Could not generate a practice sentence.") from None

    def get_random_word_and_sentence(self):
        """Get a random word and generate a sentence"""
        logger.debug("Getting random word and generating sentence")

        self.get_random_word()
        self.current_sentence = self.generate_sentence(self.current_word)
        sentence = self.current_sentence_data
        return (
            sentence.sentence,
            f"English: {sentence.english}",
            f"Kanji: {sentence.kanji}",
            f"Reading: {sentence.romaji}",
        )

    def grade_word_submission(self, image):
        """Process a word submission and grade it using OCR and rubric feedback."""
        word = self.current_word or {}
        if not word.get("japanese"):
            return "", "", "C", "Choose a word before submitting."
        try:
            transcription = self.ocr_image(image)

            if transcription == word.get("japanese"):
                grade = "S"
                feedback = "Perfect match! Excellent writing."
            elif transcription == word.get("romaji"):
                grade = "A"
                feedback = "Very good! The characters are clear and correct."
            else:
                feedback = self._word_feedback(word.get("japanese", ""), transcription)
                grade = "B" if "good" in feedback.lower() else "C"

            return transcription, word.get("japanese", ""), grade, feedback

        except (OSError, ValueError, RuntimeError) as exc:
            logger.error("Word grading failed (%s)", type(exc).__name__)
            return (
                "Error processing submission",
                word["japanese"],
                "C",
                "Could not grade this word. Please try again.",
            )

    def grade_sentence_submission(self, image):
        """Process a sentence submission and grade it using OCR and Groq."""
        try:
            logger.info("Performing OCR with Google Vision API")
            transcription = self.ocr_image(image)

            translation, grade, feedback = self._sentence_feedback(
                self.current_sentence, transcription
            )
            return transcription, translation, grade, feedback

        except (OSError, ValueError, RuntimeError) as exc:
            logger.error("Sentence grading failed (%s)", type(exc).__name__)
            return (
                "Error processing submission",
                "Error processing submission",
                "C",
                "Could not grade this sentence. Please try again.",
            )

    @staticmethod
    def _canvas_image(canvas: np.ndarray) -> Image.Image:
        if canvas is None:
            raise ValueError("No canvas data provided")
        if not isinstance(canvas, np.ndarray):
            raise TypeError("Invalid canvas data type")
        try:
            return Image.fromarray(canvas.astype("uint8"))
        except (ValueError, TypeError, IndexError, OverflowError) as exc:
            raise ValueError("Invalid canvas image data") from exc

    def grade_word_canvas_submission(self, canvas_image: np.ndarray):
        with self._canvas_image(canvas_image) as image:
            return self.process_word_image(image)

    def grade_sentence_canvas_submission(self, canvas_image: np.ndarray):
        with self._canvas_image(canvas_image) as image:
            return self.process_sentence_image(image)

    def process_kanji_image(
        self, image: Image.Image, kanji_id: int, target_character: str
    ) -> tuple[float, str, str, bool | None, str, float | None, str]:
        """
        Process a kanji drawing submission and return score plus OCR diagnostics.

        Args:
            image: PIL Image of the user's drawing
            kanji_id: The kanji ID being practiced
            target_character: The target kanji character

        Returns:
            Tuple of:
              - accuracy (0-100)
              - grade (S/A/B/C)
              - feedback
              - stroke_order_correct (bool | None)
              - recognized_text (cleaned OCR text)
              - ocr_confidence (0.0-1.0)
              - detection_mode (scoring branch identifier)
        """
        try:
            target_character = target_character.strip()
            normalized_image = flatten_to_white_background(image)
            ink_ratio = calculate_ink_ratio(normalized_image)

            ocr_variants: list[tuple[str, Image.Image]] = [
                ("original", normalized_image)
            ]
            if self.kanji_ocr_v2_enabled:
                grayscale = ImageOps.grayscale(normalized_image)
                ocr_variants.extend(
                    [
                        ("autocontrast", ImageOps.autocontrast(grayscale)),
                        ("preprocessed", preprocess_kanji_for_ocr(normalized_image)),
                    ]
                )

            ocr_candidates: list[dict[str, str]] = []
            for variant_name, variant_image in ocr_variants:
                raw_text = self.ocr_image(variant_image, language_hints=["ja"])
                ocr_candidates.append({"variant": variant_name, "raw_text": raw_text})

            best_candidate = select_best_kanji_candidate(
                ocr_candidates, target_character
            )
            transcription_clean = best_candidate["cjk_text"]
            ocr_confidence = float(best_candidate["ocr_confidence"])
            scoring = score_kanji_attempt(
                target_character, transcription_clean, ink_ratio
            )

            accuracy = float(scoring["accuracy"])
            grade = str(scoring["grade"])
            feedback = str(scoring["feedback"])
            stroke_order_correct = scoring["stroke_order_correct"]
            detection_mode = str(scoring["detection_mode"])

            if scoring["should_use_ai_feedback"]:
                try:
                    ai_feedback = self._complete(
                        "You are a Japanese language teacher providing feedback "
                        "on kanji writing practice. Be concise, encouraging, and specific.",
                        f"Target kanji: {target_character}\n"
                        f"Recognized: {transcription_clean}\n"
                        f"Accuracy: {accuracy:.1f}%\n"
                        "Give two short improvement tips.",
                    )
                    if ai_feedback:
                        feedback = f"{feedback}\n\n{ai_feedback}"
                except ValueError:
                    logger.warning("Kanji feedback unavailable")

            if self.kanji_ocr_debug:
                logger.debug("Kanji OCR evaluated %d variants", len(ocr_candidates))

            return (
                accuracy,
                grade,
                feedback,
                stroke_order_correct,
                transcription_clean,
                ocr_confidence,
                detection_mode,
            )

        except (ValueError, OSError, RuntimeError, Image.DecompressionBombError) as exc:
            logger.error("Kanji processing failed (%s)", type(exc).__name__)
            return (
                0.0,
                "C",
                "Error processing kanji drawing. Please try again.",
                None,
                "",
                None,
                "error",
            )
