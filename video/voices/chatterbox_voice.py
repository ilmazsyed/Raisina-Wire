"""Raisina TV anchors' voices with Chatterbox (Resemble AI, MIT), on CPU: each anchor speaks in the
voice of their reference clip (public/anchors/<key>-ref.wav), expressively, sentence by sentence
with a short breath between sentences, levelled for broadcast. Used by the GitHub Actions "Raisina TV
live reads" and "Raisina TV anchor voices"."""
import os, re, subprocess, tempfile
import numpy as np, torch
from chatterbox.tts import ChatterboxTTS

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EXAGGERATION, CFG = 0.7, 0.35   # "expressive", the editor's choice for Tara
# Speed per anchor (pitch kept): Kabir, Bharti and Vikram read 8% faster, the editor's choice. Matches
# the "@1.08" in their voices in src/anchors.js, which makes their lines be recorded again at that pace.
TEMPO = {"kabir": 1.08, "bharti": 1.08, "vikram": 1.08}
torch.set_num_threads(os.cpu_count() or 4)
_m, _ref = None, None

def _model():
    global _m
    if _m is None: _m = ChatterboxTTS.from_pretrained(device="cpu")
    return _m

def _private(ref):
    """A real person's voice sample (anchors/REAL-ANCHOR.md) is not in the site: it comes from the
    site's private store with the publish token, into a temporary file kept for this run only."""
    import urllib.request
    path = os.path.join(tempfile.gettempdir(), "rw-ref-" + ref.rstrip("/").rsplit("/", 1)[-1] + ".wav")
    if not os.path.exists(path):
        site = os.environ.get("RW_SITE", "https://raisinawire.calibrex.org").rstrip("/")
        req = urllib.request.Request(site + ref, headers={"authorization": f"Bearer {os.environ.get('RW_PUBLISH_TOKEN', '')}", "user-agent": "raisina-anchor-voices"})
        with urllib.request.urlopen(req, timeout=60) as r: data = r.read()
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "wb") as f: f.write(data)
    return path

def speak(text, ref):
    """MP3 bytes of `text` in the voice of `ref` (a path under the site, e.g. /anchors/tara-ref.wav,
    or the private store's /api/admin/tv/anchor-ref/<key> for a real person)."""
    global _ref
    m = _model(); path = _private(ref) if ref.startswith("/api/") else os.path.join(ROOT, "public", ref.lstrip("/"))
    if _ref != path: m.prepare_conditionals(path, exaggeration=EXAGGERATION); _ref = path
    parts = [p for p in re.split(r"(?<=[.!?])\s+", text.strip()) if p]
    gap = np.zeros(int(0.32 * m.sr), np.float32); out = []
    for i, p in enumerate(parts):
        torch.manual_seed(7)
        out.append(m.generate(p, exaggeration=EXAGGERATION, cfg_weight=CFG).squeeze(0).numpy().astype(np.float32))
        if i < len(parts) - 1: out.append(gap)
    a = np.concatenate([np.zeros(int(0.12 * m.sr), np.float32), *out, np.zeros(int(0.25 * m.sr), np.float32)])
    tempo = TEMPO.get(os.path.basename(ref).split("-ref")[0], 1.0)
    af = "loudnorm=I=-17:TP=-1.5" + (f",atempo={tempo}" if tempo != 1.0 else "")
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(m.sr), "-ac", "1", "-i", "-", "-af", af,
                           "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "80k", "-f", "mp3", "-"], input=a.tobytes(), capture_output=True, check=True).stdout
