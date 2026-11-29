"""Raisina TV lip sync, run by the GitHub Action "Raisina TV lip sync" (or by hand).

Asks the site which anchor lines need a lip-synced clip (GET /api/admin/tv/lips-todo), renders each
one and uploads it (PUT /api/admin/tv/lip/<id>). The channel puts an anchor on camera only with a
clip that passed the check below; without one, the line is heard over a voice card, never over a
face whose mouth isn't saying it.

How a clip is made, so that the mouth and the voice can't drift apart:
1. Wav2Lip on the anchor's resting loop with the line's recording. Its audio window for a frame
   starts at that frame, two frames later than the window it was trained with, so its mouth runs
   about 80 ms ahead of the sound: the recording it hears starts with two frames (RW_LIPS_LEAD) of
   silence, which lines them up. The recording also gets 0.6 s of silence at the end, so the
   picture runs past the last word with the mouth closed (Wav2Lip's picture is otherwise 0.1-0.2 s
   shorter than the voice, and the face froze on the last word).
2. Lines shown full screen get the lower face sharpened with GFPGAN (video/lips/sharpen.py).
3. The line's own recording goes into the clip as its sound, so the browser plays voice and mouth
   from one file on one clock. The clip ends 0.2 s after the last word.
4. SyncNet (video/lips/synccheck.py) measures how far the mouth is from the voice. If it is off by
   whole frames, the sound is moved by that much (delayed, or the first frame held) and the clip is
   measured again. A clip is uploaded only when SyncNet finds it at 0 frames with a confidence of
   at least RW_LIPS_MIN_CONF (default 1: these Wav2Lip clips score 1.3-2.5, old and new alike; the
   timing is what the check holds exact), and with a picture as long as its sound. A line that
   can't pass is reported (POST /api/admin/tv/lip/<id>/fail) and not tried again until the control
   room asks for it.

  RW_PUBLISH_TOKEN=... WAV2LIP=<Wav2Lip checkout with checkpoints/wav2lip.pth> \\
  GFPGAN_HOME=<folder holding gfpgan/weights/> SYNCNET=<syncnet_python checkout> \\
  SYNCNET_WEIGHTS=<syncnet_v2.model> python video/lips/action.py [minutes]

Stops starting new clips after `minutes` (default 45), so a run stays short; the next run carries on.
"""
import json, os, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synccheck  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SITE = os.environ.get("RW_SITE", "https://raisinawire.calibrex.org").rstrip("/")
TOKEN = os.environ.get("RW_PUBLISH_TOKEN", "")
FACES = json.loads((ROOT / "video/lips/faces.json").read_text())
LEAD = int(os.environ.get("RW_LIPS_LEAD", "2"))          # frames of silence before the voice, for Wav2Lip
MIN_CONF = float(os.environ.get("RW_LIPS_MIN_CONF", "1"))
FPS, TAIL, END_PAD, MAX_BYTES = 25, 0.2, 0.6, 1_850_000


class Rejected(Exception):
    def __init__(self, result): super().__init__(f"lip sync check failed: {result}"); self.result = result


def api(method, path, body=None, ctype=None):
    req = urllib.request.Request(SITE + path, data=body, method=method, headers={"authorization": f"Bearer {TOKEN}", "user-agent": "raisina-lips", **({"content-type": ctype} if ctype else {})})
    with urllib.request.urlopen(req, timeout=60) as r: return json.loads(r.read() or b"{}")


def run(cmd, cwd=None):
    r = subprocess.run(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if r.returncode: raise RuntimeError(f"{cmd[0]} failed:\n{r.stdout[-2000:]}")
    return r.stdout


def seconds(f, stream="a:0"):
    out = run(["ffprobe", "-v", "error", "-select_streams", stream, "-show_entries", "stream=duration", "-of", "csv=p=0", str(f)]).strip()
    return float(out) if out and out != "N/A" else float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)]))


def voice_of(job, tmp):
    voice = ROOT / "public/anchors/voice" / f"{job['id']}.mp3"
    if voice.exists(): return voice
    voice = tmp / "voice.mp3"   # recorded after this checkout: take it from the site (with a user-agent: it turns away anonymous downloads)
    with urllib.request.urlopen(urllib.request.Request(SITE + job["audio"], headers={"user-agent": "raisina-lips"}), timeout=60) as r: voice.write_bytes(r.read())
    return voice


