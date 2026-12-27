"""Render the cast. Kokoro-82M (Apache-2.0) stock voices; no real person is imitated.
   python tools/voices.py <model.onnx> <voices.bin>   -> src/assets/voice.json (base64 mp3)"""
import sys, json, io, base64, os
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
from kokoro_onnx import Kokoro
here = os.path.dirname(os.path.abspath(__file__))
k = Kokoro(sys.argv[1], sys.argv[2])
CAST = {"concierge": ("bm_george", 0.93, "en-gb"), "lift": ("bf_emma", 1.05, "en-gb")}
out = {}; total = 0
for who, lines in json.load(open(f"{here}/lines.json")).items():
    voice, speed, lang = CAST[who]
    for key, text in lines.items():
        a, sr = k.create(text, voice=voice, speed=speed, lang=lang)
        a = np.asarray(a, dtype=np.float64)
        idx = np.where(np.abs(a) > 0.01)[0]
        a = a[max(0, idx[0]-600): idx[-1]+2400]
        a = sosfilt(butter(2, 90, 'hp', fs=sr, output='sos'), a)
        a = np.tanh(a / (np.sqrt(np.mean(a**2)) * 5.5)) * 0.92
        b = io.BytesIO(); sf.write(b, a, sr, format="MP3", subtype="MPEG_LAYER_III", compression_level=0.6)
        d = b.getvalue(); total += len(d)
        out[key] = {"who": who, "text": text, "dur": round(len(a)/sr, 2), "mp3": base64.b64encode(d).decode()}
        print(f"{key:10s} {len(a)/sr:5.2f}s {len(d)//1024}KB", flush=True)
os.makedirs(f"{here}/../src/assets", exist_ok=True)
json.dump(out, open(f"{here}/../src/assets/voice.json", "w"))
print("total KB", total//1024)
