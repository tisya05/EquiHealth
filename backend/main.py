import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from pydantic import BaseModel, Field

import rag

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app):
    rag.load()  # fail fast with a clear message if the index is missing
    yield


app = FastAPI(lifespan=lifespan)


class Ask(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    # Document names, e.g. ["diabetes", "hypertension"]. Case-insensitive;
    # unknown names are ignored.
    conditions: list[str] | None = None


@app.get("/health")
def health():
    return {"ok": True, "conditions": rag.known_conditions()}


@app.post("/ask")
def ask(body: Ask):
    return rag.answer(body.question, body.conditions)
