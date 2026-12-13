// The Shorts engine: published stories made into Shorts of under 60 seconds for phones held
// upright. A short is an explainer (src/explainer.js) in the "short" format, drawn by src/xpl.js:
// the free Gemini models write five to ten shots from the story alone, the channel's newsreader
// reads them (or, without the voice key, they run as captions over the channel's music), and the
// film is published to the app's Shorts and the vertical channel's rotation.
//
// Two ways in:
//   - the autopilot (every minute's cron, "shorts engine"): a few a day from the most read new
//     stories, spread over the day (settings key shorts:auto);
//   - by hand: "Make a Short" in a story's tools (the owner's pen on the story page) or the
//     Explainer desk's "Short" length.
// Wire rewrites and briefs carry no photos, so their shorts are drawn (big words, numbers, maps,
// timelines); a desk story's own photo may be used. A short never shows its sources.
//
//   GET  /api/admin/shorts/settings        the autopilot's settings and today's count
//   PUT  /api/admin/shorts/settings        {on, perDay, publish, sex, seconds}
//   POST /api/admin/shorts/make            {storyId, seconds?, publish?}: one short from a story
//   POST /api/admin/shorts/<id>/publish    {on}: in the app's Shorts and the vertical channel, or out
import { writeExplainer, voiceExplainer, fitShort } from "./explainer.js";
import { wireReady } from "./wiredesk.js";
import { ttsEnabled } from "./tts.js";
import { styleFor } from "./shortfit.js";
export { styleFor };

export const SHORTS_DEFAULTS = { on: true, perDay: 4, publish: true, sex: "f", seconds: 45 };
const ENGINE = "Shorts engine";
const FRESH_HOURS = 10, ROTATION_HOURS = 24, FIRST_HOUR = 7, LAST_HOUR = 22;
const now = () => new Date().toISOString();
const zoned = t => new Date(t + 5.5 * 3600e3);   // (India time)
const j = (v, d) => { try { return JSON.parse(v); } catch { return d; } };

async function getSetting(env, key, fallback) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first().catch(() => null);
  return r ? j(r.value, fallback) : fallback;
}
async function putSetting(env, key, v) {
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify(v)).run();
}
export async function shortsSettings(env) {
  const s = { ...SHORTS_DEFAULTS, ...(await getSetting(env, "shorts:auto", {})) };
  s.perDay = Math.max(1, Math.min(12, Math.round(Number(s.perDay) || SHORTS_DEFAULTS.perDay)));
  s.seconds = Math.max(20, Math.min(55, Math.round(Number(s.seconds) || SHORTS_DEFAULTS.seconds)));
  s.sex = s.sex === "m" ? "m" : "f";
  return s;
}

// One short from a published story: written, voiced (or captioned), and published if asked.
export async function makeShort(env, { storyId, seconds, sex, publish }, user) {
  if (!wireReady(env)) throw new Error("The Gemini key is not set, so Shorts cannot be written.");
  const a = await env.DB.prepare("SELECT id, slug, title, category, origin, image_url, hero_url, status FROM articles WHERE id=? OR slug=?").bind(String(storyId || ""), String(storyId || "")).first();
  if (!a) throw new Error("Story not found.");
  // (a desk story's own photo may be used; wire rewrites and briefs carry none)
  const pic = a.origin !== "wire" ? a.hero_url || a.image_url : "";
  const media = pic && /^(https:\/\/|\/media\/)/.test(pic) ? [{ kind: "image", url: pic, note: a.title }] : [];
  const xid = await writeExplainer(env, { format: "short", storyId: a.id, seconds, style: styleFor(a), sex: sex === "m" ? "m" : "f", media }, user);
  if (ttsEnabled(env)) {
    try { await voiceExplainer(env, xid); } catch { await captionsOnly(env, xid); }
  } else await captionsOnly(env, xid);
  if (publish) await publishShort(env, xid, true);
  return xid;
}
// Without the newsreader's voice: the lines run as captions over the channel's music.
async function captionsOnly(env, xid) {
  const r = await env.DB.prepare("SELECT shots FROM xpl_explainers WHERE id=?").bind(xid).first();
  const shots = fitShort(j(r?.shots, []));
  await env.DB.prepare("UPDATE xpl_explainers SET shots=?, voice_mode='none', status='voiced', updated_at=? WHERE id=?").bind(JSON.stringify(shots), now(), xid).run();
}
export async function publishShort(env, xid, on) {
  const r = await env.DB.prepare("SELECT status FROM xpl_explainers WHERE id=? AND format='short'").bind(xid).first();
  if (!r) throw new Error("Not found.");
  if (on && r.status !== "voiced") throw new Error("Give every line its voice first.");
  const at = now();
  await env.DB.prepare("UPDATE xpl_explainers SET published_at=?, rotation_until=?, updated_at=? WHERE id=?")
    .bind(on ? at : null, on ? new Date(Date.now() + ROTATION_HOURS * 3600e3).toISOString() : null, at, xid).run();
}

