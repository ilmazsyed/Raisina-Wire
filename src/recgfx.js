// The recording studio's broadcast package (src/recstudio.js): everything drawn over the picture,
// in one look: every element is a lit slab with a visible bevelled edge, gloss and a cast shadow,
// flipping up into place, with light glinting across it now and then; the brand red as the accent. The background, the people's frames and name supers, the headline strap with
// its label tab and ticker, the breaking-news strap, the pointers panel and the 2D graphics. The 3D
// graphics are in src/rec3d.js. Bengali on screen follows the house style, with Bengali digits.
import { digits } from "./i18n.js";

export const RED = "#AA0404", RED2 = "#D3121A", GOLD = "#D4A017", INK = "#0A0E17", OFF = "#E9ECF2", MUTED = "#A9B1BF";
export const FONT = '"Hind Siliguri", sans-serif';
const clamp = x => Math.max(0, Math.min(1, x));
export const ease = x => { x = clamp(x); return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); };
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
// (in over `a` seconds from `from`, out over the last `b` seconds of `len`; len 0 holds)
export const inOut = (e, from, a, len, b = 0.45) => Math.min(ease((e - from) / a), len ? smooth((len - e) / b) : 1);

// The graphics the console offers: their names on the desk, how long they stay (0: until taken off),
// what each needs, and whether it is drawn in 3D.
export const GFX = {
  open: { name: "Show opener", secs: 10, needs: [], d3: true },
  wipe: { name: "Programme wipe", secs: 1.65, needs: [], d3: true },
  stinger: { name: "Transition (blinds)", secs: 1.7, needs: [], d3: true },
  breaking: { name: "Breaking news", secs: 0, needs: ["text"], d3: true },
  intro: { name: "Guest name super", secs: 8, needs: ["a"] },
  topic: { name: "Next topic", secs: 7, needs: ["text"] },
  vs: { name: "Face-off (VS)", secs: 7, needs: ["a", "b"], d3: true },
  wall: { name: "The panel", secs: 8, needs: [], d3: true },
  globe: { name: "World news globe", secs: 9, needs: [], d3: true },
  chart: { name: "Bar chart", secs: 11, needs: ["chart"], d3: true },
  quote: { name: "Quote card", secs: 0, needs: ["text", "a"] },
  count: { name: "Countdown 5 to 1", secs: 5, needs: [] },
  bumper: { name: "We'll be back (বিরতি)", secs: 0, needs: [], d3: true },
  end: { name: "End card (ধন্যবাদ)", secs: 0, needs: [], d3: true },
};
// (the studio sets are built in 3D (src/rec3d.js); "live" ones move; the plain ones are flat)
export const THEMES = { world: "Studio: world wall (blue)", red3: "Studio: debate set (red)", city: "Studio: city at night", day: "Studio: daylight", live: "Studio: world wall, moving", news: "Plain: night blue", red: "Plain: deep red", light: "Plain: light" };
export const SET3D = { world: "world", red3: "red", city: "city", day: "light", live: "world" };

/* ---------- drawing helpers ---------- */
export function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
const setFont = (ctx, size, weight = 700) => { ctx.font = `${weight} ${Math.round(size)}px ${FONT}`; };
export function txt(ctx, s, x, y, size, color, weight = 700, align = "left") { setFont(ctx, size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y + size * 0.06); ctx.textAlign = "left"; }
// (the size that fits `maxW`, down to 72% of `size`; past that the text is cut with an ellipsis)
export function fit(ctx, s, maxW, size, weight = 700) {
  s = String(s || ""); let z = size; setFont(ctx, z, weight);
  while (ctx.measureText(s).width > maxW && z > size * 0.72) { z -= 1; setFont(ctx, z, weight); }
  if (ctx.measureText(s).width > maxW) { while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1); s += "…"; }
  return { s, size: z, w: ctx.measureText(s).width };
}
export function lines(ctx, text, maxW) {
  const words = String(text || "").split(/\s+/).filter(Boolean), out = []; let cur = "";
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out;
}
const dims = m => [m?.videoWidth || m?.naturalWidth || 0, m?.videoHeight || m?.naturalHeight || 0];
export const ready = m => !!m && (m.tagName === "IMG" ? m.complete && m.naturalWidth > 0 : m.readyState >= 2 && m.videoWidth > 0);
export function cover(ctx, m, x, y, w, h, fill = "#0d121c") {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
  if (ready(m)) { const [mw, mh] = dims(m), s = Math.max(w / mw, h / mh), dw = mw * s, dh = mh * s; ctx.drawImage(m, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); }
  ctx.restore();
}

