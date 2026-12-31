// A Facebook video with its sound.
// Facebook's plain embed (plugins/video.php) always autoplays muted and ignores "mute=0", so a
// Facebook live came on air with no sound. Facebook's own script (the JS SDK) gives a player that
// can be unmuted, so the video is drawn with it; the plain embed is used only if the script fails.
//
// Where sound plays without a tap (OBS and vMix browser sources, which the channel airs from), the
// player is unmuted as it starts. An ordinary browser is stricter: Facebook's player page forbids
// sound in its frame (Permissions-Policy: autoplay=()) until someone taps inside it. There the
// browser pauses the video when it is unmuted; it is then muted again so the picture keeps moving,
// and `onBlocked` is called so the screen can let a tap through to the video. After that tap the
// sound is turned on.

let sdk = null;
function loadFB() {
  if (window.FB?.XFBML) return Promise.resolve(window.FB);
  return sdk ||= new Promise(res => {
    const done = () => res(window.FB?.XFBML ? window.FB : null);
    const prev = window.fbAsyncInit;
    window.fbAsyncInit = () => { try { prev?.(); window.FB.init({ xfbml: false, version: "v21.0" }); } catch { /* none */ } done(); };
    if (!document.getElementById("fb-root")) { const r = document.createElement("div"); r.id = "fb-root"; document.body.append(r); }
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/en_US/sdk.js"; s.async = true; s.crossOrigin = "anonymous";
    s.onerror = () => { sdk = null; res(null); };
    document.head.append(s);
    setTimeout(done, 12000);
  });
}

// The players waiting for Facebook to draw them, by element id.
const WAIT = new Map();
let hooked = false;
function hook(FB) {
  if (hooked) return; hooked = true;
  FB.Event.subscribe("xfbml.ready", msg => { if (msg.type === "video") WAIT.get(msg.id)?.(msg.instance); });
}

// A tap inside a cross-origin frame shows on the page only as the page losing focus to that frame.
const TAPS = new Set();
let watching = false;
function watchTaps() {
  if (watching) return; watching = true;
  addEventListener("blur", () => setTimeout(() => { const f = document.activeElement; if (f?.tagName === "IFRAME") TAPS.forEach(t => t(f)); }, 0));
}

const plainSrc = (url, muted) => `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true&mute=${muted ? 1 : 0}&width=1280`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Draws the video into `host` (which it fills) and returns { setMuted, play, destroy }.
// `muted` says whether it starts muted. `onBlocked()` is called when the browser refuses the sound
// until the video itself is tapped, `onTapped()` once it has been.
export function fbVideo(host, url, { muted = false, onBlocked, onTapped } = {}) {
  const id = `fbv-${Math.random().toString(36).slice(2, 10)}`;
  let player = null, wantMuted = muted, alive = true, subs = [], unmutedAt = 0, ourPause = 0, blocked = false, tapped = false, started = false;
  const apply = () => {
    try {
      if (!player) return;
      if (wantMuted || (blocked && !tapped)) return player.mute();
      if (!started) return;   // (unmuted before it starts, a strict browser never starts it)
      const at = unmutedAt = Date.now(), from = player.getCurrentPosition?.() || 0;
      player.unmute(); player.setVolume?.(1);
      // (a browser that pauses it may say nothing: no movement soon after counts as refused too)
      setTimeout(() => { try { if (alive && unmutedAt === at && !tapped && !wantMuted && (player.getCurrentPosition?.() || 0) - from < 0.5) refused(); } catch { /* none */ } }, 2500);
    } catch { /* none */ }
  };
  const refused = () => {
    if (blocked || tapped) return;
    unmutedAt = 0; blocked = true;
    try { player.mute(); player.play(); } catch { /* none */ }
    onBlocked?.();
  };
  // (paused by the browser just after its sound came on: the sound needs a tap on the video)
  const paused = () => { if (unmutedAt && Date.now() - unmutedAt < 3000 && Date.now() - ourPause > 1000) refused(); };
  const box = document.createElement("div"); box.className = "fbv"; host.prepend(box);
  const onTap = f => {
    if (!alive || !box.contains(f)) return;
    tapped = true; TAPS.delete(onTap);
    if (blocked) { blocked = false; onTapped?.(); }
    setTimeout(() => { apply(); try { player?.play(); } catch { /* none */ } }, 300);
  };
  watchTaps(); TAPS.add(onTap);
  const plain = () => { if (alive && box.isConnected) box.innerHTML = `<iframe src="${esc(plainSrc(url, wantMuted))}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen title=""></iframe>`; };
  loadFB().then(FB => {
    if (!alive || !box.isConnected) return;
    if (!FB) return plain();
    hook(FB);
    const late = setTimeout(() => { if (!player) { WAIT.delete(id); plain(); } }, 15000);
    WAIT.set(id, inst => {
      WAIT.delete(id); clearTimeout(late);
      if (!alive) return;
      player = inst;
      // (it autoplays muted: sound goes on as it starts, and again if Facebook mutes it at a restart)
      try { subs.push(inst.subscribe("startedPlaying", () => { started = true; apply(); }), inst.subscribe("paused", paused)); } catch { /* none */ }
      try { inst.mute(); inst.play(); } catch { /* none */ }
    });
    // (xfbml.ready names the player by this id)
    box.innerHTML = `<div class="fb-video" id="${id}" data-href="${esc(url)}" data-autoplay="true" data-width="auto" data-allowfullscreen="false" data-show-text="false" data-show-captions="false"></div>`;
    try { FB.XFBML.parse(box); } catch { WAIT.delete(id); clearTimeout(late); plain(); }
  });
  return {
    setMuted(m) {
      wantMuted = !!m;
      if (player) return apply();
      // (the plain embed cannot be unmuted in place: drawn again with the sound asked for)
      if (box.querySelector("iframe[src*='plugins/video.php']")) plain();
    },
    play() { try { player?.play(); } catch { /* none */ } apply(); },
    destroy() { alive = false; ourPause = Date.now(); WAIT.delete(id); TAPS.delete(onTap); subs.forEach(s => { try { s.release?.(); } catch { /* none */ } }); try { player?.pause(); } catch { /* none */ } box.remove(); },
  };
}
