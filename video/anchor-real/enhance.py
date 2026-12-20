"""Cleans up a real anchor's resting loop made from a soft, heavily compressed recording (a phone
teleprompter app): the face is restored with GFPGAN (Apache-2.0) on the full-resolution frames, at
half strength and blended softly so it stays the person's own face, then the picture is scaled to
720 px, lightly denoised and sharpened, and played forwards then backwards.

    GFPGAN_HOME=<folder holding gfpgan/weights/> python video/anchor-real/enhance.py <recording> <start-end> <x,y,w,h> <out.mp4> [strength]

<start-end> is the resting part in seconds; <x,y,w,h> the chest-up crop in the recording (onboard.py
prints both). The face is found on every frame (the head moves), and its alignment is smoothed over
time so the restored face doesn't shimmer.
"""
import os, subprocess, sys, time
import cv2, numpy as np, torch

FPS, H = 25, 720


def main():
    src, span, box, out = sys.argv[1:5]; strength = float(sys.argv[5]) if len(sys.argv) > 5 else 0.5
    t0, t1 = map(float, span.split("-")); x, y, w, h = map(int, box.split(","))
    os.chdir(os.environ.get("GFPGAN_HOME", "."))
    from gfpgan import GFPGANer
    from basicsr.utils import img2tensor, tensor2img
    from torchvision.transforms.functional import normalize
    torch.set_num_threads(os.cpu_count() or 4)
    r = GFPGANer(model_path="gfpgan/weights/GFPGANv1.4.pth", upscale=1, arch="clean", channel_multiplier=2, bg_upsampler=None)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t0}", "-t", f"{t1 - t0}", "-i", src, "-an", "-vf", f"fps={FPS},crop={w}:{h}:{x}:{y}",
                          "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)
    # Face alignment on every frame, smoothed over +-3 frames.
    mats, last = [], None
    for f in frames:
        r.face_helper.clean_all(); r.face_helper.read_image(np.ascontiguousarray(f))
        r.face_helper.get_face_landmarks_5(only_center_face=True, eye_dist_threshold=5)
        r.face_helper.align_warp_face()
        last = r.face_helper.affine_matrices[0] if r.face_helper.affine_matrices else last
        mats.append(last)
    if mats[0] is None: raise SystemExit("no face found")
    mats = [m if m is not None else next(z for z in mats if z is not None) for m in mats]
    A = np.stack(mats); A = np.stack([A[max(0, i - 3):i + 4].mean(0) for i in range(len(A))])
    # Whole face, feathered well inside the 512 crop so no edge shows.
    pm = np.zeros((512, 512), np.float32); cv2.ellipse(pm, (256, 290), (190, 215), 0, 0, 360, 1, -1); pm = cv2.GaussianBlur(pm, (0, 0), 24)
    pm *= 0.85   # keep some of the real texture everywhere
    scale = f"scale=-2:{H}:flags=lanczos,hqdn3d=1.5:1.5:4:4,unsharp=5:5:0.6:5:5:0.0"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
                            "-filter_complex", f"[0:v]{scale},split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0",
                            "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    t = time.time()
    with torch.no_grad():
        for f, M in zip(frames, A):
            IM = cv2.invertAffineTransform(M)
            crop = cv2.warpAffine(f, M, (512, 512), borderMode=cv2.BORDER_REFLECT)
            x_ = img2tensor(crop / 255., bgr2rgb=True, float32=True); normalize(x_, (0.5,) * 3, (0.5,) * 3, inplace=True)
            y_ = tensor2img(r.gfpgan(x_.unsqueeze(0), return_rgb=False, weight=strength)[0].squeeze(0), rgb2bgr=True, min_max=(-1, 1)).astype(np.float32)
            back = cv2.warpAffine(y_, IM, (w, h)); mk = cv2.warpAffine(pm, IM, (w, h))[..., None]
            enc.stdin.write((f * (1 - mk) + back * mk).clip(0, 255).astype(np.uint8).tobytes())
    enc.stdin.close(); enc.wait()
    print(f"{len(frames)} frames, {(time.time() - t) / len(frames):.2f} s/frame -> {out}")


if __name__ == "__main__":
    main()
