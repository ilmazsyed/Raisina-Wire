// The multiview wall: a grid of small, live, muted channel tiles, shared by the PCR's wall
// (src/pcr.js) and the sendable multiview output (src/mvoutput.js). Each tile is a lightweight
// (flat, no 3D) mountTV player, so a wall of them does not run a browser out of WebGL contexts.
//
// Playing every source live at once is heavy (each live feed is a video or a YouTube player), so
// only PINNED tiles play all the time: the program, the preview, and whatever is on air or in
// preview. The rest are still thumbnails that come alive when the operator hovers or tabs to them
// and settle back to a thumbnail a few seconds after. "All live" overrides the cap for a strong
// machine. This keeps the number of live feeds bounded whatever the grid's size.
import { mountTV } from "./engine.js";

const ytThumb = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
// A thumbnail for a scene, when there is a cheap still for it (a YouTube frame or a picture).
export function sceneThumb(scene) {
  const s = scene?.sources?.find(x => x && x.kind !== "continuity") || scene?.sources?.[0];
  if (s?.kind === "yt" && s.id) return ytThumb(s.id);
  if (s?.kind === "image" && s.url) return s.url;
  return "";
}
// Heavy sources are iframes (or the whole channel): a wall of them is costly, so they rest as a
// thumbnail and come alive only when pinned, hovered or "all live". Everything else — clips,
// pictures, HLS, WebRTC guests and cameras, graphics — is cheap enough to play live all the time,
// so clips preview and the wall looks alive even on a phone or a passive screen where nothing hovers.
const HEAVY = new Set(["yt", "live", "fb", "vdo", "continuity"]);
const cheapScene = sc => {
  if (!sc) return false;
  const srcs = Array.isArray(sc.sources) ? sc.sources : [];
  if (srcs.some(s => s && HEAVY.has(s.kind))) return false;   // a YouTube/VDO iframe or the whole channel: gate it
  return srcs.length > 0 || !!sc.graphic;                      // clips, pictures, guests, cameras, graphics: cheap to keep live
};

// host: the grid element. onPick(key): when a tile is clicked (the PCR loads it into preview).
export function mountMultiview(host, { channel = "h", onPick = null } = {}) {
  host.classList.add("mvgrid");
  if (channel === "v") host.classList.add("mvgrid-v");
  const tiles = new Map();           // key -> record
  let allLive = false, destroyed = false;

  const wantLive = r => !destroyed && (r.pinned || allLive || r.hover || (r.mode !== "program" && cheapScene(r.scene)));
  function refresh(r) {
    const want = wantLive(r);
    if (want && !r.player) {
      r.hostEl.classList.remove("mvt-thumb");
      r.hostEl.innerHTML = "";
      r.player = mountTV(r.hostEl, { channel, mode: r.mode || "scene", scene: r.scene, muted: true, lite: true });
    } else if (!want && r.player) {
      try { r.player.destroy(); } catch { /* gone */ }
      r.player = null;
      paintThumb(r);
    }
  }
  function paintThumb(r) {
    r.hostEl.classList.add("mvt-thumb");
    r.hostEl.innerHTML = r.thumb
      ? `<img src="${r.thumb}" alt="" loading="lazy"><i class="mvt-play"></i>`
      : `<span class="mvt-ph" data-no-tr>${r.kind || ""}</span><i class="mvt-play"></i>`;
  }
  function makeTile() {
    const el = document.createElement(onPick ? "button" : "div");
    el.className = "mvt";
    if (onPick) el.type = "button";
    el.innerHTML = `<div class="mvt-host" data-no-tr></div><div class="mvt-lbl"><b data-no-tr></b><span class="mvt-badge"></span></div>`;
    const r = { el, hostEl: el.querySelector(".mvt-host"), lblEl: el.querySelector("b"), badgeEl: el.querySelector(".mvt-badge"), player: null, hover: false, pinned: false, scene: null, mode: "scene", linger: 0 };
    const wake = () => { clearTimeout(r.linger); r.hover = true; refresh(r); };
    const settle = () => { clearTimeout(r.linger); r.linger = setTimeout(() => { r.hover = false; refresh(r); }, 4000); };
    el.addEventListener("pointerenter", wake); el.addEventListener("focusin", wake);
    el.addEventListener("pointerleave", settle); el.addEventListener("focusout", settle);
    if (onPick) el.addEventListener("click", () => onPick(r.key));
    return r;
  }

  return {
    // list: [{ key, label, badge?, kind?, thumb?, mode?, scene?, pinned?, tally?, big? }]
    update(list) {
      if (destroyed) return;
      const seen = new Set();
      for (const t of list) {
        seen.add(t.key);
        let r = tiles.get(t.key);
        if (!r) { r = makeTile(); tiles.set(t.key, r); }
        r.key = t.key; r.mode = t.mode || "scene"; r.kind = t.kind || ""; r.thumb = t.thumb || "";
        r.pinned = !!t.pinned || r.mode === "program" || t.tally === "pg" || t.tally === "pv";
        r.lblEl.textContent = t.label || "";
        r.badgeEl.textContent = t.badge || (t.tally === "pg" ? "ON AIR" : t.tally === "pv" ? "PREVIEW" : "");
        r.el.className = `mvt${t.tally ? " " + t.tally : ""}${onPick ? " pick" : ""}${t.big ? " mvt-big" : ""}`;
        const changed = JSON.stringify(r.scene) !== JSON.stringify(t.scene);
        r.scene = t.scene;
        host.appendChild(r.el);                               // keep the given order
        if (r.player && r.mode !== "program" && changed) r.player.setScene(t.scene);
        refresh(r);
      }
      for (const [k, r] of tiles) if (!seen.has(k)) { clearTimeout(r.linger); try { r.player?.destroy(); } catch { /* gone */ } r.el.remove(); tiles.delete(k); }
    },
    setAllLive(on) { allLive = on; for (const r of tiles.values()) refresh(r); },
    get allLive() { return allLive; },
    destroy() { destroyed = true; for (const r of tiles.values()) { clearTimeout(r.linger); try { r.player?.destroy(); } catch { /* gone */ } } tiles.clear(); host.innerHTML = ""; }
  };
}
