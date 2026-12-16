import base64
import binascii
import io
import logging
import random
from typing import Annotated

import requests
import uvicorn
from auth import get_user_id_from_claims, verify_bearer
from core import JapaneseApp
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from models import KanjiFeedback, KanjiResponse
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel
from utils.go_backend_client import get_random_kanji, get_user_profile

logger = logging.getLogger("fastapi_app")
Claims = Annotated[dict, Depends(verify_bearer)]

api = FastAPI(title="Japanese Writing Practice API")

api.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

japanese_app = JapaneseApp()


class ImageSubmission(BaseModel):
    image: str
    target_word: str | None = None
    target_sentence: str | None = None


class RandomSentenceResponse(BaseModel):
    sentence: str
    english: str
    romaji: str
    word: str


class FeedbackResponse(BaseModel):
    transcription: str
    target: str
    grade: str
    feedback: str


FALLBACK_SENTENCE_POOL = [
    {
        "sentence": "日本語を練習します。",
        "english": "I practice Japanese.",
        "romaji": "nihongo o renshuu shimasu.",
        "word": "日本語",
    },
    {
        "sentence": "毎日少しずつ勉強します。",
        "english": "I study a little every day.",
        "romaji": "mainichi sukoshi zutsu benkyou shimasu.",
        "word": "勉強",
    },
    {
        "sentence": "今日はいい天気です。",
        "english": "The weather is nice today.",
        "romaji": "kyou wa ii tenki desu.",
        "word": "天気",
    },
]


def _extract_bearer_token(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1].strip()
    return None


def _build_random_sentence_response(token: str | None) -> RandomSentenceResponse:
    japanese, _, _, _ = japanese_app.get_random_word(token)
    japanese_app.generate_sentence(japanese_app.current_word)
    sentence = japanese_app.current_sentence_data
    # #136: use the existing fallback pending review of this generated pair.
    if (
        sentence.sentence.strip() == "風がちくちくと吹いている。"
        and sentence.english.strip().lower().rstrip(".") == "the wind is blowing gently"
    ):
        raise ValueError("Sentence awaiting language review")
    return RandomSentenceResponse(
        sentence=sentence.sentence,
        english=sentence.english,
        romaji=sentence.romaji,
        word=japanese,
    )


def _random_sentence(
    authorization: str | None, error_message: str
) -> RandomSentenceResponse:
    try:
        return _build_random_sentence_response(_extract_bearer_token(authorization))
    except (requests.Timeout, requests.ConnectionError, ValueError) as exc:
        logger.warning("Serving a fallback practice sentence (%s)", type(exc).__name__)
        return RandomSentenceResponse(**random.choice(FALLBACK_SENTENCE_POOL))
    except (requests.RequestException, RuntimeError) as exc:
        logger.error("Practice sentence failed (%s)", type(exc).__name__)
        raise HTTPException(status_code=500, detail=error_message) from None


@api.get("/")
async def root():
    return {"message": "Japanese Writing Practice API"}


@api.get("/api/writing/random-sentence", response_model=RandomSentenceResponse)
async def get_random_sentence(
    claims: Claims,
    authorization: str | None = Header(None),
):
    """Generate a random sentence using a random Japanese word"""
    return _random_sentence(authorization, "Error generating random sentence")


@api.get("/api/writing/random-word-sentence", response_model=RandomSentenceResponse)
async def get_random_word_sentence(
    claims: Claims,
    authorization: str | None = Header(None),
):
    """Get a random word and generate a sentence using that word"""
    return _random_sentence(authorization, "Error generating word and sentence")


@api.post("/api/writing/feedback-word", response_model=FeedbackResponse)
async def get_word_feedback(
    submission: ImageSubmission,
    claims: Claims,
    authorization: str | None = Header(None),
):
    """Get feedback on a word writing submission"""
    if not submission.target_word or not submission.target_word.strip():
        raise HTTPException(status_code=400, detail="target_word is required.")
    try:
        image_data = base64.b64decode(submission.image)
        with Image.open(io.BytesIO(image_data)) as image:
            transcription, target, grade, feedback = japanese_app.process_word_image(
                image, submission.target_word
            )

        return FeedbackResponse(
            transcription=transcription, target=target, grade=grade, feedback=feedback
        )
    except (OSError, ValueError, RuntimeError, Image.DecompressionBombError) as exc:
        logger.error("Could not process word submission (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=500, detail="Error processing submission"
        ) from None


