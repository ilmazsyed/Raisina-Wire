// The source grid shared by the PCR (src/pcr.js) and the On-air desk's switcher (src/onair.js).
// A channel's grid is: the running order, the live inputs, the studio guests, the sources added by
// hand (YouTube videos, AVO stories, clips and bytes, lives; kept on the channel's source board),
// the newest uploaded clips (those since the grid was last cleared) and the two graphics.
// Any source can be taken off the grid, set to play muted, or the whole grid cleared.
// GET/PUT /api/admin/inputs/<ch>/board · GET/PUT /api/admin/inputs/<ch> · GET /api/admin/library
import { api, toast, fail, esc, $, $$ } from "./crshell.js";
import { digits } from "./i18n.js";

const ms = v => { const s = String(v || ""); return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s.replace(" ", "T")}Z`) || 0; };
const FIXED = new Set(["cont", "gfx:headlines", "gfx:slate"]);
export const KIND_LABEL = { continuity: "Channel", clip: "Clip", byte: "Byte", avo: "AVO", yt: "YouTube", live: "Live", fb: "Facebook live", hls: "HLS", whep: "WebRTC", vdo: "VDO.Ninja", image: "Picture", guest: "Guest", graphic: "Graphic" };

// A clip's kind by its title (the desks upload them as "AVO: …", "Byte: …", "Headline: …").
const clipKind = t => /^\s*(byte|bt)\b/i.test(t || "") ? "byte" : /^\s*avo\b/i.test(t || "") ? "avo" : "clip";

// What an AVO story plays inside a window of a split: its own video (the full video, a byte, a
// video added by hand, the phone-in), else its first picture.
export function avoWindow(x) {
  const v = x.full?.url || x.bytes?.[0]?.url || x.videos?.[0]?.url || x.phone?.url;
  if (v) return { kind: "clip", url: v };
  const p = x.images?.[0]?.src;
  return p ? { kind: "image", url: p } : null;
}
export const avoScene = x => ({ layout: "graphic", sources: [], full: true, graphic: { kind: "avo", stories: [x] }, label: `AVO: ${x.title || ""}` });

export async function loadSourceData(ch) {
  const [inp, clips, board, lib] = await Promise.all([
    api(`/api/admin/inputs/${ch}`).catch(() => ({ inputs: [] })), api("/api/admin/clips").catch(() => ({ clips: [] })),
    api(`/api/admin/inputs/${ch}/board`).catch(() => ({ board: null })), api("/api/admin/library").catch(() => null)
  ]);
  return { inputs: inp.inputs || [], clips: clips.clips || [], board: { items: [], hidden: [], muted: [], clearedAt: null, ...(board.board || {}) }, lib, guests: [] };
}

// The grid, in order. Each: { key, name, kind, src (plays in a window), scene (full screen only),
// win (what it plays in a window when its own scene is a full graphic), lower, live, muted, own }.
export function buildSourceList(D) {
  const B = D.board, hidden = new Set(B.hidden || []), muted = new Set(B.muted || []), list = [];
  const add = s => { if (!hidden.has(s.key) || FIXED.has(s.key)) list.push({ ...s, muted: muted.has(s.key) }); };
  add({ key: "cont", name: "Running order", kind: "continuity", own: true, src: { kind: "continuity" } });
  D.inputs.forEach(x => add({ key: `in:${x.id}`, name: x.name || x.kind.toUpperCase(), kind: x.kind, input: true, src: x.kind === "yt" ? { kind: "yt", id: x.url } : { kind: x.kind, url: x.url, name: x.name } }));
  D.guests.forEach(g => add({ key: `g:${g.id}`, name: g.name || "Guest", kind: "guest", src: { kind: g.vdo ? "vdo" : "guest", id: g.id, url: g.vdo || "", name: g.name, title: g.title, sessionId: g.sessionId, tracks: g.tracks }, lower: { name: g.name, title: g.title }, live: g.online }));
  const seen = new Set();
  for (const b of B.items || []) {
    if (b.kind === "avo") {
      const x = (D.lib?.avo || []).find(y => y.id === b.src?.id); if (!x) continue;
      add({ key: b.key, name: b.name || x.title, kind: "avo", scene: avoScene(x), win: avoWindow(x), board: true });
    } else if (b.src?.kind === "live") {   // (a live: whatever video it is live on now)
      const x = (D.lib?.lives || []).find(y => y.id === b.src.id); if (!x) continue;
      const v = x.liveVideo || (x.fb ? x.ref : "");
      add({ key: b.key, name: b.name || x.title, kind: x.fb ? "fb" : "live", src: x.fb ? { kind: "fb", url: v } : v ? { kind: "yt", id: v } : { kind: "continuity" }, live: !!x.liveNow, board: true });
    } else add({ key: b.key, name: b.name, kind: b.kind, src: b.src, scene: b.scene || null, board: true });
    if (b.src?.url) seen.add(b.src.url);
  }
  const since = ms(B.clearedAt);
  D.clips.filter(c => c.status === "ready" && !seen.has(c.url) && (!since || ms(c.created_at) > since)).slice(0, 30)
    .forEach(c => add({ key: `c:${c.id}`, name: c.title, kind: clipKind(c.title), src: { kind: "clip", url: c.url } }));
  add({ key: "gfx:headlines", name: "Headlines", kind: "graphic", own: true, scene: { layout: "graphic", sources: [], graphic: { kind: "headlines" }, label: "Headlines" } });
  add({ key: "gfx:slate", name: "Slate", kind: "graphic", own: true, scene: { layout: "graphic", sources: [], graphic: { kind: "slate", text: "" }, label: "Slate" } });
  return list;
}

// One tile of the grid. In edit mode it shows Remove; the sound badge is always there for what
// has sound (tap it: on air with sound, or muted).
export function sourceTile(s, i, { pv = false, pg = false, edit = false } = {}) {
  const sound = !["continuity", "graphic", "image"].includes(s.kind) && !FIXED.has(s.key);
  const thumb = s.src?.kind === "yt" ? `<img src="https://i.ytimg.com/vi/${esc(s.src.id)}/default.jpg" alt="">` : s.win?.kind === "image" ? `<img src="${esc(s.win.url)}" alt="">` : "";
  return `<div class="srcbtn ${pg ? "pg" : ""} ${pv ? "pv" : ""} ${s.muted ? "mute" : ""}" data-i="${i}" role="button" tabindex="0" title="${esc(s.name)}">${thumb}<span class="k">${i < 9 ? digits(i + 1) : ""}</span><b ${s.own ? "" : "data-no-tr"}>${esc(s.name)}</b>
    <small>${KIND_LABEL[s.kind] || s.kind}${s.live === false ? " · offline" : ""}${s.win || s.src && s.kind !== "graphic" ? "" : " · full screen"}</small>
    ${sound ? `<button type="button" class="src-snd" data-snd="${i}" title="${s.muted ? "Plays muted: tap to put its sound on air" : "Sound on air: tap to play it muted"}">${s.muted ? "🔇" : "🔊"}</button>` : ""}
    ${edit && !FIXED.has(s.key) ? `<button type="button" class="src-rm" data-rm="${i}" title="Take off the grid">✕</button>` : ""}</div>`;
}

export const saveBoard = async (ch, D) => { D.board = (await api(`/api/admin/inputs/${ch}/board`, { method: "PUT", body: D.board })).board; };

// Sound on air, or muted, for one source (kept on the board).
export async function toggleMute(ch, D, s) {
  const m = new Set(D.board.muted || []); m.has(s.key) ? m.delete(s.key) : m.add(s.key); D.board.muted = [...m];
  try { await saveBoard(ch, D); toast(m.has(s.key) ? `Plays muted: ${s.name}` : `Sound on air: ${s.name}`); } catch (e) { fail(e); }
}

// Off the grid: a live input leaves the inputs, a source added by hand leaves the board, anything
// else (an uploaded clip, a guest) is hidden from the grid.
export async function removeSource(ch, D, s) {
  if (FIXED.has(s.key)) return;
  if (!confirm(`Take “${s.name}” off the grid?${s.input ? " (It leaves the live inputs.)" : ""}`)) return false;
  try {
    if (s.input) D.inputs = (await api(`/api/admin/inputs/${ch}`, { method: "PUT", body: { inputs: D.inputs.filter(x => `in:${x.id}` !== s.key) } })).inputs;
    else { if (s.board) D.board.items = D.board.items.filter(x => x.key !== s.key); else D.board.hidden = [...new Set([...(D.board.hidden || []), s.key])]; await saveBoard(ch, D); }
    toast("Taken off the grid."); return true;
  } catch (e) { fail(e); return false; }
}

// Clear: everything added by hand and every uploaded clip leaves the grid (new uploads come in
// again). The running order, the live inputs, the guests and the graphics stay.
export async function clearSources(ch, D) {
  if (!confirm("Clear the source grid? Every clip, byte, AVO and video leaves it; clips uploaded from now on come in again. The running order, live inputs, guests and graphics stay. Nothing is deleted from the library.")) return false;
  D.board = { items: [], hidden: [], muted: D.board.muted || [], clearedAt: new Date().toISOString() };
  try { await saveBoard(ch, D); toast("Source grid cleared."); return true; } catch (e) { fail(e); return false; }
}

// Add sources: YouTube videos, AVO stories, clips and bytes, lives (from the Content Library), or a
// live input by its link.
export function addSourceDialog(ch, D, done, openInputs) {
  const d = document.createElement("dialog"); d.className = "src-add";
  let tab = "yt", q = "";
  const lib = () => D.lib || { playlists: [], avo: [], clips: [], lives: [] };
  const have = new Set((D.board.items || []).map(x => x.key));
  const rows = () => {
    const L = lib(), qq = q.toLowerCase(), ok = t => !qq || String(t || "").toLowerCase().includes(qq);
    if (tab === "yt") return L.playlists.filter(p => p.ch === ch || ch === "h").flatMap(p => p.videos).filter(v => !v.deleted && ok(v.title)).slice(0, 80)
      .map(v => ({ key: `yt:${v.ytId}`, name: v.title, kind: "yt", src: { kind: "yt", id: v.ytId, title: v.title }, thumb: v.thumb, meta: v.dur ? `${Math.floor(v.dur / 60)}:${String(v.dur % 60).padStart(2, "0")}` : "" }));
    if (tab === "avo") return L.avo.filter(x => ok(x.title)).slice(0, 80).map(x => ({ key: `avo:${x.id}`, name: x.title, kind: "avo", src: { kind: "avo", id: x.id }, thumb: x.images?.[0]?.src, meta: avoWindow(x)?.kind === "clip" ? "Has video (plays in a split)" : "Pictures" }));
    if (tab === "clips") return L.clips.filter(c => !c.audio && ok(c.title)).slice(0, 120).map(c => ({ key: `clip:${c.url}`, name: c.title, kind: clipKind(c.title), src: { kind: "clip", url: c.url }, meta: c.dur ? `${Math.floor(c.dur / 60)}:${String(c.dur % 60).padStart(2, "0")}` : "" }));
    return L.lives.filter(x => ok(x.title)).map(x => ({ key: `live:${x.id}`, name: x.title || "Live", kind: x.fb ? "fb" : "live", src: { kind: "live", id: x.id }, meta: x.liveNow ? "LIVE now" : "Not live now" }));
  };
  const draw = () => {
    const R = rows();
    d.innerHTML = `<div class="stack"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Add sources</h3><button class="btn" type="button" data-close>Done</button></div>
      <div class="row">${[["yt", "YouTube videos"], ["avo", "AVO stories"], ["clips", "Clips and bytes"], ["lives", "Lives"]].map(([k, l]) => `<button class="btn sm ${tab === k ? "on" : ""}" type="button" data-t="${k}">${l}</button>`).join("")}<button class="btn sm" type="button" data-inputs>Live input by link…</button></div>
      <input type="search" placeholder="Search" value="${esc(q)}" data-q>
      <div class="src-add-list">${R.map((x, i) => `<div class="src-add-row">${x.thumb ? `<img src="${esc(x.thumb)}" alt="" loading="lazy">` : `<span class="src-add-ph">${esc(KIND_LABEL[x.kind] || "")}</span>`}<div><b data-no-tr>${esc(x.name)}</b><small class="muted">${esc(KIND_LABEL[x.kind] || "")}${x.meta ? ` · ${esc(x.meta)}` : ""}</small></div>
        <button class="btn sm ${have.has(x.key) ? "" : "green"}" type="button" data-add="${i}" ${have.has(x.key) ? "disabled" : ""}>${have.has(x.key) ? "On the grid" : "+ Add"}</button></div>`).join("") || `<p class="muted">Nothing here in the library's last ${digits(lib().hours || 36)} hours.</p>`}</div></div>`;
    $("[data-close]", d).onclick = () => d.close();
    $$("[data-t]", d).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
    $("[data-inputs]", d).onclick = () => { d.close(); openInputs?.(); };
    const qi = $("[data-q]", d); qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; draw(); const n = $("[data-q]", d); n.focus(); n.setSelectionRange(pos, pos); };
    $$("[data-add]", d).forEach(b => b.onclick = async () => {
      const x = R[Number(b.dataset.add)];
      D.board.items = [...(D.board.items || []).filter(y => y.key !== x.key), { key: x.key, name: x.name, kind: x.kind, src: x.src }];
      D.board.hidden = (D.board.hidden || []).filter(k => k !== x.key);
      try { await saveBoard(ch, D); have.add(x.key); b.textContent = "On the grid"; b.disabled = true; b.classList.remove("green"); done?.(); } catch (e) { fail(e); }
    });
  };
  document.body.append(d); draw(); d.showModal(); d.addEventListener("close", () => { d.remove(); done?.(); });
}

// A split with what is on air: the on-air picture stays in the main window (with its sound) and
// the source goes in the box. A full graphic on air (an AVO, the headlines) splits as the running
// order.
export function splitScene(onAir, add, layout = "2up") {
  const main = onAir && !onAir.graphic && onAir.sources?.length ? structuredClone(onAir.sources[0]) : { kind: "continuity" };
  const box = add ? structuredClone(add) : { kind: "continuity" };
  if (layout === "lband") return { layout, sources: [main], graphic: { kind: "lband", text: onAir?.label || "", lines: [] }, label: onAir?.label || "", audio: 0 };
  return { layout, sources: [main, box], label: onAir?.label || "", audio: 0 };
}
