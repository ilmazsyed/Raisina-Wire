// A camera publisher (camera.html?t=<token>): open it in the browser of any device that has a
// camera — a phone, a studio laptop with a USB webcam, or a pro camera through a USB capture
// dongle (an HDMI/SDI "camera" the OS sees as a webcam). Pick the camera and microphone, name it,
// go live, and it appears on the PCR source grid like any other source. No app, no OBS.
//
// It is the newsroom's own hardware, so there is no human green-room or likeness consent. Cameras
// that report pan/tilt/zoom (many USB PTZ webcams) get on-screen PTZ that drives the camera
// directly through the browser (applyConstraints) — no extra software, no cost. Video rides
// Cloudflare Realtime when it is set up, VDO.Ninja otherwise.
import "./tv.css";
import { publish } from "./rtc.js";

// Keep the publish reconnecting and the screen awake. (These live in rtc.js on some builds; here
// they are small and local so the camera page needs nothing extra.)
function watchPc(pc, onFail) { pc.addEventListener("connectionstatechange", () => { if (["failed", "disconnected", "closed"].includes(pc.connectionState)) onFail(); }); }
let wakeLock = null;
async function keepAwake() { try { if (navigator.wakeLock && !document.hidden && !wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); } } catch { wakeLock = null; } }
document.addEventListener("visibilitychange", () => { if (!document.hidden) keepAwake(); });

const t = new URLSearchParams(location.search).get("t");
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const msg = $("#msg"), setup = $("#setup"), onair = $("#onair");
const G = { info: null, stream: null, pc: null, live: false, muted: false, res: 1080 };

async function api(path, body) {
  const r = await fetch(`/api/studio/${path}`, { method: body ? "POST" : "GET", headers: { "content-type": "application/json" }, body: body ? JSON.stringify({ t, ...body }) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
  return d;
}

function show(el) { for (const x of [msg, setup, onair]) x.hidden = x !== el; }
function fail(m) { msg.innerHTML = `<div class="c-msg">${esc(m)}</div>`; show(msg); }

async function openCamera(deviceId, audioId) {
  G.stream?.getTracks().forEach(x => x.stop());
  const [w, h] = G.res === 720 ? [1280, 720] : [1920, 1080];
  G.stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30, max: 30 }, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) },
    audio: G.muted ? false : { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(audioId ? { deviceId: { exact: audioId } } : {}) }
  });
  $("#prev").srcObject = G.stream;
  await fillDevices();
  ptzSetup();
  if (G.live) republish();   // a device swap while on air
}

async function fillDevices() {
  const devs = await navigator.mediaDevices.enumerateDevices();
  const vid = G.stream.getVideoTracks()[0]?.getSettings().deviceId, aud = G.stream.getAudioTracks()[0]?.getSettings().deviceId;
  const opt = (kind, cur) => devs.filter(d => d.kind === kind).map((d, i) => `<option value="${d.deviceId}" ${d.deviceId === cur ? "selected" : ""}>${esc(d.label || `${kind} ${i + 1}`)}</option>`).join("");
  $("#cam").innerHTML = opt("videoinput", vid);
  $("#mic").innerHTML = opt("audioinput", aud);
  $("#mic").disabled = G.muted;
}

