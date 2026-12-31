import { breakingOf } from "./breakingof.js";
import { LOOKS } from "./looks.js";
// Realtime control for Rashtrix TV: one Durable Object per channel ("ctl:h", "ctl:v") and one per
// live-studio room ("room:<id>"). Screens connect over WebSocket and get every change in about a
// second: the OBS/vMix outputs, the PCR, the producer, the app's players and the studio's guests.
//
// A channel's state is what is on air and how:
//   mode       "auto"  the rundown (or, with no rundown running, the channel's running order)
//              "manual" a scene the PCR took, until it resumes the rundown or skips on
//   program    the scene on air in manual mode; preview: the scene waiting in preview
//   rundown    { id, title, index, itemStartedAt, auto, items:[{id,type,title,dur,scene}] }
//   transition { type: cut | mix | wipe | stinger, ms }
//   layers     which graphics are on: bug, live, clock, lower, ticker, ad, weather
//   lower      a name strap { name, title } (from a guest or typed in)
//   breaking   { text, music, seconds, at }
//   delay      seconds of broadcast delay on the outputs (0–10); dumpAt: the last DUMP
//   standby    { on, auto, reason }: the emergency slate
//   overlay    { poll, results, comments } on screen
//   sponsor    the ad-box sponsor now (rotated by weight)
// The Worker checks who may do what before it forwards anything here.

