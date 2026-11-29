// The Raisina Wire desk. It reads the outlets the editor has approved (control room → Wire desk),
// groups items about the same story, and writes a new report in Raisina Wire's own words with
// Gemini (Google AI Studio, free tier): an English report when the sources are in English, a
// 100-word English brief when they are in Hindi or Bengali. Each report also gets Hindi and Bengali
// versions in the same call. Rules:
//   - facts only from the sources, from two or more outlets where possible (a story waits up to
//     the desk's wait, default 30 minutes, for a second outlet before it is written from one);
//   - never the sources' phrasing: the result is checked for runs of eight words copied from them
//     and rejected if any are found;
//   - the sources are read as publishers allow (their RSS summary and, where robots rules permit,
//     a short excerpt: src/feeds.js readArticle), never in full;
//   - no photos: reports and briefs show a branded text card;
//   - sources are never shown to readers, but every item a report was written from is kept
//     (wire_items, linked by job) for the control room;
//   - the Editorial Charter (src/charter.js) is binding on every call;
//   - each item is written once; when the day's free quota is spent the queue simply waits (the
//     free tier resets at midnight Pacific time, 13:30 India time) and carries on.
import { getCharter, charterPrompt, fixFacts } from "./charter.js";
import { parseFeed, readArticle, categorize, scriptLang } from "./feeds.js";
export { scriptLang };
import { textHash, splitTags } from "./store.js";

const UA = "Mozilla/5.0 (compatible; RaisinaWire/1.0; +https://raisinawire.calibrex.org)";
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const setting = async (env, key, fallback) => (await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first())?.value ?? fallback;
const putSetting = (env, k, v) => env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k, String(v)).run();

// Raisina Wire's desks (the story's category).
export const DESKS = ["Geopolitics", "India", "World", "Markets", "Security"];

export const wireReady = env => Boolean(env.GEMINI_API_KEY);
// The free tier counts each model's requests separately (Flash-Lite models about 500 a day, Flash
// far fewer), so the desk works through a chain of models (GEMINI_MODELS, comma-separated, first
// choice first): when one model's daily allowance is used up it moves to the next until midnight
// Pacific time. A model Google retires (404) is skipped for a month, and the one Google names in its
// answer is tried next.
const DEFAULT_MODELS = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash";
export const geminiModels = env => String(env.GEMINI_MODELS || DEFAULT_MODELS).split(",").map(m => m.trim()).filter(Boolean);
async function modelChain(env) {
  const named = String(await setting(env, "gemini_model", "")).trim();
  const chain = [...new Set([...geminiModels(env), ...(named ? [named] : [])])];
  const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'gemini_off:%'").all().catch(() => ({ results: [] }));
  const off = new Map(results.filter(r => Date.parse(r.value) > Date.now()).map(r => [r.key.slice(11), r.value]));
  return { chain, available: chain.filter(m => !off.has(m)), off };
}
async function activeModel(env) { const { available, chain } = await modelChain(env); return available[0] || chain[0]; }
const modelOff = (env, model, until) => putSetting(env, `gemini_off:${model}`, until);
const DAILY_LIMIT = env => Number(env.GEMINI_DAILY_LIMIT || 1000);
const WAIT = async env => Number(await setting(env, "wire_wait_minutes", env.WIRE_WAIT_MINUTES || 30));
const MAX_AGE_H = 24;   // items and queued jobs older than this are not written up

/* ---------- Settings the control room changes ---------- */
export async function wireSettings(env) {
  return {
    autopublish: (await setting(env, "wire_autopublish", "on")) !== "off",
    paused: (await setting(env, "wire_paused", "off")) === "on",
    waitMinutes: await WAIT(env),
    model: await activeModel(env), models: (await modelChain(env)).chain, dailyLimit: DAILY_LIMIT(env), ready: wireReady(env)
  };
}
export async function saveWireSettings(env, b) {
  if (b.autopublish !== undefined) await putSetting(env, "wire_autopublish", b.autopublish ? "on" : "off");
  if (b.paused !== undefined) await putSetting(env, "wire_paused", b.paused ? "on" : "off");
  if (b.waitMinutes !== undefined) await putSetting(env, "wire_wait_minutes", Math.max(0, Math.min(240, parseInt(b.waitMinutes, 10) || 0)));
}