// The autopilot: one short at a time, spread over the day (FIRST_HOUR to LAST_HOUR, the site's
// time, India), from the most read story of the last few hours that has none yet.
export async function shortsStep(env, t = Date.now()) {
  const s = await shortsSettings(env);
  if (!s.on || !wireReady(env)) return;
  const local = zoned(t), hour = local.getUTCHours();
  if (hour < FIRST_HOUR || hour >= LAST_HOUR) return;
  const dayStart = new Date(t - (hour * 3600 + local.getUTCMinutes() * 60) * 1000).toISOString();
  const made = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS last FROM xpl_explainers WHERE format='short' AND created_by=? AND created_at>=?").bind(ENGINE, dayStart).first();
  if ((made?.n || 0) >= s.perDay) return;
  const gap = (LAST_HOUR - FIRST_HOUR) / s.perDay * 3600e3;
  if (made?.last && t - Date.parse(made.last) < gap) return;
  // (stories tried and failed today are not tried again)
  const tried = await getSetting(env, "shorts:tried", { day: "", ids: [] });
  const triedIds = tried.day === dayStart.slice(0, 10) ? tried.ids : [];
  const since = new Date(t - FRESH_HOURS * 3600e3).toISOString(), day = dayStart.slice(0, 10);
  const { results } = await env.DB.prepare(`SELECT a.id, a.title, COALESCE(SUM(v.views),0) AS n FROM articles a LEFT JOIN story_views v ON v.slug=a.slug AND v.day>=?
    WHERE a.status='published' AND a.pulled_at IS NULL AND a.published_at>=? AND a.published_at<=? AND length(a.body)>=500
      AND a.id NOT IN (SELECT story_id FROM xpl_explainers WHERE format='short' AND story_id!='')
    GROUP BY a.id ORDER BY n DESC, a.published_at DESC LIMIT 12`).bind(day, since, new Date(t).toISOString()).all().catch(() => ({ results: [] }));
  const pick = results.find(r => !triedIds.includes(r.id));
  if (!pick) return;
  await putSetting(env, "shorts:tried", { day: dayStart.slice(0, 10), ids: [...triedIds, pick.id].slice(-40) });
  await makeShort(env, { storyId: pick.id, seconds: s.seconds, sex: s.sex, publish: s.publish }, { display_name: ENGINE });
}

// The published shorts, newest first, for the app (GET /api/tv/made) — no sources.
export async function shortsForApp(env, limit = 30) {
  const { results } = await env.DB.prepare(`SELECT e.id, e.title, e.kicker, e.style, e.secs, e.published_at, a.slug FROM xpl_explainers e LEFT JOIN articles a ON a.id=e.story_id
    WHERE e.format='short' AND e.status='voiced' AND e.published_at IS NOT NULL AND e.published_at>=? ORDER BY e.published_at DESC LIMIT ?`)
    .bind(new Date(Date.now() - 7 * 864e5).toISOString(), limit).all().catch(() => ({ results: [] }));
  return results.map(r => ({ id: r.id, title: r.title, kicker: r.kicker, style: r.style, secs: Math.ceil(r.secs || 0), made: r.published_at, story: r.slug ? `/article/${encodeURIComponent(r.slug)}` : "" })).filter(x => x.title && x.secs > 0);
}

export async function handleShorts(request, env, url, user, { json, err, audit }) {
  const parts = url.pathname.split("/").map(decodeURIComponent), m = request.method;   // /api/admin/shorts/:a/:b
  const [, , , , a, b] = parts;
  try {
    if (a === "settings" && m === "GET") {
      const s = await shortsSettings(env);
      const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM xpl_explainers WHERE format='short' AND created_at>=?").bind(new Date(Date.now() - 864e5).toISOString()).first().catch(() => null);
      return json({ settings: s, voice: ttsEnabled(env), writer: wireReady(env), last24h: today?.n || 0 }, 200, { "cache-control": "no-store" });
    }
    if (a === "settings" && m === "PUT") {
      const body = await request.json().catch(() => ({}));
      const s = { ...(await shortsSettings(env)) };
      for (const k of ["on", "publish"]) if (typeof body[k] === "boolean") s[k] = body[k];
      if (body.perDay != null) s.perDay = Number(body.perDay);
      if (body.seconds != null) s.seconds = Number(body.seconds);
      if (body.sex) s.sex = body.sex;
      await putSetting(env, "shorts:auto", s);
      await audit(env, user, "shorts.settings", "settings", "shorts:auto", s);
      return json({ ok: true, settings: await shortsSettings(env) });
    }
    if (a === "make" && m === "POST") {
      const body = await request.json().catch(() => ({})), s = await shortsSettings(env);
      const xid = await makeShort(env, { storyId: body.storyId, seconds: body.seconds || s.seconds, sex: body.sex || s.sex, publish: body.publish !== false }, user);
      await audit(env, user, "shorts.make", "explainer", xid, { storyId: body.storyId });
      return json({ ok: true, id: xid });
    }
    if (a && b === "publish" && m === "POST") {
      const body = await request.json().catch(() => ({}));
      await publishShort(env, a, !!body.on);
      await audit(env, user, body.on ? "shorts.publish" : "shorts.unpublish", "explainer", a, {});
      return json({ ok: true });
    }
    return err("Not found.", 404);
  } catch (e) { return err(e.message || String(e)); }
}
