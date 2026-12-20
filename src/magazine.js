// Raisina Wire, the daily magazine: one issue a day, in English, Hindi and Bengali, with a cover in
// the manner of a weekly news magazine (a red-bordered cover, the masthead, a cover photo, one cover
// line and a few teasers) and the day's stories inside, section by section.
//
// Each day's issue is drafted four hours before its publishing time (control room → Magazine, by
// default 7:00 India time) from the stories published in the 30 hours before it: the lead (the
// cover story) and up to five stories in each section. Until an editor touches it, the draft is
// rebuilt every 20 minutes with what is new. The editor chooses the cover story, removes stories,
// edits the cover lines in each language and approves it. At the publishing time the issue goes
// out whatever happens ("approve, or it publishes itself"): its cover lines are written then if no
// one wrote them (Gemini's free tier, bound by the Editorial Charter; without it, the stories' own
// headlines in each language).
import { geminiJSON, wireReady } from "./wiredesk.js";
import { storyPath } from "./store.js";
import { realPic } from "./storyphotos.js";

const IST = 5.5 * 3600e3, DRAFT_BEFORE = 4 * 3600e3, BUILD_EVERY = 20 * 60e3, WINDOW = 30 * 3600e3;
export const LANGS = ["en", "hi", "bn"];
export const SECTIONS = [
  { key: "geopolitics", cats: ["Geopolitics", "Diplomacy"], title: { en: "Geopolitics", hi: "भू-राजनीति", bn: "ভূ-রাজনীতি" } },
  { key: "india", cats: ["India"], title: { en: "India", hi: "भारत", bn: "ভারত" } },
  { key: "world", cats: ["World"], title: { en: "World", hi: "दुनिया", bn: "বিশ্ব" } },
  { key: "markets", cats: ["Markets", "Energy"], title: { en: "Markets", hi: "बाज़ार", bn: "বাজার" } },
  { key: "security", cats: ["Security"], title: { en: "Security & Crisis", hi: "सुरक्षा और संकट", bn: "নিরাপত্তা ও সংকট" } },
  { key: "analysis", cats: ["Analysis"], title: { en: "Analysis", hi: "विश्लेषण", bn: "বিশ্লেষণ" } }
];
const sectionOf = cat => SECTIONS.find(s => s.cats.includes(cat))?.key || "world";
const PER_SECTION = 5;
const J = (t, d) => { try { return JSON.parse(t || ""); } catch { return d; } };
const clean = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const istDay = ms => new Date(ms + IST).toISOString().slice(0, 10);
const nowIso = (t = Date.now()) => new Date(t).toISOString();

