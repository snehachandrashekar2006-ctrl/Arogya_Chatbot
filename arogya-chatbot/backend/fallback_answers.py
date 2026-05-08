import json
import re
from pathlib import Path


def load_clinic_data() -> dict:
    data_file = Path(__file__).resolve().parent / "clinic_data.json"
    with data_file.open("r", encoding="utf-8") as f:
        return json.load(f)


def _detect_language(query: str, language: str) -> str:
    if language in {"Hindi", "Kannada"}:
        return language
    if re.search(r"[\u0900-\u097f]", query):
        return "Hindi"
    if re.search(r"[\u0c80-\u0cff]", query):
        return "Kannada"
    return "English"


def _has_any_term(query_lower: str, terms: list[str]) -> bool:
    for term in terms:
        normalized_term = term.lower()
        if normalized_term.isascii() and re.search(r"[a-z0-9]", normalized_term):
            pattern = rf"(?<![a-z0-9]){re.escape(normalized_term)}(?![a-z0-9])"
            if re.search(pattern, query_lower):
                return True
        elif normalized_term in query_lower:
            return True
    return False


def _language_intent(query_lower: str) -> str | None:
    intent_terms = {
        "greeting": ["hello", "hi", "hey", "namaste", "नमस्ते", "हेलो", "नमस्कार", "ನಮಸ್ಕಾರ", "ಹಲೋ"],
        "emergency": ["emergency", "urgent", "ambulance", "आपातकाल", "तुरंत", "इमरजेंसी", "तत्काल", "ತುರ್ತು", "ಆಂಬ್ಯುಲೆನ್ಸ್"],
        "hours": ["hour", "hours", "timing", "timings", "open", "close", "समय", "कब", "खुल", "बंद", "टाइम", "ತೆರೆದ", "ಮುಚ್ಚ", "ಸಮಯ", "ಯಾವಾಗ"],
        "doctors": ["doctor", "doctors", "physician", "cardiologist", "dermatologist", "डॉक्टर", "चिकित्सक", "वैद्य", "ವೈದ್ಯ", "ಡಾಕ್ಟರ್"],
        "appointment": ["appointment", "appointments", "book", "booking", "walk-in", "अपॉइंटमेंट", "बुक", "मिलना", "ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್", "ಬುಕ್"],
        "lab_tests": ["lab", "test", "tests", "laboratory", "blood", "लैब", "टेस्ट", "जांच", "खून", "ಪರೀಕ್ಷೆ", "ಲ್ಯಾಬ್", "ರಕ್ತ"],
        "pharmacy": ["pharmacy", "medicine", "medicines", "फार्मेसी", "दवा", "औषधि", "ಫಾರ್ಮಸಿ", "ಔಷಧ"],
        "vaccination": ["vaccination", "vaccine", "vaccines", "टीका", "वैक्सीन", "लसिका", "ಲಸಿಕೆ"],
        "fees": ["fee", "fees", "cost", "price", "consultation", "फीस", "शुल्क", "कीमत", "परामर्श", "ಶುಲ್ಕ", "ಬೆಲೆ", "ಸಲಹೆ"],
        "insurance": ["insurance", "इंश्योरेंस", "बीमा", "ಇನ್ಶೂರೆನ್ಸ್", "ವಿಮೆ"],
        "payment": ["payment", "upi", "card", "cash", "पेमेंट", "भुगतान", "पैसे", "कार्ड", "पावती", "ಪಾವತಿ", "ಕಾರ್ಡ್", "ನಗದು"],
        "parking": ["parking", "पार्किंग", "ಪಾರ್ಕಿಂಗ್"],
        "reports": ["report", "reports", "online report", "रिपोर्ट", "रिपोर्ट्स", "ರಿಪೋರ್ಟ್"],
        "home_collection": ["home sample", "home collection", "sample collection", "घर से सैंपल", "सैंपल कलेक्शन", "घर", "ಮನೆ ಸ್ಯಾಂಪಲ್", "ಸ್ಯಾಂಪಲ್ ಸಂಗ್ರಹ", "ಮನೆಯಿಂದ"],
        "appointment_items": ["bring", "carry", "medical records", "medications", "valid id", "documents", "क्या लाना", "दस्तावेज", "रिकॉर्ड", "ಏನು ತರಬೇಕು", "ದಾಖಲೆ"],
        "teleconsultation": ["teleconsultation", "teleconsultations", "online consultation", "video consultation", "टेलीकंसल्टेशन", "ऑनलाइन सलाह", "वीडियो", "ಟೆಲಿಕನ್ಸಲ್ಟೇಶನ್", "ಆನ್‌ಲೈನ್ ಸಲಹೆ", "ವೀಡಿಯೊ"],
    }

    for intent, terms in intent_terms.items():
        if _has_any_term(query_lower, terms):
            return intent
    return None


