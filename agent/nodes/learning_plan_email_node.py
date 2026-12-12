"""
Email node for Learning Plan Generator.
"""

import logging
import os

from config import GMAIL_PASSWORD, GMAIL_USER
from jinja2 import Environment, FileSystemLoader, TemplateError, select_autoescape
from models.schemas import State
from utils.email_utils import send_email

logger = logging.getLogger(__name__)
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)


def send_learning_plan_email_node(state: State):
    """
    Generate and send email with learning plan.

    Args:
        state: The current state with learning_plan and user_data

    Returns:
        dict: Delivery status and the confirmed recipient on success
    """
    try:
        learning_plan = state.get("learning_plan")
        user_data = state.get("user_data", {})
        user_id = state.get("user_id")
        learning_goal = state.get("learning_goal")

        if not learning_plan:
            logger.warning("No learning_plan in state, skipping email")
            return {}

        if not user_id:
            logger.warning("No user_id in state, skipping email")
            return {}

        recipient_email = None
        if user_data and user_data.get("profile"):
            recipient_email = user_data["profile"].get("email")

        if not recipient_email:
            logger.warning("Account email unavailable, skipping email")
            return {}

        if not GMAIL_USER or not GMAIL_PASSWORD:
            logger.warning("Email configuration not available, skipping email send")
            return {"email_sent": False, "reason": "Email configuration not available"}

        template_dir = os.path.join(
            os.path.dirname(__file__), "..", "utils", "email_templates"
        )
        env = Environment(
            loader=FileSystemLoader(template_dir),
            autoescape=select_autoescape(["html", "xml"]),
        )
        template = env.get_template("learning_plan_email.html")

        goal_text = f" Your goal: {learning_goal}." if learning_goal else ""
        template_data = {
            "subject": "Your Personalized Japanese Learning Plan - Ready to Start!",
            "heading": "Your Personalized Learning Plan",
            "introduction": f"Based on your progress and goals, we've created a customized study plan to help you improve your Japanese language skills.{goal_text}",
            "current_level_assessment": learning_plan.get(
                "current_level_assessment", ""
            ),
            "weak_areas_summary": learning_plan.get("weak_areas_summary", ""),
            "short_term_goals": learning_plan.get("short_term_goals", []),
            "medium_term_goals": learning_plan.get("medium_term_goals", []),
            "long_term_goals": learning_plan.get("long_term_goals", []),
            "recommended_features": learning_plan.get("recommended_features", []),
            "study_tips": learning_plan.get("study_tips", []),
            "external_resources": learning_plan.get("external_resources", []),
            "youtube_videos": learning_plan.get("youtube_videos", []),
        }

        html_content = template.render(**template_data)

        email_sent = send_email(
            recipient_email,
            subject=template_data["subject"],
            body=html_content,
        )

        if email_sent:
            logger.info("Learning plan email sent")
            return {"email_sent": True, "email_recipient": recipient_email}
        else:
            logger.error("Learning plan email failed")
            return {"email_sent": False}

    except (
        TemplateError,
        OSError,
        RuntimeError,
        ValueError,
        TypeError,
        AttributeError,
        KeyError,
    ):
        logger.error("Learning plan email failed")
        return {"email_sent": False}
