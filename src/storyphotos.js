// Pictures on the reader site, as Rashtrix does them: stories are shown without pictures, except
// the cover story (the newest story, which leads the front page) and the magazine's stories. Those
// carry their own picture when the desk gave them one; otherwise the lead photo of the reports the
// story was written from, checked the way the bulletin's pictures are (src/bulletinimg.js
// checkedPhotos: never a television channel's, never a publication's logo or house card, never an
// older report's photo), credited "Photo: courtesy <publication>". A story with nothing suitable is
// shown without a picture. Pictures are looked up in the minute cron, two stories at a time, and
// served through /api/photo/<id> so publishers that refuse other sites still show.
import { checkedPhotos } from "./bulletinimg.js";
import { proxyImage } from "./imgproxy.js";

const J = (t, d) => { try { return JSON.parse(t || ""); } catch { return d; } };
// The category artwork is not a picture of the story.
export const realPic = u => (u && !/\/editions\/generic-/.test(u) ? u : "");
const own = a => realPic(a.heroUrl) || realPic(a.imageUrl);

// The stories that may carry a picture: the cover story and every story in a recent magazine issue.
export async function pictureIds(env) {
  const now = new Date().toISOString();
  const [cover, issues] = await Promise.all([
    env.DB.prepare("SELECT id FROM articles WHERE status='published' AND published_at<=? ORDER BY published_at DESC LIMIT 1").bind(now).first().catch(() => null),
    env.DB.prepare("SELECT lead, items FROM magazine_issues WHERE id>=? ORDER BY id DESC LIMIT 15").bind(new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10)).all().catch(() => ({ results: [] }))
  ]);
  const ids = new Set(cover?.id ? [cover.id] : []);
  for (const r of issues.results || []) { if (r.lead) ids.add(r.lead); for (const i of J(r.items, [])) if (i?.id) ids.add(i.id); }
  return { ids, cover: cover?.id || "" };
}

// Reader-facing stories (the API's articles): pictures only where they belong.
export async function readerPictures(env, list) {
  if (!list.length) return list;
  const { ids } = await pictureIds(env);
  const want = list.filter(a => ids.has(a.id) && !own(a)).map(a => a.id);
  const found = new Map();
  for (let i = 0; i < want.length; i += 80) {
    const part = want.slice(i, i + 80);
    const { results } = await env.DB.prepare(`SELECT article_id, credit FROM story_photos WHERE url<>'' AND article_id IN (${part.map(() => "?").join(",")})`).bind(...part).all().catch(() => ({ results: [] }));
    for (const r of results) found.set(r.article_id, r.credit);
  }
  return list.map(a => {
    if (ids.has(a.id) && own(a)) return { ...a, image: own(a), imageUrl: realPic(a.imageUrl), heroUrl: realPic(a.heroUrl), cover: true };
    if (found.has(a.id)) return { ...a, image: `/api/photo/${encodeURIComponent(a.id)}`, imageUrl: "", heroUrl: "", photoCredit: found.get(a.id), cover: true };
    return { ...a, image: "", imageUrl: "", heroUrl: "", heroCaption: "", cover: ids.has(a.id) };
  });
}
// Cron: look up the photo of the stories that may carry one (two a minute; a story with nothing
// found is tried again after six hours, for two days).
export async function storyPhotosStep(env, n = 2) {
  const { ids } = await pictureIds(env);
  if (!ids.size) return { done: 0 };
  const list = [...ids];
  const { results: rows } = await env.DB.prepare(`SELECT a.id, a.title, a.dek, a.published_at, a.image_url, a.hero_url, p.url, p.checked_at FROM articles a LEFT JOIN story_photos p ON p.article_id=a.id
    WHERE a.id IN (${list.map(() => "?").join(",")})`).bind(...list).all();
  const due = rows.filter(r => !realPic(r.image_url) && !realPic(r.hero_url) && (r.checked_at == null || (!r.url && Date.now() - Date.parse(r.checked_at) > 6 * 3600e3 && Date.now() - Date.parse(r.published_at) < 2 * 864e5)))
    .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at))).slice(0, n);
  for (const s of due) {
    const hit = (await checkedPhotos(env, { id: s.id, title: s.title, at: s.published_at }, 1, { outlets: true }).catch(() => ({ photos: [] }))).photos[0] || null;
    await env.DB.prepare(`INSERT INTO story_photos (article_id,url,credit,page,checked_at) VALUES (?,?,?,?,?)
      ON CONFLICT(article_id) DO UPDATE SET url=excluded.url, credit=excluded.credit, page=excluded.page, checked_at=excluded.checked_at`)
      .bind(s.id, hit?.url || "", hit?.credit || "", hit?.page || "", new Date().toISOString()).run();
  }
  return { done: due.length };
}

export async function storyPhotoRoute(env, id, request) {
  const row = await env.DB.prepare("SELECT url FROM story_photos WHERE article_id=? AND url<>''").bind(id).first().catch(() => null);
  if (!row) return new Response("Not found", { status: 404 });
  return proxyImage(request, row.url);
}
