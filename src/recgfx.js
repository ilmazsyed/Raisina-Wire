// The recording studio's broadcast package (src/recstudio.js): everything drawn over the picture,
// in one look. Flat, high-contrast panels on a dark studio, the brand red as the accent, a thin gold
// line, clean wipes. The background, the people's frames and name supers, the headline strap with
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
// (the full logo, whole, on a white plate; returns the plate's width)
export function logoPlate(ctx, logo, x, y, h, k = 1) {
  if (!logo) return 0; const p = h * 0.1, lh = h - 2 * p, lw = lh * logo.naturalWidth / logo.naturalHeight, w = lw + 2 * p;
  ctx.save(); ctx.globalAlpha *= k; ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = h * 0.18; ctx.shadowOffsetY = h * 0.04;
  ctx.fillStyle = "#fff"; rr(ctx, x, y, w, h, h * 0.07); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.drawImage(logo, x + p, y + p, lw, lh); ctx.restore(); return w;
}
// (a reveal from the left: what `fn` draws shows only up to `k` of the box's width)
function wipe(ctx, x, y, w, h, k, fn) { if (k <= 0) return; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w * clamp(k), h); ctx.clip(); fn(); ctx.restore(); }
const glass = (ctx, x, y, w, h, r, a = 0.82) => { rr(ctx, x, y, w, h, r); ctx.fillStyle = `rgba(10,14,23,${a})`; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 1.5; ctx.stroke(); };
const redGrad = (ctx, y, h) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, RED2); g.addColorStop(1, RED); return g; };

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

