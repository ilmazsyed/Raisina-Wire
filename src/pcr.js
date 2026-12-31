// The PCR (pcr.html?ch=h|v): the vision mixer for a channel. Preview and program monitors, a
// source grid with tally (red: on air, green: in preview), nine layouts, four transitions, TAKE
// and AUTO, graphics layers, name straps, the ticker, "Breaking in now", the running rundown
// (auto or manual; cut in anything at any time, then resume or skip), broadcast delay with DUMP,
// the standby slate, macros, output health and keyboard shortcuts (and Bitfocus Companion).
import "./tv.css";
import { shell, api, toast, fail, esc, $, $$, fmt, istClock } from "./crshell.js";
import { mountTV } from "./engine.js";
import { LAYOUTS, TRANSITIONS, autopilotOn } from "./scenes.js";
import { LOOKS } from "./looks.js";
import { digits } from "./i18n.js";
import { loadSourceData, buildSourceList, sourceTile, addSourceDialog, removeSource, clearSources, toggleMute, splitScene, avoScene } from "./pcrsrc.js";
import { mountMultiview, sceneThumb } from "./multiview.js";

const ch = new URLSearchParams(location.search).get("ch") === "v" ? "v" : "h";
const S = { ctl: null, health: {}, pv: { layout: "full", sources: [], label: "" }, slot: 0, sources: [], D: { inputs: [], clips: [], guests: [], board: { items: [], hidden: [], muted: [] }, lib: null }, edit: false, macros: [], skew: 0 };
const LAYER_NAMES = { bug: "Logo", live: "LIVE", clock: "Clock", lower: "Name strap", ticker: "Ticker", ad: "Ad box", weather: "Weather & date" };
const MACRO_STEPS = {
  "take": "TAKE preview", "auto": "AUTO (back to the rundown)", "rundown.next": "Next item", "rundown.skip": "Skip item",
  "transition:cut": "Transition: cut", "transition:mix": "Transition: mix", "transition:wipe": "Transition: red slash wipe", "transition:stinger": "Transition: stinger",
  "layers:ticker:0": "Ticker off", "layers:ticker:1": "Ticker on", "layers:lower:0": "Name strap off", "layers:lower:1": "Name strap on", "layers:ad:0": "Ad box off", "layers:ad:1": "Ad box on",
  "lower:clear": "Clear the name strap", "breaking:clear": "Clear breaking", "standby:1": "Standby slate on", "standby:0": "Standby slate off"
};
const stepToCmd = k => { const [c, a, b] = k.split(":");
  if (c === "transition") return { cmd: c, args: { type: a, ms: a === "cut" ? 0 : a === "stinger" ? 1200 : 600 } };
  if (c === "layers") return { cmd: c, args: { [a]: b === "1" } };
  if (c === "lower") return { cmd: "lower", args: {} };
  if (c === "breaking") return { cmd: "breaking", args: { clear: true } };
  if (c === "standby") return { cmd: "standby", args: { on: a === "1" } };
  return { cmd: c, args: {} }; };

const cmd = async (c, args = {}, quiet = false) => { try { const d = await api(`/api/ctl/${ch}/cmd`, { method: "POST", body: { cmd: c, args } }); if (!quiet) flash(c); return d; } catch (e) { fail(e); } };
const flash = c => { const b = $(`[data-cmd="${c}"]`); if (b) { b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 300); } };
const sceneOf = src => ({ layout: "full", sources: [src], label: src.name || src.title || "" });
const same = (a, b) => a && b && a.kind === b.kind && (a.id || a.url || "") === (b.id || b.url || "");
let wall = null;   // the multiview wall (open) — src/multiview.js
let rec = null;    // voice control recogniser (on) — Web Speech API
let me = null;     // this operator's presence identity { who, name }

/* ---------- sources for the grid (src/pcrsrc.js) ---------- */
function buildSources() { S.sources = buildSourceList(S.D); }
// What is on air now, as a scene (the PCR take, the rundown's item, or the running order).
function onAirScene() {
  const c = S.ctl; if (!c) return null;
  if (c.mode === "manual" && c.program) return c.program;
  const r = c.rundown; if (r && r.items[r.index]) return r.items[r.index].scene;
  return { layout: "full", sources: [{ kind: "continuity" }], label: "Running order" };
}
const winOf = s => s.src || s.win || null;
function drawSources() {
  const pg = S.ctl?.mode === "manual" ? S.ctl.program : null;
  $(".sources").innerHTML = S.sources.map((s, i) => {
    const w = winOf(s);
    const inPv = s.scene && S.pv.layout === "graphic" ? JSON.stringify(S.pv.graphic) === JSON.stringify(s.scene.graphic) : !!w && S.pv.sources?.some(x => same(x, w));
    const inPg = pg && (s.scene && pg.layout === "graphic" ? JSON.stringify(pg.graphic) === JSON.stringify(s.scene.graphic) : !!w && pg.sources?.some(x => same(x, w)));
    return sourceTile(s, i, { pv: inPv, pg: inPg, edit: S.edit });
  }).join("");
  $$(".sources .srcbtn").forEach(b => { b.onclick = e => { if (e.target.closest("[data-snd],[data-rm]")) return; pickSource(Number(b.dataset.i)); }; b.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); pickSource(Number(b.dataset.i)); } }; });
  $$(".sources [data-snd]").forEach(b => b.onclick = async () => { const s = S.sources[Number(b.dataset.snd)]; await toggleMute(ch, S.D, s); buildSources(); applyMute(s); updatePreview(); });
  $$(".sources [data-rm]").forEach(b => b.onclick = async () => { if (await removeSource(ch, S.D, S.sources[Number(b.dataset.rm)])) { buildSources(); updatePreview(); } });
  $("#srcEdit")?.classList.toggle("on", S.edit);
  drawWall();
}

