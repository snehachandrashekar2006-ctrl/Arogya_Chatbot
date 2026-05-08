from functools import lru_cache

LANGUAGE_MODEL_MAP = {
    "Hindi": {
        "to_target": "Helsinki-NLP/opus-mt-en-hi",
        "to_english": "Helsinki-NLP/opus-mt-hi-en",
    },
    "Kannada": {
        "to_target": "Helsinki-NLP/opus-mt-en-kn",
        "to_english": "Helsinki-NLP/opus-mt-kn-en",
    },
}


@lru_cache(maxsize=16)
def _load_translation_pipeline(model_name: str):
    from transformers import MarianMTModel, MarianTokenizer

    tokenizer = MarianTokenizer.from_pretrained(model_name)
    model = MarianMTModel.from_pretrained(model_name)
    return tokenizer, model


def supports_translation(target_language: str) -> bool:
    return target_language in LANGUAGE_MODEL_MAP


def translate_text(text: str, target_language: str, direction: str = "to_target") -> str:
    if not text or target_language == "English":
        return text

    if not supports_translation(target_language):
        raise ValueError(f"Language {target_language} not supported")

    if direction not in {"to_target", "to_english"}:
        raise ValueError(f"Translation direction must be 'to_target' or 'to_english', got {direction}")

    model_name = LANGUAGE_MODEL_MAP[target_language][direction]
    tokenizer, model = _load_translation_pipeline(model_name)
    inputs = tokenizer(text, return_tensors="pt", truncation=True, max_length=512)
    translated = model.generate(**inputs)
    return tokenizer.decode(translated[0], skip_special_tokens=True)
