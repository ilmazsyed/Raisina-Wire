// The recording studio (on-air desk, "Recording studio" tab): a TV-style debate or interview,
// put together live from a studio room and recorded in HD into a file on this computer, to
// pre-record programmes. The anchor and up to four guests each join from their own link (the
// anchor is invited as "Host"), through Cloudflare Realtime as in the live studio (src/studioapi.js).
//
// The picture is drawn here, frame by frame, on a 1920×1080 canvas (or 1080×1920 for Shorts): the
// background, each person in a framed box with their name strap (the name and title they wrote on
// their link), the speaker lit up, the programme name, the topic strap with the full logo, banners
// to bring up, the ticker, a shared screen or a video clip, and pictures of your own (a background
// or an overlay). Sound is mixed here from everyone's microphone (each one can be left out). The
// canvas and the mix are recorded with the browser's recorder, written straight into a file the
// producer chooses (Chrome or Edge on a computer), so a long recording does not fill the memory.
import { api, toast, fail, esc, $, $$ } from "./crshell.js";
import { pull } from "./rtc.js";
import { digits } from "./i18n.js";
import { GFX, drawGfx, drawPointers } from "./recgfx.js";

const MAX = 5;   // the anchor and four guests
const SHOWS = { debate: "বিতর্ক", interview: "সাক্ষাৎকার", discussion: "আলোচনা", special: "বিশেষ সাক্ষাৎকার" };
const LAYOUTS = { auto: "Auto", grid: "Grid", anchor: "Anchor big", solo: "One person" };
const PANES = { vis: "Visuals", gfx: "Graphics", pts: "Pointers", text: "Straps and text", look: "Look" };
const THEMES = { maroon: "Maroon and gold", navy: "Night blue", light: "Light marble" };
const RED = "#AA0404", GOLD = "#D4A017", FONT = '"Hind Siliguri", sans-serif';
const TYPES = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.4d002a,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const pickType = () => TYPES.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || "";
const clock = s => digits(`${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
const roomPath = id => `/api/admin/studio/rooms/${id}`;

export function mountRecStudio(el) {
  const R = {
    alive: true, rooms: [], roomId: localStorage.recRoom || "", ws: null, live: {}, pulls: {}, vids: {}, people: {},
    shape: "h", layout: "auto", solo: "", theme: "maroon", bg: null, overlay: null, media: null, listen: false,
    show: "debate", showLabel: "", prog: "", topic: "", ticker: "", tickerOn: true, banners: [], banner: -1, bannerAt: 0,
    speaker: "", speakerAt: 0, rec: null, cd: 0, logo: null,
    items: [], vis: null, gfx: null, pts: { title: "", list: [], on: false, shown: 0, at: 0 }, pane: "vis", lib: null,
  };
  // (the producer's words for each room are kept on this computer)
  const keep = () => { if (!R.roomId) return; localStorage[`recSet:${R.roomId}`] = JSON.stringify({ show: R.show, showLabel: R.showLabel, prog: R.prog, topic: R.topic, ticker: R.ticker, tickerOn: R.tickerOn, banners: R.banners, theme: R.theme, layout: R.layout, ptsTitle: R.pts.title, ptsList: R.pts.list }); };
  const restore = () => {
    let o = {}; try { o = JSON.parse(localStorage[`recSet:${R.roomId}`] || "{}"); } catch { /* none */ }
    const { ptsTitle = "", ptsList = [], ...rest } = o; Object.assign(R, rest); if (R.layout === "media") R.layout = "auto";
    R.pts = { title: ptsTitle, list: ptsList, on: false, shown: 0, at: 0 }; R.banner = -1;
  };
  const room = () => R.rooms.find(r => r.id === R.roomId);
  const W = () => R.shape === "v" ? 1080 : 1920, H = () => R.shape === "v" ? 1920 : 1080;

  el.innerHTML = `<div class="rs">
    <div class="stack rs-left"><div class="panel rs-main">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2 style="margin:0">Recording studio</h2>
        <div class="row"><span id="rsTime" class="tag" data-no-tr>00:00</span><button class="btn red" id="rsRec" type="button">● Record</button><button class="btn" id="rsPause" type="button" hidden>Pause</button><button class="btn" id="rsStop" type="button" hidden>■ Stop and save</button></div></div>
      <div class="rs-stage ${R.shape}"><canvas id="rsCv" width="1920" height="1080"></canvas></div>
      <div class="row" style="flex-wrap:wrap;margin-top:8px"><span class="muted">Layout:</span>${Object.entries(LAYOUTS).map(([k, n]) => `<button class="btn sm" data-lay="${k}" type="button">${n}</button>`).join("")}
        <span style="flex:1"></span><label class="chk inl"><input type="checkbox" id="rsListen"> Listen to the mix</label></div>
      <p class="muted" id="rsNote" style="font-size:12px;margin:6px 0 0"></p>
    </div>
    <div class="panel rs-con">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2 style="margin:0">Producer console</h2><div class="row" style="flex-wrap:wrap" id="rsLive"></div></div>
      <div class="row rs-tabs" style="flex-wrap:wrap;margin:8px 0">${Object.entries(PANES).map(([k, n]) => `<button class="btn sm" type="button" data-pane="${k}">${n}</button>`).join("")}</div>
      <section data-p="vis" class="stack">
        <div class="row" style="flex-wrap:wrap"><label class="btn sm green" style="cursor:pointer">+ Pictures or videos from this computer<input type="file" id="rsFiles" accept="image/*,video/*" multiple hidden></label><button class="btn sm" id="rsLib" type="button">From the clip library</button><button class="btn sm" id="rsShare" type="button">Share a screen</button></div>
        <div id="rsLibList" class="rs-items" hidden></div>
        <div id="rsItems" class="rs-items"></div>
        <p class="muted" style="font-size:12px;margin:0">Full screen fills the frame (the topic strap stays). Beside the people puts it in the big box with the people next to it. A video's sound goes into the recording.</p></section>
      <section data-p="gfx" class="stack" hidden>
        <div class="row" style="flex-wrap:wrap"><label style="flex:1;min-width:150px">Person<select id="gA"></select></label><label style="flex:1;min-width:150px">Second person (face-off)<select id="gB"></select></label></div>
        <label>Words (breaking news, next topic, quote)<input id="gText" placeholder="e.g. বাজেটে কৃষিতে বরাদ্দ বাড়ল" data-no-tr></label>
        <div class="rs-gfx">${Object.entries(GFX).map(([k, g]) => `<button class="btn" type="button" data-gfx="${k}">${g.name}<small class="muted">${g.secs ? `${g.secs} seconds` : "until taken off"}</small></button>`).join("")}</div></section>
      <section data-p="pts" class="stack" hidden>
        <label>Title<input id="pTitle" placeholder="e.g. মূল কথা" data-no-tr></label>
        <label>Pointers<textarea id="pList" rows="5" placeholder="One pointer on each line" data-no-tr></textarea></label>
        <div class="row" style="flex-wrap:wrap"><button class="btn sm red" type="button" id="pShow">Show the pointers</button><button class="btn sm" type="button" id="pNext">Next pointer ▸</button><button class="btn sm" type="button" id="pAll">All of them</button><button class="btn sm" type="button" id="pReset">From the first</button><span class="muted" id="pStat"></span></div>
        <p class="muted" style="font-size:12px;margin:0">The pointers come up in a panel beside the people, one at a time as you press Next.</p></section>
      <section data-p="text" class="stack" hidden>
        <div class="row"><label style="flex:1">Programme<select id="rsShow">${Object.entries(SHOWS).map(([k, n]) => `<option value="${k}" data-no-tr>${n}</option>`).join("")}<option value="custom">Your own label…</option></select></label>
          <label style="flex:1">Programme name<input id="rsProg" placeholder="e.g. প্রাইম টাইম" data-no-tr></label></div>
        <input id="rsShowLabel" placeholder="Label (e.g. মুখোমুখি)" data-no-tr hidden>
        <label>Topic<input id="rsTopic" placeholder="e.g. রাজ্যের বাজেট: কার লাভ, কার ক্ষতি?" data-no-tr></label>
        <label>Banners<textarea id="rsBanners" rows="3" placeholder="One banner on each line; bring each up below" data-no-tr></textarea></label>
        <div id="rsBanList" class="row" style="flex-wrap:wrap"></div>
        <label>Ticker<textarea id="rsTicker" rows="2" placeholder="Lines for the ticker, one on each line" data-no-tr></textarea></label>
        <label class="chk inl"><input type="checkbox" id="rsTickOn"> Show the ticker</label></section>
      <section data-p="look" class="stack" hidden>
        <div class="row"><label style="flex:1">Shape<select id="rsShape"><option value="h">Horizontal 16:9 · 1920×1080</option><option value="v">Vertical 9:16 · 1080×1920</option></select></label>
          <label style="flex:1">Background<select id="rsTheme">${Object.entries(THEMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}<option value="pic">Your picture</option></select></label></div>
        <div class="row" style="flex-wrap:wrap"><label class="btn sm" style="cursor:pointer">Background picture<input type="file" id="rsBg" accept="image/*" hidden></label><label class="btn sm" style="cursor:pointer">Overlay picture (PNG)<input type="file" id="rsOv" accept="image/png,image/webp" hidden></label><button class="btn sm" id="rsOvOff" type="button" hidden>Remove the overlay</button></div></section>
    </div></div>
    <div class="stack rs-side">
      <div class="panel stack"><h2>Room</h2>
        <div class="row"><select id="rsRoom" style="flex:1"></select></div>
        <form id="rsNew" class="row"><input name="title" placeholder="New room (e.g. সন্ধ্যার বিতর্ক)" required data-no-tr style="flex:1"><button class="btn sm">Make room</button></form>
        <form id="rsInv" class="row" style="flex-wrap:wrap"><select name="role"><option value="host">Anchor</option><option value="guest">Guest</option></select><input name="name" placeholder="Name" data-no-tr style="flex:1;min-width:110px"><input name="title" placeholder="Title" data-no-tr style="flex:1;min-width:110px"><button class="btn sm green">Invite</button></form>
        <div id="rsPeople" class="stack"></div></div>
    </div></div>`;

  const cv = $("#rsCv", el), ctx = cv.getContext("2d");
  const logo = new Image(); logo.src = "/brand/logo-sm.webp"; logo.onload = () => { R.logo = logo; };

  /* ---------- sound: everyone's microphone mixed into one track ---------- */
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const mix = ac.createMediaStreamDestination(), monitor = ac.createGain(); monitor.gain.value = 0;
  const bus = ac.createGain(); bus.connect(mix); bus.connect(monitor); monitor.connect(ac.destination);
  // (Chrome keeps a remote stream's sound silent to Web Audio unless it also plays in an element)
  const feed = (key, stream) => {
    const p = R.people[key] ||= { mute: false, on: true };
    if (p.src?.stream === stream || !stream.getAudioTracks().length) return;
    try { p.src?.node.disconnect(); } catch { /* none */ }
    const tag = new Audio(); tag.muted = true; tag.srcObject = stream; tag.play().catch(() => {});
    const node = ac.createMediaStreamSource(stream), gain = ac.createGain(), meter = ac.createAnalyser();
    meter.fftSize = 512; node.connect(meter); node.connect(gain); gain.connect(bus); gain.gain.value = p.mute ? 0 : 1;
    p.src = { stream, node, gain, meter, tag, buf: new Uint8Array(meter.fftSize) };
  };
  const level = p => { if (!p?.src) return 0; p.src.meter.getByteTimeDomainData(p.src.buf); let s = 0; for (const v of p.src.buf) { const d = (v - 128) / 128; s += d * d; } return Math.sqrt(s / p.src.buf.length); };

  /* ---------- the room: who is in it, and their pictures ---------- */
  async function loadRooms() {
    try { const d = await api("/api/admin/studio/rooms"); R.rooms = d.rooms.filter(r => r.status === "open"); } catch (e) { fail(e); R.rooms = []; }
    if (!room()) { R.roomId = R.rooms[0]?.id || ""; restore(); fill(); }
    $("#rsRoom", el).innerHTML = R.rooms.map(r => `<option value="${r.id}" ${r.id === R.roomId ? "selected" : ""} data-no-tr>${esc(r.title)}</option>`).join("") || `<option value="">No open room: make one</option>`;
    drawPeople(); pullAll();
  }
  function connect() {
    R.ws?.close(); R.live = {};
    if (!R.roomId || !R.alive) return;
    const ws = R.ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws/room/${R.roomId}`);
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === "room") { R.live = m.state || {}; drawPeople(); pullAll(); } };
    ws.onclose = () => { if (R.ws === ws && R.alive) setTimeout(connect, 3000); };
  }
  // The people in the frame: the anchor first, then the guests in the order they were invited.
  const cast = () => {
    const r = room(); if (!r) return [];
    return r.guests.filter(g => g.state !== "left").map(g => ({ ...g, ...(R.live.guests?.[g.id] || {}), id: g.id, role: g.role }))
      .sort((a, b) => (b.role === "host") - (a.role === "host")).slice(0, MAX);
  };
  function pullAll() {
    const r = room(); if (!r || r.effectiveMode === "vdo") return;
    for (const g of cast()) {
      const sid = g.sessionId, tr = g.tracks || {};
      if (!sid || !tr.video) continue;
      const have = R.pulls[g.id];
      if (have?.sessionId === sid) continue;
      try { have?.pc?.close(); } catch { /* none */ }
      R.pulls[g.id] = { sessionId: sid };
      pull([{ sessionId: sid, trackName: tr.video }, { sessionId: sid, trackName: tr.audio }], {}).then(x => {
        if (!R.alive) return x.pc.close();
        R.pulls[g.id] = { ...x, sessionId: sid };
        const v = R.vids[g.id] ||= Object.assign(document.createElement("video"), { muted: true, playsInline: true, autoplay: true });
        v.srcObject = x.stream; v.play().catch(() => {});
        x.pc.addEventListener("track", () => feed(g.id, x.stream));
        feed(g.id, x.stream);
      }).catch(() => { delete R.pulls[g.id]; });
    }
  }
  function drawPeople() {
    const r = room(), box = $("#rsPeople", el); if (!box) return;
    if (r?.effectiveMode === "vdo") { box.innerHTML = `<p class="muted">This room runs through VDO.Ninja, whose pictures cannot be recorded here. Set the room to Cloudflare Realtime in the Live studio.</p>`; return; }
    const list = cast();
    box.innerHTML = list.map(g => {
      const p = R.people[g.id] ||= { mute: false, on: true };
      const state = !g.online ? `<span class="tag">Not joined</span>` : R.pulls[g.id]?.stream ? `<span class="tag green">In</span>` : `<span class="tag amber">Joining</span>`;
      return `<div class="clip rs-p"><div style="flex:1;min-width:0"><b data-no-tr>${esc(g.name || "—")}</b> <small class="muted">${g.role === "host" ? "Anchor" : "Guest"}</small> ${state}<br><small data-no-tr class="muted">${esc(g.title || "")}</small>
        <div class="row" style="margin-top:4px;flex-wrap:wrap"><label class="chk inl"><input type="checkbox" data-on="${g.id}" ${p.on ? "checked" : ""}> On screen</label><label class="chk inl"><input type="checkbox" data-mute="${g.id}" ${p.mute ? "checked" : ""}> Muted</label><button class="btn sm" type="button" data-solo="${g.id}">Alone</button><button class="btn sm" type="button" data-copy="${esc(g.link || "")}">Copy link</button><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`রাষ্ট্রিক্স ২৪×৭ নিউজ স্টুডিওর লিংক: ${g.link || ""}\nহেডফোন পরে, ফোনটি স্থির রেখে যোগ দিন।`)}">WhatsApp</a></div></div></div>`;
    }).join("") || `<p class="muted">Invite the anchor (as Anchor) and up to four guests. Each gets a link for their phone or computer.</p>`;
    if ((r?.guests.filter(g => g.state !== "left").length || 0) > MAX) box.insertAdjacentHTML("beforeend", `<p class="muted">Only the anchor and four guests fit in the frame.</p>`);
    $$("[data-on]", box).forEach(c => c.onchange = () => { R.people[c.dataset.on].on = c.checked; });
    $$("[data-mute]", box).forEach(c => c.onchange = () => { const p = R.people[c.dataset.mute]; p.mute = c.checked; if (p.src) p.src.gain.gain.value = p.mute ? 0 : 1; });
    $$("[data-solo]", box).forEach(b => b.onclick = () => { R.solo = b.dataset.solo; R.layout = "solo"; marks(); });
    people();
    $$("[data-copy]", box).forEach(b => b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Link copied.")).catch(() => prompt("The link:", b.dataset.copy)));
  }

  /* ---------- the frame ---------- */
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const cover = (src, sw, sh, x, y, w, h) => { const s = Math.max(w / sw, h / sh), dw = sw * s, dh = sh * s; ctx.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); };
  const fit = (text, maxW, size, weight = 700, min = 0.62) => {
    let s = size; ctx.font = `${weight} ${s}px ${FONT}`;
    while (s > size * min && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px ${FONT}`; }
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text; while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1); return `${t}…`;
  };
  // Boxes for n people (and the screen or clip), inside the area left by the straps.
  function grid(n, x, y, w, h, gap, cols) {
    const rows = Math.ceil(n / cols), bw = (w - gap * (cols - 1)) / cols, bh = (h - gap * (rows - 1)) / rows, out = [];
    for (let i = 0; i < n; i++) { const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols, off = (cols - inRow) * (bw + gap) / 2; out.push({ x: x + off + (i % cols) * (bw + gap), y: y + row * (bh + gap), w: bw, h: bh }); }
    return out;
  }
  function boxes(n, media, panel) {
    const v = R.shape === "v", g = 20, X = v ? 36 : 48, Y = v ? 190 : 100;
    let w = W() - 2 * X, h = H() - Y - (v ? 330 : 200), pb = null;
    if (panel) { if (v) { const ph = Math.round(h * 0.42); pb = { x: X, y: Y + h - ph, w, h: ph }; h -= ph + g; } else { const pw = Math.round(w * 0.36); pb = { x: X + w - pw, y: Y, w: pw, h }; w -= pw + g; } }
    return { ...arrange(n, media, X, Y, w, h, g, v), panel: pb };
  }
  function arrange(n, media, X, Y, w, h, g, v) {
    const lay = R.layout;
    if (media) {
      if (!n) return { media: { x: X, y: Y, w, h }, people: [] };
      if (v) { const mh = Math.round(h * 0.5); return { media: { x: X, y: Y, w, h: mh }, people: grid(n, X, Y + mh + g, w, h - mh - g, g, n > 2 ? 2 : n) }; }
      const mw = Math.round(w * 0.7); return { media: { x: X, y: Y, w: mw, h }, people: grid(n, X + mw + g, Y, w - mw - g, h, g, n > 3 ? 2 : 1) };
    }
    if (n <= 1) return { people: n ? [{ x: X, y: Y, w, h }] : [] };
    if (lay === "anchor" || (lay === "auto" && n === 5)) {
      if (v) { const ah = Math.round(h * (lay === "anchor" ? 0.5 : 0.4)); return { people: [{ x: X, y: Y, w, h: ah }, ...grid(n - 1, X, Y + ah + g, w, h - ah - g, g, 2)] }; }
      const aw = Math.round(w * (lay === "anchor" ? 0.6 : 0.4)); return { people: [{ x: X, y: Y, w: aw, h }, ...grid(n - 1, X + aw + g, Y, w - aw - g, h, g, n - 1 > 2 ? 2 : 1)] };
    }
    if (v) return { people: grid(n, X, Y, w, h, g, n >= 4 ? 2 : 1) };
    return { people: grid(n, X, Y, w, h, g, n === 4 ? 2 : n === 5 ? 3 : n) };
  }
  function background() {
    const w = W(), h = H();
    if (R.theme === "pic" && R.bg) { cover(R.bg, R.bg.naturalWidth, R.bg.naturalHeight, 0, 0, w, h); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(0, 0, w, h); return; }
    const c = { maroon: ["#5b0a0e", "#170204", "rgba(212,160,23,.07)"], navy: ["#14204a", "#050816", "rgba(170,4,4,.09)"], light: ["#f4efe6", "#d6cab6", "rgba(212,160,23,.16)"] }[R.theme] || ["#5b0a0e", "#170204", "rgba(212,160,23,.07)"];
    const gr = ctx.createLinearGradient(0, 0, w * 0.3, h); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.strokeStyle = c[2]; ctx.lineWidth = 46;
    for (let i = -2; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i * w / 6, 0); ctx.lineTo(i * w / 6 + h * 0.55, h); ctx.stroke(); }
    ctx.restore();
    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.45)"); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }
  function person(g, b, lit) {
    const v = R.vids[g.id], r = 18, p = R.people[g.id];
    ctx.save(); rr(b.x, b.y, b.w, b.h, r); ctx.clip(); ctx.fillStyle = "#1b0a0c"; ctx.fillRect(b.x, b.y, b.w, b.h);
    if (v && v.readyState >= 2 && v.videoWidth) cover(v, v.videoWidth, v.videoHeight, b.x, b.y, b.w, b.h);
    else {
      const d = Math.min(b.w, b.h) * 0.34; ctx.fillStyle = "#3b1216"; ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h / 2 - d * 0.15, d / 2, 0, 7); ctx.fill();
      ctx.fillStyle = GOLD; ctx.font = `700 ${Math.round(d * 0.42)}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText((g.name || "?").trim().slice(0, 1), b.x + b.w / 2, b.y + b.h / 2 - d * 0.15); ctx.textAlign = "left";
    }
    // (the name strap: the name on red, the title under it)
    const s = Math.max(40, Math.min(66, b.h * 0.12)), name = (g.name || "").trim(), title = (g.title || "").trim();
    if (name) {
      const maxW = b.w - 36, nm = fit(name, maxW - 40, Math.round(s * 0.56)), nw = ctx.measureText(nm).width + 40;
      const ty = b.y + b.h - (title ? s * 1.72 : s) - 14;
      ctx.fillStyle = RED; ctx.fillRect(b.x + 14, ty, nw, s); ctx.fillStyle = GOLD; ctx.fillRect(b.x + 14, ty, 7, s);
      ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(nm, b.x + 34, ty + s / 2 + 2);
      if (title) { const tt = fit(title, maxW - 30, Math.round(s * 0.4), 600); const tw = ctx.measureText(tt).width + 30; ctx.fillStyle = "rgba(10,6,6,.86)"; ctx.fillRect(b.x + 14, ty + s, tw, s * 0.72); ctx.fillStyle = "#f6d77a"; ctx.fillText(tt, b.x + 29, ty + s + s * 0.36 + 1); }
    }
    if (p?.mute) { ctx.fillStyle = "rgba(0,0,0,.6)"; rr(b.x + b.w - 66, b.y + 14, 52, 40, 8); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = `700 22px ${FONT}`; ctx.textBaseline = "middle"; ctx.fillText("🔇", b.x + b.w - 54, b.y + 35); }
    ctx.restore();
    ctx.save(); rr(b.x, b.y, b.w, b.h, r); ctx.lineWidth = lit ? 7 : 3; ctx.strokeStyle = lit ? "#FFD24A" : GOLD; if (lit) { ctx.shadowColor = "rgba(255,210,74,.7)"; ctx.shadowBlur = 24; } ctx.stroke(); ctx.restore();
  }
  const dims = m => [m.videoWidth || m.naturalWidth || 0, m.videoHeight || m.naturalHeight || 0];
  const ready = m => m && (m.tagName === "IMG" ? m.complete && m.naturalWidth : m.readyState >= 2 && m.videoWidth);
  function mediaBox(b) {
    const m = R.vis?.item.el; ctx.save(); rr(b.x, b.y, b.w, b.h, 14); ctx.clip(); ctx.fillStyle = "#000"; ctx.fillRect(b.x, b.y, b.w, b.h);
    if (ready(m)) { const [mw, mh] = dims(m), s = Math.min(b.w / mw, b.h / mh), dw = mw * s, dh = mh * s; ctx.drawImage(m, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh); }
    ctx.restore(); ctx.save(); rr(b.x, b.y, b.w, b.h, 14); ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke(); ctx.restore();
  }
  // (full screen: the whole picture, on a blurred, darkened copy of itself)
  function fullVisual() {
    const m = R.vis.item.el, w = W(), h = H(); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
    if (!ready(m)) return; const [mw, mh] = dims(m);
    ctx.save(); ctx.filter = "blur(28px) brightness(.45)"; cover(m, mw, mh, -40, -40, w + 80, h + 80); ctx.restore();
    const s = Math.min(w / mw, h / mh), dw = mw * s, dh = mh * s; ctx.drawImage(m, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  const showLabel = () => R.show === "custom" ? (R.showLabel || "").trim() : SHOWS[R.show];
  function straps(t) {
    const v = R.shape === "v", w = W(), h = H(), X = v ? 36 : 48;
    // (the programme's name, top left)
    if (R.prog.trim()) { ctx.font = `700 ${v ? 44 : 38}px ${FONT}`; const pn = fit(R.prog.trim(), w - 2 * X - 60, v ? 44 : 38), pw = ctx.measureText(pn).width + 56, py = v ? 70 : 28, ph = v ? 76 : 56;
      ctx.fillStyle = "rgba(0,0,0,.45)"; rr(X, py, pw, ph, ph / 2); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(pn, X + 28, py + ph / 2 + 2); }
    // (the topic strap: the programme's label on red, the topic (or a banner), the full logo)
    const sh = v ? 132 : 108, sy = h - (v ? 300 : 182), lw = Math.round((sh - 10) * (R.logo ? R.logo.naturalWidth / R.logo.naturalHeight : 0.7)) + 16;
    const label = showLabel() || "", banner = R.banner >= 0 ? R.banners[R.banner] : "";
    ctx.font = `700 ${v ? 46 : 40}px ${FONT}`; const lab = label ? fit(label, 360, v ? 46 : 40) : "", labW = lab ? ctx.measureText(lab).width + 48 : 0;
    ctx.fillStyle = "#fff"; ctx.fillRect(X, sy, w - 2 * X, sh);
    if (labW) { ctx.fillStyle = RED; ctx.fillRect(X, sy, labW, sh); ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(lab, X + 24, sy + sh / 2 + 2); }
    ctx.fillStyle = GOLD; ctx.fillRect(X, sy + sh - 6, w - 2 * X, 6);
    const tx = X + labW + 26, tw = w - 2 * X - labW - lw - 46;
    if (banner) {
      const k = Math.min(1, (t - R.bannerAt) / 350);
      ctx.save(); ctx.beginPath(); ctx.rect(X + labW, sy, w - 2 * X - labW - lw, sh - 6); ctx.clip();
      ctx.fillStyle = "#FFD24A"; ctx.fillRect(X + labW - (1 - k) * (w - 2 * X), sy, w - 2 * X - labW - lw, sh - 6);
      ctx.fillStyle = "#3a0003"; const bt = fit(banner, tw, v ? 46 : 44); ctx.textBaseline = "middle"; ctx.fillText(bt, tx - (1 - k) * (w - 2 * X), sy + (sh - 6) / 2 + 2); ctx.restore();
    } else if (R.topic.trim()) { ctx.fillStyle = "#4a0003"; const tt = fit(R.topic.trim(), tw, v ? 46 : 44); ctx.textBaseline = "middle"; ctx.fillText(tt, tx, sy + (sh - 6) / 2 + 2); }
    if (R.logo) { const lx = w - X - lw; ctx.fillStyle = "#fff"; ctx.fillRect(lx, sy, lw, sh - 6); ctx.fillStyle = GOLD; ctx.fillRect(lx, sy, 4, sh - 6); ctx.drawImage(R.logo, lx + 10, sy + 4, lw - 16, sh - 14); }
    // (the ticker)
    const lines = R.ticker.split("\n").map(x => x.trim()).filter(Boolean);
    if (R.tickerOn && lines.length) {
      const ky = sy + sh + 10, kh = v ? 64 : 54, text = lines.join("   ◆   ") + "   ◆   ";
      ctx.fillStyle = "#2a0204"; ctx.fillRect(X, ky, w - 2 * X, kh);
      ctx.save(); ctx.beginPath(); ctx.rect(X + 150, ky, w - 2 * X - 150, kh); ctx.clip();
      ctx.font = `600 ${v ? 36 : 32}px ${FONT}`; ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
      const tl = ctx.measureText(text).width, off = (t / 1000 * 130) % tl;
      for (let x = X + 160 - off; x < w; x += tl) ctx.fillText(text, x, ky + kh / 2 + 2);
      ctx.restore(); ctx.fillStyle = GOLD; ctx.fillRect(X, ky, 150, kh); ctx.fillStyle = "#3a0003"; ctx.font = `700 ${v ? 34 : 30}px ${FONT}`; ctx.fillText("খবর", X + 40, ky + kh / 2 + 2);
    }
  }
  function frame() {
    if (!R.alive) return;
    const t = performance.now(), w = W(), h = H();
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    background();
    let list = cast().filter(g => R.people[g.id]?.on !== false);
    if (R.layout === "solo") list = list.filter(g => g.id === R.solo).slice(0, 1);
    // (the speaker: the loudest, held for a moment so the light does not flicker)
    let best = "", top = 0.035; for (const g of list) { const l = R.people[g.id]?.mute ? 0 : level(R.people[g.id]); if (l > top) { top = l; best = g.id; } }
    if (best && (best === R.speaker || t - R.speakerAt > 700)) { if (best !== R.speaker) R.speakerAt = t; R.speaker = best; }
    if (!best && t - R.speakerAt > 1500) R.speaker = "";
    if (R.vis?.mode === "full") fullVisual();
    else {
      const lay = boxes(list.length, R.vis?.mode === "box", R.pts.on && R.pts.list.length);
      if (lay.media) mediaBox(lay.media);
      list.forEach((g, i) => person(g, lay.people[i], list.length > 1 && g.id === R.speaker));
      if (lay.panel) drawPointers(ctx, lay.panel, R.pts, t);
      if (!list.length && !lay.media) { ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = `600 ${R.shape === "v" ? 44 : 40}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("অতিথিদের অপেক্ষায়", (lay.panel && R.shape !== "v" ? lay.panel.x - 20 : w) / 2, h * 0.42); ctx.textAlign = "left"; }
    }
    straps(t);
    if (R.gfx) { const e = (t - R.gfx.at) / 1000, len = GFX[R.gfx.kind].secs; if (len && e > len) { R.gfx = null; liveLine(); } else drawGfx(ctx, w, h, R.gfx, e, gfxData()); }
    if (R.overlay) ctx.drawImage(R.overlay, 0, 0, w, h);
    // (the countdown before the recording starts: on this screen only, not in the file)
    if (R.cd > 0) { ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(h * 0.3)}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(digits(String(R.cd)), w / 2, h / 2); ctx.textAlign = "left"; }
    if (R.rec) $("#rsTime", el).textContent = clock(recSecs());
  }
  // (drawn from a worker's clock: a page's own timers slow down to once a second when its tab is
  //  behind another, which would freeze the recording)
  const tick = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000 / 30);"], { type: "text/javascript" })));
  tick.onmessage = frame;

  /* ---------- the producer console: visuals ---------- */
  const gfxData = () => ({ logo: R.logo, prog: R.prog.trim(), label: showLabel(), topic: R.topic.trim(), person: id => { const g = cast().find(x => x.id === id); return g && { name: g.name, title: g.title, video: R.vids[g.id] }; } });
  // (a video's sound goes into the mix only, not to this computer's speakers)
  const soundOf = it => { if (it.gain || it.kind !== "video") return; try { const n = ac.createMediaElementSource(it.el); it.gain = ac.createGain(); n.connect(it.gain); it.gain.connect(bus); } catch { /* none */ } };
  function addItem(it) { it.id = Math.random().toString(36).slice(2, 9); R.items.unshift(it); drawItems(); return it; }
  function takeVis(it, mode) {
    if (R.vis && R.vis.item !== it && R.vis.item.kind === "video") R.vis.item.el.pause();
    R.vis = { item: it, mode };
    if (it.kind === "video") { ac.resume(); soundOf(it); if (it.el.ended || R.vis.fresh !== false) { it.el.currentTime = 0; } it.el.loop = !!it.loop; it.el.play().catch(() => {}); }
    drawItems(); liveLine();
  }
  function visOff() { if (!R.vis) return; if (R.vis.item.kind === "video") R.vis.item.el.pause(); R.vis = null; drawItems(); liveLine(); }
  function dropItem(it) {
    if (R.vis?.item === it) visOff();
    R.items = R.items.filter(x => x !== it);
    try { it.stream?.getTracks().forEach(x => x.stop()); } catch { /* none */ } if (it.kind === "video") it.el.removeAttribute("src"); if (it.own) URL.revokeObjectURL(it.url);
    if (it.kind === "screen" && R.people.screen?.src) { try { R.people.screen.src.node.disconnect(); } catch { /* none */ } delete R.people.screen; }
    drawItems();
  }
  function videoItem(url, name, own, thumb) {
    const v = Object.assign(document.createElement("video"), { src: url, playsInline: true, preload: "auto", crossOrigin: "anonymous" });
    const it = addItem({ kind: "video", name, url, own, thumb, el: v, loop: false });
    v.addEventListener("ended", () => { if (R.vis?.item === it && !it.loop) visOff(); });
    return it;
  }
  function drawItems() {
    const box = $("#rsItems", el); if (!box) return;
    box.innerHTML = R.items.map(it => {
      const on = R.vis?.item === it;
      const pic = it.kind === "image" ? `<img src="${esc(it.url)}" alt="">` : it.thumb ? `<img src="${esc(it.thumb)}" alt="">` : `<span class="rs-ph">${it.kind === "screen" ? "🖥" : "▶"}</span>`;
      return `<div class="rs-item ${on ? "on" : ""}"><div class="rs-th">${pic}${on ? `<span class="tag red">ON ${R.vis.mode === "full" ? "FULL" : "BOX"}</span>` : ""}</div>
        <small data-no-tr title="${esc(it.name)}">${esc(it.name)}</small>
        <div class="row" style="flex-wrap:wrap;gap:4px"><button class="btn sm ${on && R.vis.mode === "full" ? "red" : ""}" type="button" data-full="${it.id}">Full screen</button><button class="btn sm ${on && R.vis.mode === "box" ? "red" : ""}" type="button" data-box="${it.id}">Beside the people</button>
        ${on ? `<button class="btn sm" type="button" data-voff>Off</button>` : ""}${it.kind === "video" ? `<label class="chk inl"><input type="checkbox" data-loop="${it.id}" ${it.loop ? "checked" : ""}> Loop</label>` : ""}<button class="btn sm" type="button" data-rmi="${it.id}" title="Remove">×</button></div></div>`;
    }).join("") || `<p class="muted">Add pictures, videos or graphics files from this computer, or videos from the clip library. They wait here until you bring them up.</p>`;
    const find = id => R.items.find(x => x.id === id);
    $$("[data-full]", box).forEach(b => b.onclick = () => { const it = find(b.dataset.full); R.vis?.item === it && R.vis.mode === "full" ? visOff() : takeVis(it, "full"); });
    $$("[data-box]", box).forEach(b => b.onclick = () => { const it = find(b.dataset.box); R.vis?.item === it && R.vis.mode === "box" ? visOff() : takeVis(it, "box"); });
    $$("[data-voff]", box).forEach(b => b.onclick = visOff);
    $$("[data-rmi]", box).forEach(b => b.onclick = () => dropItem(find(b.dataset.rmi)));
    $$("[data-loop]", box).forEach(c => c.onchange = () => { const it = find(c.dataset.loop); it.loop = c.checked; it.el.loop = c.checked; });
  }
  $("#rsFiles", el).onchange = e => {
    for (const f of [...e.target.files].slice(0, 20)) {
      const url = URL.createObjectURL(f), name = f.name.replace(/\.\w+$/, "");
      if (f.type.startsWith("image/")) { const i = new Image(); i.src = url; addItem({ kind: "image", name, url, own: true, el: i }); }
      else if (f.type.startsWith("video/")) videoItem(url, name, true);
    }
    e.target.value = "";
  };
  $("#rsLib", el).onclick = async () => {
    const box = $("#rsLibList", el);
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false; box.innerHTML = `<p class="muted">Loading the clip library…</p>`;
    try { R.lib = (await api("/api/admin/clips")).clips.filter(c => /^video\//.test(c.mime || "")); } catch (x) { box.innerHTML = ""; return fail(x); }
    box.innerHTML = R.lib.map((c, i) => `<div class="rs-item"><div class="rs-th">${c.thumb ? `<img src="${esc(c.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="rs-ph">▶</span>`}</div><small data-no-tr title="${esc(c.title || "")}">${esc(c.title || c.filename || "Clip")}</small><button class="btn sm green" type="button" data-lib="${i}">+ Add</button></div>`).join("") || `<p class="muted">The clip library has no videos.</p>`;
    $$("[data-lib]", box).forEach(b => b.onclick = () => { const c = R.lib[+b.dataset.lib]; videoItem(c.url, c.title || c.filename || "Clip", false, c.thumb); b.disabled = true; b.textContent = "Added"; });
  };
  $("#rsShare", el).onclick = async () => {
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: { ideal: 1920 } }, audio: true });
      const v = Object.assign(document.createElement("video"), { muted: true, playsInline: true, autoplay: true, srcObject: st }); v.play().catch(() => {});
      const it = addItem({ kind: "screen", name: "Shared screen", el: v, stream: st });
      if (st.getAudioTracks().length) feed("screen", st);
      st.getVideoTracks()[0].addEventListener("ended", () => dropItem(it));
      takeVis(it, "box");
    } catch (x) { if (x.name !== "NotAllowedError") fail(x); }
  };

  /* ---------- the producer console: graphics and pointers ---------- */
  function liveLine() {
    const L = $("#rsLive", el); if (!L) return;
    const bits = [R.vis && `<span class="tag red">Visual: <span data-no-tr>${esc(R.vis.item.name)}</span></span>`, R.gfx && `<span class="tag red">${esc(GFX[R.gfx.kind].name)}</span>`, R.pts.on && `<span class="tag red">Pointers ${digits(String(R.pts.shown))}/${digits(String(R.pts.list.length))}</span>`, R.banner >= 0 && `<span class="tag red">Banner</span>`].filter(Boolean);
    L.innerHTML = bits.join("") + (bits.length ? `<button class="btn sm" type="button" id="rsClear">Clear the screen</button>` : `<span class="muted">Nothing extra on screen</span>`);
    $("#rsClear", L)?.addEventListener("click", () => { visOff(); R.gfx = null; R.pts.on = false; R.banner = -1; marks(); ptsMarks(); liveLine(); });
  }
  const people = () => { const opts = cast().map(g => `<option value="${g.id}" data-no-tr>${esc(g.name || "—")}${g.role === "host" ? " (anchor)" : ""}</option>`).join(""); for (const [id, first] of [["#gA", ""], ["#gB", 1]]) { const s = $(id, el); if (!s) continue; const was = s.value; s.innerHTML = `<option value="">—</option>${opts}`; s.value = was || (cast()[first === 1 ? 1 : 0]?.id || ""); if (first === 1 && !was) s.value = cast()[2]?.id || cast()[1]?.id || ""; } };
  $$("[data-gfx]", el).forEach(b => b.onclick = () => {
    const k = b.dataset.gfx, need = GFX[k].needs, a = $("#gA", el).value, bb = $("#gB", el).value, text = $("#gText", el).value.trim();
    if (R.gfx?.kind === k) { R.gfx = null; liveLine(); return; }
    if (need.includes("a") && !a && k !== "quote") return toast("Choose the person first.", true);
    if (k === "vs" && (!bb || bb === a)) return toast("Choose two different people for the face-off.", true);
    if (k === "quote" && !text) return toast("Write the quote in Words.", true);
    R.gfx = { kind: k, at: performance.now(), data: { a, b: bb, text: text || (k === "breaking" ? R.banners[0] || "" : "") } };
    liveLine();
  });
  const ptsMarks = () => {
    $("#pShow", el).textContent = R.pts.on ? "Hide the pointers" : "Show the pointers";
    $("#pShow", el).classList.toggle("red", !R.pts.on);
    $("#pStat", el).textContent = R.pts.list.length ? `${digits(String(R.pts.shown))} of ${digits(String(R.pts.list.length))} shown` : "";
    liveLine();
  };
  $("#pTitle", el).oninput = e => { R.pts.title = e.target.value; keep(); };
  $("#pList", el).oninput = e => { R.pts.list = e.target.value.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 10); R.pts.shown = Math.min(R.pts.shown, R.pts.list.length); keep(); ptsMarks(); };
  $("#pShow", el).onclick = () => { if (!R.pts.list.length) return toast("Write the pointers first.", true); R.pts.on = !R.pts.on; if (R.pts.on && !R.pts.shown) { R.pts.shown = 1; R.pts.at = performance.now(); } ptsMarks(); };
  $("#pNext", el).onclick = () => { if (!R.pts.list.length) return toast("Write the pointers first.", true); R.pts.on = true; if (R.pts.shown < R.pts.list.length) { R.pts.shown++; R.pts.at = performance.now(); } ptsMarks(); };
  $("#pAll", el).onclick = () => { if (!R.pts.list.length) return; R.pts.on = true; R.pts.shown = R.pts.list.length; R.pts.at = performance.now() - 1000; ptsMarks(); };
  $("#pReset", el).onclick = () => { R.pts.shown = R.pts.list.length ? 1 : 0; R.pts.at = performance.now(); ptsMarks(); };
  const pane = k => { R.pane = k; $$("[data-pane]", el).forEach(b => b.classList.toggle("on", b.dataset.pane === k)); $$("section[data-p]", el).forEach(x => { x.hidden = x.dataset.p !== k; }); };
  $$("[data-pane]", el).forEach(b => b.onclick = () => pane(b.dataset.pane));

  /* ---------- the producer's words and the look ---------- */
  const marks = () => {
    $$("[data-lay]", el).forEach(b => b.classList.toggle("on", b.dataset.lay === R.layout));
    $("#rsBanList", el).innerHTML = R.banners.map((b, i) => `<button class="btn sm ${i === R.banner ? "red" : ""}" type="button" data-ban="${i}" data-no-tr>${esc(b.length > 34 ? `${b.slice(0, 33)}…` : b)}</button>`).join("") + (R.banners.length ? `<button class="btn sm" type="button" data-ban="-1">Hide the banner</button>` : "");
    $$("[data-ban]", el).forEach(b => b.onclick = () => { const i = +b.dataset.ban; R.banner = R.banner === i ? -1 : i; R.bannerAt = performance.now(); marks(); liveLine(); });
  };
  const fill = () => {
    $("#rsShow", el).value = R.show; $("#rsShowLabel", el).hidden = R.show !== "custom"; $("#rsShowLabel", el).value = R.showLabel; $("#rsProg", el).value = R.prog; $("#rsTopic", el).value = R.topic;
    $("#rsTicker", el).value = R.ticker; $("#rsTickOn", el).checked = R.tickerOn; $("#rsBanners", el).value = R.banners.join("\n"); $("#rsTheme", el).value = R.theme === "pic" && !R.bg ? "maroon" : R.theme; $("#rsShape", el).value = R.shape; $("#pTitle", el).value = R.pts.title; $("#pList", el).value = R.pts.list.join("\n"); marks(); ptsMarks();
  };
  $$("[data-lay]", el).forEach(b => b.onclick = () => {
    const k = b.dataset.lay;
    if (k === "solo") { const first = cast().find(g => R.people[g.id]?.on !== false); if (!first) return toast("No one is on screen yet."); R.solo = R.solo && cast().some(g => g.id === R.solo) ? R.solo : first.id; toast("Press “Alone” on a person to choose who."); }
    R.layout = k; keep(); marks();
  });
  $("#rsShow", el).onchange = e => { R.show = e.target.value; $("#rsShowLabel", el).hidden = R.show !== "custom"; keep(); };
  $("#rsShowLabel", el).oninput = e => { R.showLabel = e.target.value; keep(); };
  $("#rsProg", el).oninput = e => { R.prog = e.target.value; keep(); };
  $("#rsTopic", el).oninput = e => { R.topic = e.target.value; keep(); };
  $("#rsTicker", el).oninput = e => { R.ticker = e.target.value; keep(); };
  $("#rsTickOn", el).onchange = e => { R.tickerOn = e.target.checked; keep(); };
  $("#rsBanners", el).oninput = e => { R.banners = e.target.value.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 20); if (R.banner >= R.banners.length) R.banner = -1; keep(); marks(); };
  $("#rsTheme", el).onchange = e => { R.theme = e.target.value; if (R.theme === "pic" && !R.bg) toast("Choose a background picture."); keep(); };
  $("#rsShape", el).onchange = e => { if (R.rec) { e.target.value = R.shape; return toast("The shape cannot change while recording."); } R.shape = e.target.value; $(".rs-stage", el).className = `rs-stage ${R.shape}`; };
  const pic = (f, cb) => { if (!f) return; const i = new Image(); i.onload = () => cb(i); i.src = URL.createObjectURL(f); };
  $("#rsBg", el).onchange = e => pic(e.target.files[0], i => { R.bg = i; R.theme = "pic"; $("#rsTheme", el).value = "pic"; keep(); });
  $("#rsOv", el).onchange = e => pic(e.target.files[0], i => { R.overlay = i; $("#rsOvOff", el).hidden = false; });
  $("#rsOvOff", el).onclick = () => { R.overlay = null; $("#rsOvOff", el).hidden = true; };
  $("#rsListen", el).onchange = e => { R.listen = e.target.checked; ac.resume(); monitor.gain.value = R.listen ? 1 : 0; };
  $("#rsRoom", el).onchange = e => { R.roomId = localStorage.recRoom = e.target.value; restore(); fill(); connect(); drawPeople(); pullAll(); };
  $("#rsNew", el).onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try { const d = await api("/api/admin/studio/rooms", { method: "POST", body: { title: f.title, channel: "h", mode: "realtime" } }); R.roomId = localStorage.recRoom = d.id; e.target.reset(); restore(); await loadRooms(); fill(); connect(); toast("Room made. Invite the anchor and the guests."); } catch (x) { fail(x); }
  };
  $("#rsInv", el).onsubmit = async e => {
    e.preventDefault(); if (!R.roomId) return toast("Make a room first.");
    const f = Object.fromEntries(new FormData(e.target));
    try { const d = await api(`${roomPath(R.roomId)}/guests`, { method: "POST", body: f }); e.target.reset(); await navigator.clipboard?.writeText(d.link).catch(() => {}); toast("Invited. The link is copied: send it to them."); await loadRooms(); } catch (x) { fail(x); }
  };

  /* ---------- recording into a file on this computer ---------- */
  const recSecs = () => { const r = R.rec; if (!r) return 0; return (r.done + (r.paused ? 0 : performance.now() - r.from)) / 1000; };
  const tellRoom = async (state, text) => {
    if (!R.roomId) return;
    await Promise.all(cast().filter(g => R.people[g.id]?.on !== false && g.online).map(g => api(`${roomPath(R.roomId)}/guests/${g.id}`, { method: "PUT", body: { state } }).catch(() => {})));
    if (text) await Promise.all(cast().filter(g => g.online).map(g => api(`${roomPath(R.roomId)}/guests/${g.id}/cmd`, { method: "POST", body: { cmd: "message", text } }).catch(() => {})));
  };
  $("#rsRec", el).onclick = async () => {
    if (R.rec || R.cd) return;
    const type = pickType(); if (!type) return toast("This browser cannot record video. Use Chrome or Edge on a computer.", true);
    const ext = type.startsWith("video/mp4") ? "mp4" : "webm", stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).replace(/[: ]/g, "-").slice(0, 16);
    const name = `rashtrix-${(R.prog || showLabel() || "studio").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 40) || "studio"}-${stamp}.${ext}`;
    // (straight into a file on this computer where the browser allows it; otherwise kept in memory)
    let file = null;
    if (window.showSaveFilePicker) {
      try { const hnd = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "Video", accept: { [ext === "mp4" ? "video/mp4" : "video/webm"]: [`.${ext}`] } }] }); file = await hnd.createWritable(); }
      catch (e) { if (e.name === "AbortError") return; file = null; }
    }
    ac.resume();
    await tellRoom("onair", "রেকর্ডিং শুরু হচ্ছে। ক্যামেরার দিকে তাকান।");
    api(`${roomPath(R.roomId)}/countdown`, { method: "POST", body: { seconds: 5 } }).catch(() => {});
    for (let i = 5; i > 0; i--) { R.cd = i; await new Promise(r => setTimeout(r, 1000)); if (!R.alive) return; }
    R.cd = 0;
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...mix.stream.getAudioTracks()]);
    const mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
    const rec = R.rec = { mr, file, chunks: [], q: Promise.resolve(), from: performance.now(), done: 0, paused: false, name, type, bytes: 0 };
    mr.ondataavailable = e => { if (!e.data.size) return; rec.bytes += e.data.size; if (rec.file) rec.q = rec.q.then(() => rec.file.write(e.data)).catch(err => { rec.err = err; }); else rec.chunks.push(e.data); };
    mr.onstop = async () => {
      await rec.q;
      if (rec.file) { try { await rec.file.close(); toast(rec.err ? "The file could not be written to the end." : `Saved on this computer: ${rec.name}`, !!rec.err); } catch (e) { fail(e); } }
      else { const url = URL.createObjectURL(new Blob(rec.chunks, { type: rec.type })); $("#rsNote", el).innerHTML = `<a class="btn green" href="${url}" download="${esc(rec.name)}">Download the recording (${digits((rec.bytes / 1048576).toFixed(0))} MB)</a>`; $("#rsNote a", el).click(); }
      stream.getVideoTracks().forEach(t => t.stop());
    };
    mr.start(1000);
    $("#rsRec", el).hidden = true; $("#rsPause", el).hidden = false; $("#rsStop", el).hidden = false; $("#rsTime", el).classList.add("red");
    note();
  };
  $("#rsPause", el).onclick = () => {
    const r = R.rec; if (!r) return;
    if (r.paused) { r.mr.resume(); r.paused = false; r.from = performance.now(); $("#rsPause", el).textContent = "Pause"; }
    else { r.mr.pause(); r.paused = true; r.done += performance.now() - r.from; $("#rsPause", el).textContent = "Go on recording"; }
  };
  $("#rsStop", el).onclick = async () => {
    const r = R.rec; if (!r) return;
    R.rec = null; r.mr.stop();
    $("#rsRec", el).hidden = false; $("#rsPause", el).hidden = true; $("#rsPause", el).textContent = "Pause"; $("#rsStop", el).hidden = true; $("#rsTime", el).classList.remove("red");
    tellRoom("ready", "রেকর্ডিং শেষ হয়েছে। ধন্যবাদ।");
    note();
  };
  const note = () => {
    const n = $("#rsNote", el); if (!n || n.querySelector("a")) return;
    n.textContent = R.rec ? `Recording ${R.shape === "v" ? "1080×1920" : "1920×1080"} at 30 frames a second${R.rec.file ? ", straight into the file you chose" : ", kept in this browser until you stop"}. Keep this window open (it can be behind others).`
      : `The recording is made on this computer (Chrome or Edge), in HD: ${R.shape === "v" ? "1080×1920" : "1920×1080"}, 30 frames a second. Guests' pictures come at the quality their camera and network give (up to 720p).`;
  };

  restore(); fill(); note(); pane("vis"); drawItems(); loadRooms().then(connect);
  const poll = setInterval(() => { if (!R.rec) loadRooms(); }, 20000);
  window.addEventListener("beforeunload", R.unload = e => { if (R.rec) { e.preventDefault(); e.returnValue = ""; } });
  return {
    destroy() {
      if (R.rec) { try { R.rec.mr.stop(); } catch { /* none */ } }
      R.alive = false; clearInterval(poll); tick.terminate(); R.ws?.close(); [...R.items].forEach(dropItem);
      Object.values(R.pulls).forEach(p => { try { p.pc?.close(); } catch { /* none */ } });
      window.removeEventListener("beforeunload", R.unload); ac.close().catch(() => {});
    },
    recording: () => !!R.rec,
  };
}
