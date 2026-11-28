import json
import logging
import os
from functools import lru_cache
from pathlib import Path

import numpy as np
from dotenv import load_dotenv

from safety import check_emergency

BASE = Path(__file__).resolve().parent
load_dotenv(BASE / ".env")

log = logging.getLogger("equihealth.rag")

# Override with GEMINI_MODEL in backend/.env if this model is retired.
# Not verified against a live key yet: check it in AI Studio.
MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash")
EMBED_MODEL = "intfloat/multilingual-e5-small"
EMB_PATH = BASE / "index_embeddings.npy"
CHUNKS_PATH = BASE / "index_chunks.json"

# Cosine distance (1 - similarity) of the best chunk must be <= this, otherwise
# we return FALLBACK without calling the LLM. Tune with: python eval_retrieval.py
# e5 distances overlap between real and off-topic health questions (~0.16-0.20),
# so this is only a coarse filter for clearly unrelated questions. The LLM's
# NO_ANSWER sentinel (below) is the real gate for uncovered health topics.
MAX_DISTANCE = float(os.environ.get("MAX_DISTANCE", "0.22"))
NO_ANSWER = "NO_ANSWER"

SYSTEM = """You are EquiHealth's health information assistant for older South Asian adults.
Rules:
- Answer ONLY using the provided context. If the context does not contain the answer, or the
  question is about a condition or topic the context does not cover, reply with exactly
  NO_ANSWER and nothing else.
- Never diagnose, and never recommend starting, stopping, or changing a medication or dose.
- Use short sentences and plain words, no medical jargon. Explain any medical term you must use.
- Keep answers under 120 words. Do not use markdown symbols like ** or #. Use plain text, and for lists put each item on its own line starting with a dash.
- Each context section starts with the condition it is about. Only state facts from sections about the condition being asked about. Do not mix advice from different conditions.
- Reply in the language the user wrote in (Hindi, Telugu, Marathi, Tamil, Gujarati, or English).
- If the user describes an emergency (chest pain, trouble breathing, stroke signs, very low or
  very high blood sugar with confusion), tell them to call 911 or go to the ER immediately.
- Where relevant, suggest culturally familiar food options (e.g. millets) over foreign ones."""

FALLBACK = (
    "I don't have information on that. Please ask your doctor or pharmacist. "
    "If this is an emergency, call 911."
)

# Friendly names the app or user might send -> document name (file stem).
CONDITION_ALIASES = {
    "high blood pressure": "hypertension",
    "blood pressure": "hypertension",
    "bp": "hypertension",
    "diabetes mellitus": "diabetes",
    "type 2 diabetes": "diabetes",
    "type 1 diabetes": "diabetes",
    "sugar": "diabetes",
    "high cholesterol": "hyperlipidemia",
    "cholesterol": "hyperlipidemia",
    "joint pain": "arthritis",
}


@lru_cache(maxsize=1)
def _index():
    if not EMB_PATH.exists() or not CHUNKS_PATH.exists():
        raise RuntimeError(
            f"Search index not found in {BASE}. Run `python ingest.py` first."
        )
    from sentence_transformers import SentenceTransformer

    embedder = SentenceTransformer(EMBED_MODEL, device="cpu")  # MPS crashes on some macOS/torch combos
    embs = np.load(EMB_PATH)
    chunks = json.loads(CHUNKS_PATH.read_text(encoding="utf-8"))
    if len(chunks) != len(embs):
        raise RuntimeError("Index files are out of sync. Re-run `python ingest.py`.")
    return embedder, embs, chunks


@lru_cache(maxsize=1)
def _llm():
    from google import genai

    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not set (put it in backend/.env).")
    return genai.Client(api_key=key)


def load():
    """Load the index eagerly (call at startup so the first request isn't slow)."""
    _index()


def known_conditions():
    return sorted({c["disease"] for c in _index()[2]})


def normalize_conditions(conditions):
    """Lowercase, map aliases, drop anything we have no document for.

    Returns None (search everything) if nothing usable remains, so an unknown
    condition never filters out every chunk.
    """
    if not conditions:
        return None
    known = set(known_conditions())
    out = []
    for c in conditions:
        key = str(c).strip().lower().replace("_", " ")
        key = CONDITION_ALIASES.get(key, key)
        if key in known and key not in out:
            out.append(key)
    return out or None


def retrieve(question, conditions=None, k=4):
    embedder, embs, chunks = _index()
    q = embedder.encode("query: " + question, normalize_embeddings=True)
    sims = embs @ q
    hits = []
    for idx in np.argsort(-sims):
        if conditions and chunks[idx]["disease"] not in conditions:
            continue
        hits.append((chunks[idx], 1 - float(sims[idx])))
        if len(hits) == k:
            break
    return hits


def _fallback():
    # `fallback: True` lets the app show its own translated message instead.
    return {"answer": FALLBACK, "sources": [], "fallback": True, "emergency": False}


def answer(question, conditions=None):
    question = (question or "").strip()
    if not question:
        return _fallback()

    emergency = check_emergency(question)
    if emergency:
        return {"answer": emergency, "sources": [], "fallback": False, "emergency": True}

    conditions = normalize_conditions(conditions)
    hits = retrieve(question, conditions)
    log.info("conditions=%s distances=%s", conditions, [round(d, 3) for _, d in hits])

    if not hits or hits[0][1] > MAX_DISTANCE:
        return _fallback()

    docs = [c["text"] for c, _ in hits]
    context = "\n\n---\n\n".join(docs)
    try:
        from google.genai import types

        response = _llm().models.generate_content(
            model=MODEL,
            contents=f"Context:\n{context}\n\nQuestion: {question}",
            config=types.GenerateContentConfig(system_instruction=SYSTEM),
        )
        text = (response.text or "").strip()
    except Exception:
        log.exception("Gemini call failed")
        text = ""

    # error, safety block, empty response, or the model said the context doesn't cover it
    if not text or NO_ANSWER in text:
        return _fallback()
    return {"answer": text, "sources": docs, "fallback": False, "emergency": False}
