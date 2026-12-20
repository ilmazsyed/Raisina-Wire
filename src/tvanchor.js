// Raisina TV: the AI anchor on screen (live channel only; never inside the explainer videos).
// The anchor is photoreal footage made offline from her portrait (anchors/README.md), set in the
// studio, with a broadcast aston:
//   <key>-idle.mp4         the resting face, blinking, mouth closed (loops between lines)
//   /api/tv/lip/<line id>  the face saying that line WITH the line's own recording as its sound
//                          (Wav2Lip, checked with SyncNet before it went on air: video/lips/action.py)
// Lip sync can't drift: a line with a clip is played from that one file, so her mouth and her voice
// run on one clock. A line without a checked clip is never said by her face: on camera it is heard
// over a voice card (the face is covered, the words are on screen); the same happens if a clip
// fails to start, or if the browser stops drawing its pictures while the sound runs on.
//
// Shots: "cam" the anchor full screen in the studio; "vo" her voice over the explainer's pictures;
// "pip" the anchor in a window beside a title card.
const file = (key, kind) => `/anchors/${key}-${kind}.mp4`;

export function createAnchor(screen, { isPaused, hearing, label, onBlocked, onSpeak }) {
  const el = document.createElement("div");
  el.className = "tv-anchor"; el.hidden = true; el.setAttribute("aria-live", "polite");
  el.innerHTML = `<div class="ta-cam"><span class="ta-fill"></span>
      <span class="ta-frame"><video class="ta-v ta-idle" muted playsinline loop preload="auto"></video><video class="ta-v ta-clip" playsinline preload="auto"></video></span>
      <span class="ta-card" aria-hidden="true"><span class="ta-bars"><i></i><i></i><i></i><i></i><i></i></span></span></div>
    <span class="ta-vo" aria-hidden="true"><i class="ta-vo-pic"></i><i class="ta-vo-pic"></i><i class="ta-wipe"></i></span>
    <span class="ta-pick" hidden></span>
    <div class="ta-aston"><b class="ta-aston-1"></b><span class="ta-aston-2"></span></div>
    <div class="ta-line" hidden></div>`;
  screen.querySelector(".tv-seq").after(el);
  const idle = el.querySelector(".ta-idle"), clip = el.querySelector(".ta-clip");
  idle.addEventListener("loadedmetadata", () => { if (idle.videoWidth) el.style.setProperty("--ta-aspect", idle.videoWidth / idle.videoHeight); });
  let who = "", audio = null, speaking = false, clipOn = false, clipLive = false, covered = false, faces = true;
  // Voice only (`faces` false in the feed, src/anchors.js ON_CAMERA): no face, photo or resting
  // loop is shown or loaded; every line is heard over the voice card.
  function setFaces(on) {
    faces = on !== false; el.classList.toggle("noface", !faces);
    if (!faces) { idle.pause(); idle.removeAttribute("src"); idle.removeAttribute("poster"); el.querySelector(".ta-fill").style.backgroundImage = "none"; who = ""; }
  }

  function setWho(key, a) {
    if (who === key) return;
    who = key;
    el.querySelector(".ta-aston-1").textContent = `${a?.name || ""}, Raisina Wire`;
    el.querySelector(".ta-aston-2").textContent = label(a?.role || "News Anchor (AI)");
    if (!faces) return;
    el.querySelector(".ta-fill").style.backgroundImage = `url('/anchors/${key}.jpg')`;
    // The aston, a broadcast lower third: "Tara, Raisina Wire" over "News Anchor (AI)".
    el.querySelector(".ta-aston-1").textContent = `${a?.name || ""}, Raisina Wire`;
    el.querySelector(".ta-aston-2").textContent = label(a?.role || "News Anchor (AI)");
    idle.poster = `/anchors/${key}.jpg`; idle.src = file(key, "idle");
    // Held in memory (about 400 KB) so it can be seeked to any frame: the hand-back after a clip
    // needs that, and the site serves its files whole, without byte ranges.
    fetch(file(key, "idle")).then(r => (r.ok ? r.blob() : null)).then(b => {
      if (!b || who !== key) return;
      const t = idle.currentTime, playing = !idle.paused;
      idle.src = URL.createObjectURL(b);
      idle.addEventListener("loadedmetadata", () => { try { idle.currentTime = t; } catch {} if (playing) idle.play().catch(() => {}); }, { once: true });
    }).catch(() => {});
  }
  const offScreen = () => el.dataset.shot === "vo" || el.hidden;
  // The face: the line's clip while she says it (once its pictures are moving; until then the
  // resting face, and no sound yet either, as the sound is in the clip), the resting face between
  // lines. A line said without a clip (`covered`): the voice card covers the face.
  function face(on) {
    speaking = on; el.classList.toggle("talking", on);
    const card = on && covered, lips = on && clipOn && clipLive && !card;
    el.classList.toggle("clipping", lips);
    el.classList.toggle("voiceonly", card);
    if (!offScreen() && !isPaused() && !lips && !card) idle.play().catch(() => {}); else idle.pause();
  }
  // A clip whose pictures stop while its sound runs on (a phone can freeze the picture under a
  // busy page) would put the words out of her mouth: the voice card takes over for the rest of the
  // line, and the sound carries on from the same file.
  const frames = typeof clip.requestVideoFrameCallback === "function";
  let frameAt = 0, lastT = -1, movedAt = 0;
  const onFrame = () => { frameAt = performance.now(); if (clipOn) clip.requestVideoFrameCallback(onFrame); };
  clip.addEventListener("playing", () => {
    if (!clipOn) return;
    frameAt = movedAt = performance.now();
    if (frames) clip.requestVideoFrameCallback(onFrame);
    if (!clipLive) { clipLive = true; face(speaking); }
  });
  function watchFrames() {
    if (!clipOn || !clipLive || clip.paused || clip.ended || offScreen() || isPaused()) return;
    const now = performance.now();
    if (clip.currentTime !== lastT) { lastT = clip.currentTime; movedAt = now; }
    const stuck = frames ? now - frameAt > 350 && now - movedAt < 200 : false;
    if (stuck) { covered = true; face(speaking); }
  }

  // One voice player for every line, unlocked by the viewer's click (phones only let a player
  // that was started by a tap make sound), so two lines can never play over each other. It plays
  // as an ordinary media element (an iPhone's silent switch mutes Web Audio, not media).
  const voice = new Audio(); voice.preload = "auto";
  // A tenth of a second of real silence: playing it during the viewer's tap unlocks the player.
  const SILENCE = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
  function unlock() {
    // Her face too: iPhones (always in Low Power Mode) won't start a video that a tap never
    // started, so her mouth would stay shut. Each face player is started and stopped during the
    // tap; the clip player with its sound on, as it will speak the lines.
    clip.muted = false;
    for (const v of [idle, clip]) {
      if (!v.getAttribute("src")) v.src = "/tv-unlock.mp4";
      if (v.paused) v.play().then(() => { if (v === clip) { if (!(clipOn && speaking)) v.pause(); } else face(speaking); }).catch(() => {});
    }
    if (audio) return;
    voice.src = SILENCE; voice.play().then(() => { if (!audio) voice.pause(); }).catch(() => {});
  }

  // Voice-over pictures: one after another, each pushing in slowly, changing with a Raisina Wire
  // wipe (a crimson band and a navy band sweeping across); at least three, looping if the read runs on.
  let slideT = 0;
  function slides(pics) {
    clearInterval(slideT); slideT = 0;
    const [a, b] = el.querySelectorAll(".ta-vo-pic"), wipe = el.querySelector(".ta-wipe");
    if (!pics.length) return;
    const url = u => `url('${String(u).replace(/'/g, "%27")}')`;
    let i = 0, front = a, back = b;
    const show = (layer, u) => { layer.style.backgroundImage = url(u); layer.style.animation = "none"; void layer.offsetWidth; layer.style.animation = ""; };
    show(front, pics[0]); front.classList.add("on"); back.classList.remove("on");
    pics.slice(1).forEach(u => { const im = new Image(); im.src = u; });
    if (pics.length < 2) return;
    slideT = setInterval(() => {
      if (isPaused()) return;
      i = (i + 1) % pics.length;
      wipe.classList.remove("go"); void wipe.offsetWidth; wipe.classList.add("go");
      setTimeout(() => { show(back, pics[i]); back.classList.add("on"); front.classList.remove("on"); [front, back] = [back, front]; }, 330);
    }, 3600);
  }
  // Show the anchor in a shot (cam, vo or pip), with an optional tag ("Editor's Pick", "LIVE").
  function shot(kind, { key, roster, pick = "", pics = [], aston = true } = {}) {
    if (key) setWho(key, roster?.[key]);
    el.dataset.shot = kind;
    const p = el.querySelector(".ta-pick"); p.hidden = !pick; p.textContent = pick;
    slides(kind === "vo" ? pics : []);
    // The aston animates in with each new on-camera shot, holds, and animates out.
    const t = el.querySelector(".ta-aston"); t.classList.remove("go");
    if (kind !== "vo" && aston) { void t.offsetWidth; t.classList.add("go"); }
    if (el.hidden) { el.hidden = false; void el.offsetWidth; }
    el.classList.add("on");
    face(speaking);
  }
  function hide() {
    slides([]); stopAudio(); face(false); idle.pause(); clip.pause();
    el.classList.remove("on", "talking", "clipping", "voiceonly"); el.hidden = true; el.dataset.shot = "";
  }
  function stopAudio() {
    const had = clipOn || audio;
    clip.onended = clip.onerror = null; if (clipOn) clip.pause(); clipOn = clipLive = false;
    if (audio) { voice.onended = voice.onerror = voice.onplaying = voice.onpause = null; voice.pause(); audio = null; }
    if (had) onSpeak?.(false);
  }

  // Say a line: resolves when it has been said (or, without sound, after reading time), or early
  // if `alive()` turns false (a newer sequence took over). Pausing the TV pauses it.
  // A line with a clip plays from the clip alone (voice and mouth in one file). Without one, or if
  // the clip can't play, the recording plays on the voice player over the voice card.
  function say(line, alive) {
    return new Promise(res => {
      if (!line?.text) return res(true);
      const cap = el.querySelector(".ta-line");
      // A line with words of its own on screen (the breaking story, the live caption) always shows
      // them; otherwise the caption is the line itself, shown when the sound is off or when her face
      // is covered by the voice card.
      const caption = () => { cap.hidden = hearing() && !line.show && !(speaking && covered && !offScreen()); };
      cap.textContent = line.show || line.text; cap.classList.toggle("show", Boolean(line.show)); caption();
      const words = Math.max(line.text.split(/\s+/).length, String(line.show || "").split(/\s+/).length), est = 600 + words / 2.55 * 1000;
      let done = false, left = est, last = performance.now(), started = false, waited = 0, mode = "";
      const finish = ok => { if (done) return; done = true; stopAudio(); covered = false; face(false); cap.hidden = true; cap.classList.remove("show"); res(ok); };
      // Without sound, or the recording can't play: the voice card and reading time.
      const silent = () => { stopAudio(); mode = "read"; covered = true; started = true; face(true); caption(); };
      // The recording on the voice player (no clip, or the clip failed): the voice card on camera.
      const voiceOnly = () => {
        stopAudio();
        if (!line.audio || !hearing()) return silent();
        mode = "voice"; covered = true; const a = audio = {};
        voice.muted = false; voice.src = line.audio;
        voice.onplaying = () => { if (a !== audio) return; started = true; face(true); caption(); onSpeak?.(true); };
        voice.onended = () => { if (a === audio) finish(true); };
        voice.onerror = () => { if (a === audio) silent(); };
        if (!isPaused()) voice.play().catch(e => { if (a !== audio) return; if (e?.name === "NotAllowedError") onBlocked?.(); silent(); });
      };
      if (line.clip) {
        // The clip: her face and her voice from one file. Muted when the viewer has the sound off.
        stopAudio(); mode = "clip"; covered = false; clipOn = true; clipLive = false; lastT = -1;
        clip.muted = !hearing(); clip.src = line.clip; clip.currentTime = 0;
        // Third-version clips are the resting loop with her mouth speaking, frame for frame (`h`: frames
        // the picture starts late), so when one ends the resting face carries on from that very frame.
        const q = new URL(line.clip, location.href).searchParams, hold = q.get("v") === "3" ? Number(q.get("h")) || 0 : null;
        if (hold !== null && offScreen()) { try { idle.currentTime = 0; } catch {} }
        clip.onended = () => {
          if (hold === null || !idle.duration) return finish(true);
          const at = Math.max(0, Math.round(clip.currentTime * 25) - hold) / 25 % idle.duration;
          let handed = false; const go = () => { if (!handed) { handed = true; finish(true); } };
          idle.addEventListener("seeked", go, { once: true }); setTimeout(go, 200);
          try { idle.currentTime = at; } catch { go(); }
        };
        clip.onerror = () => { if (mode === "clip") voiceOnly(); };
        const go = () => clip.play().then(() => { if (mode === "clip" && !started) { started = true; face(true); caption(); onSpeak?.(!clip.muted); } })
          .catch(e => {
            if (mode !== "clip" || done) return;
            // A browser that won't play sound yet: say so (the "Tap for sound" button comes back) and
            // play the clip muted, with the words on screen.
            if (e?.name === "NotAllowedError" && !clip.muted) { onBlocked?.(); clip.muted = true; go(); } else voiceOnly();
          });
        if (!isPaused()) go();
      } else voiceOnly();
      // Watchdog: reading time runs while there's no sound; a clip or a voice that never starts is
      // given up on (the clip for the recording, the recording for reading time).
      const step = () => {
        if (done) return;
        if (!alive()) return finish(false);
        const now = performance.now(), d = now - last; last = now;
        if (!isPaused()) { if (!started) waited += d; else if (mode === "read") left -= d; }
        if (!started && waited > 5000) { waited = 0; if (mode === "clip") voiceOnly(); else if (mode === "voice") silent(); }
        if (mode === "clip") { watchFrames(); caption(); }
        if (mode === "read" && left <= 0) return finish(true);
        setTimeout(step, 80);
      };
      step();
    });
  }
  function pause(p) {
    if (el.hidden) return;
    if (p) { if (audio) voice.pause(); idle.pause(); if (clipOn) clip.pause(); }
    else { if (audio) voice.play().catch(() => {}); else if (clipOn && speaking) clip.play().catch(() => {}); face(speaking); }
  }
  const shotNow = () => (el.hidden ? "" : el.dataset.shot || "");
  // Sound switched on or off mid-line.
  const setHearing = h => { voice.muted = !h; clip.muted = !h; };
  return { shot, say, hide, pause, shotNow, unlock, setHearing, setFaces };
}

// Warm the browser's cache for lines coming up (the clip, which carries the voice, or else the recording).
export function prefetchLines(lines) { for (const l of lines) { const u = l?.clip || l?.audio; if (u) fetch(u, { priority: "low" }).catch(() => {}); } }
