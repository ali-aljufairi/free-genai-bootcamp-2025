"""
LangGraph workflow definition for Learning Plan Generator.
"""

from langgraph.graph import END, START, StateGraph
from models.schemas import State
from nodes.learning_plan_email_node import send_learning_plan_email_node
from nodes.learning_resources_search_node import learning_resources_search_node
from nodes.plan_generation_node import plan_generation_node
from nodes.plan_optimization_node import plan_optimization_node
from nodes.resource_recommendation_node import resource_recommendation_node
from nodes.user_analysis_node import user_analysis_node
from nodes.weakness_identification_node import weakness_identification_node
from nodes.youtube_learning_videos_node import youtube_learning_videos_node


class PlanState(State, total=False):
    """Delivery fields are graph channels, just like the plan and recommendations."""

    email_sent: bool
    email_recipient: str


def create_learning_plan_graph(*, deliver: bool = True):
    """
    Create and compile the Learning Plan Generator workflow graph.

    Returns:
        object: The compiled LangGraph workflow
    """
    builder = StateGraph(PlanState)

    builder.add_node("user_analysis", user_analysis_node)
    builder.add_node("weakness_identification", weakness_identification_node)
    builder.add_node("learning_resources_search", learning_resources_search_node)
    builder.add_node("youtube_videos_search", youtube_learning_videos_node)
    builder.add_node("plan_generation", plan_generation_node)
    builder.add_node("resource_recommendation", resource_recommendation_node)
    builder.add_node("plan_optimization", plan_optimization_node)
    if deliver:
        builder.add_node("send_email", send_learning_plan_email_node)

    builder.add_edge(START, "user_analysis")
    builder.add_edge("user_analysis", "weakness_identification")
    builder.add_edge("weakness_identification", "learning_resources_search")
    builder.add_edge("weakness_identification", "youtube_videos_search")
    builder.add_edge("learning_resources_search", "plan_generation")
    builder.add_edge("youtube_videos_search", "plan_generation")
    builder.add_edge("plan_generation", "resource_recommendation")
    builder.add_edge("resource_recommendation", "plan_optimization")
    if deliver:
        builder.add_edge("plan_optimization", "send_email")
        builder.add_edge("send_email", END)
    else:
        builder.add_edge("plan_optimization", END)

    graph = builder.compile()
    return graph


def run_learning_plan_generator(
    user_id: int,
    learning_goal: str | None = None,
    token: str | None = None,
    *,
    deliver: bool = True,
):
    """
    Run the Learning Plan Generator workflow.

    Args:
        user_id (int): The user's database ID
        learning_goal (str, optional): Optional learning goal from user
        token (str, optional): JWT token for calling Go backend API

    Returns:
        dict: The complete learning plan data including analysis, weaknesses, plan, and recommendations
    """
    graph = create_learning_plan_graph(deliver=deliver)

    initial_state = {
        "user_id": user_id,
        "learning_goal": learning_goal,
        "token": token,
    }

    result = graph.invoke(initial_state)
    plan = result.get("learning_plan")
    if not isinstance(plan, dict) or not plan:
        raise ValueError("No learning plan was generated")

    weaknesses = result.get("weaknesses") or {
        "kanji_weaknesses": [],
        "vocabulary_weaknesses": [],
        "grammar_weaknesses": [],
        "summary": plan.get("weak_areas_summary", ""),
        "priority_focus": "",
    }

    next_steps = []
    features = plan.get("recommended_features")
    if isinstance(features, list):
        for feature in features[:3]:
            if isinstance(feature, dict) and feature.get("feature_name"):
                next_steps.append(
                    f"Start {feature['feature_name']}: {feature.get('description', '')}"
                )
    weeks = plan.get("weekly_plans")
    if isinstance(weeks, list) and weeks and isinstance(weeks[0], dict):
        goals = weeks[0].get("goals")
        if isinstance(goals, list) and goals and isinstance(goals[0], dict):
            first_day = goals[0]
            next_steps.append(
                f"Today's goal: Review {first_day.get('kanji_reviews', 0)} kanji, "
                f"{first_day.get('vocabulary_reviews', 0)} vocabulary words"
            )

    return {
        "user_data": result.get("user_data", {}),
        "weaknesses": weaknesses,
        "learning_plan": plan,
        "recommendations": result.get("recommendations", {}),
        "email_sent": result.get("email_sent") is True,
        "email_recipient": result.get("email_recipient"),
        "next_steps": next_steps,
    }