/* ---------- settings ---------- */
export async function magazineSettings(env) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key='magazine:settings'").first().catch(() => null);
  const s = { time: "07:00", on: true, ...J(r?.value, {}) };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)) s.time = "07:00";
  return s;
}
const saveSettings = (env, s) => env.DB.prepare("INSERT INTO settings (key,value) VALUES ('magazine:settings',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(s)).run();
// When a day's issue goes out (UTC ms).
export const publishAt = (day, time) => Date.parse(`${day}T${time}:00Z`) - IST;
// The issue being made: today's (India time).
const currentDay = (time, t = Date.now()) => istDay(t);

/* ---------- building an issue ---------- */
// Stories the desks sent to the magazine (the Newsprint desk's pool) in the 30 hours before.
async function sentIds(env, at) {
  const { results } = await env.DB.prepare("SELECT article_id FROM magazine_pool WHERE created_at>=?").bind(nowIso(at - WINDOW).replace("T", " ").slice(0, 19)).all().catch(() => ({ results: [] }));
  return new Set(results.map(r => r.article_id));
}
async function candidates(env, at) {
  const { results } = await env.DB.prepare(`SELECT id,slug,kind,title,dek,category,image_url,hero_url,published_at,origin,writer,length(body) AS len FROM articles
    WHERE status='published' AND published_at<=? AND published_at>=? ORDER BY published_at DESC LIMIT 200`).bind(nowIso(at), nowIso(at - WINDOW)).all();
  return results;
}
// The cover story: the desk's own work first (editions and analysis), then long reports with a
// photo, the newest breaking the ties.
const score = (a, at) => (a.sent ? 8 : 0) + (a.kind === "edition" ? 6 : 0) + (a.origin !== "wire" ? 3 : 0) + (a.image_url || a.hero_url ? 2 : 0) + Math.min(2, (a.len || 0) / 3000) - (at - Date.parse(a.published_at)) / (12 * 3600e3);
function layout(rows, at, lead = "", removed = []) {
  const pool = rows.filter(r => !removed.includes(r.id)).sort((a, b) => score(b, at) - score(a, at));
  const cover = pool.find(r => r.id === lead) || pool[0];
  if (!cover) return { lead: "", items: [] };
  const items = [], per = {};
  for (const r of pool) {
    if (r.id === cover.id) continue;
    const s = sectionOf(r.category);
    if ((per[s] = (per[s] || 0) + 1) > PER_SECTION) continue;
    items.push({ id: r.id, section: s });
  }
  return { lead: cover.id, items };
}
export async function buildIssue(env, day, { force = false, t = Date.now() } = {}) {
  const s = await magazineSettings(env), at = publishAt(day, s.time);
  const cur = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
  if (cur && (cur.status === "published" || (!force && cur.touched))) return cur;
  const end = Math.min(t, at), rows = await candidates(env, end), sent = await sentIds(env, end);
  for (const r of rows) if (sent.has(r.id)) r.sent = true;
  const keepLead = force && cur?.touched ? cur.lead : "", removed = cur ? J(cur.removed, []) : [];
  const { lead, items } = layout(rows, end, keepLead, removed);
  const n = cur?.number || (((await env.DB.prepare("SELECT MAX(number) AS n FROM magazine_issues").first())?.n || 0) + 1);
  await env.DB.prepare(`INSERT INTO magazine_issues (id,number,status,lead,items,built_at,updated_at) VALUES (?,?,'draft',?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET lead=excluded.lead, items=excluded.items, built_at=excluded.built_at, updated_at=excluded.updated_at`)
    .bind(day, n, lead, JSON.stringify(items), nowIso(t), nowIso(t)).run();
  return env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
}

/* ---------- stories, in each language ---------- */
async function stories(env, ids) {
  if (!ids.length) return new Map();
  const q = ids.map(() => "?").join(",");
  const [{ results: rows }, { results: tr }, { results: ph }] = await Promise.all([
    env.DB.prepare(`SELECT id,slug,kind,title,dek,category,image_url,hero_url,published_at,origin,writer,substr(body,1,2400) AS body FROM articles WHERE id IN (${q})`).bind(...ids).all(),
    env.DB.prepare(`SELECT ref,lang,title,dek,substr(body,1,2400) AS body FROM translations WHERE kind='article' AND ref IN (${q}) AND title<>'' AND status IN ('ready','manual')`).bind(...ids).all(),
    // The photo found for the story (src/storyphotos.js), when the desk gave it none of its own.
    env.DB.prepare(`SELECT article_id, credit FROM story_photos WHERE url<>'' AND article_id IN (${q})`).bind(...ids).all().catch(() => ({ results: [] }))
  ]);
  const photo = new Map(ph.map(p => [p.article_id, p.credit]));
  const mine = r => realPic(r.hero_url) || realPic(r.image_url);
  const pic = r => mine(r) || (photo.has(r.id) ? `/api/photo/${encodeURIComponent(r.id)}` : "");
  return new Map(rows.map(r => [r.id, { ...r, pic: pic(r), credit: mine(r) ? "" : photo.get(r.id) || "", lede: lede(r.body), tr: Object.fromEntries(tr.filter(x => x.ref === r.id).map(x => [x.lang, { title: x.title, dek: x.dek, lede: lede(x.body) }])) }]));
}
const inLang = (r, lang) => (lang !== "en" && r.tr?.[lang]) || { title: r.title, dek: r.dek, lede: r.lede };
// The opening of a story for its magazine page: its first paragraphs, as plain text, up to ~700 characters.
export function lede(body) {
  const paras = String(body || "").replace(/<\/(p|div|h\d|li)>/gi, "\n\n").replace(/<[^>]+>/g, " ")
    .split(/\n\s*\n/).map(p => p.trim()).filter(p => p && !/^(#|>|[-*] |\||!\[)/.test(p))
    .map(p => p.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]+/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim()).filter(p => p.length > 1);
  const out = [];
  let n = 0;
  for (const p of paras) { if (n && n + p.length > 700) break; out.push(n + p.length > 900 ? sentences(p, 700) : p); n += p.length; }
  return out;
}
// A paragraph cut at the end of a sentence, within n characters (at a word, with "…", if no sentence ends there).
export function sentences(p, n) {
  if (p.length <= n) return p;
  const head = p.slice(0, n), m = head.match(/^.*[.!?।](["'”’)]*)(?=\s)/s);
  return m && m[0].length > n * 0.4 ? m[0] : head.replace(/\s+\S*$/, "") + "…";
}

/* ---------- the cover lines ---------- */
const COVER_SCHEMA = { type: "OBJECT", properties: Object.fromEntries(LANGS.map(l => [l, { type: "OBJECT", properties: { kicker: { type: "STRING" }, line: { type: "STRING" }, sub: { type: "STRING" }, teasers: { type: "ARRAY", items: { type: "STRING" } } }, required: ["line", "teasers"] }])), required: LANGS };
const COVER_RULES = `You write the cover of Raisina Wire, a daily Indian news magazine on India, security, diplomacy, geopolitics, markets and energy, in the manner of a great weekly news magazine's cover.
- "line": the cover line for the cover story: at most 6 words, strong and plain, true to the story, no question marks unless the story itself asks one, no exclamation marks, no clickbait.
- "kicker": 1 to 3 words above it naming the subject (e.g. "THE BORDER", "MARKETS").
- "sub": one sentence (at most 18 words) under the cover line saying what the story finds.
- "teasers": one short line (at most 7 words) for each of the other stories given, in the order given.
Use only what the headlines and standfirsts say. Write the same cover in English ("en"), Hindi ("hi", Devanagari) and Bengali ("bn", Bengali script, standard colloquial Bengali).`;
export async function writeCover(env, issue) {
  const ids = [issue.lead, ...J(issue.items, []).map(i => i.id)].filter(Boolean);
  const m = await stories(env, ids), lead = m.get(issue.lead);
  if (!lead) return null;
  const teaserIds = J(issue.items, []).map(i => i.id).filter(id => m.has(id)).slice(0, 4);
  // Without Gemini (or if it fails): the stories' own headlines, in each language.
  const plain = Object.fromEntries(LANGS.map(l => [l, { kicker: "", line: inLang(lead, l).title, sub: inLang(lead, l).dek || "", teasers: teaserIds.map(id => inLang(m.get(id), l).title), ids: teaserIds, auto: true }]));
  if (!wireReady(env)) return plain;
  try {
    const text = `Cover story:\nHeadline: ${lead.title}\nStandfirst: ${lead.dek || ""}\n\nOther stories (teasers, in this order):\n${teaserIds.map((id, i) => `${i + 1}. ${m.get(id).title}`).join("\n")}`;
    const out = await geminiJSON(env, COVER_RULES, text, COVER_SCHEMA, 2048);
    const ok = LANGS.every(l => out?.[l]?.line);
    if (!ok) return plain;
    return Object.fromEntries(LANGS.map(l => [l, { kicker: clean(out[l].kicker, 40), line: clean(out[l].line, 90), sub: clean(out[l].sub, 200), teasers: (out[l].teasers || []).slice(0, teaserIds.length).map(x => clean(x, 80)), ids: teaserIds }]));
  } catch { return plain; }
}

/* ---------- the magazine's own headlines ---------- */
// The wire's headlines are long and written for a list; a magazine page wants a short headline and a
// standfirst that says what the story finds. Gemini writes them for every story in the issue, in each
// language, once the issue is out (and for the draft when the desk asks); the stories' own headlines
// stand in until then, and whenever Gemini is not there.
const HEADS_SCHEMA = { type: "ARRAY", items: { type: "OBJECT", properties: { id: { type: "STRING" }, head: { type: "STRING" }, stand: { type: "STRING" } }, required: ["id", "head", "stand"] } };
const HEADS_LANG = { en: "English", hi: "Hindi (Devanagari script, plain modern Hindi)", bn: "Bengali (Bengali script, standard colloquial Bengali, Bengali digits)" };
const headsRules = lang => `You are the chief sub-editor of Raisina Wire, a daily Indian news magazine on India, security, diplomacy, geopolitics, markets and energy. For each story given, write in ${HEADS_LANG[lang]}:
- "head": the magazine headline: at most 8 words, clear and concrete, saying what happened or what it means. Name the main actor. No colons, no question marks, no exclamation marks, no clickbait, no puns that hide the subject.${lang === "en" ? " Sentence case (capital only for the first word and proper names)." : ""}
- "stand": the standfirst under it: one or two plain sentences, at most 28 words together, saying what is new and why it matters. Do not repeat the headline's words.
Use only what the story says; add no facts, numbers or quotes of your own. Keep each story's "id" exactly as given. Answer for every story.`;
export async function writeHeads(env, issue) {
  const ids = [issue.lead, ...J(issue.items, []).map(i => i.id)].filter(Boolean);
  const m = await stories(env, ids), out = {};
  if (!wireReady(env) || !m.size) return out;
  for (const lang of LANGS) {
    const text = ids.filter(id => m.has(id)).map(id => { const r = m.get(id), t = inLang(r, lang); return `id: ${id}\nHeadline: ${t.title}\nStandfirst: ${t.dek || ""}\nOpening: ${sentences((t.lede || []).join(" "), 420)}`; }).join("\n\n");
    try {
      const got = await geminiJSON(env, headsRules(lang), text, HEADS_SCHEMA, 8192);
      const h = {};
      for (const x of Array.isArray(got) ? got : []) if (m.has(x?.id) && clean(x.head, 120)) h[x.id] = [clean(x.head, 110).replace(/[.।]$/, ""), clean(x.stand, 260)];
      if (Object.keys(h).length) out[lang] = h;
    } catch { /* the stories' own headlines stand */ }
  }
  return out;
}
// Cron: write the headlines of the newest published issue (and of the day before, if missing), one
// issue a run; a try that brought nothing is tried again after half an hour.
async function headsStep(env, t = Date.now()) {
  if (!wireReady(env)) return null;
  const { results } = await env.DB.prepare("SELECT id,lead,items,heads FROM magazine_issues WHERE status='published' ORDER BY id DESC LIMIT 2").all().catch(() => ({ results: [] }));
  const row = results.find(r => { const h = J(r.heads, null); return !h || (!LANGS.every(l => h[l]) && t - Date.parse(h._at || 0) > 30 * 60e3); });
  if (!row) return null;
  const was = J(row.heads, {});
  await env.DB.prepare("UPDATE magazine_issues SET heads=? WHERE id=?").bind(JSON.stringify({ ...was, _at: nowIso(t) }), row.id).run();
  const got = await writeHeads(env, row);
  await env.DB.prepare("UPDATE magazine_issues SET heads=? WHERE id=?").bind(JSON.stringify({ ...was, ...got, _at: nowIso(t) }), row.id).run();
  return row.id;
}

export async function publishIssue(env, day, by = "auto", t = Date.now()) {
  const row = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
  if (!row || row.status === "published") return row;
  if (!row.lead) return row;   // nothing to publish yet: tried again next minute
  let cover = J(row.cover, null);
  if (!cover || !LANGS.every(l => cover[l]?.line)) cover = { ...(await writeCover(env, row) || {}), ...(cover || {}) };
  await env.DB.prepare("UPDATE magazine_issues SET status='published', cover=?, published_at=?, approved_by=COALESCE(approved_by,?), updated_at=? WHERE id=? AND status<>'published'")
    .bind(JSON.stringify(cover), nowIso(t), by, nowIso(t), day).run();
  return env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
}

// Cron, every minute: draft today's issue four hours before its time (rebuilt every 20 minutes
// until an editor touches it), and publish it at its time, approved or not.
export async function magazineStep(env, t = Date.now()) {
  await headsStep(env, t).catch(e => console.error("magazine heads", e?.stack || e));
  const s = await magazineSettings(env);
  if (!s.on) return null;
  const day = currentDay(s.time, t), at = publishAt(day, s.time);
  if (t < at - DRAFT_BEFORE) return null;
  const row = await env.DB.prepare("SELECT status,touched,built_at FROM magazine_issues WHERE id=?").bind(day).first();
  if (row?.status === "published") return null;
  if (!row || (!row.touched && t - Date.parse(row.built_at || 0) > BUILD_EVERY)) await buildIssue(env, day, { t });
  if (t >= at) return publishIssue(env, day, "auto", t);
  return null;
}

/* ---------- for readers ---------- */
export async function readerIssue(env, { day = "", lang = "en" } = {}) {
  const row = day
    ? await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=? AND status='published'").bind(day).first()
    : await env.DB.prepare("SELECT * FROM magazine_issues WHERE status='published' ORDER BY id DESC LIMIT 1").first();
  if (!row) return null;
  return issueOut(env, row, lang);
}
async function issueOut(env, row, lang) {
  const items = J(row.items, []), m = await stories(env, [row.lead, ...items.map(i => i.id)].filter(Boolean));
  const H = J(row.heads, {}), hd = H[lang] || {};
  const card = id => { const r = m.get(id); if (!r) return null; const t = inLang(r, lang), h = hd[id] || []; return { id, slug: r.slug, href: storyPath(r), title: t.title, dek: t.dek || "", head: h[0] || "", stand: h[1] || "", lede: t.lede || [], category: r.category, image: r.pic, credit: r.credit, origin: r.origin, translated: lang === "en" || !!r.tr?.[lang] }; };
  const lead = card(row.lead);
  const cover = J(row.cover, {})[lang] || J(row.cover, {}).en || null;
  return {
    day: row.id, number: row.number, status: row.status, publishedAt: row.published_at, lang,
    cover: lead ? { kicker: cover?.kicker || lead.category, line: cover?.line || lead.title, sub: cover?.sub || lead.dek, teasers: cover?.teasers?.length ? cover.teasers : items.slice(0, 4).map(i => card(i.id)?.title).filter(Boolean), teaserIds: cover?.teasers?.length ? cover.ids || [] : items.slice(0, 4).filter(i => m.has(i.id)).map(i => i.id), image: lead.image, story: lead } : null,
    sections: SECTIONS.map(s => ({ key: s.key, title: s.title[lang] || s.title.en, items: items.filter(i => i.section === s.key).map(i => card(i.id)).filter(Boolean) })).filter(s => s.items.length)
  };
}
export async function issueList(env, limit = 30) {
  const { results } = await env.DB.prepare("SELECT id,number,lead,cover,published_at FROM magazine_issues WHERE status='published' ORDER BY id DESC LIMIT ?").bind(limit).all();
  const m = await stories(env, results.map(r => r.lead).filter(Boolean));
  return results.map(r => { const a = m.get(r.lead); return { day: r.id, number: r.number, line: J(r.cover, {}).en?.line || a?.title || "", image: a?.pic || "" }; });
}

/* ---------- the control room's Magazine desk: /api/admin/magazine ---------- */
export async function handleMagazine(request, env, url, user, { json, err, audit }) {
  const s = await magazineSettings(env), parts = url.pathname.split("/").slice(4);
  // "Send to newsprint" from the Stories, Wire, AVO and Breaking desks: a published story to the pool.
  if (parts[0] === "send" && request.method === "POST") {
    const b = await request.json().catch(() => ({})), id = String(b.id || "");
    const a = id && await env.DB.prepare("SELECT id,title FROM articles WHERE id=? AND status='published'").bind(id).first();
    if (!a) return err(b.kind === "breaking" ? "Only published stories go in the magazine. Publish this breaking as a story first, then send the story." : "Only published stories go in the magazine.");
    await env.DB.prepare("DELETE FROM magazine_pool WHERE article_id=?").bind(id).run();
    await env.DB.prepare("INSERT INTO magazine_pool (id,article_id,sent_by,sent_from) VALUES (?,?,?,?)").bind(crypto.randomUUID(), id, String(user.display_name || user.email || ""), clean(b.from || b.kind || "", 30)).run();
    await audit("magazine.send", "article", id, { from: b.from || "" });
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (parts[0] === "pool" && parts[1] && request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM magazine_pool WHERE id=?").bind(parts[1]).run();
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  const day = /^\d{4}-\d{2}-\d{2}$/.test(parts[0] || "") ? parts[0] : currentDay(s.time);
  const b = request.method === "GET" ? {} : await request.json().catch(() => ({}));
  if (url.pathname === "/api/admin/magazine/settings" && request.method === "PUT") {
    const next = { time: /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time || "") ? b.time : s.time, on: b.on === undefined ? s.on : !!b.on };
    await saveSettings(env, next); await audit("magazine.settings", "settings", "magazine", next);
    return json({ ok: true, settings: next }, 200, { "cache-control": "no-store" });
  }
  if (request.method === "GET") {
    let row = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
    if (!row && url.searchParams.get("build")) row = await buildIssue(env, day);
    const at = publishAt(day, s.time), rows = await candidates(env, Math.min(Date.now(), at));
    const out = row ? await issueOut(env, row, "en") : null;
    return json({ settings: s, day, publishAt: nowIso(at), issue: row ? { ...out, touched: !!row.touched, approvedBy: row.approved_by, approvedAt: row.approved_at, builtAt: row.built_at, lead: row.lead, removed: J(row.removed, []), coverEdit: J(row.cover, null) } : null,
      pool: rows.map(r => ({ id: r.id, title: r.title, dek: r.dek || "", category: r.category, section: sectionOf(r.category), image: r.image_url || r.hero_url || "", publishedAt: r.published_at, origin: r.origin, kind: r.kind })), past: await issueList(env, 14),
      items: row ? J(row.items, []) : [], sections: SECTIONS.map(x => ({ key: x.key, title: x.title.en })),
      sent: (await env.DB.prepare("SELECT p.id, p.article_id AS article, p.sent_by AS sentBy, p.sent_from AS sentFrom, p.created_at AS at, a.title FROM magazine_pool p JOIN articles a ON a.id=p.article_id ORDER BY p.created_at DESC LIMIT 60").all().catch(() => ({ results: [] }))).results,
      issues: (await env.DB.prepare("SELECT id, number, status FROM magazine_issues ORDER BY id DESC LIMIT 12").all()).results, today: currentDay(s.time) }, 200, { "cache-control": "no-store" });
  }
  let row = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
  const action = parts[1] || "";
  if (action === "build") { row = await buildIssue(env, day, { force: true }); await audit("magazine.build", "magazine", day, {}); return json({ ok: true }, 200, { "cache-control": "no-store" }); }
  if (!row) return err("Draft the issue first (Rebuild).");
  if (action === "write-heads") {
    // The magazine's own headlines, written again (also for an issue that is out).
    const got = await writeHeads(env, row);
    if (!Object.keys(got).length) return err("The headlines could not be written now. Try again later.");
    await env.DB.prepare("UPDATE magazine_issues SET heads=? WHERE id=?").bind(JSON.stringify({ ...J(row.heads, {}), ...got, _at: nowIso() }), day).run();
    await audit("magazine.write-heads", "magazine", day, {});
    return json({ ok: true, langs: Object.keys(got) }, 200, { "cache-control": "no-store" });
  }
  if (row.status === "published") return err("This issue is already out.");
  const touch = (sql, ...v) => env.DB.prepare(`UPDATE magazine_issues SET ${sql}, touched=1, updated_at=? WHERE id=?`).bind(...v, nowIso(), day).run();
  if (action === "lead") {
    const id = String(b.id || "");
    if (!(await env.DB.prepare("SELECT 1 FROM articles WHERE id=? AND status='published'").bind(id).first())) return err("Choose a published story.");
    const items = J(row.items, []).filter(i => i.id !== id);
    if (row.lead && row.lead !== id) { const a = await env.DB.prepare("SELECT category FROM articles WHERE id=?").bind(row.lead).first(); items.unshift({ id: row.lead, section: sectionOf(a?.category) }); }
    await touch("lead=?, items=?, cover=NULL", id, JSON.stringify(items));
  } else if (action === "remove") {
    const id = String(b.id || ""), removed = [...new Set([...J(row.removed, []), id])];
    await touch("items=?, removed=?", JSON.stringify(J(row.items, []).filter(i => i.id !== id)), JSON.stringify(removed));
  } else if (action === "add") {
    const id = String(b.id || ""), a = await env.DB.prepare("SELECT category FROM articles WHERE id=? AND status='published'").bind(id).first();
    if (!a) return err("Choose a published story.");
    const items = J(row.items, []).filter(i => i.id !== id); items.push({ id, section: sectionOf(a.category) });
    await touch("items=?, removed=?", JSON.stringify(items), JSON.stringify(J(row.removed, []).filter(x => x !== id)));
  } else if (action === "cover") {
    // The cover lines, per language, as the editor wrote them (an empty language is written at publishing).
    const c = Object.fromEntries(LANGS.map(l => { const x = b[l] || {}; return [l, { kicker: clean(x.kicker, 40), line: clean(x.line, 90), sub: clean(x.sub, 200), teasers: (Array.isArray(x.teasers) ? x.teasers : String(x.teasers || "").split("\n")).map(v => clean(v, 80)).filter(Boolean).slice(0, 5) }]; }).filter(([, x]) => x.line));
    await touch("cover=?", JSON.stringify(c));
  } else if (action === "write-cover") {
    const c = await writeCover(env, row);
    if (!c) return err("Choose the cover story first.");
    await touch("cover=?", JSON.stringify(c));
  } else if (action === "items") {
    // The Newsprint desk: the stories in each section, in order (moved, reordered or removed).
    const keys = SECTIONS.map(x => x.key), want = (Array.isArray(b.items) ? b.items : []).map(i => ({ id: String(i?.id || ""), section: keys.includes(i?.section) ? i.section : "" })).filter(i => i.id && i.section && i.id !== row.lead).slice(0, 60);
    const ids = [...new Set(want.map(i => i.id))];
    const ok = ids.length ? new Set((await env.DB.prepare(`SELECT id FROM articles WHERE status='published' AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results.map(r => r.id)) : new Set();
    const seen = new Set(), items = want.filter(i => ok.has(i.id) && !seen.has(i.id) && seen.add(i.id));
    const gone = J(row.items, []).map(i => i.id).filter(id => !seen.has(id));
    await touch("items=?, removed=?", JSON.stringify(items), JSON.stringify([...new Set([...J(row.removed, []).filter(x => !seen.has(x)), ...gone])]));
  } else if (action === "approve" && b.undo) {
    await touch("status='draft', approved_by=NULL, approved_at=NULL");
  } else if (action === "approve") {
    await touch("status='approved', approved_by=?, approved_at=?", user.display_name || user.displayName || user.email || "editor", nowIso());
  } else if (action === "publish") {
    await touch("approved_by=COALESCE(approved_by,?)", user.display_name || user.displayName || "editor");
    await publishIssue(env, day, user.display_name || "editor");
  } else return err("Not found.", 404);
  await audit(`magazine.${action}`, "magazine", day, { id: b.id });
  return json({ ok: true }, 200, { "cache-control": "no-store" });
}
