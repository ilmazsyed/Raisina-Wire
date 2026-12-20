"""A real person as a Raisina TV anchor: lip sync with MuseTalk 1.5 on their own recorded footage.

The person records their face once (anchors/REAL-ANCHOR.md says how). `prepare` turns the resting
loop made from that footage (public/anchors/<key>-idle.mp4: mouth closed, natural blinks and small
head movements, played forwards then backwards) into an "avatar": every frame's face box, the
face's VAE latents and the blending mask. That is the slow part and is done once per loop; the
GitHub Action keeps the avatar in its cache. `render` then makes any recording into a clip of the
person saying it: only the mouth and jaw are redrawn, on their real frames, so the eyes, head,
shoulders and light are their own footage.

    MUSETALK=<MuseTalk checkout with models/> python video/anchor-real/musetalk_anchor.py prepare <idle.mp4> <avatar-dir>
    MUSETALK=... python video/anchor-real/musetalk_anchor.py render <avatar-dir> <voice.mp3|wav> <out.mp4> [--hold N] [--silent]
    MUSETALK=... python video/anchor-real/musetalk_anchor.py bench <idle.mp4> <voice.mp3> <out-dir> [seconds]

MuseTalk (Tencent Music, MIT code; its README says the weights may be used for any purpose,
commercial included, and its NOTICE asks commercial users to check with the owner of the HDTF
dataset it was trained on). Face landmarks come from face-alignment (BSD-3) instead of MuseTalk's
DWPose, so no mmcv/mmpose build is needed; the 68 points are the same ones MuseTalk reads.
Runs on a GPU when there is one (Kaggle, Colab) and on CPU otherwise (GitHub's runners).
"""
import json, os, subprocess, sys, time
from pathlib import Path

import cv2
import numpy as np
import torch

MT = Path(os.environ.get("MUSETALK", "MuseTalk")).resolve()
sys.path.insert(0, str(MT))
FPS = 25
EXTRA_MARGIN = 10        # MuseTalk 1.5: the crop runs this many pixels below the chin
BATCH = int(os.environ.get("RW_MT_BATCH", "8"))
DEV = torch.device("cuda" if torch.cuda.is_available() else "cpu")
HALF = DEV.type == "cuda"
# On CPU, RW_MT_BF16=1 runs the networks in bfloat16 (faster on CPUs with AVX-512 BF16, such as
# GitHub's AMD EPYC runners; the face may come out very slightly softer).
BF16 = DEV.type == "cpu" and os.environ.get("RW_MT_BF16") == "1"
if DEV.type == "cpu": torch.set_num_threads(os.cpu_count() or 4)


def run(cmd):
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if r.returncode: raise RuntimeError(f"{cmd[0]} failed:\n{r.stdout[-2000:]}")
    return r.stdout


def read_frames(path, limit=None):
    cap, out = cv2.VideoCapture(str(path)), []
    while limit is None or len(out) < limit:
        ok, f = cap.read()
        if not ok: break
        out.append(f)
    return out


def vae_model():
    from musetalk.models.vae import VAE
    return VAE(model_path=str(MT / "models/sd-vae"), use_float16=HALF)


def models():
    from musetalk.models.unet import UNet, PositionalEncoding
    vae = vae_model()
    unet = UNet(unet_config=str(MT / "models/musetalkV15/musetalk.json"), model_path=str(MT / "models/musetalkV15/unet.pth"), use_float16=HALF, device=DEV)
    pe = PositionalEncoding(d_model=384).to(DEV)
    if HALF: pe = pe.half()
    if BF16: unet.model.to(torch.bfloat16); vae.vae.to(torch.bfloat16); pe = pe.to(torch.bfloat16)
    return vae, unet, pe


def face_parser():
    from musetalk.utils.face_parsing import FaceParsing
    cwd = os.getcwd(); os.chdir(MT)          # it loads its weights from ./models/face-parse-bisent
    try: return FaceParsing(left_cheek_width=90, right_cheek_width=90)
    finally: os.chdir(cwd)