/* ---------- Blocklist ---------- */
const blocklist = async env => (await env.DB.prepare("SELECT pattern,kind FROM wire_blocklist").all()).results;
export function blocked(item, rules) {
  let host = ""; try { host = new URL(item.url).hostname.replace(/^www\./, "").toLowerCase(); } catch { /* bad url */ }
  const text = `${item.title} ${item.summary || ""}`.toLowerCase();
  return rules.some(r => r.kind === "domain" ? host === r.pattern || host.endsWith(`.${r.pattern}`) : text.includes(r.pattern.toLowerCase()));
}

/* ---------- Grouping items about the same story ---------- */
const STOP = new Set(("a an the of in on at to for from by with and or but is are was were be been has have had will would as it its this that these those after over into about amid " +
  "says said say new news live update updates latest today report reports video watch photos " +
  "ও এবং এ এই সেই যে না হয় হল হলো হবে করে করা করল করলেন থেকে জন্য নিয়ে দিয়ে পর আগে মধ্যে একটি এক কি কী কেন বলে বললেন জানালেন খবর আজ " +
  "का की के है हैं में से को पर और ने भी था थी थे कि यह वह एक लिए बाद तक साथ खबर आज").split(/\s+/));
export function keyWords(title) {
  return [...new Set(String(title).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").split(/\s+/)
    .map(w => w.length > 4 ? w.replace(/(ing|ed|es|s)$/u, "") : w)
    .filter(w => w.length > 1 && !STOP.has(w)))];
}
export function similarity(a, b) {
  if (!a.length || !b.length) return 0;
  const B = new Set(b); let n = 0;
  for (const w of a) if (B.has(w)) n++;
  return n / Math.min(a.length, b.length);
}
// English sources → a full report; Hindi or Bengali sources → an English brief.
const kindFor = lang => lang === "en" ? "rewrite" : "brief";

