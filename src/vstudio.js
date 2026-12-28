// The Video Studio's server side (vstudio.html, src/vstudiodesk.js; the film is drawn by src/vsfilm.js).
//   GET    /api/admin/vstudio                  the list
//   POST   /api/admin/vstudio                  {title, template, lang}: a new project
//   GET    /api/admin/vstudio/<id>             one project
//   PUT    /api/admin/vstudio/<id>             edits. Any change to what the film says or shows takes the approval back
//   DELETE /api/admin/vstudio/<id>
//   POST   /api/admin/vstudio/<id>/board       the free model writes the storyboard from the timed script
//   POST   /api/admin/vstudio/<id>/subs        {to}: subtitles in a second language, one for each line
//   POST   /api/admin/vstudio/<id>/listen      a piece of the voiceover (WAV): its words, as a first draft of a script
//   POST   /api/admin/vstudio/<id>/approve     {facts, rights}: an editor has checked both; only then is the film made
//   POST   /api/admin/vstudio/<id>/film        {url, secs, shape}: a finished film (tall is 9:16, wide 16:9), saved in the clip store
// The film itself is made in the editor's browser (src/vsfile.js): nothing is rendered here.
import { geminiJSON, wireReady } from "./wiredesk.js";
import { cleanBoard } from "./vsboard.js";
import { SCENES, PROPS } from "./vsfilm.js";

