"""Exercise the real planner email template offline, without reading private config."""

import importlib.util
import logging
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch


class PlanDelivery(unittest.TestCase):
    def setUp(self):
        self.send = Mock(return_value=True)
        path = (
            Path(__file__).resolve().parents[1]
            / "nodes"
            / "learning_plan_email_node.py"
        )
        spec = importlib.util.spec_from_file_location("test_delivery_node", path)
        self.node = importlib.util.module_from_spec(spec)
        with patch.dict(
            "sys.modules",
            {
                "config": SimpleNamespace(
                    GMAIL_USER="fixture", GMAIL_PASSWORD="fixture"
                ),
                "utils.email_utils": SimpleNamespace(send_email=self.send),
                "models.schemas": SimpleNamespace(State=dict),
            },
        ):
            spec.loader.exec_module(self.node)
        self.address = "study@example.invalid"
        self.data = {
            "user_id": 123,
            "learning_goal": "Study <kana>",
            "learning_plan": {"short_term_goals": ["Write あ"]},
            "user_data": {"profile": {"email": self.address}},
        }

    def test_recipient_and_template(self):
        with self.assertLogs(self.node.logger, logging.INFO) as logs:
            result = self.node.send_learning_plan_email_node(self.data)
        self.assertEqual(result, {"email_sent": True, "email_recipient": self.address})
        self.send.assert_called_once()
        self.assertEqual(self.send.call_args.args, (self.address,))
        self.assertNotIn("<kana>", self.send.call_args.kwargs["body"])
        self.assertNotIn(self.address, str(logs.output))

    def test_failed_delivery_is_private(self):
        self.send.side_effect = RuntimeError("private transport failure")
        with self.assertLogs(self.node.logger, logging.ERROR) as logs:
            result = self.node.send_learning_plan_email_node(self.data)
        self.assertEqual(result, {"email_sent": False})
        self.assertNotIn("private transport failure", str(logs.output))
        self.assertNotIn(self.address, str(logs.output))

    def test_missing_recipient_or_credentials(self):
        self.assertFalse(
            self.node.send_learning_plan_email_node({**self.data, "user_data": {}}).get(
                "email_sent"
            )
        )
        self.node.GMAIL_PASSWORD = ""
        self.assertFalse(
            self.node.send_learning_plan_email_node(self.data)["email_sent"]
        )
        self.send.assert_not_called()
