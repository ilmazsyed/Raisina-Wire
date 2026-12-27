// The Video Studio's timing: which word of the script is spoken when.
//
// An uploaded voiceover comes with its script. The script is cut into phrases at its punctuation, the
// voiceover into stretches of speech at its pauses, and the two are matched: each phrase should last
// about as long as its syllables need at the reader's own pace, and a full stop should fall on a pause.
// No speech recognition is used, so the captions are the script's own words, never a guess at them.
// Everything here is plain arithmetic on the sound's loudness: it runs in the browser and in Node.

// How long a word takes to say, in syllables. Bengali and Hindi are counted by their letters (a
// consonant carries its vowel unless a hasanta joins it to the next), Latin script by vowel groups.
export function syllables(word) {
  let n = 0; const w = String(word || "");
  for (let i = 0; i < w.length; i++) {
    const c = w.charCodeAt(i), b = c & ~0x7f, k = c & 0x7f;   // (Bengali 0x0980 and Devanagari 0x0900 share one layout)
    if (b !== 0x0980 && b !== 0x0900) continue;
    if (k >= 0x05 && k <= 0x14) n += 1;                                              // a vowel standing alone
    else if ((k >= 0x15 && k <= 0x39) || (k >= 0x58 && k <= 0x5f)) {                 // a consonant
      let x = w.charCodeAt(i + 1) || 0; if ((x & 0x7f) === 0x3c) x = w.charCodeAt(i + 2) || 0;   // (a nukta between)
      const m = (x & ~0x7f) === b ? x & 0x7f : 0;
      n += m === 0x4d ? 0 : m >= 0x3e && m <= 0x4c ? 1 : .62;
    } else if (k >= 0x66 && k <= 0x6f) n += 1.6;                                     // a digit, read out
  }
  for (const g of w.match(/[A-Za-z]+/g) || []) n += g === g.toUpperCase() && g.length < 6 ? g.length : Math.max(1, (g.toLowerCase().replace(/e$/, "").match(/[aeiouy]+/g) || []).length);
  for (const d of w.match(/[0-9]/g) || []) if (d) n += 1.6;
  return Math.max(n, w.trim() ? .6 : 0);
}

