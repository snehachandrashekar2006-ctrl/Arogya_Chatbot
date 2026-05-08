import json
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from config import FRONTEND_URL, LLM_MODEL, LLM_PROVIDER, SUPPORTED_LANGUAGES, is_provider_configured
from rag import generate_chat_response
from memory import memory

limiter = Limiter(key_func=get_remote_address)

app = FastAPI(title="Arogya Clinic Chatbot API")

def load_clinic_data():
    data_file = Path(__file__).resolve().parent / "clinic_data.json"
    with data_file.open("r", encoding="utf-8") as f:
        return json.load(f)


def build_suggested_questions(data: dict) -> list[str]:
    questions: list[str] = []
    clinic = data.get("clinic", {})
    laboratory = data.get("laboratory", {})
    doctors = data.get("doctors", [])
    fees = data.get("fees", {})
    services = data.get("services", [])

    if clinic.get("hours"):
        questions.append("What are the clinic hours from Monday to Saturday?")

    if doctors:
        questions.append("Which doctors are available this week?")
        for doctor in doctors:
            name = doctor.get("name")
            specialization = doctor.get("specialization")
            if name and specialization:
                questions.append(f"When is {name}, {specialization}, available?")

    if "In-house Pharmacy" in services:
        questions.append("Is there an in-house pharmacy at the clinic?")

    if laboratory.get("hours"):
        questions.append("What are the laboratory timings?")

    tests = laboratory.get("tests", [])
    if tests:
        questions.append("Which lab tests are available today?")
        for test in tests[:4]:
            test_name = test.get("full_name") or test.get("name")
            if test_name:
                questions.append(f"What is the lab test price for {test_name}?")

    if laboratory.get("home_collection"):
        questions.append("Is home sample collection available?")

    if fees:
        questions.append("What are the consultation fees?")

    if "Vaccination" in services:
        questions.append("Are vaccinations available at the clinic?")

    if clinic.get("emergency"):
        questions.append("What should I do in an emergency?")

    for faq in data.get("faqs", []):
        question = faq.get("question")
        if question:
            questions.append(question)

    deduped_questions: list[str] = []
    seen: set[str] = set()
    for question in questions:
        normalized = question.strip()
        if normalized and normalized not in seen:
            deduped_questions.append(normalized)
            seen.add(normalized)

    return deduped_questions[:16]


