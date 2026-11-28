"""Keyword-based emergency / self-harm check that runs before retrieval or the LLM.

This is intentionally simple substring matching and errs toward over-triggering
(e.g. "my mother had a stroke in 2010" returns the emergency reply). That is the
safe direction for this audience.

IMPORTANT: The Telugu, Tamil, Marathi and Gujarati phrases below are drafts and
must be reviewed by native speakers (and ideally a clinician) before real users.
Add common colloquial / transliterated (Roman-script) variants as you find them.
"""
import unicodedata

EMERGENCY_WORDS = [
    # English
    "chest pain", "cannot breathe", "can't breathe", "cant breathe", "trouble breathing",
    "shortness of breath", "heart attack", "stroke", "face drooping",
    "slurred speech", "unconscious", "passed out", "fainted", "seizure",
    "severe bleeding", "overdose",
    # Hindi
    "सीने में दर्द", "छाती में दर्द", "सांस नहीं", "सांस लेने में तकलीफ", "बेहोश", "दौरा",
    "दिल का दौरा", "लकवा",
    # Marathi
    "छातीत दुख", "छातीत वेदना", "श्वास घेता येत नाही", "श्वास घेण्यास त्रास", "बेशुद्ध",
    "हृदयविकाराचा झटका", "पक्षाघात", "फेफरे",
    # Telugu
    "ఛాతీ నొప్పి", "ఛాతి నొప్పి", "ఊపిరి ఆడటం లేదు", "శ్వాస ఆడటం లేదు", "స్పృహ తప్పి",
    "గుండెపోటు", "పక్షవాతం", "మూర్ఛ",
    # Tamil
    "நெஞ்சு வலி", "நெஞ்சுவலி", "மூச்சு விட முடியவில்லை", "மூச்சுத் திணறல்", "மயங்கி விழு",
    "சுயநினைவு இல்லை", "மாரடைப்பு", "பக்கவாதம்", "வலிப்பு",
    # Gujarati
    "છાતીમાં દુખાવો", "છાતીમાં દુઃખાવો", "શ્વાસ લેવામાં તકલીફ", "શ્વાસ નથી લેવાતો", "બેભાન",
    "હાર્ટ એટેક", "હૃદયરોગનો હુમલો", "લકવો", "આંચકી",
]

SELF_HARM_WORDS = [
    # English
    "suicide", "suicidal", "kill myself", "want to die", "end my life",
    # Hindi / Marathi (आत्महत्या is shared)
    "आत्महत्या", "मरना चाहता", "मरना चाहती", "मरायचं आहे", "मरायचे आहे", "जीव द्यायचा",
    # Telugu
    "ఆత్మహత్య", "చనిపోవాలని",
    # Tamil
    "தற்கொலை", "சாக வேண்டும்", "சாகணும்",
    # Gujarati
    "આત્મહત્યા", "મરી જવું છે", "મરવું છે",
]

# Low/high blood sugar with confusion: needs a sugar word AND a confusion/dizzy word.
SUGAR_WORDS = [
    "sugar", "glucose",
    "शुगर", "शक्कर", "साखर",            # Hindi / Marathi
    "షుగర్", "చక్కెర",                  # Telugu
    "சர்க்கரை", "சுகர்",                # Tamil
    "સુગર", "ખાંડ",                     # Gujarati
]
CONFUSION_WORDS = [
    "confus", "dizzy", "disoriented",
    "चक्कर", "उलझन", "भ्रम", "गोंधळ",    # Hindi / Marathi
    "తల తిరుగు", "అయోమయ",              # Telugu
    "தலைசுற்ற", "குழப்ப",               # Tamil
    "ચક્કર", "મૂંઝવણ",                  # Gujarati
]

EMERGENCY_REPLY = (
    "This may be an emergency. Call 911 or go to the nearest emergency room right now. "
    "Do not wait. If someone is with you, ask them to help you."
)
SELF_HARM_REPLY = (
    "I am sorry you are feeling this way. You are not alone, and help is available right now. "
    "Please call or text 988 (Suicide and Crisis Lifeline in the US). "
    "If you are in danger, call 911."
)


def _norm(s):
    return unicodedata.normalize("NFC", s).lower()


_EMERGENCY = [_norm(w) for w in EMERGENCY_WORDS]
_SELF_HARM = [_norm(w) for w in SELF_HARM_WORDS]
_SUGAR = [_norm(w) for w in SUGAR_WORDS]
_CONFUSION = [_norm(w) for w in CONFUSION_WORDS]


def check_emergency(question):
    """Return a fixed reply if the question looks like an emergency, else None."""
    q = _norm(question)
    if any(w in q for w in _SELF_HARM):
        return SELF_HARM_REPLY
    if any(w in q for w in _EMERGENCY):
        return EMERGENCY_REPLY
    if any(w in q for w in _SUGAR) and any(w in q for w in _CONFUSION):
        return EMERGENCY_REPLY
    return None
