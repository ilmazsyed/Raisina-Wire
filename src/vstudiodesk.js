// The Video Studio (vstudio.html): a voiceover, its script and photographs go in; a cut-paper film
// comes out, 9:16 or 16:9 (or both), with captions, music and the channel's own logo.
//   1. Material: the voiceover, the script (or a first draft heard from the voice), the photographs,
//      each with its credit; for an interview, the two speakers.
//   2. Timing: every word of the script is matched to the voice (src/vsalign.js). If the voiceover
//      stops before the script does, the desk says at which line.
//   3. Storyboard: written by rule at once, or by the free model; every scene can be changed.
//   4. Approve and make: an editor ticks that the facts and the rights are checked, and the film is
//      made in this browser (src/vsfile.js), downloaded, or saved to the Content Library.
import { shell, api, toast, fail, esc, $, $$, fmt } from "./crshell.js";
import { parseScript, alignScript, speech, loudness } from "./vsalign.js";
import { SCENES, PROPS, SHAPES, film, loadFilm } from "./vsfilm.js";
import { autoBoard, cleanBoard } from "./vsboard.js";
import { decodeAudio, envelope, mixSound } from "./vssound.js";
import { fileSupport, makeFilm } from "./vsfile.js";
import "./vstudiodesk.css";

// The channel, for the film's logo and closing card. The engine itself knows no brand.
const BRAND = { name: "Rashtrix 24×7 News", logo: "/brand/logo.webp", map: "/brand/worldmap-dots.webp", line: "rashtrix.live" };
const ST = { list: [], cfg: {}, p: null, dirty: false, voice: null, voiceUrl: "", F: null, key: "", mix: null, mixKey: "", play: null, at: 0, stop: false, busy: false, shape: "tall" };
const D = () => ST.p.data, blank = () => ({ audio: null, script: "", photos: [], speakers: [], lines: [], scenes: [] });
const lines = v => String(v || "").split("\n").map(s => s.trim()).filter(Boolean), cols = v => lines(v).map(l => l.split("|").map(s => s.trim()));
const mark = () => { ST.dirty = true; ST.rev = (ST.rev || 0) + 1; ST.key = ""; const n = $(".vs-saved"); if (n) { n.textContent = "Not saved"; n.className = "vs-saved warn"; } if (ST.p.status !== "draft") { ST.p.status = "draft"; const a = $("#vsMake"); if (a) drawMake(); } later(); };
let timer; const later = () => { clearTimeout(timer); timer = setTimeout(() => still(ST.at), 500); };

/* ---------- files ---------- */
async function uploadPhoto(file) {
  const bmp = await createImageBitmap(file);
  for (const [max, q] of [[2000, .88], [1700, .82], [1400, .75]]) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/webp", q)); if (!blob || blob.size > 1_700_000) continue;
    const r = await fetch("/api/admin/images", { method: "POST", headers: { "content-type": blob.type, "x-image-width": String(c.width), "x-image-height": String(c.height) }, body: blob }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Upload failed."); return d.url;
  }
  throw new Error(`${file.name}: the picture is too large.`);
}
async function uploadFile(file, title, secs, onProgress) {   // to the clip store, in parts
  const a = await api("/api/admin/clips", { method: "POST", body: { title: title.slice(0, 150), filename: file.name, size: file.size, mime: file.type.split(";")[0], duration: secs } }), parts = [], n = Math.ceil(file.size / a.partSize);
  try {
    for (let i = 0; i < n; i++) { for (let k = 0; ; k++) try { parts.push((await api(`/api/admin/clips/${a.id}/part/${i + 1}`, { method: "PUT", body: file.slice(i * a.partSize, (i + 1) * a.partSize), raw: true })).part); break; } catch (e) { if (k > 2) throw e; await new Promise(r => setTimeout(r, 1500 * (k + 1))); } onProgress((i + 1) / n); }
    const d = await api(`/api/admin/clips/${a.id}/complete`, { method: "POST", body: { parts } }); await api(`/api/admin/clips/${a.id}`, { method: "PUT", body: { keep: true, duration: secs } }).catch(() => {}); return d.url;
  } catch (e) { await api(`/api/admin/clips/${a.id}/abort`, { method: "POST" }).catch(() => {}); throw e; }
}
async function voice() { const a = D().audio; if (!a) throw new Error("Upload the voiceover first."); if (ST.voiceUrl !== a.url) { ST.voice = await decodeAudio(a.url); ST.voiceUrl = a.url; } return ST.voice; }
// A piece of sound as a 16 kHz WAV, for the speech recogniser.
function wav(f) { const b = new DataView(new ArrayBuffer(44 + f.length * 2)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); s(0, "RIFF"); b.setUint32(4, 36 + f.length * 2, true); s(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, "data"); b.setUint32(40, f.length * 2, true); f.forEach((v, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true)); return b.buffer; }

