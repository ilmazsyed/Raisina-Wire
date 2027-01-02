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
import { pull, publish, watch, keepAwake } from "./rtc.js";
import { mountSfx, BED_NAMES } from "./recsfx.js";
import { digits } from "./i18n.js";
import { GFX, THEMES, SET3D, drawSetFx, drawHead, drawGfx, drawPointers, drawBackground, drawPerson, drawMedia, drawStraps, strapTop } from "./recgfx.js";

const MAX = 5;   // the anchor and four guests
const SHOWS = { debate: "বিতর্ক", interview: "সাক্ষাৎকার", discussion: "আলোচনা", special: "বিশেষ সাক্ষাৎকার" };
const LAYOUTS = { auto: "Auto", grid: "Side by side", anchor: "Anchor + guests", top: "Anchor on top", pip: "Picture in picture", solo: "One person",
  vis: "Guests + visual", vismid: "Visual in the middle", gfx: "Guests + graphic", gfxmid: "Graphic in the middle" };
// (what can play in the graphics window of the "+ graphic" layouts)
const WINS = { globe: "World globe", chart: "Bar chart", bumper: "Logo", head: "Headline card" };
// (a small drawing of each layout for its button: boxes as [x, y, w, h] out of 48 by 27; "m" is the visual, "g" the graphic)
const ICONS = { auto: [[3, 4, 20, 14], [25, 4, 20, 14]], grid: [[2, 8, 10.5, 9], [13.5, 8, 10.5, 9], [25, 8, 10.5, 9], [36, 8, 10.5, 9]], anchor: [[2, 3, 24, 17], [28, 3, 8, 8], [38, 3, 8, 8], [28, 12, 8, 8], [38, 12, 8, 8]],
  top: [[8, 2, 32, 12], [3, 15.5, 9.5, 6], [14, 15.5, 9.5, 6], [25, 15.5, 9.5, 6], [36, 15.5, 9.5, 6]], pip: [[2, 2, 44, 19], [36, 13, 8.5, 6.5], [26.5, 13, 8.5, 6.5]], solo: [[7, 2, 34, 19]],
  vis: [["m", 2, 3, 31, 18], [35, 3, 11, 8.5], [35, 12.5, 11, 8.5]], vismid: [[2, 4, 10, 7], [2, 12.5, 10, 7], ["m", 13.5, 3, 21, 17], [36, 4, 10, 7], [36, 12.5, 10, 7]],
  gfx: [["g", 2, 3, 31, 18], [35, 3, 11, 8.5], [35, 12.5, 11, 8.5]], gfxmid: [[2, 4, 10, 7], [2, 12.5, 10, 7], ["g", 13.5, 3, 21, 17], [36, 4, 10, 7], [36, 12.5, 10, 7]] };
