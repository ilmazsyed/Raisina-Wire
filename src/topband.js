// The top stories band: the day's three to six biggest stories, each a small tile with moving
// pictures and a caption of three or four Bengali words, over the channel's YouTube videos every
// five minutes (src/engine.js drawCues). On Rashtrix TV it takes turns as a band from below (the
// picture moves up) and as a rail on the right (the picture moves left); on Rashtrix Shorts it is
// one card that turns from story to story.
//
// The stories are the bulletin pool's first (src/tvchannel.js bulletinPool: the bulletin order,
// then the newest) that have a picture. The captions are written by the wire desk's model in the
// house style (a cron step), cut to four words; until one is ready, the headline's first words
// stand in. The Headlines desk can rewrite any caption, drop a story, or turn the band off.
import { geminiJSON, BENGALI_STYLE } from "./wiredesk.js";

const KEY = "tv:topband";
const MAX = 6, MIN = 3;
async function load(env) {
  try { return JSON.parse((await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(KEY).first())?.value || "{}"); } catch { return {}; }
}
async function save(env, v) {
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(KEY, JSON.stringify(v)).run();
  memo = null;
}
let memo = null;
async function cfgOf(env) {
  if (memo && Date.now() - memo.at < 30e3) return memo.v;
  const v = await load(env); memo = { v, at: Date.now() }; return v;
}

