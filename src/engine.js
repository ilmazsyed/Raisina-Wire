// Rashtrix TV program engine. One renderer for every screen:
//   - the OBS / vMix outputs (tv.html?ch=h|v&key=…): the clean picture, with sound;
//   - the PCR's preview and program monitors (a given scene, or what is on air, muted);
//   - the app's own player (Watch), muted until the viewer taps;
//   - the guests' return feed in the live studio.
// It follows the channel's realtime state (src/control.js, over WebSocket, about a second) and
// the channel's running order and headlines (/api/tv/<ch>), and draws:
//   scenes in nine layouts (full, PiP, 2-up, 1 big + 2, 3 equal, host + 4, 6-grid, L-band, full
//   graphic) from YouTube (controls hidden, clicks blocked), app clips, HLS / WHEP streams, live
//   guests (Cloudflare Realtime or VDO.Ninja) and pictures; transitions (cut, mix, red slash wipe,
//   stinger); the channel jacket with each graphics layer on or off; overlays (poll bar,
//   viewer comments, results board); breaking news with music; the standby slate.
// Outputs apply changes after the broadcast delay; DUMP throws away what is waiting and puts the
// standby slate up. Outputs report their health every five seconds.
// On-air graphics are in Bengali whatever the reader's language.
import "./tv.css";
import { LAYOUTS } from "./scenes.js";
import { LOOKS } from "./looks.js";
import { fbVideo } from "./fbvideo.js";
import { fbRelayVideo } from "./fbrelay.js";

const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bnDigits = s => String(s).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);
const DESK_BN = { Kolkata: "কলকাতা", "West Bengal": "পশ্চিমবঙ্গ", India: "ভারত", "Probashi Bangali": "প্রবাসী বাঙালি", World: "বিশ্ব", Entertainment: "বিনোদন", Sports: "খেলা", Lifestyle: "জীবনধারা" };
const SIZE = { h: [1920, 1080], v: [1080, 1920] };
const LOGO = "/brand/logo.webp";
// The studio pictures (the channel's face, the full logo in the set behind): the square one in the
// L-band; the wide one in the ad box (four seconds in every twenty) and, full screen, as an image wipe.
const STUDIO_WIDE = "/brand/studio-wide.webp", STUDIO_SQUARE = "/brand/studio-square.webp";

// Slot rectangles (percent of the frame: x, y, w, h) for each layout and orientation.
// On the horizontal channel, layouts with several pictures sit in the clear band between the
// LIVE/time/weather block and the logo (top; the logo is shown smaller on these screens) and the
// name strap and ad box (bottom): nothing on screen covers a picture. (Percent of the frame.)
const SAFE = { top: 14.5, bottom: 71 };
function safeRects(layout) {
  const r = RECTS.h[layout] || RECTS.h.full;
  if (r.length < 2 || layout === "pip") return r;
  const minY = Math.min(...r.map(x => x[1])), maxY = Math.max(...r.map(x => x[1] + x[3])), maxX = Math.max(...r.map(x => x[0] + x[2]));
  const minX = Math.min(...r.map(x => x[0]));
  // and keep the usual 40px margin from the frame's sides
  let s = Math.min(1, (SAFE.bottom - SAFE.top) / (maxY - minY), (50 - 40 / 19.2) / Math.max(50 - minX, maxX - 50));
  let top = SAFE.top + ((SAFE.bottom - SAFE.top) - (maxY - minY) * s) / 2;
  return r.map(([x, y, w, h]) => [50 + (x - 50) * s, top + (y - minY) * s, w * s, h * s]);
}
const RECTS = {
  h: {
    full: [[0, 0, 100, 100]], lband: [[25, 0, 75, 75]], graphic: [],
    pip: [[0, 0, 100, 100], [64, 38, 28, 28]],
    "2up": [[2, 12, 47.5, 66], [50.5, 12, 47.5, 66]],
    "1big2": [[2, 8, 62, 74], [66, 8, 32, 36], [66, 46, 32, 36]],
    "3eq": [[1.5, 18, 31.5, 54], [34.25, 18, 31.5, 54], [67, 18, 31.5, 54]],
    host4: [[2, 8, 46, 74], [50, 8, 23.5, 36], [74.5, 8, 23.5, 36], [50, 46, 23.5, 36], [74.5, 46, 23.5, 36]],
    grid6: [[2, 8, 31, 36], [34.5, 8, 31, 36], [67, 8, 31, 36], [2, 46, 31, 36], [34.5, 46, 31, 36], [67, 46, 31, 36]]
  },
  v: {
    full: [[0, 0, 100, 100]], lband: [[0, 0, 100, 68]], graphic: [],
    pip: [[0, 0, 100, 100], [52, 62, 44, 24]],
    "2up": [[3, 13, 94, 37], [3, 51, 94, 37]],
    "1big2": [[3, 13, 94, 42], [3, 56, 46, 30], [51, 56, 46, 30]],
    "3eq": [[3, 13, 94, 24], [3, 38.5, 94, 24], [3, 64, 94, 24]],
    host4: [[3, 13, 94, 36], [3, 50, 46, 18], [51, 50, 46, 18], [3, 69, 46, 18], [51, 69, 46, 18]],
    grid6: [[3, 13, 46, 24], [51, 13, 46, 24], [3, 38, 46, 24], [51, 38, 46, 24], [3, 63, 46, 24], [51, 63, 46, 24]]
  }
};

/* ---------- YouTube ---------- */
let ytReady = null;
function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise(res => {
    if (window.YT?.Player) return res(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(window.YT); };
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; s.async = true;
    s.onerror = () => res(null);
    document.head.append(s);
    setTimeout(() => res(window.YT?.Player ? window.YT : null), 8000);
  });
  return ytReady;
}

/* ---------- Music: original stings made in the browser (nothing licensed) ---------- */
export function breakingSting(ctx, seconds = 6) {
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.05, out = ctx.createGain(); out.gain.value = 0.22; out.connect(ctx.destination);
  const tone = (f, at, len, type = "sawtooth", vol = 0.5) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 2400;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(lp).connect(g).connect(out); o.start(at); o.stop(at + len + 0.05);
  };
  [0, 0.32, 0.64].forEach((d, i) => { tone(110, t0 + d, 0.28, "square", 0.6); tone(220 * (i === 2 ? 1.19 : 1), t0 + d, 0.25, "sawtooth", 0.35); });
  [220, 261.6, 329.6, 440].forEach(f => tone(f, t0 + 1.0, seconds - 1.2, "sawtooth", 0.18));
  for (let b = 1.0; b < seconds - 0.3; b += 0.5) tone(55, t0 + b, 0.3, "triangle", 0.7);
}
// One second of white noise, shared by the drums and swooshes.
let noiseBuf = null;
const noise = ctx => { if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; };
// ---------- Music: five original pieces made in the browser (nothing licensed) ----------
// Every piece plays through one shared bus (a gentle compressor), so two pieces overlapping
// during a change never clip; each fades in and the outgoing one fades out over the same
// moment, so a change of music is a smooth cross-fade, never a cut.
//   headlines – driving newsroom groove (A minor, 126 bpm)
//   upnext    – bright, rising, expectant (C major, 116 bpm, the filter opens as it runs)
//   bulletin  – urgent timpani and strings ostinato with brass stabs (D minor, 140 bpm)
//   weather   – airy and bright: soft pads, marimba-like plucks, a light shaker (F major, 100 bpm)
//   market    – sleek and driving: a ticking hi-hat, a pulsing synth arpeggio, deep bass (E minor, 122 bpm)
//   avo       – a calm newsroom underscore under the AVO stories: a soft pad, a low heartbeat
//               pulse, a ticking clock and a sparse bell, kept low under the reading (D minor, 96 bpm)
//   ident     – the channel's signature: a boom, a brass swell and a four-note bell motif
//   stinger   – a rising swoosh into a deep hit and a metallic ring
const busOf = ctx => {
  if (ctx.__bus) return ctx.__bus;
  const comp = ctx.createDynamicsCompressor(), gain = ctx.createGain();
  comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
  gain.gain.value = 1.15; comp.connect(gain).connect(ctx.destination);
  return (ctx.__bus = comp);
};
function voice(ctx, out) {
  const osc = (type, f, at, len, vol, cut = 3000, glide = 0, attack = 0.005) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, at); if (glide) o.frequency.exponentialRampToValueAtTime(glide, at + len * 0.6);
    lp.type = "lowpass"; lp.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(lp).connect(g).connect(out); o.start(at); o.stop(at + len + 0.02);
  };
  const hiss = (at, len, vol, type, f, q = 0.8) => {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise(ctx); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(fl).connect(g).connect(out); src.start(at, Math.random() * 0.5, len + 0.02);
  };
  return { osc, hiss };
}
const STYLES = {
  headlines: { bpm: 126, roots: [55, 43.65, 65.41, 49], chords: [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]],
    step(v, at, k, bar, ch, root, s16) {
      if (k === 0 && bar % 4 === 0) { v.hiss(at, 1.4, 0.32, "highpass", 5000, 0.5); ch.forEach(f => v.osc("sawtooth", f, at, 0.9, 0.1, 2600)); }
      if ([0, 6, 8, 11].includes(k)) v.osc("sine", 160, at, 0.32, 1, 800, 42);
      if (k === 4 || k === 12) { v.hiss(at, 0.2, 0.5, "bandpass", 1900, 0.7); v.osc("triangle", 200, at, 0.1, 0.3, 2000); }
      v.hiss(at, k % 4 === 2 ? 0.07 : 0.035, k % 4 === 2 ? 0.2 : 0.11, "highpass", 8000);
      if (k % 2 === 0) v.osc("sawtooth", root * (k % 4 === 2 ? 2 : 1), at, s16 * 1.6, 0.4, 520);
      if (k === 0 || k === 10) ch.forEach(f => v.osc("sawtooth", f, at, 0.22, 0.075, 2400));
      v.osc("square", ch[(k >> 1) % 3] * 2, at, s16 * 0.8, 0.04, 3200);
    } },
  upnext: { bpm: 116, sweep: true, level: 1.15, roots: [65.41, 55, 43.65, 49], chords: [[261.6, 329.6, 392], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]],
    step(v, at, k, bar, ch, root, s16) {
      if (k === 0) { ch.forEach(f => v.osc("triangle", f, at, s16 * 16, 0.06, 2200, 0, 0.25)); v.osc("sine", root, at, s16 * 8, 0.5, 400); }
      if (k === 0 || k === 8) v.osc("sine", 130, at, 0.28, 0.8, 600, 50);
      if (k === 12) v.hiss(at, 0.09, 0.28, "bandpass", 2600, 1.2);
      if (k % 2 === 1) v.hiss(at, 0.04, 0.09, "highpass", 9000);
      const bell = [0, 1, 2, 1, 0, 2, 1, 2][k % 8];
      v.osc("sine", ch[bell] * 4, at, 0.35, 0.07, 6000); v.osc("triangle", ch[bell] * 8, at, 0.12, 0.02, 8000);
    } },
  weather: { bpm: 116, level: 0.95, roots: [87.31, 58.27, 65.41, 73.42], chords: [[349.2, 440, 523.3], [233.1, 293.7, 349.2], [261.6, 329.6, 392], [293.7, 349.2, 440]],
    step(v, at, k, bar, ch, root, s16) {
      if (k === 0) ch.forEach(f => v.osc("triangle", f, at, s16 * 16, 0.05, 1800, 0, 0.4));          // pad
      if (k === 0 || k === 10) v.osc("sine", 110, at, 0.35, 0.55, 500, 48);                        // soft kick
      if (k === 4 || k === 12) v.hiss(at, 0.12, 0.18, "bandpass", 3200, 1.5);                       // brush
      if (k % 2 === 1) v.hiss(at, 0.03, 0.06, "highpass", 9500);                                    // shaker
      const pl = [0, 2, 1, 2, 0, 1, 2, 1][k % 8];
      if (k % 2 === 0) v.osc("sine", ch[pl] * 2, at, 0.26, 0.09, 5000);                            // marimba-like pluck
      if (k === 6 || k === 14) v.osc("triangle", ch[pl] * 4, at, 0.18, 0.03, 7000);                 // sparkle
      if (k % 4 === 0) v.osc("sine", root, at, s16 * 3.5, 0.32, 300);                              // bass
    } },
  market: { bpm: 122, level: 1, roots: [41.2, 32.7, 49, 36.71], chords: [[164.8, 196, 246.9], [130.8, 164.8, 196], [196, 246.9, 293.7], [146.8, 185, 220]],
    step(v, at, k, bar, ch, root, s16) {
      if (k === 0 && bar % 2 === 0) { v.hiss(at, 1, 0.22, "highpass", 6000, 0.6); ch.forEach(f => v.osc("sawtooth", f, at, 1.2, 0.05, 1600, 0, 0.1)); }
      if (k % 4 === 0) v.osc("sine", 150, at, 0.3, 0.9, 600, 45);                                   // kick
      if (k === 4 || k === 12) v.hiss(at, 0.16, 0.42, "bandpass", 2200, 0.9);                        // clap
      v.hiss(at, 0.025, k % 2 ? 0.07 : 0.12, "highpass", 10000);                                     // ticking hat
      v.osc("square", ch[[0, 1, 2, 1][k % 4]] * 2, at, s16 * 0.7, 0.045, 2600);                    // arpeggio
      if (k % 2 === 0) v.osc("sawtooth", root * 2, at, s16 * 1.4, 0.32, 380);                      // bass
    } },
  avo: { bpm: 96, level: 0.8, roots: [73.42, 58.27, 87.31, 65.41], chords: [[293.7, 349.2, 440], [233.1, 293.7, 349.2], [261.6, 349.2, 440], [261.6, 329.6, 392]],
    step(v, at, k, bar, ch, root, s16) {
      if (k === 0) ch.forEach(f => v.osc("triangle", f, at, s16 * 16, 0.045, 1300, 0, 0.8));          // soft pad
      if (k === 0 && bar % 4 === 0) v.hiss(at, 2.2, 0.08, "highpass", 6000, 0.5);                     // gentle swell
      if (k === 0 || k === 8) v.osc("sine", 96, at, 0.4, 0.42, 500, 44);                             // muted kick
      if (k % 4 === 0) v.osc("sine", root, at, s16 * 3, 0.26, 280);                                  // heartbeat bass
      if (k % 2 === 0) v.hiss(at, 0.02, k % 4 === 0 ? 0.07 : 0.045, "highpass", 9000);               // ticking clock
      if (k === 4 || k === 12) v.hiss(at, 0.05, 0.05, "bandpass", 3800, 2);                          // soft tick accent
      if (k % 4 === 2) v.osc("sine", ch[0] * 2, at, 0.16, 0.03, 2000);                               // newsroom pulse
      if (bar % 2 === 1 && (k === 0 || k === 10)) v.osc("sine", ch[k === 0 ? 2 : 1] * 2, at, 1.4, 0.045, 6000); // sparse bell
    } },
  bulletin: { bpm: 140, roots: [73.42, 58.27, 65.41, 55], chords: [[293.7, 349.2, 440], [233.1, 293.7, 349.2], [261.6, 329.6, 392], [220, 277.2, 329.6]],
    step(v, at, k, bar, ch, root, s16) {
      if (k === 0 && bar % 4 === 0) { v.hiss(at, 1.6, 0.36, "highpass", 4500, 0.5); v.osc("sine", 90, at, 1.2, 0.9, 500, 38); }
      if (k % 4 === 0) v.osc("sine", k === 0 ? 98 : 82, at, 0.45, k === 0 ? 0.95 : 0.7, 700, 55);   // timpani
      if (k === 4 || k === 12) { v.hiss(at, 0.24, 0.6, "bandpass", 1700, 0.6); v.osc("triangle", 180, at, 0.12, 0.35, 1800); }
      if (k % 2 === 0) v.hiss(at, 0.04, 0.13, "highpass", 7500);
      v.osc("sawtooth", (k % 2 ? ch[2] : ch[0]) * 2, at, s16 * 0.9, 0.06, 1800);                  // strings ostinato
      if (k % 4 === 0) v.osc("sawtooth", root, at, s16 * 3, 0.36, 450);
      if (k === 0 || k === 6) ch.forEach(f => v.osc("sawtooth", f, at, 0.32, 0.085, 2600, 0, 0.02)); // brass stabs
    } },
  // HEADLINES: its own signature, a driving countdown. A four-note motif (D–A–F–E) rings over a
  // ticking clock and a pulsing bass, with a timpani roll and a brass hit every four bars.
  heads: { bpm: 124, level: 0.9, roots: [73.42, 73.42, 58.27, 65.41], chords: [[293.7, 440, 349.2, 329.6], [293.7, 440, 349.2, 329.6], [233.1, 349.2, 293.7, 261.6], [261.6, 392, 329.6, 293.7]],
    step(v, at, k, bar, ch, root, s16) {
      if (k === 0 && bar % 4 === 0) { v.osc("sine", 62, at, 1.4, 0.9, 380, 30); v.hiss(at, 1.3, 0.26, "highpass", 5200, 0.5); [ch[0], ch[1], ch[2]].forEach(f => v.osc("sawtooth", f / 2, at, 0.5, 0.09, 2400, 0, 0.01)); }
      if (k % 4 === 0) v.osc("sine", 140, at, 0.32, 0.85, 560, 46);                                 // kick
      if (k === 4 || k === 12) v.hiss(at, 0.12, 0.34, "bandpass", 2600, 1.1);                        // snap
      v.hiss(at, 0.02, k % 4 === 2 ? 0.12 : 0.06, "highpass", 9500);                                  // the clock
      if (k % 2 === 0) v.osc("sawtooth", root * (k % 4 ? 2 : 1), at, s16 * 1.6, 0.3, 420);            // pulsing bass
      if (k === 0 || k === 3 || k === 6 || k === 10) { const f = ch[[0, 3, 6, 10].indexOf(k)]; v.osc("triangle", f * 2, at, 0.5, 0.07, 6500); v.osc("sine", f * 4, at, 0.3, 0.025, 9000); } // the motif
      if (bar % 4 === 3 && k >= 12) v.osc("sine", 96 + (k - 12) * 4, at, 0.16, 0.45, 600, 60);         // timpani roll into the next phrase
    } }
};
export function newsBed(ctx, seconds = 10, { style = "headlines", level = 0.85, delay = 0, duck = 1, all = false } = {}) {
  if (!ctx) return () => {};
  const S = STYLES[style] || STYLES.headlines; level = (S.level || level) * duck;
  // Notes are scheduled a second ahead as it plays, so a two-minute piece costs no more than a short one.
  const t0 = ctx.currentTime + 0.03 + delay, end = t0 + Math.min(seconds, 1800), s16 = 60 / S.bpm / 4;
  const out = ctx.createGain(), tone = ctx.createBiquadFilter();
  tone.type = "lowpass"; tone.frequency.setValueAtTime(S.sweep ? 900 : 18000, t0);
  if (S.sweep) tone.frequency.exponentialRampToValueAtTime(12000, end);
  out.gain.value = 0.0001;
  // Fade in over 0.7 s and out over the last 0.9 s.
  out.gain.setValueAtTime(0.0001, t0); out.gain.linearRampToValueAtTime(level, t0 + 0.7);
  out.gain.setValueAtTime(level, Math.max(t0 + 0.8, end - 0.9)); out.gain.linearRampToValueAtTime(0.0001, end);
  out.connect(tone).connect(busOf(ctx));
  const v = voice(ctx, out);
  let step = 0, next = t0;
  const plan = () => {
    // (all: every note at once, for a piece rendered into a file rather than played: src/avofile.js)
    while ((all || next < ctx.currentTime + 0.8) && next < end - 0.05) {
      const k = step % 16, bar = Math.floor(step / 16), c = bar % 4;
      S.step(v, next, k, bar, S.chords[c], S.roots[c], s16);
      next += s16; step++;
    }
  };
  plan(); if (all) return () => {};
  const timer = setInterval(plan, 200);
  setTimeout(() => clearInterval(timer), (end - ctx.currentTime + 1) * 1000);
  // Stop: a 0.9-second fade (a cross-fade with whatever starts now), never a cut.
  return (fade = 0.9) => {
    clearInterval(timer);
    try { const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t); out.gain.linearRampToValueAtTime(0.0001, t + fade); setTimeout(() => { try { out.disconnect(); } catch { /* done */ } }, (fade + 1.2) * 1000); } catch { /* none */ }
  };
}
// The channel ID's signature (about five seconds): a boom, a brass swell and a bell motif.
function identSig(ctx) {
  if (!ctx) return;
  const out = ctx.createGain(); out.gain.value = 0.9; out.connect(busOf(ctx));
  const v = voice(ctx, out), t = ctx.currentTime + 0.03;
  v.osc("sine", 70, t, 1.8, 1, 400, 28); v.hiss(t, 2.2, 0.4, "highpass", 4200, 0.5);
  [146.8, 185, 220, 293.7].forEach(f => v.osc("sawtooth", f, t + 0.1, 3.8, 0.075, 2200, 0, 0.5));
  [587.3, 880, 740, 1174.7].forEach((f, i) => { const at = t + 0.5 + i * 0.38; v.osc("sine", f, at, 1.6, 0.16, 8000); v.osc("triangle", f * 2, at, 0.8, 0.04, 9000); v.osc("sine", f, at + 0.3, 1.2, 0.05, 6000); });
  v.osc("sine", 55, t + 2.1, 2.4, 0.7, 300); v.hiss(t + 2.1, 2.6, 0.18, "highpass", 6000, 0.5);
  setTimeout(() => { try { out.disconnect(); } catch { /* done */ } }, 7000);
}
// HEADLINES's stinger (five seconds): a reversed swell into a deep hit, the programme's four-note
// motif in brass and bells, a clock ticking through it, and a last hit as the first headline comes in.
function headsSig(ctx) {
  if (!ctx) return;
  const out = ctx.createGain(); out.gain.value = 0.92; out.connect(busOf(ctx));
  const v = voice(ctx, out), t = ctx.currentTime + 0.03;
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise(ctx); bp.type = "bandpass"; bp.Q.value = 0.9; bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(7000, t + 0.85);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.82); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
  src.connect(bp).connect(g).connect(out); src.start(t, 0, 1);
  v.osc("sine", 58, t + 0.9, 2.2, 1, 340, 26); v.hiss(t + 0.9, 1.6, 0.34, "highpass", 4800, 0.5);
  [146.8, 220, 293.7].forEach(f => v.osc("sawtooth", f, t + 0.9, 1.1, 0.085, 2600, 0, 0.02));
  [587.3, 880, 698.5, 659.3].forEach((f, i) => { const at = t + 1.3 + i * 0.42; v.osc("sawtooth", f / 2, at, 0.38, 0.07, 2400, 0, 0.02); v.osc("triangle", f * 2, at, 0.9, 0.06, 8000); v.osc("sine", f, at, 1.3, 0.12, 7000); });
  for (let i = 0; i < 8; i++) v.hiss(t + 1.1 + i * 0.42, 0.02, i % 2 ? 0.1 : 0.16, "highpass", 9500);
  [293.7, 440, 587.3].forEach(f => v.osc("sawtooth", f, t + 3.1, 1.6, 0.075, 2800, 0, 0.3));
  v.osc("sine", 52, t + 4.55, 1.8, 0.95, 300, 26); v.hiss(t + 4.55, 1.2, 0.3, "highpass", 5200, 0.5);
  setTimeout(() => { try { out.disconnect(); } catch { /* done */ } }, 8000);
}
// The stinger: a rising swoosh, then a deep hit with a metallic ring.
export function stingerSound(ctx, { at = 0, keep = false } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02 + at, out = ctx.createGain(); out.gain.value = 0.85; out.connect(busOf(ctx));
  const v = voice(ctx, out), src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise(ctx); bp.type = "bandpass"; bp.Q.value = 1.2; bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(5200, t + 0.5);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
  src.connect(bp).connect(g).connect(out); src.start(t, 0, 0.7);
  v.osc("sine", 120, t + 0.5, 0.7, 0.95, 500, 36); v.hiss(t + 0.5, 0.5, 0.3, "bandpass", 3000, 0.9);
  v.osc("triangle", 880, t + 0.52, 0.6, 0.08, 7000); v.osc("triangle", 1318.5, t + 0.52, 0.5, 0.05, 8000);
  if (!keep) setTimeout(() => { try { out.disconnect(); } catch { /* done */ } }, 2500);
}
// A rising swoosh and a hit, for the "up next" card.
function riser(ctx) {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02, out = ctx.createGain(); out.gain.value = 0.8; out.connect(busOf(ctx));
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise(ctx); bp.type = "bandpass"; bp.Q.value = 1.4; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(6000, t + 0.7);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  src.connect(bp).connect(g).connect(out); src.start(t, 0, 0.95);
  setTimeout(() => { try { out.disconnect(); } catch { /* done */ } }, 2000);
}
function whoosh(ctx) {
  if (!ctx) return;
  const t = ctx.currentTime, len = 0.5, buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; bp.type = "bandpass"; bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(3000, t + len); g.gain.value = 0.25;
  src.connect(bp).connect(g).connect(ctx.destination); src.start(t);
}

/* ---------- Live guests over Cloudflare Realtime (pull their published tracks) ---------- */
async function pullGuest(video, guest, auth) {
  const q = new URLSearchParams(auth).toString();
  const ice = await fetch(`/api/rtc/ice?${q}`).then(r => r.json()).catch(() => ({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] }));
  const pc = new RTCPeerConnection({ iceServers: ice.iceServers, bundlePolicy: "max-bundle" });
  const stream = new MediaStream(); video.srcObject = stream;
  pc.ontrack = e => { stream.addTrack(e.track); video.play().catch(() => {}); };
  const s = await fetch(`/api/rtc/session?${q}`, { method: "POST" }).then(r => r.json());
  if (!s.sessionId) throw new Error(s.error || "no session");
  const tracks = Object.values(guest.tracks || {}).filter(Boolean).map(trackName => ({ location: "remote", sessionId: guest.sessionId, trackName }));
  const r = await fetch(`/api/rtc/${s.sessionId}/tracks?${q}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tracks }) }).then(r => r.json());
  if (r.requiresImmediateRenegotiation && r.sessionDescription) {
    await pc.setRemoteDescription(r.sessionDescription);
    const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
    await fetch(`/api/rtc/${s.sessionId}/renegotiate?${q}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionDescription: { type: "answer", sdp: answer.sdp } }) });
  }
  return pc;
}
// A WHEP stream (low-latency WebRTC, e.g. MediaMTX on the Oracle Cloud VM).
async function playWhep(video, url) {
  // max-bundle keeps audio and video on one transport, so they stay in sync (same as the guest pull).
  const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }], bundlePolicy: "max-bundle" });
  pc.addTransceiver("video", { direction: "recvonly" }); pc.addTransceiver("audio", { direction: "recvonly" });
  const stream = new MediaStream(); video.srcObject = stream; pc.ontrack = e => { stream.addTrack(e.track); video.play().catch(() => {}); };
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/sdp" }, body: offer.sdp });
  if (!r.ok) throw new Error(`WHEP ${r.status}`);
  await pc.setRemoteDescription({ type: "answer", sdp: await r.text() });
  return pc;
}
async function playHls(video, url, delay = 0) {
  if (video.canPlayType("application/vnd.apple.mpegurl")) { video.src = url; return null; }
  const { default: Hls } = await import("hls.js");
  if (!Hls.isSupported()) { video.src = url; return null; }
  const hls = new Hls({ liveSyncDuration: 3 + delay, lowLatencyMode: !delay });
  hls.loadSource(url); hls.attachMedia(video);
  return hls;
}

// YouTube shows the video's title and its channel's logo along the top of the picture for the
// first seconds of a video. The still that covers the player while a video loads goes the moment
// the video moves (holding it longer looks like a frozen picture); only the strip along the top,
// where YouTube writes its title, stays covered by a soft dark band for those seconds.
const liftPoster = el => {
  const p = el?.querySelector(".tvs-poster");
  if (p && !p.dataset.lift) { p.dataset.lift = "1"; p.style.transition = "opacity .25s"; p.style.opacity = "0"; setTimeout(() => p.remove(), 300); }
};
// The band shows for the first seconds of each video, and stays while the video is paused,
// buffering or over: YouTube brings its title and logo back at those moments.
const ytMask = (box, ms = 6000) => {
  if (!box) return;
  let m = box.querySelector(":scope > .tvp-ytmask");
  if (!m) { m = document.createElement("div"); m.className = "tvp-ytmask"; m.innerHTML = "<i></i>"; box.appendChild(m); }
  clearTimeout(m._t); m._t = 0; m.classList.add("on");
  if (ms > 0) m._t = setTimeout(() => m.classList.remove("on"), ms);
};
// A YouTube player state change: 1 playing, 2 paused, 3 buffering, 0 ended, 5 cued, -1 unstarted.
const ytMaskState = (box, state, fresh) => {
  const m = box?.querySelector(":scope > .tvp-ytmask"), held = m?.classList.contains("on") && !m._t;
  if (state === 1) { if (fresh) ytMask(box, 5500); else if (held) ytMask(box, 2500); }
  else if (state === 0 || state === 2) ytMask(box, 0);
};
// YouTube's own captions never show on air (a viewer's YouTube setting can turn them on).
const noCaptions = p => { try { p.unloadModule?.("captions"); p.unloadModule?.("cc"); } catch { /* none */ } };

/* ---------- The engine ---------- */
// mode: "program" (follow the channel), "scene" (draw a given scene: PCR preview), "app" (program
// in the app, muted until tapped). key: an output key (outputs) – sends heartbeats.
// What a scene may show viewers as its line: never the control room's own names for a source
// ("Running order" is the channel's automatic schedule, not a headline).
const INTERNAL_LABELS = /^(running order|continuity|program|preview|standby|slate)$/i;
const airLabel = sc => { const l = String(sc?.label || "").trim(); return !l || INTERNAL_LABELS.test(l) || sc?.sources?.[0]?.kind === "continuity" ? "" : l; };
// The Bengali part of a YouTube title, for the NEWS UPDATE strip: the parts of the title with
// Bengali in them (split at "|", hashtags and dashes), each trimmed of the English words at its
// ends ("Breaking: মমতার ঘোষণা | Kolkata News #bengali" → "মমতার ঘোষণা").
const bnTitle = t => {
  const BN = /[\u0980-\u09FF]/;
  const parts = String(t || "").replace(/#\S+/g, " ").split(/\s*(?:[|｜¦]+|\s[-–—:]+\s)\s*/).map(p => {
    const w = p.trim().split(/\s+/); let a = w.findIndex(x => BN.test(x)), b = w.length - 1;
    if (a < 0) return ""; while (b > a && !BN.test(w[b])) b--;
    return w.slice(a, b + 1).join(" ").replace(/^[^\u0980-\u09FF\w"'‘“(]+|[\s,;:\-–—|।]+$/g, "").trim();
  }).filter(Boolean);
  return parts.join(" । ").slice(0, 140);
};
// (a YouTube video's line: the Bengali of its title; a title with no Bengali keeps its old line)
const ytLine = (title, line) => bnTitle(title) || line || title || "";
const MAPS = {};   // the map outlines, loaded once when a map is first on air
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
// A sentence as words, the figures and the places it names marked: the screen lights each word as
// the newsreader reaches it (over d seconds).
function soWords(l, d, places = []) {
  const ws = String(l || "").split(/\s+/).filter(Boolean), n = ws.reduce((a, b) => a + b.length + 1, 0); let at = 0;
  return ws.map(wd => { const hot = /[০-৯0-9]/.test(wd) || places.some(p => wd.startsWith(p.name)); const t = (at / n) * d * 0.86; at += wd.length + 1; return `<span class="${hot ? "so-hot" : ""}" style="--t:${t.toFixed(2)}s">${esc(wd)}</span>`; }).join(" ");
}
// The map of a story's places: India's states (Natural Earth), the neighbours, the places pinned; it
// flies in from a wide view, and the labels sit inside the frame, clear of each other.
async function soMap(svg, pl, v) {
    const near = pl.every(p => p.lon > 60 && p.lon < 100 && p.lat > 5 && p.lat < 40);
    const [sts, cts] = await Promise.all([near ? (MAPS.st ||= fetch("/tv/map-states.json").then(r => r.json()).catch(() => [])) : [], MAPS[near ? "sa" : "w"] ||= fetch(near ? "/tv/map-southasia.json" : "/tv/map-world.json").then(r => r.json()).catch(() => [])]);
    if (!svg.isConnected) return;
    // The frame's own size (before the screen's scaling), so labels are the same size everywhere.
    const box = { width: svg.clientWidth || svg.getBoundingClientRect().width, height: svg.clientHeight || svg.getBoundingClientRect().height }, W = 1000, Hh = Math.round(1000 * (box.height / Math.max(1, box.width))) || 560;
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const lat0 = pl.reduce((a, p) => a + p.lat, 0) / pl.length, kx = Math.cos(lat0 * Math.PI / 180);
    let lo0 = Math.min(...pl.map(p => p.lon)), lo1 = Math.max(...pl.map(p => p.lon)), la0 = Math.min(...pl.map(p => p.lat)), la1 = Math.max(...pl.map(p => p.lat));
    // At least Bengal's width around a local story; room for the labels to the side.
    const minSpan = near ? 4.2 : 18;
    const sx = Math.max(minSpan, (lo1 - lo0) * 1.9 + 2), sy = Math.max(minSpan * 0.75, (la1 - la0) * 1.9 + 1.4);
    const cx = (lo0 + lo1) / 2, cy = (la0 + la1) / 2, k = Math.min(W / (sx * kx), Hh / sy);
    const P = (lon, lat) => [W / 2 + (lon - cx) * kx * k, Hh / 2 - (lat - cy) * k];
    const path = r => "M" + r.map(([a, b]) => P(a, b).map(n => n.toFixed(1)).join(",")).join("L") + "Z";
    const home = pl.map(p => sts.find(sh => sh.r.some(r => inRing(p.lon, p.lat, r)))).filter(Boolean);
    const fs = 34 * W / Math.max(1, box.width) * (v ? 1.15 : 1);
    const placed = [];
    svg.innerHTML = `<g class="fly">${cts.filter(c => !(near && c.id === "356")).map(c => `<path class="ct" d="${c.r.map(path).join("")}"/>`).join("")}${sts.map(sh => `<path class="stt${home.includes(sh) ? " home" : ""}" d="${sh.r.map(path).join("")}"/>`).join("")}
      ${sts.filter(sh => sh.bn && !home.includes(sh)).map(sh => { const [x, y] = P(sh.c[0], sh.c[1]); return x > 30 && x < W - 30 && y > 30 && y < Hh - 30 ? `<text class="sn" x="${x.toFixed(0)}" y="${y.toFixed(0)}" style="font-size:${(fs * 0.62).toFixed(1)}px">${esc(sh.bn)}</text>` : ""; }).join("")}</g>` +
      pl.map((p, j) => { const [x, y] = P(p.lon, p.lat); let right = x < W * 0.62;
        // A label never lies over another place's label: it goes to the other side.
        const lw = fs * 0.62 * p.name.length + fs, clash = r => placed.some(q => Math.abs(q.y - y) < fs * 1.2 && (r ? x + lw > q.x0 && x < q.x1 : x - lw < q.x1 && x > q.x0));
        if (clash(right) && !clash(!right)) right = !right;
        placed.push({ y, x0: right ? x : x - lw, x1: right ? x + lw : x });
        return `<g class="pin" style="--i:${j}"><g transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><circle class="ring" r="${(fs * 0.45).toFixed(1)}"/><circle class="dot" r="${(fs * 0.32).toFixed(1)}"/><text x="${(right ? 1 : -1) * fs * 0.8}" y="${(fs * 0.35).toFixed(1)}" text-anchor="${right ? "start" : "end"}" style="font-size:${fs.toFixed(1)}px">${esc(p.name)}</text></g></g>`; }).join("");
  }
// Times and dates as the promos write them, India time: "রাত ৮টা ১৫", "শনিবার, ১৫ নভেম্বর".
const BN_DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const istOf = t => new Date(t + 5.5 * 3600e3);
const bnPart = h => h < 4 ? "রাত" : h < 6 ? "ভোর" : h < 12 ? "সকাল" : h < 16 ? "দুপুর" : h < 18 ? "বিকেল" : h < 20 ? "সন্ধ্যা" : "রাত";
const bnTimeHM = (h, m) => `${bnPart(h)} ${bnDigits(h % 12 || 12)}টা${m ? ` ${bnDigits(String(m).padStart(2, "0"))}` : ""}`;
const bnTime = t => { const d = istOf(t); return bnTimeHM(d.getUTCHours(), d.getUTCMinutes()); };
const bnDayDate = t => { const d = istOf(t); return `${BN_DAYS[d.getUTCDay()]}, ${bnDigits(d.getUTCDate())} ${BN_MONTHS[d.getUTCMonth()]}`; };
// The story of the hour's icons (drawn for the channel: one per kind of story).
const SOTH_ICON = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SOTH_ICONS = {
  fire: SOTH_ICON('<path d="M12 22c4 0 7-3 7-7 0-3-2-5.5-3.5-7-.5 2-1.5 3-3 3.5C13 8 12 5 9 2c0 4-4 6.5-4 12 0 4 3 8 7 8z"/><path d="M12 22c-2 0-3.5-1.5-3.5-3.5 0-2 1.5-3 2.5-4.5 1 1.5 4 2.5 4 4.5S14 22 12 22z"/>'),
  crash: SOTH_ICON('<path d="M3 17h18M5 17l1.5-5h11L19 17"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/><path d="M12 3v4M8 5l1.5 2.5M16 5l-1.5 2.5"/>'),
  crime: SOTH_ICON('<path d="M12 2l7 3v6c0 5-3 9-7 11-4-2-7-6-7-11V5z"/><path d="M9 12l2 2 4-4"/>'),
  court: SOTH_ICON('<path d="M14 4l6 6M11 7l6 6M8.5 9.5l6-6 3.5 3.5-6 6z"/><path d="M11 12l-8 8"/><path d="M13 21h8"/>'),
  vote: SOTH_ICON('<rect x="4" y="10" width="16" height="11" rx="1.5"/><path d="M8 10V4h8v6M10 14h4"/><path d="M10 6.5l1.5 1.5 3-3"/>'),
  weather: SOTH_ICON('<path d="M7 16a4 4 0 010-8 5.5 5.5 0 0110.5 1.5A3.5 3.5 0 0117 16z"/><path d="M9 19l-1 2M13 19l-1 2M17 19l-1 2"/>'),
  health: SOTH_ICON('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  sport: SOTH_ICON('<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 5h-5L8 10z"/><path d="M12 3v4M21 10l-5 0M16 21l-1.5-6M8 21l1.5-6M3 10h5"/>'),
  faith: SOTH_ICON('<path d="M4 15c0 3 3.5 5 8 5s8-2 8-5H4z"/><path d="M12 15c-2 0-3-1.5-3-3.5S12 6 12 4c0 2 3 5.5 3 7.5S14 15 12 15z"/>'),
  travel: SOTH_ICON('<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l-2-3M15 21l2-3"/><circle cx="9" cy="14" r=".8"/><circle cx="15" cy="14" r=".8"/>'),
  protest: SOTH_ICON('<path d="M4 10v4l3 1 9 4V5L7 9z"/><path d="M7 15l1 5h2l-1-4.5M19 9.5a3 3 0 010 5"/>'),
  money: SOTH_ICON('<path d="M7 4h10M7 8.5h10M7 4c5 0 7 1.5 7 4.5S12 13 8 13l7 7"/>'),
  school: SOTH_ICON('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/>'),
  politics: SOTH_ICON('<path d="M3 21h18M4 10h16M12 3l8 5H4z"/><path d="M6 10v8M10 10v8M14 10v8M18 10v8"/>'),
  globe: SOTH_ICON('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>'),
  film: SOTH_ICON('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 7l3-4h4l-3 4M10 7l3-4h4l-3 4M17 7l3-4"/>'),
  leaf: SOTH_ICON('<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-4 6-6 10-8"/>'),
  chart: SOTH_ICON('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  book: SOTH_ICON('<path d="M4 5c3-1.5 6-1.5 8 0v15c-2-1.5-5-1.5-8 0zM20 5c-3-1.5-6-1.5-8 0v15c2-1.5 5-1.5 8 0z"/>'),
  news: SOTH_ICON('<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 000 7M15.5 8.5a5 5 0 010 7M5.5 5.5a9 9 0 000 13M18.5 5.5a9 9 0 010 13"/>')
};
// The running order's variety rules: never two stories from the same desk in a row (so Bengal,
// India and the world take turns), and a light story after every two heavy ones. The first `keep`
// items (the lead) stay where they are; each next item is the first that fits, else the nearest.
export function vary(list, keep = 1) {
  const out = list.slice(0, keep), rest = list.slice(keep);
  while (rest.length) {
    const a = out[out.length - 1], b = out[out.length - 2], two = a?.weight === "heavy" && b?.weight === "heavy";
    const fits = [x => (!a || !a.dk || x.dk !== a.dk) && (!two || x.weight !== "heavy"), x => !two || x.weight !== "heavy", x => !a || !a.dk || x.dk !== a.dk];
    let i = -1; for (const f of fits) { i = rest.findIndex(f); if (i >= 0) break; }
    out.push(rest.splice(Math.max(0, i), 1)[0]);
  }
  return out;
}
// A viewer's running order outlives its player: when a page redraws and mounts the player afresh
// (the Watch page draws once from its cache, then again with fresh data), the new player carries
// on with the same block at the same moment instead of choosing again and jumping.
const RUNNING = {};
const LAST = {};   // the channel's latest data, shared by every player on the page
export function mountTV(host, { channel = "h", output = false, mode, key = "", scene: fixedScene = null, guestToken = "", onState, muted, tapUnmute = true, sound = false, lite = false } = {}) {
  // The studio pictures are loaded at once, so the first image wipe or ad-box turn shows them.
  for (const src of [STUDIO_WIDE, STUDIO_SQUARE]) { const im = new Image(); im.decoding = "async"; im.src = src; }
  mode ||= output ? "program" : "app";
  // Screens that play the channel's own sound (music, voices, stings): the app, the outputs, and a
  // scene asked to (the AVO desk's recording page).
  const loud = mode === "app" || output || sound;
  const [W, H] = SIZE[channel];
  // The light player (phones and small tablets in the app, a reader who asked for less motion, or
  // data saver): the same programme, without the decorative moving backgrounds and glass effects,
  // so a phone keeps far less in graphics memory (an iPhone closes a page that runs out of it).
  const LITE = lite || (mode === "app" && !output && (matchMedia("(pointer: coarse)").matches || innerWidth <= 900 || matchMedia("(prefers-reduced-motion: reduce)").matches
    || !!navigator.connection?.saveData || (navigator.deviceMemory && navigator.deviceMemory <= 4) || /[?&]lite\b/.test(location.search)));
  host.innerHTML = `<div class="tvp-fit"><div class="tvp tvp-${channel}${mode === "app" ? " tvp-app" : ""}${LITE ? " tvp-lite" : ""}" style="width:${W}px;height:${H}px">
      <div class="tvp-bg"><i class="dots"></i><i class="arc a1"></i><i class="arc a2"></i><i class="sheen"></i></div>
      ${mode === "app" ? `<div class="tvp-ytlayer" hidden><div class="tvs-ytwrap"><div class="tvs-yt"></div></div><div class="tvp-ythold on"><img alt=""><i class="tvp-ytspin"></i><span class="tvp-yttap"><b>▶</b>ভিডিও চালু করতে ছুঁয়ে দিন</span></div><div class="tvp-shield"></div></div>` : ""}
      <div class="tvp-stage"></div>
      <div class="tvp-lbl"></div><div class="tvp-split" hidden></div><div class="tvp-gfx"></div><div class="tvp-ovl"></div><div class="tvp-cd" hidden></div><div class="tvp-tease" hidden></div><div class="tvp-promo" hidden></div><div class="tvp-cm" hidden></div><div class="tvp-pollb" hidden></div><div class="tvp-top" hidden></div>
      <div class="tv-bug tv-bug-fixed"><div class="bug-flip"><img class="bug-front" src="${LOGO}" alt=""><div class="bug-back" data-no-tr><i class="bug-dl"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0l-4.5-4.5M12 14l4.5-4.5M4.5 17.5v2h15v-2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></i><b>DOWNLOAD<br>THE APP</b><small>rashtrix.live</small></div></div></div>
      <div class="tv-mkt" hidden><span class="mkt-label" data-no-tr>MARKETS</span><div class="mkt-track"></div></div>
      <div class="tvp-standby" hidden><img src="${LOGO}" alt=""><b>অনুষ্ঠান একটু পরেই</b><small>আমাদের সঙ্গে থাকুন</small></div>
      <div class="tvp-off" hidden><img src="${LOGO}" alt=""><b>শিগগির ফিরছি</b></div>
    </div>${mode === "app" ? `<button class="tvp-fs-exit" type="button" aria-label="Exit full screen">✕</button>` : ""}</div>${mode === "app" ? `<button class="tvp-sound" type="button" hidden>🔇 শব্দ চালু করতে ট্যাপ করুন</button><span class="tvp-taphint" hidden>▶ ভিডিওতে একবার ট্যাপ করুন</span>
      <div class="tvp-bar"><button type="button" class="tvp-fsb" aria-label="Full screen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg><b>ফুল স্ক্রিন</b></button><button type="button" class="tvp-like" aria-label="Like" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 5 6.4 5c2 0 3.3 1.1 4.1 2.3h1C12.3 6.1 13.6 5 15.6 5 19 5 21.1 8.4 19.6 11.8 17.5 16.4 12 21 12 21z"/></svg><b>ভালো লাগা</b><span>০</span></button><button type="button" class="tvp-share" aria-label="Share"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 16a3 3 0 0 0-2.4 1.2l-6.8-3.4a3 3 0 0 0 0-1.6l6.8-3.4A3 3 0 1 0 15 7l-6.8 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1z"/></svg><b>শেয়ার করুন</b></button></div>` : ""}`;
  const fit = host.querySelector(".tvp-fit"), stage = host.querySelector(".tvp");
  // The 3D set and transitions (src/tv3d.js): not in the light player; the flat versions stay
  // until it has loaded, and when the browser cannot draw WebGL. The control room's monitors
  // (several on a page) get the set at half size and keep the flat transitions, so a page never
  // runs short of WebGL contexts.
  let T3 = null;
  if (!LITE) import("./tv3d.js").then(m => { if (!st.alive) return; T3 = m.mountTV3D(stage, { W, H, scale: output ? 1 : mode === "app" ? 0.6 : 0.5 }); if (!T3) return; stage.classList.add("has3d"); T3.scene(st.current?.scene, st.current?.box); if (output || mode === "app") T3.preload(); }).catch(() => {});
  const $ = s => stage.querySelector(s);
  // Text on screen is never cut with a "…": a headline or line set in a box of a few lines (CSS
  // line-clamp) that runs longer is set smaller, step by step, until it fits whole.
  const fitQ = new Set(), FIT_SEL = "p,h1,h2,h3,blockquote,.lt-text,.lb-bottom>b,.v-flash b,.nu-set li span,.avo-info li span";
  const fitText = roots => {
    for (const r of roots) {
      if (!r.isConnected) continue;
      if (r.closest?.(".tvp-gfx,.tvp-split,.tvp-lbl,.tvp-ovl")) continue;
      for (const el of r.matches?.(FIT_SEL) ? [r] : r.querySelectorAll(FIT_SEL)) {
        if (!(el instanceof HTMLElement) || !el.textContent.trim()) continue;
        const cs = getComputedStyle(el); if (!cs.webkitLineClamp || cs.webkitLineClamp === "none") continue;
        // Each box is fitted once for its text, always from its own type size (never compounding),
        // and never below three quarters of it; a box not laid out yet (or mid-animation, less
        // than a line high) is left alone.
        const key = `${el.textContent.length}:${el.clientWidth}`;
        if (el.dataset.fitKey === key) continue;
        if (!el.dataset.fs0) el.dataset.fs0 = cs.fontSize;
        const fs0 = parseFloat(el.dataset.fs0), lh = parseFloat(cs.lineHeight) || fs0 * 1.3;
        if (!el.clientHeight || el.clientHeight < lh * 0.9 || !el.clientWidth) continue;
        el.dataset.fitKey = key; el.style.fontSize = "";
        let fs = fs0, n = 0;
        while (el.scrollHeight > el.clientHeight + 2 && fs > fs0 * 0.75 && n++ < 6) { fs *= 0.95; el.style.fontSize = `${fs.toFixed(1)}px`; }
        // Still too long at the smallest size: whole sentences are taken off the end until the rest
        // fits (never a cut sentence, never a "…"); a single sentence is left whole.
        if (el.scrollHeight > el.clientHeight + 2 && el.children.length === 0) {
          const parts = el.textContent.match(/[^।.!?]+[।.!?]+["'’”]?\s*|[^।.!?]+$/g) || [];
          while (parts.length > 1 && el.scrollHeight > el.clientHeight + 2) { parts.pop(); el.textContent = parts.join("").trim(); }
          el.dataset.fitKey = `${el.textContent.length}:${el.clientWidth}`;
        }
      }
    }
  };
  let fitT = 0;
  new MutationObserver(ms => { for (const m of ms) if (m.type === "childList" && m.addedNodes.length) fitQ.add(m.target); if (fitQ.size && !fitT) fitT = requestAnimationFrame(() => { fitT = 0; const roots = [...fitQ]; fitQ.clear(); fitText(roots); setTimeout(() => fitText(roots), 700); }); }).observe(stage, { childList: true, subtree: true });
  // Full screen: the whole frame (picture, logo, strips, every graphic) fills the screen,
  // letterboxed; on phones that cannot make an element full screen (iPhone), the frame covers
  // the page instead.
  const fsOn = () => document.fullscreenElement === fit || document.webkitFullscreenElement === fit || fit.classList.contains("tvp-fsfix");
  const scale = () => {
    const fs = fsOn();
    if (fs) {
      fit.style.height = "";
      const k = Math.min(fit.clientWidth / W, fit.clientHeight / H);
      stage.style.transform = `translate(${(fit.clientWidth - W * k) / 2}px,${(fit.clientHeight - H * k) / 2}px) scale(${k})`; stage.style.setProperty("--k", String(k || 1));
      return;
    }
    const k = Math.min(fit.clientWidth / W, (output ? fit.clientHeight : fit.clientWidth * H / W) / H); stage.style.transform = `scale(${k})`; stage.style.setProperty("--k", String(k || 1)); if (!output) fit.style.height = `${H * (fit.clientWidth / W)}px`;
  };
  const fsExit = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.(); } catch { /* none */ }
    fit.classList.remove("tvp-fsfix"); document.documentElement.classList.remove("tvp-fs-lock"); scale();
  };
  const fsEnter = async () => {
    const req = fit.requestFullscreen || fit.webkitRequestFullscreen;
    let native = false;
    if (req) { try { await req.call(fit); native = true; } catch { /* not allowed */ } }
    if (!native) { fit.classList.add("tvp-fsfix"); document.documentElement.classList.add("tvp-fs-lock"); }
    try { await screen.orientation?.lock?.(channel === "h" ? "landscape" : "portrait"); } catch { /* not supported */ }
    scale();
  };
  host.querySelector(".tvp-fsb")?.addEventListener("click", () => fsOn() ? fsExit() : fsEnter());
  host.querySelector(".tvp-fs-exit")?.addEventListener("click", fsExit);
  const fsChange = () => { fit.classList.toggle("tvp-fsnative", document.fullscreenElement === fit || document.webkitFullscreenElement === fit); scale(); };
  document.addEventListener("fullscreenchange", fsChange); document.addEventListener("webkitfullscreenchange", fsChange);
  const ro = new ResizeObserver(scale); ro.observe(fit); scale();

  const st = { tv: null, ctl: null, queue: [], skew: 0, alive: true, muted: muted ?? (mode === "app" ? false : !output), audio: null, current: null, shownBreaking: "", flash: 0, stalledSince: 0, playing: false, ws: null, dumpUntil: 0, pkgTimer: null };
  // (for the channel's own soak tests: ?rxdebug exposes this screen's state, read-only use)
  if (/[?&]rxdebug/.test(location.search)) (window.__rx ||= []).push(st);
  const keepOrder = mode === "app" && !output && !fixedScene;
  // A remounted player also starts from the channel's data and control state it had a moment ago,
  // so it draws at once instead of showing an empty stage while it fetches them again.
  if (keepOrder && RUNNING[channel] && Date.now() - RUNNING[channel].at < 120e3) { const r = RUNNING[channel]; st.seq = r.seq; st.tv = r.tv; st.ctl = r.ctl; st.skew = r.skew || 0; }
  if (keepOrder && !st.tv && LAST[channel] && Date.now() - LAST[channel].at < 60e3) { st.tv = LAST[channel].tv; st.skew = LAST[channel].skew || 0; }
  if (keepOrder && !st.ctl && LAST[`ctl-${channel}`]) st.ctl = LAST[`ctl-${channel}`];
  const now = () => Date.now() + st.skew;
  const auth = key ? { ch: channel, key } : guestToken ? { t: guestToken } : mode === "app" ? { viewer: 1 } : {};

  /* sound */
  // Browsers let a page start sound only after the viewer has touched it (some, for sites the
  // viewer visits often, at once). The app starts with sound where it may; otherwise it plays
  // muted and turns sound on at the first tap or key press anywhere on the page.
  const soundBtn = host.querySelector(".tvp-sound"), tapHint = host.querySelector(".tvp-taphint");
  // On iPhone, page sound otherwise counts as a game sound and is silenced by the ringer switch.
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* older Safari */ }
  try { st.audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* none */ }
  const wake = () => { try { if (st.audio && st.audio.state !== "running") st.audio.resume(); } catch { /* none */ } };
  const unmute = () => {
    if (!st.alive) return;
    st.muted = false; st.ytMuted = false; if (soundBtn) soundBtn.hidden = true;
    wake();
    // (on an iPhone or Safari: the sound is known to be allowed once this tap's video plays on with it)
    setTimeout(() => { try { const y = st.yt; if (y?.ready && st.ytOwner && y.player.getPlayerState() === 1 && !y.player.isMuted()) st.ytUnlocked = true; } catch { /* none */ } }, 1800);
    st.current?.slots.forEach(sl => { sl.setMuted?.(false); sl.play?.(); });
    // (the viewer's own tap: the YouTube video may try its sound even on an iPhone; refused, the
    // watchdog brings it back muted at once)
    try { if (st.ytOwner && !st.muted) st.yt?.player?.unMute(); } catch { /* none */ }
    startBed(st.current?.scene);
    // A story on screen (AVO or the bulletin) is read from the moment the sound comes on.
    if (st.current?.box?.isConnected) st.resumeVoice?.();
  };
  const firstTouch = () => { wake(); if (st.muted) unmute(); };
  if (mode === "app") {
    const touched = () => { st.gestureAt = Date.now(); keepAwake(); };
    ["pointerdown", "keydown", "touchend"].forEach(ev => document.addEventListener(ev, touched, { passive: true, capture: true }));
    st.offGesture = () => ["pointerdown", "keydown", "touchend"].forEach(ev => document.removeEventListener(ev, touched, { capture: true }));
  }
  // The screen stays on while the channel plays in the app (the watch page, full screen or not):
  // a phone no longer dims and locks in the middle of the programme.
  async function keepAwake() {
    if (mode !== "app" || !tapUnmute || !st.alive || document.hidden || st.wake || !navigator.wakeLock) return;
    try { st.wake = await navigator.wakeLock.request("screen"); st.wake.addEventListener("release", () => { st.wake = null; }); } catch { st.wake = null; }
  }
  const onVisible = () => {
    if (document.hidden || !st.alive) return;
    st.backAt = Date.now();
    keepAwake(); wake();
    // Back on screen (a phone unlocked, the app reopened): the video on air plays on at once.
    const y = st.yt; if (st.ytOwner && y?.ready && y.state !== 1) { try { if (!canSound()) y.player.mute(); y.player.playVideo(); } catch { /* none */ } }
  };
  document.addEventListener("visibilitychange", onVisible);
  keepAwake();
  // A player that starts muted on purpose (the home page's) waits for its own sound button.
  if (mode === "app" && tapUnmute) { ["pointerdown", "keydown", "touchend", "click"].forEach(ev => document.addEventListener(ev, firstTouch, { passive: true })); }
  if (mode === "app" && st.muted && soundBtn) soundBtn.hidden = false;
  // Music under the headline flash, the "up next" card and the bulletin (faster for the bulletin).
  // Each kind of graphic has its own music; the channel ID plays its signature, and the bulletin
  // opens with the signature under its channel ID, then its own music.
  const BEDS = { heads: { style: "heads", duck: 0.6 }, flash: { style: "headlines" }, upnext: { style: "upnext" }, bulletin: { style: "bulletin" }, weather: { style: "weather" }, market: { style: "market" }, avo: { style: "avo", duck: 0.7 },
    // The segments: each its own music (the newsreader's lines over it, softer).
    "seg:kolkata10": { style: "bulletin", duck: 0.6 }, "seg:city": { style: "weather", duck: 0.7 }, "seg:world": { style: "headlines", duck: 0.6 }, "seg:bangladesh": { style: "headlines", duck: 0.6 },
    "seg:sports": { style: "market", duck: 0.6 }, "seg:entertainment": { style: "market", duck: 0.7 }, "seg:lifestyle": { style: "avo", duck: 0.8 }, "seg:numbers": { style: "market", duck: 0.8 }, "seg:onthisday": { style: "avo", duck: 0.8 }, "seg:soth": { style: "avo", duck: 0.7 } };
  function startBed(sc) {
    const kind = sc?.graphic?.kind === "seg" ? `seg:${sc.graphic.name}` : sc?.graphic?.kind;
    // Music under everything the channel draws itself; only YouTube videos (and live sources) carry
    // their own sound. A graphic with no music of its own gets the soft bed; a breaking card plays
    // its sting (its own music); the channel ID plays its signature.
    const spec = BEDS[kind] || (sc?.graphic && !(sc.sources || []).length && !["breaking", "ident", "explainer"].includes(kind) && !(kind === "breaking" && sc.graphic.music) ? { style: "avo", duck: 0.6 } : null);
    if (!spec || st.muted || !st.audio || !loud || st.bed || Date.now() < (st.breakUntil || 0)) return;
    wake();
    const gone = (now() - (sc.startAt || now())) / 1000, left = Math.max(2, (sc.dur || 10) - gone);
    // With the newsreader reading the stories, the bulletin's music stays on as the bed under
    // the voice, a little softer so the words stay clear.
    const duck = kind === "bulletin" && (st.tv?.bulletin || []).some(b => b.voice) ? 0.62 : 1;
    // HEADLINES opens with its own stinger, then its signature music under the newsreader.
    if (kind === "heads" && gone < HEADS_STING) { headsSig(st.audio); st.bed = newsBed(st.audio, left - (HEADS_STING - gone), { ...spec, delay: HEADS_STING - gone }); return; }
    if (kind === "bulletin" && gone < 4.5) { identSig(st.audio); st.bed = newsBed(st.audio, left - (4.5 - gone), { ...spec, delay: 4.5 - gone, duck }); return; }
    st.bed = newsBed(st.audio, left, spec);
  }
  soundBtn?.addEventListener("click", unmute);
  // A browser that will not start a YouTube video with sound: only the videos are muted (a tap on
  // the sound button brings them back); the channel's music, the newsreader and the stings go on.
  const soundOff = () => { st.ytMuted = true; st.ytMutedAt = Date.now(); if (soundBtn) soundBtn.hidden = false; };
  // May a YouTube video start with sound? Only after the viewer has touched the page (browsers
  // refuse sound before that, and the video then stalls on YouTube's red play button); after the
  // sound was refused, only once the viewer has touched the page again.
  // iPhones, iPads and Safari refuse a YouTube video with sound started by the page (it then sits
  // on YouTube's red play button): there every video starts muted, and with sound only once the
  // viewer's own tap on the sound button has been seen to work.
  const WEBKIT = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || (/Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/.test(navigator.userAgent));
  const canSound = () => !st.muted && (!WEBKIT || st.ytUnlocked) && (navigator.userActivation ? navigator.userActivation.hasBeenActive : !!st.gestureAt) && (!st.ytMuted || (st.gestureAt || 0) > (st.ytMutedAt || 0));
  // The holding frame over the YouTube player: the video's still (or the studio) with a soft
  // spinner, from the moment a video is loaded until it really plays, and again whenever it pauses
  // or stalls, so YouTube's red play button, its pause sign and a black frame never show.
  let holdT = 0, holdWant = true;
  const ytHold = (on, delay = 0) => {
    const h = host.querySelector(".tvp-ythold"); if (!h) return;
    if (on === holdWant && (on || holdT)) return;
    holdWant = on; clearTimeout(holdT); holdT = 0;
    const set = () => { holdT = 0; h.classList.toggle("on", on); if (on) { const id = st.nowYt?.id, im = h.querySelector("img"), u = id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : STUDIO_WIDE; if (im.dataset.u !== u) { im.dataset.u = u; im.src = u; } } };
    delay ? (holdT = setTimeout(set, delay)) : set();
  };
  // Some phones (iPhone in Low Power Mode) start a YouTube video only from a tap inside it: the
  // cover over it is lifted, with a hint, until it plays. The one player then plays every video.
  // The YouTube player never keeps the focus (a focused player shows its own pause button).
  const unfocusYt = () => { host.querySelectorAll("iframe").forEach(f => { f.tabIndex = -1; if (document.activeElement === f) f.blur(); }); try { if (document.activeElement?.tagName === "IFRAME") { document.activeElement.blur(); window.focus(); } } catch { /* none */ } };
  const needTap = on => { if (on) ytHold(true); else if (host.querySelector(".tvp-ytlayer")?.classList.contains("tap")) st.tapDone = Date.now(); host.querySelector(".tvp-ytlayer")?.classList.toggle("tap", on); host.querySelector(".tvp")?.classList.toggle("yt-tap", on); if (tapHint) tapHint.hidden = !on; host.classList.toggle("tvp-needtap", !!on); };

  /* like and share (app) */
  const likeBtn = host.querySelector(".tvp-like"), shareBtn = host.querySelector(".tvp-share");
  const liked = () => { try { return JSON.parse(localStorage.getItem("rw-tv-liked") || "[]"); } catch { return []; } };
  function showLike() {
    if (!likeBtn) return;
    const id = st.nowYt?.id; likeBtn.hidden = !id; if (!id) return;
    likeBtn.classList.toggle("on", liked().includes(id)); likeBtn.dataset.id = id;
    fetch(`/api/tv/like?id=${encodeURIComponent(id)}`).then(r => r.json()).then(d => { if (likeBtn.dataset.id === id) likeBtn.querySelector("span").textContent = bnDigits(d.likes || 0); }).catch(() => {});
  }
  likeBtn?.addEventListener("click", async () => {
    const id = likeBtn.dataset.id; if (!id) return;
    const list = liked(), undo = list.includes(id);
    try { localStorage.setItem("rw-tv-liked", JSON.stringify(undo ? list.filter(x => x !== id) : [...list, id].slice(-500))); } catch { /* private mode */ }
    likeBtn.classList.toggle("on", !undo);
    const d = await fetch("/api/tv/like", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, undo }) }).then(r => r.json()).catch(() => null);
    if (d && likeBtn.dataset.id === id) likeBtn.querySelector("span").textContent = bnDigits(d.likes || 0);
  });
  shareBtn?.addEventListener("click", async () => {
    const url = `${location.origin}/watch`, title = st.nowYt?.title ? `${st.nowYt.title} · রাষ্ট্রিক্স টিভি` : "রাষ্ট্রিক্স টিভি · লাইভ";
    try { if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); const lb = shareBtn.querySelector("b"); lb.textContent = "লিংক কপি হয়েছে"; setTimeout(() => { lb.textContent = "শেয়ার করুন"; }, 2000); } } catch { /* cancelled */ }
  });

  /* ---------- sources ---------- */
  // In the app one YouTube player stays for the whole visit and each video is loaded into it:
  // a phone that needs a tap to start video then needs it only once, and there is only ever
  // one video player on the page.
  function sharedYT(el, src, offset) {
    // Each video starts from its first second (a viewer who joins mid-video sees it whole).
    const layer = $(".tvp-ytlayer"), token = {}, start = Math.floor(src.in || 0);
    el.classList.add("tvs-shared");
    el.innerHTML = `<img class="tvs-poster" src="https://i.ytimg.com/vi/${esc(src.id)}/hqdefault.jpg" alt="" onerror="this.hidden=true">`;
    st.ytOwner = token; st.ytPoster = el; st.nowYt = { id: src.id, title: src.title || "" }; layer.hidden = false; layer.classList.remove("pre"); showLike();
    ytHold(true);
    const load = () => {
      const y = st.yt;
      if (!y?.ready || st.ytOwner !== token) return;
      // A record of this start (sent once it plays, or after ten seconds).
      if (mode === "app" && !st.ytDiag) { st.ytDiag = { t0: Date.now(), preAgo: y.preAt ? Date.now() - y.preAt : -1, rolled: y.rolling === src.id, pre: y.pre === src.id, preState: y.state, muted: !!st.muted, seq: [] }; setTimeout(() => sendDiag(), 8000); }
      try {
        y.ended = false;
        if (ytIsBad(src.id)) { y.ended = true; y.pre === src.id && (y.pre = null); return; }
        if (y.pre === src.id) { y.pre = null; y.preloading = false; y.rolling = null; let at = 0; try { at = y.player.getCurrentTime() || 0; } catch { /* none */ } if (Math.abs(at - start) > 0.6) y.player.seekTo(start, true); canSound() ? (st.ytMuted = false, y.player.unMute(), diagMark(91)) : y.player.mute(); y.player.playVideo(); }
        else { y.pre = null; y.player.loadVideoById({ videoId: src.id, startSeconds: start }); canSound() ? (st.ytMuted = false, y.player.unMute()) : y.player.mute(); }
        if (!canSound() && !st.muted && soundBtn) soundBtn.hidden = false;
      } catch { /* none */ }
      watch();
    };
    // The watchdog (every 0.3 s while this video is on): the picture is shown only while its clock
    // really moves; not moving, it is covered at once by the holding frame (YouTube's buttons,
    // title and black never show); stuck, it is started again muted (allowed everywhere), and if it
    // still will not move, our own "tap to play" is shown, the tap landing on the player itself.
    let wd = 0;
    const watch = () => {
      clearInterval(wd);
      const w = { lastT: -1, since: Date.now(), n: 0, tapped: false };
      wd = setInterval(() => {
        if (!st.alive || st.ytOwner !== token) { clearInterval(wd); return; }
        const y = st.yt; if (!y?.ready) return;
        let t = 0, s = -1; try { t = y.player.getCurrentTime() || 0; s = y.player.getPlayerState(); } catch { /* none */ }
        const moving = s === 1 && t > w.lastT + 0.04; w.lastT = Math.max(w.lastT, t);
        if (moving) {
          w.since = 0; w.n = 0; st.ytMovedAt = Date.now();
          if (Date.now() - (st.tapDone || 0) < 2000) w.tapped = true;
          if (layer.classList.contains("tap")) { w.tapped = true; needTap(false); if (WEBKIT) st.ytUnlocked = st.ytUnlocked || !st.muted && !y.player.isMuted?.(); }
          // (after a tap YouTube shows its own buttons for a few seconds: still covered then)
          ytHold(false, w.tapped ? 3000 : 120); w.tapped = false;
          return;
        }
        if (s === 0 || y.ended || Date.now() < (st.breakUntil || 0)) return;   // over, or held by a breaking
        w.since ||= Date.now();
        const stuck = Date.now() - w.since;
        if (stuck > 450 && !layer.classList.contains("tap")) ytHold(true);
        if (stuck > 1500 && w.n === 0) { w.n = 1; diagMark(92); try { if (!st.muted && !st.ytMuted) soundOff(); y.player.mute(); y.player.playVideo(); } catch { /* none */ } }
        else if (stuck > 3000 && w.n === 1) { w.n = 2; diagMark(93); try { y.player.mute(); y.player.playVideo(); } catch { /* none */ } }
        else if (stuck > 4500 && w.n === 2) {
          w.n = 3; let bad = ""; try { bad = y.player.getVideoData()?.errorCode || ""; } catch { /* none */ }
          if (bad) { ytFailed(src.id, 150); y.ended = true; } else { diagMark(94); needTap(true); }
        }
      }, 300);
    };
    st.ytLoad = load;
    loadYT().then(YT => {
      if (!YT || !st.alive || st.ytOwner !== token) return;
      if (st.yt) return load();   // made already (possibly early, with this very video loading)
      makeYT(YT, src.id, start, false);
    });
    return {
      el, src,
      destroy() { if (st.ytOwner !== token) return; st.ytOwner = null; st.nowYt = null; showLike(); layer.hidden = true; try { st.yt?.player?.pauseVideo(); } catch { /* none */ } needTap(false); },
      play() { try { st.yt?.player?.playVideo(); } catch { /* none */ } },
      // (sound only where the page may give it: an iPhone pauses a video unmuted by the page)
      setMuted(m) { try { m || !canSound() ? st.yt?.player?.mute() : st.yt?.player?.unMute(); } catch { /* none */ } },
      stalled: () => st.yt?.state === 3 && Date.now() - st.yt.since > 10000,
      playing: () => st.yt?.state === 1, shared: true
    };
  }
  // The one YouTube player of the visit. It is made early when it can be: while the channel opens
  // on its own graphics (AVO stories, a segment), the player is made hidden and muted with the
  // first video loading in it, so the first video plays the moment its turn comes instead of
  // waiting for YouTube's player to be built and the video to buffer (four or five seconds).
  // Videos YouTube refused on this screen (id → when): not tried again for ten minutes.
  const ytBad = new Map();
  const ytFailed = (id, code) => { if (!id) return; ytBad.set(id, Date.now()); if (st.nowYt?.id === id) { st.ytDiag ||= { t0: Date.now(), seq: [], pre: false, preState: 0, preAgo: -1, rolled: false, muted: !!st.muted }; diagMark(96); diagMark(Number(code) || 0); sendDiag(); } };
  const ytIsBad = id => { const t = ytBad.get(id); return !!t && Date.now() - t < 600e3; };
  function makeYT(YT, id, start, early) {
    const layer = $(".tvp-ytlayer");
    st.yt = { state: -1, since: Date.now(), ready: false, pre: early ? id : null, preloading: early };
    if (early) layer.classList.add("pre");
    st.yt.player = new YT.Player(layer.querySelector(".tvs-yt"), { width: "100%", height: "100%", videoId: id,
      playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, cc_load_policy: 0, playsinline: 1, fs: 0, autoplay: 1, mute: early || !canSound() ? 1 : 0, start, origin: location.origin },
      events: {
        onReady: e => {
          st.yt.ready = true;
          if (st.ytOwner) { canSound() ? e.target.unMute() : e.target.mute(); st.ytLoad?.(); }   // its turn came while it was being made
          else { e.target.mute(); e.target.playVideo(); }   // early: start buffering (it pauses on its first frame)
        },
        onStateChange: e => {
          st.yt.state = e.data; st.yt.since = Date.now();
          if (st.ytDiag) st.ytDiag.seq.push([Date.now() - st.ytDiag.t0, e.data]);
          // A video loaded in advance waits, paused and buffered, until its turn.
          if (st.yt.preloading && !st.ytOwner) { if (e.data === 1) { e.target.pauseVideo(); st.yt.preloading = false; } return; }
          if (e.data === 2 && st.ytOwner && !st.muted && !st.ytMuted && st.ytDiag && Date.now() - st.ytDiag.t0 < 6000) { diagMark(95); soundOff(); try { e.target.mute(); e.target.playVideo(); } catch { /* none */ } }
          if (e.data === 0) st.yt.ended = true; ytMaskState(layer, e.data, e.data === 1 && !!st.ytPoster?.querySelector(".tvs-poster")); if (e.data === 1) {
            liftPoster(st.ytPoster); needTap(false); noCaptions(e.target); unfocusYt();
          }
        },
        // YouTube will not play this video: remembered by its id (it may be the one loaded in
        // advance), so its turn is given up at once instead of standing on a still.
        onError: e => { let id = ""; try { id = e.target.getVideoData()?.video_id || ""; } catch { /* none */ } ytFailed(id || st.yt.pre || st.nowYt?.id, e.data); if (!st.yt.pre || st.yt.pre !== id) { st.yt.state = 0; st.yt.ended = true; } }
      } });
  }
  // The next video is loaded into the one player while the flash or the "up next" card is on
  // (the player is invisible then), so it plays the moment its turn comes, without a wait.
  // The last four seconds of the "up next" card: the video loaded behind it starts playing,
  // muted and unseen, so that when its turn comes it is already running (its decoder warm, its
  // first seconds buffered) and the card hands over at once. Its turn then takes it back to its
  // start, which is already loaded.
  function preRoll() {
    const q = st.seq, y = st.yt;
    // A video started early whose turn was then taken by something else (an ad break, the bulletin):
    // it is paused and put back to its start, so it never plays on, unseen, under another item.
    if (y?.ready && y.rolling && !st.ytOwner && !(q?.item?.type === "upnext" && q.item.video?.ytId === y.rolling)) {
      try { y.player.pauseVideo(); y.player.seekTo(y.preStart || 0, true); } catch { /* none */ }
      y.rolling = null;
    }
    if (!q || q.item?.type !== "upnext" || !y?.ready || st.ytOwner || !y.pre || y.pre !== q.item.video?.ytId || y.rolling === y.pre) return;
    // (four seconds before the card ends: Safari and iPhones take up to three to get a video moving)
    if (now() - q.start < Math.max(0.5, q.item.dur - 4) * 1000) return;
    y.rolling = y.pre; y.preloading = false;
    try { y.player.mute(); y.player.playVideo(); } catch { /* none */ }
  }
  const diagMark = m => { const d = st.ytDiag; if (d && !d.sent) d.seq.push([Date.now() - d.t0, m]); };
  function sendDiag(extra = {}) {
    const d = st.ytDiag; if (!d || d.sent) return; d.sent = true; st.ytDiag = null;
    const ua = navigator.userAgent, plat = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : /Mac/.test(ua) ? "mac" : /Windows/.test(ua) ? "windows" : "other";
    const body = JSON.stringify({ plat, ch: channel, pre: d.pre, preState: d.preState, preAgo: d.preAgo, rolled: d.rolled, muted: d.muted, seq: d.seq, card: st.lastCardMs || 0, timeout: !!st.lastCardTimeout, ...extra });
    try { navigator.sendBeacon ? navigator.sendBeacon("/api/tv/diag", new Blob([body], { type: "application/json" })) : fetch("/api/tv/diag", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }); } catch { /* none */ }
  }
  function preloadYT(want) {
    if (want && !st.yt && !st.ytOwner && !st.ytMaking) { st.ytMaking = true; loadYT().then(YT => { st.ytMaking = false; if (YT && st.alive && !st.yt && !st.ytOwner) makeYT(YT, want.id, Math.floor(want.at || 0), true); }); return; }
    const y = st.yt;
    if (!want || !y?.ready || st.ytOwner || y.pre === want.id) return;
    y.pre = want.id; y.preloading = true; y.preAt = Date.now(); y.preStart = Math.floor(want.at || 0); y.rolling = null;
    $(".tvp-ytlayer")?.classList.add("pre"); ytHold(true);
    try { y.player.mute(); y.player.loadVideoById({ videoId: want.id, startSeconds: Math.floor(want.at || 0) }); } catch { y.pre = null; y.preloading = false; }
  }
  const ytPos = id => { try { return st.nowYt?.id === id ? st.yt?.player?.getCurrentTime?.() || 0 : 0; } catch { return 0; } };
  // An uploaded clip that must not stop (the AVO's full picture, a clip among its pictures, an
  // explainer's clip): if it stands still while it should play, it is told to play; still stuck,
  // it is loaded again at the same moment (from a fresh address every other time); stuck twice at
  // the same moment, it steps a second past it; an error loads it again at once. Refused sound, it
  // goes on muted. Several clips play one after another. It stops watching when it leaves the screen.
  function guardVid(v, { list = [v.currentSrc || v.src], at = 0 } = {}) {
    if (!v || v.dataset.g) return; v.dataset.g = "1";
    let i = 0, last = -1, still = Date.now(), tries = 0, stuckAt = -1, stuckN = 0;
    const base = () => list[i % list.length];
    const go = () => { const p = v.play(); if (p?.catch) p.catch(() => { if (!v.muted) { v.muted = true; v.play().catch(() => {}); } }); };
    // (the last frame stays on screen over a reload, until the picture moves again)
    const hold = () => {
      if (v.readyState < 2 || !v.videoWidth || v.parentElement?.querySelector(":scope > .tvs-hold")) return;
      try {
        const cv = document.createElement("canvas"); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext("2d").drawImage(v, 0, 0);
        cv.className = "tvs-hold"; cv.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:${getComputedStyle(v).objectFit || "cover"};pointer-events:none`; v.after(cv);
        const from = v.currentTime, off = () => { if (!v.isConnected || (!v.paused && v.readyState >= 3 && Math.abs(v.currentTime - from) > 0.2)) { cv.remove(); v.removeEventListener("timeupdate", off); } };
        v.addEventListener("timeupdate", off); setTimeout(() => cv.remove(), 30000);
      } catch { /* none */ }
    };
    const load = (t, fresh) => {
      hold();
      const u = base(); v.src = fresh ? `${u}${u.includes("?") ? "&" : "?"}r=${Date.now()}` : u;
      if (t > 0.3) v.addEventListener("loadedmetadata", () => { try { v.currentTime = Math.min(t, Math.max(0, (v.duration || t + 1) - 0.4)); } catch { /* none */ } }, { once: true });
      go();
    };
    if (at > 0.5) v.addEventListener("loadedmetadata", () => { try { const d = v.duration || 0; v.currentTime = d ? at % d : at; } catch { /* none */ } }, { once: true });
    if (list.length > 1) { v.loop = false; v.addEventListener("ended", () => { i++; last = -1; still = Date.now(); load(0, false); }); }
    v.addEventListener("error", () => { if (!v.isConnected) return; setTimeout(() => { if (v.isConnected) { tries++; load(Math.max(0, last), tries % 2 === 0); } }, 800); });
    go();
    const wd = setInterval(() => {
      if (!v.isConnected || !st.alive) { clearInterval(wd); return; }
      if (document.hidden || Date.now() < (st.breakUntil || 0)) { still = Date.now(); return; }
      const t = v.currentTime;
      if (t !== last && !(v.paused && !v.ended)) { last = t; still = Date.now(); tries = 0; return; }
      if (v.ended && !v.loop && list.length < 2) return;
      const for_ = Date.now() - still;
      if (for_ > 2500 && tries === 0) { tries = 1; go(); return; }
      if (for_ > 5000 + tries * 2000) {
        tries++; still = Date.now();
        if (Math.abs(t - stuckAt) < 0.5) stuckN++; else { stuckAt = t; stuckN = 1; }
        load(stuckN >= 2 ? t + 1 : t, tries % 2 === 0);
      }
    }, 1000);
  }
  function makeSource(el, src, offset, isMain, solo) {
    // (a Facebook link saved as another kind of feed, such as an HLS stream, is a Facebook live)
    if (src.kind !== "fb" && /^https:\/\/(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.watch)\//i.test(String(src.url || ""))) src = { ...src, kind: "fb" };
    const slot = { el, src, destroy() {}, setMuted() {}, stalled: () => false };
    const mute = () => st.muted || !isMain;
    if (src.kind === "yt" && src.id && mode === "app" && isMain && solo) return sharedYT(el, src, offset);
    if (src.kind === "yt" && src.id) {
      // The YouTube player is laid out at the size it is seen at (the stage is 1080 or 1920 wide
      // and scaled down), so phones do not draw a full-HD video layer and run out of memory.
      el.innerHTML = `<div class="tvs-ytwrap"><div class="tvs-yt"></div></div><img class="tvs-poster" src="https://i.ytimg.com/vi/${esc(src.id)}/hqdefault.jpg" alt="" onerror="this.hidden=true"><div class="tvp-shield"></div>`;
      let player = null, state = -1, since = Date.now();
      loadYT().then(YT => {
        if (!YT || !st.alive || !el.isConnected) return;
        player = new YT.Player(el.querySelector(".tvs-yt"), { width: "100%", height: "100%", videoId: src.id,
          playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, iv_load_policy: 3, cc_load_policy: 0, playsinline: 1, fs: 0, autoplay: 1, mute: mute() ? 1 : 0, start: Math.floor((src.in || 0) + offset), ...(src.out ? { end: Math.floor(src.out) } : {}), origin: location.origin },
          events: { onError: () => { state = 0; since = Date.now(); }, onStateChange: e => { state = e.data; since = Date.now(); ytMaskState(el, e.data, e.data === 1 && !!el.querySelector(".tvs-poster")); if (e.data === 1) { liftPoster(el); played(); noCaptions(e.target); } }, onReady: e => { mute() ? e.target.mute() : e.target.unMute(); e.target.playVideo(); } } });
      });
      // If the phone blocks autoplay (iPhone Low Power Mode, data saver), the cover that keeps
      // viewers off YouTube's controls is lifted after a few seconds so YouTube's own play button
      // can be tapped; it comes back once the video plays.
      const blocked = setTimeout(() => {
        if (!st.alive || !el.isConnected || state === 1 || !isMain || output) return;
        el.classList.add("tap-play");
        el.insertAdjacentHTML("beforeend", `<span class="tvs-hint">▶ ভিডিও চালাতে ট্যাপ করুন</span>`);
      }, 5000);
      const played = () => { el.classList.remove("tap-play"); el.querySelector(".tvs-hint")?.remove(); };
      slot.destroy = () => { clearTimeout(blocked); try { player?.destroy(); } catch { /* none */ } };
      slot.play = () => { try { player?.playVideo(); } catch { /* none */ } };
      slot.setMuted = m => { try { m || !isMain ? player?.mute() : player?.unMute(); } catch { /* none */ } };
      slot.stalled = () => state === 3 && Date.now() - since > 10000;
      slot.playing = () => state === 1;
      slot.ended = () => state === 0;
      const moved = setInterval(() => { if (!el.isConnected) { clearInterval(moved); return; } if (state === 1 && isMain) st.ytMovedAt = Date.now(); }, 1000);
    } else if (["clip", "hls", "whep", "guest"].includes(src.kind)) {
      el.innerHTML = `<video playsinline autoplay ${mute() ? "muted" : ""}></video><div class="tvp-shield"></div>${src.kind === "guest" && src.name ? `<span class="tvs-name"><b>${esc(src.name)}</b>${src.title ? `<small>${esc(src.title)}</small>` : ""}</span>` : ""}`;
      const v = el.querySelector("video"); let extra = null, last = 0, lastT = Date.now();
      v.muted = mute();
      // A clip starts with sound only where the browser allows it; refused, it starts muted at once
      // (never sitting paused), and takes its sound with the viewer's tap like every video.
      let clipT0 = Date.now(), clipMoved = 0, clipErr = false, clipWd = 0;
      if (src.kind === "clip") {
        v.preload = "auto"; v.src = src.url;
        const at0 = (src.in || 0) + offset;
        if (at0 > 0.5) v.addEventListener("loadedmetadata", () => { try { v.currentTime = at0; } catch { /* none */ } }, { once: true });
        // Sound refused (an iPhone without the viewer's tap): the clip plays on muted and the sound
        // button shows, so the viewer's tap brings the sound back. Refused even muted (an iPhone in
        // Low Power Mode): a "tap to play" button over the picture, and the viewer's tap starts it.
        const tapToPlay = () => {
          if (!isMain || output || el.querySelector(".tvs-tap")) return;
          el.classList.add("tap-play"); el.dataset.tapAt = String(Date.now());
          const b = document.createElement("button"); b.type = "button"; b.className = "tvs-hint tvs-tap"; b.textContent = "▶ ভিডিও চালাতে ট্যাপ করুন";
          b.addEventListener("click", () => { v.muted = !!st.muted; v.play().then(() => { b.remove(); el.classList.remove("tap-play"); if (!st.muted) { st.ytMuted = false; if (soundBtn) soundBtn.hidden = true; } }).catch(() => { v.muted = true; v.play().then(() => b.remove()).catch(() => {}); }); });
          el.append(b);
        };
        const go = () => { const pr = v.play(); if (pr?.catch) pr.catch(() => { if (!v.muted && isMain && !output) soundOff(); v.muted = true; v.play().then(() => el.querySelector(".tvs-tap")?.remove()).catch(tapToPlay); }); };
        v.addEventListener("playing", () => { clipErr = false; el.querySelector(".tvs-tap")?.remove(); el.classList.remove("tap-play"); });
        // A clip never freezes on air: one that stops (a dropped connection, a bad stretch of the
        // file, an error) is loaded again AT THE PLACE IT HAD REACHED, never from the top, as often
        // as it takes; stuck twice at the same place, it steps a second past the bad stretch.
        let lastT = -1, tries = 0, tryAt = 0, good = at0, stuckAt = -1, stuckN = 0, reloading = false;
        const reload = () => {
          if (reloading || !el.isConnected) return; reloading = true;
          if (Math.abs(good - stuckAt) < 0.5) stuckN++; else { stuckAt = good; stuckN = 0; }
          const t = good + (stuckN >= 1 ? stuckN : 0), dur = v.duration;
          // (every other reload asks for a fresh copy, past a copy that went bad on the way)
          const url = tries % 2 ? `${src.url}${src.url.includes("?") ? "&" : "?"}r=${Date.now() % 1e6}` : src.url;
          // (the last frame stays on screen, over the reload, until the picture moves again)
          if (v.videoWidth && !el.querySelector(".tvs-hold")) try {
            const cv = document.createElement("canvas"); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext("2d").drawImage(v, 0, 0);
            cv.className = "tvs-hold"; cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none"; v.after(cv);
            const off = () => { if (v.currentTime > t - 0.5 || !el.isConnected) { cv.remove(); v.removeEventListener("timeupdate", off); } };
            v.addEventListener("timeupdate", off); setTimeout(() => cv.remove(), 20000);
          } catch { /* none */ }
          const back = () => { reloading = false; try { if (t > 0.3 && !(dur && t >= dur - 0.3)) v.currentTime = t; } catch { /* none */ } go(); };
          v.addEventListener("loadedmetadata", back, { once: true });
          setTimeout(() => { if (reloading) { reloading = false; go(); } }, 8000);
          try { v.src = url; v.load(); } catch { reloading = false; }
        };
        v.addEventListener("error", () => { clipErr = true; if (st.alive && el.isConnected && !v.ended) setTimeout(reload, 800); });
        go();
        // (every half second: a clip that is not moving is started again, muted from the second try,
        //  loaded again where it was from the second; the waits grow to eight seconds and never stop)
        clipWd = setInterval(() => {
          if (!el.isConnected || !st.alive) { clearInterval(clipWd); return; }
          if (v.ended || Date.now() < (st.breakUntil || 0) || document.hidden) return;
          if (v.currentTime > lastT + 0.01) { lastT = v.currentTime; good = v.currentTime; clipMoved = Date.now(); tries = 0; return; }
          // (waiting for the viewer's tap: up to fifteen seconds, then the channel moves on)
          if (el.querySelector(".tvs-tap")) { if (Date.now() - (+el.dataset.tapAt || 0) < 15000) clipT0 = Date.now(); return; }
          if (reloading || src.out && v.currentTime >= src.out - 0.1) return;
          if (Date.now() - Math.max(clipMoved, clipT0, tryAt, st.backAt || 0) > (tries ? Math.min(8000, 2000 * tries) : 1500)) {
            tries++; tryAt = Date.now();
            // (a viewer's browser may refuse the sound: muted from the second try; never the broadcast output)
            if (tries === 2 && !v.muted && !output) { v.muted = true; if (isMain) soundOff(); }
            if (tries >= 2) reload(); else go();
          }
        }, 500);
      }
      if (src.kind === "hls") playHls(v, src.url, st.ctl?.delay || 0).then(x => { extra = x; v.play().catch(() => {}); }).catch(() => {});
      if (src.kind === "whep") playWhep(v, src.url).then(x => { extra = x; }).catch(() => {});
      if (src.kind === "guest") {
        // A dropped connection is made again at once (well inside the ten seconds after which a
        // stopped source would bring up the standby slate), with the guest's latest tracks.
        let tries = 0, dropped = false;
        const again = () => { dropped = true; if (st.alive && el.isConnected) setTimeout(connectG, Math.min(4000, 500 + 700 * tries++)); };
        const connectG = () => {
          if (!st.alive || (dropped && !el.isConnected)) return;
          // (after a drop a guest has sent again on a new connection: ask the server for it; the
          // recording studio's own programme is put on air again by the studio with its new one)
          const fresh = dropped && !String(src.id).startsWith("studio-");
          const known = fresh ? null : st.room?.guests?.[src.id]?.sessionId ? st.room.guests[src.id] : src.sessionId ? src : null;
          // Rundown items know only the guest's id: ask for their tracks (or VDO.Ninja link).
          const look = known ? Promise.resolve(known) : fetch(`/api/rtc/guest/${encodeURIComponent(src.id)}?${new URLSearchParams(auth)}`).then(r => r.ok ? r.json() : null);
          look.then(g => {
            if (!g || !st.alive || !el.isConnected) return g ? null : again();
            if (g.vdo && !g.sessionId) { el.querySelector("video").outerHTML = `<iframe src="${esc(g.vdo)}" allow="autoplay; fullscreen" title=""></iframe>`; return; }
            if (g.sessionId) pullGuest(v, g, auth).then(pc => {
              if (!st.alive || !el.isConnected) return pc.close();
              extra = pc; setTimeout(() => { if (extra === pc && pc.connectionState === "connected") tries = 0; }, 5000);
              let cut = null;
              pc.addEventListener("connectionstatechange", () => {
                if (extra !== pc) return;
                const s = pc.connectionState;
                const drop = () => { if (extra !== pc) return; extra = null; try { pc.close(); } catch { /* gone */ } again(); };
                if (s === "failed") drop();
                else if (s === "disconnected") { clearTimeout(cut); cut = setTimeout(() => { if (["disconnected", "failed"].includes(pc.connectionState)) drop(); }, 3000); }
                else clearTimeout(cut);
              });
            }).catch(again);
          }).catch(again);
        };
        connectG();   // (the box is placed on the page just after this: it is checked once the tracks are known)
      }
      if (src.kind === "clip" && src.out) v.addEventListener("timeupdate", () => { if (v.currentTime >= src.out) v.pause(); });
      slot.destroy = () => { clearInterval(clipWd); try { extra?.destroy?.(); extra?.close?.(); } catch { /* none */ } v.pause(); v.removeAttribute("src"); v.srcObject = null; };
      slot.setMuted = m => { v.muted = m || !isMain; };
      slot.stalled = () => { if (v.currentTime !== last) { last = v.currentTime; lastT = Date.now(); } return src.kind !== "clip" && Date.now() - lastT > 10000; };
      slot.playing = () => !v.paused && v.readyState >= 2;
      slot.ended = () => v.ended;
      // (cannot play: an error, or no movement for eight seconds)
      slot.dead = () => src.kind === "clip" && !v.ended && (clipErr || Date.now() - Math.max(clipMoved, clipT0, st.breakUntil || 0, st.backAt || 0) > 8000);
    } else if (src.kind === "fb" && src.url) {   // a Facebook live video, through Facebook's player
      // (Facebook's own player: its plain embed always plays muted, so the live had no sound)
      // Where the browser allows its sound only from a tap on the video itself, the cover is lifted
      // so the tap reaches Facebook's player, with a line saying so.
      el.innerHTML = `<div class="tvp-shield"></div>`;
      const tapHere = () => { if (!st.alive || !el.isConnected || !isMain || output) return; el.classList.add("tap-play"); el.querySelector(".tvs-hint")?.remove(); el.insertAdjacentHTML("beforeend", `<span class="tvs-hint">${mode === "app" ? "🔊 শব্দ শুনতে ভিডিওতে একবার ট্যাপ করুন" : "🔊 Tap the video once for its sound"}</span>`); };
      const tapped = () => { el.classList.remove("tap-play"); el.querySelector(".tvs-hint")?.remove(); };
      // The broadcast output, where no one can tap, plays the live's own stream in its own player,
      // relayed by the Worker (src/fbrelay.js), so it goes on air with its sound; Facebook's player
      // takes over if the stream cannot be had.
      let wantMuted = mute(), fb;
      const fbPlayer = () => fbVideo(el, src.url, { muted: wantMuted, onBlocked: tapHere, onTapped: tapped });
      fb = output ? fbRelayVideo(el, src.url, { muted: wantMuted, onFail: () => { if (!st.alive || !el.isConnected) return; fb.destroy(); fb = fbPlayer(); } }) : fbPlayer();
      slot.setMuted = m => { wantMuted = m || !isMain; fb.setMuted(wantMuted); };
      slot.play = () => fb.play();
      slot.destroy = () => fb.destroy();
    } else if (src.kind === "vdo" && src.url) {
      el.innerHTML = `<iframe src="${esc(src.url)}" allow="autoplay; camera; microphone; fullscreen" title=""></iframe><div class="tvp-shield"></div>${src.name ? `<span class="tvs-name"><b>${esc(src.name)}</b></span>` : ""}`;
    } else if (src.kind === "image" && src.url) {
      el.innerHTML = `<img class="tvs-img" src="${esc(src.url)}" alt="">`;
    } else if (src.kind === "continuity") {
      const seg = continuitySeg();
      if (seg?.type === "video") return makeSource(el, { kind: "yt", id: seg.ytId, in: (now() - seg.start) / 1000 }, 0, isMain);
      el.innerHTML = `<div class="tvs-logo"><img src="${LOGO}" alt=""></div>`;
    } else el.innerHTML = `<div class="tvs-logo"><img src="${LOGO}" alt=""></div>`;
    return slot;
  }

  /* ---------- the channel's own running order (no rundown on air) ---------- */
  // The app and the OBS outputs run the full order (up next, channel ID, headlines, bulletins);
  // the control room's monitors follow the shared schedule.
  function continuitySeg() {
    // Viewers (the app and the site) show what the broadcast output has on air, item for item, at
    // the same moment; with no output running, each screen runs the channel's order itself.
    if ((mode === "app" || mode === "program") && !output) { const m = masterSeg(); if (m) return m; }
    if (mode === "app" || output) return localSeg(); const t = now(); return st.tv?.schedule?.find(x => x.start <= t && t < x.start + x.dur * 1000) || null;
  }
  // The broadcast output's item (src/control.js "onair"), as this screen can draw it: AVO stories are
  // sent as their ids and taken from the channel's own list.
  function masterSeg() {
    const o = st.onair; if (!o?.seg || Date.now() - (o.recv || 0) > 75e3) return null;
    const sg = { ...o.seg };
    if (sg.type === "avo") { sg.stories = (sg.ids || []).map(id => (st.tv?.avo || []).find(x => x.id === id)).filter(Boolean); if (!sg.stories.length) return null; }
    // A YouTube video this screen cannot start (an iPhone that wants a tap first, a video YouTube
    // refuses here, or one that has not moved in twelve seconds) is not waited on: the screen runs
    // the channel's order itself until the output moves on to its next item. (Waiting on it, the
    // iPhone app sat on a stuck player and was closed by the phone, again and again.)
    if (mode === "app" && sg.ytId && (sg.type === "video" || sg.type === "ad")) {
      const k = `${sg.ytId}:${sg.start}`;
      if (st.masterSkip === k) return null;
      const drawn = st.current?.scene?.key === (sg.type === "ad" ? `c:ad:${sg.start}` : `c:${sg.ytId}:${sg.start}`) ? st.current.drawnAt || 0 : 0;
      if (ytIsBad(sg.ytId) || host.querySelector(".tvp-ytlayer")?.classList.contains("tap") || (drawn && Date.now() - drawn > 12000 && !((st.ytMovedAt || 0) > drawn))) { st.masterSkip = k; return null; }
    }
    if (st.seq) st.seq.seg = sg;
    return sg;
  }
  // The broadcast output tells the control room what it has on air: at once when it changes, and
  // every 30 seconds.
  function sendOnair(sg, force = false) {
    if (!output || !sg || st.ws?.readyState !== 1) return;
    if (!force && st.onairSentN === sg.n && st.onairSentStart === sg.start) return;
    st.onairSentN = sg.n; st.onairSentStart = sg.start; st.onairAt = Date.now();
    const slim = sg.type === "avo" ? { ...sg, stories: undefined, ids: (sg.stories || []).map(x => x.id) } : sg;
    try { st.ws.send(JSON.stringify({ type: "onair", seg: slim })); } catch { /* reconnects */ }
  }
  // In the app each viewer has their own running order: it starts at the newest video when the
  // viewer opens the channel and goes down the list; a video moves on only when it has played
  // to its end; a headline flash (with the stinger) comes after every video, and an animated
  // "up next" card before the next one. The bulletin is on the clock, the same for everyone: two
  // minutes from every :00 and :30 (a viewer who opens the channel at 4:01 joins it a minute in).
  // It cuts into whatever is playing, and that video is picked up again after it, where it was
  // left. What the control room puts on air (live, manual takes, rundowns, standby, breaking) is
  // also the same for every viewer at the same moment.
  const QUARTER = 900e3, UPNEXT = 6;
  const bulletinMs = slot => (slot / 60e3) % 30 === 0 ? 120e3 : 65e3;   // :00 and :30 two minutes; :15 and :45 sixty-five seconds
  const upnext = v => ({ type: "upnext", video: v, dur: UPNEXT, sting: false });
  // HEADLINES (the Headlines desk, src/headlines.js): at :58 and :28 India time (or the desk's
  // times), straight into the bulletin at :00 and :30. Like the bulletin it never cuts into a video:
  // it starts when the item on air ends, within four minutes of its time. A five-second stinger,
  // then each headline for its ten seconds (longer when the newsreader needs it).
  const HEADS_WIN = 4 * 60e3, HEADS_STING = 5, IST_MS = 5.5 * 3600e3;
  const headsOn = () => !!(st.tv?.heads?.on && st.tv.heads.items?.length);
  const headsMins = () => st.tv?.heads?.mins?.length ? st.tv.heads.mins : [58, 28];
  // The headlines time at or before t (dir -1), or the first after it (dir 1).
  const headsAt = (t, dir = -1) => {
    const hr = Math.floor((t + IST_MS) / 3600e3) * 3600e3 - IST_MS; let best = dir < 0 ? -Infinity : Infinity;
    for (const h of [hr - 3600e3, hr, hr + 3600e3]) for (const m of headsMins()) { const x = h + m * 60e3; if (dir < 0 ? x <= t && x > best : x > t && x < best) best = x; }
    return best;
  };
  const hhmmOf = at => { const d = new Date(at + IST_MS); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
  // The headlines for a time: the desk's own (for every HEADLINES, or for this time only), then the
  // wire's by priority, up to the desk's number.
  function headsPick(at) {
    const H = st.tv?.heads; if (!H) return [];
    const key = hhmmOf(at), per = H.secs || 10;
    // (a run the desk planned on its own: exactly its headlines, in its order)
    const run = H.runs?.[key]?.map(id => (H.items || []).find(x => x.id === id)).filter(Boolean);
    const list = run?.length ? run : (H.items || []).filter(x => !x.when || x.when.includes(key)).slice(0, H.count || 12);
    return list.map(x => ({ ...x, d: Math.max(x.hold || per, x.secs ? x.secs + 1.5 : 0) }));
  }
  const lrdSkip = k => (st.tv?.lrd?.skip || []).includes(k);
  // (a fixed item the Live Rundown moved later by some minutes)
  const lrdShift = k => (Number(st.tv?.lrd?.shift?.[k]) || 0) * 60e3;
  const headsDur = list => Math.round((HEADS_STING + list.reduce((n, x) => n + x.d, 0) + 0.6) * 10) / 10;
  // AVO stories: how often this viewer (or this output) has seen each, kept on the device.
  // Each AVO story stays on screen exactly as long as its reading (plus a breath either side);
  // a story with no recording yet gets the time it takes to read its lines at news pace.
  const avoVoiceLen = x => { const v = Number(x?.secs) || 0; if (v > 0) return Math.max(8, Math.round((v + 0.15 * Math.max(0, (x.voice?.length || 1) - 1) + 2) * 10) / 10);
    const n = (x?.lines || []).join(" ").length || String(x?.title || "").length; return Math.max(10, Math.min(40, Math.round(n / 14))); };
  // (AVO + byte: each byte plays in full after the reading, the Rashtrix wipe before it)
  const BYTE_WIPE = 1.2, bytesLen = x => (x?.bytes || []).reduce((n, b) => n + BYTE_WIPE + Math.max(3, Number(b.secs) || 30), 0);
  // An AVO story's parts, in the order the desk set (src/avo.js cleanExtra): the story (its reading
  // over its pictures, never more than 45 seconds), the bytes, the reporter's phone-in.
  const AVO_VIS_MAX = 45, PHONE_WIPE = 1.2;
  // (a full-length video: as long as it is, at most 45 seconds, and, muted under the reading, at
  //  least as long as the reading; a length set on the desk: never shorter than the reading)
  // Clips uploaded to an AVO story (its videos) are its picture for the whole reading: played
  // muted under it, one after another, from start to end, the headline and the story's lines over
  // them (the full-video look). They were shown only as one or two short slides among the motion
  // graphics, each a new player starting from nothing, so a clip seemed not to play at all.
  // (the story keeps its length: as long as its reading, or the length set on the desk)
  const clipVids = x => (x?.videos || []).filter(v => v && v.kind !== "yt" && v.url);
  const withClips = x => { if (!x || x.full?.url || x.ex) return x; const c = clipVids(x); return c.length ? { ...x, full: { kind: "file", url: c[0].url, list: c.map(v => v.url), sound: false, auto: true } } : x; };
  const storyLen = x => {
    const v = avoVoiceLen(x), voiced = Number(x?.secs) > 0;
    if (x?.full?.url && !x.full.auto) return Math.min(AVO_VIS_MAX, x.full.sound ? Number(x.full.secs) || 30 : Math.max(Number(x.full.secs) || 30, v));
    if (x?.len) return Math.min(AVO_VIS_MAX, Math.max(x.len, voiced ? v : 0));
    return Math.min(AVO_VIS_MAX, v);
  };
  const phoneLen = x => x?.phone?.url ? PHONE_WIPE + Math.max(3, Number(x.phone.secs) || 30) : 0;
  const partsOf = x => { let a = 0; return (x?.order?.length ? x.order : ["story", "bytes", "phone"]).map(kind => { const len = kind === "story" ? storyLen(x) : kind === "bytes" ? bytesLen(x) : kind === "phone" ? phoneLen(x) : 0; const p = { kind, at: a, len }; a += len; return p; }).filter(p => p.len > 0); };
  const avoLen = x => Math.round(partsOf(x).reduce((n, p) => n + p.len, 0) * 10) / 10;
  // Every AVO block opens with the NEWS NOW sting (four seconds), then its stories.
  const AVO_INTRO = 4;
  const avoTotal = L => L.length ? AVO_INTRO + L.reduce((n, x) => n + avoLen(x), 0) : 0;
  const AVO_MIN = 4, AVO_EVERY = 3, AVO_REPEAT = 4, AVO_GAP = 15 * 60e3;
  const VO_TAIL = 5;   // a voiced story stays on air five seconds after its line ends
  const avoSeen = (() => { try { return JSON.parse(localStorage.getItem(`rw-avo-seen-${channel}`) || "{}"); } catch { return {}; } })();
  // When this viewer last saw each story: a story does not come back within fifteen minutes.
  const avoLast = (() => { try { return JSON.parse(localStorage.getItem(`rw-avo-last-${channel}`) || "{}"); } catch { return {}; } })();
  const markAvoSeen = id => { avoSeen[id] = (avoSeen[id] || 0) + 1; avoLast[id] = Date.now(); try { const keep = Object.fromEntries(Object.entries(avoSeen).slice(-80)); localStorage.setItem(`rw-avo-seen-${channel}`, JSON.stringify(keep)); localStorage.setItem(`rw-avo-last-${channel}`, JSON.stringify(Object.fromEntries(Object.entries(avoLast).slice(-80)))); } catch { /* private mode */ } };
  // Each story of a block is logged once, however often it is redrawn (or its player remounted).
  const avoLogged = keepOrder ? (RUNNING[`log-${channel}`] ||= new Set()) : new Set();
  // Stories this viewer has seen fewer than four times; when every story has been seen that often
  // (a screen left on all evening after the day's stories are used), all of them, least seen first,
  // so the AVO segment never disappears.
  const avoPool = () => { const all = st.tv?.avoOn === false ? [] : st.tv?.avo || [], fresh = all.filter(x => (avoSeen[x.id] || 0) < AVO_REPEAT); return fresh.length >= Math.min(AVO_MIN, all.length) ? fresh : all; };
  // Due: when the channel opens (nothing played yet) and after every three videos, when the item
  // on air is done and nothing else (a resumed video, the "up next" card) is waiting.
  const avoDue = q => !q.resume && !(q.pending || []).length && q.item?.type !== "upnext" && q.item?.type !== "avo" && (q.sinceAvo === undefined || q.sinceAvo >= avoEvery()) && avoBlock().length > 0;
  // A block is two or three stories (three when the pool is large), rotating through the pool:
  // only stories this viewer has not seen in the last fifteen minutes, least seen first, then the
  // newest, in the variety order. Fewer than two such stories: no AVO block this time (a thin
  // pool means fewer blocks, never repeats).
  function avoBlock() {
    const all = avoPool(), t = Date.now(), size = all.length >= 9 ? 3 : 2;
    const ok = all.filter(x => !(t - (avoLast[x.id] || 0) < AVO_GAP)).sort((a, b) => (avoSeen[a.id] || 0) - (avoSeen[b.id] || 0) || String(b.at || "").localeCompare(String(a.at || "")));
    if (ok.length < 2) return [];
    return vary(ok.slice(0, size + 2), 1).slice(0, size);
  }

  // The explainers in rotation (the Explainer desk): one plays in the place of an AVO block, at
  // most once every 45 minutes on a screen, never in the first ten minutes after it opens, the one
  // this screen played longest ago first. (Kept on the device, so a reload does not bring one back.)
  const XPL_EVERY = 45 * 60e3, XPL_WAIT = 10 * 60e3, openedAt = Date.now();
  const xplLast = (() => { try { return JSON.parse(localStorage.getItem(`rw-xpl-last-${channel}`) || "{}"); } catch { return {}; } })();
  function xplPick(q) {
    const list = st.tv?.avoOn === false ? [] : st.tv?.xpl || [];
    if (!list.length || q.resume || (q.pending || []).length || ["upnext", "avo", "xpl"].includes(q.item?.type)) return null;
    if (q.sinceAvo === undefined || q.sinceAvo < avoEvery() || Date.now() - openedAt < XPL_WAIT) return null;
    const last = Math.max(0, ...Object.values(xplLast)); if (Date.now() - last < XPL_EVERY) return null;
    return list.slice().sort((a, b) => (xplLast[a.id] || 0) - (xplLast[b.id] || 0))[0];
  }
  const markXpl = id => { xplLast[id] = Date.now(); try { localStorage.setItem(`rw-xpl-last-${channel}`, JSON.stringify(Object.fromEntries(Object.entries(xplLast).slice(-30)))); } catch { /* private */ } };

  // When this viewer last saw each video: a video does not come back within the hour. When every
  // fresh video has played that recently, an evergreen video (marked in the control room) fills in;
  // only when none is left does the one played longest ago come back.
  const VIDEO_GAP = 60 * 60e3;
  const vidLast = (() => { try { return JSON.parse(localStorage.getItem(`rw-vid-last-${channel}`) || "{}"); } catch { return {}; } })();
  const markVid = id => { vidLast[id] = Date.now(); try { localStorage.setItem(`rw-vid-last-${channel}`, JSON.stringify(Object.fromEntries(Object.entries(vidLast).slice(-150)))); } catch { /* private mode */ } };
  const recent = id => Date.now() - (vidLast[id] || 0) < VIDEO_GAP;
  // The time to the next bulletin, and a video that ends before it: the one chosen when it fits
  // (with half a minute to spare), else the freshest that does; under a minute left and none that
  // fits, a short filler instead (marked fill).
  function toBulletin(t) {
    const q = st.seq || {}, sl = Math.floor(t / QUARTER) * QUARTER;
    const hasB = (st.tv?.bulletin || []).length, hOn = headsOn();
    st.cueHeads = false;
    if (!hasB && !hOn) return Infinity;
    const next = !hasB ? Infinity : (q.bDone || []).includes(sl) || t - sl >= 11 * 60e3 ? sl + QUARTER : sl;
    let left = Math.max(0, next - t);
    // (HEADLINES comes first at :58 and :28: the time to it, when it is still to play)
    if (hOn) { const h0 = headsAt(t), hn = !(q.hDone || []).includes(h0) && t - h0 < HEADS_WIN ? h0 : headsAt(t, 1); if (hn - t <= left) { left = Math.max(0, hn - t); st.cueHeads = true; } }
    return left;
  }
  function fitVideo(q, loop, x, t) {
    if (x?.type !== "video") return x;
    const left = toBulletin(t);
    if (left === Infinity || x.dur * 1000 <= left + 30e3 || left > 20 * 60e3) return x;
    const fits = loop.filter(y => y.type === "video" && !recent(y.ytId) && y.dur * 1000 <= left + 30e3);
    if (fits.length) return fits.sort((a, b) => (vidLast[a.ytId] || 0) - (vidLast[b.ytId] || 0))[0];
    return left < 60e3 ? { ...x, fill: true } : x;
  }
  function freshVideo(q, loop, x) {
    if (!recent(x.ytId)) return x;
    for (let j = 1; j < loop.length; j++) { const y = loop[(q.i + j) % loop.length]; if (y.type === "video" && !recent(y.ytId)) { q.i = (q.i + j) % loop.length; return y; } }
    const eg = (st.tv?.evergreen || []).filter(v => !recent(v.ytId)).sort((a, b) => (vidLast[a.ytId] || 0) - (vidLast[b.ytId] || 0))[0];
    if (eg) return { ...eg, eg: true };
    let best = q.i % loop.length;
    loop.forEach((y, k) => { if (y.type === "video" && (vidLast[y.ytId] || 0) < (vidLast[loop[best].ytId] || Infinity)) best = k; });
    q.i = best; return loop[best];
  }
  // The programming clock (src/segments.js): the daypart now (India time), its AVO rhythm, and
  // the two segment slots of each half-hour (eight and twenty-two minutes in). A slot plays when the
  // item on air ends (never cutting a video), within six minutes of its time; its list rotates
  // half-hour by half-hour, and a segment with nothing to show gives way to the next that has.
  const SLOT_MIN = { a: 8, b: 22 }, SEG_FALLBACK = ["kolkata10", "numbers", "world", "bangladesh", "onthisday"];
  const SEG_ITEM = { kolkata10: 8, world: 10, bangladesh: 10, sports: 10, city: 10, numbers: 8, onthisday: 10, entertainment: 9, lifestyle: 9 };
  // Slot c: the segment straight after the quick bulletins at :15 and :45, a fixed turn through the
  // daypart's list for each quarter of the day (so the promos can say when each one plays).
  const cName = at => { const dp = daypart(at), list = dp?.c || []; if (!list.length) return ""; const d = new Date(at + 5.5 * 3600e3); return list[(d.getUTCHours() * 2 + (d.getUTCMinutes() >= 30 ? 1 : 0)) % list.length]; };
  const daypart = t => { const h = new Date(t + 5.5 * 3600e3).getUTCHours(), c = st.tv?.clock || {}; const order = Object.entries(c).sort((a, b) => a[1].from - b[1].from); let dp = order[order.length - 1]; for (const e of order) if (h >= e[1].from) dp = e; return dp ? dp[1] : null; };
  const avoEvery = () => daypart(now())?.avoEvery || AVO_EVERY;
  // A segment's running order: its items, each as long as its line (the newsreader's, when the
  // bulletin has one) or its kind's default, after a four-second title card.
  function segBuild(name) {
    const S = st.tv?.segs || {};
    let items = [];
    if (name === "soth") {
      // The story of the hour, told fast in the channel's own graphics (no photographs): a stinger,
      // then one beat per sentence of the newsreader's reading (the headline, the big words, a
      // figure counting up, the map flying in to the place), then a quote, the story so far, and
      // out. Each beat lasts as long as its sentence takes to read.
      const x = S.soth, lines = (x?.lines || []).filter(Boolean).slice(0, 6);
      if (!x?.voice?.length || !lines.length) return null;
      const head = st.tv?.links?.["seg:soth"] ? 5 : 2.6, places = x.places || [], figs = x.figs || [];
      const total = Math.max(6, x.secs || 20) + 0.8, w = lines.map(l => Math.max(24, l.length)), sum = w.reduce((a, b) => a + b, 0);
      let mapAt = places.length ? lines.findIndex((l, i) => i > 0 && places.some(p => l.includes(p.name))) : -1;
      if (places.length && mapAt < 0 && lines.length > 1) mapAt = 1;
      const items = []; let alt = 0;
      lines.forEach((l, i) => {
        const d0 = Math.max(2.8, total * w[i] / sum);
        if (i === 0) items.push({ k: "head", d0, line: l, t: x.t, d: x.d, upd: !!x.upd, topic: x.topic || "news", at: x.at, voice: x.voice, places });
        else if (i === mapAt) items.push({ k: "map", d0: Math.max(4.5, d0), line: l, places });
        else if (figs[i]) items.push({ k: "stat", d0, line: l, fig: figs[i], places });
        else items.push({ k: alt++ % 2 ? "split" : "type", d0, line: l, n: i, topic: x.topic || "news", places });
      });
      if (places.length && mapAt < 0) items.push({ k: "map", d0: 5, line: "", places });
      if (x.quote) items.push({ k: "quote", d0: 6.5, quote: x.quote });
      if ((x.timeline || []).length >= 2) items.push({ k: "tl", d0: 7, timeline: x.timeline.slice(-3), t: x.t });
      items.push({ k: "end", d0: 3 });
      return { name, head, items, dur: head + items.reduce((a, b) => a + b.d0, 0) };
    }
    if (name === "city") {
      const wx = (st.tv?.weatherPlaces || []).filter(w => w.zone === "wb").slice(0, 4);
      if (wx.length) items.push({ wx });
      items.push(...(S.city || []));
      if (S.notice) items.push({ notice: S.notice });
      if (items.length < 2) return null;
    } else {
      items = (S[name] || []).slice();
      const need = { kolkata10: 4, numbers: 2, onthisday: 1 }[name] ?? 2;
      if (items.length < need) return null;
    }
    const secs = items.map(x => x.secs ? Math.max(6, Math.min(40, x.secs + VO_TAIL)) : SEG_ITEM[name] || 9), head = st.tv?.links?.[`seg:${name}`] ? 5.5 : 4;
    return { name, head, items: items.map((x, i) => ({ ...x, d0: secs[i] })), dur: head + secs.reduce((a, b) => a + b, 0) };
  }
  // The audience on air: the open poll (the newest) full screen at :20 and :50, its bar over the
  // videos for the next eight minutes, and its result at :28 and :58 (within six minutes of each).
  const openPoll = () => (st.tv?.polls || []).find(p => p.status === "open" && p.options?.length >= 2);
  function pollDue(t, q) {
    const p = openPoll(); if (!p || q.resume || (q.pending || []).length || q.item?.type === "upnext" || q.item?.type === "poll") return null;
    const half = Math.floor(t / 1800e3) * 1800e3; q.segDone ||= [];
    for (const [m, res] of [[20, false], [28, true]]) {
      const at = half + m * 60e3;
      if (t < at || t >= at + 6 * 60e3 || q.segDone.includes(at)) continue;
      q.segDone = [...q.segDone.slice(-8), at];
      return { id: p.id, res, dur: res ? 10 : 12 };
    }
    return null;
  }
  function segDue(t, q) {
    if (!st.tv?.segs || q.resume || (q.pending || []).length || (q.block || []).length || ["upnext", "seg", "heads", "bulletin", "weather", "market"].includes(q.item?.type)) return null;
    const half = Math.floor(t / 1800e3) * 1800e3, dp = daypart(t); if (!dp) return null;
    q.segDone ||= [];
    for (const k of ["a", "b"]) {
      const at = half + SLOT_MIN[k] * 60e3;
      const sh = lrdShift(`s:${at}`);
      if (t < at + sh || t >= at + sh + 6 * 60e3 || q.segDone.includes(at)) continue;
      if (lrdSkip(`s:${at}`)) { q.segDone = [...q.segDone.slice(-8), at]; continue; }
      q.segDone = [...q.segDone.slice(-8), at];
      const list = dp[k] || [], r = Math.floor(t / 1800e3) % Math.max(1, list.length);
      for (const name of [...list.slice(r), ...list.slice(0, r), ...SEG_FALLBACK]) { const b = segBuild(name); if (b) return b; }
    }
    return null;
  }
  // The bulletin's stories, the same for everyone at that moment: the last thirty minutes' stories
  // (published or updated); with fewer than three, the last hour's, then two hours'. In the
  // bulletin order (src/labels.js bulletinRank): West Bengal politics, Kolkata politics, India's
  // politics, West Bengal, Kolkata, India, the world, sports, entertainment, lifestyle; newest first
  // within each. Stories new since the last bulletin are marked নতুন, updated ones নতুন তথ্য. The
  // quick bulletins at :15 and :45 read first the stories the bulletin before did not.
  function bulletinPick(slot, short, depth = 0) {
    const L = st.tv?.bulletin || []; if (!L.length) return [];
    const ts = v => Date.parse(v || "") || 0, last = b => Math.max(ts(b.at), ts(b.upd));
    let pool = [];
    for (const mins of [30, 60, 120]) { pool = L.filter(b => slot - last(b) <= mins * 60e3); if (pool.length >= 3) break; }
    if (!pool.length) pool = L.slice(0, 3);
    const since = slot - QUARTER;
    pool = pool.slice().sort((a, b) => (a.pri ?? 10) - (b.pri ?? 10) || last(b) - last(a))
      .map(b => ({ ...b, tag: ts(b.at) >= since ? "নতুন" : b.upd && ts(b.upd) >= since ? "নতুন তথ্য" : "" }));
    if (short && depth === 0) {
      const before = new Set(bulletinPick(since, bulletinMs(since) !== 120e3, 1).map(b => b.title));
      const unread = pool.filter(b => !before.has(b.title));
      if (unread.length >= 3) pool = unread.concat(pool.filter(b => before.has(b.title)));
    }
    return pool.slice(0, short ? 4 : 7);
  }
  // The bulletin's running plan: the opening (12 s), then each story for as long as the newsreader
  // takes to read it plus five seconds (a story with no recorded line: its share of the time).
  // When every story has its line, the bulletin ends with the last of them, not at a fixed length.
  function bulletinPlan(slot, total, stories) {
    const all = stories?.length ? stories : bulletinPick(slot, total < 100), intro = 12, plan = [];
    const even = all.length ? (total - intro) / all.length : total;
    let t = intro;
    for (const x of all) { const d = x.secs ? Math.max(6, x.secs + VO_TAIL) : even; if (plan.length && t + d > total - 0.5) break; plan.push({ x, at: t, d }); t += d; }
    if (plan.some(p => !p.x.secs)) { const spare = Math.max(0, total - t) / Math.max(1, plan.length); let a = intro; plan.forEach(p => { p.d += spare; p.at = a; a += p.d; }); t = a; }
    return { plan, intro, end: Math.min(total, Math.max(intro + 8, t)) };
  }
  function localSeg() {
    const loop = st.tv?.loop || []; if (!loop.length) return null;
    const t = now(), q = st.seq ||= { i: 0, item: null, seg: null, start: 0, n: 0, head: loop[0]?.ytId || "" };
    // A full-screen breaking holds the running order: nothing new starts under it (the item on
    // air waits, a video paused), and it carries on from there when the breaking is over.
    if (q.seg && Date.now() < (st.breakUntil || 0)) return q.seg;
    const slot0 = Math.floor(t / QUARTER) * QUARTER;
    // (after HEADLINES, the bulletin it leads into starts at once, even a moment before its time)
    q.bDone ||= []; q.hDone ||= [];
    const slot = q.bNext && !q.bDone.includes(q.bNext) && q.bNext > slot0 ? q.bNext : slot0, BULLETIN_MS = bulletinMs(slot);
    // The bulletins at :00, :15, :30 and :45 never cut into a video, an AVO block or a segment: the
    // bulletin starts as soon as the item on air ends. At :00 and :30 the weather (45 seconds) and
    // the markets (20 seconds) follow it; at :15 and :45 a desk segment (slot c). A bulletin that
    // cannot start by eleven minutes past its quarter gives way to the next one. In the last minutes
    // before a bulletin the channel picks videos that end in time (fitVideo below).
    const bSh = lrdShift(`b:${slot}`);
    const bulletinDue = () => (st.tv?.bulletin || []).length && !q.bDone.includes(slot) && (!bSh || t >= slot + bSh) && t - slot < 11 * 60e3 + bSh;
    const blockFor = () => {
      const out = [];
      if (BULLETIN_MS === 120e3) {
        if (channel === "h" && (st.tv?.weatherPlaces || []).length) { out.push({ type: "weather", dur: 45, sting: true }); if (st.tv?.market?.nifty) out.push({ type: "market", dur: 20, sting: true }); }
      } else {
        // This quarter's segment; with nothing to show, the next on the daypart's list that has.
        const list = daypart(slot)?.c || [], first = list.indexOf(cName(slot));
        let b = null; if (!lrdSkip(`c:${slot}`)) for (let k = 0; k < list.length && !b; k++) b = segBuild(list[(Math.max(0, first) + k) % list.length]);
        if (b) out.push({ type: "seg", name: b.name, head: b.head, items: b.items, dur: b.dur, sting: true });
      }
      return out;
    };
    // Scheduled cut-ins (control room > Scheduler): at the set time the chosen videos go on air,
    // in order, then the channel goes back to its running order (picking up the video that was
    // cut). A time that falls in the bulletin, weather and market block starts straight after it.
    const blockEnd = at => at;
    for (const c of st.tv?.cutins || []) {
      const vids = (c.videos || []).filter(v => v.ytId && v.dur > 0); if (!vids.length) continue;
      const start = blockEnd(c.at), end = start + vids.reduce((n, v) => n + v.dur, 0) * 1000;
      if (t < start || t >= end) continue;
      let off = (t - start) / 1000, k = 0, vStart = start;
      while (k < vids.length - 1 && off >= vids[k].dur) { off -= vids[k].dur; vStart += vids[k].dur * 1000; k++; }
      const v = vids[k];
      if (q.item?.type !== "cutin" || q.start !== vStart || q.item.ytId !== v.ytId) {
        if (q.item?.type === "video") { const at = (q.item.in || 0) + ytPos(q.item.ytId); q.resume = at < q.item.dur - 8 ? { ...q.item, at, resumed: true } : null; }
        else if (q.item?.type === "upnext") q.resume = q.item.video;
        q.item = { type: "cutin", ytId: v.ytId, dur: v.dur, cut: c.id }; q.start = vStart; q.wall = Date.now(); q.gaveUp = false; q.n++;
        q.seg = { type: "video", ytId: v.ytId, title: v.title, line: v.line || v.title, dur: v.dur, start: vStart, in: 0, sting: k === 0, n: q.n };
      }
      st.preWant = vids[k + 1] ? { id: vids[k + 1].ytId, at: 0 } : null;
      return q.seg;
    }
    if (q.item) {
      const it = q.item, age = t - q.start;
      // A video is over only when it has played to its end (YouTube says so), never by the clock:
      // the time it took to load or buffer is never cut from its end. Only a video that has not
      // moved for 20 seconds past its length (it will not play) gives way.
      const ytEnded = (st.yt?.ended && st.nowYt?.id === it.ytId) || !!st.current?.slots?.some(s => s.src?.kind === "yt" && s.src.id === it.ytId && s.ended?.());
      const len = (it.dur - (it.in || 0)) * 1000;
      // (measured on this screen's own clock from the item's start, a breaking's end, or the page
      //  coming back on screen, whichever is latest)
      const base = Math.max(q.wall || 0, st.breakUntil || 0, st.backAt || 0), started = (st.ytMovedAt || 0) > (q.wall || 0);
      const noStart = !document.hidden && !started && Date.now() - base > 12000, still = !document.hidden && started && Date.now() - Math.max(st.ytMovedAt || 0, base) > 20000;
      const isYt = it.type === "video" || (it.type === "ad" && it.ytId);
      if (isYt && (noStart || still) && !q.gaveUp) { q.gaveUp = true; st.ytDiag ||= { t0: Date.now(), seq: [], pre: false, preState: 0, preAgo: -1, rolled: false, muted: !!st.muted }; diagMark(noStart ? 97 : 98); sendDiag(); needTap(false); }
      // (an AVO block waits for its bytes to play in full: src/engine.js byteStep)
      const extra = st.avoExtra && st.avoExtra.start === q.seg?.start ? st.avoExtra.ms : 0;
      // An ad plays whole too: a YouTube ad like a video; an uploaded one until its file has ended
      // (or 20 seconds past its length, when it will not play).
      const clipSlot = it.type === "ad" && it.url ? st.current?.slots?.find(s => s.src?.kind === "clip" && s.src.url === it.url) : null;
      const clipEnded = !!clipSlot?.ended?.(), clipDead = !!clipSlot?.dead?.() || (it.type === "ad" && !!it.url && !clipSlot && Date.now() - base > 6000);
      const done = isYt
        ? ytEnded || ytIsBad(it.ytId) || noStart || still || age > len * 2 + 600e3
        : it.type === "ad" ? clipEnded || clipDead || age > it.dur * 1000 + 20000
        : age >= it.dur * 1000 + extra;
      if (!done && !(it.type === "upnext" && ytIsBad(it.video?.ytId))) return q.seg;
    }
    // The bulletin block: the bulletin, then what follows it (each when the one before has ended).
    if (q.block?.length) {
      const b = q.block.shift(); q.n++;
      q.item = { ...b }; q.start = t;
      q.seg = { ...b, start: t, in: 0, n: q.n };
      const after = loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video");
      st.preWant = after ? { id: after.ytId, at: 0 } : null;
      return q.seg;
    }
    // The Live Rundown's changes: a bulletin or HEADLINES skipped is let go.
    if (lrdSkip(`h:${headsAt(t)}`) && !q.hDone.includes(headsAt(t))) q.hDone = [...q.hDone.slice(-8), headsAt(t)];
    if (lrdSkip(`b:${slot}`) && !q.bDone.includes(slot)) { q.bDone = [...q.bDone.slice(-8), slot]; if (q.bNext === slot) q.bNext = null; }
    // HEADLINES at :58 and :28, when the item on air has ended; the bulletin follows it at once.
    const hAt = headsAt(t);
    if (headsOn() && !q.hDone.includes(hAt) && t >= hAt + lrdShift(`h:${hAt}`) && t - hAt < HEADS_WIN + lrdShift(`h:${hAt}`)) {
      q.hDone = [...q.hDone.slice(-8), hAt];
      const list = headsPick(hAt);
      if (list.length) {
        if (q.item?.type === "upnext") q.resume = q.item.video;
        const bs = Math.ceil((hAt + 1) / 1800e3) * 1800e3;
        q.bNext = (st.tv?.bulletin || []).length && !q.bDone.includes(bs) ? bs : null;
        q.n++; q.item = { type: "heads", dur: headsDur(list) }; q.start = t;
        q.seg = { type: "heads", items: list, at: hAt, dur: q.item.dur, start: t, in: 0, sting: true, n: q.n };
        q.pending = (q.pending || []).filter(x => x.type !== "flash");
        st.preWant = null;
        return q.seg;
      }
    }
    if (bulletinDue()) {
      // An "up next" card that ended: its video plays after the bulletin block.
      if (q.item?.type === "upnext") q.resume = q.item.video;
      q.bDone = [...q.bDone.slice(-8), slot]; q.bNext = null;
      q.item = { type: "bulletin", dur: bulletinPlan(slot, BULLETIN_MS / 1000).end, sting: true, slot }; q.start = t; q.n++;
      q.seg = { ...q.item, start: t, in: 0, n: q.n };
      q.block = blockFor();
      q.pending = (q.pending || []).filter(x => x.type !== "flash");
      st.preWant = null;
      return q.seg;
    }
    // An item the Live Rundown put in at a time: when the item on air ends (within ten minutes of
    // its time), before the ads and the rest of the running order.
    const add = (st.tv?.lrd?.adds || []).find(a => t >= a.at && t - a.at < 10 * 60e3 && !(q.addDone || []).includes(a.id));
    if (add) {
      q.addDone = [...(q.addDone || []).slice(-40), add.id];
      if (q.item?.type === "upnext") q.resume = q.item.video;
      const after = () => { const v = loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video"); st.preWant = v ? { id: v.ytId, at: 0 } : null; };
      if (add.kind === "avo") { const x = (st.tv?.avo || []).find(y => y.id === add.ref); if (x) { q.sinceAvo = 0; q.n++; q.item = { type: "avo", dur: avoTotal([x]), stories: [x] }; q.start = t; q.seg = { type: "avo", stories: [x], dur: avoTotal([x]), start: t, in: 0, sting: true, n: q.n }; after(); return q.seg; } }
      if (add.kind === "seg") { const b = segBuild(add.ref); if (b) { q.n++; q.item = { type: "seg", dur: b.dur }; q.start = t; q.seg = { type: "seg", name: b.name, head: b.head, items: b.items, dur: b.dur, start: t, in: 0, sting: true, n: q.n }; after(); return q.seg; } }
      if (add.kind === "video" && add.dur > 0) (q.pending ||= []).unshift({ type: "video", ytId: add.ref, title: add.title, line: add.title, dur: add.dur, in: 0 });
      // (a headline card: one headline on screen, read as HEADLINES reads it)
      if (add.kind === "card") { q.n++; const dur = Math.max(6, Math.min(60, add.dur || 10)); q.item = { type: "card", dur }; q.start = t; q.seg = { type: "card", text: add.ref, title: add.ref, dur, start: t, in: 0, sting: true, n: q.n }; after(); return q.seg; }
    }
    // A quarter whose bulletin could not start in time is let go.
    if ((st.tv?.bulletin || []).length && !q.bDone.includes(slot0) && t - slot0 >= 11 * 60e3 + lrdShift(`b:${slot0}`)) q.bDone = [...q.bDone.slice(-8), slot0];
    // An ad break (the Ad library desk, src/ads.js): the ads due now play one after another, in the
    // break after the item on air has ended, never over it.
    if (!q.adQueue?.length) q.adQueue = adsDue(t, q);
    if (q.adQueue.length) {
      if (q.item?.type === "upnext") q.resume = q.item.video;
      const a = q.adQueue.shift(); q.n++;
      q.item = { type: "ad", id: a.id, ytId: a.ytId, url: a.url, dur: a.dur }; q.start = t; q.wall = Date.now(); q.gaveUp = false;
      q.seg = { type: "ad", id: a.id, title: a.title, ytId: a.ytId, url: a.url, dur: a.dur, start: t, in: 0, sting: true, n: q.n };
      adAired(a);
      const nextAd = q.adQueue[0];
      const after = loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video");
      st.preWant = nextAd?.ytId ? { id: nextAd.ytId, at: 0 } : after ? { id: after.ytId, at: 0 } : null;
      return q.seg;
    }
    // A poll or its result whose time has come, when the item on air is done.
    const pd = pollDue(t, q);
    if (pd) {
      q.n++; q.item = { type: "poll", dur: pd.dur }; q.start = t;
      q.seg = { type: "poll", id: pd.id, res: pd.res, dur: pd.dur, start: t, in: 0, sting: true, n: q.n };
      const after = loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video");
      st.preWant = after ? { id: after.ytId, at: 0 } : null;
      return q.seg;
    }
    // A segment whose slot has come (src/segments.js), when the item on air is done.
    const sd = segDue(t, q);
    if (sd) {
      q.n++; q.item = { type: "seg", dur: sd.dur }; q.start = t;
      q.seg = { type: "seg", name: sd.name, head: sd.head, items: sd.items, dur: sd.dur, start: t, in: 0, sting: true, n: q.n };
      const after = loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video");
      st.preWant = after ? { id: after.ytId, at: 0 } : null;
      return q.seg;
    }
    // An explainer in rotation, now and then, in the place of an AVO block.
    const xp = xplPick(q);
    if (xp) {
      markXpl(xp.id); q.sinceAvo = 0; q.n++;
      q.item = { type: "xpl", dur: xp.secs }; q.start = t;
      q.seg = { type: "xpl", id: xp.id, title: xp.title, dur: xp.secs, start: t, in: 0, sting: false, n: q.n };
      const after = loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video");
      st.preWant = after ? { id: after.ytId, at: 0 } : null;
      return q.seg;
    }
    // The AVO Breaking Engine: a block of four to six AVO stories opens the channel and comes back
    // after every three videos (stories this viewer has seen least first, then the newest).
    if (avoDue(q)) {
      const block = avoBlock();
      if (block.length) {
        q.sinceAvo = 0; q.n++;
        q.item = { type: "avo", dur: avoTotal(block), stories: block }; q.start = t;
        q.seg = { type: "avo", stories: block, dur: avoTotal(block), start: t, in: 0, sting: false, n: q.n };
        const after = loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video");
        st.preWant = after ? { id: after.ytId, at: 0 } : null;
        return q.seg;
      }
    }
    if (q.restart && !["video", "upnext"].includes(q.item?.type)) { q.i = 0; q.restart = false; q.pending = (q.pending || []).filter(x => x.type !== "upnext"); }
    if (["bulletin", "weather", "market"].includes(q.item?.type) && q.pending?.length) q.pending = q.pending.filter(x => x.type !== "flash");
    const take = () => { const x = loop[q.i % loop.length]; q.i = (q.i + 1) % loop.length; return x; };
    let next;
    if (q.item?.type === "upnext" && ytIsBad(q.item.video?.ytId)) { if (!q.item.video.resumed && !q.item.video.eg) take(); q.item = { type: "skip" }; }
    if (q.item?.type === "upnext") {
      const v = q.item.video;
      next = { type: "video", ytId: v.ytId, title: v.title, line: v.line, dur: v.dur, in: v.at || 0, resumed: !!v.resumed, eg: !!v.eg };
      if (!v.resumed && !v.eg) take();
    } else if (q.resume) { next = upnext(q.resume); q.resume = null; }
    else if (q.pending?.length) next = q.pending.shift();
    else {
      let x = loop[q.i % loop.length];
      // The horizontal channel places its own headline cards (below); no flash straight after
      // the bulletin on either channel.
      while (x.type === "flash" && (channel === "h" || q.item?.type === "bulletin") && loop.some(y => y.type === "video")) { take(); x = loop[q.i % loop.length]; }
      if (x.type === "video") x = fitVideo(q, loop, freshVideo(q, loop, x), t);
      // (a video YouTube refused on this screen is passed over; if all are refused, the headlines)
      for (let k = 0; x.type === "video" && !x.fill && ytIsBad(x.ytId) && k < loop.length; k++) { take(); x = loop[q.i % loop.length]; if (x.type !== "video") { take(); x = loop[q.i % loop.length]; } }
      if (x.type === "video" && !x.fill && ytIsBad(x.ytId)) x = { ...x, fill: true };
      // Under a minute to a bulletin and no video short enough: the headlines (or the channel ID)
      // fill the gap, so the bulletin starts on time.
      if (x.type === "video" && x.fill) { next = channel === "h" && q.item?.type !== "flash" ? { type: "flash", dur: 8, sting: true } : { type: "ident", dur: 5, sting: false }; x = null; }
      if (!x) { /* a filler, chosen above */ }
      else if (x.type === "video" && q.item?.type === "video") {
        // Between two videos (always after the stinger): on the horizontal channel the channel ID
        // after every second video, and the headlines after three videos, then two, then three…;
        // then the "up next" card.
        const gap = [];
        if (channel === "h") {
          // A varied beat: the channel ID after two videos, then three, then two…; the headlines
          // after three, then two…; when both fall due together the headlines go first and the
          // channel ID waits a video, so the gaps between videos keep changing.
          q.vids = (q.vids || 0) + 1; q.since = (q.since || 0) + 1; q.sinceId = (q.sinceId || 0) + 1; q.gapN ||= 3; q.idN ||= 2;
          const flashDue = q.since >= q.gapN;
          if (flashDue) { gap.push({ type: "flash", dur: 8, sting: true, n: q.n }); q.since = 0; q.gapN = q.gapN === 3 ? 2 : 3; }
          else if (q.sinceId >= q.idN) { gap.push({ type: "ident", dur: 5, sting: false }); q.sinceId = 0; q.idN = q.idN === 2 ? 3 : 2; }
        } else gap.push({ type: "flash", dur: 8, sting: true, n: q.n });
        gap.push(upnext({ ...x, at: 0 }));
        next = gap.shift(); q.pending = gap;
      }
      else if (x.type === "video" && q.item) next = upnext({ ...x, at: 0 });
      else next = take();
    }
    q.n++; q.item = next; q.start = t; q.wall = Date.now(); q.gaveUp = false;
    if (next.type === "video" && !next.resumed) { q.sinceAvo = (q.sinceAvo ?? 3) + 1; markVid(next.ytId); }
    q.seg = { ...next, start: t, in: next.in || 0, n: next.n ?? q.n };
    // While a flash or the "up next" card is on, the video after it is loaded in advance.
    const up = next.type === "upnext" ? next : (q.pending || []).find(x => x.type === "upnext");
    const after = up ? up.video : next.type !== "video" ? loop.slice(q.i).concat(loop.slice(0, q.i)).find(x => x.type === "video") : null;
    st.preWant = after ? { id: after.ytId, at: after.at || 0 } : null;
    return q.seg;
  }
  function continuityScene() {
    const s = st.tv; if (!s) return null;
    if (s.live) return { layout: "full", sources: [String(s.live.ytId).startsWith("fb:") ? { kind: "fb", url: String(s.live.ytId).slice(3) } : { kind: "yt", id: s.live.ytId }], label: ytLine(s.live.title), key: `live:${s.live.ytId}` };
    const seg = continuitySeg(); if (!seg) return { layout: "graphic", graphic: { kind: "headlines" }, key: "c:none" };
    if (output) sendOnair(seg);
    // (the item on air, for checking that every screen shows the same one)
    if (stage.dataset.seg !== `${seg.type}:${seg.start}`) stage.dataset.seg = `${seg.type}:${seg.start}`;
    // (each item autopilot puts on air goes in the as-run log, from the broadcast output; the AVO
    //  stories are logged one by one as they come on)
    if (output && seg.n !== st.asrunN && !["upnext", "ident", "avo"].includes(seg.type)) {
      st.asrunN = seg.n;
      const NAMES = st.tv?.segNames || {}, title = seg.type === "seg" ? NAMES[seg.name] || seg.name : seg.type === "heads" ? "HEADLINES" : seg.type === "bulletin" ? (bulletinMs(seg.slot || seg.start) === 120e3 ? "সংবাদ বুলেটিন" : "খবর সংক্ষেপে") : seg.title || seg.line || seg.type;
      fetch("/api/tv/asrun", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ch: channel, key, type: seg.type === "seg" ? "segment" : seg.type, title, dur: Math.round(seg.dur || 0) }) }).catch(() => {});
    }
    const transition = seg.sting ? { type: "stinger", ms: 1200 } : { type: "mix", ms: 500 };
    if (seg.type === "video") return { layout: "full", sources: [{ kind: "yt", id: seg.ytId, in: seg.in || 0, title: ytLine(seg.title, seg.line) }], label: ytLine(seg.title, seg.line), startAt: seg.start, key: `c:${seg.ytId}:${seg.start}`, transition };
    // An ad: full screen, clean (no jacket over it).
    if (seg.type === "ad") return seg.ytId
      ? { layout: "full", sources: [{ kind: "yt", id: seg.ytId, in: 0, title: seg.title }], label: seg.title, startAt: seg.start, key: `c:ad:${seg.start}`, transition, full: true, ad: true }
      : { layout: "full", sources: [{ kind: "clip", url: seg.url }], label: seg.title, startAt: seg.start, dur: seg.dur, key: `c:ad:${seg.start}`, transition, full: true, ad: true };
    if (seg.type === "poll") return { layout: "graphic", graphic: { kind: "poll", id: seg.id, res: seg.res }, startAt: seg.start, dur: seg.dur, key: `c:poll:${seg.start}`, transition, full: true };
    if (seg.type === "seg") return { layout: "graphic", graphic: { kind: "seg", name: seg.name, head: seg.head || 4, items: seg.items }, startAt: seg.start, dur: seg.dur, key: `c:seg:${seg.start}`, transition, full: true };
    if (seg.type === "flash") return { layout: "graphic", graphic: { kind: "flash", n: seg.n || 0 }, startAt: seg.start, dur: seg.dur, key: `c:flash:${seg.start}`, transition };
    if (seg.type === "ident") return { layout: "graphic", graphic: { kind: "ident" }, startAt: seg.start, dur: seg.dur, key: `c:ident:${seg.start}`, transition: { type: "mix", ms: 200 }, full: true };
    if (seg.type === "upnext") return { layout: "graphic", graphic: { kind: "upnext", video: seg.video }, startAt: seg.start, dur: seg.dur, key: `c:upnext:${seg.start}`, transition: { type: "mix", ms: 250 }, full: true };
    if (seg.type === "card") return { layout: "graphic", graphic: { kind: "headlines", title: "শিরোনাম", lines: [seg.text] }, startAt: seg.start, dur: seg.dur, key: `c:card:${seg.start}`, transition };
    if (seg.type === "heads") return { layout: "graphic", graphic: { kind: "heads", items: seg.items, at: seg.at }, startAt: seg.start, dur: seg.dur, key: `c:heads:${seg.start}`, transition, full: true };
    if (seg.type === "bulletin") return { layout: "graphic", graphic: { kind: "bulletin", slot: seg.slot }, startAt: seg.start, dur: seg.dur, key: `c:bulletin:${seg.start}`, transition, full: true };
    if (seg.type === "avo") return { layout: "graphic", graphic: { kind: "avo", stories: seg.stories }, startAt: seg.start, dur: seg.dur, key: `c:avo:${seg.start}`, transition, full: true };
    if (seg.type === "xpl") return { layout: "graphic", sources: [], graphic: { kind: "explainer", id: seg.id }, label: seg.title, startAt: seg.start, dur: seg.dur, key: `c:xpl:${seg.start}`, transition, full: true };
    if (seg.type === "market") return { layout: "graphic", graphic: { kind: "market" }, startAt: seg.start, dur: seg.dur, key: `c:market:${seg.start}`, transition, full: true };
    if (seg.type === "weather") return { layout: "graphic", graphic: { kind: "weather" }, startAt: seg.start, dur: seg.dur, key: `c:weather:${seg.start}`, transition, full: true };
    if (seg.type === "news") return { layout: "graphic", graphic: { kind: "news" }, startAt: seg.start, dur: seg.dur, key: `c:news:${seg.start}`, transition };
    if (seg.type === "promo") return { layout: "graphic", graphic: { kind: "promo", image: seg.image }, key: `c:promo:${seg.start}`, full: true };
    return null;
  }

  /* ---------- what is on air now ---------- */
  // In the app, live-studio segments play the studio's own stream when there is one, so each
  // viewer does not connect to every guest.
  function forApp(sc) {
    if (mode !== "app" || !sc?.sources?.some(s => s.kind === "guest" || s.kind === "vdo") || !st.tv?.appStream) return sc;
    return { ...sc, layout: "full", sources: [{ kind: st.tv.appStream.kind, url: st.tv.appStream.url }], key: `${sc.key}:app` };
  }
  function resolve() { return forApp(resolveRaw()); }
  function resolveRaw() {
    const c = st.ctl;
    if (mode === "scene" && fixedScene?.graphic?.kind === "seg" && !fixedScene.graphic.items) {
      const b = st.tv ? segBuild(fixedScene.graphic.name) : null; if (!b) return null;
      fixedScene = { ...fixedScene, startAt: Date.now() + (st.skew || 0), dur: b.dur, graphic: { ...fixedScene.graphic, head: b.head, items: b.items } };
    }
    if (mode === "scene") return fixedScene ? { ...fixedScene, key: JSON.stringify(fixedScene) } : null;
    if (st.tv && !st.tv.on && !(c && (c.mode === "manual" || c.rundown))) return { off: true, key: "off" };
    if (now() < st.dumpUntil || c?.standby?.on) return { standby: true, key: "standby" };
    if (c?.mode === "manual" && c.program) {
      // "Running order" taken to air follows the channel's own schedule, Short by Short: the
      // scene is rebuilt whenever the segment changes (and once the schedule has loaded).
      const cont = c.program.sources?.some(x => x.kind === "continuity");
      if (cont && c.program.sources.length === 1) { const sc = continuityScene(); if (sc) return { ...sc, key: `m:${c.program.takenAt}:${sc.key}` }; }
      const seg = cont ? continuitySeg() : null;
      return { ...c.program, startAt: c.program.takenAt, key: `m:${c.program.takenAt}${cont ? `:${seg ? `${seg.ytId || seg.type}:${seg.start}` : "none"}` : ""}` };
    }
    const r = c?.rundown;
    if (r && r.items?.[r.index]) {
      const it = r.items[r.index], key = `r:${r.id}:${r.index}:${r.itemStartedAt}`; let scene = it.scene;
      // A segment in a rundown is built from the channel's material when it goes on air (once).
      if (scene?.graphic?.kind === "seg" && !scene.graphic.items && st.tv) {
        if (st.segFill?.key !== key) { const b = segBuild(scene.graphic.name); st.segFill = { key, g: b ? { ...scene.graphic, head: b.head, items: b.items } : { kind: "headlines" } }; }
        scene = { ...scene, graphic: st.segFill.g };
      }
      return { ...scene, startAt: r.pausedAt ? now() - (r.pausedAt - r.itemStartedAt) : r.itemStartedAt, key };
    }
    return continuityScene();
  }

  /* ---------- drawing a scene, with a transition ---------- */
  function drawScene(sc) {
    const old = st.current;
    st.bed?.(); st.bed = null; st.voice?.pause(); st.voice = null; st.resumeVoice = null; voStop();
    old?.slots.forEach(s => { if (s.shared) s.destroy(); });
    const box = document.createElement("div"); box.className = "tvp-scene";
    const slots = [];
    $(".tvp-standby").hidden = !sc?.standby; $(".tvp-off").hidden = !sc?.off;
    stage.classList.remove("multi-src");
    if (sc && !sc.standby && !sc.off) {
      const offset = sc.startAt ? Math.max(0, (now() - sc.startAt) / 1000) : 0;
      const rects = channel === "h" ? safeRects(sc.layout) : RECTS[channel][sc.layout] || RECTS[channel].full;
      // With several pictures on screen, the corner pieces line up with the pictures' outer edges:
      // the time block and the name strap with the left edge, the logo and the ad box with the right.
      const multi = channel === "h" && rects.length > 1 && sc.layout !== "pip" && (sc.sources || []).length > 1;
      stage.classList.toggle("multi-src", multi);
      if (multi) {
        const used = rects.slice(0, sc.sources.length);
        stage.style.setProperty("--pl", `${Math.min(...used.map(r => r[0])) * 19.2}px`);
        stage.style.setProperty("--pr", `${1920 - Math.max(...used.map(r => r[0] + r[2])) * 19.2}px`);
      }
      (sc.sources || []).slice(0, rects.length || 1).forEach((src, i) => {
        const r = rects[i] || rects[0]; if (!r) return;
        const el = document.createElement("div"); el.className = `tvs ${rects.length > 1 ? "multi" : ""}`;
        el.style.cssText = `left:${r[0]}%;top:${r[1]}%;width:${r[2]}%;height:${r[3]}%`;
        // (the sound comes from the window the PCR chose, the main one by default)
        box.append(el); slots.push(makeSource(el, src, offset, i === (Number.isInteger(sc.audio) && sc.audio < (sc.sources || []).length ? sc.audio : 0), (sc.sources || []).length === 1 && r[0] === 0 && r[1] === 0 && r[2] === 100 && r[3] === 100));
      });
      if (sc.graphic) box.append(graphic(sc));
    }
    startBed(sc);
    const leftVideo = old?.scene?.sources?.some(x => x.kind === "yt") && !old?.scene?.graphic;
    const t = !old ? { type: "cut", ms: 0 } : leftVideo ? { type: "stinger", ms: 1200 } : (sc?.transition || st.ctl?.transition || { type: "mix", ms: 600 });
    const finish = () => { old?.box.remove(); old?.slots.forEach(s => { if (!s.shared) s.destroy(); }); };
    // Into a video from a card (up next, headlines): the card stays on screen, on top, until the
    // video is really playing, then fades into it, so no one watches a still while it loads. The
    // video goes in underneath the card; the card itself is never moved (moving it restarted its
    // animation, so the "up next" card played twice).
    const intoVideo = old && !leftVideo && mode !== "scene" && !sc?.graphic && (sc?.sources || []).some(x => x.kind === "yt") && slots[0]?.playing;
    const holder = stage.querySelector(".tvp-stage");
    if (intoVideo && old.box.parentNode === holder) holder.insertBefore(box, old.box); else holder.append(box);
    if (intoVideo) {
      const t0 = Date.now(), iv = setInterval(() => {
        if (!(slots[0].playing() || Date.now() - t0 > 4000 || !st.alive || st.current?.box !== box)) return;
        st.lastCardMs = Date.now() - t0; st.lastCardTimeout = !slots[0].playing();
        clearInterval(iv); old.box.style.animation = "tvmixout .45s ease both"; setTimeout(finish, 450);
      }, 80);
    }
    else if (!old || t.type === "cut" || mode === "scene") finish();
    // The 3D transitions: breaking news always comes in behind the turning blinds; the logo
    // stingers alternate between the blinds and the logo band wipe.
    else if ((t.type === "stinger" || sc?.graphic?.kind === "breaking") && T3?.ready && (sc?.graphic?.kind === "breaking" || !studioWipeNext(t, sc, old))
      && T3.sting(sc?.graphic?.kind === "breaking" || (st.stingN || 0) % 2 ? "stinger" : "wipe", () => { box.style.visibility = ""; finish(); }, { prog: "রাষ্ট্রিক্স" })) {
      st.stingN = (st.stingN || 0) + 1; box.style.visibility = "hidden";
      if (!st.muted) stingerSound(st.audio);
    }
    else if (t.type === "mix") { box.style.animation = `tvmix ${t.ms}ms ease both`; setTimeout(finish, t.ms); }
    else if (t.type === "wipe" || t.type === "stinger") {
      const w = document.createElement("div"); w.className = t.type === "wipe" ? "tvp-wipe" : "tvp-stinger";
      // The studio image wipe takes some of the stingers: one in three in prime time (17–23, India
      // time), one in eight at other hours.
      const studio = studioWipeNext(t, sc, old);
      st.stingN = (st.stingN || 0) + 1;
      if (studio) { w.className = "tvp-stinger tvp-studiowipe"; w.innerHTML = `<div class="sw-full"><img src="${channel === "v" ? STUDIO_SQUARE : STUDIO_WIDE}" alt=""><i class="sw-shine"></i></div><i class="sw-edge"></i>`; }
      else if (t.type === "stinger") w.innerHTML = `<img src="${LOGO}" alt="">`;
      stage.append(w); box.style.visibility = "hidden";
      if (!st.muted) (t.type === "stinger" ? stingerSound : whoosh)(st.audio);
      setTimeout(() => { box.style.visibility = ""; finish(); }, t.type === "wipe" ? 450 : 700);
      setTimeout(() => w.remove(), t.type === "wipe" ? 1000 : 1400);
    }
    st.current = { key: sc?.key, scene: sc, box, slots, drawnAt: Date.now() };
    T3?.scene(sc, box);
    stage.classList.toggle("lband", sc?.layout === "lband");
    stage.classList.toggle("vid", !sc?.graphic && sc?.layout === "full" && (sc?.sources || []).length === 1);
    stage.classList.toggle("full-gfx", !!sc?.full || sc?.graphic?.kind === "promo" || sc?.graphic?.kind === "ads");
    // An ad: clean, with nothing of the channel's over it (it carries its own branding).
    stage.classList.toggle("ad-on", !!sc?.ad);
    stage.classList.toggle("wx-on", ["weather", "market"].includes(sc?.graphic?.kind));
    if (sc?.graphic?.kind !== "avo") stage.classList.remove("ex-on", "byte-on");
  }

  // Whether the next stinger is the studio image wipe: one in three in prime time (17–23, India
  // time), one in eight at other hours, never next to an AVO story.
  function studioWipeNext(t, sc, old) {
    const primeNow = (h => h >= 17 && h < 23)(new Date(now() + 5.5 * 3600e3).getUTCHours());
    return t.type === "stinger" && ((st.stingN || 0) + 1) % (primeNow ? 3 : 8) === 0 && sc?.graphic?.kind !== "avo" && old?.scene?.graphic?.kind !== "avo";
  }

  /* ---------- graphics ---------- */
  const istParts = d => { const [h, m] = d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).split(":").map(Number); return { h, m }; };
  // The news backdrop behind the bulletin and segment cards, faded: the world in dots, the
  // newsrooms lit up with lines from Kolkata, a turning globe, signal rings and NEWS in outline.
  const DECO_CITIES = [["কলকাতা", 88.4, 22.6, 1], ["দিল্লি", 77.2, 28.6], ["ঢাকা", 90.4, 23.8], ["লন্ডন", -0.1, 51.5], ["নিউ ইয়র্ক", -74, 40.7], ["বেজিং", 116.4, 39.9], ["দুবাই", 55.3, 25.3], ["মস্কো", 37.6, 55.8], ["সিডনি", 151.2, -33.9], ["নাইরোবি", 36.8, -1.3]];
  function newsDeco(theme = "bulletin") {
    if (LITE) return "";   // (the light player: no decorative background art)
    const P = (lon, lat) => [(lon + 180) / 360 * 1920, (84 - lat) / 142 * 900];
    const T = { world: "world", bangladesh: "asia", kolkata10: "asia", city: "asia", sports: "sports", entertainment: "film", lifestyle: "life", numbers: "chart", markets: "chart", onthisday: "time", weather: "weather", soth: "radar" }[theme] || "world";
    const words = `<div class="nd-words" data-no-tr><b>NEWS</b><b>NEWS</b><b>NEWS</b></div><i class="nd-scan"></i>`;
    let art = "";
    if (T === "world" || T === "asia") {
      const home = P(88.4, 22.6), cities = T === "asia" ? DECO_CITIES.filter(c => c[1] > 60 && c[1] < 100) : DECO_CITIES;
      const arcs = cities.filter(c => !c[3]).map(([, lon, lat], i) => { const [x, y] = P(lon, lat), mx = (home[0] + x) / 2, my = Math.min(home[1], y) - Math.abs(x - home[0]) * 0.22 - (T === "asia" ? 8 : 30); return `<path d="M${home[0].toFixed(0)} ${home[1].toFixed(0)} Q${mx.toFixed(0)} ${my.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)}" style="--i:${i}"/>`; }).join("");
      const pins = cities.map(([n, lon, lat, h], i) => { const [x, y] = P(lon, lat); return `<i class="nd-pin${h ? " home" : ""}" style="left:${(x / 19.2).toFixed(2)}%;top:${(y / 9).toFixed(2)}%;--i:${i}"><b>${n}</b></i>`; }).join("");
      art = `<div class="nd-map"><div class="nd-pan"><img src="/brand/worldmap-dots.webp" alt=""><svg viewBox="0 0 1920 900" preserveAspectRatio="none">${arcs}</svg>${pins}</div></div>
        <svg class="nd-globe" viewBox="-110 -110 220 220"><circle r="100"/><ellipse rx="100" ry="34"/><ellipse rx="100" ry="70"/><line x1="-100" x2="100"/><g class="spin"><ellipse rx="34" ry="100"/><ellipse rx="70" ry="100"/><line y1="-100" y2="100"/></g></svg>
        <div class="nd-sig"><i></i><i></i><i></i></div>`;
    } else if (T === "sports") {
      art = `<svg class="nd-field" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice"><rect x="60" y="60" width="1080" height="580" rx="6"/><line x1="600" y1="60" x2="600" y2="640"/><circle cx="600" cy="350" r="95"/><rect x="60" y="210" width="150" height="280"/><rect x="990" y="210" width="150" height="280"/><circle cx="600" cy="350" r="5" class="dot"/></svg>
        <div class="nd-track"><i></i><i></i><i></i><i></i></div><i class="nd-ball"></i><div class="nd-sig r"><i></i><i></i><i></i></div>`;
    } else if (T === "film") {
      const holes = Array.from({ length: 24 }, () => "<i></i>").join("");
      art = `<div class="nd-strip a"><div>${holes}${holes}</div></div><div class="nd-strip b"><div>${holes}${holes}</div></div>
        <i class="nd-beam l"></i><i class="nd-beam r"></i>${Array.from({ length: 14 }, (_, i) => `<i class="nd-star" style="left:${(i * 37 + 11) % 97}%;top:${(i * 53 + 7) % 90}%;--i:${i}"></i>`).join("")}`;
    } else if (T === "life") {
      art = Array.from({ length: 14 }, (_, i) => `<i class="nd-bub" style="left:${(i * 29 + 5) % 96}%;--s:${60 + (i * 37) % 160}px;--t:${14 + (i * 7) % 12}s;--i:${i}"></i>`).join("") + `<svg class="nd-leaf" viewBox="0 0 200 200"><path d="M100 10 C170 40 190 120 100 190 C10 120 30 40 100 10 Z M100 20 L100 185"/></svg>`;
    } else if (T === "chart") {
      art = `<svg class="nd-chart" viewBox="0 0 1600 700" preserveAspectRatio="none"><g class="grid">${Array.from({ length: 9 }, (_, i) => `<line x1="0" x2="1600" y1="${70 * i + 50}" y2="${70 * i + 50}"/>`).join("")}${Array.from({ length: 17 }, (_, i) => `<line y1="0" y2="700" x1="${100 * i}" x2="${100 * i}"/>`).join("")}</g>
        <path class="ln" d="M0 520 L100 480 L200 500 L300 420 L400 440 L500 360 L600 390 L700 300 L800 330 L900 250 L1000 280 L1100 210 L1200 240 L1300 170 L1400 200 L1500 130 L1600 150"/>
        ${Array.from({ length: 14 }, (_, i) => { const x = 60 + i * 110, h = 40 + (i * 37) % 90, y = 560 - (i * 23) % 200 - h; return `<g class="cdl ${i % 3 ? "up" : "dn"}" style="--i:${i}"><line x1="${x}" x2="${x}" y1="${y - 20}" y2="${y + h + 20}"/><rect x="${x - 14}" y="${y}" width="28" height="${h}"/></g>`; }).join("")}</svg>
        <div class="nd-digits" data-no-tr>${Array.from({ length: 12 }, (_, i) => `<b style="left:${(i * 31 + 4) % 95}%;--i:${i}">${"০১২৩৪৫৬৭৮৯%৳₹"[i % 13]}</b>`).join("")}</div>`;
    } else if (T === "time") {
      art = `<svg class="nd-clock" viewBox="-110 -110 220 220"><circle r="100"/><circle r="92" class="thin"/>${Array.from({ length: 12 }, (_, i) => `<line y1="-92" y2="-80" transform="rotate(${i * 30})"/>`).join("")}<line class="hh" y2="-50"/><line class="mm" y2="-78"/><circle r="4" class="dot"/></svg>
        <div class="nd-cal">${Array.from({ length: 35 }, (_, i) => `<i style="--i:${i}">${"০১২৩৪৫৬৭৮৯"[(i + 1) % 10]}</i>`).join("")}</div><i class="nd-sepia"></i>`;
    } else if (T === "weather") {
      art = `<svg class="nd-sun" viewBox="-110 -110 220 220"><circle r="40"/><g class="rays">${Array.from({ length: 12 }, (_, i) => `<line y1="-58" y2="-90" transform="rotate(${i * 30})"/>`).join("")}</g></svg>
        ${[0, 1, 2, 3].map(i => `<svg class="nd-cloud" style="--i:${i};top:${10 + i * 20}%" viewBox="0 0 200 100"><path d="M40 80 Q10 80 15 60 Q15 38 45 42 Q55 15 90 22 Q120 5 140 35 Q180 30 180 60 Q185 82 155 80 Z"/></svg>`).join("")}
        <div class="nd-rain">${Array.from({ length: 30 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--i:${i}"></i>`).join("")}</div>`;
    } else if (T === "radar") {
      art = `<div class="nd-radar"><i class="r1"></i><i class="r2"></i><i class="r3"></i><i class="sweep"></i><i class="blip" style="--x:30%;--y:40%"></i><i class="blip" style="--x:65%;--y:28%;--i:1"></i><i class="blip" style="--x:55%;--y:70%;--i:2"></i></div><div class="nd-map"><div class="nd-pan"><img src="/brand/worldmap-dots.webp" alt=""></div></div>`;
    }
    return `<div class="nd nd-t-${T}" aria-hidden="true">${words}${art}</div>`;
  }

  // The desk's name in Bengali (an AVO made from a breaking: খবর, not এইমাত্র).
  function deskOf(x) { return x?.origin === "breaking" || String(x?.id || "").startsWith("brk:") ? "খবর" : DESK_BN[x?.desk] || x?.desk || "খবর"; }
  // A bulletin or segment the broadcast output has aired, recorded once for the Segment & bulletin
  // desk (src/progs.js), where it can be edited and played again.
  // The ads due now on this screen (the Ad library desk, src/ads.js), at most three in a break:
  //  - forced ones (once each, within 20 minutes of being forced);
  //  - those set for a time of day (India time) that has come in the last 20 minutes;
  //  - those on rotation, n times in every 30 minutes (from :00 and :30): the k-th play falls due
  //    k × 30/n minutes into the half hour, never sooner than half that gap after the last one, and
  //    not in a viewer's first minute (the app opens on the news, not an ad).
  function adsDue(t, q) {
    const list = st.tv?.ads || []; if (!list.length) return [];
    q.adLog ||= {}; q.adDone ||= []; q.t0 ||= t;
    const day0 = t - ((t + 19800e3) % 864e5), md = Math.floor(((t + 19800e3) % 864e5) / 60e3);
    const mins = x => { const m = /^(\d{2}):(\d{2})$/.exec(x || ""); return m ? +m[1] * 60 + +m[2] : -1; };
    const inWin = a => { const f = mins(a.from), e = mins(a.to); if (f < 0 || e < 0 || f === e) return true; return f < e ? md >= f && md < e : md >= f || md < e; };
    const forced = [], timed = [], rot = [];
    for (const a of list) {
      if (a.force && t >= a.force - 5000 && t - a.force < 20 * 60e3 && !q.adDone.includes(`f:${a.id}:${a.force}`)) { forced.push({ ...a, key: `f:${a.id}:${a.force}` }); continue; }
      const at = (a.times || []).filter(x => mins(x) >= 0).map(x => day0 + mins(x) * 60e3).find(x => t >= x && t - x < 20 * 60e3 && !q.adDone.includes(`t:${a.id}:${x}`));
      if (at) { timed.push({ ...a, key: `t:${a.id}:${at}` }); continue; }
      if (a.per30 > 0 && inWin(a) && t - q.t0 > 60e3) {
        const log = (q.adLog[a.id] || []).filter(x => x > t - 2 * 3600e3), win = Math.floor(t / 1800e3) * 1800e3, gap = 1800e3 / a.per30;
        const c = log.filter(x => x >= win).length, last = log[log.length - 1] || 0;
        if (c < a.per30 && t >= win + c * gap && t - last >= gap / 2) rot.push({ ...a, key: "" });
      }
    }
    return [...forced, ...timed, ...rot].filter((a, i, all) => all.findIndex(x => x.id === a.id) === i).slice(0, 3);
  }
  // An ad starting: noted on this screen (its rotation count), and, from the broadcast output, counted.
  function adAired(a) {
    const q = st.seq; if (!q) return;
    (q.adLog[a.id] ||= []).push(now()); if (a.key) q.adDone = [...q.adDone.slice(-40), a.key];
    if (output) fetch("/api/tv/ad/played", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ch: channel, key, id: a.id }) }).catch(() => {});
  }
  function progRecord(kind, name, slot, items, short, title = "") {
    const k = `${channel}:${kind}:${name}:${slot}`; st.progSent ||= new Set(); if (st.progSent.has(k)) return; st.progSent.add(k);
    fetch("/api/tv/prog/played", { method: "POST", headers: { "content-type": "application/json" }, keepalive: false,
      body: JSON.stringify({ ch: channel, key, kind, name, slot: new Date(slot).toISOString(), short: !!short, title, items }) }).catch(() => {});
  }
  function slotWords(d) {
    const { h, m } = istParts(d), h12 = h % 12 || 12;
    const part = h < 4 ? "রাত" : h < 6 ? "ভোর" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকেল" : h < 20 ? "সন্ধ্যা" : "রাত";
    const tail = n => `${bnDigits(n)}${n === 2 ? "টো" : n === 3 || n === 4 ? "টে" : "টা"}`;
    // (on the hour, quarter past, half past, quarter to: ৬টা, সোয়া ৬টা, সাড়ে ৬টা, পৌনে ৭টা)
    if (m < 15) return `${part} ${tail(h12)}`;
    if (m < 30) return `${part} সোয়া ${tail(h12)}`;
    if (m < 45) return `${part} ${h12 === 1 ? "দেড়টা" : h12 === 2 ? "আড়াইটে" : `সাড়ে ${tail(h12)}`}`;
    return `${part} পৌনে ${tail(h12 % 12 + 1)}`;
  }
  const bnDate = d => { try { return bnDigits(d.toLocaleDateString("bn-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" })); } catch { return ""; } };
  const ist = () => bnDigits(new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }));
  const tickerHTML = all => { const list = mode === "app" ? all.slice(0, 12) : all, items = list.map(t => `<span>${esc(t)}</span>`).join("<i>◆</i>"); return `<div class="tk-move" style="--dur:${Math.max(40, list.length * 9)}s"><div>${items}<i>◆</i></div><div aria-hidden="true">${items}<i>◆</i></div></div>`; };
  // The ad box shows the ad (or "your ad here").
  const adBox = ad => plainAd(ad);
  // Nothing until the ad (or the "your ad here" lines) has arrived: never an empty box.
  const plainAd = ad => !ad || (!ad.image && !ad.line1) ? "" : ad.image ? `<div class="tv-ad img"><img src="${esc(ad.image)}" alt=""></div>` : `<div class="tv-ad"><b>${esc(ad?.line1 || "")}</b><hr><small>${esc(ad?.line2 || "")}</small><hr><small>${esc(ad?.line3 || "")}</small></div>`;
  const vJacket = (inner, band) => `<div class="vj"><img class="vj-strip" src="/brand/jacket-strip.webp" alt=""><div class="vj-logo"><img src="${LOGO}" alt=""></div><div class="vj-frame">${inner}</div><div class="vj-band"><b>${esc(band)}</b><div class="tv-adslot"></div></div></div>`;
  const sponsorAd = () => st.ctl?.sponsor ? { image: st.ctl.sponsor.image, line1: st.ctl.sponsor.line1, line2: st.ctl.sponsor.line2, line3: st.ctl.sponsor.line3 } : st.tv?.ad;
  function headlineSets() {
    const Hs = st.tv?.headlines || [], sets = [], used = new Set();
    const take = (pred, label) => { const l = Hs.filter(h => !used.has(h.text) && pred(h)).slice(0, 5); l.forEach(h => used.add(h.text)); if (l.length >= 3) sets.push({ label, items: l.map(h => h.text) }); };
    take(() => true, "সর্বশেষ"); take(h => h.desk === "Kolkata" || h.desk === "West Bengal", "কলকাতা ও রাজ্য"); take(h => h.desk === "India" || h.desk === "Probashi Bangali", "দেশ"); take(h => h.desk === "World", "বিশ্ব"); take(() => true, "আরও খবর");
    return sets.slice(0, st.tv?.sets || 3);
  }
  const setHTML = (name, label, items, step) => `<div class="nu-set"><div class="nu-head"><span>${esc(name)}</span><b>${esc(label)}</b><i style="--d:${step}s"></i></div><ol>${items.map((h, n) => `<li style="--n:${n}"><em>${bnDigits(n + 1)}</em><span>${esc(h)}</span></li>`).join("")}</ol></div>`;
  // The channel ID in five versions, in turn: the classic beams, the city at night (Howrah
  // Bridge), the river, the map of Bengal, and motion lines. The full logo in every one.
  const CID_ART = [
    "",
    `<svg class="cid-art sky" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice"><path d="M0 1080V860h120v-60h60v60h80v-120h50v120h90v-80h70v80h60V700h40v160h100v-90h60v90h70v-40h40v40" fill="#1a0204"/><g stroke="#f2c14e" stroke-width="7" fill="none" opacity=".8" transform="translate(480 545) scale(.5)"><path d="M760 980V560M1160 980V560M700 600h520M760 600l-300 380M1160 600l300 380M760 700l-220 280M1160 700l220 280M760 600q200 220 400 0"/></g><path d="M1300 1080V820h90v-60h60v60h110V720h50v100h90v-50h80v310z" fill="#1a0204"/><rect y="980" width="1920" height="100" fill="#0e0102"/></svg>`,
    `<svg class="cid-art river" viewBox="0 0 1920 1080" preserveAspectRatio="none"><g fill="none" stroke-width="5"><path class="w1" d="M-200 820q240-60 480 0t480 0 480 0 480 0 480 0" stroke="rgba(242,193,78,.6)"/><path class="w2" d="M-200 900q240-60 480 0t480 0 480 0 480 0 480 0" stroke="rgba(255,255,255,.35)"/><path class="w3" d="M-200 980q240-60 480 0t480 0 480 0 480 0 480 0" stroke="rgba(242,193,78,.4)"/></g></svg>`,
    `<svg class="cid-art map" viewBox="0 0 1920 1080"><g stroke="rgba(242,193,78,.14)" stroke-width="2">${Array.from({ length: 13 }, (_, i) => `<line x1="${i * 160}" y1="0" x2="${i * 160}" y2="1080"/>`).join("")}${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="${i * 160}" x2="1920" y2="${i * 160}"/>`).join("")}</g><g fill="none" stroke="#f2c14e" stroke-width="4">${[0, 1, 2].map(k => `<circle class="pulse" cx="960" cy="440" r="140" style="--i:${k}"/>`).join("")}</g></svg>`,
    `<svg class="cid-art lines" viewBox="0 0 1920 1080" preserveAspectRatio="none"><g stroke-width="10" stroke-linecap="round">${Array.from({ length: 14 }, (_, i) => `<line x1="${-400 + i * 160}" y1="1180" x2="${400 + i * 160}" y2="-100" stroke="${i % 3 ? "rgba(255,255,255,.12)" : "rgba(242,193,78,.5)"}" style="--i:${i}"/>`).join("")}</g></svg>`
  ];
  const identHTML = () => { const n = (st.cidN = ((st.cidN ?? Math.floor(Math.random() * 5)) + 1) % 5); return `<div class="cid cid-v${n}${channel === "v" ? " v" : ""}">${CID_ART[n]}<i class="cid-beam b1"></i><i class="cid-beam b2"></i><i class="cid-ring"></i><i class="cid-ring r2"></i><i class="cid-ring r3"></i>
    <div class="cid-logo"><img src="${LOGO}" alt="Rashtrix 24x7 News"><i class="cid-shine"></i></div>
    <div class="cid-tag">দেশ প্রথম । বলিদান পরম ধর্ম</div><i class="cid-line"></i><div class="cid-sub" data-no-tr>LIVE · 24×7 · KOLKATA</div></div>`; };
  function graphic(sc) {
    const g = sc.graphic, el = document.createElement("div"); el.className = "tvp-pkg";
    const wrapV = (inner, band) => channel === "v" ? vJacket(inner, band) : inner;
    if (g.kind === "news") {   // News Update / Bulletin from the latest headlines
      const name = new Date(sc.startAt || now()).getMinutes() < 5 ? "বুলেটিন" : "নিউজ আপডেট", sets = headlineSets(), step = st.tv?.setSeconds || 7;
      const card = () => wrapV(`<div class="nu-title${channel === "v" ? " v" : ""}"><img src="${LOGO}" alt=""><b>${name}</b><small>${ist()}</small></div>`, name);
      const draw = () => { if (!el.isConnected && st.current) return; const e = (now() - (sc.startAt || now())) / 1000, k = Math.floor((e - 5) / step), x = sets[Math.min(sets.length - 1, k)]; el.innerHTML = e < 5 || !x ? card() : wrapV(setHTML(name, x.label, x.items, step), x.label); };
      draw(); const t = setInterval(() => el.isConnected ? draw() : clearInterval(t), 1000);
    } else if (g.kind === "flash") {   // 10 seconds between videos: the breaking story, or the headlines
      // First a short card names what is coming (HEADLINES or BREAKING NEWS), then it wipes to it.
      setTimeout(() => { const html = el.innerHTML; el.innerHTML = introCard(!!(st.ctl?.breaking || st.tv?.breaking)?.text); setTimeout(() => { if (!el.isConnected && st.current) return; el.innerHTML = html; }, 1400); }, 0);
      const br = st.ctl?.breaking || st.tv?.breaking;
      if (br?.text) el.innerHTML = channel === "h" ? `<div class="tv-breaking static"><div class="br-slash"></div><div class="br-in"><span class="br-tag">এইমাত্র পাওয়া খবর</span><b>${esc(br.text)}</b><img src="${LOGO}" alt=""></div><div class="br-bar"></div></div>` : vJacket(`<div class="br-v"><span class="br-tag">এইমাত্র পাওয়া খবর</span><b>${esc(br.text)}</b></div>`, "এইমাত্র পাওয়া খবর");
      else {
        const Hs = st.tv?.headlines || [], per = channel === "h" ? 6 : 4, from = Hs.length > per ? (g.n * per) % Hs.length : 0;
        const pick = vary([...Hs.slice(from), ...Hs.slice(0, from)].slice(0, per));
        // The horizontal screen fills its width: six headlines in two columns of cards, each with
        // its desk, under a full-width head.
        el.innerHTML = channel === "h"
          ? `<div class="nu-set nu-wide"><div class="nu-head"><span>শিরোনাম</span><b>সর্বশেষ</b><small data-no-tr>HEADLINES</small><i style="--d:${(sc.dur || 8) - 1.4}s"></i></div><ol>${pick.map((h, n) => `<li style="--n:${n}"><em>${bnDigits(n + 1)}</em><div><small>${esc(DESK_BN[h.desk] || h.desk || "খবর")}</small><span>${esc(h.text)}</span></div></li>`).join("")}</ol></div>`
          : wrapV(setHTML("শিরোনাম", "সর্বশেষ", pick.map(h => h.text), sc.dur || 10), "শিরোনাম");
      }
    } else if (g.kind === "ident") {   // the channel ID: the Rashtrix logo, five seconds
      el.innerHTML = identHTML();
      if (!st.muted && loud) identSig(st.audio);
    } else if (g.kind === "upnext") {   // the coming video, in one Bengali line
      const v = g.video || {}, dur = sc.dur || 6, line = String(v.line || v.title || "").trim();
      const thumb = `https://i.ytimg.com/vi/${esc(v.ytId)}/hqdefault.jpg`;
      el.innerHTML = `<div class="un${channel === "v" ? " v" : ""}"><div class="un-bg" style="background-image:url('${thumb}')"></div><i class="un-shade"></i>
        <i class="un-slab s1"></i><i class="un-slab s2"></i><i class="un-slab s3"></i>
        <div class="un-kick"><span data-no-tr>UP NEXT</span><b>এরপর</b></div>
        <div class="un-card"><img src="${thumb}" alt=""><i class="un-play"></i><i class="un-shine"></i></div>
        <h2 class="un-line">${line.split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(" ")}</h2>
        <div class="un-count"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="p" cx="50" cy="50" r="44" style="--d:${dur}s"/></svg><b></b></div>
        <i class="un-bar" style="--d:${dur}s"></i></div>`;
      if (!st.muted && loud) riser(st.audio);
      const count = () => { if (!el.isConnected && st.current) return; const left = Math.max(1, Math.ceil(dur - (now() - (sc.startAt || now())) / 1000)); const b = el.querySelector(".un-count b"); if (b && b.textContent !== bnDigits(left)) b.textContent = bnDigits(left); };
      count(); const t = setInterval(() => el.isConnected ? count() : clearInterval(t), 250);
    } else if (g.kind === "market") {
      playLink("market", el);   // 30 seconds after the weather: the markets
      const M = st.tv?.market || {}, total = sc.dur || 20;
      const fx = (n, d = 2) => n == null ? "–" : Number(n).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
      const pair = (n, d = 2) => [fx(n, d), bnDigits(fx(n, d))];
      const up = x => (x?.change ?? 0) >= 0;
      const pct = x => { const s = up(x) ? "+" : "−", p = fx(Math.abs(x?.pct ?? 0)); return [`${s}${p}%`, `${s}${bnDigits(p)}%`]; };
      const chg = x => { if (!x || x.change == null) return ["", ""]; const sgn = up(x) ? "+" : "−", c = fx(Math.abs(x.change)), p = fx(Math.abs(x.pct)); return [`${sgn}${c} (${sgn}${p}%)`, `${sgn}${bnDigits(c)} (${sgn}${bnDigits(p)}%)`]; };
      const chip = (x, f = chg) => x?.change == null ? "" : `<div class="sg-chg ${up(x) ? "up" : "down"}"><i class="mk-arrow"></i>${flip(...f(x))}</div>`;
      const spark = arr => { if (!arr?.length) return ""; const lo = Math.min(...arr), hi = Math.max(...arr), w = 600, h = 120, d = arr.map((v, i) => `${i ? "L" : "M"}${(i / (arr.length - 1 || 1) * w).toFixed(1)},${(h - (hi === lo ? h / 2 : (v - lo) / (hi - lo) * h)).toFixed(1)}`).join(" "); return `<svg class="mk-spark" viewBox="-4 -4 ${w + 8} ${h + 8}" preserveAspectRatio="none"><path d="${d}"/></svg>`; };
      const idx = (x, i) => x ? `<div class="sg-card mi ${up(x) ? "up" : "down"}" style="--i:${i}"><div class="sg-band"><div class="sg-name">${flip(esc(x.en), esc(x.bn), "mn")}</div></div><div class="sg-body"><div class="mi-val">${flip(...pair(x.value))}</div>${chip(x)}</div>${spark(x.spark)}</div>` : "";
      const mover = (x, i) => `<div class="sg-mover ${up(x) ? "up" : "down"}" style="--i:${i}"><span class="mv-rank">${flip(String(i + 1), bnDigits(i + 1))}</span><span class="mv-co">${flip(esc(x.en), esc(x.bn), "mn")}</span><span class="mv-px">${flip(`₹${fx(x.value)}`, `₹${bnDigits(fx(x.value))}`)}</span>${chip(x, pct)}</div>`;
      // Commodities also in rupees, in Indian units (at the international rate, before Indian duties and taxes).
      const inr = x => x?.inr ? `<div class="mt-inr">${flip(`≈ ₹${fx(x.inr, 0)} ${esc(x.inrUnitEn)}`, `≈ ₹${bnDigits(fx(x.inr, 0))} ${esc(x.inrUnitBn)}`)}</div>` : "";
      // An animated picture for each commodity and currency: gold and silver bars catching the
      // light, an oil barrel with a falling drop, and a coin turning with the currency's sign.
      const bar = c => `<svg viewBox="0 0 160 120"><defs><linearGradient id="mk${c}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--hi)"/><stop offset="1" stop-color="var(--lo)"/></linearGradient></defs>${[[10, 70], [86, 70], [48, 26]].map(([x, y], j) => `<g style="--j:${j}"><path d="M${x + 10},${y} h44 l10,36 h-64z" fill="url(#mk${c})" stroke="var(--edge)" stroke-width="2"/><path d="M${x + 10},${y} h44 l-4,8 h-36z" fill="var(--top)" opacity=".7"/></g>`).join("")}</svg><i class="mk-shine"></i>`;
      const ICON = {
        gold: () => `<div class="mk-ico gold">${bar("g")}</div>`,
        silver: () => `<div class="mk-ico silver">${bar("s")}</div>`,
        crude: () => `<div class="mk-ico crude"><svg viewBox="0 0 120 140"><rect x="22" y="14" width="76" height="104" rx="10" fill="#2b2b33" stroke="#8a8a96" stroke-width="3"/><rect x="18" y="40" width="84" height="8" rx="3" fill="#55555f"/><rect x="18" y="84" width="84" height="8" rx="3" fill="#55555f"/><rect x="34" y="56" width="52" height="20" rx="4" fill="#D4A017"/><text x="60" y="71" text-anchor="middle" font-family="Montserrat,sans-serif" font-weight="900" font-size="13" fill="#1a0405">OIL</text><circle cx="48" cy="20" r="5" fill="#18181d"/></svg><i class="mk-drop"></i><i class="mk-pool"></i></div>`,
        usd: () => `<div class="mk-ico coin"><b>$</b></div>`,
        gbp: () => `<div class="mk-ico coin"><b>£</b></div>`,
        eur: () => `<div class="mk-ico coin"><b>€</b></div>`
      };
      const icon = x => { const k = Object.keys(ICON).find(k => M[k] === x); return k ? ICON[k]() : ""; };
      const short = { "Crude oil (Brent)": ["Brent crude", "অপরিশোধিত তেল"] };
      const tile = (x, unit, i, d = 2) => x ? `<div class="sg-card mt ${up(x) ? "up" : "down"}" style="--i:${i}"><div class="sg-band">${icon(x)}<div class="sg-name">${flip(esc(short[x.en]?.[0] || x.en), esc(x.bn), "mn")}</div></div><div class="sg-body"><div class="mt-val">${flip(`${unit[0]}${fx(x.value, d)}`, `${unit[1]}${bnDigits(fx(x.value, d))}`)}</div>${inr(x)}${chip(x)}</div></div>` : "";
      const head = (en, bn) => segHead(en, bn, M.at, M.open ? ["LIVE", "লাইভ"] : ["LAST CLOSE", "শেষ দর"]);
      const screens = [
        { d: 2.5, h: () => segOpen("MARKET", "বাজারের খবর", M.open ? "লাইভ · LIVE" : "শেষ দর · LAST CLOSE", `<svg class="mk-line" viewBox="0 0 1920 400" preserveAspectRatio="none"><path d="M0,330 L180,300 L320,320 L470,240 L620,262 L760,180 L900,210 L1060,120 L1220,150 L1380,80 L1540,110 L1700,40 L1920,60"/></svg>`) },
        { d: 4, h: () => `<div class="sg-screen">${head("Indices", "সূচক")}<div class="sg-row n2">${idx(M.nifty, 0)}${idx(M.sensex, 1)}</div></div>` },
        ...(M.gainers?.length ? [{ d: 3.5, h: () => `<div class="sg-screen">${head("Top gainers", "সবচেয়ে বেশি বেড়েছে")}<div class="sg-list">${M.gainers.map(mover).join("")}</div></div>` }] : []),
        ...(M.losers?.length ? [{ d: 3.5, h: () => `<div class="sg-screen">${head("Top losers", "সবচেয়ে বেশি কমেছে")}<div class="sg-list">${M.losers.map(mover).join("")}</div></div>` }] : []),
        { d: 3.5, h: () => `<div class="sg-screen">${head("Commodities", "পণ্য")}<div class="sg-row n3">${tile(M.crude, ["$", "$"], 0)}${tile(M.gold, ["$", "$"], 1)}${tile(M.silver, ["$", "$"], 2)}</div><div class="sg-note">${flip("Rupee values at the international rate, before Indian duties and taxes", "টাকার দর আন্তর্জাতিক দামে, ভারতের শুল্ক ও কর ছাড়া", "mnote")}</div></div>` },
        { d: 3, h: () => `<div class="sg-screen">${head("Rupee", "টাকা")}<div class="sg-row n3">${tile(M.usd, ["₹", "₹"], 0)}${tile(M.gbp, ["₹", "₹"], 1)}${tile(M.eur, ["₹", "₹"], 2)}</div></div>` },
        { d: 2, h: () => segOpen("MARKET", "বাজারের খবর", "রাষ্ট্রিক্সের সঙ্গে থাকুন · Stay with Rashtrix") }
      ];
      const sum = screens.reduce((n, x) => n + x.d, 0), scale = total / sum;
      let at = 0; screens.forEach(x => { x.d *= scale; x.at = at; at += x.d; });
      let shownM = -1;
      const drawM = () => { if (!el.isConnected && st.current) return; const e = (now() - (sc.startAt || now())) / 1000, k = Math.max(0, screens.findLastIndex(x => e >= x.at)); if (k === shownM) return; const first = shownM < 0; shownM = k;
        const paint = () => { el.innerHTML = `<div class="seg mk${channel === "v" ? " v" : ""}"><i class="bs-bg"></i>${newsDeco("markets")}<i class="bs-glow"></i>${screens[k].h()}${k > 0 && k < screens.length - 1 ? segStrap("MARKET UPDATE", "বাজারের খবর", screens, k) : ""}</div>`; };
        if (first || !el.isConnected) return paint();
        const w = document.createElement("div"); w.className = "bs-wipe mk-wipe"; w.innerHTML = "<i></i><i></i><i></i>";
        stage.append(w); if (!st.muted) whoosh(st.audio);
        setTimeout(paint, 330); setTimeout(() => w.remove(), 900); };
      drawM(); const tm = setInterval(() => el.isConnected ? drawM() : clearInterval(tm), 250);
    } else if (g.kind === "weather") {
      playLink("weather", el);   // after each bulletin: the weather, West Bengal then India
      const P = st.tv?.weatherPlaces || [], total = sc.dur || 45, wb = P.filter(p => p.zone === "wb"), ind = P.filter(p => p.zone === "in");
      const chunk = (a, n) => a.reduce((o, x, i) => (i % n ? o[o.length - 1].push(x) : o.push([x]), o), []);
      // Fast-paced: a short opening, a quick section card (not in the 30-second version), the
      // cities three at a time sharing what is left, and a short close.
      const short = total < 40, open = short ? 2.5 : 3, close = short ? 2 : 2.5, secD = short ? 0 : 1.5;
      const screens = [{ t: "open", d: open }];
      const cardScreens = [...(wb.length ? [...(secD ? [{ t: "sec", zone: "wb" }] : []), ...chunk(wb, 3).map(c => ({ t: "cards", zone: "wb", c }))] : []), ...(ind.length ? [...(secD ? [{ t: "sec", zone: "in" }] : []), ...chunk(ind, 3).map(c => ({ t: "cards", zone: "in", c }))] : [])];
      const nCards = cardScreens.filter(x => x.t === "cards").length, nSec = cardScreens.length - nCards;
      const per = Math.max(3, (total - open - close - nSec * secD) / Math.max(1, nCards));
      cardScreens.forEach(x => screens.push({ ...x, d: x.t === "sec" ? secD : per }));
      screens.push({ t: "close", d: close });
      let at = 0; screens.forEach(x => { x.at = at; at += x.d; });
      const ZONE = { wb: ["WEST BENGAL", "পশ্চিমবঙ্গ"], in: ["INDIA", "দেশ"] };
      const day = new Date(sc.startAt || now()).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
      const sky = k => `<div class="wx-sky k-${k}"><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i></div>`;
      const card = (p, i) => `<div class="sg-card wc" style="--i:${i}"><div class="sg-band k-${p.kind}">${sky(p.kind)}<div class="sg-name">${flip(esc(p.en), esc(p.bn), "wn")}</div></div>
        <div class="sg-body"><div class="wc-temp">${flip(`${p.temp}<sup>°C</sup>`, `${bnDigits(p.temp)}<sup>°সে</sup>`, "wt")}</div>
        <div class="wc-kind">${flip(esc(p.kindEn), esc(p.kindBn), "wk")}</div>
        <div class="wc-facts"><span>${flip(`High ${p.hi}° · Low ${p.lo}°`, `সর্বোচ্চ ${bnDigits(p.hi)}° · সর্বনিম্ন ${bnDigits(p.lo)}°`, "wf")}</span><span>${flip(`Humidity ${p.hum}% · Wind ${p.wind} km/h`, `আর্দ্রতা ${bnDigits(p.hum)}% · হাওয়া ${bnDigits(p.wind)} কিমি`, "wf")}</span></div></div></div>`;
      const screenHTML = x => x.t === "open" ? segOpen("WEATHER", "আবহাওয়ার খবর", esc(day), sky("sun")) : x.t === "close" ? segOpen("WEATHER", "আবহাওয়ার খবর", "রাষ্ট্রিক্সের সঙ্গে থাকুন · Stay with Rashtrix", sky("sun"))
        : x.t === "sec" ? `<div class="sg-sec"><b data-no-tr>${ZONE[x.zone][0]}</b><span>${ZONE[x.zone][1]}</span><i></i></div>`
        : `<div class="sg-screen">${segHead(ZONE[x.zone][0], ZONE[x.zone][1], st.tv?.weatherAt)}<div class="sg-row n${x.c.length}">${x.c.map(card).join("")}</div></div>`;
      let shownW = -1;
      const drawW = () => { if (!el.isConnected && st.current) return; const e = (now() - (sc.startAt || now())) / 1000, k = Math.max(0, screens.findLastIndex(x => e >= x.at)); if (k === shownW) return; const first = shownW < 0; shownW = k;
        const paint = () => { el.innerHTML = `<div class="seg wx${channel === "v" ? " v" : ""}"><i class="bs-bg"></i>${newsDeco("weather")}<i class="bs-glow"></i>${screenHTML(screens[k])}${k > 0 && k < screens.length - 1 ? segStrap("WEATHER UPDATE", "আবহাওয়ার খবর", screens, k) : ""}</div>`; };
        if (first || !el.isConnected) return paint();
        const w = document.createElement("div"); w.className = "bs-wipe wx-wipe"; w.innerHTML = "<i></i><i></i><i></i>";
        stage.append(w); if (!st.muted) whoosh(st.audio);
        setTimeout(paint, 330); setTimeout(() => w.remove(), 900); };
      drawW(); const tw = setInterval(() => el.isConnected ? drawW() : clearInterval(tw), 250);
    } else if (g.kind === "seg" && g.name === "soth") {   // এই ঘণ্টার বড় খবর: fast beats in the channel's graphics
      const items = g.items || [], head = g.head || 2.6, v = channel === "v", H0 = items[0] || {};
      const starts = []; { let a = head; for (const x of items) { starts.push(a); a += x.d0; } }
      const places = H0.places || [], icon = SOTH_ICONS[H0.topic] || SOTH_ICONS.news;
      // A sentence as words, the figures and the places it names marked (the screen lights each word
      // as the newsreader reaches it).
      const wordsOf = (l, d) => soWords(l, d, places);
      const partOfDay = h => h < 4 ? "রাত" : h < 6 ? "ভোর" : h < 12 ? "সকাল" : h < 16 ? "দুপুর" : h < 18 ? "বিকেল" : h < 20 ? "সন্ধ্যা" : "রাত";
      const clockBn = t => { const d = new Date(t + 5.5 * 3600e3), h = d.getUTCHours(), m = d.getUTCMinutes(); return `${partOfDay(h)} ${bnDigits(h % 12 || 12)}টা${m ? ` ${bnDigits(String(m).padStart(2, "0"))}` : ""}`; };
      const dayOf = t => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
      const tIST = x => { const t = Date.parse(x); if (!t) return ""; const dd = Math.round((Date.parse(dayOf(now())) - Date.parse(dayOf(t))) / 864e5); return `${dd === 1 ? "গতকাল " : dd > 1 ? `${bnDigits(dd)} দিন আগে ` : ""}${clockBn(t)}`; };
      const count = n => { const to = Number(n.dataset.to), dec = n.dataset.dec === "1", t0 = performance.now(); const step = t => { if (!n.isConnected) return; const p = Math.min(1, (t - t0) / 1400), e = 1 - Math.pow(1 - p, 3); n.textContent = bnDigits((dec ? (to * e).toFixed(1) : Math.round(to * e)).toLocaleString("en-IN")); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
      const nOf = items.filter(x => x.line != null && x.k !== "end").length;
      const beatHTML = (x, i) => {
        const tag = (t, cls = "") => `<span class="so-tag ${cls}">${esc(t)}</span>`;
        if (x.k === "head") return `<div class="so-beat so-head"><div class="so-ico">${icon}<i></i><i></i></div><div class="so-hd">${tag(x.upd ? "নতুন তথ্য" : "এইমাত্র", "red")}${tag(DESK_BN[x.d] || x.d || "খবর")}<h1>${wordsOf(x.t, x.d0 * 0.6)}</h1></div></div>`;
        if (x.k === "type") return `<div class="so-beat so-type"><b class="so-n">${bnDigits(String(x.n + 1).padStart(2, "০"))}</b><p>${wordsOf(x.line, x.d0)}</p></div>`;
        if (x.k === "split") return `<div class="so-beat so-split"><div class="so-ico sm">${icon}</div><p>${wordsOf(x.line, x.d0)}</p></div>`;
        if (x.k === "stat") return `<div class="so-beat so-stat"><div class="so-fig"><b class="num" data-to="${x.fig.n}" data-dec="${x.fig.dec ? 1 : 0}">০</b><em>${esc(x.fig.unit)}</em></div><p>${wordsOf(x.line, x.d0)}</p></div>`;
        if (x.k === "map") return `<div class="so-beat so-map"><div class="so-mapbox"><svg preserveAspectRatio="xMidYMid meet"></svg></div>${x.line ? `<p class="so-cap">${wordsOf(x.line, x.d0)}</p>` : ""}</div>`;
        if (x.k === "quote") return `<div class="so-beat so-quote"><b class="q">“</b><p>${wordsOf(x.quote, 4.5)}</p><small>প্রতিবেদন থেকে</small></div>`;
        if (x.k === "tl") return `<div class="so-beat so-tl">${tag("এখনও পর্যন্ত", "gold")}<ol>${x.timeline.map((r, j) => `<li style="--i:${j}"><em>${esc(tIST(r.at))}</em><span>${esc(r.t)}</span></li>`).join("")}<li class="now" style="--i:${x.timeline.length}"><em>এখন</em><span>${esc(x.t)}</span></li></ol></div>`;
        if (x.k === "end") return `<div class="so-beat so-end"><img src="${LOGO}" alt=""><div><b>আরও খবর আসছে</b><span>দেখতে থাকুন রাষ্ট্রিক্স ২৪×৭</span></div></div>`;
        return "";
      };
      el.innerHTML = `<div class="so${v ? " v" : ""}" data-tone="0" style="--o:${head}s"><i class="so-bg"></i><i class="so-stripes"></i><div class="so-wm">${icon}</div>
        <div class="so-open"><i class="sl a"></i><i class="sl b"></i><i class="sl c"></i><div class="so-open-in"><small>এই ঘণ্টার</small><b>বড় খবর</b><span>${esc(clockBn(now()))}</span></div></div>
        <div class="so-stage"></div>
        <div class="so-bar"><b><i></i>ঘণ্টার বড় খবর</b><span class="so-bar-t">${esc(H0.t || "")}</span><em class="so-ct"></em><div class="so-steps">${items.map(x => `<i style="--d:${x.d0}s"></i>`).join("")}</div></div></div>`;
      const root = el.querySelector(".so");
      // The map: India's states (Natural Earth), the neighbours, the places pinned; it flies in from
      // a wide view to the places, and the labels always sit inside the frame.
      let shownI = -2, voiced = false;
      const tones = { head: 1, type: 0, split: 2, stat: 1, map: 3, quote: 2, tl: 0, end: 1 };
      const draw = () => {
        if (!el.isConnected) return;
        const e = (now() - (sc.startAt || now())) / 1000;
        let i = -1; for (let j = 0; j < starts.length; j++) if (e >= starts[j]) i = j;
        if (i <= shownI) return;   // forward only
        const first = shownI === -2; shownI = i;
        if (i < 0) return;
        root.classList.add("on");
        const x = items[i], stg = root.querySelector(".so-stage");
        root.dataset.tone = String(tones[x.k] ?? 0);
        stg.insertAdjacentHTML("beforeend", beatHTML(x, i));
        [...stg.children].slice(0, -1).forEach(n => { n.classList.add("out"); setTimeout(() => n.remove(), 450); });
        if (!first) { const sw = document.createElement("i"); sw.className = "so-swipe"; root.append(sw); setTimeout(() => sw.remove(), 600); }
        root.querySelectorAll(".so-steps i").forEach((n, j) => { n.className = j < i ? "done" : j === i ? "on" : ""; });
        const li = items.slice(0, i + 1).filter(y => y.line != null && y.k !== "end").length;
        root.querySelector(".so-ct").textContent = x.line != null && x.k !== "end" ? `${bnDigits(li)}/${bnDigits(nOf)}` : "";
        root.classList.toggle("bar-t", i > 0);
        stg.querySelectorAll(".num[data-to]").forEach(n => { if (!n.dataset.go) { n.dataset.go = 1; count(n); } });
        if (x.k === "map") { const svg = stg.lastElementChild?.querySelector("svg"); if (svg) soMap(svg, x.places, v); }
        if (x.k === "end" || x.k === "quote" || x.k === "tl") { if (!st.muted) whoosh(st.audio); }
        // The newsreader reads the story from the headline beat on (once; a late joiner hears it
        // from where the beat began only if it is still the headline).
        if (!voiced && x.k === "head" && e - starts[i] < 2) { voiced = true; sothSay(H0.voice || []); }
      };
      let tok = {};
      const sothSay = list => { tok.off = true; const me = tok = {};
        const play = k => { if (me.off || k >= list.length || st.muted || !st.audio) return; voiceBuf(list[k]).then(buf => { if (me.off || !buf || st.muted || !el.isConnected) return; me.src = voPlay(buf, 1.25, () => setTimeout(() => play(k + 1), 80)); }); };
        play(0); };
      draw(); const tS = setInterval(() => { if (el.isConnected) draw(); else { clearInterval(tS); tok.off = true; try { tok.src?.stop(); } catch { /* done */ } } }, 120);
      if ((now() - (sc.startAt || now())) / 1000 < 1.5) { if (!st.muted) whoosh(st.audio); playLink("seg:soth", el); }
    } else if (g.kind === "seg") {   // a segment (src/segments.js): a title card, then its items one by one
      const NAMES = st.tv?.segNames || {}, name = g.name, title = NAMES[name] || "", items = g.items || [], v = channel === "v" ? " v" : "";
      if (output && !g.replay && items.length) progRecord("segment", name, Math.floor((sc.startAt || now()) / QUARTER) * QUARTER, items, false, title);
      const head = g.head || 4, starts = []; { let a = head; for (const x of items) { starts.push(a); a += x.d0; } }
      const kick = { entertainment: "পর্দা, মঞ্চ আর তারকাদের খবর", lifestyle: "স্বাস্থ্য, খাওয়াদাওয়া, বেড়ানো", kolkata10: "শহর ও রাজ্যের দশ খবর", world: "দুনিয়ার বড় খবর", bangladesh: "পড়শি দেশের খবর", sports: "মাঠের খবর", numbers: "আজকের খবরের অঙ্ক", onthisday: "ইতিহাসের পাতা থেকে", city: "আবহাওয়া, যাতায়াত, শহর", soth: "বিস্তারিত" }[name] || "";
      const count = n => { const to = Number(n.dataset.to), dec = n.dataset.dec === "1", t0 = performance.now(); const step = t => { if (!n.isConnected) return; const p = Math.min(1, (t - t0) / 1300), e = 1 - Math.pow(1 - p, 3); n.textContent = bnDigits((dec ? (to * e).toFixed(1) : Math.round(to * e)).toLocaleString("en-IN")); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
      const tIST = v => { try { return bnDigits(new Date(Date.parse(v) + 5.5 * 3600e3).toISOString().slice(11, 16)); } catch { return ""; } };
      const itemHTML = (x, i) => {
        if (x.lead) { const L = x.lead, im = (L.images || [])[0]; return `<div class="sx-item sx-lead">${im ? `<div class="sx-lead-img"><img src="${esc(im.src)}" alt="" referrerpolicy="no-referrer" onload="this.classList.add('ok')"></div>` : ""}<i class="s1"></i><i class="s2"></i><div class="sx-lead-in"><span class="brk-tag">${L.upd ? "নতুন তথ্য" : "এই ঘণ্টার বড় খবর"}</span><small>${esc(DESK_BN[L.d] || L.d || "খবর")}</small><b>${esc(L.t)}</b></div></div>`; }
        if (x.map) return `<div class="sx-item sx-map"><span class="sx-lbl">কোথায়</span><div class="sx-mapbox"><svg viewBox="0 0 1600 760" preserveAspectRatio="xMidYMid meet"></svg></div></div>`;
        if (x.quote) return `<div class="sx-item sx-quote"><b class="q">“</b><p>${esc(x.quote)}</p><small>— প্রতিবেদন থেকে</small></div>`;
        if (x.timeline) return `<div class="sx-item sx-tl"><span class="sx-lbl">ঘটনাক্রম</span><ol>${x.timeline.map((r, j) => `<li style="--i:${j}"><em>${tIST(r.at)}</em><span>${esc(r.t)}</span></li>`).join("")}<li class="now" style="--i:${x.timeline.length}"><em>এখন</em><span>${esc(x.title)}</span></li></ol></div>`;
        if (x.pts) return `<div class="sx-item sx-pts"><span class="sx-lbl">মূল তথ্য</span><ol>${x.pts.map((t, j) => `<li style="--i:${j}"><i>${bnDigits(j + 1)}</i><span>${esc(t)}</span></li>`).join("")}</ol></div>`;
        if (x.photo) return `<div class="sx-item sx-photo"><img src="${esc(x.photo.src)}" alt="" referrerpolicy="no-referrer" onload="this.classList.add('ok')"><b>${esc(x.title)}</b>${x.photo.credit ? `<small>${esc(x.photo.credit)}</small>` : ""}</div>`;
        if (x.wx) return `<div class="sx-item sx-wx"><span class="sx-lbl">আবহাওয়া</span><div class="sx-wxl">${x.wx.map(w => `<div><b>${esc(w.bn || w.en)}</b><em>${bnDigits(Math.round(w.temp))}°</em><small>${esc(w.kindBn || "")}</small></div>`).join("")}</div></div>`;
        if (x.notice) return `<div class="sx-item sx-notice"><span class="sx-lbl">ডেস্কের বার্তা</span><p>${esc(x.notice)}</p></div>`;
        if (name === "numbers") return `<div class="sx-item sx-fig"><span class="sx-lbl">${esc(DESK_BN[x.d] || x.d || "খবর")}</span><div class="fig"><b class="num" data-to="${x.n}" data-dec="${x.dec ? 1 : 0}">০</b><em>${esc(x.unit)}</em></div><p>${esc(x.line)}</p></div>`;
        if (name === "onthisday") return `<div class="sx-item sx-otd"><b class="sx-year">${bnDigits(x.y)}</b><p>${esc(x.text)}</p></div>`;
        return `<div class="sx-item${x.img ? " has-img" : ""}"><div class="sx-num">${bnDigits(i + 1)}</div><div class="sx-body"><span class="sx-lbl">${esc(DESK_BN[x.d] || x.d || "খবর")}</span><h2>${esc(x.t)}</h2>${x.line && x.line !== x.t ? `<p>${esc(x.line)}</p>` : ""}</div>${x.img ? `<div class="sx-img"><img src="${esc(x.img)}" alt="" referrerpolicy="no-referrer" onload="this.classList.add('ok')"></div>` : ""}</div>`;
      };
      const score = name === "sports" && st.tv?.segs?.score ? `<div class="sx-score"><span>স্কোর</span><b>${esc(st.tv.segs.score)}</b></div>` : "";
      el.innerHTML = `<div class="sx sx-${esc(name)}${v}"><i class="sx-bg"></i>${newsDeco(name)}<div class="sx-stage"></div>
        <div class="sx-title"><small>রাষ্ট্রিক্স ২৪×৭</small><b>${esc(title)}</b><span>${esc(kick)}</span><i></i></div>${score}
        <div class="sx-strap"><b>${esc(title)}</b><div class="sx-steps">${items.map((x, j) => `<i style="--d:${x.d0}s"></i>`).join("")}</div><img src="${LOGO}" alt=""></div></div>`;
      let shownI = -1, tok = {};
      // An item's line (or, for the story of the hour, its recordings one after the other).
      const say = x => { tok.off = true; try { tok.src?.stop(); } catch { /* done */ } tok = {}; const me = tok, list = x.lead ? x.lead.voice || [] : x.voice ? [x.voice] : [];
        const play = k => { if (me.off || k >= list.length || st.muted || !st.audio) return; voiceBuf(list[k]).then(buf => { if (me.off || !buf || st.muted || !el.isConnected) return; me.src = voPlay(buf, 1.25, () => setTimeout(() => play(k + 1), 120)); }); };
        play(0); };
      // The map: the region's outlines (Natural Earth, public/tv/), the places as pins, in Bengali.
      const drawMap = async (svg, places) => {
        const near = places.every(p => p.lon > 60 && p.lon < 100 && p.lat > 5 && p.lat < 40);
        const shapes = await (MAPS[near ? "sa" : "w"] ||= fetch(near ? "/tv/map-southasia.json" : "/tv/map-world.json").then(r => r.json()).catch(() => []));
        if (!svg.isConnected) return;
        let [lo0, lo1, la0, la1] = [Math.min(...places.map(p => p.lon)), Math.max(...places.map(p => p.lon)), Math.min(...places.map(p => p.lat)), Math.max(...places.map(p => p.lat))];
        const padX = Math.max(3.5, (lo1 - lo0) * 0.35), padY = Math.max(2.2, (la1 - la0) * 0.35);
        lo0 -= padX; lo1 += padX; la0 -= padY; la1 += padY;
        const W = 1600, H = 760, k = Math.min(W / (lo1 - lo0), H / ((la1 - la0) * 1.1)), cx = (lo0 + lo1) / 2, cy = (la0 + la1) / 2;
        const P = (lon, lat) => [W / 2 + (lon - cx) * k, H / 2 - (lat - cy) * k * 1.1];
        const path = r => "M" + r.map(([x, y]) => P(x, y).map(v => v.toFixed(1)).join(",")).join("L") + "Z";
        const home = new Set(["356"]);
        svg.innerHTML = shapes.map(c => `<path class="${home.has(c.id) ? "home" : ""}" d="${c.r.map(path).join("")}"/>`).join("") +
          places.map((p, j) => { const [x, y] = P(p.lon, p.lat); return `<g class="pin" style="--i:${j}" transform="translate(${x.toFixed(0)},${y.toFixed(0)})"><circle r="16"/><circle class="ring" r="16"/><text x="26" y="12">${esc(p.name)}</text></g>`; }).join("");
      };
      const drawS = () => {
        if (!el.isConnected && st.current) { tok.off = true; try { tok.src?.stop(); } catch { /* done */ } return; }
        const e = (now() - (sc.startAt || now())) / 1000, box = el.querySelector(".sx"); if (!box) return;
        if (e >= head - 0.6) box.classList.add("on");
        let i = -1; for (let j = 0; j < starts.length; j++) if (e >= starts[j]) i = j;
        if (i <= shownI) return;   // forward only: a clock correction never steps back
        if (i >= 0) box.classList.add("on");
        shownI = i; const stage = box.querySelector(".sx-stage");
        stage.insertAdjacentHTML("beforeend", itemHTML(items[i], i));
        [...stage.children].slice(0, -1).forEach(n => { n.classList.add("out"); setTimeout(() => n.remove(), 700); });
        box.querySelectorAll(".sx-steps i").forEach((n, j) => { n.className = j < i ? "done" : j === i ? "on" : ""; });
        stage.querySelectorAll(".num[data-to]").forEach(n => { if (!n.dataset.go) { n.dataset.go = 1; count(n); } });
        if (items[i].map) { const svg = stage.lastElementChild?.querySelector("svg"); if (svg) drawMap(svg, items[i].map); }
        say(items[i]);
      };
      drawS(); const tS = setInterval(() => el.isConnected ? drawS() : (clearInterval(tS), drawS()), 250);
      if ((now() - (sc.startAt || now())) / 1000 < 2) playLink(`seg:${name}`, el);
      st.resumeVoice = () => { if (el.isConnected && shownI >= 0) say(items[shownI]); };
    } else if (g.kind === "avo") {   // the AVO Breaking Engine: each story 30 seconds, read over its pictures
      const list = (g.stories || []).filter(Boolean).map(withClips), at0 = sc.startAt || now();
      // Every byte plays in full: the block's clock (lag) stops while a byte loads and while it runs
      // past its planned length, and jumps on when it ends early.
      let lag = 0, lastTick = Date.now();
      const byteClock = () => {
        const dt = Math.min(1000, Date.now() - lastTick); lastTick = Date.now();
        const r = st.byteRun; if (!r || r.at0 !== at0 || st.byteKey !== r.key || !el.querySelector(".avo-byte")) return;
        const pos = (now() - at0 - lag) / 1000 - AVO_INTRO - r.base;
        if (!r.started) { if (Date.now() - r.t0 < 15000) lag += dt; }
        else if (r.ended) { if (r.end - pos > 0.8) lag -= (r.end - pos - 0.3) * 1000; r.done = true; }
        else if (pos >= r.end - 0.3 && Date.now() - r.t0 < 15 * 60e3) lag += dt;
        st.avoExtra = { start: sc.startAt, ms: lag };
      };
      const lens = list.map(avoLen), starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0));
      // Pictures are loaded in advance and shown only once they have really loaded (a picture
      // that fails never shows as a black screen); the channel's text cards make up four.
      const imgState = st.avoImg ||= new Map();
      // A publication's logo or house card (a mark on a plain background) is never shown: a news
      // photograph has many colours; such a card is mostly one flat colour with few others.
      const logoCard = im => { try {
        const c = document.createElement("canvas"); c.width = 48; c.height = 27; const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(im, 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data, bins = new Map(), n = d.length / 4;
        for (let j = 0; j < d.length; j += 4) { const q = (d[j] >> 6) * 16 + (d[j + 1] >> 6) * 4 + (d[j + 2] >> 6); bins.set(q, (bins.get(q) || 0) + 1); }
        const shares = [...bins.values()].map(v => v / n).sort((a, b) => b - a), used = shares.filter(v => v > 0.01).length;
        return shares[0] > 0.72 || (shares[0] > 0.45 && used <= 4);
      } catch { return false; } };
      // In the app (phones) each picture is shrunk to the screen's size once and kept as a small
      // copy, one at a time: a news photo can be 4000 pixels wide, and several of those decoded
      // at once made phones close the page (it went white and reloaded).
      const small = st.smallImg ||= new Map();
      const preload = x => (x.images || []).forEach(i => {
        if (small.has(i.src)) { const s = small.get(i.src); if (s) { i.orig = i.src; i.src = s; } return; }
        if (imgState.has(i.src)) return; imgState.set(i.src, "loading");
        if (mode === "app" && window.createImageBitmap) { shrinkQ(i.src, channel === "v" ? 1080 : 1280).then(r => { small.set(i.src, r?.url || ""); imgState.set(i.src, r && r.w >= 320 && !r.logo ? "ok" : "bad"); if (r?.url) imgState.set(r.url, imgState.get(i.src)); }); return; }
        const im = new Image(); im.referrerPolicy = "no-referrer"; im.onload = () => imgState.set(i.src, im.naturalWidth >= 320 && !logoCard(im) ? "ok" : "bad"); im.onerror = () => imgState.set(i.src, "bad"); im.src = i.src; });
      // A story's pictures, each as its small copy once that is made (the app).
      const imgsOf = x => [...(x.videos || []).map(v => { const src = v.kind === "yt" ? `yt:${v.id}` : v.url; imgState.set(src, "ok"); return { src, video: v, credit: "" }; }), ...(x.images || []).map(i => { const sm = small.get(i.orig || i.src); if (sm && i.src !== sm) { i.orig = i.orig || i.src; i.src = sm; } return i; })];
      // A picture, or a video added by hand (muted, looping, never clickable).
      const mediaTag = i => !i?.video ? `<img src="${esc(i?.src || "")}" alt="" referrerpolicy="no-referrer">`
        : i.video.kind === "yt" ? `<iframe class="avo-vid" src="https://www.youtube.com/embed/${esc(i.video.id)}?autoplay=1&mute=1&controls=0&loop=1&playlist=${esc(i.video.id)}&playsinline=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media" title=""></iframe>`
        : `<video class="avo-vid" src="${esc(i.video.url)}" autoplay muted loop playsinline></video>`;
      const shrinkQ = (src, W) => (st.shrinkChain = (st.shrinkChain || Promise.resolve()).then(async () => {
        try {
          const r = await fetch(src, { referrerPolicy: "no-referrer" }); if (!r.ok) return null;
          const bmp = await createImageBitmap(await r.blob()), w = bmp.width;
          const k = Math.min(1, W / w), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(bmp.height * k);
          c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
          const logo = logoCard(c), blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.84)); c.width = c.height = 0;
          if (!blob) return null;
          // (old copies are let go: at most 40 kept)
          if (small.size > 40) { const [k0, u0] = small.entries().next().value; small.delete(k0); if (u0) URL.revokeObjectURL(u0); }
          return { url: URL.createObjectURL(blob), w, logo };
        } catch { return null; }
      }));
      list.forEach(preload);
      // The slides of a story: its photographs, and to keep it lively (and to make up four when
      // photos are few) the channel's animated cards: BREAKING NEWS, a Bengali infographic with a
      // key figure counting up, the story's key points one by one, and its photos re-treated (a red
      // duotone with the headline, a split frame). Never a logo card, never a blank.
      const BN0 = "০১২৩৪৫৬৭৮৯", toNum = t => Number(String(t).replace(/[০-৯]/g, d => BN0.indexOf(d)).replace(/,/g, ""));
      const UNITS = "কোটি|লক্ষ|লাখ|হাজার|টাকা|জন|শতাংশ|%|ফুট|কিমি|কিলোমিটার|ডিগ্রি|বছর|দিন|ঘণ্টা|মিটার|টন|বিঘা|একর|কেজি|বার|টি";
      const factOf = x => { for (const l of x.lines || []) { const m = l.match(new RegExp(`([০-৯0-9][০-৯0-9,.]*)\\s*(${UNITS})`)); if (m && toNum(m[1]) > 0) return { n: toNum(m[1]), dec: /[.]/.test(m[1]), unit: m[2], line: l }; } return null; };
      const pointsOf = x => (x.lines || []).slice(1, 4);
      // A story with fewer than two verified photos (src/bulletinimg.js) is told in motion
      // graphics: its headline with the story's icon, the map of its places, its figure counting up,
      // its sentences lighting up as they are read (and its one photo, if it has one).
      // (the desk can choose the look: motion graphics, or photos even when few)
      const graphic = x => x.scene === "motion" || (x.scene !== "photo" && !(x.images || []).length);
      // An AVO made from a breaking is a story by the time it airs: none of the breaking look
      // (no এই মুহূর্তে, no BREAKING NEWS card, no এইমাত্র tags); its words, pictures and videos stay.
      const calm = x => x?.origin === "breaking" || String(x?.id || "").startsWith("brk:");
      const gSlides = x => {
        const P = imgsOf(x).filter(i => imgState.get(i.src) === "ok"), f = factOf(x), out = [{ brk: 1 }];
        if (P[0]) out.push({ img: P[0] });
        out.push({ g: "head" });
        if ((x.places || []).length) out.push({ g: "map" });
        if (f) out.push({ g: "stat", f });
        // (the sentence with the figure is already on the figure's slide)
        (x.lines || []).slice(1).filter(l => !(f && l.startsWith(f.line.replace(/…$/, "")))).forEach((l, i) => out.push({ g: i % 2 ? "split" : "type", l, n: i + 2 }));
        // The one photo once more, in red with the headline, before the last beat.
        if (P[0] && out.length >= 5) out.splice(out.length - 1, 0, { img: P[0], fx: "duo" });
        return out;
      };
      const slidesOf = x => {
        if (x.ex) return exSlides(x);
        if (graphic(x)) return gSlides(x);
        const P = imgsOf(x).filter(i => imgState.get(i.src) === "ok").slice(0, 6);
        const ex = [{ brk: 1 }], f = factOf(x), pts = pointsOf(x);
        if (f) ex.unshift({ fact: f });
        if (pts.length >= 2) ex.push({ pts });
        // No split frame (it only repeated the same picture twice).
        const v = P.length ? [{ img: P[0], fx: "duo" }] : [];
        // Every story opens with the red BREAKING NEWS card, then its key points (or its key
        // figure), then its photographs (and their re-treated versions), then any other card.
        const out = [{ brk: 1 }];
        const info = pts.length >= 2 ? { pts } : f ? { fact: f } : null;
        if (info) out.push(info);
        out.push(...P.map(i => ({ img: i })));
        if (out.length < 4) out.push(...v);
        if (out.length < 4 && f && !out.some(o => o.fact)) out.push({ fact: f });
        while (out.length < 4) out.push({ brk: 2 + out.length });
        return out.slice(0, 7);
      };
      const bgOf = x => imgsOf(x).find(i => !i.video && imgState.get(i.src) === "ok");
      const gHTML = (x, sl, d) => {
        const icon = SOTH_ICONS[x.topic] || SOTH_ICONS.news, pl = x.places || [], tone = { head: 1, map: 3, stat: 2, type: 0, split: 2 }[sl.g] ?? 0;
        const beat = sl.g === "head" ? `<div class="so-beat so-head"><div class="so-ico">${icon}<i></i><i></i></div><div class="so-hd"><span class="so-tag red">${x.upd ? "নতুন তথ্য" : calm(x) ? "বিস্তারিত" : "এইমাত্র"}</span><span class="so-tag">${esc(deskOf(x))}</span><h1>${soWords(x.title, d * 0.6, pl)}</h1></div></div>`
          : sl.g === "map" ? `<div class="so-beat so-map"><div class="so-mapbox"><svg preserveAspectRatio="xMidYMid meet"></svg></div></div>`
          : sl.g === "stat" ? `<div class="so-beat so-stat"><div class="so-fig"><b class="num" data-to="${sl.f.n}" data-dec="${sl.f.dec ? 1 : 0}">০</b><em>${esc(sl.f.unit)}</em></div><p>${soWords(sl.f.line, d, pl)}</p></div>`
          : sl.g === "split" ? `<div class="so-beat so-split"><div class="so-ico sm">${icon}</div><p>${soWords(sl.l, d, pl)}</p></div>`
          : `<div class="so-beat so-type"><b class="so-n">${bnDigits(String(sl.n).padStart(2, "০"))}</b><p>${soWords(sl.l, d, pl)}</p></div>`;
        return `<div class="avo-slide avo-g"><div class="so on${channel === "v" ? " v" : ""}" data-tone="${tone}"><i class="so-bg"></i><i class="so-stripes"></i><div class="so-wm">${icon}</div><div class="so-stage">${beat}</div></div></div>`;
      };
      // ---- The explainer look (political and world stories; src/avo.js screenStory `ex`): paper,
      // serif type, one idea per shot. A headline that builds word by word, the story's checked photos
      // as taped clippings, its figure as a big counting number, two figures side by side, a quote
      // on torn paper, the map of its places, its lines one per shot with the key words marked, and
      // the photo again full frame to close. Cuts run hard, whip, hard, zoom; every shot pushes in.
      // (lines stay whole sentences; a long one is set smaller to fit, never cut with a "…")
      const exShort = t => String(t || "");
      const quoteOf = x => {
        for (const l of x.lines || []) {
          const m = l.match(/[“"‘]([^”"’]{14,170})[”"’]/); if (!m || m[1].split(/\s+/).length < 4) continue;
          // The speaker: the words before "বলেন / বলেছেন / জানান…" in the same line (never a pronoun).
          const sp = l.replace(m[0], " ").match(/([^\s,।:]+(?:\s[^\s,।:]+)?)\s+(?:বলেন|বলেছেন|বললেন|জানান|জানিয়েছেন|দাবি করেন|মন্তব্য করেন)/);
          const who = sp && !/^(তিনি|তাঁরা|তাঁর|উনি|ওঁরা|এদিন|সেখানে|তবে|আর)/.test(sp[1]) ? sp[1] : "";
          return { text: m[1].trim(), who, line: l };
        }
        return null;
      };
      const versusOf = x => {
        for (const l of x.lines || []) {
          const ms = [...l.matchAll(new RegExp(`([০-৯0-9][০-৯0-9,.]*)\\s*(${UNITS})`, "g"))].map(m => ({ n: toNum(m[1]), dec: /[.]/.test(m[1]), unit: m[2] })).filter(m => m.n > 0);
          for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) if (ms[i].unit === ms[j].unit && ms[i].n !== ms[j].n) return { a: ms[i], b: ms[j], line: exShort(l, 130) };
        }
        return null;
      };
      const exSlides = x => {
        const P = imgsOf(x).filter(i => imgState.get(i.src) === "ok").slice(0, 3), f = factOf(x), q = quoteOf(x), vs = versusOf(x);
        const lines = (x.lines || []).slice(1).filter(l => l !== q?.line && !(f && l.startsWith(f.line.replace(/…$/, "")))).map(l => exShort(l, 120));
        const out = [{ ex: "head" }];
        if (P[0]) out.push({ ex: "clip", img: P[0], n: 0 });
        if (f) out.push({ ex: "num", f });
        if (lines[0]) out.push({ ex: "line", l: lines[0], n: 2 });
        if (q) out.push({ ex: "quote", q });
        if (vs && !(f && vs.a.n === f.n && !q)) out.push({ ex: "vs", vs });
        if ((x.places || []).length) out.push({ ex: "map" });
        if (P[1]) out.push({ ex: "clip", img: P[1], n: 1 });
        lines.slice(1).forEach((l, i) => out.push({ ex: "line", l, n: i + 3 }));
        if (P[2]) out.push({ ex: "clip", img: P[2], n: 2 });
        // The close: the first photo full frame with the headline (or the headline again, on paper).
        out.push(P[0] ? { ex: "close", img: P[0] } : { ex: "head", close: 1 });
        return out;
      };
      const exWords = (l, d, pl = []) => {
        const ws = String(l || "").split(/\s+/).filter(Boolean), n = ws.reduce((a, b) => a + b.length + 1, 0); let at = 0;
        return ws.map(wd => {
          const cls = /[০-৯0-9]/.test(wd) ? "ex-hl" : pl.some(p => wd.startsWith(p.name)) ? "ex-red" : "";
          const t = (at / n) * d * 0.8; at += wd.length + 1;
          return `<span class="${cls}" style="--t:${t.toFixed(2)}s">${esc(wd)}</span>`;
        }).join(" ");
      };
      const exDate = () => bnDigits(new Date(now() + 5.5 * 3600e3).toLocaleDateString("bn-IN", { timeZone: "UTC", day: "numeric", month: "long" }));
      const exHTML = (x, sl, d) => {
        const pl = x.places || [], desk = esc(deskOf(x)), bg = bgOf(x);
        const back = bg && sl.ex !== "clip" && sl.ex !== "close" ? `<img class="ex-bgimg" src="${esc(bg.src)}" alt="" referrerpolicy="no-referrer">` : "";
        const kick = t => `<span class="ex-kick">${t}</span>`;
        const body = sl.ex === "head" ? `<div class="ex-head">${kick(`${desk} · ${x.upd ? "নতুন তথ্য" : sl.close ? "এক নজরে" : "এইমাত্র"}`)}<h1>${exWords(x.title, d * 0.55, pl)}</h1></div>`
          : sl.ex === "clip" ? `<figure class="ex-clip" style="--tilt:${[-2.2, 1.8, -1.2][sl.n] || -2}deg">${mediaTag(sl.img)}<i class="tape a"></i><i class="tape b"></i><i class="sweep"></i><b class="ex-stamp">${esc(pl[0]?.name || DESK_BN[x.desk] || "খবর")}</b></figure>`
          : sl.ex === "close" ? `<div class="ex-full">${mediaTag(sl.img)}<i class="ex-fade"></i><div class="ex-fullt">${kick(desk)}<h2>${exWords(x.title, d * 0.5, pl)}</h2></div></div>`
          : sl.ex === "num" ? `<div class="ex-num">${kick(`${desk} · সংখ্যায়`)}<div class="ex-fig"><b class="num" data-to="${sl.f.n}" data-dec="${sl.f.dec ? 1 : 0}">০</b><em>${esc(sl.f.unit)}</em></div><p>${esc(exShort(sl.f.line, 120))}</p></div>`
          : sl.ex === "vs" ? `<div class="ex-vs">${kick(`${desk} · তুলনায়`)}<div class="ex-vsrow"><div class="a"><b class="num" data-to="${sl.vs.a.n}" data-dec="${sl.vs.a.dec ? 1 : 0}">০</b><em>${esc(sl.vs.a.unit)}</em></div><i class="ex-arrow"></i><div class="b"><b class="num" data-to="${sl.vs.b.n}" data-dec="${sl.vs.b.dec ? 1 : 0}">০</b><em>${esc(sl.vs.b.unit)}</em></div></div><p>${esc(sl.vs.line)}</p></div>`
          : sl.ex === "quote" ? `<div class="ex-quote"><div class="ex-paper"><span class="ex-src">${esc(sl.q.who ? `${sl.q.who} · ${exDate()}` : exDate())}</span><blockquote>“${exWords(sl.q.text, d * 0.85, [])}”</blockquote></div></div>`
          : sl.ex === "map" ? `<div class="ex-map">${kick(`${desk} · কোথায়`)}<h3>${esc(pl.slice(0, 3).map(p => p.name).join(" · "))}</h3><div class="so-mapbox"><svg preserveAspectRatio="xMidYMid meet"></svg></div></div>`
          : `<div class="ex-line"><span class="ex-n">${bnDigits(String(sl.n).padStart(2, "০"))}</span><p>${exWords(sl.l, d * 0.85, pl)}</p></div>`;
        return `<div class="avo-slide ex-s ex-${sl.ex}">${back}<div class="ex-cam">${body}</div></div>`;
      };
      const slideHTML = (x, sl, d = 5) => {
        if (calm(x) && !sl.ex && !sl.g && !sl.img && !sl.fact && !sl.pts) {
          const vid = imgsOf(x).find(i => i.video), bg = vid ? null : bgOf(x), look = vid ? "vid" : bg ? "img" : "plain";
          return `<div class="avo-slide"><div class="avo-brk calm ${look}">${vid ? `<div class="brk-v">${mediaTag(vid)}</div><i class="tint"></i>` : bg ? `<div class="brk-p"><img class="bg" src="${esc(bg.src)}" alt="" referrerpolicy="no-referrer" onload="this.classList.add('ok')"></div>` : ""}<i class="s1"></i><i class="s2"></i><div class="in"><span class="brk-tag">বিস্তারিত</span><small data-no-tr>RASHTRIX NEWS</small><b>${esc(x.title)}</b></div></div></div>`;
        }
        if (sl.ex) return exHTML(x, sl, d);
        if (sl.g) return gHTML(x, sl, d);
        const desk = esc(deskOf(x));
        if (sl.img && sl.fx === "duo") return `<div class="avo-slide fx-duo">${mediaTag(sl.img)}<i class="duo"></i><b class="avo-big">${esc(x.title)}</b></div>`;
        if (sl.img && sl.fx === "split") return `<div class="avo-slide fx-split"><div class="sp a">${mediaTag(sl.img)}</div><div class="sp b">${mediaTag(sl.img)}</div><i class="sp-line"></i></div>`;
        if (sl.img) return `<div class="avo-slide">${mediaTag(sl.img)}</div>`;
        if (sl.fact) return `<div class="avo-slide"><div class="avo-info fact"><span class="lbl">${desk} · সংখ্যায়</span><div class="fig"><b class="num" data-to="${sl.fact.n}" data-dec="${sl.fact.dec ? 1 : 0}">০</b><em>${esc(sl.fact.unit)}</em></div><p>${esc(sl.fact.line)}</p><i class="rule"></i></div></div>`;
        if (sl.pts) return `<div class="avo-slide"><div class="avo-info pts"><span class="lbl">মূল তথ্য</span><ol>${sl.pts.map((p, i) => `<li style="--i:${i}"><i>${bnDigits(i + 1)}</i><span>${esc(p)}</span></li>`).join("")}</ol></div></div>`;
        const vid = imgsOf(x).find(i => i.video), bg = vid ? null : bgOf(x), look = vid ? "vid" : bg ? "img" : "plain";
        return `<div class="avo-slide"><div class="avo-brk ${look}">${vid ? `<div class="brk-v">${mediaTag(vid)}</div><i class="tint"></i>` : bg ? `<div class="brk-p"><img class="bg" src="${esc(bg.src)}" alt="" referrerpolicy="no-referrer" onload="this.classList.add('ok')"></div>` : ""}<i class="s1"></i><i class="s2"></i><div class="in"><span class="brk-tag">${x.upd ? "নতুন তথ্য" : "এইমাত্র পাওয়া খবর"}</span><small data-no-tr>BREAKING NEWS</small><b>${esc(x.title)}</b></div></div></div>`;
      };
      // The key figure counts up in Bengali digits.
      const countUp = box => box.querySelectorAll(".num[data-to]").forEach(n => { if (n.dataset.done) return; n.dataset.done = 1; const to = Number(n.dataset.to), dec = n.dataset.dec === "1", t0 = performance.now(), dur = 1300;
        const step = t => { if (!n.isConnected) return; const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3), v = to * e; n.textContent = bnDigits((dec ? v.toFixed(1) : Math.round(v)).toLocaleString("en-IN")); if (p < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step); });
      const storyHTML = (x, k) => x.ex ? `<div class="avo ex${channel === "v" ? " v" : ""}" data-k="${k}" data-ex="1"><div class="avo-pics"></div>
        <small class="avo-credit"></small>
        <div class="avo-steps ex-steps">${list.map((_, j) => `<i class="${j < k ? "done" : j === k ? "on" : ""}" style="--d:${lens[j]}s"></i>`).join("")}</div></div>`
        : `<div class="avo${channel === "v" ? " v" : ""}${x.bg ? ` bg-${x.bg}` : ""}" data-k="${k}"><div class="avo-pics"></div><i class="avo-shade"></i>
        <div class="avo-kick"><i class="lt-pulse"></i><b>${calm(x) ? "খবর" : "এই মুহূর্তে"}</b><span>${esc(calm(x) ? "বিস্তারিত" : deskOf(x))}</span></div>
        <div class="avo-l3"><span class="lt-tag"><i class="lt-pulse"></i><b>NEWS<br>UPDATE</b><small>${calm(x) ? "বিস্তারিত" : "এই মুহূর্তে"}</small></span><span class="lt-text">${esc(x.title)}</span></div>
        <small class="avo-credit"></small>
        <div class="avo-steps">${list.map((_, j) => `<i class="${j < k ? "done" : j === k ? "on" : ""}" style="--d:${lens[j]}s"></i>`).join("")}</div></div>`;
      // The newsreader: the story's recordings one after the other, through the music's sound engine.
      // AVO + byte: after the reading, each byte in turn, the Rashtrix wipe before it; the person's
      // name (and title) on screen; the reading and the music stop while a byte plays.
      const byteStep = (x, k, t) => {
        const bl = x.bytes; let bi = 0, acc = 0;
        while (bi < bl.length - 1 && t >= acc + BYTE_WIPE + Math.max(3, Number(bl[bi].secs) || 30)) { acc += BYTE_WIPE + Math.max(3, Number(bl[bi].secs) || 30); bi++; }
        const bkey = `${at0}:${k}:${bi}`; if (st.byteKey === bkey && el.querySelector(".avo-byte")) return;
        st.byteKey = bkey; st.phoneKey = ""; st.fullKey = ""; shownS = -1;
        // (this byte on the story's clock: from after its wipe to its planned end)
        const run = st.byteRun = { key: bkey, at0, base: starts[k] + (partsOf(x).find(p => p.kind === "bytes")?.at || 0), end: acc + BYTE_WIPE + Math.max(3, Number(bl[bi].secs) || 30), started: false, ended: false, t0: Date.now() };
        voStop(); st.voice?.pause?.(); st.voice = null; st.bed?.(); st.bed = null;
        const w = document.createElement("div"); w.className = "tvp-stinger avo-sting";
        w.innerHTML = `<img src="${LOGO}" alt="">`;
        stage.append(w); if (!st.muted && st.audio && loud) stingerSound(st.audio);
        const b = bl[bi], quiet = st.muted || !loud;
        // A YouTube byte is taller than the frame (its title and logo fall outside it) and stays
        // hidden behind the studio wipe until it is really playing (at most five seconds).
        const media = b.kind === "yt" ? `<iframe class="byte-yt" src="https://www.youtube.com/embed/${esc(b.id)}?autoplay=1&mute=${quiet ? 1 : 0}&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&fs=0&disablekb=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" allow="autoplay; encrypted-media" title=""></iframe>`
          : `<i class="byte-slot"></i>`;
        stage.classList.add("byte-on"); drawJacket();
        let playing = false;
        const lift = () => { if (w.isConnected) { w.classList.add("out"); setTimeout(() => w.remove(), 450); } };
        const hold = `<div class="byte-hold"><img src="${LOGO}" alt=""></div>`;
        setTimeout(() => { if (!el.isConnected || st.byteKey !== bkey) return;
          el.innerHTML = `<div class="avo-byte${channel === "v" ? " v" : ""}${playing ? "" : " wait"}">${media}${hold}<div class="byte-super"><span class="bs-tag"><i class="lt-pulse"></i>বক্তব্য</span><span class="bs-who">${b.name ? `<b>${esc(b.name)}</b>` : ""}${b.title ? `<small>${esc(b.title)}</small>` : ""}</span></div>${bl.length > 1 ? `<span class="byte-n">${bnDigits(bi + 1)}/${bnDigits(bl.length)}</span>` : ""}<div class="avo-l3"><span class="lt-tag"><i class="lt-pulse"></i><b>NEWS<br>UPDATE</b><small>${calm(x) ? "বিস্তারিত" : "এই মুহূর্তে"}</small></span><span class="lt-text">${esc(x.title)}</span></div></div>`;
          // An uploaded byte: the element loaded in advance (bytePre), put in place, started (muted where
          // sound is refused); shown only once its picture really moves, the frame over it until then.
          let fv = null;
          if (b.kind !== "yt") {
            fv = bytePre(b.url); fv.muted = quiet; fv.loop = false; fv.className = ""; fv.style.cssText = "";
            el.querySelector(".byte-slot")?.replaceWith(fv);
            try { if (fv.ended || fv.currentTime > 0.2) fv.currentTime = 0; } catch { /* none */ }
            const box = el.querySelector(".avo-byte"), start = () => { const pr = fv.play(); if (pr?.catch) pr.catch(() => { fv.muted = true; fv.play().catch(() => {}); }); };
            start();
            let lastT = -1, moved = 0, since = Date.now(), tries = 0, good = 0, reloads = 0, reloading = false, backAt = -1, stuckN = 0;
            // A byte that stops is loaded again at the place it had reached (a fresh copy every other
            // time) and started there, never from the top; loaded and stuck at the same place twice,
            // a second past it. (A load that fails, the network being down, is tried again at once and
            // does not count: the byte goes on from where it was when the network is back.)
            const reload = () => {
              if (reloading || !el.isConnected || st.byteKey !== bkey || run.ended) return; reloading = true; reloads++;
              const t = good + (stuckN >= 2 ? 1 : 0);
              const back = () => { reloading = false; if (Math.abs(good - backAt) < 0.5) stuckN++; else { backAt = good; stuckN = 1; } try { if (t > 0.3) fv.currentTime = t; } catch { /* none */ } start(); };
              fv.addEventListener("loadedmetadata", back, { once: true });
              setTimeout(() => { if (reloading) { reloading = false; start(); } }, 6000);
              try { fv.src = reloads % 2 ? `${b.url}${b.url.includes("?") ? "&" : "?"}r=${Date.now() % 1e6}` : b.url; fv.load(); } catch { reloading = false; }
            };
            fv.addEventListener("error", () => { if (!run.ended && st.byteKey === bkey) { reloading = false; setTimeout(reload, 600); } });
            const wd = setInterval(() => {
              if (!el.isConnected || st.byteKey !== bkey || run.ended) { clearInterval(wd); return; }
              if (Date.now() < (st.breakUntil || 0) || document.hidden) { since = Date.now(); return; }
              if (fv.currentTime > lastT + 0.02 && !fv.paused) {
                if (fv.currentTime > good + 1) reloads = 0; lastT = fv.currentTime; good = fv.currentTime; moved = Date.now(); since = 0; run.started = true;
                if (!playing) { playing = true; lift(); } box?.classList.remove("wait"); return;
              }
              since ||= Date.now(); const stuck = Date.now() - since;
              if (stuck > 400) box?.classList.add("wait");
              if (!reloading && stuck > 1500 * (tries + 1)) { tries++; if (tries === 2 && !output) fv.muted = true; if (tries >= 3) reload(); else start(); }
              // never started in 15 s, or stuck for 14 s after reloads: the byte gives way (the story carries on)
              if ((!moved && stuck > 15000) || (moved && stuck > 14000)) { run.started = true; run.ended = true; over(); lift(); clearInterval(wd); }
            }, 250);
          }
          // (a finished byte rests on the studio picture, never on its last frame or a black screen)
          const over = () => { const bx = el.querySelector(".avo-byte"); if (bx) bx.classList.add("over"); };
          if (fv) { fv.addEventListener("playing", () => { run.started = true; }); fv.addEventListener("ended", () => { run.ended = true; over(); }); }
          const f = el.querySelector("iframe.byte-yt"); if (!f) return;
          const box = el.querySelector(".avo-byte"), cmd = (func, args = []) => { try { f.contentWindow.postMessage(JSON.stringify({ event: "command", func, args, id: bkey, channel: "widget" }), "*"); } catch { /* fine */ } };
          let heard = false, state = -1, showT = 0, nudged = 0;
          const cover = on => { clearTimeout(showT); if (on) box.classList.add("wait"); else showT = setTimeout(() => box.classList.remove("wait"), 350); };
          const go = () => { if (!playing) { playing = true; lift(); } cover(false); };
          // The player's own messages: playing shows the byte (a moment after its first frame, so
          // no black); paused, stalled or ended puts the studio frame back over it at once.
          const onMsg = e => { if (e.source !== f.contentWindow) return; let d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
            heard = true; const s = d?.event === "onStateChange" ? d.info : d?.event === "infoDelivery" && d.info && "playerState" in d.info ? d.info.playerState : undefined;
            if (s === undefined || s === state) return; state = s;
            if (s === 1) run.started = true; if (s === 0 && run.started) { run.ended = true; over(); }
            if (s === 1) go(); else if (playing && [0, 2, 3, -1].includes(s)) { cover(true); if ((s === 2 || s === -1) && Date.now() >= (st.breakUntil || 0)) cmd("playVideo"); } };
          window.addEventListener("message", onMsg);
          const off = () => { if (!el.isConnected || st.byteKey !== bkey) { window.removeEventListener("message", onMsg); return true; } return false; };
          // Ask the player to talk (until it does), then to play; if it will not play with sound,
          // it plays muted rather than stand on a pause sign.
          let tries = 0; const hello = setInterval(() => { if (off() || heard || ++tries > 40) { clearInterval(hello); return; }
            try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: bkey, channel: "widget" }), "*"); } catch { /* fine */ }
            cmd("addEventListener", ["onStateChange"]); }, 250);
          const nudge = setInterval(() => { if (off()) { clearInterval(nudge); return; } if (state === 1 || Date.now() < (st.breakUntil || 0)) return;
            nudged++; if (nudged === 3 && !quiet) cmd("mute"); cmd("playVideo"); if (nudged > 40) clearInterval(nudge); }, 900);
          // (no word from the player at all: shown after five seconds)
          setTimeout(() => { if (!heard && !off()) go(); }, 5000); }, 550);
        setTimeout(() => { if (playing) lift(); }, 1400);
        // (whatever happens, the stinger never stays longer than five seconds)
        setTimeout(lift, 5000);
      };
      // The reporter's phone-in: the Rashtrix wipe, then the call on screen over the story's own
      // pictures (muted, moving): the reporter's picture with rings pulsing to the voice, ফোনে, the name
      // and place, the call's running time, a moving sound wave and, when given, the transcript line
      // by line as it is spoken. The music and the newsreader stop while the call plays.
      const phoneStep = (x, k, t) => {
        const p = x.phone, pkey = `${at0}:${k}:ph`, secs = Math.max(3, Number(p.secs) || 30);
        const tick = () => {
          const box = el.querySelector(".avo-phone"); if (!box) return;
          const s = Math.max(0, Math.min(secs, t - PHONE_WIPE)), tm = box.querySelector(".ph-time");
          if (tm) tm.textContent = bnDigits(`${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
          // (the story's pictures take turns underneath, six seconds each)
          const pp = box.querySelectorAll(".ph-bg.cyc .ph-pic"); if (pp.length) { const on = Math.floor(Math.max(0, t) / 6) % pp.length; pp.forEach((n, j) => n.classList.toggle("on", j === on)); }
          const lines = box.__lines; if (!lines?.length) return;
          const li = Math.min(lines.length - 1, Math.floor(s / (secs / lines.length))), tx = box.querySelector(".ph-tx");
          if (tx && tx.dataset.i !== String(li)) { tx.dataset.i = li; tx.innerHTML = `<p>${lines[li].split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(" ")}</p>`; }
        };
        if (st.phoneKey === pkey && el.querySelector(".avo-phone")) { tick(); return; }
        st.phoneKey = pkey; st.byteKey = ""; st.fullKey = ""; shownS = -1;
        voStop(); st.voice?.pause?.(); st.voice = null; st.bed?.(); st.bed = null;
        const w = document.createElement("div"); w.className = "tvp-stinger avo-sting"; w.innerHTML = `<img src="${LOGO}" alt="">`;
        stage.append(w); if (!st.muted && st.audio && loud && t < PHONE_WIPE) stingerSound(st.audio);
        setTimeout(() => { w.classList.add("out"); setTimeout(() => w.remove(), 450); }, Math.max(300, (PHONE_WIPE - t) * 1000));
        const V = channel === "v" ? " v" : "", pics = imgsOf(x).filter(i => i.video || imgState.get(i.src) === "ok").slice(0, 4);
        const bg = pics.length ? pics.map((i, n) => `<div class="ph-pic" style="--n:${n};--c:${pics.length}">${mediaTag(i)}</div>`).join("") : newsDeco(x.ex ? "world" : "radar");
        const face = p.photo ? `<img src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer">` : `<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>`;
        const paint = () => { if (!el.isConnected || st.phoneKey !== pkey) return;
          el.innerHTML = `<div class="avo-phone${V}${p.transcript ? " has-tx" : ""}"><div class="ph-bg${pics.length > 1 ? " cyc" : ""}">${bg}</div><i class="ph-shade"></i>
            <div class="ph-card"><div class="ph-who"><div class="ph-face">${face}<i class="ph-ring"></i><i class="ph-ring r2"></i><i class="ph-ring r3"></i></div>
              <div class="ph-id"><span class="ph-tag"><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>ফোনে</span>${p.name ? `<b>${esc(p.name)}</b>` : ""}${p.place ? `<small>${esc(p.place)}</small>` : ""}</div>
              <em class="ph-time">০০:০০</em></div>
              <div class="ph-wave">${Array.from({ length: 36 }, (_, i) => `<i style="--i:${i};--h:${(30 + ((i * 37) % 70))}%"></i>`).join("")}</div>
              ${p.transcript ? `<div class="ph-tx"></div>` : ""}</div>
            <div class="avo-l3"><span class="lt-tag"><i class="lt-pulse"></i><b>NEWS<br>UPDATE</b><small>${calm(x) ? "বিস্তারিত" : "এই মুহূর্তে"}</small></span><span class="lt-text">${esc(x.title)}</span></div></div>`;
          el.querySelector(".avo-phone").__lines = String(p.transcript || "").split(/\n+|(?<=[।!?])\s+/).map(v => v.trim()).filter(Boolean);
          tick();
          // The call itself, from where it should be by the clock, through the sound engine (an
          // address that will not be read that way plays as an ordinary audio player).
          if (st.muted || !loud) return;
          const off = Math.max(0, now() / 1000 - (at0 / 1000 + AVO_INTRO + starts[k] + (partsOf(x).find(q => q.kind === "phone")?.at || 0) + PHONE_WIPE) - lag / 1000);
          const tok = {}; st.voice = { pause() { tok.off = true; try { tok.h?.stop(); } catch { /* done */ } try { tok.a?.pause(); } catch { /* done */ } } };
          voiceBuf(p.url).then(buf => {
            if (tok.off || st.phoneKey !== pkey || st.muted) return;
            if (buf) { tok.h = voPlay(buf, 1.15, null, { offset: off }); return; }
            const a = new Audio(p.url); tok.a = a; a.addEventListener("loadedmetadata", () => { try { a.currentTime = Math.min(off, Math.max(0, a.duration - 0.2)); } catch { /* none */ } }, { once: true }); a.play().catch(() => {});
          });
        };
        setTimeout(paint, t < PHONE_WIPE ? 550 : 0);
      };
      // A full-length video instead of the pictures (at most 45 seconds): with its own sound (the
      // music and the newsreader stop) or muted under the reading; the headline and the story's lines
      // come over it as animated captions, one after another.
      const fullStep = (x, k, t) => {
        const f = x.full, fkey = `${at0}:${k}:fv`, len = storyLen(x), V = channel === "v" ? " v" : "", sound = !!f.sound && !st.muted && loud;
        const lines = (x.lines || []).length ? x.lines : [x.title];
        const tick = () => {
          const box = el.querySelector(".avo-full"); if (!box) return;
          const li = Math.min(lines.length - 1, Math.floor(Math.max(0, t) / (len / lines.length))), cap = box.querySelector(".fv-cap");
          if (cap && cap.dataset.i !== String(li)) { cap.dataset.i = li; cap.innerHTML = `<p>${String(lines[li]).split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(" ")}</p>`; }
          const bar = box.querySelector(".fv-prog i"); if (bar) bar.style.width = `${Math.min(100, Math.max(0, t / len * 100)).toFixed(1)}%`;
        };
        if (st.fullKey === fkey && el.querySelector(".avo-full")) { tick(); return; }
        st.fullKey = fkey; st.byteKey = ""; st.phoneKey = ""; shownS = -1;
        // (each story is logged once, as when its pictures come on)
        const logKey = `${x.id}@${Math.round(at0 + starts[k] * 1000)}`;
        if ((mode === "app" || output) && !avoLogged.has(logKey)) { avoLogged.add(logKey); markAvoSeen(x.id); fetch("/api/tv/avo/played", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: x.id, ch: channel, key: output ? key : "" }), keepalive: true }).catch(() => {}); }
        voStop(); st.voice?.pause?.(); st.voice = null;
        if (f.sound) { st.bed?.(); st.bed = null; } else if (!st.bed) startBed(st.current?.scene);
        const off = Math.max(0, t);
        const media = f.kind === "yt" ? `<iframe class="fv-yt" src="https://www.youtube.com/embed/${esc(f.id)}?autoplay=1&mute=${sound ? 0 : 1}&start=${Math.floor(off)}&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&fs=0&disablekb=1&loop=1&playlist=${esc(f.id)}" allow="autoplay; encrypted-media" title=""></iframe>`
          : `<video class="fv-vid" src="${esc(f.url)}" autoplay playsinline ${sound ? "" : "muted"} ${f.sound || (f.list || []).length > 1 ? "" : "loop"} preload="auto"></video>`;
        el.innerHTML = `<div class="avo-full${V}"><div class="fv-media">${media}</div><i class="fv-shade"></i>
          <div class="fv-top"><span class="fv-tag"><i class="lt-pulse"></i>${calm(x) ? "খবর" : "এই মুহূর্তে"}</span><span class="fv-desk">${esc(deskOf(x))}</span></div>
          <h2 class="fv-title">${String(x.title || "").split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(" ")}</h2>
          <div class="fv-cap"></div>
          <div class="fv-prog"><i></i></div>
          <div class="avo-steps">${list.map((_, j) => `<i class="${j < k ? "done" : j === k ? "on" : ""}" style="--d:${lens[j]}s"></i>`).join("")}</div></div>`;
        const vid = el.querySelector("video.fv-vid");
        // (with its own sound it plays once from where it should be; muted, it loops; either way
        //  it is watched so it never stands still)
        if (vid && f.sound) vid.addEventListener("loadedmetadata", () => { try { if (off > 0.5) vid.currentTime = Math.min(off, Math.max(0, vid.duration - 0.3)); } catch { /* none */ } }, { once: true });
        if (vid) guardVid(vid, { list: f.list?.length ? f.list : [f.url], at: f.sound ? 0 : off });
        tick();
        if (!f.sound) { speakAvo(x); st.resumeVoice = () => { if (el.isConnected) speakAvo(x); }; }
      };
      // Uploaded bytes and their elements, loaded in advance: each story's bytes start loading the
      // moment the story is on screen (while the newsreader reads), so a byte plays at once.
      const bytePre = url => {
        const m = (st.bytePre ||= new Map());
        let v = m.get(url);
        // (one that failed to load is never handed out again: a fresh element loads the byte anew)
        if (v && v.error && !v.isConnected) { v.removeAttribute("src"); m.delete(url); v = null; }
        if (!v) {
          v = document.createElement("video"); v.preload = "auto"; v.playsInline = true; v.muted = true; v.setAttribute("playsinline", ""); v.src = url;
          try { v.load(); } catch { /* none */ }
          m.set(url, v);
          // (the oldest go once there are more than six)
          if (m.size > 6) { const [k, old] = m.entries().next().value; if (!old.isConnected) { old.removeAttribute("src"); try { old.load(); } catch { /* none */ } m.delete(k); } }
        }
        return v;
      };
      const preBytes = x => (x?.bytes || []).forEach(b => { if (b.kind !== "yt" && b.url) bytePre(b.url); });
      list.slice(0, 2).forEach(preBytes);
      const speakAvo = x => {
        st.voice?.pause(); st.voice = null;
        if (!x?.voice?.length || st.muted || !loud || !st.audio) return;
        const tok = {}; st.voice = { pause() { tok.off = true; try { tok.src?.stop(); } catch { /* done */ } } };
        const play = i => { if (tok.off || i >= x.voice.length) return; voiceBuf(x.voice[i]).then(buf => {
          if (tok.off || !buf || st.muted || st.alive === false) return;
          // (over breaking news the line is skipped and the next one follows)
          tok.src = voPlay(buf, 1.25, () => setTimeout(() => play(i + 1), 120));
          if (!tok.src && Date.now() < (st.breakUntil || 0)) setTimeout(() => play(i + 1), Math.max(500, st.breakUntil - Date.now())); }); };
        play(0);
      };
      list.slice(0, mode === "app" ? 2 : list.length).forEach(x => (x.voice || []).forEach(u => voiceBuf(u)));
      let shownK = -1, shownS = -1;
      const slideN = new Map();
      const drawA = () => {
        if (!el.isConnected && st.current) return;
        // The NEWS NOW sting first (AVO_INTRO seconds), then the stories.
        byteClock();
        // (every uploaded clip on screen is watched so it never stands still)
        el.querySelectorAll("video.avo-vid:not([data-g])").forEach(v => guardVid(v));
        const e0 = (now() - at0 - lag) / 1000;
        if (e0 < AVO_INTRO && shownK < 0) {
          if (!el.querySelector(".nn")) {
            el.innerHTML = `<div class="nn${channel === "v" ? " v" : ""}"><i class="nn-bg"></i><i class="nn-bar a"></i><i class="nn-bar b"></i><i class="nn-bar c"></i><i class="nn-flash"></i>
              <div class="nn-in"><img class="nn-logo" src="${LOGO}" alt=""><div class="nn-word" data-no-tr><b>NEWS</b><b class="now"><i></i>NOW</b></div><div class="nn-bn">এই মুহূর্তের খবর</div></div><i class="nn-line"></i></div>`;
            if (!st.muted && st.audio && loud) { stingerSound(st.audio); setTimeout(() => { if (el.isConnected && !st.muted) whoosh(st.audio); }, 2900); }
          }
          return;
        }
        const e = e0 - AVO_INTRO; let k = 0; while (k < list.length - 1 && e >= starts[k + 1]) k++;
        const x = list[k]; if (!x) return;
        preBytes(x); preBytes(list[k + 1]);
        // A story's slide times are fixed by its length (each slide at least four and a half
        // seconds); a slide still to come takes a picture that finishes loading meanwhile, and a slide
        // on screen never changes.
        // A story with few pictures has fewer, longer slides rather than the BREAKING card again; the
        // count is fixed when the story goes on screen, so the slide times never shift under it.
        const real = slidesOf(x).filter((sl, i) => !(sl.brk && i > 0));
        // (which part of the story is on: the bytes and the phone-in have their own screens)
        const parts = partsOf(x), part = parts.findLast(p => e - starts[k] >= p.at) || parts[0] || { kind: "story", at: 0 };
        if (part.kind === "bytes") { byteStep(x, k, e - starts[k] - part.at); return; }
        if (part.kind === "phone") { phoneStep(x, k, e - starts[k] - part.at); return; }
        if (x.full?.url) { fullStep(x, k, e - starts[k] - part.at); return; }
        const into = e - starts[k] - part.at, vlen = storyLen(x);
        const cap = Math.max(2, Math.min(7, Math.floor(vlen / 4.5))), want = Math.max(2, Math.min(cap, real.length));
        // A picture that finishes loading may add a slide, only when that leaves the slide on screen as it is.
        if (!slideN.has(k) || (want > slideN.get(k) && (shownS < 0 || Math.floor(into / (vlen / want)) === shownS))) slideN.set(k, want);
        const nS = slideN.get(k), slides = x.ex && real.length > nS ? [...real.slice(0, nS - 1), real[real.length - 1]] : real.slice(0, nS);
        while (slides.length < nS) slides.push({ brk: 2 + slides.length });
        const si = Math.min(slides.length - 1, Math.max(0, Math.floor(into / (vlen / slides.length))));
        if (k !== shownK) {
          const first = shownK < 0; shownK = k; shownS = -1;
          // A fresh frame always gets its first slide (a slide drawn into the old frame during the
          // wipe must not count, or the new story stays black until its second slide).
          stage.classList.toggle("ex-on", !!x.ex); stage.classList.remove("byte-on");
          const paint = () => { el.innerHTML = storyHTML(x, k); shownS = -1; st.byteKey = ""; st.phoneKey = ""; st.fullKey = ""; if (stage.classList.contains("byte-on")) { stage.classList.remove("byte-on"); drawJacket(); } if (!st.bed) startBed(st.current?.scene); speakAvo(x); st.resumeVoice = () => { if (el.isConnected) speakAvo(x); }; drawA(); };
          // Each story is logged: an airing from the broadcast output, a view from the app or site.
          const logKey = `${x.id}@${Math.round(at0 + starts[k] * 1000)}`;
          if ((mode === "app" || output) && !avoLogged.has(logKey)) { avoLogged.add(logKey); markAvoSeen(x.id); fetch("/api/tv/avo/played", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: x.id, ch: channel, key: output ? key : "" }), keepalive: true }).catch(() => {}); }
          const box0 = el.querySelector(".avo");
          if (first || !el.isConnected || !box0 || !!box0.dataset.ex !== !!x.ex) return paint();
          // The next story comes in without a cut: the এই মুহূর্তে tag, the NEWS UPDATE strip and the
          // progress stay on screen; the strip's headline changes, and its picture comes in under the
          // stinger with a whoosh.
          box0.dataset.k = k;
          const kick = box0.querySelector(".avo-kick span"); if (kick) kick.textContent = calm(x) ? "বিস্তারিত" : deskOf(x);
          const kb = box0.querySelector(".avo-kick b"); if (kb) kb.textContent = calm(x) ? "খবর" : "এই মুহূর্তে";
          const ls = box0.querySelector(".avo-l3 .lt-tag small"); if (ls) ls.textContent = calm(x) ? "বিস্তারিত" : "এই মুহূর্তে";
          const lt = box0.querySelector(".avo-l3 .lt-text, .ex-cap .lt-text"); if (lt) { lt.textContent = x.title; lt.classList.remove("swap"); void lt.offsetWidth; lt.classList.add("swap"); }
          box0.querySelectorAll(".avo-steps i").forEach((n, j) => { n.className = j < k ? "done" : j === k ? "on" : ""; });
          if (!st.muted) whoosh(st.audio);
          speakAvo(x); st.resumeVoice = () => { if (el.isConnected) speakAvo(x); };
        }
        const box = el.querySelector(".avo"); if (!box || box.dataset.k !== String(k)) return;
        if (si !== shownS) {
          const firstSlide = !box.querySelector(".avo-pics > .avo-slide"); shownS = si; const pics = box.querySelector(".avo-pics"), sl = slides[si];
          const put = () => {
            pics.insertAdjacentHTML("beforeend", slideHTML(x, sl, vlen / slides.length).replace(/class="avo-slide([^"]*)"/, `class="avo-slide$1" style="--d:${(vlen / slides.length + 1.5).toFixed(1)}s"`));
            [...pics.querySelectorAll(":scope > .avo-slide")].slice(0, -1).forEach(n => n.remove());
            countUp(pics);
            if (sl.g === "map" || sl.ex === "map") { const svg = pics.lastElementChild?.querySelector(".so-mapbox svg"); if (svg) soMap(svg, x.places || [], channel === "v"); }
            box.querySelector(".avo-credit").textContent = sl.img?.credit || (sl.brk ? bgOf(x)?.credit || "" : "");
          };
          if (firstSlide) put();
          else if (x.ex) {
            const cut = ["hard", "whip", "hard", "zoom"][si % 4];
            pics.insertAdjacentHTML("beforeend", slideHTML(x, sl, vlen / slides.length).replace(/class="avo-slide([^"]*)"/, `class="avo-slide$1 cut-${cut}" style="--d:${(vlen / slides.length + 1.5).toFixed(1)}s"`));
            const olds = [...pics.querySelectorAll(":scope > .avo-slide")].slice(0, -1);
            setTimeout(() => olds.forEach(n => n.remove()), cut === "hard" ? 60 : 520);
            countUp(pics);
            if (sl.ex === "map") { const svg = pics.lastElementChild?.querySelector(".so-mapbox svg"); if (svg) soMap(svg, x.places || [], channel === "v"); }
            box.querySelector(".avo-credit").textContent = sl.img?.credit || "";
            if (cut === "whip" && !st.muted) whoosh(st.audio);
          }
          else { const w = document.createElement("div"); w.className = "avo-sting"; w.innerHTML = "<i></i><i></i><i></i>"; pics.append(w); setTimeout(put, 300); setTimeout(() => w.remove(), 800); }
        }
      };
      drawA(); const ta = setInterval(() => el.isConnected ? drawA() : clearInterval(ta), 250);
    } else if (g.kind === "bulletin") {   // two minutes from :00 and :30, the same for everyone
      // The channel ID (five seconds), the NEWS BULLETIN opening, then the stories.
      // The two-minute bulletins carry up to seven stories; the 65-second ones at :15 and :45, four.
      // Each story stays on screen as long as the newsreader takes to read it (when its line is
      // ready); as many stories as fit, the spare seconds shared out among them.
      const bslot = g.slot || Math.floor((sc.playAt || sc.startAt || now()) / QUARTER) * QUARTER, full = bulletinMs(bslot) / 1000, short = full < 100;
      const { plan, intro } = bulletinPlan(bslot, Math.max(sc.dur || 0, full), g.stories);
      const list = plan.map(p => p.x), per = plan[0]?.d || 15;
      // The broadcast output records each bulletin it airs (the Segment & bulletin desk).
      if (output && !g.stories && list.length) progRecord("bulletin", "", bslot, list, short);
      const at = new Date(sc.playAt || sc.startAt || now()), when = slotWords(new Date(bslot)), day = bnDate(at);
      const opening = () => `<div class="nb${channel === "v" ? " v" : ""}">${newsDeco()}<i class="nb-ray"></i><i class="nb-ray r2"></i><i class="nb-ring"></i><i class="nb-ring b"></i>
        <div class="nb-logo"><img src="${LOGO}" alt="রাষ্ট্রিক্স"></div>
        <div class="nb-word" data-no-tr><b class="w1">NEWS</b><b class="w2">BULLETIN</b></div><i class="nb-line"></i>
        <div class="nb-bn">${short ? "খবর সংক্ষেপে" : "সংবাদ বুলেটিন"} · ${esc(when)}</div><div class="nb-when"><span>${esc(day)}</span></div></div>`;
      // A story with a photo (free-licence, from Wikimedia Commons) shows it wiping in beside the
      // text, slowly zooming, with its credit in small type.
      const story = (x, k) => `<div class="bs${channel === "v" ? " v" : ""}${x.image ? " has-img" : ""}"><i class="bs-bg"></i>${newsDeco()}<i class="bs-glow"></i>${x.image ? `<div class="bs-img" style="--d:${plan[k]?.d || per}s"><img src="${esc(x.image)}" alt="" referrerpolicy="no-referrer"></div>${x.credit ? `<small class="bs-credit">${esc(x.credit)}</small>` : ""}` : ""}
        <div class="bs-side"><em>${bnDigits(k + 1)}</em><small>/ ${bnDigits(list.length)}</small><span>${esc(deskOf(x))}</span>${x.tag ? `<b class="bs-new">${esc(x.tag)}</b>` : ""}</div>
        <div class="bs-main"><h2>${String(x.title || "").split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(" ")}</h2><p>${esc(x.text || "")}</p></div>
        <div class="bs-strap"><b data-no-tr>NEWS BULLETIN</b><span>${esc(when)}</span><div class="bs-steps">${list.map((_, j) => `<i class="${j < k ? "done" : j === k ? "on" : ""}" style="--d:${plan[j]?.d || per}s"></i>`).join("")}</div><img src="${LOGO}" alt=""></div></div>`;
      let shown = -9;
      // The newsreader reads each story while it is on screen (when its line is ready); a story
      // that is replaced cuts its line off.
      const speak = x => {
        st.voice?.pause(); st.voice = null;
        if (!x?.voice || st.muted || !loud) return;
        // Played through the same sound engine as the music: a separate audio player started by
        // the programme (not by a tap) is blocked by phones and browsers, so the newsreader was
        // silent while the music played.
        if (st.audio) {
          const tok = {}; st.voice = { pause() { tok.off = true; try { tok.src?.stop(); } catch { /* done */ } } };
          voiceBuf(x.voice).then(buf => {
            if (tok.off || !buf || st.muted || st.alive === false) return;
            tok.src = voPlay(buf, 1.25);
          });
          return;
        }
        const a = new Audio(x.voice); st.voice = a; a.play().catch(() => {});
      };
      // Every story's reading is loaded as the bulletin opens, so each starts the moment its
      // story comes in.
      list.slice(0, mode === "app" ? 3 : list.length).forEach(x => x.voice && voiceBuf(x.voice));
      const draw = () => { if (!el.isConnected && st.current) return; const e = (now() - (sc.startAt || now())) / 1000, k = e < 5 ? -2 : e < intro || !list.length ? -1 : Math.max(0, plan.findLastIndex(p => e >= p.at)); if (k === shown) return; const first = shown === -9; shown = k;
        const paint = () => { el.innerHTML = k === -2 ? identHTML() : k < 0 ? opening() : story(list[k], k); speak(k >= 0 ? list[k] : null); st.resumeVoice = () => { if (el.isConnected && k >= 0) speak(list[k]); }; };
        if (first || !el.isConnected) return paint();
        // A quick red slash between stories.
        const w = document.createElement("div"); w.className = "bs-wipe"; w.innerHTML = "<i></i><i></i><i></i>";
        stage.append(w); if (!st.muted) whoosh(st.audio);
        setTimeout(paint, 330); setTimeout(() => w.remove(), 900); };
      draw(); const t = setInterval(() => el.isConnected ? draw() : clearInterval(t), 250);
    } else if (g.kind === "heads") {   // HEADLINES at :58 and :28 (the Headlines desk)
      // The stinger (five seconds), then each headline: its picture or video full frame (or the
      // channel's moving backdrop), its number, the headline set word by word, a progress strip of
      // all of them, and the newsreader reading it.
      const t0 = sc.startAt || now(), hAt = g.at || t0, per = st.tv?.heads?.secs || 10;
      const list = (g.items?.length ? g.items : headsPick(hAt)).map(x => ({ ...x, d: x.d || Math.max(per, x.secs ? x.secs + 1.5 : 0) }));
      const plan = []; { let a = HEADS_STING; for (const x of list) { plan.push({ x, at: a, d: x.d }); a += x.d; } }
      if (output && !g.replay && list.length) progRecord("headlines", "", hAt, list.map(x => ({ id: x.id, auto: x.auto !== false, text: x.text, desk: x.desk, image: x.image, video: x.video, voice: x.voice, secs: x.secs, d: x.d })), false);
      const d0 = new Date(hAt), en = d0.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      const V = channel === "v" ? " v" : "", h12 = d0.toLocaleTimeString("en-US", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s*[AP]M$/i, "");
      const clockBn = `${slotWords(d0).split(" ")[0]} ${bnDigits(h12)}`;
      const word = "HEADLINES".split("").map((c, i) => `<b style="--i:${i}">${c}</b>`).join("");
      const opening = () => `<div class="hx-open${V}"><i class="hx-o-bg"></i>${newsDeco()}<i class="hx-streak s1"></i><i class="hx-streak s2"></i><i class="hx-streak s3"></i><i class="hx-o-ring"></i>
        <div class="hx-o-in"><img class="hx-o-logo" src="${LOGO}" alt="রাষ্ট্রিক্স"><div class="hx-o-word" data-no-tr>${word}</div><i class="hx-o-line"></i>
        <div class="hx-o-bn">এক নজরে শিরোনাম</div><div class="hx-o-when"><span data-no-tr>${esc(en)} IST</span><em>${esc(clockBn)}</em></div></div><i class="hx-flash"></i></div>`;
      const media = x => x.video ? `<video class="hx-vid" src="${esc(x.video)}" muted autoplay playsinline loop preload="auto"></video>` : x.image ? `<img class="hx-pic" src="${esc(x.image)}" alt="" referrerpolicy="no-referrer">` : "";
      const story = (x, k) => `<div class="hx${V}${x.image || x.video ? " has-m" : ""}" style="--d:${plan[k].d}s">
        <i class="hx-bg"></i>${x.image || x.video ? `<div class="hx-m">${media(x)}</div>` : newsDeco()}<i class="hx-shade"></i><i class="hx-sweep"></i>
        <b class="hx-big" data-no-tr>${bnDigits(String(k + 1).padStart(2, "0"))}</b>
        <div class="hx-bug"><b data-no-tr>HEADLINES</b><span>শিরোনাম</span><em data-no-tr>${esc(en)}</em></div>
        <div class="hx-main"><div class="hx-tag"><em>${bnDigits(k + 1)}<small>/${bnDigits(list.length)}</small></em>${x.brk ? `<b class="hx-brk">এইমাত্র</b>` : ""}<span>${esc(deskOf(x))}</span></div>
          <h2>${String(x.text || "").split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(" ")}</h2></div>
        <div class="hx-strip"><img src="${LOGO}" alt=""><div class="hx-steps">${list.map((_, j) => `<i class="${j < k ? "done" : j === k ? "on" : ""}"><b>${bnDigits(j + 1)}</b></i>`).join("")}</div></div></div>`;
      let shown = -9;
      const speak = x => {
        st.voice?.pause(); st.voice = null;
        if (!x?.voice || st.muted || !loud || !st.audio) return;
        const tok = {}; st.voice = { pause() { tok.off = true; try { tok.src?.stop(); } catch { /* done */ } } };
        voiceBuf(x.voice).then(buf => { if (tok.off || !buf || st.muted || st.alive === false) return; tok.src = voPlay(buf, 1.25); });
      };
      list.slice(0, mode === "app" ? 3 : list.length).forEach(x => x.voice && voiceBuf(x.voice));
      const draw = () => { if (!el.isConnected && st.current) return; const e = (now() - t0) / 1000, k = e < HEADS_STING || !list.length ? -1 : Math.max(0, plan.findLastIndex(p => e >= p.at)); if (k === shown) return; const first = shown === -9; shown = k;
        const paint = () => { el.innerHTML = k < 0 ? opening() : story(list[k], k); speak(k >= 0 ? list[k] : null); st.resumeVoice = () => { if (el.isConnected && k >= 0) speak(list[k]); };
          // (the next headline's picture loaded ahead)
          const nx = list[k + 1]; if (nx?.image) { const im = new Image(); im.src = nx.image; } };
        if (first || !el.isConnected) return paint();
        const w = document.createElement("div"); w.className = `hx-wipe${V}`; w.innerHTML = "<i></i><i></i><i></i><img src=\"" + LOGO + "\" alt=\"\">";
        stage.append(w); if (!st.muted) whoosh(st.audio);
        setTimeout(paint, 300); setTimeout(() => w.remove(), 950); };
      draw(); const ti = setInterval(() => el.isConnected ? draw() : clearInterval(ti), 200);
    } else if (g.kind === "headlines") {
      const items = g.lines?.length ? g.lines : (st.tv?.headlines || []).slice(0, 5).map(h => h.text);
      el.innerHTML = wrapV(setHTML("শিরোনাম", g.title || "সর্বশেষ", items, sc.dur || 10), g.title || "শিরোনাম");
    } else if (g.kind === "breaking") {
      el.innerHTML = channel === "h" ? `<div class="tv-breaking static"><div class="br-slash"></div><div class="br-in"><span class="br-tag">এইমাত্র পাওয়া খবর</span><b>${esc(g.text)}</b><img src="${LOGO}" alt=""></div><div class="br-bar"></div></div>` : vJacket(`<div class="br-v"><span class="br-tag">এইমাত্র পাওয়া খবর</span><b>${esc(g.text)}</b></div>`, "এইমাত্র পাওয়া খবর");
      if (g.music && !st.muted) breakingSting(st.audio, Math.min(8, sc.dur || 8));
    } else if (g.kind === "explainer") {   // a long-form explainer (src/xpl.js): its own canvas, voice, bytes and music
      el.innerHTML = `<div class="xpl-host" style="position:absolute;inset:0;background:#000"></div>`;
      const at0 = sc.startAt || now(), hostEl = el.querySelector(".xpl-host");
      (async () => {
        const [{ playExplainer }, r] = await Promise.all([import("./xpl.js"), fetch(`/api/tv/explainer/${encodeURIComponent(g.id || "")}`).then(x => x.ok ? x.json() : null).catch(() => null)]);
        if (!r?.explainer || !el.isConnected) return;
        // (started where the channel is: a screen that joins late joins the film where it has got to)
        const p = await playExplainer(hostEl, r.explainer, { orient: channel, startAt: Date.now() - (now() - at0), muted: !!st.muted, audio: st.audio });
        const stop = setInterval(() => { if (!el.isConnected) { clearInterval(stop); p.destroy(); } }, 500);
      })();
    } else if (g.kind === "slate") {
      el.innerHTML = g.image ? `<div class="tv-promo"><img src="${esc(g.image)}" alt=""></div>` : wrapV(`<div class="nu-title${channel === "v" ? " v" : ""}"><img src="${LOGO}" alt=""><b>${esc(g.text || "রাষ্ট্রিক্স")}</b></div>`, g.text || "");
    } else if (g.kind === "promo") {
      el.innerHTML = `<div class="tv-promo"><img src="${esc(g.image)}" alt=""></div>`;
    } else if (g.kind === "ads") {   // an ad break: each card for its seconds
      const items = g.items || []; let i = -1;
      const next = () => { if (!el.isConnected && i >= 0) return; i++; const x = items[i % Math.max(1, items.length)]; if (!x) return; el.innerHTML = `<div class="tv-promo"><img src="${esc(x.image)}" alt=""></div>`; setTimeout(next, (x.seconds || 10) * 1000); };
      next();
    } else if (g.kind === "lband") {
      el.className = "tvp-lband";
      const lines = g.lines?.length ? g.lines : (st.tv?.headlines || []).slice(0, 5).map(h => h.text);
      el.innerHTML = channel === "h"
        ? `<div class="lb-side"><span class="lb-kicker">শিরোনাম</span>${lines.map(t => `<p>${esc(t)}</p>`).join("")}</div><div class="lb-bottom"><b>${esc(g.text || lines[0] || "")}</b><div class="tv-adslot"></div></div>`
        : `<div class="lbv-bottom"><b>${esc(g.text || lines[0] || "")}</b>${lines.slice(0, 3).map(t => `<p>${esc(t)}</p>`).join("")}</div>`;
    } else if (g.kind === "results") el.innerHTML = resultsHTML(g.id, true);
    else if (g.kind === "poll") el.innerHTML = g.res === undefined ? pollHTML(g.id, true) : `<div class="poll-auto${channel === "v" ? " v" : ""}"><i class="sx-bg"></i><div class="poll-head">${g.res ? "জনমতের ফলাফল" : "জনমত · রাষ্ট্রিক্স অ্যাপে ভোট দিন"}</div>${pollHTML(g.id, true)}</div>`;
    return el;
  }
  function resultsHTML(id, full) {
    const b = (st.tv?.boards || []).find(x => x.id === id); if (!b) return "";
    if (b.blackout) return full ? `<div class="res-full"><div class="res-head"><b>${esc(b.title)}</b></div><p class="res-block">ফল প্রকাশের সময় হয়নি। নির্বাচন কমিশনের নির্দেশ অনুযায়ী এখন কোনও ফল বা বুথফেরত সমীক্ষা দেখানো যাবে না।</p></div>` : "";
    const max = Math.max(1, ...b.rows.map(r => (r.won || 0) + (r.leading || 0)));
    const rows = b.rows.map(r => `<li style="--c:${esc(r.colour || "#AA0404")}"><b>${esc(r.party)}</b><span class="res-bar"><i style="width:${100 * ((r.won || 0) + (r.leading || 0)) / max}%"></i></span><em>${bnDigits(r.won || 0)}${b.kind === "seats" ? ` <small>+${bnDigits(r.leading || 0)}</small>` : ""}</em></li>`).join("");
    return `<div class="${full ? "res-full" : "res-bar-ovl"}"><div class="res-head"><b>${esc(b.title)}</b><small>${b.kind === "seats" ? `জয়ী + এগিয়ে · মোট আসন ${bnDigits(b.total)}` : "প্রাপ্ত ভোট"}</small></div><ol>${rows}</ol><p class="res-src">সূত্র: ${esc(b.source || "নির্বাচন কমিশন")} · শুধু সরকারি তথ্য</p></div>`;
  }
  // The poll on the band: the one the desk has put on air, else the newest open poll.
  function bandPoll() {
    const ps = st.tv?.polls || [], id = st.ctl?.overlay?.poll;
    return (id && ps.find(p => p.id === id && p.options?.length >= 2)) || openPoll() || null;
  }
  // The poll band: a straight band down the left; the picture eases right into a frame beside it
  // (tv.css .pb-on), with the call to vote under it.
  // The top stories band's tiles: a video (at most two, never in the light player on phones) or
  // the picture, moving slowly.
  function topPic(x, i) {
    return x.video && (!stage.classList.contains("tvp-lite") || !x.image) ? `<video src="${esc(x.video)}" muted autoplay loop playsinline preload="auto"${x.image ? ` poster="${esc(x.image)}"` : ""}></video>`
      : `<img src="${esc(x.image)}" alt="" referrerpolicy="no-referrer" style="--k:${i % 3}">`;
  }
  function topHTML(b) {
    const xs = b.items, kick = `<span class="tb-kick"><i></i>বড় খবর</span>`;
    if (b.mode === "low") return `<i class="tb-bar l"></i><i class="tb-bar r"></i>
      <div class="tb-low"><div class="tb-side"><img src="${LOGO}" alt="">${kick}<small>এই মুহূর্তে</small></div>
        <div class="tb-tiles">${xs.map((x, i) => `<div class="tb-tile" data-i="${i}" style="--i:${i}"><div class="tb-pic">${topPic(x, i)}</div><b>${esc(x.cap)}</b></div>`).join("")}</div></div>`;
    if (b.mode === "rail") return `<div class="tb-rtop"></div>
      <div class="tb-rail"><div class="tb-head">${kick}<small>এই মুহূর্তে</small></div>
        <ol>${xs.map((x, i) => `<li class="tb-row" data-i="${i}" style="--i:${i}"><div class="tb-pic">${topPic(x, i)}</div><div class="tb-txt"><small>${esc(DESK_BN[x.desk] || "")}</small><b>${esc(x.cap)}</b></div></li>`).join("")}</ol></div>
      <div class="tb-rcta"><b>আরও খবর</b><span>রাষ্ট্রিক্স অ্যাপে · rashtrix.live</span></div>`;
    return `<div class="tb-card"><div class="tb-chead">${kick}<em class="tb-n"></em></div>
      <div class="tb-slides">${xs.map((x, i) => `<div class="tb-slide" data-i="${i}"><div class="tb-pic">${topPic(x, i)}</div><b>${esc(x.cap)}</b></div>`).join("")}</div><i class="tb-timer" style="animation-duration:${b.dur / 1000}s"></i></div>`;
  }
  function pollBandHTML(id) {
    const p = (st.tv?.polls || []).find(x => x.id === id); if (!p) return "";
    const total = p.counts.reduce((a, b) => a + b, 0), pc = i => total ? Math.round(100 * p.counts[i] / total) : 0, top = Math.max(...p.options.map((_, i) => pc(i)));
    return `<div class="pb-wrap"><div class="pb-top"></div>
      <div class="pb-band"><i class="pb-edge"></i>
        <span class="pb-tag"><i></i>জনমত</span>
        <b class="pb-q${p.question.length > 90 ? " long" : p.question.length > 55 ? " mid" : ""}">${esc(p.question)}</b>
        <ol class="pb-opts">${p.options.slice(0, 5).map((o, i) => `<li class="${total && pc(i) === top ? "lead" : ""}" style="--i:${i};--p:${pc(i)}%"><i class="pb-fill"></i><span>${esc(o)}</span><em>${bnDigits(pc(i))}%</em></li>`).join("")}</ol>
        <small class="pb-total">মোট ${bnDigits(total)} ভোট · এটি বৈজ্ঞানিক সমীক্ষা নয়</small>
        <div class="pb-logo"><img src="${LOGO}" alt=""><i></i></div>
        <i class="pb-timer"></i></div>
      <div class="pb-cta"><b>আপনার মত জানান</b><span>রাষ্ট্রিক্স অ্যাপে ভোট দিন · rashtrix.live</span></div></div>`;
  }
  function pollHTML(id, full) {
    const p = (st.tv?.polls || []).find(x => x.id === id); if (!p) return "";
    const total = p.counts.reduce((a, b) => a + b, 0) || 1;
    return `<div class="${full ? "poll-full" : "poll-bar"}"><div class="poll-q"><span>জনমত</span><b>${esc(p.question)}</b></div><div class="poll-opts">${p.options.map((o, i) => `<span><b>${esc(o)}</b><i style="width:${Math.round(100 * p.counts[i] / total)}%"></i><em>${bnDigits(Math.round(100 * p.counts[i] / total))}%</em></span>`).join("")}</div><small class="poll-note">অ্যাপে ভোট দিন · এটি বৈজ্ঞানিক সমীক্ষা নয় · মোট ${bnDigits(p.counts.reduce((a, b) => a + b, 0))} ভোট</small></div>`;
  }
  // Writes a layer only when its content changed, so its animations are not restarted.
  // The jacket and the overlays are updated in place: what is still there stays (so pieces on
  // screen don't play their entrance again; the clock used to rebuild the whole jacket every
  // minute), and only what changed is replaced. The slots other code fills (the ad box, the
  // weather) keep what is in them; a new headline in the strap comes in with its wipe.
  const sync = (a, b) => {
    const an = [...a.childNodes], bn = [...b.childNodes];
    if (an.length !== bn.length) { a.replaceChildren(...bn); return; }
    an.forEach((x, i) => {
      const y = bn[i];
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { x.replaceWith(y); return; }
      if (x.nodeType === 3) { if (x.data !== y.data) x.data = y.data; return; }
      if (x.nodeType !== 1) return;
      if (x.className !== y.className || (x.classList.contains("lt-text") && x.innerHTML !== y.innerHTML)) { x.replaceWith(y); return; }
      for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
      for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
      if (!/slot\b/.test(x.className)) sync(x, y);
    });
  };
  const put = (sel, html) => {
    const el = $(sel); if (!el || el.__html === html) return;
    if (el.__html && (sel === ".tvp-gfx" || sel === ".tvp-ovl")) { const t = document.createElement("template"); t.innerHTML = html; sync(el, t.content); }
    else el.innerHTML = html;
    el.__html = html;
  };
  // The horizontal channel's time and date: one slim bar at the top left with LIVE, the time, and
  // the date in English and in the Bengali calendar, side by side.
  const enDate = () => new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", "").toUpperCase();
  // English and Bengali take turns in the time and date: a flip every five seconds. The bar is
  // redrawn when the minute changes, which starts the ten-second cycle afresh on the minute.
  const enTime = () => new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const bnDayDate = () => new Date().toLocaleDateString("bn-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
  // The bulletin's bottom strap, shared by the weather and market updates so they read as the
  // same channel: the red label, the gold progress bars (one per screen) and the logo.
  // The newsreader's readings, decoded once for the sound engine (and kept for the bulletin).
  const voiceCache = new Map();
  // A voice-over link (src/bulletinvoice.js LINKS) over a title card or an update's opening.
  // One voice at a time. Every reading (the newsreader, the AVO stories, the segments' lines and
  // the voice-over links) goes through voPlay: a new reading stops the one before, a change of
  // scene stops it, nothing is read over breaking news (st.breakUntil), and a link never talks
  // over a reading already going.
  const voStop = () => { const h = st.vo; st.vo = null; try { h?.stop(); } catch { /* done */ } };
  const voPlay = (buf, gain = 1.25, onended, { yieldTo = false, offset = 0 } = {}) => {
    if (!st.audio || !buf || st.muted || Date.now() < (st.breakUntil || 0)) return null;
    if (yieldTo && st.vo) return null;
    voStop();
    const src = st.audio.createBufferSource(), gn = st.audio.createGain(); gn.gain.value = gain; src.buffer = buf; src.connect(gn).connect(st.audio.destination);
    const h = { off: false, stop() { h.off = true; src.onended = null; try { src.stop(); } catch { /* done */ } } };
    src.onended = () => { if (st.vo === h) st.vo = null; if (!h.off) onended?.(); };
    src.start(0, Math.max(0, Math.min(offset, buf.duration - 0.05))); st.vo = h; return h;
  };
  const playLink = (id, box) => { const url = st.tv?.links?.[id]; if (!url || st.muted || !st.audio) return; setTimeout(() => voiceBuf(url).then(buf => { if (!buf || st.muted || (box && !box.isConnected)) return; voPlay(buf, 1.2, null, { yieldTo: true }); }), 600); };
  const voiceBuf = url => { if (!st.audio) return Promise.resolve(null);
    if (!voiceCache.has(url)) { if (voiceCache.size > (mode === "app" ? 6 : 24)) voiceCache.delete(voiceCache.keys().next().value);
      voiceCache.set(url, fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => new Promise((ok, no) => st.audio.decodeAudioData(b, ok, no))).catch(() => { voiceCache.delete(url); return null; })); }
    return voiceCache.get(url); };
  // The weather and market screens' shared pieces, in the channel's look: a heading (red chip,
  // gold Bengali) with the time the figures were updated, and the big opening/closing card.
  const updWords = at => { if (!at) return null; const d = new Date(at), o = { timeZone: "Asia/Kolkata" };
    const t = d.toLocaleTimeString("en-GB", { ...o, hour: "2-digit", minute: "2-digit" }), en = d.toLocaleDateString("en-GB", { ...o, day: "numeric", month: "short" });
    let bn = ""; try { bn = bnDigits(d.toLocaleDateString("bn-IN", { ...o, day: "numeric", month: "long" })); } catch { bn = bnDigits(en); }
    return [`UPDATED ${t} IST · ${en.toUpperCase()}`, `আপডেট ${bnDigits(t)} · ${bn}`]; };
  const segHead = (en, bn, at, state) => { const u = updWords(at);
    return `<div class="sg-head"><div class="sg-title"><b data-no-tr>${esc(en.toUpperCase())}</b><span>${esc(bn)}</span></div>${u || state ? `<div class="sg-upd">${state ? `<em>${flip(state[0], state[1], "ss")}</em>` : ""}${u ? `<span><i></i>${flip(u[0], u[1], "su")}</span>` : ""}</div>` : ""}</div>`; };
  const segOpen = (word, bn, sub, art = "") => `<div class="sg-open">${art}<div class="sg-open-in"><div class="sg-logo"><img src="${LOGO}" alt=""></div><b class="w1" data-no-tr>${word}</b><b class="w2" data-no-tr>UPDATE</b><i class="sg-line"></i><span class="sg-bn">${bn}</span><small>${sub}</small></div></div>`;
  const segStrap = (en, bn, screens, k) => `<div class="bs-strap seg-strap"><b data-no-tr>${en}</b><span>${bn}</span><div class="bs-steps">${screens.slice(1, -1).map((x, j) => `<i class="${j < k - 1 ? "done" : j === k - 1 ? "on" : ""}" style="--d:${x.d}s"></i>`).join("")}</div><img src="${LOGO}" alt=""></div>`;
  const flip = (a, b, cls) => `<span class="dt-flip ${cls}"><span class="ff a">${a}</span><span class="ff b">${b}</span></span>`;
  // One block at the top left: LIVE and the time on top; under it, a slim row of the date
  // (flipping between English and Bengali) and the Bengali calendar date, the same width.
  const dtBar = (L, s) => (L.live || L.clock) ? `<div class="tv-dt"><div class="dt-top">${L.live ? `<span class="dt-live"><i></i>LIVE</span>` : ""}${L.clock ? `<b class="dt-time">${flip(`${enTime()}<small>IST</small>`, `${ist()}`, "t")}</b>` : ""}</div>${L.clock ? `<div class="dt-sub"><span class="dt-date">${flip(esc(enDate()), esc(bnDayDate()), "d")}</span>${s.bangabda ? `<span class="dt-bn">${esc(s.bangabda)}</span>` : ""}</div>` : ""}${L.weather !== false && (s.weatherPlaces || []).length ? `<div class="tv-wxslot"></div>` : ""}</div>` : "";
  // Every ad box on screen (corner, L-band, headlines, vertical band) is filled here on its own,
  // so a change of ad never redraws the other graphics; a new face turns in.
  // The weather row under the clock: two places at a time, the next two every eight seconds,
  // names and figures flipping between English and Bengali like the date.
  function fillWx() {
    const P = st.tv?.weatherPlaces || [], slot = stage.querySelector(".tv-wxslot");
    if (!slot || !P.length) return;
    // (Kolkata always, beside each of the other places in turn)
    const kol = P.find(p => p.en === "Kolkata"), rest = P.filter(p => p !== kol), k = Math.floor(Date.now() / 8000) % Math.max(1, rest.length);
    const pair = kol ? [kol, rest[k]].filter(Boolean) : P.slice((k % Math.ceil(P.length / 2)) * 2, (k % Math.ceil(P.length / 2)) * 2 + 2);
    const html = pair.map(p => `<span class="wx-mini k-${p.kind}"><i class="wx-ico k-${p.kind}"></i><span class="wm-n">${flip(esc(p.en), esc(p.bn), "wm")}</span><b>${flip(`${p.temp}°C`, `${bnDigits(p.temp)}°সে`, "wm")}</b></span>`).join("");
    if (slot.__html === html) return;
    slot.innerHTML = `<div class="wx-pair">${html}</div>`; slot.__html = html;
  }
  // The market ticker: a slim strip above the headline ticker, every index, Nifty 50 stock,
  // commodity and currency with its change and a green or red arrow. It is its own layer, so it
  // scrolls on smoothly through the other graphics' redraws, and is rebuilt only when the
  // figures change.
  function marketTicker(on) {
    const box = $(".tv-mkt"), M = st.tv?.market;
    if (!box) return;
    box.hidden = !(on && M?.nifty);
    if (box.hidden) return;
    const f = (n, d = 2) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
    const item = (name, value, pct, pre = "", d = 2, unit = "") => value == null ? "" : `<span class="mkt-i ${pct >= 0 ? "up" : "down"}"><b>${esc(name)}</b><em>${pre}${f(value, d)}${unit ? `<u>${esc(unit)}</u>` : ""}</em><i></i><small>${pct >= 0 ? "+" : "−"}${f(Math.abs(pct ?? 0))}%</small></span>`;
    const name = k => ({ crude: "Brent", usd: "USD/INR", gbp: "GBP/INR", eur: "EUR/INR" })[k] || M[k].en;
    // Crude, gold and silver in rupees (Indian units) when the rupee rate is in; else in dollars.
    const x = k => !M[k] ? "" : M[k].inr != null ? item(name(k), M[k].inr, M[k].pct, "₹", 0, M[k].inrUnitEn?.replace("per ", "/")) : item(name(k), M[k].value, M[k].pct, ["usd", "gbp", "eur"].includes(k) ? "₹" : ["crude", "gold", "silver"].includes(k) ? "$" : "");
    const rows = [x("nifty"), x("sensex"), ...(M.all || []).map(([n, v, p]) => item(n, v, p, "₹")), x("crude"), x("gold"), x("silver"), x("usd"), x("gbp"), x("eur")].filter(Boolean);
    const html = rows.join("");
    if (box.__html === html) return;
    box.__html = html;
    const track = box.querySelector(".mkt-track");
    track.innerHTML = `<div class="mkt-move" style="--dur:${Math.max(60, rows.length * 3.2)}s"><div>${html}</div><div aria-hidden="true">${html}</div></div>`;
  }
  function fillAds() {
    const studio = Math.floor(now() / 1000) % 20 >= 16;
    const html = studio ? `<div class="tv-ad tv-ad-studio"><img src="${STUDIO_WIDE}" alt=""><i></i></div>` : adBox(sponsorAd()), turned = st.lastAd !== undefined && st.lastAd !== html;
    stage.querySelectorAll(".tv-adslot").forEach(s => { if (s.__html === html) return; s.innerHTML = html; s.__html = html; if (turned) s.firstElementChild?.classList.add("enter"); });
    st.lastAd = html;
  }
  // Cues over a video: the countdown to the next bulletin (its last five minutes), and a tease of
  // what comes next — the bulletin in its last minute, a segment whose slot has come, or the AVO
  // stories when they are due after this video (its last twenty-five seconds).
  // What the promo lower third can show: the programmes the desk set (src/tvchannel.js programs)
  // and the segments that have material now, each with its next time on air in the coming day.
  const SEG_TEASE = { kolkata10: "শহর ও রাজ্যের দশ খবর", world: "দুনিয়ার বড় খবর এক মিনিটে", bangladesh: "পড়শি দেশের খবর", sports: "মাঠের সব খবর", numbers: "আজকের খবর, সংখ্যায়", onthisday: "ইতিহাসের পাতা থেকে",
    city: "আবহাওয়া, যাতায়াত, শহরের খবর", soth: "এই ঘণ্টার সবচেয়ে বড় খবর, বিস্তারিত", entertainment: "পর্দা, মঞ্চ আর তারকাদের খবর", lifestyle: "স্বাস্থ্য, খাওয়াদাওয়া, বেড়ানো" };
  function nextSegTimes(t) {
    const out = new Map(), start = Math.floor(t / 1800e3) * 1800e3;
    for (let h = start; h < t + 24 * 3600e3; h += 1800e3) {
      const dp = daypart(h); if (!dp) continue;
      const r = Math.floor(h / 1800e3);
      const slots = [[h + 8 * 60e3, (dp.a || [])[r % Math.max(1, (dp.a || []).length)]], [h + 15 * 60e3, cName(h + 15 * 60e3)], [h + 22 * 60e3, (dp.b || [])[r % Math.max(1, (dp.b || []).length)]]];
      for (const [at, name] of slots) if (name && at > t + 120e3 && !out.has(name)) out.set(name, at);
    }
    return out;
  }
  function promoList(t) {
    const NAMES = st.tv?.segNames || {}, out = [];
    for (const p of st.tv?.programs || []) {
      const [hh, mm] = String(p.time || "21:00").split(":").map(Number);
      if (p.kind === "once") {
        const at = Date.parse(`${p.date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+05:30`);
        if (!(at > t - 30 * 60e3) || at - t > 14 * 864e5) continue;
        out.push({ title: p.title, tag: p.tag, when: bnDayDate(at), time: bnTimeHM(hh, mm), image: p.image || "", icon: "news" });
      } else out.push({ title: p.title, tag: p.tag, when: p.kind === "weekly" ? `প্রতি ${BN_DAYS[p.day ?? 6]}` : "প্রতিদিন", time: bnTimeHM(hh, mm), image: p.image || "", icon: "news" });
    }
    const segs = [];
    const ICON = { sports: "sport", world: "globe", bangladesh: "globe", entertainment: "film", lifestyle: "leaf", numbers: "chart", onthisday: "book", kolkata10: "politics", city: "weather", soth: "news" };
    for (const [name, at] of nextSegTimes(t)) if (segBuild(name)) segs.push({ title: NAMES[name] || name, tag: SEG_TEASE[name] || "", when: "প্রতিদিন", time: bnTime(at), icon: ICON[name] || "news" });
    // The desk's programmes take every other turn.
    const mixed = []; for (let i = 0; i < Math.max(out.length, segs.length); i++) { if (out[i]) mixed.push(out[i]); if (segs[i]) mixed.push(segs[i]); }
    return mixed;
  }
  const PROMO_CLOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
  // In the ticker's place (the headline ticker and the market ticker step aside while it runs): the
  // programme's picture (or the segment's tile), COMING UP, the name and teaser, when it plays.
  const promoHTML = x => `<div class="pr-l3"><i class="pr-wipe"></i>
    <div class="pr-pic">${x.image ? `<img src="${esc(x.image)}" alt="" referrerpolicy="no-referrer">` : `<div class="pr-tile">${SOTH_ICONS[x.icon] || SOTH_ICONS.news}</div>`}</div>
    <div class="pr-tag"><i class="lt-pulse"></i><b data-no-tr>COMING UP</b></div>
    <div class="pr-body"><b>${esc(x.title)}</b>${x.tag ? `<small>${esc(x.tag)}</small>` : ""}</div>
    <div class="pr-when">${PROMO_CLOCK}<span>${esc(x.when)}</span><b>${esc(x.time)}</b></div><i class="pr-shine"></i><img class="pr-logo" src="${LOGO}" alt=""></div>`;
  function segPeek(t, q) {
    const half = Math.floor(t / 1800e3) * 1800e3, dp = daypart(t); if (!dp || !st.tv?.segs) return null;
    for (const k of ["a", "b"]) {
      const at = half + SLOT_MIN[k] * 60e3;
      if (t < at - 90e3 || t >= at + 6 * 60e3 || (q.segDone || []).includes(at)) continue;
      const list = dp[k] || [], r = Math.floor(t / 1800e3) % Math.max(1, list.length);
      for (const name of [...list.slice(r), ...list.slice(0, r), ...SEG_FALLBACK]) if (segBuild(name)) return { at, name };
    }
    return null;
  }
  function drawCues() {
    const cd = $(".tvp-cd"), te = $(".tvp-tease"); if (!cd || !te) return;
    const q = st.seq, t = now(), onVideo = (mode === "app" || output) && q?.item?.type === "video" && !st.ctl?.breaking && !st.current?.scene?.graphic && !stage.querySelector(".tvp-scene + .tvp-scene");
    let cdText = "", tease = null;
    if (onVideo && (st.tv?.bulletin || []).length) {
      const toQ = toBulletin(t) / 1000;
      const left = (q.start + ((q.item.dur || 0) - (q.item.in || 0)) * 1000 - t) / 1000;
      if (toQ <= 300 && toQ > 60) cdText = `${st.cueHeads ? "শিরোনাম" : "পরের বুলেটিন"} ${bnDigits(Math.ceil(toQ / 60))} মিনিটে`;
      if (toQ <= 60) tease = { k: "আসছে", b: st.cueHeads ? "এক নজরে শিরোনাম" : "খবরের বুলেটিন" };
      else {
        const sp = segPeek(t, q), NAMES = st.tv?.segNames || {};
        if (sp && (t >= sp.at || sp.at - t <= 90e3)) tease = { k: "একটু পরেই", b: NAMES[sp.name] || "" };
        else if (left > 0 && left <= 25 && (q.sinceAvo ?? 0) + 1 > avoEvery() - 1 && avoBlock().length) tease = { k: "এরপর", b: "এই মুহূর্তের বড় খবর" };
      }
    }
    // The poll band (Rashtrix TV only, never on Shorts): the poll the On-air desk has put on air,
    // or else the newest open poll, as a straight band down the left that squeezes the YouTube
    // video on air to the right (as the L-band does), once every three minutes for ten seconds. It never shares the screen with the automatic L-band (it waits
    // while one is on, and the L-band sits out its turn while the poll is up), a promo or an ad.
    const pl = $(".tvp-pollb");
    if (pl) {
      const k3 = Math.floor(t / 180e3), vidIn = q ? (t - q.start) / 1000 : 0, poll = bandPoll();
      const prBusy = !!$(".tvp-promo") && !$(".tvp-promo").hidden, lbBusy = stage.classList.contains("lb-auto") || !!$(".tvp-lbl")?.innerHTML;
      const fit = channel === "h" && onVideo && !!q?.seg?.ytId && !stage.classList.contains("ad-on") && !stage.classList.contains("bb-on") && !stage.classList.contains("split-on");
      if (poll && fit && (!st.pollb || st.pollb.k !== k3) && !prBusy && !lbBusy && !stage.classList.contains("sb-on") && vidIn >= 6 && t - k3 * 180e3 < 165e3) st.pollb = { k: k3, at: t, id: poll.id };
      const since = st.pollb ? t - st.pollb.at : Infinity, on = fit && st.pollb?.k === k3 && since < 10.7e3;
      const html = on ? pollBandHTML(st.pollb.id) : "", key = on ? `${st.pollb.k}:${html.length}` : "";
      if (pl.dataset.k !== key) { pl.dataset.k = key; pl.hidden = !on; pl.innerHTML = html; }
      if (on) pl.classList.toggle("out", since > 10e3);
      // (the picture eases back as the band slides out)
      stage.classList.toggle("pb-on", on && since < 10e3);
    }
    // The top stories band (src/topband.js): three to six of the biggest stories, each a tile with
    // moving pictures and a caption of three or four words, once every five minutes over a YouTube
    // video. Rashtrix TV: a band from below (the picture moves up) and a rail on the right (the
    // picture moves left), taking turns; Rashtrix Shorts: one card that turns from story to story.
    // Like the poll band, it waits for the L-band, the poll, a promo or an ad, and the L-band sits
    // out its turn while it is up.
    const tb = $(".tvp-top");
    if (tb) {
      const items = st.tv?.top || [], k5 = Math.floor(t / 300e3), vidIn = q ? (t - q.start) / 1000 : 0;
      const mode = channel === "v" ? "card" : k5 % 2 ? "rail" : "low";
      const prBusy = !!$(".tvp-promo") && !$(".tvp-promo").hidden, lbBusy = stage.classList.contains("lb-auto") || !!$(".tvp-lbl")?.innerHTML;
      const pbBusy = stage.classList.contains("pb-on") || !!(st.pollb && t - st.pollb.at < 11e3);
      const fit = onVideo && !!q?.seg?.ytId && !stage.classList.contains("ad-on") && !stage.classList.contains("bb-on") && !stage.classList.contains("split-on");
      // Pushed on air from the Headlines desk (the realtime state): it starts at once, over
      // whatever is playing, for its usual run; the five-minute band then sits out that window.
      const pu = st.ctl?.overlay?.topband, puAt = Date.parse(pu?.at || "") || 0;
      if (pu?.items?.length && puAt && st.topPushed !== puAt && t - puAt < 60e3) {
        st.topPushed = puAt;
        const pm = channel === "v" ? "card" : pu.mode === "rail" ? "rail" : "low", list = pu.items.slice(0, 6), step = pm === "card" ? 3.2 : 1.8;
        st.topb = { k: `p${puAt}`, push: true, at: Math.max(puAt, t - 2e3), mode: pm, items: list, step, lead: pm === "card" ? 1.2 : 1.6, dur: ((pm === "card" ? 1.6 : 2.6) + list.length * step) * 1000 };
        st.topSkip = k5;
      }
      const pushOn = !!(st.topb?.push && t - st.topb.at < st.topb.dur + 1000);
      if (items.length >= 3 && fit && !pushOn && st.topSkip !== k5 && (!st.topb || st.topb.k !== k5) && !prBusy && !lbBusy && !pbBusy && vidIn >= 6 && t - k5 * 300e3 < 280e3) {
        const list = items.slice(0, 6), step = mode === "card" ? 3.2 : 1.8;
        st.topb = { k: k5, at: t, mode, items: list, step, lead: mode === "card" ? 1.2 : 1.6, dur: ((mode === "card" ? 1.6 : 2.6) + list.length * step) * 1000 };
      }
      const b = st.topb, since = b ? t - b.at : Infinity, on = b?.push ? since < b.dur + 700 : fit && b?.k === k5 && since < b.dur + 700;
      const key = on ? `${b.k}:${b.mode}` : "";
      if (tb.dataset.k !== key) { tb.dataset.k = key; tb.hidden = !on; tb.className = `tvp-top${on ? ` m-${b.mode}` : ""}`; tb.innerHTML = on ? topHTML(b) : ""; }
      if (on) {
        tb.classList.toggle("out", since > b.dur);
        const hot = Math.min(b.items.length - 1, Math.max(0, Math.floor((since / 1000 - b.lead) / b.step)));
        if (tb.dataset.hot !== String(hot)) {
          tb.dataset.hot = String(hot);
          tb.querySelectorAll("[data-i]").forEach(el => el.classList.toggle("hot", +el.dataset.i === hot));
          const n = tb.querySelector(".tb-n"); if (n) n.textContent = `${bnDigits(hot + 1)}/${bnDigits(b.items.length)}`;
        }
      }
      const up = on && since < b.dur;
      stage.classList.toggle("sb-on", on);
      stage.classList.toggle("sb-low", up && b.mode === "low");
      stage.classList.toggle("sb-rail", up && b.mode === "rail");
    }
    const pb = $(".tvp-cm");
    if (pb) {
      const cms = st.tv?.comments || [], showCm = onVideo && cms.length && (q.n % 2 === 0);
      const into = q ? (t - q.start) / 1000 : 0;
      let html = "";
      if (showCm && into >= 15 && into < 47) { const c = cms[Math.floor(into / 8 + q.n) % cms.length]; html = `<div class="cm-one"><span>দর্শকের কথা</span><p><b>${esc(c.author)}</b>${esc(c.text)}</p><small>${c.platform === "youtube" ? "ইউটিউব" : c.platform === "facebook" ? "ফেসবুক" : "রাষ্ট্রিক্স অ্যাপ"}</small></div>`; }
      if (pb.dataset.h !== html) { pb.dataset.h = html; pb.hidden = !html; pb.innerHTML = html; }
    }
    if (cd.dataset.t !== cdText) { cd.dataset.t = cdText; cd.hidden = !cdText; cd.innerHTML = cdText ? `<i class="lt-pulse"></i>${esc(cdText)}` : ""; }
    // The promo lower third: every five minutes, over a video (never with a tease or a poll on
    // screen), ten seconds: one of the channel's segments or a programme the desk has set, with
    // when it plays. Segments play every day ("প্রতিদিন · রাত ৮টা ১৫"); a weekly show names its day,
    // a one-off its day and date (no year). No voice-over.
    const pr = $(".tvp-promo");
    if (pr) {
      const k = Math.floor(t / 300e3), into5 = t - k * 300e3, vidIn = q ? (t - q.start) / 1000 : 0;
      if (!st.promo || st.promo.k !== k) {
        if (onVideo && !tease && !cdText && vidIn >= 6 && into5 < 240e3 && !(pb && !pb.hidden) && !stage.classList.contains("pb-on") && !stage.classList.contains("sb-on")) { const list = promoList(t); if (list.length) st.promo = { k, at: t, x: list[k % list.length] }; }
      }
      const on = st.promo && st.promo.k === k && t - st.promo.at < 10e3 && onVideo;
      const html = on ? promoHTML(st.promo.x) : "";
      const pk = on ? `${k}` : "";
      if (pr.dataset.k !== pk) { pr.dataset.k = pk; pr.hidden = !on; pr.innerHTML = html; }
      if (on) pr.classList.toggle("out", t - st.promo.at > 9.1e3);
      stage.classList.toggle("promo-on", !!on && t - st.promo.at < 9.6e3);
    }
    const key = tease ? `${tease.k}|${tease.b}` : "";
    if (te.dataset.t !== key) { te.dataset.t = key; te.hidden = !tease; te.innerHTML = tease ? `<span>${esc(tease.k)}</span><b>${esc(tease.b)}</b>` : ""; }
  }
  // BIG BREAKING (the Breaking desk): its lines in a big band over the ticker, each brought in by
  // the BIG BREAKING wipe; a run every 30 seconds, or one run after another (continuous). Timed
  // from the moment it was put on, so every screen shows the same line.
  function drawBigBreak() {
    const bb = st.ctl && "bigBreak" in st.ctl ? st.ctl.bigBreak : st.tv?.bigBreak;
    const lines = bb?.on ? (bb.lines || []).map(t => String(t || "").trim()).filter(Boolean).slice(0, 7) : [];
    let box = stage.querySelector(".tvp-bb");
    const hide = () => { if (box && !box.classList.contains("gone")) { box.classList.add("gone"); box.dataset.k = ""; } stage.classList.remove("bb-on"); };
    if (!lines.length || stage.querySelector(".tv-breaking")) return hide();
    const LINE = 7, TR = 1.4, run = lines.length * (LINE + TR), cycle = bb.continuous ? run : run + 30;
    const since = Math.max(0, (now() - (Date.parse(bb.at) || 0)) / 1000), t = since % cycle;
    if (t >= run) return hide();
    const k = Math.floor(t / (LINE + TR)), tr = t - k * (LINE + TR) < TR, key = `${Math.floor(since / cycle)}:${k}:${tr ? "t" : "l"}`;
    if (!box) {
      box = document.createElement("div"); box.className = `tvp-bb${channel === "v" ? " v" : ""} gone`;
      box.innerHTML = `<div class="bb-band"><span class="bb-tag"><b data-no-tr>BIG</b><b data-no-tr>BREAKING</b></span><div class="bb-txt"><b class="bb-line"></b></div><span class="bb-n" data-no-tr></span></div><div class="bb-wipe"><i></i><b data-no-tr>BIG BREAKING</b><i class="g"></i></div>`;
      stage.append(box);
    }
    stage.classList.add("bb-on"); box.classList.remove("gone");
    if (box.dataset.k === key) return; box.dataset.k = key;
    const wipe = box.querySelector(".bb-wipe");
    if (tr) { wipe.classList.remove("go"); void wipe.offsetWidth; wipe.classList.add("go"); if (!st.muted && st.audio && loud && k === 0) stingerSound(st.audio); return; }
    const ln = box.querySelector(".bb-line"), txt = lines[k]; ln.textContent = txt; ln.classList.toggle("long", txt.length > 70); ln.classList.toggle("mid", txt.length > 45 && txt.length <= 70);
    ln.style.animation = "none"; void ln.offsetWidth; ln.style.animation = "";
    box.querySelector(".bb-n").textContent = lines.length > 1 ? `${bnDigits(k + 1)}/${bnDigits(lines.length)}` : "";
  }
  function drawJacket() {
    let gfx = "", ovl = "";
    const c = st.ctl || {}, L = c.layers || { bug: true, live: true, clock: true, lower: true, ticker: true, ad: true, weather: true }, s = st.tv || {};
    const sc = st.current?.scene, fullGfx = stage.classList.contains("full-gfx"), exOn = fullGfx && (stage.classList.contains("ex-on") || stage.classList.contains("byte-on"));
    // The recording studio live on air brings its own logo, straps and ticker: nothing on top.
    if (sc?.clean) { const bug = $(".tv-bug-fixed"); if (bug) bug.hidden = true; marketTicker(false); autoLband(sc, false, L); drawSplit(null); put(".tvp-gfx", ""); put(".tvp-ovl", ""); return; }
    // The channel's logo stays on screen throughout: videos, graphics, bulletins, the weather and
    // market updates, intro cards and breaking news (the control room can still turn it off).
    { const bug = $(".tv-bug-fixed"); if (bug) bug.hidden = L.bug === false; }
    marketTicker(channel === "h" && L.ticker !== false && (!fullGfx || exOn) && sc && !sc.off && !sc.standby && sc.layout !== "lband");
    // The automatic L-band is decided here, before any early return: a graphic, a stand-by or an
    // empty scene that cuts in while it is showing takes it off at once (it used to stay frozen).
    autoLband(sc, !!sc && !sc.off && !sc.standby && !fullGfx && !!(sc.sources || []).length && !sc.graphic && sc.layout !== "lband" && (sc.sources || []).length === 1 && sc.layout !== "pip" && !splitOf(sc), L);
    const sp = splitOf(sc); drawSplit(sp);
    if (!sc || sc.off || sc.standby || mode === "scene" && !sc.sources?.length && !sc.graphic) { put(".tvp-gfx", ""); put(".tvp-ovl", ""); return; }
    // The explainer AVO keeps the tickers running under it (the headlines and, on Rashtrix TV, the markets).
    if (exOn) {
      const tk = [...(c.ticker || []), ...(L.weather && s.weather ? [s.weather] : []), ...(s.ticker || [])];
      const bar = L.ticker ? (channel === "h" ? `<div class="tv-ticker"><span class="tk-label">শিরোনাম</span><div class="tk-track">${tickerHTML(tk)}</div></div>` : `<div class="tv-ticker v"><span class="tk-label">খবর</span><div class="tk-track">${tickerHTML(tk)}</div></div>`) : "";
      put(".tvp-gfx", (channel === "h" ? dtBar(L, s) : `<div class="tv-liveclock">${L.live ? `<span class="tv-live"><i></i>LIVE</span>` : ""}${L.clock ? `<span class="tv-clock">${ist()}</span>` : ""}</div>`) + bar); put(".tvp-ovl", ""); return;
    }
    // Full-screen graphics (the bulletin, promos): LIVE and the clock stay on screen.
    if (fullGfx && channel === "h") { put(".tvp-gfx", dtBar(L, s)); put(".tvp-ovl", ""); return; }
    if (fullGfx) { put(".tvp-gfx", `<div class="tv-liveclock">${L.live ? `<span class="tv-live"><i></i>LIVE</span>` : ""}${L.clock ? `<span class="tv-clock">${ist()}</span>` : ""}</div>`); put(".tvp-ovl", ""); return; }
    // (in the live split the pointers take the place of the name strap and the ad box)
    const isVideo = (sc.sources || []).length && !sc.graphic, lband = sc.layout === "lband" || !!sp;
    const ticker = [...(c.ticker || []), ...(sc.ticker || []), ...(L.weather && s.weather ? [s.weather] : []), ...(s.ticker || [])];
    const strap = c.lower && L.lower ? c.lower : sc.lower && L.lower ? sc.lower : null;
    if (channel === "h") {
      gfx = `
        ${dtBar(L, s)}
        ${!lband && L.lower && (strap || (isVideo && (s.lowerThird || airLabel(sc)))) ? `<div class="tv-l3"><span class="lt-tag"><i class="lt-pulse"></i><b>NEWS<br>UPDATE</b><small>এই মুহূর্তে</small></span><span class="lt-text">${strap ? `${esc(strap.name)}${strap.title ? `<small>${esc(strap.title)}</small>` : ""}` : esc(s.lowerThird || airLabel(sc))}</span></div>` : ""}
        ${!lband && L.ad && isVideo ? `<div class="tv-adslot"></div>` : ""}
        ${L.ticker ? `<div class="tv-ticker"><span class="tk-label">শিরোনাম</span><div class="tk-track">${tickerHTML(ticker)}</div></div>` : ""}`;
    } else {
      const flash = s.band || (s.headlines || [])[st.flash % Math.max(1, (s.headlines || []).length)]?.text || "";
      gfx = `
        ${isVideo && L.lower && !sp ? `<div class="v-flash"><i class="vf-wipe"></i><span>${strap ? "রাষ্ট্রিক্স" : s.band ? "রাষ্ট্রিক্স" : "শিরোনাম"}</span><b>${esc(strap ? `${strap.name}${strap.title ? ` · ${strap.title}` : ""}` : flash)}</b></div>` : ""}
        ${L.live ? `<div class="tv-live v"><i></i>LIVE</div>` : ""}${L.clock ? `<div class="tv-clock v">${ist()}</div>` : ""}
        ${L.ticker ? `<div class="tv-ticker v"><span class="tk-label">খবর</span><div class="tk-track">${tickerHTML(ticker)}</div></div>` : ""}`;
    }
    // The automatic L-band on the horizontal channel: while a video plays, every 40 seconds the
    // picture moves up and right for 7 seconds and the headlines fill the L around it.
    // Overlays: poll bar, results bar, curated comments.
    const o = c.overlay || {};
    ovl = `<div class="ovl-right">${o.results ? resultsHTML(o.results, false) : ""}${o.comments?.length ? `<div class="cm-box">${o.comments.slice(0, 3).map(x => `<p><b>${esc(x.author)}</b><span>${esc(x.text)}</span><small>${x.platform === "youtube" ? "ইউটিউব" : x.platform === "facebook" ? "ফেসবুক" : "রাষ্ট্রিক্স অ্যাপ"}</small></p>`).join("")}</div>` : ""}</div>`;

    put(".tvp-gfx", gfx); put(".tvp-ovl", ovl);
    fillAds();
  }
  /* ---------- the live split (Breaking desk) ----------
     A YouTube live on air with the split on: the live at 60 (left on Rashtrix TV, top on Shorts)
     and the desk's pointers at 40, three at a time; the sets put live take turns on screen. */
  function splitOf(sc) {
    const sp = st.ctl?.split || st.tv?.split;
    if (!sp?.on || !sc || sc.off || sc.standby || !String(sc.key || "").startsWith("live:")) return null;
    return sp;
  }
  function drawSplit(sp) {
    const layer = $(".tvp-split"); if (!layer) return;
    stage.classList.toggle("split-on", !!sp);
    if (!sp) { layer.hidden = true; if (layer.innerHTML) layer.innerHTML = ""; if (st.splitSound) splitSoundBack(); return; }
    layer.hidden = false;
    // A set playing media (a clip, a byte, an AVO's video, a YouTube video or a picture) takes the
    // panel in place of the pointers while it is live; with its sound, the live under it is muted.
    if (sp.media) { splitMediaDraw(layer, sp); return; }
    if (st.splitSound) splitSoundBack();
    const sets = (sp.sets || []).filter(x => x.length), every = Math.max(6, sp.every || 10);
    const k = sets.length ? Math.floor(now() / (every * 1000)) % sets.length : 0;
    const first = sets.slice(0, k).reduce((n, x) => n + x.length, 0);
    const title = sp.title || st.tv?.live?.title || "";
    // The panel comes in once and stays; only the pointers inside change (each set slides in).
    if (!layer.querySelector(".sp-panel") || layer.querySelector(".sp-m")) { layer.__mkey = null; layer.innerHTML = `<div class="sp-panel"><div class="sp-head"><span class="sp-live"><i></i>সরাসরি</span><b>আপডেট</b><span class="sp-count"></span></div><div class="sp-body"></div></div><div class="sp-tl"></div>`; layer.__html = null; ["sp-count", "sp-body", "sp-tl"].forEach(c => { layer.querySelector(`.${c}`).__html = null; }); }
    put(".tvp-split .sp-count", sets.length > 1 ? `${bnDigits(k + 1)}/${bnDigits(sets.length)}` : "");
    put(".tvp-split .sp-body", sets.length ? `<ol class="sp-list" data-k="${k}">${sets[k].map((t, i) => `<li style="--n:${i}"><span class="sp-no">${bnDigits(first + i + 1)}</span><p>${esc(t)}</p></li>`).join("")}</ol>
      ${sets.length > 1 ? `<div class="sp-bar"><i style="animation-duration:${every}s"></i></div>` : ""}` : `<div class="sp-wait">আপডেট আসছে…</div>`);
    put(".tvp-split .sp-tl", title ? `<div class="sp-title"><span>LIVE</span><b>${esc(title)}</b></div>` : "");
    // (the pointers' type as large as the panel holds: short pointers fill it, long ones fit)
    // (measured again whenever the pointers or the panel's height change, so it is right once the
    //  panel has come in and the type has loaded)
    const ol = layer.querySelector(".sp-list"), key = ol ? `${ol.innerHTML.length}:${k}:${ol.clientHeight}:${document.fonts?.status || ""}` : "";
    if (ol && ol.clientHeight > 120 && ol.dataset.fit !== key) {
      let fs = channel === "v" ? 60 : 58;
      ol.style.setProperty("--spf", `${fs}px`);
      // (the pointers' own heights, not the list's scroll height: their slide-in would count as overflow)
      const need = () => [...ol.children].reduce((n, li) => n + Math.max(66, li.querySelector("p")?.offsetHeight || 0) + 30, 0);
      while (fs > 28 && need() > ol.clientHeight) { fs -= 2; ol.style.setProperty("--spf", `${fs}px`); }
      ol.dataset.fit = `${ol.innerHTML.length}:${k}:${ol.clientHeight}:${document.fonts?.status || ""}`;
    }
  }
  function splitMediaDraw(layer, sp) {
    const m = sp.media, title = sp.title || st.tv?.live?.title || "", key = `${m.kind}|${m.url}|${m.id}|${m.sound}`;
    if (!layer.querySelector(".sp-panel.sp-m") || layer.__mkey !== key) {
      const quiet = !m.sound || st.muted;
      const body = m.kind === "clip" ? `<video src="${esc(m.url)}" autoplay loop playsinline ${quiet ? "muted" : ""}></video>`
        : m.kind === "yt" ? `<iframe src="https://www.youtube-nocookie.com/embed/${esc(m.id)}?autoplay=1&mute=${quiet ? 1 : 0}&loop=1&playlist=${esc(m.id)}&controls=0&rel=0&modestbranding=1&playsinline=1" allow="autoplay; encrypted-media" title=""></iframe>`
        : `<img src="${esc(m.url)}" alt="">`;
      layer.innerHTML = `<div class="sp-panel sp-m"><div class="sp-head"><span class="sp-live"><i></i>সরাসরি</span><b>${esc(m.title || "আপডেট")}</b></div><div class="sp-mbox">${body}</div></div><div class="sp-tl">${title ? `<div class="sp-title"><span>LIVE</span><b>${esc(title)}</b></div>` : ""}</div>`;
      layer.__mkey = key; ["sp-count", "sp-body", "sp-tl"].forEach(c => { const e = layer.querySelector(`.${c}`); if (e) e.__html = null; });
      const v = layer.querySelector("video"); if (v) { v.muted = quiet; v.play()?.catch?.(() => { v.muted = true; v.play().catch(() => {}); }); }
    }
    // (its sound on air: the live under it is muted until the media leaves the panel)
    if (m.sound && !st.muted) { if (!st.splitSound) { st.splitSound = true; try { st.yt?.player?.mute(); } catch { /* none */ } } }
    else if (st.splitSound) splitSoundBack();
  }
  function splitSoundBack() {
    st.splitSound = false;
    try { if (!st.muted && !st.ytMuted && canSound()) st.yt?.player?.unMute(); } catch { /* none */ }
  }
  function autoLband(sc, video, L) {
    const cfg = st.tv?.lbandAuto, layer = $(".tvp-lbl");
    if (!layer) return;
    const every = Math.max(15, Number(cfg?.every) || 40), secs = Math.max(3, Math.min(every - 5, Number(cfg?.seconds) || 10));
    const e = st.current?.drawnAt ? (Date.now() - st.current.drawnAt) / 1000 : 0, k = Math.floor(e / every), into = e - k * every;
    if (st.pollb && now() - st.pollb.at < 11e3 || st.topb && now() - st.topb.at < st.topb.dur + 1000) st.lbSkip = `${st.current?.drawnAt}:${k}`;
    const skip = st.lbSkip === `${st.current?.drawnAt}:${k}`;
    const on = channel === "h" && video && cfg?.on !== false && k >= 1 && into < secs && !skip;
    const leaving = channel === "h" && video && cfg?.on !== false && k >= 1 && into >= secs && into < secs + 0.7 && !skip;
    stage.classList.toggle("lb-auto", on);
    if (!on && !leaving) { put(".tvp-lbl", ""); return; }
    const Hs = (st.tv?.headlines || []).filter(h => h.text), n = Hs.length;
    const main = st.tv?.lband?.text || (n ? Hs[k % n].text : airLabel(sc));
    const side = n ? [1, 2, 3, 4].map(i => Hs[(k + i) % n]).filter((h, i, a) => h && a.indexOf(h) === i && h.text !== main) : [];
    put(".tvp-lbl", `<div class="lb-auto-box${on ? "" : " out"}" data-k="${k}"><div class="lb-side"><span class="lb-kicker">শিরোনাম</span>${side.slice(0, 3).map((h, i) => `<p style="--n:${i}"><small>${esc(DESK_BN[h.desk] || h.desk || "")}</small>${esc(h.text)}</p>`).join("")}<div class="lb-logo lb-studio"><img src="${STUDIO_SQUARE}" alt=""><i></i></div></div><div class="lb-bottom"><b>${esc(main)}</b>${L.ad ? `<div class="tv-adslot"></div>` : ""}</div></div>`);
  }
  // The card that names what is coming, before the headlines or a breaking story: the word
  // wipes in over a bar of light, in English and Bengali, then the screen wipes to the story.
  function introCard(breaking) {
    return `<div class="gx-intro${breaking ? " br" : ""}${channel === "v" ? " v" : ""}"><i class="gx-bg"></i><i class="gx-bar"></i><div class="gx-in"><img src="${LOGO}" alt=""><b data-no-tr>${breaking ? "BREAKING NEWS" : "HEADLINES"}</b><span>${breaking ? "এইমাত্র পাওয়া খবর" : "শিরোনাম"}</span></div></div>`;
  }
  // While a full-screen breaking is on air, only it and its sound play: the video on air is paused,
  // the music, the newsreader, a byte and anything else under it are silenced, and the running
  // order waits (localSeg). When it is over, everything picks up where it stopped.
  function breakHold() {
    if (!st.held) st.held = { from: Date.now() };
    const quiet = () => {
      st.bed?.(); st.bed = null; st.voice?.pause?.(); st.voice = null;
      st.current?.slots?.forEach(s => s.setMuted(true));
      try { st.yt?.player?.pauseVideo?.(); } catch { /* none */ }
      stage.querySelectorAll("video").forEach(v => { if (v.closest(".tv-breaking")) return; if (!v.paused) { v.dataset.brk = "1"; v.pause(); } });
      stage.querySelectorAll("iframe").forEach(f => { if (f.closest(".tv-breaking") || /mute=1/.test(f.src) && !f.classList.contains("byte-yt")) return; try { f.contentWindow.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: [], channel: "widget" }), "*"); f.dataset.brk = "1"; } catch { /* fine */ } });
    };
    quiet(); clearInterval(st.heldT);
    st.heldT = setInterval(() => {
      if (Date.now() < (st.breakUntil || 0)) return quiet();
      clearInterval(st.heldT);
      const held = Date.now() - (st.held?.from || Date.now()); st.held = null;
      // (a video's clock moves on by the time it was held; the other items finish as they were)
      const q = st.seq; if (q?.item?.type === "video" || q?.item?.type === "cutin") q.start += held;
      st.current?.slots?.forEach(s => s.setMuted(st.muted));
      try { st.yt?.player?.playVideo?.(); } catch { /* none */ }
      stage.querySelectorAll("video[data-brk]").forEach(v => { delete v.dataset.brk; v.play().catch(() => {}); });
      stage.querySelectorAll("iframe[data-brk]").forEach(f => { delete f.dataset.brk; try { f.contentWindow.postMessage(JSON.stringify({ event: "command", func: "playVideo", args: [], channel: "widget" }), "*"); } catch { /* fine */ } });
      if (!st.bed && st.current?.scene?.graphic) startBed(st.current.scene);
      st.resumeVoice?.();
    }, 250);
  }
  function showBreaking(b) {
    // A short BREAKING NEWS card first, then the story.
    voStop(); st.breakUntil = Date.now() + (2 + (Number(b.total) || Number(b.seconds) || 20)) * 1000 + 400;
    breakHold();
    // (a new breaking replaces one still on screen)
    clearTimeout(st.brT); stage.querySelectorAll(".tv-breaking,.tv-intro").forEach(x => x.remove());
    const intro = document.createElement("div"); intro.className = "tv-intro"; intro.innerHTML = introCard(true); stage.append(intro);
    // (a video with its own sound: the sting only under the opening card)
    if (b.music && !st.muted) breakingSting(st.audio, b.media?.sound ? 2.2 : Math.min(b.seconds, 8));
    st.brT = setTimeout(() => { intro.remove(); showBreakingStory(b); }, 2000);
  }
  // The breaking: its lines one after another (each for b.seconds), with its picture, muted video
  // or YouTube video (muted) behind, if it has one.
  function showBreakingStory(b) {
    const lines = (b.lines?.length ? b.lines : [b.text]).filter(Boolean), m = b.media, per = Math.max(5, Number(b.seconds) || 20);
    // (a video plays with its own sound when the desk chose it, and in full when it chose that)
    const snd = !!m?.sound && !st.muted && loud, loop = m?.full ? "" : "loop";
    const media = !m ? "" : m.kind === "yt" ? `<div class="br-media"><iframe src="https://www.youtube.com/embed/${esc(m.id)}?autoplay=1&mute=${snd ? 0 : 1}&controls=0${m.full ? "" : `&loop=1&playlist=${esc(m.id)}`}&playsinline=1&modestbranding=1&rel=0" allow="autoplay; encrypted-media" title=""></iframe><i></i></div>`
      : m.kind === "video" ? `<div class="br-media"><video src="${esc(m.url)}" autoplay ${snd ? "" : "muted"} ${loop} playsinline></video><i></i></div>`
      : `<div class="br-media"><img src="${esc(m.url)}" alt="" referrerpolicy="no-referrer"><i></i></div>`;
    const dots = lines.length > 1 ? `<span class="br-dots">${lines.map((_, i) => `<i data-i="${i}"></i>`).join("")}</span>` : "";
    const el = document.createElement("div"); el.className = `tv-breaking${!m ? " br-plain" : ["yt", "video"].includes(m.kind) ? " has-media has-vid" : " has-media has-img"}`;
    el.innerHTML = channel === "h"
      ? `${media}<div class="br-slash"></div><div class="br-in"><span class="br-tag">এইমাত্র পাওয়া খবর</span>${dots}<b class="br-line"></b>${m ? "" : `<img src="${LOGO}" alt="">`}</div><div class="br-bar"></div>`
      : vJacket(`<div class="br-v">${media}<span class="br-tag">এইমাত্র পাওয়া খবর</span>${dots}<b class="br-line"></b></div>`, "এইমাত্র পাওয়া খবর");
    stage.append(el);
    if (snd) { const v = el.querySelector(".br-media video"); if (v) { const pr = v.play(); if (pr?.catch) pr.catch(() => { v.muted = true; v.play().catch(() => {}); }); } }
    const show = i => { const t = el.querySelector(".br-line"); if (!t) return; t.textContent = lines[i]; t.style.animation = "none"; void t.offsetWidth; t.style.animation = ""; el.querySelectorAll(".br-dots i").forEach((d, j) => d.classList.toggle("on", j === i)); };
    show(0); lines.slice(1).forEach((_, i) => setTimeout(() => el.isConnected && show(i + 1), per * 1000 * (i + 1)));
    st.current?.slots.forEach(s => s.setMuted(true));
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 600); st.current?.slots.forEach(s => s.setMuted(st.muted)); }, per * lines.length * 1000);
  }

  /* ---------- the clock ---------- */
  function wholeVideos(sc) {
    const cur = st.current, onOrder = k => String(k || "").startsWith("c:") || String(k || "").startsWith("local:");
    if (st.localScene && now() < st.localUntil && onOrder(sc?.key)) return st.localScene;
    st.localScene = null;
    const curVideo = cur?.slots?.some(x => x.shared);
    if (!curVideo || sc?.key === cur.key || !onOrder(sc?.key) || !onOrder(cur.key)) return sc;
    const y = st.yt, startedAt = cur.drawnAt || 0;
    // Still playing (or loading in its first minute): keep it on.
    if (y && !y.ended && ([1, 3].includes(y.state) || Date.now() - (st.ytMovedAt || 0) < 8000 || Date.now() < (st.breakUntil || 0) + 3000 || ([-1, 5].includes(y.state) && Date.now() - startedAt < 60e3 && !host.querySelector(".tvp.yt-tap")))) return cur.scene;
    // Finished: if the order now says another video, the headline flash comes first.
    if (sc?.sources?.some(x => x.kind === "yt") && !sc.graphic) {
      st.localScene = { layout: "graphic", graphic: { kind: "flash", n: Math.floor(Date.now() / 10e3) }, startAt: now(), dur: 10, key: `local:flash:${Date.now()}`, transition: { type: "stinger", ms: 1200 } };
      st.localUntil = now() + 10e3;
      return st.localScene;
    }
    return sc;
  }
  function tick() {
    if (!st.alive) return;
    // While the sign-in form is open in the app, the player's graphics wait (typing stayed slow on
    // iPads with the channel drawing behind it); the picture and sound go on.
    if (mode === "app" && document.body.classList.contains("auth-open")) return;
    // Outputs apply realtime changes after the broadcast delay.
    while (st.queue.length && st.queue[0].at <= Date.now()) { st.ctl = st.queue.shift().state; onState?.(st.ctl); }
    let sc = resolve();
    // FREEZE (the PCR): the screen holds what is on air; nothing new starts until it is released.
    if (st.ctl?.freeze?.on && st.current?.scene && mode !== "scene") sc = st.current.scene;
    // The running-order simulator (scripts/playout-sim.mjs) records each item put on air.
    if (window.__rwPlayout && st.seq?.seg && st.seq.seg !== st.lastSeg) { const g = st.lastSeg = st.seq.seg; window.__rwPlayout.push({ type: g.type, start: g.start, dur: g.dur, title: g.title || "", yt: g.ytId || "", eg: !!g.eg, resumed: !!g.resumed, name: g.name || "", items: (g.items || []).length, stories: (g.stories || []).map(x => ({ id: x.id, dk: x.dk, weight: x.weight })) }); }
    if (window.__rwScenes && sc?.key !== st.current?.key) window.__rwScenes.push({ at: now(), key: sc?.key || "", seg: st.seq?.seg?.type || "", item: st.seq?.item?.type || "" });
    if (sc?.key !== st.current?.key) drawScene(sc);
    if (mode === "app") { preloadYT(st.preWant); preRoll(); }
    const b = st.ctl?.breaking || st.tv?.breaking;
    if (mode !== "scene" && b && st.shownBreaking !== b.at && now() - Date.parse(b.at) < 90e3) { st.shownBreaking = b.at; showBreaking(b); }
    applyLiveLook(st.ctl?.look); drawJacket(); drawBigBreak(); fillAds(); fillWx(); drawCues();
    // Health: a source that has not moved for ten seconds is reported (outputs only).
    const stalled = st.current?.slots.some(s => s.stalled());
    st.stalledSince = stalled ? st.stalledSince || Date.now() : 0;
  }
  /* ---------- data ---------- */
  // The clock correction against the server: a change under a second and a half is network
  // jitter and is ignored, so the picture never steps back and forth (a real correction applies).
  function setSkew(v) { if (!Number.isFinite(v)) return; if (!st.skewSet || Math.abs(v - st.skew) > 1500) st.skew = v; st.skewSet = true; }
  async function loadTv() {
    if (mode === "scene" && !fixedScene?.needsTv) { /* the PCR preview still wants headlines for graphics */ }
    try { const r = await fetch(`/api/tv/${channel}`, { cache: "no-store" }); if (r.ok) { const s = await r.json(); setSkew(s.serverTime - Date.now()); if (keepOrder) LAST[channel] = { tv: s, skew: st.skew, at: Date.now() }; if (!s.loop?.length && st.tv?.loop?.length) { s.loop = st.tv.loop; s.schedule = st.tv.schedule; } st.tv = s; const head = s.loop?.find(x => x.type === "video")?.ytId; if (st.seq && head && head !== st.seq.head) { st.seq.head = head; st.seq.restart = true; } } } catch { /* keep */ }
  }
  // The live on-air look (src/control.js "look"): re-skin this player to a control-room look, or
  // back to the channel's own look when it is cleared. One data attribute drives the CSS variants in
  // src/tv.css (.tvp[data-look=…]); the brand marks, logo, layout and content never change. Only
  // writes when it changed, so the re-skin fires on a switch and not every frame.
  function applyLiveLook(key) {
    const k = key && LOOKS[key] ? key : "";
    if ((stage.dataset.look || "") === k) return;
    if (k) stage.dataset.look = k; else delete stage.dataset.look;
  }
  function applyCtl(state, serverTime) {
    if (serverTime) setSkew(serverTime - Date.now());
    const delay = mode === "program" && output ? (state.delay || 0) * 1000 : 0;
    if (state.dumpAt && state.dumpAt !== st.ctl?.dumpAt && Date.now() - state.dumpAt < 15000) { st.queue = []; st.dumpUntil = now() + delay; st.ctl = state; return; }
    if (!delay) { st.queue = []; st.ctl = state; onState?.(state); if (keepOrder) LAST[`ctl-${channel}`] = state; }
    else st.queue.push({ at: Date.now() + delay, state });
  }
  function connect() {
    if (mode === "scene" || !st.alive) return;
    const q = new URLSearchParams({ ...(key ? { key } : {}), ...(guestToken ? { t: guestToken } : {}) });
    let ws; try { ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws/ctl/${channel}?${q}`); } catch { return setTimeout(connect, 5000); }
    st.ws = ws;
    ws.onmessage = e => { try { const m = JSON.parse(e.data); if (m.type === "state") applyCtl(m.state, m.serverTime); if (m.type === "room") st.room = m.state; if (m.type === "onair") st.onair = m.onair ? { ...m.onair, recv: Date.now() } : null; } catch { /* bad message */ } };
    ws.onclose = () => { st.ws = null; if (st.alive) setTimeout(connect, 3000); };
  }
  // Without WebSockets the state is read every five seconds.
  async function poll() { if (st.ws?.readyState === 1 || mode === "scene") return; try { const r = await fetch(`/api/ctl/${channel}/state`, { cache: "no-store" }); if (r.ok) { const d = await r.json(); applyCtl(d.state, d.serverTime); if (d.onair) st.onair = { ...d.onair, recv: Date.now() }; } } catch { /* offline */ } }
  function heartbeat() { if (!output || st.ws?.readyState !== 1) return; if (Date.now() - (st.onairAt || 0) > 30e3 && st.seq?.seg) sendOnair(st.seq.seg, true); st.ws.send(JSON.stringify({ type: "hb", playing: st.current?.slots.some(s => s.playing?.()) || !!st.current?.scene?.graphic, stalledFor: st.stalledSince ? Math.round((Date.now() - st.stalledSince) / 1000) : 0, item: st.current?.scene?.label || "", ua: navigator.userAgent })); }

  // A remounted player that already has the channel's data draws its first frame at once.
  if (st.tv) tick();
  loadTv().then(tick); connect(); poll();
  // The TV audience (src/control.js audBeat, src/tvaudience.js): a viewer's player counts, every five
  // seconds, whether it is on screen with the page in front, with sound or not, and on what; once a
  // minute it sends the minute to the channel (nothing that identifies the viewer). The first beat
  // of the day on this device counts one viewer of the channel for the day.
  const AUD = { s: 0, sound: 0, segs: {}, items: {}, n: 0 };
  const AUD_SEGS = { video: "video", avo: "avo", xpl: "xpl", bulletin: "bulletin", heads: "heads", seg: "seg", ad: "ad", flash: "flash", card: "card", upnext: "upnext", weather: "weather", market: "market", poll: "poll", promo: "promo", ident: "ident" };
  const audDev = () => /iPad|Tablet/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "tablet" : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop";
  const audPage = () => /^\/(en\/|hi\/)?watch/.test(location.pathname) ? "watch" : "home";
  function audSend() {
    if (!AUD.s) return;
    const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); let first = false;
    try { if (localStorage.getItem(`rw-tvday-${channel}`) !== day) { localStorage.setItem(`rw-tvday-${channel}`, day); first = true; } } catch { /* private */ }
    const seg = AUD_SEGS[st.seq?.seg?.type] || (st.seq?.seg ? "other" : "video");
    const b = { type: "aud", s: AUD.s, sound: AUD.sound, seg, segs: AUD.segs, items: Object.entries(AUD.items).map(([k, v]) => ({ k, s: v })), dev: audDev(), page: audPage(), first };
    AUD.s = 0; AUD.sound = 0; AUD.segs = {}; AUD.items = {}; AUD.n = 0;
    if (st.ws?.readyState === 1) { try { st.ws.send(JSON.stringify(b)); return; } catch { /* below */ } }
    try { fetch("/api/m", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: "tv", s: b.s, first, ch: channel }), keepalive: true }).catch(() => {}); } catch { /* fine */ }
  }
  function audTick() {
    if (mode !== "app" || output || !st.alive) return;
    if (document.visibilityState === "visible" && st.current) {
      const r = host.getBoundingClientRect();
      if (r.width > 40 && r.bottom > 40 && r.top < innerHeight - 40) {
        const sg = st.seq?.seg, type = AUD_SEGS[sg?.type] || "other";
        AUD.s += 5; if (!st.muted) AUD.sound += 5; AUD.segs[type] = (AUD.segs[type] || 0) + 5;
        const k = sg?.type === "video" && sg.ytId ? `video:${sg.ytId}` : sg?.type === "xpl" && sg.id ? `xpl:${sg.id}` : sg?.type === "ad" ? `ad:${sg.id || sg.ytId || ""}` : "";
        if (k && k.length > 6) AUD.items[k] = (AUD.items[k] || 0) + 5;
      }
    }
    if (++AUD.n >= 12) audSend();
  }
  const timers = [setInterval(loadTv, 15000), setInterval(tick, 500), setInterval(() => { st.flash++; }, 8000), setInterval(poll, 5000), setInterval(heartbeat, 5000), setInterval(audTick, 5000)];
  return {
    destroy() { try { if (mode === "app" && !output) audSend(); } catch { /* gone */ } if (keepOrder && st.seq) RUNNING[channel] = { seq: st.seq, tv: st.tv, ctl: st.ctl, skew: st.skew, at: Date.now() }; st.alive = false; document.removeEventListener("visibilitychange", onVisible); st.offGesture?.(); try { st.wake?.release(); } catch { /* none */ } st.wake = null; st.bed?.(); st.bed = null; st.voice?.pause(); st.voice = null; try { st.audio?.close(); } catch { /* closed */ } document.removeEventListener("fullscreenchange", fsChange); document.removeEventListener("webkitfullscreenchange", fsChange); document.documentElement.classList.remove("tvp-fs-lock"); ["pointerdown", "keydown", "touchend", "click"].forEach(ev => document.removeEventListener(ev, firstTouch)); timers.forEach(clearInterval); ro.disconnect(); st.ws?.close(); st.current?.slots.forEach(s => s.destroy()); T3?.destroy(); host.innerHTML = ""; },
    unmute, setScene(sc) { fixedScene = sc; tick(); }, avoExtra: () => st.avoExtra?.ms || 0, get state() { return st.ctl; }, sceneDur: () => fixedScene?.graphic?.items || fixedScene?.graphic?.kind !== "seg" ? fixedScene?.dur || 0 : 0
  };
}