/* ---------- the multiview wall (src/multiview.js) ---------- */
// A scene for one grid source: its own full-screen scene (a graphic such as an AVO), else the
// source playing full in a window, else the channel's running order.
function tileScene(s) {
  if (s.scene) return s.scene;
  const w = winOf(s);
  return w ? sceneOf(w) : { layout: "full", sources: [{ kind: "continuity" }], label: s.name || "Running order" };
}
// The wall's tiles: PROGRAM (follows the channel) and PREVIEW first, then every grid source with
// its tally. The program and preview, and whatever is on air or in preview, play live; the rest
// are thumbnails that come alive on hover (src/multiview.js), so a big grid stays light.
function wallTiles() {
  const pg = S.ctl?.mode === "manual" ? S.ctl.program : null;
  const pvScene = S.pv.sources?.length || S.pv.graphic ? S.pv : { layout: "full", sources: [{ kind: "continuity" }], label: "Running order" };
  const tiles = [
    { key: "__pg", label: `PROGRAM · ${ch === "v" ? "Shorts" : "Rashtrix TV"}`, mode: "program", pinned: true, tally: "pg", big: true },
    { key: "__pv", label: "PREVIEW", mode: "scene", scene: pvScene, pinned: true, tally: "pv", thumb: sceneThumb(pvScene) }
  ];
  for (const s of S.sources) {
    const w = winOf(s);
    const inPv = s.scene && S.pv.layout === "graphic" ? JSON.stringify(S.pv.graphic) === JSON.stringify(s.scene.graphic) : !!w && S.pv.sources?.some(x => same(x, w));
    const inPg = pg && (s.scene && pg.layout === "graphic" ? JSON.stringify(pg.graphic) === JSON.stringify(s.scene.graphic) : !!w && pg.sources?.some(x => same(x, w)));
    const scene = tileScene(s);
    tiles.push({ key: s.key, label: s.name, kind: s.kind, scene, thumb: sceneThumb(scene), tally: inPg ? "pg" : inPv ? "pv" : "" });
  }
  return tiles;
}
function drawWall() { if (wall) wall.update(wallTiles()); }
function openWall() {
  if (wall) return;
  const ov = document.createElement("div");
  ov.className = `mvwall ${ch === "v" ? "vert" : ""}`;
  ov.innerHTML = `<div class="mvwall-bar"><b>Multiview · ${ch === "v" ? "Rashtrix Shorts" : "Rashtrix TV"}</b>
    <span class="muted" style="font-size:12px">Click a tile to load it into preview · hover a tile for live</span><span class="spacer" style="flex:1"></span>
    <label class="chk inl"><input type="checkbox" id="mvAll"> All live</label>
    <button class="btn sm" id="mvOut" type="button">Send to a screen…</button>
    <button class="btn sm" id="mvClose" type="button">Close ✕</button></div>
    <div class="mvwall-grid" id="mvGrid" data-no-tr></div>`;
  document.body.append(ov);
  wall = mountMultiview($("#mvGrid", ov), { channel: ch, onPick: key => { const i = S.sources.findIndex(s => s.key === key); if (i >= 0) pickSource(i); } });
  drawWall();
  $("#mvAll", ov).onchange = e => wall.setAllLive(e.target.checked);
  $("#mvOut", ov).onclick = multiviewOutDialog;
  $("#mvClose", ov).onclick = closeWall;
}
function closeWall() { if (!wall) return; wall.destroy(); wall = null; document.querySelector(".mvwall")?.remove(); }
// The sendable multiview output (multiview.html) needs the channel's output key — the same key as
// the TV output. Paste it to get a ready address for a second monitor, OBS or vMix.
function multiviewOutDialog() {
  const d = document.createElement("dialog");
  d.innerHTML = `<div class="stack"><h3>Multiview on another screen</h3>
    <p class="muted">A multiviewer wall for a second monitor, OBS or vMix. It uses the channel's <b>output key</b> — the same key as the TV output (control room → TV channels). Paste it to get the address.</p>
    <input id="mvKey" placeholder="Paste the output key" data-no-tr>
    <input id="mvUrl" readonly onclick="this.select()" data-no-tr hidden>
    <div class="row"><button class="btn green" id="mvOpen" type="button">Open</button><button class="btn" id="mvCopy" type="button" hidden>Copy address</button><button class="btn" id="mvDClose" type="button">Close</button></div></div>`;
  document.body.append(d); d.showModal();
  const urlFor = k => `${location.origin}/multiview.html?ch=${ch}&key=${encodeURIComponent(k.trim())}`;
  const sync = () => { const k = $("#mvKey", d).value.trim(); const u = $("#mvUrl", d); const c = $("#mvCopy", d); if (k) { u.hidden = false; u.value = urlFor(k); c.hidden = false; } else { u.hidden = true; c.hidden = true; } };
  $("#mvKey", d).oninput = sync;
  $("#mvOpen", d).onclick = () => { const k = $("#mvKey", d).value.trim(); if (!k) return toast("Paste the output key.", true); window.open(urlFor(k), "_blank"); };
  $("#mvCopy", d).onclick = () => { navigator.clipboard?.writeText($("#mvUrl", d).value).then(() => toast("Address copied."), () => {}); };
  $("#mvDClose", d).onclick = () => d.close(); d.addEventListener("close", () => d.remove());
}
// A source set to play muted takes the sound off the preview when it carries it.
function applyMute(s) {
  const w = winOf(s); if (!w) return;
  const i = (S.pv.sources || []).findIndex(x => same(x, w)); if (i < 0) return;
  const a = Number.isInteger(S.pv.audio) ? S.pv.audio : 0;
  if (s.muted && (a === i || LAYOUTS[S.pv.layout]?.slots <= 1)) S.pv.audio = -1;
  else if (!s.muted && a === -1) S.pv.audio = i;
}
function pickSource(i) {
  const s = S.sources[i]; if (!s) return;
  const n0 = LAYOUTS[S.pv.layout]?.slots || 0, w = winOf(s);
  // (a full-screen source, or one picked with no split in preview, goes up on its own)
  if (s.scene && (n0 <= 1 || !w)) { S.pv = structuredClone(s.scene); S.slot = 0; }
  else if (w) {
    if (S.pv.layout === "graphic") S.pv = { layout: "full", sources: [], label: "" };
    const n = Math.max(1, LAYOUTS[S.pv.layout].slots);
    S.pv.sources = (S.pv.sources || []).slice(0, n);
    S.pv.sources[S.slot] = structuredClone(w);
    for (let k = 0; k < S.slot; k++) S.pv.sources[k] ||= { kind: "continuity" };
    if (S.slot === 0) { S.pv.label = s.name; if (s.lower) S.pv.lower = s.lower; }
    if (n === 1) S.pv.audio = s.muted ? -1 : 0;
    else if (s.muted && (Number.isInteger(S.pv.audio) ? S.pv.audio : 0) === S.slot) S.pv.audio = -1;
    S.slot = Math.min(n - 1, S.slot + (n > 1 ? 1 : 0));
  }
  updatePreview();
}
// Split with what is on air: the on-air picture keeps the main window and its sound; the preview's
// main source (or the running order) goes in the box. Then TAKE.
function splitWithAir(layout) {
  const add = S.pv.layout !== "graphic" ? S.pv.sources?.[0] : S.sources.find(s => s.scene && JSON.stringify(s.scene.graphic) === JSON.stringify(S.pv.graphic))?.win;
  S.pv = splitScene(onAirScene(), add, layout); S.slot = 1; updatePreview();
  toast(add ? "Split in preview: on air in the main window. TAKE to put it on air." : "Split in preview. Click a source for the box, then TAKE.");
}
function updatePreview() {
  S.preview?.setScene(S.pv.sources?.length || S.pv.graphic ? S.pv : null);
  const n = LAYOUTS[S.pv.layout]?.slots || 0;
  $(".layouts").innerHTML = Object.entries(LAYOUTS).map(([k, l]) => `<button class="btn sm ${S.pv.layout === k ? "on" : ""}" data-layout="${k}">${l.name}</button>`).join("");
  $(".slots").innerHTML = n > 1 ? `<span class="muted">Next source goes to:</span>${Array.from({ length: n }, (_, i) => `<button class="btn sm ${S.slot === i ? "sel" : ""}" data-slot="${i}">${i === 0 ? "Main" : `Box ${digits(i + 1)}`}</button>`).join("")}` : "";
  // Each window of the layout: its source, which window carries the sound, a swap and a clear.
  const pickable = S.sources.filter(s => winOf(s)), keyOf = src => { const m = pickable.find(s => JSON.stringify(winOf(s)) === JSON.stringify(src)); return m ? m.key : src?.kind === "continuity" ? "continuity" : ""; };
  const aud = Number.isInteger(S.pv.audio) ? S.pv.audio : 0;
  $(".windows").innerHTML = n > 1 ? `<h3>Windows</h3>${Array.from({ length: n }, (_, i) => { const src = S.pv.sources?.[i] || { kind: "continuity" }; return `<div class="win-row"><b>${i === 0 ? "Main" : `Box ${digits(i + 1)}`}</b>
      <select data-win="${i}"><option value="continuity" ${keyOf(src) === "continuity" ? "selected" : ""}>Running order</option>${pickable.filter(s => winOf(s).kind !== "continuity").map(s => `<option value="${esc(s.key)}" ${keyOf(src) === s.key ? "selected" : ""} data-no-tr>${esc(s.name)}</option>`).join("")}</select>
      <label class="chk"><input type="radio" name="winAudio" data-wa="${i}" ${aud === i ? "checked" : ""}> Sound</label>
      ${i ? `<button class="btn sm" type="button" data-wup="${i}" title="Swap with the window above">▲</button>` : ""}<button class="btn sm" type="button" data-wclr="${i}">Clear</button></div>`; }).join("")}<div class="row" style="margin-top:6px"><label class="chk inl"><input type="radio" name="winAudio" data-wa="-1" ${aud === -1 ? "checked" : ""}> No sound (every window muted)</label></div>`
    : n === 1 && S.pv.sources?.length ? `<div class="row" style="margin-top:6px"><span class="muted">Sound:</span><label class="chk inl"><input type="radio" name="winAudio" data-wa="0" ${aud !== -1 ? "checked" : ""}> On air</label><label class="chk inl"><input type="radio" name="winAudio" data-wa="-1" ${aud === -1 ? "checked" : ""}> Muted (plays silent)</label></div>` : "";
  $$("[data-win]").forEach(sel => sel.onchange = () => { const i = Number(sel.dataset.win), s = pickable.find(x => x.key === sel.value); S.pv.sources = [...(S.pv.sources || [])]; for (let k = 0; k <= i; k++) S.pv.sources[k] ||= { kind: "continuity" }; S.pv.sources[i] = s ? structuredClone(winOf(s)) : { kind: "continuity" }; updatePreview(); });
  $$("[data-wa]").forEach(r => r.onchange = () => { S.pv.audio = Number(r.dataset.wa); updatePreview(); });
  $$("[data-wup]").forEach(b => b.onclick = () => { const i = Number(b.dataset.wup), L = S.pv.sources; [L[i - 1], L[i]] = [L[i] || { kind: "continuity" }, L[i - 1] || { kind: "continuity" }]; if (S.pv.audio === i) S.pv.audio = i - 1; else if (S.pv.audio === i - 1) S.pv.audio = i; updatePreview(); });
  $$("[data-wclr]").forEach(b => b.onclick = () => { S.pv.sources[Number(b.dataset.wclr)] = { kind: "continuity" }; updatePreview(); });
  $$("[data-layout]").forEach(b => b.onclick = () => setLayout(b.dataset.layout));
  $$("[data-slot]").forEach(b => b.onclick = () => { S.slot = Number(b.dataset.slot); updatePreview(); });
  $("#pvLabel").textContent = S.pv.label || "";
  drawSources();
}
function setLayout(k) {
  S.pv.layout = k;
  if (k === "graphic") { S.pv.sources = []; S.pv.graphic ||= { kind: "headlines" }; }
  else { S.pv.graphic = k === "lband" ? { kind: "lband", text: S.pv.label || "", lines: [] } : null; const n = LAYOUTS[k].slots; S.pv.sources = (S.pv.sources || []).slice(0, n); if (!S.pv.sources.length) S.pv.sources = [{ kind: "continuity" }]; }
  S.slot = Math.min(S.slot, Math.max(0, LAYOUTS[k].slots - 1)); updatePreview();
}
async function take() {
  if (!S.pv.sources?.length && !S.pv.graphic) return toast("Put something in preview first.", true);
  const scene = { ...S.pv, label: S.pv.label || "PCR" };
  await cmd("take", { scene });
}