// Native pan / tilt / zoom for cameras that expose it (USB PTZ webcams), straight from the browser.
function ptzSetup() {
  const track = G.stream?.getVideoTracks()[0];
  const caps = track?.getCapabilities?.() || {};
  const keys = ["pan", "tilt", "zoom"].filter(k => k in caps && typeof caps[k] === "object");
  G.caps = keys.length ? Object.fromEntries(keys.map(k => [k, { min: caps[k].min, max: caps[k].max, step: caps[k].step || 1 }])) : null;
  const box = $("#ptz");
  if (!keys.length) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  const set = track.getSettings?.() || {};
  box.innerHTML = `<div class="c-ptzh">PTZ — this camera pans, tilts and zooms</div>` + keys.map(k => {
    const c = caps[k];
    return `<label class="c-ptz"><span>${k[0].toUpperCase() + k.slice(1)}</span><input type="range" data-ptz="${k}" min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${set[k] ?? c.min}"></label>`;
  }).join("") + `<button type="button" class="c-btn sm" id="ptzReset">Center</button>`;
  const apply = async (k, v) => { try { await track.applyConstraints({ advanced: [{ [k]: Number(v) }] }); } catch { /* the camera refused this position */ } };
  box.querySelectorAll("[data-ptz]").forEach(r => r.oninput = () => apply(r.dataset.ptz, r.value));
  $("#ptzReset", box).onclick = () => box.querySelectorAll("[data-ptz]").forEach(r => { const c = caps[r.dataset.ptz]; r.value = r.dataset.ptz === "zoom" ? c.min : Math.round((c.min + c.max) / 2); apply(r.dataset.ptz, r.value); });
}

async function republish() {
  try {
    G.pc?.close();
    const pub = await publish(G.stream, { t }, "cam");
    G.pc = pub.pc;
    await api("guest/tracks", { sessionId: pub.sessionId, tracks: pub.tracks });
    watchPc(pub.pc, () => { if (G.live) setTimeout(() => G.live && republish(), 1200); });
  } catch (e) { if (G.live) setTimeout(() => G.live && republish(), 3000); }
}

async function goLive() {
  $("#go").disabled = true;
  try {
    const name = $("#name").value.trim() || G.info.guest.name || "Camera";
    const joined = await api("guest/join", { name, title: "", consent: true });
    G.live = true;
    show(onair);
    pollTally();
    $("#liveName").textContent = name;
    $("#liveprev").srcObject = G.stream;
    ptzSetupInto("#ptzLive");
    keepAwake();
    if (joined.mode === "vdo") {
      // No Cloudflare Realtime set up: go live through VDO.Ninja (free) in a frame. Release our own
      // camera first so the frame can open it, and show the frame in place of the local preview.
      G.stream?.getTracks().forEach(x => x.stop());
      $("#liveprev").hidden = true; $("#ptzLive").hidden = true;
      $("#vdo").hidden = false; $("#vdo").src = joined.vdo;
      $("#rtcnote").textContent = "Live through VDO.Ninja. Use the frame's own controls for the camera.";
    } else {
      await republish();
      heartbeat();
      if (G.caps) api("guest/ptzcaps", { caps: G.caps }).catch(() => {});   // tell the PCR it pans/tilts/zooms
      ptzPoll();                                                            // follow the PCR's PTZ commands
    }
  } catch (e) { fail(e.message); $("#go").disabled = false; }
}

// Mirror the PTZ panel onto the on-air view too.
function ptzSetupInto(sel) { const live = $(sel); const src = $("#ptz"); if (!src || src.hidden) { live.hidden = true; return; } live.hidden = false; live.innerHTML = src.innerHTML; const track = G.stream.getVideoTracks()[0]; const caps = track.getCapabilities?.() || {}; const apply = async (k, v) => { try { await track.applyConstraints({ advanced: [{ [k]: Number(v) }] }); } catch { /* refused */ } }; live.querySelectorAll("[data-ptz]").forEach(r => r.oninput = () => apply(r.dataset.ptz, r.value)); const rb = live.querySelector("#ptzReset"); if (rb) rb.id = "ptzResetL", rb.onclick = () => live.querySelectorAll("[data-ptz]").forEach(r => { const c = caps[r.dataset.ptz]; r.value = r.dataset.ptz === "zoom" ? c.min : Math.round((c.min + c.max) / 2); apply(r.dataset.ptz, r.value); }); }

