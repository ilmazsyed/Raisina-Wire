// The recording studio's ready-made graphics (src/recstudio.js): animations the producer brings up
// over the picture, drawn on the studio's canvas frame by frame. Each is given the canvas, its size,
// the seconds since it came up and what it shows. Bengali on screen follows the house style.
import { digits } from "./i18n.js";

const RED = "#AA0404", GOLD = "#D4A017", FONT = '"Hind Siliguri", sans-serif';
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
// (in over `a` seconds from `from`, out over the last `b` seconds of `len`)
const inOut = (e, from, a, len, b = 0.5) => Math.min(ease((e - from) / a), len ? ease((len - e) / b) : 1);

// The graphics the console offers: their names on the desk, how long they stay (0: until taken
// off) and what each needs.
export const GFX = {
  open: { name: "Programme opening", secs: 7, needs: [] },
  vs: { name: "Face-off (বনাম)", secs: 6, needs: ["a", "b"] },
  intro: { name: "Guest introduction", secs: 7, needs: ["a"] },
  topic: { name: "Next topic", secs: 5, needs: ["text"] },
  breaking: { name: "Breaking news", secs: 6, needs: ["text"] },
  quote: { name: "Quote card", secs: 0, needs: ["text", "a"] },
  count: { name: "Countdown 5 to 1", secs: 5, needs: [] },
  bumper: { name: "We'll be back (বিরতি)", secs: 0, needs: [] },
  end: { name: "End card (ধন্যবাদ)", secs: 0, needs: [] },
};

function lines(ctx, text, maxW) {
  const words = String(text).split(/\s+/), out = []; let cur = "";
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out;
}
function stage(ctx, w, h, k = 1) {
  ctx.save(); ctx.globalAlpha = k;
  const g = ctx.createLinearGradient(0, 0, w * 0.4, h); g.addColorStop(0, "#64090e"); g.addColorStop(1, "#140203"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(212,160,23,.08)"; ctx.lineWidth = 60; for (let i = -2; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i * w / 6, 0); ctx.lineTo(i * w / 6 + h * 0.55, h); ctx.stroke(); }
  ctx.restore();
}
function logoAt(ctx, logo, cx, cy, hgt, k = 1) {
  if (!logo) return; const lw = hgt * logo.naturalWidth / logo.naturalHeight;
  ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = "#fff"; ctx.fillRect(cx - lw / 2 - 14, cy - hgt / 2 - 14, lw + 28, hgt + 28); ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.strokeRect(cx - lw / 2 - 14, cy - hgt / 2 - 14, lw + 28, hgt + 28);
  ctx.drawImage(logo, cx - lw / 2, cy - hgt / 2, lw, hgt); ctx.restore();
}
function text(ctx, s, x, y, size, color, weight = 700, align = "center") { ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); ctx.textAlign = "left"; }
function cover(ctx, v, x, y, w, h) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = "#1b0a0c"; ctx.fillRect(x, y, w, h);
  if (v && v.readyState >= 2 && v.videoWidth) { const s = Math.max(w / v.videoWidth, h / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s; ctx.drawImage(v, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); }
  ctx.restore();
}

