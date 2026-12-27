"""Render the cast with Kokoro-82M stock voices (Apache-2.0). No real person is imitated.
   python tools/voices.py model.onnx voices.bin   -> src/assets/voice.json (base64 mp3)
   Lines whose words have not changed are kept; add --all to render everything again."""
import sys, json, io, base64, os
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
from kokoro_onnx import Kokoro
here = os.path.dirname(os.path.abspath(__file__)); k = Kokoro(sys.argv[1], sys.argv[2]); out = {}; total = 0; dst = f"{here}/../src/assets/voice.json"; old = json.load(open(dst)) if os.path.exists(dst) and "--all" not in sys.argv else {}
for who, c in json.load(open(f"{here}/lines.json")).items():
    for key, text in c["lines"].items():
        if key in old and old[key]["text"] == text and old[key]["who"] == who and old[key].get("voice", c["voice"]) == c["voice"]:
            out[key] = {**old[key], "name": c["name"]}; continue
        a, sr = k.create(text, voice=c["voice"], speed=c["speed"], lang="en-gb" if c["voice"][0] == "b" else "en-us")
        a = np.asarray(a, dtype=np.float64); i = np.where(np.abs(a) > 0.01)[0]; a = a[max(0, i[0] - 500): i[-1] + 2000]
        a = sosfilt(butter(2, 90, 'hp', fs=sr, output='sos'), a); a = np.tanh(a / (np.sqrt(np.mean(a ** 2)) * 5.5)) * 0.92
        b = io.BytesIO(); sf.write(b, a, sr, format="MP3", subtype="MPEG_LAYER_III", compression_level=0.72); d = b.getvalue(); total += len(d)
        print(key, flush=True); out[key] = {"who": who, "voice": c["voice"], "name": c["name"], "text": text, "mp3": base64.b64encode(d).decode()}
json.dump(out, open(dst, "w")); print("done", len(out), "lines", total // 1024, "KB")
