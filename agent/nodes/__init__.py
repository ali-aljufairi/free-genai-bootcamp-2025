from groq import GroqError
from langchain_core.exceptions import LangChainException

MODEL_ERRORS = (
    GroqError,
    LangChainException,
    ValueError,
    TypeError,
    KeyError,
    IndexError,
    AttributeError,
)