const icon = k => `<svg viewBox="0 0 48 27" width="48" height="27" aria-hidden="true"><rect width="48" height="27" rx="2" fill="#0a0e17"/>${ICONS[k].map(b => { const m = typeof b[0] === "string" ? b[0] : "", r = m ? b.slice(1) : b; return `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="1" fill="${m === "m" ? "#e7b43a" : m === "g" ? "#d3121a" : "#7b8aa6"}"/>`; }).join("")}<rect x="0" y="22.5" width="48" height="4.5" fill="#aa0404"/></svg>`;
const PANES = { vis: "Visuals", gfx: "Graphics", pts: "Pointers", snd: "Sound", text: "Straps and text", look: "Look" };
const FONT = '"Hind Siliguri", sans-serif';
const TYPES = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.4d002a,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const pickType = () => TYPES.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || "";
const clock = s => digits(`${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
const roomPath = id => `/api/admin/studio/rooms/${id}`;

export function mountRecStudio(el) {
  const R = {
    alive: true, rooms: [], roomId: localStorage.recRoom || "", ws: null, live: {}, pulls: {}, vids: {}, people: {},
    shape: "h", layout: "auto", solo: "", theme: "world", bg: null, overlay: null, media: null, listen: false, perf: false,
    show: "debate", showLabel: "", prog: "", topic: "", ticker: "", tickerOn: true, banners: [], banner: -1, bannerAt: 0, bannerAuto: false,
    speaker: "", speakerAt: 0, rec: null, cd: 0, logo: null,
    items: [], vis: null, gfx: null, pts: { title: "", list: [], on: false, shown: 0, at: 0 }, pane: "vis", lib: null, chart: "", win: "globe", winAt: 0, snd: { fx: 80, bed: 25, duck: true, gfx: true, kind: "tense" }, gfxBed: false,
  };
  // (the producer's words for each room are kept on this computer)
  const keep = () => { if (!R.roomId) return; localStorage[`recSet:${R.roomId}`] = JSON.stringify({ show: R.show, showLabel: R.showLabel, prog: R.prog, topic: R.topic, ticker: R.ticker, tickerOn: R.tickerOn, banners: R.banners, bannerAuto: R.bannerAuto, theme: R.theme, perf: R.perf, layout: R.layout, ptsTitle: R.pts.title, ptsList: R.pts.list, chart: R.chart, win: R.win, snd: R.snd, people: Object.fromEntries(Object.entries(R.people).map(([id, p]) => [id, { order: p.order, name: p.name, title: p.title }]).filter(([, p]) => p.order != null || p.name || p.title)) }); };
  const restore = () => {
    let o = {}; try { o = JSON.parse(localStorage[`recSet:${R.roomId}`] || "{}"); } catch { /* none */ }
    const { ptsTitle = "", ptsList = [], people = {}, ...rest } = o; Object.assign(R, rest);
    R.people = {}; for (const [id, p] of Object.entries(people)) R.people[id] = { on: true, mute: false, ...p };
    if (R.layout === "media") R.layout = "auto"; R.theme = { maroon: "red3", navy: "world", d3: "live" }[R.theme] || R.theme; if (!THEMES[R.theme] && R.theme !== "pic") R.theme = "world";
    R.pts = { title: ptsTitle, list: ptsList, on: false, shown: 0, at: 0 }; R.banner = -1;
  };
  const room = () => R.rooms.find(r => r.id === R.roomId);
  const W = () => R.shape === "v" ? 1080 : 1920, H = () => R.shape === "v" ? 1920 : 1080;

  el.innerHTML = `<div class="rs">
    <div class="stack rs-left"><div class="panel rs-main">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2 style="margin:0">Recording studio</h2>
        <div class="row"><span id="rsTime" class="tag" data-no-tr>00:00</span><button class="btn" type="button" data-gfx="open" title="The show opener">▶ Opener</button><button class="btn" type="button" data-gfx="wipe" title="The programme wipe">⇄ Wipe</button><button class="btn" id="rsAir" type="button" title="Put this studio straight on the channel">📡 Go live on air</button><button class="btn red" id="rsAirOff" type="button" hidden>End live</button><button class="btn red" id="rsRec" type="button">● Record</button><button class="btn" id="rsPause" type="button" hidden>Pause</button><button class="btn" id="rsStop" type="button" hidden>■ Stop and save</button></div></div>
      <div class="rs-stage ${R.shape}"><canvas id="rsCv" width="1920" height="1080"></canvas></div>
      <div class="row" style="flex-wrap:wrap;margin-top:8px"><span class="muted">Layout:</span>${Object.entries(LAYOUTS).map(([k, n]) => `<button class="btn sm rs-lay" data-lay="${k}" type="button" title="${n}">${icon(k)}<span>${n}</span></button>`).join("")}
        <label id="rsWinBox" hidden style="font-size:13px">In the window <select id="rsWin">${Object.entries(WINS).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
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
        <p class="muted" style="font-size:12px;margin:0">Full screen fills the frame (the topic strap stays). Beside the people puts it in the big box with the people next to it. A video comes up silent and playing; tick Sound to put its sound into the recording.</p></section>
      <section data-p="gfx" class="stack" hidden>
        <div class="row" style="flex-wrap:wrap"><label style="flex:1;min-width:150px">Person<select id="gA"></select></label><label style="flex:1;min-width:150px">Second person (face-off)<select id="gB"></select></label></div>
        <label>Words (breaking news, next topic, quote, world news)<input id="gText" placeholder="e.g. বাজেটে কৃষিতে বরাদ্দ বাড়ল" data-no-tr></label>
        <label>Bar chart (the title on the first line, then one bar on each line, as label: value)<textarea id="gChart" rows="4" placeholder="বাজেটে বরাদ্দ (কোটি টাকা)\nকৃষি: ২০\nস্বাস্থ্য: ১৫\nশিক্ষা: ১২" data-no-tr></textarea></label>
        <div class="rs-gfx">${Object.entries(GFX).map(([k, g]) => `<button class="btn" type="button" data-gfx="${k}">${g.d3 ? `<span class="tag red" style="align-self:flex-start">3D</span>` : ""}${g.name}<small class="muted">${g.secs ? `${digits(String(g.secs))} seconds` : k === "breaking" ? "stays on the strap until taken off" : "until taken off"}</small></button>`).join("")}</div>
        <p class="muted" style="font-size:12px;margin:0">3D graphics are drawn by this computer's graphics card. Breaking news turns the headline strap red until you take it off.</p></section>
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
        <label class="chk inl"><input type="checkbox" id="rsBanAuto"> Change banners automatically, 5 seconds each (needs more than one)</label>
        <label>Ticker<textarea id="rsTicker" rows="2" placeholder="Lines for the ticker, one on each line" data-no-tr></textarea></label>
        <label class="chk inl"><input type="checkbox" id="rsTickOn"> Show the ticker</label></section>
      <section data-p="snd" class="stack" hidden>
        <label class="chk inl"><input type="checkbox" id="sGfx"> Graphics play their sound (whooshes, hits, stings)</label>
        <label>Graphics sound <input type="range" id="sFx" min="0" max="100"></label>
        <div class="row" style="flex-wrap:wrap;align-items:flex-end"><label style="flex:1;min-width:180px">Music bed<select id="sKind">${Object.entries(BED_NAMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label><button class="btn sm green" type="button" id="sPlay">▶ Play the music</button></div>
        <label>Music volume <input type="range" id="sBed" min="0" max="100"></label>
        <label class="chk inl"><input type="checkbox" id="sDuck"> Lower the music while people speak</label>
        <p class="muted" style="font-size:12px;margin:0">The sound is made on this computer and goes into the recording. The break and end cards bring in the calm music by themselves while they are up.</p></section>
      <section data-p="look" class="stack" hidden>
        <div class="row"><label style="flex:1">Shape<select id="rsShape"><option value="h">Horizontal 16:9 · 1920×1080</option><option value="v">Vertical 9:16 · 1080×1920</option></select></label>
          <label style="flex:1">Background<select id="rsTheme">${Object.entries(THEMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}<option value="pic">Your picture</option></select></label></div>
        <div class="row" style="flex-wrap:wrap"><label class="btn sm" style="cursor:pointer">Background picture<input type="file" id="rsBg" accept="image/*" hidden></label><label class="btn sm" style="cursor:pointer">Overlay picture (PNG)<input type="file" id="rsOv" accept="image/png,image/webp" hidden></label><button class="btn sm" id="rsOvOff" type="button" hidden>Remove the overlay</button></div>
        <label class="chk inl"><input type="checkbox" id="rsPerf"> Performance mode — lighter graphics for slower computers</label>
        <p class="muted" style="font-size:12px;margin:0">Turn this on if the picture stutters. It drops the moving 3D set and 3D effects for flat versions, so a slower computer can hold a smooth 30 frames a second. The recording stays full HD with the sound in sync — only the look is simpler.</p></section>
    </div></div>
    <div class="stack rs-side">
      <div class="panel stack"><h2>Room</h2>
        <div class="row"><select id="rsRoom" style="flex:1"></select></div>
        <form id="rsNew" class="row"><input name="title" placeholder="New room (e.g. সন্ধ্যার বিতর্ক)" required data-no-tr style="flex:1"><button class="btn sm">Make room</button></form>
        <div class="row" style="flex-wrap:wrap"><button class="btn sm green" type="button" data-inv="host">+ Invite the anchor</button><button class="btn sm green" type="button" data-inv="guest">+ Invite a guest</button></div>
        <p class="muted" style="font-size:12px;margin:0">Each invitation is a new link for one person. They write their own name and title when they join.</p>
        <div id="rsLink" class="clip stack" style="flex-direction:column;align-items:stretch" hidden></div>
        <div id="rsPeople" class="stack"></div>
        <p class="muted" style="font-size:12px;margin:0">This order is the on-air order: the top person goes in the first box. Set each person's name and title to show on air below.</p></div>
    </div></div>`;

  const cv = $("#rsCv", el), ctx = cv.getContext("2d", { alpha: false });
  // Capture the canvas only when a fresh frame has been composited (frameRate 0 + requestFrame at
  // the end of the draw loop), so the recording and the on-air feed are locked to the draw instead
  // of a second 30fps sampler beating against it — the cause of the recorded video's judder.
  const caps = new Set();
  const grab = () => { const s = cv.captureStream(0), t = s.getVideoTracks()[0]; caps.add(t); return s; };
  const logo = new Image(); logo.src = "/brand/logo.webp"; logo.onload = () => { R.logo = logo; };
  const map = new Image(); map.src = "/brand/worldmap-dots.webp";
  // (the 3D graphics: loaded the first time one is used)
  let G3 = null, G3p = null, no3d = false;
  // Performance mode: use the same flat 2D fall-backs the studio uses when 3D is unavailable, so a
  // slower computer can hold a smooth 30fps. Full HD, frame rate and audio are unchanged; only the look.
  const flat = () => no3d || R.perf;
  const load3d = () => G3p ||= import("./rec3d.js").then(m => { G3 = m.create(); if (!G3) { no3d = true; toast("This browser cannot draw 3D here (graphics acceleration is off), so plain versions are used.", true); } }).catch(x => { no3d = true; fail(x); });

  /* ---------- sound: everyone's microphone mixed into one track ---------- */
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const mix = ac.createMediaStreamDestination(), monitor = ac.createGain(); monitor.gain.value = 0;
  const bus = ac.createGain(); bus.connect(mix); bus.connect(monitor); monitor.connect(ac.destination);
  // Keep the audio engine running for the whole session: after the machine sleeps or the tab spends
  // a while in the background the context can suspend, which would drop the recorded and on-air sound
  // until it is resumed. Nudge it back whenever it stops while the studio is open.
  ac.onstatechange = () => { if (R.alive && ac.state === "suspended") ac.resume().catch(() => {}); };
  const sfx = mountSfx(ac, bus);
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
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === "room") { R.live = m.state || {}; drawPeople(); pullAll(); if (cast().some(g => g.online)) feedOn().catch(() => {}); } };
    ws.onclose = () => { if (R.ws === ws && R.alive) setTimeout(connect, 3000); };
  }
  // The people in the frame. The producer sets the order (who is in box 1, box 2, …, i.e. left to
  // right on screen) and may give each person the name and title to show on air; until then it is
  // the anchor first, then the guests in the order they were invited, with the names they wrote.
  const cast = () => {
    const r = room(); if (!r) return [];
    const inv = {}; r.guests.forEach((g, i) => { inv[g.id] = i; });
    const key = g => { const o = R.people[g.id]?.order; return o != null ? o : (g.role === "host" ? -1 : inv[g.id] + MAX); };
    return r.guests.filter(g => g.state !== "left").map(g => {
      const c = { ...g, ...(R.live.guests?.[g.id] || {}), id: g.id, role: g.role }, o = R.people[g.id];
      if (o?.name) c.name = o.name;
      if (o?.title) c.title = o.title;
      return c;
    }).sort((a, b) => key(a) - key(b) || inv[a.id] - inv[b.id]).slice(0, MAX);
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
        // (a drop: pulled again at once; the picture holds its last frame meanwhile)
        watch(x.pc, () => { if (R.pulls[g.id]?.pc !== x.pc) return; try { x.pc.close(); } catch { /* gone */ } delete R.pulls[g.id]; if (R.alive) setTimeout(pullAll, 500); });
      }).catch(() => { delete R.pulls[g.id]; if (R.alive) setTimeout(pullAll, 3000); });
    }
  }
  // Move a person one place earlier or later (and so left or right on screen); this fixes everyone's
  // order, so new people who join afterwards go to the end.
  function move(id, dir) {
    const ids = cast().map(g => g.id), i = ids.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    ids.forEach((x, k) => { (R.people[x] ||= { on: true, mute: false }).order = k; });
    keep(); drawPeople();
  }
  function drawPeople() {
    const r = room(), box = $("#rsPeople", el); if (!box) return;
    if (r?.effectiveMode === "vdo") { box.innerHTML = `<p class="muted">This room runs through VDO.Ninja, whose pictures cannot be recorded here. Set the room to Cloudflare Realtime in the Live studio.</p>`; return; }
    const list = cast();
    box.innerHTML = list.map((g, i) => {
      const p = R.people[g.id] ||= {}; if (p.on == null) p.on = true; if (p.mute == null) p.mute = false;
      const role = g.role === "host" ? "Anchor" : "Guest";
      const state = !g.online ? `<span class="tag">Not joined</span>` : R.pulls[g.id]?.stream ? `<span class="tag green">In${R.vids[g.id]?.videoHeight ? ` · ${digits(String(R.vids[g.id].videoHeight))}p` : ""}</span>` : `<span class="tag amber">Joining</span>`;
      return `<div class="clip rs-p"><div style="flex:1;min-width:0">
        <div class="row" style="align-items:center;gap:6px;flex-wrap:wrap"><span class="tag" data-no-tr title="Position on screen">${digits(String(i + 1))}</span><button class="btn sm" type="button" data-up="${g.id}" ${i === 0 ? "disabled" : ""} title="Move up">▲</button><button class="btn sm" type="button" data-down="${g.id}" ${i === list.length - 1 ? "disabled" : ""} title="Move down">▼</button><b data-no-tr>${esc(g.name || role)}</b> <small class="muted">${role}</small> ${state}</div>
        <small data-no-tr class="muted">${esc(g.title || "")}</small>
        <div class="row" style="margin-top:4px;flex-wrap:wrap;gap:6px"><label style="flex:1;min-width:120px;font-size:12px">Show as<input data-name="${g.id}" value="${esc(p.name || "")}" placeholder="${esc(g.name || role)}" data-no-tr></label><label style="flex:1;min-width:120px;font-size:12px">Designation<input data-title="${g.id}" value="${esc(p.title || "")}" placeholder="${esc(g.title || "")}" data-no-tr></label></div>
        <div class="row" style="margin-top:4px;flex-wrap:wrap"><label class="chk inl"><input type="checkbox" data-on="${g.id}" ${p.on ? "checked" : ""}> On screen</label><label class="chk inl"><input type="checkbox" data-mute="${g.id}" ${p.mute ? "checked" : ""}> Muted</label><button class="btn sm" type="button" data-solo="${g.id}">Alone</button><button class="btn sm red" type="button" data-rm="${g.id}" title="Take them out; their link stops working">Remove</button><button class="btn sm" type="button" data-copy="${esc(g.link || "")}">Copy link</button><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`রাষ্ট্রিক্স ২৪×৭ নিউজ স্টুডিওর লিংক: ${g.link || ""}\nহেডফোন পরে, ফোনটি স্থির রেখে যোগ দিন।`)}">WhatsApp</a></div></div></div>`;
    }).join("") || `<p class="muted">Invite the anchor (as Anchor) and up to four guests. Each gets a link for their phone or computer.</p>`;
    const stale = list.filter(g => !g.online);
    if (stale.length) box.insertAdjacentHTML("beforeend", `<button class="btn sm" type="button" id="rsRmStale">Remove all who are not in the room (${digits(String(stale.length))})</button>`);
    $("#rsRmStale", box)?.addEventListener("click", async () => {
      if (!confirm("Remove everyone who is not in the room now? Their links stop working.")) return;
      await Promise.all(stale.map(g => api(`${roomPath(R.roomId)}/guests/${g.id}/cmd`, { method: "POST", body: { cmd: "remove" } }).then(() => drop(g.id)).catch(() => {})));
      await loadRooms(); toast("Removed.");
    });
    if ((r?.guests.filter(g => g.state !== "left").length || 0) > MAX) box.insertAdjacentHTML("beforeend", `<p class="muted">Only the anchor and four guests fit in the frame.</p>`);
    $$("[data-on]", box).forEach(c => c.onchange = () => { R.people[c.dataset.on].on = c.checked; });
    $$("[data-mute]", box).forEach(c => c.onchange = () => { const p = R.people[c.dataset.mute]; p.mute = c.checked; if (p.src) p.src.gain.gain.value = p.mute ? 0 : 1; });
    $$("[data-solo]", box).forEach(b => b.onclick = () => { R.solo = b.dataset.solo; R.layout = "solo"; marks(); });
    $$("[data-up]", box).forEach(b => b.onclick = () => move(b.dataset.up, -1));
    $$("[data-down]", box).forEach(b => b.onclick = () => move(b.dataset.down, 1));
    $$("[data-name]", box).forEach(inp => inp.oninput = () => { (R.people[inp.dataset.name] ||= { on: true, mute: false }).name = inp.value.trim(); keep(); people(); });
    $$("[data-title]", box).forEach(inp => inp.oninput = () => { (R.people[inp.dataset.title] ||= { on: true, mute: false }).title = inp.value.trim(); keep(); });
    people();
    $$("[data-rm]", box).forEach(b => b.onclick = async () => {
      const g = cast().find(x => x.id === b.dataset.rm); if (!g || !confirm(`Remove ${g.name || "this person"} from the studio? Their link stops working; to bring them back, send a new invitation.`)) return;
      try { await api(`${roomPath(R.roomId)}/guests/${g.id}/cmd`, { method: "POST", body: { cmd: "remove" } }); drop(g.id); await loadRooms(); toast("Removed. Their link no longer works."); } catch (x) { fail(x); }
    });
    $$("[data-copy]", box).forEach(b => b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Link copied.")).catch(() => prompt("The link:", b.dataset.copy)));
  }

  /* ---------- the frame ---------- */
  const cover = (src, sw, sh, x, y, w, h) => { const s = Math.max(w / sw, h / sh), dw = sw * s, dh = sh * s; ctx.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); };
  // Boxes for n people (and the screen or clip), inside the area left by the straps.
  function grid(n, x, y, w, h, gap, cols) {
    const rows = Math.ceil(n / cols), bw = (w - gap * (cols - 1)) / cols, out = [];
    // (on a wide frame no box is taller than it is wide, so the studio set shows around the people)
    let bh = (h - gap * (rows - 1)) / rows; if (R.shape !== "v" && n > 1 && bw / bh < 1.25) bh = bw / 1.25;
    const top = y + (h - (bh * rows + gap * (rows - 1))) * 0.42;
    for (let i = 0; i < n; i++) { const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols, off = (cols - inRow) * (bw + gap) / 2; out.push({ x: x + off + (i % cols) * (bw + gap), y: top + row * (bh + gap), w: bw, h: bh }); }
    return out;
  }
  function boxes(n, media, panel) {
    const v = R.shape === "v", g = v ? 20 : 28, X = v ? 40 : 72, Y = v ? 170 : 124;
    let w = W() - 2 * X, h = Math.round(strapTop(W(), H())) - Y - (v ? 24 : 18), pb = null;
    if (panel) { if (v) { const ph = Math.round(h * 0.42); pb = { x: X, y: Y + h - ph, w, h: ph }; h -= ph + g; } else { const pw = Math.round(w * 0.36); pb = { x: X + w - pw, y: Y, w: pw, h }; w -= pw + g; } }
    return { ...arrange(n, media, X, Y, w, h, g, v), panel: pb };
  }
  function arrange(n, media, X, Y, w, h, g, v) {
    const lay = R.layout, mid = lay === "vismid" || lay === "gfxmid";
    if (media) {
      if (!n) return { media: { x: X, y: Y, w, h }, people: [] };
      if (v) { const mh = Math.round(h * 0.5); return { media: { x: X, y: Y, w, h: mh }, people: grid(n, X, Y + mh + g, w, h - mh - g, g, n > 2 ? 2 : n) }; }
      if (mid && n > 1) {
        // (the visual in the middle, the people on both sides of it)
        const sw = Math.round(w * 0.215), mw = w - 2 * sw - 2 * g, l = Math.ceil(n / 2);
        return { media: { x: X + sw + g, y: Y, w: mw, h }, people: [...col(l, X, Y, sw, h, g), ...col(n - l, X + sw + g + mw + g, Y, sw, h, g)] };
      }
      const mw = Math.round(w * 0.7); return { media: { x: X, y: Y, w: mw, h }, people: grid(n, X + mw + g, Y, w - mw - g, h, g, n > 3 ? 2 : 1) };
    }
    // (one person, or the first in picture in picture, fills the frame edge to edge as a camera on
    //  the air does; the super sits above the straps)
    const whole = () => ({ x: 0, y: 0, w: W(), h: H(), full: true, sx: X, sy: Math.round(strapTop(W(), H())) - ((v ? 30 : 26) + (R.gfx?.kind === "breaking" ? 50 : 0)) * S() });
    if (n <= 1) return { people: n ? [whole()] : [] };
    if (lay === "pip") {
      // (the others in framed windows down the right, under the logo)
      const m = n - 1, cols = v ? 2 : m > 2 ? 2 : 1, rows = Math.ceil(m / cols), top = v ? Y : 176 * S(), room = Math.round(strapTop(W(), H())) - top - (v ? 380 : 300) * S();
      const g2 = 18 * S(), sw0 = Math.round((v ? w : w * (cols > 1 ? 0.36 : 0.24)) / cols - (cols - 1) * g2 / cols), sh0 = Math.min(Math.round(sw0 / 1.4), Math.round((room - (rows - 1) * g2) / rows)), sw = Math.round(sh0 * 1.4), sh = sh0;
      const out = [whole()];
      for (let i = 0; i < m; i++) { const c = i % cols, r = Math.floor(i / cols); out.push({ x: X + w - (cols - c) * sw - (cols - 1 - c) * g2, y: top + r * (sh + g2), w: sw, h: sh }); }
      return { people: out };
    }
    if (lay === "top" && !v) {
      const ah = Math.round(h * 0.55), aw = Math.min(w, Math.round(ah * 16 / 9));
      return { people: [{ x: X + (w - aw) / 2, y: Y, w: aw, h: ah }, ...grid(n - 1, X, Y + ah + g, w, h - ah - g, g, n - 1)] };
    }
    if (lay === "grid" && !v) return { people: grid(n, X, Y, w, h, g, n) };
    if (lay === "anchor" || lay === "top" || (lay === "auto" && (n === 5 || n === 3))) {
      if (v) { const ah = Math.round(h * (lay === "auto" ? 0.4 : 0.5)); return { people: [{ x: X, y: Y, w, h: ah }, ...grid(n - 1, X, Y + ah + g, w, h - ah - g, g, 2)] }; }
      const aw = Math.round(w * (lay === "anchor" ? 0.55 : n === 3 ? 0.56 : 0.4)); return { people: [{ x: X, y: Y, w: aw, h }, ...grid(n - 1, X + aw + g, Y, w - aw - g, h, g, n - 1 > 2 ? 2 : 1)] };
    }
    if (v) return { people: grid(n, X, Y, w, h, g, n >= 4 ? 2 : 1) };
    return { people: grid(n, X, Y, w, h, g, n === 4 ? 2 : n === 5 ? 3 : n) };
  }
  // (boxes one above another, centred in the column)
  function col(n, x, y, w, h, g) {
    if (!n) return []; const bh = Math.min((h - g * (n - 1)) / n, w / 1.15), top = y + (h - (bh * n + g * (n - 1))) * 0.42;
    return Array.from({ length: n }, (_, i) => ({ x, y: top + i * (bh + g), w, h: bh }));
  }
  // (the graphics window of the "+ graphic" layouts, drawn by a 3D engine of its own)
  const winOn = () => R.layout === "gfx" || R.layout === "gfxmid";
  let G3w = null;
  function drawWin(b, t) {
    const k = R.win, d = { ...gfxData(), text: R.topic.trim() || R.banners[0] || "" };
    if (k !== "head" && !flat() && !(k === "chart" && !d.chart.rows.length)) {
      if (!G3w && G3) G3w = G3.another();
      if (G3w?.draw(ctx, W(), H(), { kind: k, at: R.winAt, data: { text: d.text } }, (t - R.winAt) / 1000, d, b, 0)) return;
      load3d();
    }
    drawHead(ctx, b, d.text || d.prog || "", d.label || "", S());
  }
  function background(t) {
    const w = W(), h = H();
    if (R.theme === "pic" && R.bg) { cover(R.bg, R.bg.naturalWidth, R.bg.naturalHeight, 0, 0, w, h); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(0, 0, w, h); return; }
    const set = SET3D[R.theme];
    if (set && !flat()) {
      if (G3?.set(ctx, w, h, set, t, R.theme === "live")) { if (R.theme !== "live") drawSetFx(ctx, w, h, set, t); const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(0,0,0,.12)"); g.addColorStop(0.7, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.35)"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); return; }
      load3d();
    }
    drawBackground(ctx, w, h, set ? (set === "light" ? "light" : set === "red" ? "red" : "news") : R.theme, t, map);
  }
  const S = () => (R.shape === "v" ? W() : H()) / 1080;
  // (boxes glide to their new places when the layout changes or someone comes or goes; a new box
  //  grows in from a little smaller. A box's name super builds in again once it has settled.)
  const TW = {};
  function glide(id, b, t) {
    let c = TW[id];
    if (!c) c = TW[id] = { x: b.x + b.w * 0.04, y: b.y + b.h * 0.04, w: b.w * 0.92, h: b.h * 0.92, a: 0, at: t, last: t, moved: t, key: "" };
    const dt = Math.min(0.1, (t - c.last) / 1000), k = 1 - Math.exp(-dt / 0.085), key = `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}`;
    if (key !== c.key) { if (c.key && Math.abs(b.w - c.w) + Math.abs(b.x - c.x) > 40) c.moved = t; c.key = key; }
    for (const f of ["x", "y", "w", "h"]) c[f] += (b[f] - c[f]) * k;
    c.a += (1 - c.a) * k; c.last = t; c.seen = t;
    const near = Math.abs(b.x - c.x) + Math.abs(b.y - c.y) + Math.abs(b.w - c.w) + Math.abs(b.h - c.h) < 6;
    if (near) Object.assign(c, { x: b.x, y: b.y, w: b.w, h: b.h });
    return { ...b, x: c.x, y: c.y, w: c.w, h: c.h, full: b.full && near, alpha: c.a, e: (t - c.moved) / 1000 - 0.35 };
  }
  function person(g, b, lit) { const p = R.people[g.id]; ctx.save(); ctx.globalAlpha = b.alpha ?? 1; drawPerson(ctx, b, { video: R.vids[g.id], name: R.gfx?.kind === "intro" ? "" : g.name, title: g.title, mute: p?.mute, lit: lit && !b.full, sec: performance.now() / 1000, e: b.e }, S()); ctx.restore(); }
  const dims = m => [m.videoWidth || m.naturalWidth || 0, m.videoHeight || m.naturalHeight || 0];
  const ready = m => m && (m.tagName === "IMG" ? m.complete && m.naturalWidth : m.readyState >= 2 && m.videoWidth);
  function mediaBox(b) { drawMedia(ctx, b, R.vis?.item.el, S()); }
  // (full screen: the whole picture, on a blurred, darkened copy of itself)
  function fullVisual() {
    const m = R.vis.item.el, w = W(), h = H(); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
    if (!ready(m)) return; const [mw, mh] = dims(m);
    if (!R.perf) { ctx.save(); ctx.filter = "blur(28px) brightness(.45)"; cover(m, mw, mh, -40, -40, w + 80, h + 80); ctx.restore(); }
    const s = Math.min(w / mw, h / mh), dw = mw * s, dh = mh * s; ctx.drawImage(m, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  const showLabel = () => R.show === "custom" ? (R.showLabel || "").trim() : SHOWS[R.show];
  function straps(t) {
    // With auto-rotate on and more than one banner, move to the next one every 5 seconds (looping).
    if (R.bannerAuto && R.banners.length > 1 && t - R.bannerAt >= 5000) { R.banner = (R.banner + 1) % R.banners.length; R.bannerAt = t; marks(); liveLine(); }
    drawStraps(ctx, W(), H(), { prog: R.prog.trim(), label: showLabel() || "", topic: R.topic.trim(), banner: R.banner >= 0 ? R.banners[R.banner] : "", ticker: R.ticker.split("\n").map(x => x.trim()).filter(Boolean), tickerOn: R.tickerOn, logo: R.logo,
      breaking: R.gfx?.kind === "breaking" ? { text: R.gfx.data.text, at: R.gfx.at } : null }, t);
  }
  function frame() {
    if (!R.alive) return;
    const t = performance.now(), w = W(), h = H();
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    background(t);
    let list = cast().filter(g => R.people[g.id]?.on !== false);
    if (R.layout === "solo") list = list.filter(g => g.id === R.solo).slice(0, 1);
    // (the speaker: the loudest, held for a moment so the light does not flicker)
    let best = "", top = 0.035; for (const g of list) { const l = R.people[g.id]?.mute ? 0 : level(R.people[g.id]); if (l > top) { top = l; best = g.id; } }
    sfx.talk(!!best);
    if (best && (best === R.speaker || t - R.speakerAt > 700)) { if (best !== R.speaker) R.speakerAt = t; R.speaker = best; }
    if (!best && t - R.speakerAt > 1500) R.speaker = "";
    if (R.vis?.mode === "full") fullVisual();
    else {
      const win = winOn(), lay = boxes(list.length, win || R.vis?.mode === "box", R.pts.on && R.pts.list.length);
      if (lay.media) { const mb = glide("media", lay.media, t); if (win) drawWin(mb, t); else mediaBox(mb); }
      if ((!win || flat()) && G3w) { G3w.dispose(); G3w = null; }
      list.forEach((g, i) => person(g, glide(g.id, lay.people[i], t), list.length > 1 && g.id === R.speaker));
      for (const id of Object.keys(TW)) if (TW[id].seen !== t) delete TW[id];
      if (lay.panel) drawPointers(ctx, lay.panel, R.pts, t);
      if (!list.length && !lay.media) { ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = `600 ${R.shape === "v" ? 44 : 40}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("অতিথিদের অপেক্ষায়", (lay.panel && R.shape !== "v" ? lay.panel.x - 20 : w) / 2, h * 0.42); ctx.textAlign = "left"; }
    }
    straps(t);
    if (R.gfx) {
      const e = (t - R.gfx.at) / 1000, def = GFX[R.gfx.kind], len = def.secs;
      if (len && e > len) { R.gfx = null; liveLine(); G3?.end(); }
      else if (def.d3 && !flat()) { if (!G3 || !G3.draw(ctx, w, h, R.gfx, e, gfxData())) { load3d(); if (!G3) drawGfx(ctx, w, h, R.gfx, e, gfxData()); } }
      else drawGfx(ctx, w, h, R.gfx, e, gfxData());
    } else G3?.end();
    if (R.overlay) ctx.drawImage(R.overlay, 0, 0, w, h);
    // (the countdown before the recording starts: on this screen only, not in the file)
    if (R.cd > 0) { ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(h * 0.3)}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(digits(String(R.cd)), w / 2, h / 2); ctx.textAlign = "left"; }
    if (R.rec) $("#rsTime", el).textContent = clock(recSecs());
    // Hand this freshly drawn frame to every capture (recording and feed); drop any that has stopped.
    for (const t of caps) { if (t.readyState === "ended") caps.delete(t); else t.requestFrame(); }
  }
  // (drawn from a worker's clock: a page's own timers slow down to once a second when its tab is
  //  behind another, which would freeze the recording)
  const tick = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000 / 30);"], { type: "text/javascript" })));
  // (when a frame takes longer than its turn, the ticks queued behind it are dropped, not piled up)
  let done = 0; tick.onmessage = () => { if (performance.now() - done < 12) return; frame(); done = performance.now(); };

  /* ---------- the producer console: visuals ---------- */
  const toNum = x => Number(String(x).replace(/[০-৯]/g, c => "০১২৩৪৫৬৭৮৯".indexOf(c)).replace(/,/g, ""));
  // (the chart: a title on the first line, then "label: value" on each line)
  const chartData = () => { const ls = R.chart.split("\n").map(x => x.trim()).filter(Boolean), rows = []; let title = "";
    for (const l of ls) { const m = l.match(/^(.+?)\s*[:：=–-]\s*([০-৯0-9][০-৯0-9.,]*)\s*(.*)$/); if (m) rows.push({ label: m[1], n: toNum(m[2]), v: digits(`${m[2]}${m[3] ? ` ${m[3]}` : ""}`.trim()) }); else if (!title && !rows.length) title = l; }
    return { title, rows }; };
  const gfxData = () => ({ logo: R.logo, prog: R.prog.trim(), label: showLabel(), topic: R.topic.trim(), chart: chartData(),
    people: cast().filter(g => R.people[g.id]?.on !== false).map(g => ({ name: g.name, title: g.title, video: R.vids[g.id] })), person: id => { const g = cast().find(x => x.id === id); return g && { name: g.name, title: g.title, video: R.vids[g.id] }; } });
  // (a video's sound goes into the mix only, not to this computer's speakers)
  const soundOf = it => { if (it.gain || it.kind !== "video") return; try { const n = ac.createMediaElementSource(it.el); it.gain = ac.createGain(); n.connect(it.gain); it.gain.connect(bus); } catch { /* none */ } };
  function addItem(it) { it.id = Math.random().toString(36).slice(2, 9); R.items.unshift(it); drawItems(); return it; }
  function takeVis(it, mode) {
    if (R.vis && R.vis.item !== it && R.vis.item.kind === "video") R.vis.item.el.pause();
    R.vis = { item: it, mode };
    if (it.kind === "video") { ac.resume(); soundOf(it); if (it.gain) it.gain.gain.value = it.audio ? 1 : 0; if (it.el.ended || R.vis.fresh !== false) { it.el.currentTime = 0; } it.el.loop = !!it.loop; it.el.play().catch(() => {}); }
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
    const it = addItem({ kind: "video", name, url, own, thumb, el: v, loop: false, audio: false });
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
        ${on ? `<button class="btn sm" type="button" data-voff>Off</button>` : ""}${it.kind === "video" ? `<label class="chk inl"><input type="checkbox" data-loop="${it.id}" ${it.loop ? "checked" : ""}> Loop</label><label class="chk inl"><input type="checkbox" data-aud="${it.id}" ${it.audio ? "checked" : ""}> Sound</label>` : ""}<button class="btn sm" type="button" data-rmi="${it.id}" title="Remove">×</button></div></div>`;
    }).join("") || `<p class="muted">Add pictures, videos or graphics files from this computer, or videos from the clip library. They wait here until you bring them up.</p>`;
    const find = id => R.items.find(x => x.id === id);
    $$("[data-full]", box).forEach(b => b.onclick = () => { const it = find(b.dataset.full); R.vis?.item === it && R.vis.mode === "full" ? visOff() : takeVis(it, "full"); });
    $$("[data-box]", box).forEach(b => b.onclick = () => { const it = find(b.dataset.box); R.vis?.item === it && R.vis.mode === "box" ? visOff() : takeVis(it, "box"); });
    $$("[data-voff]", box).forEach(b => b.onclick = visOff);
    $$("[data-rmi]", box).forEach(b => b.onclick = () => dropItem(find(b.dataset.rmi)));
    $$("[data-loop]", box).forEach(c => c.onchange = () => { const it = find(c.dataset.loop); it.loop = c.checked; it.el.loop = c.checked; });
    $$("[data-aud]", box).forEach(c => c.onchange = () => { const it = find(c.dataset.aud); it.audio = c.checked; if (it.gain) it.gain.gain.value = it.audio ? 1 : 0; });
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
    $("#rsClear", L)?.addEventListener("click", () => { visOff(); gfxOff(); R.pts.on = false; R.banner = -1; marks(); ptsMarks(); liveLine(); });
  }
  const people = () => { const opts = cast().map(g => `<option value="${g.id}" data-no-tr>${esc(g.name || "—")}${g.role === "host" ? " (anchor)" : ""}</option>`).join(""); for (const [id, first] of [["#gA", ""], ["#gB", 1]]) { const s = $(id, el); if (!s) continue; const was = s.value; s.innerHTML = `<option value="">—</option>${opts}`; s.value = was || (cast()[first === 1 ? 1 : 0]?.id || ""); if (first === 1 && !was) s.value = cast()[2]?.id || cast()[1]?.id || ""; } };
  $$("[data-gfx]", el).forEach(b => b.onclick = () => {
    const k = b.dataset.gfx, need = GFX[k].needs, a = $("#gA", el).value, bb = $("#gB", el).value, text = $("#gText", el).value.trim();
    if (R.gfx?.kind === k) { gfxOff(); liveLine(); return; }
    if (need.includes("a") && !a && k !== "quote") return toast("Choose the person first.", true);
    if (k === "vs" && (!bb || bb === a)) return toast("Choose two different people for the face-off.", true);
    if (k === "quote" && !text) return toast("Write the quote in Words.", true);
    if (k === "breaking" && !text && !R.banners[0]) return toast("Write the breaking news in Words.", true);
    if (k === "chart" && !chartData().rows.length) return toast("Write the bars in Bar chart, as label: value.", true);
    if (GFX[k].d3) load3d();
    gfxOff(true);
    R.gfx = { kind: k, at: performance.now(), data: { a, b: bb, text: text || (k === "breaking" ? R.banners[0] || "" : "") } };
    if (R.snd.gfx) sfx.play(k, gfxData());
    if ((k === "bumper" || k === "end") && !sfx.bedOn()) { sfx.bed("calm"); R.gfxBed = true; }
    liveLine();
  });
  const ptsMarks = () => {
    $("#pShow", el).textContent = R.pts.on ? "Hide the pointers" : "Show the pointers";
    $("#pShow", el).classList.toggle("red", !R.pts.on);
    $("#pStat", el).textContent = R.pts.list.length ? `${digits(String(R.pts.shown))} of ${digits(String(R.pts.list.length))} shown` : "";
    liveLine();
  };
  $("#gChart", el).oninput = e => { R.chart = e.target.value; keep(); };
  // (taking a graphic off stops its sound, and the music a break or end card brought in)
  function gfxOff(swap) { R.gfx = null; G3?.end(); sfx.stop(); if (R.gfxBed) { R.gfxBed = false; sfx.bed(""); playMark(); } if (!swap) liveLine(); }
  const playMark = () => { const on = sfx.bedOn(); $("#sPlay", el).textContent = on ? "■ Stop the music" : "▶ Play the music"; $("#sPlay", el).classList.toggle("red", !!on); $("#sPlay", el).classList.toggle("green", !on); };
  const sndSet = () => { const o = R.snd; $("#sGfx", el).checked = o.gfx; $("#sFx", el).value = o.fx; $("#sBed", el).value = o.bed; $("#sDuck", el).checked = o.duck; $("#sKind", el).value = o.kind; sfx.setFx(o.fx / 100); sfx.setBed(Math.pow(o.bed / 100, 1.6)); sfx.setDuck(o.duck); };
  $("#sGfx", el).onchange = e => { R.snd.gfx = e.target.checked; keep(); };
  $("#sFx", el).oninput = e => { R.snd.fx = +e.target.value; sndSet(); keep(); };
  $("#sBed", el).oninput = e => { R.snd.bed = +e.target.value; sndSet(); keep(); };
  $("#sDuck", el).onchange = e => { R.snd.duck = e.target.checked; sndSet(); keep(); };
  $("#sKind", el).onchange = e => { R.snd.kind = e.target.value; if (sfx.bedOn()) sfx.bed(R.snd.kind); keep(); };
  $("#sPlay", el).onclick = () => { R.gfxBed = false; sfx.bed(sfx.bedOn() ? "" : R.snd.kind); playMark(); };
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
    $("#rsWinBox", el).hidden = !winOn(); $("#rsWin", el).value = R.win;
    $("#rsBanList", el).innerHTML = R.banners.map((b, i) => `<button class="btn sm ${i === R.banner ? "red" : ""}" type="button" data-ban="${i}" data-no-tr>${esc(b.length > 34 ? `${b.slice(0, 33)}…` : b)}</button>`).join("") + (R.banners.length ? `<button class="btn sm" type="button" data-ban="-1">Hide the banner</button>` : "");
    $$("[data-ban]", el).forEach(b => b.onclick = () => { const i = +b.dataset.ban; R.banner = R.banner === i ? -1 : i; R.bannerAt = performance.now(); marks(); liveLine(); });
  };
  const fill = () => {
    $("#rsShow", el).value = R.show; $("#rsShowLabel", el).hidden = R.show !== "custom"; $("#rsShowLabel", el).value = R.showLabel; $("#rsProg", el).value = R.prog; $("#rsTopic", el).value = R.topic;
    $("#rsTicker", el).value = R.ticker; $("#rsTickOn", el).checked = R.tickerOn; $("#rsBanners", el).value = R.banners.join("\n"); $("#rsBanAuto", el).checked = R.bannerAuto; $("#rsTheme", el).value = R.theme === "pic" && !R.bg ? "maroon" : R.theme; $("#rsShape", el).value = R.shape; $("#rsPerf", el).checked = R.perf; $("#pTitle", el).value = R.pts.title; $("#gChart", el).value = R.chart || ""; R.snd = { fx: 80, bed: 25, duck: true, gfx: true, kind: "tense", ...(R.snd || {}) }; sndSet(); $("#pList", el).value = R.pts.list.join("\n"); marks(); ptsMarks();
  };
  $$("[data-lay]", el).forEach(b => b.onclick = () => {
    const k = b.dataset.lay;
    if (k === "solo") { const first = cast().find(g => R.people[g.id]?.on !== false); if (!first) return toast("No one is on screen yet."); R.solo = R.solo && cast().some(g => g.id === R.solo) ? R.solo : first.id; toast("Press “Alone” on a person to choose who."); }
    if ((k === "vis" || k === "vismid") && R.vis?.mode !== "box") { const it = R.vis?.item || R.items[0]; if (!it) toast("Add a picture or video in Visuals first; it goes into the big window."); else takeVis(it, "box"); }
    if (k === "gfx" || k === "gfxmid") { R.winAt = performance.now(); if (R.vis?.mode === "box") visOff(); load3d(); }
    if (k !== "vis" && k !== "vismid" && R.vis?.mode === "box" && (R.layout === "vis" || R.layout === "vismid")) visOff();
    R.layout = k; keep(); marks();
  });
  $("#rsWin", el).onchange = e => { R.win = e.target.value; R.winAt = performance.now(); if (R.win === "chart" && !chartData().rows.length) toast("Write the bars in Graphics, Bar chart, as label: value."); keep(); };
  $("#rsShow", el).onchange = e => { R.show = e.target.value; $("#rsShowLabel", el).hidden = R.show !== "custom"; keep(); };
  $("#rsShowLabel", el).oninput = e => { R.showLabel = e.target.value; keep(); };
  $("#rsProg", el).oninput = e => { R.prog = e.target.value; keep(); };
  $("#rsTopic", el).oninput = e => { R.topic = e.target.value; keep(); };
  $("#rsTicker", el).oninput = e => { R.ticker = e.target.value; keep(); };
  $("#rsTickOn", el).onchange = e => { R.tickerOn = e.target.checked; keep(); };
  $("#rsBanners", el).oninput = e => { R.banners = e.target.value.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 20); if (R.banner >= R.banners.length) R.banner = -1; keep(); marks(); };
  $("#rsBanAuto", el).onchange = e => { R.bannerAuto = e.target.checked; if (R.bannerAuto && R.banners.length && R.banner < 0) R.banner = 0; R.bannerAt = performance.now(); keep(); marks(); liveLine(); };
  $("#rsTheme", el).onchange = e => { R.theme = e.target.value; if (R.theme === "pic" && !R.bg) toast("Choose a background picture."); keep(); };
  $("#rsShape", el).onchange = e => { if (R.rec) { e.target.value = R.shape; return toast("The shape cannot change while recording."); } R.shape = e.target.value; $(".rs-stage", el).className = `rs-stage ${R.shape}`; };
  $("#rsPerf", el).onchange = e => { R.perf = e.target.checked; keep(); toast(R.perf ? "Performance mode on: lighter graphics, full HD kept." : "Performance mode off: the full 3D look is back."); };
  const pic = (f, cb) => { if (!f) return; const i = new Image(); i.onload = () => cb(i); i.src = URL.createObjectURL(f); };
  $("#rsBg", el).onchange = e => pic(e.target.files[0], i => { R.bg = i; R.theme = "pic"; $("#rsTheme", el).value = "pic"; keep(); });
  $("#rsOv", el).onchange = e => pic(e.target.files[0], i => { R.overlay = i; $("#rsOvOff", el).hidden = false; });
  $("#rsOvOff", el).onclick = () => { R.overlay = null; $("#rsOvOff", el).hidden = true; };
  $("#rsListen", el).onchange = e => { R.listen = e.target.checked; ac.resume(); monitor.gain.value = R.listen ? 1 : 0; };
  $("#rsRoom", el).onchange = e => { if (R.air) { e.target.value = R.roomId; return toast("End live before changing the room.", true); } feedOff(); R.roomId = localStorage.recRoom = e.target.value; restore(); fill(); connect(); drawPeople(); pullAll(); };
  $("#rsNew", el).onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try { const d = await api("/api/admin/studio/rooms", { method: "POST", body: { title: f.title, channel: "h", mode: "realtime" } }); R.roomId = localStorage.recRoom = d.id; e.target.reset(); restore(); await loadRooms(); fill(); connect(); toast("Room made. Invite the anchor and the guests."); } catch (x) { fail(x); }
  };
  // Inviting: one click makes a new link for one person (a room is made if there is none).
  $$("[data-inv]", el).forEach(b => b.onclick = async () => {
    const role = b.dataset.inv; b.disabled = true;
    try {
      if (!R.roomId) { const d = await api("/api/admin/studio/rooms", { method: "POST", body: { title: `Studio ${new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })}`, channel: "h", mode: "realtime" } }); R.roomId = localStorage.recRoom = d.id; restore(); fill(); connect(); }
      const d = await api(`${roomPath(R.roomId)}/guests`, { method: "POST", body: { role } });
      const who = role === "host" ? "the anchor" : "the guest", wa = `https://wa.me/?text=${encodeURIComponent(`রাষ্ট্রিক্স স্টুডিওতে যোগ দিতে এই লিঙ্কটি খুলুন: ${d.link}`)}`;
      const box = $("#rsLink", el); box.hidden = false;
      box.innerHTML = `<b>Link for ${who}</b><input readonly value="${esc(d.link)}" data-no-tr style="width:100%"><div class="row" style="flex-wrap:wrap"><button class="btn sm green" type="button" data-lk="copy">Copy</button><a class="btn sm" href="${esc(wa)}" target="_blank" rel="noopener">Send on WhatsApp</a><button class="btn sm" type="button" data-lk="close">Done</button></div>`;
      $("[data-lk=copy]", box).onclick = () => navigator.clipboard?.writeText(d.link).then(() => toast("Link copied.")).catch(() => $("input", box).select());
      $("[data-lk=close]", box).onclick = () => { box.hidden = true; box.innerHTML = ""; };
      navigator.clipboard?.writeText(d.link).catch(() => {});
      await loadRooms();
    } catch (x) { fail(x); } finally { b.disabled = false; }
  });
  // Someone removed: their picture and sound go at once.
  const drop = id => {
    try { R.pulls[id]?.pc?.close(); } catch { /* none */ }
    try { R.people[id]?.src?.node.disconnect(); } catch { /* none */ }
    delete R.pulls[id]; delete R.vids[id]; delete R.people[id];
    if (R.solo === id) { R.solo = null; R.layout = "auto"; marks(); }
  };

  /* ---------- the studio's programme: to the guests, and live on air ---------- */
  // The finished picture and sound go to the media relay while anyone is in the room: guests
  // watch the studio's own programme (not the channel), and the channel can put it on air.
  const feedOn = () => {
    if (R.feedP) return R.feedP;
    const r = room(); if (!r || r.effectiveMode === "vdo") return Promise.resolve(null);
    const rid = R.roomId;
    return R.feedP = (async () => {
      ac.resume();
      const stream = new MediaStream([...grab().getVideoTracks(), ...mix.stream.getAudioTracks()]);
      const pub = await publish(stream, {}, "studio", { maxBitrate: 6_000_000 });
      // (a dropped connection is made again by itself)
      watch(pub.pc, () => { if (R.feed?.pc !== pub.pc) return; const air = R.air; feedOff(); refeed(air); });
      if (!R.alive || R.roomId !== rid) { stream.getVideoTracks().forEach(t => t.stop()); pub.pc.close(); return null; }
      R.feed = { ...pub, stream, roomId: rid };
      await api(`${roomPath(rid)}/program`, { method: "POST", body: { track: { sessionId: pub.sessionId, tracks: pub.tracks } } });
      return R.feed;
    })().catch(x => { R.feedP = null; throw x; });
  };
  // (made again until it works; if the studio was live, the new connection goes on air)
  const refeed = (air, tries = 0) => setTimeout(() => {
    if (!R.alive) return;
    feedOn().then(f => { if (f && air && R.air === air) retake(air, f).catch(() => {}); if (!f && air) refeed(air, tries + 1); }).catch(() => refeed(air, tries + 1));
  }, Math.min(5000, 800 + 1000 * tries));
  const feedOff = () => {
    const f = R.feed; R.feed = null; R.feedP = null; if (!f) return;
    f.stream.getVideoTracks().forEach(t => t.stop()); try { f.pc.close(); } catch { /* none */ }
    api(`${roomPath(f.roomId)}/program`, { method: "POST", body: { track: null } }).catch(() => {});
  };
  const ctlCmd = (ch, cmd, args = {}) => api(`/api/ctl/${ch}/cmd`, { method: "POST", body: { cmd, args } });
  const retake = (ch, f) => ctlCmd(ch, "take", { scene: { layout: "full", sources: [{ kind: "guest", id: `studio-${f.roomId}`, sessionId: f.sessionId, tracks: f.tracks }], label: R.prog || showLabel() || "Recording studio", audio: 0, clean: true } });
  const airBtns = () => { $("#rsAir", el).hidden = !!R.air; $("#rsAirOff", el).hidden = !R.air; $("#rsAirOff", el).textContent = R.air ? `End live (${R.air === "v" ? "vertical" : "main"} channel)` : "End live"; };
  $("#rsAir", el).onclick = async () => {
    const ch = R.shape === "v" ? "v" : "h";
    if (!R.roomId) return toast("Make a room and invite the anchor first.", true);
    if (!confirm(`Put this studio live on the ${ch === "v" ? "vertical" : "main"} channel now? It replaces what is on air until you press "End live". The channel's own logo and ticker step aside: the studio's are used.`)) return;
    try {
      const f = await feedOn(); if (!f) return toast("This room cannot go on air: it needs Cloudflare Realtime (set in the Live studio).", true);
      await retake(ch, f);
      R.air = ch; airBtns(); tellRoom("onair"); toast("Live on air.");
    } catch (x) { fail(x); }
  };
  $("#rsAirOff", el).onclick = async () => {
    const ch = R.air; if (!ch) return;
    try { await ctlCmd(ch, "auto"); R.air = null; airBtns(); tellRoom("ready"); toast("Off air: the channel is back on its rundown."); } catch (x) { fail(x); }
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
    // Without a file on disk the whole recording is held in memory (~3.5 GB an hour), which a long
    // programme can exhaust and lose. A file on disk has no such limit, so warn before recording to memory.
    if (!file && !confirm("This browser cannot save straight to a file, so the recording would be kept in memory — more than a few minutes can fill it up and be lost. For a long recording use Chrome or Edge on a computer. Record to memory anyway?")) return;
    ac.resume();
    await tellRoom("onair", "রেকর্ডিং শুরু হচ্ছে। ক্যামেরার দিকে তাকান।");
    api(`${roomPath(R.roomId)}/countdown`, { method: "POST", body: { seconds: 5 } }).catch(() => {});
    for (let i = 5; i > 0; i--) { R.cd = i; await new Promise(r => setTimeout(r, 1000)); if (!R.alive) return; }
    R.cd = 0;
    const stream = new MediaStream([...grab().getVideoTracks(), ...mix.stream.getAudioTracks()]);
    const mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
    const rec = R.rec = { mr, file, chunks: [], q: Promise.resolve(), from: performance.now(), done: 0, paused: false, name, type, bytes: 0 };
    mr.ondataavailable = e => { if (!e.data.size) return; rec.bytes += e.data.size; if (rec.file) rec.q = rec.q.then(() => rec.file.write(e.data)).catch(err => { rec.err = err; }); else rec.chunks.push(e.data); };
    mr.onstop = async () => {
      await rec.q;
      if (rec.file) { try { await rec.file.close(); toast(rec.err ? "The file could not be written to the end." : `Saved on this computer: ${rec.name}`, !!rec.err); } catch (e) { fail(e); } }
      else { const url = URL.createObjectURL(new Blob(rec.chunks, { type: rec.type })); $("#rsNote", el).innerHTML = `<a class="btn green" href="${url}" download="${esc(rec.name)}">Download the recording (${digits((rec.bytes / 1048576).toFixed(0))} MB)</a>`; $("#rsNote a", el).click(); }
      stream.getVideoTracks().forEach(t => t.stop());
    };
    // If the encoder ever fails part-way through a long recording, save what was captured and reset
    // the buttons instead of losing the take silently. Stopping fires onstop, which flushes the file.
    mr.onerror = e => {
      rec.err = rec.err || e.error || new Error("recorder error");
      if (R.rec === rec) { R.rec = null; $("#rsRec", el).hidden = false; $("#rsPause", el).hidden = true; $("#rsPause", el).textContent = "Pause"; $("#rsStop", el).hidden = true; $("#rsTime", el).classList.remove("red"); }
      try { if (mr.state !== "inactive") mr.stop(); } catch { /* already stopped */ }
      toast("The recorder hit a problem; what was recorded up to now is being saved.", true);
      note();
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
      : `The recording is made on this computer (Chrome or Edge), in HD: ${R.shape === "v" ? "1080×1920" : "1920×1080"}, 30 frames a second. Guests' pictures come at the quality their camera and network give (up to 1080p).`;
  };

  R.awake = keepAwake();
  restore(); fill(); note(); pane("vis"); drawItems(); loadRooms().then(connect);
  const poll = setInterval(() => { if (R.alive && ac.state === "suspended") ac.resume().catch(() => {}); if (!R.rec) loadRooms(); }, 20000);
  window.addEventListener("beforeunload", R.unload = e => { if (R.rec || R.air) { e.preventDefault(); e.returnValue = ""; } });
  return {
    destroy() {
      if (R.rec) { try { R.rec.mr.stop(); } catch { /* none */ } }
      if (R.air) ctlCmd(R.air, "auto").catch(() => {});
      R.awake?.();
      feedOff(); R.alive = false; sfx.destroy(); G3?.dispose(); G3w?.dispose(); clearInterval(poll); tick.terminate(); R.ws?.close(); [...R.items].forEach(dropItem);
      Object.values(R.pulls).forEach(p => { try { p.pc?.close(); } catch { /* none */ } });
      window.removeEventListener("beforeunload", R.unload); ac.close().catch(() => {});
    },
    recording: () => !!R.rec || !!R.air,
  };
}
