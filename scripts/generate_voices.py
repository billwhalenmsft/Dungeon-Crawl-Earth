#!/usr/bin/env python3
"""Pre-render the cast's voice clips with Piper TTS.

    npx vite-node scripts/voice-lines.ts > voice-lines.json
    python3 scripts/generate_voices.py voice-lines.json

Writes public/voices/<hash>.ogg plus public/voices/manifest.json. Players
never run this — the clips are committed; the runtime falls back to browser
speech synthesis for any line without a clip.

Requires: pip install piper-tts soundfile numpy, and the multi-speaker model
en_US-libritts_r-medium (see MODEL_URL below; ~75 MB, from Hugging Face).

Each character is a genuinely different speaker from the 904-voice model,
cast by measured fundamental frequency, then directed with pacing
(length_scale) and, for the two monsters, a pitch shift done by resampling —
which deepens the voice and slows it together, exactly the effect wanted.
"""
import io
import json
import os
import sys
import urllib.request
import wave

import numpy as np
import soundfile as sf
from piper import PiperVoice, SynthesisConfig

MODEL = "en_US-libritts_r-medium.onnx"
MODEL_URL = (
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
    "en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx"
)

# The casting sheet. speaker: id in the multi-speaker model (chosen by
# measured f0). pace: piper length_scale — higher is slower. shift: resample
# factor — below 1.0 lowers pitch and slows delivery further.
CAST = {
    "boss_gridlock":   {"speaker": 132, "pace": 1.12, "shift": 0.85},  # 92 Hz -> subterranean
    "boss_fountain":   {"speaker": 36,  "pace": 1.18, "shift": 0.93},  # 95 Hz, surfacing slowly
    "boss_showrunner": {"speaker": 90,  "pace": 1.00, "shift": 1.00},  # 109 Hz, warm mid-low
    "boss_curator":    {"speaker": 68,  "pace": 0.90, "shift": 1.00},  # 237 Hz, light and brisk
    "bopca":           {"speaker": 54,  "pace": 0.92, "shift": 1.05},  # 249 Hz, reedy and quick
    "zev":             {"speaker": 47,  "pace": 0.87, "shift": 1.00},  # 199 Hz, PR-brief energy
    "odette":          {"speaker": 20,  "pace": 1.02, "shift": 1.00},  # 231 Hz, unhurried host
}

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "voices")


def ensure_model() -> str:
    candidates = [MODEL, os.path.join(os.path.dirname(__file__), MODEL)]
    scratch = os.environ.get("VOICE_MODEL_PATH")
    if scratch:
        candidates.insert(0, scratch)
    for path in candidates:
        if os.path.exists(path):
            return path
    print(f"downloading {MODEL} (~75 MB)...")
    urllib.request.urlretrieve(MODEL_URL, MODEL)
    urllib.request.urlretrieve(MODEL_URL + ".json", MODEL + ".json")
    return MODEL


def synthesize(voice: PiperVoice, text: str, direction: dict) -> tuple[np.ndarray, int]:
    buf = io.BytesIO()
    config = SynthesisConfig(
        speaker_id=direction["speaker"], length_scale=direction["pace"]
    )
    with wave.open(buf, "wb") as f:
        voice.synthesize_wav(text, f, syn_config=config)
    buf.seek(0)
    with wave.open(buf, "rb") as f:
        rate = f.getframerate()
        samples = np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16)
    data = samples.astype(np.float64) / 32768.0

    shift = direction["shift"]
    if abs(shift - 1.0) > 1e-3:
        # Resample: pitch scales by `shift`, duration by 1/shift. For the
        # monsters that coupling is the point — deeper AND slower.
        n = int(len(data) / shift)
        data = np.interp(
            np.linspace(0, len(data) - 1, n), np.arange(len(data)), data
        )

    peak = np.abs(data).max()
    if peak > 1e-6:
        data = data * (0.71 / peak)  # normalize to about -3 dBFS
    return data, rate


def main() -> None:
    with open(sys.argv[1]) as f:
        lines = json.load(f)["lines"]

    model_path = ensure_model()
    voice = PiperVoice.load(model_path)
    os.makedirs(OUT_DIR, exist_ok=True)

    manifest = []
    for line in lines:
        direction = CAST.get(line["speaker"])
        if direction is None:
            print(f"  skip (no casting): {line['speaker']}")
            continue
        data, rate = synthesize(voice, line["text"], direction)
        duration = len(data) / rate
        if duration < 0.4:
            raise SystemExit(f"suspiciously short clip for: {line['text']!r}")
        out = os.path.join(OUT_DIR, f"{line['hash']}.ogg")
        sf.write(out, data, rate, format="OGG", subtype="VORBIS")
        manifest.append({"hash": line["hash"], "speaker": line["speaker"]})
        print(f"  {line['hash']} {line['speaker']:16s} {duration:5.1f}s  {line['text'][:52]}")

    with open(os.path.join(OUT_DIR, "manifest.json"), "w") as f:
        json.dump({"clips": manifest}, f, indent=1)
    total = sum(
        os.path.getsize(os.path.join(OUT_DIR, m["hash"] + ".ogg")) for m in manifest
    )
    print(f"\n{len(manifest)} clips, {total / 1024:.0f} KiB total")


if __name__ == "__main__":
    main()