/* ---------- the Producer Agent's suggestions (only suggestions: PV loads one into preview) ---------- */
async function loadSuggest() {
  let d; try { d = await api(`/api/admin/tv/agent/suggest?ch=${ch}`); } catch { return; }
  const box = $("#agSug"); if (!box) return;
  box.hidden = !d.on; if (!d.on) return;
  S.sug = d;
  const at = t => digits(istClock(Date.parse(t), false));
  $("#agSugBody").innerHTML = `${d.breaking ? `<p class="ag-sug-alert"><span class="tag amber">BREAKING WAITING</span> ${digits(d.breaking)} for the owner's approval</p>` : ""}
    ${d.asks ? `<p class="muted" style="margin:0 0 6px;font-size:12px">${digits(d.asks)} question(s) wait for the owner: those stories stay off air.</p>` : ""}
    ${d.note ? `<p class="muted" style="margin:0 0 6px;font-size:12px" data-no-tr>${esc(d.note)}</p>` : ""}
    <ul class="ag-sug-list">${d.stories.map((x, i) => `<li><span>${x.tier === "lead" ? `<span class="tag red">LEAD</span> ` : ""}<b data-no-tr>${esc(x.title)}</b><small class="muted" data-no-tr>${esc(x.why)}</small></span><button class="btn sm green" type="button" data-sgs="${i}">PV</button></li>`).join("") || `<li class="muted">No story to suggest now.</li>`}
    ${d.videos.map((v, i) => `<li><span><span class="tag">YOUTUBE ${at(v.at)}</span> <b data-no-tr>${esc(v.title)}</b><small class="muted">in Amy's wheel</small></span><button class="btn sm green" type="button" data-sgv="${i}">PV</button></li>`).join("")}</ul>`;
  $$("[data-sgs]").forEach(b => b.onclick = () => { const x = S.sug.stories[Number(b.dataset.sgs)]; if (!x) return; S.pv = avoScene(x.story); S.slot = 0; updatePreview(); toast("In preview. TAKE to put it on air."); });
  $$("[data-sgv]").forEach(b => b.onclick = () => { const v = S.sug.videos[Number(b.dataset.sgv)]; if (!v) return; S.pv = { layout: "full", sources: [{ kind: "yt", id: v.id, title: v.title }], label: v.title }; S.slot = 0; updatePreview(); toast("In preview. TAKE to put it on air."); });
}

/* ---------- the right side: rundown, graphics, delay ---------- */
function drawAutopilot(c) {
  const b = $("#apSwitch"); if (!b) return; const on = autopilotOn(c);
  b.classList.toggle("on", on);
  $("#apState").textContent = on ? "ON: the channel runs itself" : c.standby?.on ? "OFF: standby on air" : c.rundown && c.mode === "auto" ? `OFF: rundown "${c.rundown.title || ""}" on air` : "OFF: a PCR take is on air";
  b.title = on ? "To go off autopilot, take a scene or put a rundown on air." : "Back to the channel's own running order";
}
function drawState() {
  const c = S.ctl; if (!c) return;
  drawAutopilot(c);
  $("#mode").innerHTML = c.standby?.on ? `<span class="tag amber">STANDBY${c.standby.auto ? " (auto)" : ""}</span>` : c.mode === "manual" ? `<span class="tag red">PCR</span>` : c.rundown ? `<span class="tag green">RUNDOWN${c.rundown.auto ? "" : " · manual"}</span>` : `<span class="tag">RUNNING ORDER</span>`;
  $(".trans").innerHTML = Object.entries(TRANSITIONS).map(([k, n]) => `<button class="btn sm ${c.transition?.type === k ? "on" : ""}" data-tr="${k}">${n}</button>`).join("");
  $$("[data-tr]").forEach(b => b.onclick = () => cmd("transition", { type: b.dataset.tr, ms: b.dataset.tr === "cut" ? 0 : b.dataset.tr === "stinger" ? 1200 : b.dataset.tr === "wipe" ? 700 : 600 }));
  $(".layers").innerHTML = Object.entries(LAYER_NAMES).map(([k, n]) => `<button class="btn sm ${c.layers?.[k] ? "on" : ""}" data-layer="${k}">${n}</button>`).join("");
  $$("[data-layer]").forEach(b => b.onclick = () => cmd("layers", { [b.dataset.layer]: !c.layers?.[b.dataset.layer] }));
  const looksEl = $(".looks");
  if (looksEl) {
    looksEl.innerHTML = `<button class="btn sm ${!c.look ? "on" : ""}" data-look="">As built</button>` +
      Object.entries(LOOKS).map(([k, l]) => `<button class="btn sm ${c.look === k ? "on" : ""}" data-look="${k}">${esc(l.label)}</button>`).join("");
    $$("[data-look]").forEach(b => b.onclick = () => cmd("look", { look: b.dataset.look || null }));
  }
  $("#delay").value = String(c.delay || 0);
  $("#standby").classList.toggle("on", !!c.standby?.on);
  const fz = $("#freeze"); if (fz) { fz.classList.toggle("on", !!c.freeze?.on); fz.classList.toggle("red", !!c.freeze?.on); fz.textContent = c.freeze?.on ? "Release freeze" : "Freeze"; }
  $("#lowerNow").innerHTML = c.lower ? `On air: <b data-no-tr>${esc(c.lower.name)}</b>${c.lower.auto ? " <span class='muted'>(auto)</span>" : ""}` : "";
  { const ab = $("#lowerAuto"); if (ab) ab.classList.toggle("on", c.autoLower !== false); }
  $("#breakNow").innerHTML = c.breaking && Date.now() - Date.parse(c.breaking.at) < 90e3 ? `<span class="tag red">BREAKING</span> <span data-no-tr>${esc(c.breaking.text)}</span>` : "";
  const r = c.rundown;
  $("#rdTitle").innerHTML = r ? `<b data-no-tr>${esc(r.title)}</b>` : `<span class="muted">No rundown running. The channel plays its running order.</span>`;
  $("#rdAuto").classList.toggle("on", !!r?.auto); $("#rdAuto").disabled = !r;
  ["#rdPrev", "#rdNext", "#rdSkip", "#rdStop"].forEach(s => { $(s).disabled = !r; });
  $(".rdlist").innerHTML = r ? r.items.map((it, i) => `<div class="rdi ${i === r.index && c.mode === "auto" ? "now" : ""} ${i === r.index + 1 ? "next" : ""} ${it.skipped ? "skipped" : ""}"><span class="t">${digits(i + 1)}</span><span data-no-tr>${esc(it.title || it.type)}</span><span class="row"><span class="t">${digits(fmt(it.dur))}</span><button class="btn sm" data-goto="${i}" title="Go to this item">▶</button><button class="btn sm" data-pv="${i}" title="Load in preview">PV</button></span></div>`).join("") : "";
  $$("[data-goto]").forEach(b => b.onclick = () => cmd("rundown.goto", { index: Number(b.dataset.goto) }));
  $$("[data-pv]").forEach(b => b.onclick = () => { S.pv = structuredClone(r.items[Number(b.dataset.pv)].scene); S.slot = 0; updatePreview(); });
  drawSources();
}
function tickClock() {
  const c = S.ctl, r = c?.rundown, el = $(".countdown");
  if (r && c.mode === "auto" && r.items[r.index]) {
    const end = (r.pausedAt ? r.pausedAt : Date.now() + S.skew) - r.itemStartedAt, left = r.items[r.index].dur - end / 1000;
    el.textContent = `${left < 0 ? "+" : ""}${digits(fmt(left))}`; el.className = `countdown ${left < 0 ? "out" : left < 10 ? "warn" : ""}`;
    const rest = r.items.slice(r.index + 1).reduce((a, x) => a + (x.skipped ? 0 : x.dur), 0) + Math.max(0, left);
    $("#rdLeft").textContent = `Show ends ${digits(istClock(Date.now() + rest * 1000, false))} · ${digits(fmt(rest))} left`;
  } else if (c?.mode === "manual" && c.program?.takenAt) { el.textContent = digits(fmt((Date.now() + S.skew - c.program.takenAt) / 1000)); el.className = "countdown"; $("#rdLeft").textContent = "PCR on air · AUTO goes back to the rundown"; }
  else { el.textContent = "—"; el.className = "countdown"; $("#rdLeft").textContent = ""; }
}
async function pollHealth() {
  try {
    const d = await api(`/api/ctl/${ch}/state`); S.health = d.health || {}; S.skew = d.serverTime - Date.now();
    if (!S.ctl) { S.ctl = d.state; drawState(); }
    const outs = Object.entries(S.health).filter(([, h]) => h.role === "output"), t = d.serverTime;
    $(".health").innerHTML = outs.length ? outs.map(([id, h]) => { const age = (t - h.seen) / 1000, bad = age > 30 || h.stalledFor >= 10;
      return `<div><span>${esc(id)}</span><span class="tag ${bad ? "red" : "green"}">${age > 30 ? `silent ${digits(Math.round(age))}s` : h.stalledFor >= 10 ? `stalled ${digits(h.stalledFor)}s` : "OK"}</span></div>`; }).join("") : `<p class="muted">No output is connected. Open the output page in OBS (control room → TV channels).</p>`;
    const viewers = Object.values(S.health).filter(h => h.role === "viewer" && t - h.seen < 60000).length;
    $("#viewers").textContent = viewers ? digits(viewers) : "";
    S.ops = d.operators || []; S.desk = d.desk || null; renderPresence();
  } catch { /* offline: try again */ }
}
// Who else is at the desk, and who is driving. The desk is advisory: it warns against two people
// cutting at once, it does not block anyone.
function renderPresence() {
  const el = $("#presence"); if (!el || !me) return;
  const ops = S.ops || [], desk = S.desk;
  if (!ops.length) { el.innerHTML = ""; return; }
  const names = ops.map(o => o.who === me.who ? "you" : o.name).join(", ");
  const mine = desk && desk.who === me.who;
  let html = `<span class="pr-ops" title="${esc(names)}">👥 ${digits(ops.length)}</span>`;
  if (desk) html += `<span class="pr-desk ${mine ? "mine" : ""}">🎛 ${mine ? "you have the desk" : esc(desk.name) + " is driving"}</span>`;
  if (ops.length > 1 || desk) html += mine
    ? `<button class="btn sm" id="deskBtn" type="button">Release</button>`
    : `<button class="btn sm" id="deskBtn" type="button">Take the desk</button>`;
  el.innerHTML = html;
  const b = $("#deskBtn"); if (b) b.onclick = () => cmd("desk", { ...me, [desk && desk.who === me.who ? "release" : "take"]: true }, true).then(() => pollHealth());
}
async function loadGuests() {
  let g = []; try { g = (await api(`/api/admin/studio/live?channel=${ch}`)).guests || []; } catch { /* none */ }
  if (JSON.stringify(g) === JSON.stringify(S.D.guests)) return;
  S.D.guests = g; buildSources(); drawSources();
}
// The grid's sources again (new uploads, new AVO stories, lives going live), every minute.
async function reloadSources() { const g = S.D.guests; const D = await loadSourceData(ch); S.D = { ...D, guests: g }; buildSources(); drawSources(); }

/* ---------- inputs and macros ---------- */
function inputsDialog() {
  const d = document.createElement("dialog");
  const row = x => `<div class="src-row"><select data-k="kind">${["yt", "fb", "vdo", "hls", "whep", "image"].map(k => `<option value="${k}" ${x.kind === k ? "selected" : ""}>${{ hls: "HLS stream (.m3u8)", whep: "WebRTC (WHEP)", vdo: "VDO.Ninja view link", yt: "YouTube live or video link", fb: "Facebook Live link", image: "Picture" }[k]}</option>`).join("")}</select><input data-k="url" value="${esc(x.url || "")}" placeholder="https://…"><input class="full" data-k="name" value="${esc(x.name || "")}" placeholder="Name (e.g. Studio camera, Reporter Howrah)"><button class="btn sm red" type="button" data-inrm title="Remove this input">Remove</button></div>`;
  d.innerHTML = `<div class="stack"><h3>Live inputs</h3><p class="muted">Streams the PCR can cut to: the studio's own stream from OBS through the media server (HLS or WHEP), VDO.Ninja view links, YouTube lives, pictures.</p><details class="in-guide"><summary>How to bring a live source in by its link</summary>
    <ol><li>YouTube live: open the live on YouTube, press Share and copy the link. Choose “YouTube live or video link” and paste it.</li><li>Facebook Live: open the live post, press ⋯ then Copy link. The video must be public. Choose “Facebook Live link” and paste it.</li><li>A reporter's phone (VDO.Ninja, free): on the phone open the first address below and allow the camera. Here, choose “VDO.Ninja view link” and paste the second.<br><code data-no-tr>https://vdo.ninja/?push=rashtrix1</code><br><code data-no-tr>https://vdo.ninja/?view=rashtrix1&amp;solo</code></li><li>The studio's OBS: stream from OBS to the media server, then paste its HLS address (ending .m3u8) or its WebRTC (WHEP) address.</li><li>A picture: paste an https picture address, or an uploaded one.</li><li>Give it a name and press Save. Click the source to put it in the preview, check it there, then TAKE.</li><li>In a layout with several windows, choose each window's source, and which window carries the sound, under Windows next to the layouts.</li></ol></details>
    <div class="stack" id="inl">${S.D.inputs.map(row).join("")}</div><div class="row"><button class="btn" id="inAdd">+ Add input</button><button class="btn green" id="inSave">Save</button><button class="btn" id="inClose">Close</button></div></div>`;
  document.body.append(d); d.showModal();
  $("#inAdd", d).onclick = () => $("#inl", d).insertAdjacentHTML("beforeend", row({ kind: "yt" }));
  $("#inl", d).addEventListener("click", e => { const b = e.target.closest("[data-inrm]"); if (b) b.closest(".src-row").remove(); });
  $("#inClose", d).onclick = () => d.close(); d.addEventListener("close", () => d.remove());
  $("#inSave", d).onclick = async () => {
    const inputs = $$("#inl .src-row", d).map(r => ({ kind: $("[data-k=kind]", r).value, url: $("[data-k=kind]", r).value === "yt" ? ($("[data-k=url]", r).value.match(/(?:v=|youtu\.be\/|live\/|shorts\/|embed\/)([\w-]{11})/)?.[1] || $("[data-k=url]", r).value.trim()) : $("[data-k=url]", r).value.trim(), name: $("[data-k=name]", r).value.trim() })).filter(x => x.url);
    try { const old = S.D.inputs.map(x => x.url); S.D.inputs = (await api(`/api/admin/inputs/${ch}`, { method: "PUT", body: { inputs: inputs.map(x => ({ ...x, id: S.D.inputs.find(y => y.url === x.url)?.id })) } })).inputs; buildSources(); drawSources(); d.close(); toast(inputs.some(x => !old.includes(x.url)) ? "Inputs saved: the new ones are on the grid." : "Inputs saved."); } catch (e) { fail(e); }
  };
}
// Hardware cameras, webcams and PTZ: make a per-camera link, open it on the device (camera.html),
// and the camera joins over the network and shows on the grid. No app, no OBS.
async function cameraDialog() {
  const d = document.createElement("dialog"); document.body.append(d);
  let made = null;
  const draw = async () => {
    let cams = [];
    try { cams = (await api(`/api/admin/studio/camera?channel=${ch}`)).cameras || []; } catch { /* show empty list */ }
    d.innerHTML = `<div class="stack"><h3>Add a camera</h3>
      <p class="muted">A phone, a USB webcam, or a professional camera through a USB capture dongle — live over the network, no app and no OBS. Make a link, open it in that device's browser, pick the camera and go live; it then shows on the grid. A camera that pans, tilts and zooms gets PTZ controls on its page.</p>
      <div class="row"><input id="camName" class="full" placeholder="Name on the grid (e.g. Studio Cam 1, PTZ left, Reporter Howrah)"><button class="btn green" id="camMake" type="button">Make camera link</button></div>
      <div id="camNew">${made ? `<div class="stack" style="margin:8px 0;padding:10px;border-radius:10px;box-shadow:0 0 0 1px rgba(255,255,255,.14)"><b>Link ready — open it in the browser of the device with the camera:</b><input readonly value="${esc(made)}" onclick="this.select()"><div class="row"><button class="btn sm" id="camCopy" type="button">Copy</button><button class="btn sm" id="camOpen" type="button">Open here</button></div></div>` : ""}</div>
      <h4>Cameras on ${ch === "v" ? "Rashtrix Shorts" : "Rashtrix TV"}</h4>
      <div class="clips-list">${cams.length ? cams.map(c => `<div class="clip"><span data-no-tr>${esc(c.name)}${c.live ? ` <span class="tag green">live</span>` : ` <span class="muted">${esc(c.state)}</span>`}</span><span class="row">${c.live && c.ptz ? `<button class="btn sm" data-ptz="${c.id}" title="Pan, tilt, zoom">PTZ</button>` : ""}<button class="btn sm" data-copy="${esc(c.link)}">Copy link</button><button class="btn sm" data-open="${esc(c.link)}">Open</button><button class="btn sm red" data-del="${c.id}">Remove</button></span></div>`).join("") : `<p class="muted">None yet. Make one above.</p>`}</div>
      <div class="row"><button class="btn" id="camClose" type="button">Close</button></div></div>`;
    $("#camMake", d).onclick = async () => {
      try { made = (await api(`/api/admin/studio/camera`, { method: "POST", body: { channel: ch, name: $("#camName", d).value.trim() } })).link; await draw(); toast("Camera link ready — open it on the camera's device."); } catch (e) { fail(e); }
    };
    if (made) { $("#camCopy", d).onclick = () => navigator.clipboard?.writeText(made).then(() => toast("Copied."), () => {}); $("#camOpen", d).onclick = () => window.open(made, "_blank"); }
    $$("[data-copy]", d).forEach(b => b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Copied."), () => {}));
    $$("[data-open]", d).forEach(b => b.onclick = () => window.open(b.dataset.open, "_blank"));
    $$("[data-del]", d).forEach(b => b.onclick = async () => { try { await api(`/api/admin/studio/camera/${b.dataset.del}`, { method: "DELETE" }); if (made) made = null; await draw(); } catch (e) { fail(e); } });
    $$("[data-ptz]", d).forEach(b => b.onclick = () => cameraPtzPanel(cams.find(c => c.id === b.dataset.ptz)));
    $("#camClose", d).onclick = () => d.close();
  };
  await draw(); d.showModal(); d.addEventListener("close", () => d.remove());
}
// Pan / tilt / zoom a camera from the gallery. The camera polls and applies it (src/camera.js).
function cameraPtzPanel(cam) {
  if (!cam?.ptz) return;
  const d = document.createElement("dialog"); document.body.append(d);
  const keys = ["pan", "tilt", "zoom"].filter(k => cam.ptz[k]);
  const cur = {};
  d.innerHTML = `<div class="stack"><h3>PTZ — <span data-no-tr>${esc(cam.name)}</span></h3><p class="muted">Pan, tilt and zoom the camera live; it follows within about a second.</p>
    ${keys.map(k => { const c = cam.ptz[k]; return `<label class="win-row"><b style="width:64px">${k[0].toUpperCase() + k.slice(1)}</b><input type="range" data-p="${k}" min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${k === "zoom" ? c.min : Math.round((c.min + c.max) / 2)}" style="flex:1"></label>`; }).join("")}
    <div class="row"><button class="btn" id="ptzCenter" type="button">Center</button><button class="btn" id="ptzPClose" type="button">Close</button></div></div>`;
  d.showModal(); d.addEventListener("close", () => d.remove());
  let tmr = 0;
  const read = () => $$("[data-p]", d).forEach(r => cur[r.dataset.p] = Number(r.value));
  const send = () => { clearTimeout(tmr); tmr = setTimeout(() => api(`/api/admin/studio/camera/${cam.id}/ptz`, { method: "POST", body: cur }).catch(() => {}), 140); };
  $$("[data-p]", d).forEach(r => r.oninput = () => { read(); send(); });
  read();
  $("#ptzCenter", d).onclick = () => { $$("[data-p]", d).forEach(r => r.value = r.dataset.p === "zoom" ? r.min : Math.round((Number(r.min) + Number(r.max)) / 2)); read(); send(); };
  $("#ptzPClose", d).onclick = () => d.close();
}
function drawMacros() {
  $(".macros").innerHTML = S.macros.filter(m => m.channel === ch).map(m => `<button class="btn sm" data-macro="${m.id}" title="${esc(m.actions.map(a => a.cmd).join(" → "))}">${esc(m.title)}${m.hotkey ? ` <kbd>${esc(m.hotkey)}</kbd>` : ""}</button>`).join("") + `<button class="btn sm" id="macroNew">+ Macro</button>`;
  $$("[data-macro]").forEach(b => b.onclick = () => cmd("macro", { id: b.dataset.macro }));
  $("#macroNew").onclick = macroDialog;
}
function macroDialog() {
  const d = document.createElement("dialog");
  d.innerHTML = `<div class="stack"><h3>New macro</h3><p class="muted">One button (or key) that does several things in order.</p><div class="grid2"><label>Name<input id="mT" placeholder="e.g. Ad break out"></label><label>Key (optional, e.g. F2, Shift+A)<input id="mK"></label></div>
    <div id="mSteps" class="stack"></div><div class="row"><select id="mAdd">${Object.entries(MACRO_STEPS).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select><button class="btn" id="mAddB">+ Step</button></div>
    <div class="row"><button class="btn green" id="mSave">Save</button><button class="btn" id="mClose">Close</button></div>
    <h4>Macros</h4><div class="clips-list">${S.macros.filter(m => m.channel === ch).map(m => `<div class="clip"><span>${esc(m.title)}</span><button class="btn sm" data-mdel="${m.id}">Delete</button></div>`).join("") || `<p class="muted">None yet.</p>`}</div></div>`;
  document.body.append(d); d.showModal();
  const steps = [];
  const draw = () => { $("#mSteps", d).innerHTML = steps.map((k, i) => `<div class="clip"><span>${digits(i + 1)}. ${MACRO_STEPS[k]}</span><button class="btn sm" data-rm="${i}">✕</button></div>`).join(""); $$("[data-rm]", d).forEach(b => b.onclick = () => { steps.splice(Number(b.dataset.rm), 1); draw(); }); };
  $("#mAddB", d).onclick = () => { steps.push($("#mAdd", d).value); draw(); };
  $("#mClose", d).onclick = () => d.close(); d.addEventListener("close", () => d.remove());
  $("#mSave", d).onclick = async () => { if (!steps.length) return toast("Add a step.", true); try { await api("/api/admin/macros", { method: "POST", body: { title: $("#mT", d).value || "Macro", hotkey: $("#mK", d).value.trim(), channel: ch, actions: steps.map(stepToCmd) } }); S.macros = (await api("/api/admin/macros")).macros; drawMacros(); d.close(); } catch (e) { fail(e); } };
  $$("[data-mdel]", d).forEach(b => b.onclick = async () => { await api(`/api/admin/macros/${b.dataset.mdel}`, { method: "DELETE" }).catch(fail); S.macros = (await api("/api/admin/macros")).macros; drawMacros(); d.close(); });
}
async function companionDialog() {
  const d = document.createElement("dialog"); document.body.append(d);
  const draw = async (make = false) => {
    const t = await api("/api/admin/companion", { method: make ? "POST" : "GET" }).catch(e => ({ error: e.message }));
    const base = t.token ? `${t.base}${ch}/ACTION?token=${t.token}` : "";
    d.innerHTML = `<div class="stack"><h3>Bitfocus Companion and Stream Deck</h3><p class="muted">In Companion, add the “Generic HTTP” connection and make each button send a GET request to the address below, with ACTION replaced by one of: take, auto, next, prev, skip, dump, standby, standby-off, freeze, unfreeze, cut, mix, wipe, stinger, breaking-clear, lower-clear, ticker-on, ticker-off, bug-on, bug-off, ad-on, ad-off, delay-0 … delay-10, macro-&lt;id&gt;. Keep the address private.</p>
      ${base ? `<input readonly value="${esc(base)}" onclick="this.select()">` : `<p>No token yet.</p>`}
      <p class="muted">Macro ids: ${S.macros.filter(m => m.channel === ch).map(m => `${esc(m.title)} = <code>${m.id}</code>`).join(", ") || "none"}</p>
      <div class="row"><button class="btn" id="cNew">${base ? "Make a new token (the old one stops)" : "Make a token"}</button><button class="btn" id="cClose">Close</button></div></div>`;
    $("#cNew", d).onclick = () => draw(true); $("#cClose", d).onclick = () => d.close();
  };
  await draw(); d.showModal(); d.addEventListener("close", () => d.remove());
}

// Back up, restore or copy a channel's Live inputs and macros. Reuses the staff endpoints; the
// running order, graphics and what is on air are never touched.
async function channelSetupDialog() {
  const d = document.createElement("dialog"); document.body.append(d);
  const other = ch === "h" ? "v" : "h", otherName = other === "v" ? "Rashtrix Shorts" : "Rashtrix TV";
  d.innerHTML = `<div class="stack"><h3>Channel setup — back up, restore, copy</h3>
    <p class="muted">This channel's Live inputs and macros. Export a backup, restore one, or copy them to ${otherName}. The running order, graphics and what is on air are not touched.</p>
    <div class="row"><button class="btn" id="suExport" type="button">⬇ Export backup (.json)</button><button class="btn" id="suImport" type="button">⬆ Restore from a backup…</button></div>
    <div class="row"><button class="btn" id="suCopy" type="button">Copy inputs + macros to ${otherName}</button></div>
    <input type="file" id="suFile" accept="application/json" hidden>
    <div class="row"><button class="btn" id="suClose" type="button">Close</button></div></div>`;
  d.showModal(); d.addEventListener("close", () => d.remove());
  const gather = async c => ({ app: "rashtrix", kind: "channel-setup", channel: c, savedAt: new Date().toISOString(), inputs: (await api(`/api/admin/inputs/${c}`)).inputs || [], macros: ((await api("/api/admin/macros")).macros || []).filter(m => m.channel === c) });
  $("#suExport", d).onclick = async () => { try { const data = await gather(ch); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); a.download = `rashtrix-${ch}-setup-${data.savedAt.slice(0, 10)}.json`; a.click(); toast("Backup downloaded."); } catch (e) { fail(e); } };
  $("#suImport", d).onclick = () => $("#suFile", d).click();
  $("#suFile", d).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const data = JSON.parse(await f.text()); if (data.kind !== "channel-setup") throw new Error("That file is not a channel-setup backup."); await applySetup(ch, data); buildSources(); drawSources(); toast("Restored — inputs replaced, macros added."); d.close(); } catch (err) { fail(err.message || "Could not read that backup."); } };
  $("#suCopy", d).onclick = async () => { if (!confirm(`Copy this channel's inputs and macros to ${otherName}? Its inputs are replaced; macros are added.`)) return; try { await applySetup(other, await gather(ch)); toast(`Copied to ${otherName}.`); } catch (e) { fail(e); } };
  $("#suClose", d).onclick = () => d.close();
}
async function applySetup(target, data) {
  if (Array.isArray(data.inputs)) await api(`/api/admin/inputs/${target}`, { method: "PUT", body: { inputs: data.inputs.map(x => ({ kind: x.kind, url: x.url, name: x.name })) } });
  for (const m of (data.macros || [])) await api("/api/admin/macros", { method: "POST", body: { title: m.title, hotkey: "", channel: target, actions: m.actions || [], sort: m.sort || 0 } }).catch(() => {});
}

/* ---------- voice control (Web Speech API, Chrome/Edge; the operator's own voice) ---------- */
const NUMWORD = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", won: "1", to: "2", too: "2", for: "4" };
const normNums = s => s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|won|to|too|for)\b/g, w => NUMWORD[w]);
function toggleVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast("Voice commands need Chrome or Edge.", true);
  if (rec) return stopVoice();
  rec = new SR(); rec.lang = "en-IN"; rec.continuous = true; rec.interimResults = false;
  rec.onresult = e => voiceCmd(e.results[e.results.length - 1][0].transcript.trim().toLowerCase());
  rec.onend = () => { if (rec) { try { rec.start(); } catch { /* already going */ } } };
  rec.onerror = ev => { if (["not-allowed", "service-not-allowed"].includes(ev.error)) { toast("Microphone is blocked for this page.", true); stopVoice(); } };
  try { rec.start(); $("#voiceBtn").classList.add("on"); toast("Voice on — say: take, auto, next, cut, mix, breaking clear, preview camera one…"); } catch { rec = null; }
}
function stopVoice() { const r = rec; rec = null; try { r?.stop(); } catch { /* done */ } $("#voiceBtn")?.classList.remove("on"); toast("Voice off."); }
// Find a grid source by a spoken name ("camera one" → a source whose name has "camera" and "1").
function matchSource(q) {
  q = normNums(q).trim(); if (!q) return -1;
  let i = S.sources.findIndex(s => (s.name || "").toLowerCase().includes(q));
  if (i >= 0) return i;
  const words = q.split(/\s+/).filter(w => w.length > 2 || /\d/.test(w));
  return S.sources.findIndex(s => { const n = (s.name || "").toLowerCase(); return words.length && words.every(w => n.includes(w)); });
}
function voiceCmd(t) {
  const has = (...w) => w.some(x => t.includes(x));
  let did = "";
  if (t.startsWith("preview ") || t.startsWith("load ")) { const i = matchSource(t.replace(/^(preview|load)\s+/, "")); if (i >= 0) { pickSource(i); did = `Preview: ${S.sources[i].name}`; } else did = "(source not found)"; }
  else if (has("take", "cut to air", "on air")) { take(); did = "TAKE"; }
  else if (has("auto", "resume")) { cmd("auto"); did = "AUTO"; }
  else if (has("next")) { cmd("rundown.next"); did = "Next"; }
  else if (has("previous", "go back")) { cmd("rundown.prev"); did = "Previous"; }
  else if (has("skip")) { cmd("rundown.skip"); did = "Skip"; }
  else if (has("dissolve", "mix")) { cmd("transition", { type: "mix", ms: 600 }); did = "Mix"; }
  else if (has("wipe")) { cmd("transition", { type: "wipe", ms: 700 }); did = "Wipe"; }
  else if (has("stinger")) { cmd("transition", { type: "stinger", ms: 1200 }); did = "Stinger"; }
  else if (has("hard cut", "cut")) { cmd("transition", { type: "cut", ms: 0 }); did = "Cut"; }
  else if (has("clear breaking")) { cmd("breaking", {}); did = "Breaking cleared"; }
  else if (has("clear lower", "clear name", "clear strap")) { cmd("lower", {}); did = "Lower cleared"; }
  else if (has("unfreeze")) { cmd("freeze", { on: false }); did = "Unfreeze"; }
  else if (has("freeze")) { cmd("freeze", { on: true }); did = "Freeze"; }
  else if (has("standby")) { cmd("standby", { on: true }); did = "Standby"; }
  else if (has("multiview", "video wall")) { wall ? closeWall() : openWall(); did = "Multiview"; }
  if (did) toast(`🎤 ${did}`);
}

