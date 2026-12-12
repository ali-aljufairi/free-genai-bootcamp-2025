"""
Pydantic models for structured data in the Japanese learning application.
"""

from pydantic import BaseModel


class Sentence(BaseModel):
    """
    Model for generated Japanese sentences
    """

    sentence: str
    english: str
    kanji: str | None = ""
    romaji: str


class KanjiResponse(BaseModel):
    """
    Model for kanji data response
    """

    id: int
    character: str
    heisig_en: str | None = None
    meanings: list[str]
    detail: str | None = None
    unicode: str
    onyomi: str | None = None
    kunyomi: str | None = None
    jlpt: int | None = None
    frequency: int | None = None
    components: str | None = None
    stroke_count: int | None = None
    strokes_svg: str | None = None
    audio_path: str | None = None


class KanjiFeedback(BaseModel):
    """
    Model for kanji drawing feedback
    """

    kanji_id: int
    character: str
    accuracy: float
    grade: str
    feedback: str
    stroke_order_correct: bool | None = None
    recognized_text: str | None = None
    ocr_confidence: float | None = None
    detection_mode: str | None = None