/* ---------- people, visuals, pointers ---------- */
// p: { video, name, title, mute, lit }
export function drawPerson(ctx, b, p, S) {
  const r = 10 * S;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 34 * S; ctx.shadowOffsetY = 12 * S; ctx.fillStyle = "#0d121c"; rr(ctx, b.x, b.y, b.w, b.h, r); ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, r); ctx.clip();
  if (ready(p.video)) cover(ctx, p.video, b.x, b.y, b.w, b.h);
  else {
    const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h); g.addColorStop(0, "#1b2438"); g.addColorStop(1, "#0b0f19"); ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, b.h);
    const d = Math.min(b.w, b.h) * 0.3; ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h * 0.44, d / 2, 0, 7); ctx.fill();
    txt(ctx, (p.name || "?").trim().slice(0, 1), b.x + b.w / 2, b.y + b.h * 0.44, d * 0.45, OFF, 700, "center");
  }
  const sh = ctx.createLinearGradient(0, b.y + b.h * 0.62, 0, b.y + b.h); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.5)"); ctx.fillStyle = sh; ctx.fillRect(b.x, b.y + b.h * 0.62, b.w, b.h * 0.38);
  // (the name super: the name on white, the title on dark, a red edge)
  const name = (p.name || "").trim(), title = (p.title || "").trim(), ns = Math.max(36 * S, Math.min(64 * S, b.h * 0.11)), pad = 14 * S;
  if (name) {
    const maxW = b.w - 2 * pad - 8 * S, n = fit(ctx, name, maxW - 30 * S, ns * 0.6), t = title ? fit(ctx, title, maxW - 26 * S, ns * 0.44, 600) : null;
    const ty = b.y + b.h - pad - ns - (t ? ns * 0.72 : 0), nw = n.w + 34 * S;
    ctx.fillStyle = "#fff"; ctx.fillRect(b.x + pad, ty, nw, ns); ctx.fillStyle = RED; ctx.fillRect(b.x + pad, ty, 6 * S, ns);
    txt(ctx, n.s, b.x + pad + 20 * S, ty + ns / 2, n.size, INK);
    if (t) { ctx.fillStyle = "rgba(10,14,23,.9)"; ctx.fillRect(b.x + pad, ty + ns, t.w + 30 * S, ns * 0.72); txt(ctx, t.s, b.x + pad + 16 * S, ty + ns + ns * 0.36, t.size, OFF, 600); }
  }
  if (p.mute) {
    const m = 40 * S, mx = b.x + b.w - m - 12 * S, my = b.y + 12 * S; ctx.fillStyle = "rgba(10,14,23,.8)"; ctx.beginPath(); ctx.arc(mx + m / 2, my + m / 2, m / 2, 0, 7); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3 * S; ctx.lineCap = "round"; rr(ctx, mx + m * 0.4, my + m * 0.22, m * 0.2, m * 0.36, m * 0.1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx + m * 0.5, my + m * 0.7); ctx.lineTo(mx + m * 0.5, my + m * 0.8); ctx.stroke();
    ctx.strokeStyle = RED2; ctx.beginPath(); ctx.moveTo(mx + m * 0.24, my + m * 0.24); ctx.lineTo(mx + m * 0.76, my + m * 0.76); ctx.stroke(); ctx.lineCap = "butt";
  }
  ctx.restore();
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, r);
  if (p.lit) { ctx.lineWidth = 4 * S; ctx.strokeStyle = RED2; ctx.shadowColor = "rgba(211,18,26,.6)"; ctx.shadowBlur = 22 * S; }
  else { ctx.lineWidth = 1.5 * S; ctx.strokeStyle = "rgba(255,255,255,.18)"; }
  ctx.stroke(); ctx.restore();
}
export function drawMedia(ctx, b, m, S) {
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, 10 * S); ctx.clip(); ctx.fillStyle = "#000"; ctx.fillRect(b.x, b.y, b.w, b.h);
  if (ready(m)) { const [mw, mh] = dims(m), s = Math.min(b.w / mw, b.h / mh), dw = mw * s, dh = mh * s; ctx.drawImage(m, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh); }
  ctx.restore(); ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, 10 * S); ctx.lineWidth = 1.5 * S; ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.stroke(); ctx.restore();
}
// The pointers panel: dark glass, the title with a red rule, numbered pointers, each new one sliding in.
export function drawPointers(ctx, b, P, t) {
  const S = Math.min(b.w / 640, b.h / 760, 1.3), shown = P.list.slice(0, P.shown);
  ctx.save(); glass(ctx, b.x, b.y, b.w, b.h, 10 * S, 0.88); ctx.clip();
  const pad = 34 * S, tf = fit(ctx, P.title || "মূল কথা", b.w - 2 * pad - 90 * S, 46 * S, 800);
  txt(ctx, tf.s, b.x + pad, b.y + 62 * S, tf.size, "#fff", 800);
  ctx.fillStyle = RED2; ctx.fillRect(b.x + pad, b.y + 100 * S, 90 * S, 5 * S); ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(b.x + pad + 90 * S, b.y + 102 * S, b.w - 2 * pad - 90 * S, 1.5 * S);
  if (P.list.length > 1) txt(ctx, `${digits(String(P.shown))}/${digits(String(P.list.length))}`, b.x + b.w - pad, b.y + 62 * S, 32 * S, MUTED, 600, "right");
  let size = 42 * S; const top = b.y + 132 * S, room = b.h - 132 * S - 30 * S, tw = b.w - 2 * pad - 70 * S;
  const measure = z => { setFont(ctx, z, 600); return shown.reduce((n, p) => n + Math.max(1, lines(ctx, p, tw).length) * z * 1.3 + 26 * S, 0); };
  while (size > 24 * S && measure(size) > room) size -= 2;
  let y0 = top;
  shown.forEach((p, i) => {
    const fresh = i === P.shown - 1 ? ease((t - P.at) / 500) : 1, dx = (1 - fresh) * 50 * S;
    setFont(ctx, size, 600); const ls = lines(ctx, p, tw), bh = Math.max(1, ls.length) * size * 1.3;
    ctx.globalAlpha = fresh;
    if (i === P.shown - 1 && t - P.at < 1600) { ctx.fillStyle = `rgba(255,255,255,${0.07 * (1 - clamp((t - P.at - 800) / 800))})`; ctx.fillRect(b.x + 12 * S, y0 - 12 * S, b.w - 24 * S, bh + 22 * S); }
    const q = size * 1.05; ctx.fillStyle = RED; rr(ctx, b.x + pad + dx, y0 + size * 0.12, q, q, 6 * S); ctx.fill();
    txt(ctx, digits(String(i + 1)), b.x + pad + dx + q / 2, y0 + size * 0.12 + q / 2, size * 0.66, "#fff", 800, "center");
    ls.forEach((l, j) => txt(ctx, l, b.x + pad + 70 * S + dx, y0 + size * 0.62 + j * size * 1.3, size, OFF, 600));
    y0 += bh + 26 * S; ctx.globalAlpha = 1;
  });
  ctx.restore();
}

