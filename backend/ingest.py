"""Build the search index from data/diseases/*.md.

Run from anywhere:  python backend/ingest.py
Re-run whenever a document in data/diseases/ changes.
"""
import json
import re
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer

BASE = Path(__file__).resolve().parent
DATA_DIR = BASE / "data" / "diseases"
EMB_PATH = BASE / "index_embeddings.npy"
CHUNKS_PATH = BASE / "index_chunks.json"
EMBED_MODEL = "intfloat/multilingual-e5-small"
MIN_CHARS = 50


def parse(disease, text):
    """Split a disease doc into one chunk per '## ' section.

    Each chunk is prefixed with the disease title so that generic sections
    ("Overview", "Lifestyle changes", ...) stay tied to their condition, both
    for embedding and for the context the LLM sees.
    """
    m = re.search(r"^# (.+)$", text, re.MULTILINE)
    title = m.group(1).strip() if m else disease.replace("_", " ").title()

    out = []
    for section in re.split(r"\n(?=## )", text):
        section = re.sub(r"^# .+\n", "", section.strip()).strip()
        if not section.startswith("## "):
            continue  # preamble before the first section
        heading, _, body = section.partition("\n")
        heading = heading.lstrip("#").strip()
        body = body.strip()
        if len(body) < MIN_CHARS:
            print(f"  skipped short section: {title} / {heading}")
            continue
        out.append({
            "disease": disease,
            "section": heading,
            "text": f"{title} — {heading}\n{body}",
        })
    return out


def main():
    chunks = []
    for path in sorted(DATA_DIR.glob("*.md")):
        disease = path.stem
        doc_chunks = parse(disease, path.read_text(encoding="utf-8"))
        chunks.extend(doc_chunks)
        print(f"Read {disease}: {len(doc_chunks)} chunks")

    if not chunks:
        raise SystemExit(f"No chunks found in {DATA_DIR}")

    model = SentenceTransformer(EMBED_MODEL, device="cpu")
    embs = model.encode(["passage: " + c["text"] for c in chunks], normalize_embeddings=True)
    np.save(EMB_PATH, embs)
    CHUNKS_PATH.write_text(json.dumps(chunks, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Total chunks: {len(chunks)} -> {EMB_PATH.name}, {CHUNKS_PATH.name}")


if __name__ == "__main__":
    main()