def can_answer_from_clinic_data(query: str, language: str = "English") -> bool:
    query_lower = query.lower()
    if _language_intent(query_lower) is not None:
        return True

    try:
        return _find_requested_doctor(query_lower, load_clinic_data().get("doctors", [])) is not None
    except Exception:
        return False


def _unknown_answer(language: str, phone: str) -> str:
    if language == "Hindi":
        return f"मेरे पास यह जानकारी नहीं है। कृपया {phone} पर कॉल करें।"
    if language == "Kannada":
        return f"ನನ್ನ ಬಳಿ ಆ ಮಾಹಿತಿ ಇಲ್ಲ. ದಯವಿಟ್ಟು {phone} ಗೆ ಕರೆ ಮಾಡಿ."
    return f"I don't have that detail. Please call {phone}."


def _format_doctor_list(doctors: list[dict], language: str) -> str:
    if language == "Hindi":
        summaries = [
            f"{doctor['name']} ({doctor['specialization']}) {', '.join(doctor['available_days'])} को {doctor['timing']} उपलब्ध हैं"
            for doctor in doctors
        ]
        return "उपलब्ध डॉक्टर: " + "; ".join(summaries) + "."
    if language == "Kannada":
        summaries = [
            f"{doctor['name']} ({doctor['specialization']}) {', '.join(doctor['available_days'])} ದಿನಗಳಲ್ಲಿ {doctor['timing']} ಲಭ್ಯ"
            for doctor in doctors
        ]
        return "ಲಭ್ಯವಿರುವ ವೈದ್ಯರು: " + "; ".join(summaries) + "."

    summaries = [
        f"{doctor['name']} ({doctor['specialization']}) is available on {', '.join(doctor['available_days'])} from {doctor['timing']}"
        for doctor in doctors
    ]
    return "Available doctors: " + "; ".join(summaries) + "."


def _doctor_search_terms(doctor: dict) -> list[str]:
    name = doctor.get("name", "")
    specialization = doctor.get("specialization", "")
    name_without_title = re.sub(r"\bdr\.?\s+", "", name, flags=re.IGNORECASE).strip()
    terms = [name, name_without_title, specialization]
    terms.extend(part for part in name_without_title.split() if len(part) > 2)
    return [term.lower() for term in terms if term]


def _find_requested_doctor(query_lower: str, doctors: list[dict]) -> dict | None:
    matches: list[tuple[int, dict]] = []
    for doctor in doctors:
        for term in _doctor_search_terms(doctor):
            if term in query_lower:
                matches.append((len(term), doctor))
                break

    if not matches:
        return None

    matches.sort(key=lambda item: item[0], reverse=True)
    return matches[0][1]


def _requested_day(query_lower: str) -> str | None:
    for day in ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]:
        if day.lower() in query_lower:
            return day
    return None


def _format_single_doctor_availability(doctor: dict, language: str, requested_day: str | None = None) -> str:
    name = doctor.get("name", "The doctor")
    specialization = doctor.get("specialization", "Doctor")
    available_days = doctor.get("available_days", [])
    timing = doctor.get("timing", "clinic hours")
    fee = doctor.get("fee")
    days = ", ".join(available_days)

    if requested_day:
        is_available = requested_day in available_days
        if language == "Hindi":
            if is_available:
                return f"हाँ, {name} ({specialization}) {requested_day} को {timing} उपलब्ध हैं।"
            return f"नहीं, {name} {requested_day} को उपलब्ध नहीं हैं। वे {days} को {timing} उपलब्ध हैं।"
        if language == "Kannada":
            if is_available:
                return f"ಹೌದು, {name} ({specialization}) {requested_day} ದಿನ {timing} ಲಭ್ಯ."
            return f"ಇಲ್ಲ, {name} {requested_day} ದಿನ ಲಭ್ಯವಿಲ್ಲ. ಅವರು {days} ದಿನಗಳಲ್ಲಿ {timing} ಲಭ್ಯ."
        if is_available:
            return f"Yes, {name} ({specialization}) is available on {requested_day} from {timing}."
        return f"No, {name} is not available on {requested_day}. {name} is available on {days} from {timing}."

    fee_text = f" Consultation fee is Rs. {fee}." if fee else ""
    if language == "Hindi":
        return f"{name} ({specialization}) {days} को {timing} उपलब्ध हैं।{fee_text}"
    if language == "Kannada":
        return f"{name} ({specialization}) {days} ದಿನಗಳಲ್ಲಿ {timing} ಲಭ್ಯ.{fee_text}"
    return f"{name} ({specialization}) is available on {days} from {timing}.{fee_text}"