def build_suggested_questions_by_language(data: dict) -> dict[str, list[str]]:
    english_questions = build_suggested_questions(data)
    doctors = data.get("doctors", [])
    laboratory = data.get("laboratory", {})
    tests = laboratory.get("tests", [])
    clinic = data.get("clinic", {})
    fees = data.get("fees", {})
    services = data.get("services", [])

    hindi_questions: list[str] = []
    kannada_questions: list[str] = []

    if clinic.get("hours"):
        hindi_questions.append("सोमवार से शनिवार तक क्लिनिक का समय क्या है?")
        kannada_questions.append("ಸೋಮವಾರದಿಂದ ಶನಿವಾರದವರೆಗೆ ಕ್ಲಿನಿಕ್ ಸಮಯ ಏನು?")

    if doctors:
        hindi_questions.append("इस सप्ताह कौन से डॉक्टर उपलब्ध हैं?")
        kannada_questions.append("ಈ ವಾರ ಯಾವ ವೈದ್ಯರು ಲಭ್ಯವಿದ್ದಾರೆ?")
        for doctor in doctors:
            name = doctor.get("name")
            specialization = doctor.get("specialization")
            if name and specialization:
                hindi_questions.append(f"{name}, {specialization}, कब उपलब्ध हैं?")
                kannada_questions.append(f"{name}, {specialization}, ಯಾವಾಗ ಲಭ್ಯವಿದ್ದಾರೆ?")

    if "In-house Pharmacy" in services:
        hindi_questions.append("क्या क्लिनिक में इन-हाउस फार्मेसी है?")
        kannada_questions.append("ಕ್ಲಿನಿಕ್‌ನಲ್ಲಿ ಇನ್-ಹೌಸ್ ಫಾರ್ಮಸಿ ಇದೆಯೇ?")

    if laboratory.get("hours"):
        hindi_questions.append("लैब का समय क्या है?")
        kannada_questions.append("ಲ್ಯಾಬ್ ಸಮಯ ಏನು?")

    if tests:
        hindi_questions.append("आज कौन से लैब टेस्ट उपलब्ध हैं?")
        kannada_questions.append("ಇಂದು ಯಾವ ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಗಳು ಲಭ್ಯವಿವೆ?")
        for test in tests[:4]:
            test_name = test.get("full_name") or test.get("name")
            if test_name:
                hindi_questions.append(f"{test_name} लैब टेस्ट की कीमत क्या है?")
                kannada_questions.append(f"{test_name} ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಯ ಬೆಲೆ ಎಷ್ಟು?")

    if laboratory.get("home_collection"):
        hindi_questions.append("क्या घर से सैंपल कलेक्शन उपलब्ध है?")
        kannada_questions.append("ಮನೆಯಿಂದ ಸ್ಯಾಂಪಲ್ ಸಂಗ್ರಹ ಲಭ್ಯವಿದೆಯೇ?")

    if fees:
        hindi_questions.append("परामर्श फीस कितनी है?")
        kannada_questions.append("ಸಲಹೆ ಶುಲ್ಕ ಎಷ್ಟು?")

    if "Vaccination" in services:
        hindi_questions.append("क्या क्लिनिक में वैक्सीनेशन उपलब्ध है?")
        kannada_questions.append("ಕ್ಲಿನಿಕ್‌ನಲ್ಲಿ ಲಸಿಕೆ ಲಭ್ಯವಿದೆಯೇ?")

    if clinic.get("emergency"):
        hindi_questions.append("आपातकाल में मुझे क्या करना चाहिए?")
        kannada_questions.append("ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ನಾನು ಏನು ಮಾಡಬೇಕು?")

    return {
        "English": english_questions,
        "Hindi": hindi_questions[:16],
        "Kannada": kannada_questions[:16],
    }


@app.get("/clinic-data")
def clinic_data():
    return load_clinic_data()

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatRequest(BaseModel):
    message: str
    session_id: str
    language: str = "English"

class ResetRequest(BaseModel):
    session_id: str

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "provider": LLM_PROVIDER,
        "model": LLM_MODEL,
        "providerConfigured": is_provider_configured(),
    }


@app.get("/settings")
def read_settings():
    clinic_data = load_clinic_data()
    suggested_questions_by_language = build_suggested_questions_by_language(clinic_data)
    return {
        "languages": SUPPORTED_LANGUAGES,
        "provider": LLM_PROVIDER,
        "model": LLM_MODEL,
        "providerConfigured": is_provider_configured(),
        "suggestedQuestions": suggested_questions_by_language["English"],
        "suggestedQuestionsByLanguage": suggested_questions_by_language,
    }

@app.get("/api")
def read_root():
    return {"message": "Hello World"}

@app.head("/")
def head_root():
    return {"message": "OK"}

@app.post("/chat")
@limiter.limit("20/minute")
async def chat_endpoint(request: Request, body: ChatRequest):
    response = await generate_chat_response(body.session_id, body.message, body.language)
    return response

@app.post("/reset")
def reset_memory(body: ResetRequest):
    memory.clear(body.session_id)
    return {"status": "reset successful"}

# Serve frontend static files
frontend_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"


def frontend_file_response(path: Path) -> FileResponse:
    response = FileResponse(path)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

@app.get("/{full_path:path}")
async def serve_frontend(full_path: str):
    if not frontend_dist.exists():
        return {"error": "Frontend build not found"}, 404
        
    path = frontend_dist / full_path
    if path.is_file():
        return frontend_file_response(path)
        
    index_path = frontend_dist / "index.html"
    if index_path.is_file():
        return frontend_file_response(index_path)
        
    return {"error": "Frontend build not found"}, 404

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True, log_level="info")