// The script as lines. "Name: words" at the start of a line says who speaks (for an interview);
// notes in brackets and stage directions are not read aloud, so they are left out.
export function parseScript(text) {
  const out = []; let who = "";
  for (let raw of String(text || "").replace(/\r/g, "").split("\n")) {
    raw = raw.replace(/\[[^\]]*\]/g, " ").replace(/^\s*[-•*]\s+/, "").replace(/\s+/g, " ").trim();
    if (!raw || /^\(.*\)$/.test(raw)) continue;
    const m = raw.match(/^([^:।.?!,]{1,40})\s*:\s*(.*)$/u);
    if (m && !/\d$/.test(m[1])) { who = m[1].trim(); raw = m[2].trim(); if (!raw) continue; }
    // (a full stop ends a sentence only before a space, and not after one or two letters: "3.5", "Dr. Roy")
    for (const s of raw.split(/(?<=[।?!…]["'”’)]*)\s+|(?<=(?<!(?:^|[^\p{L}])\p{L}{1,2})\.["'”’)]*)\s+/u)) { const t = s.trim(); if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: t, who }); else if (t && out.length) out[out.length - 1].text += t; }
  }
  return out;
}

// Phrases: a sentence cut at its commas and dashes. `end` 2: the sentence ends here, 1: a comma.
function phrases(lines) {
  const out = [];
  lines.forEach((l, li) => {
    const parts = l.text.split(/(?<=[,;—–])\s*/u).filter(p => /[\p{L}\p{N}]/u.test(p));
    parts.forEach((p, i) => { const words = p.trim().split(/\s+/).filter(Boolean).reduce((a, w) => { if (!/[\p{L}\p{N}]/u.test(w) && a.length) a[a.length - 1] += w; else a.push(w); return a; }, []);
      out.push({ line: li, words, w: words.reduce((n, x) => n + syllables(x), 0), end: i === parts.length - 1 ? 2 : 1 }); });
  });
  return out;
}

// The loudness of the sound, 100 times a second, in decibels.
export function loudness(samples, rate) {
  const hop = Math.round(rate / 100), n = Math.floor(samples.length / hop), db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop, e = k + hop; k < e; k++) s += samples[k] * samples[k]; db[i] = 10 * Math.log10(s / hop + 1e-10); }
  return db;
}
// Stretches of speech, cut at pauses of 0.12 s or more. The line between speech and silence is set
// from the recording itself, so a quiet phone line and a loud studio both work.
export function speech(db, minPause = .12) {
  const sorted = Float32Array.from(db).sort(), q = p => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? -100;
  const loud = q(.9), floor = Math.max(q(.03), loud - 60), cut = Math.max(floor + (loud - floor) * .38, loud - 32);
  const seg = []; let a = -1;
  for (let i = 0; i <= db.length; i++) {
    const on = i < db.length && db[i] > cut;
    if (on && a < 0) a = i;
    if (!on && a >= 0) { if (seg.length && a / 100 - seg[seg.length - 1][1] < minPause) seg[seg.length - 1][1] = i / 100; else seg.push([a / 100, i / 100]); a = -1; }
  }
  return seg.filter(([s, e]) => e - s >= .05);
}

// Matches phrases to speech. Returns { cost, at: [[from, to] per phrase, in speech time], used }.
function match(ph, seg, rate, { open = false } = {}) {
  const N = ph.length, M = seg.length;
  const cum = [0]; for (const [s, e] of seg) cum.push(cum[cum.length - 1] + e - s);
  const W = [0]; for (const p of ph) W.push(W[W.length - 1] + p.w);
  const pause = i => i <= 0 || i >= M ? .8 : seg[i][0] - seg[i - 1][1];
  const inside = [0]; for (let i = 1; i < M; i++) inside.push(inside[i - 1] + Math.min(1, pause(i)) ** 2);   // (pauses skipped over)
  const INF = 1e9, best = Array.from({ length: N + 1 }, () => new Float64Array(M + 1).fill(INF)), from = Array.from({ length: N + 1 }, () => new Array(M + 1));
  best[0][0] = 0;
  const RUN = 5;   // (at most this many phrases said in one breath)
  for (let j = 1; j <= N; j++) for (let k = 1; k <= RUN && k <= j; k++) {
    const w = W[j] - W[j - k], need = w / rate;
    let missed = 0; for (let x = j - k; x < j - 1; x++) missed += ph[x].end === 2 ? .7 : .12;   // (a stop with no pause)
    for (let i0 = 0; i0 < M; i0++) {
      if (best[j - k][i0] >= INF) continue;
      for (let i = i0 + 1; i <= M; i++) {
        const d = cum[i] - cum[i0]; if (d > need * 2.6 + 1.2) break;
        const r = (d - need) / Math.sqrt(need * .16 + .05);
        const land = pause(i), stop = ph[j - 1].end === 2 ? Math.max(0, .42 - land) * 1.6 : Math.max(0, .2 - land);
        const c = best[j - k][i0] + r * r * .5 + missed + stop + (inside[i - 1] - inside[i0]) * 1.4;
        if (c < best[j][i]) { best[j][i] = c; from[j][i] = [j - k, i0]; }
      }
    }
  }
  // (open: the script may run on past the end of the voiceover, so the best place to stop is found)
  let J = N; if (open) { let b = INF; for (let j = 1; j <= N; j++) { const v = best[j][M] / Math.max(4, j) + (ph[j - 1].end === 2 ? 0 : .05); if (v < b) { b = v; J = j; } } }
  if (best[J][M] >= INF) return null;
  const at = []; let j = J, i = M;
  while (j > 0) {
    const [pj, pi] = from[j][i], w = W[j] - W[pj]; let t = cum[pi];
    const run = []; for (let x = pj; x < j; x++) { const d = (cum[i] - cum[pi]) * ph[x].w / w; run.push([t, t + d]); t += d; }
    at.unshift(...run); j = pj; i = pi;
  }
  return { cost: best[J][M] / J, at, used: J, cum, ends: best.map((b, n) => (n ? b[M] / n : INF)) };
}

// (Pace is in syllables a second: 3.6 is slow, 6.3 a brisk newsreader, 8.6 very fast.)
// samples: the sound (one channel); lines: parseScript(). Returns
//   { lines: [{ text, who, s, e, words: [[word, from, to]] }], secs, pace, warn, stopsAt }
// stopsAt: the number of lines the voiceover really covers, when it ends before the script does.
// all: the editor says the whole script was read, so no line is left out.
export function alignScript(samples, rate, lines, { all = false } = {}) {
  const secs = samples.length / rate, seg = speech(loudness(samples, rate)), ph = phrases(lines);
  if (!ph.length) throw new Error("The script is empty.");
  if (!seg.length) throw new Error("No speech was found in the voiceover.");
  const talk = seg.reduce((n, [s, e]) => n + e - s, 0), total = ph.reduce((n, p) => n + p.w, 0); let pace = total / talk;
  const out = { secs, warn: "", stopsAt: 0 };
  let m = null;
  const fit = (q, p) => [1, .96, 1.04].map(k => match(q, seg, p * k)).filter(Boolean).sort((x, y) => x.cost - y.cost)[0] || null;
  if (pace < 3.2) out.warn = "long";
  if (pace <= 8.8 || all) m = fit(ph, pace);
  // Does the voiceover stop before the script does? The script is tried up to the end of each of its
  // sentences, at the pace that would then be needed: at the sentence the reader really stopped on,
  // the pauses fall into place and the cost drops well below every other.
  if (!all) {
    let J = 0, low = 1e9;
    for (let r = 3.4; r <= 8.8; r *= 1.06) {
      const { ends } = match(ph, seg, r, { open: true }) || {}; if (!ends) continue; let w = 0;
      ph.forEach((p, i) => { w += p.w; const need = w / talk; if (i < ph.length - 1 && p.end === 2 && Math.abs(need / r - 1) <= .032 && ends[i + 1] < low) { low = ends[i + 1]; J = i + 1; } });
    }
    const cutAt = J && fit(ph.slice(0, J), ph.slice(0, J).reduce((n, p) => n + p.w, 0) / talk);
    if (cutAt && (!m || (cutAt.cost < m.cost * .6 && m.cost - cutAt.cost > .08))) { m = cutAt; pace = ph.slice(0, J).reduce((n, p) => n + p.w, 0) / talk; out.stopsAt = ph[J - 1].line + 1; out.warn = "short"; }
  }
  if (!m) { m = { at: [], used: ph.length, cum: [0] }; for (const [s, e] of seg) m.cum.push(m.cum[m.cum.length - 1] + e - s); let t = 0; for (const p of ph) { const d = p.w / total * talk; m.at.push([t, t + d]); t += d; } out.warn ||= "rough"; }
  // Speech time back to clock time.
  const clock = (t, end) => { let i = 0; while (i < seg.length - 1 && (end ? m.cum[i + 1] < t - 1e-6 : m.cum[i + 1] <= t + 1e-6)) i++; return Math.min(seg[i][1], seg[i][0] + Math.max(0, t - m.cum[i])); };
  out.pace = pace; out.lines = [];
  ph.slice(0, m.used).forEach((p, x) => {
    const [a, b] = m.at[x]; let t = a;
    const words = p.words.map(w => { const d = (b - a) * syllables(w) / p.w, r = [w, +clock(t, false).toFixed(3), +clock(t + d, true).toFixed(3)]; t += d; return r; });
    const last = out.lines[out.lines.length - 1];
    if (last && last.i === p.line) last.words.push(...words); else out.lines.push({ i: p.line, text: lines[p.line].text, who: lines[p.line].who, words });
  });
  for (const l of out.lines) { l.s = l.words[0][1]; l.e = l.words[l.words.length - 1][2]; delete l.i; }
  return out;
}

// Captions: short groups of words, each on screen while it is said.
export function captions(lines, max = 20) {
  const out = [];
  lines.forEach((l, li) => { let c = [], n = 0; const push = () => { if (c.length) out.push({ s: c[0][1], e: c[c.length - 1][2], words: c, line: li, who: l.who }); c = []; n = 0; };
    for (const w of l.words) { if (c.length && (n + w[0].length > max || w[1] - c[c.length - 1][2] > .45)) push(); c.push(w); n += w[0].length + 1; } push(); });
  out.forEach((c, i) => { const x = out[i + 1]; c.until = x ? Math.min(x.s, c.e + .6) : c.e + .8; });
  return out;
}
