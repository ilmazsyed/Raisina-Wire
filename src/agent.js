// The Producer Agent, step 1: the rules core (rashtrix/AGENT-BRIEF.md). It needs no AI judgment:
// it ranks the day's stories, gives the big ones a tier, keeps the owner's sheets, watches what
// ABP Ananda and News18 Bangla are running, and holds anything without voice and a picture or
// video (the media gate, src/agentgate.js). It is off until the owner turns it on (/mybrief).
//
// - Tiers: lead (AVO at the top of every bulletin, rerun about every hour for twelve hours),
//   major (AVO, six hours or four airings), brief (a headline line only), website only. Caps a
//   day: 5, 12 and 20, paced across the day. A story the owner pins is always a lead.
// - The owner's sheets: the Day Sheet at 11:00 and the Primetime Sheet at 17:00 (India time) set
//   the tone and the story and issue priority. Sent as a push and on Telegram; reminders at 30 and
//   60 minutes. Any change by the owner confirms it. Until the current sheet is confirmed, the last
//   confirmed one stays in force, marked "not confirmed". Reset goes back to the defaults.
// - Trends: the two channels' newest YouTube uploads (and lives) and their websites' feeds, every
//   ten minutes. Workers AI turns each headline into numbers that carry its meaning, so their
//   stories match ours however they are worded. Used only to rank our own stories; their words and
//   pictures never go anywhere. Republic Bangla and Calcutta News are never followed.
// - The voice budget: the month's free characters spread over the days left. Over today's share,
//   only lead stories (and the owner's) are voiced.
import { AGENT_KEY, SHEET_KEY, AGENT_DEFAULT, BLOCKED_CHANNELS, TONES, SHEET_DEFAULT, TIER_RULES, agentCfg, activeSheet, forgetAgentCfg, avoLacks } from "./agentgate.js";
import { avoScript, regionOf, screenStory } from "./avo.js";
import { ytCall, ytUsage, ytReady } from "./youtube.js";
import { parseFeed } from "./feeds.js";
import { bulletinRank } from "./labels.js";
import { voiceToday } from "./bulletinvoice.js";
import { ownerPush, ownerTelegram, telegramRefreshHook } from "./ownerbrief.js";

const IST = 5.5 * 3600e3;
const istDay = (t = Date.now()) => new Date(t + IST).toISOString().slice(0, 10);
const istHour = (t = Date.now()) => { const d = new Date(t + IST); return d.getUTCHours() + d.getUTCMinutes() / 60; };
const bn = n => String(n).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);
const esc = s => String(s || "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const get = async (env, key, d) => { try { const r = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first(); return r ? JSON.parse(r.value) : d; } catch { return d; } };
const put = (env, key, v) => env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify(v)).run();
const log = (env, kind, ref, note) => env.DB.prepare("INSERT INTO agent_log (id,kind,ref,note) VALUES (?,?,?,?)").bind(crypto.randomUUID(), kind, String(ref || "").slice(0, 120), String(note || "").slice(0, 300)).run().catch(() => {});
const site = env => String(env.SITE_URL || "https://rashtrix.live").replace(/\/$/, "");
const words = v => (Array.isArray(v) ? v : String(v || "").split(/[,\n]/)).map(x => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 20);
const ids = v => [...new Set((Array.isArray(v) ? v : []).map(x => String(x).slice(0, 80)).filter(Boolean))].slice(0, 40);

export const TONE_BN = { normal: "স্বাভাবিক", alert: "সতর্ক", election: "নির্বাচন", mourning: "শোক", festival: "উৎসব" };
const CHANNEL_BN = { abp: "এবিপি আনন্দ", n18: "নিউজ১৮ বাংলা" };
const chName = c => CHANNEL_BN[c.key] || c.name;

/* ---------- The owner's sheets ---------- */

