// The recording studio's sound (src/recstudio.js): stinger effects for each graphic and news music
// beds, all made here with Web Audio (nothing is downloaded, so it is all our own). Everything goes
// into `out`, which the studio mixes into the recording.
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

// The beds: a chord for each bar (as MIDI roots and their notes), the tempo, and what plays.
const BEDS = {
  tense: { name: "Headlines (driving)", bpm: 124, kick: true, arp: true, chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]] },
  calm: { name: "Discussion (calm)", bpm: 92, kick: false, arp: true, chords: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]] },
  pulse: { name: "Breaking (tension)", bpm: 132, kick: true, arp: false, chords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [49, 52, 57]] },
};
export const BED_NAMES = Object.fromEntries(Object.entries(BEDS).map(([k, b]) => [k, b.name]));

export function mountSfx(ac, out) {
  const fxBus = ac.createGain(), bedBus = ac.createGain(), duckG = ac.createGain();
  fxBus.gain.value = 0.8; bedBus.gain.value = 0.25;
  // (one shared hall reverb, so everything sits in the same room)
  const verb = ac.createConvolver(), verbG = ac.createGain(); verbG.gain.value = 0.35;
  { const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); } verb.buffer = ir; }
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
  fxBus.connect(comp); bedBus.connect(duckG); duckG.connect(comp); verb.connect(verbG); verbG.connect(comp); comp.connect(out);
  const noise = (() => { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  let live = [];   // the effect nodes of the graphic on screen, to stop them when it is taken off
  const keep = n => { live.push(n); n.onended = () => { live = live.filter(x => x !== n); }; return n; };
  const env = (g, t, a, peak, d, end = 0.0001) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); };
  const route = (node, dry = 1, wet = 0.4, pan = 0, dest = fxBus) => { const p = ac.createStereoPanner(); p.pan.value = pan; node.connect(p); const g = ac.createGain(); g.gain.value = dry; p.connect(g); g.connect(dest); if (wet) { const w = ac.createGain(); w.gain.value = wet; p.connect(w); w.connect(verb); } return p; };
  const src = (t, dur) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; keep(s); s.start(t); s.stop(t + dur + 0.1); return s; };
  const osc = (type, f, t, dur) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); keep(o); o.start(t); o.stop(t + dur + 0.1); return o; };

  /* ---------- the effects ---------- */
  const FX = {
    // (air rushing past: noise through a sweeping band, panned across)
    whoosh(t, dur = 0.7, vol = 0.6, from = -0.8, to = 0.8, up = true) {
      const n = src(t, dur), bp = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
      bp.type = "bandpass"; bp.Q.value = 1.4; bp.frequency.setValueAtTime(up ? 300 : 4000, t); bp.frequency.exponentialRampToValueAtTime(up ? 5000 : 250, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(to, t + dur);
      n.connect(bp); bp.connect(g); g.connect(p); p.connect(fxBus); const w = ac.createGain(); w.gain.value = 0.3; p.connect(w); w.connect(verb);
    },
    // (a deep hit: a falling sine and a burst of noise)
    impact(t, vol = 1, low = 110) {
      const o = osc("sine", low, t, 1.6), g = ac.createGain(); o.frequency.exponentialRampToValueAtTime(32, t + 0.6); env(g, t, 0.005, vol, 1.5); o.connect(g); route(g, 1, 0.25);
      const n = src(t, 0.4), lp = ac.createBiquadFilter(), ng = ac.createGain(); lp.type = "lowpass"; lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(200, t + 0.35); env(ng, t, 0.002, vol * 0.7, 0.35); n.connect(lp); lp.connect(ng); route(ng, 1, 0.5);
    },
    // (a rising build: detuned saws opening up, with hiss)
    riser(t, dur = 1.6, vol = 0.25) {
      const lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = "lowpass"; lp.Q.value = 6; lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(6000, t + dur);
      for (const d of [-9, 0, 9]) { const o = osc("sawtooth", 110, t, dur); o.detune.value = d; o.frequency.exponentialRampToValueAtTime(440, t + dur); o.connect(lp); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08); lp.connect(g); route(g, 1, 0.35);
      const n = src(t, dur), hp = ac.createBiquadFilter(), ng = ac.createGain(); hp.type = "highpass"; hp.frequency.setValueAtTime(2000, t); hp.frequency.exponentialRampToValueAtTime(9000, t + dur); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(vol * 0.6, t + dur); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05); n.connect(hp); hp.connect(ng); route(ng, 1, 0.3);
    },
    // (a brass-like stab: a chord of saws, its filter closing)
    stab(t, notes, vol = 0.22, dur = 1.1) {
      const lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = "lowpass"; lp.Q.value = 2; lp.frequency.setValueAtTime(4500, t); lp.frequency.exponentialRampToValueAtTime(500, t + dur * 0.7);
      for (const n of notes) for (const d of [-7, 7]) { const o = osc("sawtooth", midi(n), t, dur); o.detune.value = d; o.connect(lp); }
      env(g, t, 0.01, vol, dur); lp.connect(g); route(g, 1, 0.55);
    },
    // (a bright shimmer: bells climbing)
    shimmer(t, vol = 0.12, root = 81) {
      [0, 4, 7, 12, 16].forEach((s, i) => { const tt = t + i * 0.06, o = osc("sine", midi(root + s), tt, 1.6), o2 = osc("sine", midi(root + s) * 2.01, tt, 1.6), g = ac.createGain(); env(g, tt, 0.005, vol, 1.5); o.connect(g); o2.connect(g); route(g, 0.7, 0.9, (i - 2) * 0.3); });
    },
    // (a metal clash: inharmonic partials and a crack)
    clash(t, vol = 0.35) {
      [1, 2.76, 5.4, 8.93].forEach((r, i) => { const o = osc("sine", 420 * r, t, 1.4), g = ac.createGain(); env(g, t, 0.002, vol / (i + 1), 1.2); o.connect(g); route(g, 1, 0.7); });
      const n = src(t, 0.15), hp = ac.createBiquadFilter(), g = ac.createGain(); hp.type = "highpass"; hp.frequency.value = 3000; env(g, t, 0.001, vol, 0.12); n.connect(hp); hp.connect(g); route(g, 1, 0.4);
    },
    blip(t, f = 1200, vol = 0.12) { const o = osc("triangle", f, t, 0.12), g = ac.createGain(); env(g, t, 0.003, vol, 0.1); o.connect(g); route(g, 1, 0.5); },
    tick(t, vol = 0.25, f = 1400) { const o = osc("square", f, t, 0.05), g = ac.createGain(); env(g, t, 0.001, vol, 0.04); const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 4000; o.connect(lp); lp.connect(g); route(g, 1, 0.2); },
    // (a low swell of strings, for quotes and the end)
    pad(t, notes, dur = 4, vol = 0.08) {
      const lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = "lowpass"; lp.frequency.value = 1800;
      for (const n of notes) for (const d of [-12, 12]) { const o = osc("sawtooth", midi(n), t, dur); o.detune.value = d; o.connect(lp); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); lp.connect(g); route(g, 0.8, 0.8);
    },
    // (a fast swirl, for the spinning coin)
    swirl(t, dur = 1.6, vol = 0.25) {
      const n = src(t, dur), bp = ac.createBiquadFilter(), g = ac.createGain(), lfo = osc("sine", 9, t, dur), lg = ac.createGain(); bp.type = "bandpass"; bp.Q.value = 5; bp.frequency.value = 1800; lg.gain.value = 1200; lfo.frequency.exponentialRampToValueAtTime(1.5, t + dur); lfo.connect(lg); lg.connect(bp.frequency);
      env(g, t, 0.05, vol, dur - 0.05); n.connect(bp); bp.connect(g); route(g, 1, 0.4);
    },
  };

  // What each graphic sounds like, timed to its animation (seconds from when it comes up).
  const SCORE = {
    open(t, d) {
      FX.riser(t, 2.25, 0.2); for (let i = 0; i < 6; i++) FX.whoosh(t + 0.3 + i * 0.3, 0.45, 0.32, i % 2 ? 0.7 : -0.7, i % 2 ? -0.7 : 0.7);
      FX.impact(t + 2.3, 0.9); FX.stab(t + 2.3, [57, 64, 69, 72], 0.18);
      const n = Math.max(1, Math.min(5, d?.people?.length || 1)); for (let i = 0; i < n; i++) { FX.whoosh(t + 2.35 + i * 0.18, 0.4, 0.3, -0.6 + i * 0.3, 0.6 - i * 0.3); FX.blip(t + 2.7 + i * 0.18, 700 + i * 140, 0.08); }
      FX.pad(t + 2.3, [45, 52, 57], 2.4, 0.06); FX.whoosh(t + 4.3, 0.35, 0.5, 0, 0, true);
      FX.impact(t + 4.62, 1.1, 90); FX.clash(t + 4.62, 0.2); FX.stab(t + 4.62, [53, 60, 65, 69], 0.24, 1.4); FX.shimmer(t + 5.2, 0.07);
      FX.riser(t + 5.6, 1.05, 0.22); FX.whoosh(t + 6.3, 0.4, 0.5);
      FX.impact(t + 6.7, 1.2, 100); FX.stab(t + 6.7, [45, 52, 57, 60, 64], 0.26, 1.8); FX.shimmer(t + 7.0, 0.1);
      [0, 1].forEach(b => FX.stab(t + 7.9 + b * 0.62, [[57, 64, 69], [55, 62, 67]][b], 0.1, 0.6)); FX.pad(t + 7.4, [45, 52, 57, 64], 2.6, 0.07); FX.impact(t + 9.15, 0.8); FX.stab(t + 9.15, [57, 64, 69, 76], 0.16, 1.2); },
    wipe(t) { FX.whoosh(t, 0.7, 0.75, 1, -0.2, true); FX.impact(t + 0.68, 0.9); FX.stab(t + 0.68, [57, 64, 69, 72], 0.17, 0.7); FX.shimmer(t + 0.7, 0.05); FX.whoosh(t + 0.8, 0.75, 0.55, -0.2, -1, false); },
    stinger(t) { FX.whoosh(t, 0.75, 0.7, -1, 0.2); FX.impact(t + 0.72, 0.9); FX.stab(t + 0.72, [55, 62, 67, 71], 0.18, 0.8); FX.whoosh(t + 0.8, 0.8, 0.5, 0.2, 1, false); },
    breaking(t) { FX.impact(t, 0.8, 140); FX.whoosh(t, 0.4, 0.4); FX.riser(t + 0.1, 0.62, 0.25); FX.impact(t + 0.72, 1.1, 90); FX.clash(t + 0.72, 0.25); FX.stab(t + 0.72, [50, 57, 62, 65], 0.24, 1.2);
      [1.05, 1.35, 1.65].forEach((d, i) => { FX.stab(t + d, [38 + (i === 2 ? 1 : 0), 50 + (i === 2 ? 1 : 0)], 0.3, 0.32); FX.impact(t + d, 0.45, 70); }); FX.whoosh(t + 1.95, 0.6, 0.55, 0, 0, false); FX.impact(t + 2.45, 0.6); FX.blip(t + 2.5, 1600); },
    intro(t) { FX.whoosh(t, 0.5, 0.4, -0.8, 0); FX.shimmer(t + 0.3, 0.08, 76); },
    topic(t) { FX.whoosh(t, 0.6, 0.45, -0.8, 0.2); FX.impact(t + 0.45, 0.35); FX.stab(t + 0.45, [57, 64, 69], 0.1); FX.shimmer(t + 0.55, 0.07); },
    vs(t) { FX.whoosh(t + 0.05, 0.6, 0.5, -1, -0.2); FX.whoosh(t + 0.25, 0.6, 0.5, 1, 0.2); FX.clash(t + 0.8); FX.impact(t + 0.8, 0.9); FX.swirl(t + 0.8, 1.7); FX.stab(t + 1.4, [50, 57, 62, 65], 0.18); FX.impact(t + 2.45, 0.5); },
    wall(t, d) { const n = Math.max(1, d?.people?.length || 3); for (let i = 0; i < n; i++) FX.whoosh(t + 0.15 + i * 0.14, 0.55, 0.3, -0.8 + i * 0.4, -0.4 + i * 0.4); FX.impact(t + 0.95, 0.5); FX.stab(t + 0.95, [57, 64, 69], 0.12); FX.pad(t + 1, [45, 52, 57], 6, 0.05); },
    globe(t) { FX.whoosh(t, 1.4, 0.5, 0, 0, false); FX.impact(t + 0.3, 0.6, 80); FX.shimmer(t + 1.2, 0.07, 74); for (let i = 0; i < 8; i++) FX.blip(t + 1.6 + i * 0.18, 900 + i * 110, 0.1); FX.pad(t + 0.5, [50, 57, 62], 7, 0.05); },
    chart(t, d) { FX.whoosh(t, 0.6, 0.4); const n = Math.max(1, d?.chart?.rows?.length || 5); for (let i = 0; i < n; i++) FX.blip(t + 0.6 + i * 0.12, 600 + i * 120, 0.12); FX.impact(t + 0.75 + n * 0.12 + 0.6, 0.4); FX.stab(t + 0.75 + n * 0.12 + 0.6, [57, 64, 69, 72], 0.1); },
    quote(t) { FX.whoosh(t, 0.6, 0.3); FX.pad(t + 0.2, [48, 55, 60, 64], 5, 0.06); FX.shimmer(t + 0.4, 0.05, 72); },
    count(t) { for (let i = 0; i < 5; i++) { FX.tick(t + i, 0.28, i === 4 ? 1800 : 1200); FX.blip(t + i, i === 4 ? 1760 : 880, 0.1); } FX.impact(t + 4.95, 0.6); },
    bumper(t) { FX.whoosh(t, 0.7, 0.5); FX.impact(t + 0.5, 0.7); FX.stab(t + 0.5, [48, 55, 60, 64], 0.14); },
    end(t) { FX.whoosh(t, 0.8, 0.5); FX.impact(t + 0.6, 0.8); FX.stab(t + 0.6, [45, 52, 57, 60, 64], 0.16, 1.6); FX.shimmer(t + 0.9, 0.08); },
  };

  /* ---------- the music beds ---------- */
  const bed = { on: "", step: 0, next: 0, timer: 0, nodes: [] };
  const bnode = n => { bed.nodes.push(n); n.onended = () => { bed.nodes = bed.nodes.filter(x => x !== n); }; return n; };
  const note = (type, f, t, dur, vol, cutoff, dest = bedBus, wet = 0.25) => { const o = bnode(ac.createOscillator()), lp = ac.createBiquadFilter(), g = ac.createGain(); o.type = type; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = cutoff; o.connect(lp); lp.connect(g); env(g, t, 0.005, vol, dur); g.connect(dest); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); } o.start(t); o.stop(t + dur + 0.05); };
  const drum = (t, kind) => {
    if (kind === "kick") { const o = bnode(ac.createOscillator()), g = ac.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); env(g, t, 0.002, 0.7, 0.28); o.connect(g); g.connect(bedBus); o.start(t); o.stop(t + 0.35); }
    else { const s = bnode(ac.createBufferSource()), hp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; hp.type = "highpass"; hp.frequency.value = kind === "hat" ? 8000 : 1500; env(g, t, 0.001, kind === "hat" ? 0.12 : 0.3, kind === "hat" ? 0.04 : 0.15); s.connect(hp); hp.connect(g); g.connect(bedBus); if (kind !== "hat") { const w = ac.createGain(); w.gain.value = 0.4; g.connect(w); w.connect(verb); } s.start(t); s.stop(t + 0.2); }
  };
  function schedule() {
    const B = BEDS[bed.on]; if (!B) return; const sx = 60 / B.bpm / 4;
    while (bed.next < ac.currentTime + 0.3) {
      const t = bed.next, st = bed.step % 16, bar = Math.floor(bed.step / 16) % 4, ch = B.chords[bar];
      if (B.kick && st % 4 === 0) drum(t, "kick");
      if (st % 2 === 0) drum(t, "hat");
      if (B.kick && (st === 4 || st === 12)) drum(t, "snare");
      note("sawtooth", midi(ch[0] - 12), t, sx * 0.9, B.kick ? 0.16 : 0.1, 420);                        // (the bass, on every sixteenth)
      if (B.arp) note("square", midi(ch[st % 3] + 12 + (st % 6 > 2 ? 12 : 0)), t, sx * 0.8, 0.035, 2600, bedBus, 0.5);   // (the arpeggio)
      if (st === 0) { for (const n of ch) for (const d of [-8, 8]) { const o = bnode(ac.createOscillator()), lp = ac.createBiquadFilter(), g = ac.createGain(); o.type = "sawtooth"; o.frequency.value = midi(n); o.detune.value = d; lp.type = "lowpass"; lp.frequency.value = 1200; o.connect(lp); lp.connect(g); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.025, t + sx * 4); g.gain.exponentialRampToValueAtTime(0.0001, t + sx * 16); g.connect(bedBus); const w = ac.createGain(); w.gain.value = 0.6; g.connect(w); w.connect(verb); o.start(t); o.stop(t + sx * 16 + 0.05); } }
      bed.step++; bed.next += sx;
    }
  }
  const startBed = kind => { if (!BEDS[kind]) return stopBed(); if (bed.on === kind) return; stopBed(true); bed.on = kind; bed.step = 0; bed.next = ac.currentTime + 0.05; bedBus.gain.cancelScheduledValues(ac.currentTime); bedBus.gain.setTargetAtTime(bed.vol ?? 0.25, ac.currentTime, 0.3); schedule(); bed.timer = setInterval(schedule, 100); };
  function stopBed(quick) { clearInterval(bed.timer); bed.on = ""; const now = ac.currentTime; bedBus.gain.cancelScheduledValues(now); bedBus.gain.setTargetAtTime(0.0001, now, quick ? 0.02 : 0.4); const ns = bed.nodes; setTimeout(() => { ns.forEach(n => { try { n.stop(); } catch { /* none */ } }); if (!bed.on) bedBus.gain.value = bed.vol ?? 0.25; }, quick ? 80 : 1600); bed.nodes = []; }

  let duckOn = true, ducked = false;
  return {
    beds: BED_NAMES,
    // Plays graphic `kind`'s sound now; anything still playing from the last graphic stops.
    play(kind, data) { this.stop(); if (!SCORE[kind]) return; ac.resume(); SCORE[kind](ac.currentTime + 0.02, data); },
    stop() { const now = ac.currentTime; live.forEach(n => { try { n.stop(now + 0.15); } catch { /* none */ } }); live = []; },
    bed(kind) { ac.resume(); kind ? startBed(kind) : stopBed(); },
    bedOn: () => bed.on,
    setFx(v) { fxBus.gain.value = v; },
    setBed(v) { bed.vol = v; if (bed.on) bedBus.gain.setTargetAtTime(v, ac.currentTime, 0.1); },
    setDuck(on) { duckOn = on; if (!on) duckG.gain.setTargetAtTime(1, ac.currentTime, 0.2); },
    // (the music dips while someone speaks)
    talk(on) { if (!duckOn || on === ducked) return; ducked = on; duckG.gain.setTargetAtTime(on ? 0.3 : 1, ac.currentTime, on ? 0.08 : 0.6); },
    destroy() { this.stop(); stopBed(true); },
  };
}
