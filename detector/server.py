"""CloneTrap open-source detector service.

Wraps the pretrained AASIST anti-spoofing model (clovaai/aasist, MIT licence) behind a
small HTTP API for the CloneTrap Audio Lab. This is NOT Neural Defend's NeuroCall engine.

Endpoints
  GET  /health   -> model metadata
  POST /analyze  -> body: 16-bit PCM WAV (mono preferred, any sample rate; resampled to 16 kHz)

Audio is processed in memory and never written to disk.
Run:  python detector/server.py  (defaults to 127.0.0.1:8787)
"""

from __future__ import annotations

import io
import json
import os
import sys
import time
import wave
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from aasist_model import Model  # noqa: E402

HERE = Path(__file__).resolve().parent
WEIGHTS = HERE / "weights" / "AASIST.pth"
SAMPLE_RATE = 16_000
WINDOW = 64_600  # ~4.04 s, the input length used by the official AASIST configuration
HOP = WINDOW // 2
MAX_BYTES = 12 * 1024 * 1024
MAX_SECONDS = 60.0
MIN_ACTIVE_SECONDS = 1.0
# Decision bands on the mean softmax spoof probability. These are product thresholds chosen
# for this prototype, not calibrated operating points published by the model authors.
SYNTHETIC_AT = 0.70
HUMAN_AT = 0.30

MODEL_CONFIG = {  # config/AASIST.conf -> model_config
    "architecture": "AASIST",
    "nb_samp": WINDOW,
    "first_conv": 128,
    "filts": [70, [1, 32], [32, 32], [32, 64], [64, 64]],
    "gat_dims": [64, 32],
    "pool_ratios": [0.5, 0.7, 0.5, 0.5],
    "temperatures": [2.0, 2.0, 100.0, 100.0],
}

ENGINE = {
    "id": "aasist-asvspoof2019-la",
    "name": "AASIST (open-source research model)",
    "source": "https://github.com/clovaai/aasist",
    "licence": "MIT (Copyright 2021-present NAVER Corp.)",
    "training_data": "ASVspoof 2019 Logical Access (studio-quality English TTS/VC attacks, 2019)",
    "input": "16 kHz mono waveform, 64,600-sample (~4 s) windows",
    "is_neurocall": False,
}

torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))
_model = Model(MODEL_CONFIG)
_model.load_state_dict(torch.load(WEIGHTS, map_location="cpu"))
_model.eval()


class AnalysisError(ValueError):
    pass


def read_wav(data: bytes) -> np.ndarray:
    try:
        with wave.open(io.BytesIO(data)) as w:
            channels, width, rate, frames = (
                w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes())
            raw = w.readframes(frames)
    except (wave.Error, EOFError) as exc:
        raise AnalysisError("Expected a PCM WAV file. The Audio Lab converts audio before upload.") from exc
    if width != 2:
        raise AnalysisError("Only 16-bit PCM WAV is supported.")
    audio = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if channels > 1:
        audio = audio.reshape(-1, channels).mean(axis=1)
    if rate != SAMPLE_RATE:
        if rate < 8_000:
            raise AnalysisError("Sample rate is too low to analyse.")
        n = int(round(len(audio) * SAMPLE_RATE / rate))
        audio = np.interp(np.linspace(0, len(audio) - 1, n), np.arange(len(audio)), audio).astype(np.float32)
    return audio


def active_seconds(audio: np.ndarray) -> float:
    frame = SAMPLE_RATE // 50  # 20 ms
    usable = len(audio) // frame * frame
    if usable == 0:
        return 0.0
    rms = np.sqrt(np.mean(audio[:usable].reshape(-1, frame) ** 2, axis=1) + 1e-12)
    return float(np.sum(20 * np.log10(rms) > -45) * frame / SAMPLE_RATE)


