import os

from dotenv import load_dotenv

load_dotenv()

DEFAULT_LANGUAGES = [
    "English",
    "Hindi",
    "Kannada",
]


def _parse_languages(raw_languages: str | None) -> list[str]:
    if not raw_languages:
        return DEFAULT_LANGUAGES

    languages = [language.strip() for language in raw_languages.split(",") if language.strip()]
    return languages or DEFAULT_LANGUAGES


LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai").strip().lower()
LLM_MODEL = os.getenv("LLM_MODEL", "gpt-4o").strip()
OPENAI_BASE_URL = os.getenv("OPENAI_BASE_URL")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
HF_TOKEN = os.getenv("HF_TOKEN")
HF_EMBEDDING_MODEL = os.getenv("HF_EMBEDDING_MODEL", "all-MiniLM-L6-v2").strip()
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").strip()
SUPPORTED_LANGUAGES = _parse_languages(os.getenv("SUPPORTED_LANGUAGES"))


def is_provider_configured() -> bool:
    if LLM_PROVIDER == "anthropic":
        return bool(ANTHROPIC_API_KEY)
    if LLM_PROVIDER == "gemini":
        return bool(GEMINI_API_KEY)

    return bool(OPENAI_API_KEY)
