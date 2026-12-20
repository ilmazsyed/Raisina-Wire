// The share card: the picture a story shows when it is shared on WhatsApp, Facebook, X or
// LinkedIn. A 1200×630 card in Raisina Wire's brand (src/brand.js, /brand/): the story's photo
// (or, without one, its desk's colour), the desk, the headline in Newsreader, the date and the
// Raisina Wire mark over the tricolour bar.
//
// Social apps need a real picture, so the card is drawn as a web page (/og/card/<slug>) and
// photographed once by Cloudflare's headless browser (Browser Rendering, free tier), from the
// minute cron for new stories and on demand for older ones. The JPEG is kept in D1 (og_cards)
// and served at /og/<slug>.jpg; until it exists that address sends the story's photo or the
// site card, as a picture.
import puppeteer from "@cloudflare/puppeteer";
import { getBySlug, isPublic } from "./store.js";
import { readerIssue } from "./magazine.js";

const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// The desks in their colours (the brand kit).
const DESK = { Geopolitics: "#0f5c8c", Diplomacy: "#0f5c8c", Analysis: "#0f5c8c", India: "#b4570e", World: "#2f6f4f", Markets: "#137a55", Energy: "#137a55", Security: "#b8141f" };
const deskName = c => ({ Diplomacy: "Geopolitics", Analysis: "Geopolitics", Energy: "Markets", Security: "Security & Crisis" })[c] || c || "Raisina Wire";
const KIND = { brief: "In brief", rewrite: "Just in", edition: "Edition", article: "Report" };
const MARK = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="g" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#d21c28"/><stop offset=".45" stop-color="#b8141f"/><stop offset="1" stop-color="#8f0d16"/></radialGradient></defs><rect width="100" height="100" rx="20" fill="url(#g)"/><g transform="translate(13 9) scale(.76)" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M50 12V22M47 12H53"/><path d="M27 46A23 22 0 0 1 73 46"/><path d="M33 37H67" stroke-width="4"/><path d="M24 46H76M26 51H74"/><path d="M31 51V61M37.3 51V61M43.6 51V61M49.9 51V61M56.2 51V61M62.5 51V61M68.8 51V61" stroke-width="4"/><path d="M23 61H77"/><path d="M14 66A5 4.5 0 0 1 24 66M76 66A5 4.5 0 0 1 86 66M12 66H26M74 66H88"/><path d="M8 70H92"/><path d="M14 70V81M20 70V81M26 70V81M32 70V81M38 70V81M44 70V81M50 70V81M56 70V81M62 70V81M68 70V81M74 70V81M80 70V81M86 70V81" stroke-width="4"/><path d="M6 81H94M4 86H96"/></g><rect x="32" y="82" width="12" height="5" fill="#FF671F"/><rect x="44" y="82" width="12" height="5" fill="#fff"/><rect x="56" y="82" width="12" height="5" fill="#046A38"/></svg>`;

export const cardPath = slug => `/og/${encodeURIComponent(slug)}.jpg`;

// The card page (photographed at 1200×630).
export function cardHTML(a) {
  const tone = DESK[a.category] || "#b8141f", photo = a.heroUrl || a.imageUrl || a.image || "";
  const title = String(a.title || ""), len = title.length;
  const size = len < 40 ? 70 : len < 70 ? 60 : len < 100 ? 50 : 44;
  let date = ""; try { date = new Date(a.publishedAt || Date.now()).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }); } catch { /* no date */ }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@500&family=Manrope:wght@700;800&family=Newsreader:opsz,wght@6..72,600;6..72,700&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden;background:#0f1422}
