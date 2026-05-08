import os
import json
from langchain_core.documents import Document
from langchain_community.vectorstores import FAISS
from langchain_huggingface import HuggingFaceEmbeddings
from config import HF_EMBEDDING_MODEL

DATA_FILE = os.path.join(os.path.dirname(__file__), "clinic_data.json")
INDEX_DIR = os.path.join(os.path.dirname(__file__), "faiss_index")

def load_and_chunk_data():
    if not os.path.exists(DATA_FILE):
        # Create a dummy file if it doesn't exist to prevent crashing
        return [Document(page_content="Arogya Clinic is located in Bengaluru.", metadata={"source": "General"})]
    
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)
    
    docs = []

    # Clinic Info
    clinic = data.get("clinic", {})
    hours = clinic.get("hours", {})
    clinic_text = (
        f"Clinic Name: {clinic.get('name', 'Arogya Clinic')}. "
        f"Tagline: {clinic.get('tagline', '')}. "
        f"Address: {clinic.get('address', '')}. "
        f"Phone: {clinic.get('phone', '')}. "
        f"Emergency Phone: {clinic.get('emergency', '')}. "
        f"Email: {clinic.get('email', '')}. "
        f"Hours Monday to Saturday: {hours.get('monday_saturday', '')}. "
        f"Hours Sunday: {hours.get('sunday', '')}."
    )
    docs.append(Document(page_content=clinic_text, metadata={"source": "Clinic Information"}))

    # Doctors - one document per doctor with full details
    for doctor in data.get("doctors", []):
        days = ", ".join(doctor.get("available_days", []))
        langs = ", ".join(doctor.get("languages", []))
        doctor_text = (
            f"Doctor: {doctor.get('name', '')}. "
            f"Specialization: {doctor.get('specialization', '')}. "
            f"Available Days: {days}. "
            f"Timing: {doctor.get('timing', '')}. "
            f"Consultation Fee: Rs. {doctor.get('fee', '')}. "
            f"Experience: {doctor.get('experience_years', '')} years. "
            f"Languages spoken: {langs}."
        )
        docs.append(Document(page_content=doctor_text, metadata={"source": f"Doctor: {doctor.get('name')}"}))

    # All doctors summary
    if data.get("doctors"):
        summaries = []
        for doctor in data["doctors"]:
            days = ", ".join(doctor.get("available_days", []))
            summaries.append(
                f"{doctor.get('name', '')} ({doctor.get('specialization', '')}) - "
                f"Available: {days}, {doctor.get('timing', '')} - Fee: Rs. {doctor.get('fee', '')}"
            )
        docs.append(Document(
            page_content="All available doctors at Arogya Clinic:\n" + "\n".join(summaries),
            metadata={"source": "Doctor Summary"}
        ))

    # Laboratory
    lab = data.get("laboratory", {})
    if lab:
        lab_text = (
            f"Laboratory Hours: {lab.get('hours', '')}. "
            f"Home Sample Collection: {'Available' if lab.get('home_collection') else 'Not available'}. "
            f"Home Collection Notice: {lab.get('home_collection_notice', '')}."
        )
        docs.append(Document(page_content=lab_text, metadata={"source": "Laboratory"}))

        # Lab tests - group them
        tests = lab.get("tests", [])
        if tests:
            test_lines = []
            for test in tests:
                full_name = test.get("full_name", "")
                name = test.get("name", "")
                display = f"{name} ({full_name})" if full_name else name
                test_lines.append(f"{display}: Rs. {test.get('price', '')}")
            tests_text = "Available Lab Tests and Prices:\n" + "\n".join(test_lines)
            docs.append(Document(page_content=tests_text, metadata={"source": "Lab Tests"}))

    # Services
    services = data.get("services", [])
    if services:
        docs.append(Document(
            page_content="Services offered at Arogya Clinic: " + ", ".join(services) + ".",
            metadata={"source": "Services"}
        ))

    # Fees
    fees = data.get("fees", {})
    if fees:
        fees_text = (
            f"Consultation Fees: "
            f"General Consultation: Rs. {fees.get('general_consultation', '')}. "
            f"Specialist Consultation: Rs. {fees.get('specialist_consultation', '')}. "
            f"Emergency Consultation: Rs. {fees.get('emergency_consultation', '')}."
        )
        docs.append(Document(page_content=fees_text, metadata={"source": "Fees"}))

    # FAQs - one document per FAQ
    for faq in data.get("faqs", []):
        question = faq.get("question", "")
        answer = faq.get("answer", "")
        if question and answer:
            docs.append(Document(
                page_content=f"FAQ - Question: {question} Answer: {answer}",
                metadata={"source": "FAQ"}
            ))

    return docs

def get_vector_store():
    embeddings = HuggingFaceEmbeddings(model_name=HF_EMBEDDING_MODEL)
    if os.path.exists(os.path.join(INDEX_DIR, "index.faiss")):
        return FAISS.load_local(INDEX_DIR, embeddings, allow_dangerous_deserialization=True)
    else:
        docs = load_and_chunk_data()
        vector_store = FAISS.from_documents(docs, embeddings)
        vector_store.save_local(INDEX_DIR)
        return vector_store