/* ---------- Reading the sources ---------- */
export async function fetchSources(env, { force = false } = {}) {
  const { results: sources } = await env.DB.prepare("SELECT * FROM wire_sources WHERE active=1").all();
  if (!sources.length) return { sources: 0, added: 0 };
  const rules = await blocklist(env);
  let added = 0;
  for (const s of sources) {
    // Each outlet at most every 10 minutes.
    if (!force && s.last_fetch_at && Date.now() - Date.parse(s.last_fetch_at) < 9.5 * 60e3) continue;
    try {
      const r = await fetch(s.feed_url, { headers: { "user-agent": UA, accept: "application/rss+xml, application/xml, text/xml, */*" }, signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const items = parseFeed(await r.text(), s.name).filter(i => i.url && i.title && (!i.publishedAt || Date.now() - Date.parse(i.publishedAt) < MAX_AGE_H * 3600e3));
      const stmts = items.slice(0, 60).map(i => env.DB.prepare("INSERT OR IGNORE INTO wire_items (id,source_id,source_name,lang,url,title,summary,published_at,status) VALUES (?,?,?,?,?,?,?,?,?)")
        .bind(id(), s.id, s.name, s.lang || scriptLang(i.title), i.url, String(i.title).slice(0, 400), String(i.summary || "").slice(0, 1200), i.publishedAt || null, blocked(i, rules) ? "blocked" : "new"));
      const res = stmts.length ? await env.DB.batch(stmts) : [];
      added += res.reduce((k, x) => k + (x.meta?.changes || 0), 0);
      await env.DB.prepare("UPDATE wire_sources SET last_fetch_at=?, last_ok=1, last_error='', last_count=? WHERE id=?").bind(now(), items.length, s.id).run();
    } catch (e) {
      await env.DB.prepare("UPDATE wire_sources SET last_fetch_at=?, last_ok=0, last_error=? WHERE id=?").bind(now(), String(e.message || e).slice(0, 200), s.id).run();
    }
  }
  return { sources: sources.length, added };
}

const sqlTime = t => new Date(t).toISOString().replace("T", " ").slice(0, 19);
// New items join the story they match (same kind of sources, last 36 hours), or start one.
export async function groupItems(env) {
  const { results: fresh } = await env.DB.prepare("SELECT * FROM wire_items WHERE status='new' ORDER BY fetched_at LIMIT 80").all();
  const wait = await WAIT(env);
  if (fresh.length) {
    const { results: jobs } = await env.DB.prepare("SELECT id,kind,status,keys,sources FROM wire_jobs WHERE created_at>=? ORDER BY created_at DESC LIMIT 600").bind(sqlTime(Date.now() - 36 * 3600e3)).all();
    const pool = jobs.map(j => ({ ...j, words: j.keys.split(" ").filter(Boolean) }));
    for (const it of fresh) {
      const words = keyWords(it.title), kind = kindFor(it.lang);
      let best = null, score = 0;
      for (const j of pool) { if (j.kind !== kind) continue; const s = similarity(words, j.words); if (s > score) { score = s; best = j; } }
      if (best && score >= 0.5 && words.length >= 3) {
        await env.DB.prepare("UPDATE wire_items SET job_id=?, status='grouped' WHERE id=?").bind(best.id, it.id).run();
        const { n } = await env.DB.prepare("SELECT COUNT(DISTINCT source_id) AS n FROM wire_items WHERE job_id=?").bind(best.id).first();
        // A second outlet: the story can be written now (unless it was already written).
        await env.DB.prepare("UPDATE wire_jobs SET sources=?, status=CASE WHEN status='waiting' AND ?>=2 THEN 'queued' ELSE status END, updated_at=? WHERE id=?").bind(n, n, now(), best.id).run();
        best.sources = n;
        continue;
      }
      const jid = id();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO wire_jobs (id,kind,status,title,keys,sources,not_before) VALUES (?,?,?,?,?,1,?)").bind(jid, kind, wait ? "waiting" : "queued", String(it.title).slice(0, 300), words.join(" "), new Date(Date.now() + wait * 60e3).toISOString()),
        env.DB.prepare("UPDATE wire_items SET job_id=?, status='grouped' WHERE id=?").bind(jid, it.id)
      ]);
      pool.unshift({ id: jid, kind, status: "waiting", keys: words.join(" "), words, sources: 1 });
    }
  }
  // Single-source stories whose wait is over join the queue; stale ones are dropped.
  await env.DB.prepare("UPDATE wire_jobs SET status='queued', updated_at=? WHERE status='waiting' AND not_before<=?").bind(now(), now()).run();
  await env.DB.prepare("UPDATE wire_jobs SET status='skipped', error='too old', updated_at=? WHERE status IN ('waiting','queued') AND created_at<?").bind(now(), sqlTime(Date.now() - MAX_AGE_H * 3600e3)).run();
  return fresh.length;
}

/* ---------- Gemini, inside the free quota ---------- */
const pacificDay = (t = Date.now()) => new Date(t - 8 * 3600e3).toISOString().slice(0, 10);
const nextPacificMidnight = () => { const d = new Date(Date.now() - 8 * 3600e3); d.setUTCHours(24, 5, 0, 0); return new Date(d.getTime() + 8 * 3600e3).toISOString(); };
export async function quota(env) {
  const row = await env.DB.prepare("SELECT calls,blocked_until FROM ai_usage WHERE day=?").bind(pacificDay()).first();
  const calls = row?.calls || 0, blockedUntil = row?.blocked_until && Date.parse(row.blocked_until) > Date.now() ? row.blocked_until : null;
  return { day: pacificDay(), calls, limit: DAILY_LIMIT(env), blockedUntil, left: blockedUntil ? 0 : Math.max(0, DAILY_LIMIT(env) - calls), resetsAt: nextPacificMidnight() };
}
const countCall = env => env.DB.prepare("INSERT INTO ai_usage (day,calls) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET calls=calls+1").bind(pacificDay()).run();
const blockUntil = (env, until) => env.DB.prepare("INSERT INTO ai_usage (day,calls,blocked_until) VALUES (?,0,?) ON CONFLICT(day) DO UPDATE SET blocked_until=excluded.blocked_until").bind(pacificDay(), until).run();

const LANG_SCHEMA = { type: "OBJECT", properties: { title: { type: "STRING" }, dek: { type: "STRING" }, body: { type: "STRING" } }, required: ["title", "body"] };
const SCHEMA = { type: "OBJECT", properties: { desk: { type: "STRING", enum: DESKS }, tags: { type: "ARRAY", items: { type: "STRING" } }, en: LANG_SCHEMA, hi: LANG_SCHEMA, bn: LANG_SCHEMA, unusable: { type: "BOOLEAN" }, reason: { type: "STRING" } },
  required: ["desk", "en", "hi", "bn"], propertyOrdering: ["desk", "tags", "en", "hi", "bn", "unusable", "reason"] };

