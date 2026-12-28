// A Facebook live (or video), relayed so the broadcast output can play it with its sound.
//
// Facebook's player never plays sound without a tap inside it: its page forbids autoplay for itself
// (Permissions-Policy: autoplay=()) and keeps the video muted even with "mute=0" and a browser that
// allows sound without a tap (OBS, vMix). The broadcast output has no one to tap it, so a Facebook
// live went on air silent. Facebook's public embed page names the video's own stream (a DASH
// manifest for a live, an MP4 file otherwise), whose access key is in its path; that stream allows
// only www.facebook.com to read it, so it is relayed here and the output plays it in its own player.
//
//   GET /api/tv/fb/stream?u=<Facebook video link> -> { kind: "dash" | "mp4", url: "/api/tv/fbcdn/..." }
//   GET /api/tv/fbcdn/<host>/<path>               -> the stream's manifest or segment, from Facebook's CDN

const FB_LINK = /^https:\/\/(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.watch)\/\S+$/i;
const CDN_HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.fbcdn\.net$/;
const MEDIA = /\.(?:mpd|m4v|m4a|mp4)$/i;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const jsonRes = (data, status = 200, cache = "no-store") => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache } });

// The relay's address for a stream address on Facebook's CDN.
export function relayPath(src) {
  let u; try { u = new URL(src); } catch { return null; }
  if (u.protocol !== "https:" || !CDN_HOST.test(u.hostname) || !MEDIA.test(u.pathname)) return null;
  return `/api/tv/fbcdn/${u.hostname}${u.pathname}${u.search}`;
}

// The stream Facebook's embed page names for this video: the HD one if there is one.
export function streamFromEmbed(html) {
  const pick = k => { const m = String(html).match(new RegExp(`"${k}":"((?:[^"\\\\]|\\\\.)*)"`)); if (!m) return null; try { return JSON.parse(`"${m[1]}"`); } catch { return null; } };
  const src = pick("hd_src") || pick("sd_src");
  if (!src) return null;
  const url = relayPath(src); if (!url) return null;
  return { kind: /\.mpd$/i.test(new URL(src).pathname) ? "dash" : "mp4", url };
}

export async function fbStreamRoute(request, url) {
  const link = String(url.searchParams.get("u") || "").trim();
  if (!FB_LINK.test(link) || link.length > 700) return jsonRes({ error: "Not a Facebook video link." }, 400);
  // (kept a minute at the edge: the address carries a key that lasts longer, and a live's manifest
  //  is read afresh through the relay)
  const cache = typeof caches !== "undefined" ? caches.default : null, key = new Request(`https://fbstream.cache/${encodeURIComponent(link)}`);
  const hit = cache && await cache.match(key).catch(() => null); if (hit) return hit;
  const embed = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(link)}&show_text=false&width=1280`;
  let html = "";
  try { const r = await fetch(embed, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9", accept: "text/html" } }); if (r.ok) html = await r.text(); } catch { /* none */ }
  const s = streamFromEmbed(html);
  if (!s) return jsonRes({ error: "Facebook did not give this video's stream." }, 502);
  const res = jsonRes(s, 200, "public, max-age=60");
  if (cache) await cache.put(key, res.clone()).catch(() => {});
  return res;
}

export async function fbcdnRoute(request, url) {
  const m = url.pathname.match(/^\/api\/tv\/fbcdn\/([^/]+)(\/.+)$/);
  if (!m || !CDN_HOST.test(m[1]) || !MEDIA.test(m[2])) return new Response("Not found", { status: 404 });
  const headers = { "user-agent": UA, origin: "https://www.facebook.com", referer: "https://www.facebook.com/" };
  const range = request.headers.get("range"); if (range) headers.range = range;
  let r;
  try { r = await fetch(`https://${m[1]}${m[2]}${url.search}`, { headers, cf: /\.mpd$/i.test(m[2]) ? { cacheTtl: 0 } : { cacheTtl: 60, cacheEverything: true } }); }
  catch { return new Response("Facebook's video server did not answer.", { status: 502 }); }
  const out = new Headers({ "access-control-allow-origin": "*", "cache-control": /\.mpd$/i.test(m[2]) ? "no-store" : "public, max-age=60" });
  // (no content-length: a compressed manifest arrives decompressed, so Facebook's length is wrong)
  for (const h of ["content-type", "content-range", "accept-ranges"]) { const v = r.headers.get(h); if (v) out.set(h, v); }
  return new Response(r.body, { status: r.status, headers: out });
}
