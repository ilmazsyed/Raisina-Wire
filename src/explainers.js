// The Explainer Desk (control room → Explainer Desk): explainers made in the app, without a Claude
// session. The editor gives what the explainer is made from (a script of their own, or text and
// links to work from, pictures and video links) and, each time (CLAUDE.md), which anchor reads the
// Raisina TV intro, whether it is on camera or voice only, and which anchor narrates.
//   1. Storyboard: Gemini's free tier turns it into the video engine's script (video/README.md: Vox
//      style, one sentence a shot) and the anchor's 25-30 second intro (cam, vo, out), using only
//      what the editor gave, under the Editorial Charter. With "use my script word for word" the
//      editor's own sentences are kept and only cut into shots.
//   2. The editor reads and edits every shot and the intro, then sends it to be made.
//   3. The GitHub Action "Raisina explainer render" (.github/workflows/explainer-render.yml) voices
//      it in the narrator's voice (Kokoro), draws it (video/render.mjs), commits the film to the
//      site, waits for it to be live and reports back (PUT /api/admin/explainers/<id>/rendered).
//   4. The film is published in Multimedia, plays on Raisina TV, and the intro joins the channel's
//      intros (DESK_INTROS in src/tv-intros.js): its lines are recorded in the anchor's voice and,
//      when on camera, lip-synced by the existing Actions, as for every intro.
import { geminiJSON, wireReady } from "./wiredesk.js";
import { readArticle } from "./feeds.js";
import { DESK_INTROS } from "./tv-intros.js";
import { ANCHORS, READY } from "./anchors.js";