const RULES = `You are a senior sub-editor at Raisina Wire, an English-language Indian news organisation: geopolitics, India's national news, world news, markets, and crisis and security news, always from an Indian perspective. You write original news reports from the source reports you are given. Where the sources say how a development affects India or Indians, lead with that; never invent an India angle the sources do not give.
Rules, in order of importance:
1. Use only facts that appear in the sources. Never add facts, numbers, names, places, quotes or background that the sources do not contain. Do not guess or speculate.
2. Where there are several sources, combine them, and prefer facts that more than one source reports. If the sources disagree on a fact, either leave it out or say plainly that the accounts differ.
3. Write entirely in your own words. Never copy a phrase of more than four words from any source, except names, official titles and short quotations of what a named person said (which must be in quotation marks and attributed to that person).
4. Never name the outlets, newspapers, agencies or channels the sources come from, and never write "according to reports", "according to media reports", "reports said" or anything like it. Attribute claims to the people or bodies who made them (the ministry, police, a spokesperson, officials).
5. Neutral, factual tone. No opinion, no adjectives of judgement, no clickbait, no exclamation marks. Respect the presumption of innocence: say "accused" or "arrested", never call anyone guilty unless convicted. Do not name victims of sexual offences or minors.
6. English: plain, precise Indian English (Indian spellings and units: lakh, crore, ₹). Hindi: plain standard Hindi in Devanagari, with Devanagari or international numerals as Hindi newspapers use them. Bengali: standard colloquial Bengali (চলিত ভাষা) as Anandabazar Patrika writes it, with Bengali digits.
7. If the sources are not news (an advertisement, an opinion column, a horoscope, a quiz, a list of offers, celebrity gossip, a sports score with no wider significance), are a purely local civic or crime item with no national or international significance (a town's water connections, a local festival, a single local arrest), or are too thin to report safely, set "unusable": true and explain in "reason".
File the story on one desk: "Geopolitics" (India's foreign relations, diplomacy, summits, treaties, great-power rivalry, regions and alliances), "India" (India's national politics, government, Parliament, courts, policy and states, when of national significance), "World" (other international news), "Markets" (markets, the economy, business, trade, the rupee, energy, oil and commodities), "Security" (defence, the armed forces, terrorism, insurgency, borders, internal security, wars, and crises: disasters, emergencies, evacuations).
Give up to five short topic tags in English.`;

function prompt(kind, items) {
  const shape = kind === "brief"
    ? `Write a brief: a headline (at most 12 words, in sentence case: only the first word and proper names capitalised) and a body of 90 to 110 words in one or two short paragraphs. "dek" may be empty.`
    : `Write a report: a headline (at most 14 words, in sentence case: only the first word and proper names capitalised), a one-sentence standfirst ("dek", at most 30 words) and a body of 180 to 350 words in short paragraphs separated by a blank line, most important facts first.`;
  return `${shape}
Produce the same report in English ("en"), Hindi ("hi") and Bengali ("bn"); the three must say the same thing.

Sources (${items.length}):
${items.map((it, i) => `--- Source ${i + 1} (${it.lang}) ---\nHeadline: ${it.title}\nPublished: ${it.published_at || "unknown"}\n${[it.summary, it.text].filter(Boolean).join("\n")}`).join("\n\n")}`;
}

