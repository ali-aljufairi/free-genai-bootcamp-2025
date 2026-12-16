"""Exercise the real graph with synthetic nodes and no providers or mail."""

import importlib.util
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


class PreviewTests(unittest.TestCase):
    def test_preview_excludes_delivery(self):
        sent = []

        def delivery(state):
            sent.append(state["user_id"])
            return {"email_sent": True}

        def plan(_state):
            return {"learning_plan": {"short_term_goals": ["Study kana"]}}

        def noop(_state):
            return {}

        modules = {}
        for name in (
            "user_analysis",
            "weakness_identification",
            "learning_resources_search",
            "youtube_learning_videos",
            "plan_generation",
            "resource_recommendation",
            "plan_optimization",
            "learning_plan_email",
        ):
            symbol = name + "_node"
            function = plan if name == "plan_generation" else noop
            if name == "learning_plan_email":
                symbol = "send_learning_plan_email_node"
                function = delivery
            modules[f"nodes.{name}_node"] = SimpleNamespace(**{symbol: function})
        spec = importlib.util.spec_from_file_location(
            "preview_graph", Path(__file__).parents[1] / "graph.py"
        )
        graph = importlib.util.module_from_spec(spec)
        with patch.dict("sys.modules", modules):
            spec.loader.exec_module(graph)
        preview = graph.run_learning_plan_generator(1, deliver=False)
        self.assertEqual(preview["learning_plan"]["short_term_goals"], ["Study kana"])
        self.assertFalse(preview["email_sent"])
        self.assertEqual(sent, [])
        self.assertTrue(graph.run_learning_plan_generator(2)["email_sent"])
        self.assertEqual(sent, [2])
