"""Planner failures must not log a learner's activity or a provider's response."""

import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import requests
from groq import GroqError
from langchain_core.runnables import RunnableLambda


class PlannerFailureTests(unittest.TestCase):
    def setUp(self):
        config = SimpleNamespace(
            DEBUG=False,
            llm=RunnableLambda(Mock(side_effect=GroqError("private model response"))),
            youtube=Mock(),
            tavily_client=Mock(),
        )
        self.enterContext(patch.dict("sys.modules", {"config": config}))
        self.state = {
            "user_id": 834721,
            "learning_goal": "private study goal",
            "token": "private token",
            "user_data": {"profile": {"current_jlpt_level": 5}},
        }

    def test_model_failure_keeps_the_previous_state(self):
        from nodes.plan_generation_node import plan_generation_node

        with self.assertLogs(level="ERROR") as logs:
            result = plan_generation_node(self.state)
        self.assertEqual(result, self.state)
        self.assertIn("GroqError", str(logs.output))
        self.assertNotIn("private", str(logs.output))

    def test_optional_searches_recover_without_logging_queries(self):
        from nodes import learning_resources_search_node as resources
        from nodes import youtube_learning_videos_node as videos

        resources.tavily_client.search.side_effect = requests.Timeout("private query")
        videos.youtube.search.side_effect = TimeoutError("private URL")
        with self.assertLogs(level="INFO") as logs:
            links = resources.learning_resources_search_node(self.state)
            clips = videos.youtube_learning_videos_node(self.state)
        self.assertEqual(links, {"learning_resources": []})
        self.assertEqual(clips, {"youtube_videos": []})
        self.assertNotIn("private", str(logs.output))

    @patch("requests.get")
    def test_profile_failure_hides_backend_content_and_learner_id(self, get):
        from nodes.user_analysis_node import user_analysis_node

        get.return_value = SimpleNamespace(status_code=503, text="private profile")
        with self.assertLogs(level="INFO") as logs:
            result = user_analysis_node(self.state)
        self.assertEqual(result["user_data"]["progress"], {})
        self.assertIn("503", str(logs.output))
        self.assertNotIn("private", str(logs.output))
        self.assertNotIn(str(self.state["user_id"]), str(logs.output))
