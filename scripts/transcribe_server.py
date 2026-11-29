"""Local speech-to-text service for GNRSH HMIS visit notes.

Runs faster-whisper ("small", CPU, int8) behind a small FastAPI app.

Usage:
  scripts/.venv/bin/python scripts/transcribe_server.py

  POST /transcribe  multipart form, field "file": webm or mp4 audio from MediaRecorder
                    returns {"text": str, "language": str, "seconds": float}
                    ("seconds" is the length of the audio)
  GET  /health      returns {"status": "ok"}

The model loads once at startup. Each upload is written to a temp file,
transcribed, then deleted. Audio and transcript text are never logged.
"""
import logging
import os
import tempfile
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from faster_whisper import WhisperModel

PORT = 8001
MODEL_SIZE = "small"
# Clinical words Whisper tends to mishear (for example "CT head" as "city head").
INITIAL_PROMPT = (
    "CT head, blood pressure, BP, pulse, hypertension, amlodipine, paracetamol, "
    "Medical ward, Maternity ward."
)

log = logging.getLogger("transcribe")
model = None


@asynccontextmanager
async def lifespan(app):
    global model
    log.info("Loading faster-whisper %s (cpu, int8)", MODEL_SIZE)
    model = WhisperModel(MODEL_SIZE, device="cpu", compute_type="int8")
    log.info("Model ready")
    yield


app = FastAPI(lifespan=lifespan)


def _transcribe(path):
    segments, info = model.transcribe(path, vad_filter=True, initial_prompt=INITIAL_PROMPT)
    text = " ".join(s.text.strip() for s in segments).strip()
    return {"text": text, "language": info.language, "seconds": round(info.duration, 2)}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...)):
    suffix = os.path.splitext(file.filename or "")[1] or ".webm"
    fd, path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                out.write(chunk)
        try:
            result = await run_in_threadpool(_transcribe, path)
        except Exception:
            # Log the failure type only, never the audio or any text.
            log.warning("Transcription failed", exc_info=False)
            raise HTTPException(status_code=400, detail="Could not decode or transcribe the audio")
        log.info("Transcribed %.1f s of audio (%s)", result["seconds"], result["language"])
        return result
    finally:
        os.remove(path)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    uvicorn.run(app, host="127.0.0.1", port=PORT)