/* ---------- the studio background ---------- */
const BOKEH = Array.from({ length: 16 }, (_, i) => ({ x: ((i * 0.6180339) % 1), y: ((i * 0.4142135 + 0.13) % 1) * 0.8, r: 0.06 + ((i * 0.7548776) % 1) * 0.14, s: 0.2 + ((i * 0.5698402) % 1) * 0.6, gold: i % 5 === 0 }));
// (the still part is drawn once and kept; the moving lights are drawn at a quarter size, which
//  also softens them)
const bgCache = { key: "", base: null, fx: null };
export function drawBackground(ctx, w, h, theme, t, map) {
  const light = theme === "light", red = theme === "red", s = t / 1000, key = `${theme}:${w}x${h}:${ready(map)}`;
  if (bgCache.key !== key) {
    const base = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = base.getContext("2d");
    const top = light ? "#f6f7fa" : red ? "#3b0709" : "#15223f", bot = light ? "#c7ced9" : red ? "#090203" : "#05070d";
    const g = x.createRadialGradient(w * 0.5, h * 0.18, 0, w * 0.5, h * 0.4, Math.max(w, h) * 0.85); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (ready(map)) { x.save(); x.globalAlpha = light ? 0.1 : 0.07; if (light) x.filter = "invert(1)"; const mw = w * 1.05, mh = mw * map.naturalHeight / map.naturalWidth; x.drawImage(map, (w - mw) / 2, h * 0.08, mw, mh); x.restore(); }
    const fl = x.createLinearGradient(0, h * 0.6, 0, h); fl.addColorStop(0, "rgba(0,0,0,0)"); fl.addColorStop(1, light ? "rgba(40,50,70,.18)" : "rgba(0,0,0,.5)"); x.fillStyle = fl; x.fillRect(0, h * 0.6, w, h * 0.4);
    Object.assign(bgCache, { key, base, fx: Object.assign(document.createElement("canvas"), { width: Math.round(w / 4), height: Math.round(h / 4) }) });
  }
  ctx.drawImage(bgCache.base, 0, 0, w, h);
  const f = bgCache.fx, x = f.getContext("2d"), fw = f.width, fh = f.height; x.clearRect(0, 0, fw, fh); x.globalCompositeOperation = light ? "source-over" : "lighter";
  // (soft studio lights, out of focus, drifting, and a slow light sweep)
  for (const b of BOKEH) {
    const bx = (b.x + Math.sin(s * b.s * 0.25 + b.x * 9) * 0.03) * fw, by = (b.y + Math.cos(s * b.s * 0.2 + b.y * 7) * 0.03) * fh, r = b.r * Math.max(fw, fh) * 0.5;
    const c = light ? "170,4,4" : b.gold ? "212,160,23" : red ? "255,70,60" : "90,140,255", a = light ? 0.05 : b.gold ? 0.07 : 0.09;
    const rg = x.createRadialGradient(bx, by, 0, bx, by, r); rg.addColorStop(0, `rgba(${c},${a})`); rg.addColorStop(1, `rgba(${c},0)`); x.fillStyle = rg; x.fillRect(bx - r, by - r, 2 * r, 2 * r);
  }
  const sx = ((s % 14) / 14) * (fw + fh) * 1.6 - fh, sg = x.createLinearGradient(sx, 0, sx + fh * 0.6, fh * 0.3);
  sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, `rgba(255,255,255,${light ? 0.12 : 0.035})`); sg.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = sg; x.fillRect(0, 0, fw, fh);
  x.globalCompositeOperation = "source-over";
  ctx.save(); ctx.globalCompositeOperation = light ? "source-over" : "lighter"; ctx.drawImage(f, 0, 0, w, h); ctx.restore();
}