/* ---------- the straps ---------- */
// Where the straps start, so the studio can keep the people clear of them.
export const strapTop = (w, h) => h > w ? h - 510 * (w / 1080) : h - 262 * (h / 1080);
let head = { s: "", at: 0, prev: "" };
// s: { prog, label, topic, banner, ticker: [], tickerOn, logo, breaking: { text, at } | null }
export function drawStraps(ctx, w, h, s, t) {
  const v = h > w, S = v ? w / 1080 : h / 1080, X = (v ? 40 : 72) * S, sec = t / 1000;
  // (the logo bug, top right)
  const lh = (v ? 128 : 112) * S; logoPlate(ctx, s.logo, w - X - lh * 0.82, (v ? 64 : 36) * S, lh);
  // (the programme, top left)
  if (s.prog) { const f = fit(ctx, s.prog, w * 0.5, (v ? 40 : 36) * S, 700), ph = (v ? 66 : 60) * S, py = (v ? 72 : 46) * S; glass(ctx, X, py, f.w + 68 * S, ph, 6 * S); ctx.fillStyle = RED2; ctx.fillRect(X + 22 * S, py + ph / 2 - 7 * S, 14 * S, 14 * S); txt(ctx, f.s, X + 48 * S, py + ph / 2, f.size, "#fff"); }
  // (the headline strap: a label tab, the headline bar, the ticker)
  const brk = s.breaking, bk = brk ? ease((t - brk.at - 2000) / 650) : 0, B = brk && bk > 0;
  const bottom = (v ? 260 : 36) * S, kh = (v ? 62 : 54) * S, mh = (B ? (v ? 132 : 120) : (v ? 104 : 92)) * S, th = (B ? (v ? 66 : 60) : (v ? 54 : 50)) * S, full = w - 2 * X;
  const ky = h - bottom - kh, my = ky - 8 * S - mh, ty = my - th;
  const text = brk ? brk.text : s.banner || s.topic || "";
  if (text !== head.s) head = { s: text, at: t, prev: head.s };
  if (B) {
    // (breaking news: the screen's edge flashes red twice, the tab and a tall red bar wipe in)
    const fe = (t - brk.at - 2000) / 1000; if (fe < 1.6) { ctx.save(); ctx.strokeStyle = `rgba(211,18,26,${0.85 * Math.abs(Math.sin(fe * Math.PI * 1.25)) * (1 - fe / 1.6)})`; ctx.lineWidth = 16 * S; ctx.strokeRect(8 * S, 8 * S, w - 16 * S, h - 16 * S); ctx.restore(); }
    const f1 = fit(ctx, "ব্রেকিং নিউজ", full * 0.5, (v ? 42 : 38) * S, 800), w1 = f1.w + 86 * S, f2 = fit(ctx, "এইমাত্র", 400 * S, (v ? 30 : 27) * S, 700), w2 = f2.w + 60 * S;
    wipe(ctx, X, ty, w1 + w2 + 20 * S, th, bk, () => {
      ctx.fillStyle = "#fff"; ctx.fillRect(X, ty, w1, th);
      const on = Math.floor(sec * 2.4) % 2 === 0; ctx.fillStyle = on ? RED2 : "#5a0003"; rr(ctx, X + 22 * S, ty + th / 2 - 11 * S, 22 * S, 22 * S, 4 * S); ctx.fill();
      txt(ctx, f1.s, X + 60 * S, ty + th / 2, f1.size, RED, 800);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(X + w1, ty); ctx.lineTo(X + w1 + w2 + 20 * S, ty); ctx.lineTo(X + w1 + w2, ty + th); ctx.lineTo(X + w1, ty + th); ctx.fill();
      txt(ctx, f2.s, X + w1 + 26 * S, ty + th / 2, f2.size, "#fff", 700);
    });
    wipe(ctx, X, my, full, mh, bk, () => {
      const g = ctx.createLinearGradient(X, my, X + full * 0.6, my + mh); g.addColorStop(0, "#e3141c"); g.addColorStop(0.5, RED); g.addColorStop(1, "#6e0205"); ctx.fillStyle = g; ctx.fillRect(X, my, full, mh);
      // (fine diagonal lines moving across the bar)
      ctx.save(); ctx.beginPath(); ctx.rect(X, my, full, mh); ctx.clip(); ctx.strokeStyle = "rgba(255,255,255,.06)"; ctx.lineWidth = 10 * S; const off = (sec * 60 * S) % (34 * S);
      for (let x = X - mh + off; x < X + full; x += 34 * S) { ctx.beginPath(); ctx.moveTo(x, my + mh); ctx.lineTo(x + mh, my); ctx.stroke(); }
      const gl = ctx.createLinearGradient(0, my, 0, my + mh); gl.addColorStop(0, "rgba(255,255,255,.16)"); gl.addColorStop(0.5, "rgba(255,255,255,0)"); ctx.fillStyle = gl; ctx.fillRect(X, my, full, mh / 2);
      ctx.fillStyle = "#fff"; ctx.fillRect(X, my, full, 3 * S);
      const f = fit(ctx, head.s, full - 80 * S, (v ? 56 : 58) * S, 800); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 10 * S; ctx.shadowOffsetY = 3 * S; txt(ctx, f.s, X + 40 * S, my + mh / 2, f.size, "#fff", 800); ctx.shadowColor = "transparent";
      if (bk >= 1) { const gx = ((sec % 3.4) / 3.4) * (full + 800 * S) - 400 * S, gg = ctx.createLinearGradient(X + gx - 200 * S, 0, X + gx + 200 * S, 0); gg.addColorStop(0, "rgba(255,255,255,0)"); gg.addColorStop(0.5, "rgba(255,255,255,.22)"); gg.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = gg; ctx.fillRect(X, my, full, mh); }
      ctx.restore();
    });
  } else if (!brk && (s.label || text)) {
    if (s.label) { const f = fit(ctx, s.label, full * 0.5, (v ? 34 : 31) * S, 800), tw = f.w + 52 * S; ctx.fillStyle = redGrad(ctx, ty, th); ctx.fillRect(X, ty, tw, th); txt(ctx, f.s, X + 26 * S, ty + th / 2, f.size, "#fff", 800); }
    const g = ctx.createLinearGradient(0, my, 0, my + mh); g.addColorStop(0, "#fff"); g.addColorStop(1, "#e9edf3"); ctx.fillStyle = g; ctx.fillRect(X, my, full, mh); ctx.fillStyle = RED; ctx.fillRect(X, my, 8 * S, mh);
    ctx.save(); ctx.beginPath(); ctx.rect(X + 8 * S, my, full - 8 * S, mh); ctx.clip();
    const k = ease((t - head.at) / 550), f = fit(ctx, head.s, full - 70 * S, 46 * S, 700); txt(ctx, f.s, X + 36 * S, my + mh / 2 + (1 - k) * mh, f.size, INK);
    if (head.prev && k < 1) { const p = fit(ctx, head.prev, full - 70 * S, 46 * S, 700); txt(ctx, p.s, X + 36 * S, my + mh / 2 - k * mh, p.size, INK); }
    ctx.restore();
  }
  // (the ticker; deep red under breaking news)
  if (s.tickerOn && s.ticker.length) {
    ctx.fillStyle = B ? "rgba(40,2,4,.96)" : "rgba(10,14,23,.94)"; ctx.fillRect(X, ky, full, kh); ctx.fillStyle = B ? "#fff" : GOLD; ctx.fillRect(X, ky, full, 3 * S);
    const lb = 132 * S, ts = (v ? 32 : 29) * S; ctx.fillStyle = B ? "#fff" : RED; ctx.fillRect(X, ky, lb, kh); txt(ctx, "খবর", X + lb / 2, ky + kh / 2 + 1, (v ? 32 : 28) * S, B ? RED : "#fff", 800, "center");
    ctx.save(); ctx.beginPath(); ctx.rect(X + lb, ky, full - lb, kh); ctx.clip(); setFont(ctx, ts, 600);
    const gap = 70 * S, items = s.ticker.map(x => ({ x, w: ctx.measureText(x).width })), loop = items.reduce((n, i) => n + i.w + gap, 0), off = (sec * 120 * S) % loop;
    for (let base = X + lb + 30 * S - off; base < w; base += loop) { let x = base; for (const i of items) { if (x + i.w > X + lb - 50 && x < w) txt(ctx, i.x, x, ky + kh / 2 + 1, ts, "#fff", 600); ctx.fillStyle = RED2; ctx.fillRect(x + i.w + gap / 2 - 5 * S, ky + kh / 2 - 5 * S, 10 * S, 10 * S); x += i.w + gap; } }
    ctx.restore();
  }
}