// Follow pan/tilt/zoom set from the PCR gallery: poll the desired position and apply it to the camera.
let ptzT = 0, ptzLast = "";
function ptzPoll() {
  clearInterval(ptzT);
  ptzT = setInterval(async () => {
    if (!G.live) return clearInterval(ptzT);
    const track = G.stream?.getVideoTracks()[0]; if (!track) return;
    try {
      const { ptz } = await (await fetch(`/api/studio/guest/ptz?t=${encodeURIComponent(t)}`, { cache: "no-store" })).json();
      if (!ptz) return;
      const sig = JSON.stringify([ptz.pan, ptz.tilt, ptz.zoom]);
      if (sig === ptzLast) return; ptzLast = sig;
      const adv = {}; for (const k of ["pan", "tilt", "zoom"]) if (typeof ptz[k] === "number") adv[k] = ptz[k];
      if (Object.keys(adv).length) { await track.applyConstraints({ advanced: [adv] }); for (const sel of ["#ptz", "#ptzLive"]) for (const k in adv) { const r = document.querySelector(`${sel} [data-ptz="${k}"]`); if (r) r.value = adv[k]; } }
    } catch { /* ignore a dropped poll */ }
  }, 1200);
}
// A tally light: glow red when this camera is on air, green when in preview, read from the
// channel's public control state. Turns the device running this page into a camera tally lamp.
let tallyT = 0;
function pollTally() {
  clearInterval(tallyT);
  const ch = G.info?.room?.channel === "v" ? "v" : "h", myId = G.info?.guest?.id, el = $("#tally");
  tallyT = setInterval(async () => {
    if (!G.live) return clearInterval(tallyT);
    try {
      const d = await (await fetch(`/api/ctl/${ch}/state`, { cache: "no-store" })).json();
      const st = d.state || d, has = sc => Array.isArray(sc?.sources) && sc.sources.some(s => s && s.id === myId);
      const air = has(st.program), pv = !air && has(st.preview);
      el.className = "c-tally" + (air ? " air" : pv ? " pv" : "");
      el.textContent = air ? "ON AIR" : pv ? "PREVIEW" : "STANDING BY";
      document.body.classList.toggle("c-onair", air);
    } catch { /* ignore a dropped poll */ }
  }, 2000);
}
let hbT = 0;
function heartbeat() { clearInterval(hbT); hbT = setInterval(() => { if (!G.live) return clearInterval(hbT); api("guest/checks", { checks: { camera: true, mic: !G.muted, device: G.stream?.getVideoTracks()[0]?.label || "" } }).catch(() => {}); }, 25000); }

async function start() {
  if (!t) return fail("This camera link is missing its key. Open the link the control room gave you.");
  if (!navigator.mediaDevices?.getUserMedia) return fail("This browser cannot open a camera. Try Chrome, Edge or Safari.");
  try { G.info = await api(`guest?t=${encodeURIComponent(t)}`); }
  catch (e) { return fail(e.message.includes("ended") || e.message.includes("valid") ? "This camera link has ended or is not valid. Ask the control room for a new one." : e.message); }
  show(setup);
  $("#name").value = G.info.guest.name && G.info.guest.name !== "Camera" ? G.info.guest.name : "";
  $("#name").placeholder = "Name on the grid (e.g. Studio Cam 1, PTZ left)";
  try { await openCamera(); } catch { return fail("Allow the camera (and microphone) to continue. Check the browser's permission for this page, then reload."); }
  $("#cam").onchange = () => openCamera($("#cam").value, $("#mic").value).catch(() => {});
  $("#mic").onchange = () => openCamera($("#cam").value, $("#mic").value).catch(() => {});
  $$("[name=res]").forEach(r => r.onchange = () => { G.res = Number(r.value); openCamera($("#cam").value, $("#mic").value).catch(() => {}); });
  $("#noaudio").onchange = e => { G.muted = e.target.checked; openCamera($("#cam").value, $("#mic").value).catch(() => {}); };
  $("#go").onclick = goLive;
  $("#stop").onclick = () => { G.live = false; clearInterval(hbT); G.pc?.close(); G.stream?.getTracks().forEach(x => x.stop()); api("guest/checks", { checks: {} }).catch(() => {}); location.reload(); };
}
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
start();