export const SHEET_HOURS = { day: 11, prime: 17 };
// The sheet a moment belongs to: 11:00 to 16:59 the Day Sheet, 17:00 to 10:59 the Primetime Sheet.
export function slotOf(nowMs = Date.now()) {
  const ist = new Date(nowMs + IST), dayStart = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST, h = ist.getUTCHours();
  if (h >= 11 && h < 17) return { kind: "day", at: dayStart + 11 * 3600e3 };
  if (h >= 17) return { kind: "prime", at: dayStart + 17 * 3600e3 };
  return { kind: "prime", at: dayStart - 7 * 3600e3 };
}
const sheetKey = at => `agent:sheet:${new Date(at).toISOString()}`;
const slotLabel = kind => kind === "day" ? "দিনের শিট · সকাল ১১টা" : "প্রাইমটাইম শিট · বিকেল ৫টা";
function cleanSheet(s) {
  s = s && typeof s === "object" ? s : {};
  return { ...SHEET_DEFAULT, ...s, tone: TONES.includes(s.tone) ? s.tone : "normal", pins: ids(s.pins), drops: ids(s.drops), issues: words(s.issues), avoid: words(s.avoid) };
}
async function currentSheet(env, nowMs = Date.now()) {
  const slot = slotOf(nowMs), cur = await get(env, sheetKey(slot.at), null);
  return { slot, sheet: cur ? cleanSheet(cur) : null };
}
// The sheet in force: the current one when the owner confirmed it, else the last confirmed one.
async function settle(env, nowMs = Date.now()) {
  const { slot, sheet } = await currentSheet(env, nowMs), last = await get(env, "agent:last_confirmed", null);
  const active = sheet?.confirmed ? { ...sheet, carried: false } : { ...cleanSheet(last || SHEET_DEFAULT), confirmed: false, carried: !!last, slot: new Date(slot.at).toISOString(), kind: slot.kind };
  await put(env, SHEET_KEY, active);
  forgetAgentCfg();
  return active;
}
// Each minute: the sheet goes out at 11:00 and 17:00; reminders at 30 and 60 minutes.
async function sheetStep(env, nowMs) {
  const { slot, sheet } = await currentSheet(env, nowMs);
  if (!sheet && nowMs - slot.at < 20 * 60e3) {
    const last = cleanSheet(await get(env, "agent:last_confirmed", SHEET_DEFAULT));
    // The proposal: the tone and the issues carry on; the priority list is the desk's ranking now.
    const ranked = await rank(env, await agentCfg(env), { ...last, pins: [], drops: [] }, nowMs).catch(() => []);
    const next = cleanSheet({ tone: last.tone, issues: last.issues, avoid: last.avoid, slot: new Date(slot.at).toISOString(), kind: slot.kind, confirmed: false, reset: false });
    next.proposal = ranked.slice(0, 12).map(x => x.a.id);
    next.sentAt = new Date(nowMs).toISOString(); next.reminders = 0;
    await put(env, sheetKey(slot.at), next);
    await sendSheet(env, next, ranked, false);
    await log(env, "sheet", next.slot, `${slot.kind} sheet sent`);
    return settle(env, nowMs);
  }
  if (sheet && !sheet.confirmed && sheet.sentAt) {
    const n = sheet.reminders || 0, due = Date.parse(sheet.sentAt) + (n + 1) * 30 * 60e3;
    if (n < 2 && nowMs >= due) {
      await put(env, sheetKey(slot.at), { ...sheet, reminders: n + 1 });
      await ownerPush(env, { title: `${slotLabel(slot.kind)}: নিশ্চিত হয়নি`, body: "আপনি নিশ্চিত না করা পর্যন্ত আগের শিট চলছে।", url: "/mybrief" });
      await ownerTelegram(env, `<b>${slotLabel(slot.kind)}</b>\nএখনও নিশ্চিত হয়নি। আপনি নিশ্চিত না করা পর্যন্ত আগের শিট চলছে।`, sheetButtons(env, slot.at));
    }
  }
  return settle(env, nowMs);
}
const sheetButtons = (env, at) => [[{ text: "নিশ্চিত করুন", callback_data: `ag:ok:${at}` }, { text: "অ্যাপে বদলান", url: `${site(env)}/mybrief` }], [{ text: "ডিফল্টে ফেরান", callback_data: `ag:reset:${at}` }]];
async function sendSheet(env, sheet, ranked, again) {
  const cfg = await agentCfg(env), trend = await trendSummary(env, cfg).catch(() => ({ channels: [], gaps: [] }));
  const lines = [`<b>রাষ্ট্রিক্স · ${slotLabel(sheet.kind)}</b>${again ? " · নতুন করে" : ""}`, "", `<b>সুর:</b> ${TONE_BN[sheet.tone]}`];
  if (sheet.issues.length) lines.push(`<b>যে বিষয় সারা দিন:</b> ${esc(sheet.issues.join(", "))}`);
  lines.push("", "<b>অগ্রাধিকার (ডেস্কের প্রস্তাব)</b>");
  ranked.slice(0, 10).forEach((x, i) => lines.push(`${bn(i + 1)}. <a href="${site(env)}/article/${encodeURIComponent(x.a.slug)}">${esc(x.a.title)}</a>${x.trend.n ? ` · ${bn(x.trend.n)}টি চ্যানেলে` : ""}`));
  if (!ranked.length) lines.push("এই মুহূর্তে বড় খবর নেই।");
  for (const c of trend.channels) if (c.items.length) lines.push("", `<b>${esc(c.name)} এখন:</b> ${esc(c.items.slice(0, 3).map(x => x.title).join(" · "))}`);
  if (trend.gaps.length) lines.push("", `<b>আমাদের কাছে নেই:</b> ${esc(trend.gaps.slice(0, 3).map(g => g.title).join(" · "))}`);
  lines.push("", "নিশ্চিত করুন, অথবা অ্যাপে বদলান। নিশ্চিত না হলে আগের শিট চলবে।");
  await ownerPush(env, { title: `${slotLabel(sheet.kind)} তৈরি`, body: `সুর: ${TONE_BN[sheet.tone]}। ${ranked[0]?.a.title || ""}`, url: "/mybrief" });
  await ownerTelegram(env, lines.join("\n"), sheetButtons(env, Date.parse(sheet.slot)));
}
// The owner's changes. Any change confirms the sheet.
export async function sheetEdit(env, b, nowMs = Date.now()) {
  const { slot, sheet } = await currentSheet(env, nowMs);
  let s = sheet || cleanSheet({ ...(await get(env, "agent:last_confirmed", SHEET_DEFAULT)), slot: new Date(slot.at).toISOString(), kind: slot.kind });
  if (b.reset) s = cleanSheet({ ...SHEET_DEFAULT, slot: s.slot, kind: s.kind, proposal: s.proposal, sentAt: s.sentAt, reset: true });
  if (TONES.includes(b.tone)) s.tone = b.tone;
  const tog = (list, id, on) => on ? [...new Set([...list, id])] : list.filter(x => x !== id);
  if (b.pin) { s.pins = tog(s.pins, String(b.pin), true); s.drops = tog(s.drops, String(b.pin), false); }
  if (b.unpin) s.pins = tog(s.pins, String(b.unpin), false);
  if (b.drop) { s.drops = tog(s.drops, String(b.drop), true); s.pins = tog(s.pins, String(b.drop), false); }
  if (b.undrop) s.drops = tog(s.drops, String(b.undrop), false);
  if (b.issues !== undefined) s.issues = words(b.issues);
  if (b.avoid !== undefined) s.avoid = words(b.avoid);
  s = cleanSheet({ ...s, confirmed: true, confirmedAt: new Date(nowMs).toISOString(), reset: !!b.reset });
  await put(env, sheetKey(slot.at), s);
  await put(env, "agent:last_confirmed", { tone: s.tone, pins: s.pins, drops: s.drops, issues: s.issues, avoid: s.avoid, at: s.confirmedAt });
  await log(env, "sheet", s.slot, b.reset ? "reset to defaults" : `confirmed: ${Object.keys(b).join(", ")}`);
  return settle(env, nowMs);
}
// Telegram's buttons (src/ownerbrief.js telegramHook passes them here).
export async function agentTelegram(env, data) {
  const m = String(data || "").match(/^ag:(ok|reset):(\d+)$/); if (!m) return null;
  const { slot } = await currentSheet(env);
  if (Number(m[2]) !== slot.at) return "এই শিটের সময় পেরিয়ে গেছে।";
  await sheetEdit(env, m[1] === "reset" ? { reset: true } : {});
  return m[1] === "reset" ? "ডিফল্টে ফেরানো হল।" : "নিশ্চিত হল।";
}