// Draws graphic `g` ({ kind, data }) at `e` seconds. `d` holds what the studio knows: the logo,
// the programme's name and label, the topic, and each person's picture, name and title.
export function drawGfx(ctx, w, h, g, e, d) {
  const v = h > w, S = v ? w / 1080 : h / 1080, len = GFX[g.kind]?.secs || 0;
  const A = d.person(g.data?.a), B = d.person(g.data?.b);
  ctx.save();
  if (g.kind === "open") {
    const k = inOut(e, 0, 0.5, len, 0.6); stage(ctx, w, h, k);
    ctx.save(); ctx.globalAlpha = k;
    const sweep = ease((e - 0.2) / 1.2); ctx.fillStyle = GOLD; ctx.fillRect(w / 2 - w * 0.4 * sweep, h * 0.62, w * 0.8 * sweep, 6 * S);
    const ls = 0.7 + 0.3 * ease((e - 0.3) / 0.9); logoAt(ctx, d.logo, w / 2, h * (v ? 0.32 : 0.33), 300 * S * ls, ease((e - 0.3) / 0.7));
    const p = ease((e - 1.1) / 0.6); if (d.prog) text(ctx, d.prog, w / 2, h * 0.56 + (1 - p) * 40 * S, (v ? 92 : 96) * S, `rgba(255,255,255,${p})`, 800);
    const q = ease((e - 1.7) / 0.6);
    if (d.label) { ctx.font = `700 ${50 * S}px ${FONT}`; const lw = ctx.measureText(d.label).width + 60 * S; ctx.globalAlpha = k * q; ctx.fillStyle = RED; ctx.fillRect(w / 2 - lw / 2, h * 0.67, lw, 76 * S); text(ctx, d.label, w / 2, h * 0.67 + 40 * S, 50 * S, "#fff"); ctx.globalAlpha = k; }
    const r = ease((e - 2.3) / 0.7); if (d.topic) { ctx.font = `600 ${54 * S}px ${FONT}`; lines(ctx, d.topic, w * 0.8).slice(0, 2).forEach((l, i) => text(ctx, l, w / 2, h * 0.79 + i * 66 * S, 54 * S, `rgba(246,215,122,${r})`, 600)); }
    ctx.restore();
  } else if (g.kind === "vs") {
    const k = inOut(e, 0, 0.4, len, 0.5); stage(ctx, w, h, k);
    ctx.save(); ctx.globalAlpha = k;
    const a = ease((e - 0.1) / 0.7), b = ease((e - 0.3) / 0.7);
    if (!v) {
      const pw = w * 0.42, ph = h * 0.66, y = h * 0.14;
      cover(ctx, A?.video, w * 0.05 - (1 - a) * w * 0.5, y, pw, ph); cover(ctx, B?.video, w * 0.53 + (1 - b) * w * 0.5, y, pw, ph);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.strokeRect(w * 0.05 - (1 - a) * w * 0.5, y, pw, ph); ctx.strokeRect(w * 0.53 + (1 - b) * w * 0.5, y, pw, ph);
      [[A, w * 0.05 - (1 - a) * w * 0.5], [B, w * 0.53 + (1 - b) * w * 0.5]].forEach(([p, x]) => { if (!p) return; ctx.fillStyle = RED; ctx.fillRect(x, y + ph - 120 * S, pw, 120 * S); text(ctx, p.name || "", x + pw / 2, y + ph - 76 * S, 54 * S, "#fff"); if (p.title) text(ctx, p.title, x + pw / 2, y + ph - 30 * S, 34 * S, "#f6d77a", 600); });
    } else {
      const ph = h * 0.34, x = w * 0.06, pw = w * 0.88;
      cover(ctx, A?.video, x - (1 - a) * w, h * 0.12, pw, ph); cover(ctx, B?.video, x + (1 - b) * w, h * 0.54, pw, ph);
      [[A, x - (1 - a) * w, h * 0.12], [B, x + (1 - b) * w, h * 0.54]].forEach(([p, px, py]) => { ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.strokeRect(px, py, pw, ph); if (!p) return; ctx.fillStyle = RED; ctx.fillRect(px, py + ph - 110 * S, pw, 110 * S); text(ctx, p.name || "", px + pw / 2, py + ph - 70 * S, 52 * S, "#fff"); if (p.title) text(ctx, p.title, px + pw / 2, py + ph - 28 * S, 32 * S, "#f6d77a", 600); });
    }
    const c = ease((e - 0.8) / 0.4), r = 120 * S * (0.4 + 0.6 * c) * (1 + 0.06 * Math.sin(e * 6)), cx = w / 2, cy = v ? h * 0.5 : h * 0.47;
    ctx.globalAlpha = k * c; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(cx, cy, r + 10 * S, 0, 7); ctx.fill(); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    text(ctx, "বনাম", cx, cy + 4 * S, 64 * S * (0.4 + 0.6 * c), "#fff", 800);
    if (d.topic) { ctx.globalAlpha = k * ease((e - 1.3) / 0.6); text(ctx, d.topic, w / 2, v ? h * 0.94 : h * 0.9, (v ? 44 : 50) * S, "#fff", 700); }
    ctx.restore();
  } else if (g.kind === "intro" && A) {
    const k = inOut(e, 0, 0.6, len, 0.5), y = v ? h * 0.62 : h * 0.6, x = v ? 36 : 48, full = w - 2 * x;
    ctx.globalAlpha = 1; ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.globalAlpha = k; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = GOLD; ctx.fillRect(x, y, full * ease(e / 0.6) * k, 8 * S);
    const n = ease((e - 0.4) / 0.5) * k; ctx.globalAlpha = n; ctx.fillStyle = RED; ctx.fillRect(x, y + 8 * S, full * 0.72, 130 * S); text(ctx, A.name || "", x + 40 * S, y + 8 * S + 68 * S, 82 * S, "#fff", 800, "left");
    const t2 = ease((e - 0.8) / 0.5) * k; ctx.globalAlpha = t2; if (A.title) { ctx.fillStyle = "#fff"; ctx.fillRect(x, y + 138 * S, full * 0.6, 80 * S); text(ctx, A.title, x + 40 * S, y + 178 * S, 48 * S, "#4a0003", 700, "left"); }
    if (d.logo) { ctx.globalAlpha = t2; const lh = 130 * S, lw = lh * d.logo.naturalWidth / d.logo.naturalHeight; ctx.fillStyle = "#fff"; ctx.fillRect(x + full * 0.72 + 16 * S, y + 8 * S, lw + 20 * S, lh); ctx.drawImage(d.logo, x + full * 0.72 + 26 * S, y + 12 * S, lw, lh - 8 * S); }
  } else if (g.kind === "topic" || g.kind === "breaking") {
    const k = inOut(e, 0, 0.45, len, 0.5), bh = (v ? 360 : 300) * S, y = h / 2 - bh / 2, brk = g.kind === "breaking";
    ctx.globalAlpha = k * 0.55; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = k; const sx = -w + w * ease(e / 0.5);
    ctx.fillStyle = brk ? RED : "#2a0204"; ctx.fillRect(sx, y, w, bh); ctx.fillStyle = GOLD; ctx.fillRect(sx, y, w, 8 * S); ctx.fillRect(sx, y + bh - 8 * S, w, 8 * S);
    const label = brk ? "ব্রেকিং নিউজ" : "এবার আলোচনা";
    if (brk && Math.floor(e * 2.5) % 2 === 0) { ctx.fillStyle = "#fff"; ctx.globalAlpha = k * 0.08; ctx.fillRect(sx, y, w, bh); ctx.globalAlpha = k; }
    text(ctx, label, w / 2 + sx, y + bh * 0.3, (v ? 70 : 64) * S, brk ? "#fff" : GOLD, 800);
    const msg = g.data?.text || d.topic || ""; ctx.font = `700 ${(v ? 56 : 58) * S}px ${FONT}`;
    lines(ctx, msg, w * 0.86).slice(0, 2).forEach((l, i, arr) => text(ctx, l, w / 2 + sx, y + bh * (arr.length > 1 ? 0.6 : 0.68) + i * 66 * S, (v ? 56 : 58) * S, brk ? "#FFD24A" : "#fff"));
  } else if (g.kind === "quote") {
    const k = ease(e / 0.6); stage(ctx, w, h, k); ctx.globalAlpha = k;
    text(ctx, "“", w * (v ? 0.14 : 0.12), h * (v ? 0.24 : 0.24), 300 * S, GOLD, 800);
    ctx.font = `700 ${(v ? 64 : 66) * S}px ${FONT}`; const ls = lines(ctx, g.data?.text || "", w * 0.76).slice(0, 6);
    ls.forEach((l, i) => text(ctx, l, w / 2, h * 0.5 - (ls.length - 1) * 42 * S + i * 84 * S, (v ? 64 : 66) * S, "#fff"));
    const by = A ? `${A.name}${A.title ? `, ${A.title}` : ""}` : (g.data?.by || "");
    if (by) { ctx.fillStyle = GOLD; ctx.fillRect(w / 2 - 60 * S, h * 0.5 + ls.length * 44 * S + 30 * S, 120 * S, 5 * S); text(ctx, by, w / 2, h * 0.5 + ls.length * 44 * S + 90 * S, 44 * S, "#f6d77a", 600); }
    logoAt(ctx, d.logo, w - (v ? 120 : 140) * S, h - (v ? 220 : 150) * S, 130 * S, k);
  } else if (g.kind === "count") {
    const n = Math.max(1, 5 - Math.floor(e)), f = e % 1;
    ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 16 * S; ctx.beginPath(); ctx.arc(w / 2, h / 2, 230 * S, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - f)); ctx.stroke();
    text(ctx, digits(String(n)), w / 2, h / 2 + 10 * S, 300 * S * (1 + 0.12 * (1 - ease(f / 0.3))), "#fff", 800);
  } else if (g.kind === "bumper" || g.kind === "end") {
    const k = ease(e / 0.7); stage(ctx, w, h, k); ctx.globalAlpha = k;
    logoAt(ctx, d.logo, w / 2, h * (v ? 0.33 : 0.34), 320 * S, k);
    const big = g.kind === "end" ? "দেখার জন্য ধন্যবাদ" : "বিরতির পর ফিরছি";
    text(ctx, big, w / 2, h * 0.63 + (1 - ease((e - 0.3) / 0.6)) * 30 * S, (v ? 86 : 92) * S, "#fff", 800);
    if (d.prog) text(ctx, d.prog, w / 2, h * 0.73, 52 * S, "#f6d77a", 600);
    ctx.fillStyle = GOLD; const gw = w * 0.5 * ease((e - 0.4) / 0.8); ctx.fillRect(w / 2 - gw / 2, h * 0.68, gw, 5 * S);
    if (g.kind === "bumper") { const dots = Math.floor(e * 2) % 4; text(ctx, "●".repeat(dots + 1).padEnd(4, "○"), w / 2, h * 0.82, 30 * S, "rgba(255,255,255,.7)", 600); }
  }
  ctx.restore();
}

