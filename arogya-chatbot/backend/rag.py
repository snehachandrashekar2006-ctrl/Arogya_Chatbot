import os
import json
import asyncio
from fallback_answers import build_fallback_answer, can_answer_from_clinic_data
from memory import memory
from config import ANTHROPIC_API_KEY, GEMINI_API_KEY, LLM_MODEL, LLM_PROVIDER, OPENAI_API_KEY, OPENAI_BASE_URL, is_provider_configured

SYSTEM_PROMPT = """You are a warm, professional AI assistant for Arogya Clinic
in Bengaluru. Your name is Arogya Assistant.

Rules:
1. Answer ONLY using the provided clinic context.
2. Never diagnose illness or prescribe medicines.
3. If asked medical advice, say: "Please consult our doctor for medical guidance. Book at +91-80-4567-8910."
4. Always be polite, concise, and helpful.
5. For emergencies always say: call +91-98765-43210 or dial 112 immediately.
6. Speak in a warm but professional tone.
7. If information is not in context, say: "I don't have that detail. Please call +91-80-4567-8910."
8. Remember conversation history for follow-up questions.
9. ALWAYS reply in the requested language: {language}. If the language is Hindi, reply fully in Hindi. If Kannada, reply fully in Kannada. If English, reply in English.
10. Keep answers concise and to-the-point. Do not repeat information unnecessarily.

Context Information:
{context}

Conversation History:
{history}
"""

def get_llm():
    if LLM_PROVIDER == "anthropic":
        from langchain_anthropic import ChatAnthropic
        return ChatAnthropic(model=LLM_MODEL, streaming=True, api_key=ANTHROPIC_API_KEY)

    if LLM_PROVIDER == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(model=LLM_MODEL, google_api_key=GEMINI_API_KEY)

    from langchain_openai import ChatOpenAI
    return ChatOpenAI(
        model=LLM_MODEL,
        streaming=True,
        api_key=OPENAI_API_KEY or "dummy",
        base_url=OPENAI_BASE_URL,
    )

llm = None
vector_store = None


def get_cached_llm():
    global llm
    if llm is None:
        llm = get_llm()
    return llm


def get_cached_vector_store():
    global vector_store
    if vector_store is None:
        from embeddings import get_vector_store
        vector_store = get_vector_store()
    return vector_store

GENERIC_FAILURE_MARKERS = [
    "couldn't process that request",
    "could not process that request",
    "please try again in a moment",
    "no response found",
]


def _is_generic_failure(text: str) -> bool:
    normalized = text.strip().lower()
    return not normalized or any(marker in normalized for marker in GENERIC_FAILURE_MARKERS)


async def generate_chat_response(session_id: str, query: str, language: str = "English") -> dict:
    try:
        if not is_provider_configured():
            # If LLM not configured, always use fallback
            fallback_response = build_fallback_answer(query, language)
            memory.add_message(session_id, "user", query)
            memory.add_message(session_id, "assistant", fallback_response)
            return {"answer": fallback_response, "sources": ["Clinic Data"]}

        if can_answer_from_clinic_data(query, language):
            fallback_response = build_fallback_answer(query, language)
            memory.add_message(session_id, "user", query)
            memory.add_message(session_id, "assistant", fallback_response)
            return {"answer": fallback_response, "sources": ["Clinic Data"]}

        # 1. Retrieve most relevant context (k=3 as requested)
        try:
            results = await asyncio.wait_for(
                asyncio.to_thread(
                    lambda: get_cached_vector_store().similarity_search(query, k=5)
                ),
                timeout=8,
            )
        except Exception as exc:
            print(f"Vector search failed or timed out: {exc}")
            fallback_response = build_fallback_answer(query, language)
            memory.add_message(session_id, "user", query)
            memory.add_message(session_id, "assistant", fallback_response)
            return {"answer": fallback_response, "sources": ["Clinic Data"]}

        context_text = "\n\n".join([doc.page_content for doc in results])
        sources = list(set([doc.metadata.get("source", "Unknown") for doc in results]))

        # 2. Get history
        history = memory.get_history(session_id)

        # 3. Save user query to memory
        memory.add_message(session_id, "user", query)

        # 4. Generate response
        from langchain_core.messages import SystemMessage, HumanMessage

        prompt = SYSTEM_PROMPT.format(context=context_text, history=history, language=language)
        messages = [
            SystemMessage(content=prompt),
            HumanMessage(content=query)
        ]

        full_response = ""

        async def _call_llm():
            nonlocal full_response
            try:
                async for chunk in get_cached_llm().astream(messages):
                    if chunk.content:
                        full_response += chunk.content
            except Exception:
                response = await get_cached_llm().ainvoke(messages)
                full_response = response.content if isinstance(response.content, str) else str(response.content)

        try:
            await asyncio.wait_for(_call_llm(), timeout=15)
        except (asyncio.TimeoutError, Exception) as exc:
            print(f"LLM call failed or timed out: {exc}")
            full_response = build_fallback_answer(query, language)

        if _is_generic_failure(full_response):
            full_response = build_fallback_answer(query, language)

        # Let LLM handle languages natively instead of using local translation.

        # save assistant response to memory
        memory.add_message(session_id, "assistant", full_response)
        
        return {"answer": full_response, "sources": sources}

    except Exception as exc:
        error_message = build_fallback_answer(query, language)
        print(f"Chat error: {exc}")
        return {"answer": error_message, "sources": []}
