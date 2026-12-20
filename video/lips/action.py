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
3. Only the mouth is taken from Wav2Lip (video/lips/compose.py): it redraws the whole face softer
   and darker, which made the eyes and eyebrows jump when the anchor began and stopped speaking.
   Every pixel above the mouth is the resting loop's own.
4. The line's own recording goes into the clip as its sound, so the browser plays voice and mouth
   from one file on one clock. The clip ends 0.2 s after the last word.
5. SyncNet (video/lips/synccheck.py) measures how far the mouth is from the voice. If it is off by
   whole frames, the sound is moved by that much (delayed, or the first frame held) and the clip is
   measured again; then the sound is tried 20 and 10 ms either side and the closest match kept,
   so voice and mouth agree to within 10 ms. A clip is uploaded only when SyncNet finds it at 0
   frames with a confidence of at least RW_LIPS_MIN_CONF (default 4; the anchors' clips score 9 to
   11, as real footage of a person speaking does) and with a picture as long as its sound. A line that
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
import compose, synccheck  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SITE = os.environ.get("RW_SITE", "https://raisinawire.calibrex.org").rstrip("/")
TOKEN = os.environ.get("RW_PUBLISH_TOKEN", "")
FACES = json.loads((ROOT / "video/lips/faces.json").read_text())
ENGINE = os.environ.get("RW_LIPS_ENGINE", "wav2lip")     # this run's engine: anchors whose faces.json says otherwise are left to the other run
LEAD = int(os.environ.get("RW_LIPS_LEAD", "2" if ENGINE == "wav2lip" else "0"))   # frames of silence before the voice, for Wav2Lip
MIN_CONF = float(os.environ.get("RW_LIPS_MIN_CONF", "4"))
FPS, TAIL, END_PAD, MAX_BYTES = 25, 0.2, 0.6, 1_850_000
FINE = 20   # ms: how far either side of the best whole frame the sound is tried


def engine_of(anchor):
    """wav2lip (the fictional anchors, faces made from a portrait) or musetalk (a real person's own
    footage, video/anchor-real/: their mouth is redrawn on their real frames)."""
    f = FACES.get(anchor)
    return f.get("engine", "wav2lip") if isinstance(f, dict) else "wav2lip"


_avatars = {}
def avatar(anchor):
    """A MuseTalk anchor's prepared resting loop (video/anchor-real/musetalk_anchor.py), made once per
    loop and kept in RW_MT_AVATARS (the Action caches it)."""
    if anchor not in _avatars:
        sys.path.insert(0, str(ROOT / "video/anchor-real"))
        import hashlib, musetalk_anchor as mt
        idle = ROOT / f"public/anchors/{anchor}-idle.mp4"
        d = Path(os.environ.get("RW_MT_AVATARS", Path.home() / "rw-avatars")) / f"{anchor}-{hashlib.sha256(idle.read_bytes()).hexdigest()[:12]}"
        if not (d / "avatar.json").exists(): print(f"preparing {anchor}'s resting loop (once)", flush=True); mt.prepare(idle, d)
        _avatars[anchor] = mt.Avatar(d)
    return _avatars[anchor]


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
    if engine_of(job["anchor"]) == "musetalk":
        # Their own footage with only the mouth and jaw redrawn: nothing to sharpen or compose.
        sys.path.insert(0, str(ROOT / "video/anchor-real"))
        import musetalk_anchor as mt
        if lead > 0: run(["ffmpeg", "-v", "error", "-y", "-i", str(voice), "-af", f"adelay={lead * 1000 // FPS}:all=1", str(tmp / "lead.wav")]); voice = tmp / "lead.wav"
        r = mt.render(avatar(job["anchor"]), voice, raw, silent=True, tail=END_PAD)
        print(f"  musetalk: {r['seconds_of_video']} s of video in {r['took']} s on {r['device']}", flush=True)
        return raw
    pad = f"adelay={lead * 1000 // FPS}:all=1," if lead > 0 else ""
    run(["ffmpeg", "-v", "error", "-y", "-i", str(voice), "-af", f"{pad}apad=pad_dur={END_PAD}", "-ar", "16000", "-ac", "1", str(wav)])
    run([sys.executable, "inference.py", "--checkpoint_path", "checkpoints/wav2lip.pth", "--face", str(ROOT / f"public/anchors/{job['anchor']}-idle.mp4"),
         "--audio", str(wav), "--outfile", str(raw), "--box", *map(str, face["box"]), "--nosmooth", "--wav2lip_batch_size", "32"], cwd=os.environ["WAV2LIP"])
    if job.get("pip"): return raw   # the small window: no sharpening needed
    run([sys.executable, str(ROOT / "video/lips/sharpen.py"), str(raw), str(lip)], cwd=os.environ["GFPGAN_HOME"])
    return lip