// The life over a studio set: the lighting rig's beams swinging slowly, a scan of light running down
// the LED wall, and dust floating in the beams. Drawn at a quarter of the size, which softens it
// and keeps it cheap, and added on as light.
const DUST = Array.from({ length: 60 }, (_, i) => ({ x: (i * 0.618034) % 1, y: (i * 0.414214 + 0.2) % 1, z: 0.3 + ((i * 0.754878) % 1) * 0.7, s: (i * 0.569840) % 1 }));
const setFx = { c: null };
export function drawSetFx(ctx, w, h, kind, t) {
  const c = setFx.c ||= document.createElement("canvas"), fw = Math.round(w / 4), fh = Math.round(h / 4); if (c.width !== fw || c.height !== fh) { c.width = fw; c.height = fh; }
  const x = c.getContext("2d"), q = t / 1000, light = kind === "light", col = kind === "red" ? "255,90,70" : kind === "city" ? "255,190,120" : light ? "255,255,255" : "120,170,255";
  x.clearRect(0, 0, fw, fh); x.globalCompositeOperation = "lighter";
  // (beams from the rig, swinging)
  for (let i = 0; i < 4; i++) {
    const ox = fw * (0.14 + i * 0.24), a = Math.sin(q * (0.21 + i * 0.05) + i * 1.7) * 0.32, len = fh * 1.15, wd = fw * 0.09;
    x.save(); x.translate(ox, -fh * 0.05); x.rotate(a); const g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, `rgba(${col},${light ? 0.07 : 0.16})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.beginPath(); x.moveTo(-wd * 0.12, 0); x.lineTo(wd * 0.12, 0); x.lineTo(wd, len); x.lineTo(-wd, len); x.fill(); x.restore();
  }
  // (the scan down the LED wall)
  const sy = ((q % 7) / 7) * fh * 0.75, sg = x.createLinearGradient(0, sy - fh * 0.05, 0, sy + fh * 0.05); sg.addColorStop(0, `rgba(${col},0)`); sg.addColorStop(0.5, `rgba(${col},${light ? 0.04 : 0.09})`); sg.addColorStop(1, `rgba(${col},0)`); x.fillStyle = sg; x.fillRect(0, sy - fh * 0.05, fw, fh * 0.1);
  // (dust in the light)
  for (const d of DUST) { const px = ((d.x + q * 0.006 * d.z + Math.sin(q * 0.3 + d.s * 9) * 0.01) % 1) * fw, py = ((d.y - q * 0.004 * d.z) % 1 + 1) % 1 * fh, r = 0.5 + d.z; x.fillStyle = `rgba(255,255,255,${(light ? 0.12 : 0.28) * d.z * (0.6 + 0.4 * Math.sin(q * 1.3 + d.s * 20))})`; x.fillRect(px, py, r, r); }
  x.globalCompositeOperation = "source-over";
  ctx.save(); ctx.globalCompositeOperation = light ? "screen" : "lighter"; ctx.drawImage(c, 0, 0, w, h); ctx.restore();
}

/* ---------- the slab: what every on-screen element is made of ---------- */
// A plate with thickness, lit from above: the face, its lower edge seen as a bevel, a gloss on its
// upper half, a fine highlight along the top and a soft cast shadow. Options: `flip` (0..1) turns it
// up from its lower edge towards the camera; `glint` (0..1, or null) runs a band of light across;
// `draw` draws what is on it, so it turns with it; `depth` is the edge's height as a share of `h`.
export const SLAB = {
  red: { top: "#ff3b3f", mid: "#d3121a", bot: "#9a0308", edge: "#520004", line: "rgba(255,200,200,.9)" },
  white: { top: "#ffffff", mid: "#f3f5f8", bot: "#d3d8e0", edge: "#6f7889", line: "#ffffff" },
  ink: { top: "#2b3548", mid: "#161d2b", bot: "#0a0e16", edge: "#020305", line: "rgba(170,190,230,.5)" },
  gold: { top: "#ffe69a", mid: "#d9a722", bot: "#946c08", edge: "#4a3602", line: "rgba(255,248,210,.95)" },
  deep: { top: "#c4141b", mid: "#8e050a", bot: "#560206", edge: "#2a0003", line: "rgba(255,160,160,.6)" },
};
// (a soft shadow without a blur, which is costly to draw: a few dark layers, each wider and fainter)
function softShadow(ctx, x, y, w, h, r, S, k = 1) {
  ctx.save(); for (let i = 1; i <= 4; i++) { const g = i * r * 0.25; ctx.fillStyle = `rgba(0,0,0,${0.14 * k})`; ctx.fillRect(x - g * 0.5, y + g * 0.6, w + g, h + g * 0.5); } ctx.restore();
}
export function slab(ctx, x, y, w, h, st, S, o = {}) {
  if (o.pop != null) { const k = o.pop; if (k <= 0.001) return; const cx = x + w / 2, cy = y + h / 2; ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy); slab(ctx, x, y, w, h, st, S, { ...o, pop: null }); ctx.restore(); return; }
  if (o.grow != null && o.grow < 1) { const k = o.grow; if (k <= 0.002) return; const fw = w; w = Math.max(2, w * k); if (o.draw) { const d0 = o.draw; o = { ...o, draw: () => { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); d0(fw); } }; } }
  const f = o.flip ?? 1; if (f <= 0.001 || w <= 1 || h <= 1) return;
  const d = Math.max(3 * S, (o.depth ?? 0.13) * h), by = y + h + d;
  ctx.save();
  if (f < 1) { ctx.translate(0, by); ctx.scale(1, f); ctx.translate(0, -by); ctx.globalAlpha *= Math.min(1, f * 1.5); }
  if (o.shadow !== false) softShadow(ctx, x, y, w, h + d, (o.blur ?? 26) * S, S);
  const eg = ctx.createLinearGradient(0, y + h, 0, by); eg.addColorStop(0, st.bot); eg.addColorStop(1, st.edge); ctx.fillStyle = eg; ctx.fillRect(x, y + h, w, d);
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(x, y + h, w, Math.max(1, S));
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, st.top); g.addColorStop(0.45, st.mid); g.addColorStop(1, st.bot); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  const gl = ctx.createLinearGradient(0, y, 0, y + h * 0.52); gl.addColorStop(0, "rgba(255,255,255,.34)"); gl.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = gl; ctx.fillRect(x, y, w, h * 0.52);
  const eL = ctx.createLinearGradient(x, 0, x + 12 * S, 0); eL.addColorStop(0, "rgba(255,255,255,.18)"); eL.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = eL; ctx.fillRect(x, y, 12 * S, h);
  const eR = ctx.createLinearGradient(x + w - 14 * S, 0, x + w, 0); eR.addColorStop(0, "rgba(0,0,0,0)"); eR.addColorStop(1, "rgba(0,0,0,.22)"); ctx.fillStyle = eR; ctx.fillRect(x + w - 14 * S, y, 14 * S, h + d);
  ctx.fillStyle = st.line; ctx.fillRect(x, y, w, Math.max(1, 2 * S));
  if (o.draw) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); o.draw(); ctx.restore(); }
  if (o.glint != null && o.glint > 0 && o.glint < 1) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h + d); ctx.clip(); ctx.globalCompositeOperation = "lighter";
    const gx = x - h * 2 + o.glint * (w + h * 4), gg = ctx.createLinearGradient(gx - h * 0.9, 0, gx + h * 0.9, 0);
    gg.addColorStop(0, "rgba(255,255,255,0)"); gg.addColorStop(0.5, `rgba(255,255,255,${o.glintA ?? 0.45})`); gg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(gx - h * 0.9, by); ctx.lineTo(gx - h * 0.9 + h * 0.7, y); ctx.lineTo(gx + h * 0.9 + h * 0.7, y); ctx.lineTo(gx + h * 0.9, by); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}
// (a glint every `every` seconds, lasting `dur`: its place across, or null between)
export const glint = (sec, every, dur = 0.9, off = 0) => { const p = ((sec + off) % every) / dur; return p < 1 ? p : null; };
// (a flip up for an element that came on at `e` seconds, after `delay`)
const flipIn = (e, delay = 0, dur = 0.55) => ease((e - delay) / dur);
// (a spring past the mark and back, for blocks popping on)
export const back = x => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
// (the stage of a build at `e` seconds: 0 before `at`, 1 after `at + dur`; and its undoing as `out` goes 0 to 1)
const stage = (e, at, dur, out = 0, oat = 0, odur = 0.35) => Math.max(0, Math.min(ease((e - at) / dur), 1 - smooth((out - oat) / odur)));
// The frame of a picture: a thin bevelled metal edge, light at the top, dark at the bottom.
function frameBox(ctx, b, S, lit) {
  const r = 6 * S;
  ctx.save(); rr(ctx, b.x - 3 * S, b.y - 3 * S, b.w + 6 * S, b.h + 6 * S, r + 3 * S);
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); g.addColorStop(0, lit ? "#ff5a5e" : "#e9edf4"); g.addColorStop(0.5, lit ? "#d3121a" : "#8e97a8"); g.addColorStop(1, lit ? "#7a0004" : "#3a4150");
  if (lit) { for (let i = 3; i >= 1; i--) { ctx.lineWidth = (5 + i * 7) * S; ctx.strokeStyle = `rgba(211,18,26,${0.09 * (4 - i)})`; ctx.stroke(); } }
  ctx.lineWidth = (lit ? 5 : 3) * S; ctx.strokeStyle = g; ctx.stroke(); ctx.restore();
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, r); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.stroke(); ctx.restore();
}
// (a soft, dark copy of a picture filling a box: drawn tiny and stretched, which blurs it cheaply)
const tiny = Object.assign(document.createElement("canvas"), { width: 48, height: 27 });
function blurFill(ctx, m, x, y, w, h) {
  const t = tiny.getContext("2d"); tiny.width = Math.max(8, Math.round(48 * w / Math.max(w, h))); tiny.height = Math.max(8, Math.round(48 * h / Math.max(w, h))); cover(t, m, 0, 0, tiny.width, tiny.height);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(tiny, x, y, w, h); ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(x, y, w, h); ctx.restore();
}
// (a picture, filling the box; one much narrower than the box is shown whole, on a blurred copy of itself)
function picture(ctx, m, x, y, w, h) {
  if (!ready(m)) return false; const [mw, mh] = dims(m), a = mw / mh, ba = w / h;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (a < ba * 0.72) { blurFill(ctx, m, x, y, w, h); const s2 = h / mh, dw = mw * s2; softShadow(ctx, x + (w - dw) / 2, y, dw, h, 50, 1); ctx.drawImage(m, x + (w - dw) / 2, y, dw, h); }
  else { const s = Math.max(w / mw, h / mh); ctx.drawImage(m, x + (w - mw * s) / 2, y + (h - mh * s) / 2, mw * s, mh * s); }
  ctx.restore(); return true;
}

/* ---------- people, visuals, pointers ---------- */
// The name super: the name on a white slab with a red block at its end, the title on a dark slab
// under it. `size` is the name slab's height. Returns its height. Used by the 3D graphics too.
export function drawSuper(ctx, x, y, maxW, name, title, size, S, o = {}) {
  name = (name || "").trim(); title = (title || "").trim(); if (!name) return 0;
  const e = o.e ?? 9, out = o.out ?? 0, sec = o.sec ?? 0, cube = size * 0.36, n = fit(ctx, name, maxW - cube - size * 0.9, size * 0.6, 800), nw = Math.min(maxW, n.w + cube + size * 0.9);
  const th = size * 0.66, t = title ? fit(ctx, title, maxW - size * 0.6, th * 0.62, 600) : null, tw = t ? Math.min(maxW, t.w + size * 0.6) : 0;
  const kc = Math.min(back(e / 0.34), 1 - smooth((out - 0.55) / 0.3)), kn = stage(e, 0.14, 0.5, out, 0.2), kt = stage(e, 0.42, 0.45, out, 0), ktx = ease((e - 0.26) / 0.55);
  const gl = e > 0.85 && e < 1.85 ? (e - 0.85) : (o.glint ?? glint(sec, 9, 0.9, x / 900));
  if (t) slab(ctx, x, y + size * 1.12, tw, th, SLAB.ink, S, { grow: kt, flip: Math.max(0.001, kt), depth: 0.12, draw: () => txt(ctx, t.s, x + size * 0.3 - (1 - ease((e - 0.5) / 0.5)) * 30 * S, y + size * 1.12 + th * 0.52, t.size, OFF, 600) });
  slab(ctx, x, y, nw, size, SLAB.white, S, { grow: kn, glint: kn >= 1 ? gl : null, depth: 0.1, draw: () => { ctx.globalAlpha *= ktx; txt(ctx, n.s, x + cube + size * 0.42 - (1 - ktx) * 60 * S, y + size * 0.53, n.size, INK, 800); } });
  slab(ctx, x, y, cube, size, SLAB.red, S, { pop: Math.max(0, kc), shadow: kn < 0.3, depth: 0.1 });
  return size * 1.12 + (t ? th * 1.12 : 0);
}
// p: { video, name, title, mute, lit, sec }. A box with `full` fills the frame edge to edge, as one
// camera on the air does, and its super sits above the straps at `sx`, `sy`.
export function drawPerson(ctx, b, p, S) {
  const name = (p.name || "").trim(), title = (p.title || "").trim(), small = !b.full && b.w < 420 * S;
  if (b.full) { ctx.fillStyle = "#0b0f18"; ctx.fillRect(b.x, b.y, b.w, b.h); }
  else { softShadow(ctx, b.x, b.y, b.w, b.h, 40 * S, S, 1.1); ctx.fillStyle = "#0b0f18"; rr(ctx, b.x, b.y, b.w, b.h, 6 * S); ctx.fill(); }
  ctx.save(); if (!b.full) { rr(ctx, b.x, b.y, b.w, b.h, 6 * S); ctx.clip(); }
  if (!picture(ctx, p.video, b.x, b.y, b.w, b.h)) {
    const g = ctx.createRadialGradient(b.x + b.w / 2, b.y + b.h * 0.4, 0, b.x + b.w / 2, b.y + b.h * 0.5, Math.max(b.w, b.h) * 0.7); g.addColorStop(0, "#26314a"); g.addColorStop(1, "#090c14"); ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, b.h);
    const d = Math.min(b.w, b.h) * 0.3; ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h * 0.44, d / 2, 0, 7); ctx.fill();
    txt(ctx, (name || "?").slice(0, 1), b.x + b.w / 2, b.y + b.h * 0.44, d * 0.45, OFF, 700, "center");
  }
  if (!b.full) { const sh = ctx.createLinearGradient(0, b.y + b.h * 0.55, 0, b.y + b.h); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.55)"); ctx.fillStyle = sh; ctx.fillRect(b.x, b.y + b.h * 0.55, b.w, b.h * 0.45); }
  ctx.restore();
  if (!b.full) frameBox(ctx, b, S, p.lit);
  // (the name: a full super for a big picture, a single slab for a small window)
  if (name && small) {
    const sz = Math.max(30 * S, Math.min(44 * S, b.h * 0.16)), f = fit(ctx, name, b.w - 30 * S, sz * 0.56, 800), cube = sz * 0.3, w2 = Math.min(b.w - 16 * S, f.w + cube + sz * 0.7);
    const kk = stage(p.e ?? 9, 0.1, 0.45); slab(ctx, b.x + 8 * S, b.y + b.h - sz - 12 * S, w2, sz, SLAB.white, S, { grow: kk, depth: 0.1, blur: 12, draw: () => txt(ctx, f.s, b.x + 8 * S + cube + sz * 0.34, b.y + b.h - sz / 2 - 11 * S, f.size, INK, 800) });
    slab(ctx, b.x + 8 * S, b.y + b.h - sz - 12 * S, cube, sz, SLAB.red, S, { pop: back((p.e ?? 9) / 0.3), depth: 0.1, shadow: false });
  } else if (name) {
    const size = b.full ? 86 * S : Math.max(46 * S, Math.min(76 * S, b.h * 0.12)), maxW = b.full ? Math.min(b.w * 0.6, 1100 * S) : b.w - 36 * S;
    const hh = size * 1.12 + (title ? size * 0.74 : 0), x = b.full ? b.sx : b.x + 18 * S, y = b.full ? b.sy - hh : b.y + b.h - hh - 20 * S;
    drawSuper(ctx, x, y, maxW, name, title, size, S, { sec: p.sec || 0, e: p.e ?? 9 });
  }
  if (p.mute) {
    const m = 44 * S, mx = b.x + b.w - m - (b.full ? 80 : 14) * S, my = b.y + (b.full ? 170 : 14) * S;
    slab(ctx, mx, my, m, m, SLAB.ink, S, { depth: 0.1, blur: 10 });
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3 * S; ctx.lineCap = "round"; rr(ctx, mx + m * 0.4, my + m * 0.22, m * 0.2, m * 0.36, m * 0.1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx + m * 0.5, my + m * 0.7); ctx.lineTo(mx + m * 0.5, my + m * 0.8); ctx.stroke();
    ctx.strokeStyle = RED2; ctx.beginPath(); ctx.moveTo(mx + m * 0.24, my + m * 0.24); ctx.lineTo(mx + m * 0.76, my + m * 0.76); ctx.stroke(); ctx.lineCap = "butt";
  }
}
export function drawMedia(ctx, b, m, S) {
  softShadow(ctx, b.x, b.y, b.w, b.h, 40 * S, S, 1.1); ctx.fillStyle = "#000"; rr(ctx, b.x, b.y, b.w, b.h, 6 * S); ctx.fill();
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, 6 * S); ctx.clip();
  if (ready(m)) { const [mw, mh] = dims(m), s = Math.min(b.w / mw, b.h / mh), dw = mw * s, dh = mh * s; if (dw < b.w - 4 || dh < b.h - 4) blurFill(ctx, m, b.x, b.y, b.w, b.h); ctx.drawImage(m, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh); }
  ctx.restore(); frameBox(ctx, b, S, false);
}
// The pointers panel: a dark slab, the title on a red slab across its top, numbered pointers on red
// blocks, each new one flipping up into place.
export function drawPointers(ctx, b, P, t) {
  const S = Math.min(b.w / 640, b.h / 760, 1.3), shown = P.list.slice(0, P.shown), sec = t / 1000;
  slab(ctx, b.x, b.y, b.w, b.h, SLAB.ink, S, { depth: 0.012 });
  const pad = 30 * S, hh = 84 * S, tf = fit(ctx, P.title || "মূল কথা", b.w - 2 * pad - 90 * S, 44 * S, 800);
  slab(ctx, b.x - 10 * S, b.y + 22 * S, b.w * 0.86, hh, SLAB.red, S, { depth: 0.1, glint: glint(sec, 8), draw: () => txt(ctx, tf.s, b.x + pad, b.y + 22 * S + hh * 0.53, tf.size, "#fff", 800) });
  if (P.list.length > 1) txt(ctx, `${digits(String(P.shown))}/${digits(String(P.list.length))}`, b.x + b.w - pad, b.y + 22 * S + hh / 2, 32 * S, MUTED, 700, "right");
  let size = 40 * S; const top = b.y + hh + 62 * S, room = b.h - hh - 90 * S, tw = b.w - 2 * pad - 76 * S;
  const measure = z => { setFont(ctx, z, 600); return shown.reduce((n, p) => n + Math.max(1, lines(ctx, p, tw).length) * z * 1.3 + 28 * S, 0); };
  while (size > 24 * S && measure(size) > room) size -= 2;
  let y0 = top;
  shown.forEach((p, i) => {
    const fresh = i === P.shown - 1 ? (t - P.at) / 1000 : 9; setFont(ctx, size, 600); const ls = lines(ctx, p, tw), bh = Math.max(1, ls.length) * size * 1.3, q = size * 1.12;
    if (fresh < 1.6) { ctx.fillStyle = `rgba(255,255,255,${0.08 * (1 - clamp((fresh - 0.8) / 0.8))})`; ctx.fillRect(b.x + 10 * S, y0 - 12 * S, b.w - 20 * S, bh + 24 * S); }
    slab(ctx, b.x + pad, y0 + size * 0.06, q, q, SLAB.red, S, { flip: flipIn(fresh, 0, 0.45), depth: 0.12, blur: 12, draw: () => txt(ctx, digits(String(i + 1)), b.x + pad + q / 2, y0 + size * 0.06 + q * 0.53, size * 0.66, "#fff", 800, "center") });
    const a = ease((fresh - 0.1) / 0.5); ctx.globalAlpha = a; ls.forEach((l, j) => txt(ctx, l, b.x + pad + 76 * S + (1 - a) * 40 * S, y0 + size * 0.62 + j * size * 1.3, size, OFF, 600)); ctx.globalAlpha = 1;
    y0 += bh + 28 * S;
  });
}

/* ---------- the straps ---------- */
// (words on a bar that turns like a prism: the old face rolls up and away as the new one rolls up
//  into place, each squashed and shaded by its angle)
function prism(ctx, x, y, w, h, old, now, k, pad, size, color, shade, S) {
  const face = (s2, top, fh, dark) => { if (fh < 1 || !s2) return; const f = fit(ctx, s2, w - pad - 60 * S, size, 800); ctx.save(); ctx.beginPath(); ctx.rect(x, top, w, fh); ctx.clip(); ctx.translate(0, top); ctx.scale(1, fh / h); txt(ctx, f.s, x + pad, h * 0.52, f.size, color, 800); ctx.restore(); if (dark > 0.01) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(x, top, w, fh); } };
  if (!old || k >= 1) return face(now, y, h, 0);
  const a = Math.sin(k * Math.PI / 2), hNew = h * a, hOld = h - hNew;
  face(old, y, hOld, 0.45 * a); face(now, y + hOld, hNew, 0.45 * (1 - a));
  ctx.fillStyle = shade === "#fff" ? "rgba(255,255,255,.6)" : "rgba(0,0,0,.25)"; ctx.fillRect(x, y + hOld - S, w, 2 * S);
}
// Where the straps start, so the studio can keep the people clear of them.
export const strapTop = (w, h) => h > w ? h - 520 * (w / 1080) : h - 272 * (h / 1080);
let head = { s: "", at: 0, prev: "", on: 0 };
// The full logo on a white slab; returns its width.
export function logoPlate(ctx, logo, x, y, h, k = 1) {
  if (!logo) return 0; const p = h * 0.1, lh = h - 2 * p, lw = lh * logo.naturalWidth / logo.naturalHeight, w = lw + 2 * p;
  ctx.save(); ctx.globalAlpha *= k; slab(ctx, x, y, w, h, SLAB.white, h / 112, { depth: 0.06, draw: () => ctx.drawImage(logo, x + p, y + p, lw, lh) }); ctx.restore(); return w;
}
// s: { prog, label, topic, banner, ticker: [], tickerOn, logo, breaking: { text, at } | null }
export function drawStraps(ctx, w, h, s, t) {
  const v = h > w, S = v ? w / 1080 : h / 1080, X = (v ? 40 : 72) * S, sec = t / 1000;
  const lh = (v ? 124 : 108) * S; logoPlate(ctx, s.logo, w - X - lh * 0.82, (v ? 64 : 36) * S, lh);
  if (s.prog) {
    const f = fit(ctx, s.prog, w * 0.5, (v ? 38 : 34) * S, 800), ph = (v ? 64 : 58) * S, py = (v ? 72 : 44) * S, c = ph * 0.42;
    slab(ctx, X, py, f.w + c + 56 * S, ph, SLAB.ink, S, { depth: 0.1, draw: () => txt(ctx, f.s, X + c + 38 * S, py + ph * 0.53, f.size, "#fff", 800) });
    slab(ctx, X + 16 * S, py + (ph - c) / 2, c, c, SLAB.red, S, { depth: 0.14, blur: 6 });
  }
  const brk = s.breaking, be = brk ? (t - brk.at) / 1000 - 2 : 0, B = brk && be > 0;
  const bottom = (v ? 260 : 34) * S, kh = (v ? 62 : 56) * S, mh = (B ? (v ? 136 : 124) : (v ? 106 : 94)) * S, th = (B ? (v ? 66 : 62) : (v ? 54 : 50)) * S, full = w - 2 * X;
  const ky = h - bottom - kh, my = ky - 16 * S - mh, ty = my - th - 4 * S;
  const text = brk ? brk.text : s.banner || s.topic || "";
  if (text !== head.s) head = { s: text, at: t, prev: head.s, on: head.s ? head.on : t };
  const se = (t - head.on) / 1000;
  if (B) {
    const fe = be; if (fe < 1.6) { ctx.save(); ctx.strokeStyle = `rgba(211,18,26,${0.85 * Math.abs(Math.sin(fe * Math.PI * 1.25)) * (1 - fe / 1.6)})`; ctx.lineWidth = 16 * S; ctx.strokeRect(8 * S, 8 * S, w - 16 * S, h - 16 * S); ctx.restore(); }
    const f1 = fit(ctx, "ব্রেকিং নিউজ", full * 0.5, (v ? 42 : 38) * S, 800), w1 = f1.w + 92 * S, f2 = fit(ctx, "এইমাত্র", 400 * S, (v ? 30 : 28) * S, 800), w2 = f2.w + 52 * S;
    slab(ctx, X, my, full, mh, SLAB.red, S, { flip: flipIn(fe, 0, 0.5), depth: 0.12, glint: glint(sec, 3.4, 1.1), glintA: 0.35, draw: () => {
      ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = 10 * S; const off = (sec * 60 * S) % (34 * S);
      for (let x = X - mh + off; x < X + full; x += 34 * S) { ctx.beginPath(); ctx.moveTo(x, my + mh); ctx.lineTo(x + mh, my); ctx.stroke(); }
      prism(ctx, X, my, full, mh, head.prev && t - head.at < 700 && (t - brk.at) / 1000 > 2.6 ? head.prev : "", head.s, smooth((t - head.at) / 700), 44 * S, (v ? 58 : 60) * S, "#fff", "#5a0003", S);
    } });
    slab(ctx, X, ty, w1, th, SLAB.white, S, { flip: flipIn(fe, 0.18, 0.45), depth: 0.12, draw: () => {
      const on = Math.floor(sec * 2.4) % 2 === 0; ctx.fillStyle = on ? RED2 : "#5a0003"; ctx.beginPath(); ctx.arc(X + 34 * S, ty + th / 2, 11 * S, 0, 7); ctx.fill();
      if (on) { ctx.fillStyle = "rgba(211,18,26,.25)"; ctx.beginPath(); ctx.arc(X + 34 * S, ty + th / 2, 18 * S, 0, 7); ctx.fill(); }
      txt(ctx, f1.s, X + 60 * S, ty + th * 0.53, f1.size, RED, 800);
    } });
    slab(ctx, X + w1, ty, w2, th, SLAB.ink, S, { flip: flipIn(fe, 0.3, 0.45), depth: 0.12, draw: () => txt(ctx, f2.s, X + w1 + 26 * S, ty + th * 0.53, f2.size, "#fff", 800) });
  } else if (!brk && (s.label || text)) {
    const cube = 22 * S, kb = stage(se, 0.2, 0.6), kr = smooth((t - head.at) / 700), lab = s.label ? fit(ctx, s.label, full * 0.5, (v ? 32 : 30) * S, 800) : null;
    slab(ctx, X, my, full, mh, SLAB.white, S, { grow: kb, depth: 0.12, glint: kb >= 1 && kr >= 1 ? glint(sec, 11, 1.1) : null, draw: () => prism(ctx, X, my, full, mh, head.prev && kr < 1 ? head.prev : "", head.s, kr, cube + 34 * S, 48 * S, INK, "#fff", S) });
    slab(ctx, X, my, cube, mh, SLAB.red, S, { pop: back(se / 0.35), depth: 0.12, shadow: false });
    if (lab) { const tw = lab.w + 50 * S; slab(ctx, X, ty, tw, th, SLAB.red, S, { grow: stage(se, 0.55, 0.45), depth: 0.12, glint: glint(sec, 11, 0.8, 10.6), draw: () => txt(ctx, lab.s, X + 25 * S, ty + th * 0.54, lab.size, "#fff", 800) }); }
  }
  if (s.tickerOn && s.ticker.length) {
    const lb = 136 * S, ts = (v ? 32 : 29) * S;
    slab(ctx, X, ky, full, kh, B ? SLAB.deep : SLAB.ink, S, { depth: 0.12, draw: () => {
      ctx.fillStyle = B ? "rgba(255,255,255,.8)" : GOLD; ctx.fillRect(X, ky, full, 2 * S);
      setFont(ctx, ts, 600); const gap = 76 * S, items = s.ticker.map(x => ({ x, w: ctx.measureText(x).width })), loop = items.reduce((n, i) => n + i.w + gap, 0), off = (sec * 120 * S) % loop;
      for (let base = X + lb + 30 * S - off; base < w; base += loop) { let x = base; for (const i of items) { if (x + i.w > X + lb - 50 && x < w) txt(ctx, i.x, x, ky + kh * 0.53, ts, "#fff", 600); ctx.fillStyle = RED2; ctx.fillRect(x + i.w + gap / 2 - 5 * S, ky + kh / 2 - 5 * S, 10 * S, 10 * S); x += i.w + gap; } }
    } });
    slab(ctx, X, ky, lb, kh, B ? SLAB.white : SLAB.red, S, { depth: 0.12, shadow: false, draw: () => txt(ctx, "খবর", X + lb / 2, ky + kh * 0.54, (v ? 32 : 29) * S, B ? RED : "#fff", 800, "center") });
  }
}

/* ---------- the 2D graphics ---------- */
// Draws graphic `g` ({ kind, data }) at `e` seconds. `d` holds what the studio knows: the logo,
// the programme's name and label, the topic, and each person's picture, name and title. The 3D
// graphics come here only when the computer cannot draw 3D.
export function drawGfx(ctx, w, h, g, e, d) {
  const v = h > w, S = v ? w / 1080 : h / 1080, len = GFX[g.kind]?.secs || 0, X = (v ? 40 : 72) * S, sec = e;
  const A = d.person(g.data?.a), B = d.person(g.data?.b), out = len ? smooth((len - e) / 0.45) : 1;
  ctx.save();
  if (g.kind === "intro" && A) {
    // (the guest's super, big: the tag pops, then the name and the title build; it folds away at the end)
    const nh = (v ? 112 : 104) * S, y = strapTop(w, h) - (v ? 300 : 270) * S, full = Math.min(w - 2 * X, (v ? 1000 : 1150) * S), o2 = len ? clamp((e - (len - 0.8)) / 0.8) : 0;
    const tf = fit(ctx, "অতিথি", 400 * S, 30 * S, 800), tagW = tf.w + 48 * S, tagH = 50 * S, kt = stage(e, 0.5, 0.4, o2, 0.4, 0.3);
    slab(ctx, X, y - tagH - 10 * S, tagW, tagH, SLAB.red, S, { grow: kt, depth: 0.12, draw: () => txt(ctx, tf.s, X + 24 * S, y - 10 * S - tagH * 0.46, tf.size, "#fff", 800) });
    drawSuper(ctx, X, y, full, A.name, A.title, nh, S, { e, out: o2, sec });
  } else if (g.kind === "topic") {
    // (what comes next: a dark slab with a red header slab, the words lighting up line by line)
    const msg = g.data?.text || d.topic || "", pw = Math.min(w - 2 * X, (v ? 1000 : 1260) * S);
    setFont(ctx, (v ? 58 : 58) * S, 800); const ls = lines(ctx, msg, pw - 100 * S).slice(0, 3), lh2 = (v ? 74 : 72) * S, ph = ls.length * lh2 + 150 * S, y = strapTop(w, h) - ph - 30 * S;
    const o2 = len ? clamp((e - (len - 0.7)) / 0.7) : 0, kp = stage(e, 0.15, 0.6, o2, 0.25);
    ctx.fillStyle = `rgba(0,0,0,${0.4 * ease(e / 0.5) * out})`; ctx.fillRect(0, 0, w, h);
    slab(ctx, X, y, pw, ph, SLAB.ink, S, { grow: kp, depth: 0.03, draw: () => ls.forEach((l, i) => { const a = ease((e - 0.45 - i * 0.12) / 0.6); ctx.globalAlpha = a * out; txt(ctx, l, X + 48 * S + (1 - a) * 40 * S, y + 112 * S + lh2 / 2 + i * lh2, (v ? 58 : 58) * S, "#fff", 800); ctx.globalAlpha = out; }) });
    const f = fit(ctx, "এবার আলোচনা", pw, 32 * S, 800); slab(ctx, X - 14 * S, y - 26 * S, f.w + 64 * S, 64 * S, SLAB.red, S, { pop: Math.min(back(e / 0.35), 1 - smooth((o2 - 0.6) / 0.3)), depth: 0.12, glint: e > 0.7 && e < 1.6 ? (e - 0.7) / 0.9 : null, draw: () => txt(ctx, f.s, X + 18 * S, y + 7 * S, f.size, "#fff", 800) });
  } else if (g.kind === "quote") {
    // (the speaker's picture in a frame on the left, the words on the right, on a deep backdrop)
    const k = ease(e / 0.6); ctx.globalAlpha = k;
    const bg = ctx.createRadialGradient(w * 0.68, h * 0.35, 0, w * 0.6, h * 0.5, w * 0.9); bg.addColorStop(0, "#1d2a4a"); bg.addColorStop(1, "#04060b"); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = k * 0.05; ctx.fillStyle = "#fff"; for (let x = -h; x < w; x += 46 * S) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.lineTo(x + h + 16 * S, 0); ctx.lineTo(x + 16 * S, h); ctx.fill(); } ctx.globalAlpha = k;
    const by = A ? `${A.name}${A.title ? `, ${A.title}` : ""}` : (g.data?.by || "");
    let tx, tw2, ty0;
    if (!v) { const pw = w * 0.32, ph = h * 0.66, px = X - (1 - ease(e / 0.8)) * 80 * S, py = h * 0.14; drawPerson(ctx, { x: px, y: py, w: pw, h: ph }, { video: A?.video, name: "", title: "" }, S); tx = X + pw + 100 * S; tw2 = w - tx - X; ty0 = h * 0.2; }
    else { const pw = w - 2 * X, ph = h * 0.3, py = h * 0.1; drawPerson(ctx, { x: X, y: py, w: pw, h: ph }, { video: A?.video, name: "", title: "" }, S); tx = X; tw2 = pw; ty0 = py + ph + 70 * S; }
    slab(ctx, tx, ty0, 96 * S, 96 * S, SLAB.red, S, { flip: flipIn(e, 0.2, 0.5), depth: 0.12, draw: () => txt(ctx, "“", tx + 48 * S, ty0 + 78 * S, 150 * S, "#fff", 800, "center") });
    setFont(ctx, (v ? 60 : 58) * S, 700); const ls = lines(ctx, g.data?.text || "", tw2).slice(0, v ? 7 : 5), lh2 = (v ? 80 : 78) * S;
    ls.forEach((l, i) => { const a = ease((e - 0.35 - i * 0.1) / 0.6); ctx.globalAlpha = k * a; txt(ctx, l, tx + (1 - a) * 30 * S, ty0 + 180 * S + i * lh2, (v ? 60 : 58) * S, "#fff", 700); });
    ctx.globalAlpha = k;
    if (by) { const yy = ty0 + 180 * S + ls.length * lh2, bf = fit(ctx, by, tw2 - 40 * S, 34 * S, 700); slab(ctx, tx, yy, bf.w + 60 * S, 58 * S, SLAB.white, S, { flip: flipIn(e, 0.9, 0.5), depth: 0.12, draw: () => { ctx.fillStyle = RED; ctx.fillRect(tx, yy, 10 * S, 58 * S); txt(ctx, bf.s, tx + 32 * S, yy + 31 * S, bf.size, INK, 700); } }); }
    logoPlate(ctx, d.logo, w - X - 92 * S, (v ? 64 : 36) * S, 108 * S);
  } else if (g.kind === "count") {
    // (a countdown on a lit disc with a ring)
    const n = Math.max(1, 5 - Math.floor(e)), f = e % 1, r = 210 * S, cx = w / 2, cy = h / 2;
    ctx.fillStyle = "rgba(4,6,11,.75)"; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 60 * S; ctx.shadowOffsetY = 20 * S;
    const dg = ctx.createRadialGradient(cx, cy - r * 0.5, 0, cx, cy, r * 1.05); dg.addColorStop(0, "#2d3850"); dg.addColorStop(1, "#080b12"); ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(cx, cy, r * 1.05, 0, 7); ctx.fill(); ctx.restore();
    const rg = ctx.createLinearGradient(0, cy - r, 0, cy + r); rg.addColorStop(0, "#eef1f6"); rg.addColorStop(1, "#5a6272"); ctx.strokeStyle = rg; ctx.lineWidth = 8 * S; ctx.beginPath(); ctx.arc(cx, cy, r * 1.05, 0, 7); ctx.stroke();
    ctx.strokeStyle = RED2; ctx.lineWidth = 16 * S; ctx.lineCap = "round"; ctx.shadowColor = "rgba(211,18,26,.8)"; ctx.shadowBlur = 24 * S; ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - f)); ctx.stroke(); ctx.lineCap = "butt"; ctx.shadowColor = "transparent";
    ctx.globalAlpha = 1 - smooth((f - 0.75) / 0.25) * 0.6; txt(ctx, digits(String(n)), cx, cy + 8 * S, 250 * S * (1 + 0.1 * (1 - ease(f / 0.25))), "#fff", 800, "center");
  } else if (g.kind !== "breaking" && g.kind !== "stinger" && g.kind !== "wipe") {
    // (plain stand-ins for the 3D graphics)
    const k = inOut(e, 0, 0.6, len, 0.5); ctx.globalAlpha = k;
    drawBackground(ctx, w, h, "news", e * 1000, null);
    if (g.kind === "vs" && A && B) {
      const pw = v ? w - 2 * X : (w - 3 * X) / 2, ph = v ? h * 0.33 : h * 0.62, y = h * 0.12;
      [[A, X, y], [B, v ? X : X * 2 + pw, v ? y + ph + 120 * S : y]].forEach(([p, x, yy], i) => { const a = ease((e - i * 0.15) / 0.7); drawPerson(ctx, { x: x + (1 - a) * (i ? 1 : -1) * w * 0.3, y: yy, w: pw, h: ph }, p, S); });
      const cx = w / 2, cy = v ? y + ph + 60 * S : y + ph / 2, c = ease((e - 0.6) / 0.5); slab(ctx, cx - 90 * S, cy - 60 * S, 180 * S, 120 * S, SLAB.red, S, { flip: c, draw: () => txt(ctx, "VS", cx, cy + 4 * S, 76 * S, "#fff", 800, "center") });
    } else {
      logoPlate(ctx, d.logo, w / 2 - 120 * S, h * 0.22, 330 * S);
      const big = g.kind === "end" ? "দেখার জন্য ধন্যবাদ" : g.kind === "bumper" ? "বিরতির পর ফিরছি" : d.prog || "";
      if (big) { const f = fit(ctx, big, w * 0.8, (v ? 76 : 80) * S, 800), bw = f.w + 120 * S, bh = 120 * S; slab(ctx, (w - bw) / 2, h * 0.6, bw, bh, SLAB.red, S, { flip: flipIn(e, 0.3), glint: glint(e, 4, 1), draw: () => txt(ctx, f.s, w / 2, h * 0.6 + bh * 0.53, f.size, "#fff", 800, "center") }); }
      if (g.kind === "open" && d.topic) { const tf = fit(ctx, d.topic, w * 0.8, 44 * S, 600); txt(ctx, tf.s, w / 2, h * 0.8, tf.size, OFF, 600, "center"); }
    }
  }
  ctx.restore();
}

// The headline card of the graphics window: a dark slab, the red tab slab, the words.
export function drawHead(ctx, b, text, label, S) {
  slab(ctx, b.x, b.y, b.w, b.h, SLAB.ink, S, { depth: 0.015, draw: () => {
    ctx.globalAlpha = 0.05; ctx.fillStyle = "#fff"; for (let x = b.x - b.h; x < b.x + b.w; x += 32 * S) { ctx.beginPath(); ctx.moveTo(x, b.y + b.h); ctx.lineTo(x + b.h, b.y); ctx.lineTo(x + b.h + 12 * S, b.y); ctx.lineTo(x + 12 * S, b.y + b.h); ctx.fill(); } ctx.globalAlpha = 1;
    const pad = 46 * S, size = Math.max(30 * S, Math.min(64 * S, b.w / 14)); setFont(ctx, size, 800);
    const ls = lines(ctx, text, b.w - 2 * pad).slice(0, Math.max(1, Math.floor((b.h - pad * 2 - 110 * S) / (size * 1.3))));
    ls.forEach((l, i) => txt(ctx, l, b.x + pad, b.y + pad + 130 * S + size * 0.6 + i * size * 1.3, size, "#fff", 800));
  } });
  const pad = 46 * S, tab = label || "এই মুহূর্তে", f = fit(ctx, tab, b.w - 2 * pad, 30 * S, 800);
  slab(ctx, b.x - 8 * S, b.y + pad, f.w + pad + 36 * S, 60 * S, SLAB.red, S, { depth: 0.12, draw: () => txt(ctx, f.s, b.x + pad - 8 * S + 10 * S, b.y + pad + 32 * S, f.size, "#fff", 800) });
  ctx.fillStyle = GOLD; ctx.fillRect(b.x + pad, b.y + pad + 86 * S, Math.min(b.w - 2 * pad, 220 * S), 4 * S);
}
