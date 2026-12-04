# Arogya Clinic Assistant

A multilingual clinic information chatbot for Arogya Clinic. Patients can ask about clinic hours, doctors, appointments, services, laboratory tests, and fees in English, Hindi, or Kannada. Known clinic questions are answered from the clinic data file; other questions can use retrieval-augmented generation (RAG) and a configured language model.

## Architecture

```mermaid
flowchart LR
    patient[Patient] --> ui[React and Vite interface]
    speech[Browser speech APIs] <-->|Voice input and spoken replies| ui
    ui -->|HTTP JSON| api[FastAPI API]

    api -->|Settings and clinic data| clinic[(clinic_data.json)]
    api --> chat[Chat orchestration]
    chat --> memory[(In-memory session history)]
    chat -->|Known clinic question| fallback[Clinic-data answer]
    chat -->|Other question| retrieval[Semantic retrieval]
    retrieval --> embeddings[Hugging Face embeddings]
    embeddings --> index[(Local FAISS index)]
    retrieval --> context[Relevant clinic context]
    context --> llm[Configured LLM provider]
    fallback --> api
    llm --> api
    api -->|Answer| ui
```

The browser handles microphone capture, speech recognition, and text-to-speech. The backend receives the recognized text; audio is not uploaded to the API. Conversation history is held in backend memory and is not persisted to disk.

## Chat Flow

```mermaid
flowchart TD
    question[User question] --> configured{LLM provider configured?}
    configured -->|No| fallback[Build clinic-data fallback]
    configured -->|Yes| known{Can clinic data answer it?}
    known -->|Yes| fallback
    known -->|No| retrieve[Retrieve matching FAISS documents]
    retrieve -->|Error or over 8 seconds| fallback
    retrieve -->|Retrieved| prompt[Build prompt with context and recent history]
    prompt --> generate[Ask configured LLM, up to 15 seconds]
    generate -->|Error or timeout| fallback
    generate -->|Response| answer[Use generated answer]
    fallback --> save[Save user and assistant messages]
    answer --> save
    save --> response[Return answer and sources]
```

Known clinic-data questions bypass vector search, so common questions do not need an LLM response. When retrieval or generation fails, the API returns a clinic-data fallback. Session history stores up to 10 messages per session in the running backend process.

## Project Layout

```text
arogya-chatbot/
|-- backend/
|   |-- main.py                 FastAPI routes, settings, and rate limiting
|   |-- rag.py                  Chat routing, retrieval, and LLM calls
|   |-- fallback_answers.py     Direct answers from clinic data
|   |-- embeddings.py           Clinic document preparation and FAISS access
|   |-- clinic_data.json        Clinic, doctor, service, lab, and FAQ data
|   `-- faiss_index/            Saved local vector index
|-- frontend/
|   |-- src/App.tsx             Chat UI, API calls, and voice controls
|   `-- vite.config.js          Vite development server configuration
`-- docker-compose.yml          Backend-only Compose service
```

## Requirements

- Python 3.11
- Node.js 20.19+ or 22.12+
- An API key for the selected LLM provider if you want LLM answers for questions outside the direct clinic-data responses
- Chrome or Edge with microphone permission for browser speech recognition; voice features depend on browser support

## Run Locally

### 1. Start the backend

From the repository root, create and activate a virtual environment, install the dependencies, and create the local environment file.

**Windows PowerShell**

```powershell
cd arogya-chatbot\backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

**macOS or Linux**

```bash
cd arogya-chatbot/backend
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` and set `LLM_PROVIDER`, `LLM_MODEL`, and the matching provider key. Then start the API from the `backend` directory:

```bash
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`. Check `http://127.0.0.1:8000/health` to confirm it is running.

### 2. Start the frontend

In a second terminal:

```bash
cd arogya-chatbot/frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`. In development, the frontend tries the backend on ports `8000` and `8001`. For another API address, set `VITE_API_BASE_URL` or `VITE_API_URL` in the frontend environment.

## Environment Variables

The template is `backend/.env.example`. `.env` files are local configuration and should not be committed.

| Variable | Purpose |
| --- | --- |
| `LLM_PROVIDER` | Provider name: `openai` (default), `anthropic`, or `gemini` |
| `LLM_MODEL` | Model identifier accepted by the selected provider |
| `OPENAI_API_KEY` | OpenAI API key; required when `LLM_PROVIDER=openai` |
| `OPENAI_BASE_URL` | Optional OpenAI-compatible endpoint |
| `ANTHROPIC_API_KEY` | Anthropic API key; required when `LLM_PROVIDER=anthropic` |
| `GEMINI_API_KEY` | Google Gemini API key; required when `LLM_PROVIDER=gemini` |
| `HF_EMBEDDING_MODEL` | Hugging Face embedding model; defaults to `all-MiniLM-L6-v2` |
| `HF_TOKEN` | Optional Hugging Face token |
| `SUPPORTED_LANGUAGES` | Comma-separated UI languages; defaults to English, Hindi, and Kannada |

Clinic-data fallback answers work without an LLM key. The embedding model may need to download the first time a question uses semantic retrieval.

## Docker

The current Compose file defines the backend only. Create `backend/.env` as described above, then run from the `arogya-chatbot` directory:

```bash
docker compose up --build backend
```

The API is exposed at `http://localhost:8000`. Start the frontend separately using the local frontend steps above. The Compose service mounts the backend directory into the container and runs Uvicorn with reload enabled.

## API Reference

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | API status, provider, model, and provider configuration state |
| `GET` | `/settings` | Supported languages and suggested questions |
| `GET` | `/clinic-data` | Current clinic data JSON |
| `POST` | `/chat` | Answer a user question; limited to 20 requests per minute per client |
| `POST` | `/reset` | Clear conversation history for a session |

Example chat request:

```bash
curl -X POST http://localhost:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"When is Dr. Priya Nair available?","session_id":"demo-session","language":"English"}'
```

The response contains an `answer` string and a `sources` array. `/chat` accepts `message`, `session_id`, and an optional `language` (`English`, `Hindi`, or `Kannada`).

## Clinic Data and Retrieval

Edit `backend/clinic_data.json` to update clinic details. Direct answers read this file. The semantic index in `backend/faiss_index/` is loaded when present and is not automatically refreshed when the JSON changes; rebuild the index after changing data so RAG answers use the updated content.

## Deployment Notes

- The API currently allows cross-origin requests from any origin. Restrict CORS to the deployed frontend origin before exposing the service publicly.
- Conversation memory is process-local and is cleared when the backend restarts; use a persistent store if sessions need to survive restarts or multiple workers.
- The chatbot provides clinic information, not diagnosis or treatment. Direct medical questions should be referred to clinic staff.