async function callGemini(env, text, think = true, tries = 0, opt = {}) {
  const charter = await getCharter(env);
  const { available } = await modelChain(env);
  if (!available.length) { await blockUntil(env, nextPacificMidnight()); const e = new Error("daily free quota used up on every model; waiting for the reset"); e.retry = true; throw e; }
  const model = available[0];
  const endpoint = env.GEMINI_ENDPOINT || `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  // Newer models think before writing; light thinking keeps a three-language report quick.
  const thinking = think && /^gemini-3/.test(model) ? { thinkingConfig: { thinkingLevel: "low" } } : {};
  let r;
  try {
    r = await fetch(endpoint, {
      method: "POST", signal: AbortSignal.timeout(180000),
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${opt.system || RULES}\n\n${charterPrompt(charter)}` }] },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: { temperature: 0.4, responseMimeType: "application/json", responseSchema: opt.schema || SCHEMA, maxOutputTokens: opt.max || (opt.schema ? 4096 : 16384), ...thinking }
      })
    });
  } catch (e) {
    const err = new Error(e?.name === "TimeoutError" ? "Gemini took too long; trying again shortly" : `Gemini: ${e?.message || e}`); err.retry = true; throw err;
  }
  if (r.status === 400 && thinking.thinkingConfig && /thinking/i.test(await r.clone().text())) return callGemini(env, text, false, tries, opt);
  await countCall(env);
  if (r.status === 429) {
    const body = await r.text();
    // Per-day quota: this model rests until the reset and the next in the chain takes over.
    const daily = /per.?day|PerDay|daily/i.test(body);
    if (daily) { await modelOff(env, model, nextPacificMidnight()); if (tries < 4) return callGemini(env, text, think, tries + 1, opt); }
    await blockUntil(env, daily ? nextPacificMidnight() : new Date(Date.now() + 2 * 60e3).toISOString());
    const e = new Error(daily ? "daily free quota used up; waiting for the reset" : "rate limited; retrying shortly"); e.retry = true; throw e;
  }
  // 402: the key's Google project has billing on and its prepaid credit is used up (the free tier
  // never answers this). The desk rests for an hour and the stories stay in the queue.
  if (r.status === 402) {
    await blockUntil(env, new Date(Date.now() + 3600e3).toISOString());
    const e = new Error("Gemini 402: the key's Google project has run out of prepaid credit. Use a key from a project without billing (the free tier), or add credit in AI Studio"); e.retry = true; throw e;
  }
  if (!r.ok) {
    const body = await r.text();
    if (r.status === 404 && tries < 4) {
      const next = body.match(/use (?:models\/)?(gemini-[\w.-]+)/i)?.[1];
      await modelOff(env, model, new Date(Date.now() + 30 * 86400e3).toISOString());
      if (next && next !== model) await putSetting(env, "gemini_model", next);
      return callGemini(env, text, think, tries + 1, opt);
    }
    if (r.status === 400 && /API key/i.test(body)) { const e = new Error("the Gemini key was refused: check GEMINI_API_KEY"); throw e; }
    const e = new Error(`Gemini ${r.status}: ${body.slice(0, 200)}`); e.retry = r.status >= 500; throw e;
  }
  const d = await r.json();
  const out = d.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
  if (!out) throw new Error(`Gemini returned nothing (${d.candidates?.[0]?.finishReason || d.promptFeedback?.blockReason || "no reason"})`);
  return fixFacts(charter, JSON.parse(out));
}
// A JSON task for other desks (magazine, AVO, explainers, headlines): the same free model chain,
// the charter, their own instructions and answer schema.
export const geminiJSON = (env, system, text, schema, max) => callGemini(env, text, false, 0, { system, schema, max });

