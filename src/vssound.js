// The Video Studio's sound: the voiceover brought to one even level (each speaker of an interview on
// their own, so a faint phone line is as loud as the studio), a music bed made here from plain tones
// that dips under the voice, and paper, stamp and drum sounds on the cuts. Nothing is a recording of
// anyone's music, so there is nothing to clear.
const SR = 48000, BPM = 104, hz = m => 440 * 2 ** ((m - 69) / 12);
let seed = 5; const rand = () => { seed = seed * 16807 % 2147483647; return seed / 1073741823.5 - 1; };

// Eight bars that loop without a seam.
function bedLoop(ctx) {
  const beat = 60 / BPM, beats = 32, n = Math.round(beat * beats * SR), b = ctx.createBuffer(2, n, SR), L = b.getChannelData(0), R = b.getChannelData(1);
  const add = (t, secs, f, gl, gr) => { const o = Math.round(t * SR), k = Math.round(secs * SR); for (let i = 0; i < k; i++) { const v = f(i / SR), j = (o + i) % n; L[j] += v * gl; R[j] += v * gr; } };
  const sin = (f, t) => Math.sin(6.283185 * f * t), chords = [[38, 62, 65, 69], [34, 62, 65, 70], [43, 62, 67, 70], [33, 61, 64, 69]], arp = [1, 3, 2, 3, 1, 3, 2, 3];
  for (let i = 0; i < beats; i++) {
    const t = i * beat, [root, ...ch] = chords[Math.floor(i / 8) % 4], top = Math.floor(i / 4) % 4 === 3 ? 12 : 0;
    if (i % 8 === 0) for (const m of [...ch.map(q => q - 12), root + 12]) { const f = hz(m), d = 8 * beat + .6; add(t, d, u => (sin(f * 1.003, u) + sin(f * .997, u)) * Math.min(1, u / .7) * Math.min(1, (d - u) / .7), .022, .022); }
    { const f = hz(root); add(t, beat * .95, u => (sin(f, u) + sin(f * 2, u) / 2 + sin(f * 3, u) / 3) * Math.min(1, u * 200) * Math.exp(-u * 2.6), .1, .1); }
    { const g = i % 2 ? .2 : .4; add(t, .35, u => Math.sin(6.283 * (48 * u + 26 * (1 - Math.exp(-u * 28)) / 6)) * Math.exp(-u * 11), g, g); }
    for (let j = 0; j < 2; j++) { const f = hz(ch[arp[(i * 2 + j) % 8] - 1] + top); add(t + j * beat / 2, .5, u => (sin(f, u) * Math.exp(-u * 8) + .35 * sin(f * 3.99, u) * Math.exp(-u * 22)) * Math.min(1, u * 400), j ? .1 : .05, j ? .05 : .1); }
    for (let j = 0; j < 4; j++) { let p = 0; const g = j === 2 ? .05 : .03; add(t + j * beat / 4, .05, u => { const v = rand(), y = v - p; p = v; return y * Math.exp(-u * 80); }, g, g); }
    if (i % 4 === 2) { let p = 0; add(t, .16, u => { p = p * .6 + rand() * .4; return p * Math.exp(-u * 24); }, .2, .2); }
  }
  return b;
}
const FX = {
  paper: [.42, (u, s) => { s.p = (s.p || 0) * .35 + rand() * .65; return (rand() - s.p) * Math.sin(Math.PI * Math.min(1, u / .42)) * (.35 + .65 * Math.abs(Math.sin(u * 61))) * .30; }],
  boom: [1.5, u => Math.sin(6.283 * (36 * u + 22 * (1 - Math.exp(-u * 9)) / 4)) * Math.exp(-u * 2.6) * .55],
  hit: [.5, u => Math.sin(6.283 * (58 * u + 30 * (1 - Math.exp(-u * 30)) / 8)) * Math.exp(-u * 9) * .42],
  stamp: [.35, (u, s) => { s.p = (s.p || 0) * .5 + rand() * .5; return Math.sin(6.283 * (80 * u + 30 * (1 - Math.exp(-u * 30)) / 8)) * Math.exp(-u * 11) * .5 + s.p * Math.exp(-u * 60) * .6; }],
  pop: [.09, u => Math.sin(6.283 * (520 * u + 1560 * u * u)) * Math.exp(-u * 35) * .22]
};

