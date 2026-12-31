// Rashtrix TV in 3D (src/engine.js). Two things, both drawn with three.js and loaded only when a
// screen first needs them:
//   - the 3D set: a perspective floor of light running to the horizon, a turning wireframe globe,
//     tilted rings, swinging beams, dust in the light and the odd streak, with a slow camera move.
//     It is drawn as light on black and laid inside each full-screen graphic, above the graphic's
//     own backdrop and under its words, so the backdrop takes on depth without anything covering
//     the text;
//   - the 3D transitions: the logo band wipe and the turning blinds from the recording studio
//     (src/rec3d.js), and the same blinds in front of breaking news.
// Neither runs in the light player (phones), and both give way to the flat versions when the
// browser cannot draw WebGL.
import * as THREE from "three";

// The colours of the set for each graphic: red and gold for the bulletin and breaking news, blue
// and gold for the headlines and the stories.
const THEMES = {
  red: { a: 0xd4a017, b: 0xff2a2a, glow: 0x7a0608 },
  blue: { a: 0x3f9bff, b: 0xd4a017, glow: 0x0b2a66 },
};
const THEME_OF = { bulletin: "red", breaking: "red", slate: "red", standby: "red", promo: "red", heads: "blue", headlines: "blue", seg: "blue", avo: "blue", explainer: "blue", weather: "blue", market: "blue", poll: "blue", results: "blue" };
export const themeOf = sc => !sc || sc.ad || sc.graphic?.kind === "ads" ? null : THEME_OF[sc.graphic?.kind] || (sc.full ? "blue" : null);

// A soft round dot, for the dust and the globe's points.
function dotTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
// A beam of light: bright at the top, fading down and to its edges.
function beamTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256; const x = c.getContext("2d");
  const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, "rgba(255,255,255,.9)"); v.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = v; x.fillRect(0, 0, 64, 256);
  x.globalCompositeOperation = "destination-in"; const hz = x.createLinearGradient(0, 0, 64, 0); hz.addColorStop(0, "rgba(0,0,0,0)"); hz.addColorStop(0.5, "rgba(0,0,0,1)"); hz.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = hz; x.fillRect(0, 0, 64, 256); return new THREE.CanvasTexture(c);
}