/* ---------- the list ---------- */
async function load() { try { const d = await api("/api/admin/vstudio"); ST.list = d.projects; ST.cfg = d; drawList(); } catch (e) { fail(e); } }
function drawList() {
  $(".vs-side").innerHTML = `<section class="panel"><h2>New video</h2><div class="stack"><label>Headline<input id="nT" placeholder="What the film is about" data-no-tr></label><div class="grid2"><label>Kind<select id="nK"><option value="explainer">Explainer</option><option value="interview">Interview</option></select></label><label>Language<select id="nL"><option value="bn">Bengali</option><option value="hi">Hindi</option><option value="en">English</option></select></label></div><button class="btn red" id="nGo" type="button">Start</button></div></section>
    <section class="panel"><h2>Videos</h2><div class="stack">${ST.list.map(p => `<button type="button" class="vs-item${ST.p?.id === p.id ? " on" : ""}" data-open="${esc(p.id)}"><b data-no-tr>${esc(p.title)}</b><small><span class="tag ${p.status === "made" ? "green" : p.status === "approved" ? "amber" : ""}">${p.status === "made" ? "MADE" : p.status === "approved" ? "APPROVED" : "DRAFT"}</span> ${p.template === "interview" ? "Interview" : "Explainer"}${p.secs ? ` · ${fmt(p.secs)}` : ""}</small></button>`).join("") || `<p class="muted">None yet.</p>`}</div></section>`;
  $("#nGo").onclick = async () => { const title = $("#nT").value.trim(); if (!title) return toast("Give it a headline first.", true); try { const d = await api("/api/admin/vstudio", { method: "POST", body: { title, template: $("#nK").value, lang: $("#nL").value } }); await load(); open(d.id); } catch (e) { fail(e); } };
  $$("[data-open]").forEach(b => b.onclick = () => { if (ST.dirty && !confirm("Leave without saving?")) return; open(b.dataset.open); });
}
async function open(id) { halt(); try { const d = await api(`/api/admin/vstudio/${encodeURIComponent(id)}`); ST.p = d.project; ST.p.data = { ...blank(), ...d.project.data }; Object.assign(ST, { dirty: false, voice: null, voiceUrl: "", F: null, key: "", mix: null, mixKey: "", at: 0 }); history.replaceState(null, "", `#${id}`); draw(); drawList(); } catch (e) { fail(e); } }
async function save(quiet) {
  if (ST.p.template === "interview") while (D().speakers.length < 2) D().speakers.push({ name: "", role: "" });
  const rev = ST.rev, d = await api(`/api/admin/vstudio/${ST.p.id}`, { method: "PUT", body: { title: ST.p.title, template: ST.p.template, lang: ST.p.lang, data: D() } }); if (ST.rev === rev) {   // (nothing was typed meanwhile; the same object is kept, as the fields on screen write into it)
    const keep = D(); ST.p = { ...d.project, data: Object.assign(keep, blank(), d.project.data) }; ST.dirty = false; ST.key = ""; const n = $(".vs-saved"); if (n) { n.textContent = "Saved"; n.className = "vs-saved"; }
  } if (!quiet) { toast("Saved."); draw(); } load();
}
const act = (b, busy, f) => async () => { if (ST.busy) return; const t = b.textContent; ST.busy = true; b.disabled = true; b.textContent = busy; try { await f(); } catch (e) { fail(e); } finally { ST.busy = false; if (b.isConnected) { b.disabled = false; b.textContent = t; } } };