const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const clean = (v, n = 400) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const J = (v, d) => { try { return JSON.parse(v || ""); } catch { return d; } };
const num = v => { const n = Number(String(v ?? "").replace(/[^\d.\-]/g, "")); return Number.isFinite(n) ? n : 0; };
const slugify = t => String(t).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "explainer";
// A picture or link: an https:// address, or a file on this site (/media/…, /editions/…).
const httpsUrl = v => { const s = clean(v, 1500); return /^https:\/\//i.test(s) || /^\/(?!\/)[\w./-]+$/.test(s) ? s : ""; };

// The scene types the desk writes (a subset of the video engine's, video/README.md).
const TYPES = ["title", "kinetic", "number", "versus", "bars", "timeline", "stats", "list", "quote", "doc", "photo", "map", "outro"];

/* ---------- the anchors the editor chooses from ---------- */
export const deskAnchors = () => READY.map(k => ({ key: k, name: ANCHORS[k].name }));
const anchorOk = k => READY.includes(k);

/* ---------- one scene, made safe for the engine ---------- */
export function cleanScene(s, pictures = []) {
  s = s && typeof s === "object" ? s : {};
  const type = TYPES.includes(s.type) ? s.type : "kinetic";
  const o = { type, say: clean(s.say, 400) };
  if (s.speak) o.speak = clean(s.speak, 400);
  if (s.para) o.para = true;
  for (const k of ["kicker", "title", "sub", "text", "label", "who", "role", "source", "url"]) if (s[k]) o[k] = clean(s[k], k === "text" ? 300 : 160);
  if (Array.isArray(s.hl)) o.hl = s.hl.map(x => clean(x, 60)).filter(Boolean).slice(0, 4);
  if (type === "number") { o.value = num(s.value); if (s.prefix) o.prefix = clean(s.prefix, 12); if (s.suffix) o.suffix = clean(s.suffix, 24); if (s.decimals) o.decimals = Math.max(0, Math.min(3, num(s.decimals))); if (s.inr) o.inr = true; }
  if (type === "versus") for (const k of ["a", "b"]) o[k] = { value: num(s[k]?.value), label: clean(s[k]?.label, 120), ...(s[k]?.prefix ? { prefix: clean(s[k].prefix, 12) } : {}), ...(s[k]?.suffix ? { suffix: clean(s[k].suffix, 24) } : {}) };
  if (type === "bars") o.items = (s.items || []).slice(0, 6).map(i => ({ label: clean(i?.label, 60), value: num(i?.value), ...(i?.display ? { display: clean(i.display, 20) } : {}) })).filter(i => i.label);
  if (type === "timeline") o.items = (s.items || []).slice(0, 6).map(i => ({ when: clean(i?.when, 30), what: clean(i?.what || i?.label, 120) })).filter(i => i.what);
  if (type === "stats") o.items = (s.items || []).slice(0, 4).map(i => ({ value: num(i?.value), label: clean(i?.label, 80), ...(i?.prefix ? { prefix: clean(i.prefix, 12) } : {}), ...(i?.suffix ? { suffix: clean(i.suffix, 20) } : {}) })).filter(i => i.label);
  if (type === "list") o.items = (s.items || []).slice(0, 6).map(i => clean(typeof i === "string" ? i : i?.label || i?.what, 120)).filter(Boolean);
  if (type === "quote" && !o.text) o.text = o.say;
  if (type === "map") { o.view = Array.isArray(s.view) && s.view.length === 4 ? s.view.map(num) : [60, 100, 5, 40]; o.pins = (s.pins || []).slice(0, 6).map(p => ({ lon: num(p?.lon), lat: num(p?.lat), label: clean(p?.label, 40) })).filter(p => p.label); }
  if (type === "photo") {
    const pic = Number.isInteger(s.picture) && pictures[s.picture] ? pictures[s.picture] : httpsUrl(s.src);
    if (pic) { o.src = pic; o.style = ["kenburns", "duotone"].includes(s.style) ? s.style : "kenburns"; } else o.type = "kinetic";
  }
  if (type === "outro") { o.title = o.title || "Raisina Wire"; o.url = "raisinawire.calibrex.org"; }
  return o;
}
const SCENE = { type: "OBJECT", properties: {
  type: { type: "STRING", enum: TYPES }, say: { type: "STRING" }, speak: { type: "STRING" }, para: { type: "BOOLEAN" },
  kicker: { type: "STRING" }, title: { type: "STRING" }, sub: { type: "STRING" }, text: { type: "STRING" }, label: { type: "STRING" }, who: { type: "STRING" }, role: { type: "STRING" }, source: { type: "STRING" },
  hl: { type: "ARRAY", items: { type: "STRING" } }, value: { type: "NUMBER" }, prefix: { type: "STRING" }, suffix: { type: "STRING" },
  a: { type: "OBJECT", properties: { value: { type: "NUMBER" }, label: { type: "STRING" }, prefix: { type: "STRING" }, suffix: { type: "STRING" } } },
  b: { type: "OBJECT", properties: { value: { type: "NUMBER" }, label: { type: "STRING" }, prefix: { type: "STRING" }, suffix: { type: "STRING" } } },
  items: { type: "ARRAY", items: { type: "OBJECT", properties: { label: { type: "STRING" }, value: { type: "NUMBER" }, when: { type: "STRING" }, what: { type: "STRING" }, prefix: { type: "STRING" }, suffix: { type: "STRING" } } } },
  picture: { type: "INTEGER" }, pins: { type: "ARRAY", items: { type: "OBJECT", properties: { lon: { type: "NUMBER" }, lat: { type: "NUMBER" }, label: { type: "STRING" } } } },
  view: { type: "ARRAY", items: { type: "NUMBER" } } }, required: ["type", "say"] };
const BOARD = { type: "OBJECT", properties: { title: { type: "STRING" }, dek: { type: "STRING" }, scenes: { type: "ARRAY", items: SCENE },
  intro: { type: "OBJECT", properties: { cam: { type: "STRING" }, vo: { type: "STRING" }, out: { type: "STRING" } }, required: ["cam", "vo", "out"] } }, required: ["title", "scenes", "intro"] };

const RULES = minutes => `You make explainer films for Raisina Wire, an English-language Indian news site on India, security, diplomacy, geopolitics, markets and energy, in the style of Vox explainers: one narrator, short shots that run into each other.
Write the film as "scenes", one sentence of narration ("say") per scene, 2 to 5 seconds each, about ${Math.round(minutes * 26)} to ${Math.round(minutes * 32)} scenes for a film of about ${minutes} minutes. Set "para": true on the first scene of each new part.
Scene types:
- "title" (first scene): kicker, title, sub.
- "kinetic": big words on screen: "text" (what is shown, "|" breaks a line, default the narration) and "hl" (one or two words to highlight).
- "number": one figure: value, prefix, suffix, label.
- "versus": two figures compared: a and b ({value, label, prefix, suffix}).
- "bars": up to 6 items {label, value}. "stats": up to 4 items {value, label, prefix, suffix}. "timeline": up to 6 items {when, what}. "list": up to 6 short items.
- "quote": a real quotation from the material: text, who, role. "doc": a line from a document or statement: text, source.
- "photo": one of the pictures given, by its number in "picture", with a title.
- "map": pins {lon, lat, label} and view [lon0, lon1, lat0, lat1] (only Europe, Africa, the Middle East and Asia are drawn).
- "outro" (last scene): say a short sign-off.
Rules: use only facts, figures, names and quotations in the material given; never add any. Write numbers as numerals in "say" and, where a number needs it, give "speak" with the same sentence spelt out for the voice (e.g. "₹3,030 crore" → "three thousand and thirty crore rupees"). Plain Indian English, neutral and factual, no clickbait.
Also write "title" (at most 8 words, ending in "explained" where natural) and "dek" (one sentence), and "intro": the Raisina TV anchor's 65 to 80 word introduction in three parts: "cam" (the hook, said on camera, 1 to 2 sentences), "vo" (said over the film's pictures: why it matters, what's coming, 2 to 3 sentences) and "out" (the hand-off, one short sentence such as "Here's the explainer."). The anchor never introduces themself.`;
const VERBATIM = `The editor's own script is given. Keep its sentences word for word, in order: cut it into scenes (one sentence each) and choose each scene's type and on-screen fields. Do not add or remove narration.`;

async function material(b) {
  const parts = [];
  if (b.script) parts.push(`Editor's script:\n${b.script}`);
  if (b.text) parts.push(`Material:\n${b.text}`);
  for (const u of (b.links || []).slice(0, 5)) {
    try { const r = await readArticle(u); if (r.ok) parts.push(`From ${r.site || "a linked report"} ("${r.title}"):\n${r.blocks.map(x => x.x).join("\n")}`); } catch { /* skipped */ }
  }
  if ((b.pictures || []).length) parts.push(`Pictures given (use by number in "picture"):\n${b.pictures.map((p, i) => `${i}: ${p.caption || "(no caption)"}`).join("\n")}`);
  return parts.join("\n\n");
}

export async function storyboard(env, row) {
  const input = J(row.input, {});
  if (!wireReady(env)) throw new Error("Add the GEMINI_API_KEY secret to make storyboards.");
  const text = await material(input);
  if (text.length < 200) throw new Error("Give more to work from: a script, text of at least a few paragraphs, or links.");
  const out = await geminiJSON(env, `${RULES(input.minutes || 2)}${input.verbatim && input.script ? `\n\n${VERBATIM}` : ""}`, text, BOARD, 16384);
  const pics = (input.pictures || []).map(p => p.url);
  const scenes = (out.scenes || []).map(s => cleanScene(s, pics)).filter(s => s.say);
  if (scenes.length < 6) throw new Error("The storyboard came back too short. Try again, or give more material.");
  if (scenes[0].type !== "title") scenes.unshift({ type: "title", kicker: "Explained", title: clean(out.title, 80), say: clean(out.title, 120) });
  if (scenes[scenes.length - 1].type !== "outro") scenes.push({ type: "outro", title: "Raisina Wire", url: "raisinawire.calibrex.org", say: "For more, go to Raisina Wire." });
  return { title: clean(out.title, 90) || row.title, dek: clean(out.dek, 300), scenes, intro: { cam: clean(out.intro?.cam, 400), vo: clean(out.intro?.vo, 600), out: clean(out.intro?.out, 200) } };
}

/* ---------- what the render Action gets ---------- */
// (pictures on this site become full addresses, which the render downloads)
export function engineSpec(row, site = "https://raisinawire.calibrex.org") {
  const a = J(row.anchors, {}), board = J(row.board, {});
  return { slug: row.slug, title: row.title, series: "Explained", style: "vox", formats: ["16x9"], captionChars: 40, alternate: false,
    voice: ANCHORS[a.narrator]?.kokoro || ANCHORS.tara.kokoro, scenes: (board.scenes || []).map(s => cleanScene(s)).map(s => s.src?.startsWith("/") ? { ...s, src: site.replace(/\/$/, "") + s.src } : s) };
}

/* ---------- the intros of desk explainers, for the channel ---------- */
let introsAt = 0;
export async function loadDeskIntros(env, force = false) {
  if (!force && Date.now() - introsAt < 30e3) return DESK_INTROS;
  introsAt = Date.now();
  const { results } = await env.DB.prepare("SELECT video_url, anchors, board, vo_pics FROM explainers WHERE status='published' AND video_url<>''").all().catch(() => ({ results: [] }));
  for (const k of Object.keys(DESK_INTROS)) delete DESK_INTROS[k];
  for (const r of results) {
    const a = J(r.anchors, {}), it = J(r.board, {}).intro || {};
    if (!it.cam || !it.out || !anchorOk(a.intro)) continue;
    DESK_INTROS[r.video_url] = { anchor: a.intro, intro: a.mode === "voice" ? "voice" : "cam", cam: it.cam, vo: it.vo || "", out: it.out, pics: J(r.vo_pics, []) };
  }
  return DESK_INTROS;
}

/* ---------- the desk: /api/admin/explainers ---------- */
const out = r => ({ id: r.id, slug: r.slug, title: r.title, status: r.status, error: r.error, input: J(r.input, {}), anchors: J(r.anchors, {}), board: J(r.board, {}),
  videoUrl: r.video_url, posterUrl: r.poster_url, mediaId: r.media_id, createdBy: r.created_by, createdAt: r.created_at, updatedAt: r.updated_at, renderedAt: r.rendered_at });

export async function handleExplainers(request, env, url, user, { json, err, audit, publishMedia, dispatch }) {
  const parts = url.pathname.split("/").slice(4).map(decodeURIComponent), xid = parts[0] || "", action = parts[1] || "";
  const b = ["GET", "DELETE"].includes(request.method) ? {} : await request.json().catch(() => ({}));
  const row = xid && xid !== "todo" ? await env.DB.prepare("SELECT * FROM explainers WHERE id=?").bind(xid).first() : null;
  const ok = x => json({ ok: true, ...(x || {}) }, 200, { "cache-control": "no-store" });

  // For the render Action: explainers waiting to be made, with the engine's script.
  if (xid === "todo" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM explainers WHERE status IN ('queued','rendering') ORDER BY updated_at LIMIT 3").all();
    return json({ todo: results.map(r => ({ id: r.id, slug: r.slug, title: r.title, spec: engineSpec(r, env.SITE_URL) })) }, 200, { "cache-control": "no-store" });
  }
  if (!xid && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM explainers ORDER BY created_at DESC LIMIT 60").all();
    return json({ explainers: results.map(out), anchors: deskAnchors(), ready: wireReady(env) }, 200, { "cache-control": "no-store" });
  }
  if (!xid && request.method === "POST") {
    // A new explainer: what it is made from, and the editor's three anchor choices.
    const a = { intro: String(b.introAnchor || ""), mode: b.introMode === "voice" ? "voice" : "cam", narrator: String(b.narrator || "") };
    if (!anchorOk(a.intro) || !anchorOk(a.narrator)) return err("Choose who reads the intro, whether it is on camera or voice only, and who narrates.");
    if (b.introMode !== "cam" && b.introMode !== "voice") return err("Choose whether the intro is on camera or voice only.");
    const input = {
      script: String(b.script || "").slice(0, 20000), text: String(b.text || "").slice(0, 30000), verbatim: !!b.verbatim,
      links: (Array.isArray(b.links) ? b.links : String(b.links || "").split(/\s+/)).map(httpsUrl).filter(Boolean).slice(0, 5),
      pictures: (Array.isArray(b.pictures) ? b.pictures : []).map(p => ({ url: httpsUrl(p?.url), caption: clean(p?.caption, 160) })).filter(p => p.url).slice(0, 12),
      videos: (Array.isArray(b.videos) ? b.videos : String(b.videos || "").split(/\s+/)).map(httpsUrl).filter(Boolean).slice(0, 5),
      minutes: Math.max(1, Math.min(4, num(b.minutes) || 2))
    };
    if (!input.script && !input.text && !input.links.length) return err("Give a script, some text, or links to make the explainer from.");
    const title = clean(b.title, 90) || "New explainer", nid = id();
    let slug = `${slugify(title)}-explained`;
    if (await env.DB.prepare("SELECT 1 FROM explainers WHERE slug=?").bind(slug).first()) slug = `${slug}-${nid.slice(0, 4)}`;
    await env.DB.prepare("INSERT INTO explainers (id,slug,title,status,input,anchors,created_by,created_at,updated_at) VALUES (?,?,?,'draft',?,?,?,?,?)")
      .bind(nid, slug, title, JSON.stringify(input), JSON.stringify(a), user.display_name || user.email || "editor", now(), now()).run();
    await audit("explainer.create", "explainer", nid, { title });
    return ok({ id: nid });
  }
  if (!row) return err("Not found.", 404);
  if (request.method === "GET") return json({ explainer: out(row), anchors: deskAnchors(), spec: engineSpec(row, env.SITE_URL) }, 200, { "cache-control": "no-store" });
  if (request.method === "DELETE") {
    if (["rendering"].includes(row.status)) return err("It is being made. Wait for it to finish.");
    await env.DB.prepare("DELETE FROM explainers WHERE id=?").bind(xid).run();
    await audit("explainer.delete", "explainer", xid, {}); await loadDeskIntros(env, true);
    return ok();
  }
  const set = (sql, ...v) => env.DB.prepare(`UPDATE explainers SET ${sql}, updated_at=? WHERE id=?`).bind(...v, now(), xid).run();
  if (action === "storyboard" && request.method === "POST") {
    if (["queued", "rendering"].includes(row.status)) return err("It is already being made.");
    try { const board = await storyboard(env, row); await set("board=?, title=?, status='storyboard', error=''", JSON.stringify(board), board.title || row.title); }
    catch (e) { await set("error=?", String(e.message || e).slice(0, 300)); return err(e.message || "The storyboard failed."); }
    await audit("explainer.storyboard", "explainer", xid, {});
    return ok();
  }
  if (!action && request.method === "PUT") {
    // The editor's edits: the title, the anchors, every shot and the intro.
    if (["queued", "rendering"].includes(row.status)) return err("It is being made. Edit it after it is out.");
    const a = { ...J(row.anchors, {}) };
    if (b.anchors) { if (anchorOk(b.anchors.intro)) a.intro = b.anchors.intro; if (["cam", "voice"].includes(b.anchors.mode)) a.mode = b.anchors.mode; if (anchorOk(b.anchors.narrator)) a.narrator = b.anchors.narrator; }
    const board = { ...J(row.board, {}) };
    if (Array.isArray(b.scenes)) board.scenes = b.scenes.map(s => cleanScene(s)).filter(s => s.say).slice(0, 120);
    if (b.intro) board.intro = { cam: clean(b.intro.cam, 400), vo: clean(b.intro.vo, 600), out: clean(b.intro.out, 200) };
    if (b.dek !== undefined) board.dek = clean(b.dek, 300);
    await set("title=?, anchors=?, board=?", clean(b.title, 90) || row.title, JSON.stringify(a), JSON.stringify(board));
    if (row.status === "published") await loadDeskIntros(env, true);
    return ok();
  }
  if (action === "render" && request.method === "POST") {
    const board = J(row.board, {});
    if (!(board.scenes || []).length) return err("Make the storyboard first.");
    if (!board.intro?.cam || !board.intro?.out) return err("Write the intro (on camera and hand-off) first.");
    await set("status='queued', error=''"); await audit("explainer.render", "explainer", xid, {});
    await dispatch?.().catch(() => {});
    return ok();
  }
  // The render Action: picked up, failed, or made and live on the site.
  if (action === "started" && request.method === "POST") { await set("status='rendering'"); return ok(); }
  if (action === "failed" && request.method === "POST") { await set("status='failed', error=?", clean(b.error, 300) || "the render failed"); return ok(); }
  if (action === "rendered" && request.method === "PUT") {
    const video = String(b.videoUrl || ""), poster = String(b.posterUrl || "");
    if (!/^\/videos\/[\w.-]+\.mp4$/.test(video)) return err("Give the film's address under /videos/.");
    const mediaId = await publishMedia({ title: row.title, description: J(row.board, {}).dek || "", mediaUrl: video, thumbnailUrl: /^\/videos\/[\w.-]+\.(jpg|webp)$/.test(poster) ? poster : "", duration: num(b.seconds) });
    const pics = (Array.isArray(b.voPics) ? b.voPics : []).filter(p => /^\/videos\/[\w.-]+\.(jpg|webp)$/.test(p)).slice(0, 6);
    await set("status='published', video_url=?, poster_url=?, vo_pics=?, media_id=?, rendered_at=?, error=''", video, poster, JSON.stringify(pics), mediaId || "", now());
    await audit("explainer.published", "explainer", xid, { video }); await loadDeskIntros(env, true);
    return ok({ mediaId });
  }
  return err("Not found.", 404);
}
