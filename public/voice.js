// One sound engine for the whole site. Every line is decoded in full before it is heard and played at one
// steady level, so the volume can't dip, cut out or lose a first syllable.
let ctx = null, inlet = null, chimes = null, meter = null, keep = null, now = null, run = 0;
const bufs = new Map(), bytes = new Uint8Array(1024);
const session = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* older phones */ } };
let tied = false;
/* An iPhone can freeze a sound engine for good once the microphone has closed. A new conversation, or a freeze in
   the middle of one, gets a fresh engine; the lines already unpacked carry over to it. */
export const hooks = { closing: null, renewed: null };
export function renew() { hooks.closing?.(); const old = ctx;   // the microphone goes first: closing it is what freezes an engine
  ctx = null; now = null; if (old) { old.onstatechange = null; try { old.close().catch(() => {}); } catch { /* already closed */ } } return wake(session.mic); }
export function wake(mic = false) {
  session(mic ? "play-and-record" : "playback");        // keeps an iPhone's silent switch from muting the voice
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
    inlet = ctx.createGain(); inlet.gain.value = 1.9;
    const even = ctx.createDynamicsCompressor(); even.threshold.value = -22; even.knee.value = 14; even.ratio.value = 3.2; even.attack.value = .006; even.release.value = .22;
    const roof = ctx.createDynamicsCompressor(); roof.threshold.value = -2; roof.knee.value = 0; roof.ratio.value = 20; roof.attack.value = .001; roof.release.value = .08;
    meter = ctx.createAnalyser(); meter.fftSize = 1024; meter.smoothingTimeConstant = 0; chimes = ctx.createGain();
    inlet.connect(even); even.connect(roof); roof.connect(ctx.destination); even.connect(meter); chimes.connect(ctx.destination);
    const hold = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() - .5) * 2e-5; hold.buffer = b; hold.loop = true; hold.connect(ctx.destination); hold.start();   // stops the speaker from going to sleep between lines
    const own = ctx; ctx.onstatechange = () => { if (own === ctx && ctx.state !== "running" && !document.hidden) ctx.resume().catch(() => {}); };
    const up = () => { if (ctx && ctx.state !== "running") ctx.resume().catch(() => {}); if (keep?.paused) keep.play().catch(() => {}); };
    if (!tied) { tied = true; ["pointerdown", "touchend", "keydown"].forEach((e) => addEventListener(e, up, { passive: true })); document.addEventListener("visibilitychange", () => { if (!document.hidden) up(); });
    navigator.mediaDevices?.addEventListener?.("devicechange", up); }
  }
  if (!navigator.audioSession && !keep) { keep = new Audio("/voice/silence.mp3"); keep.loop = true; keep.setAttribute("playsinline", ""); }
  keep?.play().catch(() => {}); return Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 500))]).then(() => ctx);
}
export const context = () => ctx;
/* Lines wait on the phone compressed, and only the few in use are unpacked, to keep memory low */
const packed = new Map();
function fetched(id) {
  if (!packed.has(id)) { const get = (n) => fetch(`/voice/${id}.mp3?v=2`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch((e) => { if (n) return new Promise((r) => setTimeout(r, 250)).then(() => get(n - 1)); throw e; }); const p = get(3); p.catch(() => packed.delete(id)); packed.set(id, p); }
  return packed.get(id);
}
export function load(id) {
  if (bufs.has(id)) { const p = bufs.get(id); bufs.delete(id); bufs.set(id, p); return p; }
  const p = fetched(id).then((a) => new Promise((ok, no) => ctx.decodeAudioData(a.slice(0), ok, no))); p.catch(() => { bufs.delete(id); packed.delete(id); }); bufs.set(id, p); if (bufs.size > 8) bufs.delete(bufs.keys().next().value);
  return p;
}
export async function warm(ids) { for (const id of ids) await fetched(id).catch(() => {}); }
export function level() { if (!meter) return 0; meter.getByteTimeDomainData(bytes); let e = 0; for (const x of bytes) e += (x - 128) ** 2; return Math.min(1, Math.pow(Math.sqrt(e / bytes.length) / 62, 1.35)); }
export function stop() { run++; if (now) { const { g, list } = now, t = ctx.currentTime; now = null; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .07); list.forEach((s) => { try { s.stop(t + .09); } catch { /* not started */ } }); } }
/* Plays lines back to back. onTime(index, secondsIntoLine, lengthOfLine) drives captions. Resolves true if not interrupted. */
export async function play(ids, onTime, tries = 0, skip = 0) {
  stop(); const mine = run; await wake(session.mic);
  const got = await Promise.all(ids.map((id) => load(id).catch(() => null))); if (mine !== run) return false;
  const g = ctx.createGain(); g.connect(inlet); const list = [], marks = []; let t = ctx.currentTime + .05;
  got.forEach((b, i) => { const len = b ? b.duration : 3.2; const cut = i ? 0 : Math.min(skip, len - .05); marks.push([t - cut, len]); if (b) { const s = ctx.createBufferSource(); s.buffer = b; s.connect(g); s.start(t, cut); list.push(s); } t += len - cut + .1; });
  now = { g, list };
  return new Promise((ok) => {
    let seen = -1, still = 0; const f = () => {
      if (!ctx) return ok(false);
      if (mine !== run) return ok(false); const c = ctx.currentTime;
      if (c === seen) { if (++still % 6 === 5) ctx.resume().catch(() => {}); if (still > 36 && tries < 4) { let i = marks.length - 1; while (i > 0 && c < marks[i][0]) i--; const at = Math.max(0, c - marks[i][0] - .25); renew().then(() => { hooks.renewed?.(); return play(ids.slice(i), onTime && ((k, a, l) => onTime(k + i, a, l)), tries + 1, at); }).then(ok); return; } } else still = 0; seen = c;       // a paused phone carries on from the same word
      let i = marks.length - 1; while (i > 0 && c < marks[i][0]) i--; onTime?.(i, Math.max(0, c - marks[i][0]), marks[i][1]);
      if (c >= t - .1) { now = null; g.disconnect(); return ok(true); } setTimeout(f, 33);
    }; f();
  });
}
export const useMic = (b) => { session.mic = b; session(b ? "play-and-record" : "playback"); };
/* Two very soft tones: your turn, and heard you */
export function chime(up) { if (!ctx) return; const t = ctx.currentTime; (up ? [523.25, 783.99] : [659.25, 493.88]).forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .07); g.gain.linearRampToValueAtTime(.035, t + i * .07 + .015); g.gain.exponentialRampToValueAtTime(.0001, t + i * .07 + .38); o.connect(g); g.connect(chimes); o.start(t + i * .07); o.stop(t + i * .07 + .4); }); }
