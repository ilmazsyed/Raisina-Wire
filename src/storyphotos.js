// Pictures on the reader site, as Rashtrix does them: stories are shown without pictures, except
// the cover story (the newest story, which leads the front page) and the magazine's stories. Those
// carry their own picture when the desk gave them one; otherwise the lead photo of the reports the
// story was written from, checked the way the bulletin's pictures are (src/bulletinimg.js
// checkedPhotos: never a television channel's, never a publication's logo or house card, never an
// older report's photo), credited "Photo: courtesy <publication>". A story with nothing suitable is
// given a free-licence photograph of its subject (see findPhoto). Looked up in the minute cron, three stories at a time, and
// served through /api/photo/<id> so publishers that refuse other sites still show.
import { checkedPhotos, storyPhotos, freePhotos, freeStatus } from "./bulletinimg.js";
import { proxyImage } from "./imgproxy.js";

const J = (t, d) => { try { return JSON.parse(t || ""); } catch { return d; } };
// The category artwork is not a picture of the story.
export const realPic = u => (u && !/\/editions\/generic-/.test(u) ? u : "");
const own = a => realPic(a.heroUrl) || realPic(a.imageUrl);

// The stories that may carry a picture: the cover story and every story in a recent magazine issue.
export async function pictureIds(env) {
  const now = new Date().toISOString();
  const [cover, issues] = await Promise.all([
    env.DB.prepare("SELECT id FROM articles WHERE status='published' AND published_at<=? ORDER BY published_at DESC LIMIT 1").bind(now).first().catch(() => null),
    env.DB.prepare("SELECT lead, items, status FROM magazine_issues WHERE id>=? ORDER BY id DESC LIMIT 15").bind(new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10)).all().catch(() => ({ results: [] }))
  ]);
  const ids = new Set(cover?.id ? [cover.id] : []);
  // The issue readers have now comes first, then the next one being made, then the ones before.
  const list = issues.results || [], cur = list.findIndex(r => r.status === "published");
  if (cur > 0) list.unshift(...list.splice(cur, 1));
  for (const r of list) { if (r.lead) ids.add(r.lead); for (const i of J(r.items, [])) if (i?.id) ids.add(i.id); }
  return { ids, cover: cover?.id || "" };
}