const now = () => Date.now();
const iso = (t = now()) => new Date(t).toISOString();
const istDay = (t = now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
const DEFAULT = {
  mode: "auto", program: null, preview: null, rundown: null,
  transition: { type: "mix", ms: 600 },
  layers: { bug: true, live: true, clock: true, lower: true, ticker: true, ad: true, weather: true },
  lower: null, breaking: null, delay: 0, dumpAt: 0, standby: { on: false, auto: false, reason: "" },
  overlay: { poll: null, results: null, comments: null }, sponsor: null, ticker: [], split: null, bigBreak: null, look: null, version: 0, updatedAt: 0
};

export class TvControl {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.state = null; this.health = {}; this.presence = {}; this.desk = null;
    this.ctx.blockConcurrencyWhile(async () => {
      this.state = { ...structuredClone(DEFAULT), ...((await this.ctx.storage.get("state")) || {}) };
      this.health = (await this.ctx.storage.get("health")) || {};
      this.name = (await this.ctx.storage.get("name")) || "";
    });
  }
  get channel() { return this.name.startsWith("ctl:") ? this.name.slice(4) : null; }
  get isRoom() { return this.name.startsWith("room:"); }

  async fetch(request) {
    const url = new URL(request.url);
    const name = request.headers.get("x-ctl-name");
    if (name && name !== this.name) { this.name = name; await this.ctx.storage.put("name", name); }
    if (request.headers.get("upgrade") === "websocket") {
      const pair = new WebSocketPair(), [client, server] = Object.values(pair);
      const role = request.headers.get("x-ctl-role") || "viewer", who = request.headers.get("x-ctl-who") || crypto.randomUUID();
      this.ctx.acceptWebSocket(server, [role, who]);
      server.send(JSON.stringify(this.isRoom ? { type: "room", state: this.state.room || {} } : { type: "state", state: this.state, serverTime: now() }));
      if (!this.isRoom && this.onair) server.send(JSON.stringify({ type: "onair", onair: this.onair }));
      return new Response(null, { status: 101, webSocket: client });
    }
    // The TV audience now (src/tvaudience.js): screens that reported in the last 90 seconds.
    if (url.pathname === "/aud") return Response.json(this.audNow());
    if (url.pathname === "/state") return Response.json({ state: this.isRoom ? this.state.room || {} : this.state, health: this.health, operators: this.isRoom ? [] : this.operators(), desk: this.isRoom ? null : (this.desk || null), serverTime: now(), onair: this.isRoom ? null : this.onair || null });
    if (url.pathname === "/cmd" && request.method === "POST") {
      const b = await request.json();
      try { const out = this.isRoom ? await this.roomCommand(b) : await this.command(b.cmd, b.args || {}, b.by || "", b.how || ""); return Response.json({ ok: true, ...(out || {}) }); }
      catch (e) { return Response.json({ ok: false, error: e.message }, { status: 400 }); }
    }
    return new Response("not found", { status: 404 });
  }

  /* ---------- fan-out ---------- */
  broadcast(msg, roles = null) {
    const text = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (roles) { const tags = this.ctx.getTags(ws); if (!roles.some(r => tags.includes(r))) continue; }
      try { ws.send(text); } catch { /* closed */ }
    }
  }
  async save(push = true) {
    this.state.version++; this.state.updatedAt = now();
    await this.ctx.storage.put("state", this.state);
    if (push) this.broadcast({ type: "state", state: this.state, serverTime: now() });
    await this.armAlarm();
  }

  /* ---------- as-run log (proof of play) ---------- */
  async asrun(scene, how) {
    const db = this.env.DB, ch = this.channel; if (!db || !ch) return;
    const open = await this.ctx.storage.get("asrunOpen");
    const t = now();
    if (open) await db.prepare("UPDATE asrun SET ended_at=?, actual=? WHERE id=?").bind(iso(t), Math.round((t - open.at) / 1000), open.id).run().catch(() => {});
    if (!scene) { await this.ctx.storage.delete("asrunOpen"); return; }
    const id = crypto.randomUUID(), type = scene.graphic?.kind || scene.sources?.[0]?.kind || scene.layout || "scene";
    await db.prepare("INSERT INTO asrun (id,channel,day,at,rundown_id,item_id,type,title,planned,how) VALUES (?,?,?,?,?,?,?,?,?,?)")
      .bind(id, ch, istDay(t), iso(t), this.state.rundown?.id || null, scene.itemId || null, String(type), String(scene.label || "").slice(0, 200), Math.round(scene.dur || 0), how || "auto").run().catch(() => {});
    await this.ctx.storage.put("asrunOpen", { id, at: t });
  }
  // Which scene is on air now (auto mode: the rundown item, or the running order).
  onAir() {
    const s = this.state;
    if (s.mode === "manual" && s.program) return s.program;
    const r = s.rundown; if (r && r.items[r.index]) return r.items[r.index].scene;
    return { layout: "full", sources: [{ kind: "continuity" }], label: "Running order", dur: 0 };
  }

  /* ---------- commands ---------- */
  async command(cmd, a, by, how) {
    const s = this.state;
    switch (cmd) {
      case "preview": s.preview = a.scene || null; break;
      case "take": {   // cut to a scene now (pauses a running rundown)
        const scene = a.scene || s.preview; if (!scene) throw new Error("Nothing in preview to take.");
        if (s.rundown && s.mode === "auto") s.rundown.pausedAt = now();
        s.program = { ...scene, takenAt: now() }; s.mode = "manual"; s.standby = { on: false, auto: false, reason: "" };
        if (a.transition) s.transition = a.transition;
        this.autoLower(scene);
        await this.asrun(s.program, how || "take"); break;
      }
      case "auto": {   // back to the rundown where it paused (or the running order)
        if (s.rundown?.pausedAt) { s.rundown.itemStartedAt += now() - s.rundown.pausedAt; s.rundown.pausedAt = null; }
        s.mode = "auto"; s.program = null; s.standby = { on: false, auto: false, reason: "" };
        await this.asrun(this.onAir(), "auto"); break;
      }
      case "autopilot": {   // AUTOPILOT on: the channel's own running order goes on air (any rundown stops)
        if (a.on === false) break;   // switching it off happens by taking something else on air
        s.rundown = null; s.mode = "auto"; s.program = null; s.standby = { on: false, auto: false, reason: "" };
        await this.asrun(this.onAir(), how || "autopilot"); break;
      }
      case "transition": s.transition = { type: ["cut", "mix", "wipe", "stinger"].includes(a.type) ? a.type : "mix", ms: Math.max(0, Math.min(3000, Number(a.ms) || 600)) }; break;
      case "layers": s.layers = { ...s.layers, ...Object.fromEntries(Object.entries(a).filter(([k]) => k in DEFAULT.layers).map(([k, v]) => [k, !!v])) }; break;
      // The on-air look, switched live from the PCR: a look key (src/looks.js) re-skins every output
      // in about a second; null clears it, back to the channel's own look.
      case "look": s.look = a && a.look && LOOKS[a.look] ? a.look : null; break;
      case "lower": s.lower = a && a.name ? { name: String(a.name).slice(0, 80), title: String(a.title || "").slice(0, 120) } : null; break;
      case "autolower": s.autoLower = !!a.on; break;
      case "ticker": s.ticker = (a.lines || []).map(x => String(x).slice(0, 160)).filter(Boolean).slice(0, 20); break;
      case "breaking": {
        s.breaking = a.clear ? null : { ...breakingOf(a), at: a.at && !isNaN(Date.parse(a.at)) ? a.at : iso() };
        if (s.breaking) await this.asrun({ label: s.breaking.lines.join(" · "), graphic: { kind: "breaking" }, dur: s.breaking.total }, "breaking");
        break;
      }
      // The live split (Breaking desk): a YouTube live at 60, the desk's pointers at 40, in sets of
      // three that take turns on screen.
      case "split": s.split = a && a.on ? { on: true, every: Math.max(6, Math.min(30, Math.round(Number(a.every) || 10))), title: String(a.title || "").slice(0, 80),
          sets: (Array.isArray(a.sets) ? a.sets : []).slice(0, 8).map(x => (Array.isArray(x) ? x : []).map(t => String(t || "").slice(0, 160)).filter(Boolean).slice(0, 3)).filter(x => x.length),
          // (a clip, a YouTube video or a picture in the panel in place of the pointers)
          media: a.media && ["clip", "yt", "image"].includes(a.media.kind) ? { kind: a.media.kind, url: String(a.media.url || "").slice(0, 800), id: String(a.media.id || "").slice(0, 11), title: String(a.media.title || "").slice(0, 120), sound: !!a.media.sound } : null } : null; break;
      // BIG BREAKING (the Breaking desk): up to seven lines over the ticker.
      case "bigbreak": s.bigBreak = a && a.on ? { on: true, lines: (Array.isArray(a.lines) ? a.lines : []).map(t => String(t || "").replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean).slice(0, 7), continuous: !!a.continuous, at: a.at && !isNaN(Date.parse(a.at)) ? a.at : iso() } : null;
        if (s.bigBreak && !s.bigBreak.lines.length) s.bigBreak = null; break;
      case "delay": s.delay = Math.max(0, Math.min(10, Math.round(Number(a.seconds) || 0))); break;
      // FREEZE: every screen holds what is on air now (no new item starts) until it is released.
      case "freeze": s.freeze = a.on ? { on: true, at: iso() } : null; if (a.on) await this.asrun({ label: "FREEZE", graphic: { kind: "freeze" } }, "freeze"); break;
      case "dump": s.dumpAt = now(); s.standby = { on: true, auto: false, reason: "dump" }; await this.asrun({ label: "DUMP", graphic: { kind: "standby" } }, "dump"); break;
      case "standby": s.standby = { on: !!a.on, auto: !!a.auto, reason: String(a.reason || "").slice(0, 120) }; if (a.on) await this.asrun({ label: "Standby", graphic: { kind: "standby" } }, "standby"); break;
      case "overlay": s.overlay = { ...s.overlay, ...Object.fromEntries(["poll", "results", "comments", "topband"].filter(k => k in a).map(k => [k, a[k] || null])) }; break;
      case "rundown.load": {   // a rundown with its items as scenes (from the Worker)
        const r = a.rundown; if (!r?.items?.length) throw new Error("This rundown has no items.");
        s.rundown = { id: r.id, title: r.title, items: r.items, index: Math.max(0, Math.min(r.items.length - 1, Number(a.index) || 0)), itemStartedAt: now(), auto: a.auto !== false, pausedAt: null };
        s.mode = "auto"; s.program = null;
        await this.asrun(this.onAir(), "auto"); break;
      }
      case "rundown.refresh": {   // the producer changed items: keep the position by item id
        if (!s.rundown || s.rundown.id !== a.rundown?.id) return { ignored: true };
        const cur = s.rundown.items[s.rundown.index]?.id, items = a.rundown.items, i = items.findIndex(x => x.id === cur);
        s.rundown.items = items; s.rundown.title = a.rundown.title;
        if (i >= 0) s.rundown.index = i; else s.rundown.index = Math.min(s.rundown.index, items.length - 1);
        break;
      }
      case "rundown.goto": case "rundown.next": case "rundown.prev": case "rundown.skip": {
        const r = s.rundown; if (!r) throw new Error("No rundown is running.");
        const to = cmd === "rundown.goto" ? Number(a.index) : r.index + (cmd === "rundown.prev" ? -1 : 1);
        if (cmd === "rundown.skip" && r.items[r.index]) r.items[r.index].skipped = true;
        if (to >= r.items.length) { s.rundown = null; s.mode = "auto"; s.program = null; await this.asrun(this.onAir(), "auto"); break; }
        r.index = Math.max(0, to); r.itemStartedAt = now(); r.pausedAt = null; s.mode = "auto"; s.program = null;
        await this.asrun(this.onAir(), how || "auto"); break;
      }
      case "rundown.auto": if (s.rundown) { s.rundown.auto = !!a.on; if (a.on) s.rundown.itemStartedAt = now(); } break;
      case "rundown.stop": s.rundown = null; s.mode = "auto"; s.program = null; await this.asrun(this.onAir(), "auto"); break;
      case "sponsor": s.sponsor = a.sponsor || null; break;
      case "macro": for (const step of (a.actions || []).slice(0, 20)) await this.command(step.cmd, step.args || {}, by, "macro"); return { ran: (a.actions || []).length };
      // Presence (who is at the desk) and a soft hand-off. Kept in memory like health, never saved
      // or broadcast as state, so a beat every few seconds from each operator costs nothing.
      case "presence": {
        const who = String(a.who || "").slice(0, 64);
        if (who) this.presence[who] = { name: String(a.name || "Operator").slice(0, 60), at: now() };
        return { operators: this.operators(), desk: this.desk || null };
      }
      case "desk": {
        const who = String(a.who || "").slice(0, 64), name = String(a.name || "Operator").slice(0, 60);
        if (who) this.presence[who] = { name, at: now() };
        if (a.take && who) this.desk = { who, name, at: now() };
        else if (a.release && this.desk && this.desk.who === who) this.desk = null;
        return { operators: this.operators(), desk: this.desk || null };
      }
      default: throw new Error(`Unknown command: ${cmd}`);
    }
    await this.save();
    return { version: s.version };
  }

  // The operators at the desk now: those who beat in the last 20 seconds. Prunes the stale and
  // drops the desk if its holder has left.
  operators() {
    const t = now();
    for (const k of Object.keys(this.presence)) if (t - this.presence[k].at > 20000) delete this.presence[k];
    if (this.desk && !this.presence[this.desk.who]) this.desk = null;
    return Object.entries(this.presence).map(([who, p]) => ({ who, name: p.name }));
  }

  // Auto lower-third: cutting to a named person (a guest or a VDO.Ninja link, which carry a name and
  // title) brings up their name strap on its own, unless an operator has set one by hand or turned
  // this off for the channel. Leaving the person drops the strap the auto-lower raised, never a
  // manual one. On by default (an undefined flag counts as on, so existing channels get it too).
  autoLower(scene) {
    const s = this.state;
    if (s.autoLower === false) return;
    const PERSON = new Set(["guest", "vdo"]);
    const p = (scene.sources || []).find(x => x && PERSON.has(x.kind) && x.name);
    if (p) { if (!s.lower || s.lower.auto) s.lower = { name: String(p.name).slice(0, 80), title: String(p.title || "").slice(0, 120), auto: true }; }
    else if (s.lower && s.lower.auto) s.lower = null;
  }

  /* ---------- the clock: rundown items end, sponsors rotate, outputs are watched ---------- */
  async armAlarm() {
    const s = this.state; let next = now() + 15000;
    const r = s.rundown;
    if (r && s.mode === "auto" && r.auto && !r.pausedAt && r.items[r.index]) next = Math.min(next, r.itemStartedAt + r.items[r.index].dur * 1000);
    if (this.channel) next = Math.min(next, (s.sponsorUntil || 0) || next);
    const cur = await this.ctx.storage.getAlarm();
    if (!cur || cur > next || cur < now()) await this.ctx.storage.setAlarm(Math.max(now() + 200, next));
  }
  async alarm() {
    if (this.isRoom) return;
    const s = this.state, t = now();
    let changed = false;
    const r = s.rundown;
    if (r && s.mode === "auto" && r.auto && !r.pausedAt && r.items[r.index] && t >= r.itemStartedAt + r.items[r.index].dur * 1000 - 150) {
      if (r.index + 1 < r.items.length) { r.index++; r.itemStartedAt = t; }
      else s.rundown = null;
      await this.asrun(this.onAir(), "auto"); changed = true;
    }
    if (t >= (s.sponsorUntil || 0)) { await this.rotateSponsor(); changed = true; }
    if (this.checkHealth()) changed = true;
    if (changed) await this.save(); else await this.armAlarm();
  }
  async rotateSponsor() {
    const s = this.state, db = this.env.DB; if (!db) return;
    const day = iso();
    const { results } = await db.prepare("SELECT id,name,image,line1,line2,line3,weight,seconds FROM sponsors WHERE active=1 AND (starts IS NULL OR starts<=?) AND (ends IS NULL OR ends>=?)").bind(day, day).all().catch(() => ({ results: [] }));
    if (!results.length) { s.sponsor = null; s.sponsorUntil = now() + 60000; return; }
    const total = results.reduce((n, x) => n + Math.max(1, x.weight), 0);
    let pick = Math.random() * total, chosen = results[0];
    for (const x of results) { pick -= Math.max(1, x.weight); if (pick <= 0) { chosen = x; break; } }
    s.sponsor = chosen; s.sponsorUntil = now() + Math.max(5, chosen.seconds) * 1000;
    // Proof of play: every ad-box showing is logged.
    await db.prepare("INSERT INTO asrun (id,channel,day,at,ended_at,type,title,planned,actual,sponsor_id,how) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), this.channel, istDay(), iso(), iso(s.sponsorUntil), "adbox", chosen.name, chosen.seconds, chosen.seconds, chosen.id, "auto").run().catch(() => {});
  }
  // Outputs report every 5 s. One silent for 30 s, or a source stalled for 10 s, raises the alarm:
  // the standby slate goes up and staff get a push alert.
  checkHealth() {
    const s = this.state, t = now(); let changed = false;
    // (an output closed on purpose, the tab shut or the page reloaded, never counts as gone quiet)
    const outs = Object.entries(this.health).filter(([, h]) => h.role === "output" && !h.closed);
    const stalled = outs.find(([, h]) => t - h.seen < 30000 && h.stalledFor >= 10);
    const silent = outs.find(([, h]) => t - h.seen >= 30000 && t - h.seen < 120000);
    if (stalled && !s.standby.on) { s.standby = { on: true, auto: true, reason: "A source stopped for 10 seconds" }; changed = true; this.alertStaff(`Rashtrix TV ${this.channel}: standby slate is up`, `A source stopped on output ${stalled[0]}.`); }
    if (!stalled && s.standby.on && s.standby.auto) { s.standby = { on: false, auto: false, reason: "" }; changed = true; }
    // An output that went quiet only matters when no other output of the channel is on (a reload
    // or a restart comes back as a new one at once): then staff get one alert, in plain words.
    const alive = outs.some(([, h]) => t - h.seen < 30000);
    if (silent && !this.health[silent[0]].alerted) {
      this.health[silent[0]].alerted = true;
      if (!alive) { const name = this.channel === "v" ? "Rashtrix Shorts" : "Rashtrix TV"; this.alertStaff(`${name}: the broadcast output stopped`, `The ${name} output page (OBS or the streaming machine) has not reported for 30 seconds. Check that it is open and online.`); }
    }
    for (const [id, h] of Object.entries(this.health)) if (t - h.seen > 6 * 3600e3) delete this.health[id];
    this.ctx.storage.put("health", this.health);
    return changed;
  }
  alertStaff(title, body) {
    if (!this.env.DB) return;
    this.ctx.waitUntil(import("./push.js").then(m => m.staffAlert(this.env, { title, body, url: "/pcr.html" })).catch(() => {}));
  }

  /* ---------- the TV audience (src/tvaudience.js) ----------
  Each app and site player sends one beat a minute: the seconds it was on screen (and in front),
  how many of them with sound, on which item and kind of item, the device and the page. Nothing that
  identifies a viewer is kept: the totals for the day are added up here and written once a minute
  (a handful of rows, however many are watching); "watching now" is the players that sent a beat in
  the last 90 seconds, read from their connections. */
  audNow() {
    const t = now(), seg = {}; let n = 0;
    for (const ws of this.ctx.getWebSockets("viewer")) { let a = null; try { a = ws.deserializeAttachment(); } catch { /* none */ } if (a?.hb && t - a.hb < 90e3) { n++; if (a.seg) seg[a.seg] = (seg[a.seg] || 0) + 1; } }
    return { channel: this.channel, now: n, seg, at: iso(t) };
  }
  audBeat(ws, m) {
    const t = now(), sec = Math.max(0, Math.min(90, Math.round(Number(m.s) || 0))), soundS = Math.max(0, Math.min(sec, Math.round(Number(m.sound) || 0)));
    const SEGS = ["video", "avo", "xpl", "bulletin", "heads", "seg", "ad", "flash", "card", "upnext", "weather", "market", "poll", "promo", "live", "breaking", "ident", "other"];
    const seg = SEGS.includes(m.seg) ? m.seg : "other";
    try { ws.serializeAttachment({ hb: t, seg }); } catch { /* fine */ }
    const A = this.aud ||= { rows: new Map(), max: new Map(), flushed: 0 }, day = istDay(t), ch = this.channel;
    const add = (metric, dim, n = 1) => { if (!n) return; const k = `${day}|${metric}|${dim}`; A.rows.set(k, (A.rows.get(k) || 0) + n); };
    const top = (metric, dim, n) => { const k = `${day}|${metric}|${dim}`; A.max.set(k, Math.max(A.max.get(k) || 0, n)); };
    const dev = ["mobile", "tablet", "desktop"].includes(m.dev) ? m.dev : "desktop", page = ["home", "watch", "app"].includes(m.page) ? m.page : "home";
    if (m.first === true) { add("tvv", ch); add("tvvdev", `${ch}:${dev}`); add("tvvpage", `${ch}:${page}`); }
    if (sec) {
      const hr = new Date(t + 5.5 * 3600e3).getUTCHours();
      add("tvs", ch, sec); add("tvsound", `${ch}:on`, soundS); add("tvsound", `${ch}:off`, sec - soundS);
      add("tvhour", `${ch}:${hr}`, sec); add("tvdevs", `${ch}:${dev}`, sec); add("tvpages", `${ch}:${page}`, sec);
      // the kinds of item, and the items themselves (videos, AVO stories, explainers, ads)
      const segs = m.segs && typeof m.segs === "object" ? m.segs : { [seg]: sec };
      for (const [k, v] of Object.entries(segs).slice(0, 12)) add("tvseg", `${ch}:${SEGS.includes(k) ? k : "other"}`, Math.max(0, Math.min(90, Math.round(Number(v) || 0))));
      const items = Array.isArray(m.items) ? m.items : [];
      for (const it of items.slice(0, 6)) { const k = String(it?.k || ""), v = Math.max(0, Math.min(90, Math.round(Number(it?.s) || 0))); if (/^(video|avo|xpl|ad):[\w:-]{3,64}$/.test(k) && v) add("tvitem", `${ch}:${k}`, v); }
    }
    // how many are watching: the most at once in each five minutes, and in the day
    const live = this.audNow().now, d = new Date(t + 5.5 * 3600e3), slot = `${String(d.getUTCHours()).padStart(2, "0")}:${String(Math.floor(d.getUTCMinutes() / 5) * 5).padStart(2, "0")}`;
    top("tvconc", `${ch}:${slot}`, live); top("tvpeak", ch, live);
    if (t - A.flushed >= 60e3) this.ctx.waitUntil(this.audFlush());
  }
  async audFlush() {
    const A = this.aud, db = this.env.DB; if (!A || !db) return;
    A.flushed = now();
    const rows = [...A.rows], max = [...A.max]; A.rows = new Map(); A.max = new Map();
    const q = [];
    for (const [k, n] of rows) { const [day, metric, dim] = k.split("|"); q.push(db.prepare("INSERT INTO metrics_daily (day,metric,dim,n) VALUES (?,?,?,?) ON CONFLICT(day,metric,dim) DO UPDATE SET n=n+excluded.n").bind(day, metric, dim, n)); }
    for (const [k, n] of max) { const [day, metric, dim] = k.split("|"); q.push(db.prepare("INSERT INTO metrics_daily (day,metric,dim,n) VALUES (?,?,?,?) ON CONFLICT(day,metric,dim) DO UPDATE SET n=MAX(n,excluded.n)").bind(day, metric, dim, n)); }
    for (let i = 0; i < q.length; i += 50) await db.batch(q.slice(i, i + 50)).catch(e => console.error("tv audience", e?.message || e));
  }

  /* ---------- WebSocket messages ---------- */
  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const [role, who] = this.ctx.getTags(ws);
    // A viewer's minute (src/engine.js audience): kept in memory, written once a minute as totals.
    if (m.type === "aud" && role === "viewer" && this.channel) { this.audBeat(ws, m); return; }
    if (m.type === "hb") {   // output and viewer heartbeats
      const prev = this.health[who] || {};
      this.health[who] = { role, seen: now(), playing: !!m.playing, stalledFor: Number(m.stalledFor) || 0, item: String(m.item || "").slice(0, 120), ua: String(m.ua || "").slice(0, 80), alerted: prev.alerted && now() - prev.seen > 30000 };
      if (role === "output" && (m.stalledFor >= 10) !== (prev.stalledFor >= 10) && this.checkHealth()) await this.save();
      return;
    }
    // What the broadcast output has on air (the channel's own running order), passed to every
    // viewer so the app and the site show the same item at the same moment. One output leads; another
    // takes over when the first has been silent for a minute.
    if (m.type === "onair" && role === "output" && m.seg && typeof m.seg === "object") {
      if (this.onair && this.onair.who !== who && now() - this.onair.at < 60e3) return;
      const raw = JSON.stringify(m.seg); if (raw.length > 120000) return;
      const changed = !this.onair || this.onair.seg?.n !== m.seg.n || this.onair.seg?.start !== m.seg.start || this.onair.who !== who;
      this.onair = { seg: m.seg, at: now(), who };
      // (every change goes out at once; otherwise a beat every 30 seconds keeps the viewers following)
      if (changed || now() - (this.onairSent || 0) > 25e3) { this.onairSent = now(); this.broadcast({ type: "onair", onair: this.onair }, ["viewer", "pcr"]); }
      return;
    }
    if (this.isRoom) return this.roomMessage(ws, role, who, m);
  }
  async webSocketClose(ws, code) {
    const [role, who] = this.ctx.getTags(ws);
    if (this.isRoom) { if (role === "guest") await this.roomPresence(who, false); return; }
    // An output whose page was closed or reloaded on purpose (a clean close) is not a failure; a
    // dropped connection (no clean close) still raises the alarm after 30 seconds.
    if (role === "output" && this.health[who] && (code === 1000 || code === 1001)) { this.health[who].closed = true; this.ctx.storage.put("health", this.health); }
  }
  async webSocketError() { /* the client reconnects */ }

  /* ---------- live-studio rooms ---------- */
  room() { return (this.state.room ||= { guests: {}, onair: [], talkback: null }); }
  async roomCommand(b) {   // from the producer, through the Worker
    const room = this.room();
    const g = b.guestId ? (room.guests[b.guestId] ||= {}) : null;
    switch (b.cmd) {
      case "guest.update": Object.assign(g, b.guest || {}); break;
      case "mute": g.muted = !!b.on; this.toGuest(b.guestId, { type: "mute", on: g.muted }); break;
      case "talkback": room.talkback = b.on ? b.guestId : null; this.broadcast({ type: "talkback", guestId: room.talkback }, ["guest", "producer"]); break;
      case "message": this.toGuest(b.guestId, { type: "message", text: String(b.text || "").slice(0, 300), at: now() }); break;
      case "countdown": this.toGuest(b.guestId || "*", { type: "countdown", seconds: Math.max(0, Math.min(600, Number(b.seconds) || 10)), at: now() }); break;
      case "state": g.state = b.state; this.toGuest(b.guestId, { type: "state", state: b.state }); break;
      case "remove": delete room.guests[b.guestId]; this.toGuest(b.guestId, { type: "removed" }); break;
      // The producer's talkback microphone (a Realtime track); only the guest named in talkback hears it.
      case "talkback.track": room.talkbackTrack = b.track && b.track.sessionId ? { sessionId: String(b.track.sessionId).slice(0, 80), trackName: String(b.track.trackName || "").slice(0, 80) } : null; this.broadcast({ type: "room", state: room }, ["guest"]); break;
      // The recording studio's finished picture and sound (a Realtime video and audio track), which
      // the room's guests watch instead of the channel, and which the channel can put on air.
      case "program.track": { const t = b.track; room.program = t && t.sessionId ? { sessionId: String(t.sessionId).slice(0, 80), tracks: { video: String(t.tracks?.video || "").slice(0, 80), audio: String(t.tracks?.audio || "").slice(0, 80) } } : null; break; }
      default: throw new Error("Unknown studio command.");
    }
    await this.ctx.storage.put("state", this.state);
    this.broadcast({ type: "room", state: room }, ["producer", "output", "guest"]);
    return { room };
  }
  toGuest(guestId, msg) {
    const text = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets("guest")) { const [, who] = this.ctx.getTags(ws); if (guestId === "*" || who === guestId) try { ws.send(text); } catch { /* gone */ } }
  }
  async roomPresence(guestId, online) {
    const room = this.room(), g = (room.guests[guestId] ||= {});
    g.online = online; g.seen = now();
    await this.ctx.storage.put("state", this.state);
    this.broadcast({ type: "room", state: room }, ["producer", "output", "guest"]);
  }
  async roomMessage(ws, role, who, m) {
    const room = this.room();
    if (role === "guest") {
      const g = (room.guests[who] ||= {});
      if (m.type === "hello") Object.assign(g, { online: true, seen: now() });
      if (m.type === "reply") this.broadcast({ type: "reply", guestId: who, text: String(m.text || "").slice(0, 300) }, ["producer"]);
      await this.ctx.storage.put("state", this.state);
      this.broadcast({ type: "room", state: room }, ["producer", "output", "guest"]);
    }
  }
}