def boxes(frames):
    """MuseTalk's face box for every frame, from the 68 face landmarks: from the nose bridge (point
    29) as far up as the chin is below it, across the jaw, down to the chin. Smoothed over 5 frames
    so a real head's small movements don't make the crop shake."""
    import face_alignment
    fa = face_alignment.FaceAlignment(face_alignment.LandmarksType.TWO_D, flip_input=False, device=DEV.type)
    raw = []
    for f in frames:
        lms = fa.get_landmarks_from_image(f[:, :, ::-1])
        if not lms: raw.append(None); continue
        lm = max(lms, key=lambda p: np.ptp(p[:, 0]) * np.ptp(p[:, 1])).astype(np.float32)   # the largest face
        half = lm[29, 1]; dist = lm[:, 1].max() - half
        raw.append([lm[:, 0].min(), max(0.0, half - dist), lm[:, 0].max(), lm[:, 1].max()])
    good = [b for b in raw if b is not None]
    if len(good) < len(raw) * 0.9: raise RuntimeError(f"a face was found in only {len(good)} of {len(raw)} frames: the person must face the camera in every frame")
    filled, last = [], good[0]
    for b in raw: last = b if b is not None else last; filled.append(last)
    a = np.array(filled, np.float32)
    k = 2
    sm = np.stack([a[max(0, i - k):i + k + 1].mean(0) for i in range(len(a))])
    h, w = frames[0].shape[:2]
    out = []
    for x1, y1, x2, y2 in sm.round().astype(int):
        out.append([int(max(0, x1)), int(max(0, y1)), int(min(w, x2)), int(min(h, y2 + EXTRA_MARGIN))])
    return out


