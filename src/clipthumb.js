// The picture of an uploaded clip in the lists (the clip library, the producer's clips, the picker):
// its first frame. Each clip's picture is kept beside it in the clip store (src/clips.js thumbKey).
// A list shows that picture; where it does not exist yet, this browser takes the clip's first
// frame (the clip loaded muted, never shown), shows it, and sends it to the store, so the next
// list anywhere shows it at once. One clip at a time, so a long list does not load every clip at once.
import { api } from "./crshell.js";

const MADE = new Map();   // clip id → picture made here (object URL), or "" if it could not be
let chain = Promise.resolve();

// The first frame of a video address as a JPEG (at most 480 pixels wide), or null.
export function firstFrame(url, { width = 480, timeout = 20000 } = {}) {
  return new Promise(res => {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto"; v.crossOrigin = "anonymous";
    let done = false;
    const end = blob => { if (done) return; done = true; clearTimeout(t); v.removeAttribute("src"); try { v.load(); } catch { /* none */ } res(blob); };
    const t = setTimeout(() => end(null), timeout);
    const grab = () => {
      if (done || !v.videoWidth) return;
      try {
        const k = Math.min(1, width / v.videoWidth), c = document.createElement("canvas");
        c.width = Math.max(2, Math.round(v.videoWidth * k)); c.height = Math.max(2, Math.round(v.videoHeight * k));
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(b => end(b), "image/jpeg", 0.8);
      } catch { end(null); }
    };
    // (a little past the very start: some clips open on a frame the decoder has not drawn yet)
    v.addEventListener("loadeddata", () => { try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch { grab(); } }, { once: true });
    v.addEventListener("seeked", grab, { once: true });
    v.addEventListener("error", () => end(null), { once: true });
    v.src = url;
    // (Safari on an iPad loads nothing until the video is played: it is played muted, then paused)
    v.play().then(() => v.pause()).catch(() => {});
  });
}

// The picture for one clip: made, shown and stored (once per clip per page).
function make(id, url) {
  if (MADE.has(id)) return Promise.resolve(MADE.get(id));
  const job = chain.then(async () => {
    if (MADE.has(id)) return MADE.get(id);
    const blob = await firstFrame(url);
    const src = blob ? URL.createObjectURL(blob) : "";
    MADE.set(id, src);
    if (blob) api(`/api/admin/clips/${encodeURIComponent(id)}/thumb`, { method: "PUT", body: blob, raw: true }).catch(() => {});
    return src;
  });
  chain = job.catch(() => {});
  return job;
}

// The markup for a clip's picture: <img data-cthumb …>; clipThumbs(root) wires it once drawn.
export const thumbImg = c => c.thumb ? `<img class="cthumb" data-cthumb="${esc(c.id)}" data-url="${esc(c.url)}" src="${esc(MADE.get(c.id) || c.thumb)}" alt="" loading="lazy">` : "";
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

// Each clip picture in `root` that is missing from the store is made from the clip's first frame.
export function clipThumbs(root) {
  (root || document).querySelectorAll("img[data-cthumb]:not([data-w])").forEach(img => {
    img.dataset.w = "1";
    const miss = () => {
      if (img.dataset.tried) return; img.dataset.tried = "1";
      make(img.dataset.cthumb, img.dataset.url).then(src => { if (src && img.isConnected) img.src = src; else img.classList.add("none"); });
    };
    img.addEventListener("error", miss);
    if (img.complete && !img.naturalWidth && img.getAttribute("src")) miss();
  });
}
