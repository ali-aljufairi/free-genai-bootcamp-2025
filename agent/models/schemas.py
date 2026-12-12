"""
Pydantic models for Learning Plan Generator application.
"""

from typing import Any

from pydantic import BaseModel, Field
from typing_extensions import TypedDict


class WeakArea(BaseModel):
    """Represents a weak area in learning."""

    category: str = Field(..., description="Category: kanji, vocabulary, or grammar")
    item_id: int | None = Field(None, description="ID of the item")
    name: str = Field(..., description="Name or character of the item")
    accuracy: float = Field(..., description="Current accuracy percentage")
    jlpt_level: int | None = Field(None, description="JLPT level")
    details: dict[str, Any] | None = Field(None, description="Additional details")


class WeaknessAnalysis(BaseModel):
    """Analysis of user's weak areas."""

    kanji_weaknesses: list[WeakArea] = Field(
        default_factory=list, description="Weak kanji areas"
    )
    vocabulary_weaknesses: list[WeakArea] = Field(
        default_factory=list, description="Weak vocabulary areas"
    )
    grammar_weaknesses: list[WeakArea] = Field(
        default_factory=list, description="Weak grammar areas"
    )
    summary: str = Field(..., description="Summary of overall weaknesses")
    priority_focus: str = Field(..., description="Highest priority area to focus on")


class DailyGoal(BaseModel):
    """Daily study goal."""

    day: int = Field(..., description="Day number (1-7 for weekly plan)")
    kanji_reviews: int = Field(default=0, description="Number of kanji to review")
    vocabulary_reviews: int = Field(
        default=0, description="Number of vocabulary words to review"
    )
    grammar_practice: int = Field(default=0, description="Number of grammar exercises")
    jlpt_questions: int = Field(
        default=0, description="Number of JLPT questions to practice"
    )
    estimated_time_minutes: int = Field(
        default=30, description="Estimated time in minutes"
    )


class WeeklyFocus(BaseModel):
    """Weekly focus area."""

    week: int = Field(..., description="Week number")
    primary_focus: str = Field(
        ..., description="Primary focus area: kanji, vocabulary, grammar, or jlpt"
    )
    secondary_focus: str | None = Field(None, description="Secondary focus area")
    goals: list[DailyGoal] = Field(..., description="Daily goals for this week")


class SoramiFeatureRecommendation(BaseModel):
    """Recommendation for using a Sorami feature."""

    feature_name: str = Field(
        ...,
        description="Feature name: srs_review, jlpt_practice, kanji_study, grammar_study, word_builder",
    )
    feature_url: str = Field(..., description="URL path to the feature")
    description: str = Field(..., description="Why this feature is recommended")
    priority: int = Field(default=1, description="Priority level (1-5, 1 is highest)")
    content_ids: list[int] | None = Field(
        None, description="Specific content IDs to focus on"
    )


class ExternalLearningResource(BaseModel):
    """External learning resource found via web search."""

    title: str = Field(..., description="Title of the resource")
    url: str = Field(..., description="URL of the resource")
    description: str = Field(..., description="Description or summary of the resource")
    relevance_score: float | None = Field(
        None, description="Relevance score from search"
    )


class YouTubeLearningVideo(BaseModel):
    """YouTube learning video recommendation."""

    video_id: str = Field(..., description="YouTube video ID")
    title: str = Field(..., description="Video title")
    url: str = Field(..., description="YouTube video URL")
    description: str | None = Field(None, description="Video description")
    channel_title: str | None = Field(None, description="Channel name")
    thumbnail: str | None = Field(None, description="Thumbnail URL")


class LearningPlan(BaseModel):
    """Personalized learning plan."""

    current_level_assessment: str = Field(
        ..., description="Assessment of user's current JLPT level and progress"
    )
    weak_areas_summary: str = Field(..., description="Summary of identified weak areas")
    short_term_goals: list[str] = Field(..., description="1-week goals")
    medium_term_goals: list[str] = Field(..., description="1-month goals")
    long_term_goals: list[str] = Field(..., description="3-month goals")
    weekly_plans: list[WeeklyFocus] = Field(..., description="Weekly study plans")
    recommended_features: list[SoramiFeatureRecommendation] = Field(
        ..., description="Recommended Sorami features to use"
    )
    external_resources: list[ExternalLearningResource] | None = Field(
        default_factory=list,
        description="External learning resources found via web search",
    )
    youtube_videos: list[YouTubeLearningVideo] | None = Field(
        default_factory=list, description="Recommended YouTube learning videos"
    )
    study_tips: list[str] = Field(
        default_factory=list, description="Personalized study tips"
    )


class PlanRecommendation(BaseModel):
    """Complete learning plan recommendation."""

    learning_plan: LearningPlan
    weaknesses: WeaknessAnalysis
    next_steps: list[str] = Field(..., description="Immediate next steps for the user")


class State(TypedDict):
    """The state object used throughout the LangGraph workflow."""

    user_id: int
    token: str | None
    learning_goal: str | None
    user_data: dict[str, Any]
    weaknesses: WeaknessAnalysis | None
    learning_resources: list[dict[str, Any]] | None
    youtube_videos: list[dict[str, Any]] | None
    learning_plan: LearningPlan | None
    recommendations: PlanRecommendation | None