// One channel of a sound file, for the timing (16 kHz is plenty).
export async function decodeAudio(url) {
  const r = await fetch(url); if (!r.ok) throw new Error("The voiceover could not be read.");
  const ctx = new OfflineAudioContext(1, 1, SR), buf = await ctx.decodeAudioData(await r.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000), s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
  return { buffer: buf, mono: (await off.startRendering()).getChannelData(0), rate: 16000, secs: buf.duration };
}
// How loud the voice is, 20 times a second, 0 to 1 (the bars beside whoever is speaking).
export function envelope(mono, rate) { const h = Math.floor(rate / 20), o = []; let m = 1e-6; for (let i = 0; i + h <= mono.length; i += h) { let s = 0; for (let k = i; k < i + h; k++) s += mono[k] ** 2; const v = Math.sqrt(s / h); o.push(v); m = Math.max(m, v); } return o.map(v => +Math.min(1, v / m * 1.3).toFixed(2)); }

// The whole film's sound. voice: decodeAudio(); F: film(); lines: the timed lines.
export async function mixSound(voice, F, lines, { music = true } = {}) {
  const off = new OfflineAudioContext(2, Math.ceil(F.total * SR), SR), out = off.createDynamicsCompressor();
  out.threshold.value = -5; out.ratio.value = 12; out.attack.value = .002; out.release.value = .12; out.knee.value = 3;
  // (the browser's limiter lifts what it holds down: brought back to about -15 LUFS, as phones and the apps expect)
  const trim = off.createGain(); trim.gain.value = .66; out.connect(trim).connect(off.destination);
  // Each speaker's own level, measured on their own lines, brought to the same loudness.
  const rms = {}; for (const l of lines) { const a = Math.floor(l.s * voice.rate), b = Math.floor(l.e * voice.rate), q = rms[l.who || ""] ||= [0, 0]; for (let i = a; i < b && i < voice.mono.length; i += 3) { const v = voice.mono[i] ** 2; if (v > 1e-6) { q[0] += v; q[1]++; } } }
  const level = w => { const q = rms[w || ""]; return q?.[1] ? Math.min(14, .15 / Math.sqrt(q[0] / q[1])) : 1; };
  const src = off.createBufferSource(); src.buffer = voice.buffer; const hp = off.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 75; const vg = off.createGain(), vc = off.createDynamicsCompressor(); vc.threshold.value = -20; vc.ratio.value = 2.6; vc.attack.value = .006; vc.release.value = .16;
  vg.gain.value = level(lines[0]?.who); lines.forEach((l, i) => { if (i && l.who !== lines[i - 1].who) { vg.gain.setTargetAtTime(level(l.who), Math.max(0, l.s - .06), .02); } });
  src.connect(hp).connect(vg).connect(vc).connect(out); src.start(0);
  if (music) {
    const m = off.createBufferSource(); m.buffer = bedLoop(off); m.loop = true; const g = off.createGain(), G = g.gain; G.setValueAtTime(.30, 0);
    lines.forEach((l, i) => { const nx = lines[i + 1]?.s ?? F.talk + 9; if (!i || l.s - lines[i - 1].e > .7) G.setTargetAtTime(.27, Math.max(0, l.s - .15), .08); if (nx - l.e > .7) G.setTargetAtTime(.55, l.e + .1, .2); });
    G.setTargetAtTime(0, Math.max(0, F.total - 1.5), .4); m.connect(g).connect(out); m.start(0);
    const made = {}; for (const [t, k] of F.hits) { const [d, f] = FX[k] || FX.pop, b = made[k] ||= (() => { const q = off.createBuffer(1, Math.ceil(d * SR), SR), a = q.getChannelData(0), s = {}; for (let i = 0; i < a.length; i++) a[i] = f(i / SR, s) * Math.min(1, (a.length - i) / 400); return q; })(); if (t >= F.total) continue; const n = off.createBufferSource(), v = off.createGain(); v.gain.value = .6; n.buffer = b; n.connect(v).connect(out); n.start(Math.max(0, t)); }
  }
  return off.startRendering();
}