const TEMPLATES = ["explainer", "interview"], LANGS = { bn: "Bengali", hi: "Hindi", en: "English" };
const clean = (v, n = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const j = (v, d) => { try { return JSON.parse(v || ""); } catch { return d; } };
const now = () => new Date().toISOString(), unit = v => Math.max(0, Math.min(1, Number(v) || 0)), sec = v => Math.max(0, Math.min(3600, Number(v) || 0));
const list = (a, n, f) => (Array.isArray(a) ? a : []).slice(0, n).map(f).filter(Boolean);
const fileUrl = u => /^\/(clips|media)\/[\w./-]+$/.test(String(u || "")) && !String(u).includes("..") ? String(u) : "";

// A project as the desk sends it, made safe.
export function cleanProject(d, template) {
  d = d && typeof d === "object" ? d : {};
  const o = { audio: fileUrl(d.audio?.url) ? { url: fileUrl(d.audio.url), secs: sec(d.audio.secs), name: clean(d.audio.name, 160) } : null, script: String(d.script || "").slice(0, 30000) };
  o.photos = list(d.photos, 40, p => fileUrl(p?.url) && { url: fileUrl(p.url), caption: clean(p.caption, 90), person: clean(p.person, 60), role: clean(p.role, 80), credit: clean(p.credit, 120), file: !!p.file,
    ...(Array.isArray(p.focus) ? { focus: [unit(p.focus[0]), unit(p.focus[1])] } : {}), ...(Array.isArray(p.cut) && p.cut.length > 2 ? { cut: p.cut.slice(0, 160).map(q => [+unit(q?.[0]).toFixed(4), +unit(q?.[1]).toFixed(4)]) } : {}) });
  o.speakers = template === "interview" ? list(d.speakers, 2, s => ({ name: clean(s?.name, 60), role: clean(s?.role, 80), ...(Number.isInteger(s?.photo) && o.photos[s.photo] ? { photo: s.photo } : {}) })) : [];
  o.lines = list(d.lines, 400, l => clean(l?.text, 900) && { text: clean(l.text, 900), who: clean(l.who, 60), sub: clean(l.sub, 400), s: sec(l.s), e: sec(l.e), words: list(l.words, 200, w => Array.isArray(w) && [clean(w[0], 80), sec(w[1]), sec(w[2])]) });
  o.scenes = cleanBoard(d.scenes, { lines: o.lines, photos: o.photos, title: d.title });
  return o;
}
const row = (r, full = true) => ({ id: r.id, title: r.title, template: r.template, lang: r.lang, status: r.status, secs: r.secs, film: r.film, filmWide: r.film_wide, approvedBy: r.approved_by, approvedAt: r.approved_at, createdBy: r.created_by, createdAt: r.created_at, updatedAt: r.updated_at, ...(full ? { data: j(r.data, {}) } : {}) });
// What the film says and shows: changed, the approval no longer holds.
const content = (title, d) => JSON.stringify([title, d.audio?.url, d.lines, d.scenes, d.speakers, (d.photos || []).map(p => ({ ...p, credit: "" }))]);

/* ---------- the storyboard, by the free model ---------- */
const S = { type: "STRING" }, N = { type: "NUMBER" }, I = { type: "INTEGER" }, B = { type: "BOOLEAN" };
const side = { type: "OBJECT", properties: { label: S, photo: I } };
const SCHEMA = { type: "OBJECT", required: ["scenes"], properties: { scenes: { type: "ARRAY", items: { type: "OBJECT", required: ["t", "line"], properties: {
  t: { type: "STRING", enum: Object.keys(SCENES) }, line: I, head: S, sub: S, kicker: S, who: S, role: S, stamp: S, photo: I, photos: { type: "ARRAY", items: I }, value: N, prefix: S, suffix: S, year: B, a: side, b: side, prop: { type: "STRING", enum: Object.keys(PROPS) },
  items: { type: "ARRAY", items: { type: "OBJECT", properties: { text: S, ok: B, when: S, what: S } } }, options: { type: "ARRAY", items: S }, places: { type: "ARRAY", items: { type: "OBJECT", properties: { name: S, lat: N, lon: N } } } } } } } };
const SYSTEM = lang => `You are the graphics director of a news channel. You are given the narration of a short video, line by line, with the time each line is spoken. Choose what is on screen: a list of scenes in a cut-paper, Vox-like style.
Rules, in order:
1. Facts only from the narration. Never add a name, number, date, place, quote or claim it does not contain. Numbers exactly as spoken. If you are not certain of a place's latitude and longitude, do not use a map.
2. All on-screen words are in ${lang}, very short: "head" at most 6 words, "sub" at most 5, labels at most 3. Use the words the narrator says, so each label appears as it is spoken.
3. A new scene every 2.5 to 6 seconds. "line" is the number of the line it starts on; a line longer than 6 seconds gets two or three scenes. The first scene is a "title" on line 0 with a strong headline of at most 7 words.
4. Never the same kind of scene twice in a row, and "words" for at most a third of them. Pick the kind that shows the sentence best:
${Object.entries(SCENES).filter(([k]) => k !== "talk").map(([k, [name, needs]]) => ` - ${k}: ${name}${needs ? ` (${needs})` : ""}`).join("\n")}
   object props: ${Object.keys(PROPS).join(", ")}. "checks" items take ok true or false. "timeline" items take when and what. "stamp" is one or two words printed across a document (cancelled, rejected…), only when the narration says so.
5. Photographs are given by number with their captions: use each at least once where it fits what is being said, and never where it would suggest something the caption does not say. A photo of a named person goes in a "person" scene.
6. Be fair and exact: never show anyone as guilty, arrested or dead unless the narration says it has happened; no handcuffs or weapons beside a named person.`;
async function writeBoard(env, r) {
  if (!wireReady(env)) throw new Error("The Gemini key is not set. Use the storyboard made by rule.");
  const d = j(r.data, {}); if (!d.lines?.length) throw new Error("Match the voice to the script first.");
  const talk = r.template === "interview" ? `\nThis is an interview between ${d.speakers.map(s => `${s.name}${s.role ? ` (${s.role})` : ""}`).join(" and ")}. Most of it stays on the kind "talk" (the two speakers). Start with "talk" instead of "title". Bring in another kind only where a figure, a place, a list or a photograph helps, for one line, then return to "talk".` : "";
  const out = await geminiJSON(env, SYSTEM(LANGS[r.lang]) + talk, `Headline: ${r.title}\n\nPhotographs:\n${d.photos.map((p, i) => `${i}. ${p.person ? `${p.person}${p.role ? `, ${p.role}` : ""}` : p.caption || "(no caption)"}${p.file ? " [file photo]" : ""}`).join("\n") || "none"}\n\nNarration:\n${d.lines.map((l, i) => `${i}. [${l.s.toFixed(1)}-${l.e.toFixed(1)} s]${l.who ? ` ${l.who}:` : ""} ${l.text}`).join("\n")}`, SCHEMA, 16384);
  const scenes = cleanBoard(out.scenes, { ...d, title: r.title }); if (scenes.length < 2) throw new Error("The storyboard came back empty. Use the one made by rule, or try again.");
  return scenes;
}

export async function handleVideoStudio(request, env, url, user, { json, err, audit }) {
  const [, , , , id, sub] = url.pathname.split("/").map(decodeURIComponent), m = request.method, ok = x => json({ ok: true, ...x }, 200, { "cache-control": "no-store" });
  const body = () => request.json().catch(() => ({})), me = user.display_name || user.email || "";
  try {
    if (!id && m === "GET") { const { results } = await env.DB.prepare("SELECT id,title,template,lang,status,secs,film,film_wide,approved_by,approved_at,created_by,created_at,updated_at FROM vstudio ORDER BY updated_at DESC LIMIT 200").all(); return ok({ projects: results.map(r => row(r, false)), writer: wireReady(env), listener: !!env.AI }); }
    if (!id && m === "POST") { const b = await body(), n = crypto.randomUUID(); await env.DB.prepare("INSERT INTO vstudio (id,title,template,lang,created_by) VALUES (?,?,?,?,?)").bind(n, clean(b.title, 160) || "Untitled", TEMPLATES.includes(b.template) ? b.template : "explainer", LANGS[b.lang] ? b.lang : "bn", me).run(); await audit(env, user, "vstudio.new", "vstudio", n, {}); return ok({ id: n }); }
    const r = await env.DB.prepare("SELECT * FROM vstudio WHERE id=?").bind(id || "").first(); if (!r) return err("Not found.", 404);
    if (!sub && m === "GET") return ok({ project: row(r) });
    if (!sub && m === "DELETE") { await env.DB.prepare("DELETE FROM vstudio WHERE id=?").bind(id).run(); await audit(env, user, "vstudio.delete", "vstudio", id, { title: r.title }); return ok({}); }
    if (!sub && m === "PUT") {
      const b = await body(), t = TEMPLATES.includes(b.template) ? b.template : r.template, title = clean(b.title ?? r.title, 160) || "Untitled", d = cleanProject({ ...b.data, title }, t), text = JSON.stringify(d);
      if (text.length > 900_000) return err("This project is too large to save. Use a shorter voiceover.", 413);
      const same = content(title, d) === content(r.title, j(r.data, {})) && t === r.template;
      await env.DB.prepare("UPDATE vstudio SET title=?, template=?, lang=?, data=?, secs=?, status=?, approved_by=?, approved_at=?, updated_at=? WHERE id=?").bind(title, t, LANGS[b.lang] ? b.lang : r.lang, text, d.audio?.secs || 0, same ? r.status : "draft", same ? r.approved_by : "", same ? r.approved_at : null, now(), id).run();
      return ok({ project: row(await env.DB.prepare("SELECT * FROM vstudio WHERE id=?").bind(id).first()) });
    }
    if (sub === "board" && m === "POST") return ok({ scenes: await writeBoard(env, r) });
    if (sub === "subs" && m === "POST") {
      if (!wireReady(env)) return err("The Gemini key is not set, so subtitles cannot be written.");
      const b = await body(), to = LANGS[b.to] || "English", L = j(r.data, {}).lines || []; if (!L.length) return err("Match the voice to the script first.");
      const out = await geminiJSON(env, `Translate each numbered line of a news video into plain ${to} subtitles. Keep names, numbers and meaning exactly; add nothing. Return one string for each line, in the same order.`, L.map((l, i) => `${i + 1}. ${l.text}`).join("\n"), { type: "OBJECT", required: ["lines"], properties: { lines: { type: "ARRAY", items: S } } }, 16384);
      if (out.lines?.length !== L.length) return err("The subtitles did not match the lines. Try again."); return ok({ subs: out.lines.map(x => clean(String(x).replace(/^\d+[.)]\s*/, ""), 400)) });
    }
    if (sub === "listen" && m === "POST") {
      if (!env.AI) return err("Speech recognition is not set up on this app."); const buf = new Uint8Array(await request.arrayBuffer()); if (buf.length < 2000 || buf.length > 3e6) return err("Send a piece of at most 30 seconds.");
      let s = ""; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768));
      const out = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: btoa(s), language: r.lang, vad_filter: true }); return ok({ text: clean(out?.text, 4000) });
    }
    if (sub === "approve" && m === "POST") {
      const b = await body(), d = j(r.data, {}); if (!d.audio || !d.lines?.length || !d.scenes?.length) return err("The voiceover, its timing and the storyboard are needed first.");
      if (!b.facts || !b.rights) return err("Tick both: the facts are checked, and the photographs may be used.");
      const bare = (d.photos || []).findIndex(p => !p.credit); if (bare >= 0) return err(`Say whose photograph number ${bare + 1} is. Every photograph needs its credit.`);
      await env.DB.prepare("UPDATE vstudio SET status='approved', approved_by=?, approved_at=?, updated_at=? WHERE id=?").bind(me, now(), now(), id).run(); await audit(env, user, "vstudio.approve", "vstudio", id, { title: r.title }); return ok({ project: row(await env.DB.prepare("SELECT * FROM vstudio WHERE id=?").bind(id).first()) });
    }
    if (sub === "film" && m === "POST") { const b = await body(), u = fileUrl(b.url); if (!u) return err("The film is not in the clip store."); if (r.status === "draft") return err("Approve the film first."); await env.DB.prepare(`UPDATE vstudio SET status='made', ${b.shape === "wide" ? "film_wide" : "film"}=?, secs=?, updated_at=? WHERE id=?`).bind(u, sec(b.secs), now(), id).run(); await audit(env, user, "vstudio.film", "vstudio", id, { title: r.title }); return ok({}); }
    return err("Not found.", 404);
  } catch (e) { return err(e.message || String(e)); }
}
