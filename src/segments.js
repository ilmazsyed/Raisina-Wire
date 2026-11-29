// The channel's segments and its programming clock (src/engine.js plays them).
//
// Bulletins at :00, :15, :30 and :45, each when the item on air ends (a video is never cut): West
// Bengal politics first, then Kolkata's, India's, then West Bengal, Kolkata, India, the world,
// sports, entertainment, lifestyle (src/labels.js bulletinRank), from the last thirty minutes. The
// :00 and :30 bulletins are followed by the weather and the markets; the :15 and :45 ones by a desk
// segment (slot c: sports, entertainment, world, lifestyle, by time of day). No two segments run
// back to back. Each half-hour also has two segment slots (eight and twenty-two minutes in) on top
// of the bulletins; which segment fills a slot depends on the time of day:
//   morning 6–10   Metro Watch, India 10            (the cities and the commute)
//   day 10–17      Neighbourhood Desk / The World in a Minute, Today in Numbers
//   prime 17–23    story of the hour, India 10 / Sports
//   late 23–6      On This Day, Today in Numbers
// A slot's list rotates half-hour by half-hour; a segment with nothing to show gives way to the next
// one that has. The control room can change any daypart (Scheduler › Programming clock).
//
// Everything is built from what the channel already has: the wire's stories (last twelve hours),
// their pictures (src/bulletinimg.js), the newsreader's lines where the bulletin has one, the
// weather, and English Wikipedia's day page for On This Day (fetched once a day).
import { sentencesIn } from "./sentences.js";
import { labelsOf } from "./labels.js";

export const SEG_NAMES = { city: "Metro Watch", kolkata10: "India 10", bangladesh: "Neighbourhood Desk", world: "The World in a Minute", numbers: "Today in Numbers", sports: "Sports", onthisday: "On This Day", soth: "Story of the Hour", entertainment: "Entertainment", lifestyle: "Lifestyle" };
// Slots a (:08 and :38) and b (:22 and :52) rotate half-hour by half-hour; slot c follows the
// quick bulletins at :15 and :45 with the desk segments (sports, entertainment, world, lifestyle),
// a fixed turn for each quarter so the promos can say when each one plays.
export const CLOCK_DEFAULT = {
  morning: { from: 6, a: ["city"], b: ["kolkata10"], c: ["lifestyle", "sports"], avoEvery: 3 },
  day: { from: 10, a: ["bangladesh", "city"], b: ["numbers", "kolkata10"], c: ["world", "entertainment", "lifestyle"], avoEvery: 3 },
  prime: { from: 17, a: ["soth"], b: ["kolkata10", "numbers"], c: ["sports", "entertainment", "world"], avoEvery: 2 },
  late: { from: 23, a: ["onthisday"], b: ["numbers"], c: ["entertainment", "world"], avoEvery: 4 }
};
export const SLOT_MINUTES = { a: 8, b: 22, c: 15 };
// The clock as the control room set it (each daypart's slot lists and AVO rhythm), on the defaults.
export function clockOf(s) {
  const out = structuredClone(CLOCK_DEFAULT), c = s.clock || {};
  for (const [k, d] of Object.entries(out)) {
    const x = c[k] || {}, ok = v => Array.isArray(v) ? v.filter(n => SEG_NAMES[n]).slice(0, 4) : null;
    if (ok(x.a)?.length) d.a = ok(x.a);
    if (ok(x.b)?.length) d.b = ok(x.b);
    if (ok(x.c)?.length) d.c = ok(x.c);
    if (Number.isFinite(+x.avoEvery)) d.avoEvery = Math.max(1, Math.min(8, Math.round(+x.avoEvery)));
  }
  return out;
}

