"""Turns a real person's recording into a Raisina TV anchor's face and voice (run once, by hand).

    python video/anchor-real/onboard.py <key> <recording.mp4> [--audio clean.wav] [--idle 3-15] [--voice 70-88]
        [--denoise DeepFilterNet3-folder] [--out DIR] [--upload]

From the recording (anchors/REAL-ANCHOR.md says how to make it):
- the resting loop public/anchors/<key>-idle.mp4: the quietest 10 seconds (or --idle START-END, in
  seconds), mouth closed, cropped chest-up around the face, 720 px tall, 25 fps, played forwards then
  backwards so it has no seam; and the still public/anchors/<key>.jpg (its first frame);
- the voice sample <out>/<key>-ref.wav: 12 to 18 seconds of the clearest speech (from --audio if
  given, else the recording; or --voice START-END), levelled, 24 kHz mono. This file can copy the
  person's voice, so it is NOT put in the site or the repository: --upload sends it to the site's
  private store (PUT /api/admin/tv/anchor-ref/<key>, needs RW_PUBLISH_TOKEN), where only the voice
  Actions can fetch it;
- the face box for video/lips/faces.json (printed; the union of the face across the loop).

Needs ffmpeg, numpy and opencv-python (its own face detector: nothing is downloaded).
"""
import argparse, json, os, subprocess, sys, tempfile, urllib.request
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
FPS, H = 25, 720


def run(cmd, text=True):
    r = subprocess.run(cmd, capture_output=True, text=text)
    if r.returncode: raise SystemExit(f"{cmd[0]} failed:\n{(r.stderr if text else r.stderr.decode())[-1500:]}")
    return r.stdout


def duration(f):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)]))


def pcm(src, start=0.0, length=None, sr=16000):
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start}", "-i", str(src)] + (["-t", f"{length}"] if length else []) + ["-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"]
    return np.frombuffer(run(cmd, text=False), np.float32)


def rms_windows(a, sr=16000, win=0.5):
    n = int(sr * win); k = len(a) // n
    return np.sqrt((a[:k * n].reshape(k, n) ** 2).mean(1) + 1e-12)


def quietest(src, length=10.0):
    """Start of the quietest `length` seconds: where the person sits with the mouth closed."""
    r = rms_windows(pcm(src)); w = int(length / 0.5)
    if len(r) <= w: return 0.0
    s = np.convolve(20 * np.log10(r), np.ones(w), "valid")
    return float(np.argmin(s) * 0.5)


def clearest(src, length=15.0):
    """Start of the `length` seconds with the most steady speech: loud enough nearly throughout,
    without long pauses, music or clipping."""
    a = pcm(src); r = 20 * np.log10(rms_windows(a, win=0.25)); w = int(length / 0.25)
    if len(r) <= w: return 0.0
    floor = np.percentile(r, 10)
    speech = (r > floor + 15).astype(float)
    peak = np.abs(a[: len(r) * 4000]).reshape(len(r), 4000).max(1)
    score = np.convolve(speech, np.ones(w), "valid") - 5 * np.convolve((peak > 0.98).astype(float), np.ones(w), "valid")
    return float(np.argmax(score) * 0.25)