/* ---------- the 2D graphics ---------- */
// Draws graphic `g` ({ kind, data }) at `e` seconds. `d` holds what the studio knows: the logo,
// the programme's name and label, the topic, and each person's picture, name and title. The 3D
// graphics come here only when the computer cannot draw 3D.
export function drawGfx(ctx, w, h, g, e, d) {
  const v = h > w, S = v ? w / 1080 : h / 1080, len = GFX[g.kind]?.secs || 0, X = (v ? 40 : 72) * S;
  const A = d.person(g.data?.a), B = d.person(g.data?.b);
  ctx.save();
  if (g.kind === "intro" && A) {
    // (a big name super, lower left, over the picture)
    const k = inOut(e, 0, 0.7, len, 0.5), y = strapTop(w, h) - (v ? 300 : 250) * S, nh = (v ? 112 : 100) * S, full = Math.min(w - 2 * X, (v ? 1000 : 1100) * S);
    const tf = fit(ctx, "অতিথি", 400 * S, 28 * S, 800), tagW = tf.w + 44 * S;
    wipe(ctx, X, y - 46 * S, tagW, 46 * S, ease(e / 0.5) * k, () => { ctx.fillStyle = redGrad(ctx, y - 46 * S, 46 * S); ctx.fillRect(X, y - 46 * S, tagW, 46 * S); txt(ctx, tf.s, X + 22 * S, y - 23 * S, tf.size, "#fff", 800); });
    const n = fit(ctx, A.name || "", full - 80 * S, (v ? 70 : 64) * S, 800), nw = Math.max(n.w + 80 * S, full * 0.55);
    wipe(ctx, X, y, nw, nh, ease((e - 0.15) / 0.7) * k, () => { ctx.fillStyle = "#fff"; ctx.fillRect(X, y, nw, nh); ctx.fillStyle = RED; ctx.fillRect(X, y, 10 * S, nh); txt(ctx, n.s, X + 40 * S, y + nh / 2, n.size, INK, 800); });
    if (A.title) { const tt = fit(ctx, A.title, full - 70 * S, (v ? 40 : 36) * S, 600), tw2 = tt.w + 70 * S; wipe(ctx, X, y + nh, tw2, nh * 0.62, ease((e - 0.4) / 0.7) * k, () => { ctx.fillStyle = "rgba(10,14,23,.94)"; ctx.fillRect(X, y + nh, tw2, nh * 0.62); ctx.fillStyle = GOLD; ctx.fillRect(X, y + nh, tw2, 3 * S); txt(ctx, tt.s, X + 40 * S, y + nh + nh * 0.32, tt.size, OFF, 600); }); }
  } else if (g.kind === "topic") {
    // (coming up next: a panel lower left with the topic)
    const k = inOut(e, 0, 0.7, len, 0.5), msg = g.data?.text || d.topic || "", pw = Math.min(w - 2 * X, (v ? 1000 : 1240) * S);
    setFont(ctx, (v ? 58 : 56) * S, 800); const ls = lines(ctx, msg, pw - 90 * S).slice(0, 3), lh2 = (v ? 72 : 70) * S, ph = ls.length * lh2 + 150 * S, y = strapTop(w, h) - ph - 24 * S;
    ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`; ctx.fillRect(0, 0, w, h);
    wipe(ctx, X, y, pw, ph, ease(e / 0.75) * k, () => {
      glass(ctx, X, y, pw, ph, 8 * S, 0.97); ctx.fillStyle = RED2; ctx.fillRect(X, y, 10 * S, ph);
      const f = fit(ctx, "এবার আলোচনা", pw, 30 * S, 800); ctx.fillStyle = redGrad(ctx, y + 34 * S, 46 * S); ctx.fillRect(X + 44 * S, y + 34 * S, f.w + 40 * S, 46 * S); txt(ctx, f.s, X + 64 * S, y + 57 * S, f.size, "#fff", 800);
      ls.forEach((l, i) => { const a = ease((e - 0.35 - i * 0.12) / 0.6); ctx.globalAlpha = a * k; txt(ctx, l, X + 44 * S + (1 - a) * 40 * S, y + 120 * S + lh2 / 2 + i * lh2, (v ? 58 : 56) * S, "#fff", 800); ctx.globalAlpha = 1; });
    });
  } else if (g.kind === "quote") {
    // (the speaker's picture on the left, the words on the right)
    const k = ease(e / 0.6); ctx.globalAlpha = k; ctx.fillStyle = INK; ctx.fillRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.7, h * 0.4, w); bg.addColorStop(0, "rgba(40,60,110,.55)"); bg.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const by = A ? `${A.name}${A.title ? `, ${A.title}` : ""}` : (g.data?.by || "");
    let tx, tw2, ty0;
    if (!v) { const pw = w * 0.34, ph = h * 0.7, px = X - (1 - ease(e / 0.8)) * 80 * S, py = h * 0.15; ctx.save(); rr(ctx, px, py, pw, ph, 10 * S); ctx.clip(); cover(ctx, A?.video, px, py, pw, ph); ctx.restore(); ctx.fillStyle = RED2; ctx.fillRect(px, py + ph - 8 * S, pw, 8 * S); tx = X + pw + 90 * S; tw2 = w - tx - X; ty0 = h * 0.2; }
    else { const pw = w - 2 * X, ph = h * 0.32, py = h * 0.1; ctx.save(); rr(ctx, X, py, pw, ph, 10 * S); ctx.clip(); cover(ctx, A?.video, X, py, pw, ph); ctx.restore(); ctx.fillStyle = RED2; ctx.fillRect(X, py + ph - 8 * S, pw, 8 * S); tx = X; tw2 = pw; ty0 = py + ph + 70 * S; }
    txt(ctx, "“", tx - 10 * S, ty0 + 40 * S, 220 * S, RED2, 800);
    setFont(ctx, (v ? 60 : 58) * S, 700); const ls = lines(ctx, g.data?.text || "", tw2).slice(0, v ? 8 : 6), lh2 = (v ? 80 : 78) * S;
    ls.forEach((l, i) => { const a = ease((e - 0.3 - i * 0.1) / 0.6); ctx.globalAlpha = k * a; txt(ctx, l, tx, ty0 + 170 * S + i * lh2, (v ? 60 : 58) * S, "#fff", 700); });
    ctx.globalAlpha = k * ease((e - 0.9) / 0.6);
    if (by) { const yy = ty0 + 170 * S + ls.length * lh2 + 30 * S, bf = fit(ctx, by, tw2, 38 * S, 600); ctx.fillStyle = RED2; ctx.fillRect(tx, yy, 70 * S, 5 * S); txt(ctx, bf.s, tx, yy + 50 * S, bf.size, MUTED, 600); }
    ctx.globalAlpha = k; logoPlate(ctx, d.logo, w - X - 100 * S, (v ? 64 : 36) * S, 122 * S);
  } else if (g.kind === "count") {
    const n = Math.max(1, 5 - Math.floor(e)), f = e % 1, r = 210 * S;
    ctx.fillStyle = "rgba(5,7,13,.72)"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 10 * S; ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = RED2; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(w / 2, h / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - f)); ctx.stroke(); ctx.lineCap = "butt";
    ctx.globalAlpha = 1 - smooth((f - 0.75) / 0.25) * 0.6; txt(ctx, digits(String(n)), w / 2, h / 2, 260 * S * (1 + 0.1 * (1 - ease(f / 0.25))), "#fff", 800, "center");
  } else if (g.kind !== "breaking" && g.kind !== "stinger" && g.kind !== "wipe") {
    // (plain stand-ins for the 3D graphics)
    const k = inOut(e, 0, 0.6, len, 0.5); ctx.globalAlpha = k;
    drawBackground(ctx, w, h, "news", e * 1000, null);
    if (g.kind === "vs" && A && B) {
      const pw = v ? w - 2 * X : (w - 3 * X) / 2, ph = v ? h * 0.33 : h * 0.62, y = h * 0.12;
      [[A, X, y], [B, v ? X : X * 2 + pw, v ? y + ph + 120 * S : y]].forEach(([p, x, yy], i) => { const a = ease((e - i * 0.15) / 0.7); drawPerson(ctx, { x: x + (1 - a) * (i ? 1 : -1) * w * 0.3, y: yy, w: pw, h: ph }, p, S); });
      const cx = w / 2, cy = v ? y + ph + 60 * S : y + ph / 2, c = ease((e - 0.6) / 0.5); ctx.fillStyle = "#fff"; rr(ctx, cx - 110 * S * c, cy - 50 * S, 220 * S * c, 100 * S, 50 * S); ctx.fill(); if (c > 0.5) txt(ctx, "VS", cx, cy, 56 * S, RED, 800, "center");
    } else {
      logoPlate(ctx, d.logo, w / 2 - 120 * S, h * 0.24, 330 * S);
      const big = g.kind === "end" ? "দেখার জন্য ধন্যবাদ" : g.kind === "bumper" ? "বিরতির পর ফিরছি" : d.prog || "";
      if (big) txt(ctx, big, w / 2, h * 0.64, (v ? 80 : 84) * S, "#fff", 800, "center");
      ctx.fillStyle = RED2; ctx.fillRect(w / 2 - 50 * S, h * 0.7, 100 * S, 5 * S);
      if (g.kind === "open" && d.topic) { const tf = fit(ctx, d.topic, w * 0.8, 44 * S, 600); txt(ctx, tf.s, w / 2, h * 0.76, tf.size, OFF, 600, "center"); }
    }
  }
  ctx.restore();
}

// The headline card of the graphics window: a dark glass panel, the red tab, the words.
export function drawHead(ctx, b, text, label, S) {
  ctx.save(); ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10 * S); ctx.clip();
  const g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); g.addColorStop(0, "#111a2e"); g.addColorStop(1, "#05070c"); ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.globalAlpha = 0.07; ctx.fillStyle = "#fff"; for (let x = b.x - b.h; x < b.x + b.w; x += 28 * S) { ctx.beginPath(); ctx.moveTo(x, b.y + b.h); ctx.lineTo(x + b.h, b.y); ctx.lineTo(x + b.h + 10 * S, b.y); ctx.lineTo(x + 10 * S, b.y + b.h); ctx.fill(); } ctx.globalAlpha = 1;
  ctx.fillStyle = RED; ctx.fillRect(b.x, b.y, 10 * S, b.h);
  const pad = 46 * S, tab = label || "এই মুহূর্তে"; ctx.font = `800 ${30 * S}px ${FONT}`; const tw = ctx.measureText(tab).width + 36 * S;
  ctx.fillStyle = RED2; ctx.fillRect(b.x + pad, b.y + pad, tw, 52 * S); txt(ctx, tab, b.x + pad + 18 * S, b.y + pad + 26 * S, 30 * S, "#fff", 800);
  ctx.fillStyle = GOLD; ctx.fillRect(b.x + pad, b.y + pad + 66 * S, Math.min(b.w - 2 * pad, 220 * S), 4 * S);
  const size = Math.max(30 * S, Math.min(64 * S, b.w / 14)), ls = (ctx.font = `800 ${size}px ${FONT}`, lines(ctx, text, b.w - 2 * pad)).slice(0, Math.max(1, Math.floor((b.h - pad * 2 - 100 * S) / (size * 1.3))));
  ls.forEach((l, i) => txt(ctx, l, b.x + pad, b.y + pad + 120 * S + size * 0.6 + i * size * 1.3, size, "#fff", 800));
  ctx.restore(); ctx.save(); ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10 * S); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.stroke(); ctx.restore();
}