def hold_for(ms):
    """Frames the picture is held at the start for a sound shift of ms (negative: sound earlier)."""
    return max(0, -(ms // (1000 // FPS)))


def face_video(job, lip, tmp, hold, made={}):
    """Wav2Lip's mouth on the anchor's untouched resting loop (video/lips/compose.py), the picture
    starting `hold` frames late. Above the mouth every pixel is the resting loop's own."""
    key = (str(lip), hold)
    if key not in made and engine_of(job["anchor"]) == "musetalk":   # already their whole frame: only the hold to add
        out = tmp / f"face{hold}.mp4"
        run(["ffmpeg", "-v", "error", "-y", "-i", str(lip), "-vf", f"tpad=start={hold}:start_mode=clone", "-c:v", "libx264", "-preset", "fast", "-crf", "16", str(out)])
        made[key] = str(out)
    if key not in made:
        made[key] = compose.compose(str(lip), str(ROOT / f"public/anchors/{job['anchor']}-idle.mp4"), str(tmp / f"face{hold}.mp4"), FACES[job["anchor"]]["box"], hold)
    return made[key]


def mux(job, lip, voice, out, ms, tmp, crf=22):
    """The clip: the face with the line's recording as its sound. ms > 0 delays the sound by that
    much; ms < 0 holds the first frames (mouth closed) so the sound comes that much earlier."""
    hold = hold_for(ms)
    delay = ms + hold * (1000 // FPS)
    length = seconds(voice) + delay / 1000 + TAIL
    a = ["-af", f"adelay={delay}:all=1"] if delay > 0 else []
    run(["ffmpeg", "-v", "error", "-y", "-i", face_video(job, lip, tmp, hold), "-i", str(voice), "-map", "0:v:0", "-map", "1:a:0", *a, "-t", f"{length:.3f}",
         "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p", "-r", str(FPS),
         "-c:a", "aac", "-b:a", "96k", "-ac", "1", "-ar", "44100", "-movflags", "+faststart", str(out)])
    return out


def render(job, tmp):
    """Renders a line's clip and checks it. Returns (mp4 bytes, check result) or raises Rejected."""
    voice = voice_of(job, tmp)
    lip = lips(job, voice, tmp)
    box = FACES[job["anchor"]]["box"]
    ms, tried = 0, []

    def measure(ms, name):
        out = mux(job, lip, voice, tmp / name, ms, tmp)
        r = synccheck.check(str(out), box)
        r["ms"], r["shift"], r["hold"] = ms, round(ms / (1000 / FPS)), hold_for(ms); tried.append(r)
        return out, r

    # Whole frames first: SyncNet's offset says how many frames the mouth is from the voice.
    for _ in range(3):
        out, r = measure(ms, "out.mp4")
        if r["conf"] < MIN_CONF: raise Rejected(tried)              # the mouth isn't following the words
        if r["offset"] == 0: break
        ms += r["offset"] * (1000 // FPS)                             # offset > 0: the mouth comes after the sound
    else: raise Rejected(tried)
    if r["offset"] != 0: raise Rejected(tried)
    # Then within the frame: the sound is tried 20 ms either side, then 10 ms towards the better
    # side, and the closest match (SyncNet's distance at offset 0) is kept.
    best = (r["dist"], ms, out, r)
    tries = [ms - FINE, ms + FINE]
    for n, m in enumerate(tries):
        o, x = measure(m, f"fine{n}.mp4")
        if x["offset"] == 0 and x["conf"] >= MIN_CONF and x["dist"] < best[0]: best = (x["dist"], m, o, x)
    if best[1] != ms:
        m = (best[1] + ms) // 2                                       # halfway back towards the frame: 10 ms
        o, x = measure(m, "fine2.mp4")
        if x["offset"] == 0 and x["conf"] >= MIN_CONF and x["dist"] < best[0]: best = (x["dist"], m, o, x)
    _, ms, out, r = best
    if r["video"] + 0.02 < r["audio"]: raise Rejected(tried + [{"error": "picture shorter than its sound"}])
    data = out.read_bytes()
    if len(data) > MAX_BYTES: data = mux(job, lip, voice, tmp / "small.mp4", ms, tmp, crf=27).read_bytes()
    if len(data) > MAX_BYTES: raise RuntimeError(f"clip too big ({len(data) // 1024} KB)")
    return data, r


def main():
    if not TOKEN: print("::warning::Add the repository secret RW_PUBLISH_TOKEN to render lip sync."); return
    budget = float(sys.argv[1] if len(sys.argv) > 1 else 45) * 60
    todo = [j for j in api("GET", "/api/admin/tv/lips-todo")["todo"] if engine_of(j["anchor"]) == ENGINE]
    print(f"{len(todo)} clips to render with {ENGINE}", flush=True)
    start, done = time.time(), 0
    for job in todo:
        if time.time() - start > budget: print("Time's up for this run; the next one carries on."); break
        t = time.time()
        try:
            with tempfile.TemporaryDirectory() as d: clip, r = render(job, Path(d))
            q = urllib.parse.urlencode({k: r[k] for k in ("offset", "conf", "dist", "shift", "ms", "hold", "video", "audio")})
            api("PUT", f"/api/admin/tv/lip/{job['id']}?{q}", clip, "video/mp4"); done += 1
            print(f"done {job['id']} ({job['anchor']}, {len(clip) // 1024} KB, {time.time() - t:.0f} s, sync {r['offset']:+d} frames, conf {r['conf']:.1f}, sound moved {r['ms']:+d} ms): {job['text'][:60]}", flush=True)
        except Rejected as e:
            print(f"::warning::{job['id']} ({job['anchor']}) not uploaded, {e}", flush=True)
            try: api("POST", f"/api/admin/tv/lip/{job['id']}/fail", json.dumps({"tries": e.result}).encode(), "application/json")
            except Exception as x: print(f"::warning::couldn't report it: {x}")
        except Exception as e:  # one bad line shouldn't stop the rest
            print(f"::warning::{job['id']}: {e}", flush=True)
    print(f"{done} clips uploaded")


if __name__ == "__main__":
    main()
