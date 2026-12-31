import { cached, liveWire, readArticle, marketBoard, LANG_FEEDS } from "./feeds.js";
import m0001 from "../migrations/0001_init.sql";
import m0002 from "../migrations/0002_platform_modules.sql";
import m0003 from "../migrations/0003_editorial_console.sql";
import m0004 from "../migrations/0004_app_completion.sql";
import m0005 from "../migrations/0005_editions_media_writers.sql";
import m0006 from "../migrations/0006_tags_views_alerts.sql";
import m0007 from "../migrations/0007_tts_audio.sql";
import m0008 from "../migrations/0008_community_votes.sql";
import m0009 from "../migrations/0009_translations.sql";
import m0010 from "../migrations/0010_community_language.sql";
import m0011 from "../migrations/0011_machine_translation.sql";
import m0012 from "../migrations/0012_live_images.sql";
import m0013 from "../migrations/0013_live_results.sql";
import m0014 from "../migrations/0014_audience.sql";
import m0015 from "../migrations/0015_guest_writers.sql";
import m0016 from "../migrations/0016_media_full.sql";
import m0017 from "../migrations/0017_article_video.sql";
import m0018 from "../migrations/0018_raisina_tv.sql";
import { tvSettings, saveTvSettings, setForce, tvPlaylist, tvAds, tvBreaking, saveAd, saveBreaking, saveOrder, tvOrderRows, tvInputs, saveInput, tvMusic, saveMusic } from "./channel.js";
import m0019 from "../migrations/0019_tv_sequences.sql";
import m0020 from "../migrations/0020_oauth.sql";
import m0021 from "../migrations/0021_lip_checks.sql";
import m0022 from "../migrations/0022_lip_hold.sql";
import m0023 from "../migrations/0023_wire_desk.sql";
import m0024 from "../migrations/0024_magazine.sql";
import m0025 from "../migrations/0025_explainers.sql";
import m0026 from "../migrations/0026_rx_tv.sql";
import m0027 from "../migrations/0027_rx_studio.sql";
import m0028 from "../migrations/0028_rx_tv_channels.sql";
import m0029 from "../migrations/0029_rx_tv_likes.sql";
import m0030 from "../migrations/0030_rx_tv_headline.sql";
import m0031 from "../migrations/0031_rx_og_cards.sql";
import m0032 from "../migrations/0032_rx_tv_vertical.sql";
import m0033 from "../migrations/0033_rx_bulletin_images.sql";
import m0034 from "../migrations/0034_rx_tv_keep.sql";
import m0035 from "../migrations/0035_rx_tv_cutins.sql";
import m0036 from "../migrations/0036_rx_avo.sql";
import m0037 from "../migrations/0037_rx_avo_manual.sql";
import m0038 from "../migrations/0038_rx_avo_pictures.sql";
import m0039 from "../migrations/0039_rx_tv_evergreen.sql";
import m0040 from "../migrations/0040_rx_avo_updates.sql";
import m0041 from "../migrations/0041_rx_hidden_langs.sql";
import m0042 from "../migrations/0042_rx_photo_checks.sql";
import m0043 from "../migrations/0043_rx_rundown_pcr.sql";
import m0044 from "../migrations/0044_rx_avo_bytes.sql";
import m0045 from "../migrations/0045_rx_programmes.sql";
import m0046 from "../migrations/0046_rx_ads.sql";
import m0047 from "../migrations/0047_rx_avo_extra.sql";
import m0048 from "../migrations/0048_rx_library.sql";
import m0049 from "../migrations/0049_rx_explainers.sql";
import m0050 from "../migrations/0050_rx_explainer_rotation.sql";
import m0051 from "../migrations/0051_rx_story_lang.sql";
import m0052 from "../migrations/0052_magazine_pool.sql";
import m0053 from "../migrations/0053_story_photos.sql";
import m0054 from "../migrations/0054_story_photos_retry.sql";
import m0055 from "../migrations/0055_rx_shorts.sql";
import m0056 from "../migrations/0056_magazine_heads.sql";
import m0057 from "../migrations/0057_anchor_refs.sql";
import m0058 from "../migrations/0058_agent.sql";
import { readerPictures, storyPhotosTick, storyPhotoRoute } from "./storyphotos.js";
import { handleExplainers, loadDeskIntros } from "./explainers.js";
import { magazineStep, readerIssue, issueList, handleMagazine } from "./magazine.js";
import { agentStep, agentState, sheetEdit, saveAgentCfg, agentTelegram, answerAsk, agentPhotos, agentKill } from "./agent.js";
import { runWireDesk, wireDeskReport, saveWireSettings, fetchSources, groupItems, writeJob, quota, wireReady } from "./wiredesk.js";
import { handleCharter, charterCheck, getCharter } from "./charter.js";
import { itemScene } from "./scenes.js";
import { handleExplainers as handleXpl, explainerForScreens } from "./explainer.js";
import { handleShorts, shortsStep, shortsForApp } from "./shorts.js";
import { libraryData, libraryPurge, libraryAvoKeep } from "./library.js";
import { bulletinImages, bulletinImageRoute } from "./bulletinimg.js";
import { prepareBulletinVoices, prepareLinks, voiceRoute } from "./bulletinvoice.js";
import { avoStep, avoImageRoute, avoPlayed, avoLog, avoFromBreaking, avoManualAdd, avoManualEdit, avoManualDelete, avoFromArticle, screenStory } from "./avo.js";
import { marketBrief } from "./markets.js";
import { handleControlRoom, control as ctlCommand } from "./controlroom.js";
import { serveClip, clipHousekeeping } from "./clips.js";
import { progPlayed, progHousekeeping } from "./progs.js";
import { adPlayed, seedBrandFilm } from "./ads.js";
import { handleHeads, prepareHeadVoices, headVoiceAgain } from "./headlines.js";
import { handleLrd, asrunPost, upNext } from "./liverundown.js";
import { applyVoice, handleVoice } from "./voicelab.js";
import { handleStudio } from "./studioapi.js";
import { indexNow } from "./indexnow.js";
import { briefStep, briefState, briefPick, saveBriefRules, sendBrief, telegramConnect, telegramHook, ownerTelegram } from "./ownerbrief.js";
import { ogRoute, renderCards } from "./ogcard.js";
import { renderSocialCard } from "./socialcard.js";
import { handleExtras, tvExtras, weather as delhiWeather, weatherBrief } from "./extras.js";
import { rundownHousekeeping, rundownCues } from "./rundown.js";
import { shortsList, CHANNELS, tvSettings as chSettings, saveTvSettings as saveChSettings, newOutputKey, setBreaking, tvState, clearTvCache, checkKey, promos as tvPromos, copyImage, cutins as tvCutins } from "./tvchannel.js";
import { parseYouTubeRef, refreshSources, refreshSource, playlistTitle, ytUsage, ytReady, addChannelSource, ownChannel, ownerOf, NOT_OWN } from "./youtube.js";
import { videoHeadlines } from "./wiredesk.js";
import { categorize } from "./feeds.js";
export { TvControl } from "./control.js";

