"""Temporary: measures today's clips and a few new renders with SyncNet (no uploads)."""
import json, sys, tempfile, time, urllib.request
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import action, synccheck
SITE = action.SITE
def get(u, f):
    with urllib.request.urlopen(urllib.request.Request(SITE + u, headers={"user-agent": "raisina-lips"}), timeout=60) as r: Path(f).write_bytes(r.read())
d = json.load(urllib.request.urlopen(urllib.request.Request(SITE + "/api/tv", headers={"user-agent": "raisina-lips"})))["anchors"]
L = [dict(v, pip=k in ("news", "headlines", "bulletin")) for k, v in d["lines"].items() if v and v.get("clip")]
intros = list(d["intros"].values())
L += [dict(i[p], pip=False) for i in intros[:3] for p in ("cam", "out")]
print("== today's clips (silent clip + its voice, as the channel plays them)", flush=True)
for l in L:
    with tempfile.TemporaryDirectory() as t:
        t = Path(t); get(l["clip"], t / "c.mp4"); get(l["audio"], t / "v.mp3")
        out = action.mux(t / "c.mp4", t / "v.mp3", t / "o.mp4", 0)
        try: r = synccheck.check(str(out), action.FACES[l["anchor"]]["box"])
        except Exception as e: r = str(e)
        print(l["anchor"], l["id"], r, l["text"][:50], flush=True)
print("== new renders", flush=True)
jobs = [l for l in L if l["anchor"] == "kabir" and l["pip"]][:1] + [l for l in L if l["anchor"] == "kabir" and not l["pip"]][:1] + [dict(intros[1]["out"], pip=False)]
for j in jobs:
    for lead in ([0, 2] if j is jobs[0] else [2]):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t); t0 = time.time()
            voice = action.voice_of(j, t); lip = action.lips(j, voice, t, lead)
            res = []
            for shift in (0,):
                o = action.mux(lip, voice, t / "o.mp4", shift); res.append(synccheck.check(str(o), action.FACES[j["anchor"]]["box"]))
            print(f"lead {lead}: {j['anchor']} {j['id']} {res} {time.time()-t0:.0f}s {j['text'][:50]}", flush=True)
            if lead == 2:
                try:
                    data, r = action.render(j, t / "r") if (t / "r").mkdir() is None else None
                    print("  render():", r, len(data) // 1024, "KB", flush=True)
                except action.Rejected as e: print("  render() rejected:", e.result, flush=True)