/* ---------- Ranking and tiers ---------- */

async function candidates(env, nowMs) {
  const { results } = await env.DB.prepare(`SELECT a.id, a.slug, a.title, a.dek, a.category, a.kind, a.body, a.tags, a.published_at, a.alert_state,
      (SELECT COUNT(*) FROM wire_jobs j JOIN wire_items i ON i.job_id=j.id WHERE j.article_id=a.id) AS outlets
    FROM articles a WHERE a.status='published' AND a.lang='bn' AND a.pulled_at IS NULL AND a.published_at>=? AND a.published_at<=?
    ORDER BY a.published_at DESC LIMIT 120`).bind(new Date(nowMs - 12 * 3600e3).toISOString(), new Date(nowMs).toISOString()).all().catch(() => ({ results: [] }));
  return results;
}
// Every story of the last twelve hours, best first, with why.
export async function rank(env, cfg, sheet, nowMs = Date.now()) {
  const all = await candidates(env, nowMs);
  const trend = await trendScores(env, cfg, all.map(a => a.id)).catch(() => new Map());
  const pins = new Set(sheet.pins), drops = new Set(sheet.drops);
  const has = (list, text) => list.some(w => text.includes(w));
  return all.filter(a => !drops.has(a.id) && (pins.has(a.id) || !["Entertainment", "Lifestyle"].includes(a.category))).map(a => {
    const text = `${a.title} ${a.dek || ""} ${a.tags || ""}`, pri = bulletinRank(a.category, `${text} ${String(a.body || "").slice(0, 400)}`);
    const t = trend.get(a.id) || { n: 0, live: false, chans: [] }, issue = has(sheet.issues, text), avoid = has(sheet.avoid, text);
    const age = Math.max(0, (nowMs - Date.parse(a.published_at)) / 3600e3);
    const score = Math.round(Math.max(0, 8 - pri) * 2 + Math.min(5, a.outlets || 0) * 2 + (a.alert_state === "sent" ? 6 : 0) + t.n * 6 + (t.live ? 3 : 0)
      + (issue ? 15 : 0) - (avoid ? 20 : 0) + (pins.has(a.id) ? 100 : 0) - age);
    return { a, score, pri, trend: t, pinned: pins.has(a.id), issue, avoid };
  }).sort((x, y) => y.score - x.score);
}
const LEAD_MIN = 24, MAJOR_MIN = 12, IN_ROTATION_LEADS = 3;
// Each minute: new lead and major stories for the AVO engine (it voices and pictures them), paced
// across the day. The rest stay website-only or go out as headline lines.
async function chooseTiers(env, cfg, sheet, nowMs) {
  const day = istDay(nowMs), hour = istHour(nowMs);
  const used = Object.fromEntries((await env.DB.prepare("SELECT tier, COUNT(*) AS n FROM avo_stories WHERE day=? AND tier IN ('lead','major') GROUP BY tier").bind(day).all()).results.map(r => [r.tier, r.n]));
  const allowed = cap => Math.ceil(cap * Math.min(1, (hour + 2) / 24));
  const ranked = await rank(env, cfg, sheet, nowMs);
  const have = new Map((await env.DB.prepare(`SELECT article_id, tier, status FROM avo_stories WHERE published_at>=?`).bind(new Date(nowMs - 13 * 3600e3).toISOString()).all()).results.map(r => [r.article_id, r]));
  let added = 0;
  for (const x of ranked) {
    if (added >= 3) break;
    const row = have.get(x.a.id);
    // A pinned story already in rotation as major becomes a lead.
    if (row) { if (x.pinned && row.tier !== "lead" && !["deleted", "pulled"].includes(row.status)) { await env.DB.prepare("UPDATE avo_stories SET tier='lead' WHERE article_id=?").bind(x.a.id).run(); await log(env, "tier", x.a.id, "pinned: lead"); } continue; }
    let tier = null;
    if (x.pinned || (x.score >= LEAD_MIN && (used.lead || 0) < allowed(cfg.caps.lead))) tier = "lead";
    else if (x.score >= MAJOR_MIN && (used.major || 0) < allowed(cfg.caps.major)) tier = "major";
    if (!tier) continue;
    const s = avoScript(x.a);
    await env.DB.prepare("INSERT OR IGNORE INTO avo_stories (article_id,title,desk,region,score,script,status,day,published_at,origin,tier) VALUES (?,?,?,?,?,?,'new',?,?,'auto',?)")
      .bind(x.a.id, x.a.title, x.a.category, regionOf(x.a), Math.min(999, x.score), JSON.stringify(s.lines), day, x.a.published_at, tier).run();
    used[tier] = (used[tier] || 0) + 1; added++;
    await log(env, "tier", x.a.id, `${tier} (score ${x.score}${x.trend.n ? `, on ${x.trend.n} channel(s)` : ""}${x.pinned ? ", pinned" : ""}${x.issue ? ", issue" : ""})`);
  }
  // Superseded: with more than three leads in rotation, the oldest unpinned one becomes a major.
  const leads = (await env.DB.prepare("SELECT article_id FROM avo_stories WHERE tier='lead' AND status IN ('new','ready') AND published_at>=? ORDER BY published_at DESC").bind(new Date(nowMs - TIER_RULES.lead.hours * 3600e3).toISOString()).all()).results.map(r => r.article_id).filter(id => !sheet.pins.includes(id));
  for (const id of leads.slice(IN_ROTATION_LEADS)) { await env.DB.prepare("UPDATE avo_stories SET tier='major' WHERE article_id=?").bind(id).run(); await log(env, "tier", id, "superseded: major"); }
  return added;
}