import { setGuestWriters, isBuiltIn } from "./writers.js";
import { recordEvent, audienceReport, countPush } from "./audience.js";
import { tvAudienceReport, tvLive } from "./tvaudience.js";
import { liveResults } from "./results.js";
import { handleTts } from "./tts.js";
import { anchorLines, liveReads, lipLines, allLines, ANCHORS, engineOf, lineId, READ, spoken, refOf } from "./anchors.js";
import { VOICED } from "./anchor-voices.js";
// Every headline Raisina TV can show (the anchor reads them): breaking lines, Breaking Headlines,
// the News Update sets and the desk's own set.
const tvHeads = ({ breaking = [], recent = [], sets = [], pinset = null }) => [...new Set([...breaking, ...recent.map(r => r.text), ...sets.flatMap(st => (st.items || []).map(i => i.text)), ...(pinset?.on ? pinset.items : [])].filter(Boolean))];
import { editions } from "./editions.js";
import editionBodies from "./edition-bodies.json";
import seedHi from "./translations/hi.json";
import seedBn from "./translations/bn.json";
import { ARTICLE_COLS, toArticle, listPublished, getBySlug, blocksToText, splitTags, tagSlug, isPublic, textHash, WRITERS, DEFAULT_WRITER } from "./store.js";
import { LANGS, isLang, localiseArticles, localisePage, PAGES, pageVer } from "./translate.js";
import { mtReady, translateFields, translateBody } from "./mt.js";
import { vapidKeys, createAlert, drainAlerts } from "./push.js";
import { renderPage, sitemap, newsSitemap, robots, feed, PAGE_PATTERN } from "./seo.js";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-cache", // editorial data must show changes at once; wire/markets set their own short caching
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type, authorization"
};

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...headers } });
}
function err(message, status = 400) { return json({ error: message }, status, { "cache-control": "no-store" }); }
function randomId() { return crypto.randomUUID(); }
function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
function hex(bytes) { return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join(""); }
async function sha256(value) { return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))); }
// Cloudflare Workers reject PBKDF2 above 100,000 iterations, so that is the ceiling.
// The count is stored with each hash ("salt:hash:iterations") so it can be raised later.
const PBKDF2_ITERATIONS = 100000;
async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations, hash: "SHA-256" }, key, 256);
  return b64(bits);
}
async function passwordHash(password, salt) {
  return `${salt}:${await pbkdf2(password, salt, PBKDF2_ITERATIONS)}:${PBKDF2_ITERATIONS}`;
}
async function verifyPassword(password, stored) {
  const [salt, expected, iterations] = (stored || "").split(":");
  if (!salt || !expected) return false;
  return (await pbkdf2(password, salt, Number(iterations) || 180000)) === expected;
}
function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function getCookie(request, name) {
  const all = request.headers.get("Cookie") || "";
  const match = all.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return match ? match.slice(name.length + 1) : null;
}
// Apply pending migrations/ on first database use, so a new D1 database needs no manual setup.
// Uses wrangler's own d1_migrations table, so `wrangler d1 migrations apply` sees them as applied.
const MIGRATIONS = [["0001_init.sql", m0001], ["0002_platform_modules.sql", m0002], ["0003_editorial_console.sql", m0003], ["0004_app_completion.sql", m0004], ["0005_editions_media_writers.sql", m0005], ["0006_tags_views_alerts.sql", m0006], ["0007_tts_audio.sql", m0007], ["0008_community_votes.sql", m0008], ["0009_translations.sql", m0009], ["0010_community_language.sql", m0010], ["0011_machine_translation.sql", m0011], ["0012_live_images.sql", m0012], ["0013_live_results.sql", m0013], ["0014_audience.sql", m0014], ["0015_guest_writers.sql", m0015], ["0016_media_full.sql", m0016], ["0017_article_video.sql", m0017], ["0018_raisina_tv.sql", m0018], ["0019_tv_sequences.sql", m0019], ["0020_oauth.sql", m0020], ["0021_lip_checks.sql", m0021], ["0022_lip_hold.sql", m0022], ["0023_wire_desk.sql", m0023], ["0024_magazine.sql", m0024], ["0025_explainers.sql", m0025], ["0026_rx_tv.sql", m0026], ["0027_rx_studio.sql", m0027], ["0028_rx_tv_channels.sql", m0028], ["0029_rx_tv_likes.sql", m0029], ["0030_rx_tv_headline.sql", m0030], ["0031_rx_og_cards.sql", m0031], ["0032_rx_tv_vertical.sql", m0032], ["0033_rx_bulletin_images.sql", m0033], ["0034_rx_tv_keep.sql", m0034], ["0035_rx_tv_cutins.sql", m0035], ["0036_rx_avo.sql", m0036], ["0037_rx_avo_manual.sql", m0037], ["0038_rx_avo_pictures.sql", m0038], ["0039_rx_tv_evergreen.sql", m0039], ["0040_rx_avo_updates.sql", m0040], ["0041_rx_hidden_langs.sql", m0041], ["0042_rx_photo_checks.sql", m0042], ["0043_rx_rundown_pcr.sql", m0043], ["0044_rx_avo_bytes.sql", m0044], ["0045_rx_programmes.sql", m0045], ["0046_rx_ads.sql", m0046], ["0047_rx_avo_extra.sql", m0047], ["0048_rx_library.sql", m0048], ["0049_rx_explainers.sql", m0049], ["0050_rx_explainer_rotation.sql", m0050], ["0051_rx_story_lang.sql", m0051], ["0052_magazine_pool.sql", m0052], ["0053_story_photos.sql", m0053], ["0054_story_photos_retry.sql", m0054], ["0055_rx_shorts.sql", m0055], ["0056_magazine_heads.sql", m0056], ["0057_anchor_refs.sql", m0057], ["0058_agent.sql", m0058]];
let schemaReady = null;
function sqlStatements(sql) {
  return sql.replace(/--[^\n]*/g, "").split(";").map(x => x.trim()).filter(Boolean);
}
async function migrate(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const { results } = await db.prepare("SELECT name FROM d1_migrations").all();
  const applied = new Set(results.map(r => r.name));
  for (const [name, sql] of MIGRATIONS) {
    if (applied.has(name)) continue;
    await db.batch([...sqlStatements(sql).map(q => db.prepare(q)), db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name)]);
  }
  await seedEditions(db, applied);
  await backfillTextHashes(db);
  await seedTranslations(db, applied);
}
// Stories saved before text fingerprints existed get one, so the control room can tell when the
// English has changed since a translation was written.
async function backfillTextHashes(db) {
  const { results } = await db.prepare("SELECT id,title,dek,topic,hero_caption,tags,body FROM articles WHERE text_hash='' LIMIT 500").all();
  if (results.length) await db.batch(await Promise.all(results.map(async r => db.prepare("UPDATE articles SET text_hash=? WHERE id=?").bind(await textHash(r), r.id))));
}
// Hindi and Bengali versions bundled with the site (src/translations/), written in a Claude
// session for the existing editions and pages. Copied in once; versions saved in the control
// room are never overwritten.
async function seedTranslations(db, applied) {
  const seeds = { hi: seedHi, bn: seedBn };
  const count = Object.values(seeds).reduce((n, x) => n + Object.keys(x.articles || {}).length + Object.keys(x.pages || {}).length, 0);
  const marker = `seed_translations_${count}`;
  if (!count || applied.has(marker)) return;
  const now = new Date().toISOString(), stmts = [];
  const insert = (kind, ref, lang, ver, t, tags = "[]") => db.prepare(`INSERT OR IGNORE INTO translations (kind,ref,lang,src_ver,title,dek,topic,hero_caption,tags,body,status,model,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'manual','claude-session',?)`)
    .bind(kind, ref, lang, ver, t.title, t.dek || "", t.topic || "", t.heroCaption || "", tags, t.body ?? t.html ?? "", now);
  for (const [lang, seed] of Object.entries(seeds)) {
    for (const [slug, t] of Object.entries(seed.articles || {})) {
      const e = editions.find(x => x.slug === slug), row = await db.prepare("SELECT id,tags FROM articles WHERE slug=?").bind(slug).first();
      if (!e || !row) continue;
      // The English these were translated from: the bundled edition.
      const tags = splitTags(e.topic.replace(/ · /g, ",")).join(",");
      const ver = await textHash({ title: e.title, dek: e.dek, topic: e.topic, hero_caption: "", tags, body: blocksToText(editionBodies[e.slug]?.blocks) });
      const labels = splitTags(row.tags).map((x, i) => t.tags?.[i] || x);
      stmts.push(insert("article", row.id, lang, ver, t, JSON.stringify(labels)));
    }
    for (const [key, t] of Object.entries(seed.pages || {})) if (PAGES[key]) stmts.push(insert("page", key, lang, await pageVer(key), t));
  }
  stmts.push(db.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES (?)").bind(marker));
  await db.batch(stmts);
}
// The LinkedIn editions bundled with the site are copied into the articles table once, so the
// CMS can edit them. Existing rows (same slug) are never overwritten.
const EDITION_CATEGORY = { "shadow-war": "Security", "iron-dome-east": "Security", "dhaka-reset": "Diplomacy", "delhis-red-line": "Security", "deterrence-without-firing": "Security",
  "naravane-midnight-call": "Security", "cia-invisible-front": "Analysis", "pakistan-1971-moment": "Geopolitics", "begging-bowls-terror-hubs": "Geopolitics",
  "bangladesh-breaking-point": "Geopolitics", "silent-superpower": "India", "iran-500m-masterstroke": "Diplomacy", "himalayan-tunnel": "Security" };
async function seedEditions(db, applied) {
  const marker = `seed_editions_${editions.length}`;
  if (applied.has(marker)) return;
  const now = new Date().toISOString();
  await db.batch([
    ...editions.map(e => db.prepare(`INSERT OR IGNORE INTO articles (id,slug,kind,title,dek,topic,tags,body,category,status,writer,published_at,image_url,source_url,created_at,updated_at)
      VALUES (?,?,'edition',?,?,?,?,?,?,'published','ilmaz-syed',?,?,?,?,?)`).bind(`ed-${e.slug}`, e.slug, e.title, e.dek, e.topic, splitTags(e.topic.replace(/ · /g, ",")).join(","), blocksToText(editionBodies[e.slug]?.blocks),
      EDITION_CATEGORY[e.slug] || "Analysis", new Date(`${e.date}T09:00:00+05:30`).toISOString(), e.image, e.url, now, now)),
    db.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES (?)").bind(marker)
  ]);
}
async function ensureSchema(env) {
  if (!schemaReady) schemaReady = migrate(env.DB).catch(e => { schemaReady = null; throw e; });
  await schemaReady;
  await refreshWriters(env);
}
// Guest writers (control room → Writers) join the built-in ones; re-read every 30 seconds.
let writersAt = 0;
async function refreshWriters(env, force = false) {
  if (!force && Date.now() - writersAt < 30e3) return;
  writersAt = Date.now();
  const { results } = await env.DB.prepare("SELECT key,name,role,bio,photo FROM writers ORDER BY created_at").all().catch(() => ({ results: null }));
  if (results) setGuestWriters(results);
}
// The autopublisher signs in with "Authorization: Bearer <PUBLISH_TOKEN>" (a Worker secret) and
// acts as the built-in admin. Tokens shorter than 24 characters are ignored.

// OAuth 2.1 for external MCP clients. The legacy PUBLISH_TOKEN remains independent.
const oauthB64url = bytes => b64(bytes).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
const oauthRandom = (n=32) => oauthB64url(crypto.getRandomValues(new Uint8Array(n)));
const oauthHtml = body => new Response("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Raisina Wire authorisation</title><style>body{margin:0;background:#0b1220;color:#eef2f7;font:16px system-ui;display:grid;min-height:100vh;place-items:center}.panel{width:min(440px,calc(100% - 40px));padding:30px;border:1px solid #344154;border-radius:18px;background:#111c2d;box-sizing:border-box}h1{font-size:24px}p{color:#bac7d8;line-height:1.5}input{box-sizing:border-box;width:100%;padding:13px;margin:7px 0 14px;border-radius:8px;border:1px solid #526176;background:#0b1220;color:white}button{width:100%;padding:14px;border:0;border-radius:8px;background:#c49a48;color:#111;font-weight:700;font-size:16px;cursor:pointer}</style></head><body><main class=panel>"+body+"</main></body></html>",{headers:{"content-type":"text/html;charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
const oauthMeta = origin => ({issuer:origin,authorization_endpoint:origin+"/oauth/authorize",token_endpoint:origin+"/oauth/token",registration_endpoint:origin+"/oauth/register",response_types_supported:["code"],grant_types_supported:["authorization_code","refresh_token"],code_challenge_methods_supported:["S256"],token_endpoint_auth_methods_supported:["none"],scopes_supported:["mcp:tools"]});
async function oauthUser(env,email,password) {
 const row=await env.DB.prepare("SELECT id,email,display_name,role,password_hash FROM users WHERE email=?").bind(email).first();
 if(await isAdminLogin(env,email,password)){const hash=await passwordHash(password,oauthRandom(16));if(row)await env.DB.prepare("UPDATE users SET role='admin',password_hash=? WHERE id=?").bind(hash,row.id).run();else await env.DB.prepare("INSERT INTO users (id,email,display_name,password_hash,role) VALUES (?,?,?,?,'admin')").bind(randomId(),email,"Raisina Wire Administrator",hash).run();return await env.DB.prepare("SELECT id,email,display_name,role FROM users WHERE email=?").bind(email).first();}
 if(!row || !(await verifyPassword(password,row.password_hash)) || !["admin","editor"].includes(row.role))return null;return row;
}
async function oauthHandle(request,env) {
 const u=new URL(request.url),origin=u.origin,path=u.pathname;
 if(path==="/.well-known/oauth-authorization-server"&&request.method==="GET")return json(oauthMeta(origin),200,{"cache-control":"public, max-age=300"});
 if((path==="/.well-known/oauth-protected-resource"||path==="/.well-known/oauth-protected-resource/mcp")&&request.method==="GET")return json({resource:origin+"/mcp",authorization_servers:[origin],bearer_methods_supported:["header"],scopes_supported:["mcp:tools"]},200,{"cache-control":"public, max-age=300"});
 if(path==="/oauth/register"&&request.method==="POST"){
  const b=await request.json().catch(()=>null),name=String(b?.client_name||"MCP client").slice(0,120),redirects=Array.isArray(b?.redirect_uris)?b.redirect_uris:[];
  if(!redirects.length||redirects.length>10||redirects.some(x=>typeof x!=="string"||x.length>1000||(!/^https:\/\//.test(x)&&!/^http:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(x))))return err("Valid redirect_uris are required.",400);
  const id=oauthRandom(24);await env.DB.prepare("INSERT INTO oauth_clients (client_id,client_name,redirect_uris) VALUES (?,?,?)").bind(id,name,JSON.stringify([...new Set(redirects)])).run();
  return json({client_id:id,client_name:name,redirect_uris:redirects,token_endpoint_auth_method:"none",grant_types:["authorization_code","refresh_token"],response_types:["code"]},201,{"cache-control":"no-store"});
 }
 if(path==="/oauth/authorize"&&request.method==="GET"){
  const p=u.searchParams,client=await env.DB.prepare("SELECT * FROM oauth_clients WHERE client_id=?").bind(p.get("client_id")||"").first(),redirect=p.get("redirect_uri")||"",resource=p.get("resource")||origin+"/mcp";let allowed=[];try{allowed=JSON.parse(client?.redirect_uris||"[]")}catch{}
  if(!client||!allowed.includes(redirect)||p.get("response_type")!=="code"||p.get("code_challenge_method")!=="S256"||!/^[A-Za-z0-9_-]{43,128}$/.test(p.get("code_challenge")||"")||resource!==origin+"/mcp"||!p.get("state"))return err("Invalid OAuth authorization request.",400);
  const fields=["client_id","redirect_uri","response_type","code_challenge","code_challenge_method","state","scope","resource"].map(k=>"<input type=hidden name='"+k+"' value='"+String(p.get(k)||"").replace(/&/g,"&amp;").replace(/"/g,"&quot;")+"'>").join("");
  return oauthHtml("<h1>Connect Raisina Wire</h1><p>"+client.client_name.replace(/[&<>"]/g,"") +" is requesting access to Raisina Wire editorial tools. Sign in with your staff account and approve to continue.</p><form method=post action=/oauth/authorize>"+fields+"<label>Email</label><input name=email type=email autocomplete=username required><label>Password</label><input name=password type=password autocomplete=current-password required><label><input style='width:auto' type=checkbox name=approve value=yes required> I approve access to Raisina Wire publishing tools.</label><button>Approve and connect</button></form><p>Access is revocable. Your existing Claude publishing token is not changed.</p>");
 }
 if(path==="/oauth/authorize"&&request.method==="POST"){
  const p=await request.formData(),get=k=>String(p.get(k)||""),client=await env.DB.prepare("SELECT * FROM oauth_clients WHERE client_id=?").bind(get("client_id")).first();let redirects=[];try{redirects=JSON.parse(client?.redirect_uris||"[]")}catch{}
  const redirect=get("redirect_uri"),resource=get("resource");
  if(!client||!redirects.includes(redirect)||get("response_type")!=="code"||get("code_challenge_method")!=="S256"||!/^[A-Za-z0-9_-]{43,128}$/.test(get("code_challenge"))||resource!==origin+"/mcp"||get("approve")!=="yes"||!get("state"))return err("Invalid OAuth approval request.",400);
  const email=get("email").trim().toLowerCase(),password=get("password"),ip=request.headers.get("cf-connecting-ip")||"unknown",keys=[["oauth:"+email,8],["ip:"+ip,30]];
  if(await loginBlocked(env,keys))return err("Too many sign-in attempts. Wait 15 minutes and try again.",429);
  const user=await oauthUser(env,email,password);
  if(!user){await recordLoginFailure(env,keys);return oauthHtml("<h1>Sign-in failed</h1><p>Use an administrator or editor account. Please restart the connection from ChatGPT.</p>");}
  await clearLoginFailures(env,keys);const code=oauthRandom(32),scope=get("scope")||"mcp:tools",now=Math.floor(Date.now()/1000);
  await env.DB.prepare("INSERT INTO oauth_codes (code_hash,client_id,user_id,redirect_uri,code_challenge,scope,resource,expires_at) VALUES (?,?,?,?,?,?,?,?)").bind(await sha256(code),client.client_id,user.id,redirect,get("code_challenge"),scope,resource,now+300).run();
  const target=new URL(redirect);target.searchParams.set("code",code);target.searchParams.set("state",get("state"));return Response.redirect(target.toString(),302);
 }
 if(path==="/oauth/token"&&request.method==="POST"){
  const p=await request.formData(),get=k=>String(p.get(k)||""),grant=get("grant_type"),clientId=get("client_id"),client=await env.DB.prepare("SELECT client_id FROM oauth_clients WHERE client_id=?").bind(clientId).first();if(!client)return err("Invalid client.",401);
  const now=Math.floor(Date.now()/1000),access=oauthRandom(32),refresh=oauthRandom(48),expires=now+3600;
  if(grant==="authorization_code"){
   const codeHash=await sha256(get("code")),verifier=get("code_verifier"),row=await env.DB.prepare("SELECT * FROM oauth_codes WHERE code_hash=? AND client_id=?").bind(codeHash,clientId).first();
   if(!row||row.used_at||row.expires_at<=now||row.redirect_uri!==get("redirect_uri")||! /^[A-Za-z0-9._~-]{43,128}$/.test(verifier))return err("Invalid or expired authorization code.",400);
   const challenge=oauthB64url(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));if(challenge!==row.code_challenge)return err("PKCE verification failed.",400);
   const used=await env.DB.prepare("UPDATE oauth_codes SET used_at=? WHERE code_hash=? AND used_at IS NULL AND expires_at>?").bind(now,codeHash,now).run();if(!used.meta.changes)return err("Authorization code already used.",400);
   await env.DB.batch([env.DB.prepare("INSERT INTO oauth_access_tokens (token_hash,client_id,user_id,resource,scope,expires_at) VALUES (?,?,?,?,?,?)").bind(await sha256(access),clientId,row.user_id,row.resource,row.scope,expires),env.DB.prepare("INSERT INTO oauth_refresh_tokens (token_hash,client_id,user_id,resource,scope,expires_at) VALUES (?,?,?,?,?,?,?)").bind(await sha256(refresh),clientId,row.user_id,row.resource,row.scope,now+2592000)]);
   return json({access_token:access,token_type:"Bearer",expires_in:3600,refresh_token:refresh,scope:row.scope},200,{"cache-control":"no-store","pragma":"no-cache"});
  }
  if(grant==="refresh_token"){
   const oldHash=await sha256(get("refresh_token")),old=await env.DB.prepare("SELECT * FROM oauth_refresh_tokens WHERE token_hash=? AND client_id=? AND revoked_at IS NULL AND expires_at>?").bind(oldHash,clientId,now).first();if(!old)return err("Invalid or expired refresh token.",400);
   const revoked=await env.DB.prepare("UPDATE oauth_refresh_tokens SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL").bind(oldHash).run();if(!revoked.meta.changes)return err("Refresh token already used.",400);
   await env.DB.batch([env.DB.prepare("INSERT INTO oauth_access_tokens (token_hash,client_id,user_id,resource,scope,expires_at) VALUES (?,?,?,?,?,?)").bind(await sha256(access),clientId,old.user_id,old.resource,old.scope,expires),env.DB.prepare("INSERT INTO oauth_refresh_tokens (token_hash,client_id,user_id,resource,scope,expires_at) VALUES (?,?,?,?,?,?,?)").bind(await sha256(refresh),clientId,old.user_id,old.resource,old.scope,now+2592000)]);
   return json({access_token:access,token_type:"Bearer",expires_in:3600,refresh_token:refresh,scope:old.scope},200,{"cache-control":"no-store","pragma":"no-cache"});
  }
  return err("Unsupported grant_type.",400);
 }
 return null;
}

async function publisherUser(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const bearer = header.slice(7).trim();
  const secret = String(env.PUBLISH_TOKEN || "");
  // Preserve the legacy Claude/autopublisher token exactly: same env secret, comparison and admin identity.
  if (secret.length >= 24 && adminEmail(env) && (await sha256(bearer)) === (await sha256(secret))) {
    const find = () => env.DB.prepare("SELECT id,email,display_name,role FROM users WHERE email=?").bind(adminEmail(env)).first();
    let row = await find();
    if (!row) { await env.DB.prepare("INSERT INTO users (id,email,display_name,password_hash,role) VALUES (?,?,?,?,'admin')").bind(randomId(), adminEmail(env), "Ilmaz Syed", "").run(); row = await find(); }
    return { ...row, role: "admin" };
  }
  const token = await env.DB.prepare("SELECT users.id,users.email,users.display_name,users.role FROM oauth_access_tokens JOIN users ON users.id=oauth_access_tokens.user_id WHERE oauth_access_tokens.token_hash=? AND oauth_access_tokens.expires_at>? AND oauth_access_tokens.resource=?").bind(await sha256(bearer), Math.floor(Date.now()/1000), new URL(request.url).origin + "/mcp").first();
  return token && ["admin","editor"].includes(token.role) ? token : null;
}
async function currentUser(request, env) {
  if (!env.DB) return null;
  await ensureSchema(env);
  if (request.headers.has("Authorization")) return publisherUser(request, env);
  const token = getCookie(request, "rw_session");
  if (!token) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT users.id, users.email, users.display_name, users.role FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?"
  ).bind(tokenHash, Math.floor(Date.now()/1000)).first();
  return row || null;
}
function slugify(s) { return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90) || randomId(); }
function allowedRoles(user, roles) { return user && roles.includes(user.role); }
const isStaff = user => allowedRoles(user, ["admin", "editor"]);
const httpsUrl = (v, max = 1500) => { const s = String(v || "").trim().slice(0, max); return /^https:\/\//i.test(s) ? s : ""; };
// Images: an HTTPS URL, an uploaded image (/media/…) or bundled artwork (/editions/…).
// A story video: one of the site's own explainers (/videos/…) or an https MP4/WebM.
const videoRef = v => { const s = String(v || "").trim().slice(0, 1500); return /^\/videos\/[\w.-]+\.(mp4|webm)$/.test(s) || /^https:\/\/\S+\.(mp4|webm)(\?\S*)?$/.test(s) ? s : ""; };
const imageRef = v => { const s = String(v || "").trim().slice(0, 1500); return /^\/(media|editions)\/[\w.-]+$/.test(s) ? s : httpsUrl(s); };
const writerKey = v => WRITERS.some(w => w.key === v) ? v : DEFAULT_WRITER;
const tagsValue = v => splitTags(Array.isArray(v) ? v.join(",") : v).map(t => t.slice(0, 40)).join(",");
const truthy = v => v === true || v === "on" || v === "true" || v === "1";
// Alerts are on by default; the newsroom can switch one off for a single item.
const wantsAlert = v => !(v === false || v === "false" || v === "0" || v === "off");
// A story alert goes out when the story is public; a scheduled story's alert waits for the cron.
async function storyAlert(env, ctx, user, row) {
  const live = row.status === "published" && row.published_at && row.published_at <= new Date().toISOString();
  if (!live) { await env.DB.prepare("UPDATE articles SET alert_state='pending' WHERE id=?").bind(row.id).run(); return "pending"; }
  await createAlert(env, ctx, { title: row.kind === "edition" ? "New Raisina Wire edition" : "New on Raisina Wire", body: row.title, url: `/${row.kind === "edition" ? "edition" : "article"}/${encodeURIComponent(row.slug)}`, userId: user?.id });
  await env.DB.prepare("UPDATE articles SET alert_state='sent' WHERE id=?").bind(row.id).run();
  return "sent";
}
// Push services the Worker may call (PUSH_ALLOW_HOSTS adds hosts for local testing).
const PUSH_HOSTS = [/(^|\.)fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.api\.chrome\.google\.com$/];
function pushEndpointOk(env, v) {
  try {
    const u = new URL(String(v));
    const extra = String(env.PUSH_ALLOW_HOSTS || "").split(",").map(x => x.trim()).filter(Boolean);
    if (extra.includes(u.hostname)) return true;
    return u.protocol === "https:" && PUSH_HOSTS.some(r => r.test(u.hostname));
  } catch { return false; }
}
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|curl|wget|python|headless/i;
// A slug that is free in `table`: "my-title", then "my-title-2", "my-title-3"…
async function uniqueSlug(env, table, wanted, exceptId = null) {
  const base = slugify(wanted);
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? base : `${base.slice(0, 84)}-${i}`;
    const row = await env.DB.prepare(`SELECT id FROM ${table} WHERE slug=?`).bind(slug).first();
    if (!row || row.id === exceptId) return slug;
  }
  return `${base.slice(0, 70)}-${randomId().slice(0, 8)}`;
}
async function audit(env, user, action, type, id, details) {
  await env.DB.prepare("INSERT INTO audit_log (id,actor_id,action,target_type,target_id,details) VALUES (?,?,?,?,?,?)").bind(randomId(), user.id, action, type, id, JSON.stringify(details || {})).run();
}
// Sign-in throttling: 8 failures per email and 30 per address in 15 minutes.
const LOGIN_WINDOW = 15 * 60;
async function loginBlocked(env, keys) {
  const now = Math.floor(Date.now() / 1000);
  for (const [key, limit] of keys) {
    const row = await env.DB.prepare("SELECT failures,window_start FROM login_attempts WHERE key=?").bind(key).first();
    if (row && now - row.window_start < LOGIN_WINDOW && row.failures >= limit) return true;
  }
  return false;
}
async function recordLoginFailure(env, keys) {
  const now = Math.floor(Date.now() / 1000);
  for (const [key] of keys) {
    await env.DB.prepare(`INSERT INTO login_attempts (key,failures,window_start) VALUES (?,1,?)
      ON CONFLICT(key) DO UPDATE SET failures=CASE WHEN ?-window_start>=? THEN 1 ELSE failures+1 END,
      window_start=CASE WHEN ?-window_start>=? THEN ? ELSE window_start END`).bind(key, now, now, LOGIN_WINDOW, now, LOGIN_WINDOW, now).run();
  }
}
const clearLoginFailures = (env, keys) => Promise.all(keys.map(([key]) => env.DB.prepare("DELETE FROM login_attempts WHERE key=?").bind(key).run()));
// Built-in admin: ADMIN_EMAIL is a plain var, ADMIN_PASSWORD a Worker secret (never in the repo).
function adminEmail(env) { return String(env.ADMIN_EMAIL || "").trim().toLowerCase(); }
async function isAdminLogin(env, email, password) {
  if (!env.ADMIN_PASSWORD || !adminEmail(env) || email !== adminEmail(env)) return false;
  return (await sha256(password)) === (await sha256(env.ADMIN_PASSWORD));
}

async function gdeltNews(url) {
  const q = url.searchParams.get("q") || "(geopolitics OR diplomacy OR security OR conflict)";
  const safeQ = q.slice(0, 220);
  const api = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  api.searchParams.set("query", safeQ);
  api.searchParams.set("mode", "ArtList");
  api.searchParams.set("format", "json");
  api.searchParams.set("sort", "DateDesc");
  api.searchParams.set("maxrecords", "30");
  api.searchParams.set("timespan", "24h");
  const response = await fetch(api, { headers: { "user-agent": "RaisinaWire/1.0 (editorial research)" } });
  if (!response.ok) throw new Error(`GDELT returned ${response.status}`);
  const data = await response.json();
  const articles = (data.articles || []).map((a, i) => ({
    id: `${a.url || a.title || i}`,
    title: a.title || "Untitled report",
    url: a.url || "#",
    domain: a.domain || "",
    sourceCountry: a.sourcecountry || "",
    language: a.language || "",
    publishedAt: a.seendate || "",
    image: a.socialimage || "",
    tone: a.tone ?? null,
    source: "GDELT / publisher"
  })).filter(a => a.url.startsWith("http"));
  return { source: "GDELT DOC 2.0", updatedAt: new Date().toISOString(), query: safeQ, articles };
}

// Where a story came from stays in the control room; readers never see it.
const hideSource = ({ sourceUrl, ...a }) => a;

/* ---------- Hindi and Bengali for news text (src/mt.js) ---------- */
const reqLang = url => { const l = url.searchParams.get("lang"); return isLang(l) ? l : ""; };
// The live wire in Hindi or Bengali: the language's own publishers, plus the English headlines
// and summaries translated. Readers get what is already translated at once; new headlines are
// translated in the background (and by the cron) and appear on the next refresh.
// The live feed (the home page's "Latest", the Live page, the ticker): Raisina Wire's own stories,
// newest first: the wire desk's reports and briefs and the desk's own. No other outlet is named.
async function wireIn(env, ctx, lang) {
  const list = await localiseArticles(env, lang, await listPublished(env, { limit: 80 }));
  const desk = c => ({ Diplomacy: "Geopolitics", Energy: "Markets", Analysis: "Geopolitics" })[c] || c;
  const items = list.map(a => ({ title: a.title, url: a.href, href: a.href, summary: a.dek || "", publishedAt: a.publishedAt, category: desk(a.category), image: a.imageUrl || a.heroUrl || "", own: true }));
  return { updatedAt: new Date().toISOString(), sources: [], items };
}
async function mtLive(env, lang, item, updates) {
  await translateFields(env, lang, [item], ["title", "summary"]);
  const bodies = await Promise.all(updates.map(u => translateBody(env, lang, u.body)));
  updates.forEach((u, i) => { if (bodies[i] !== u.body) { u.body = bodies[i]; u.mt = true; } });
}
// Ticker text without the editor's formatting marks (**bold**, [links](…), # headings).
const plainText = t => String(t || "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*|__|`|^#+\s*/gm, "").replace(/\s+/g, " ").trim();
// Raisina TV's feed: running order, ad settings, breaking lines, the ticker and the break-in switch.
// Lip-synced clips the GitHub Action "Raisina TV lip sync" has rendered and SyncNet passed: each
// carries its line's sound. "lipv3:<id>": only the mouth is Wav2Lip's, on the seamless resting loop
// (`hold`: frames the picture starts late, for the hand-back to the loop). A line without one yet
// keeps its "lipv2:<id>" clip (whole face redrawn: the eyes jumped when she began) until it is
// remade. Older silent clips ("lip:<id>") are never used.
async function tvLips(env) {
  const rows = (await env.DB.prepare("SELECT t.key, c.hold_frames FROM tts_audio t LEFT JOIN lip_checks c ON c.id = substr(t.key, 7) WHERE t.voice LIKE 'lipsv3:%' OR t.voice LIKE 'lipsv2:%'").all().catch(() => ({ results: [] }))).results;
  const out = new Map();
  for (const r of rows) {
    const k = String(r.key), id = k.slice(6), v = k.startsWith("lipv3:") ? 3 : 2;
    if (v === 3 || !out.has(id)) out.set(id, { v, hold: v === 3 ? Number(r.hold_frames) || 0 : 0 });
  }
  return out;
}
const lipUrl = (id, c) => (c ? `/api/tv/lip/${id}${c.v === 3 ? `?v=3&h=${c.hold}` : ""}` : null);
// The live reads the channel is waiting for (recorded by the GitHub Action "Raisina TV live reads").
async function tvVoiceTodo(env, ctx) {
  const settings = await tvSettings(env), f = await cached("tv", 5e3, () => tvFeed(env, ctx, ""));
  const reads = await liveReads({ breaking: (await tvBreaking(env)).map(b => b.text), inputs: (await tvInputs(env)).filter(i => i.source), force: settings.force, heads: tvHeads({ breaking: f.breaking, recent: f.recent, sets: f.sets, pinset: settings.pinset }) });
  const have = reads.length ? new Set((await env.DB.prepare(`SELECT key FROM tts_audio WHERE key IN (${reads.map(() => "?").join(",")})`).bind(...reads.map(r => r.id)).all()).results.map(r => r.key)) : new Set();
  return { reads, todo: settings.seq.anchors === false ? [] : reads.filter(r => !have.has(r.id)) };
}
// Lines whose clip couldn't pass the sync check: not rendered again until the control room asks.
async function lipFailed(env) {
  const rows = (await env.DB.prepare("SELECT id FROM lip_checks WHERE status='failed'").all().catch(() => ({ results: [] }))).results;
  return new Set(rows.map(r => r.id));
}
// The lip-synced clips the channel is waiting for (rendered by the GitHub Action "Raisina TV lip sync").
async function tvLipsTodo(env) {
  await loadDeskIntros(env);
  const [all, lips, lines, failed] = await Promise.all([lipLines(), tvLips(env), tvLines(env), lipFailed(env)]);
  const have = new Set([...lips].filter(([, c]) => c.v === 3).map(([id]) => id));
  const todo = all.filter(l => !have.has(l.id) && !failed.has(l.id) && (VOICED.has(l.id) || lines.has(l.id)))
    .map(l => ({ ...l, audio: VOICED.has(l.id) ? `/anchors/voice/${l.id}.mp3` : `/api/tv/voice/${l.id}` }));
  return { all, todo };
}
// The anchors' own lines (hello, bulletins, intros…) recorded by the GitHub Action "Raisina TV anchor
// voices" (Chatterbox) into D1 (voice "line:<anchor>"; kept, unlike live reads).
async function tvLines(env) {
  const rows = (await env.DB.prepare("SELECT key FROM tts_audio WHERE voice LIKE 'line:%'").all().catch(() => ({ results: [] }))).results;
  return new Set(rows.map(r => r.key));
}
async function tvLinesTodo(env) {
  await loadDeskIntros(env);
  const have = await tvLines(env), todo = [];
  for (const k of Object.keys(ANCHORS)) {
    if (engineOf(k) !== "chatterbox") continue;
    for (const t of allLines(k)) { const id = await lineId(k, t); if (!VOICED.has(id) && !have.has(id)) todo.push({ id, anchor: k, text: t, say: spoken(t), engine: "chatterbox", kokoro: ANCHORS[k].kokoro, ref: refOf(k) }); }
  }
  return todo;
}
// GitHub's own schedule runs these Actions only now and then, so the Worker's cron starts them
// whenever there is work waiting (needs the Worker secret GITHUB_DISPATCH_TOKEN: a fine-grained
// GitHub token for this repository with "Actions: read and write").
// The Explainer Desk sends a film to be made at once (the cron also checks every ten minutes).
async function dispatchExplainer(env) {
  if (!env.GITHUB_DISPATCH_TOKEN) return;
  const repo = env.GITHUB_REPO || "ilmazsyed/Raisina-Wire";
  await fetch(`https://api.github.com/repos/${repo}/actions/workflows/explainer-render.yml/dispatches`, { method: "POST", headers: { authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "raisina-wire", "content-type": "application/json" }, body: JSON.stringify({ ref: "main" }) });
}
async function dispatchTv(env) {
  if (!env.GITHUB_DISPATCH_TOKEN) return;
  const m = new Date().getUTCMinutes(), repo = env.GITHUB_REPO || "ilmazsyed/Raisina-Wire";
  const run = async file => {
    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${file}/dispatches`, { method: "POST", headers: { authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "raisina-wire-cron", "content-type": "application/json" }, body: JSON.stringify({ ref: "main" }) });
    if (!r.ok) console.error(`dispatch ${file}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  };
  if (m % 10 === 3 && (await tvVoiceTodo(env, null)).todo.length) await run("live-reads.yml");
  if (m % 15 === 4 && (await tvLipsTodo(env)).todo.length) await run("anchor-lips.yml");
  if (m % 15 === 9 && (await tvLinesTodo(env)).length) await run("anchor-voices.yml");
  if (m % 10 === 6 && (await env.DB.prepare("SELECT 1 FROM explainers WHERE status='queued' LIMIT 1").first().catch(() => null))) await run("explainer-render.yml");
}
async function tvFeed(env, ctx, lang) {
  await loadDeskIntros(env);
  const settings = await tvSettings(env);
  const [playlist, ads, breaking, stories, live, inputs, music, liveUps] = await Promise.all([
    tvPlaylist(env, settings), tvAds(env), tvBreaking(env),
    listPublished(env, { limit: 40 }).then(l => localiseArticles(env, lang, l)),
    env.DB.prepare("SELECT c.slug,c.title,(SELECT body FROM live_updates u WHERE u.coverage_id=c.id ORDER BY created_at DESC LIMIT 1) AS latest,(SELECT created_at FROM live_updates u WHERE u.coverage_id=c.id ORDER BY created_at DESC LIMIT 1) AS latestAt FROM live_coverage c WHERE c.status='live' ORDER BY c.started_at DESC LIMIT 5").all().then(r => r.results),
    tvInputs(env), tvMusic(env),
    env.DB.prepare("SELECT c.title,u.body,u.created_at AS at FROM live_updates u JOIN live_coverage c ON c.id=u.coverage_id WHERE c.status='live' ORDER BY u.created_at DESC LIMIT 10").all().then(r => r.results)
  ]);
  const markets = await cached("markets", 45e3, marketBoard).catch(() => null);
  const wire = await cached(`wire${lang}`, 90e3, () => wireIn(env, ctx, lang)).catch(() => ({ items: [] }));
  const [wxNow, wxBrief] = await Promise.all([delhiWeather(env).catch(() => null), weatherBrief(env).catch(() => null)]);
  if (lang) { await translateFields(env, lang, playlist, ["title", "description"], { cacheOnly: true }); await translateFields(env, lang, [...live, ...liveUps], ["title", "latest", "body"], { cacheOnly: true }); }
  // Short enough for one TV line: end at a full sentence if one fits, else at a word, with "…".
  const clipText = (t, n) => { if (t.length <= n) return t; const c = t.slice(0, n), end = Math.max(c.lastIndexOf(". "), c.lastIndexOf("? "), c.lastIndexOf("! ")); return end > n * 0.5 ? c.slice(0, end + 1) : `${c.slice(0, c.lastIndexOf(" ")).replace(/[,;:\s]+$/, "")}…`; };
  // A live update for the screen: whole sentences only. The first sentence, plus the next while
  // they fit in about 200 characters (the ticker); a very long first sentence is still shown whole.
  // Headline sets on TV take the first sentence alone (limit 0), so they read at a glance.
  const sentences = (t, limit = 200) => { const raw = String(t || "").split(/(?<=[.!?]["”’)\]]*)\s+(?=["“‘(]?[A-Z0-9])/), parts = []; for (const p of raw) { if (parts.length && /(?:\b[A-Z]|\b(?:Mr|Mrs|Ms|Dr|St|No|vs|Gen|Lt|Col|Sr|Jr|Rs|approx))\.$/.test(parts[parts.length - 1])) parts[parts.length - 1] += ` ${p}`; else parts.push(p); } let out = ""; for (const p of parts) { if (out && (`${out} ${p}`).length > limit) break; out = out ? `${out} ${p}` : p; } return out.trim(); };
  // Wire headlines without the publisher's own tail (" | The Hindu", " - BBC News"): the source is shown anyway.
  const cleanTitle = (t, src) => { let x = String(t || "").trim().replace(/\s+\|\s*[^|]{0,60}$/, ""); if (src) x = x.replace(new RegExp(`\\s+[-–—]\\s+${String(src).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), ""); return x.trim() || String(t || "").trim(); };
  // News Update: headline sets by topic, five each (the desk's stories first, then the wire).
  const byTopic = new Map();
  const okImg = u => u && /^(https:|\/)/.test(u) ? u : null;
  for (const h of [...stories.map(a => ({ t: a.title, c: a.category, src: "Raisina Wire", img: okImg(a.heroUrl || a.imageUrl || a.image) })), ...(wire.items || []).map(i => ({ t: cleanTitle(i.title, i.source), c: i.category, src: i.source, img: okImg(i.image) }))]) {
    if (!h.c || !h.t) continue;
    const l = byTopic.get(h.c) || []; if (l.length < 5 && !l.some(x => x.t === h.t)) l.push(h); byTopic.set(h.c, l);
  }
  const sets = [...byTopic.entries()].filter(([, l]) => l.length >= 5).map(([topic, l]) => ({ topic, items: l.map(x => ({ text: x.t, source: x.src, ...(x.img ? { img: x.img } : {}) })) }));
  if (liveUps.length >= 3) sets.unshift({ topic: "Live", live: true, items: liveUps.slice(0, 5).map(u => ({ text: sentences(plainText(u.body), 0), source: String(u.title || "").split(/[:;—|]/)[0].trim().slice(0, 28) })) });
  const input = inputs.find(i => i.onAir && i.source);
  // The breaking ticker runs from the live wires, newest first across live coverage and the wire
  // (the editor's breaking lines lead it, added in the player).
  const isoAt = t => { const x = String(t || ""); return x && !x.includes("T") ? `${x.replace(" ", "T")}Z` : x; };
  const newest = (a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0);
  const shortTitle = t => String(t || "").split(/[:;—|]/)[0].trim().slice(0, 28);
  const wireNew = [...(wire.items || [])].filter(i => i.title).map(i => ({ ...i, at: isoAt(i.publishedAt) })).sort(newest);
  const ticker = [
    ...live.map(c => ({ kind: "live", at: isoAt(c.latestAt), text: c.latest ? `${shortTitle(c.title)}: ${sentences(plainText(c.latest))}` : c.title, href: `/coverage/${encodeURIComponent(c.slug)}` })),
    ...wireNew.slice(0, 24).map(i => ({ kind: "wire", at: i.at, text: cleanTitle(i.title, i.source), source: i.source }))
  ].sort(newest);
  // Breaking Headlines (the opener): the newest ten across live updates and the wire, with times.
  const recent = [
    ...liveUps.map(u => ({ text: sentences(plainText(u.body), 0), source: shortTitle(u.title), at: isoAt(u.at), live: true })),
    ...wireNew.slice(0, 20).map(i => ({ text: cleanTitle(i.title, i.source), source: i.source, at: i.at, ...(okImg(i.image) ? { img: okImg(i.image) } : {}) }))
  ].filter(x => x.text && x.at).sort(newest).slice(0, 10);
  // If the wire can't be reached, the desk's own latest stories keep the ticker running.
  if (ticker.length < 8) ticker.push(...stories.slice(0, 8).map(a => ({ kind: "story", text: a.title, href: a.href })));
  // AVO stories: the desk's newest stories with a picture, each read over its picture.
  const avo = stories.filter(a => okImg(a.heroUrl || a.imageUrl || a.image)).slice(0, 10).map(a => ({ title: a.title, dek: a.dek || "", category: ({ Diplomacy: "Geopolitics", Energy: "Markets", Analysis: "Geopolitics" })[a.category] || a.category || "News", img: okImg(a.heroUrl || a.imageUrl || a.image), href: a.href }));
  // The AI anchors (English channel): their intros before explainers, and their short lines.
  // An explainer made from a story Ilmaz Syed wrote is his Editor's Pick.
  let anchors = null;
  if (!lang && settings.seq.anchors !== false) {
    const srcs = playlist.map(v => String(v.mediaUrl || "").split("?")[0]).filter(Boolean);
    const picks = srcs.length ? new Set((await env.DB.prepare(`SELECT video_url FROM articles WHERE status='published' AND writer='ilmaz-syed' AND video_url IN (${srcs.map(() => "?").join(",")})`).bind(...srcs).all()).results.map(r => r.video_url)) : new Set();
    const heads = tvHeads({ breaking: breaking.map(b => b.text), recent, sets: [...sets, { items: avo.map(x => ({ text: x.title })) }], pinset: settings.pinset });
    const reads = await liveReads({ breaking: breaking.map(b => b.text), inputs: input ? [input] : [], force: settings.force, heads });
    const voiced = reads.length ? new Set((await env.DB.prepare(`SELECT key FROM tts_audio WHERE key IN (${reads.map(() => "?").join(",")})`).bind(...reads.map(r => r.id)).all()).results.map(r => r.key)) : new Set();
    // Headlines the anchor has recorded: shown text -> its read.
    const headReads = Object.fromEntries(heads.map(t => [t, reads.find(r => r.text === READ.head(t) && voiced.has(r.id))]).filter(([, r]) => r).map(([t, r]) => [t, `/api/tv/voice/${r.id}`]));
    const [lips, lines] = await Promise.all([tvLips(env), tvLines(env)]);
    anchors = { ...await anchorLines({ playlist: playlist.map(v => ({ id: v.id, src: v.mediaUrl, editorPick: picks.has(String(v.mediaUrl || "").split("?")[0]) })), input, breaking: breaking.map(b => b.text), force: settings.force, voiced, lips, lines }), reads: headReads };
  }
  return { anchors, on: settings.on, qr: settings.qr, every: settings.every, perBreak: settings.perBreak, skippable: settings.skippable, force: settings.force || null,
    playlist: playlist.map(v => ({ id: v.id, title: v.title, description: v.description, category: v.category, src: v.mediaUrl, thumb: v.thumbnailUrl, publishedAt: v.publishedAt })),
    ads: ads.filter(a => a.src).map(a => ({ id: a.id, title: a.title, src: a.src })), breaking: breaking.map(b => b.text), ticker, recent,
    seq: settings.seq, pinset: settings.pinset?.on && settings.pinset.items.length ? settings.pinset : null, sets,
    markets: (markets?.overview || []).filter(q => q.value != null).slice(0, 8).map(q => ({ label: q.label, value: q.value, pct: q.changePct, currency: q.currency })),
    // The market board after every bulletin: India, global, currencies and commodities.
    marketGroups: (markets?.groups || []).filter(g => ["india", "global", "fx", "commodities"].includes(g.id)).map(g => ({ id: g.id, name: g.name, items: g.items.filter(q => q && q.value != null).slice(0, 6).map(q => ({ label: q.label, value: q.value, pct: q.changePct, currency: q.currency })) })).filter(g => g.items.length),
    weather: wxNow && wxNow.temp != null ? { city: "New Delhi", temp: wxNow.temp, text: wxNow.text, humidity: wxNow.humidity,
      cities: ["Mumbai", "Bengaluru", "Kolkata", "Chennai", "Hyderabad", "Srinagar", "Guwahati", "Lucknow"].map(n => (wxBrief?.places || []).find(p => p.en === n)).filter(Boolean).map(p => ({ en: p.en, t: p.temp, text: p.kindEn })) } : null,
    avo,
    promo: [...new Set([...stories.map(a => a.heroUrl || a.imageUrl || a.image), ...playlist.map(v => v.thumbnailUrl)].filter(x => x && /^(https:|\/)/.test(x)))].slice(0, 18),
    input: input ? { id: input.id, title: input.title, ...input.source } : null,
    music: music.filter(m => m.src).map(m => ({ id: m.id, title: m.title, src: m.src })),
    updatedAt: new Date().toISOString() };
}
// Stories without an editor's translation: machine-translated, and marked so the reader says so.
async function mtArticles(env, lang, list, opts) {
  if (!list.length || !mtReady(env)) return;
  await translateFields(env, lang, list, ["title", "dek", "topic", "heroCaption"], opts);
  for (const a of list) {
    if (a.body !== undefined) { const b = await translateBody(env, lang, a.body); if (b !== a.body) { a.body = b; a.mt = true; } }
    if (a.mt) { a.lang = lang; a.machine = true; }
  }
}
// Cron: translate new headlines, live coverage and stories ahead of readers, so their pages
// come from the D1 cache. Every five minutes; the daily cap in src/mt.js still applies.
async function mtWarm(env) {
  if (!mtReady(env) || new Date().getUTCMinutes() % 5) return;
  for (const lang of LANGS) {
    await wireIn(env, null, lang);
    const live = await env.DB.prepare("SELECT id,title,summary FROM live_coverage WHERE status='live'").all();
    for (const c of live.results) {
      const ups = await env.DB.prepare("SELECT body FROM live_updates WHERE coverage_id=? ORDER BY created_at DESC LIMIT 30").bind(c.id).all();
      await mtLive(env, lang, c, ups.results);
    }
    const list = (await localiseArticles(env, lang, await listPublished(env, { limit: 40 }))).filter(a => a.lang === "en");
    const at = (Math.floor(Date.now() / 300e3) * 3) % Math.max(list.length, 1);
    for (const a of list.slice(at, at + 3)) { const full = await getBySlug(env, a.slug); if (full) await mtArticles(env, lang, [full]); }
  }
}

const MCP_TOOLS = [
  { name:"publisher_health", description:"Check public Raisina Wire API health.", inputSchema:{type:"object",properties:{}} },
  { name:"list_articles", description:"List articles and editions in the editorial system.", inputSchema:{type:"object",properties:{}} },
  { name:"create_article_draft", description:"Create an article or edition as a draft. Never publishes or sends alerts.", inputSchema:{type:"object",required:["title","body"],properties:{kind:{type:"string",enum:["article","edition"]},title:{type:"string"},dek:{type:"string"},topic:{type:"string"},category:{type:"string"},tags:{type:"array",items:{type:"string"}},writer:{type:"string"},body:{type:"string"},sourceUrl:{type:"string"},imageUrl:{type:"string"},heroUrl:{type:"string"},heroCaption:{type:"string"},videoUrl:{type:"string"}}} },
  { name:"update_article", description:"Update an existing article. Publishing requires explicit editor approval; notify remains false.", inputSchema:{type:"object",required:["id","changes"],properties:{id:{type:"string"},changes:{type:"object"}}} },
  { name:"list_live_coverage", description:"List live coverage records.", inputSchema:{type:"object",properties:{}} },
  { name:"create_live_draft", description:"Create live coverage in draft status.", inputSchema:{type:"object",required:["title"],properties:{title:{type:"string"},summary:{type:"string"},slug:{type:"string"},imageUrl:{type:"string"},socialUrl:{type:"string"},heroCaption:{type:"string"}}} },
  { name:"post_live_update", description:"Post a live coverage update; push notification remains disabled.", inputSchema:{type:"object",required:["id","body"],properties:{id:{type:"string"},body:{type:"string"},sourceUrl:{type:"string"},mediaUrl:{type:"string"}}} },
  { name:"list_media", description:"List multimedia items.", inputSchema:{type:"object",properties:{}} },
  { name:"create_media_draft", description:"Create a multimedia item in draft status.", inputSchema:{type:"object",required:["title","mediaUrl"],properties:{title:{type:"string"},mediaUrl:{type:"string"},mediaType:{type:"string",enum:["video","short","image","gallery","audio","embed"]},category:{type:"string"},thumbnailUrl:{type:"string"},description:{type:"string"}}} },
  { name:"list_events", description:"List editorial events and briefings.", inputSchema:{type:"object",properties:{}} },
  { name:"create_event", description:"Create an event. This publishes immediately; call only after explicit editor approval.", inputSchema:{type:"object",required:["title","startsAt"],properties:{title:{type:"string"},description:{type:"string"},eventType:{type:"string"},startsAt:{type:"string"},access:{type:"string",enum:["public","member","premium"]},notify:{type:"boolean",default:false}}} },
  { name:"list_alerts", description:"List recent reader alerts.", inputSchema:{type:"object",properties:{}} },
  { name:"send_reader_alert", description:"Send a reader alert immediately. Call only after explicit approval of exact headline, body and destination.", inputSchema:{type:"object",required:["title","url"],properties:{title:{type:"string"},body:{type:"string"},url:{type:"string"}}} },
  { name:"list_translations", description:"List articles and pages with Hindi and Bengali translation status.", inputSchema:{type:"object",properties:{}} },
  { name:"get_translation", description:"Get the English source and existing Hindi or Bengali translation for an article or page.", inputSchema:{type:"object",required:["ref","lang"],properties:{kind:{type:"string",enum:["article","page"],default:"article"},ref:{type:"string"},lang:{type:"string",enum:["hi","bn"]}}} },
  { name:"save_translation", description:"Save a complete Hindi or Bengali translation for an article or page. Save only after editorial review; this does not publish a new English article.", inputSchema:{type:"object",required:["ref","lang","translation"],properties:{kind:{type:"string",enum:["article","page"],default:"article"},ref:{type:"string"},lang:{type:"string",enum:["hi","bn"]},translation:{type:"object",required:["title","body"],properties:{title:{type:"string"},dek:{type:"string"},topic:{type:"string"},heroCaption:{type:"string"},tags:{type:"array",items:{type:"string"}},body:{type:"string"}}}}} }
];
async function handleMcp(request, env, ctx) {
  const url = new URL(request.url);
  if (request.method === "GET") return new Response("Raisina Wire MCP endpoint. Use Streamable HTTP POST.", {status:405,headers:{"content-type":"text/plain","allow":"POST, OPTIONS"}});
  if (request.method !== "POST") return new Response("Method not allowed",{status:405});
  const user = await currentUser(request, env);
  if (!isStaff(user)) return json({error:"Publisher authentication required."},401,{"cache-control":"no-store","www-authenticate":'Bearer resource_metadata="' + url.origin + '/.well-known/oauth-protected-resource/mcp", scope="mcp:tools"'});
  const rpc = await request.json().catch(()=>null);
  if (!rpc || rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") return json({jsonrpc:"2.0",id:rpc?.id??null,error:{code:-32600,message:"Invalid JSON-RPC request"}},400);
  // MCP notifications have no id and must not receive a JSON-RPC response.
  if (rpc.method === "notifications/initialized" && !("id" in rpc)) return new Response(null,{status:202,headers:{"cache-control":"no-store"}});
  if (!("id" in rpc)) return new Response(null,{status:202,headers:{"cache-control":"no-store"}});
  const result = (value) => json({jsonrpc:"2.0",id:rpc.id,result:value},200,{"cache-control":"no-store"});
  if (rpc.method === "initialize") return result({protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"raisina-wire-publisher",version:"1.0.0"}});
  if (rpc.method === "ping") return result({});
  if (rpc.method === "tools/list") return result({tools:MCP_TOOLS});
  if (rpc.method !== "tools/call") return json({jsonrpc:"2.0",id:rpc.id,error:{code:-32601,message:"Method not found"}},200);
  const name=rpc.params?.name, a=rpc.params?.arguments||{};
  const routes = {
    publisher_health:["GET","/api/health",null],
    list_articles:["GET","/api/admin/articles",null],
    create_article_draft:["POST","/api/admin/articles",{...a,status:"draft",notify:false}],
    update_article:["PUT","/api/admin/articles/"+encodeURIComponent(a.id||""),{...(a.changes||{}),notify:false}],
    list_live_coverage:["GET","/api/admin/live",null],
    create_live_draft:["POST","/api/admin/live",{...a,status:"draft",notify:false}],
    post_live_update:["POST","/api/admin/live/"+encodeURIComponent(a.id||"")+"/updates",{body:a.body,sourceUrl:a.sourceUrl,mediaUrl:a.mediaUrl,notify:false}],
    list_media:["GET","/api/admin/media",null],
    create_media_draft:["POST","/api/admin/media",{...a,status:"draft"}],
    list_events:["GET","/api/admin/events",null],
    create_event:["POST","/api/events",{...a,notify:false}],
    list_alerts:["GET","/api/admin/alerts",null],
    send_reader_alert:["POST","/api/admin/alerts",a],
    list_translations:["GET","/api/admin/translations",null]
  };
  if(name==="get_translation" || name==="save_translation") {
    const kind=a.kind==="page"?"page":"article", ref=String(a.ref||""), lang=String(a.lang||"");
    if(!ref || !["hi","bn"].includes(lang)) return json({jsonrpc:"2.0",id:rpc.id,error:{code:-32602,message:"ref and lang (hi or bn) are required"}},200);
    const path="/api/admin/translations/"+kind+"/"+encodeURIComponent(ref)+"/"+lang;
    routes[name]=[name==="get_translation"?"GET":"PUT",path,name==="save_translation"?a.translation:null];
    if(name==="save_translation" && (!a.translation || typeof a.translation!=="object")) return json({jsonrpc:"2.0",id:rpc.id,error:{code:-32602,message:"translation object is required"}},200);
  }
  const route=routes[name];
  if(!route) return json({jsonrpc:"2.0",id:rpc.id,error:{code:-32602,message:"Unknown tool"}},200);
  if(name==="update_article" && !a.id) return json({jsonrpc:"2.0",id:rpc.id,error:{code:-32602,message:"id is required"}},200);
  if(name==="post_live_update" && !a.id) return json({jsonrpc:"2.0",id:rpc.id,error:{code:-32602,message:"id is required"}},200);
  const headers=new Headers({"authorization":request.headers.get("authorization")||""});
  if(route[2]) headers.set("content-type","application/json");
  const downstream=new Request(new URL(route[1],url.origin),{method:route[0],headers,body:route[2]?JSON.stringify(route[2]):undefined});
  const response=await api(downstream,env,ctx);
  const raw=await response.text();
  let payload; try{payload=JSON.parse(raw)}catch{payload={message:raw}}
  const textValue=JSON.stringify(payload);
  return result({content:[{type:"text",text:textValue}],isError:!response.ok});
}

async function api(request, env, ctx) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: JSON_HEADERS });
  if (url.pathname === "/mcp") return handleMcp(request, env, ctx);

  if (url.pathname === "/api/health") return json({ ok: true, service: "Raisina Wire API", time: new Date().toISOString(), database: Boolean(env.DB) }, 200, { "cache-control":"no-store" });

  if (url.pathname === "/api/news") {
    try { return json(await gdeltNews(url)); }
    catch (e) { return json({ source: "GDELT DOC 2.0", updatedAt: null, articles: [], error: "Live news feed temporarily unavailable", detail: e.message }, 502); }
  }
  if (url.pathname === "/api/markets") {
    return json(await cached("markets", 45e3, marketBoard), 200, { "cache-control":"public, max-age=45, s-maxage=60" });
  }
  if (url.pathname === "/api/wire") {
    const lang = reqLang(url);
    return json(await cached(`wire${lang}`, 90e3, () => wireIn(env, ctx, lang)), 200, { "cache-control":"public, max-age=60, s-maxage=90" });
  }
  if (url.pathname === "/api/read") return err("Not available.", 404);   // (other outlets' pages are no longer shown)
  if (url.pathname === "/api/read-retired") {
    const target = url.searchParams.get("url") || "";
    const optOut = String(env.PUBLISHER_OPT_OUT || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
    const lang = reqLang(url);
    const result = await cached(`read:${lang}:${target}`, 10 * 60e3, async () => {
      const r = await readArticle(target, { optOut });
      if (lang && r.ok) { await translateFields(env, lang, [r], ["title", "description"]); await translateFields(env, lang, r.blocks || [], ["x"]); if ((r.blocks || []).some(b => b.mt)) r.mt = true; }
      else if (lang && r.title) await translateFields(env, lang, [r], ["title"]);
      return r;
    });
    return json(result, 200, { "cache-control":"public, max-age=600, s-maxage=600" });
  }
  if (url.pathname === "/api/config") {
    return json({ appName: env.APP_NAME || "Raisina Wire", linkedinUrl: env.LINKEDIN_URL || "", registrationEnabled: Boolean(env.DB), marketProviderConfigured: true, marketProvider: "keyless public feeds", marketRefreshSeconds: 60 });
  }

  if (!env.DB) return err("Database is not configured. Add a D1 binding before using account and publishing features.", 503);
  try { await ensureSchema(env); } catch (e) { return err("The database could not be prepared. Try again shortly.", 503); }

  if (url.pathname === "/api/auth/register" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    const displayName = String(body.displayName || "").trim().slice(0, 80);
    const password = String(body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || displayName.length < 2 || password.length < 12) {
      return err("Enter a valid email, a name, and a password of at least 12 characters.");
    }
    if (email === adminEmail(env)) return err("This email is reserved. Sign in instead.", 409);
    const existing = await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
    if (existing) return err("An account with this email already exists.", 409);
    const id = randomId(), salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await passwordHash(password, salt);
    await env.DB.prepare("INSERT INTO users (id,email,display_name,password_hash) VALUES (?,?,?,?)").bind(id,email,displayName,hash).run();
    return json({ ok:true, message:"Account created. Sign in to continue." }, 201, { "cache-control":"no-store" });
  }

  if (url.pathname === "/api/auth/login" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase(), password = String(body.password || "");
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const keys = [[`email:${email}`, 8], [`ip:${ip}`, 30]];
    if (await loginBlocked(env, keys)) return err("Too many sign-in attempts. Wait 15 minutes and try again.", 429);
    let row = await env.DB.prepare("SELECT id,email,display_name,role,password_hash FROM users WHERE email=?").bind(email).first();
    if (await isAdminLogin(env, email, password)) {
      // The secret is the source of truth: create the admin account on first sign-in, keep it admin afterwards.
      const hash = await passwordHash(password, b64(crypto.getRandomValues(new Uint8Array(16))));
      if (row) await env.DB.prepare("UPDATE users SET role='admin', password_hash=? WHERE id=?").bind(hash,row.id).run();
      else await env.DB.prepare("INSERT INTO users (id,email,display_name,password_hash,role) VALUES (?,?,?,?,'admin')").bind(randomId(),email,"Ilmaz Syed",hash).run();
      row = await env.DB.prepare("SELECT id,email,display_name,role,password_hash FROM users WHERE email=?").bind(email).first();
    } else if (!row || !(await verifyPassword(password, row.password_hash))) { await recordLoginFailure(env, keys); return err("Email or password is incorrect.", 401); }
    await clearLoginFailures(env, keys);
    const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, c => ({"+":"-","/":"_","=":""}[c]));
    const tokenHash = await sha256(token), expires = Math.floor(Date.now()/1000) + 60*60*24*14;
    await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").bind(tokenHash,row.id,expires).run();
    return json({ ok:true, user:{ id:row.id,email:row.email,displayName:row.display_name,role:row.role,owner:isOwner(env,row) } }, 200, { "set-cookie":cookie("rw_session",token,60*60*24*14), "cache-control":"no-store" });
  }

  if (url.pathname === "/api/auth/logout" && request.method === "POST") {
    const token = getCookie(request,"rw_session");
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(token)).run();
    return json({ ok:true },200,{ "set-cookie":cookie("rw_session","",0),"cache-control":"no-store" });
  }

  if (url.pathname === "/api/auth/me" && request.method === "GET") {
    const user = await currentUser(request,env);
    return json({ user: user ? { id:user.id,email:user.email,displayName:user.display_name,role:user.role,owner:isOwner(env,user) } : null },200,{ "cache-control":"no-store" });
  }

  if (url.pathname === "/api/auth/me" && request.method === "PUT") {
    const user = await currentUser(request, env);
    if (!user) return err("Sign in required.", 401);
    const b = await request.json().catch(() => ({}));
    const displayName = String(b.displayName || "").trim().slice(0, 80);
    if (displayName.length < 2) return err("Your name must be at least 2 characters.");
    await env.DB.prepare("UPDATE users SET display_name=? WHERE id=?").bind(displayName, user.id).run();
    return json({ ok: true, user: { ...user, displayName } }, 200, { "cache-control": "no-store" });
  }
  // Account deletion (Privacy Policy, DPDP Act): removes the member and, by cascade, their sessions,
  // saved stories, topics, discussions and replies. Staff accounts are removed by an administrator.
  if (url.pathname === "/api/auth/me" && request.method === "DELETE") {
    const user = await currentUser(request, env);
    if (!user) return err("Sign in required.", 401);
    if (isStaff(user)) return err("Editor and administrator accounts can’t be deleted here. Ask an administrator.", 400);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM community_replies WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM community_replies WHERE post_id IN (SELECT id FROM community_posts WHERE user_id=?)").bind(user.id),
      env.DB.prepare("DELETE FROM community_posts WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM saved_items WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM saved_topics WHERE user_id=?").bind(user.id),
      env.DB.prepare("UPDATE push_subscriptions SET user_id=NULL WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id),
      env.DB.prepare("DELETE FROM users WHERE id=?").bind(user.id)
    ]);
    return json({ ok: true }, 200, { "set-cookie": cookie("rw_session", "", 0), "cache-control": "no-store" });
  }
  if (url.pathname === "/api/auth/password" && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return err("Sign in required.", 401);
    if (user.email === adminEmail(env) && env.ADMIN_PASSWORD) return err("The built-in admin password is set in Cloudflare (ADMIN_PASSWORD), not here.", 400);
    const b = await request.json().catch(() => ({}));
    const current = String(b.currentPassword || ""), next = String(b.newPassword || "");
    if (next.length < 12) return err("The new password must be at least 12 characters.");
    const row = await env.DB.prepare("SELECT password_hash FROM users WHERE id=?").bind(user.id).first();
    if (!row || !(await verifyPassword(current, row.password_hash))) return err("Your current password is incorrect.", 401);
    const hash = await passwordHash(next, b64(crypto.getRandomValues(new Uint8Array(16))));
    await env.DB.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(hash, user.id).run();
    // Sign out other devices; keep this session.
    const token = getCookie(request, "rw_session");
    await env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash<>?").bind(user.id, token ? await sha256(token) : "").run();
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }

  if (url.pathname === "/api/topics" && request.method === "GET") {
    const user = await currentUser(request,env);
    if (!user) return err("Sign in required.",401);
    const rows = await env.DB.prepare("SELECT topic FROM saved_topics WHERE user_id=? ORDER BY topic").bind(user.id).all();
    return json({ topics: rows.results.map(x=>x.topic) },200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/topics" && request.method === "POST") {
    const user = await currentUser(request,env);
    if (!user) return err("Sign in required.",401);
    const body = await request.json().catch(()=>({}));
    const topic = String(body.topic||"").trim().slice(0,80);
    if (!topic) return err("Topic is required.");
    await env.DB.prepare("INSERT OR IGNORE INTO saved_topics(user_id,topic) VALUES (?,?)").bind(user.id,topic).run();
    return json({ok:true},200,{"cache-control":"no-store"});
  }
  if (url.pathname.startsWith("/api/topics/") && request.method === "DELETE") {
    const user = await currentUser(request,env);
    if (!user) return err("Sign in required.",401);
    const topic = decodeURIComponent(url.pathname.split("/").pop());
    await env.DB.prepare("DELETE FROM saved_topics WHERE user_id=? AND topic=?").bind(user.id,topic).run();
    return json({ok:true},200,{"cache-control":"no-store"});
  }

  // Lean editorial console: multimedia metadata and live text coverage.
  if (url.pathname === "/api/admin/media" && request.method === "GET") {
    const user = await currentUser(request,env);
    if (!allowedRoles(user,["admin","editor"])) return err("Editor access required.",403);
    const rows = await env.DB.prepare("SELECT * FROM media_items ORDER BY updated_at DESC LIMIT 100").all();
    return json({items:rows.results},200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/media" && request.method === "POST") {
    const user = await currentUser(request,env);
    if (!allowedRoles(user,["admin","editor"])) return err("Editor access required.",403);
    const b = await request.json().catch(()=>({}));
    const title=String(b.title||"").trim().slice(0,180), mediaUrl=String(b.mediaUrl||"").trim().slice(0,1500);
    // An HTTPS address, or a video shipped with the site (/videos/…, made by the video engine).
    if(title.length<3 || !(/^https:\/\//i.test(mediaUrl) || /^\/videos\/[\w.-]+$/.test(mediaUrl))) return err("Add a title and a valid HTTPS media URL.");
    // "short" is a vertical (9:16) video: story bubbles on the homepage and Shorts on Watch.
    const type=["video","short","image","gallery","audio","embed"].includes(b.mediaType)?b.mediaType:"video";
    const status=b.status==="published"?"published":"draft", id=randomId();
    await env.DB.prepare("INSERT INTO media_items (id,title,description,media_type,media_url,thumbnail_url,category,status,author_id,published_at,full_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)").bind(id,title,String(b.description||"").slice(0,2000),type,mediaUrl,String(b.thumbnailUrl||"").slice(0,1500),String(b.category||"Geopolitics").slice(0,50),status,user.id,status==="published"?new Date().toISOString():null,String(b.fullId||"").slice(0,64)).run();
    return json({ok:true,id},201,{"cache-control":"no-store"});
  }
  if (url.pathname.startsWith("/api/admin/media/") && request.method === "PUT") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const id = decodeURIComponent(url.pathname.split("/").pop()), b = await request.json().catch(() => ({}));
    // Linking a short to its full video, without touching its status.
    if (b.fullId !== undefined && b.status === undefined) {
      const res = await env.DB.prepare("UPDATE media_items SET full_id=?, updated_at=? WHERE id=?").bind(String(b.fullId || "").slice(0, 64), new Date().toISOString(), id).run();
      if (!res.meta.changes) return err("Media item not found.", 404);
      await audit(env, user, "media.link", "media_item", id, { fullId: b.fullId });
      return json({ ok: true }, 200, { "cache-control": "no-store" });
    }
    const status = b.status === "published" ? "published" : "draft";
    const res = await env.DB.prepare("UPDATE media_items SET status=?, published_at=CASE WHEN ?='published' THEN COALESCE(published_at,?) ELSE published_at END, updated_at=? WHERE id=?").bind(status, status, new Date().toISOString(), new Date().toISOString(), id).run();
    if (!res.meta.changes) return err("Media item not found.", 404);
    await audit(env, user, "media.status", "media_item", id, { status });
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/live" && request.method === "GET") {
    const user = await currentUser(request,env);
    if (!allowedRoles(user,["admin","editor"])) return err("Editor access required.",403);
    const rows=await env.DB.prepare("SELECT * FROM live_coverage ORDER BY updated_at DESC LIMIT 100").all();
    return json({items:rows.results},200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/live" && request.method === "POST") {
    const user = await currentUser(request,env);
    if (!allowedRoles(user,["admin","editor"])) return err("Editor access required.",403);
    const b=await request.json().catch(()=>({})), title=String(b.title||"").trim().slice(0,180);
    if(title.length<5) return err("Live coverage title must be at least 5 characters.");
    const id=randomId(), slug=await uniqueSlug(env,"live_coverage",b.slug||title), status=b.status==="live"?"live":"draft";
    await env.DB.prepare("INSERT INTO live_coverage (id,slug,title,summary,status,author_id,started_at,image_url,social_url,hero_caption) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(id,slug,title,String(b.summary||"").slice(0,500),status,user.id,status==="live"?new Date().toISOString():null,
      String(b.imageUrl||"").slice(0,1500),String(b.socialUrl||"").slice(0,1500),String(b.heroCaption||"").slice(0,300)).run();
    await audit(env,user,"live.create","live_coverage",id,{title,status});
    if (status === "live" && wantsAlert(b.notify)) await createAlert(env, ctx, { title: "LIVE · Raisina Wire", body: title, url: `/coverage/${encodeURIComponent(slug)}`, userId: user.id });
    return json({ok:true,id,slug},201,{"cache-control":"no-store"});
  }
  // ---- Editing live coverage after posting: each update can be corrected or removed.
  if (/^\/api\/admin\/live\/[^/]+\/updates$/.test(url.pathname) && request.method === "GET") {
    if (!isStaff(await currentUser(request, env))) return err("Editor access required.", 403);
    const id = decodeURIComponent(url.pathname.split("/")[4]);
    const item = await env.DB.prepare("SELECT id,slug,title,summary,status FROM live_coverage WHERE id=?").bind(id).first();
    if (!item) return err("Live coverage not found.", 404);
    const { results } = await env.DB.prepare("SELECT id,body,media_url AS mediaUrl,source_url AS sourceUrl,created_at AS createdAt,edited_at AS editedAt FROM live_updates WHERE coverage_id=? ORDER BY created_at DESC").bind(id).all();
    return json({ item, updates: results }, 200, { "cache-control": "no-store" });
  }
  if (/^\/api\/admin\/live\/[^/]+\/updates\/[^/]+$/.test(url.pathname) && ["PUT", "DELETE"].includes(request.method)) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const [, , , , id, , uid] = url.pathname.split("/").map(decodeURIComponent);
    const row = await env.DB.prepare("SELECT id FROM live_updates WHERE id=? AND coverage_id=?").bind(uid, id).first();
    if (!row) return err("Update not found.", 404);
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM live_updates WHERE id=?").bind(uid).run();
      await audit(env, user, "live.update.delete", "live_update", uid, { coverage: id });
    } else {
      const b = await request.json().catch(() => ({})), body = String(b.body || "").trim();
      if (!body) return err("Live update text is required.");
      await env.DB.prepare("UPDATE live_updates SET body=?,media_url=?,source_url=?,edited_at=? WHERE id=?").bind(body.slice(0, 12000), String(b.mediaUrl || "").slice(0, 1500), String(b.sourceUrl || "").slice(0, 1500), new Date().toISOString(), uid).run();
      await audit(env, user, "live.update.edit", "live_update", uid, { coverage: id });
    }
    await env.DB.prepare("UPDATE live_coverage SET updated_at=? WHERE id=?").bind(new Date().toISOString(), id).run();
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname.startsWith("/api/admin/live/") && !url.pathname.includes("/updates") && request.method === "PUT") {
    const user=await currentUser(request,env);
    if (!isStaff(user)) return err("Editor access required.",403);
    const id=decodeURIComponent(url.pathname.split("/").pop()), b=await request.json().catch(()=>({}));
    // Images and caption can change on their own, without touching the status.
    if (b.results!==undefined && b.results!=="" && typeof b.results!=="object") return err("results must be a JSON object.");
    if (b.results && typeof b.results==="object") b.results=JSON.stringify(b.results);
    if (b.title!==undefined && String(b.title).trim().length<5) return err("Live coverage title must be at least 5 characters.");
    const imgs=[["title","title",180],["summary","summary",500],["imageUrl","image_url",1500],["socialUrl","social_url",1500],["heroCaption","hero_caption",300],["results","results",20000]].filter(([k])=>b[k]!==undefined);
    if (imgs.length && b.status===undefined) {
      const res=await env.DB.prepare(`UPDATE live_coverage SET ${imgs.map(([,c])=>`${c}=?`).join(",")}, updated_at=? WHERE id=?`).bind(...imgs.map(([k,,n])=>String(b[k]||"").trim().slice(0,n)),new Date().toISOString(),id).run();
      if(!res.meta.changes) return err("Live coverage not found.",404);
      await audit(env,user,"live.edit","live_coverage",id,{fields:imgs.map(([k])=>k)});
      return json({ok:true},200,{"cache-control":"no-store"});
    }
    const status=["live","ended","draft"].includes(b.status)?b.status:null;
    if(!status) return err("Status must be live, ended or draft.");
    const now=new Date().toISOString();
    const res=await env.DB.prepare(`UPDATE live_coverage SET status=?, started_at=CASE WHEN ?='live' THEN COALESCE(started_at,?) ELSE started_at END,
      ended_at=CASE WHEN ?='ended' THEN ? ELSE NULL END, updated_at=? WHERE id=?`).bind(status,status,now,status,now,now,id).run();
    if(!res.meta.changes) return err("Live coverage not found.",404);
    await audit(env,user,"live.status","live_coverage",id,{status});
    if (status === "live" && wantsAlert(b.notify) && b.notify !== undefined) {
      const row = await env.DB.prepare("SELECT slug,title FROM live_coverage WHERE id=?").bind(id).first();
      await createAlert(env, ctx, { title: "LIVE · Raisina Wire", body: row.title, url: `/coverage/${encodeURIComponent(row.slug)}`, userId: user.id });
    }
    return json({ok:true},200,{"cache-control":"no-store"});
  }
  if (url.pathname.startsWith("/api/admin/live/") && url.pathname.endsWith("/updates") && request.method === "POST") {
    const user=await currentUser(request,env);
    if (!allowedRoles(user,["admin","editor"])) return err("Editor access required.",403);
    const id=decodeURIComponent(url.pathname.split("/")[4]||""), b=await request.json().catch(()=>({})), body=String(b.body||"").trim();
    if(!body) return err("Live update text is required.");
    const exists=await env.DB.prepare("SELECT id FROM live_coverage WHERE id=?").bind(id).first();
    if(!exists) return err("Live coverage not found.",404);
    await env.DB.prepare("INSERT INTO live_updates (id,coverage_id,body,media_url,source_url,author_id) VALUES (?,?,?,?,?,?)").bind(randomId(),id,body.slice(0,12000),String(b.mediaUrl||"").slice(0,1500),String(b.sourceUrl||"").slice(0,1500),user.id).run();
    if (truthy(b.notify)) {
      const cov = await env.DB.prepare("SELECT slug,title FROM live_coverage WHERE id=?").bind(id).first();
      await createAlert(env, ctx, { title: `LIVE · ${cov.title}`.slice(0, 140), body: body.slice(0, 200), url: `/coverage/${encodeURIComponent(cov.slug)}`, userId: user.id });
    }
    await env.DB.prepare("UPDATE live_coverage SET status='live', started_at=COALESCE(started_at,?), updated_at=? WHERE id=?").bind(new Date().toISOString(),new Date().toISOString(),id).run();
    return json({ok:true},201,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/live" && request.method === "GET") {
    const rows=await env.DB.prepare("SELECT id,slug,title,summary,status,started_at AS startedAt,ended_at AS endedAt FROM live_coverage WHERE status='live' ORDER BY started_at DESC LIMIT 20").all();
    const lang=reqLang(url); if(lang) await translateFields(env,lang,rows.results,["title","summary"]);
    return json({items:rows.results});
  }
  if (url.pathname.startsWith("/api/live/") && url.pathname.endsWith("/results") && request.method === "GET") {
    const slug=decodeURIComponent(url.pathname.split("/")[3]||"");
    const row=await env.DB.prepare("SELECT id,results,updated_at FROM live_coverage WHERE slug=? AND status IN ('live','ended')").bind(slug).first();
    const out=row && await liveResults(env,row);
    if(!out) return err("No results counter for this coverage.",404);
    return json(out,200,{"cache-control":"public, max-age=10"});
  }
  if (url.pathname.startsWith("/api/live/") && request.method === "GET") {
    const slug=decodeURIComponent(url.pathname.split("/").pop()||"");
    const item=await env.DB.prepare("SELECT id,slug,title,summary,status,started_at AS startedAt,ended_at AS endedAt,image_url AS imageUrl,hero_caption AS heroCaption,(COALESCE(results,'')<>'') AS hasResults FROM live_coverage WHERE slug=? AND status IN ('live','ended')").bind(slug).first();
    if(!item) return err("Live coverage not found.",404);
    const updates=await env.DB.prepare("SELECT body,media_url AS mediaUrl,created_at AS createdAt,edited_at AS editedAt FROM live_updates WHERE coverage_id=? ORDER BY created_at DESC LIMIT 100").bind(item.id).all();
    const lang=reqLang(url); if(lang) await mtLive(env,lang,item,updates.results);
    return json({item,updates:updates.results});
  }
  if (url.pathname === "/api/media" && request.method === "GET") {
    const rows=await env.DB.prepare("SELECT id,title,description,media_type AS mediaType,media_url AS mediaUrl,thumbnail_url AS thumbnailUrl,category,published_at AS publishedAt,full_id AS fullId FROM media_items WHERE status='published' ORDER BY published_at DESC LIMIT 50").all();
    // Plays over the last 60 days, for the Watch page's "Most watched" row.
    const { results: plays } = await env.DB.prepare("SELECT dim,SUM(n) AS n FROM metrics_daily WHERE metric='play' AND day>=? GROUP BY dim").bind(new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)).all().catch(() => ({ results: [] }));
    const pc = new Map(plays.map(r => [r.dim, r.n]));
    return json({items:rows.results.map(m => ({ ...m, plays: pc.get(m.id) || 0 }))});
  }

  // (/api/stories is the same list at an address no installed copy of the app's offline cache
  // answers for, so a page that was handed an old copy can fetch the news straight from here)
  if ((url.pathname === "/api/articles" || url.pathname === "/api/stories") && request.method === "GET") {
    const w = url.searchParams.get("writer");
    const list = await listPublished(env, { writerKey: WRITERS.some(x => x.key === w) ? w : null, tag: url.searchParams.get("tag"), limit: 300 });
    const lang = reqLang(url);
    const out = await localiseArticles(env, lang, list);
    // Readers get what is already translated at once; new stories are translated in the
    // background (and by the cron) and switch over on the next refresh.
    if (lang) {
      const todo = out.filter(a => a.lang === "en");
      ctx.waitUntil(mtArticles(env, lang, todo.map(a => ({ ...a }))).catch(() => {}));
      await mtArticles(env, lang, todo, { cacheOnly: true });
    }
    return json({ articles: (await readerPictures(env, out)).map(hideSource) });
  }
  if (url.pathname === "/api/tags" && request.method === "GET") {
    const counts = new Map();
    for (const a of await listPublished(env, { limit: 1000 })) for (const t of a.tags) { const k = tagSlug(t); const c = counts.get(k) || { name: t, slug: k, count: 0 }; c.count++; counts.set(k, c); }
    return json({ tags: [...counts.values()].sort((x, y) => y.count - x.count || x.name.localeCompare(y.name)) });
  }
  if (url.pathname.startsWith("/api/articles/") && request.method === "GET") {
    const a = await getBySlug(env, decodeURIComponent(url.pathname.split("/").pop() || ""));
    if (!a) return err("Article not found.", 404);
    if (!isPublic(a) && !isStaff(await currentUser(request, env))) return err("Article not found.", 404);
    const lang = reqLang(url);
    const [localised] = await localiseArticles(env, lang, [a]);
    let article = localised;
    if (lang && localised.lang === "en" && mtReady(env)) {
      // A few seconds to translate a story nobody has opened in this language yet; if it takes
      // longer the English is shown (marked) and the translation finishes in the background.
      const copy = { ...localised }, job = mtArticles(env, lang, [copy]);
      ctx.waitUntil(job.catch(() => {}));
      article = await Promise.race([job.then(() => copy, () => localised), new Promise(r => setTimeout(() => r(null), 4000))]) || { ...localised, translating: true };
    }
    // Its public corrections, newest first.
    const { results: fixes } = await env.DB.prepare("SELECT note,created_at AS at FROM corrections WHERE article_id=? AND action='correct' AND public=1 AND note<>'' ORDER BY created_at DESC LIMIT 10").bind(a.id).all().catch(() => ({ results: [] }));
    article = { ...article, corrections: fixes };
    [article] = await readerPictures(env, [article]);
    return json({ article: hideSource(article) }, 200, { "cache-control": isPublic(a) ? "no-cache" : "no-store" });
  }

  // About and the legal pages in Hindi or Bengali (English when no current translation exists).
  if (/^\/api\/pages\/[\w-]+$/.test(url.pathname) && request.method === "GET") {
    const key = url.pathname.split("/").pop();
    if (!PAGES[key]) return err("Page not found.", 404);
    const p = await localisePage(env, url.searchParams.get("lang"), key);
    return json({ page: { key, title: p.title, html: p.html, lang: p.lang } });
  }
  // Translations in the control room: which stories and pages have Hindi and Bengali versions,
  // written by the editor next to the English.
  if (url.pathname === "/api/admin/translations" && request.method === "GET") {
    if (!isStaff(await currentUser(request, env))) return err("Editor access required.", 403);
    const { results: rows } = await env.DB.prepare("SELECT kind,ref,lang,src_ver,updated_at FROM translations WHERE title<>''").all();
    const rowOf = new Map(rows.map(r => [`${r.kind}|${r.ref}|${r.lang}`, r]));
    const state = (kind, ref, ver) => Object.fromEntries(LANGS.map(l => {
      const r = rowOf.get(`${kind}|${ref}|${l}`);
      return [l, { status: !r ? "missing" : r.src_ver === ver ? "ready" : "English changed", exists: !!r, updatedAt: r?.updated_at || "" }];
    }));
    const { results: arts } = await env.DB.prepare("SELECT id,slug,kind,title,status,text_hash FROM articles ORDER BY COALESCE(published_at,updated_at) DESC LIMIT 500").all();
    const items = arts.map(a => ({ kind: "article", ref: a.id, slug: a.slug, title: a.title, status: a.status, href: `/${a.kind === "edition" ? "edition" : "article"}/${a.slug}`, langs: state("article", a.id, a.text_hash) }));
    for (const key of Object.keys(PAGES)) items.push({ kind: "page", ref: key, title: PAGES[key].title, href: `/${key}`, langs: state("page", key, await pageVer(key)) });
    return json({ langs: LANGS, items }, 200, { "cache-control": "no-store" });
  }
  const trMatch = url.pathname.match(/^\/api\/admin\/translations\/(article|page)\/([^/]+)\/(hi|bn)$/);
  if (trMatch) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const [, kind, ref, lang] = trMatch.map(x => x && decodeURIComponent(x));
    const src = kind === "page" ? (PAGES[ref] ? { title: PAGES[ref].title, body: PAGES[ref].html, ver: await pageVer(ref) } : null)
      : await env.DB.prepare("SELECT title,dek,topic,hero_caption,tags,body,text_hash AS ver FROM articles WHERE id=?").bind(ref).first();
    if (!src) return err("Not found.", 404);
    if (request.method === "GET") {
      const t = await env.DB.prepare("SELECT title,dek,topic,hero_caption,tags,body,src_ver FROM translations WHERE kind=? AND ref=? AND lang=? AND title<>''").bind(kind, ref, lang).first();
      let tags = []; try { tags = JSON.parse(t?.tags || "[]"); } catch { /* none */ }
      return json({ source: { title: src.title, dek: src.dek || "", topic: src.topic || "", heroCaption: src.hero_caption || "", tags: splitTags(src.tags), body: src.body || "" },
        translation: t ? { title: t.title, dek: t.dek, topic: t.topic, heroCaption: t.hero_caption, tags, body: t.body, current: t.src_ver === src.ver } : null }, 200, { "cache-control": "no-store" });
    }
    if (request.method === "PUT") {
      const b = await request.json().catch(() => ({}));
      const title = String(b.title || "").trim().slice(0, 300), body = String(b.body || "").slice(0, 200000);
      if (!title || !body.trim()) return err(`The ${lang === "hi" ? "Hindi" : "Bengali"} version needs a headline and text.`);
      const tags = JSON.stringify(splitTags(src.tags).map((t, i) => String(b.tags?.[i] || t).trim().slice(0, 60)));
      await env.DB.prepare(`INSERT INTO translations (kind,ref,lang,src_ver,title,dek,topic,hero_caption,tags,body,status,model,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'manual','editor',?)
        ON CONFLICT(kind,ref,lang) DO UPDATE SET src_ver=excluded.src_ver, title=excluded.title, dek=excluded.dek, topic=excluded.topic, hero_caption=excluded.hero_caption, tags=excluded.tags, body=excluded.body, status='manual', model='editor', updated_at=excluded.updated_at`)
        .bind(kind, ref, lang, src.ver, title, String(b.dek || "").trim().slice(0, 600), String(b.topic || "").trim().slice(0, 120), String(b.heroCaption || "").trim().slice(0, 400), tags, body, new Date().toISOString()).run();
      await audit(env, user, "translation.save", kind, ref, { lang });
      return json({ ok: true }, 200, { "cache-control": "no-store" });
    }
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM translations WHERE kind=? AND ref=? AND lang=?").bind(kind, ref, lang).run();
      await audit(env, user, "translation.delete", kind, ref, { lang });
      return json({ ok: true }, 200, { "cache-control": "no-store" });
    }
    return err("Method not allowed.", 405);
  }

  // ---- Writers: the built-in two plus guest writers (name, photo, one-line bio)
  if (url.pathname === "/api/writers" && request.method === "GET") {
    return json({ writers: WRITERS.map(w => ({ key: w.key, name: w.name, role: w.role, bio: w.bio, photo: w.photo, guest: !!w.guest, isDesk: !!w.isDesk })) }, 200, { "cache-control": "public, max-age=60" });
  }
  if (url.pathname === "/api/admin/writers" && request.method === "GET") {
    if (!isStaff(await currentUser(request, env))) return err("Editor access required.", 403);
    const { results } = await env.DB.prepare("SELECT writer, COUNT(*) AS n FROM articles GROUP BY writer").all();
    const counts = Object.fromEntries(results.map(r => [r.writer, r.n]));
    return json({ writers: WRITERS.map(w => ({ key: w.key, name: w.name, role: w.role, bio: w.bio, photo: w.guest && w.photo.startsWith("data:") ? "" : w.photo, guest: !!w.guest, stories: counts[w.key] || 0 })) }, 200, { "cache-control": "no-store" });
  }
  if ((url.pathname === "/api/admin/writers" && request.method === "POST") || (/^\/api\/admin\/writers\/[\w-]+$/.test(url.pathname) && ["PUT", "DELETE"].includes(request.method))) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const key = request.method === "POST" ? null : url.pathname.split("/").pop();
    if (key && isBuiltIn(key)) return err("The founder and the desk are fixed. Only guest writers can be changed here.");
    if (key && !(await env.DB.prepare("SELECT 1 FROM writers WHERE key=?").bind(key).first())) return err("Writer not found.", 404);
    if (request.method === "DELETE") {
      const used = await env.DB.prepare("SELECT COUNT(*) AS n FROM articles WHERE writer=?").bind(key).first();
      if (used.n) return err(`This writer has ${used.n} ${used.n === 1 ? "story" : "stories"}. Move them to another writer first.`);
      await env.DB.prepare("DELETE FROM writers WHERE key=?").bind(key).run();
      await audit(env, user, "writer.delete", "writer", key, {});
      await refreshWriters(env, true);
      return json({ ok: true }, 200, { "cache-control": "no-store" });
    }
    const b = await request.json().catch(() => ({}));
    const name = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 80), role = String(b.role || "Guest writer").replace(/\s+/g, " ").trim().slice(0, 60) || "Guest writer";
    const bio = String(b.bio || "").replace(/\s+/g, " ").trim().slice(0, 200), photo = imageRef(b.photo);
    if (name.length < 2) return err("Write the writer's name.");
    if (b.photo && !photo) return err("Upload the photo, or use an https:// image address.");
    if (key) {
      await env.DB.prepare("UPDATE writers SET name=?,role=?,bio=?,photo=?,updated_at=? WHERE key=?").bind(name, role, bio, photo, new Date().toISOString(), key).run();
      await audit(env, user, "writer.update", "writer", key, { name });
    } else {
      let k = slugify(name).slice(0, 60);
      for (let i = 2; isBuiltIn(k) || await env.DB.prepare("SELECT 1 FROM writers WHERE key=?").bind(k).first(); i++) k = `${slugify(name).slice(0, 56)}-${i}`;
      await env.DB.prepare("INSERT INTO writers (key,name,role,bio,photo) VALUES (?,?,?,?,?)").bind(k, name, role, bio, photo).run();
      await audit(env, user, "writer.create", "writer", k, { name });
      await refreshWriters(env, true);
      return json({ ok: true, key: k }, 201, { "cache-control": "no-store" });
    }
    await refreshWriters(env, true);
    return json({ ok: true, key }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/articles" && request.method === "GET") {
    const user = await currentUser(request,env);
    if (!isStaff(user)) return err("Editor access required.",403);
    const rows = await env.DB.prepare(`SELECT ${ARTICLE_COLS},body FROM articles ORDER BY COALESCE(published_at,updated_at) DESC LIMIT 500`).all();
    const { results: tr } = await env.DB.prepare("SELECT ref,lang FROM translations WHERE kind='article' AND title<>''").all();
    const langsOf = id => tr.filter(t => t.ref === id).map(t => t.lang);
    return json({ articles: rows.results.map(r => ({ ...toArticle(r, { body: true }), langs: langsOf(r.id) })), writers: WRITERS.map(w => ({ key: w.key, name: w.name })) },200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/articles" && request.method === "POST") {
    const user = await currentUser(request,env);
    if (!isStaff(user)) return err("Editor access required.",403);
    const b = await request.json().catch(()=>({}));
    const title = String(b.title||"").trim().slice(0,180);
    if (title.length < 8) return err("Title must be at least 8 characters.");
    const id = randomId(), slug = await uniqueSlug(env, "articles", b.slug || title), status = b.status === "published" ? "published" : "draft";
    const publishedAt = status === "published" ? (Date.parse(b.publishedAt) ? new Date(b.publishedAt).toISOString() : new Date().toISOString()) : null;
    const category = String(b.category||"Analysis").slice(0,40);
    const text = { title, dek: String(b.dek||"").trim().slice(0,400), topic: String(b.topic||"").trim().slice(0,80), tags: tagsValue(b.tags), body: String(b.body||"").slice(0,100000), hero_caption: String(b.heroCaption||"").trim().slice(0,300) };
    await env.DB.prepare("INSERT INTO articles (id,slug,kind,title,dek,topic,tags,body,category,status,author_id,writer,published_at,image_url,hero_url,hero_caption,source_url,text_hash,video_url) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(
      id, slug, b.kind === "edition" ? "edition" : "article", title, text.dek, text.topic, text.tags, text.body,
      category, status, user.id, writerKey(b.writer), publishedAt, imageRef(b.imageUrl), imageRef(b.heroUrl), text.hero_caption, httpsUrl(b.sourceUrl), await textHash(text), videoRef(b.videoUrl)).run();
    await audit(env, user, "article.create", "article", id, { title, status });
    const alert = wantsAlert(b.notify) && status === "published" ? await storyAlert(env, ctx, user, { id, slug, title, status, kind: b.kind === "edition" ? "edition" : "article", published_at: publishedAt }) : "";
    return json({ok:true,id,slug,alert},201,{"cache-control":"no-store"});
  }
  if (url.pathname.startsWith("/api/admin/articles/") && request.method === "PUT") {
    const user = await currentUser(request,env);
    if (!isStaff(user)) return err("Editor access required.",403);
    const id = decodeURIComponent(url.pathname.split("/").pop());
    const c = await env.DB.prepare("SELECT * FROM articles WHERE id=?").bind(id).first();
    if (!c) return err("Article not found.",404);
    const b = await request.json().catch(()=>({}));
    const pick = (key, fn, cur) => b[key] !== undefined ? fn(b[key]) : cur;
    const title = pick("title", v => String(v).trim().slice(0,180), c.title);
    if (title.length < 8) return err("Title must be at least 8 characters.");
    const status = ["draft","published","archived"].includes(b.status) ? b.status : c.status;
    const publishedAt = status === "published" ? (Date.parse(b.publishedAt) ? new Date(b.publishedAt).toISOString() : (c.published_at || new Date().toISOString())) : c.published_at;
    const text = { title, dek: pick("dek", v => String(v).trim().slice(0,400), c.dek), topic: pick("topic", v => String(v).trim().slice(0,80), c.topic),
      tags: pick("tags", tagsValue, c.tags), body: pick("body", v => String(v).slice(0,100000), c.body), hero_caption: pick("heroCaption", v => String(v).trim().slice(0,300), c.hero_caption) };
    await env.DB.prepare("UPDATE articles SET title=?,dek=?,topic=?,tags=?,body=?,category=?,kind=?,writer=?,status=?,published_at=?,image_url=?,hero_url=?,hero_caption=?,source_url=?,updated_at=?,text_hash=?,video_url=?,alert_state=CASE WHEN ?<>'published' AND alert_state='pending' THEN '' ELSE alert_state END WHERE id=?").bind(
      title, text.dek, text.topic, text.tags, text.body,
      pick("category", v => String(v).slice(0,40), c.category),
      pick("kind", v => v === "edition" ? "edition" : "article", c.kind),
      pick("writer", writerKey, c.writer),
      status, publishedAt,
      pick("imageUrl", imageRef, c.image_url),
      pick("heroUrl", imageRef, c.hero_url),
      text.hero_caption,
      pick("sourceUrl", httpsUrl, c.source_url),
      new Date().toISOString(), await textHash(text), pick("videoUrl", videoRef, c.video_url || ""), status, id).run();
    await audit(env,user,"article.update","article",id,{title,status});
    // First publication of a story sends its alert (unless switched off); later edits never re-send.
    const firstPublish = c.status !== "published" || c.alert_state === "pending";
    const alert = wantsAlert(b.notify) && status === "published" && firstPublish && c.alert_state !== "sent" ? await storyAlert(env, ctx, user, { id, slug: c.slug, title, status, kind: b.kind === "edition" || (b.kind === undefined && c.kind === "edition") ? "edition" : "article", published_at: publishedAt }) : "";
    return json({ok:true,slug:c.slug,alert},200,{"cache-control":"no-store"});
  }

  // Images uploaded by writers: stored in D1 (resized in the browser first) and served from /media/.
  if (url.pathname === "/api/admin/images" && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const bytes = new Uint8Array(await request.arrayBuffer());
    const mime = imageMime(bytes);
    if (!mime) return err("Upload a JPEG, PNG, WebP, AVIF or GIF image.");
    if (bytes.length > MAX_IMAGE_BYTES) return err("That image is too large. Use one under 1.8 MB (the uploader resizes large photos automatically).", 413);
    const id = randomId().replace(/-/g, "").slice(0, 20), ext = mime.split("/")[1].replace("jpeg", "jpg");
    const dim = v => Math.max(0, Math.min(20000, parseInt(v, 10) || 0));
    await env.DB.prepare("INSERT INTO images (id,mime,data,width,height,bytes,alt,uploaded_by) VALUES (?,?,?,?,?,?,?,?)").bind(id, mime, bytes.buffer, dim(request.headers.get("x-image-width")), dim(request.headers.get("x-image-height")), bytes.length, String(request.headers.get("x-image-alt") || "").slice(0, 300), user.id).run();
    await audit(env, user, "image.upload", "image", id, { bytes: bytes.length, mime });
    return json({ ok: true, id, url: `/media/${id}.${ext}` }, 201, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/images" && request.method === "GET") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const { results } = await env.DB.prepare("SELECT id,mime,width,height,bytes,alt,created_at AS createdAt FROM images ORDER BY created_at DESC LIMIT 60").all();
    return json({ images: results.map(r => ({ ...r, url: `/media/${r.id}.${r.mime.split("/")[1].replace("jpeg", "jpg")}` })) }, 200, { "cache-control": "no-store" });
  }

  // The breaking-news social card (1080×1080, src/socialcard.js): the desk's inputs drawn and
  // photographed by Browser Rendering and returned as a PNG to download and post on social media.
  if (url.pathname === "/api/admin/social-card" && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    if (!env.BROWSER) return err("Card images need Cloudflare Browser Rendering, which is not switched on for this Worker.", 503);
    const b = await request.json().catch(() => ({}));
    const line = String(b.line || "").trim();
    const image = String(b.image || "").trim();
    if (!line) return err("Write the breaking headline.");
    if (!image) return err("Add a picture for the card.");
    try {
      const bytes = await renderSocialCard(env, url.origin, {
        line: line.slice(0, 200), sub: String(b.sub || "").trim().slice(0, 160),
        lang: ["en", "hi", "bn"].includes(b.lang) ? b.lang : "en",
        desk: b.desk, kind: b.kind, image,
        site: env.SITE_URL ? env.SITE_URL.replace(/^https?:\/\//, "").replace(/\/$/, "") : "raisinawire.calibrex.org",
        dateISO: new Date().toISOString()
      });
      await audit(env, user, "socialcard.make", "card", (b.lang || "en"), { desk: b.desk || "", kind: b.kind || "" }).catch(() => {});
      const fname = `raisina-breaking-${["en", "hi", "bn"].includes(b.lang) ? b.lang : "en"}-${Date.now()}.png`;
      return new Response(bytes, { headers: { "content-type": "image/png", "content-disposition": `attachment; filename="${fname}"`, "cache-control": "no-store" } });
    } catch (e) {
      return err("The card could not be made: " + (e?.message || e), 500);
    }
  }

  // ---- Corrections: pull a story in one tap, put it back, or correct it with a public note.
  // Every action is logged with the text as it was before (corrections table).
  const fixMatch = url.pathname.match(/^\/api\/admin\/articles\/([^/]+)\/(pull|restore|correct)$/);
  if (fixMatch && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const [, id, action] = fixMatch.map(decodeURIComponent);
    const c = await env.DB.prepare("SELECT * FROM articles WHERE id=?").bind(id).first();
    if (!c) return err("Story not found.", 404);
    const b = await request.json().catch(() => ({})), at = new Date().toISOString(), note = String(b.note || "").trim().slice(0, 500);
    const log = (pub = 1) => env.DB.prepare("INSERT INTO corrections (id,article_id,action,note,public,before_title,before_body,actor_id) VALUES (?,?,?,?,?,?,?,?)").bind(randomId(), id, action, note, pub, c.title, c.body, user.id);
    if (action === "pull") {
      await env.DB.batch([env.DB.prepare("UPDATE articles SET status='archived', pulled_at=?, updated_at=? WHERE id=?").bind(at, at, id), log(0)]);
      // (a pulled story's Shorts go with it)
      await env.DB.prepare("UPDATE xpl_explainers SET published_at=NULL, rotation_until=NULL WHERE format='short' AND story_id=?").bind(id).run().catch(() => {});
    } else if (action === "restore") {
      await env.DB.batch([env.DB.prepare("UPDATE articles SET status='published', pulled_at=NULL, published_at=COALESCE(published_at,?), updated_at=? WHERE id=?").bind(at, at, id), log(0)]);
    } else {
      const title = b.title !== undefined ? String(b.title).trim().slice(0, 180) : c.title, body = b.body !== undefined ? String(b.body).slice(0, 100000) : c.body;
      const dek = b.dek !== undefined ? String(b.dek).trim().slice(0, 400) : c.dek;
      if (title.length < 8 || !body.trim()) return err("The corrected story needs a headline and text.");
      const pub = b.public === false ? 0 : 1;
      if (pub && !note) return err("Write the correction note readers will see, or untick “Show a correction note”.");
      const text = { title, dek, topic: c.topic, tags: c.tags, body, hero_caption: c.hero_caption };
      // Machine-written versions in other languages no longer match: they go, and are written again.
      await env.DB.batch([
        env.DB.prepare("UPDATE articles SET title=?,dek=?,body=?,text_hash=?,updated_at=?,corrected_at=CASE WHEN ?=1 THEN ? ELSE corrected_at END,correction_note=CASE WHEN ?=1 THEN ? ELSE correction_note END WHERE id=?").bind(title, dek, body, await textHash(text), at, pub, at, pub, note, id),
        ...(title !== c.title || dek !== c.dek || body !== c.body ? [env.DB.prepare("DELETE FROM translations WHERE kind='article' AND ref=? AND status<>'manual'").bind(id)] : []),
        log(pub)
      ]);
    }
    await audit(env, user, `article.${action}`, "article", id, { note });
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/corrections" && request.method === "GET") {
    if (!isStaff(await currentUser(request, env))) return err("Editor access required.", 403);
    const { results } = await env.DB.prepare(`SELECT c.id,c.article_id AS articleId,c.action,c.note,c.public,c.before_title AS beforeTitle,c.created_at AS createdAt,u.display_name AS actor,a.title,a.slug,a.kind,a.status
      FROM corrections c LEFT JOIN users u ON u.id=c.actor_id LEFT JOIN articles a ON a.id=c.article_id ORDER BY c.created_at DESC LIMIT 300`).all();
    return json({ corrections: results }, 200, { "cache-control": "no-store" });
  }

  // ---- Wire desk (src/wiredesk.js): approved sources, blocklist, settings, queue and log.
  if (url.pathname.startsWith("/api/admin/wire")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const b = ["GET", "DELETE"].includes(request.method) ? {} : await request.json().catch(() => ({}));
    const sid = decodeURIComponent(url.pathname.split("/")[5] || "");
    try {
      if (url.pathname === "/api/admin/wire" && request.method === "GET") return json(await wireDeskReport(env), 200, { "cache-control": "no-store" });
      if (url.pathname === "/api/admin/wire/settings" && request.method === "PUT") { await saveWireSettings(env, b); await audit(env, user, "wire.settings", "settings", "wire", b); }
      else if (url.pathname === "/api/admin/wire/run" && request.method === "POST") {
        const out = await runWireDesk(env, { budget: 3, onAlert: a => storyAlert(env, ctx, user, { ...a, status: "published", kind: "article", published_at: new Date().toISOString() }) });
        return json({ ok: true, ...out }, 200, { "cache-control": "no-store" });
      }
      else if (url.pathname === "/api/admin/wire/fetch" && request.method === "POST") return json({ ok: true, ...(await fetchSources(env, { force: true })), grouped: await groupItems(env) }, 200, { "cache-control": "no-store" });
      else if (url.pathname.startsWith("/api/admin/wire/jobs/") && request.method === "POST") {
        // Write this story now (or again), whatever its state.
        const job = await env.DB.prepare("SELECT * FROM wire_jobs WHERE id=?").bind(sid).first();
        if (!job) return err("Not found.", 404);
        if (job.status === "done" && job.article_id) return err("This story has already been written. Correct or pull it instead.");
        if (!wireReady(env)) return err("Add the GEMINI_API_KEY secret first.");
        if (!(await quota(env)).left) return err("The free Gemini quota for today is used up. The queue carries on after it resets.");
        await env.DB.prepare("UPDATE wire_jobs SET status='working', attempts=attempts+1, updated_at=? WHERE id=?").bind(new Date().toISOString(), sid).run();
        try { await writeJob(env, job); }
        catch (e) { await env.DB.prepare("UPDATE wire_jobs SET status='failed', error=? WHERE id=?").bind(String(e.message || e).slice(0, 300), sid).run(); return err(e.message || "Writing failed."); }
      }
      else if (url.pathname.startsWith("/api/admin/wire/jobs/") && request.method === "DELETE") await env.DB.prepare("UPDATE wire_jobs SET status='skipped', error='skipped by an editor' WHERE id=? AND status<>'done'").bind(sid).run();
      else if (url.pathname.startsWith("/api/admin/wire/sources")) {
        if (request.method === "DELETE") await env.DB.prepare("DELETE FROM wire_sources WHERE id=?").bind(sid).run();
        else {
          const name = String(b.name || "").trim().slice(0, 80), feed = httpsUrl(b.feedUrl || "") || (/^http:\/\//.test(b.feedUrl || "") ? String(b.feedUrl).trim().slice(0, 1500) : "");
          const lang = ["en", "hi", "bn"].includes(b.lang) ? b.lang : "en", active = b.active === false ? 0 : 1;
          if (request.method === "POST") {
            if (name.length < 2 || !feed) return err("Give the outlet’s name and its RSS feed address.");
            await env.DB.prepare("INSERT INTO wire_sources (id,name,feed_url,lang,active,notes) VALUES (?,?,?,?,?,?)").bind(randomId(), name, feed, lang, active, String(b.notes || "").slice(0, 300)).run();
          } else {
            const cur = await env.DB.prepare("SELECT * FROM wire_sources WHERE id=?").bind(sid).first();
            if (!cur) return err("Not found.", 404);
            await env.DB.prepare("UPDATE wire_sources SET name=?,feed_url=?,lang=?,active=?,notes=? WHERE id=?").bind(name || cur.name, feed || cur.feed_url, b.lang ? lang : cur.lang, b.active === undefined ? cur.active : active, b.notes !== undefined ? String(b.notes).slice(0, 300) : cur.notes, sid).run();
          }
        }
        await audit(env, user, `wire.source.${request.method.toLowerCase()}`, "wire_source", sid, { name: b.name });
      }
      else if (url.pathname.startsWith("/api/admin/wire/blocklist")) {
        if (request.method === "DELETE") await env.DB.prepare("DELETE FROM wire_blocklist WHERE id=?").bind(sid).run();
        else {
          let pattern = String(b.pattern || "").trim().toLowerCase().slice(0, 120);
          const kind = b.kind === "domain" || (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(pattern.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "")) && b.kind !== "word") ? "domain" : "word";
          if (kind === "domain") pattern = pattern.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
          if (pattern.length < 2) return err("Write a domain or a word to block.");
          await env.DB.prepare("INSERT OR IGNORE INTO wire_blocklist (id,pattern,kind,note) VALUES (?,?,?,?)").bind(randomId(), pattern, kind, String(b.note || "").slice(0, 200)).run();
          // Items already read that match are kept out of every story still to be written.
          if (kind === "domain") await env.DB.prepare("UPDATE wire_items SET status='blocked' WHERE (url LIKE ? OR url LIKE ?) AND job_id IN (SELECT id FROM wire_jobs WHERE status IN ('waiting','queued'))").bind(`%://${pattern}/%`, `%.${pattern}/%`).run();
        }
        await audit(env, user, `wire.block.${request.method.toLowerCase()}`, "wire_blocklist", sid, { pattern: b.pattern });
      }
      else return err("Not found.", 404);
    } catch (e) { return err(e.message); }
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  // ---- The Editorial Charter (src/charter.js): administrators, and the editors they choose.
  if (url.pathname === "/api/admin/charter/check" && request.method === "POST") {
    if (!isStaff(await currentUser(request, env))) return err("Editor access required.", 403);
    const b = await request.json().catch(() => ({}));
    return json({ warnings: charterCheck(await getCharter(env), String(b.text || "").slice(0, 60000)) }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/charter") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    return handleCharter(request, env, user, { json, err, audit: (...a) => audit(env, user, ...a), isOwner: user.role === "admin" });
  }

  // ---- The home page's live bits (src/main.js viewHome): the breaking from the Breaking desk (45
  // minutes), New Delhi's weather and the big cities', the open poll, the five most-read stories of
  // the last day, what Raisina TV has on now and next, and the latest magazine.
  if (url.pathname === "/api/home" && request.method === "GET") {
    const since = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
    const [hs, ex, log, pop, wx, brief, mag] = await Promise.all([
      chSettings(env, "h").catch(() => null), tvExtras(env).catch(() => null), deskSettings(env, "tv:breaklog", []),
      env.DB.prepare("SELECT v.slug, SUM(v.views) AS n FROM story_views v JOIN articles a ON a.slug=v.slug AND a.status='published' WHERE v.day>=? GROUP BY v.slug ORDER BY n DESC LIMIT 5").bind(since(1)).all().then(r => r.results).catch(() => []),
      delhiWeather(env).catch(() => null), weatherBrief(env).catch(() => null), issueList(env, 1).catch(() => [])
    ]);
    const WXS = ["New Delhi", "Mumbai", "Bengaluru", "Kolkata", "Chennai", "Hyderabad", "Srinagar", "Guwahati", "Lucknow", "Ahmedabad"];
    const wxs = WXS.map(n => (brief?.places || []).find(p => p.en === n)).filter(Boolean).map(p => ({ en: p.en, t: p.temp, k: p.kind, ken: p.kindEn }));
    const last = (log || []).find(x => x.act === "breaking" || x.act === "clear");
    const breaking = last?.act === "breaking" && Date.now() - Date.parse(last.at) < 45 * 60e3 ? { text: (last.lines || [])[0] || String(last.text || "").split(" · ")[0], at: last.at } : null;
    const tv = hs?.on ? await upNext(env, "h", hs).catch(() => null) : null;
    return json({ breaking, weather: wx && wx.temp != null ? { temp: wx.temp, text: wx.text, humidity: wx.humidity } : null, wxs,
      poll: (ex?.polls || []).find(q => q.status === "open") || null, popular: (pop || []).map(r => r.slug), tv, magazine: mag[0] || null }, 200, { "cache-control": "public, max-age=30" });
  }
  // ---- Raisina Wire, the daily magazine (src/magazine.js)
  if (url.pathname === "/api/magazine/issues" && request.method === "GET") return json({ issues: await issueList(env, 60) }, 200, { "cache-control": "public, max-age=60" });
  if (url.pathname === "/api/magazine" && request.method === "GET") {
    // Readers opening the magazine also move its picture search on (src/storyphotos.js).
    ctx?.waitUntil?.(storyPhotosTick(env).catch(e => console.error("story photos", e?.stack || e)));
    const day = url.searchParams.get("day") || "", l = url.searchParams.get("lang");
    const issue = await readerIssue(env, { day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "", lang: ["hi", "bn"].includes(l) ? l : "en" });
    return issue ? json({ issue }, 200, { "cache-control": "public, max-age=60" }) : json({ issue: null }, 404, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/epaper/send" && request.method === "POST") url.pathname = "/api/admin/magazine/send";
  if (url.pathname === "/api/admin/magazine" || url.pathname.startsWith("/api/admin/magazine/")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    try { return await handleMagazine(request, env, url, user, { json, err, audit: (...a) => audit(env, user, ...a) }); }
    catch (e) { return err(e.message || "The magazine desk failed."); }
  }
  // ---- The Explainer Desk (src/explainers.js): explainers made in the app
  if (url.pathname === "/api/admin/explainers" || url.pathname.startsWith("/api/admin/explainers/")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const publishMedia = async m => {
      const mid = randomId();
      await env.DB.prepare("INSERT INTO media_items (id,title,description,media_type,media_url,thumbnail_url,category,status,author_id,published_at,full_id) VALUES (?,?,?,'video',?,?,'Explainer','published',?,?,'')")
        .bind(mid, String(m.title).slice(0, 180), String(m.description || "").slice(0, 2000), m.mediaUrl, m.thumbnailUrl || "", user.id, new Date().toISOString()).run();
      return mid;
    };
    try { return await handleExplainers(request, env, url, user, { json, err, audit: (...a) => audit(env, user, ...a), publishMedia, dispatch: () => dispatchExplainer(env) }); }
    catch (e) { return err(e.message || "The Explainer Desk failed."); }
  }
  // ======== The broadcast control room (ported from the Rashtrix app): playout channels h and v,
  // the desks, the PCR, the studio. Its admin API is /api/admin/channels. ========
  // ---- The Watch page's videos: the channels' YouTube videos, each filed under a desk from its
  // title (long videos from the horizontal channel, Shorts from the vertical one).
  // The bulletin's pictures and the newsreader's lines.
  { const m = url.pathname.match(/^\/api\/photo\/([^/]+)$/); if (m && request.method === "GET") { if (m[1] === "status") ctx?.waitUntil?.(storyPhotosTick(env).catch(e => console.error("story photos", e?.stack || e))); return storyPhotoRoute(env, decodeURIComponent(m[1]), request); } }
  { const m = url.pathname.match(/^\/api\/tv\/bimg\/([^/]+)$/); if (m && request.method === "GET") return bulletinImageRoute(env, decodeURIComponent(m[1]), request); }
  { const m = url.pathname.match(/^\/api\/tv\/nvoice\/([0-9a-f]{20,64})\.mp3$/); if (m && request.method === "GET") return voiceRoute(env, m[1]); }
  // An explainer, as the screens draw it (src/xpl.js).
  { const m = url.pathname.match(/^\/api\/tv\/explainer\/([\w-]{8,64})$/); if (m && request.method === "GET") { const x = await explainerForScreens(env, m[1]); return x ? json({ explainer: x }, 200, { "cache-control": "public, max-age=30" }) : err("Not found.", 404); } }
  // The AVO engine (src/avo.js): a story's pictures, and each time a story goes out.
  { const m = url.pathname.match(/^\/api\/tv\/aimg\/([^/]+)\/(\d{1,2})$/); if (m && request.method === "GET") return avoImageRoute(env, decodeURIComponent(m[1]), m[2], request); }
  // Video-start diagnostics: each screen reports how long a video took to start after its turn
  // (whether it was loaded in advance, the player's states with their timings, the kind of device).
  // No personal data; the last 60 are kept, to find what holds a video back on real phones.
  if (url.pathname === "/api/tv/diag") {
    const KEY = "tv:diag";
    if (request.method === "POST") {
      const b = await request.json().catch(() => null);
      if (b && typeof b === "object") {
        const clean = { at: new Date().toISOString(), plat: String(b.plat || "").slice(0, 12), ch: b.ch === "v" ? "v" : "h", pre: !!b.pre, preState: Number(b.preState) || 0, preAgo: Math.round(Number(b.preAgo) || 0), rolled: !!b.rolled, muted: !!b.muted, card: Math.round(Number(b.card) || 0), timeout: !!b.timeout,
          seq: (Array.isArray(b.seq) ? b.seq : []).slice(0, 40).map(x => [Math.round(Number(x?.[0]) || 0), Number(x?.[1]) || 0]) };
        const row = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(KEY).first().catch(() => null);
        let list = []; try { list = JSON.parse(row?.value || "[]"); } catch { /* fresh */ }
        list = [clean, ...list].slice(0, 60);
        await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(KEY, JSON.stringify(list)).run().catch(() => {});
      }
      return json({ ok: true }, 200, { "cache-control": "no-store" });
    }
    if (request.method === "GET") { const row = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(KEY).first().catch(() => null); let starts = []; try { starts = JSON.parse(row?.value || "[]"); } catch { /* none */ } return json({ starts }, 200, { "cache-control": "no-store" }); }
  }
  // A bulletin or segment aired by the broadcast output (the Segment & bulletin desk).
  if (url.pathname === "/api/tv/prog/played" && request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    const outputOk = !!b.key && CHANNELS.includes(b.ch) && await checkKey(env, b.ch, String(b.key));
    return json(await progPlayed(env, b, outputOk).catch(() => ({ ok: false })), 200, { "cache-control": "no-store" });
  }
  // An ad aired by the broadcast output (the Ad library desk counts its plays).
  if (url.pathname === "/api/tv/ad/played" && request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    const outputOk = !!b.key && CHANNELS.includes(b.ch) && await checkKey(env, b.ch, String(b.key));
    return json(await adPlayed(env, b, outputOk).catch(() => ({ ok: false })), 200, { "cache-control": "no-store" });
  }
  // An autopilot item the broadcast output put on air: the as-run log (src/liverundown.js).
  if (url.pathname === "/api/tv/asrun" && request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    const outputOk = !!b.key && CHANNELS.includes(b.ch) && await checkKey(env, b.ch, String(b.key));
    return json(await asrunPost(env, b, outputOk), 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/tv/avo/played" && request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    const outputOk = !!b.key && CHANNELS.includes(b.ch) && await checkKey(env, b.ch, String(b.key));
    return json(await avoPlayed(env, b, outputOk), 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/tv/videos" && request.method === "GET") {
    const { results } = await env.DB.prepare(`SELECT i.channel, i.yt_id AS id, i.title, i.thumb, i.duration, i.published_at AS publishedAt FROM tv_items i JOIN tv_sources s ON s.id=i.source_id
      WHERE i.excluded=0 AND i.playable=1 AND s.active=1 AND i.duration>0 ORDER BY i.published_at DESC LIMIT 240`).all();
    const seen = new Set(), videos = [];
    for (const v of results) { if (seen.has(v.id)) continue; seen.add(v.id); videos.push({ ...v, short: v.channel === "v" && v.duration <= 180, category: categorize(v.title) }); }
    return json({ videos }, 200, { "cache-control": "public, max-age=120" });
  }
  // ---- The Shorts tab: YouTube Shorts from the vertical channel's sources.
  // ---- The Shorts made here (src/shorts.js), for the app's Shorts tab and home row.
  if (url.pathname === "/api/shorts/made" && request.method === "GET") return json({ shorts: await shortsForApp(env).catch(() => []) }, 200, { "cache-control": "public, max-age=120" });
  if (url.pathname === "/api/shorts" && request.method === "GET") return json({ shorts: await shortsList(env) }, 200, { "cache-control": "public, max-age=60" });
  // ---- Likes for the video on air (the app player's like button). One per device, kept on the
  // device; the server keeps the count.
  if (url.pathname === "/api/tv/like") {
    const id = (request.method === "GET" ? url.searchParams.get("id") : (await request.clone().json().catch(() => ({}))).id) || "";
    if (!/^[\w-]{11}$/.test(id)) return err("Unknown video.");
    if (request.method === "POST") {
      const b = await request.json().catch(() => ({}));
      await env.DB.prepare("INSERT INTO tv_likes (yt_id,n) VALUES (?,?) ON CONFLICT(yt_id) DO UPDATE SET n=MAX(0,n+excluded.n), updated_at=CURRENT_TIMESTAMP").bind(id, b.undo ? -1 : 1).run();
    }
    const row = await env.DB.prepare("SELECT n FROM tv_likes WHERE yt_id=?").bind(id).first();
    return json({ id, likes: row?.n || 0 }, 200, { "cache-control": "no-store" });
  }
  // ---- Raisina TV (src/tvchannel.js, src/youtube.js): two channels, sources, promos, controls.
  const tvMatch = url.pathname.match(/^\/api\/tv\/(h|v)(\/key)?$/);
  if (tvMatch && request.method === "GET") {
    if (tvMatch[2]) return json({ ok: await checkKey(env, tvMatch[1], url.searchParams.get("key")) }, 200, { "cache-control": "no-store" });
    const [tvs, extras] = await Promise.all([tvState(env, tvMatch[1]), tvExtras(env).catch(() => ({}))]);
    return json({ ...tvs, ...extras }, 200, { "cache-control": "no-cache" });
  }
  // ---- Polls, results boards, comments, sponsors, reports, Command Centre (src/extras.js).
  if (/^\/api\/(polls|comments|admin\/(polls|boards|comments|sponsors|audit|nrcs))(\/|$)/.test(url.pathname)) {
    const out = await handleExtras(request, env, url, { json, err, currentUser, isStaff, auditFn: (u, ...a) => audit(env, u, ...a) });
    if (out) return out;
  }
  // ---- The live studio (src/studioapi.js): guests, rooms, the media relay.
  if (/^\/api\/(rtc|ws\/room|studio\/guest|admin\/studio)(\/|$)/.test(url.pathname)) {
    const out = await handleStudio(request, env, url, { json, err, currentUser, isStaff, auditFn: (u, ...a) => audit(env, u, ...a) });
    if (out) return out;
  }
  // ---- The control room (src/controlroom.js): realtime control, PCR commands, Companion, rundowns, clips.
  if (/^\/api\/(ws\/ctl|ctl|companion|admin\/(rundowns|templates|asrun|proof|clips|progs|ads|macros|companion|copy-image|inputs))(\/|$)/.test(url.pathname)) {
    const out = await handleControlRoom(request, env, url, { json, err, currentUser, isStaff, auditFn: (u, ...a) => audit(env, u, ...a) });
    if (out) return out;
  }
  // ---- The Live Rundown (src/liverundown.js): the day's 48 half-hours, the desk's changes, as-run.
  if (url.pathname === "/api/admin/lrd" || url.pathname === "/api/admin/lrd/report") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const res = await handleLrd(request, env, url, user, { json, err, audit: (...a) => audit(env, user, ...a), settingsOf: ch => chSettings(env, ch) });
    if (request.method === "PUT") clearTvCache();
    return res;
  }
  // ---- The Headlines desk (src/headlines.js): HEADLINES at :58 and :28.
  if (url.pathname === "/api/admin/heads/voice" && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const b = await request.json().catch(() => ({}));
    try { const r = await headVoiceAgain(env, b.text); clearTvCache(); return json(r, 200, { "cache-control": "no-store" }); } catch (e) { return err(e.message || "Could not record it.", 400); }
  }
  if (url.pathname === "/api/admin/heads") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    return handleHeads(request, env, user, { json, err, audit: (...a) => audit(env, user, ...a), state: async () => { clearTvCache(); return tvState(env, "h"); } });
  }
  // A story the desk wrote, checked against the Editorial Charter before it is saved (any editor).
  // ---- The Explainer desk (src/explainer.js)
  // ---- The Shorts engine (src/shorts.js): stories made into Shorts of under a minute
  if (url.pathname.startsWith("/api/admin/shorts/")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    return handleShorts(request, env, url, user, { json, err, audit });
  }
  if (url.pathname.startsWith("/api/admin/xpl")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    return handleXpl(request, env, url, user, { json, err, audit, ctlCommand, CHANNELS });
  }
  // ---- The Content Library desk (src/library.js): the last 36 hours of everything the channels can air
  if (url.pathname.startsWith("/api/admin/library")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const parts = url.pathname.split("/").slice(4).map(decodeURIComponent);
    try {
      if (!parts.length && request.method === "GET") return json(await libraryData(env), 200, { "cache-control": "no-store" });
      if (parts[0] === "avo" && parts[1] && request.method === "PUT") {
        const b = await request.json().catch(() => ({}));
        await libraryAvoKeep(env, parts[1], !!b.keep); await audit(env, user, b.keep ? "library.keep" : "library.unkeep", "avo", parts[1], {}); clearTvCache();
        return json({ ok: true });
      }
      return err("Not found.", 404);
    } catch (e) { return err(e.message); }
  }
  if (url.pathname.startsWith("/api/admin/channels")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const parts = url.pathname.split("/").slice(4).map(decodeURIComponent);   // after /api/admin/channels
    const b = ["GET", "DELETE"].includes(request.method) ? {} : await request.json().catch(() => ({}));
    const done = async (out = { ok: true }) => { clearTvCache(); return json(out, 200, { "cache-control": "no-store" }); };
    try {
      // The newsreader's voice: listen to any voice, choose the ones on air (now or from midnight).
      if (parts[0] === "voice") { const out = await handleVoice(request, env, parts[1], b, { json, err, audit: (...a) => audit(env, user, ...a) }); if (request.method === "PUT") clearTvCache(); return out; }
      if (!parts.length && request.method === "GET") {
        const [h, v, sources, counts, cards, usage] = await Promise.all([chSettings(env, "h"), chSettings(env, "v"),
          env.DB.prepare("SELECT * FROM tv_sources ORDER BY channel, kind, created_at").all().then(r => r.results),
          env.DB.prepare("SELECT channel, COUNT(*) AS n, SUM(excluded) AS off FROM tv_items GROUP BY channel").all().then(r => r.results),
          tvPromos(env, true), ytUsage(env)]);
        return json({ channels: { h, v }, sources, counts, promos: cards, usage, ready: ytReady(env) }, 200, { "cache-control": "no-store" });
      }
      const [first, second, third] = parts;
      // The AVO engine's log for the producer: stories, their state and every airing.
      // The stories that can be sent to the AVO engine: the newest published ones (a search finds older).
      if (first === "avo" && second === "stories" && request.method === "GET") {
        const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
        const { results } = await env.DB.prepare(`SELECT a.id, a.title, a.category, a.kind, a.published_at, v.status AS avo FROM articles a LEFT JOIN avo_stories v ON v.article_id=a.id
          WHERE a.status='published' AND a.pulled_at IS NULL AND a.lang='en' ${q ? "AND (a.title LIKE ? OR a.dek LIKE ?)" : ""} ORDER BY a.published_at DESC LIMIT 60`).bind(...(q ? [`%${q}%`, `%${q}%`] : [])).all();
        return json({ stories: results.map(r => ({ id: r.id, title: r.title, desk: r.category, kind: r.kind, at: r.published_at, avo: r.avo || "" })) }, 200, { "cache-control": "no-store" });
      }
      if (first === "avo" && request.method === "GET") return json(await avoLog(env), 200, { "cache-control": "no-store" });
      // ---- The Breaking desk (breaking.html): every breaking goes out from here, and the live split.
      if (first === "desk" && request.method === "GET") return json(await breakingDesk(env), 200, { "cache-control": "no-store" });
      if (first === "desk" && second === "breaking" && request.method === "POST") {
        const chs = (Array.isArray(b.channels) ? b.channels : CHANNELS).filter(c => CHANNELS.includes(c));
        if (!chs.length) return err("Choose a channel.");
        let br = null;
        try { for (const ch of chs) { br = await setBreaking(env, ch, b); await ctlCommand(env, ch, "breaking", br ? br : { clear: true }, user.display_name || user.email, "breaking").catch(() => {}); } }
        catch (e) { return err(e.message); }
        // One AVO story for the breaking (not one per channel), and the desk's log.
        // (a breaking played again from the log is not made into a second AVO story)
        const avoId = br && !b.replay ? await avoFromBreaking(env, br).catch(() => "") : "";
        await deskLog(env, { act: br ? "breaking" : "clear", replay: !!b.replay, lines: br?.lines || [], mediaObj: br?.media || null, music: b.music !== false, text: br ? br.lines.join(" · ") : "", media: br?.media?.kind || "", channels: chs, seconds: br?.seconds || 0, by: user.display_name || user.email, at: new Date().toISOString(), avoId: avoId || "" });
        await audit(env, user, br ? "tv.breaking" : "tv.breaking.clear", "tv", chs.join(","), br || {});
        return done({ ok: true, breaking: br });
      }
      // A breaking's AVO story deleted from the desk's log.
      if (first === "desk" && second === "avo" && third && request.method === "DELETE") {
        await avoManualDelete(env, third);
        const log = await deskSettings(env, "tv:breaklog", []); log.forEach(x => { if (x.avoId === third) x.avoDeleted = true; }); await putDeskSettings(env, "tv:breaklog", log);
        await audit(env, user, "avo.delete", "avo", third, { from: "breaking desk" });
        return done({ ok: true });
      }
      // BIG BREAKING over the ticker: 1 to 7 lines, on TV and/or Shorts, every 30 seconds or continuous.
      if (first === "desk" && second === "bigbreak" && request.method === "PUT") {
        const lines = (Array.isArray(b.lines) ? b.lines : []).map(t => String(t || "").replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean).slice(0, 7);
        const on = { h: !!b.channels?.h, v: !!b.channels?.v };
        if (b.on && !lines.length) return err("Write at least one line.");
        if (b.on && !on.h && !on.v) return err("Choose a channel.");
        const bb = { on: !!b.on, lines, channels: on, continuous: !!b.continuous, at: new Date().toISOString() };
        await putDeskSettings(env, "tv:bigbreak", bb);
        const by = user.display_name || user.email;
        for (const ch of CHANNELS) await ctlCommand(env, ch, "bigbreak", bb.on && on[ch] ? { on: true, lines, continuous: bb.continuous, at: bb.at } : { on: false }, by, "bigbreak").catch(() => {});
        await audit(env, user, bb.on ? "tv.bigbreak" : "tv.bigbreak.off", "tv", "", { lines: lines.length, channels: on, continuous: bb.continuous });
        clearTvCache();
        return done({ ok: true, bigBreak: bb });
      }
      if (first === "desk" && second === "live" && request.method === "PUT") {
        try { return done(await saveLiveDesk(env, b, user)); } catch (e) { return err(e.message); }
      }
      // The AVO Story Desk: write, edit, take out of rotation, delete.
      // Play an AVO story now: on the channels chosen it goes on air at once (the NEWS NOW sting,
      // the story, its bytes), then the channel goes back to autopilot.
      if (first === "avo" && second && third === "play" && request.method === "POST") {
        const row = await env.DB.prepare("SELECT * FROM avo_stories WHERE article_id=?").bind(second).first();
        if (!row || !["ready", "off"].includes(row.status)) return err("This AVO story is not ready yet.");
        const story = screenStory(row), chs = (Array.isArray(b.channels) ? b.channels : CHANNELS).filter(c => CHANNELS.includes(c));
        if (!chs.length) return err("Choose a channel.");
        const dur = Math.ceil((story.secs > 0 ? Math.max(8, story.secs + 2) : 20) + 4 + (story.bytes || []).reduce((n, x) => n + 1.2 + (Number(x.secs) || 30) + 4, 0));
        const item = { id: `avo-now:${second}`, type: "avo", title: story.title, dur, scene: itemScene({ type: "avo", title: story.title, duration: dur, data: { story, avoId: second } }) };
        for (const ch of chs) await ctlCommand(env, ch, "rundown.load", { rundown: { id: `avo-now:${second}:${Date.now()}`, title: `AVO: ${story.title}`.slice(0, 120), items: [item] }, index: 0, auto: true }, user.display_name || user.email, "avo-now");
        await audit(env, user, "avo.playnow", "avo", second, { channels: chs });
        return done({ ok: true, seconds: dur });
      }
      if (first === "avo" && second === "send" && request.method === "POST") { try { const out = await avoFromArticle(env, String(b.id || ""), user.display_name || user.email); await audit(env, user, "avo.send", "avo", out.id, {}); clearTvCache(); return json(out); } catch (e) { return err(e.message); } }
      if (first === "avo" && !second && request.method === "POST") { try { const out = await avoManualAdd(env, b, user.display_name || user.email); await audit(env, user, "avo.add", "avo", out.id, { title: b.title }); return json(out); } catch (e) { return err(e.message); } }
      if (first === "avo" && second && request.method === "PUT") { try { await avoManualEdit(env, second, b); await audit(env, user, "avo.edit", "avo", second, { off: b.off }); clearTvCache(); return json({ ok: true }); } catch (e) { return err(e.message); } }
      if (first === "avo" && second && request.method === "DELETE") { try { await avoManualDelete(env, second); await audit(env, user, "avo.delete", "avo", second, {}); clearTvCache(); return json({ ok: true }); } catch (e) { return err(e.message); } }
      if (CHANNELS.includes(first)) {
        if (!second && request.method === "PUT") { await saveChSettings(env, first, b); await audit(env, user, "tv.settings", "tv", first, { keys: Object.keys(b) }); return done(); }
        // The Scheduler: cut-ins of one video or a set of videos at set times (India time).
        if (second === "cutins" && request.method === "GET") {
          // The cut-ins, and the videos one can schedule: this channel's shape, newest first (any age).
          const videos = (await env.DB.prepare(`SELECT yt_id AS ytId, MAX(title) AS title, MAX(headline) AS line, MAX(duration) AS dur, MAX(published_at) AS publishedAt FROM tv_items WHERE vertical=? AND playable=1 AND excluded=0 AND duration>0 GROUP BY yt_id ORDER BY MAX(published_at) DESC LIMIT 200`).bind(first === "v" ? 1 : 0).all()).results;
          return json({ cutins: await tvCutins(env, first, true), videos }, 200, { "cache-control": "no-store" });
        }
        if (second === "cutins" && !third && request.method === "POST") {
          const ids = [...new Set((Array.isArray(b.videos) ? b.videos : []).map(x => String(x || "").trim()).filter(x => /^[\w-]{11}$/.test(x)))].slice(0, 30);
          if (!ids.length) return err("Choose at least one video.");
          const times = [...new Set((Array.isArray(b.times) ? b.times : String(b.times || "").split(/[\s,]+/)).map(x => String(x).trim()).filter(Boolean).map(x => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(x); return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : null; }))];
          if (!times.length || times.includes(null)) return err("Give the time(s) as HH:MM, India time, e.g. 18:00, 21:30.");
          const day = /^\d{4}-\d{2}-\d{2}$/.test(String(b.day || "")) ? b.day : "";
          // Only videos of this channel's shape: portrait on vertical, landscape on horizontal.
          const rows = (await env.DB.prepare(`SELECT yt_id, MAX(title) AS title, MAX(headline) AS headline, MAX(duration) AS duration, MAX(vertical) AS vertical FROM tv_items WHERE yt_id IN (${ids.map(() => "?").join(",")}) AND playable=1 GROUP BY yt_id`).bind(...ids).all()).results;
          const byId = new Map(rows.map(r => [r.yt_id, r]));
          const videos = [], wrong = [];
          for (const id of ids) { const r = byId.get(id); if (!r) continue; if (!!r.vertical !== (first === "v")) { wrong.push(r.title || id); continue; } videos.push({ ytId: id, title: String(r.title || "").slice(0, 300), line: String(r.headline || "").slice(0, 300), dur: Number(r.duration) || 0 }); }
          if (!videos.length) return err(wrong.length ? `Those videos are ${first === "v" ? "landscape; the vertical channel plays only portrait videos" : "portrait; the horizontal channel plays only landscape videos"}.` : "Those videos are not on the channel yet. Add their link under Sources first.");
          const id = randomId();
          await env.DB.prepare("INSERT INTO tv_cutins (id,channel,title,videos,times,day,active) VALUES (?,?,?,?,?,?,1)").bind(id, first, clean(b.title, 120) || videos[0].title.slice(0, 120), JSON.stringify(videos), JSON.stringify(times), day).run();
          await audit(env, user, "tv.cutin.add", "tv", first, { id, times, day, n: videos.length });
          return done({ ok: true, id, skipped: wrong.length });
        }
        if (second === "cutins" && third && request.method === "PUT") { await env.DB.prepare("UPDATE tv_cutins SET active=? WHERE id=? AND channel=?").bind(b.active ? 1 : 0, third, first).run(); await audit(env, user, "tv.cutin.active", "tv", first, { id: third, active: !!b.active }); return done(); }
        if (second === "cutins" && third && request.method === "DELETE") { await env.DB.prepare("DELETE FROM tv_cutins WHERE id=? AND channel=?").bind(third, first).run(); await audit(env, user, "tv.cutin.delete", "tv", first, { id: third }); return done(); }
        if (second === "key" && request.method === "POST") { const key = await newOutputKey(env, first); await audit(env, user, "tv.key", "tv", first, {}); return done({ ok: true, key }); }
        if (second === "breaking" && request.method === "POST") { const br = await setBreaking(env, first, b); if (br) await avoFromBreaking(env, br).catch(() => {}); await ctlCommand(env, first, "breaking", br ? br : { clear: true }, user.display_name || user.email, "breaking").catch(() => {}); await audit(env, user, br ? "tv.breaking" : "tv.breaking.clear", "tv", first, br || {}); return done({ ok: true, breaking: br }); }
        if (second === "items" && request.method === "GET") {
          const { results } = await env.DB.prepare("SELECT i.yt_id AS ytId,i.title,i.duration,i.thumb,i.published_at AS publishedAt,i.excluded,i.keep,i.evergreen,i.playable,s.title AS source FROM tv_items i LEFT JOIN tv_sources s ON s.id=i.source_id WHERE i.channel=? ORDER BY i.published_at DESC LIMIT 400").bind(first).all();
          return json({ items: results }, 200, { "cache-control": "no-store" });
        }
        if (second === "items" && third && request.method === "PUT") {
          if ("excluded" in b) await env.DB.prepare("UPDATE tv_items SET excluded=? WHERE channel=? AND yt_id=?").bind(b.excluded ? 1 : 0, first, third).run();
          if ("keep" in b) await env.DB.prepare("UPDATE tv_items SET keep=? WHERE channel=? AND yt_id=?").bind(b.keep ? 1 : 0, first, third).run();
          if ("evergreen" in b) await env.DB.prepare("UPDATE tv_items SET evergreen=? WHERE channel=? AND yt_id=?").bind(b.evergreen ? 1 : 0, first, third).run();
          return done(); }
      }
      if (first === "refresh" && request.method === "POST") return done({ ok: true, ...(await refreshSources(env, { force: true, channel: CHANNELS.includes(b.channel) ? b.channel : null })) });
      if (first === "sources") {
        if (request.method === "POST") {
          // A Facebook live video: kept as given (fb:<link>), on screen through Facebook's player.
          // Facebook does not say when a live starts or ends, so it counts as broadcasting while
          // it is on air.
          const fb = String(b.ref || "").trim().match(/^https:\/\/(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.watch)\/\S+$/i);
          if (fb) {
            const ch = CHANNELS.includes(b.channel) ? b.channel : null; if (!ch) return err("Choose the horizontal or the vertical channel.");
            const fid = randomId();
            await env.DB.prepare("INSERT INTO tv_sources (id,channel,kind,yt_id,title,live_now) VALUES (?,?,?,?,?,1)").bind(fid, ch, "live", `fb:${fb[0].slice(0, 600)}`, clean(b.title, 200) || "Facebook live").run()
              .catch(e => { throw new Error(/UNIQUE/.test(e.message) ? "That live is already on this channel." : e.message); });
            await audit(env, user, "tv.source.add", "tv_source", fid, { ch, kind: "live", fb: true });
            return done({ ok: true, id: fid });
          }
          const ch = CHANNELS.includes(b.channel) ? b.channel : null, ref = parseYouTubeRef(b.ref);
          if (!ch) return err("Choose the horizontal or the vertical channel.");
          if (!ref) return err("Paste a YouTube channel, playlist, video, Short or live address.");
          // A playlist is never a live, even with Live ticked.
          let kind = ref.kind === "playlist" ? "playlist" : b.kind === "live" || ref.kind === "live" ? "live" : ref.kind, id = randomId();
          // Shorts and videos only from the Raisina Wire channel; lives from any channel.
          if (kind !== "live") {
            if (!ytReady(env)) return err("Add the YouTube key first: it is needed to check the channel.");
            if (await ownerOf(env, ref) !== (await ownChannel(env)).id) return err(NOT_OWN);
          }
          if (ref.kind === "channel") {
            // A whole channel: its Shorts (vertical), its long videos (horizontal), or its live.
            if (!ytReady(env)) return err("Add the YouTube key first: a channel address needs it.");
            const added = await addChannelSource(env, ch, ref, { title: clean(b.title, 200), live: kind === "live" || ref.tab === "live" || ref.tab === "streams" });
            id = added.id; kind = added.kind;
          } else await env.DB.prepare("INSERT INTO tv_sources (id,channel,kind,yt_id,title) VALUES (?,?,?,?,?)").bind(id, ch, kind, ref.id, clean(b.title, 200) || (kind === "playlist" && ytReady(env) ? await playlistTitle(env, ref.id) : "")).run()
            .catch(e => { throw new Error(/UNIQUE/.test(e.message) ? "That source is already on this channel." : e.message); });
          await audit(env, user, "tv.source.add", "tv_source", id, { ch, kind, yt: ref.id });
          if (ytReady(env)) { const src = await env.DB.prepare("SELECT * FROM tv_sources WHERE id=?").bind(id).first(); await refreshSource(env, src).catch(e => env.DB.prepare("UPDATE tv_sources SET last_error=? WHERE id=?").bind(String(e.message).slice(0, 200), id).run()); }
          return done({ ok: true, id });
        }
        if (second && request.method === "DELETE") { await env.DB.batch([env.DB.prepare("DELETE FROM tv_items WHERE source_id=?").bind(second), env.DB.prepare("DELETE FROM tv_sources WHERE id=?").bind(second)]); await audit(env, user, "tv.source.delete", "tv_source", second, {}); return done(); }
        if (second && request.method === "PUT") {
          const src = await env.DB.prepare("SELECT * FROM tv_sources WHERE id=?").bind(second).first();
          if (!src) return err("Not found.", 404);
          // One live on air per channel.
          if (b.onAir) await env.DB.prepare("UPDATE tv_sources SET on_air=0 WHERE channel=?").bind(src.channel).run();
          // Straight to air: read the live's state now rather than at the next ten-minute refresh.
          if (b.onAir && src.kind === "live" && ytReady(env) && !String(src.yt_id).startsWith("fb:")) await refreshSource(env, src).catch(() => {});
          await env.DB.prepare("UPDATE tv_sources SET active=?, on_air=?, title=?, keep_all=? WHERE id=?").bind(b.active === undefined ? src.active : b.active ? 1 : 0, b.onAir === undefined ? src.on_air : b.onAir ? 1 : 0, b.title !== undefined ? clean(b.title, 200) : src.title, b.keepAll === undefined ? src.keep_all || 0 : b.keepAll ? 1 : 0, second).run();
          await audit(env, user, b.onAir !== undefined ? (b.onAir ? "tv.live.on" : "tv.live.off") : "tv.source.edit", "tv_source", second, b);
          return done();
        }
      }
      if (first === "promos") {
        if (request.method === "POST") {
          let image = String(b.image || "").trim();
          if (!/^\/media\/[\w.-]+$/.test(image)) image = await copyImage(env, image, user.id);
          const { n } = await env.DB.prepare("SELECT COALESCE(MAX(sort),0)+1 AS n FROM tv_promos").first();
          await env.DB.prepare("INSERT INTO tv_promos (id,title,image_url,seconds,sort) VALUES (?,?,?,?,?)").bind(randomId(), clean(b.title, 120), image, Math.max(3, Math.min(30, parseInt(b.seconds, 10) || 8)), n).run();
          return done();
        }
        if (second && request.method === "DELETE") { await env.DB.prepare("DELETE FROM tv_promos WHERE id=?").bind(second).run(); return done(); }
        if (second && request.method === "PUT") {
          const p = await env.DB.prepare("SELECT * FROM tv_promos WHERE id=?").bind(second).first();
          if (!p) return err("Not found.", 404);
          await env.DB.prepare("UPDATE tv_promos SET active=?, seconds=?, sort=? WHERE id=?").bind(b.active === undefined ? p.active : b.active ? 1 : 0, b.seconds ? Math.max(3, Math.min(30, parseInt(b.seconds, 10) || p.seconds)) : p.seconds, b.sort ?? p.sort, second).run();
          return done();
        }
      }
      return err("Not found.", 404);
    } catch (e) { return err(e.message); }
  }

  // ---- Raisina TV (src/channel.js): the channel, its ticker, ads and the break-in switch
  if (url.pathname === "/api/tv" && request.method === "GET") {
    const lang = reqLang(url);
    return json(await cached(`tv${lang}`, 5e3, () => tvFeed(env, ctx, lang)), 200, { "cache-control": "no-cache" });
  }
  // Raisina TV lip-synced clips rendered by the GitHub Action (video/lips/action.py), kept in D1.
  // Served with byte ranges: iPhones only play a video whose server answers them.
  if (url.pathname.startsWith("/api/tv/lip/") && request.method === "GET") {
    const id = url.pathname.slice(12);
    const row = await env.DB.prepare("SELECT data FROM tts_audio WHERE key=?").bind(`lipv${url.searchParams.get("v") === "3" ? 3 : 2}:${id}`).first();
    if (!row) return err("No such clip.", 404);
    const data = new Uint8Array(row.data), size = data.length, m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
    const head = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" };
    if (!m || (m[1] === "" && m[2] === "")) return new Response(data, { headers: { ...head, "content-length": String(size) } });
    let a = m[1] === "" ? size - Number(m[2]) : Number(m[1]), b = m[1] === "" || m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
    a = Math.max(0, a);
    if (a > b || a >= size) return new Response(null, { status: 416, headers: { ...head, "content-range": `bytes */${size}` } });
    return new Response(data.slice(a, b + 1), { status: 206, headers: { ...head, "content-range": `bytes ${a}-${b}/${size}`, "content-length": String(b - a + 1) } });
  }
  // The anchors' own lines to record (Chatterbox), and their upload (MP3 or WAV under 1.8 MB).
  if ((url.pathname === "/api/admin/tv/lines-todo" && request.method === "GET") || (url.pathname.startsWith("/api/admin/tv/line/") && request.method === "PUT")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const todo = await tvLinesTodo(env);
    if (request.method === "GET") return json({ todo }, 200, { "cache-control": "no-store" });
    const id = url.pathname.slice(19), l = todo.find(x => x.id === id);
    if (!l) return err("That line isn't waiting for a recording.", 404);
    const data = new Uint8Array(await request.arrayBuffer());
    const head = String.fromCharCode(...data.slice(0, 4)), mp3 = head.startsWith("ID3") || (data[0] === 0xff && (data[1] & 0xe0) === 0xe0);
    if (data.length < 1000 || data.length > 1.8e6 || !(head === "RIFF" || mp3)) return err("Send a WAV or MP3 recording under 1.8 MB.");
    await env.DB.prepare("INSERT OR REPLACE INTO tts_audio (key,voice,chars,data) VALUES (?,?,?,?)").bind(id, `line:${l.anchor}`, l.text.length, data.buffer).run();
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  // A real person's voice sample (anchors/REAL-ANCHOR.md, `privateRef` in src/anchors.js): kept in
  // its own table, never served to the public; only the voice Actions fetch it, with the publish token.
  if (url.pathname.startsWith("/api/admin/tv/anchor-ref/") && (request.method === "GET" || request.method === "PUT")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const k = url.pathname.slice(25);
    if (!ANCHORS[k]?.privateRef) return err("That anchor has no private voice sample.", 404);
    if (request.method === "GET" && url.searchParams.has("info")) {
      const row = await env.DB.prepare("SELECT length(data) AS bytes, updated_at FROM anchor_refs WHERE anchor=?").bind(k).first();
      return json({ have: !!row, bytes: row?.bytes || 0, updated_at: row?.updated_at || null }, 200, { "cache-control": "no-store" });
    }
    if (request.method === "GET") {
      const row = await env.DB.prepare("SELECT data FROM anchor_refs WHERE anchor=?").bind(k).first();
      if (!row) return err("No voice sample yet.", 404);
      return new Response(row.data, { headers: { "content-type": "audio/wav", "cache-control": "no-store" } });
    }
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.length < 50000 || data.length > 1.8e6 || String.fromCharCode(...data.slice(0, 4)) !== "RIFF") return err("Send a WAV voice sample under 1.8 MB.");
    await env.DB.prepare("INSERT OR REPLACE INTO anchor_refs (anchor,data,updated_at) VALUES (?,?,?)").bind(k, data.buffer, new Date().toISOString()).run();
    return json({ ok: true, bytes: data.length }, 200, { "cache-control": "no-store" });
  }
  // What the lip-sync Action should render: lines needing a clip that has none yet and whose voice
  // is recorded. It uploads each clip (an MP4 with the line's sound, under 1.9 MB) with a PUT that
  // carries its SyncNet check; a clip that isn't in sync (offset 0, confidence 1 or more, a picture
  // as long as its sound) is refused. A line that can't pass is reported with POST …/fail.
  if ((url.pathname === "/api/admin/tv/lips-todo" && request.method === "GET") || (url.pathname.startsWith("/api/admin/tv/lip/") && request.method === "PUT")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const { all, todo } = await tvLipsTodo(env);
    if (request.method === "GET") return json({ todo }, 200, { "cache-control": "no-store" });
    const id = url.pathname.slice(18), l = all.find(x => x.id === id);
    if (!l) return err("That line doesn't need a clip.", 404);
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.length < 2000 || data.length > 1.9e6 || String.fromCharCode(...data.slice(4, 8)) !== "ftyp") return err("Send an MP4 clip under 1.9 MB.");
    const q = k => Number(url.searchParams.get(k)), c = { offset: q("offset"), conf: q("conf"), dist: q("dist"), shift: q("shift"), ms: q("ms"), hold: q("hold"), video: q("video"), audio: q("audio") };
    if (!url.searchParams.has("offset") || c.offset !== 0 || !(c.conf >= 4) || !(c.video + 0.02 >= c.audio) || !(Number.isInteger(c.hold) && c.hold >= 0 && c.hold < 25)) return err("That clip didn't pass the lip-sync check.", 422);
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO tts_audio (key,voice,chars,data) VALUES (?,?,?,?)").bind(`lipv3:${id}`, `lipsv3:${l.anchor}`, l.text.length, data.buffer),
      env.DB.prepare("DELETE FROM tts_audio WHERE key=?").bind(`lipv2:${id}`),
      env.DB.prepare("INSERT OR REPLACE INTO lip_checks (id,anchor,status,offset_frames,conf,dist,shift_frames,shift_ms,hold_frames,video_s,audio_s,detail,checked_at) VALUES (?,?,'passed',?,?,?,?,?,?,?,?,'',?)")
        .bind(id, l.anchor, c.offset, c.conf, c.dist || null, c.shift || 0, Number.isFinite(c.ms) ? c.ms : null, c.hold, c.video, c.audio, new Date().toISOString())
    ]);
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname.startsWith("/api/admin/tv/lip/") && url.pathname.endsWith("/fail") && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const id = url.pathname.slice(18, -5), l = (await lipLines()).find(x => x.id === id);
    if (!l) return err("That line doesn't need a clip.", 404);
    const b = await request.json().catch(() => ({})), last = (Array.isArray(b?.tries) ? b.tries : []).filter(t => t && typeof t === "object").slice(-1)[0] || {};
    await env.DB.prepare("INSERT OR REPLACE INTO lip_checks (id,anchor,status,offset_frames,conf,dist,shift_frames,video_s,audio_s,detail,checked_at) VALUES (?,?,'failed',?,?,?,?,?,?,?,?)")
      .bind(id, l.anchor, Number.isFinite(last.offset) ? last.offset : null, Number.isFinite(last.conf) ? last.conf : null, Number.isFinite(last.dist) ? last.dist : null, Number.isFinite(last.shift) ? last.shift : null,
        Number.isFinite(last.video) ? last.video : null, Number.isFinite(last.audio) ? last.audio : null, JSON.stringify(b?.tries || []).slice(0, 4000), new Date().toISOString()).run();
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  // The control room's lip-sync list: every line an anchor says on camera, with its clip's check
  // (on air, waiting for its voice or its clip, or failed), and "try again" for a failed line.
  if (url.pathname === "/api/admin/tv/lips" && request.method === "GET") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    await loadDeskIntros(env);
    const [all, lips, lines] = await Promise.all([lipLines(), tvLips(env), tvLines(env)]);
    const checks = new Map((await env.DB.prepare("SELECT * FROM lip_checks").all()).results.map(r => [r.id, r]));
    const items = all.map(l => {
      const c = checks.get(l.id), voiced = VOICED.has(l.id) || lines.has(l.id);
      const lip = lips.get(l.id), v3 = lip?.v === 3;
      const status = v3 ? "on-air" : c?.status === "failed" ? "failed" : voiced ? "rendering" : "voice";
      return { id: l.id, anchor: l.anchor, text: l.text, pip: l.pip, status, clip: lipUrl(l.id, lip), older: !!lip && !v3,
        check: c ? { offset: c.offset_frames, conf: c.conf, shift: c.shift_frames, ms: c.shift_ms, video: c.video_s, audio: c.audio_s, at: c.checked_at } : null };
    });
    return json({ items }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname.startsWith("/api/admin/tv/lips/") && url.pathname.endsWith("/retry") && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    await env.DB.prepare("DELETE FROM lip_checks WHERE id=? AND status='failed'").bind(url.pathname.slice(19, -6)).run();
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  // Raisina TV live reads (src/anchors.js): recorded in the editor's browser, kept in D1, played by the channel.
  if (url.pathname.startsWith("/api/tv/voice/") && request.method === "GET") {
    const row = await env.DB.prepare("SELECT data FROM tts_audio WHERE key=?").bind(url.pathname.slice(14)).first();
    if (!row) return err("No such recording.", 404);
    const data = new Uint8Array(row.data), wav = data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46;
    return new Response(data, { headers: { "content-type": wav ? "audio/wav" : "audio/mpeg", "cache-control": "public, max-age=31536000, immutable" } });
  }
  if ((url.pathname === "/api/admin/tv/voice-todo" && request.method === "GET") || (url.pathname.startsWith("/api/admin/tv/voice/") && request.method === "PUT")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const { reads, todo } = await tvVoiceTodo(env, ctx);
    if (request.method === "GET") return json({ todo: todo.map(r => ({ ...r, say: spoken(r.text) })) }, 200, { "cache-control": "no-store" });
    // Only a read the channel needs, as a WAV or MP3 file of reasonable size.
    const id = url.pathname.slice(20), r = todo.find(x => x.id === id) || reads.find(x => x.id === id);
    if (!r) return err("That line isn't needed on air.", 404);
    const data = new Uint8Array(await request.arrayBuffer());
    const head = String.fromCharCode(...data.slice(0, 4)), mp3 = head.startsWith("ID3") || (data[0] === 0xff && (data[1] & 0xe0) === 0xe0);
    if (data.length < 1000 || data.length > 1.8e6 || !(head === "RIFF" || mp3)) return err("Send a WAV or MP3 recording under 1.8 MB.");
    await env.DB.prepare("INSERT OR REPLACE INTO tts_audio (key,voice,chars,data) VALUES (?,?,?,?)").bind(id, `kokoro:${r.voice}`, r.text.length, data.buffer).run();
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname.startsWith("/api/admin/tv")) {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const b = request.method === "GET" || request.method === "DELETE" ? {} : await request.json().catch(() => ({}));
    const id = decodeURIComponent(url.pathname.split("/")[5] || "");
    try {
      if (url.pathname === "/api/admin/tv" && request.method === "GET") {
        const settings = await tvSettings(env), playlist = await tvPlaylist(env, settings);
        const { results: all } = await env.DB.prepare("SELECT id,title,thumbnail_url AS thumbnailUrl,category,published_at AS publishedAt FROM media_items WHERE status='published' AND media_type='video' ORDER BY published_at DESC LIMIT 200").all();
        const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
        const { results: st } = await env.DB.prepare("SELECT metric,dim,SUM(n) AS n FROM metrics_daily WHERE day>=? AND metric IN ('tv','adimp','addone','play') GROUP BY metric,dim").bind(since).all();
        return json({ settings, playlist: playlist.slice(0, 12), videos: all, order: await tvOrderRows(env), ads: await tvAds(env, true), breaking: await tvBreaking(env, true), inputs: await tvInputs(env), music: await tvMusic(env, true), stats: st }, 200, { "cache-control": "no-store" });
      }
      if (url.pathname === "/api/admin/tv/settings" && request.method === "PUT") await saveTvSettings(env, b);
      else if (url.pathname === "/api/admin/tv/order" && request.method === "PUT") await saveOrder(env, Array.isArray(b.rows) ? b.rows : []);
      else if (url.pathname === "/api/admin/tv/force" && request.method === "POST") {
        // Break in now: a video and/or the breaking sting; null clears it.
        const force = b.clear ? null : { id: String(b.id || "").slice(0, 64) || null, breaking: b.breaking !== false, text: String(b.text || "").trim().slice(0, 160), at: new Date().toISOString() };
        if (force && force.id && !(await env.DB.prepare("SELECT 1 FROM media_items WHERE id=? AND media_type='video'").bind(force.id).first())) return err("Pick a video to break in with.");
        await setForce(env, force);
        await audit(env, user, force ? "tv.breakin" : "tv.breakin.clear", "tv", force?.id || "", force || {});
      }
      else if (url.pathname.startsWith("/api/admin/tv/ads")) {
        if (request.method === "DELETE") await env.DB.prepare("DELETE FROM tv_ads WHERE id=?").bind(id).run();
        else await saveAd(env, request.method === "POST" ? null : id, b);
      }
      else if (url.pathname.startsWith("/api/admin/tv/inputs")) {
        if (request.method === "DELETE") await env.DB.prepare("DELETE FROM tv_inputs WHERE id=?").bind(id).run();
        else await saveInput(env, request.method === "POST" ? null : id, b);
        if (request.method === "PUT") await audit(env, user, b.onAir ? "tv.input.on" : "tv.input.off", "tv_input", id, {});
      }
      else if (url.pathname.startsWith("/api/admin/tv/music")) {
        if (request.method === "DELETE") await env.DB.prepare("DELETE FROM tv_music WHERE id=?").bind(id).run();
        else await saveMusic(env, request.method === "POST" ? null : id, b);
      }
      else if (url.pathname.startsWith("/api/admin/tv/breaking")) {
        if (request.method === "DELETE") await env.DB.prepare("DELETE FROM tv_breaking WHERE id=?").bind(id).run();
        else await saveBreaking(env, request.method === "POST" ? null : id, b);
      }
      else return err("Not found.", 404);
    } catch (e) { return err(e.message); }
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  // ---- Audience events from readers' browsers (src/audience.js); daily totals only
  if (url.pathname === "/api/m" && request.method === "POST") {
    if (!BOT_UA.test(request.headers.get("user-agent") || "")) {
      const b = await request.json().catch(() => null);
      if (b && typeof b === "object") await recordEvent(env, b).catch(e => console.log("audience", e.message));
    }
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  }
  // The TV audience (src/tvaudience.js): now, today and the days chosen; "live" alone for the overview.
  if (url.pathname === "/api/admin/audience-tv" && request.method === "GET") {
    if (!isStaff(await currentUser(request, env))) return err("Editor access required.", 403);
    if (url.searchParams.get("live")) return json(await tvLive(env), 200, { "cache-control": "no-store" });
    return json(await tvAudienceReport(env, url.searchParams.get("days")), 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/audience" && request.method === "GET") {
    if (!isStaff(await currentUser(request, env))) return err("Editor access required.", 403);
    return json(await audienceReport(env, url.searchParams.get("days")), 200, { "cache-control": "no-store" });
  }
  // ---- Story views (no cookies: one count per story per browser session, bots ignored)
  if (/^\/api\/views\/[^/]+$/.test(url.pathname) && request.method === "POST") {
    const slug = decodeURIComponent(url.pathname.split("/").pop());
    if (BOT_UA.test(request.headers.get("user-agent") || "")) return json({ ok: true, counted: false }, 200, { "cache-control": "no-store" });
    const exists = await env.DB.prepare("SELECT 1 FROM articles WHERE slug=? AND status='published'").bind(slug).first();
    if (!exists) return err("Not found.", 404);
    const day = new Date().toISOString().slice(0, 10);
    await env.DB.prepare("INSERT INTO story_views (slug,day,views) VALUES (?,?,1) ON CONFLICT(slug,day) DO UPDATE SET views=views+1").bind(slug, day).run();
    return json({ ok: true, counted: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/stats" && request.method === "GET") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const since = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
    const [top, per, week, today, subs] = await Promise.all([
      env.DB.prepare("SELECT v.slug, SUM(v.views) AS views, a.title, a.kind FROM story_views v JOIN articles a ON a.slug=v.slug WHERE v.day>=? GROUP BY v.slug ORDER BY views DESC LIMIT 10").bind(since(6)).all(),
      env.DB.prepare("SELECT slug, SUM(views) AS views FROM story_views WHERE day>=? GROUP BY slug").bind(since(29)).all(),
      env.DB.prepare("SELECT COALESCE(SUM(views),0) AS n FROM story_views WHERE day>=?").bind(since(6)).first(),
      env.DB.prepare("SELECT COALESCE(SUM(views),0) AS n FROM story_views WHERE day=?").bind(since(0)).first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first()
    ]);
    return json({ top: top.results, views30: Object.fromEntries(per.results.map(r => [r.slug, r.views])), week: week.n, today: today.n, subscribers: subs.n }, 200, { "cache-control": "no-store" });
  }

  // ---- Saved stories that follow the member across devices
  if (url.pathname === "/api/me/saved") {
    const user = await currentUser(request, env);
    if (!user) return err("Sign in required.", 401);
    if (request.method === "GET") {
      const { results } = await env.DB.prepare("SELECT href,title,source,saved_at AS savedAt FROM saved_items WHERE user_id=? ORDER BY saved_at DESC LIMIT 500").bind(user.id).all();
      return json({ items: results }, 200, { "cache-control": "no-store" });
    }
    if (request.method === "POST") {
      const b = await request.json().catch(() => ({}));
      const items = (Array.isArray(b.items) ? b.items : [b]).slice(0, 200).filter(x => typeof x?.href === "string" && x.href.startsWith("/") && !x.href.startsWith("//"));
      if (!items.length) return err("Nothing to save.");
      await env.DB.batch(items.map(x => env.DB.prepare("INSERT INTO saved_items (user_id,href,title,source,saved_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id,href) DO NOTHING")
        .bind(user.id, x.href.slice(0, 1500), String(x.title || x.href).slice(0, 300), String(x.source || "").slice(0, 80), Date.parse(x.savedAt) ? new Date(x.savedAt).toISOString() : new Date().toISOString())));
      return json({ ok: true }, 200, { "cache-control": "no-store" });
    }
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM saved_items WHERE user_id=? AND href=?").bind(user.id, url.searchParams.get("href") || "").run();
      return json({ ok: true }, 200, { "cache-control": "no-store" });
    }
  }

  // ---- Breaking-news alerts
  if (url.pathname === "/api/push/key" && request.method === "GET") {
    return json({ publicKey: (await vapidKeys(env)).publicKey }, 200, { "cache-control": "public, max-age=3600" });
  }
  if (url.pathname === "/api/push/subscribe" && request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    if (!pushEndpointOk(env, b.endpoint) || String(b.endpoint).length > 1000) return err("This browser’s push service isn’t supported.");
    const user = await currentUser(request, env);
    const known = await env.DB.prepare("SELECT 1 FROM push_subscriptions WHERE endpoint=?").bind(b.endpoint).first();
    await env.DB.prepare("INSERT INTO push_subscriptions (endpoint,user_id) VALUES (?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=COALESCE(excluded.user_id,user_id)").bind(b.endpoint, user?.id || null).run();
    if (!known) await countPush(env, true);
    return json({ ok: true }, 201, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/push/unsubscribe" && request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    const gone = await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(String(b.endpoint || "")).run();
    if (gone.meta?.changes) await countPush(env, false);
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/alerts" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id,title,body,url,created_at AS createdAt FROM alerts ORDER BY created_at DESC LIMIT 20").all();
    return json({ alerts: results }, 200, { "cache-control": "no-cache" });
  }
  if (url.pathname === "/api/admin/alert-settings" && request.method === "PUT") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const b = await request.json().catch(() => ({}));
    await env.DB.prepare("INSERT INTO settings (key,value) VALUES ('daily_alerts',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(b.daily === false ? "off" : "on").run();
    await audit(env, user, "alerts.daily", "settings", "daily_alerts", { on: b.daily !== false });
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  // ---- The owner's Desk Brief (src/ownerbrief.js; the app's /mybrief page). Owner only.
  if (url.pathname === "/api/telegram/hook" && request.method === "POST") return telegramHook(request, env, { onButton: agentTelegram });
  // ---- The Producer Agent (src/agent.js; the owner's /mybrief page). Owner only. Off by default.
  if (url.pathname.startsWith("/api/owner/agent")) {
    const user = await currentUser(request, env);
    if (!isOwner(env, user)) return err("Not available.", 403);
    const out = x => json(x, 200, { "cache-control": "no-store" });
    if (url.pathname === "/api/owner/agent" && request.method === "GET") return out(await agentState(env));
    if (url.pathname === "/api/owner/agent/photos" && request.method === "GET") return out({ photos: await agentPhotos(env) });
    const b = await request.json().catch(() => ({}));
    try {
      if (url.pathname === "/api/owner/agent/sheet" && request.method === "POST") { const a = await sheetEdit(env, b); clearTvCache(); return out({ ok: true, active: a }); }
      if (url.pathname === "/api/owner/agent/settings" && request.method === "POST") { const c = await saveAgentCfg(env, b); await audit(env, user, "owner.agent", "settings", "agent:cfg", { on: c.on, caps: c.caps, mode: c.mode, brain: c.brain, budget: c.budget }); clearTvCache(); return out({ ok: true }); }
      if (url.pathname === "/api/owner/agent/ask" && request.method === "POST") { const ok = await answerAsk(env, b.id, !!b.yes, user.display_name || user.email || "owner"); if (!ok) return err("That question was already answered.", 409); if (ok === "stale") return err("That breaking is over an hour old. It was not sent.", 409); await audit(env, user, "owner.agent", "ask", String(b.id), { yes: !!b.yes }); clearTvCache(); return out({ ok: true }); }
      if (url.pathname === "/api/owner/agent/photos" && request.method === "POST") return out({ ok: true, photos: await agentPhotos(env, b, user.display_name || user.email || "") });
      if (url.pathname === "/api/owner/agent/kill" && request.method === "POST") { await agentKill(env, !!b.on); await audit(env, user, "owner.agent", "kill", "agent:cfg", { on: !!b.on }); clearTvCache(); return out({ ok: true }); }
    } catch (e) { return err(e.message || "Failed.", 400); }
    return err("Not found.", 404);
  }
  if (url.pathname.startsWith("/api/owner/brief")) {
    const user = await currentUser(request, env);
    if (!isOwner(env, user)) return err("Not available.", 403);
    const out = x => json(x, 200, { "cache-control": "no-store" });
    if (url.pathname === "/api/owner/brief" && request.method === "GET") return out(await briefState(env));
    const b = await request.json().catch(() => ({}));
    try {
      if (url.pathname === "/api/owner/brief/pick" && request.method === "POST") return out({ ok: true, draft: await briefPick(env, b) });
      if (url.pathname === "/api/owner/brief/rules" && request.method === "POST") { const r = await saveBriefRules(env, b); await audit(env, user, "owner.brief-rules", "settings", "brief:rules", r); return out({ ok: true, rules: r }); }
      if (url.pathname === "/api/owner/brief/send" && request.method === "POST") {
        const st = await briefState(env), d = st.draft ? { ...st.draft, confirmed: true } : null;
        const r = await sendBrief(env, Date.now(), st.next.h, d);
        if (st.draft) await env.DB.prepare("DELETE FROM settings WHERE key='brief:draft'").run();
        return out({ ok: true, ...r });
      }
      if (url.pathname === "/api/owner/brief/telegram" && request.method === "POST") {
        if (b.test) return out({ ok: await ownerTelegram(env, "<b>Raisina Wire desk brief</b>\nTest: Telegram is connected.") });
        if (b.disconnect) { await env.DB.prepare("DELETE FROM settings WHERE key='tg:chat'").run(); return out({ ok: true }); }
        return out(await telegramConnect(env, url.origin));
      }
    } catch (e) { return err(e.message || "Failed.", 400); }
    return err("Not found.", 404);
  }
  if (url.pathname === "/api/alerts/latest" && request.method === "GET") {
    // The owner's own alerts (the Desk Brief, src/ownerbrief.js) come first on their devices.
    if (request.headers.get("cookie")?.includes("rw_session")) {
      const user = await currentUser(request, env).catch(() => null);
      const own = isOwner(env, user) && await env.DB.prepare("SELECT value FROM settings WHERE key='owner_alert'").first().catch(() => null);
      let oa = null; try { oa = own ? JSON.parse(own.value) : null; } catch { /* none */ }
      if (oa && Date.now() - Date.parse(oa.at) < 5 * 60e3) return json({ alert: { title: oa.title, body: oa.body, url: oa.url, createdAt: oa.at } }, 200, { "cache-control": "no-store" });
    }
    const a = await env.DB.prepare("SELECT title,body,url,created_at AS createdAt FROM alerts ORDER BY created_at DESC LIMIT 1").first();
    return json({ alert: a || null }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/alerts" && request.method === "GET") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const [list, subs] = await Promise.all([env.DB.prepare("SELECT id,title,body,url,sent,done,created_at AS createdAt FROM alerts ORDER BY created_at DESC LIMIT 30").all(), env.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first()]);
    const daily = await env.DB.prepare("SELECT value FROM settings WHERE key='daily_alerts'").first();
    return json({ alerts: list.results, subscribers: subs.n, daily: daily?.value !== "off" }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/alerts" && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const b = await request.json().catch(() => ({}));
    const title = String(b.title || "").trim(), path = String(b.url || "/").trim();
    if (title.length < 3) return err("Write the alert headline.");
    if (!path.startsWith("/") || path.startsWith("//")) return err("The link must be a page on this site, e.g. /live or /edition/…");
    const id = await createAlert(env, ctx, { title, body: String(b.body || ""), url: path, userId: user.id });
    await audit(env, user, "alert.send", "alert", id, { title });
    return json({ ok: true, id }, 201, { "cache-control": "no-store" });
  }

  if (url.pathname.startsWith("/api/tts/") && request.method === "GET") return handleTts(request, env, url, json, err);

  if (url.pathname === "/api/community/stats" && request.method === "GET") {
    const [m, p, r] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM users").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM community_posts WHERE status='published'").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM community_replies").first()
    ]);
    return json({ members: m.n, discussions: p.n, replies: r.n }, 200, { "cache-control": "public, max-age=300" });
  }

  if (url.pathname === "/api/admin/overview" && request.method === "GET") {
    const user = await currentUser(request,env);
    if (!isStaff(user)) return err("Editor access required.",403);   // leads are for administrators only
    const [members, articles, drafts, leads, discussions, events] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM users").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM articles WHERE status='published'").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM articles WHERE status='draft'").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM leads").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM community_posts WHERE status='published'").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM events WHERE status='published'").first()
    ]);
    const subscribers = await env.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first();
    return json({members:members.n,published:articles.n,drafts:drafts.n,leads:user.role==="admin"?leads.n:null,discussions:discussions.n,events:events.n,subscribers:subscribers.n,generatedAt:new Date().toISOString()},200,{"cache-control":"no-store"});
  }


  // Discussions with replies, votes, latest activity and the most recent participants.
  if (url.pathname === "/api/community/posts" && request.method === "GET") {
    const user = await currentUser(request, env).catch(() => null);
    const sort = url.searchParams.get("sort") === "top" ? "top" : "latest";
    const topic = String(url.searchParams.get("topic") || "").slice(0, 80);
    const inLang = ["en", ...LANGS].includes(url.searchParams.get("lang")) ? url.searchParams.get("lang") : "";
    const rows = await env.DB.prepare(`SELECT p.id,p.title,p.body,p.topic,p.lang,p.created_at AS createdAt,u.display_name AS author,
        (SELECT COUNT(*) FROM community_replies r WHERE r.post_id=p.id) AS replies,
        (SELECT COUNT(*) FROM community_votes v WHERE v.post_id=p.id) AS votes,
        (SELECT MAX(r.created_at) FROM community_replies r WHERE r.post_id=p.id) AS lastReplyAt,
        (SELECT group_concat(name, '|') FROM (SELECT DISTINCT u2.display_name AS name FROM community_replies r2 JOIN users u2 ON u2.id=r2.user_id WHERE r2.post_id=p.id ORDER BY r2.created_at DESC LIMIT 4)) AS repliers,
        ${user ? "EXISTS(SELECT 1 FROM community_votes v WHERE v.post_id=p.id AND v.user_id=?)" : "0"} AS voted
      FROM community_posts p JOIN users u ON u.id=p.user_id
      WHERE p.status='published' ${topic ? "AND p.topic=?" : ""} ${inLang ? "AND p.lang=?" : ""}
      ORDER BY ${sort === "top" ? "(votes*2 + replies) DESC, COALESCE(lastReplyAt, p.created_at) DESC" : "COALESCE(lastReplyAt, p.created_at) DESC"} LIMIT 60`)
      .bind(...[user?.id, topic || undefined, inLang || undefined].filter(v => v !== undefined)).all();
    return json({ posts: rows.results.map(p => ({ ...p, voted: !!p.voted, repliers: p.repliers ? p.repliers.split("|") : [] })) }, 200, { "cache-control": "no-store" });
  }
  if (/^\/api\/community\/posts\/[^/]+\/vote$/.test(url.pathname) && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return err("Sign in to vote.", 401);
    const id = decodeURIComponent(url.pathname.split("/")[4]);
    const post = await env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(id).first();
    if (!post) return err("Discussion not found.", 404);
    const del = await env.DB.prepare("DELETE FROM community_votes WHERE post_id=? AND user_id=?").bind(id, user.id).run();
    if (!del.meta.changes) await env.DB.prepare("INSERT INTO community_votes (post_id,user_id) VALUES (?,?)").bind(id, user.id).run();
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM community_votes WHERE post_id=?").bind(id).first();
    return json({ ok: true, voted: !del.meta.changes, votes: n.n }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/community/posts" && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return err("Sign in required to start a discussion.", 401);
    const body = await request.json().catch(() => ({}));
    const title = String(body.title || "").trim().slice(0, 180);
    const content = String(body.body || "").trim().slice(0, 5000);
    const topic = String(body.topic || "General").trim().slice(0, 80);
    const lang = ["en", ...LANGS].includes(body.lang) ? body.lang : "en";
    if (title.length < 5 || content.length < 10) return err("Add a clear title and a post of at least 10 characters.");
    const id = randomId();
    await env.DB.prepare("INSERT INTO community_posts (id,user_id,title,body,topic,lang) VALUES (?,?,?,?,?,?)").bind(id,user.id,title,content,topic,lang).run();
    return json({ok:true,id},201,{"cache-control":"no-store"});
  }

  if (/^\/api\/community\/posts\/[^/]+$/.test(url.pathname) && request.method === "GET") {
    const id = decodeURIComponent(url.pathname.split("/").pop());
    const viewer = await currentUser(request, env).catch(() => null);
    const post = await env.DB.prepare(`SELECT p.id,p.title,p.body,p.topic,p.lang,p.created_at AS createdAt,u.display_name AS author,
      (SELECT COUNT(*) FROM community_votes v WHERE v.post_id=p.id) AS votes,
      ${viewer ? "EXISTS(SELECT 1 FROM community_votes v WHERE v.post_id=p.id AND v.user_id=?)" : "0"} AS voted
      FROM community_posts p JOIN users u ON u.id=p.user_id WHERE p.id=? AND p.status='published'`).bind(...(viewer ? [viewer.id, id] : [id])).first();
    if (!post) return err("Discussion not found.", 404);
    post.voted = !!post.voted;
    const replies = await env.DB.prepare("SELECT r.id,r.body,r.created_at AS createdAt,u.display_name AS author FROM community_replies r JOIN users u ON u.id=r.user_id WHERE r.post_id=? ORDER BY r.created_at LIMIT 500").bind(id).all();
    return json({ post, replies: replies.results }, 200, { "cache-control": "no-store" });
  }
  if (/^\/api\/community\/posts\/[^/]+\/replies$/.test(url.pathname) && request.method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return err("Sign in to reply.", 401);
    const id = decodeURIComponent(url.pathname.split("/")[4]);
    const post = await env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(id).first();
    if (!post) return err("Discussion not found.", 404);
    const b = await request.json().catch(() => ({}));
    const body = String(b.body || "").trim().slice(0, 5000);
    if (body.length < 2) return err("Write a reply first.");
    const replyId = randomId();
    await env.DB.prepare("INSERT INTO community_replies (id,post_id,user_id,body) VALUES (?,?,?,?)").bind(replyId, id, user.id, body).run();
    return json({ ok: true, id: replyId }, 201, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/admin/community" && request.method === "GET") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const rows = await env.DB.prepare("SELECT p.id,p.title,p.body,p.topic,p.status,p.created_at AS createdAt,u.display_name AS author,(SELECT COUNT(*) FROM community_replies r WHERE r.post_id=p.id) AS replies FROM community_posts p JOIN users u ON u.id=p.user_id WHERE p.status<>'removed' ORDER BY p.created_at DESC LIMIT 200").all();
    return json({ posts: rows.results }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname.startsWith("/api/admin/community-replies/") && request.method === "DELETE") {
    const user = await currentUser(request, env);
    if (!isStaff(user)) return err("Editor access required.", 403);
    const id = decodeURIComponent(url.pathname.split("/").pop());
    await env.DB.prepare("DELETE FROM community_replies WHERE id=?").bind(id).run();
    await audit(env, user, "community.reply.delete", "community_reply", id, {});
    return json({ ok: true }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname.startsWith("/api/admin/community/") && request.method === "PUT") {
    const user=await currentUser(request,env);
    if(!allowedRoles(user,["admin","editor"])) return err("Editor access required.",403);
    const id=decodeURIComponent(url.pathname.split("/").pop()), b=await request.json().catch(()=>({}));
    const status=String(b.status||"");
    if(!["published","hidden","removed"].includes(status)) return err("Invalid moderation status.");
    await env.DB.prepare("UPDATE community_posts SET status=? WHERE id=?").bind(status,id).run();
    await env.DB.prepare("INSERT INTO audit_log (id,actor_id,action,target_type,target_id,details) VALUES (?,?,?,?,?,?)").bind(randomId(),user.id,"community.moderate","community_post",id,JSON.stringify({status})).run();
    return json({ok:true},200,{"cache-control":"no-store"});
  }

  if (url.pathname === "/api/events" && request.method === "GET") {
    const rows = await env.DB.prepare("SELECT id,title,description,event_type AS eventType,starts_at AS startsAt,access FROM events WHERE status='published' AND starts_at >= ? ORDER BY starts_at LIMIT 30").bind(new Date().toISOString()).all();
    const lang = reqLang(url); if (lang) await translateFields(env, lang, rows.results, ["title", "description"]);
    return json({events:rows.results});
  }
  if (url.pathname === "/api/events" && request.method === "POST") {
    const user = await currentUser(request,env);
    if (!allowedRoles(user,["admin","editor"])) return err("Editor access required.",403);
    const b = await request.json().catch(()=>({}));
    const title=String(b.title||"").trim().slice(0,180), starts=String(b.startsAt||"");
    if(title.length<5 || Number.isNaN(Date.parse(starts))) return err("A title and valid start date are required.");
    const id=randomId();
    await env.DB.prepare("INSERT INTO events (id,title,description,event_type,starts_at,access,status,created_by) VALUES (?,?,?,?,?,?,?,?)").bind(id,title,String(b.description||"").slice(0,3000),String(b.eventType||"Briefing").slice(0,40),new Date(starts).toISOString(),["public","member","premium"].includes(b.access)?b.access:"public","published",user.id).run();
    if (wantsAlert(b.notify)) {
      const when = new Date(starts).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
      await createAlert(env, ctx, { title: `New ${String(b.eventType || "briefing").toLowerCase()}: ${title}`.slice(0, 140), body: `${when} IST. Add it to your calendar on Raisina Wire.`, url: "/events", userId: user.id });
    }
    return json({ok:true,id},201,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/events" && request.method === "GET") {
    const user = await currentUser(request,env);
    if (!isStaff(user)) return err("Editor access required.",403);
    const rows = await env.DB.prepare("SELECT id,title,description,event_type AS eventType,starts_at AS startsAt,access,status FROM events ORDER BY starts_at DESC LIMIT 200").all();
    return json({events:rows.results},200,{"cache-control":"no-store"});
  }
  if (url.pathname.startsWith("/api/admin/events/") && request.method === "PUT") {
    const user = await currentUser(request,env);
    if (!isStaff(user)) return err("Editor access required.",403);
    const id = decodeURIComponent(url.pathname.split("/").pop()), b = await request.json().catch(()=>({}));
    const status = ["published","cancelled","draft"].includes(b.status) ? b.status : null;
    if (!status) return err("Status must be published, cancelled or draft.");
    const res = await env.DB.prepare("UPDATE events SET status=? WHERE id=?").bind(status,id).run();
    if (!res.meta.changes) return err("Event not found.",404);
    await audit(env,user,"event.status","event",id,{status});
    return json({ok:true},200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/lead" && request.method === "POST") {
    const b = await request.json().catch(()=>({}));
    const name=String(b.name||"").trim().slice(0,120), email=String(b.email||"").trim().toLowerCase().slice(0,180);
    if(name.length<2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Enter a name and valid email address.");
    const id=randomId();
    await env.DB.prepare("INSERT INTO leads (id,name,email,organisation,interest,source) VALUES (?,?,?,?,?,?)").bind(id,name,email,String(b.organisation||"").slice(0,180),String(b.interest||"General").slice(0,100),String(b.source||"Raisina Wire website").slice(0,100)).run();
    return json({ok:true,message:"Thanks. Your request has been received."},201,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/leads" && request.method === "GET") {
    const user=await currentUser(request,env);
    if(!allowedRoles(user,["admin"])) return err("Administrator access required.",403);
    const rows=await env.DB.prepare("SELECT * FROM leads ORDER BY created_at DESC LIMIT 500").all();
    return json({leads:rows.results},200,{"cache-control":"no-store"});
  }
  if (url.pathname.startsWith("/api/admin/leads/") && request.method === "PUT") {
    const user=await currentUser(request,env);
    if(!allowedRoles(user,["admin"])) return err("Administrator access required.",403);
    const id=decodeURIComponent(url.pathname.split("/").pop()), b=await request.json().catch(()=>({}));
    const stage=String(b.stage||"New");
    if(!["New","Contacted","Qualified","Demo","Proposal","Won","Lost"].includes(stage)) return err("Invalid lead stage.");
    await env.DB.prepare("UPDATE leads SET stage=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(stage,String(b.notes||"").slice(0,5000),id).run();
    return json({ok:true},200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/members" && request.method === "GET") {
    const user=await currentUser(request,env);
    if(!allowedRoles(user,["admin"])) return err("Administrator access required.",403);
    const rows=await env.DB.prepare("SELECT id,email,display_name AS displayName,role,created_at AS createdAt FROM users WHERE email NOT LIKE 'removed-%@removed.invalid' ORDER BY created_at DESC LIMIT 500").all();
    return json({members:rows.results.map(m=>({...m,isOwner:isOwner(env,{email:m.email,role:"admin"})})),owner:isOwner(env,user),me:user.id},200,{"cache-control":"no-store"});
  }
  // The owner deletes a member: signed out everywhere, never able to sign in again; their stories
  // and bylines stay, as "Former member".
  if (url.pathname.startsWith("/api/admin/members/") && request.method === "DELETE") {
    const user=await currentUser(request,env);
    if(!isOwner(env,user)) return err("Only the owner can delete members.",403);
    const id=decodeURIComponent(url.pathname.split("/").pop());
    const m=await env.DB.prepare("SELECT id,email,display_name FROM users WHERE id=?").bind(id).first();
    if(!m) return err("Member not found.",404);
    if(id===user.id||isOwner(env,{email:m.email,role:"admin"})) return err("The owner's own account cannot be deleted.");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id),
      env.DB.prepare("DELETE FROM push_subscriptions WHERE user_id=?").bind(id),
      env.DB.prepare("UPDATE users SET email=?, display_name='Former member', password_hash='', role='member' WHERE id=?").bind(`removed-${id}@removed.invalid`,id)
    ]);
    await env.DB.prepare("INSERT INTO audit_log (id,actor_id,action,target_type,target_id,details) VALUES (?,?,?,?,?,?)").bind(randomId(),user.id,"member.delete","user",id,JSON.stringify({name:m.display_name})).run();
    return json({ok:true},200,{"cache-control":"no-store"});
  }
  if (url.pathname.startsWith("/api/admin/members/") && request.method === "PUT") {
    const user=await currentUser(request,env);
    if(!allowedRoles(user,["admin"])) return err("Administrator access required.",403);
    const id=decodeURIComponent(url.pathname.split("/").pop()), b=await request.json().catch(()=>({}));
    const role=String(b.role||"member");
    if(!["member","premium","analyst","editor","admin"].includes(role)) return err("Invalid role.");
    if(id===user.id && role!=="admin") return err("You cannot remove your own administrator role.");
    await env.DB.prepare("UPDATE users SET role=? WHERE id=?").bind(role,id).run();
    await env.DB.prepare("INSERT INTO audit_log (id,actor_id,action,target_type,target_id,details) VALUES (?,?,?,?,?,?)").bind(randomId(),user.id,"member.role.update","user",id,JSON.stringify({role})).run();
    return json({ok:true},200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/social-metrics" && request.method === "GET") {
    const user=await currentUser(request,env);
    if(!allowedRoles(user,["admin"])) return err("Administrator access required.",403);
    const rows=await env.DB.prepare("SELECT * FROM social_metrics ORDER BY recorded_at DESC LIMIT 200").all();
    return json({metrics:rows.results,note:"Only connected or manually entered metrics are shown. No fabricated analytics."},200,{"cache-control":"no-store"});
  }
  if (url.pathname === "/api/admin/social-metrics" && request.method === "POST") {
    const user=await currentUser(request,env);
    if(!allowedRoles(user,["admin"])) return err("Administrator access required.",403);
    const b=await request.json().catch(()=>({}));
    const platform=String(b.platform||"").slice(0,50), metric=String(b.metric||"").slice(0,80), value=Number(b.value);
    if(!platform||!metric||!Number.isFinite(value)) return err("Platform, metric and numeric value are required.");
    await env.DB.prepare("INSERT INTO social_metrics (id,platform,metric,value,period,source_note) VALUES (?,?,?,?,?,?)").bind(randomId(),platform,metric,value,String(b.period||"latest").slice(0,50),String(b.sourceNote||"Manual entry").slice(0,180)).run();
    return json({ok:true},201,{"cache-control":"no-store"});
  }

  return err("Not found.",404);
}

const MAX_IMAGE_BYTES = 1_800_000; // D1 stores up to 2 MB per value
function imageMime(b) {
  const at = (i, ...v) => v.every((x, j) => b[i + j] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  if (at(4, 0x66, 0x74, 0x79, 0x70) && at(8, 0x61, 0x76, 0x69, 0x66)) return "image/avif";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  return null;
}
async function serveMedia(request, env, ctx) {
  const cache = caches.default;
  const hit = await cache.match(request);
  if (hit) return hit;
  const id = (new URL(request.url).pathname.split("/").pop() || "").split(".")[0];
  if (!env.DB || !/^[a-f0-9]{8,32}$/.test(id)) return new Response("Not found", { status: 404 });
  await ensureSchema(env);
  const row = await env.DB.prepare("SELECT mime,data FROM images WHERE id=?").bind(id).first();
  if (!row) return new Response("Not found", { status: 404 });
  const res = new Response(new Uint8Array(row.data), { headers: { "content-type": row.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  ctx.waitUntil(cache.put(request, res.clone()));
  return res;
}

// Every minute: alerts for scheduled stories that have just gone live, then the next batch of pushes.
async function scheduled(env) {
  if (!env.DB) return;
  await ensureSchema(env);
  // Once an hour: Raisina TV live reads older than four days go (headlines move on; fixed lines are files).
  if (new Date().getUTCMinutes() === 7) await env.DB.prepare("DELETE FROM tts_audio WHERE voice LIKE 'kokoro:%' AND created_at < datetime('now','-4 days')").run().catch(e => console.log("reads", e.message));
  const { results } = await env.DB.prepare(`SELECT id,slug,title,kind,status,published_at FROM articles WHERE alert_state='pending' AND status='published' AND published_at<=? LIMIT 5`).bind(new Date().toISOString()).all();
  // Each step runs on its own, so one failure can't hold up the others; errors go to the Worker logs.
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.error(`cron ${name} failed:`, e?.stack || e); } };
  await step("scheduled stories", async () => { for (const row of results) await storyAlert(env, null, null, row); });
  await step("daily alerts", () => dailyAlerts(env, env.CRON_TEST_NOW ? new Date(env.CRON_TEST_NOW) : new Date())); // CRON_TEST_NOW: local tests only
  await step("push delivery", () => drainAlerts(env));
  await step("translations", () => mtWarm(env));
  await step("translation cache", () => env.DB.prepare("DELETE FROM mt_cache WHERE created_at < datetime('now','-45 days')").run());
  await step("Raisina TV actions", () => dispatchTv(env));
  // Raisina Wire, the daily magazine: drafted four hours ahead, published at its time.
  await step("magazine", () => magazineStep(env));
  // The Producer Agent (src/agent.js): the owner's sheets, the channels' trends and the lead plan.
  // Off until the owner turns it on, so this is a no-op by default.
  await step("producer agent", () => agentStep(env, env.CRON_TEST_NOW ? Date.parse(env.CRON_TEST_NOW) : Date.now()));
  await step("story photos", () => storyPhotosTick(env));          // (also moved on by readers opening the magazine)
  // Live coverage expires: a coverage with no update for 24 hours ends on its own (its page stays,
  // marked ended). A new update from the desk puts it back on air.
  await step("live expiry", () => env.DB.prepare(`UPDATE live_coverage SET status='ended', ended_at=?, updated_at=? WHERE status='live'
    AND julianday(COALESCE((SELECT MAX(julianday(created_at)) FROM live_updates u WHERE u.coverage_id=live_coverage.id), julianday(started_at), julianday(created_at))) < julianday('now','-1 day')`)
    .bind(new Date().toISOString(), new Date().toISOString()).run());
  // ---- The broadcast control room (src/tvchannel.js and the desks), each step on its own.
  await step("newsreader voice", () => applyVoice(env));
  await step("tv sources", () => refreshSources(env));               // YouTube sources, each at most every ten minutes
  await step("tv headlines", () => videoHeadlines(env));              // one line per new video for "up next"
  await step("bulletin pictures", () => bulletinImages(env));         // free-licence photos for the bulletin
  await step("market brief", () => marketBrief(env));
  await step("bulletin voices", async () => prepareBulletinVoices(env, (await tvState(env, "h")).bulletin));
  await step("brand film", () => seedBrandFilm(env));
  await step("tv links", () => prepareLinks(env));
  await step("headline voices", async () => prepareHeadVoices(env, (await tvState(env, "h")).heads?.items || []));
  await step("avo engine", () => avoStep(env));
  await step("shorts engine", () => shortsStep(env, env.CRON_TEST_NOW ? Date.parse(env.CRON_TEST_NOW) : Date.now()));
  await step("content library", () => libraryPurge(env));
  await step("rundowns", () => rundownHousekeeping(env));
  await step("rundown cues", () => rundownCues(env, (ch, cmd, args) => ctlCommand(env, ch, cmd, args, "Bulletin producer", "rundown")));
  await step("clips", () => clipHousekeeping(env));
  await step("programmes", () => progHousekeeping(env));
  // The wire desk: approved outlets → reports and briefs in English, Hindi and Bengali.
  // New and changed stories announced to Bing and the other IndexNow engines (src/indexnow.js).
  await step("indexnow", () => indexNow(env));
  // The owner's Desk Brief: the draft, the brief at 11, 2, 5, 7 and 9, big stories between.
  await step("desk brief", () => briefStep(env));
  // Share cards for new stories (src/ogcard.js).
  await step("share cards", () => renderCards(env, env.SITE_URL));
  await step("wire desk", () => runWireDesk(env, { onAlert: a => storyAlert(env, null, null, { ...a, status: "published", kind: "article", published_at: new Date().toISOString() }) }));
}
// 9 am and 9 pm India time, every day (unless switched off in the control room).
// The settings row makes each one send exactly once, even if two cron runs overlap.
async function dailyAlerts(env, now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600e3), h = ist.getUTCHours(), m = ist.getUTCMinutes();
  const slot = h === 9 && m < 15 ? "am" : h === 21 && m < 15 ? "pm" : null;
  if (!slot) return null;
  const off = await env.DB.prepare("SELECT value FROM settings WHERE key='daily_alerts'").first();
  if (off?.value === "off") return null;
  const key = `daily:${slot}:${ist.toISOString().slice(0, 10)}`;
  const claim = await env.DB.prepare("INSERT OR IGNORE INTO settings (key,value) VALUES (?,?)").bind(key, now.toISOString()).run();
  if (!claim.meta.changes) return null;
  try { return await sendDaily(env, slot); }
  catch (e) { await env.DB.prepare("DELETE FROM settings WHERE key=?").bind(key).run(); throw e; } // retry next minute
}
async function sendDaily(env, slot) {
  const latest = (await listPublished(env, { limit: 1 }))[0];
  const alert = slot === "am"
    ? { title: "Good morning from Raisina Wire", body: `Markets open at 9:15. Check the market board, the live wire and today’s briefing.${latest ? ` Latest analysis: ${latest.title}` : ""}`, url: "/" }
    : { title: "Tonight on Raisina Wire", body: `Catch up on what happened today: the day’s headlines, markets at the close and live coverage.${latest ? ` Latest analysis: ${latest.title}` : ""}`, url: "/" };
  await createAlert(env, null, { ...alert, body: alert.body.slice(0, 240) });
  return slot;
}

// Always over https: the sign-in cookie is Secure, so a visit over plain http signs nobody in
// (the browser drops the cookie). Plain-http requests go to the same address on https, and
// https answers tell the browser to use https from then on (HSTS; the built files carry the same
// header from public/_headers). Local development (wrangler dev) stays on http.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const HSTS = "max-age=31536000";
async function siteFetch(request, env, ctx) {
  const url = new URL(request.url);
  if (url.protocol === "http:" && !LOCAL_HOST.test(url.hostname)) {
    url.protocol = "https:";
    return Response.redirect(url.toString(), ["GET", "HEAD"].includes(request.method) ? 301 : 308);
  }
  const res = await routeFetch(request, env, ctx);
  if (url.protocol !== "https:" || res.status === 101 || res.webSocket || res.headers.has("strict-transport-security")) return res;
  try { const out = new Response(res.body, res); out.headers.set("strict-transport-security", HSTS); return out; } catch { return res; }
}
export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(scheduled(env)); },
  fetch: siteFetch
};
// Public read-only feeds that every visitor gets the same copy of: kept at the edge for a few
// seconds so a busy page does not hit D1 once per reader. Writers see changes within the TTL.
const EDGE_TTL = { "/api/articles": 20, "/api/home": 20, "/api/tv": 10, "/api/magazine": 30, "/api/live": 15, "/api/media": 30, "/api/writers": 60 };
async function edgeCached(request, url, ctx, run) {
  const ttl = EDGE_TTL[url.pathname];
  if (!ttl || request.method !== "GET" || request.headers.get("authorization")) return run();
  const key = new Request(url.origin + url.pathname + url.search, { method: "GET" });
  const cache = caches.default;
  const hit = await cache.match(key).catch(() => null);
  if (hit) return hit;
  const res = await run();
  if (res.status === 200 && !/no-store/.test(res.headers.get("cache-control") || "")) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set("cache-control", `public, max-age=${ttl}`);
    ctx.waitUntil(cache.put(key, copy).catch(() => {}));
  }
  return res;
}
async function routeFetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/oauth/") || url.pathname.startsWith("/.well-known/oauth-")) { try { await ensureSchema(env); const response=await oauthHandle(request,env); if(response)return response; } catch(e) { return err("OAuth service temporarily unavailable.",503); } }
    if (url.pathname === "/mcp") {
      try { return await api(request,env,ctx); }
      catch (e) { return json({error:"MCP internal error",detail:e.message},500,{"cache-control":"no-store"}); }
    }
    if (url.pathname.startsWith("/api/")) {
      try { return await edgeCached(request, url, ctx, () => api(request,env,ctx)); }
      catch (e) { return json({error:"Internal API error",detail:e.message},500,{"cache-control":"no-store"}); }
    }
    // One public address for search engines: page visits to the workers.dev copy go to SITE_URL.
    if (env.SITE_URL && url.hostname.endsWith(".workers.dev") && ["GET", "HEAD"].includes(request.method)) {
      const target = new URL(url.pathname + url.search, env.SITE_URL);
      if (target.host !== url.host) return Response.redirect(target.toString(), 301);
    }
    try {
      if (url.pathname.startsWith("/media/")) return await serveMedia(request, env, ctx);
      if (url.pathname.startsWith("/clips/")) return await serveClip(request, env, ctx);
      if (url.pathname.startsWith("/og/") && env.DB) { await ensureSchema(env); const r = await ogRoute(url, env); if (r) return r; }
      if (url.pathname === "/robots.txt") return robots(request, env);
      if (url.pathname === "/privacy.html" || url.pathname === "/terms.html") return Response.redirect(new URL(url.pathname.replace(".html", ""), request.url).toString(), 301);
      if (url.pathname === "/sitemap.xml" && env.DB) return await sitemap(request, env, ensureSchema);
      if (url.pathname === "/news-sitemap.xml" && env.DB) return await newsSitemap(request, env, ensureSchema);
      if ((url.pathname === "/feed.xml" || url.pathname === "/rss.xml") && env.DB) return await feed(request, env, ensureSchema);
      if (env.ASSETS && request.method === "GET" && PAGE_PATTERN.test(url.pathname.replace(/^\/(hi|bn)(?=\/|$)/, "") || "/")) return await renderPage(request, env, ensureSchema);
    } catch (e) { /* fall through to the static app */ }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Raisina Wire assets are not built. Run npm run build.", { status: 503 });
}

// The owner: the administrator account of ADMIN_EMAIL only.
function isOwner(env, user) { return !!user && user.role === "admin" && String(user.email || "").trim().toLowerCase() === String(env.ADMIN_EMAIL || "").trim().toLowerCase(); }
const clean = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/* ---------- The Breaking desk (breaking.html, src/breakingdesk.js) ----------
   Every breaking goes out from here (both channels or one), with its log. The live desk: the
   YouTube lives (add one, cut it on air, back to the running order), and the live split: the live
   at 60 and the desk's pointers at 40 (up to 24, in eight sets of three, each set put live or
   taken off; the sets on air take turns on screen). Pointers and the split are kept in settings
   (key tv:livedesk) and sent to each channel's realtime state, so a change is on screen in a second. */
async function deskSettings(env, key, fallback) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first().catch(() => null);
  try { return r ? JSON.parse(r.value) : fallback; } catch { return fallback; }
}
async function putDeskSettings(env, key, v) {
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify(v)).run();
}
async function deskLog(env, row) {
  const log = await deskSettings(env, "tv:breaklog", []);
  log.unshift(row); await putDeskSettings(env, "tv:breaklog", log.slice(0, 300));
}
const LIVE_DESK = { sets: [], every: 10, split: { h: false, v: false } };
async function liveDesk(env) {
  const d = await deskSettings(env, "tv:livedesk", LIVE_DESK);
  return { ...LIVE_DESK, ...d, split: { ...LIVE_DESK.split, ...(d.split || {}) } };
}
// What goes on screen: the sets put live, each of up to three pointers.
const liveSets = d => (d.sets || []).filter(x => x.live).map(x => (x.points || []).map(t => String(t || "").trim()).filter(Boolean).slice(0, 3)).filter(x => x.length);
async function breakingDesk(env) {
  const [desk, log, lives, h, v, bigBreak] = await Promise.all([liveDesk(env), deskSettings(env, "tv:breaklog", []),
    env.DB.prepare("SELECT id, channel, yt_id, title, live_now, on_air, live_video, last_error, last_refresh FROM tv_sources WHERE kind='live' AND active=1 ORDER BY created_at DESC").all().then(r => r.results).catch(() => []),
    chSettings(env, "h"), chSettings(env, "v"), deskSettings(env, "tv:bigbreak", null)]);
  const cur = s => s.breaking && Date.now() - Date.parse(s.breaking.at) < ((s.breaking.total || s.breaking.seconds) + 90) * 1000 ? s.breaking : null;
  return { desk, log, lives, breaking: { h: cur(h), v: cur(v) }, bigBreak };
}
async function saveLiveDesk(env, b, user) {
  const d = await liveDesk(env);
  if (b.sets !== undefined) {
    if (!Array.isArray(b.sets)) throw new Error("Pointers are missing.");
    const sets = b.sets.slice(0, 8).map((x, i) => ({ id: String(x?.id || `s${i + 1}`).slice(0, 20), live: !!x?.live,
      points: (Array.isArray(x?.points) ? x.points : []).slice(0, 3).map(t => String(t || "").replace(/\s+/g, " ").trim().slice(0, 160)) }));
    if (sets.reduce((n, x) => n + x.points.filter(Boolean).length, 0) > 24) throw new Error("At most 24 pointers.");
    d.sets = sets;
  }
  if (b.every !== undefined) d.every = Math.max(6, Math.min(30, Math.round(Number(b.every) || 10)));
  if (b.title !== undefined) d.title = String(b.title || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (b.split) for (const ch of CHANNELS) if (b.split[ch] !== undefined) d.split[ch] = !!b.split[ch];
  await putDeskSettings(env, "tv:livedesk", d);
  const sets = liveSets(d), by = user.display_name || user.email;
  for (const ch of CHANNELS) await ctlCommand(env, ch, "split", d.split[ch] ? { on: true, every: d.every, sets, title: d.title || "" } : { on: false }, by, "split").catch(() => {});
  await audit(env, user, "tv.livedesk", "tv", "", { split: d.split, sets: sets.length });
  clearTvCache();
  return { ok: true, desk: d };
}
