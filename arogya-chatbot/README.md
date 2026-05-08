# Arogya Clinic AI Chatbot

A production-ready AI-powered clinic chatbot system built with React, FastAPI, LangChain, and FAISS.

## Tech Stack
- **Frontend**: React 18, Vite, TailwindCSS
- **Backend**: Python 3.11, FastAPI, LangChain
- **Data/AI**: FAISS (vector DB), sentence-transformers (local embeddings), LLM (OpenAI/Anthropic)

## Setup without Docker

### 1. Backend Setup
1. Navigate to the `backend` directory: `cd backend`
2. Create virtual env: `python -m venv venv` and activate it (e.g. `venv\Scripts\activate` on Windows).
3. Install dependencies: `pip install -r requirements.txt`
4. Copy `.env.example` to `.env` and set your API keys (`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`).
5. Run the server: `uvicorn main:app --reload`
6. The server will start on `http://localhost:8000`, the FAISS index will build on the first startup.

### 2. Frontend Setup
1. Navigate to the `frontend` directory: `cd frontend`
2. Install dependencies: `npm install`
3. Start the dev server: `npm run dev`
4. The React app will run on `http://localhost:5173`.

## Docker Setup
Run both frontend and backend seamlessly:
```bash
docker-compose up --build
```
*Make sure to copy `backend/.env.example` to `backend/.env` first and add your API keys!*

## Modifying Clinic Data
Update `backend/clinic_data.json` to modify the training data. If you modify it, you must clear the existing FAISS index by deleting the `backend/faiss_index` folder. The system will rebuild it on the next startup.

## Swapping LLM Provider
Set `LLM_PROVIDER=anthropic` or `LLM_PROVIDER=openai` in `backend/.env`. Wait, and provide the corresponding API key (`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`).