// A caption: three or four words, no full stop, no quotation marks.
export function tidyCap(s, words = 4) {
  return String(s || "").replace(/["'“”‘’«»]/g, "").replace(/[।.!?:;,|]+\s*$/u, "").split(/\s+/).filter(Boolean).slice(0, words).join(" ").slice(0, 40);
}
// Until the model's caption is ready: the headline up to its first break, its first four words.
export const shortCap = title => tidyCap(String(title || "").split(/[:,।;—–|?!]/u)[0]);

const isClip = v => /^\/clips\//.test(v) || /^https:\/\/[^\s]+\.(mp4|webm|mov)(\?|$)/i.test(v);
// A picture the desk gave a story: one uploaded here (/media/…, /api/…) or an https link.
const isPic = v => /^(\/media\/|\/api\/)[^\s"'<>]{1,300}$/.test(v) || /^https:\/\/[^\s"'<>]{4,600}$/.test(v);

// The band's stories for the screens: [{ id, cap, desk, image, video }], or [] when fewer than three.
export async function topStories(env, pool, picOf, avo, { force = false, min = MIN } = {}) {
  const cfg = await cfgOf(env);
  if (cfg.on === false && !force) return [];
  const byAvo = new Map((avo || []).map(a => [a.id, a])), hidden = new Set(cfg.hidden || []);
  const out = [];
  for (const r of pool || []) {
    if (hidden.has(r.id)) continue;
    const a = byAvo.get(r.id), m = cfg.media?.[r.id] || {};
    // (the desk's own picture or video comes first)
    const image = m.image || picOf(r) || a?.images?.[0]?.src || "";
    if (!image && !m.video) continue;
    // (at most two tiles play a video of their own at a time: a phone plays them all at once; a
    // video the desk gave a story always plays)
    const video = m.video || (out.filter(x => x.video).length < 2 ? (a?.videos || []).find(isClip) || "" : "");
    out.push({ id: r.id, cap: cfg.caps?.[r.id] || cfg.auto?.[r.id] || shortCap(r.title), desk: r.category, image, video });
    if (out.length >= MAX) break;
  }
  return out.length >= min ? out : [];
}

// Cron: captions for the stories near the top that have none yet (one call for all of them).
export async function topCaptionsStep(env, pool) {
  const cfg = await load(env); cfg.auto ||= {};
  const want = (pool || []).slice(0, 12).filter(r => !cfg.auto[r.id] && !cfg.caps?.[r.id]).slice(0, 10);
  if (!want.length) return null;
  const system = `${BENGALI_STYLE}\n\nYou write the captions on a Bengali TV news channel's story tiles. For each numbered headline, write one caption of three or four Bengali words (never more than four) that names the story so a viewer knows it at a glance: the place or the person and what happened. Plain চলিত বাংলা, no full stop, no quotation marks, no emoji, no English words unless a name has no Bengali form.`;
  const schema = { type: "OBJECT", properties: { caps: { type: "ARRAY", items: { type: "OBJECT", properties: { n: { type: "INTEGER" }, cap: { type: "STRING" } }, required: ["n", "cap"] } } }, required: ["caps"] };
  const r = await geminiJSON(env, system, want.map((x, i) => `${i + 1}. ${x.title}`).join("\n"), schema).catch(() => null);
  let n = 0;
  for (const c of r?.caps || []) { const x = want[(c.n | 0) - 1], cap = tidyCap(c.cap); if (x && cap.split(" ").length >= 2) { cfg.auto[x.id] = cap; n++; } }
  if (!n) return null;
  cfg.auto = Object.fromEntries(Object.entries(cfg.auto).slice(-300));
  await save(env, cfg);
  return `${n} captions`;
}

// The Headlines desk's panel: GET the stories near the top with their captions; PUT the desk's
// captions, the stories left out, and on/off.
export async function handleTopBand(request, env, { json, err, audit, pool, onAir, pushItems, push }) {
  const cfg = await load(env);
  if (request.method === "GET") {
    const air = new Map((onAir || []).map(x => [x.id, x]));
    return json({ on: cfg.on !== false, items: (pool || []).slice(0, 12).map(r => ({ id: r.id, title: r.title, desk: r.category, cap: cfg.caps?.[r.id] || "", auto: cfg.auto?.[r.id] || shortCap(r.title), hidden: (cfg.hidden || []).includes(r.id), onAir: air.has(r.id),
      image: cfg.media?.[r.id]?.image || "", video: cfg.media?.[r.id]?.video || "", shown: air.get(r.id)?.image || "" })) }, 200, { "cache-control": "no-store" });
  }
  if (request.method === "PUT") {
    const b = await request.json().catch(() => ({}));
    // Push on air now: the band goes on air at once, over whatever is playing, for its usual run.
    // Rashtrix TV as the band from below or the rail on the right; Rashtrix Shorts as the card.
    if (b.push) {
      const mode = b.push.mode === "rail" ? "rail" : b.push.mode === "low" ? "low" : "";
      if (!mode && !b.push.shorts) return err("Tick the lower band, the side band or the Shorts card.", 400);
      const items = (await pushItems()).slice(0, MAX);
      if (!items.length) return err("No story with a picture in the last day: there is nothing to push yet. Bring back a story or add pictures.", 409);
      const at = new Date().toISOString();
      for (const [ch, m] of [mode ? ["h", mode] : null, b.push.shorts ? ["v", "card"] : null].filter(Boolean)) {
        const r = await push(ch, { mode: m, at, items }).catch(e => ({ error: e?.message || String(e) }));
        if (!r || r.ok === false || r.error) return err(`Could not reach ${ch === "h" ? "Rashtrix TV" : "Rashtrix Shorts"}: ${r?.error || "no answer from the channel's control"}.`, 502);
      }
      await audit("topband.push", "settings", KEY, { mode, shorts: !!b.push.shorts, stories: items.length });
      return json({ ok: true, mode, stories: items.length }, 200, { "cache-control": "no-store" });
    }
    const caps = {};
    for (const [id, v] of Object.entries(b.caps && typeof b.caps === "object" ? b.caps : {}).slice(0, 60)) { const c = tidyCap(v); if (/^[\w-]{4,60}$/.test(id) && c) caps[id] = c; }
    const next = { ...cfg, on: b.on === undefined ? cfg.on !== false : !!b.on, caps: { ...Object.fromEntries(Object.entries(cfg.caps || {}).slice(-200)), ...caps },
      hidden: (Array.isArray(b.hidden) ? b.hidden : cfg.hidden || []).map(String).filter(id => /^[\w-]{4,60}$/.test(id)).slice(-100) };
    for (const id of Array.isArray(b.reset) ? b.reset : []) delete next.caps[String(id)];
    // The desk's picture or video for a story ({ id: { image, video } }; empty clears it).
    if (b.media && typeof b.media === "object") {
      const media = { ...(cfg.media || {}) };
      for (const [id, v] of Object.entries(b.media).slice(0, 30)) {
        if (!/^[\w-]{4,60}$/.test(id)) continue;
        const image = typeof v?.image === "string" && isPic(v.image.trim()) ? v.image.trim() : "", video = typeof v?.video === "string" && isClip(v.video.trim()) ? v.video.trim() : "";
        if (image || video) media[id] = { image, video }; else delete media[id];
      }
      next.media = Object.fromEntries(Object.entries(media).slice(-100));
    }
    await save(env, next);
    await audit("topband.update", "settings", KEY, { caps: Object.keys(caps).length, on: next.on });
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  return err("Not found.", 404);
}
