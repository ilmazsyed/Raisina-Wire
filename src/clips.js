// Video clips in Cloudflare R2 (binding CLIPS; 10 GB free). Clips are uploaded from the browser in
// parts (any size), or copied once from a Google Drive link. They are served from /clips/<key>
// with byte ranges (players seek). Clips not marked "keep" are deleted after CLIP_RETENTION_DAYS
// (default 30) without use, so storage stays inside the free 10 GB. MP4 (H.264) plays everywhere.
import { driveId } from "./tvchannel.js";
import { adClips } from "./ads.js";

const PART = 20 * 1024 * 1024;   // upload part size (R2 needs at least 5 MB except the last)
const now = () => new Date().toISOString();
const ready = env => Boolean(env.CLIPS);
// Each video clip's picture for the lists (its first frame, a small JPEG) is kept beside it:
// clips/<day>/<id>.mp4 → clips/<day>/<id>.jpg. The browser that first lists the clip makes it
// (src/clipthumb.js) and sends it here; after that every list shows it at once.
export const thumbKey = k => String(k).replace(/\.\w+$/, "") + ".jpg";
const dropThumb = (env, key) => env.CLIPS.delete(thumbKey(key)).catch(() => {});

// Served from Cloudflare's cache near the viewer once anyone has played it (whole clips up to 300 MB;
// the cache answers byte ranges itself), so a byte starts at once instead of waiting on storage.
const EDGE_MAX = 300 * 1024 * 1024, caching = new Set();
export async function serveClip(request, env, ctx) {
  if (!ready(env)) return new Response("Clips are not set up", { status: 404 });
  const u = new URL(request.url), key = decodeURIComponent(u.pathname.slice(1));   // "clips/…"
  if (!/^clips\/[\w./-]+$/.test(key) || key.includes("..")) return new Response("Not found", { status: 404 });
  const range = request.headers.get("range");
  // (v2: the cached copy carries only whole-file headers; the first copies could carry a range's)
  const cache = typeof caches !== "undefined" ? caches.default : null, ck = new Request(`${u.origin}/${key}?c=2`);
  if (cache && request.method === "GET") {
    const hit = await cache.match(range ? new Request(ck, { headers: { range } }) : ck).catch(() => null);
    if (hit) return hit;
  }
  // (a range past the end makes R2 throw: answer 416 with the size, as a player expects)
  let obj;
  try { obj = await env.CLIPS.get(key, range ? { range: request.headers } : {}); }
  catch {
    const head = await env.CLIPS.head(key).catch(() => null);
    if (!head) return new Response("Not found", { status: 404 });
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${head.size}`, "accept-ranges": "bytes" } });
  }
  if (!obj) return new Response("Not found", { status: 404 });
  const h = new Headers({ "content-type": obj.httpMetadata?.contentType || "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=86400", etag: obj.httpEtag });
  // (the whole clip into the cache, in the background, for the next viewer and the next range)
  if (cache && ctx && request.method === "GET" && obj.size <= EDGE_MAX && !caching.has(key)) {
    caching.add(key);
    ctx.waitUntil((async () => {
      const full = await env.CLIPS.get(key); if (!full) return;
      const hh = new Headers(h); hh.delete("content-range"); hh.set("content-length", String(full.size)); hh.set("cache-control", "public, max-age=2592000, immutable");
      await cache.put(ck, new Response(full.body, { headers: hh }));
    })().catch(() => {}).finally(() => setTimeout(() => caching.delete(key), 60e3)));
  }
  if (range && obj.range) {
    // (the bytes sent, worked out from the request's own Range header and the file's size, so the
    //  header always names them correctly: "bytes=a-b", "bytes=a-" and "bytes=-N", the last N)
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [], size = obj.size, r = obj.range || {};
    let offset, end;
    if (m[1] === "" && m[2]) { const n = Math.min(size, +m[2]); offset = size - n; end = size - 1; }
    else if (m[1] !== undefined && m[1] !== "") { offset = +m[1]; end = m[2] ? Math.min(+m[2], size - 1) : size - 1; }
    else { offset = Number(r.offset) || 0; end = Number.isFinite(r.length) ? offset + r.length - 1 : size - 1; }
    const length = end - offset + 1;
    h.set("content-range", `bytes ${offset}-${offset + length - 1}/${obj.size}`); h.set("content-length", String(length));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set("content-length", String(obj.size));
  return new Response(obj.body, { headers: h });
}

// /api/admin/clips…
export async function handleClips(request, env, url, user, { json, err, audit }) {
  if (!ready(env)) return err("Clip storage (Cloudflare R2) is not set up yet. Create the bucket “rashtrix-clips” and deploy again (see the README).", 503);
  const [, , , , id, sub, n] = url.pathname.split("/").map(decodeURIComponent);   // /api/admin/clips/:id/:sub/:n
  const m = request.method, ok = (x = {}) => json({ ok: true, ...x }, 200, { "cache-control": "no-store" });
  if (!id && m === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM clips ORDER BY created_at DESC LIMIT 300").all();
    const used = results.reduce((a, c) => a + (c.bytes || 0), 0);
    return json({ clips: results.map(c => ({ ...c, url: `/${c.r2_key}`, ...(/^video\//.test(c.mime || "") ? { thumb: `/${thumbKey(c.r2_key)}` } : {}) })), usedBytes: used, retentionDays: Number(env.CLIP_RETENTION_DAYS || 30) }, 200, { "cache-control": "no-store" });
  }
  if (!id && m === "POST") {   // start an upload: { title, filename, size, mime, duration }
    const b = await request.json().catch(() => ({}));
    // (videos, and audio for the AVO phone-ins)
    const AUDIO = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/wav": "wav", "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/webm": "weba" };
    const mime = /^video\/(mp4|quicktime|webm)$/.test(b.mime || "") || AUDIO[b.mime] ? (b.mime === "audio/mp3" ? "audio/mpeg" : b.mime) : "video/mp4";
    const key = `clips/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${AUDIO[mime] || (mime === "video/webm" ? "webm" : "mp4")}`;
    const up = await env.CLIPS.createMultipartUpload(key, { httpMetadata: { contentType: mime } });
    const cid = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO clips (id,title,r2_key,mime,bytes,duration,source,status,upload_id,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(cid, String(b.title || b.filename || "Clip").slice(0, 160), key, mime, Number(b.size) || 0, Number(b.duration) || 0, "upload", "uploading", up.uploadId, user.id).run();
    return ok({ id: cid, partSize: PART });
  }
  // By hand: every clip older than `hours` (24) goes from storage, except those an AVO story still on
  // air (ready, paused or being made, from the last day) uses as a video or a byte.
  if (id === "cleanup" && m === "POST") {
    const b = await request.json().catch(() => ({})), hours = Math.max(1, Math.min(24 * 90, Number(b.hours) || 24));
    const since = new Date(Date.now() - 24 * 3600e3).toISOString(), cut = new Date(Date.now() - hours * 3600e3).toISOString().replace("T", " ").slice(0, 19);
    const used = new Set(), { results: avo } = await env.DB.prepare("SELECT videos, bytes FROM avo_stories WHERE status IN ('ready','off','new') AND published_at>=?").bind(since).all().catch(() => ({ results: [] }));
    const arr = t => { try { const x = JSON.parse(t || "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };
    for (const r of avo) for (const v of [...arr(r.videos), ...arr(r.bytes)]) { const u = typeof v === "string" ? v : v?.url || ""; if (/^\/clips\//.test(u)) used.add(u.slice(1)); }
    // (and every clip an ad in the Ad library uses)
    for (const k of await adClips(env)) used.add(k);
    const { results: old } = await env.DB.prepare("SELECT id, r2_key, bytes, status, upload_id FROM clips WHERE created_at < ? OR (created_at LIKE '%T%' AND created_at < ?)").bind(cut, cut.replace(" ", "T")).all();
    let n = 0, freed = 0, spared = 0;
    for (const x of old) {
      if (used.has(x.r2_key)) { spared++; continue; }
      if (x.status !== "ready" && x.upload_id) await env.CLIPS.resumeMultipartUpload(x.r2_key, x.upload_id).abort().catch(() => {});
      await env.CLIPS.delete(x.r2_key).catch(() => {}); await dropThumb(env, x.r2_key); await env.DB.prepare("DELETE FROM clips WHERE id=?").bind(x.id).run(); n++; if (x.status === "ready") freed += x.bytes || 0;
    }
    await audit("clip.cleanup", "clip", "", { hours, deleted: n, freed });
    return ok({ deleted: n, freedBytes: freed, spared });
  }
  // A clip replaced by its light copy (made in the browser, src/lightclip.js): every AVO story,
  // rundown item and ad that uses it moves to the copy, and the heavy original goes.
  if (id === "swap" && m === "POST") {
    const b = await request.json().catch(() => ({})), from = String(b.from || ""), to = String(b.to || "");
    if (!/^\/clips\/[\w./-]+$/.test(from) || !/^\/clips\/[\w./-]+$/.test(to) || from.includes("..") || to.includes("..") || from === to) return err("Two clip addresses are needed.");
    if (!(await env.DB.prepare("SELECT 1 FROM clips WHERE r2_key=? AND status='ready'").bind(to.slice(1)).first())) return err("The light copy is not in the clip store.");
    // (instr, not LIKE: D1 refuses a LIKE pattern over 50 characters, and a clip's address with
    //  its date and id is about 60, so "Make them play" failed with "Internal API error")
    const r1 = await env.DB.prepare("UPDATE avo_stories SET videos=REPLACE(videos,?,?), bytes=REPLACE(bytes,?,?) WHERE instr(videos,?)>0 OR instr(bytes,?)>0").bind(from, to, from, to, from, from).run();
    const r2 = await env.DB.prepare("UPDATE rundown_items SET data=REPLACE(data,?,?) WHERE instr(data,?)>0").bind(from, to, from).run().catch(() => ({ meta: {} }));
    const r3 = await env.DB.prepare("UPDATE tv_ads SET url=? WHERE url=?").bind(to, from).run().catch(() => ({ meta: {} }));
    await env.DB.prepare("UPDATE clips SET keep=1 WHERE r2_key=?").bind(to.slice(1)).run();
    const old = await env.DB.prepare("SELECT id FROM clips WHERE r2_key=?").bind(from.slice(1)).first();
    if (old) { await env.CLIPS.delete(from.slice(1)).catch(() => {}); await dropThumb(env, from.slice(1)); await env.DB.prepare("DELETE FROM clips WHERE id=?").bind(old.id).run(); }
    await audit("clip.lighten", "clip", old?.id || "", { from, to });
    return ok({ stories: r1.meta?.changes || 0, items: r2.meta?.changes || 0, ads: r3.meta?.changes || 0 });
  }
  const c = await env.DB.prepare("SELECT * FROM clips WHERE id=?").bind(id).first();
  if (!c && id !== "drive") return err("Clip not found.", 404);
  if (sub === "part" && m === "PUT") {   // one part of the file
    const up = env.CLIPS.resumeMultipartUpload(c.r2_key, c.upload_id);
    const part = await up.uploadPart(Number(n), request.body);
    return ok({ part: { partNumber: part.partNumber, etag: part.etag } });
  }
  if (sub === "complete" && m === "POST") {
    const b = await request.json().catch(() => ({}));
    const up = env.CLIPS.resumeMultipartUpload(c.r2_key, c.upload_id);
    const obj = await up.complete((b.parts || []).map(p => ({ partNumber: Number(p.partNumber), etag: String(p.etag) })));
    await env.DB.prepare("UPDATE clips SET status='ready', upload_id=NULL, bytes=? WHERE id=?").bind(obj.size, id).run();
    await audit("clip.upload", "clip", id, { bytes: obj.size });
    return ok({ url: `/${c.r2_key}` });
  }
  if (sub === "abort" && m === "POST") { try { await env.CLIPS.resumeMultipartUpload(c.r2_key, c.upload_id).abort(); } catch { /* gone */ } await env.DB.prepare("DELETE FROM clips WHERE id=?").bind(id).run(); return ok(); }
  if (id === "drive" && m === "POST") {   // copy a Drive video once into R2
    const b = await request.json().catch(() => ({}));
    const did = driveId(b.url); if (!did) return err("Paste a Google Drive share link (shared as “Anyone with the link”).");
    const r = await fetch(`https://drive.usercontent.google.com/download?id=${did}&export=download&confirm=t`, { redirect: "follow" });
    const type = r.headers.get("content-type") || "", len = Number(r.headers.get("content-length") || 0);
    if (!r.ok || type.startsWith("text/html")) return err("Drive did not hand over the file. Check it is shared as “Anyone with the link”, and that it is a video.");
    if (!len) return err("Drive did not say how big the file is, so it cannot be copied in one go. Download it and upload it here instead.");
    const key = `clips/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.mp4`;
    const { readable, writable } = new FixedLengthStream(len);
    const put = env.CLIPS.put(key, readable, { httpMetadata: { contentType: /video\//.test(type) ? type : "video/mp4" } });
    await r.body.pipeTo(writable); await put;
    const cid = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO clips (id,title,r2_key,mime,bytes,source,status,created_by) VALUES (?,?,?,?,?,?,?,?)").bind(cid, String(b.title || "Drive clip").slice(0, 160), key, "video/mp4", len, String(b.url).slice(0, 500), "ready", user.id).run();
    await audit("clip.drive", "clip", cid, { bytes: len });
    return ok({ id: cid, url: `/${key}` });
  }
  if (!sub && m === "PUT") { const b = await request.json().catch(() => ({})); await env.DB.prepare("UPDATE clips SET title=?, keep=?, duration=? WHERE id=?").bind(String(b.title ?? c.title).slice(0, 160), b.keep === undefined ? c.keep : b.keep ? 1 : 0, b.duration ?? c.duration, id).run(); return ok(); }
  // The clip's first frame, made in the browser: a JPEG of at most 400 KB.
  if (sub === "thumb" && m === "PUT") {
    if (!/^video\//.test(c.mime || "")) return err("Only a video has a picture.");
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 400 * 1024) return err("The picture must be a JPEG of at most 400 KB.");
    const b = new Uint8Array(buf, 0, 3); if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return err("The picture must be a JPEG.");
    await env.CLIPS.put(thumbKey(c.r2_key), buf, { httpMetadata: { contentType: "image/jpeg" } });
    return ok({ thumb: `/${thumbKey(c.r2_key)}` });
  }
  if (!sub && m === "DELETE") { await dropThumb(env, c.r2_key); await env.CLIPS.delete(c.r2_key); await env.DB.prepare("DELETE FROM clips WHERE id=?").bind(id).run(); await audit("clip.delete", "clip", id, {}); return ok(); }
  return err("Not found.", 404);
}

// Cron, once a day: old unused clips go (and uploads abandoned for a day).
export async function clipHousekeeping(env) {
  if (!ready(env)) return null;
  const k = await env.DB.prepare("SELECT value FROM settings WHERE key='clips_day'").first(), today = now().slice(0, 10);
  if (k?.value === today) return null;
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES ('clips_day',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(today).run();
  const days = Number(env.CLIP_RETENTION_DAYS || 30), cut = new Date(Date.now() - days * 864e5).toISOString();
  const { results } = await env.DB.prepare("SELECT id,r2_key,upload_id,status FROM clips WHERE keep=0 AND ((COALESCE(last_used_at,created_at) < ?) OR (status='uploading' AND created_at < ?)) LIMIT 200").bind(cut.replace("T", " ").slice(0, 19), new Date(Date.now() - 864e5).toISOString().replace("T", " ").slice(0, 19)).all();
  for (const c of results) {
    try { if (c.status === "uploading" && c.upload_id) await env.CLIPS.resumeMultipartUpload(c.r2_key, c.upload_id).abort(); else { await env.CLIPS.delete(c.r2_key); await dropThumb(env, c.r2_key); } } catch { /* already gone */ }
    await env.DB.prepare("DELETE FROM clips WHERE id=?").bind(c.id).run();
  }
  return { deleted: results.length };
}
export const markClipUsed = (env, url) => env.DB.prepare("UPDATE clips SET last_used_at=? WHERE r2_key=?").bind(now(), decodeURIComponent(String(url).replace(/^\//, ""))).run().catch(() => {});