@api.post("/api/writing/feedback-sentence", response_model=FeedbackResponse)
async def get_sentence_feedback(
    submission: ImageSubmission,
    claims: Claims,
    authorization: str | None = Header(None),
):
    """Get feedback on a sentence writing submission"""
    if not submission.target_sentence or not submission.target_sentence.strip():
        raise HTTPException(status_code=400, detail="target_sentence is required.")
    try:
        image_data = base64.b64decode(submission.image)
        with Image.open(io.BytesIO(image_data)) as image:
            transcription, target, grade, feedback = (
                japanese_app.process_sentence_image(image, submission.target_sentence)
            )

        return FeedbackResponse(
            transcription=transcription, target=target, grade=grade, feedback=feedback
        )
    except (OSError, ValueError, RuntimeError, Image.DecompressionBombError) as exc:
        logger.error("Could not process sentence submission (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=500, detail="Error processing submission"
        ) from None


@api.get("/api/writing/kanji/random", response_model=KanjiResponse)
async def get_random_kanji_for_practice(
    claims: Claims,
    authorization: str | None = Header(None),
):
    """Get a random kanji with SVG stroke data for practice"""
    try:
        token = _extract_bearer_token(authorization)

        if not token:
            raise HTTPException(status_code=401, detail="Missing bearer token")

        jlpt_level = None
        try:
            user_profile = get_user_profile(token)
            settings = (user_profile or {}).get("settings")
            if isinstance(settings, dict):
                jlpt_level = settings.get("current_jlpt_level")
        except (requests.RequestException, ValueError) as exc:
            logger.warning("Could not fetch practice level (%s)", type(exc).__name__)

        kanji_data = get_random_kanji(token, jlpt_level)

        if not kanji_data:
            raise HTTPException(
                status_code=503,
                detail="Kanji service is temporarily unavailable. Please ensure the Go backend is running on port 8080.",
            )

        return KanjiResponse(
            id=kanji_data.get("id"),
            character=kanji_data.get("character", ""),
            heisig_en=kanji_data.get("heisig_en"),
            meanings=kanji_data.get("meanings", []),
            detail=kanji_data.get("detail"),
            unicode=kanji_data.get("unicode", ""),
            onyomi=kanji_data.get("onyomi"),
            kunyomi=kanji_data.get("kunyomi"),
            jlpt=kanji_data.get("jlpt"),
            frequency=kanji_data.get("frequency"),
            components=kanji_data.get("components"),
            stroke_count=kanji_data.get("stroke_count"),
            strokes_svg=kanji_data.get("strokes_svg"),
            audio_path=kanji_data.get("audio_path"),
        )
    except (requests.RequestException, ValueError, RuntimeError) as exc:
        logger.error("Kanji selection failed (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=500, detail="Error getting random kanji"
        ) from None


class KanjiImageSubmission(BaseModel):
    image: str
    kanji_id: int
    character: str


@api.post("/api/writing/kanji/feedback", response_model=KanjiFeedback)
async def get_kanji_feedback(
    submission: KanjiImageSubmission,
    claims: Claims,
    authorization: str | None = Header(None),
):
    """Get feedback on a kanji drawing submission"""
    try:
        target_character = submission.character.strip()
        if not target_character:
            raise HTTPException(
                status_code=400, detail="Kanji character is required for verification."
            )

        token = _extract_bearer_token(authorization)

        if not token:
            raise HTTPException(status_code=401, detail="Missing bearer token")

        user_id = get_user_id_from_claims(claims, token)
        if not user_id:
            raise HTTPException(status_code=401, detail="Unable to identify user")

        try:
            image_data = base64.b64decode(submission.image, validate=True)
        except (binascii.Error, ValueError):
            raise HTTPException(status_code=400, detail="Invalid base64 image payload")
        try:
            image = Image.open(io.BytesIO(image_data))
        except UnidentifiedImageError:
            raise HTTPException(
                status_code=400, detail="Decoded payload is not a valid image."
            )

        with image:
            (
                accuracy,
                grade,
                feedback,
                stroke_order_correct,
                recognized_text,
                ocr_confidence,
                detection_mode,
            ) = japanese_app.process_kanji_image(
                image, submission.kanji_id, target_character
            )

        return KanjiFeedback(
            kanji_id=submission.kanji_id,
            character=target_character,
            accuracy=accuracy,
            grade=grade,
            feedback=feedback,
            stroke_order_correct=stroke_order_correct,
            recognized_text=recognized_text,
            ocr_confidence=ocr_confidence,
            detection_mode=detection_mode,
        )
    except (OSError, ValueError, RuntimeError, Image.DecompressionBombError) as exc:
        logger.error("Kanji submission failed (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=500, detail="Error processing submission"
        ) from None


if __name__ == "__main__":
    uvicorn.run("api:api", host="0.0.0.0", port=8001, reload=True)
