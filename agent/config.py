"""
Configuration settings for Agent application.
"""

import os

from dotenv import load_dotenv
from googleapiclient.discovery import build
from langchain_groq import ChatGroq
from tavily import TavilyClient

load_dotenv()

GROQ_API_KEY = os.environ.get("GROQ_API_KEY")
TAVILY_API_KEY = os.environ.get("TAVILY_API_KEY")
YOUTUBE_API_KEY = os.environ.get("YOUTUBE_API_KEY")
GMAIL_USER = os.environ.get("GMAIL_USER")
GMAIL_PASSWORD = os.environ.get("GMAIL_PASS")

SMTP_SERVER = "smtp.gmail.com"
SMTP_PORT = 587

DEBUG = os.environ.get("DEBUG", "False").lower() == "true"

LLM_MODEL = os.environ.get("LLM_MODEL", "openai/gpt-oss-120b")
LLM_MAX_TOKENS = int(os.environ.get("LLM_MAX_TOKENS", "8192"))

completion_options: dict[str, object] = {"max_completion_tokens": LLM_MAX_TOKENS}
if LLM_MODEL in {"openai/gpt-oss-120b", "openai/gpt-oss-20b"}:
    completion_options.update(
        response_format={"type": "json_object"},
        extra_body={"reasoning_effort": "low", "include_reasoning": False},
    )

llm = ChatGroq(
    model=LLM_MODEL,
    api_key=GROQ_API_KEY,
    temperature=0.6,
    model_kwargs=completion_options,
)

tavily_client = TavilyClient(api_key=TAVILY_API_KEY) if TAVILY_API_KEY else None

youtube = (
    build("youtube", "v3", developerKey=YOUTUBE_API_KEY) if YOUTUBE_API_KEY else None
)
