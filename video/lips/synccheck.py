"""Lip-sync check for a Raisina TV anchor clip, with SyncNet (Chung and Zisserman, "Out of time:
automated lip sync in the wild", 2016; code github.com/joonson/syncnet_python, MIT licence; weights
syncnet_v2.model from the authors).

    SYNCNET=<syncnet_python checkout> SYNCNET_WEIGHTS=<syncnet_v2.model> \\
    python video/lips/synccheck.py <clip.mp4 with its sound> top bottom left right

top bottom left right: where the face sits in the clip (video/lips/faces.json). Prints one line of
JSON: {"offset": frames, "conf": confidence, "dist": distance, "video": s, "audio": s}.

offset is SyncNet's audio-visual offset at 25 frames a second: 0 means the mouth and the voice are
together; a positive offset means the mouth comes after the sound, a negative one before it.
conf is how sure SyncNet is (the gap between the best match and the median): real footage of a
person speaking scores about 5 to 9. The anchors' Wav2Lip clips score 1.3 to 2.5 (their mouths
move less than a real speaker's), and at these levels the offset was still consistent: every clip
made the old way measured -2 frames, the same lines made the new way 0.
The face is cropped as SyncNet's own pipeline crops a detected face (a square 2.8 times half the
face box, from just above the eyes to below the chin), so its scores mean what they do there.
"""
import json, math, os, subprocess, sys
import numpy as np
import torch
import python_speech_features

sys.path.insert(0, os.environ.get("SYNCNET", "syncnet_python"))
from SyncNetModel import S  # noqa: E402

FPS, SR, VSHIFT, BATCH = 25, 16000, 15, 20
_net = None


def net():
    global _net
    if _net is None:
        _net = S(num_layers_in_fc_layers=1024)
        # weights_only: the file is read as plain tensors, never run as code, whatever its source.
        state = torch.load(os.environ.get("SYNCNET_WEIGHTS", "syncnet_v2.model"), map_location="cpu", weights_only=True)
        own = _net.state_dict()
        for k, v in state.items():
            if k in own and own[k].shape == v.shape: own[k].copy_(v)
            else: raise RuntimeError(f"syncnet_v2.model doesn't match the model at {k}")
        _net.eval()
    return _net


def crop_box(top, bottom, left, right):
    """SyncNet's crop of a face box (run_pipeline.py, crop_scale 0.4)."""
    bs = max(bottom - top, right - left) / 2
    y, x = (top + bottom) / 2, (left + right) / 2
    return int(x - bs * 1.4), int(y - bs), int(bs * 2.8)   # left, top, size


def frames(clip, box):
    x, y, s = crop_box(*box)
    vf = f"pad=iw+{2 * s}:ih+{2 * s}:{s}:{s}:color=0x6e6e6e,crop={s}:{s}:{x + s}:{y + s},scale=224:224,fps={FPS}"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", clip, "-vf", vf, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 224, 224, 3)


def sound(clip):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", clip, "-vn", "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16)


def check(clip, box):
    im, audio = frames(clip, box), sound(clip)
    if not len(audio): raise RuntimeError("the clip has no sound")
    imtv = torch.from_numpy(np.transpose(im[None].astype(np.float32), (0, 4, 1, 2, 3)))   # 1, 3, N, 224, 224
    mfcc = np.stack([np.array(c) for c in zip(*python_speech_features.mfcc(audio, SR))])
    cct = torch.from_numpy(mfcc[None, None].astype(np.float32))
    n = min(len(im), math.floor(len(audio) / 640)) - 5
    if n < 10: raise RuntimeError("the clip is too short to check")
    s, im_feat, cc_feat = net(), [], []
    with torch.no_grad():
        for i in range(0, n, BATCH):
            r = range(i, min(n, i + BATCH))
            im_feat.append(s.forward_lip(torch.cat([imtv[:, :, v:v + 5] for v in r], 0)))
            cc_feat.append(s.forward_aud(torch.cat([cct[:, :, :, v * 4:v * 4 + 20] for v in r], 0)))
    im_feat, cc_feat = torch.cat(im_feat), torch.cat(cc_feat)
    pad = torch.nn.functional.pad(cc_feat, (0, 0, VSHIFT, VSHIFT))
    win = 2 * VSHIFT + 1
    dists = torch.stack([torch.nn.functional.pairwise_distance(im_feat[[i]].repeat(win, 1), pad[i:i + win]) for i in range(len(im_feat))], 1)
    mdist = dists.mean(1)
    minval, minidx = torch.min(mdist, 0)
    return {"offset": int(VSHIFT - minidx), "conf": round(float(torch.median(mdist) - minval), 3), "dist": round(float(minval), 3),
            "video": round(len(im) / FPS, 3), "audio": round(len(audio) / SR, 3)}


if __name__ == "__main__":
    print(json.dumps(check(sys.argv[1], list(map(int, sys.argv[2:6])))))
