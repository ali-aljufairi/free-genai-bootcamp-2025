import logging
import os
from typing import Any

import requests

logger = logging.getLogger(__name__)


def get_go_backend_url() -> str:
    return os.getenv("GO_BACKEND_URL", "http://localhost:8080").rstrip("/")


def _get(
    path: str, token: str, params: dict[str, str | int] | None = None
) -> dict[str, Any] | None:
    try:
        response = requests.get(
            f"{get_go_backend_url()}/api/langportal/{path}",
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            params=params,
            timeout=5,
        )
        if response.status_code != 200:
            logger.warning("Go backend returned status %d", response.status_code)
            return None
        data = response.json()
    except (requests.RequestException, ValueError) as exc:
        logger.warning("Go backend request failed (%s)", type(exc).__name__)
        return None
    return data if isinstance(data, dict) else None


def get_user_profile(token: str) -> dict[str, Any] | None:
    return _get("users/me", token)


def get_random_kanji(
    token: str, jlpt_level: int | None = None
) -> dict[str, Any] | None:
    params: dict[str, str | int] = {"has_svg": "true"}
    if jlpt_level:
        params["jlpt"] = jlpt_level
    return _get("kanji/random", token, params)