// Reader-facing stories (the API's articles): pictures only where they belong.
export async function readerPictures(env, list) {
  if (!list.length) return list;
  const { ids } = await pictureIds(env);
  const want = list.filter(a => ids.has(a.id) && !own(a)).map(a => a.id);
  const found = new Map();
  for (let i = 0; i < want.length; i += 80) {
    const part = want.slice(i, i + 80);
    const { results } = await env.DB.prepare(`SELECT article_id, credit FROM story_photos WHERE url<>'' AND article_id IN (${part.map(() => "?").join(",")})`).bind(...part).all().catch(() => ({ results: [] }));
    for (const r of results) found.set(r.article_id, r.credit);
  }
  return list.map(a => {
    if (ids.has(a.id) && own(a)) return { ...a, image: own(a), imageUrl: realPic(a.imageUrl), heroUrl: realPic(a.heroUrl), cover: true };
    if (found.has(a.id)) return { ...a, image: `/api/photo/${encodeURIComponent(a.id)}`, imageUrl: "", heroUrl: "", photoCredit: found.get(a.id), cover: true };
    return { ...a, image: "", imageUrl: "", heroUrl: "", heroCaption: "", cover: ids.has(a.id) };
  });
}
// The magazine must have a picture on every page. When the reports give none, a free-licence
// photograph (Wikimedia Commons, Openverse) of the story's subject: first the names in its headline,
// then a picture of the section's place (Hyderabad House for diplomacy, the Bombay Stock Exchange for
// markets ...), picked by the story so two stories in a section do not share one.
const SECTION_SCENES = {
  Geopolitics: ["Hyderabad House New Delhi", "South Block New Delhi", "diplomatic summit flags"],
  Diplomacy: ["Hyderabad House New Delhi", "South Block New Delhi", "diplomatic summit flags"],
  India: ["Rashtrapati Bhavan", "Parliament of India", "India Gate New Delhi", "Rajpath New Delhi"],
  World: ["United Nations headquarters", "United Nations General Assembly hall", "world flags"],
  Markets: ["Bombay Stock Exchange", "Dalal Street Mumbai", "Mumbai skyline Nariman Point"],
  Energy: ["oil refinery India", "solar power plant India", "oil tanker ship"],
  Security: ["Indian Navy ship", "Indian Army", "Indian Air Force aircraft"],
  Analysis: ["North Block New Delhi", "Raisina Hill", "Parliament of India"]
};
const TITLE_STOP = new Set("The A An And Of In On For To With From At By As Is Are Was Were Be Its It This That After Over Into About Why How What Who When Where Will Can New Says Said Amid More Than Not No India's".split(" "));
// Names in the headline: runs of capitalised words ("Narendra Modi", "Strait of Hormuz", "RBI").
export function titleNames(title) {
  const words = String(title || "").replace(/[“”"‘’:;,.!?()|—–-]/g, " ").split(/\s+/).filter(Boolean);
  const runs = []; let cur = [];
  const flush = () => { if (cur.length) runs.push(cur.join(" ")); cur = []; };
  words.forEach((w, i) => {
    const cap = /^[A-Z][\p{L}'.]*$/u.test(w) || /^[A-Z]{2,}$/.test(w);
    if (cap && !(i === 0 && TITLE_STOP.has(w)) && !TITLE_STOP.has(w)) cur.push(w.replace(/'s$/, ""));
    else if (cur.length && /^(of|the|de)$/.test(w) && /^[A-Z]/.test(words[i + 1] || "")) cur.push(w);
    else flush();
  });
  flush();
  return [...new Set(runs.filter(r => r.length >= 3))].sort((a, b) => b.split(" ").length - a.split(" ").length).slice(0, 3);
}
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

async function findPhoto(env, s, mark = () => {}) {
  delete freeStatus.error; delete freeStatus.commons; delete freeStatus.openverse;
  const hit = await lookPhoto(env, s, mark);
  // The free libraries failing is not "no picture": look again next minute.
  if (!hit && (freeStatus.error || (freeStatus.commons && freeStatus.commons !== 200 && freeStatus.openverse !== 200))) throw new Error(`photo libraries: ${freeStatus.error || `commons ${freeStatus.commons}, openverse ${freeStatus.openverse}`}`);
  return hit;
}
async function lookPhoto(env, s, mark) {
  const story = { id: s.id, title: s.title, at: s.published_at };
  await mark("reports, checked");
  const hit = (await checkedPhotos(env, story, 1, { outlets: true }).catch(() => ({ photos: [] }))).photos[0];
  if (hit) return { ...hit, via: "report" };
  await mark("reports and search terms");
  const own = (await storyPhotos(env, story, 1).catch(() => []))[0];
  if (own) return { ...own, via: "report or terms" };
  await mark("names in the headline");
  for (const q of titleNames(s.title)) { const x = (await freePhotos(q, 1))[0]; if (x) return { ...x, via: `name: ${q}` }; }
  await mark("section scenes");
  const scenes = SECTION_SCENES[s.category] || SECTION_SCENES.Analysis, n = hash(s.id);
  for (let i = 0; i < scenes.length; i++) {
    const got = await freePhotos(scenes[(n + i) % scenes.length], 6);
    if (got.length) return { ...got[n % got.length], via: `scene: ${scenes[(n + i) % scenes.length]}` };
  }
  return null;
}

// Look up the photo of the stories that may carry one, a few stories at a time, at most once a minute,
// from the minute cron and from readers opening the magazine (src/worker.js). A story with nothing found is tried again after six hours, for two days;
// a lookup that failed or ran out of time, next minute.
const save = (env, key, v) => env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify(v)).run().catch(() => {});
export async function storyPhotosTick(env) {
  const now = Date.now();
  try {
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key,value) VALUES ('story_photos:tick','0')").run();
    const got = await env.DB.prepare("UPDATE settings SET value=? WHERE key='story_photos:tick' AND CAST(value AS INTEGER)<?").bind(String(now), now - 55e3).run();
    if (!got.meta?.changes) return { done: 0, busy: true };
    const r = await storyPhotosStep(env, 4);
    if (!r.done) await save(env, "story_photos:idle", { at: new Date().toISOString(), ...r });
    return r;
  } catch (e) {
    await save(env, "story_photos:error", { at: new Date().toISOString(), error: String(e?.stack || e).slice(0, 400) });
    throw e;
  }
}
export async function storyPhotosStep(env, n = 1) {
  const { ids } = await pictureIds(env);
  if (!ids.size) return { done: 0, stories: 0 };
  const list = [...ids];
  const order = new Map(list.map((id, i) => [id, i]));
  // (D1 takes at most 100 values in one query.)
  const rows = [];
  for (let i = 0; i < list.length; i += 80) {
    const part = list.slice(i, i + 80);
    const { results } = await env.DB.prepare(`SELECT a.id, a.title, a.dek, a.category, a.published_at, a.image_url, a.hero_url, p.url, p.checked_at FROM articles a LEFT JOIN story_photos p ON p.article_id=a.id
      WHERE a.id IN (${part.map(() => "?").join(",")})`).bind(...part).all();
    rows.push(...results);
  }
  const due = rows.filter(r => !realPic(r.image_url) && !realPic(r.hero_url) && (r.checked_at == null || (!r.url && Date.now() - Date.parse(r.checked_at) > 6 * 3600e3 && Date.now() - Date.parse(r.published_at) < 2 * 864e5)))
    // the cover story and today's issue first, then the issues before it; a story whose lookup
    // failed waits its turn behind the others
    .sort((a, b) => (fails.get(a.id) || 0) - (fails.get(b.id) || 0) || order.get(a.id) - order.get(b.id)).slice(0, n);
  const log = [], t0 = Date.now();
  for (const s of due) {
    if (Date.now() - t0 > 9e3) break;   // (a run stays well inside a request's half-minute)
    let hit, stage = "";
    const mark = st => { stage = st; return save(env, "story_photos:now", { id: s.id, title: s.title, stage: st, at: new Date().toISOString() }); };
    try {
      hit = await Promise.race([findPhoto(env, s, mark), new Promise((_, no) => setTimeout(() => no(new Error("ran out of time")), 15e3))]);
    } catch (e) {
      fails.set(s.id, (fails.get(s.id) || 0) + 1);
      log.push({ id: s.id, title: s.title, stage, error: String(e?.message || e).slice(0, 160) });
      continue;
    }
    log.push({ id: s.id, title: s.title, via: hit?.via || "none" });
    await env.DB.prepare(`INSERT INTO story_photos (article_id,url,credit,page,checked_at) VALUES (?,?,?,?,?)
      ON CONFLICT(article_id) DO UPDATE SET url=excluded.url, credit=excluded.credit, page=excluded.page, checked_at=excluded.checked_at`)
      .bind(s.id, hit?.url || "", hit?.credit || "", hit?.page || "", new Date().toISOString()).run();
  }
  if (!due.length) return { done: 0, stories: ids.size, rows: rows.length };
  if (due.length) await save(env, "story_photos:last", { at: new Date().toISOString(), log, libraries: { ...freeStatus } });
  return { done: log.length };
}
const fails = new Map();   // (per isolate: enough to stop one bad story holding up the rest)

export async function storyPhotoRoute(env, id, request) {
  // /api/photo/status: how many stories have a picture, and what the last lookup found.
  if (id === "status") {
    const [c, last, cur, extra] = await Promise.all([
      env.DB.prepare("SELECT SUM(url<>'') AS found, SUM(url='') AS none FROM story_photos").first().catch(() => null),
      env.DB.prepare("SELECT value FROM settings WHERE key='story_photos:last'").first().catch(() => null),
      env.DB.prepare("SELECT value FROM settings WHERE key='story_photos:now'").first().catch(() => null),
      env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('story_photos:tick','story_photos:idle','story_photos:error')").all().catch(e => ({ results: [{ key: "read", value: JSON.stringify(String(e)) }] }))
    ]);
    const more = Object.fromEntries((extra.results || []).map(r => [r.key.replace("story_photos:", ""), r.key.endsWith("tick") ? Number(r.value) : J(r.value, r.value)]));
    return new Response(JSON.stringify({ found: c?.found || 0, none: c?.none || 0, now: J(cur?.value, null), last: J(last?.value, null), ...more }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  const row = await env.DB.prepare("SELECT url FROM story_photos WHERE article_id=? AND url<>''").bind(id).first().catch(() => null);
  if (!row) return new Response("Not found", { status: 404 });
  return proxyImage(request, row.url);
}