/* ---------- keyboard ---------- */
function keyName(e) { return `${e.ctrlKey ? "Ctrl+" : ""}${e.altKey ? "Alt+" : ""}${e.shiftKey ? "Shift+" : ""}${e.key.length === 1 ? e.key.toUpperCase() : e.key}`; }
function onKey(e) {
  if (e.target.closest("input, textarea, select, dialog")) return;
  const k = keyName(e);
  const m = S.macros.find(x => x.channel === ch && x.hotkey && x.hotkey.toLowerCase() === k.toLowerCase());
  if (m) { e.preventDefault(); return cmd("macro", { id: m.id }); }
  const map = {
    " ": take, Enter: () => cmd("auto"), N: () => cmd("rundown.next"), B: () => cmd("rundown.prev"), K: () => cmd("rundown.skip"),
    X: () => cmd("transition", { type: "cut", ms: 0 }), M: () => cmd("transition", { type: "mix", ms: 600 }), W: () => cmd("transition", { type: "wipe", ms: 700 }), G: () => cmd("transition", { type: "stinger", ms: 1200 }),
    "Shift+D": () => dump(), "Shift+S": () => cmd("standby", { on: !S.ctl?.standby?.on }), "Shift+F": () => cmd("freeze", { on: !S.ctl?.freeze?.on }), L: () => $("#lowerShow").click(), "Shift+L": () => cmd("lower", {}),
    V: () => (wall ? closeWall() : openWall()),
    Escape: () => { if (wall) return closeWall(); S.pv = { layout: "full", sources: [], label: "" }; S.slot = 0; updatePreview(); }
  };
  const f = map[e.key === " " ? " " : k];
  if (f) { e.preventDefault(); return f(); }
  if (/^[1-9]$/.test(e.key) && !e.shiftKey) { e.preventDefault(); return pickSource(Number(e.key) - 1); }
  if (/^Shift\+[1-9]$/.test(k) || /^[!@#$%^&*(]$/.test(e.key)) { const i = "!@#$%^&*(".indexOf(e.key); const idx = i >= 0 ? i : Number(k.slice(-1)) - 1; const L = Object.keys(LAYOUTS)[idx]; if (L) { e.preventDefault(); setLayout(L); } }
}
async function dump() { await cmd("dump"); toast("DUMP: the outputs threw away the delayed picture. The standby slate is up; press AUTO or TAKE to go back.", false); }

/* ---------- start ---------- */
(async () => {
  const user = await shell(ch === "h" ? "PCR · Rashtrix TV" : "PCR · Rashtrix Shorts");
  if (!user) return;
  me = { who: (sessionStorage.rxWho || (sessionStorage.rxWho = Math.random().toString(36).slice(2, 10))), name: user.name || (user.email || "").split("@")[0] || "Operator" };
  $("main").innerHTML = `<div class="pcr ${ch === "v" ? "vert" : ""}"><section>
    <div class="status-strip" style="margin-bottom:8px"><a class="btn sm" href="?ch=${ch === "h" ? "v" : "h"}">Switch to ${ch === "h" ? "Rashtrix Shorts" : "Rashtrix TV"}</a><span id="mode"></span><span class="muted">App viewers on the control link: <b id="viewers"></b></span><span id="presence" class="presence"></span><span class="spacer" style="flex:1"></span><button class="btn sm" id="mvBtn" title="Live wall of every source">▦ Multiview</button><button class="btn sm" id="camBtn" title="Phone, webcam or PTZ camera over the network">📷 Add camera</button><button class="btn sm" id="voiceBtn" title="Voice commands (Chrome/Edge): take, auto, next, cut, preview camera one…">🎤 Voice</button><button class="btn sm" id="setupBtn" title="Back up, restore or copy this channel's inputs and macros">⚙ Setup</button><button class="btn sm" id="inputsBtn">Live inputs</button><button class="btn sm" id="compBtn">Companion</button><a class="btn sm" href="/tv.html?ch=${ch}" target="_blank" title="Needs the output key">Output page</a></div>
    <div class="monitors"><div class="mon pv"><header><span>PREVIEW</span><span id="pvLabel" data-no-tr></span></header><div class="host" id="pvHost" data-no-tr></div></div>
      <div class="mon pg"><header><span>PROGRAM</span><span>before delay</span></header><div class="host" id="pgHost" data-no-tr></div></div></div>
    <div class="switcher"><div class="stack">
      <div class="panel" data-open><h2>Sources <small class="muted">(1–9)</small></h2><div class="row src-tools"><button class="btn sm green" id="srcAdd" type="button">+ Add sources</button><button class="btn sm" id="srcInputs" type="button">+ Live input</button><button class="btn sm" id="srcEdit" type="button" title="Show ✕ on each source to take it off the grid">Remove sources</button><button class="btn sm red" id="srcClear" type="button">Clear grid</button><span class="muted" style="font-size:12px">🔊 / 🔇 on a source: its sound on air, or muted</span></div><div class="sources"></div></div>
      <div class="panel"><h2>Layout <small class="muted">(Shift+1–9)</small></h2><div class="row split-air"><span class="muted">Split with what is on air:</span><button class="btn sm" type="button" data-split="2up">Two up</button><button class="btn sm" type="button" data-split="pip">Picture in picture</button><button class="btn sm" type="button" data-split="1big2">One big, two small</button><button class="btn sm" type="button" data-split="lband">L-band</button></div><div class="layouts"></div><div class="slots" style="margin-top:6px"></div><div class="windows"></div></div>
      <div class="panel"><h2>Transition <small class="muted">(X M W G)</small></h2><div class="trans"></div></div>
      <div class="panel"><h2>Graphics</h2><div class="layers"></div>
        <div class="row" style="margin-top:8px"><input id="lowerName" placeholder="Name strap: name" data-no-tr><input id="lowerTitle" placeholder="Title" data-no-tr><button class="btn" id="lowerShow">Show (L)</button><button class="btn" id="lowerClear">Clear</button><button class="btn sm" id="lowerAuto" title="Bring up a guest's name strap automatically when you cut to them">Auto</button><span id="lowerNow" class="muted"></span></div>
        <div class="row" style="margin-top:8px"><textarea id="ticker" rows="2" placeholder="Ticker lines (one a line). Empty = the latest headlines." data-no-tr></textarea><button class="btn" id="tickerSet">Set ticker</button></div></div>
      <div class="panel"><h2>On-air look</h2><div class="looks"></div><p class="muted" style="font-size:12px;margin:8px 0 0">Re-skins every output live. The logo, layout and content stay.</p></div>
      <div class="panel"><h2>Macros</h2><div class="macros row"></div></div>
    </div><div class="tbar"><button class="btn red take" id="take" data-cmd="take">TAKE</button><button class="btn green auto" id="auto" data-cmd="auto">AUTO</button><p class="muted" style="max-width:150px;font-size:12px">TAKE puts preview on air. AUTO goes back to the rundown (or the running order).</p></div></div>
  </section><aside class="side">
    <div class="panel ap-panel"><button class="ap-switch" id="apSwitch" type="button"><i></i><span><b>AUTOPILOT</b><small id="apState">…</small></span></button></div>
    <div class="panel ag-sug" id="agSug" hidden data-open><h2><img class="amy-av" src="/brand/amy.svg" alt="" width="28" height="28"> Amy suggests <small class="muted">(load into preview, then TAKE)</small></h2><div id="agSugBody"></div></div>
    <div class="panel" data-open><h2>Breaking</h2><div class="stack"><div id="breakNow"></div><a class="btn red" href="/breaking.html">Breaking desk</a><a class="btn" href="/livefeed.html">LiveFeed desk</a><p class="muted" style="font-size:12px;margin:0">Breaking news goes out from the Breaking desk; the lives and the live split from the LiveFeed desk.</p></div></div>
    <div class="panel" data-open><h2>Rundown</h2><div id="rdTitle"></div><div class="countdown">—</div><p class="muted" id="rdLeft" style="text-align:center;margin:0 0 6px"></p>
      <div class="row" style="margin-bottom:6px"><button class="btn sm" id="rdPrev">◀ Prev (B)</button><button class="btn sm" id="rdNext">Next ▶ (N)</button><button class="btn sm" id="rdSkip">Skip (K)</button><button class="btn sm" id="rdAuto">Auto advance</button><button class="btn sm" id="rdStop">Stop</button><a class="btn sm" href="/producer.html">Producer</a></div><div class="rdlist"></div></div>
    <div class="panel"><h2>Delay and safety</h2><div class="row"><label>Broadcast delay<select id="delay">${Array.from({ length: 11 }, (_, i) => `<option value="${i}" data-no-tr>${digits(i)} s</option>`).join("")}</select></label><button class="btn red dump" id="dump" title="Shift+D">DUMP</button><button class="btn amber" id="standby" title="Shift+S">Standby slate</button><button class="btn" id="freeze" title="Shift+F">Freeze</button></div>
      <p class="muted" style="font-size:12px">With a delay, the outputs run behind the PCR. DUMP throws away what is waiting and puts the standby slate up. If an output's source stops for 10 seconds, the standby slate goes up by itself and the newsroom gets an alert.</p></div>
    <div class="panel"><h2>Outputs</h2><div class="health"></div></div>
    <div class="panel pc-keys"><h2>Keys</h2><div class="keys"><div><kbd>Space</kbd> TAKE</div><div><kbd>Enter</kbd> AUTO</div><div><kbd>1–9</kbd> source</div><div><kbd>Shift+1–9</kbd> layout</div><div><kbd>N</kbd> next</div><div><kbd>B</kbd> previous</div><div><kbd>K</kbd> skip</div><div><kbd>X M W G</kbd> transitions</div><div><kbd>L</kbd> name strap</div><div><kbd>Shift+L</kbd> strap off</div><div><kbd>Shift+D</kbd> DUMP</div><div><kbd>Shift+S</kbd> standby</div><div><kbd>Esc</kbd> clear preview</div></div></div>
  </aside></div>`;
  S.preview = mountTV($("#pvHost"), { channel: ch, mode: "scene", scene: null, muted: true });
  S.program = mountTV($("#pgHost"), { channel: ch, mode: "program", muted: true, onState: st => { S.ctl = st; drawState(); } });
  const [D, macros] = await Promise.all([loadSourceData(ch), api("/api/admin/macros").catch(() => ({ macros: [] }))]);
  S.D = D; S.macros = macros.macros;
  buildSources(); updatePreview(); drawMacros();
  $("#take").onclick = take; $("#auto").onclick = () => cmd("auto");
  $("#apSwitch").onclick = () => { if (autopilotOn(S.ctl)) return; if (confirm("Switch AUTOPILOT on? The channel's own running order goes on air now (any rundown stops).")) cmd("autopilot", { on: true }); };
  $("#rdPrev").onclick = () => cmd("rundown.prev"); $("#rdNext").onclick = () => cmd("rundown.next"); $("#rdSkip").onclick = () => cmd("rundown.skip");
  $("#rdAuto").onclick = () => cmd("rundown.auto", { on: !S.ctl?.rundown?.auto }); $("#rdStop").onclick = () => { if (confirm("Stop the rundown? The channel goes back to its running order.")) cmd("rundown.stop"); };
  $("#lowerShow").onclick = () => { const name = $("#lowerName").value.trim() || S.pv.lower?.name; if (!name) return toast("Type a name for the strap.", true); cmd("lower", { name, title: $("#lowerTitle").value.trim() || (name === S.pv.lower?.name ? S.pv.lower.title : "") }); };
  $("#lowerClear").onclick = () => cmd("lower", {});
  $("#lowerAuto").onclick = () => cmd("autolower", { on: S.ctl?.autoLower === false });
  $("#tickerSet").onclick = () => cmd("ticker", { lines: $("#ticker").value.split("\n").map(x => x.trim()).filter(Boolean) });
  $("#delay").onchange = e => cmd("delay", { seconds: Number(e.target.value) });
  $("#dump").onclick = dump;
  $("#standby").onclick = () => cmd("standby", { on: !S.ctl?.standby?.on });
  // FREEZE holds what is on air on every screen (nothing new starts) until it is released.
  $("#freeze").onclick = () => cmd("freeze", { on: !S.ctl?.freeze?.on });
  $("#inputsBtn").onclick = inputsDialog; $("#compBtn").onclick = companionDialog; $("#mvBtn").onclick = openWall; $("#camBtn").onclick = cameraDialog; $("#voiceBtn").onclick = toggleVoice; $("#setupBtn").onclick = channelSetupDialog;
  $("#srcAdd").onclick = () => addSourceDialog(ch, S.D, () => { buildSources(); drawSources(); }, inputsDialog);
  $("#srcInputs").onclick = inputsDialog;
  $("#srcEdit").onclick = () => { S.edit = !S.edit; drawSources(); };
  $("#srcClear").onclick = async () => { if (await clearSources(ch, S.D)) { buildSources(); updatePreview(); } };
  $$("[data-split]").forEach(b => b.onclick = () => splitWithAir(b.dataset.split));
  setInterval(() => reloadSources().catch(() => {}), 60000);
  document.addEventListener("keydown", onKey);
  // (a hidden tab does not ask the server every five seconds; it catches up when shown again)
  const seen = f => () => { if (!document.hidden) f(); };
  pollHealth(); setInterval(seen(pollHealth), 5000); setInterval(seen(tickClock), 250);
  const beat = () => cmd("presence", me, true); beat(); setInterval(seen(beat), 10000);
  loadGuests(); setInterval(seen(loadGuests), 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { pollHealth(); loadGuests(); } });
  loadSuggest(); setInterval(loadSuggest, 60000);
})();