def windows(audio: np.ndarray) -> tuple[list[int], list[np.ndarray]]:
    if len(audio) < WINDOW:  # repeat-pad exactly like the official data_utils.pad
        return [0], [np.tile(audio, WINDOW // len(audio) + 1)[:WINDOW]]
    starts = list(range(0, len(audio) - WINDOW + 1, HOP))
    if starts[-1] + WINDOW < len(audio):
        starts.append(len(audio) - WINDOW)
    return starts, [audio[s:s + WINDOW] for s in starts]


def analyse(data: bytes) -> dict:
    t0 = time.perf_counter()
    audio = read_wav(data)
    duration = len(audio) / SAMPLE_RATE
    if duration < 0.5:
        raise AnalysisError("Audio is shorter than 0.5 seconds.")
    if duration > MAX_SECONDS:
        raise AnalysisError(f"Audio is longer than {MAX_SECONDS:.0f} seconds.")
    speech = active_seconds(audio)
    base = {"engine": ENGINE, "duration_seconds": round(duration, 2), "active_audio_seconds": round(speech, 2)}
    if speech < MIN_ACTIVE_SECONDS:
        return {**base, "verdict": "inconclusive", "reason": "insufficient_audio",
                "detail": "Less than one second of audible signal was found.", "windows": [],
                "spoof_probability": None, "processing_ms": round((time.perf_counter() - t0) * 1000)}

    starts, chunks = windows(audio)
    batch = torch.from_numpy(np.stack(chunks))
    with torch.inference_mode():
        _, logits = _model(batch)
    probs = torch.softmax(logits, dim=1).numpy()  # column 1 = bona fide (label 1 in official data_utils)
    spoof = probs[:, 0]
    mean_spoof = float(spoof.mean())
    share_spoof = float((spoof > 0.5).mean())
    if mean_spoof >= SYNTHETIC_AT and share_spoof >= 0.6:
        verdict = "synthetic"
    elif mean_spoof <= HUMAN_AT and share_spoof <= 0.4:
        verdict = "human"
    else:
        verdict = "inconclusive"
    return {
        **base,
        "verdict": verdict,
        "reason": "model_score" if verdict != "inconclusive" else "mixed_or_borderline_scores",
        "spoof_probability": round(mean_spoof, 4),
        "bonafide_score": round(float(logits[:, 1].mean()), 4),  # official AASIST CM score (higher = bona fide)
        "windows": [{"start_seconds": round(st / SAMPLE_RATE, 2), "spoof_probability": round(float(p), 4)}
                    for st, p in zip(starts, spoof)],
        "thresholds": {"synthetic_at": SYNTHETIC_AT, "human_at": HUMAN_AT},
        "processing_ms": round((time.perf_counter() - t0) * 1000),
    }


ALLOWED = [o.strip() for o in os.environ.get("CLONETRAP_ALLOWED_ORIGINS", "*").split(",") if o.strip()]


class Handler(BaseHTTPRequestHandler):
    server_version = "CloneTrapDetector/1.0"

    def _cors(self) -> None:
        origin = self.headers.get("Origin", "")
        if "*" in ALLOWED:
            self.send_header("Access-Control-Allow-Origin", "*")
        elif origin in ALLOWED:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _json(self, status: int, body: dict) -> None:
        payload = json.dumps(body).encode()
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(HTTPStatus.NO_CONTENT)
        self._cors()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        if self.path.rstrip("/") in ("", "/health"):
            self._json(200, {"status": "ok", "engine": ENGINE,
                             "limits": {"max_bytes": MAX_BYTES, "max_seconds": MAX_SECONDS}})
        else:
            self._json(404, {"error": "Not found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path.rstrip("/") != "/analyze":
            return self._json(404, {"error": "Not found"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return self._json(400, {"error": "Empty request body."})
        if length > MAX_BYTES:
            return self._json(413, {"error": "Audio exceeds the 12 MB limit."})
        try:
            self._json(200, analyse(self.rfile.read(length)))
        except AnalysisError as exc:
            self._json(422, {"error": str(exc)})
        except Exception:  # pragma: no cover
            self._json(500, {"error": "The detector failed to process this audio."})

    def log_message(self, fmt: str, *args) -> None:  # keep logs free of audio details
        sys.stderr.write(f"{self.command} {self.path} -> {args[1] if len(args) > 1 else ''}\n")


def main() -> None:
    host = os.environ.get("CLONETRAP_DETECTOR_HOST", "127.0.0.1")
    port = int(os.environ.get("CLONETRAP_DETECTOR_PORT", "8787"))
    print(f"CloneTrap detector (AASIST) listening on http://{host}:{port}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()


if __name__ == "__main__":
    main()
