// Talk to Ilmaz: a five-minute voice conversation with the AI version of him, shown as light within his portrait.
import { core } from "/core.js?v=2b2e03ccb4";
import { wake, useMic, context, load, warm, play, stop, level, chime, renew, hooks } from "/voice.js?v=2b2e03ccb4";
const $ = (i) => document.getElementById(i), box = $("call"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let look = null, looking = null, mic = null, node = null, id = null, ends = 0, tick = 0, run = 0, phase = "off", said = [], past = [], warned = false, over = true, lines = {}, muted = false, ear = 0, talkId = 0;
const FIRST = ["f-see", "f-right", "w-type", "a-custom", "call-hello", "hi", "again", "price", "unknown", "offtopic", "real", "fine", "summary", "contact", "welcome", "warn", "border", "k-all", "why", "role", "work", "rashtrix", "channels", "onair", "osint", "bye", "timeup", "p-any", "tech", "workflow", "engage", "respect", "opinion"];

/* What appears around him while he talks: picture, name, and what a tap asks */
const H = { kameng: ["/img/field-kameng.webp", "West Kameng", "What did you report on from the border?"], troops: ["/img/field-troops.webp", "With the Army, LAC", "Tell me about Jai Jawan"], crew: ["/img/field-crew.webp", "North Eastern border", "What did you report on from the border?"], studio: ["/img/studio.webp", "Intelligence Studio", "What is Intelligence Studio?"], nrcs: ["/img/nrcs.webp", "NRCS", "What is NRCS?"], onair: ["/img/defnet.webp", "OnAir", "What is OnAir?"], hr: ["/img/hr.webp", "CalibrexHR", "What is CalibrexHR?"], paper: ["/img/print-rashtrix.webp", "Dainik Rashtrix", "What do you publish every day?"], dmag: ["/img/print-defnet.webp?v=4", "Defence Network Magazine", "Tell me about the DefNet magazine"], mag: ["/img/print-raisina.webp", "Raisina Wire", "What is Raisina Wire?"], rtv: ["/img/tv-rashtrix.webp", "Rashtrix TV", "Which TV channels do you run?"], rwtv: ["/img/tv-raisina.webp", "Raisina TV", "Which TV channels do you run?"], dtv: ["/img/tv-defnet.webp", "DefNet TV", "What is DefNet?"] };
const PART = { "k-studio": "studio dmag", "k-nrcs": "nrcs onair", "k-onair": "onair rtv rwtv dtv", "k-hr": "hr", "b-rx": "rtv paper", "b-rw": "rwtv mag", "b-dn": "dmag dtv" };
const KIND = { "d-": "dmag troops kameng", "o-": "studio dmag crew", "j-": "nrcs rtv mag", "a-": "onair nrcs studio", "g-": "rtv paper mag", "w-": "onair studio hr nrcs", "k-": "studio nrcs onair hr", "b-": "rtv rwtv dtv" };
const SHOW = { tech: "onair studio nrcs hr", workflow: "studio nrcs onair hr", madethis: "onair studio nrcs hr", recipe: "studio onair hr", "k-all": "studio nrcs onair hr", integrate: "onair nrcs", engage: "onair studio rtv nrcs",  border: "kameng troops crew", defence: "troops kameng crew", osint: "studio kameng crew", jaijawan: "troops kameng", cert: "studio", ncc: "troops", studio: "studio", onair: "onair rwtv dtv", nrcs: "nrcs", hr: "hr", products: "studio nrcs onair hr", newsroom: "onair nrcs studio", control: "onair nrcs hr", calibrex: "studio onair nrcs hr", rashtrix: "rtv paper", views: "rtv paper", achievement: "rtv paper", brand: "rtv paper", raisina: "mag rwtv", defnet: "dmag dtv", channels: "rtv rwtv dtv", papers: "paper dmag mag", summary: "kameng rtv studio nrcs", intro: "rtv studio", unusual: "kameng rtv onair", why: "kameng rtv onair", leadership: "rtv nrcs", bigstory: "studio", news18: "troops", "call-hello": "kameng rtv studio nrcs" };
let shown = "";
function holo(k) {
  const want = SHOW[k] || PART[k?.split("-").slice(0, 2).join("-")] || KIND[k?.slice(0, 2)] || ""; if (want === shown) return; shown = want; const w = $("holo"); [...w.children].forEach((c) => { c.classList.add("out"); setTimeout(() => c.remove(), 700); });
  want.split(" ").filter(Boolean).forEach((n, i) => { const [src, name, q] = H[n], b = document.createElement("button"), m = new Image(), s = document.createElement("span"); b.type = "button"; b.className = "h" + i; b.style.setProperty("--d", i * .16 + "s"); m.src = src; m.alt = ""; s.textContent = name; b.append(m, s); b.onclick = () => { if (over || !id) return; stop(); send({ text: q }); }; w.append(b); });
}

const status = (t) => { $("cstate").textContent = t; };
const mode = (m, t) => { phase = m; look?.mode(m === "talk" ? "talk" : m === "listen" ? "listen" : m === "think" ? "think" : ""); box.dataset.phase = m; if (t) status(t); };
const caption = (who, t) => { const c = $("ccap"); if (c.textContent !== t) { c.className = who; c.textContent = t; } };
async function speak(ids) {
  ids = ids.filter((k) => lines[k]); if (!ids.length) ids = ["again"].filter((k) => lines[k]); if (!ids.length) return true; const mine = ++talkId; said.push(...ids); mode("talk", "Speaking");
  const parts = ids.map((k) => { const p = lines[k].text.match(/[^.!?]+[.!?]+["”’]?\s*/g) || [lines[k].text]; let n = 0; const all = lines[k].text.length; return p.map((x) => { n += x.length; return [n / all, x.trim()]; }); });
  const done = await play(ids, (i, at, len) => { if (mine !== talkId) return; holo(ids[i]); caption("mine", (parts[i].find(([e]) => at / len < e) || parts[i][parts[i].length - 1])[1]); });
  return done && mine === talkId && !over;
}

/* Listening. The phone's own echo and noise handling is off: it is what drops the volume of the voice. He does not
   listen while he speaks, so there is no echo to remove. */
let blocks = [], pre = [], voiced = 0, quiet = 0, floor = .002, peak = 0, lows = [], early = null, openAt = 0;
let heardAt = 0, fixing = 0, calls = 0;
function hear(b) {
  heardAt = performance.now();
  let e = 0; for (const x of b) e += x * x; e = Math.sqrt(e / b.length); const ms = b.length / context().sampleRate * 1000;
  // the room itself (a fan, a television, traffic) is measured all the time from its quietest moments, so noise is never taken for speech
  lows.push(e); if (lows.length > 2400 / ms) lows.shift(); if (lows.length > 12) { const s = [...lows].sort((x, y) => x - y); floor = Math.max(.0004, s[Math.floor(s.length * .12)]); }
  if (phase !== "listen" || muted || performance.now() < openAt) { ear = 0; pre = []; return; }
  ear = Math.min(1, Math.max(0, e - floor * 1.5) * 16);
  peak = blocks.length ? Math.max(peak * .9985, e) : e; const loud = blocks.length ? e > Math.max(floor * 1.7, peak * .17, .0024) : e > Math.max(.0034, floor * 2.5);
  if (!blocks.length) { pre.push(b); if (pre.length > 420 / ms) pre.shift(); voiced = loud ? voiced + ms : 0; if (voiced > 90) { blocks = pre; pre = []; quiet = 0; peak = e; status("I’m listening"); } return; }
  blocks.push(b); if (loud) { quiet = 0; voiced += ms; if (early) { early.stop.abort(); early = null; } } else quiet += ms;
  if (quiet > 330 && !early && voiced > 200) early = begin({ audio: wav(blocks) });                     // start working on the answer in the pause itself
  if (quiet > 640 || blocks.length * ms > 13000) { const t = blocks, ok = voiced > 200, a = early; blocks = []; voiced = 0; early = null; if (ok) { chime(false); settle(a || begin({ audio: wav(t) }), true); } }
}
function wav(bs) {
  const r = context().sampleRate / 16000, n = bs.reduce((a, b) => a + b.length, 0), a = new Float32Array(n); let o = 0, top = .01; for (const b of bs) { a.set(b, o); o += b.length; } for (const x of a) top = Math.max(top, Math.abs(x));
  const k = Math.min(14, .9 / top), m = Math.floor(n / r), v = new DataView(new ArrayBuffer(44 + m * 2)), s = (p, t) => [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + m * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, m * 2, true);
  for (let i = 0; i < m; i++) { const f = Math.floor(i * r), to = Math.max(f + 1, Math.floor((i + 1) * r)); let x = 0; for (let j = f; j < to; j++) x += a[j] || 0; v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x / (to - f) * k)) * 32767, true); }
  const u = new Uint8Array(v.buffer); let t = ""; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t);
}
function begin(q) {
  const halt = new AbortController(), body = JSON.stringify({ id, ...q, used: said, past });
  const go = (n) => fetch("/api/turn", { method: "POST", headers: { "content-type": "application/json" }, body, signal: halt.signal }).then(async (r) => ({ status: r.status, ...(await r.json()) })).catch((e) => { if (n && e.name !== "AbortError") return wait(350).then(() => go(n - 1)); throw e; });
  const late = new Promise((_, no) => setTimeout(() => no(Object.assign(new Error("slow"), { slow: true })), 11000));
  const p = Promise.race([go(1), late]).then((d) => { for (const [k, t] of Object.entries(d.text || {})) lines[k] ||= { id: k, text: t }; (d.say || []).forEach((k) => load(k).catch(() => {})); return d; }); p.catch(() => {}); return { p, stop: halt, again: () => begin(q) };
}
const FILL = ["f-see", "f-right"]; let fills = 0;
async function settle(job) {
  if (over) return; const mine = ++run; mode("think", "Thinking");
  try {
    let ready = false; job.p.then(() => (ready = true), () => (ready = true)); const fill = FILL.filter((k) => lines[k]); await Promise.race([job.p.catch(() => {}), wait(900)]);
    if (!ready && fill.length && !over && mine === run) { const k = fill[fills++ % fill.length]; mode("talk", "Speaking"); caption("mine", lines[k].text); await play([k]); if (over || mine !== run) return; if (!ready) mode("think", "Thinking"); }   // a person would say something here, so he does
    const d = await job.p; if (over || mine !== run) return; if (d.status === 410) return finish("timeup"); if (!d.say) throw new Error(d.message);
    if (d.heard) caption("theirs", d.heard); past.push({ q: d.heard, a: d.say }); past = past.slice(-4); if (d.say.includes("bye")) return finish("bye");
    if (await speak(d.say)) { if (!warned && left() < 32) { warned = true; await speak(["warn"]); } if (mine === run) listen(); }
  } catch (e) { if (over || mine !== run) return; if (job.again && !job.tried) { const next = job.again(); next.tried = true; return settle(next); } if (await speak(["again"]) && mine === run) listen(); }
}
const send = (q) => { if (over || !id) return; if (early) { early.stop.abort(); early = null; } blocks = []; caption("theirs", q.text); settle(begin(q)); };
function listen() { if (over || !id) return; blocks = []; pre = []; voiced = 0; quiet = 0; openAt = performance.now() + 220; mode("listen", !mic ? "Type your question" : muted ? "Microphone off" : "Your turn. Just speak"); if (mic && !muted) chime(true); }
const left = () => Math.max(0, (ends - performance.now()) / 1000);
function clock() {
  const s = Math.ceil(left()); $("ctime").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; $("cring").style.setProperty("--p", left() / 300); box.classList.toggle("late", s <= 30);
  if (s <= 0 && !over) { if (phase !== "talk" || s < -8) finish("timeup"); } else if (s <= 30 && !warned && phase === "listen" && !blocks.length) { warned = true; run++; speak(["warn"]).then((k) => k && listen()); }
  // if the microphone goes quiet on us (a call, another app, a frozen engine), it is opened again
  const deaf = mic && phase === "listen" && !muted && (mic.getAudioTracks()[0]?.readyState === "ended" || performance.now() - Math.max(heardAt, openAt) > 2200);
  if (deaf && performance.now() - fixing > 4500) { fixing = performance.now(); status("One moment"); renew().then(() => { lost = false; return openMic(true); }).then(() => { if (phase === "listen") status(mic ? "Your turn. Just speak" : "Type your question"); if (!mic) box.classList.add("typing"); }); }
}
async function openMic(again = false) {
  
  const ask = (a) => { const q = navigator.mediaDevices.getUserMedia({ audio: a }); return again || calls > 1 ? Promise.race([q, wait(7000).then(() => { throw new Error("no answer from the microphone"); })]) : q; }; let s = null; if (!navigator.mediaDevices?.getUserMedia) return null;
  useMic(true); try { s = await ask({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 }); } catch (e) { if (e.name !== "NotAllowedError") s = await ask(true).catch(() => null); }
  if (!s) { useMic(false); return null; }
  try { const c = context(); await c.audioWorklet.addModule("/mic.js?v=2b2e03ccb4"); heardAt = performance.now(); node?.disconnect(); const n = new AudioWorkletNode(c, "mic"), z = c.createGain(); z.gain.value = 0; n.port.onmessage = (e) => hear(e.data); c.createMediaStreamSource(s).connect(n); n.connect(z).connect(c.destination); node = n; mic = s; return s; } catch { s.getTracks().forEach((t) => t.stop()); useMic(false); return null; }
}
function closeMic() { node?.disconnect(); node = null; mic?.getTracks().forEach((t) => t.stop()); mic = null; ear = 0; useMic(false); }
async function finish(line) {
  if (over) return; over = true; run++; clearInterval(tick); if (early) { early.stop.abort(); early = null; } stop();
  if (line && lines[line]) { mode("talk", "Speaking"); caption("mine", lines[line].text); await play([line]); } if (!box.open || !over) return; closeMic();   // the microphone closes after the goodbye, so the goodbye is never cut
  mode("", "Conversation ended"); caption("mine", ""); holo(""); $("cend").hidden = false; box.classList.add("ended"); $("cagain").focus();
}
let lost = false; const drop = () => { node?.disconnect(); node = null; if (mic) { lost = true; mic.getTracks().forEach((t) => t.stop()); mic = null; } };
hooks.closing = drop; hooks.renewed = () => { if (lost && !over) { lost = false; openMic(true); } };
export async function start() {
  calls++; over = true; closeMic(); if (calls > 1) { useMic(true); renew(); } else wake(true); lost = false; if (!box.open) box.showModal(); box.classList.remove("ended", "late"); $("cend").hidden = true; over = false; warned = false; said = []; past = []; id = null; muted = false; early = null; blocks = []; pre = []; voiced = 0; quiet = 0; peak = 0; lows = []; floor = .002; fixing = 0; $("cmute").textContent = "Mute"; $("ctime").textContent = "5:00"; $("cring").style.setProperty("--p", 1); caption("mine", ""); mode("", "Connecting"); const mine = ++run;
  looking ||= core($("cface")).then((c) => (look = c)).catch(() => null); looking.then((c) => { box.classList.toggle("noface", !c); if (box.open) c?.start(level, () => ear); });
  const lineup = fetch("/lines.json?v=2b2e03ccb4").then((r) => r.json()).then((l) => { lines = Object.fromEntries(l.map((x) => [x.id, x])); }).catch(() => {}); load("call-hello").catch(() => {});
  const [, res] = await Promise.all([openMic(), fetch("/api/call", { signal: AbortSignal.timeout?.(12000), method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then(async (r) => ({ ok: r.ok, d: await r.json() })).catch(() => ({ ok: false, d: {} })), Promise.race([lineup, wait(Object.keys(lines).length ? 1500 : 9000)])]);
  if (!box.open || mine !== run) return closeMic();
  if (!res.ok) { closeMic(); caption("mine", res.d.message || "The conversation could not start. Check your connection and try again."); status("Not connected"); over = true; $("cend").hidden = false; box.classList.add("ended"); return; }
  id = res.d.id; box.classList.toggle("typing", !mic); $("cmute").hidden = !mic; ends = performance.now() + res.d.seconds * 1000; clearInterval(tick); tick = setInterval(clock, 250);
  warm(navigator.connection?.saveData ? FIRST.slice(0, 8) : [...FIRST, ...Object.keys(lines)]);
  await wait(500); if (over || mine !== run) return; if (await speak(["call-hello"])) listen();
}
$("cform").addEventListener("submit", (e) => { e.preventDefault(); const i = $("ctext"), v = i.value.trim(); if (!v || over || !id || phase === "think") return i.focus(); i.value = ""; stop(); send({ text: v }); });
$("cface").addEventListener("click", () => { if (phase === "talk" && !over && id) { run++; stop(); listen(); } });
$("cmute").addEventListener("click", () => { muted = !muted; $("cmute").textContent = muted ? "Unmute" : "Mute"; $("cmute").setAttribute("aria-pressed", muted); if (phase === "listen") listen(); });
$("ctype").addEventListener("click", () => { box.classList.add("typing"); $("ctext").focus(); });
$("chang").addEventListener("click", () => (over ? box.close() : finish("bye"))); $("cclose").addEventListener("click", () => box.close()); $("cagain").addEventListener("click", start);
box.addEventListener("close", () => { over = true; run++; clearInterval(tick); stop(); closeMic(); holo(""); look?.stop(); });
