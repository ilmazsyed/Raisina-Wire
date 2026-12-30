// Talk to Ilmaz: a five-minute voice conversation with the AI version of him.
import { avatar } from "/avatar.js";
const $ = (i) => document.getElementById(i), box = $("call");
let face = null, ctx = null, out = null, ear = null, stream = null, id = null, ends = 0, tick = 0, turn = 0, phase = "off", said = [], past = [], warned = false, over = false, lines = {}, muted = false, queue = Promise.resolve();
const buf = new Uint8Array(512), sound = new Audio(); sound.preload = "auto";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const status = (t) => { $("cstate").textContent = t; };
function level() {
  if (!out) return { voice: 0, hiss: 0 };
  out.getByteFrequencyData(buf); const hz = ctx.sampleRate / out.fftSize; let a = 0, n = 0, h = 0, m = 0;
  for (let i = 1; i < buf.length; i++) { const f = i * hz; if (f > 180 && f < 1600) { a += buf[i]; n++; } else if (f > 4200 && f < 9000) { h += buf[i]; m++; } }
  a = a / n / 255; h = h / m / 255; return { voice: Math.max(0, a - .16), hiss: Math.max(0, Math.min(1, (h - a * .55) * 4)) };
}
function caption(who, text) { const c = $("ccap"); c.className = who; c.textContent = text; }
async function play(ids) {
  const mine = ++turn; phase = "talk"; face?.mode("talk"); status("Speaking");
  for (const k of ids) {
    const l = lines[k]; if (!l || mine !== turn) break;
    sound.src = `/voice/${k}.mp3`; said.push(k);
    const parts = l.text.match(/[^.!?]+[.!?]+["”’]?\s*/g) || [l.text], total = l.text.length; let last = "";
    const show = () => { if (mine !== turn) return; const p = (sound.currentTime || 0) / (sound.duration || 9) * total; let n = 0; for (const s of parts) { n += s.length; if (p <= n || s === parts[parts.length - 1]) { if (s !== last) { last = s; caption("mine", s.trim()); } break; } } };
    show(); sound.ontimeupdate = show;
    await new Promise((ok) => { sound.onended = ok; sound.onerror = ok; sound.onpause = () => { if (mine !== turn) ok(); }; sound.play().catch(ok); });
    if (mine === turn) await wait(180);
  }
  if (mine === turn) face?.mode(""); return mine === turn;
}
const hush = () => { turn++; sound.pause(); face?.mode(""); };

/* Listening: wait for a voice above the room's own noise, stop after a short silence */
let blocks = [], pre = [], voiced = 0, quiet = 0, floor = .006;
function hear(b) {
  if (phase !== "listen" || muted) { pre = []; return; }
  let e = 0; for (const x of b) e += x * x; e = Math.sqrt(e / b.length); const ms = b.length / ctx.sampleRate * 1000, loud = e > Math.max(.011, floor * 3.2);
  $("cwave").style.setProperty("--l", Math.min(1, e * 14).toFixed(2));
  if (!blocks.length) { if (!loud) floor += (e - floor) * .06; pre.push(b); if (pre.length > 8) pre.shift(); if (loud) { voiced += ms; if (voiced > 120) { blocks = pre; pre = []; quiet = 0; status("Listening"); } } else voiced = 0; return; }
  blocks.push(b); if (loud) { quiet = 0; voiced += ms; } else quiet += ms;
  const long = blocks.length * ms > 14000; if (quiet > 850 || long) { const t = blocks; blocks = []; const ok = voiced > 260; voiced = 0; if (ok) send({ audio: wav(t) }); }
}
function wav(bs) {
  const r = ctx.sampleRate / 16000, n = bs.reduce((a, b) => a + b.length, 0), a = new Float32Array(n); let o = 0; for (const b of bs) { a.set(b, o); o += b.length; }
  const m = Math.floor(n / r), v = new DataView(new ArrayBuffer(44 + m * 2)), s = (p, t) => [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + m * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, m * 2, true);
  for (let i = 0; i < m; i++) { const from = Math.floor(i * r), to = Math.max(from + 1, Math.floor((i + 1) * r)); let x = 0; for (let j = from; j < to; j++) x += a[j] || 0; v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x / (to - from))) * 32767, true); }
  const u = new Uint8Array(v.buffer); let t = ""; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t);
}
function listen() { if (over || !id) return; phase = "listen"; blocks = []; pre = []; voiced = 0; face?.mode("listen"); status(!stream ? "Type your question" : muted ? "Microphone off" : "Your turn. Just speak"); box.classList.toggle("hearing", !!stream && !muted); }
async function send(q) {
  if (over) return; phase = "think"; box.classList.remove("hearing"); status("Thinking"); face?.mode("listen"); if (q.text) caption("theirs", q.text);
  try {
    const r = await fetch("/api/turn", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ...q, used: said, past }) }), d = await r.json();
    if (over) return; if (r.status === 410) return finish("timeup"); if (!r.ok) throw new Error(d.message);
    if (d.heard) caption("theirs", d.heard); past.push({ q: d.heard, a: d.say }); await wait(d.heard && q.audio ? 350 : 0); if (over) return;
    if (d.say.includes("bye")) return finish("bye"); if (await play(d.say)) { if (!warned && left() < 32) { warned = true; await play(["warn"]); } listen(); }
  } catch (e) { caption("mine", e instanceof TypeError || !e.message ? "The connection dropped for a moment. Please ask again." : e.message); listen(); }
}
const left = () => Math.max(0, (ends - performance.now()) / 1000);
function clock() {
  const s = Math.ceil(left()); $("ctime").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; $("cring").style.setProperty("--p", left() / 300); box.classList.toggle("late", s <= 30);
  if (s <= 0 && !over) finish("timeup"); else if (s <= 30 && !warned && phase === "listen" && !blocks.length) { warned = true; play(["warn"]).then((k) => k && listen()); }
}
async function finish(line) {
  if (over) return; over = true; clearInterval(tick); hush(); stopMic(); box.classList.remove("hearing"); if (line) { await play([line]); }
  if (!box.open) return; face?.mode(""); status("Conversation ended"); caption("mine", ""); $("cend").hidden = false; box.classList.add("ended"); $("cagain").focus();
}
function stopMic() { ear?.disconnect(); ear = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; }
export async function start() {
  if (!box.open) box.showModal(); box.classList.remove("ended", "late", "hearing"); $("cend").hidden = true; over = false; warned = false; said = []; past = []; id = null; muted = false; $("cmute").textContent = "Mute"; $("ctime").textContent = "5:00"; $("cring").style.setProperty("--p", 1); caption("mine", ""); status("Connecting");
  const run = ++turn;
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createAnalyser(); out.fftSize = 1024; out.smoothingTimeConstant = .25; ctx.createMediaElementSource(sound).connect(out); out.connect(ctx.destination); }
  ctx.resume(); sound.src = "/voice/call-hello.mp3"; sound.muted = true; sound.play().then(() => { sound.pause(); sound.muted = false; sound.currentTime = 0; }).catch(() => { sound.muted = false; });   // lets phones play sound later
  const ask = navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch(() => null) : Promise.resolve(null);
  const [mic, look, ln, res] = await Promise.all([ask, face || avatar($("cface")).catch(() => null), fetch("/voice/lines.json").then((r) => r.json()).catch(() => []), fetch("/api/call", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then(async (r) => ({ ok: r.ok, d: await r.json() })).catch(() => ({ ok: false, d: {} }))]);
  if (!box.open || run !== turn) { mic?.getTracks().forEach((t) => t.stop()); return; }
  face = look; box.classList.toggle("noface", !face); lines = Object.fromEntries(ln.map((l) => [l.id, l])); face?.start(level);
  if (!res.ok) { mic?.getTracks().forEach((t) => t.stop()); caption("mine", res.d.message || "The conversation could not start. Check your connection and try again."); status("Not connected"); over = true; $("cend").hidden = false; box.classList.add("ended"); return; }
  id = res.d.id; stream = mic; box.classList.toggle("typing", !mic); $("cmute").hidden = !mic;
  if (mic) try { await ctx.audioWorklet.addModule("/mic.js"); ear = ctx.createMediaStreamSource(mic); const n = new AudioWorkletNode(ctx, "mic"); n.port.onmessage = (e) => hear(e.data); ear.connect(n); const z = ctx.createGain(); z.gain.value = 0; n.connect(z).connect(ctx.destination); } catch { stopMic(); box.classList.add("typing"); }
  ends = performance.now() + res.d.seconds * 1000; clearInterval(tick); tick = setInterval(clock, 250);
  await wait(900); if (over) return; if (await play(["call-hello"])) listen();
}
$("cform").addEventListener("submit", (e) => { e.preventDefault(); const i = $("ctext"), v = i.value.trim(); if (!v || over || !id || phase === "think") return i.focus(); i.value = ""; hush(); send({ text: v }); });
$("cface").addEventListener("click", () => { if (phase === "talk" && !over && id) { hush(); listen(); } });
$("cmute").addEventListener("click", () => { muted = !muted; $("cmute").textContent = muted ? "Unmute" : "Mute"; $("cmute").setAttribute("aria-pressed", muted); if (phase === "listen") listen(); });
$("ctype").addEventListener("click", () => { box.classList.add("typing"); $("ctext").focus(); });
$("chang").addEventListener("click", () => (over ? box.close() : finish("bye"))); $("cclose").addEventListener("click", () => box.close()); $("cagain").addEventListener("click", start);
box.addEventListener("close", () => { over = true; clearInterval(tick); hush(); stopMic(); face?.stop(); });