const toNum = t => Number(String(t).replace(/,/g, ""));
const UNITS = "crore|lakh|thousand|million|billion|trillion|rupees|dollars|people|per cent|percent|%|feet|km|kilometres|degrees|years|days|hours|metres|tonnes|acres|kg|MW|GW|barrels";
const FIG = new RegExp(`([0-9][0-9,.]*)\\s*(${UNITS})(?![\\p{L}\\p{M}])`, "iu");
const CITY = /\b(metro|local trains?|trains? cancelled|train services|traffic|jams?|congestion|bus strike|bus services|power cuts?|outages?|water supply|ferry|flyover|roads? closed|autos?|cabs?|airport|air quality|AQI|smog)\b/i;
const plain = t => String(t || "").replace(/<[^>]+>/g, " ").replace(/[#*_>]+/g, " ").replace(/\s+/g, " ").trim();
// The first sentence, whole (never cut with a "…"; src/sentences.js).
const firstSentence = t => sentencesIn(t)[0] || "";

// On This Day: English Wikipedia's day page ("November 11"), its events section, three lines.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const bnNum = n => String(n);
const unwiki = t => String(t).replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "").replace(/\{\{[^{}]*\}\}/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[https?:\S+\s([^\]]*)\]/g, "$1").replace(/'{2,}/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
async function onThisDay(env) {
  const d = new Date(Date.now() + 5.5 * 3600e3), key = `otd:${d.toISOString().slice(5, 10)}`;
  const have = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first().catch(() => null);
  if (have) { try { const j = JSON.parse(have.value); if (j.y === d.getUTCFullYear() && (j.items.length || Date.now() - j.at < 6 * 3600e3)) return j.items; } catch { /* again */ } }
  let items = [];
  try {
    const page = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
    const r = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&redirects=1&page=${encodeURIComponent(page)}`, { headers: { "user-agent": "RaisinaTV/1.0 (news channel; on-this-day card)" }, signal: AbortSignal.timeout(8000) });
    const text = (await r.json())?.parse?.wikitext?.["*"] || "";
    const sec = text.split(/\n==\s*/).find(s => /^Events/i.test(s)) || "";
    for (const line of sec.split("\n")) {
      const m = line.match(/^\*+\s*(?:\[\[)?([0-9]{3,4})(?:\]\])?\s*(?:AD|CE)?\s*(?:&ndash;|[-–—:])\s*(.+)$/);
      if (!m) continue;
      const y = toNum(m[1]), t = unwiki(m[2]);
      if (y >= 1000 && t.length >= 20 && t.length <= 170) items.push({ y, text: t });
    }
    // Three, spread over the centuries, the most recent first.
    items.sort((a, b) => b.y - a.y);
    if (items.length > 3) { const n = items.length; items = [items[0], items[Math.floor(n / 3)], items[Math.floor(2 * n / 3)]]; }
  } catch { items = []; }
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify({ y: d.getUTCFullYear(), at: Date.now(), items })).run().catch(() => {});
  return items;
}

// Places a story may name, for the story of the hour's map: India's cities, the neighbourhood
// and the world (English names), with latitude and longitude.
const PLACES = [
  // Towns first (a town is more exact than its district).
  ["Naihati", 22.89, 88.42], ["Barrackpore", 22.76, 88.38], ["Kalyani", 22.98, 88.43], ["Bandel", 22.92, 88.38], ["Serampore", 22.75, 88.34],
  ["Uttarpara", 22.66, 88.35], ["Arambagh", 22.88, 87.78], ["Dum Dum", 22.62, 88.42], ["Salt Lake", 22.58, 88.41], ["New Town", 22.59, 88.48],
  ["Sonarpur", 22.44, 88.43], ["Baruipur", 22.36, 88.43], ["Canning", 22.31, 88.66], ["Kakdwip", 21.88, 88.19], ["Gangasagar", 21.65, 88.08],
  ["Nabadwip", 23.41, 88.37], ["Ranaghat", 23.18, 88.57], ["Katwa", 23.65, 88.13], ["Kalna", 23.22, 88.36], ["Jangipur", 24.47, 88.08],
  ["Farakka", 24.82, 87.92], ["Contai", 21.78, 87.75], ["Ghatal", 22.66, 87.73], ["Bishnupur", 23.07, 87.32], ["Rampurhat", 24.17, 87.78],
  ["Tarapith", 24.11, 87.8], ["Mandarmani", 21.66, 87.71], ["Kurseong", 26.88, 88.28], ["Mirik", 26.89, 88.18], ["Islampur", 26.27, 88.19],
  ["Belur", 22.63, 88.34], ["Dakshineswar", 22.65, 88.36], ["Bangaon", 23.05, 88.82], ["Basirhat", 22.66, 88.87], ["Diamond Harbour", 22.19, 88.19],
  ["Kolkata", 22.57, 88.36], ["Howrah", 22.59, 88.31], ["Hooghly", 22.9, 88.39], ["Barasat", 22.72, 88.48], 
  ["Darjeeling", 27.04, 88.26], ["Siliguri", 26.73, 88.4], ["Jalpaiguri", 26.52, 88.72], ["Cooch Behar", 26.32, 89.45], ["Alipurduar", 26.49, 89.53],
  ["Malda", 25.01, 88.14], ["Murshidabad", 24.1, 88.25], ["Nadia", 23.4, 88.5], ["Bardhaman", 23.23, 87.86], ["Asansol", 23.68, 86.98],
  ["Durgapur", 23.55, 87.32], ["Bankura", 23.23, 87.07], ["Purulia", 23.33, 86.36], ["Birbhum", 23.91, 87.53], ["Santiniketan", 23.68, 87.69],
  ["Medinipur|Midnapore", 22.42, 87.32], ["Kharagpur", 22.33, 87.32], ["Digha", 21.63, 87.51], ["Haldia", 22.06, 88.07], ["Tamluk", 22.3, 87.92],
  ["Sundarbans", 21.95, 88.9], ["Diamond Harbour", 22.19, 88.19], ["Basirhat", 22.66, 88.87], ["Bangaon", 23.05, 88.82], ["Raiganj", 25.62, 88.12],
  ["Balurghat", 25.22, 88.77], ["Jhargram", 22.45, 86.99], ["Kalimpong", 27.06, 88.47], ["Santipur", 23.25, 88.43], ["Tarakeswar", 22.89, 88.02],
  ["New Delhi|Delhi", 28.61, 77.21], ["Mumbai", 19.08, 72.88], ["Chennai", 13.08, 80.27], ["Bengaluru", 12.97, 77.59], ["Hyderabad", 17.39, 78.49],
  ["Patna", 25.59, 85.14], ["Ranchi", 23.34, 85.31], ["Bhubaneswar", 20.3, 85.82], ["Guwahati", 26.14, 91.74], ["Lucknow", 26.85, 80.95],
  ["Kashmir|Srinagar", 34.08, 74.8], ["Agartala", 23.83, 91.28], ["Shillong", 25.58, 91.89], ["Imphal", 24.82, 93.94], ["Gangtok", 27.33, 88.61],
  ["Dhaka", 23.81, 90.41], ["Chattogram|Chittagong", 22.36, 91.78], ["Khulna", 22.85, 89.54], ["Rajshahi", 24.37, 88.6], ["Sylhet", 24.9, 91.87],
  ["Kathmandu", 27.72, 85.32], ["Islamabad", 33.68, 73.05], ["Colombo", 6.93, 79.86], ["Thimphu", 27.47, 89.64], ["Beijing", 39.9, 116.4],
  ["Washington", 38.9, -77.04], ["Moscow", 55.76, 37.62], ["London", 51.51, -0.13], ["Kyiv", 50.45, 30.52], ["Gaza", 31.5, 34.47], ["Tehran", 35.69, 51.39], ["Dubai", 25.2, 55.27]
].filter(([n]) => n).map(([n, lat, lon]) => ({ names: n.split("|"), name: n.split("|")[0], lat, lon }));
// In the order the text names them; a place within a few kilometres of one already found (a
// town and its district) is left out.
export const placesIn = text => {
  const hits = [];
  for (const p of PLACES) { let at = Infinity; for (const n of p.names) { const m = text.match(new RegExp(`(?<![\\p{L}\\p{M}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u")); if (m && m.index < at) at = m.index; } if (at < Infinity) hits.push({ at, p }); }
  const out = [];
  for (const { p } of hits.sort((a, b) => a.at - b.at)) if (!out.some(o => o.name === p.name || Math.hypot(o.lat - p.lat, o.lon - p.lon) < 0.12)) out.push({ name: p.name, lat: p.lat, lon: p.lon });
  return out.slice(0, 3);
};
// What the story is about, for the segment's icon.
const TOPICS = [["fire", /fire|blaze|explosion|blast|firefighters/i], ["crash", /accident|crash|collision|derail\w*|overturn\w*/i], ["crime", /police|arrest\w*|murder\w*|theft|robbery|accused|CBI|ED|probe|investigation|detain\w*|attack\w*|shoot\w*|bomb\w*|terror\w*|militant\w*/i],
  ["court", /court|high court|supreme court|judge|justice|case|verdict|ruling/i], ["vote", /election\w*|vote\w*|poll\w*|candidate\w*|commission|assembly|lok sabha/i], ["weather", /rain\w*|storm\w*|cyclone\w*|weather|temperature|cold|heat\w*|flood\w*|monsoon/i],
  ["health", /hospital\w*|treatment|dengue|patient\w*|health|doctor\w*/i], ["sport", /match\w*|cricket|football|goal\w*|wicket\w*|tournament\w*|olympic\w*/i],
  ["faith", /festival\w*|temple\w*|devotee\w*|puja|diwali|eid|fair/i], ["travel", /train\w*|metro|bus|flight\w*|airline\w*|ferry|road\w*|traffic/i], ["protest", /protest\w*|strike\w*|blockade\w*|march\w*|agitation\w*/i],
  ["money", /rupee\w*|price\w*|market\w*|share\w*|budget|tax\w*|bank\w*|inflation|GDP/i], ["school", /exam\w*|school\w*|universit\w*|student\w*|teacher\w*/i], ["politics", /minister\w*|government|BJP|Congress|party|parties|leader\w*|parliament/i]];
// A word must start where the match starts (so "bus" is not found in "business").
const atWordStart = re => new RegExp(`(?<![\\p{L}\\p{M}])(?:${re.source})`, "iu");
const TOPIC_RE = TOPICS.map(([k, re]) => [k, atWordStart(re)]);
export const topicOf = text => (TOPIC_RE.find(([, re]) => re.test(text)) || ["news"])[0];
const QUOTE = /[“"‘']([^”"’']{25,170})[”"’']/;
const words = t => new Set(String(t || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(w => w.length >= 3));
// The story of the hour: the biggest story in the AVO pool of the last three hours (most outlets
// and alerts first, then the newest), with its places, a quote from the report and the earlier
// stories on the same subject (a timeline).
async function storyOfHour(env, avo) {
  const recent = (avo || []).filter(x => Date.parse(x.at) > Date.now() - 3 * 3600e3 && x.voice?.length);
  const top = (recent.length ? recent : (avo || []).filter(x => x.voice?.length)).slice().sort((a, b) => (b.score || 0) - (a.score || 0) || String(b.at).localeCompare(String(a.at)))[0];
  if (!top) return null;
  const art = top.id && !String(top.id).startsWith("brk:") ? await env.DB.prepare("SELECT title, substr(body,1,4000) AS body, published_at FROM articles WHERE id=?").bind(top.id).first().catch(() => null) : null;
  const body = plain(art?.body || ""), lines = top.lines || [];
  // The map shows only the places the headline or the first two sentences name (a place further
  // down a report is often only a mention).
  const q = body.match(QUOTE);
  let timeline = [];
  if (art) {
    const W = words(top.title);
    const { results } = await env.DB.prepare(`SELECT title, published_at FROM articles WHERE status='published' AND lang='en' AND pulled_at IS NULL AND id<>? AND published_at>=? AND published_at<? ORDER BY published_at DESC LIMIT 200`)
      .bind(top.id, new Date(Date.now() - 48 * 3600e3).toISOString(), art.published_at).all().catch(() => ({ results: [] }));
    timeline = results.filter(r => { let n = 0; for (const w of words(r.title)) if (W.has(w)) n++; return n >= 2; }).slice(0, 4).map(r => ({ t: r.title, at: r.published_at })).reverse();
  }
  // A figure in each sentence, if it has one (the segment counts it up on screen).
  const figs = lines.map(l => { const m = l.match(FIG); const n = m ? toNum(m[1]) : 0; return n > 0 && !(m[2] === "years" && n > 150) ? { n, dec: /[.]/.test(m[1]), unit: m[2] } : null; });
  // No photographs: the story of the hour is told in the channel's own graphics (a search picture
  // can belong to another story).
  return { id: top.id, t: top.title, d: top.desk, at: top.at, lines, voice: top.voice, secs: top.secs, upd: !!top.upd, topic: topicOf(`${top.title} ${lines.slice(0, 2).join(" ")}`),
    places: placesIn(`${top.title} ${lines.slice(0, 2).join(" ")}`), figs, quote: q ? q[1].trim() : "", timeline };
}

const memo = new Map();
// The segments' material (refreshed once a minute). `voices` maps a story title to its
// newsreader line (the bulletin's), so a story the bulletin has voiced is read in the segment too.
export async function segmentsData(env, s, voices = new Map(), avo = []) {
  const hit = memo.get("segs");
  let base = hit && Date.now() - hit.at < 60e3 ? hit.value : null;
  if (!base) {
    const { results } = await env.DB.prepare(`SELECT id, title, category, substr(body,1,1200) AS body, published_at FROM articles WHERE status='published' AND lang='en' AND pulled_at IS NULL
      AND kind IN ('article','edition') AND published_at>=? ORDER BY published_at DESC LIMIT 120`).bind(new Date(Date.now() - 12 * 3600e3).toISOString()).all().catch(() => ({ results: [] }));
    const ids = results.map(r => r.id), pics = new Map();
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      (await env.DB.prepare(`SELECT article_id, url, credit FROM bulletin_images WHERE url<>'' AND article_id IN (${part.map(() => "?").join(",")})`).bind(...part).all().catch(() => ({ results: [] }))).results.forEach(r => pics.set(r.article_id, r));
    }
    const all = results.map(r => {
      const text = `${r.title} ${plain(r.body).slice(0, 600)}`, l = labelsOf(r.category, text);
      return { t: r.title, d: r.category, line: firstSentence(r.body), at: r.published_at, ...l, img: pics.has(r.id) ? `/api/tv/bimg/${encodeURIComponent(r.id)}?v=${encodeURIComponent((pics.get(r.id).url.split("/").pop() || "").slice(-12))}` : "", text };
    });
    const take = (f, n) => all.filter(f).slice(0, n).map(({ text, ...x }) => x);
    const numbers = [];
    for (const x of all) {
      const m = (`${x.t} ${x.line}`).match(FIG); if (!m) continue;
      const n = toNum(m[1]); if (!(n > 0) || (m[2] === "years" && n > 150)) continue;
      numbers.push({ n, dec: /[.]/.test(m[1]), unit: m[2], line: x.t, d: x.d, dk: x.dk });
      if (numbers.length >= 5) break;
    }
    base = {
      kolkata10: take(x => x.dk === "kolkata" || x.dk === "bengal", 10),
      world: take(x => x.dk === "world", 5),
      bangladesh: take(x => x.dk === "bangladesh", 5),
      sports: take(x => x.dk === "sports", 5),
      entertainment: take(x => x.d === "Entertainment", 5),
      lifestyle: take(x => x.d === "Lifestyle", 5),
      city: take(x => (x.dk === "kolkata" || x.dk === "bengal") && CITY.test(x.text), 4),
      numbers,
      onthisday: await onThisDay(env)
    };
    memo.set("segs", { at: Date.now(), value: base });
  }
  const voiced = list => list.map(x => voices.has(x.t) ? { ...x, ...voices.get(x.t) } : x);
  return {
    ...base,
    soth: await (async () => { const h = memo.get("soth"); if (h && Date.now() - h.at < 60e3) return h.value; const v = await storyOfHour(env, avo).catch(() => null); memo.set("soth", { at: Date.now(), value: v }); return v; })(),
    kolkata10: voiced(base.kolkata10), world: voiced(base.world), bangladesh: voiced(base.bangladesh), sports: voiced(base.sports), city: voiced(base.city),
    entertainment: voiced(base.entertainment), lifestyle: voiced(base.lifestyle),
    score: s.score?.on && s.score.text ? s.score.text : "",
    notice: s.notice?.on && s.notice.text ? s.notice.text : ""
  };
}