/* ---------- the editor ---------- */
function draw() {
  const p = ST.p; if (!p) { $(".vs-main").innerHTML = `<div class="vs-empty"><h2>Video Studio</h2><p>Upload a voiceover, its script and photographs. The studio matches every word to the voice, chooses the scenes and makes the film. You check it before it is made.</p></div>`; return; }
  const d = D();
  $(".vs-main").innerHTML = `<section class="panel vs-top"><label>Headline<input id="vT" value="${esc(p.title)}" data-no-tr></label><span class="vs-saved ${ST.dirty ? "warn" : ""}">${ST.dirty ? "Not saved" : "Saved"}</span><button class="btn green" id="vSave" type="button">Save</button><button class="btn" id="vDel" type="button">Delete</button></section>
    <div class="vs-cols"><div class="vs-work">
      <section class="panel" id="vsMat"></section><section class="panel" id="vsTime"></section><section class="panel" id="vsBoard"></section><section class="panel" id="vsMake"></section></div>
      <aside class="panel vs-view"><div class="vs-shape" role="group" aria-label="Shape of the preview">${Object.entries(SHAPES).map(([k, q]) => `<button class="btn sm${ST.shape === k ? " on" : ""}" data-shape="${k}" aria-pressed="${ST.shape === k}" type="button">${q[2]}</button>`).join("")}</div><canvas width="${SHAPES[ST.shape][0]}" height="${SHAPES[ST.shape][1]}"></canvas><input type="range" min="0" max="1000" value="0" id="vSeek" aria-label="Position in the film"><div class="row"><button class="btn sm green" id="vPlay" type="button">Play</button><button class="btn sm" id="vHalt" type="button">Stop</button><span class="muted" id="vClock">0:00</span></div></aside></div>`;
  $("#vT").oninput = e => { p.title = e.target.value; mark(); };
  $("#vSave").onclick = act($("#vSave"), "Saving…", () => save());
  $("#vDel").onclick = async () => { if (!confirm("Delete this video for good?")) return; try { await api(`/api/admin/vstudio/${p.id}`, { method: "DELETE" }); ST.p = null; ST.dirty = false; history.replaceState(null, "", location.pathname); draw(); load(); } catch (e) { fail(e); } };
  $("#vPlay").onclick = act($("#vPlay"), "Preparing…", () => play(ST.at)); $("#vHalt").onclick = halt;
  $$("[data-shape]").forEach(b => b.onclick = () => { if (ST.busy || b.dataset.shape === ST.shape) return; halt(); ST.shape = b.dataset.shape; $$("[data-shape]").forEach(q => { const on = q === b; q.classList.toggle("on", on); q.setAttribute("aria-pressed", on); }); const cv = $(".vs-view canvas"); [cv.width, cv.height] = SHAPES[ST.shape]; still(ST.at); });
  $("#vSeek").oninput = async e => { halt(); if (await ready()) { ST.at = ST.F.total * e.target.value / 1000; still(ST.at); } };
  drawMaterial(); drawTiming(); drawBoard(); drawMake(); still(d.scenes.length ? ST.at : 0);
}
function drawMaterial() {
  const d = D(), p = ST.p, iv = p.template === "interview"; if (iv) while (d.speakers.length < 2) d.speakers.push({ name: "", role: "" });
  $("#vsMat").innerHTML = `<h2><i>1</i> Material</h2><div class="stack">
    <div class="vs-drop"><b>Voiceover</b>${d.audio ? `<span data-no-tr>${esc(d.audio.name || "Voiceover")} · ${fmt(d.audio.secs)}</span>` : `<span class="muted">MP3, M4A or WAV</span>`}<label class="btn sm">${d.audio ? "Replace" : "Upload"}<input type="file" id="mA" accept="audio/*" hidden></label></div>
    <label>Script, exactly as it is read${iv ? ". Start each turn with the speaker’s name and a colon" : ""}<textarea id="mS" rows="8" data-no-tr placeholder="${iv ? "Name: the question…&#10;Name: the answer…" : "Paste the script here"}">${esc(d.script)}</textarea></label>
    ${ST.cfg.listener ? `<div class="row"><button class="btn sm" id="mL" type="button"${d.audio ? "" : " disabled"}>No script? Write a first draft from the voice</button><small class="muted">It mishears names and Bengali words often. Correct it before going on.</small></div>` : ""}
    <div class="vs-drop"><b>Photographs</b><span class="muted">${d.photos.length ? `${d.photos.length} added` : "The film is made from graphics alone without them"}</span><label class="btn sm">Add photographs<input type="file" id="mP" accept="image/*" multiple hidden></label></div>
    <div class="vs-photos">${d.photos.map((q, i) => `<article class="vs-photo"><div class="vs-pic"><img src="${esc(q.url)}" alt="" loading="lazy">${q.focus ? `<u style="left:${q.focus[0] * 100}%;top:${q.focus[1] * 100}%"></u>` : ""}<b>${i + 1}</b></div><div class="stack"><input data-ph="${i}" data-k="caption" value="${esc(q.caption)}" placeholder="What it shows" data-no-tr><div class="grid2"><input data-ph="${i}" data-k="person" value="${esc(q.person)}" placeholder="Person’s name, if a portrait" data-no-tr><input data-ph="${i}" data-k="role" value="${esc(q.role)}" placeholder="Their post" data-no-tr></div><input data-ph="${i}" data-k="credit" class="${q.credit ? "" : "need"}" value="${esc(q.credit)}" placeholder="Credit, needed (AFP, our photographer…)" data-no-tr>
      <div class="row"><label class="chk"><input type="checkbox" data-file="${i}" ${q.file ? "checked" : ""}> File photo</label><button class="btn sm${q.cut ? " on" : ""}" data-cut="${i}" type="button">${q.cut ? "Cut out" : "Cut out the person"}</button><button class="btn sm" data-focus="${i}" type="button">Set the centre</button><button class="btn sm" data-pdel="${i}" type="button">Remove</button></div></div></article>`).join("")}</div>
    ${iv ? `<div class="grid2">${[0, 1].map(i => `<div class="stack vs-sp"><b>${i ? "Guest" : "Interviewer"}</b><input data-sp="${i}" data-k="name" value="${esc(d.speakers[i].name)}" placeholder="Name, as in the script" data-no-tr><input data-sp="${i}" data-k="role" value="${esc(d.speakers[i].role)}" placeholder="Post" data-no-tr><select data-spp="${i}"><option value="">No photograph</option>${d.photos.map((q, k) => `<option value="${k}" ${d.speakers[i].photo === k ? "selected" : ""}>Photograph ${k + 1}${q.person ? ` · ${esc(q.person)}` : ""}</option>`).join("")}</select></div>`).join("")}</div>` : ""}</div>`;
  $("#mA").onchange = async e => { const f = e.target.files[0]; if (!f) return; if (!/^audio\//.test(f.type)) return toast("Choose an audio file: MP3, M4A or WAV.", true); const lab = e.target.parentElement;
    try { const u = URL.createObjectURL(f), v = await decodeAudio(u); URL.revokeObjectURL(u); if (v.secs > 600) throw new Error("Use a voiceover of at most ten minutes."); const url = await uploadFile(f, `Voiceover: ${ST.p.title}`, v.secs, k => { lab.firstChild.textContent = `${Math.round(k * 100)}%`; }); d.audio = { url, secs: v.secs, name: f.name }; ST.voice = v; ST.voiceUrl = url; d.lines = []; mark(); await save(true); draw(); toast("Voiceover uploaded."); } catch (x) { fail(x); drawMaterial(); } };
  $("#mS").oninput = e => { d.script = e.target.value; mark(); };
  $("#mL")?.addEventListener("click", act($("#mL"), "Listening…", async () => { if (d.script.trim() && !confirm("Replace the script with a draft heard from the voice?")) return; const v = await voice(), seg = speech(loudness(v.mono, v.rate)), out = []; let a = seg[0]?.[0] ?? 0;
    for (let i = 0; i < seg.length; i++) { const next = seg[i + 1]; if (next && next[1] - a < 27) continue; const b = seg[i][1], r = await fetch(`/api/admin/vstudio/${ST.p.id}/listen`, { method: "POST", body: wav(v.mono.subarray(Math.max(0, (a - .1) * 16000), Math.min(v.mono.length, (b + .15) * 16000))) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "The voice could not be read."); if (j.text) out.push(j.text); a = next?.[0] ?? b; } d.script = out.join("\n"); mark(); drawMaterial(); toast("A first draft is in the script box. Read it against the voice."); }));
  $("#mP").onchange = async e => { const fs = [...e.target.files]; let n = 0; for (const f of fs) try { const url = await uploadPhoto(f); d.photos.push({ url, caption: "", person: "", role: "", credit: "", file: false }); n++; } catch (x) { fail(x); } if (n) { mark(); drawMaterial(); drawBoard(); toast(`${n} added. Say what each shows and whose it is.`); } };
  $$("[data-ph]").forEach(i => i.oninput = () => { d.photos[+i.dataset.ph][i.dataset.k] = i.value; if (i.dataset.k === "credit") i.classList.toggle("need", !i.value.trim()); mark(); });
  $$("[data-file]").forEach(i => i.onchange = () => { d.photos[+i.dataset.file].file = i.checked; mark(); });
  $$("[data-pdel]").forEach(b => b.onclick = () => { const n = +b.dataset.pdel, fix = v => v === n ? undefined : v > n ? v - 1 : v; d.photos.splice(n, 1); for (const s of d.scenes) { s.photo = fix(s.photo); if (s.photos) s.photos = s.photos.map(fix).filter(v => v !== undefined); for (const k of ["a", "b"]) if (s[k]) s[k].photo = fix(s[k].photo); } d.speakers.forEach(s => { s.photo = fix(s.photo); }); d.scenes = cleanBoard(d.scenes, { ...d, title: ST.p.title }); mark(); drawMaterial(); drawBoard(); });
  $$("[data-cut]").forEach(b => b.onclick = () => scissors(+b.dataset.cut)); $$("[data-focus]").forEach(b => b.onclick = () => scissors(+b.dataset.focus, true));
  $$("[data-sp]").forEach(i => i.oninput = () => { d.speakers[+i.dataset.sp][i.dataset.k] = i.value; mark(); }); $$("[data-spp]").forEach(i => i.onchange = () => { d.speakers[+i.dataset.spp].photo = i.value === "" ? undefined : +i.value; mark(); });
}
// The scissors: draw round the person with the mouse or a finger. With `centre`, one tap sets the
// point kept in view when the photograph is cropped to the phone's shape.
function scissors(n, centre = false) {
  const q = D().photos[n], g = document.createElement("dialog"); let pts = centre ? [] : (q.cut || []).map(a => [...a]), on = false;
  g.innerHTML = `<div class="stack"><b>${centre ? "Tap the point that must stay in view" : "Draw round the person, just outside the edge"}</b><div class="vs-cut"><img src="${esc(q.url)}" alt="" draggable="false"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none"><polygon></polygon></svg></div><div class="row"><button class="btn green" id="cOk" type="button">Keep</button>${centre ? "" : `<button class="btn" id="cNo" type="button">Use the whole photograph</button>`}<button class="btn" id="cX" type="button">Cancel</button></div></div>`;
  document.body.append(g); g.showModal(); const box = $(".vs-cut", g), poly = $("polygon", g), show = () => poly.setAttribute("points", (centre && pts[0] ? [...Array(24)].map((_, i) => [pts[0][0] + Math.cos(i / 24 * 6.283) * .025, pts[0][1] + Math.sin(i / 24 * 6.283) * .025]) : pts).map(a => `${a[0] * 1000},${a[1] * 1000}`).join(" "));
  const at = e => { const r = box.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; }; if (centre && q.focus) pts = [q.focus]; show();
  box.onpointerdown = e => { e.preventDefault(); on = !centre; pts = [at(e)]; box.setPointerCapture(e.pointerId); show(); }; box.onpointermove = e => { if (!on) return; const a = at(e), b = pts[pts.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .012) { pts.push(a); show(); } }; box.onpointerup = () => { on = false; };
  const shut = () => g.remove(); $("#cX", g).onclick = shut; g.addEventListener("cancel", shut); const done = () => { shut(); mark(); drawMaterial(); };
  $("#cOk", g).onclick = () => { if (centre) { if (pts[0]) q.focus = pts[0]; } else { if (pts.length < 8) return toast("Draw all the way round the person.", true); const k = Math.ceil(pts.length / 150); q.cut = pts.filter((_, i) => i % k === 0); } done(); }; $("#cNo", g)?.addEventListener("click", () => { delete q.cut; done(); });
}
function drawTiming(note = "") {
  const d = D(), iv = ST.p.template === "interview", names = d.speakers.map(s => s.name).filter(Boolean);
  $("#vsTime").innerHTML = `<h2><i>2</i> Timing</h2><div class="stack"><div class="row"><button class="btn ${d.lines.length ? "" : "red"}" id="tGo" type="button"${d.audio && d.script.trim() ? "" : " disabled"}>${d.lines.length ? "Match again" : "Match the script to the voice"}</button>${d.lines.length ? `<span class="muted">${d.lines.length} lines · ${fmt(d.lines[d.lines.length - 1].e)}</span>${ST.cfg.writer ? `<button class="btn sm" id="tSub" type="button">Add ${ST.p.lang === "en" ? "Bengali" : "English"} subtitles</button>` : ""}` : ""}</div>${note}
    ${d.lines.length ? `<details${note ? " open" : ""}><summary>Lines, times${iv ? ", speakers" : ""} and subtitles</summary><div class="vs-lines">${d.lines.map((l, i) => `<div class="vs-line"><button class="btn sm" data-from="${l.s}" type="button" title="Play from here">${fmt(l.s)}</button><div><p data-no-tr>${esc(l.text)}</p><input data-sub="${i}" value="${esc(l.sub)}" placeholder="Subtitle in a second language (optional)" data-no-tr></div>${iv ? `<select data-who="${i}">${["", ...names].map(n => `<option ${l.who === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>` : ""}</div>`).join("")}</div></details>` : ""}</div>`;
  const go = all => async () => {
    const v = await voice(), src = parseScript(d.script); if (!iv) src.forEach(l => { l.who = ""; }); const said = [...new Set(src.map(l => l.who).filter(Boolean))];
    if (iv) { said.slice(0, 2).forEach((n, i) => { if (!d.speakers[i].name) d.speakers[i].name = n; }); if (said.length < 2) throw new Error("Start each turn of the interview with the speaker’s name and a colon."); const odd = said.find(n => !d.speakers.some(s => s.name === n)); if (odd) throw new Error(`“${odd}” speaks in the script but is not one of the two speakers. Use the same spelling in both.`); }
    const a = alignScript(v.mono, v.rate, src, { all }), old = new Map(d.lines.map(l => [l.text, l.sub])); d.lines = a.lines.map(l => ({ ...l, sub: old.get(l.text) || "" })); if (!d.scenes.length || d.scenes.some(s => s.line >= d.lines.length)) d.scenes = autoBoard({ ...d, title: ST.p.title, template: ST.p.template }); mark();
    drawMaterial(); drawTiming(a.warn === "short" ? `<p class="vs-warn">The voiceover ends at line ${a.stopsAt} of ${src.length}: “<span data-no-tr>${esc(a.lines[a.lines.length - 1].text)}</span>”. The rest of the script is not in the sound. Record it, or go on with this part.</p><div class="row"><button class="btn sm" id="tAll" type="button">No, the whole script was read</button></div>` : a.warn === "long" ? `<p class="vs-warn">The voiceover is much longer than the script. Check that the whole script is pasted.</p>` : a.warn ? `<p class="vs-warn">The match is rough. Check the script against the voice word for word.</p>` : `<p class="vs-ok">Every line is matched. Play it once to check.</p>`); drawBoard(); drawMake(); };
  $("#tGo").onclick = act($("#tGo"), "Listening…", go(false)); if ($("#tAll")) $("#tAll").onclick = act($("#tAll"), "Listening…", go(true));
  $("#tSub")?.addEventListener("click", act($("#tSub"), "Writing…", async () => { if (ST.dirty) await save(true); const r = await api(`/api/admin/vstudio/${ST.p.id}/subs`, { method: "POST", body: { to: ST.p.lang === "en" ? "bn" : "en" } }); D().lines.forEach((l, i) => { l.sub = r.subs[i] || ""; }); mark(); drawTiming(`<p class="vs-ok">Subtitles are in. Read them against the lines.</p>`); }));
  $$("[data-sub]").forEach(i => i.oninput = () => { d.lines[+i.dataset.sub].sub = i.value; mark(); }); $$("[data-who]").forEach(i => i.onchange = () => { d.lines[+i.dataset.who].who = i.value; mark(); });
  $$("#vsTime [data-from]").forEach(b => b.onclick = act(b, "…", () => play(+b.dataset.from)));
}
/* ---------- the storyboard ---------- */
const PHOTO = (d, v, a) => `<label>Photograph<select ${a}><option value="">None</option>${d.photos.map((q, k) => `<option value="${k}" ${v === k ? "selected" : ""}>${k + 1}${q.person || q.caption ? ` · ${esc((q.person || q.caption).slice(0, 24))}` : ""}</option>`).join("")}</select></label>`;
function fields(s, i) {
  const d = D(), a = k => `data-f="${k}" data-i="${i}"`, inp = (k, l, w = "") => `<label${w}>${l}<input ${a(k)} value="${esc(s[k] ?? "")}" data-no-tr></label>`, area = (k, l, v) => `<label class="wide">${l}<textarea rows="3" ${a(k)} data-no-tr>${esc(v)}</textarea></label>`, o = [];
  if (s.t === "talk") return inp("head", "Label over the picture (optional)");
  if (!["person"].includes(s.t)) o.push(inp("head", s.t === "quote" ? "The quote" : "Big words", ' class="wide"'));
  if (["title", "photo", "person", "crowd", "quote", "stamp"].includes(s.t)) o.push(PHOTO(d, s.photo, a("photo")));
  if (["person", "quote"].includes(s.t)) o.push(inp("who", "Name"), inp("role", "Post")); if (["stamp", "object", "checks"].includes(s.t)) o.push(inp("stamp", "Stamp"));
  if (s.t === "prints") o.push(inp("photos", "Photographs, by number (1, 2, 3)")); if (s.t === "number") o.push(inp("prefix", "Before (₹)"), inp("value", "Number"), inp("suffix", "After (কোটি, %)")); if (s.t === "meter") o.push(inp("value", "0 calm to 100 danger"));
  if (s.t === "object") o.push(`<label>Object<select ${a("prop")}>${Object.entries(PROPS).map(([k, n]) => `<option value="${k}" ${s.prop === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>`);
  if (s.t === "versus") for (const k of ["a", "b"]) o.push(`<label>${k === "a" ? "Left" : "Right"} side<input ${a(`${k}.label`)} value="${esc(s[k]?.label || "")}" data-no-tr></label>`, PHOTO(d, s[k]?.photo, a(`${k}.photo`)));
  if (s.t === "list") o.push(area("items", "Points, one a line", (s.items || []).map(q => q.text).join("\n"))); if (s.t === "checks") o.push(area("items", "One a line; start a crossed one with ✗", (s.items || []).map(q => (q.ok === false ? "✗ " : "") + q.text).join("\n")));
  if (s.t === "timeline") o.push(area("items", "When | what, one a line", (s.items || []).map(q => `${q.when} | ${q.what}`).join("\n"))); if (["question", "cta"].includes(s.t)) o.push(area("options", "Answers, one a line (up to three)", (s.options || []).map(q => q.text).join("\n")));
  if (s.t === "map") o.push(area("places", "Place | latitude | longitude, one a line", (s.places || []).map(q => `${q.name} | ${q.lat} | ${q.lon}`).join("\n")));
  if (["title", "photo", "person", "words", "number", "stamp", "wall", "crowd", "meter", "object"].includes(s.t)) o.push(inp("sub", "Small label")); return o.join("");
}
function setField(s, k, v) {
  if (k === "photo") s.photo = v === "" ? undefined : +v; else if (k === "photos") s.photos = String(v).split(/[^\d]+/).filter(Boolean).map(n => n - 1); else if (k.includes(".")) { const [a, b] = k.split("."); s[a] = { ...(s[a] || {}), [b]: b === "photo" ? (v === "" ? undefined : +v) : v }; }
  else if (k === "options") s.options = lines(v).map(text => ({ text })); else if (k === "places") s.places = cols(v).map(c => ({ name: c[0], lat: +c[1], lon: +c[2] })); else if (k === "items") s.items = s.t === "timeline" ? cols(v).map(c => ({ when: c[0], what: c[1] || "" })) : lines(v).map(l => /^[✗xX×]\s/.test(l) ? { text: l.slice(1).trim(), ok: false } : { text: l }); else s[k] = v;
}
function drawBoard() {
  const d = D();
  $("#vsBoard").innerHTML = `<h2><i>3</i> Storyboard</h2><div class="stack"><div class="row"><button class="btn" id="bRule" type="button"${d.lines.length ? "" : " disabled"}>Lay it out again</button>${ST.cfg.writer ? `<button class="btn" id="bAi" type="button"${d.lines.length ? "" : " disabled"}>Let the writer choose the scenes</button>` : ""}<span class="muted">${d.scenes.length ? `${d.scenes.length} scenes` : "Match the voice first"}</span></div>
    ${d.scenes.map((s, i) => `<article class="vs-scene" data-n="${i}"><header><b>${i + 1}</b><select data-type="${i}" aria-label="Kind of scene">${Object.entries(SCENES).filter(([k]) => k !== "talk" || ST.p.template === "interview").map(([k, [n]]) => `<option value="${k}" ${s.t === k ? "selected" : ""}>${n}</option>`).join("")}</select><select data-line="${i}" class="vs-ln" aria-label="The line it starts on" data-no-tr>${d.lines.map((l, k) => `<option value="${k}" ${s.line === k ? "selected" : ""}>${k + 1}. ${esc(l.text.slice(0, 48))}</option>`).join("")}</select><button class="btn sm" data-play="${i}" type="button">Play</button><button class="btn sm" data-add="${i}" type="button">Add after</button><button class="btn sm" data-del="${i}" type="button" aria-label="Remove this scene">✕</button></header><div class="vs-f">${fields(s, i)}</div></article>`).join("")}</div>`;
  const redo = () => { mark(); drawBoard(); }, x = () => ({ ...d, title: ST.p.title, template: ST.p.template });
  $("#bRule").onclick = () => { if (d.scenes.length && !confirm("Replace the storyboard? Your changes to it are lost.")) return; d.scenes = autoBoard(x()); redo(); };
  $("#bAi")?.addEventListener("click", act($("#bAi"), "Writing… (up to a minute)", async () => { await save(true); const r = await api(`/api/admin/vstudio/${ST.p.id}/board`, { method: "POST" }); D().scenes = r.scenes; mark(); drawBoard(); toast("The storyboard is in. Read every label before you approve it."); }));
  $$("[data-type]").forEach(e => e.onchange = () => { d.scenes[+e.dataset.type].t = e.value; redo(); }); $$("[data-line]").forEach(e => e.onchange = () => { d.scenes[+e.dataset.line].line = +e.value; d.scenes.sort((a, b) => a.line - b.line); redo(); });
  $$("[data-f]").forEach(e => { e[e.tagName === "SELECT" ? "onchange" : "oninput"] = () => { setField(d.scenes[+e.dataset.i], e.dataset.f, e.value); mark(); }; if (e.dataset.f === "photos") e.value = (d.scenes[+e.dataset.i].photos || []).map(n => n + 1).join(", "); });
  $$("[data-del]").forEach(b => b.onclick = () => { d.scenes.splice(+b.dataset.del, 1); redo(); }); $$("[data-add]").forEach(b => b.onclick = () => { const s = d.scenes[+b.dataset.add]; d.scenes.splice(+b.dataset.add + 1, 0, { t: "words", line: s.line, head: "" }); redo(); });
  $$("[data-play]").forEach(b => b.onclick = act(b, "…", async () => { if (await ready()) await play((ST.F.scenes[+b.dataset.play]?.t0 ?? 0)); }));
}
/* ---------- approve and make ---------- */
function drawMake() {
  const p = ST.p, d = D(), ok = p.status !== "draft" && !ST.dirty, bare = d.photos.filter(q => !q.credit.trim()).length;
  $("#vsMake").innerHTML = `<h2><i>4</i> Approve and make</h2><div class="stack">${ok ? `<p class="vs-ok">Approved by <span data-no-tr>${esc(p.approvedBy)}</span>. Any change takes the approval back.</p><div class="row"><button class="btn red" data-make="tall" type="button">Make 9:16</button><button class="btn red" data-make="wide" type="button">Make 16:9</button><button class="btn" data-make="tall wide" type="button">Make both</button><button class="btn" id="kStop" type="button" hidden>Stop</button></div><p class="muted">9:16 is for Reels, Shorts and Stories; 16:9 is for YouTube, TV and the website.</p>${p.film || p.filmWide ? `<div class="row">${p.film ? `<a class="btn sm" href="${esc(p.film)}" download>Saved film, 9:16</a>` : ""}${p.filmWide ? `<a class="btn sm" href="${esc(p.filmWide)}" download>Saved film, 16:9</a>` : ""}</div>` : ""}<div class="vs-prog" hidden><i></i><span></span></div><div id="kOut"></div>`
    : `<label class="chk"><input type="checkbox" id="kF"> I have played the film through, in each shape we will use, and checked every fact, name and number against our reporting</label><label class="chk"><input type="checkbox" id="kR"> We may use every photograph, and none of them suggests something that did not happen</label>${bare ? `<p class="vs-warn">${bare} ${bare === 1 ? "photograph has" : "photographs have"} no credit yet.</p>` : ""}<div class="row"><button class="btn green" id="kA" type="button"${d.scenes.length ? "" : " disabled"}>Approve</button></div>`}</div>`;
  $("#kA")?.addEventListener("click", act($("#kA"), "Approving…", async () => { const facts = $("#kF").checked, rights = $("#kR").checked; if (!facts || !rights) throw new Error("Tick both first."); if (ST.dirty) await save(true); const r = await api(`/api/admin/vstudio/${p.id}/approve`, { method: "POST", body: { facts, rights } }); ST.p = { ...r.project, data: { ...blank(), ...r.project.data } }; draw(); load(); }));
  $$("[data-make]").forEach(b => b.onclick = () => make(b.dataset.make.split(" "))); if ($("#kStop")) $("#kStop").onclick = () => { ST.stop = true; };
}
async function make(shapes) {
  if (ST.busy) return; halt(); const bar = $(".vs-prog"), stop = $("#kStop"), btns = $$("[data-make]"), say = (k, t) => { bar.hidden = false; $("i", bar).style.width = `${Math.round(k * 100)}%`; $("span", bar).textContent = t; }; ST.busy = true; ST.stop = false; btns.forEach(b => { b.disabled = true; }); stop.hidden = false; $("#kOut").innerHTML = "";
  try {
    say(0, "Mixing the sound"); if (!await ready()) throw new Error("The film is not ready."); const x = project(), snd = await sound();
    for (const [n, shape] of shapes.entries()) {
      const [w, h, label] = SHAPES[shape]; if (!await fileSupport(w, h)) throw new Error("This browser cannot make video files. Use Chrome or Edge on a computer.");
      const F = shape === ST.shape ? ST.F : film({ ...x, shape }, ST.A, BRAND), of = shapes.length > 1 ? ` (${n + 1} of ${shapes.length})` : "";
      const out = await makeFilm(F, snd, { cancelled: () => ST.stop, onProgress: (k, left) => say(k, `Making ${label}${of}: ${Math.round(k * 100)}%${left > 5 ? ` · about ${left > 90 ? `${Math.round(left / 60)} min` : `${Math.round(left / 5) * 5} s`} left` : ""}. Keep this tab open.`) });
      say(1, `${label} is ready · ${(out.blob.size / 1048576).toFixed(0)} MB`); offer(x, shape, label, out, F.total, say);
    }
  } catch (e) { fail(e); bar.hidden = true; } finally { ST.busy = false; btns.forEach(b => { b.disabled = false; }); stop.hidden = true; }
}
// A finished film: to watch, download, or save to the Content Library.
function offer(x, shape, label, out, total, say) {
  const name = `${(x.title || "film").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60)}-${label.replace(":", "x")}.${out.ext}`, url = URL.createObjectURL(out.blob), d = document.createElement("div"); d.className = "stack vs-out"; d.dataset.out = shape;
  d.innerHTML = `<b>${label}</b><video controls playsinline src="${url}" class="vs-done ${shape}"></video><div class="row"><a class="btn red" href="${url}" download="${esc(name)}">Download ${label}</a><button class="btn" type="button">Save to the Content Library</button></div>${out.ext === "webm" ? `<p class="vs-warn">This browser made a WebM file, which Instagram and Facebook may refuse. Chrome or Edge on Windows or a Mac makes an MP4.</p>` : ""}`; $("#kOut").append(d);
  const b = $("button", d), id = ST.p.id; b.onclick = act(b, "Saving…", async () => { const u = await uploadFile(new File([out.blob], name, { type: out.blob.type }), `${x.title.slice(0, 140)} ${label}`, total, k => say(k, `Saving ${label}: ${Math.round(k * 100)}%`)); await api(`/api/admin/vstudio/${id}/film`, { method: "POST", body: { url: u, secs: total, shape } }); if (ST.p?.id === id) { ST.p[shape === "wide" ? "filmWide" : "film"] = u; ST.p.status = "made"; } toast("Saved. The TV desks can use it now."); load(); });
}
/* ---------- the preview: the film itself ---------- */
const project = () => ({ ...D(), title: ST.p.title, template: ST.p.template, lang: ST.p.lang, shape: ST.shape, env: ST.env || [] });
async function ready() {
  const d = D(); if (!d.lines.length) return false; const words = JSON.stringify([ST.p.title, d.lines, d.scenes, d.photos, d.speakers]), key = ST.shape + words;
  if (!ST.F || ST.key !== key) { const pics = JSON.stringify(d.photos.map(p => p.url)); if (ST.pics !== pics || !ST.A) { ST.A = await loadFilm(project(), BRAND); ST.pics = pics; } if (ST.p.template === "interview" && ST.envUrl !== d.audio?.url) { const v = await voice(); ST.env = envelope(v.mono, v.rate); ST.envUrl = d.audio.url; } d.scenes = cleanBoard(d.scenes, project()); ST.F = film(project(), ST.A, BRAND); ST.key = key; ST.words = words; }
  return true;
}
async function sound() { const k = ST.words; if (ST.mixKey !== k || !ST.mix) { ST.mix = await mixSound(await voice(), ST.F, D().lines); ST.mixKey = k; } return ST.mix; }
const clock = () => { const c = $("#vClock"), s = $("#vSeek"); if (c && ST.F) { c.textContent = `${fmt(ST.at)} / ${fmt(ST.F.total)}`; s.value = Math.round(ST.at / ST.F.total * 1000); } };
async function still(t) { const cv = $(".vs-view canvas"); if (!cv || ST.play) return; try { if (!await ready()) return; ST.at = Math.min(t, ST.F.total - .05); ST.F.draw(cv.getContext("2d"), ST.at || 1.6); clock(); } catch (e) { console.warn(e); } }
function halt() { const p = ST.play; ST.play = null; if (!p) return; cancelAnimationFrame(p.raf); try { p.src.stop(); } catch { /* ended */ } p.ctx.close(); }
async function play(from = 0) {
  halt(); if (!await ready()) throw new Error("Match the script to the voice first."); const ctx = new AudioContext(); await ctx.resume().catch(() => {}); const buf = await sound(), src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); if (from >= ST.F.total - .2) from = 0;
  const c = $(".vs-view canvas").getContext("2d"), t0 = ctx.currentTime, P = ST.play = { ctx, src, raf: 0 }; src.start(0, from); const step = () => { if (ST.play !== P) return; ST.at = from + ctx.currentTime - t0; if (ST.at >= ST.F.total) { ST.at = 0; return halt(); } ST.F.draw(c, ST.at); clock(); P.raf = requestAnimationFrame(step); }; step();
}
addEventListener("beforeunload", e => { if (ST.dirty || ST.busy) e.preventDefault(); });
(async () => { $("main").className = "vs"; $("main").innerHTML = `<div class="vs-side"></div><div class="vs-main"></div>`; if (!await shell("Video Studio")) return; draw(); await load(); const id = location.hash.slice(1); if (id) open(id); })();