/* ---------- The voice budget ---------- */

// A lead or major story that was not voiced (the budget, or the voice key) is tried again.
async function voiceAgain(env, nowMs) {
  const v = await voiceToday(env, nowMs);
  const { results } = await env.DB.prepare(`SELECT article_id, tier FROM avo_stories WHERE status='ready' AND tier IN ('lead','major') AND voice='[]' AND published_at>=? ORDER BY tier='lead' DESC, score DESC LIMIT 2`)
    .bind(new Date(nowMs - TIER_RULES.major.hours * 3600e3).toISOString()).all().catch(() => ({ results: [] }));
  for (const r of results) if (r.tier === "lead" || v.ok) await env.DB.prepare("UPDATE avo_stories SET status='new' WHERE article_id=?").bind(r.article_id).run();
}

/* ---------- Trends: ABP Ananda and News18 Bangla ---------- */

const EMBED = "@cf/baai/bge-m3";
const cos = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return x && y ? d / Math.sqrt(x * y) : 0; };
const vecOf = v => { try { return JSON.parse(v || "null"); } catch { return null; } };
async function embed(env, texts) {
  if (!env.AI || !texts.length) return [];
  const r = await env.AI.run(EMBED, { text: texts });
  return (r?.data || []).map(v => v.map(x => Math.round(x * 1e4) / 1e4));
}
async function ytChannel(env, c) {
  const key = `agent:yt:${c.key}`, have = await get(env, key, null);
  if (have?.handle === c.yt && have.uploads) return have.uploads;
  const ref = String(c.yt || "").trim(), q = /^UC[\w-]{22}$/.test(ref) ? { id: ref } : { forHandle: ref.replace(/^https?:\/\/(www\.)?youtube\.com\//, "").replace(/^@?/, "@") };
  const d = await ytCall(env, "channels", { part: "contentDetails", ...q });
  const uploads = d.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new Error(`YouTube channel not found: ${ref}`);
  await put(env, key, { handle: c.yt, uploads, at: new Date().toISOString() });
  return uploads;
}
async function watchChannel(env, c, nowMs) {
  const out = [], since = nowMs - 6 * 3600e3;
  if (c.yt && ytReady(env)) {
    const u = await ytUsage(env);
    if (u.units < u.limit * 0.9) {
      const list = await ytCall(env, "playlistItems", { part: "snippet", playlistId: await ytChannel(env, c), maxResults: "15" });
      const vids = (list.items || []).map(i => ({ id: i.snippet?.resourceId?.videoId, title: i.snippet?.title || "", at: i.snippet?.publishedAt })).filter(v => v.id && Date.parse(v.at) >= since);
      const live = new Set();
      if (vids.length) (await ytCall(env, "videos", { part: "snippet", id: vids.map(v => v.id).join(",") })).items?.forEach(v => { if (v.snippet?.liveBroadcastContent === "live") live.add(v.id); });
      for (const v of vids) out.push({ id: `${c.key}:${v.id}`, kind: live.has(v.id) ? "live" : "yt", title: v.title, at: v.at, live: live.has(v.id) ? 1 : 0 });
    }
  }
  if (/^https:\/\//.test(c.rss || "")) {
    const r = await fetch(c.rss, { headers: { "user-agent": "RashtrixDesk/1.0 (+https://rashtrix.live)" }, signal: AbortSignal.timeout(10000) });
    if (r.ok) for (const i of parseFeed(await r.text(), c.name).slice(0, 20)) if (i.publishedAt && Date.parse(i.publishedAt) >= since) out.push({ id: `${c.key}:${i.guid || i.url}`.slice(0, 300), kind: "rss", title: i.title, at: i.publishedAt, live: 0 });
  }
  return out;
}
// Every ten minutes: what the two channels are running, and the meaning of new headlines.
async function trendStep(env, cfg, nowMs) {
  const last = await get(env, "agent:trend_at", 0);
  if (nowMs - last < 10 * 60e3) return null;
  await put(env, "agent:trend_at", nowMs);
  const errors = [];
  for (const c of cfg.channels) {
    if (BLOCKED_CHANNELS.test(`${c.name} ${c.yt} ${c.rss}`)) continue;
    try {
      const items = await watchChannel(env, c, nowMs);
      await env.DB.prepare("UPDATE trend_items SET live=0 WHERE channel=?").bind(c.key).run();
      for (const x of items) await env.DB.prepare("INSERT INTO trend_items (id,channel,kind,title,at,live) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, live=excluded.live, kind=excluded.kind")
        .bind(x.id, c.key, x.kind, x.title.slice(0, 300), x.at, x.live).run();
    } catch (e) { errors.push(`${c.name}: ${e.message || e}`); }
  }
  await put(env, "agent:trend_errors", errors);
  // The meaning of the new headlines, theirs and ours.
  try {
    const theirs = (await env.DB.prepare("SELECT id, title FROM trend_items WHERE vec IS NULL ORDER BY at DESC LIMIT 40").all()).results;
    const tv = await embed(env, theirs.map(x => x.title));
    for (const [i, x] of theirs.entries()) if (tv[i]) await env.DB.prepare("UPDATE trend_items SET vec=? WHERE id=?").bind(JSON.stringify(tv[i]), x.id).run();
    const ours = (await env.DB.prepare(`SELECT a.id, a.title FROM articles a LEFT JOIN story_vecs s ON s.article_id=a.id WHERE s.article_id IS NULL AND a.status='published' AND a.lang='bn' AND a.published_at>=? ORDER BY a.published_at DESC LIMIT 40`)
      .bind(new Date(nowMs - 12 * 3600e3).toISOString()).all()).results;
    const ov = await embed(env, ours.map(x => x.title));
    for (const [i, x] of ours.entries()) if (ov[i]) await env.DB.prepare("INSERT OR REPLACE INTO story_vecs (article_id,vec) VALUES (?,?)").bind(x.id, JSON.stringify(ov[i])).run();
  } catch (e) { errors.push(`Workers AI: ${e.message || e}`); await put(env, "agent:trend_errors", errors); }
  await gapAlert(env, cfg, nowMs).catch(() => {});
  return { errors };
}
async function recentTrend(env, nowMs = Date.now(), hours = 3) {
  return (await env.DB.prepare("SELECT id, channel, kind, title, at, live, vec FROM trend_items WHERE at>=? ORDER BY at DESC LIMIT 200").bind(new Date(nowMs - hours * 3600e3).toISOString()).all()).results
    .map(r => ({ ...r, v: vecOf(r.vec) }));
}
// For each of our stories: on how many of the two channels, and whether one has it live now.
export async function trendScores(env, cfg, articleIds) {
  const out = new Map(); if (!articleIds.length) return out;
  const items = (await recentTrend(env)).filter(x => x.v);
  if (!items.length) return out;
  const vecs = [];
  for (let i = 0; i < articleIds.length; i += 90) vecs.push(...(await env.DB.prepare(`SELECT article_id, vec FROM story_vecs WHERE article_id IN (${articleIds.slice(i, i + 90).map(() => "?").join(",")})`).bind(...articleIds.slice(i, i + 90)).all()).results);
  for (const r of vecs) {
    const v = vecOf(r.vec); if (!v) continue;
    const chans = new Set(); let live = false;
    for (const x of items) if (cos(v, x.v) >= cfg.match) { chans.add(x.channel); if (x.live) live = true; }
    if (chans.size) out.set(r.article_id, { n: chans.size, live, chans: [...chans] });
  }
  return out;
}
// What the channels run now, and the stories both carry that we do not have (owner's eyes only).
export async function trendSummary(env, cfg, nowMs = Date.now()) {
  const items = await recentTrend(env, nowMs);
  const channels = cfg.channels.map(c => ({ key: c.key, name: chName(c), items: items.filter(x => x.channel === c.key).slice(0, 6).map(x => ({ title: x.title, at: x.at, live: !!x.live, kind: x.kind })) }));
  const ours = (await env.DB.prepare(`SELECT s.vec FROM story_vecs s JOIN articles a ON a.id=s.article_id WHERE a.published_at>=?`).bind(new Date(nowMs - 12 * 3600e3).toISOString()).all()).results.map(r => vecOf(r.vec)).filter(Boolean);
  const [a, b] = cfg.channels.map(c => items.filter(x => x.channel === c.key && x.v));
  const gaps = [];
  for (const x of a || []) {
    const twin = (b || []).find(y => cos(x.v, y.v) >= cfg.match);
    if (!twin || ours.some(v => cos(v, x.v) >= cfg.match) || gaps.some(g => cos(g.v, x.v) >= cfg.match)) continue;
    gaps.push({ id: x.id, title: x.title, at: x.at, live: !!(x.live || twin.live), v: x.v });
  }
  return { channels, gaps: gaps.slice(0, 6).map(({ v, ...g }) => g) };
}
// A story both channels carry and we do not: the owner hears once, at most every 30 minutes.
async function gapAlert(env, cfg, nowMs) {
  const st = await get(env, "agent:gaps", { sent: [], last: 0 });
  if (nowMs - (st.last || 0) < 30 * 60e3) return;
  const g = (await trendSummary(env, cfg, nowMs)).gaps.find(x => !st.sent.includes(x.id));
  if (!g) return;
  await put(env, "agent:gaps", { sent: [g.id, ...st.sent].slice(0, 200), last: nowMs });
  await ownerPush(env, { title: "দুই চ্যানেলেই চলছে, আমাদের কাছে নেই", body: g.title, url: "/mybrief" });
  await log(env, "gap", g.id, g.title);
}

/* ---------- The minute cron ---------- */

export async function agentStep(env, nowMs = Date.now()) {
  const cfg = await agentCfg(env);
  if (!cfg.on) return { off: true };
  const step = async (name, fn) => { try { return await fn(); } catch (e) { console.error(`agent ${name} failed:`, e?.stack || e); return null; } };
  // (once: Telegram's buttons need the webhook to pass button presses too)
  await step("telegram", async () => {
    if (!env.TELEGRAM_BOT_TOKEN || (await get(env, "tg:hook_v", 0)) >= 2) return;
    const origin = env.SITE_URL || (await env.DB.prepare("SELECT value FROM settings WHERE key='site_origin'").first())?.value;
    if (origin && await telegramRefreshHook(env, String(origin).replace(/\/$/, ""))) await put(env, "tg:hook_v", 2);
  });
  const sheet = await step("sheet", () => sheetStep(env, nowMs)) || await activeSheet(env);
  await step("trends", () => trendStep(env, cfg, nowMs));
  const added = await step("tiers", () => chooseTiers(env, cfg, sheet, nowMs));
  await step("voice", () => voiceAgain(env, nowMs));
  await step("housekeeping", async () => {
    if (new Date(nowMs).getUTCMinutes() !== 7) return;
    await env.DB.batch([env.DB.prepare("DELETE FROM trend_items WHERE at < ?").bind(new Date(nowMs - 24 * 3600e3).toISOString()),
      env.DB.prepare("DELETE FROM story_vecs WHERE at < datetime('now','-2 days')"), env.DB.prepare("DELETE FROM agent_log WHERE at < datetime('now','-30 days')")]);
  });
  return { added };
}

/* ---------- What the owner's page shows, and the owner's settings ---------- */

export async function agentState(env, nowMs = Date.now()) {
  const cfg = await agentCfg(env), { slot, sheet } = await currentSheet(env, nowMs), active = await activeSheet(env);
  const ranked = (await rank(env, cfg, { ...active, drops: [] }, nowMs).catch(() => [])).slice(0, 25);
  const tiers = new Map((await env.DB.prepare("SELECT article_id, tier, status FROM avo_stories WHERE published_at>=?").bind(new Date(nowMs - 13 * 3600e3).toISOString()).all()).results.map(r => [r.article_id, r]));
  const today = Object.fromEntries((await env.DB.prepare("SELECT tier, COUNT(*) AS n FROM avo_stories WHERE day=? AND tier IN ('lead','major') GROUP BY tier").bind(istDay(nowMs)).all()).results.map(r => [r.tier, r.n]));
  // Held by the media gate: stories in their rotation window without voice or pictures.
  const { results: rows } = await env.DB.prepare(`SELECT * FROM avo_stories WHERE status IN ('new','ready') AND ((tier='lead' AND published_at>=?) OR (COALESCE(tier,'')<>'lead' AND published_at>=?)) ORDER BY published_at DESC LIMIT 60`)
    .bind(new Date(nowMs - TIER_RULES.lead.hours * 3600e3).toISOString(), new Date(nowMs - TIER_RULES.major.hours * 3600e3).toISOString()).all();
  const held = rows.map(r => ({ r, x: screenStory(r) })).map(({ r, x }) => ({ id: x.id, title: x.title, tier: r.tier || "", status: r.status, lacks: r.status === "new" ? ["being prepared"] : avoLacks(x) })).filter(h => h.lacks.length);
  const log = (await env.DB.prepare("SELECT at, kind, ref, note FROM agent_log ORDER BY at DESC LIMIT 25").all()).results;
  return {
    cfg: { on: cfg.on, caps: cfg.caps, channels: cfg.channels, match: cfg.match }, tones: TONES, toneBn: TONE_BN,
    slot: { kind: slot.kind, at: new Date(slot.at).toISOString(), label: slotLabel(slot.kind) }, sheet, active,
    ranked: ranked.map(x => ({ id: x.a.id, slug: x.a.slug, title: x.a.title, at: x.a.published_at, score: x.score, trend: x.trend, pinned: x.pinned, dropped: active.drops.includes(x.a.id), issue: x.issue, tier: tiers.get(x.a.id)?.tier || "" })),
    today: { lead: today.lead || 0, major: today.major || 0 }, held,
    trend: cfg.on ? await trendSummary(env, cfg, nowMs).catch(() => ({ channels: [], gaps: [] })) : { channels: [], gaps: [] },
    trendErrors: await get(env, "agent:trend_errors", []), voice: await voiceToday(env, nowMs), log,
    keys: { youtube: ytReady(env), ai: !!env.AI, voice: !!env.GOOGLE_TTS_API_KEY, telegram: !!env.TELEGRAM_BOT_TOKEN }
  };
}
export async function saveAgentCfg(env, b) {
  const cur = await agentCfg(env), next = { ...cur };
  if (b.on !== undefined) next.on = !!b.on;
  if (b.caps && typeof b.caps === "object") for (const k of ["lead", "major", "brief"]) { const n = Math.round(Number(b.caps[k])); if (Number.isFinite(n)) next.caps[k] = Math.max(0, Math.min(k === "brief" ? 40 : 30, n)); }
  if (Array.isArray(b.channels)) {
    const chans = b.channels.slice(0, 2).map((c, i) => ({ key: ["abp", "n18"][i], name: String(c?.name || AGENT_DEFAULT.channels[i].name).trim().slice(0, 40), yt: String(c?.yt || "").trim().slice(0, 120), rss: /^https:\/\//.test(String(c?.rss || "").trim()) ? String(c.rss).trim().slice(0, 300) : "" }));
    if (chans.some(c => BLOCKED_CHANNELS.test(`${c.name} ${c.yt} ${c.rss}`))) throw new Error("Republic Bangla and Calcutta News are never followed.");
    next.channels = chans;
  }
  if (b.match !== undefined) { const m = Number(b.match); if (m > 0.5 && m < 1) next.match = m; }
  await put(env, AGENT_KEY, { on: next.on, caps: next.caps, channels: next.channels, match: next.match });
  forgetAgentCfg();
  if (b.on !== undefined) await log(env, "settings", "", next.on ? "agent on" : "agent off");
  return agentCfg(env);
}