// The pointers panel: a title on red, the pointers numbered, each new one sliding in.
export function drawPointers(ctx, b, P, t) {
  const S = Math.min(b.w / 640, b.h / 760, 1.3), shown = P.list.slice(0, P.shown);
  ctx.save(); ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.96)"; ctx.fillRect(b.x, b.y, b.w, b.h);
  const hh = 92 * S; ctx.fillStyle = RED; ctx.fillRect(b.x, b.y, b.w, hh); ctx.fillStyle = GOLD; ctx.fillRect(b.x, b.y + hh, b.w, 6 * S);
  text(ctx, P.title || "মূল কথা", b.x + 30 * S, b.y + hh / 2 + 2, 46 * S, "#fff", 800, "left");
  if (P.list.length > 1) text(ctx, `${digits(String(P.shown))}/${digits(String(P.list.length))}`, b.x + b.w - 30 * S, b.y + hh / 2 + 2, 34 * S, "#f6d77a", 700, "right");
  let size = 44 * S, y0 = b.y + hh + 30 * S;
  const measure = s => { ctx.font = `700 ${s}px ${FONT}`; return shown.reduce((n, p) => n + Math.max(1, lines(ctx, p, b.w - 130 * S).length) * s * 1.25 + 30 * S, 0); };
  while (size > 26 * S && measure(size) > b.h - hh - 50 * S) size -= 2;
  shown.forEach((p, i) => {
    const fresh = i === P.shown - 1 ? ease((t - P.at) / 450) : 1, dx = (1 - fresh) * 60 * S;
    ctx.globalAlpha = fresh; ctx.font = `700 ${size}px ${FONT}`; const ls = lines(ctx, p, b.w - 130 * S);
    const r = size * 0.62; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(b.x + 50 * S + dx, y0 + size * 0.62, r, 0, 7); ctx.fill();
    text(ctx, digits(String(i + 1)), b.x + 50 * S + dx, y0 + size * 0.66, size * 0.8, "#3a0003", 800);
    ls.forEach((l, j) => text(ctx, l, b.x + 96 * S + dx, y0 + size * 0.62 + j * size * 1.25, size, "#2a0204", 700, "left"));
    y0 += Math.max(1, ls.length) * size * 1.25 + 30 * S; ctx.globalAlpha = 1;
  });
  if (!shown.length) text(ctx, "…", b.x + b.w / 2, b.y + b.h / 2, 60 * S, "#bbb");
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16); ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke(); ctx.restore();
}
