"""DefNet's newsreader lines in Tara's and Kabir's own voices (Chatterbox, the same voices as on
Raisina TV: a woman's line in Tara's, a man's in Kabir's), recorded on GitHub's free runners and
sent to DefNet. DefNet is a Calibrex OnAir site with "voices recorded outside" switched on and this
repository named as its voice repository (src/outsidevoices.js in OnAir). It signs in with GitHub
Actions' own token (permissions: id-token: write), so no key is kept anywhere.

Runs for a set number of minutes: asks DefNet which lines it wants now (its bulletin, HEADLINES and
links), records them, sends them, and asks again a minute later.
  python video/voices/defnet_voices.py [minutes]   (DEFNET_URL, default https://defnet.calibrex.org)"""
import json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

BASE = os.environ.get("DEFNET_URL", "").strip().rstrip("/") or "https://defnet.calibrex.org"
HOST = urllib.parse.urlparse(BASE).hostname
SPEAKER = {"f": "Tara", "m": "Kabir"}
REF = {"f": "/anchors/tara-ref.wav", "m": "/anchors/kabir-ref.wav"}   # as src/anchors.js "cb:" voices


def token():
    """A GitHub Actions token for DefNet (its audience is DefNet's host name)."""
    u = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=" + urllib.parse.quote(HOST)
    r = urllib.request.Request(u, headers={"Authorization": "bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
    return json.load(urllib.request.urlopen(r, timeout=30))["value"]


def call(method, path, data=None, ctype=None):
    h = {"Authorization": "Bearer " + token(), "User-Agent": "defnet-voices"}
    if ctype: h["Content-Type"] = ctype
    r = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=60) as res: return res.status, json.loads(res.read() or b"{}")
    except urllib.error.HTTPError as e:
        try: body = json.loads(e.read() or b"{}")
        except ValueError: body = {}
        return e.code, body


def mp3_32k(mp3):
    """DefNet times each line from its size, at 32 kbit/s mono."""
    return subprocess.run(["ffmpeg", "-v", "error", "-i", "-", "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "32k", "-f", "mp3", "-"],
                          input=mp3, capture_output=True, check=True).stdout


def main(minutes):
    if not os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL"):
        sys.exit("Needs GitHub Actions with permissions: id-token: write.")
    end, done = time.time() + minutes * 60, 0
    while time.time() < end:
        st, todo = call("GET", "/api/tv/outside-voices/todo?n=10")
        if st in (401, 404):
            print(f"::notice::DefNet is not taking these voices yet ({st}: {todo.get('error', '')}). "
                  "In OnAir, tick \"Newsreader voices recorded by the newsroom's own GitHub Actions\" and name this repository.")
            return
        if st != 200: print(f"todo: {st} {todo}"); time.sleep(60); continue
        lines = todo.get("voices") or []
        if not lines: time.sleep(60); continue
        from chatterbox_voice import speak   # loaded once, only when there is something to read
        for x in lines:
            if time.time() > end: break
            t0 = time.time()
            audio = mp3_32k(speak(x["text"], REF.get(x["sex"], REF["f"])))
            st, r = call("PUT", f"/api/tv/outside-voices/{x['key']}.mp3", audio, "audio/mpeg")
            print(f"{SPEAKER.get(x['sex'])}: {st} {len(audio)} bytes in {time.time() - t0:.0f}s, {x['text'][:60]!r}")
            done += st == 200
    print(f"{done} lines sent to DefNet")


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 17)