def lips(job, voice, tmp, lead=LEAD):
    """The anchor's face saying the line (no sound), starting with the voice and running past it."""
    face = FACES.get(job["anchor"])
    if not face: raise RuntimeError(f"no face settings for {job['anchor']} in video/lips/faces.json")
    wav, raw, lip = tmp / "a.wav", tmp / "raw.mp4", tmp / "lip.mp4"
    pad = f"adelay={lead * 1000 // FPS}:all=1," if lead > 0 else ""
    run(["ffmpeg", "-v", "error", "-y", "-i", str(voice), "-af", f"{pad}apad=pad_dur={END_PAD}", "-ar", "16000", "-ac", "1", str(wav)])
    run([sys.executable, "inference.py", "--checkpoint_path", "checkpoints/wav2lip.pth", "--face", str(ROOT / f"public/anchors/{job['anchor']}-idle.mp4"),
         "--audio", str(wav), "--outfile", str(raw), "--box", *map(str, face["box"]), "--nosmooth", "--wav2lip_batch_size", "32"], cwd=os.environ["WAV2LIP"])
    if job.get("pip"): return raw   # the small window: no sharpening needed
    run([sys.executable, str(ROOT / "video/lips/sharpen.py"), str(raw), str(lip)], cwd=os.environ["GFPGAN_HOME"])
    return lip


def mux(lip, voice, out, shift, crf=24):
    """The clip: the face with the line's recording as its sound. shift > 0 delays the sound by that
    many frames; shift < 0 holds the first frame that long (the mouth is closed there)."""
    length = seconds(voice) + max(shift, 0) / FPS + TAIL
    v = ["-vf", f"tpad=start={-shift}:start_mode=clone"] if shift < 0 else []
    a = ["-af", f"adelay={shift * 1000 // FPS}:all=1"] if shift > 0 else []
    run(["ffmpeg", "-v", "error", "-y", "-i", str(lip), "-i", str(voice), "-map", "0:v:0", "-map", "1:a:0", *v, *a, "-t", f"{length:.3f}",
         "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p", "-r", str(FPS),
         "-c:a", "aac", "-b:a", "96k", "-ac", "1", "-ar", "44100", "-movflags", "+faststart", str(out)])
    return out


def render(job, tmp):
    """Renders a line's clip and checks it. Returns (mp4 bytes, check result) or raises Rejected."""
    voice = voice_of(job, tmp)
    lip = lips(job, voice, tmp)
    box = FACES[job["anchor"]]["box"]
    shift, tried = 0, []
    for _ in range(3):
        out = mux(lip, voice, tmp / "out.mp4", shift)
        r = synccheck.check(str(out), box)
        r["shift"] = shift; tried.append(r)
        if r["conf"] < MIN_CONF: raise Rejected(tried)              # the mouth isn't following the words
        if r["offset"] == 0: break
        shift += r["offset"]                                          # offset > 0: the mouth comes after the sound
    else: raise Rejected(tried)
    if r["offset"] != 0: raise Rejected(tried)
    if r["video"] + 0.02 < r["audio"]: raise Rejected(tried + [{"error": "picture shorter than its sound"}])
    data = out.read_bytes()
    if len(data) > MAX_BYTES: data = mux(lip, voice, tmp / "small.mp4", shift, crf=28).read_bytes()
    if len(data) > MAX_BYTES: raise RuntimeError(f"clip too big ({len(data) // 1024} KB)")
    return data, r


def main():
    if not TOKEN: print("::warning::Add the repository secret RW_PUBLISH_TOKEN to render lip sync."); return
    budget = float(sys.argv[1] if len(sys.argv) > 1 else 45) * 60
    todo = api("GET", "/api/admin/tv/lips-todo")["todo"]
    print(f"{len(todo)} clips to render", flush=True)
    start, done = time.time(), 0
    for job in todo:
        if time.time() - start > budget: print("Time's up for this run; the next one carries on."); break
        t = time.time()
        try:
            with tempfile.TemporaryDirectory() as d: clip, r = render(job, Path(d))
            q = urllib.parse.urlencode({k: r[k] for k in ("offset", "conf", "dist", "shift", "video", "audio")})
            api("PUT", f"/api/admin/tv/lip/{job['id']}?{q}", clip, "video/mp4"); done += 1
            print(f"done {job['id']} ({job['anchor']}, {len(clip) // 1024} KB, {time.time() - t:.0f} s, sync {r['offset']:+d} frames, conf {r['conf']:.1f}, moved {r['shift']:+d}): {job['text'][:60]}", flush=True)
        except Rejected as e:
            print(f"::warning::{job['id']} ({job['anchor']}) not uploaded, {e}", flush=True)
            try: api("POST", f"/api/admin/tv/lip/{job['id']}/fail", json.dumps({"tries": e.result}).encode(), "application/json")
            except Exception as x: print(f"::warning::couldn't report it: {x}")
        except Exception as e:  # one bad line shouldn't stop the rest
            print(f"::warning::{job['id']}: {e}", flush=True)
    print(f"{done} clips uploaded")


if __name__ == "__main__":
    main()