def prepare(idle, avatar, limit=None):
    """The avatar for a resting loop: frames, face boxes, latents, blending masks (done once)."""
    from musetalk.utils.blending import get_image_prepare_material
    avatar = Path(avatar); (avatar / "frames").mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    frames = read_frames(idle, limit)
    if not frames: raise RuntimeError(f"no frames in {idle}")
    # A loop made forwards-then-backwards (onboard.py, enhance.py) is prepared for its first half
    # only: the second half is the same frames in reverse, which halves the slow part.
    n = len(frames); mirror = False
    if limit is None and n % 2 == 0 and n >= 20:
        h = n // 2
        if all(np.abs(frames[i].astype(np.int16) - frames[n - 1 - i]).mean() < 3 for i in (0, h // 3, h // 2, h - 1)):
            frames, mirror = frames[:h], True
    bx = boxes(frames); t1 = time.time()
    vae = vae_model(); fp = face_parser()
    lat, masks, crops = [], [], []
    with torch.no_grad():
        for f, (x1, y1, x2, y2) in zip(frames, bx):
            crop = cv2.resize(f[y1:y2, x1:x2], (256, 256), interpolation=cv2.INTER_LANCZOS4)
            lat.append(vae.get_latents_for_unet(crop).float().cpu().numpy()[0])
            mask, crop_box = get_image_prepare_material(f, [x1, y1, x2, y2], fp=fp, mode="jaw")
            masks.append(mask); crops.append([int(c) for c in crop_box])
    t2 = time.time()
    for i, f in enumerate(frames): cv2.imwrite(str(avatar / "frames" / f"{i:05d}.jpg"), f, [cv2.IMWRITE_JPEG_QUALITY, 96])
    np.save(avatar / "latents.npy", np.stack(lat).astype(np.float16))
    np.savez_compressed(avatar / "masks.npz", *masks)
    meta = {"frames": len(frames), "mirror": mirror, "boxes": bx, "crops": crops, "size": list(frames[0].shape[:2]), "source": str(idle),
            "union": [min(b[0] for b in bx), min(b[1] for b in bx), max(b[2] for b in bx), max(b[3] for b in bx)],
            "seconds": {"landmarks": round(t1 - t0, 1), "latents_masks": round(t2 - t1, 1)}, "device": DEV.type}
    (avatar / "avatar.json").write_text(json.dumps(meta))
    return meta


class Avatar:
    def __init__(self, d):
        d = Path(d); self.meta = json.loads((d / "avatar.json").read_text()); n = self.meta["frames"]
        self.frames = [cv2.imread(str(d / "frames" / f"{i:05d}.jpg")) for i in range(n)]
        self.latents = torch.from_numpy(np.load(d / "latents.npy").astype(np.float32))
        m = np.load(d / "masks.npz"); self.masks = [m[f"arr_{i}"] for i in range(n)]
        self.boxes, self.crops = self.meta["boxes"], self.meta["crops"]
        # Frame k of a clip is frame k of the loop, wrapping round (the loop already plays forwards
        # then backwards, so it has no seam), exactly as video/lips/compose.py walks it. A mirrored
        # avatar holds the first half: frame j of the second half is frame 2n-1-j.
        if self.meta.get("mirror"): self.idx = lambda k: (lambda j: j if j < n else 2 * n - 1 - j)(k % (2 * n))
        else: self.idx = lambda k: k % n


_m = {}
def _load():
    if not _m:
        from transformers import WhisperModel
        from musetalk.utils.audio_processor import AudioProcessor
        vae, unet, pe = models()
        whisper = WhisperModel.from_pretrained(str(MT / "models/whisper")).to(DEV, dtype=unet.model.dtype).eval()
        _m.update(vae=vae, unet=unet, pe=pe, whisper=whisper, ap=AudioProcessor(feature_extractor_path=str(MT / "models/whisper")))
    return _m


def render(avatar, voice, out, hold=0, silent=False, tail=0.0):
    """The person saying `voice` on their resting loop. `hold`: frames the picture starts late
    (the first frame held, mouth closed). `tail`: seconds of closed mouth after the last word.
    Writes an MP4 (with the voice as its sound unless `silent`); returns timings."""
    from musetalk.utils.blending import get_image_blending
    m = _load(); av = avatar if isinstance(avatar, Avatar) else Avatar(avatar)
    out = Path(out); wav = out.with_suffix(".16k.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", str(voice), "-af", f"apad=pad_dur={tail}", "-ar", "16000", "-ac", "1", str(wav)])
    t0 = time.time()
    dtype = m["unet"].model.dtype
    feats, length = m["ap"].get_audio_feature(str(wav))
    chunks = m["ap"].get_whisper_chunk(feats, DEV, dtype, m["whisper"], length, fps=FPS, audio_padding_length_left=2, audio_padding_length_right=2)
    n = len(chunks); h, w = av.meta["size"]
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
                            *([] if silent else ["-i", str(voice)]), "-map", "0:v:0", *([] if silent else ["-map", "1:a:0", "-c:a", "aac", "-b:a", "96k"]),
                            "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
    for _ in range(hold): enc.stdin.write(av.frames[0].tobytes())
    t_net = t_blend = 0.0
    ts = torch.tensor([0], device=DEV)
    with torch.no_grad():
        for s in range(0, n, BATCH):
            ks = list(range(s, min(n, s + BATCH)))
            a = time.time()
            lat = torch.stack([av.latents[av.idx(k)] for k in ks]).to(DEV, dtype)
            aud = m["pe"](chunks[s:s + len(ks)].to(DEV, dtype))
            pred = m["unet"].model(lat, ts, encoder_hidden_states=aud).sample
            faces = m["vae"].decode_latents(pred)
            b = time.time(); t_net += b - a
            for k, face in zip(ks, faces):
                i = av.idx(k); x1, y1, x2, y2 = av.boxes[i]
                face = cv2.resize(face.astype(np.uint8), (x2 - x1, y2 - y1))
                enc.stdin.write(np.ascontiguousarray(get_image_blending(av.frames[i], face, [x1, y1, x2, y2], av.masks[i], av.crops[i])).tobytes())
            t_blend += time.time() - b
    enc.stdin.close(); enc.wait(); wav.unlink(missing_ok=True)
    if enc.returncode: raise RuntimeError("ffmpeg couldn't write the clip")
    took = time.time() - t0
    return {"frames": n, "seconds_of_video": round(n / FPS, 2), "took": round(took, 1), "net": round(t_net, 1), "blend": round(t_blend, 1),
            "fps": round(n / took, 2), "realtime_x": round(took / (n / FPS), 1), "device": DEV.type, "threads": torch.get_num_threads(), "dtype": str(dtype)}


def bench(idle, voice, outdir, seconds=8):
    """How fast this computer prepares an avatar and renders a clip (for choosing where to run)."""
    outdir = Path(outdir); outdir.mkdir(parents=True, exist_ok=True)
    meta = prepare(idle, outdir / "avatar", limit=int(seconds * FPS))
    r = render(outdir / "avatar", voice, outdir / "bench.mp4")
    res = {"prepare": {"frames": meta["frames"], **meta["seconds"], "per_frame": round(sum(meta["seconds"].values()) / meta["frames"], 3)}, "render": r,
           "minutes_of_video_per_hour": round(60 / r["realtime_x"], 1), "cpu": os.cpu_count(), "gpu": torch.cuda.get_device_name(0) if DEV.type == "cuda" else None}
    (outdir / "bench.json").write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))
    return res


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in ("prepare", "render", "bench"): sys.exit(__doc__)
    if a[0] == "prepare": print(json.dumps(prepare(a[1], a[2])["seconds"]))
    elif a[0] == "render":
        hold = int(a[a.index("--hold") + 1]) if "--hold" in a else 0
        print(json.dumps(render(a[1], a[2], a[3], hold=hold, silent="--silent" in a)))
    else: bench(a[1], a[2], a[3], float(a[4]) if len(a) > 4 else 8)
