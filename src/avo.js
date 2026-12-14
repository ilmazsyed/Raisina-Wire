// The AVO Breaking Engine: major stories from the wire read by the AI newsreader over full-screen
// pictures, 30 seconds each. A story still goes out as before (breaking card, headlines, the
// bulletin); a major one also becomes an AVO story here, and the screens play them in blocks of
// four to six, newest first, between every three videos (src/engine.js).
//
// - Major only, with a Bengal focus: up to 45 a day (India time), shared 60% Bengal and Kolkata,
//   20% India, 15% Bangladesh, the USA, China, Russia and South Asia (seen from India), 5% the
//   rest of the world, paced across the day. "Major" is scored from how many outlets carried the
//   story and whether it went out as a breaking alert; entertainment and lifestyle are left out.
// - The script: the story's own Bengali text (the wire desk's, in the house style), five or six
//   sentences, about 30 seconds read at the bulletin's pace. Its first part is the bulletin's own
//   line (the same recording, so it costs nothing twice); the rest is recorded once.
// - The newsreader: Despina and Sadachbia in turn, story by story.
// - Pictures: only photographs that are about the story (src/bulletinimg.js checkedPhotos: its own
//   reports or plainly the same story elsewhere, page and picture rules, then the image model; with
//   the model unavailable, the stricter free rules). A story with fewer than two is told in motion
//   graphics on the screens (its icon, map, figure and sentences).
// - A story leaves the rotation when it is six hours old or has been on air four times.
import { proxyImage } from "./imgproxy.js";
import { ytCall, isoSeconds } from "./youtube.js";
import { wholeSentences, sentencesIn, noDots } from "./sentences.js";
import { readLine, voiceKey, tvVoice, voiceRate, voiceBudget, chargeVoice, voiceToday } from "./bulletinvoice.js";
import { agentCfg, activeSheet, avoMediaOk, agentLive, offAir, TIER_RULES } from "./agentgate.js";
import { synthesize, sha256, ttsEnabled } from "./tts.js";
import { checkedPhotos } from "./bulletinimg.js";
import { placesIn, topicOf } from "./segments.js";
import { labelsOf, bulletinRank } from "./labels.js";