def faces(src, start, length, n=12):
    """The face rectangle (x, y, w, h) found in `n` frames across the segment, with OpenCV's own
    frontal-face detector (no model download)."""
    import cv2
    det = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    cap, out = cv2.VideoCapture(str(src)), []
    for t in np.linspace(start, start + length, n, endpoint=False):
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, f = cap.read()
        if not ok: continue
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        r = det.detectMultiScale(g, 1.1, 6, minSize=(g.shape[0] // 8, g.shape[0] // 8))
        if len(r): out.append(max(r, key=lambda b: b[2] * b[3]))
    if len(out) < n * 0.75: raise SystemExit("A face wasn't found in enough frames of the resting part: the person must face the camera.")
    return np.array(out, float), int(cap.get(3)), int(cap.get(4))


def face_crop(src, start, length):
    """A chest-up crop around the face (x, y, w, h) in the source, the same width-to-height as the
    other anchors' loops (about 0.91)."""
    r, W, Hs = faces(src, start, length)
    x1, y1 = r[:, 0].min(), r[:, 1].min(); x2, y2 = (r[:, 0] + r[:, 2]).max(), (r[:, 1] + r[:, 3]).max()
    fw, cx = x2 - x1, (x1 + x2) / 2
    h = min(Hs, int(fw * 3.6))                          # chest up
    w = min(W, int(h * 0.91)); h = min(h, int(w / 0.91))
    top = int(max(0, min(Hs - h, y1 - fw * 0.45)))      # room above the head where the picture has it
    left = int(max(0, min(W - w, cx - w / 2)))
    return left, top, w - w % 2, h - h % 2


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("key"); ap.add_argument("video")
    ap.add_argument("--audio"); ap.add_argument("--idle"); ap.add_argument("--voice"); ap.add_argument("--out", default="anchor-private")
    ap.add_argument("--denoise", help="DeepFilterNet3 model folder (DeepFilterNet, MIT/Apache-2.0; pip install deepfilternet): much stronger noise removal than ffmpeg's")
    ap.add_argument("--upload", action="store_true"); a = ap.parse_args()
    key, src, out = a.key, Path(a.video), Path(a.out); out.mkdir(parents=True, exist_ok=True)
    pub = ROOT / "public/anchors"

    # The resting loop.
    i0, i1 = map(float, a.idle.split("-")) if a.idle else (None, None)
    if i0 is None: i0 = quietest(src); i1 = i0 + 10
    x, y, w, h = face_crop(src, i0, i1 - i0)
    vf = f"fps={FPS},crop={w}:{h}:{x}:{y},scale=-2:{H}:flags=lanczos,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0"
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{i0}", "-t", f"{i1 - i0}", "-i", str(src), "-an", "-filter_complex", vf,
         "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(pub / f"{key}-idle.mp4")])
    still = pub / f"{key}.jpg"
    if still.exists(): still = out / f"{key}-still.jpg"; print(f"public/anchors/{key}.jpg exists: the new still is {still}; swap it in when the anchor goes on air")
    run(["ffmpeg", "-v", "error", "-y", "-i", str(pub / f"{key}-idle.mp4"), "-frames:v", "1", "-q:v", "3", str(still)])
    print(f"resting loop: {i0:.1f}-{i1:.1f} s of the recording, crop {w}x{h} at {x},{y} -> public/anchors/{key}-idle.mp4")

    # The voice sample (private).
    vsrc = Path(a.audio) if a.audio else src
    clean = "highpass=f=70,afftdn=nr=12:nf=-30:tn=1,loudnorm=I=-18:TP=-2"
    if a.denoise:   # DeepFilterNet on the whole sound first (48 kHz), at most 38 dB of reduction so the voice stays natural
        w48 = out / f"{key}-48k.wav"
        run(["ffmpeg", "-v", "error", "-y", "-i", str(vsrc), "-vn", "-ac", "1", "-ar", "48000", str(w48)])
        run(["deepFilter", "-m", a.denoise, "--atten-lim", "38", str(w48), "-o", str(out)])
        vsrc = out / f"{key}-48k_DeepFilterNet3.wav"; clean = "highpass=f=70,loudnorm=I=-18:TP=-2"
    v0, v1 = map(float, a.voice.split("-")) if a.voice else (None, None)
    if v0 is None: v0 = clearest(vsrc); v1 = v0 + 15
    ref = out / f"{key}-ref.wav"
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{v0}", "-t", f"{v1 - v0}", "-i", str(vsrc), "-vn", "-af", clean,
         "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(ref)])
    print(f"voice sample: {v0:.1f}-{v1:.1f} s of {vsrc.name} -> {ref} ({ref.stat().st_size // 1024} KB). Listen to it before uploading.")
    if a.upload:
        tok = os.environ.get("RW_PUBLISH_TOKEN"); site = os.environ.get("RW_SITE", "https://raisinawire.calibrex.org").rstrip("/")
        if not tok: raise SystemExit("Set RW_PUBLISH_TOKEN to upload the voice sample.")
        req = urllib.request.Request(f"{site}/api/admin/tv/anchor-ref/{key}", data=ref.read_bytes(), method="PUT",
                                     headers={"authorization": f"Bearer {tok}", "content-type": "audio/wav", "user-agent": "raisina-onboard"})
        with urllib.request.urlopen(req, timeout=60) as r: print("uploaded to the site's private store:", r.read().decode()[:200])

    # The face box for video/lips/faces.json (top bottom left right on the loop): the face across
    # the whole loop, for the SyncNet check's crop.
    r, _, _ = faces(pub / f"{key}-idle.mp4", 0, duration(pub / f"{key}-idle.mp4") - 0.1, n=20)
    x1, y1 = int(r[:, 0].min()), int(r[:, 1].min()); x2, y2 = int((r[:, 0] + r[:, 2]).max()), int((r[:, 1] + r[:, 3]).max())
    pad = (y2 - y1) // 10
    print("video/lips/faces.json entry:", json.dumps({key: {"box": [max(0, y1 - pad), y2 + pad, max(0, x1 - pad), x2 + pad], "engine": "musetalk"}}))


if __name__ == "__main__":
    main()