function buildSet(R, w, h) {
  const v = h > w, s = new THREE.Scene(); s.fog = new THREE.Fog(0x000000, 14, 62);
  const cam = new THREE.PerspectiveCamera(v ? 62 : 42, w / h, 0.1, 200);
  const bin = [], own = x => { bin.push(x); return x; };
  const add = (m, mat) => { s.add(m); return m; };
  const lineMat = o => own(new THREE.LineBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true, ...o }));
  const dot = own(dotTexture()), beamTex = own(beamTexture());

  // The floor: lines running to the horizon, and cross lines that travel towards the camera.
  const floor = new THREE.Group(); floor.position.y = -3.4; s.add(floor);
  const runs = [], cross = [];
  for (let i = -24; i <= 24; i++) runs.push(i * 1.6, 0, 8, i * 1.6, 0, -70);
  for (let z = 0; z < 48; z++) cross.push(-40, 0, -z * 1.6, 40, 0, -z * 1.6);
  const geo = a => { const g = own(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); return g; };
  const runMat = lineMat({ opacity: 0.85 }), crossMat = lineMat({ opacity: 0.6 });
  floor.add(new THREE.LineSegments(geo(runs), runMat));
  const crossLines = new THREE.LineSegments(geo(cross), crossMat); floor.add(crossLines);
  // (a glow where the floor meets the horizon)
  const glowTex = own((() => { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"); const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(255,255,255,.85)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 128); return new THREE.CanvasTexture(c); })());
  const glowMat = own(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.75 }));
  const glow = add(new THREE.Mesh(own(new THREE.PlaneGeometry(120, 30)), glowMat)); glow.position.set(0, -3.4 + 15 * 0.02, -60);

  // The globe: a wireframe sphere with points at its corners, and rings around it.
  const globe = new THREE.Group(); globe.position.set(v ? 0 : 15, v ? 7 : 1.2, -20); s.add(globe);
  const ico = own(new THREE.IcosahedronGeometry(6, 3));
  const globeMat = lineMat({ opacity: 0.55, fog: false }); globe.add(new THREE.LineSegments(own(new THREE.WireframeGeometry(ico)), globeMat));
  const ptsMat = own(new THREE.PointsMaterial({ size: 0.32, map: dot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
  globe.add(new THREE.Points(ico, ptsMat));
  const ringMats = [], rings = [9, 11.2, 13.6].map((r, i) => {
    const pts = []; for (let k = 0; k <= 160; k++) { const a = k / 160 * Math.PI * 2; pts.push(Math.cos(a) * r, Math.sin(a) * r, 0); }
    const m = lineMat({ opacity: [0.8, 0.5, 0.38][i], fog: false }); ringMats.push(m);
    const l = new THREE.Line(geo(pts), m); l.rotation.set(1.15 + i * 0.18, 0.25 * i, 0); globe.add(l); return l;
  });

  // Beams from the lighting rig above.
  const beamMats = [], beams = [-12, -5, 5, 12].map((x, i) => {
    const m = own(new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.16, fog: false }));
    beamMats.push(m); const b = new THREE.Mesh(own(new THREE.PlaneGeometry(5, 22)), m);
    b.geometry.translate(0, -11, 0); b.position.set(x, 10.5, -18 - (i % 2) * 6); s.add(b); return b;
  });

  // Dust in the light.
  const N = 520, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { dp[i * 3] = (Math.random() - 0.5) * 50; dp[i * 3 + 1] = (Math.random() - 0.5) * 22; dp[i * 3 + 2] = -Math.random() * 50 + 6; }
  const dustGeo = own(new THREE.BufferGeometry()); dustGeo.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  const dustMat = own(new THREE.PointsMaterial({ size: 0.12, map: dot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 }));
  s.add(new THREE.Points(dustGeo, dustMat));

  // Streaks that fly across now and then.
  const streakTex = own((() => { const c = document.createElement("canvas"); c.width = 256; c.height = 8; const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.7, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 8); return new THREE.CanvasTexture(c); })());
  const streakMats = [], streaks = [0, 1, 2].map(i => { const m = own(new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false })); streakMats.push(m); const p = new THREE.Mesh(own(new THREE.PlaneGeometry(14, 0.09)), m); p.position.set(0, [-1.8, 2.6, 5.2][i], -8 - i * 4); s.add(p); return p; });

  let theme = "";
  const paint = name => {
    if (name === theme) return; theme = name; const T = THEMES[name] || THEMES.blue;
    runMat.color.set(T.a); crossMat.color.set(T.b); glowMat.color.set(T.glow).lerp(new THREE.Color(T.b), 0.35);
    globeMat.color.set(T.a); ptsMat.color.set(T.a); ringMats.forEach((m, i) => m.color.set(i === 1 ? T.b : T.a));
    beamMats.forEach(m => m.color.set(0xffffff).lerp(new THREE.Color(T.a), 0.35)); dustMat.color.set(0xffffff).lerp(new THREE.Color(T.a), 0.4);
    streakMats.forEach((m, i) => m.color.set(i === 1 ? T.a : T.b));
  };

  return {
    paint,
    step(t) {
      crossLines.position.z = (t * 2.2) % 1.6;
      globe.rotation.y = t * 0.12; globe.children[0].rotation.x = Math.sin(t * 0.05) * 0.2;
      rings.forEach((r, i) => { r.rotation.z = t * (0.18 - i * 0.07); });
      beams.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.32 + i * 1.7) * 0.28; beamMats[i].opacity = 0.2 + 0.08 * Math.sin(t * 0.8 + i); });
      for (let i = 0; i < N; i++) { let y = dp[i * 3 + 1] + 0.006 + 0.004 * Math.sin(i); if (y > 11) y = -11; dp[i * 3 + 1] = y; }
      dustGeo.attributes.position.needsUpdate = true;
      streaks.forEach((p, i) => { const q = ((t + i * 2.9) % 7.5) / 1.4; p.position.x = -26 + q * 52; streakMats[i].opacity = q < 1 ? Math.sin(Math.PI * q) * 0.8 : 0; });
      cam.position.set(Math.sin(t * 0.06) * 2.4, 0.6 + Math.sin(t * 0.085) * 0.5, 15 + Math.sin(t * 0.045) * 1.2);
      cam.lookAt(Math.sin(t * 0.03) * 1.2, 0, -12);
      R.render(s, cam);
    },
    dispose() { bin.forEach(x => x.dispose?.()); },
  };
}

