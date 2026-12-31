// Clips already stored that stall or stand black on air, and the button that mends them.
// A clip needs mending when it is too heavy for a phone's data (full HD phone footage, 15–20
// Mbit/s) or is not ready to stream: a QuickTime .mov, HEVC, or an MP4 with its index at the end
// (a player must fetch the whole file before its first frame). Each is fetched, made light and
// ready in this browser (src/lightclip.js), stored again, and put in place of the old one
// everywhere it is used (AVO stories, bytes, rundowns, ads: /api/admin/clips/swap).
import { api, $ } from "./crshell.js";
import { lightenVideo, urlReady } from "./lightclip.js";
import { digits } from "./i18n.js";

export const heavyClip = c => c.duration > 0 ? c.bytes * 8 / c.duration > 3.6e6 : c.bytes > 8e6;

// The clips (of those given) that need mending, each with why: "heavy" or "format".
const SEEN = new Map();
export async function clipsToFix(clips) {
  const out = [], todo = clips.filter(c => c.status === "ready" && /^\/clips\//.test(c.url || ""));
  // (a stored clip never changes: each is read once per page)
  const one = async c => { if (heavyClip(c)) return out.push({ c, why: "heavy" }); if (!SEEN.has(c.url)) { const r = await urlReady(c.url); if (r !== null) SEEN.set(c.url, r); } if (SEEN.get(c.url) === false) out.push({ c, why: "format" }); };
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one));
  return out;
}

// Mend them one by one. upload(file, title) stores a file and gives back { url }.
export async function fixClips(list, { bar, msg, upload }) {
  // (the sound, made available by this tap: Safari plays sound only from a tap)
  let audio = null; try { audio = new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* none */ }
  const ask = text => new Promise(res => { const b = document.createElement("button"); b.className = "btn amber"; b.type = "button"; b.textContent = text; msg.after(b); b.onclick = () => { b.remove(); res(); }; });
  const whys = []; let done = 0, kept = 0;
  bar.hidden = false;
  for (const { c } of list) {
    try {
      msg.textContent = `${digits(done + 1)} / ${digits(list.length)}: ${c.title || "video"}`;
      const blob = await fetch(c.url).then(r => { if (!r.ok) throw new Error("not found"); return r.blob(); });
      const file = new File([blob], (c.title || "clip").replace(/[^\w\u0980-\u09FF -]+/g, "").slice(0, 60) + ".mp4", { type: blob.type || "video/mp4" });
      let why = "";
      const lit = await lightenVideo(file, { audio, ask, onWhy: t => { why = t; }, onProgress: k => { $("i", bar).style.width = `${Math.round((done + k * .7) / list.length * 100)}%`; } });
      if (!lit) { kept++; done++; whys.push(`${c.title || "video"}: ${why || "it could not be made ready."}`); continue; }
      const up = await upload(lit, c.title || "Clip");
      await api("/api/admin/clips/swap", { method: "POST", body: { from: c.url, to: up.url } });
    } catch (e) { kept++; whys.push(`${c.title || "video"}: ${e?.message || "it could not be saved."}`); }
    done++; $("i", bar).style.width = `${Math.round(done / list.length * 100)}%`;
  }
  try { audio?.close(); } catch { /* none */ }
  return { fixed: list.length - kept, kept, whys };
}

// The panel: how many need mending, and the button. onDone runs after a mend.
export function fixPanel(P, list, { upload, onDone, where = "" }) {
  P.hidden = !list.length; if (!list.length) { P.innerHTML = ""; return; }
  const heavy = list.filter(x => x.why === "heavy").length, fmt = list.length - heavy;
  P.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div><b>${digits(list.length)} videos${where} may stall or freeze on air</b><br><small class="muted">${[heavy ? `${digits(heavy)} too heavy for phones (full HD)` : "", fmt ? `${digits(fmt)} not ready to stream (a .mov, HEVC, or the index at the end of the file)` : ""].filter(Boolean).join(" · ")}. One tap makes each a light 720p MP4 that starts at once, and puts it in place everywhere it is used.</small></div><button class="btn amber" type="button" data-cfix>Make them play</button></div><div class="bar" hidden><i></i></div><p class="muted" data-cfmsg style="margin:6px 0 0"></p>`;
  $("[data-cfix]", P).onclick = async e => {
    e.target.disabled = true;
    const r = await fixClips(list, { bar: $(".bar", P), msg: $("[data-cfmsg]", P), upload });
    $("[data-cfmsg]", P).textContent = r.kept ? `Done. ${digits(r.fixed)} mended, ${digits(r.kept)} could not be: ${r.whys.join(" · ")}` : "Done: every video plays now.";
    onDone?.(r);
  };
}
