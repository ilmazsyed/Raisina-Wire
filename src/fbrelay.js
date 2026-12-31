// A Facebook live played in our own video element, from the stream the Worker relays
// (src/fbstream.js), so the broadcast output airs it with its sound: Facebook's own player keeps
// it muted until someone taps inside it, and no one taps the output.
//
// fbRelayVideo(host, link, { muted, onFail }) draws it into `host` and returns
// { setMuted, play, destroy }. `onFail()` is called once if the stream cannot be had or keeps
// failing (or the live ends), so the screen can go back to Facebook's player.

// (Shaka Player's DASH build, fetched only when a Facebook live goes on the output; it reads the
//  live's manifest afresh as the live goes on, which the live needs)
let shakaLib = null;
const loadShaka = () => shakaLib ||= import("shaka-player/dist/shaka-player.dash.js").then(m => { const s = m.default?.Player ? m.default : m.Player ? m : window.shaka; s.polyfill?.installAll(); return s; }).catch(e => { shakaLib = null; throw e; });

export function fbRelayVideo(host, link, { muted = false, onFail } = {}) {
  let alive = true, wantMuted = muted, player = null, failed = false, tries = 0, last = -1, lastMoved = Date.now(), wd = 0;
  const box = document.createElement("div"); box.className = "fbv";
  box.innerHTML = `<video playsinline autoplay ${muted ? "muted" : ""}></video>`;
  host.prepend(box);
  const v = box.querySelector("video");
  v.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000";
  const play = () => {
    v.muted = wantMuted;
    const p = v.play();
    // (sound refused by the browser: on muted, so the picture still goes; OBS and vMix allow it)
    p?.catch?.(() => { if (!alive) return; v.muted = true; v.play().catch(() => {}); });
  };
  const fail = () => { if (failed || !alive) return; failed = true; stop(); onFail?.(); };
  const stop = () => { clearInterval(wd); try { player?.destroy(); } catch { /* none */ } player = null; v.removeAttribute("src"); try { v.load(); } catch { /* none */ } };
  const start = async () => {
    if (!alive) return;
    if (++tries > 4) return fail();
    let s;
    try { const r = await fetch(`/api/tv/fb/stream?u=${encodeURIComponent(link)}`, { cache: tries > 1 ? "reload" : "default" }); s = r.ok ? await r.json() : null; } catch { s = null; }
    if (!alive) return;
    if (!s?.url) return fail();
    const old = player; player = null; try { await old?.destroy(); } catch { /* none */ }
    if (s.kind === "dash") {
      let shaka; try { shaka = await loadShaka(); } catch { return fail(); }
      if (!alive) return;
      const pl = player = new shaka.Player();
      // (the manifest read every four seconds, not every second as Facebook asks: one segment each
      //  time, a quarter of the requests through the relay)
      pl.configure({ manifest: { updatePeriod: 4 }, streaming: { bufferingGoal: 12, rebufferingGoal: 2, retryParameters: { maxAttempts: 4 } } });
      // (a stream error: the stream again, with a fresh address; four in a row and Facebook's player takes over)
      pl.addEventListener("error", e => { if (alive && !failed && player === pl && e.detail?.severity === 2) setTimeout(start, 1500); });
      try { await pl.attach(v); await pl.load(s.url); } catch { if (alive && !failed && player === pl) setTimeout(start, 1500); return; }
    } else { v.src = s.url; v.loop = false; }
    play();
  };
  // (stalled: no movement for twelve seconds; the live has ended: the video ends)
  wd = setInterval(() => {
    if (!alive) return;
    if (v.currentTime !== last) { last = v.currentTime; lastMoved = Date.now(); if (v.currentTime > 0) tries = Math.min(tries, 1); }
    else if (Date.now() - lastMoved > 12000) { lastMoved = Date.now(); start(); }
  }, 1000);
  v.addEventListener("ended", fail);
  start();
  return {
    setMuted(m) { wantMuted = !!m; v.muted = wantMuted; if (!wantMuted && v.paused) play(); },
    play,
    destroy() { alive = false; stop(); box.remove(); },
  };
}