// mountTV3D(stage, { W, H, scale }) → { scene(sc, box), sting(kind, cutMs) | null, ready, destroy() }
export function mountTV3D(stage, { W, H, scale = 1 } = {}) {
  const cv = document.createElement("canvas"); cv.className = "tvp-3dset";
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  let R;
  try {
    R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: "high-performance" });
    if (!R.getContext()) return null;
  } catch { return null; }
  R.setPixelRatio(1); R.setSize(cv.width, cv.height, false); R.setClearColor(0x000000, 0);
  const set = buildSet(R, cv.width, cv.height);
  let want = null, host = null, raf = 0, last = 0, t0 = performance.now(), alive = true;

  // The canvas goes inside the graphic's own root, first, so the graphic's backdrop is under it
  // (and blends with it: the light is added, the black leaves the backdrop as it was) and its
  // words and panels are over it.
  // (the element that paints the backdrop: the outermost full-size one with a background of its own)
  let seen = null, target = null, checked = 0;
  const painter = box => {
    const walk = (el, depth) => {
      for (const c of el.children) {
        if (c === cv || c.offsetWidth < W * 0.8 || c.offsetHeight < H * 0.8 || c.tagName === "IMG" || c.tagName === "VIDEO" || c.tagName === "CANVAS") continue;
        const cs = getComputedStyle(c);
        // (not a layer that only shows for a moment over the words, like a flash)
        if (+cs.opacity < 0.05 || cs.visibility === "hidden" || cs.animationName.includes("flash")) continue;
        // (a plain base colour gives way to a backdrop drawn inside it, as in breaking news)
        if (cs.backgroundImage !== "none") return c;
        if (!/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) return (depth < 4 && walk(c, depth + 1)) || c;
        const r = depth < 4 && walk(c, depth + 1); if (r) return r;
      }
      return null;
    };
    return walk(box, 0) || box;
  };
  const place = () => {
    const box = host?.isConnected ? host : null; if (!box) { cv.remove(); return; }
    // (looked for again when the graphic moves to its next part, and every two seconds)
    const now = performance.now();
    if (seen !== box.firstElementChild || !target?.isConnected || now - checked > 2000) { seen = box.firstElementChild; checked = now; target = painter(box); }
    if (cv.parentNode !== target || target.firstChild !== cv) target.prepend(cv);
  };
  const loop = now => {
    raf = 0; if (!alive || !want) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 32) return; last = now;
    place(); if (!cv.isConnected) return;
    set.step((now - t0) / 1000);
  };

  // Rec3d (the transitions), loaded the first time one is wanted and then kept.
  let G3 = null, G3p = null;
  const load3 = () => G3p ||= import("./rec3d.js").then(m => { G3 = m.create(); }).catch(() => { G3 = null; });

  return {
    get ready() { return !!G3; },
    preload: load3,
    // The scene on air and the box it is drawn in: the set runs behind full-screen graphics.
    scene(sc, box) {
      const th = themeOf(sc); want = th; host = box || null;
      if (!th) { cv.remove(); if (raf) cancelAnimationFrame(raf); raf = 0; return; }
      set.paint(th); place(); if (!raf) raf = requestAnimationFrame(loop);
    },
    // A 3D transition over the whole picture. Returns false (and draws nothing) until the 3D
    // graphics have loaded; `onCut` runs when the picture is fully covered.
    sting(kind, onCut, d = {}) {
      if (!G3) { load3(); return false; }
      const o = document.createElement("canvas"); o.className = "tvp-st3d"; o.width = W; o.height = H; stage.append(o);
      const x = o.getContext("2d"), g = { kind, at: performance.now(), data: {} }, len = kind === "wipe" ? 1.65 : 1.7, cut = kind === "wipe" ? 0.72 : 0.8;
      // (the scene is built by a first draw, before its clock starts, so a slow build never
      // skips the start of the move)
      try { G3.draw(x, W, H, g, 0, d, null, len); } catch { o.remove(); return false; }
      x.clearRect(0, 0, W, H); g.at = performance.now();
      let cutDone = false;
      const step = () => {
        if (!alive) return o.remove();
        const e = (performance.now() - g.at) / 1000; o.dataset.e = e.toFixed(2);
        if (!cutDone && e >= cut) { cutDone = true; try { onCut?.(); } catch { /* none */ } }
        if (e > len + 0.05) { G3.end(); o.remove(); return; }
        x.clearRect(0, 0, W, H); G3.draw(x, W, H, g, e, d, null, len);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      return true;
    },
    destroy() { alive = false; if (raf) cancelAnimationFrame(raf); cv.remove(); set.dispose(); R.dispose(); },
  };
}