// Copying check: no run of eight words in a row may come from a source.
const words = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").split(/\s+/).filter(Boolean);
export function copiedRun(text, sources, n = 8) {
  const grams = new Set();
  for (const s of sources) { const w = words(s); for (let i = 0; i + n <= w.length; i++) grams.add(w.slice(i, i + n).join(" ")); }
  const w = words(text);
  for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n).join(" "); if (grams.has(g)) return g; }
  return "";
}
const clean = s => String(s || "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const wordCount = s => String(s || "").split(/\s+/).filter(Boolean).length;
const noDot = s => String(s || "").replace(/[.।]+$/u, "").trim();
async function uniqueSlug(env, base) {
  const b = base || id().slice(0, 8);
  for (let i = 1; i < 30; i++) { const s = i === 1 ? b : `${b}-${i}`; if (!(await env.DB.prepare("SELECT 1 FROM articles WHERE slug=?").bind(s).first())) return s; }
  return `${b}-${id().slice(0, 6)}`;
}
const latinSlug = t => String(t).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

// What the publishers allow of each source: the RSS summary, and the short excerpt their robots
// rules permit (src/feeds.js), never the full article.
async function sourceText(url) {
  try { const r = await readArticle(url); return r.ok ? r.blocks.map(b => b.x).join("\n").slice(0, 2500) : ""; } catch { return ""; }
}

// Write one story. Returns the new article's id, or throws.
export async function writeJob(env, job, { onAlert } = {}) {
  const { results: all } = await env.DB.prepare("SELECT * FROM wire_items WHERE job_id=? AND status<>'blocked' ORDER BY published_at").bind(job.id).all();
  if (!all.length) throw new Error("no usable source items");
  // At most one item per outlet, up to four outlets.
  const seen = new Set(), items = [];
  for (const it of all) { if (seen.has(it.source_id)) continue; seen.add(it.source_id); items.push(it); if (items.length === 4) break; }
  for (const it of items) it.text = await sourceText(it.url);
  const usable = items.filter(it => (it.text || it.summary || "").length >= 120 || it.title.length > 20);
  if (!usable.length) throw new Error("the sources had no readable text");
  let out = await callGemini(env, prompt(job.kind, usable));
  if (out.unusable) { const e = new Error(`not usable: ${out.reason || "no reason given"}`); e.skip = true; throw e; }
  const srcTexts = usable.flatMap(it => [it.title, it.summary, it.text]);
  let copied = ["en", "hi", "bn"].map(l => copiedRun(`${out[l]?.title}\n${out[l]?.body}`, srcTexts)).find(Boolean);
  if (copied) {
    out = await callGemini(env, `${prompt(job.kind, usable)}\n\nYour previous attempt copied this phrase from a source: "${copied}". Rewrite every sentence in your own words.`);
    copied = ["en", "hi", "bn"].map(l => copiedRun(`${out[l]?.title}\n${out[l]?.body}`, srcTexts)).find(Boolean);
    if (copied) throw new Error(`copied phrasing from a source ("${copied}")`);
  }
  const en = out.en || {}, hi = out.hi || {}, bn = out.bn || {};
  if (!en.title || wordCount(en.body) < (job.kind === "brief" ? 50 : 80)) throw new Error("the English text came back too short");
  const desk = DESKS.includes(out.desk) ? out.desk : categorize(`${en.title} ${en.dek || ""}`);
  const tags = splitTags((out.tags || []).join(",")).join(",");
  const auto = (await setting(env, "wire_autopublish", "on")) !== "off";
  const aid = id(), slug = await uniqueSlug(env, latinSlug(en.title) || `news-${aid.slice(0, 8)}`), at = now();
  const row = { title: noDot(clean(en.title)).slice(0, 180), dek: clean(en.dek).slice(0, 400), topic: desk, tags, body: clean(en.body), hero_caption: "" };
  const ver = await textHash(row);
  const tr = (lang, t) => env.DB.prepare("INSERT OR REPLACE INTO translations (kind,ref,lang,src_ver,title,dek,topic,hero_caption,tags,body,status,model,updated_at) VALUES ('article',?,?,?,?,?,?,'',?,?,'ready','gemini',?)")
    .bind(aid, lang, ver, noDot(clean(t.title)).slice(0, 180), clean(t.dek).slice(0, 400), "", "", clean(t.body), at);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO articles (id,slug,kind,title,dek,topic,tags,body,category,status,writer,published_at,origin,origin_ref,text_hash,created_at,updated_at,alert_state)
      VALUES (?,?,'article',?,?,?,?,?,?,?,'raisina-wire',?,'wire',?,?,?,?,'')`).bind(aid, slug, row.title, row.dek, desk, tags, row.body, desk, auto ? "published" : "draft", auto ? at : null, job.id, ver, at, at),
    ...(hi.title && hi.body ? [tr("hi", hi)] : []), ...(bn.title && bn.body ? [tr("bn", bn)] : []),
    env.DB.prepare("UPDATE wire_jobs SET status='done', article_id=?, error='', updated_at=? WHERE id=?").bind(aid, at, job.id)
  ]);
  if (auto && onAlert && job.kind === "rewrite" && job.sources >= 2) await onAlert({ id: aid, slug, title: row.title }).catch(() => {});
  return aid;
}

// Cron: read sources, group, then write what the quota allows (two stories a minute at most).
export async function runWireDesk(env, { onAlert, budget = 2 } = {}) {
  if (!env.DB) return { skipped: "no database" };
  const s = await wireSettings(env);
  const fetched = await fetchSources(env);
  const grouped = await groupItems(env);
  if (!wireReady(env) || s.paused) return { fetched, grouped, written: 0, note: !wireReady(env) ? "GEMINI_API_KEY not set" : "paused" };
  let q = await quota(env);
  if (q.blockedUntil && (await modelChain(env)).available.length) { await env.DB.prepare("UPDATE ai_usage SET blocked_until=NULL WHERE day=?").bind(pacificDay()).run(); q = await quota(env); }
  if (!q.left) return { fetched, grouped, written: 0, note: q.blockedUntil ? `waiting until ${q.blockedUntil}` : "daily limit reached" };
  // Round the clock: by any minute of the (Pacific) day the desk may have used its share of the day
  // so far plus one hour's share, so the allowance is never spent by the afternoon.
  const minutes = (Date.now() - Date.parse(`${pacificDay()}T08:00:00Z`)) / 60e3;
  const paced = Math.floor(q.limit * Math.min(1, (Math.max(0, minutes) + 60) / 1440)) - q.calls;
  if (paced <= 0) return { fetched, grouped, written: 0, note: "pacing: the day's allowance is spread round the clock" };
  budget = Math.min(budget, paced);
  await env.DB.prepare("UPDATE wire_jobs SET status='queued', attempts=0, error='' WHERE status='failed' AND (error LIKE 'Gemini 404:%' OR error LIKE 'Gemini 402%' OR error LIKE '%timeout%' OR error LIKE 'Gemini took too long%')").run();
  await env.DB.prepare("UPDATE wire_jobs SET status='queued' WHERE status='working' AND updated_at<?").bind(new Date(Date.now() - 10 * 60e3).toISOString()).run();
  // Two-source stories first, then the oldest.
  const { results: jobs } = await env.DB.prepare("SELECT * FROM wire_jobs WHERE status='queued' ORDER BY (sources>=2) DESC, created_at LIMIT ?").bind(Math.min(budget, q.left)).all();
  let written = 0;
  for (const job of jobs) {
    const claim = await env.DB.prepare("UPDATE wire_jobs SET status='working', attempts=attempts+1, updated_at=? WHERE id=? AND status='queued'").bind(now(), job.id).run();
    if (!claim.meta.changes) continue;
    try { await writeJob(env, job, { onAlert }); written++; }
    catch (e) {
      const status = e.skip ? "skipped" : e.retry && job.attempts < 4 ? "queued" : job.attempts >= 2 ? "failed" : "queued";
      await env.DB.prepare("UPDATE wire_jobs SET status=?, error=?, updated_at=? WHERE id=?").bind(status, String(e.message || e).slice(0, 300), now(), job.id).run();
      if (e.retry) break;   // quota or rate limit: stop for this minute
    }
  }
  return { fetched, grouped, written };
}

// The control room's view of the desk: sources, blocklist, quota and recent stories with what each
// was written from (internal only).
export async function wireDeskReport(env) {
  const [sources, rules, jobs, counts] = await Promise.all([
    env.DB.prepare("SELECT * FROM wire_sources ORDER BY active DESC, name").all(),
    env.DB.prepare("SELECT * FROM wire_blocklist ORDER BY created_at DESC").all(),
    env.DB.prepare("SELECT j.*, a.slug, a.status AS articleStatus FROM wire_jobs j LEFT JOIN articles a ON a.id=j.article_id ORDER BY j.updated_at DESC LIMIT 80").all(),
    env.DB.prepare("SELECT status, COUNT(*) AS n FROM wire_jobs WHERE created_at>=? GROUP BY status").bind(sqlTime(Date.now() - 864e5)).all()
  ]);
  const ids = jobs.results.map(j => j.id);
  const items = ids.length ? (await env.DB.prepare(`SELECT job_id,source_name,lang,url,title,published_at FROM wire_items WHERE job_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results : [];
  return {
    settings: await wireSettings(env), quota: await quota(env),
    sources: sources.results, blocklist: rules.results,
    counts: Object.fromEntries(counts.results.map(r => [r.status, r.n])),
    jobs: jobs.results.map(j => ({ ...j, items: items.filter(i => i.job_id === j.id) }))
  };
}

// Raisina Wire's English house style, for every desk that writes for the channel (AVO scripts,
// headlines, segments, explainers). Kept under the name the ported desks use.
export const ENGLISH_STYLE = `Raisina Wire house style (follow strictly): plain, precise Indian English; short, clear sentences, one idea each; active voice; the most important fact first; Indian spellings and units (lakh, crore, ₹); attribution to who said it; no exclamation marks, no rhetorical questions, no clickbait or judgement words; numerals for numbers.`;
export const BENGALI_STYLE = ENGLISH_STYLE;

// English search terms for a photo of each story (the TV bulletin's pictures come from Wikimedia
// Commons). Specific first; nothing when the story names nothing that could be pictured.
const TERMS_SCHEMA = { type: "OBJECT", properties: { items: { type: "ARRAY", items: { type: "OBJECT", properties: { id: { type: "STRING" }, terms: { type: "ARRAY", items: { type: "STRING" } } }, required: ["id", "terms"] } } }, required: ["items"] };
export async function imageTerms(env, stories) {
  if (!wireReady(env) || !stories.length) return {};
  const q = await quota(env);
  if (!q || q.blockedUntil || q.left < 150) return {};
  const text = `For each news story below, give up to three short English search queries (two to five words each) for finding a real photograph of what the story is about on Wikimedia Commons. Most specific first: a named person (full name), a named place, building, institution or event. Then one broader query for the place or subject (for example "Indian Navy", "South Block", "Supreme Court of India"). No query that would only find generic stock pictures, no dates. If nothing in the story can be pictured, give an empty list.\n\n${stories.map(r => `id: ${r.id}\ntitle: ${r.title}\nsummary: ${String(r.dek || "").slice(0, 300)}`).join("\n\n")}`;
  const out = await callGemini(env, text, false, 0, { system: "You find photographs for news stories. Reply in JSON only.", schema: TERMS_SCHEMA });
  const map = {};
  for (const x of out.items || []) map[x.id] = (x.terms || []).map(t => String(t).trim()).filter(Boolean).slice(0, 3);
  return map;
}

// The "up next" card on Raisina TV names the coming video in one short English line, written from
// its YouTube title and description (fifteen to a call, only while the quota has room); until then
// the title itself, tidied.
const LINE_SCHEMA = { type: "OBJECT", properties: { items: { type: "ARRAY", items: { type: "OBJECT", properties: { id: { type: "STRING" }, line: { type: "STRING" } }, required: ["id", "line"] } } }, required: ["items"] };
export const tidyTitle = t => String(t || "").replace(/#\S+/g, "").replace(/\s*[|｜•·-]\s*[^|｜•·-]*$/, "").replace(/\b(shorts?|live|breaking)\b:?/gi, "").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 90);
export async function videoHeadlines(env, n = 15) {
  const { results } = await env.DB.prepare("SELECT yt_id AS id, MAX(title) AS title, MAX(description) AS description FROM tv_items WHERE headline='' AND playable=1 AND excluded=0 GROUP BY yt_id ORDER BY MAX(published_at) DESC LIMIT ?").bind(n).all();
  if (!results.length) return { done: 0 };
  const lines = {};
  const q = wireReady(env) ? await quota(env) : null;
  if (q && !q.blockedUntil && q.left > 150) {
    const text = `For each YouTube video below, write ONE short English headline (at most ten words) that says what the video is about, using its title and description. Leave out the channel's name, "Shorts", "Breaking", "Live", hashtags, emoji, links, dates and every prefix or suffix. No quotation marks and no full stop.\n\n${results.map(r => `id: ${r.id}\ntitle: ${r.title}\ndescription: ${String(r.description || "").slice(0, 600)}`).join("\n\n")}`;
    try { const out = await callGemini(env, text, false, 0, { system: ENGLISH_STYLE, schema: LINE_SCHEMA }); for (const x of out.items || []) lines[x.id] = tidyTitle(x.line); }
    catch (e) { if (!e.retry) console.error("video headlines:", e?.message || e); else return { done: 0, waiting: true }; }
  }
  const stmts = results.map(r => env.DB.prepare("UPDATE tv_items SET headline=? WHERE yt_id=?").bind(lines[r.id] || tidyTitle(r.title) || " ", r.id));
  await env.DB.batch(stmts);
  return { done: stmts.length, written: Object.keys(lines).length };
}
