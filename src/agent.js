// The Producer Agent, step 1: the rules core (the Producer Agent brief). It needs no AI judgment:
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
//
// Steps 2 to 5 (the producer):
// - Judgment (src/agentai.js): every 20 minutes on Mistral's free plan (every 10 on Claude Haiku,
//   the Lean switch) it reads the top published headlines with the owner's sheet and the charter,
//   proposes a tier for each and flags what the owner must decide. Without AI it runs on rules.
// - The approval queue: legal risk, communal violence, unconfirmed news, outside the charter, a
//   claim in our own voice, election rules or low confidence. The story is held (not aired) until
//   the owner answers on Telegram, in the app or in the control room. No answer: it stays held.
// - Autonomy: advise (suggests only), approve (each new lead waits for a yes), do (acts and tells).
// - The file-photo library: the team's own photos of the regular faces and places, added to a
//   story that has too few pictures. Video first: Raisina Wire's own YouTube videos fill :05 and :20
//   of each half-hour wheel (the Live Rundown), matched to the stories on air.
// - Shift reports on Telegram at 08:00, 14:00, 20:00 and 23:00. The kill switch on the owner's
//   page, the control room panel (agent.html) and Companion.
// - Raisina Wire: its public stories are read every 15 minutes to keep one story plan for the two
//   brands (what it leads with that Raisina Wire has not got). Nothing is written to Raisina Wire.
// - The cost meter: Claude Haiku's spend this month against the owner's budget, alerts at 80% and
//   100%; at 100% the agent steps down to Mistral until the next month.
import { AGENT_KEY, SHEET_KEY, AGENT_DEFAULT, BLOCKED_CHANNELS, TONES, SHEET_DEFAULT, TIER_RULES, MODES, BRAINS, agentCfg, activeSheet, forgetAgentCfg, avoLacks, agentLive, agentSwitch } from "./agentgate.js";
import { videoCutoffIso } from "./freshness.js";
import { think, brainOrder, brainState, budgetAlerts } from "./agentai.js";
import { getCharter, charterPrompt } from "./charter.js";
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
const site = env => String(env.SITE_URL || "https://raisinawire.calibrex.org").replace(/\/$/, "");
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
  active.holds = await heldIds(env).catch(() => []);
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
  const lines = [`<b>Raisina Wire · ${slotLabel(sheet.kind)}</b>${again ? " · নতুন করে" : ""}`, "", `<b>সুর:</b> ${TONE_BN[sheet.tone]}`];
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
  const q = String(data || "").match(/^ag:(y|n):([\w-]{8,40})$/);
  if (q) { const a = await answerAsk(env, q[2], q[1] === "y", "telegram"); return a === "stale" ? "এক ঘণ্টার বেশি পুরনো। ব্রেকিং যায়নি।" : a ? (q[1] === "y" ? "অনুমতি দেওয়া হল।" : "আটকে রাখা হল।") : "এই প্রশ্নের উত্তর আগেই দেওয়া হয়েছে।"; }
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
export async function rank(env, cfg, sheet, nowMs = Date.now(), { noAi = false } = {}) {
  const all = await candidates(env, nowMs);
  const trend = await trendScores(env, cfg, all.map(a => a.id)).catch(() => new Map());
  // The producer's judgment of the last 90 minutes (step 2), and what waits for the owner.
  const ai = noAi ? null : await get(env, "agent:ai", null), fresh = ai && nowMs - Date.parse(ai.at) < 90 * 60e3 ? ai.picks || {} : {};
  const held = new Set(sheet.holds || []);
  const pins = new Set(sheet.pins), drops = new Set(sheet.drops);
  const has = (list, text) => list.some(w => text.includes(w));
  return all.filter(a => !drops.has(a.id) && (pins.has(a.id) || !["Entertainment", "Lifestyle"].includes(a.category))).map(a => {
    const text = `${a.title} ${a.dek || ""} ${a.tags || ""}`, pri = bulletinRank(a.category, `${text} ${String(a.body || "").slice(0, 400)}`);
    const t = trend.get(a.id) || { n: 0, live: false, chans: [] }, issue = has(sheet.issues, text), avoid = has(sheet.avoid, text);
    const age = Math.max(0, (nowMs - Date.parse(a.published_at)) / 3600e3);
    const score = Math.round(Math.max(0, 8 - pri) * 2 + Math.min(5, a.outlets || 0) * 2 + (a.alert_state === "sent" ? 6 : 0) + t.n * 6 + (t.live ? 3 : 0)
      + (issue ? 15 : 0) - (avoid ? 20 : 0) + (pins.has(a.id) ? 100 : 0) - age + (AI_BONUS[fresh[a.id]?.tier] || 0));
    return { a, score, pri, trend: t, pinned: pins.has(a.id), issue, avoid, ai: fresh[a.id] || null, held: held.has(a.id) };
  }).sort((x, y) => y.score - x.score);
}
const LEAD_MIN = 24, MAJOR_MIN = 12, IN_ROTATION_LEADS = 3;
const AI_BONUS = { lead: 20, major: 10, brief: 0, skip: -15 };
// Each minute: new lead and major stories for the AVO engine (it voices and pictures them), paced
// across the day. The rest stay website-only or go out as headline lines.
async function chooseTiers(env, cfg, sheet, nowMs) {
  const day = istDay(nowMs), hour = istHour(nowMs);
  const used = Object.fromEntries((await env.DB.prepare("SELECT tier, COUNT(*) AS n FROM avo_stories WHERE day=? AND tier IN ('lead','major') GROUP BY tier").bind(day).all()).results.map(r => [r.tier, r.n]));
  // (a bigger Major limit for today, when the owner said yes to the agent's question)
  const more = (await env.DB.prepare("SELECT status FROM agent_asks WHERE kind='caps' AND ref=?").bind(`major:${day}`).first().catch(() => null))?.status === "yes" ? 4 : 0;
  const caps = { ...cfg.caps, major: cfg.caps.major + more };
  const allowed = cap => Math.ceil(cap * Math.min(1, (hour + 2) / 24));
  const ranked = await rank(env, cfg, sheet, nowMs);
  const asked = new Map((await env.DB.prepare("SELECT ref, status FROM agent_asks WHERE kind='lead' AND at>=datetime('now','-1 day')").all().catch(() => ({ results: [] }))).results.map(r => [r.ref, r.status]));
  const advised = new Set(cfg.mode === "advise" ? await get(env, "agent:advised", []) : []);
  // (one lead question at a time: the next waits until this one is answered or lapses)
  let openLead = cfg.mode === "approve" ? (await env.DB.prepare("SELECT COUNT(*) AS n FROM agent_asks WHERE kind='lead' AND status='open' AND json_extract(data,'$.same') IS NULL").first().catch(() => null))?.n || 0 : 0;
  const have = new Map((await env.DB.prepare(`SELECT article_id, tier, status FROM avo_stories WHERE published_at>=?`).bind(new Date(nowMs - 13 * 3600e3).toISOString()).all()).results.map(r => [r.article_id, r]));
  let added = 0, askedNow = 0;
  for (const x of ranked) {
    if (added >= 3) break;
    const row = have.get(x.a.id);
    // A pinned story already in rotation as major becomes a lead.
    if (row) {
      const live = !["deleted", "pulled"].includes(row.status);
      if (x.pinned && row.tier !== "lead" && live) { await env.DB.prepare("UPDATE avo_stories SET tier='lead' WHERE article_id=?").bind(x.a.id).run(); await log(env, "tier", x.a.id, "pinned: lead"); }
      // (approve: it aired as major while the owner decided; the owner's yes makes it a lead)
      else if (cfg.mode === "approve" && row.tier === "major" && live && asked.get(x.a.id) === "yes") { await env.DB.prepare("UPDATE avo_stories SET tier='lead' WHERE article_id=?").bind(x.a.id).run(); await log(env, "tier", x.a.id, "owner said yes: lead"); }
      continue;
    }
    if (x.held) continue;
    let tier = null;
    if (x.pinned || (x.score >= LEAD_MIN && (used.lead || 0) < allowed(caps.lead))) tier = "lead";
    else if (x.score >= MAJOR_MIN && (used.major || 0) < allowed(caps.major)) tier = "major";
    if (!tier) continue;
    // Advise only: the agent says what it would do, and does nothing.
    if (cfg.mode === "advise") {
      if (!advised.has(x.a.id)) { advised.add(x.a.id); await log(env, "advice", x.a.id, `would make it ${tier} (score ${x.score})${x.ai?.why ? `: ${x.ai.why}` : ""}`); }
      continue;
    }
    // Do with approval: a new lead needs the owner's yes (the owner's own pins do not). Until then,
    // and after a no or no answer, it airs as a major story; a yes makes it a lead (above).
    if (cfg.mode === "approve" && tier === "lead" && !x.pinned) {
      const st = asked.get(x.a.id);
      if (st !== "yes") {
        if (!st && !askedNow && !openLead) { askedNow++; if (await raiseAsk(env, cfg, { kind: "lead", ref: x.a.id, title: x.a.title, why: `স্কোর ${bn(x.score)}${x.ai?.why ? `। ${x.ai.why}` : ""}। উত্তর না আসা পর্যন্ত বড় খবর হিসেবে চলবে।` })) openLead++; }
        if ((used.major || 0) >= allowed(caps.major)) continue;
        tier = "major";
      }
    }
    const s = avoScript(x.a);
    await env.DB.prepare("INSERT OR IGNORE INTO avo_stories (article_id,title,desk,region,score,script,status,day,published_at,origin,tier) VALUES (?,?,?,?,?,?,'new',?,?,'auto',?)")
      .bind(x.a.id, x.a.title, x.a.category, regionOf(x.a), Math.min(999, x.score), JSON.stringify(s.lines), day, x.a.published_at, tier).run();
    used[tier] = (used[tier] || 0) + 1; added++;
    await log(env, "tier", x.a.id, `${tier} (score ${x.score}${x.trend.n ? `, on ${x.trend.n} channel(s)` : ""}${x.pinned ? ", pinned" : ""}${x.issue ? ", issue" : ""})`);
  }
  if (cfg.mode === "advise") await put(env, "agent:advised", [...advised].slice(-300));
  // A big news day: the Major limit is spent and strong stories wait. The agent asks before raising it.
  if (cfg.mode !== "advise" && (used.major || 0) >= caps.major && !more) {
    const waiting = ranked.filter(x => !have.has(x.a.id) && !x.held && x.score >= MAJOR_MIN + 8);
    if (waiting.length >= 3) await raiseAsk(env, cfg, { kind: "caps", ref: `major:${day}`, title: `আজ বড় খবরের সীমা (${bn(caps.major)}) শেষ`, why: `আরও ${bn(waiting.length)}টি জোরালো খবর অপেক্ষায়: ${waiting.slice(0, 3).map(x => x.a.title).join(" · ")}। সীমা ৪টি বাড়াব?` });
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
    const r = await fetch(c.rss, { headers: { "user-agent": "Raisina WireDesk/1.0 (+https://raisinawire.calibrex.org)" }, signal: AbortSignal.timeout(10000) });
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
  await step("judgment", () => aiStep(env, cfg, sheet, nowMs));
  await step("rules flags", () => rulesFlags(env, cfg, sheet, nowMs));
  const added = await step("tiers", () => chooseTiers(env, cfg, sheet, nowMs));
  await step("voice", () => voiceAgain(env, nowMs));
  await step("asks", () => askStep(env, cfg, nowMs));
  await step("file photos", () => photoStep(env, nowMs));
  await step("wheels", () => wheelStep(env, cfg, nowMs));
  await step("raisina wire", () => rwStep(env, cfg, nowMs));
  await step("report", () => reportStep(env, cfg, nowMs));
  await step("cost meter", async () => {
    const a = await budgetAlerts(env, cfg, nowMs); if (!a) return;
    const msg = a.level === "100" ? `Claude Haiku-র এ মাসের বাজেট ($${a.budget}) শেষ। মাসের বাকি দিন এজেন্ট Mistral-এ চলবে।` : `Claude Haiku-র খরচ এ মাসে $${a.cost.toFixed(2)}, বাজেটের ৮০ শতাংশ ($${a.budget})।`;
    await ownerPush(env, { title: "অ্যামির খরচ", body: msg, url: "/agent.html" }); await ownerTelegram(env, `<b>অ্যামির খরচ</b>\n${msg}`); await log(env, "cost", "", `${a.level}%: $${a.cost}`);
  });
  await step("housekeeping", async () => {
    if (new Date(nowMs).getUTCMinutes() !== 7) return;
    await env.DB.batch([env.DB.prepare("DELETE FROM trend_items WHERE at < ?").bind(new Date(nowMs - 24 * 3600e3).toISOString()),
      env.DB.prepare("DELETE FROM story_vecs WHERE at < datetime('now','-2 days')"), env.DB.prepare("DELETE FROM agent_log WHERE at < datetime('now','-30 days')"),
      env.DB.prepare("DELETE FROM agent_asks WHERE at < datetime('now','-14 days')")]);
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
  const asks = (await env.DB.prepare("SELECT * FROM agent_asks WHERE (status='open' AND json_extract(data,'$.same') IS NULL) OR (status<>'open' AND at>=datetime('now','-1 day') AND answered_by NOT LIKE 'same story%') ORDER BY status='open' DESC, at DESC LIMIT 30").all()).results
    .map(r => ({ id: r.id, at: r.at, kind: r.kind, kindBn: ASK_BN[r.kind] || r.kind, ref: r.ref, title: r.title, why: r.why, source: r.source, status: r.status, answeredAt: r.answered_at, answeredBy: r.answered_by,
      note: FLAG_KINDS.includes(r.kind) && !HOLD_KINDS.includes(r.kind) }));
  const ai = await get(env, "agent:ai", null), rw = await get(env, "agent:rw", null);
  return {
    cfg: { on: cfg.on, caps: cfg.caps, channels: cfg.channels, match: cfg.match, mode: cfg.mode, brain: cfg.brain, budget: cfg.budget, wait: cfg.wait, videos: cfg.videos, breaking: cfg.breaking, rw: cfg.rw }, tones: TONES, toneBn: TONE_BN, modes: MODES, brains: BRAINS,
    brain: await brainState(env, cfg, nowMs), ai: ai ? { at: ai.at, brain: ai.brain, note: ai.note || "", n: ai.n || 0, error: ai.error || "" } : null, asks,
    rw: rw ? { at: rw.at, error: rw.error || "", lead: (rw.items || []).slice(0, 8), missing: await rwMissing(env, cfg, rw).catch(() => []), push: rw.push || null, link: !!env.RW_AGENT_TOKEN } : { link: !!env.RW_AGENT_TOKEN },
    photos: (await env.DB.prepare("SELECT COUNT(*) AS n FROM agent_photos").first().catch(() => null))?.n || 0,
    slot: { kind: slot.kind, at: new Date(slot.at).toISOString(), label: slotLabel(slot.kind) }, sheet, active,
    ranked: ranked.map(x => ({ id: x.a.id, slug: x.a.slug, title: x.a.title, at: x.a.published_at, score: x.score, trend: x.trend, pinned: x.pinned, dropped: active.drops.includes(x.a.id), issue: x.issue, tier: tiers.get(x.a.id)?.tier || "", ai: x.ai, held: x.held })),
    today: { lead: today.lead || 0, major: today.major || 0 }, held,
    trend: cfg.on ? await trendSummary(env, cfg, nowMs).catch(() => ({ channels: [], gaps: [] })) : { channels: [], gaps: [] },
    trendErrors: await get(env, "agent:trend_errors", []), voice: await voiceToday(env, nowMs), log,
    keys: { youtube: ytReady(env), ai: !!env.AI, voice: !!env.GOOGLE_TTS_API_KEY, telegram: !!env.TELEGRAM_BOT_TOKEN, mistral: !!env.MISTRAL_API_KEY, anthropic: !!env.ANTHROPIC_API_KEY }
  };
}
export async function saveAgentCfg(env, b) {
  const cur = await agentCfg(env), next = { ...cur, caps: { ...cur.caps }, wait: { ...cur.wait }, rw: { ...cur.rw } };
  if (b.on !== undefined) next.on = !!b.on;
  if (MODES.includes(b.mode)) next.mode = b.mode;
  if (BRAINS.includes(b.brain)) next.brain = b.brain;
  if (b.budget !== undefined) { const n = Number(b.budget); if (Number.isFinite(n) && n >= 0) next.budget = Math.min(500, Math.round(n * 100) / 100); }
  if (b.wait && typeof b.wait === "object") for (const k of ["unconfirmed", "other"]) { const n = Math.round(Number(b.wait[k])); if (Number.isFinite(n)) next.wait[k] = Math.max(5, Math.min(720, n)); }
  if (b.videos !== undefined) next.videos = !!b.videos;
  if (["ask", "off"].includes(b.breaking)) next.breaking = b.breaking;
  if (b.rw && typeof b.rw === "object") { if (b.rw.on !== undefined) next.rw.on = !!b.rw.on; if (/^https:\/\/[\w.-]+(:\d+)?\/?$/.test(String(b.rw.url || ""))) next.rw.url = String(b.rw.url).replace(/\/$/, ""); }
  if (b.caps && typeof b.caps === "object") for (const k of ["lead", "major", "brief"]) { const n = Math.round(Number(b.caps[k])); if (Number.isFinite(n)) next.caps[k] = Math.max(0, Math.min(k === "brief" ? 40 : 30, n)); }
  if (Array.isArray(b.channels)) {
    const chans = b.channels.slice(0, 2).map((c, i) => ({ key: ["abp", "n18"][i], name: String(c?.name || AGENT_DEFAULT.channels[i].name).trim().slice(0, 40), yt: String(c?.yt || "").trim().slice(0, 120), rss: /^https:\/\//.test(String(c?.rss || "").trim()) ? String(c.rss).trim().slice(0, 300) : "" }));
    if (chans.some(c => BLOCKED_CHANNELS.test(`${c.name} ${c.yt} ${c.rss}`))) throw new Error("Republic Bangla and Calcutta News are never followed.");
    next.channels = chans;
  }
  if (b.match !== undefined) { const m = Number(b.match); if (m > 0.5 && m < 1) next.match = m; }
  await put(env, AGENT_KEY, { on: next.on, caps: next.caps, channels: next.channels, match: next.match, mode: next.mode, brain: next.brain, budget: next.budget, wait: next.wait, videos: next.videos, breaking: next.breaking, rw: next.rw });
  forgetAgentCfg();
  if (b.on !== undefined) await log(env, "settings", "", next.on ? "agent on" : "agent off");
  if (b.mode !== undefined || b.brain !== undefined) await log(env, "settings", "", `mode ${next.mode}, brain ${next.brain}`);
  return agentCfg(env);
}

/* ---------- Step 3: the owner's approval queue ---------- */

const FLAG_KINDS = ["legal", "communal", "unconfirmed", "charter", "claim", "election", "doubt"];
// Verified news is never stopped. Only these two hold a story off air until the owner answers:
// communal violence, and a story that rests on a rumour or social media. Every other flag is a
// note: the story airs, the owner is told, and the owner's no takes it off air. (The wire desk
// already never names victims of sexual offences or minors: src/wiredesk.js, rule 5.)
export const HOLD_KINDS = ["communal", "unconfirmed"];
const HOLD_SQL = `kind IN (${HOLD_KINDS.map(k => `'${k}'`).join(",")})`;
export const ASK_BN = { breaking: "ব্রেকিং", legal: "আইনি ঝুঁকি", communal: "সাম্প্রদায়িক", unconfirmed: "নিশ্চিত নয়", charter: "চার্টারের বাইরে", claim: "দাবি নিজেদের গলায়", election: "নির্বাচনী বিধি", doubt: "এজেন্ট নিশ্চিত নয়", caps: "সীমা বাড়ানো", lead: "প্রধান খবর" };
// Stories held off air: a holding question not answered yet, or any flag answered no. (A lead
// question only decides the tier; it holds nothing.)
const HELD_WHERE = `ref<>'' AND kind IN (${FLAG_KINDS.map(k => `'${k}'`).join(",")}) AND (status='no' OR (status='open' AND ${HOLD_SQL}))`;
async function heldIds(env) {
  const { results } = await env.DB.prepare(`SELECT ref FROM agent_asks WHERE ${HELD_WHERE}`).all();
  return [...new Set(results.map(r => r.ref))];
}
// One question per event. A new version of a story the owner is already being asked about joins
// that question quietly (the owner's answer settles both). One the owner already answered takes
// the same answer, but only when the two are very close (a wrong yes could air a risky story).
// The thresholds come from the stories' bge-m3 vectors: the same event 0.65 to 0.8, different
// events up to about 0.6.
const STORY_KINDS = [...FLAG_KINDS, "lead"];
const SAME_JOIN = 0.65, SAME_ANSWER = 0.75;
// At most this many question messages on Telegram an hour (a breaking always goes); the rest
// wait on /mybrief and go out as the hour allows.
const ASKS_PER_HOUR = 4;
async function vecFor(env, id, title) {
  const v = vecOf((await env.DB.prepare("SELECT vec FROM story_vecs WHERE article_id=?").bind(id).first())?.vec);
  if (v) return v;
  const [n] = await embed(env, [title]).catch(() => []);
  if (n) await env.DB.prepare("INSERT OR REPLACE INTO story_vecs (article_id,vec) VALUES (?,?)").bind(id, JSON.stringify(n)).run();
  return n || null;
}
async function sameEvent(env, kind, ref, title) {
  if (!STORY_KINDS.includes(kind) || !ref || String(ref).includes(":")) return null;
  const v = await vecFor(env, String(ref), title).catch(() => null);
  if (!v) return null;
  const { results } = await env.DB.prepare("SELECT a.id, a.status, a.answered_by, a.data, s.vec FROM agent_asks a JOIN story_vecs s ON s.article_id=a.ref WHERE a.kind=? AND a.ref<>? AND a.at>=datetime('now','-1 day') ORDER BY a.at DESC LIMIT 80").bind(kind, String(ref)).all();
  let best = null;
  for (const r of results) {
    if (r.status !== "open" && /^lapsed/.test(r.answered_by || "")) continue;
    const c = cos(v, vecOf(r.vec) || []);
    if (c >= SAME_JOIN && (!best || c > best.c)) best = { ...r, c };
  }
  if (!best || (best.status !== "open" && best.c < SAME_ANSWER)) return null;
  let root = best.id; try { root = JSON.parse(best.data || "{}").same || best.id; } catch { /* the row itself */ }
  return { same: root, status: best.status };
}
async function sentLastHour(env, nowMs = Date.now()) {
  return (await env.DB.prepare("SELECT COUNT(*) AS n FROM agent_asks WHERE alerted_at>=?").bind(new Date(nowMs - 3600e3).toISOString()).first())?.n || 0;
}
async function raiseAsk(env, cfg, { kind, ref = "", title = "", why = "", source = "rules", data = {} }) {
  const id = crypto.randomUUID(), same = await sameEvent(env, kind, ref, title).catch(() => null);
  const r = await env.DB.prepare("INSERT OR IGNORE INTO agent_asks (id,kind,ref,title,why,source,data) VALUES (?,?,?,?,?,?,?)").bind(id, kind, String(ref).slice(0, 80), String(title).slice(0, 300), String(why).slice(0, 600), source, JSON.stringify(same ? { ...data, same: same.same } : data || {})).run();
  if (!r.meta?.changes) return null;
  if (same) {
    // (no message: it follows the question about the same event)
    if (same.status !== "open") await env.DB.prepare("UPDATE agent_asks SET status=?, answered_at=?, answered_by='same story as an answered question' WHERE id=?").bind(same.status, new Date().toISOString(), id).run();
    else await env.DB.prepare("UPDATE agent_asks SET alerts=9 WHERE id=?").bind(id).run();
    await log(env, "ask", ref, `${kind}: ${title} (same story: ${same.status === "open" ? "waits with it" : same.status})`);
  } else {
    await log(env, "ask", ref, `${kind}: ${title}`);
    if (kind === "breaking" || await sentLastHour(env) < ASKS_PER_HOUR) {
      await sendAsk(env, cfg, { id, kind, ref, title, why });
      await env.DB.prepare("UPDATE agent_asks SET alerted_at=?, alerts=1 WHERE id=?").bind(new Date().toISOString(), id).run();
    }
  }
  if (HOLD_KINDS.includes(kind)) await settle(env);
  return id;
}
// The questions that joined another (same event) take its answer, or its lapse.
async function syncSame(env, nowMs = Date.now()) {
  // (inside the brackets a bare column is the earlier question's; agent_asks is the one that follows)
  const root = "(SELECT %s FROM agent_asks r WHERE r.id=json_extract(agent_asks.data,'$.same'))";
  await env.DB.prepare(`UPDATE agent_asks SET status=${root.replace("%s", "status")}, answered_at=?,
    answered_by=${root.replace("%s", "CASE WHEN answered_by LIKE 'lapsed%' THEN answered_by ELSE substr('same story: ' || answered_by, 1, 80) END")}
    WHERE status='open' AND json_extract(data,'$.same') IS NOT NULL AND ${root.replace("%s", "status")}<>'open'`).bind(new Date(nowMs).toISOString()).run();
}
async function sendAsk(env, cfg, a, again = false) {
  const head = `${again ? "আবার মনে করাচ্ছি · " : ""}${ASK_BN[a.kind] || a.kind}`;
  // (a note: the story is on air; the owner may take it off)
  const note = FLAG_KINDS.includes(a.kind) && !HOLD_KINDS.includes(a.kind);
  const tail = HOLD_KINDS.includes(a.kind) ? "\nউত্তর না পাওয়া পর্যন্ত খবরটি সম্প্রচারে যাবে না।" : note ? "\nখবরটি সম্প্রচারে চলছে। আপত্তি থাকলে সরিয়ে নিন।" : "";
  const kindWord = note ? "অ্যামির নোট" : "অ্যামির প্রশ্ন";
  await ownerPush(env, { title: `${kindWord}: ${head}`, body: a.title, url: "/mybrief" });
  await ownerTelegram(env, `<b>${kindWord} · ${esc(head)}</b>\n${esc(a.title)}\n${esc(a.why)}${tail}`,
    [[{ text: a.kind === "caps" ? "হ্যাঁ, বাড়াও" : a.kind === "breaking" ? "হ্যাঁ, এখনই চালাও" : note ? "ঠিক আছে, চলুক" : "হ্যাঁ, চালাও", callback_data: `ag:y:${a.id}` },
      { text: a.kind === "caps" ? "না" : note ? "সম্প্রচার থেকে সরাও" : "না, আটকে রাখো", callback_data: `ag:n:${a.id}` }], [{ text: "অ্যাপে দেখুন", url: `${site(env)}/mybrief` }]]);
}
export async function answerAsk(env, id, yes, by = "") {
  const r = await env.DB.prepare("UPDATE agent_asks SET status=?, answered_at=?, answered_by=? WHERE id=? AND status='open'").bind(yes ? "yes" : "no", new Date().toISOString(), String(by).slice(0, 80), String(id)).run();
  if (!r.meta?.changes) return false;
  await syncSame(env).catch(() => {});
  const a = await env.DB.prepare("SELECT kind, ref, title, at, data FROM agent_asks WHERE id=?").bind(String(id)).first();
  await log(env, "answer", a?.ref, `${yes ? "yes" : "no"} (${a?.kind}): ${a?.title || ""}`);
  // A breaking approved goes out now (src/worker.js gives the sender), unless it is over an hour old.
  if (a?.kind === "breaking" && yes) {
    let d = {}; try { d = JSON.parse(a.data || "{}"); } catch { /* none */ }
    if (Date.now() - Date.parse(d.at || `${a.at}Z`) > BREAK_STALE) { await env.DB.prepare("UPDATE agent_asks SET status='no', answered_by=? WHERE id=?").bind(`lapsed (yes came after an hour: ${String(by).slice(0, 40)})`, String(id)).run(); await log(env, "breaking", a.ref, "approved too late: not sent"); return "stale"; }
    if (breakingSender) await breakingSender(env, d, by);
  }
  await settle(env);
  return true;
}
// Each minute: questions held back by the hourly limit go out; a flagged story's question is
// raised once more after the owner's wait (10 minutes for unconfirmed news, an hour otherwise).
// Unanswered, a question lapses: a lead question in 30 minutes (the story stays major), the day's
// limit question with the day, a note in two hours (the story stays on air), a holding question
// in six hours (the story stays off air).
// Breaking news waiting for the owner: kept for an hour, then it lapses (the desk sees it).
const BREAK_STALE = 60 * 60e3;
let breakingSender = null;
export const onBreakingRelease = fn => { breakingSender = fn; };
export async function holdBreaking(env, { body, channels, by }) {
  const cfg = await agentCfg(env), lines = (Array.isArray(body.lines) ? body.lines : [body.text]).map(x => String(x || "").trim()).filter(Boolean);
  const CH_BN = { h: "Raisina Wire টিভি", v: "Raisina Wire শর্টস" };
  return raiseAsk(env, cfg, { kind: "breaking", ref: `brk:${crypto.randomUUID().slice(0, 12)}`, title: lines[0] || "ব্রেকিং", source: "desk",
    why: `ডেস্ক থেকে ${by}: ${lines.join(" · ")}${body.media ? " (ছবি বা ভিডিও সহ)" : ""}। ${channels.map(c => CH_BN[c] || c).join(", ")}।`,
    data: { body, channels, by, at: new Date().toISOString() } });
}
export async function breakingQueue(env) {
  return (await env.DB.prepare("SELECT id, at, title, status, answered_at AS answeredAt, answered_by AS answeredBy FROM agent_asks WHERE kind='breaking' AND (status='open' OR at>=datetime('now','-3 hours')) ORDER BY at DESC LIMIT 12").all().catch(() => ({ results: [] }))).results;
}
async function askStep(env, cfg, nowMs) {
  await env.DB.prepare("UPDATE agent_asks SET status='no', answered_at=?, answered_by='lapsed (no answer in an hour)' WHERE kind='breaking' AND status='open' AND at < ?")
    .bind(new Date(nowMs).toISOString(), new Date(nowMs - BREAK_STALE).toISOString().replace("T", " ").slice(0, 19)).run().catch(() => {});
  const iso = new Date(nowMs).toISOString(), before = min => new Date(nowMs - min * 60e3).toISOString().replace("T", " ").slice(0, 19);
  const lapse = (why, where, ...b) => env.DB.prepare(`UPDATE agent_asks SET status='no', answered_at=?, answered_by=? WHERE status='open' AND json_extract(data,'$.same') IS NULL AND ${where}`).bind(iso, why, ...b).run().catch(() => {});
  await lapse("lapsed (no answer in 30 minutes: it stays a major story)", "kind='lead' AND at < ?", before(30));
  await lapse("lapsed (the day ended)", "kind='caps' AND ref<>?", `major:${istDay(nowMs)}`);
  await lapse("lapsed (no answer in six hours: it stays off air)", `${HOLD_SQL} AND at < ?`, before(360));
  await env.DB.prepare(`UPDATE agent_asks SET status='yes', answered_at=?, answered_by='lapsed (no objection in two hours: it stays on air)' WHERE status='open' AND json_extract(data,'$.same') IS NULL AND kind IN (${FLAG_KINDS.filter(k => !HOLD_KINDS.includes(k)).map(k => `'${k}'`).join(",")}) AND at < ?`)
    .bind(iso, before(120)).run().catch(() => {});
  await syncSame(env, nowMs).catch(() => {});
  // (the sheet's holds follow the questions: a lapse or a note releases nothing it should keep)
  await settle(env, nowMs).catch(() => {});
  let room = ASKS_PER_HOUR - await sentLastHour(env, nowMs);
  const { results } = await env.DB.prepare("SELECT * FROM agent_asks WHERE status='open' AND alerts<2 AND json_extract(data,'$.same') IS NULL ORDER BY alerts, at LIMIT 10").all();
  for (const a of results) {
    if (a.alerts > 0) {
      // (one reminder, and only for a story held off air or a breaking)
      if (!HOLD_KINDS.includes(a.kind) && a.kind !== "breaking") continue;
      const wait = (["unconfirmed", "breaking"].includes(a.kind) ? cfg.wait.unconfirmed : cfg.wait.other) * 60e3;
      if (nowMs - Date.parse(a.alerted_at || a.at) < wait) continue;
    }
    if (room <= 0 && a.kind !== "breaking") continue;
    await sendAsk(env, cfg, a, a.alerts > 0);
    await env.DB.prepare("UPDATE agent_asks SET alerted_at=?, alerts=alerts+1 WHERE id=?").bind(iso, a.id).run();
    room--;
  }
}
// Without AI too: a story about communal violence, or one that may name a victim or a minor,
// goes to the owner first.
const RULE_FLAGS = [
  ["communal", /সাম্প্রদায়িক|দাঙ্গা|গোষ্ঠী\s*সংঘর্ষ|ধর্মীয়\s*উত্তেজনা|communal|riot/i, "সাম্প্রদায়িক হিংসার খবর। চার্টার অনুযায়ী আগে আপনার অনুমতি।"]
  // (no rule for victims or minors: the wire desk never names them, so those stories air)
];
async function rulesFlags(env, cfg, sheet, nowMs) {
  if (new Date(nowMs).getUTCMinutes() % 2) return;
  // (every story of the last six hours: a weak one can still air in a bulletin or the headlines)
  const ranked = (await rank(env, cfg, sheet, nowMs)).filter(x => !x.pinned && Date.parse(x.a.published_at) >= nowMs - 6 * 3600e3).slice(0, 40);
  for (const x of ranked) {
    const text = `${x.a.title} ${x.a.dek || ""}`;
    for (const [kind, re, why] of RULE_FLAGS) if (re.test(text)) { await raiseAsk(env, cfg, { kind, ref: x.a.id, title: x.a.title, why }); break; }
  }
}

/* ---------- Step 2: the producer's judgment ---------- */

const AI_EVERY = { haiku: 10, mistral: 20 };
// A flag from the AI stands only when the story itself shows the risk (the AI flagged death tolls,
// arrests and party clashes as legal or communal, and every flag holds a story off air). The
// rules' own flags (RULE_FLAGS) are not checked here.
const FLAG_SHOWS = {
  legal: /ধর্ষণ|যৌন|শ্লীলতাহানি|নির্যাতিতা|নাবালক|নাবালিকা|শিশু|কিশোর|পকসো|আত্মহত্যা|আত্মঘাতী|বিচারাধীন|অবমাননা|মানহানি|POCSO|rape|sexual|molest|minor|juvenile|child|suicide|sub judice|contempt|defamation/i,
  communal: /সাম্প্রদায়িক|দাঙ্গা|ধর্মীয়|ধর্মস্থান|মন্দির|মসজিদ|গির্জা|গুরুদ্বার|হিন্দু|মুসলিম|মুসলমান|খ্রিস্টান|সংখ্যালঘু|গোমাংস|গোরক্ষ|ঈদ|পুজো|মিছিলে হামলা|communal|riot|religio|temple|mosque|church|hindu|muslim|christian|minority/i,
  unconfirmed: /সমাজমাধ্যম|সোশ্যাল মিডিয়া|ভাইরাল|গুজব|অসমর্থিত|সূত্রের খবর|সূত্রে খবর|সূত্রের দাবি|ফেসবুক|এক্স-এ|হোয়াটসঅ্যাপ|social media|viral|rumou?r|unverified|unconfirmed|sources said/i,
  election: /ভোট|নির্বাচন|বুথ|আচরণবিধি|বুথফেরত|এক্সিট পোল|ইভিএম|গণনা|election|poll|booth|model code|EVM|counting/i
};
const ATTRIBUTED = /বললেন|বলেন|বলল|মন্তব্য|দাবি|অভিযোগ|আক্রমণ|জানালেন|জানান|জানাল|বার্তা|তোপ|কটাক্ষ|খোঁচা|সাফ|[:‘’“”"']|says|said|claims?|alleges?/i;
function flagHolds(f, a, pick) {
  const text = `${a.title} ${a.dek || ""}`;
  if (FLAG_SHOWS[f.kind]) return FLAG_SHOWS[f.kind].test(text);
  if (f.kind === "claim") return !ATTRIBUTED.test(a.title);
  // charter and doubt: not for a story the AI itself chose as a lead or a major
  return !["lead", "major"].includes(pick?.tier);
}
const AI_SCHEMA = {
  type: "object", additionalProperties: false, required: ["picks", "flags", "note"],
  properties: {
    picks: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "tier", "why"], properties: { id: { type: "string" }, tier: { type: "string", enum: ["lead", "major", "brief", "skip"] }, why: { type: "string" } } } },
    flags: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "kind", "why"], properties: { id: { type: "string" }, kind: { type: "string", enum: FLAG_KINDS }, why: { type: "string" } } } },
    note: { type: "string" }
  }
};
const TONE_EN = { normal: "normal", alert: "high alert (a big developing story)", election: "election (follow the Election Commission's rules strictly)", mourning: "mourning (restrained, no light stories)", festival: "festival (warm, but news first)" };
async function aiStep(env, cfg, sheet, nowMs) {
  const order = await brainOrder(env, cfg, nowMs);
  if (!order.length) return null;
  const last = await get(env, "agent:ai", null);
  if (last && nowMs - Date.parse(last.at) < AI_EVERY[order[0]] * 60e3) return null;
  const ranked = (await rank(env, cfg, sheet, nowMs, { noAi: true })).slice(0, 20);
  if (!ranked.length) return null;
  const day = istDay(nowMs);
  const used = Object.fromEntries((await env.DB.prepare("SELECT tier, COUNT(*) AS n FROM avo_stories WHERE day=? AND tier IN ('lead','major') GROUP BY tier").bind(day).all()).results.map(r => [r.tier, r.n]));
  const system = `You are the duty news producer of Raisina Wire 24×7 News, a Bengali-language TV news channel in West Bengal, India. You choose which published stories go on air and how big they are. You never write news and you never decide anything the owner must decide.

${charterPrompt(await getCharter(env))}
The owner's sheet for now (it binds you, under the charter): tone ${TONE_EN[sheet.tone] || "normal"}${sheet.issues?.length ? `; issues to follow all day: ${sheet.issues.join(", ")}` : ""}${sheet.avoid?.length ? `; play down stories about: ${sheet.avoid.join(", ")}` : ""}. A pinned story is the owner's own choice: always lead.

Tiers. lead: the 3 to 5 biggest stories of the day for a Bengal audience, at the top of every bulletin. major: 8 to 12 a day, important but not the top. brief: one headline line. skip: website only. A story that ABP Ananda and News18 Bangla both run, or run live, matters more in Bengal. Today so far: ${used.lead || 0} lead (limit ${cfg.caps.lead}), ${used.major || 0} major (limit ${cfg.caps.major}).

This is a newsroom: verified news goes on air. A communal or unconfirmed flag holds a story off air until the owner answers; every other flag only tells the owner while the story airs. Flags are rare: most hours have none, and a wrong flag keeps real news off the channel or wastes the owner's time. Flag only when airing the story could break the law or the charter, and say exactly what the risk is.
- legal: only when it may identify a victim of a sexual crime, a minor (victim or accused) or someone who died by suicide; or it comments on a case being tried in court (sub judice); or it states an unproven accusation as fact in our own voice. NOT legal: naming a person arrested, charged or named in an FIR; a death toll; the dead or injured in an accident, a fire or a disaster; DNA tests; a court's order.
- communal: only violence or tension between religious communities, or a story that names a religious community as attacker or victim. NOT communal: a clash between political parties, an attack on a politician, a politician's name.
- unconfirmed: only when the story itself rests on social media, a viral video, a rumour or an unnamed source. A story from one news agency is NOT unconfirmed.
- charter: only a subject the charter above excludes. A disaster, an accident, a crime, politics, a court case and the government's work are all inside it.
- claim: only when the headline states a claim as fact without saying who claims it. "…, says Rahul" is attributed: NOT a claim.
- election: exit polls, the model code of conduct, results not yet official.
- doubt: you cannot tell whether the story is safe to air. Use it at most once.

Answer with JSON only: {"picks":[{"id","tier","why"}],"flags":[{"id","kind","why"}],"note"}. One pick for every story, "why" in at most 12 words. "note": one sentence for the owner about the news now, in Bengali (standard চলিত বাংলা, plain and short).`;
  const user = JSON.stringify({ now_ist: new Date(nowMs + IST).toISOString().slice(0, 16).replace("T", " "), stories: ranked.map(x => ({
    id: x.a.id, title: x.a.title, summary: String(x.a.dek || "").slice(0, 200), desk: x.a.category, hours_ago: Math.round((nowMs - Date.parse(x.a.published_at)) / 360e3) / 10,
    sources: x.a.outlets || 0, bengali_channels: x.trend.n, live_on_their_air: x.trend.live, pinned: x.pinned, owner_issue: x.issue, alert_sent: x.a.alert_state === "sent" })) });
  const r = await think(env, cfg, { system, user, schema: AI_SCHEMA }, nowMs);
  if (!r) { await put(env, "agent:ai", { ...(last || {}), at: new Date(nowMs).toISOString(), brain: "rules", error: "no AI answered" }); return null; }
  const valid = new Map(ranked.map(x => [x.a.id, x]));
  const picks = Object.fromEntries((Array.isArray(r.json?.picks) ? r.json.picks : []).filter(p => valid.has(p?.id) && AI_BONUS[p.tier] !== undefined).map(p => [p.id, { tier: p.tier, why: String(p.why || "").slice(0, 160) }]));
  const flags = (Array.isArray(r.json?.flags) ? r.json.flags : []).filter(f => valid.has(f?.id) && FLAG_KINDS.includes(f.kind) && !valid.get(f.id).pinned)
    .filter(f => flagHolds(f, valid.get(f.id).a, picks[f.id])).slice(0, 3);
  const dropped = (Array.isArray(r.json?.flags) ? r.json.flags.length : 0) - flags.length;
  await put(env, "agent:ai", { at: new Date(nowMs).toISOString(), brain: r.brain, picks, note: String(r.json?.note || "").slice(0, 300), n: Object.keys(picks).length });
  for (const f of flags) await raiseAsk(env, cfg, { kind: f.kind, ref: f.id, title: valid.get(f.id).a.title, why: String(f.why || "").slice(0, 400), source: r.brain });
  await log(env, "judgment", "", `${r.brain}: ${Object.keys(picks).length} stories, ${flags.length} question(s)${dropped > 0 ? `, ${dropped} flag(s) set aside (the story does not show the risk)` : ""}`);
  return r.brain;
}

/* ---------- Step 2: the file-photo library ---------- */

// Every five minutes: a lead or major story with fewer than two pictures and no video gets the
// team's file photos of the people and places it names.
async function photoStep(env, nowMs) {
  if (new Date(nowMs).getUTCMinutes() % 5) return;
  const photos = (await env.DB.prepare("SELECT id, url, names, credit FROM agent_photos").all()).results
    .map(p => ({ ...p, words: p.names.split(",").map(w => w.trim().toLowerCase()).filter(w => w.length >= 2) })).filter(p => p.words.length);
  if (!photos.length) return;
  const { results } = await env.DB.prepare(`SELECT article_id, title, script, images FROM avo_stories WHERE status='ready' AND tier IN ('lead','major') AND videos='[]' AND published_at>=? AND json_array_length(images)<2 LIMIT 6`)
    .bind(new Date(nowMs - TIER_RULES.lead.hours * 3600e3).toISOString()).all();
  for (const r of results) {
    const text = `${r.title} ${r.script || ""}`.toLowerCase();
    let imgs = []; try { imgs = JSON.parse(r.images || "[]"); } catch { /* none */ }
    const seen = new Set(imgs.map(x => x.url)), add = photos.filter(p => !seen.has(p.url) && p.words.some(w => text.includes(w))).slice(0, 3 - imgs.length);
    if (!add.length) continue;
    imgs = [...imgs, ...add.map(p => ({ url: p.url, credit: p.credit || "ফাইল ছবি" }))];
    await env.DB.prepare("UPDATE avo_stories SET images=?, prepared_at=? WHERE article_id=?").bind(JSON.stringify(imgs), new Date(nowMs).toISOString(), r.article_id).run();
    await log(env, "photo", r.article_id, `${add.length} file photo(s): ${add.map(p => p.names.split(",")[0]).join(", ")}`);
  }
}
export async function agentPhotos(env, b = null, by = "") {
  if (b?.remove) await env.DB.prepare("DELETE FROM agent_photos WHERE id=?").bind(String(b.remove)).run();
  else if (b) {
    const url = String(b.url || "").trim(), names = String(b.names || "").split(",").map(x => x.trim()).filter(Boolean).slice(0, 12).join(", ");
    if (!/^\/media\/[a-f0-9]{8,32}\.\w{3,4}$/.test(url)) throw new Error("Upload the photo first.");
    if (!names) throw new Error("Write at least one name: who or what is in the photo.");
    await env.DB.prepare("INSERT INTO agent_photos (id,url,names,credit,added_by) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(), url, names.slice(0, 400), String(b.credit || "").trim().slice(0, 80), String(by).slice(0, 80)).run();
  }
  return (await env.DB.prepare("SELECT id, url, names, credit, added_by AS addedBy, at FROM agent_photos ORDER BY at DESC LIMIT 300").all()).results;
}

/* ---------- Step 2: video first (the Live Rundown's wheels) ---------- */

// In the second quarter of each half-hour, for the next half-hour of each channel: two of
// Raisina Wire's own YouTube videos at :05 and :20 (:35 and :50), the ones closest to the stories on
// air, else the newest; only videos uploaded in the last 24 hours (src/freshness.js). A half-hour
// the desk has already planned something into is left alone.
async function wheelStep(env, cfg, nowMs) {
  if (!agentLive(cfg) || !cfg.videos) return;
  const m = new Date(nowMs).getUTCMinutes() % 30;
  if (m < 10 || m > 25) return;
  const start = Math.ceil(nowMs / 1800e3) * 1800e3;
  const used = (await get(env, "agent:vids", [])).filter(v => v.at > nowMs - 6 * 3600e3);
  const onAir = (await env.DB.prepare(`SELECT s.vec FROM avo_stories a JOIN story_vecs s ON s.article_id=a.article_id WHERE a.tier IN ('lead','major') AND a.status='ready' AND a.published_at>=?`)
    .bind(new Date(nowMs - TIER_RULES.lead.hours * 3600e3).toISOString()).all()).results.map(r => vecOf(r.vec)).filter(Boolean);
  for (const ch of ["h", "v"]) {
    const done = `agent:wheel:${ch}`;
    if ((await get(env, done, 0)) >= start) continue;
    const key = `lrd:${ch}`, raw = await get(env, key, {});
    const adds = Array.isArray(raw.adds) ? raw.adds : [];
    if (adds.some(a => !a.daily && a.at >= start && a.at < start + 1800e3)) { await put(env, done, start); continue; }
    const vids = (await env.DB.prepare(`SELECT yt_id, title, duration FROM tv_items WHERE channel=? AND playable=1 AND excluded=0 AND duration BETWEEN 30 AND 900 AND published_at>=? ORDER BY published_at DESC LIMIT 40`)
      .bind(ch, videoCutoffIso(nowMs)).all().catch(() => ({ results: [] }))).results.filter(v => !used.some(u => u.id === v.yt_id));
    if (!vids.length) continue;
    // (the videos' meaning, kept with the stories' as "yt:<id>")
    const need = vids.map(v => `yt:${v.yt_id}`);
    const have = new Map((await env.DB.prepare(`SELECT article_id, vec FROM story_vecs WHERE article_id IN (${need.map(() => "?").join(",")})`).bind(...need).all()).results.map(r => [r.article_id, vecOf(r.vec)]));
    const todo = vids.filter(v => !have.has(`yt:${v.yt_id}`)).slice(0, 20);
    const tv = await embed(env, todo.map(v => v.title)).catch(() => []);
    for (const [i, v] of todo.entries()) if (tv[i]) { have.set(`yt:${v.yt_id}`, tv[i]); await env.DB.prepare("INSERT OR REPLACE INTO story_vecs (article_id,vec) VALUES (?,?)").bind(`yt:${v.yt_id}`, JSON.stringify(tv[i])).run(); }
    const best = vids.map((v, i) => { const vv = have.get(`yt:${v.yt_id}`); return { v, s: (vv ? Math.max(0, ...onAir.map(o => cos(o, vv))) : 0) - i * 0.002 }; }).sort((a, b) => b.s - a.s).slice(0, 2).map(x => x.v);
    const mine = best.map((v, i) => ({ id: `ag${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`, at: start + (i ? 20 : 5) * 60e3, kind: "video", ref: v.yt_id, title: String(v.title).slice(0, 160), dur: Math.min(v.duration, 480), full: v.duration }));
    await put(env, key, { ...raw, adds: [...adds, ...mine].sort((a, b) => a.at - b.at).slice(-200) });
    await put(env, done, start);
    const lg = await get(env, `lrdlog:${ch}`, []);
    await put(env, `lrdlog:${ch}`, [{ at: new Date(nowMs).toISOString(), by: "Amy", what: `Videos at ${mine.map(x => new Date(x.at + IST).toISOString().slice(11, 16)).join(" and ")}` }, ...lg].slice(0, 60));
    for (const x of mine) used.push({ id: x.ref, at: nowMs });
    await log(env, "wheel", ch, `${mine.length} video(s) for ${new Date(start + IST).toISOString().slice(11, 16)}: ${mine.map(x => x.title).join(" · ")}`);
  }
  await put(env, "agent:vids", used.slice(-60));
}

/* ---------- Step 2: shift reports ---------- */

const REPORT_HOURS = [8, 14, 20, 23];
async function reportStep(env, cfg, nowMs) {
  const ist = new Date(nowMs + IST), h = ist.getUTCHours();
  if (!REPORT_HOURS.includes(h) || ist.getUTCMinutes() < 5) return;
  const k = `${istDay(nowMs)}:${h}`;
  if ((await get(env, "agent:report", "")) === k) return;
  await put(env, "agent:report", k);
  const since = new Date(nowMs - 6 * 3600e3).toISOString();
  const tiers = (await env.DB.prepare("SELECT title, tier FROM avo_stories WHERE tier IN ('lead','major') AND status IN ('new','ready') AND published_at>=? ORDER BY tier='lead' DESC, published_at DESC LIMIT 8").bind(since).all()).results;
  const open = (await env.DB.prepare("SELECT COUNT(*) AS n FROM agent_asks WHERE status='open' AND json_extract(data,'$.same') IS NULL").first())?.n || 0;
  const st = await agentState(env, nowMs).catch(() => null);
  const ai = await get(env, "agent:ai", null), b = await brainState(env, cfg, nowMs);
  const lines = [`<b>Raisina Wire · অ্যামির রিপোর্ট · ${bn(String(h).padStart(2, "0"))}:০০</b>`, ""];
  if (ai?.note) lines.push(esc(ai.note), "");
  lines.push("<b>এখন সম্প্রচারে</b>", ...(tiers.length ? tiers.map(t => `${t.tier === "lead" ? "★" : "•"} ${esc(t.title)}`) : ["প্রধান বা বড় খবর নেই।"]));
  if (st?.held?.length) lines.push("", `<b>আটকে আছে (আওয়াজ বা ছবি নেই):</b> ${bn(st.held.length)}টি`);
  if (open) lines.push(`<b>আপনার উত্তরের অপেক্ষায়:</b> ${bn(open)}টি প্রশ্ন`);
  if (st?.trend?.gaps?.length) lines.push(`<b>দুই চ্যানেলে আছে, আমাদের নেই:</b> ${esc(st.trend.gaps.slice(0, 2).map(g => g.title).join(" · "))}`);
  if (st?.rw?.missing?.length) lines.push(`<b>রাইসিনা ওয়্যারে আছে, Raisina Wireে নেই:</b> ${esc(st.rw.missing.slice(0, 2).map(g => g.title).join(" · "))}`);
  if (st?.voice) lines.push("", `আওয়াজ আজ: ${bn(st.voice.used)} / ${bn(st.voice.share)} অক্ষর`);
  lines.push(`মস্তিষ্ক: ${b.now === "haiku" ? "Claude Haiku" : b.now === "mistral" ? "Mistral" : "নিয়ম (AI ছাড়া)"}${cfg.brain === "haiku" ? ` · এ মাসের খরচ $${b.usage.cost.toFixed(2)} / $${cfg.budget}` : ""}`);
  await ownerTelegram(env, lines.join("\n"), [[{ text: "বিস্তারিত", url: `${site(env)}/mybrief` }]]);
}

/* ---------- Step 4: Raisina Wire ---------- */

// Every 15 minutes: Raisina Wire's newest public stories (its own API, read only), so the two
// brands keep one story plan. Matching works across languages (the same Workers AI model).
async function rwStep(env, cfg, nowMs) {
  if (!cfg.rw?.on || !/^https:\/\//.test(cfg.rw.url || "")) return;
  const last = await get(env, "agent:rw", null);
  if (last && nowMs - Date.parse(last.at) < 15 * 60e3) return;
  const out = { at: new Date(nowMs).toISOString(), items: [], error: "" };
  try {
    const r = await fetch(`${cfg.rw.url}/api/articles`, { headers: { accept: "application/json", "user-agent": "Raisina WireAgent/1.0" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    out.items = (d.articles || []).filter(a => a?.title && Date.parse(a.publishedAt) >= nowMs - 12 * 3600e3).slice(0, 30)
      .map(a => ({ slug: String(a.slug || "").slice(0, 160), title: String(a.title).slice(0, 300), at: a.publishedAt, desk: a.category || "" }));
    const need = out.items.map(a => `rw:${a.slug}`);
    if (need.length) {
      const have = new Set((await env.DB.prepare(`SELECT article_id FROM story_vecs WHERE article_id IN (${need.map(() => "?").join(",")})`).bind(...need).all()).results.map(r => r.article_id));
      const todo = out.items.filter(a => !have.has(`rw:${a.slug}`)).slice(0, 30), v = await embed(env, todo.map(a => a.title)).catch(() => []);
      for (const [i, a] of todo.entries()) if (v[i]) await env.DB.prepare("INSERT OR REPLACE INTO story_vecs (article_id,vec) VALUES (?,?)").bind(`rw:${a.slug}`, JSON.stringify(v[i])).run();
    }
  } catch (e) { out.error = String(e.message || e).slice(0, 200); out.items = last?.items || []; }
  // The desk plan for Raisina Wire's own newsroom (its admin page shows it), with the secret
  // RW_AGENT_TOKEN (the same value is RAISINA WIRE_AGENT_TOKEN on Raisina Wire). Only a plan: Raisina
  // Wire's editors decide; nothing is published there by the agent.
  if (env.RW_AGENT_TOKEN) out.push = await rwPush(env, cfg, out, nowMs).catch(e => ({ at: new Date(nowMs).toISOString(), ok: false, error: String(e.message || e).slice(0, 200) }));
  await put(env, "agent:rw", out);
}
async function rwPush(env, cfg, rw, nowMs) {
  const origin = env.SITE_URL || (await env.DB.prepare("SELECT value FROM settings WHERE key='site_origin'").first().catch(() => null))?.value || "";
  const link = slug => origin && slug ? `${origin}/article/${encodeURIComponent(slug)}` : "";
  const sheet = await activeSheet(env).catch(() => ({ pins: [], drops: [], issues: [], avoid: [], holds: [] }));
  const ranked = (await rank(env, cfg, sheet, nowMs).catch(() => [])).filter(x => !x.held);
  const tiers = new Map((await env.DB.prepare("SELECT article_id, tier FROM avo_stories WHERE tier IN ('lead','major') AND status IN ('new','ready') AND published_at>=?").bind(new Date(nowMs - 12 * 3600e3).toISOString()).all()).results.map(r => [r.article_id, r.tier]));
  const pick = x => ({ title: x.a.title, desk: x.a.category || "", tier: tiers.get(x.a.id) || "", why: x.ai?.why || (x.trend.n ? "on the Bengali channels now" : ""), url: link(x.a.slug), at: x.a.published_at });
  const leads = ranked.filter(x => tiers.get(x.a.id) === "lead").slice(0, 5).map(pick);
  // What Raisina Wire runs as lead or major that Raisina Wire has nothing on (the languages differ: a lower bar).
  const rwVecs = rw.items.length ? (await env.DB.prepare(`SELECT vec FROM story_vecs WHERE article_id IN (${rw.items.map(() => "?").join(",")})`).bind(...rw.items.map(a => `rw:${a.slug}`)).all()).results.map(r => vecOf(r.vec)).filter(Boolean) : [];
  const ours = ranked.filter(x => tiers.has(x.a.id)).slice(0, 20), vecs = ours.length ? new Map((await env.DB.prepare(`SELECT article_id, vec FROM story_vecs WHERE article_id IN (${ours.map(() => "?").join(",")})`).bind(...ours.map(x => x.a.id)).all()).results.map(r => [r.article_id, vecOf(r.vec)])) : new Map();
  const bar = cfg.match - 0.06;
  const cover = ours.filter(x => { const v = vecs.get(x.a.id); return v && !rwVecs.some(o => cos(o, v) >= bar); }).slice(0, 6).map(pick);
  // Stories held for the owner's answer: Raisina Wire's desk should wait on them too.
  const holds = (await env.DB.prepare(`SELECT kind, title FROM agent_asks WHERE ${HELD_WHERE} AND at>=datetime('now','-1 day') ORDER BY at DESC LIMIT 10`).all().catch(() => ({ results: [] }))).results.map(r => ({ kind: r.kind, title: r.title }));
  const ai = await get(env, "agent:ai", null);
  const plan = { at: new Date(nowMs).toISOString(), from: origin, note: ai && nowMs - Date.parse(ai.at) < 90 * 60e3 ? String(ai.note || "").slice(0, 600) : "", leads, cover, holds };
  const r = await fetch(`${cfg.rw.url}/api/agent/plan`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${env.RW_AGENT_TOKEN}`, "user-agent": "Raisina WireAgent/1.0" }, body: JSON.stringify(plan), signal: AbortSignal.timeout(15000) });
  if (!r.ok) return { at: plan.at, ok: false, error: r.status === 404 ? "Raisina Wire has no plan link yet (its update is not live)" : r.status === 401 ? "The token does not match Raisina Wire's" : `HTTP ${r.status}` };
  await log(env, "rw", "", `desk plan sent: ${leads.length} lead, ${cover.length} to cover, ${holds.length} held`);
  return { at: plan.at, ok: true, error: "", leads: leads.length, cover: cover.length, holds: holds.length };
}
// Raisina Wire's stories that Raisina Wire has nothing on (a lower bar: the languages differ).
async function rwMissing(env, cfg, rw) {
  const items = rw?.items || []; if (!items.length) return [];
  const ids = items.map(a => `rw:${a.slug}`);
  const vec = new Map((await env.DB.prepare(`SELECT article_id, vec FROM story_vecs WHERE article_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results.map(r => [r.article_id, vecOf(r.vec)]));
  const ours = (await env.DB.prepare(`SELECT s.vec FROM story_vecs s JOIN articles a ON a.id=s.article_id WHERE a.published_at>=?`).bind(new Date(Date.now() - 12 * 3600e3).toISOString()).all()).results.map(r => vecOf(r.vec)).filter(Boolean);
  const bar = cfg.match - 0.06;
  return items.filter(a => { const v = vec.get(`rw:${a.slug}`); return v && !ours.some(o => cos(o, v) >= bar); }).slice(0, 6)
    .map(a => ({ ...a, url: `${cfg.rw.url}/article/${encodeURIComponent(a.slug)}` }));
}

/* ---------- Step 3: the kill switch ---------- */

export const agentKill = (env, on = false) => agentSwitch(env, on);

// ---- The PCR's "Agent suggests" (pcr.html, the right-hand column). Suggestions only: the PCR
// loads one into preview and takes it if it agrees. Stories the agent ranks highest that are ready
// with voice and pictures and not on air in the last 45 minutes; what ABP Ananda or News18 Bangla
// has live that we have too; the agent's YouTube videos coming up in the next half-hour wheel; and
// what waits for the owner.
export async function agentSuggest(env, ch) {
  const nowMs = Date.now(), cfg = await agentCfg(env), sheet = await activeSheet(env).catch(() => ({ pins: [], drops: [], issues: [], avoid: [], holds: [] }));
  if (!cfg.on) return { on: false, mode: cfg.mode, stories: [], videos: [], asks: 0, breaking: 0 };
  const ranked = await rank(env, cfg, sheet, nowMs).catch(() => []);
  const ids = ranked.slice(0, 40).map(x => x.a.id);
  const rows = ids.length ? (await env.DB.prepare(`SELECT * FROM avo_stories WHERE status='ready' AND article_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results : [];
  const byId = new Map(rows.map(r => [r.article_id, r])), chName = Object.fromEntries(cfg.channels.map(c => [c.key, c.name]));
  const stories = [];
  for (const x of ranked.slice(0, 40)) {
    const r = byId.get(x.a.id); if (!r || x.held) continue;
    const s = screenStory(r); if (avoLacks(s).length) continue;
    const ago = r.last_aired ? (nowMs - Date.parse(r.last_aired)) / 60e3 : Infinity;
    if (ago < 45) continue;
    const why = [];
    if (x.pinned) why.push("pinned by the owner");
    if (r.tier === "lead") why.push("lead story");
    if (x.trend.live) why.push(`live now on ${x.trend.chans.map(c => chName[c] || c).join(" and ")}`);
    else if (x.trend.n) why.push(`on ${x.trend.chans.map(c => chName[c] || c).join(" and ")}`);
    if (x.issue) why.push("an issue on today's sheet");
    if (x.ai?.why) why.push(String(x.ai.why).slice(0, 120));
    why.push(ago === Infinity ? "not aired yet" : `last aired ${Math.round(ago)} min ago`);
    stories.push({ id: s.id, title: s.title, tier: r.tier || "", score: x.score, why: why.join(" · "), story: s });
    if (stories.length >= 5) break;
  }
  const raw = await get(env, `lrd:${ch}`, {}), adds = Array.isArray(raw.adds) ? raw.adds : [];
  const videos = adds.filter(a => a.kind === "video" && String(a.id || "").startsWith("ag") && a.at >= nowMs - 5 * 60e3 && a.at < nowMs + 35 * 60e3)
    .map(a => ({ id: a.ref, title: a.title, at: new Date(a.at).toISOString(), dur: a.dur }));
  const open = (await env.DB.prepare("SELECT kind, COUNT(*) AS n FROM agent_asks WHERE status='open' AND json_extract(data,'$.same') IS NULL GROUP BY kind").all().catch(() => ({ results: [] }))).results;
  const n = k => open.filter(r => k(r.kind)).reduce((a, r) => a + r.n, 0);
  const ai = await get(env, "agent:ai", null);
  return { on: true, mode: cfg.mode, stories, videos, asks: n(k => k !== "breaking"), breaking: n(k => k === "breaking"),
    note: ai && nowMs - Date.parse(ai.at) < 90 * 60e3 ? String(ai.note || "").slice(0, 300) : "" };
}