export const AVO_DAILY = 45, AVO_HOURS = 6, AVO_MAX_AIRED = 4, AVO_SECONDS = 30;
const QUOTA = { bengal: 27, india: 9, neighbours: 7, world: 2 };
const IST = 5.5 * 3600e3;
const istDay = (t = Date.now()) => new Date(t + IST).toISOString().slice(0, 10);
const NEIGH = /বাংলাদেশ|ঢাকা|ইউনূস|হাসিনা|আমেরিকা|মার্কিন|যুক্তরাষ্ট্র|ওয়াশিংটন|ট্রাম্প|হোয়াইট হাউস|চিন|চীন|বেজিং|জিনপিং|রাশিয়া|মস্কো|পুতিন|পাকিস্তান|ইসলামাবাদ|নেপাল|কাঠমান্ডু|ভুটান|শ্রীলঙ্কা|মায়ানমার|মায়ানমার|আফগানিস্তান|কাবুল|মালদ্বীপ|bangladesh|dhaka|america|united states|washington|trump|china|beijing|russia|moscow|putin|pakistan|nepal|bhutan|sri lanka|myanmar|afghanistan|maldives/i;
const BENGAL_SPORT = /কলকাতা|মোহনবাগান|ইস্টবেঙ্গল|মহমেডান|ইডেন|সৌরভ|বাংলা দল/;
// The same opening the bulletin reads (src/tvchannel.js firstWords), so the line is shared: whole
// sentences only, never cut mid-sentence with a "…" (src/sentences.js).
const firstWords = body => wholeSentences(body, 650);
const plain = body => String(body || "").replace(/<[^>]+>/g, " ").replace(/[#*_>]+/g, " ").replace(/\s+/g, " ").trim();
const sentencesOf = text => sentencesIn(text);

export function regionOf(a) {
  const text = `${a.title || ""} ${a.dek || ""} ${a.tags || ""}`;
  if (["Kolkata", "West Bengal"].includes(a.category)) return "bengal";
  if (["India", "Probashi Bangali"].includes(a.category)) return "india";
  if (a.category === "Sports") return BENGAL_SPORT.test(text) ? "bengal" : "india";
  return NEIGH.test(text) ? "neighbours" : "world";
}
// The script: the bulletin's line first, then the next sentences up to about 30 seconds.
export function avoScript(a) {
  const item = { text: firstWords(a.body), title: a.title };
  const first = readLine(item), all = sentencesOf(plain(a.body));
  const firstN = sentencesOf(first).length;
  let rest = "", total = first.length;
  for (const x of all.slice(firstN, 6)) { if (total + x.length + 1 > 420) break; rest = rest ? `${rest} ${x}` : x; total += x.length + 1; }
  return { item, first, rest, lines: [...sentencesOf(first), ...sentencesOf(rest)] };
}

// Which new stories become AVO stories: the major ones, within each region's share of the day.
async function choose(env) {
  // (with the Producer Agent on, it chooses the stories and their tiers: src/agent.js)
  if (agentLive(await agentCfg(env))) return 0;
  const day = istDay(), hour = new Date(Date.now() + IST).getUTCHours() + new Date(Date.now() + IST).getUTCMinutes() / 60;
  const used = Object.fromEntries((await env.DB.prepare("SELECT region, COUNT(*) AS n FROM avo_stories WHERE day=? AND origin='auto' GROUP BY region").bind(day).all()).results.map(r => [r.region, r.n]));
  const total = Object.values(used).reduce((n, x) => n + x, 0);
  if (total >= AVO_DAILY) return 0;
  const { results } = await env.DB.prepare(`SELECT a.id, a.title, a.dek, a.tags, a.category, a.kind, a.body, a.published_at, a.alert_state,
      (SELECT COUNT(*) FROM wire_jobs j JOIN wire_items i ON i.job_id=j.id WHERE j.article_id=a.id) AS outlets
    FROM articles a LEFT JOIN avo_stories v ON v.article_id=a.id
    WHERE v.article_id IS NULL AND a.status='published' AND a.lang='bn' AND a.pulled_at IS NULL AND a.kind IN ('rewrite','brief')
      AND a.category NOT IN ('Entertainment','Lifestyle') AND a.published_at>=? ORDER BY a.published_at DESC LIMIT 40`)
    .bind(new Date(Date.now() - 3 * 3600e3).toISOString()).all();
  const scored = results.map(a => ({ a, region: regionOf(a), score: 2 * Math.min(5, a.outlets || 0) + (a.alert_state === "sent" ? 6 : 0) + (a.kind === "rewrite" ? 1 : 0) }))
    .filter(x => x.a.category !== "Sports" || x.a.alert_state === "sent").sort((x, y) => y.score - x.score);
  let added = 0;
  for (const x of scored) {
    // Paced: a region may have used its share in proportion to the hours gone (plus two).
    const allowed = Math.ceil(QUOTA[x.region] * Math.min(1, (hour + 2) / 24)), have = used[x.region] || 0;
    if (have >= allowed || total + added >= AVO_DAILY) continue;
    // Major: carried by two or more outlets, or a breaking alert; a region well behind its pace
    // takes the best single-outlet story too.
    const need = have < allowed / 2 && hour > 4 ? 3 : 5;
    if (x.score < need) continue;
    const s = avoScript(x.a);
    await env.DB.prepare("INSERT OR IGNORE INTO avo_stories (article_id,title,desk,region,score,script,status,day,published_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .bind(x.a.id, x.a.title, x.a.category, x.region, x.score, JSON.stringify(s.lines), "new", day, x.a.published_at).run();
    used[x.region] = have + 1; added++;
  }
  return added;
}

// Breaking news put in by hand in the control room: an AVO story at once (headline read).
export async function avoFromBreaking(env, br) {
  if (!br?.text) return;
  const id = `brk:${Date.parse(br.at) || Date.now()}`;
  await env.DB.prepare("INSERT OR IGNORE INTO avo_stories (article_id,title,desk,region,score,script,status,day,published_at,origin) VALUES (?,?,?,?,?,?,?,?,?,'breaking')")
    .bind(id, String(br.text).slice(0, 300), "Breaking", "bengal", 99, JSON.stringify((br.lines || [br.text]).flatMap(l => sentencesOf(l).length ? sentencesOf(l) : [String(l)])), "new", istDay(), new Date().toISOString()).run().catch(() => {});
  return id;
}

// Stories read as written (not from their report): the desk's own, breaking news typed in the
// control room, and a wire story the desk has edited.
const OWN = ["manual", "breaking", "edited"];
// Voice and pictures for a chosen story.
async function prepare(env, row, sex) {
  const own = OWN.includes(row.origin) || row.article_id.startsWith("brk:");
  const brief = own ? (JSON.parse(row.script || "[]").join(" ") || row.title) : "";
  const a = own ? { id: row.article_id, title: row.title, dek: "", body: brief, published_at: row.published_at } : await env.DB.prepare("SELECT id, title, dek, body, published_at FROM articles WHERE id=?").bind(row.article_id).first();
  if (!a) { await env.DB.prepare("UPDATE avo_stories SET status='failed' WHERE article_id=?").bind(row.article_id).run(); return; }
  // A hand-written story is read as written (its brief, up to 450 characters), in one recording.
  const s = own ? { item: { text: brief, title: a.title }, first: brief, rest: "", lines: sentencesOf(brief).length ? sentencesOf(brief) : [brief], whole: true } : avoScript(a);
  const keys = []; let bytes = 0;
  // (a major story the Producer Agent chose is voiced only within today's share of the budget;
  // a lead always is: src/agent.js tries the others again when there is room)
  if (ttsEnabled(env) && await voiceBudget(env) > 600 && (row.tier !== "major" || (await voiceToday(env)).ok)) {
    const voice = tvVoice(env, sex), rate = voiceRate(env);
    const k1 = s.whole ? (await sha256(`${voice}|avo-own|${rate}|${s.first}`)).slice(0, 40) : await voiceKey(env, s.item, sex);
    const k2 = s.rest ? (await sha256(`${voice}|avo|${rate}|${s.rest}`)).slice(0, 40) : "";
    let chars = 0;
    for (const [k, text] of [[k1, s.first], [k2, s.rest]]) {
      if (!k || !text) continue;
      const have = await env.DB.prepare("SELECT length(data) AS n FROM tts_audio WHERE key=?").bind(k).first();
      if (have) { keys.push(k); bytes += have.n; continue; }
      const audio = await synthesize(env, text, voice, "bn-IN", rate);
      await env.DB.prepare("INSERT OR REPLACE INTO tts_audio (key,voice,chars,data) VALUES (?,?,?,?)").bind(k, voice, text.length, audio.buffer).run();
      keys.push(k); bytes += audio.byteLength; chars += text.length;
    }
    if (chars) await chargeVoice(env, chars);
  }
  // Pictures: a hand-written story keeps the ones given (searching for more only when it has
  // fewer than four and the desk asked for it).
  let photos = own ? JSON.parse(row.images || "[]") : [], log = [];
  if (!own || (photos.length < 4 && row.find_more)) {
    const found = await checkedPhotos(env, { id: a.id, title: a.title, at: a.published_at }, 6).catch(() => ({ photos: [], log: [] }));
    const seen = new Set(photos.map(x => x.url)); log = found.log;
    for (const x of found.photos) if (photos.length < 6 && !seen.has(x.url)) { photos.push(x); seen.add(x.url); }
  }
  await env.DB.prepare("UPDATE avo_stories SET script=?, sex=?, voice=?, secs=?, images=?, img_log=?, img_v=4, prepared_at=?, status='ready' WHERE article_id=?")
    .bind(JSON.stringify(s.lines), sex, JSON.stringify(keys), Math.round(bytes / 4000 * 10) / 10, JSON.stringify(photos), JSON.stringify(log.slice(0, 12)), new Date().toISOString(), row.article_id).run();
}

// The minute cron: choose new stories, then prepare up to two.
// Stories pictured before the news-only finder: their pictures are looked up again (two a minute,
// newest first, only those still in rotation; hand-written ones keep the pictures they were given).
async function repicture(env) {
  // Once: the image model's first verdicts (asked about the Bengali headline, which it cannot read)
  // are dropped, and every story is judged again.
  const ver = await env.DB.prepare("SELECT value FROM settings WHERE key='avo:img_rules'").first().catch(() => null);
  if (!["2", "3", "4", "5", "6"].includes(ver?.value)) {
    await env.DB.batch([env.DB.prepare("DELETE FROM photo_checks WHERE ai=1"), env.DB.prepare("UPDATE bulletin_images SET url='', credit='', query='', checked_at='2000-01-01T00:00:00Z'")]).catch(() => {});
  }
  // (3: the reports' other photos and the English search: every story is looked at again; the
  // model's verdicts so far stand.)
  if (ver?.value !== "6") {
    // (6: every picture on air (the AVO stories', and the bulletins' and segments' from
    // bulletin_images) is judged again under the current rules; a story with no photo of its own
    // news is told in graphics, without a picture.)
    await env.DB.batch([env.DB.prepare("UPDATE avo_stories SET img_v=3 WHERE img_v=4 AND origin='auto'"),
      env.DB.prepare("UPDATE bulletin_images SET url='', credit='', query='', checked_at='2000-01-01T00:00:00Z'"),
      env.DB.prepare("INSERT INTO settings (key,value) VALUES ('avo:img_rules','6') ON CONFLICT(key) DO UPDATE SET value='6'")]).catch(() => {});
  }
  const { results } = await env.DB.prepare("SELECT article_id, title, published_at, images, json_array_length(images) AS n FROM avo_stories WHERE status IN ('ready','off') AND img_v<4 AND origin='auto' AND published_at>=? ORDER BY published_at DESC LIMIT 3")
    .bind(new Date(Date.now() - 24 * 3600e3).toISOString()).all().catch(() => ({ results: [] }));
  for (const r of results) {
    const got = await checkedPhotos(env, { id: r.article_id, title: r.title, at: r.published_at }, 6).catch(() => ({ photos: [], log: [], failed: 1 }));
    let { photos } = got;
    // A page that could not be read this time: the photos the story already had (judged before) stay.
    if (got.failed && photos.length < (r.n || 0)) { try { photos = JSON.parse(r.images || "[]"); } catch { /* none */ } }
    await env.DB.prepare("UPDATE avo_stories SET images=?, img_log=?, img_v=4 WHERE article_id=?").bind(JSON.stringify(photos), JSON.stringify(got.log.slice(0, 12)), r.article_id).run();
  }
  return results.length;
}
// A story whose report was updated after its voice and pictures were made is made again (two a
// run, at most once an hour each), and shows "নতুন তথ্য" on screen.
async function refreshUpdated(env) {
  const { results } = await env.DB.prepare(`SELECT v.article_id FROM avo_stories v JOIN articles a ON a.id=v.article_id
    WHERE v.status='ready' AND v.origin='auto' AND v.published_at>=? AND a.updated_at IS NOT NULL
      AND a.updated_at > COALESCE(v.prepared_at, v.published_at) AND (v.prepared_at IS NULL OR v.prepared_at < ?)
      AND (julianday(a.updated_at) - julianday(a.published_at)) * 1440 > 10
    ORDER BY a.updated_at DESC LIMIT 2`).bind(new Date(Date.now() - AVO_HOURS * 3600e3).toISOString(), new Date(Date.now() - 3600e3).toISOString()).all().catch(() => ({ results: [] }));
  for (const r of results) await env.DB.prepare("UPDATE avo_stories SET status='new' WHERE article_id=?").bind(r.article_id).run();
  return results.length;
}
export async function avoStep(env) {
  const added = await choose(env);
  await refreshUpdated(env).catch(e => console.error("avo refresh", e?.message || e));
  await repicture(env).catch(e => console.error("avo repicture", e?.message || e));
  const { results } = await env.DB.prepare("SELECT * FROM avo_stories WHERE status='new' ORDER BY COALESCE(tier,'')='lead' DESC, score DESC, published_at DESC LIMIT 2").all();
  let prepared = 0;
  for (const row of results) {
    // The newsreaders take turns: the opposite of the last story read.
    const last = await env.DB.prepare("SELECT sex FROM avo_stories WHERE status='ready' ORDER BY created_at DESC LIMIT 1").first();
    try { await prepare(env, row, last?.sex === "f" ? "m" : "f"); prepared++; }
    catch (e) { console.error("avo prepare", row.article_id, e?.message || e); await env.DB.prepare("UPDATE avo_stories SET status='failed' WHERE article_id=? AND created_at < datetime('now','-30 minutes')").bind(row.article_id).run(); }
  }
  return { added, prepared };
}

// What the screens get: the stories in rotation, newest first.
export async function avoForScreens(env) {
  if (agentLive(await agentCfg(env))) return agentScreens(env);
  const { results } = await env.DB.prepare(`SELECT * FROM avo_stories WHERE status='ready' AND published_at>=? AND aired<? ORDER BY published_at DESC LIMIT 12`)
    .bind(new Date(Date.now() - AVO_HOURS * 3600e3).toISOString(), AVO_MAX_AIRED).all().catch(() => ({ results: [] }));
  // Never an empty AVO segment: with fewer than four in rotation (the day's 45 used, the rest aged
  // out or aired four times), the most recent ready stories of the last day make up six.
  if (results.length < 4) {
    const have = new Set(results.map(r => r.article_id));
    const { results: more } = await env.DB.prepare(`SELECT * FROM avo_stories WHERE status='ready' AND published_at>=? ORDER BY published_at DESC LIMIT 12`)
      .bind(new Date(Date.now() - 24 * 3600e3).toISOString()).all().catch(() => ({ results: [] }));
    for (const r of more) if (results.length < 6 && !have.has(r.article_id)) { results.push(r); have.add(r.article_id); }
  }
  return results.map(screenStory);
}
// With the Producer Agent on (src/agent.js): a lead story stays in rotation for twelve hours and
// about twelve airings, the rest for six hours and four. Only stories with their voice and a real
// photo or video go (the media gate, src/agentgate.js); stories the owner dropped never do; the
// owner's pinned stories first, then the leads, then the newest.
async function agentScreens(env) {
  const now = Date.now(), sheet = await activeSheet(env), drops = offAir(sheet), pins = new Set(sheet.pins);
  const { results } = await env.DB.prepare(`SELECT * FROM avo_stories WHERE status='ready' AND (
      (tier='lead' AND published_at>=? AND aired<?) OR (COALESCE(tier,'')<>'lead' AND published_at>=? AND aired<?))
    ORDER BY published_at DESC LIMIT 30`)
    .bind(new Date(now - TIER_RULES.lead.hours * 3600e3).toISOString(), TIER_RULES.lead.aired, new Date(now - TIER_RULES.major.hours * 3600e3).toISOString(), TIER_RULES.major.aired).all().catch(() => ({ results: [] }));
  const ok = r => !drops.has(r.article_id) && avoMediaOk(screenStory(r));
  const list = results.filter(ok);
  // (a top-up from the last day when fewer than four are in rotation, under the same rules)
  if (list.length < 4) {
    const have = new Set(list.map(r => r.article_id));
    const { results: more } = await env.DB.prepare(`SELECT * FROM avo_stories WHERE status='ready' AND published_at>=? ORDER BY published_at DESC LIMIT 20`).bind(new Date(now - 24 * 3600e3).toISOString()).all().catch(() => ({ results: [] }));
    for (const r of more) if (list.length < 6 && !have.has(r.article_id) && ok(r)) { list.push(r); have.add(r.article_id); }
  }
  const rankOf = r => pins.has(r.article_id) ? 0 : r.tier === "lead" ? 1 : 2;
  return list.sort((a, b) => rankOf(a) - rankOf(b) || String(b.published_at).localeCompare(String(a.published_at))).slice(0, 12).map(screenStory);
}
export function screenStory(r) {
  const j = (v, d) => { try { return JSON.parse(v || d); } catch { return JSON.parse(d); } };
  return { id: r.article_id, title: noDots(r.title), desk: r.desk, region: r.region, sex: r.sex, tier: r.tier || "", lines: j(r.script, "[]"),
    voice: j(r.voice, "[]").map(k => `/api/tv/voice/${k}.mp3`), secs: r.secs,
    // (a story never yet judged under the picture rules shows none; one waiting to be judged again
    // keeps the photos it was given)
    images: (!OWN.includes(r.origin) && (r.img_v || 0) < 4 && !j(r.img_log, "[]").length ? [] : j(r.images, "[]")).map((x, i) => ({ src: /^\/(media|brand)\//.test(x.url || "") ? x.url : `/api/tv/aimg/${encodeURIComponent(r.article_id)}/${i}${r.prepared_at ? `?v=${Date.parse(r.prepared_at) || 0}` : ""}`, credit: x.credit || "" })), at: r.published_at, origin: r.origin || "auto", score: r.score || 0,
    places: placesIn(`${r.title} ${j(r.script, "[]").slice(0, 2).join(" ")}`), topic: topicOf(`${r.title} ${j(r.script, "[]").slice(0, 2).join(" ")}`),
    imgLog: j(r.img_log, "[]"),
    // Videos added by hand (shown like the pictures, muted) and, for AVO + byte, the bytes played
    // after the reading.
    videos: j(r.videos, "[]"), bytes: r.byte_mode ? j(r.bytes, "[]").slice(0, Math.max(1, r.byte_count || 1)) : [],
    // The phone-in and the order of the parts (cleanExtra).
    ...(() => { const e = j(r.extra, "{}"); return { phone: e.phone || null, order: e.order || null, full: e.full || null, scene: e.scene || "", bg: e.bg || "", len: e.len || 0 }; })(),
    upd: (r.origin || "auto") === "auto" && !!(r.prepared_at && r.created_at && Date.parse(r.prepared_at) - Date.parse(String(r.created_at).replace(" ", "T") + "Z") > 15 * 60e3),
    // The explainer look (src/engine.js exSlides): West Bengal, Kolkata and India politics, the world
    // and Bangladesh. Other stories keep the AVO's own look.
    ex: (() => { const sc = j(r.extra, "{}").scene; return sc ? sc === "explainer" : null; })() ?? (bulletinRank(r.desk, `${r.title} ${j(r.script, "[]").slice(0, 2).join(" ")}`) <= 2 || ["World"].includes(r.desk) || /বাংলাদেশ|ঢাকা/.test(r.title || "")),
    ...labelsOf(r.desk, `${r.title} ${j(r.script, "[]").join(" ")}`, (() => { try { return JSON.parse(r.labels || "null"); } catch { return null; } })()) };
}

// GET /api/tv/aimg/<id>/<n>: one of a story's pictures, fetched once and cached at the edge.
export async function avoImageRoute(env, id, n, request) {
  const row = await env.DB.prepare("SELECT images FROM avo_stories WHERE article_id=?").bind(id).first().catch(() => null);
  let url = ""; try { url = JSON.parse(row?.images || "[]")[Number(n)]?.url || ""; } catch { /* none */ }
  if (!url) return new Response("Not found", { status: 404 });
  return proxyImage(request, url);
}

// POST /api/tv/avo/played {id, ch, key?}: a story went out. From the broadcast output (with its
// key) it counts as an airing, goes in the story's log and the as-run log; from the app or the
// site it counts as a view.
export async function avoPlayed(env, b, outputOk) {
  const row = await env.DB.prepare("SELECT article_id, title FROM avo_stories WHERE article_id=?").bind(String(b.id || "")).first();
  if (!row) return { ok: false };
  const ch = b.ch === "v" ? "v" : "h", now = new Date().toISOString();
  if (!outputOk) { await env.DB.prepare("UPDATE avo_stories SET views=views+1 WHERE article_id=?").bind(row.article_id).run(); return { ok: true }; }
  await env.DB.batch([
    env.DB.prepare("UPDATE avo_stories SET aired=aired+1, last_aired=? WHERE article_id=?").bind(now, row.article_id),
    env.DB.prepare("INSERT INTO avo_plays (id,article_id,channel,at,where_played) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(), row.article_id, ch, now, "output"),
    env.DB.prepare("INSERT INTO asrun (id,channel,day,at,type,title,planned,how) VALUES (?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(), ch, istDay(), now, "avo", row.title.slice(0, 200), AVO_SECONDS, "autopilot")
  ]);
  return { ok: true };
}

// The producer's AVO log: every story made in the last seven days, with every airing.
export async function avoLog(env) {
  const { results } = await env.DB.prepare("SELECT * FROM avo_stories WHERE created_at>=datetime('now','-7 days') AND status<>'deleted' ORDER BY created_at DESC LIMIT 500").all();
  const plays = (await env.DB.prepare("SELECT article_id, channel, at FROM avo_plays WHERE at>=? ORDER BY at DESC LIMIT 5000").bind(new Date(Date.now() - 7 * 864e5).toISOString()).all()).results;
  const by = new Map(); plays.forEach(p => { if (!by.has(p.article_id)) by.set(p.article_id, []); by.get(p.article_id).push({ ch: p.channel, at: p.at }); });
  // What the screens really get now (the fresh stories, and the top-up when there are too few).
  const onAir = new Set((await avoForScreens(env)).map(x => x.id));
  const day = istDay(), today = results.filter(r => r.day === day && (r.origin || "auto") === "auto");
  const count = Object.fromEntries(Object.keys(QUOTA).map(k => [k, today.filter(r => r.region === k).length]));
  return { quota: QUOTA, today: count, daily: AVO_DAILY, stories: results.map(r => ({ ...screenStory(r), labelsSet: (() => { try { return JSON.parse(r.labels || "null"); } catch { return null; } })(), videosSet: (() => { try { return JSON.parse(r.videos || "[]"); } catch { return []; } })(), bytesSet: (() => { try { return JSON.parse(r.bytes || "[]"); } catch { return []; } })(), extraSet: (() => { try { return JSON.parse(r.extra || "{}"); } catch { return {}; } })(), byteMode: r.byte_mode ? "byte" : "avo", byteCount: r.byte_count || 1, status: r.status, origin: r.origin || "auto", createdBy: r.created_by || "", findMore: !!r.find_more, given: (() => { try { return JSON.parse(r.images || "[]"); } catch { return []; } })(), score: r.score, aired: r.aired, views: r.views, lastAired: r.last_aired, createdAt: r.created_at, preparedAt: r.prepared_at || "", nImages: (() => { try { return JSON.parse(r.images || "[]").length; } catch { return 0; } })(), plays: by.get(r.article_id) || [], inRotation: onAir.has(r.article_id), topUp: onAir.has(r.article_id) && !(Date.parse(r.published_at) >= Date.now() - AVO_HOURS * 3600e3 && r.aired < AVO_MAX_AIRED) })) };
}

// The AVO Story Desk (control room): a story written by hand. Headline, a brief to be read (up to
// 450 characters), pictures (uploaded or linked, each with an optional credit), its region and
// desk. It is voiced and given its pictures like any other (within the minute), skips the daily
// quota, and stays in rotation for six hours or four airings.
const DESK_OK = ["Kolkata", "West Bengal", "India", "Probashi Bangali", "World", "Sports", "Entertainment", "Lifestyle", "Breaking"];
function cleanManual(b, max = 450) {
  const title = String(b.title || "").replace(/\s+/g, " ").trim().slice(0, 200);
  const brief = String(b.brief || "").replace(/\s+/g, " ").trim();
  if (!title) throw new Error("Write the headline.");
  if (brief.length < 20) throw new Error("Write the brief to be read (at least a sentence).");
  if (brief.length > max) throw new Error(`The brief is longer than ${max} characters.`);
  const images = (Array.isArray(b.images) ? b.images : []).map(x => ({ url: String(x?.url || "").trim(), credit: String(x?.credit || "").replace(/\s+/g, " ").trim().slice(0, 120) }))
    .filter(x => /^(https:\/\/|\/media\/)/.test(x.url)).slice(0, 8)
    .map(x => ({ url: x.url, credit: x.credit ? (x.credit.startsWith("ছবি") ? x.credit : `ছবি: ${x.credit}`) : "" }));
  const region = ["bengal", "india", "neighbours", "world"].includes(b.region) ? b.region : "bengal";
  const desk = DESK_OK.includes(b.desk) ? b.desk : "Kolkata";
  // Videos (links, added by hand): shown like the pictures, muted.
  const videos = (Array.isArray(b.videos) ? b.videos : []).map(v => vidOf(typeof v === "string" ? v : v?.url)).filter(Boolean).slice(0, 6);
  // Bytes: a person's video played in full after the reading, with their name on screen.
  const bytes = (Array.isArray(b.bytes) ? b.bytes : []).map(x => { const v = vidOf(x?.url); if (!v) return null;
    return { ...v, name: String(x.name || "").replace(/\s+/g, " ").trim().slice(0, 60), title: String(x.title || "").replace(/\s+/g, " ").trim().slice(0, 80), secs: Math.max(0, Math.min(900, Math.round(Number(x.secs) || 0))) }; }).filter(Boolean).slice(0, 3);
  const byteMode = b.byteMode === "byte" && bytes.length ? 1 : 0, byteCount = Math.max(1, Math.min(bytes.length || 1, Math.round(Number(b.byteCount) || bytes.length || 1)));
  return { title, brief, images, region, desk, findMore: b.findMore !== false, videos, bytes, byteMode, byteCount, extra: cleanExtra(b.extra) };
}
// The story's extra settings (the column `extra`):
//   phone: a reporter's phone-in: the call's audio (uploaded or a link), name, place, picture,
//          length and an optional transcript shown line by line as it plays;
//   order: the order of the parts: the story (its reading over its pictures), the bytes, the phone-in;
//   full:  a full-length video played instead of the pictures (at most 45 seconds of it), with its
//          own sound (then the newsreader does not read) or muted under the reading; the headline
//          and the story's lines come over it as animated captions;
//   scene: the look (auto, explainer, motion graphics or photos); bg: the background colour of the
//          story's text cards; len: how long the story's own pictures run (10 to 45 seconds; never
//          shorter than its reading).
const PARTS = ["story", "bytes", "phone"], SCENES = ["explainer", "motion", "photo"], BGS = ["red", "navy", "black", "maroon", "teal", "gold"];
export function cleanExtra(e) {
  e = e && typeof e === "object" ? e : {};
  const s = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const url = v => { const u = String(v || "").trim(); return /^(https:\/\/|\/clips\/|\/media\/)/.test(u) ? u.slice(0, 800) : ""; };
  const out = {};
  const p = e.phone;
  if (p && url(p.url)) out.phone = { url: url(p.url), name: s(p.name, 60), place: s(p.place, 80), photo: url(p.photo), secs: Math.max(3, Math.min(600, Math.round(Number(p.secs) || 30))),
    transcript: String(p.transcript || "").replace(/\r/g, "").trim().slice(0, 4000) };
  const order = (Array.isArray(e.order) ? e.order : []).filter((x, i, a) => PARTS.includes(x) && a.indexOf(x) === i);
  if (order.length) out.order = [...order, ...PARTS.filter(x => !order.includes(x))];
  const f = e.full, fv = f && url(f.url) ? vidOf(f.url) : null;
  if (fv) out.full = { ...fv, sound: !!f.sound, secs: Math.max(3, Math.min(900, Math.round(Number(f.secs) || 0))) || 45 };
  if (SCENES.includes(e.scene)) out.scene = e.scene;
  if (BGS.includes(e.bg)) out.bg = e.bg;
  const len = Math.round(Number(e.len) || 0); if (len) out.len = Math.max(10, Math.min(45, len));
  return out;
}
// A video link: YouTube (any address) or a video file (https …mp4/webm/mov, or the clip store).
function vidOf(u) {
  u = String(u || "").trim(); if (!/^https:\/\//.test(u) && !/^\/clips\//.test(u)) return null;
  const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return { kind: "yt", id: yt[1], url: u };
  return { kind: "file", url: u.slice(0, 800) };
}
// A byte with no length given: a YouTube video's own length (when the YouTube key is set), else 30 s.
async function byteLengths(env, bytes) {
  for (const x of bytes) {
    if (x.secs) continue;
    if (x.kind === "yt" && env.YOUTUBE_API_KEY) { try { const d = await ytCall(env, "videos", { part: "contentDetails", id: x.id }); x.secs = isoSeconds(d.items?.[0]?.contentDetails?.duration) || 0; } catch { /* none */ } }
    if (!x.secs) x.secs = 30;
  }
  return bytes;
}
export async function avoManualAdd(env, b, by) {
  const m = cleanManual(b), id = `man:${crypto.randomUUID()}`;
  const lines = sentencesOf(m.brief).length ? sentencesOf(m.brief) : [m.brief];
  await byteLengths(env, m.bytes);
  await env.DB.prepare("INSERT INTO avo_stories (article_id,title,desk,region,score,script,images,status,day,published_at,origin,find_more,created_by,videos,bytes,byte_mode,byte_count,extra) VALUES (?,?,?,?,?,?,?,'new',?,?,'manual',?,?,?,?,?,?,?)")
    .bind(id, m.title, m.desk, m.region, 50, JSON.stringify(lines), JSON.stringify(m.images), istDay(), new Date().toISOString(), m.findMore ? 1 : 0, String(by || "").slice(0, 80), JSON.stringify(m.videos), JSON.stringify(m.bytes), m.byteMode, m.byteCount, JSON.stringify(m.extra)).run();
  return { ok: true, id };
}
export async function avoManualEdit(env, id, b) {
  const row = await env.DB.prepare("SELECT origin, status FROM avo_stories WHERE article_id=?").bind(id).first();
  if (!row) throw new Error("No such story.");
  // Any story can be relabelled (desk and weight for the running order's variety rules).
  if (b.labels !== undefined && Object.keys(b).length === 1) {
    const DK = ["kolkata", "bengal", "india", "bangladesh", "world", "sports", "business", "other"], W = ["heavy", "mid", "light"];
    const l = b.labels && typeof b.labels === "object" ? { ...(DK.includes(b.labels.dk) ? { dk: b.labels.dk } : {}), ...(W.includes(b.labels.weight) ? { weight: b.labels.weight } : {}) } : {};
    await env.DB.prepare("UPDATE avo_stories SET labels=? WHERE article_id=?").bind(Object.keys(l).length ? JSON.stringify(l) : null, id).run();
    return { ok: true };
  }
  // Any story can be taken out of rotation, or put back.
  if (b.off !== undefined && Object.keys(b).length === 1) {
    await env.DB.prepare(`UPDATE avo_stories SET status=? WHERE article_id=? AND status IN ('ready','off')`).bind(b.off ? "off" : "ready", id).run();
    return { ok: true };
  }
  // Any story can be edited: headline, the words read, pictures, region and desk. A wire story the
  // desk edits is read as written from then on ("edited"). It is voiced and pictured again within a
  // minute and goes back on air (in rotation afresh: six hours or four airings from now; its
  // airings so far stay in its log). A pulled story stays off until its report is put back.
  if (row.status === "pulled") throw new Error("This story is pulled. Put it back first.");
  const m = cleanManual(b, row.origin === "manual" ? 450 : 650), lines = sentencesOf(m.brief).length ? sentencesOf(m.brief) : [m.brief];
  const origin = row.origin === "manual" || row.origin === "breaking" ? row.origin : "edited";
  await byteLengths(env, m.bytes);
  await env.DB.prepare("UPDATE avo_stories SET title=?, desk=?, region=?, script=?, images=?, find_more=?, origin=?, voice='[]', secs=0, status='new', published_at=?, aired=0, img_v=4, videos=?, bytes=?, byte_mode=?, byte_count=?, extra=? WHERE article_id=?")
    .bind(m.title, m.desk, m.region, JSON.stringify(lines), JSON.stringify(m.images), m.findMore ? 1 : 0, origin, new Date().toISOString(), JSON.stringify(m.videos), JSON.stringify(m.bytes), m.byteMode, m.byteCount, JSON.stringify(m.extra), id).run();
  return { ok: true };
}
// Any AVO story can be deleted for good: off air at once, gone from the desk and the rundowns'
// pickers. A desk-written or breaking one is removed; one made from a report is kept only as a
// marker ("deleted") so the engine never makes it again by itself (sending the story to AVO by
// hand still can). Its airings stay in the as-run log.
export async function avoManualDelete(env, id) {
  const row = await env.DB.prepare("SELECT origin FROM avo_stories WHERE article_id=?").bind(id).first();
  if (!row) return { ok: true };
  if (row.origin === "manual" || row.origin === "breaking" || id.startsWith("brk:") || id.startsWith("man:")) await env.DB.prepare("DELETE FROM avo_stories WHERE article_id=?").bind(id).run();
  else await env.DB.prepare("UPDATE avo_stories SET status='deleted', voice='[]', images='[]', img_log='[]' WHERE article_id=?").bind(id).run();
  return { ok: true };
}

// Any published story sent to the AVO engine by hand (the Stories list, the app's story tools, the
// AVO desk): made from its report like the wire's own (its words and checked news photos), outside
// the daily quota, and on air within a minute or two. A story already made is made again from its
// report now and goes back on air. A pulled story is refused.
export async function avoFromArticle(env, id, by) {
  const a = await env.DB.prepare("SELECT id, title, dek, body, category, tags, status, pulled_at, published_at FROM articles WHERE id=? OR slug=?").bind(id, id).first();
  if (!a) throw new Error("Story not found.");
  if (a.status !== "published" || a.pulled_at) throw new Error("Only a published story can go on air.");
  const now = new Date().toISOString(), row = await env.DB.prepare("SELECT origin, status FROM avo_stories WHERE article_id=?").bind(a.id).first();
  if (row?.status === "pulled") throw new Error("This story is pulled. Put it back first.");
  const lines = avoScript(a).lines;
  if (row) {
    // Made again from the report (a desk-edited one keeps its edited words and pictures).
    const own = OWN.includes(row.origin);
    await env.DB.prepare(`UPDATE avo_stories SET ${own ? "" : "title=?, script=?, origin='sent', images='[]', img_v=4, "}voice='[]', secs=0, status='new', published_at=?, aired=0 WHERE article_id=?`)
      .bind(...(own ? [] : [a.title, JSON.stringify(lines)]), now, a.id).run();
    return { ok: true, id: a.id, again: true };
  }
  await env.DB.prepare("INSERT INTO avo_stories (article_id,title,desk,region,score,script,status,day,published_at,origin,created_by) VALUES (?,?,?,?,?,?,'new',?,?,'sent',?)")
    .bind(a.id, a.title, a.category, regionOf(a), 60, JSON.stringify(lines), istDay(), now, String(by || "").slice(0, 80)).run();
  return { ok: true, id: a.id };
}
