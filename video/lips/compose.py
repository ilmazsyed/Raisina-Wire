"""Puts only the anchor's speaking mouth from a Wav2Lip clip onto her untouched resting loop.

    python video/lips/compose.py <lip.mp4> <idle.mp4> <out.mp4> top bottom left right [hold]

Wav2Lip redraws the whole face box (from the eyebrows to the chin) at low resolution and through a
lossy encode, so a clip's eyes and brows came out softer and darker than the resting loop's: when
the anchor began to speak, her eyes and eyebrows seemed to jump, and they jumped back when she
stopped. Here every frame of the clip is the resting loop's own frame, pixel for pixel, except a
feathered patch over the mouth and jaw, which takes Wav2Lip's mouth, colour-matched to the loop's
skin around it. Above the mouth nothing changes, so nothing can jump.

Wav2Lip walks the face video frame by frame (frame k of its output is frame k of the loop, wrapping
round), and `hold` is how many frames the picture starts later (video/lips/action.py may hold the
first frame to line the mouth up with the voice): output frame k is Wav2Lip's frame max(0, k - hold)
on loop frame max(0, k - hold). The resting loop plays forward and then backward
(public/anchors/<key>-idle.mp4), so it has no seam for the eyes to jump at.
"""
import subprocess, sys
import cv2, numpy as np


def read(path):
    cap, out = cv2.VideoCapture(path), []
    while True:
        ok, f = cap.read()
        if not ok: return out
        out.append(f)


def mask(shape, box):
    """The mouth and jaw: an ellipse over the lower part of the face box, feathered."""
    top, bottom, left, right = box
    h, w = bottom - top, right - left
    m = np.zeros(shape[:2], np.float32)
    cv2.ellipse(m, (int((left + right) / 2), int(top + 0.73 * h)), (int(0.36 * w), int(0.29 * h)), 0, 0, 360, 1, -1)
    m = cv2.erode(m, np.ones((9, 9), np.uint8))
    return cv2.GaussianBlur(m, (0, 0), 7)[..., None]


def match(src, ref, region):
    """Matches src's colour to ref's (mean and spread per channel, in Lab) over region."""
    a, b = cv2.cvtColor(src, cv2.COLOR_BGR2LAB).astype(np.float32), cv2.cvtColor(ref, cv2.COLOR_BGR2LAB).astype(np.float32)
    sel = region > 0.5
    for c in range(3):
        sa, sb = a[..., c][sel], b[..., c][sel]
        a[..., c] = (a[..., c] - sa.mean()) * (sb.std() / max(sa.std(), 1e-3)) + sb.mean()
    return cv2.cvtColor(a.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)


def compose(lip_path, idle_path, out_path, box, hold=0, fps=25):
    lip, idle = read(lip_path), read(idle_path)
    if not lip or not idle: raise RuntimeError("couldn't read the clip or the resting loop")
    H, W = idle[0].shape[:2]
    m = mask(idle[0].shape, box)
    # The skin ring just outside the mouth patch's core, where the colour is matched.
    ring = ((m[..., 0] > 0.05) & (m[..., 0] < 0.6)).astype(np.float32)
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-",
                          "-c:v", "libx264", "-crf", "14", "-preset", "medium", "-pix_fmt", "yuv420p", out_path], stdin=subprocess.PIPE)
    for k in range(len(lip) + hold):
        i = max(0, k - hold)
        f, base = lip[i], idle[i % len(idle)]
        if f.shape != base.shape: f = cv2.resize(f, (W, H))
        f = match(f, base, ring)
        p.stdin.write((base * (1 - m) + f * m).clip(0, 255).astype(np.uint8).tobytes())
    p.stdin.close()
    if p.wait(): raise RuntimeError("ffmpeg failed composing the clip")
    return out_path


if __name__ == "__main__":
    a = sys.argv
    compose(a[1], a[2], a[3], list(map(int, a[4:8])), int(a[8]) if len(a) > 8 else 0)