.c{position:relative;width:1200px;height:630px;overflow:hidden;color:#fff;font-family:Manrope,sans-serif;--t:${tone}}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(15,20,34,.97) 0%,rgba(15,20,34,.88) 44%,rgba(15,20,34,.35) 75%,rgba(15,20,34,.1) 100%),linear-gradient(0deg,rgba(15,20,34,.7),transparent 45%)}
.np{background:radial-gradient(ellipse 70% 90% at 88% 10%,color-mix(in srgb,var(--t) 70%,#fff 0%) 0%,transparent 60%),radial-gradient(ellipse 80% 80% at 0% 100%,#8f0d16 0%,transparent 60%),linear-gradient(135deg,#1b2334 0%,#0f1422 70%)}
.np .shade{background:none}
.sky{position:absolute;right:-30px;bottom:96px;width:620px;opacity:.12}
.edge{position:absolute;left:0;top:0;bottom:78px;width:12px;background:var(--t)}
.top{position:absolute;left:64px;right:56px;top:46px;display:flex;align-items:center;gap:18px}
.brand{display:flex;align-items:center;gap:14px}
.brand svg{width:64px;height:64px;border-radius:13px;box-shadow:0 10px 30px rgba(0,0,0,.4)}
.brand b{font:700 38px/1 Newsreader,serif;letter-spacing:-.01em}.brand b em{font-style:normal;color:#e9bd78}
.kind{margin-left:auto;padding:9px 18px;background:#b8141f;font:500 20px "DM Mono",monospace;letter-spacing:.14em;text-transform:uppercase}
.main{position:absolute;left:64px;bottom:120px;width:${photo ? 700 : 1040}px}
.tag{display:inline-block;margin-bottom:18px;padding:7px 16px;background:#fff;color:var(--t);font:800 24px Manrope,sans-serif;border-left:8px solid var(--t)}
h1{font:700 ${size}px/1.14 Newsreader,serif;text-shadow:0 6px 24px rgba(0,0,0,.45);display:-webkit-box;-webkit-line-clamp:${photo ? 4 : 3};-webkit-box-orient:vertical;overflow:hidden}
.bar{position:absolute;left:0;right:0;bottom:0;height:78px;display:flex;align-items:center;gap:22px;padding:0 56px 0 64px;background:linear-gradient(90deg,#8f0d16,#b8141f 60%,#8f0d16)}
.bar b{font:500 22px "DM Mono",monospace;letter-spacing:.16em}
.bar span{font:700 22px Manrope,sans-serif;opacity:.92}
.tri{margin-left:auto;display:flex;width:120px;height:8px}.tri i{flex:1}.tri i:nth-child(1){background:#FF671F}.tri i:nth-child(2){background:#fff}.tri i:nth-child(3){background:#046A38}
</style></head><body>
<div class="c ${photo ? "ph" : "np"}">
${photo ? `<img class="bg" src="${esc(photo)}" alt="">` : `<img class="sky" src="/brand/worldmap-dots.webp" alt="">`}
<div class="shade"></div><i class="edge"></i>
<div class="top"><span class="brand">${MARK}<b>Raisina <em>Wire</em></b></span><span class="kind">${esc(KIND[a.kind] || KIND.article)}</span></div>
<div class="main"><span class="tag">${esc(deskName(a.category))}</span><h1>${esc(title)}</h1></div>
<div class="bar"><b>RAISINAWIRE.CALIBREX.ORG</b><span>${esc(date)}</span><span class="tri"><i></i><i></i><i></i></span></div>
</div></body></html>`;
}

// The magazine's share card: the day's cover beside its cover line, the issue and three stories
// inside, in the magazine's own look (src/magreader.js). One per issue and language, kept in
// og_cards as "mag:<day>:<lang>".
const MAG_UI = {
  en: { mag: "The daily magazine", issue: "Issue", inside: "Inside", read: "Read the issue", font: "" },
  hi: { mag: "दैनिक पत्रिका", issue: "अंक", inside: "अंदर", read: "अंक पढ़ें", font: "Noto+Serif+Devanagari:wght@600;800" },
  bn: { mag: "দৈনিক পত্রিকা", issue: "সংখ্যা", inside: "ভেতরে", read: "সংখ্যাটি পড়ুন", font: "Noto+Serif+Bengali:wght@600;800" }
};
export const magCardPath = (day, lang = "en") => `/og/mag/${day}-${lang}.jpg`;
export function magCardHTML(is, lang = "en") {
  const ui = MAG_UI[lang] || MAG_UI.en, c = is.cover, line = String(c.line || ""), n = line.length;
  const size = n < 22 ? 92 : n < 36 ? 78 : n < 56 ? 64 : 52, csize = n < 22 ? 58 : n < 36 ? 46 : 38;
  const locale = { en: "en-IN", hi: "hi-IN", bn: "bn-IN" }[lang] || "en-IN";
  let date = ""; try { date = new Date(`${is.day}T00:00:00+05:30`).toLocaleDateString(locale, { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }); } catch { /* none */ }
  const num = x => Number(x).toLocaleString(locale);
  const w = line.trim().split(/\s+/), acc = w.length < 2 ? esc(line) : `${esc(w.slice(0, -1).join(" "))} <em>${esc(w[w.length - 1])}</em>`;
  const serif = lang === "en" ? "'Bodoni Moda',Georgia,serif" : `'${lang === "hi" ? "Noto Serif Devanagari" : "Noto Serif Bengali"}',serif`;
  const teasers = (c.teasers || []).slice(0, 3);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,700;0,6..96,800;1,6..96,600&family=Manrope:wght@600;700;800&family=Newsreader:ital,opsz,wght@1,6..72,400${ui.font ? `&family=${ui.font}` : ""}&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden;background:#0f0c0a}
.c{position:relative;width:1200px;height:630px;overflow:hidden;color:#fff;font-family:Manrope,sans-serif;background:radial-gradient(900px 600px at 80% -10%,#3a2f28 0%,#1b1613 55%,#0f0c0a 100%)}
.cv{position:absolute;left:58px;top:40px;width:412px;height:550px;overflow:hidden;background:radial-gradient(130% 90% at 80% 0%,#8a1424,#3d0911 46%,#140406);box-shadow:0 30px 60px -20px rgba(0,0,0,.9),0 0 0 1px rgba(220,194,138,.3);transform:rotate(-2.2deg)}
.cv img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%;filter:contrast(1.08) saturate(1.06) brightness(.94)}
.cv::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,4,3,.75) 0%,rgba(6,4,3,0) 30%,rgba(6,4,3,0) 45%,rgba(6,4,3,.9) 85%)}
.fr{position:absolute;inset:11px;border:1px solid rgba(220,194,138,.6);z-index:2}
.mast{position:absolute;z-index:3;left:24px;right:24px;top:22px;text-align:center;font:800 44px/1 'Bodoni Moda',serif;letter-spacing:-.005em;white-space:nowrap;border-bottom:1px solid rgba(220,194,138,.7);padding-bottom:10px}
.cl{position:absolute;z-index:3;left:26px;right:26px;bottom:34px;font:800 ${csize}px/.96 ${serif};text-wrap:balance}
.cl em,h1 em{font-style:italic;font-weight:600;color:#dcc28a}
${lang === "en" ? "" : ".cl em,h1 em{font-style:normal;font-weight:800}"}
.r{position:absolute;left:540px;right:60px;top:56px;bottom:48px;display:flex;flex-direction:column}
.k{display:flex;align-items:center;gap:16px;font:800 19px Manrope,sans-serif;letter-spacing:.26em;text-transform:uppercase;color:#dcc28a}
.k i{flex:1;height:1px;background:rgba(220,194,138,.5)}
.m{margin-top:14px;font:800 52px/1 'Bodoni Moda',serif;letter-spacing:-.005em}
.d{margin-top:10px;font:italic 400 24px Newsreader,serif;color:rgba(255,255,255,.8)}
h1{margin-top:auto;font:800 ${size}px/1 ${serif};letter-spacing:-.012em;text-wrap:balance}
.t{margin-top:22px;display:flex;flex-direction:column;gap:8px;border-top:2px solid #b8924a;padding-top:14px}
.t div{display:flex;gap:14px;align-items:baseline;font:700 21px/1.25 Manrope,${serif};color:#f3e9da}
.t b{font:700 20px 'Bodoni Moda',serif;color:#dcc28a;min-width:22px}
.u{margin-top:20px;display:flex;justify-content:space-between;font:700 17px Manrope,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:rgba(255,255,255,.65)}
.u span:last-child{color:#fff;background:#9e1020;padding:8px 14px;letter-spacing:.12em}
</style></head><body><div class="c">
<div class="cv">${c.image ? `<img src="${esc(c.image)}" alt="">` : ""}<i class="fr"></i><div class="mast">RAISINA WIRE</div><div class="cl">${acc}</div></div>
<div class="r"><div class="k">${esc(ui.mag)}<i></i>${esc(ui.issue)} ${esc(num(is.number))}</div><div class="m">Raisina Wire</div><div class="d">${esc(date)}</div>
<h1>${acc}</h1>
${teasers.length ? `<div class="t">${teasers.map((t, i) => `<div><b>${esc(num(i + 1))}</b><span>${esc(t)}</span></div>`).join("")}</div>` : ""}
<div class="u"><span>raisinawire.calibrex.org</span><span>${esc(ui.read)} →</span></div></div>
</div></body></html>`;
}
async function magRoute(url, env) {
  const p = url.pathname.match(/^\/og\/magcard\/(\d{4}-\d{2}-\d{2})\/(en|hi|bn)$/);
  if (p) {
    const is = await readerIssue(env, { day: p[1], lang: p[2] }).catch(() => null);
    if (!is?.cover) return new Response("Not found", { status: 404 });
    return new Response(magCardHTML(is, p[2]), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  }
  const j = url.pathname.match(/^\/og\/mag\/(\d{4}-\d{2}-\d{2})-(en|hi|bn)\.jpg$/);
  if (!j) return null;
  const [, day, lang] = j, key = `mag:${day}:${lang}`;
  const jpeg = (bytes, age = 86400) => new Response(bytes, { headers: { "content-type": "image/jpeg", "cache-control": `public, max-age=${age}` } });
  const is = await readerIssue(env, { day, lang }).catch(() => null);
  const row = await env.DB.prepare("SELECT img,title FROM og_cards WHERE slug=?").bind(key).first().catch(() => null);
  if (row?.img && (!is || row.title === is.cover?.line)) return jpeg(new Uint8Array(row.img));
  if (is?.cover && env.BROWSER && !await resting(env)) {
    const made = await renderSlugs(env, url.origin, [{ slug: key, title: is.cover.line, path: `/og/magcard/${day}/${lang}` }]).catch(() => null);
    if (made?.[0]) return jpeg(made[0]);
  }
  try {
    if (is?.cover?.image) { const r = await fetch(new URL(is.cover.image, url.origin)); if (r.ok) return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") || "image/jpeg", "cache-control": "public, max-age=600" } }); }
  } catch { /* fall through */ }
  const site = await env.ASSETS.fetch(new Request(new URL("/og-image.jpg", url.origin)));
  return new Response(site.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=600" } });
}

// /og/card/<slug> (the page to photograph) and /og/<slug>.jpg (the picture).
export async function ogRoute(url, env) {
  if (url.pathname.startsWith("/og/mag")) return magRoute(url, env);
  const m = url.pathname.match(/^\/og\/card\/([^/]+)$/);
  if (m) {
    const a = await getBySlug(env, decodeURIComponent(m[1])).catch(() => null);
    if (!isPublic(a)) return new Response("Not found", { status: 404 });
    return new Response(cardHTML(a), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  }
  const j = url.pathname.match(/^\/og\/([^/]+)\.jpg$/);
  if (!j) return null;
  const slug = decodeURIComponent(j[1]);
  const jpeg = (bytes, age = 86400) => new Response(bytes, { headers: { "content-type": "image/jpeg", "cache-control": `public, max-age=${age}` } });
  const row = await env.DB.prepare("SELECT img FROM og_cards WHERE slug=?").bind(slug).first().catch(() => null);
  if (row?.img) return jpeg(new Uint8Array(row.img));
  const a = await getBySlug(env, slug).catch(() => null);
  if (isPublic(a) && env.BROWSER && !await resting(env)) {
    const made = await renderSlugs(env, url.origin, [{ slug: a.slug, title: a.title }]).catch(() => null);
    if (made?.[0]) return jpeg(made[0]);
  }
  // Not possible now: the story's photo, else the site card, as a picture (not a redirect,
  // which some apps do not follow).
  try {
    const p = a && (a.heroUrl || a.imageUrl || a.image);
    if (p) { const r = await fetch(new URL(p, url.origin)); if (r.ok) return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") || "image/jpeg", "cache-control": "public, max-age=600" } }); }
  } catch { /* fall through */ }
  const site = await env.ASSETS.fetch(new Request(new URL("/og-image.jpg", url.origin)));
  return new Response(site.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=600" } });
}

const resting = async env => { const r = await env.DB.prepare("SELECT value FROM settings WHERE key='og_rest_until'").first().catch(() => null); return r && Date.parse(r.value) > Date.now(); };

// Photographs the cards of the given stories in one browser session; returns their JPEGs.
async function renderSlugs(env, origin, rows) {
  const browser = await puppeteer.launch(env.BROWSER), out = [], now = new Date().toISOString();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
    for (const r of rows) {
      try {
        await page.goto(`${origin}${r.path || `/og/card/${encodeURIComponent(r.slug)}`}`, { waitUntil: "networkidle0", timeout: 20000 });
        await page.evaluate(() => document.fonts.ready);
        const shot = await page.screenshot({ type: "jpeg", quality: 84 });
        const bytes = shot instanceof Uint8Array ? shot : new Uint8Array(shot);
        await env.DB.prepare("INSERT INTO og_cards (slug,title,img,created_at) VALUES (?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,img=excluded.img,created_at=excluded.created_at")
          .bind(r.slug, r.title, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), now).run();
        out.push(bytes);
      } catch (e) { console.error("og card", r.slug, e?.message || e); out.push(null); }
    }
  } finally { await browser.close().catch(() => {}); }
  return out;
}

// The minute cron: cards for stories published in the last two hours that have none (or whose
// headline changed). Older stories get theirs the first time it is asked for. A run that cannot
// open the browser (the free daily allowance used) rests for an hour.
export async function renderCards(env, origin, n = 3) {
  if (!env.BROWSER || !origin) return { skipped: !env.BROWSER ? "no browser binding" : "no site address" };
  if (await resting(env)) return { resting: true };
  const now = new Date(), since = new Date(Date.now() - 2 * 3600e3).toISOString();
  const { results } = await env.DB.prepare(`SELECT a.slug, a.title FROM articles a LEFT JOIN og_cards c ON c.slug=a.slug
    WHERE a.status='published' AND a.published_at<=? AND a.published_at>=? AND (c.slug IS NULL OR c.title<>a.title)
    ORDER BY a.published_at DESC LIMIT ?`).bind(now.toISOString(), since, n).all();
  if (!results.length) return { done: 0 };
  try { return { done: (await renderSlugs(env, origin, results)).filter(Boolean).length }; }
  catch (e) {
    await env.DB.prepare("INSERT INTO settings (key,value) VALUES ('og_rest_until',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(new Date(Date.now() + 3600e3).toISOString()).run().catch(() => {});
    throw e;
  }
}