def build_fallback_answer(query: str, language: str = "English") -> str:
    data = load_clinic_data()
    language = _detect_language(query, language)
    query_lower = query.lower()

    clinic = data.get("clinic", {})
    phone = clinic.get("phone", "+91-80-4567-8910")
    emergency = clinic.get("emergency", "+91-98765-43210")
    hours = clinic.get("hours", {})
    laboratory = data.get("laboratory", {})
    services = data.get("services", [])
    doctors = data.get("doctors", [])
    fees = data.get("fees", {})
    intent = _language_intent(query_lower)
    requested_doctor = _find_requested_doctor(query_lower, doctors)
    # Doctor name in query always takes priority over generic intents like "hours"
    if requested_doctor:
        intent = "doctors"
    elif intent is None and requested_doctor:
        intent = "doctors"

    if intent == "greeting":
        if language == "Hindi":
            return "नमस्ते। मैं क्लिनिक समय, डॉक्टर, अपॉइंटमेंट, लैब टेस्ट, फार्मेसी और फीस के बारे में मदद कर सकता हूँ।"
        if language == "Kannada":
            return "ನಮಸ್ಕಾರ. ನಾನು ಕ್ಲಿನಿಕ್ ಸಮಯ, ವೈದ್ಯರು, ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್, ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಗಳು, ಫಾರ್ಮಸಿ ಮತ್ತು ಶುಲ್ಕಗಳ ಬಗ್ಗೆ ಸಹಾಯ ಮಾಡಬಹುದು."
        return "Hello. I can help with clinic hours, doctors, appointments, lab tests, pharmacy, and fees."

    if intent == "emergency":
        if language == "Hindi":
            return f"आपातकाल में तुरंत {emergency} पर कॉल करें या 112 डायल करें।"
        if language == "Kannada":
            return f"ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ತಕ್ಷಣ {emergency} ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ 112 ಡಯಲ್ ಮಾಡಿ."
        return f"For emergencies, call {emergency} or dial 112 immediately."

    if intent == "hours":
        if _has_any_term(query_lower, ["lab", "laboratory", "लैब", "लैबोरेटरी", "ಲ್ಯಾಬ್"]):
            if language == "Hindi":
                return f"लैब का समय {laboratory.get('hours', 'क्लिनिक समय के दौरान')} है।"
            if language == "Kannada":
                return f"ಲ್ಯಾಬ್ ಸಮಯ {laboratory.get('hours', 'ಕ್ಲಿನಿಕ್ ಸಮಯದಲ್ಲಿ')}."
            return f"The laboratory is open {laboratory.get('hours', 'during clinic hours')}."
        if language == "Hindi":
            return f"आरोग्य क्लिनिक सोमवार से शनिवार {hours.get('monday_saturday', '9:00 AM - 8:00 PM')} खुला रहता है। रविवार को {hours.get('sunday', 'Emergency only')} उपलब्ध है।"
        if language == "Kannada":
            return f"ಆರೋಗ್ಯ ಕ್ಲಿನಿಕ್ ಸೋಮವಾರದಿಂದ ಶನಿವಾರದವರೆಗೆ {hours.get('monday_saturday', '9:00 AM - 8:00 PM')} ತೆರೆದಿರುತ್ತದೆ. ಭಾನುವಾರ {hours.get('sunday', 'Emergency only')} ಲಭ್ಯ."
        return f"Arogya Clinic is open {hours.get('monday_saturday', 'Monday to Saturday')} and on Sunday {hours.get('sunday', 'emergency hours only')}."

    if intent == "appointment":
        if language == "Hindi":
            return f"आप {phone} पर कॉल करके अपॉइंटमेंट बुक कर सकते हैं। वॉक-इन भी स्वीकार हैं।"
        if language == "Kannada":
            return f"ನೀವು {phone} ಗೆ ಕರೆ ಮಾಡಿ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಬಹುದು. ವಾಕ್-ಇನ್ ಕೂಡ ಸ್ವೀಕರಿಸಲಾಗುತ್ತದೆ."
        return f"You can pre-book an appointment by calling {phone}. Walk-ins are also welcome."

    if intent == "insurance":
        if language == "Hindi":
            return "हाँ, हम प्रमुख हेल्थ इंश्योरेंस प्रदाताओं को स्वीकार करते हैं।"
        if language == "Kannada":
            return "ಹೌದು, ನಾವು ಪ್ರಮುಖ ಆರೋಗ್ಯ ವಿಮೆ ಪೂರೈಕೆದಾರರನ್ನು ಸ್ವೀಕರಿಸುತ್ತೇವೆ."
        return "We accept major health insurance providers."

    if intent == "doctors":
        if requested_doctor:
            return _format_single_doctor_availability(
                requested_doctor,
                language,
                _requested_day(query_lower),
            )
        return _format_doctor_list(doctors, language)

    if intent == "lab_tests":
        tests = laboratory.get("tests", [])
        for test in tests:
            test_names = [test.get("name", ""), test.get("full_name", "")]
            if any(name and name.lower() in query_lower for name in test_names):
                display_name = test.get("full_name") or test.get("name")
                price = test.get("price")
                if language == "Hindi":
                    return f"{display_name} की कीमत Rs. {price} है।"
                if language == "Kannada":
                    return f"{display_name} ಬೆಲೆ Rs. {price}."
                return f"{display_name} costs Rs. {price}."

        test_names = ", ".join(test.get("name", "") for test in tests[:6] if test.get("name"))
        if language == "Hindi":
            return f"उपलब्ध लैब टेस्ट में {test_names} शामिल हैं। लैब समय: {laboratory.get('hours', 'क्लिनिक समय के दौरान')}."
        if language == "Kannada":
            return f"ಲಭ್ಯವಿರುವ ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಗಳು: {test_names}. ಲ್ಯಾಬ್ ಸಮಯ: {laboratory.get('hours', 'ಕ್ಲಿನಿಕ್ ಸಮಯದಲ್ಲಿ')}."
        return f"Available lab tests include {test_names}. Laboratory hours: {laboratory.get('hours', 'during clinic hours')}."

    if intent == "pharmacy":
        if "In-house Pharmacy" in services:
            if language == "Hindi":
                return "हाँ, आरोग्य क्लिनिक में इन-हाउस फार्मेसी उपलब्ध है।"
            if language == "Kannada":
                return "ಹೌದು, ಆರೋಗ್ಯ ಕ್ಲಿನಿಕ್‌ನಲ್ಲಿ ಇನ್-ಹೌಸ್ ಫಾರ್ಮಸಿ ಲಭ್ಯವಿದೆ."
            return "Yes, Arogya Clinic has an in-house pharmacy."
        return _unknown_answer(language, phone)

    if intent == "vaccination":
        if "Vaccination" in services:
            if language == "Hindi":
                return f"हाँ, आरोग्य क्लिनिक में वैक्सीनेशन उपलब्ध है। जानकारी के लिए {phone} पर कॉल करें।"
            if language == "Kannada":
                return f"ಹೌದು, ಆರೋಗ್ಯ ಕ್ಲಿನಿಕ್‌ನಲ್ಲಿ ಲಸಿಕೆ ಸೇವೆ ಲಭ್ಯವಿದೆ. ವಿವರಗಳಿಗೆ {phone} ಗೆ ಕರೆ ಮಾಡಿ."
            return f"Yes, vaccination is available at Arogya Clinic. Call {phone} for details."
        return _unknown_answer(language, phone)

    if intent == "fees":
        if language == "Hindi":
            return f"सामान्य परामर्श Rs. {fees.get('general_consultation', 300)}, विशेषज्ञ परामर्श Rs. {fees.get('specialist_consultation', 600)}, और आपातकालीन परामर्श Rs. {fees.get('emergency_consultation', 800)} है।"
        if language == "Kannada":
            return f"ಸಾಮಾನ್ಯ ಸಲಹೆ Rs. {fees.get('general_consultation', 300)}, ತಜ್ಞರ ಸಲಹೆ Rs. {fees.get('specialist_consultation', 600)}, ಮತ್ತು ತುರ್ತು ಸಲಹೆ Rs. {fees.get('emergency_consultation', 800)}."
        return f"General consultation is Rs. {fees.get('general_consultation', 300)}, specialist consultation is Rs. {fees.get('specialist_consultation', 600)}, and emergency consultation is Rs. {fees.get('emergency_consultation', 800)}."

    if intent == "home_collection":
        if laboratory.get("home_collection"):
            notice = laboratory.get("home_collection_notice", "Please contact the clinic in advance.")
            if language == "Hindi":
                return f"हाँ, घर से सैंपल कलेक्शन उपलब्ध है। {notice}."
            if language == "Kannada":
                return f"ಹೌದು, ಮನೆ ಸ್ಯಾಂಪಲ್ ಸಂಗ್ರಹ ಲಭ್ಯವಿದೆ. {notice}."
            return f"Yes, home sample collection is available. {notice}"
        return _unknown_answer(language, phone)

    if intent == "payment":
        if language == "Hindi":
            return "हम कैश, UPI और प्रमुख डेबिट/क्रेडिट कार्ड स्वीकार करते हैं।"
        if language == "Kannada":
            return "ನಾವು ನಗದು, UPI ಮತ್ತು ಪ್ರಮುಖ ಡೆಬಿಟ್/ಕ್ರೆಡಿಟ್ ಕಾರ್ಡ್‌ಗಳನ್ನು ಸ್ವೀಕರಿಸುತ್ತೇವೆ."
        return "We accept cash, UPI, and major debit/credit cards."

    if intent == "parking":
        if language == "Hindi":
            return "हाँ, क्लिनिक के पास स्ट्रीट पार्किंग उपलब्ध है।"
        if language == "Kannada":
            return "ಹೌದು, ಕ್ಲಿನಿಕ್ ಹತ್ತಿರ ರಸ್ತೆ ಪಾರ್ಕಿಂಗ್ ಲಭ್ಯವಿದೆ."
        return "Yes, street parking is available near the clinic."

    if intent == "reports":
        if language == "Hindi":
            return "हाँ, लैब रिपोर्ट 24 घंटे के भीतर WhatsApp पर उपलब्ध होती हैं।"
        if language == "Kannada":
            return "ಹೌದು, ಲ್ಯಾಬ್ ರಿಪೋರ್ಟ್‌ಗಳು 24 ಗಂಟೆಗಳ ಒಳಗೆ WhatsApp ಮೂಲಕ ಲಭ್ಯವಾಗುತ್ತವೆ."
        return "Yes, lab reports are available via WhatsApp within 24 hours."

    if intent == "appointment_items":
        if language == "Hindi":
            return "कृपया एक वैध ID, पिछले मेडिकल रिकॉर्ड, और वर्तमान दवाओं की सूची साथ लाएँ।"
        if language == "Kannada":
            return "ದಯವಿಟ್ಟು ಮಾನ್ಯ ID, ಹಿಂದಿನ ವೈದ್ಯಕೀಯ ದಾಖಲೆಗಳು, ಮತ್ತು ಪ್ರಸ್ತುತ ಔಷಧಿಗಳ ಪಟ್ಟಿಯನ್ನು ತೆಗೆದುಕೊಂಡು ಬನ್ನಿ."
        return "Please bring a valid ID, previous medical records, and a list of current medications."

    if intent == "teleconsultation":
        if language == "Hindi":
            return f"हाँ, सामान्य और फॉलो-अप मामलों के लिए टेलीकंसल्टेशन उपलब्ध है। जानकारी के लिए {phone} पर कॉल करें।"
        if language == "Kannada":
            return f"ಹೌದು, ಸಾಮಾನ್ಯ ಮತ್ತು ಫಾಲೋ-ಅಪ್ ಪ್ರಕರಣಗಳಿಗೆ ಟೆಲಿಕನ್ಸಲ್ಟೇಶನ್ ಲಭ್ಯವಿದೆ. ವಿವರಗಳಿಗೆ {phone} ಗೆ ಕರೆ ಮಾಡಿ."
        return f"Yes, teleconsultations are available for general and follow-up cases. Call {phone} to inquire."

    return _unknown_answer(language, phone)
