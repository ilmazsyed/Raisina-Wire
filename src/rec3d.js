// The recording studio's 3D graphics (src/recstudio.js), drawn with three.js on a WebGL canvas of
// its own and laid over the studio's frame, so they go into the recording like everything else.
// Loaded only when a 3D graphic or the 3D studio is first used. Words are drawn in 2D onto the
// 3D panels, so Bengali keeps its proper shapes. The logo is always the full logo, on a plate.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RED, RED2, GOLD, INK, OFF, MUTED, GFX, ease, inOut, fit, lines, txt, rr, ready } from "./recgfx.js";

const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const LOGO_AR = 480 / 687;

export function create() {
  const make = (w, h) => {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    r.setPixelRatio(1); r.setSize(w, h, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.setClearColor(0x000000, 0);
    return r;
  };
  let R;
  try { R = make(1920, 1080); if (!R.getContext()) return null; } catch { return null; }
  const pm = new THREE.PMREMGenerator(R), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const load = url => { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const logoTex = load("/brand/logo.webp"), mapTex = load("/brand/worldmap-dots.webp");
  const dot = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  let cur = null, bgR = null, bg = null, setPic = null;

  /* ---------- building blocks ---------- */
  function kit() {
    const bin = [], own = x => { bin.push(x); return x; };
    const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); draw(x, w, h); const t = own(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const basic = (map, o = {}) => own(new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: o.depthWrite ?? false, ...o }));
    const plane = (w, h, mat) => new THREE.Mesh(own(new THREE.PlaneGeometry(w, h)), mat);
    const gold = () => own(new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 1, roughness: 0.22 }));
    const red = () => own(new THREE.MeshPhysicalMaterial({ color: 0xaa0404, metalness: 0.25, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }));
    const scene = () => { const s = new THREE.Scene(); s.environment = env; return s; };
    // (a studio-dark backdrop: a radial gradient)
    const backdrop = (top = "#16233f", bot = "#04060b", plain = false) => tex(960, 540, (x, w, h) => {
      if (setPic && !plain) { x.filter = "blur(6px) brightness(.5)"; x.drawImage(setPic, -20, -20, w + 40, h + 40); x.filter = "none"; const g = x.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7); g.addColorStop(0, "rgba(0,0,0,.1)"); g.addColorStop(1, "rgba(0,0,0,.6)"); x.fillStyle = g; x.fillRect(0, 0, w, h); return; }
      const g = x.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.45, w * 0.75); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    // (the full logo on a plate with a gold edge)
    const logo = h => {
      const g = new THREE.Group(), w = h * LOGO_AR, p = h * 0.08;
      const edge = new THREE.Mesh(own(new THREE.BoxGeometry(w + 2 * p + 0.08, h + 2 * p + 0.08, 0.12)), gold()); edge.position.z = -0.07; g.add(edge);
      const white = plane(w + 2 * p, h + 2 * p, own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))); white.position.z = 0.002; g.add(white);
      const face = plane(w, h, basic(logoTex)); face.position.z = 0.004; g.add(face);
      return g;
    };
    const dust = (n, sx, sy, sz, color = 0xffd36a, size = 0.06, op = 0.7) => {
      const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * sx; p[i * 3 + 1] = (Math.random() - 0.5) * sy; p[i * 3 + 2] = (Math.random() - 0.5) * sz; }
      const geo = own(new THREE.BufferGeometry()); geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
      return new THREE.Points(geo, own(new THREE.PointsMaterial({ size, map: dot, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })));
    };
    // (a person's picture, filling a panel of aspect `ar`; their initial when there is none)
    const picture = (video, name, ar) => {
      if (ready(video)) {
        const t = own(new THREE.VideoTexture(video)); t.colorSpace = THREE.SRGBColorSpace;
        const va = video.videoWidth / video.videoHeight;
        if (va > ar) { t.repeat.set(ar / va, 1); t.offset.set((1 - ar / va) / 2, 0); } else { t.repeat.set(1, va / ar); t.offset.set(0, (1 - va / ar) / 2); }
        return t;
      }
      return tex(512, Math.round(512 / ar), (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#1b2438"); g.addColorStop(1, "#0b0f19"); x.fillStyle = g; x.fillRect(0, 0, w, h); txt(x, (name || "?").trim().slice(0, 1), w / 2, h / 2, h * 0.4, OFF, 700, "center"); });
    };
    // (a mask with rounded corners, for panels)
    const round = ar => tex(512, Math.round(512 / ar), (x, w, h) => { x.fillStyle = "#000"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; rr(x, 0, 0, w, h, w * 0.025); x.fill(); });
    // (a name super, as on the studio's frames)
    const superTex = (name, title) => tex(1024, 200, (x, w) => {
      const n = fit(x, name || "", w - 80, 64, 800); x.fillStyle = "#fff"; x.fillRect(0, 0, n.w + 70, 104); x.fillStyle = RED; x.fillRect(0, 0, 12, 104); txt(x, n.s, 38, 52, n.size, INK, 800);
      if (title) { const t = fit(x, title, w - 60, 40, 600); x.fillStyle = "rgba(10,14,23,.95)"; x.fillRect(0, 104, t.w + 60, 70); x.fillStyle = GOLD; x.fillRect(0, 104, t.w + 60, 4); txt(x, t.s, 30, 140, t.size, OFF, 600); }
    });
    const lights = (s, key = 1.6) => { s.add(new THREE.AmbientLight(0xffffff, 0.35)); const d = new THREE.DirectionalLight(0xffffff, key); d.position.set(3, 5, 8); s.add(d); return d; };
    return { own, tex, basic, plane, gold, red, scene, backdrop, logo, dust, picture, round, superTex, lights, dispose: () => bin.forEach(x => x.dispose?.()) };
  }
  const cam = (w, h, z = 10) => { const c = new THREE.PerspectiveCamera(35, w / h, 0.1, 300); c.position.set(0, 0, z); return c; };

  /* ---------- the graphics ---------- */
  const BUILD = {
    // The show opener, in four shots: a flight through rings of light; the people of the programme
    // turning in on cards; the programme's name slamming in; the logo's reveal and the lock-up.
    open(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, 12); s.background = k.backdrop("#0c1733", "#020308", true); s.fog = new THREE.FogExp2(0x020308, 0.02); k.lights(s, 1.6);
      const key = new THREE.PointLight(0xff3030, 0, 30); key.position.set(0, 1, 6); s.add(key);
      const flash = k.plane(80, 50, k.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false }))); flash.position.z = 8; flash.renderOrder = 9; s.add(flash);
      const streakT = k.tex(16, 256, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,240,220,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); });
      // (shot 1: the tunnel)
      const A = new THREE.Group(); s.add(A);
      const streaks = Array.from({ length: 120 }, (_, i) => { const m = k.plane(0.03, 5, k.basic(streakT, { blending: THREE.AdditiveBlending, color: [0xff4030, 0xffd36a, 0xffffff][i % 3], opacity: 0.85 })); m.rotation.x = Math.PI / 2; const a = Math.random() * Math.PI * 2, r = 1.8 + Math.random() * 7; m.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.75, -60 + Math.random() * 60); m.userData.sp = 40 + Math.random() * 40; A.add(m); return m; });
      const rings = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(k.own(new THREE.TorusGeometry(2.6 + (i % 2) * 0.4, 0.045, 12, 160)), i % 2 ? k.red() : k.gold()); A.add(m); return m; });
      const wire = new THREE.Mesh(k.own(new THREE.IcosahedronGeometry(2.2, 2)), k.own(new THREE.MeshBasicMaterial({ color: 0xffd36a, wireframe: true, transparent: true, opacity: 0.35, toneMapped: false }))); A.add(wire);
      // (shot 2: the people on cards, or the topic when there is no one yet)
      const B = new THREE.Group(); s.add(B);
      const ppl = (d.people || []).slice(0, 5), cw = v ? 2.6 : Math.min(2.7, 10.2 / Math.max(1, ppl.length) - 0.25), ch = cw / 1.3;
      const cards = ppl.map((p, i) => { const g = new THREE.Group(); g.add(k.plane(cw, ch, k.own(new THREE.MeshBasicMaterial({ map: k.picture(p.video, p.name, cw / ch), alphaMap: k.round(cw / ch), transparent: true, toneMapped: false }))));
        const back = new THREE.Mesh(k.own(new THREE.BoxGeometry(cw + 0.06, ch + 0.06, 0.06)), k.gold()); back.position.z = -0.05; g.add(back);
        const sup = k.plane(cw, cw * 200 / 1024, k.basic(k.superTex(p.name, p.title))); sup.position.set(0, -ch / 2 - 0.02, 0.04); sup.renderOrder = 2; g.add(sup); B.add(g); return g; });
      const topicCard = !ppl.length && d.topic ? k.plane(v ? 5.6 : 9, (v ? 5.6 : 9) / 6, k.basic(k.tex(2048, 340, (x, W, H) => { x.fillStyle = "rgba(10,14,23,.9)"; x.fillRect(0, 0, W, H); x.fillStyle = RED2; x.fillRect(0, 0, 16, H); const f = fit(x, d.topic, W - 120, 120, 800); txt(x, f.s, 70, H / 2, f.size, "#fff", 800); }))) : null; if (topicCard) B.add(topicCard);
      // (shot 3: the programme's name)
      const C = new THREE.Group(); s.add(C);
      const nameT = k.tex(2048, 400, (x, W, H) => { const f = fit(x, d.prog || d.label || "", W - 80, 260, 800); txt(x, f.s, W / 2, H / 2, f.size, "#fff", 800, "center"); });
      const NW = v ? 6 : 10, bar = k.plane(NW * 1.08, NW * 0.2, k.own(new THREE.MeshBasicMaterial({ color: 0xaa0404, toneMapped: false }))); bar.position.z = -0.1; C.add(bar);
      const goldLine = k.plane(NW * 1.08, 0.05, k.own(new THREE.MeshBasicMaterial({ color: 0xffd36a, toneMapped: false }))); goldLine.position.set(0, -NW * 0.1 - 0.06, -0.05); C.add(goldLine);
      const names = [1, 0.45, 0.2].map(o => { const m = k.plane(NW, NW * 400 / 2048, k.basic(nameT, { opacity: o })); C.add(m); return m; });
      const tab = d.label ? k.plane(NW * 0.36, NW * 0.36 * 0.22, k.basic(k.tex(1024, 225, (x, W, H) => { const f = fit(x, d.label, W - 60, 120, 800); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); txt(x, f.s, W / 2, H / 2, f.size, RED, 800, "center"); }))) : null; if (tab) { tab.position.set(0, -NW * 0.17, 0); C.add(tab); }
      const sweepT = k.tex(256, 32, (x, W, H) => { const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); });
      const sweep = k.plane(2.2, NW * 0.22, k.basic(sweepT, { blending: THREE.AdditiveBlending })); sweep.position.z = 0.05; sweep.rotation.z = -0.25; C.add(sweep);
      // (shot 4: the logo and the lock-up)
      const D = new THREE.Group(); s.add(D);
      const logo = k.logo(v ? 2.4 : 2.1); D.add(logo);
      const halo = [1.8, 2.1, 2.4].map((r, i) => { const m = new THREE.Mesh(k.own(new THREE.TorusGeometry(r, 0.03, 12, 180)), k.gold()); D.add(m); return m; });
      const burst = k.dust(700, 1, 1, 1, 0xffd36a, 0.07, 0.9); D.add(burst); const bp = burst.geometry.attributes.position, dirs = Array.from({ length: bp.count }, () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 7));
      const lock = k.plane(v ? 6 : 9, (v ? 6 : 9) / 4, k.basic(k.tex(2048, 512, (x, W) => {
        if (d.prog) { const f = fit(x, d.prog, W - 100, 180, 800); txt(x, f.s, W / 2, 130, f.size, "#fff", 800, "center"); }
        if (d.label) { const f = fit(x, d.label, 900, 62, 800); x.fillStyle = RED2; x.fillRect(W / 2 - f.w / 2 - 40, 262, f.w + 80, 92); txt(x, f.s, W / 2, 308, f.size, "#fff", 800, "center"); }
        if (d.topic) { const f = fit(x, d.topic, W - 120, 66, 600); txt(x, f.s, W / 2, 440, f.size, OFF, 600, "center"); }
      })));
      D.add(lock);
      const fl = (e, at) => (e >= at && e < at + 0.18 ? 0.85 * (1 - (e - at) / 0.18) : 0);
      return { s, c, step(e, len) {
        const t1 = e < 2.5, t2 = e >= 2.2 && e < 4.9, t3 = e >= 4.55 && e < 6.95, t4 = e >= 6.6;
        A.visible = t1; B.visible = t2; C.visible = t3; D.visible = t4;
        flash.material.opacity = Math.max(fl(e, 2.3), fl(e, 4.62), fl(e, 6.7));
        if (t1) {
          streaks.forEach(m => { m.position.z += m.userData.sp * 0.033; if (m.position.z > 12) m.position.z -= 72; });
          rings.forEach((r, i) => { r.position.z = -40 + (e - i * 0.3) * 26; r.rotation.z = e * (i % 2 ? 0.6 : -0.6); r.visible = r.position.z < 12.5; });
          wire.position.z = lerp(-30, 14, smooth(e / 2.4)); wire.rotation.set(e * 0.5, e * 0.8, 0);
          c.position.set(Math.sin(e * 1.3) * 0.2, Math.cos(e) * 0.15, 12); c.rotation.set(0, 0, Math.sin(e * 0.8) * 0.06);
        }
        if (t2) {
          const q = e - 2.2, n = Math.max(1, cards.length), sp = v ? 0 : cw * 1.12, sy = v ? ch * 1.25 : 0;
          cards.forEach((g, i) => { const p = ease((q - 0.1 - i * 0.18) / 0.7), off = ease((q - 2.3) / 0.35); g.position.set((i - (n - 1) / 2) * sp - off * 22, ((n - 1) / 2 - i) * sy * 0.62 + (v ? 0 : Math.sin(i * 1.7) * 0.25), -Math.abs(i - (n - 1) / 2) * 0.5); g.rotation.set(0, (1 - p) * Math.PI, 0); g.scale.setScalar(Math.max(0.001, p) * (v ? 0.9 : 1)); });
          if (topicCard) { const p = ease((q - 0.1) / 0.6); topicCard.position.set(lerp(12, 0, p) - ease((q - 2.3) / 0.35) * 22, 0, 0); }
          c.rotation.set(0, 0, 0); c.position.set(lerp(-1.4, 1.4, smooth(q / 2.6)), 0.3, v ? 14 : 11); c.lookAt(lerp(-0.6, 0.6, smooth(q / 2.6)), 0, 0);
        }
        if (t3) {
          const q = e - 4.6, p = ease(q / 0.32), out = smooth((q - 2.05) / 0.3);
          names.forEach((m, i) => { const z = lerp(9 - i * 2, i * -0.02, p); m.position.set(0, NW * 0.02, z); m.material.opacity = (i ? 0.4 / i : 1) * (i ? 1 - p : 1); });
          bar.scale.x = Math.max(0.001, ease((q - 0.15) / 0.45)); goldLine.scale.x = Math.max(0.001, ease((q - 0.3) / 0.5));
          if (tab) tab.scale.y = Math.max(0.001, ease((q - 0.45) / 0.35));
          sweep.position.x = lerp(-NW * 0.7, NW * 0.7, smooth((q - 0.55) / 0.9));
          C.scale.setScalar(1 + out * 2.5); C.position.z = out * 4;
          key.intensity = 80 * Math.max(0, 1 - q / 0.5);
          const sh = q > 0.28 && q < 0.5 ? Math.sin(q * 120) * 0.06 * (0.5 - q) * 4.5 : 0; c.position.set(sh, sh * 0.6, v ? 14 : 10); c.lookAt(0, 0, 0);
        }
        if (t4) {
          const q = e - 6.6, p = ease(q / 1.1), end = smooth((e - (len - 0.6)) / 0.6), ly = v ? 1.9 : 1.1;
          logo.position.set(0, ly, lerp(-25, 0, p)); logo.rotation.y = (1 - p) * Math.PI * 4 + Math.sin(q * 1.2) * 0.06 * p;
          halo.forEach((r, i) => { const a = ease((q - 0.25 - i * 0.08) / 0.9); r.position.set(0, ly, -0.6); r.scale.setScalar(Math.max(0.001, lerp(4, 1, a))); r.rotation.set(Math.sin(q * 0.7 + i) * 0.35, Math.cos(q * 0.5 + i) * 0.35, q * (0.4 - i * 0.25)); r.material.opacity = a; });
          const b = ease((q - 0.1) / 1.6); dirs.forEach((dv, i) => bp.setXYZ(i, dv.x * b, ly + dv.y * b, dv.z * b)); bp.needsUpdate = true; burst.material.opacity = 0.9 * (1 - smooth((q - 1) / 1.8));
          const lq = ease((q - 0.9) / 0.7); lock.material.opacity = lq; lock.position.set(0, v ? -1.7 : -1.95, lerp(-1, 0, lq));
          c.rotation.set(0, 0, 0); c.position.set(Math.sin(q * 0.4) * 0.4, 0.15, lerp(v ? 19 : 14, v ? 15 : 10, ease(q / 1.6)) - end * 4); c.lookAt(0, 0.1, 0);
        }
        return inOut(e, 0, 0.25, len, 0.45);
      } };
    },
    // The programme wipe: red, white and gold bands sweep across with the programme's name on them
    // and the logo turning at the centre. The picture is hidden between about 0.6 and 0.9 seconds.
    wipe(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, 10); k.lights(s, 2.2);
      const G = new THREE.Group(); G.rotation.z = v ? -0.55 : -0.3; s.add(G);
      const word = k.tex(2048, 256, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, RED2); g.addColorStop(1, RED); x.fillStyle = g; x.fillRect(0, 0, W, H); const p = d.prog || d.label || ""; if (p) { x.font = `800 150px "Hind Siliguri", sans-serif`; const tw = x.measureText(p).width + 160; x.fillStyle = "rgba(255,255,255,.18)"; for (let i = -1; i * tw < W; i++) txt(x, p, i * tw + 40, H / 2, 150, "rgba(255,255,255,.2)", 800); } });
      word.wrapS = THREE.RepeatWrapping; word.repeat.set(3, 1);
      const H0 = v ? 13 : 7.4, bands = [
        [H0, k.basic(word, { transparent: false, depthWrite: true }), 0], [0.55, k.own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), H0 / 2 + 0.3], [0.4, k.gold(), -H0 / 2 - 0.25],
        [0.18, k.own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), H0 / 2 + 0.85], [0.18, k.own(new THREE.MeshBasicMaterial({ color: 0xd3121a, toneMapped: false })), -H0 / 2 - 0.75],
      ].map(([bh, mat, y], i) => { const m = k.plane(34, bh, mat); m.position.set(0, y, i * 0.01); G.add(m); return m; });
      const logo = k.logo(v ? 2.4 : 2.6); logo.position.z = 1.5; s.add(logo);
      return { s, c, step(e) {
        bands.forEach((m, i) => { const lag = [0, 0.04, 0.06, 0.1, 0.12][i]; m.position.x = lerp(36, -36, smooth((e - lag) / 1.5)); });
        word.offset.x = e * 0.4;
        const q = clamp((e - 0.42) / 0.65), sc = Math.sin(Math.PI * q); logo.visible = q > 0 && q < 1; logo.scale.setScalar(Math.max(0.001, sc)); logo.rotation.y = (q - 0.5) * Math.PI * 0.9;
        return e > 1.62 ? 0 : 1;
      } };
    },
    // A wipe between parts of the programme: slabs turning like blinds, the logo at the middle.
    stinger(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, 10); k.lights(s, 2);
      const mats = [k.red(), k.own(new THREE.MeshPhysicalMaterial({ color: 0x4a0003, roughness: 0.3, clearcoat: 1 })), k.gold()];
      const n = v ? 7 : 11, sw = (v ? 4.2 : 11.6) / (n - 1) * 1.12;
      const slabs = Array.from({ length: n }, (_, i) => { const m = new THREE.Mesh(k.own(new THREE.BoxGeometry(sw * 1.05, 9, 0.25)), i === Math.floor(n / 2) ? mats[2] : mats[i % 2]); m.position.x = (i - (n - 1) / 2) * sw; s.add(m); return m; });
      const logo = k.logo(2.2); logo.position.z = 1.2; s.add(logo);
      return { s, c, step(e) {
        slabs.forEach((m, i) => { const t = clamp((e - i * 0.045) / 1.15); m.rotation.y = Math.PI / 2 - Math.PI * smooth(t); m.visible = t > 0 && t < 1; });
        const q = clamp((e - 0.42) / 0.75), sc = Math.sin(Math.PI * q); logo.scale.setScalar(Math.max(0.001, sc)); logo.rotation.y = (1 - q) * Math.PI * 1.5 - Math.PI * 0.75 * q; logo.visible = q > 0 && q < 1;
        return 1;
      } };
    },
    // Breaking news: a white flash, light streaks rushing past, a red wire globe turning, the words
    // on a glossy red slab, the headline beneath; then it all drops away into the red strap.
    breaking(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, v ? 15 : 10); k.lights(s, 2.4);
      const back = k.plane(80, 50, k.basic(k.tex(512, 320, (x, W, H) => { const g = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.6); g.addColorStop(0, "#7a0a0d"); g.addColorStop(0.55, "#2a0204"); g.addColorStop(1, "#050102"); x.fillStyle = g; x.fillRect(0, 0, W, H); }), { opacity: 0 })); back.position.z = -20; s.add(back);
      const globe = new THREE.Mesh(k.own(new THREE.IcosahedronGeometry(4, 3)), k.own(new THREE.MeshBasicMaterial({ color: 0xff3030, wireframe: true, transparent: true, opacity: 0, toneMapped: false }))); globe.position.z = -8; s.add(globe);
      const streakT = k.tex(16, 256, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,230,220,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); });
      const streaks = Array.from({ length: 70 }, (_, i) => { const m = k.plane(0.035, 4, k.basic(streakT, { blending: THREE.AdditiveBlending, opacity: 0, color: i % 3 ? 0xff5040 : 0xffffff })); m.rotation.x = Math.PI / 2; const ang = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 9; m.position.set(Math.cos(ang) * r, Math.sin(ang) * r * 0.7, -40 + Math.random() * 40); m.userData.sp = 30 + Math.random() * 30; s.add(m); return m; });
      const face = k.basic(k.tex(2048, 460, (x, W, H) => {
        const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#ff2a2f"); g.addColorStop(0.48, RED2); g.addColorStop(0.5, "#b10a10"); g.addColorStop(1, "#7a0306"); x.fillStyle = g; x.fillRect(0, 0, W, H);
        x.fillStyle = "#fff"; x.fillRect(0, 0, W, 12); x.fillRect(0, H - 12, W, 12);
        x.save(); x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = 24; x.shadowOffsetY = 8; txt(x, "ব্রেকিং নিউজ", W / 2, H / 2, 270, "#fff", 800, "center"); x.restore();
      }), { transparent: false, depthWrite: true });
      const side = k.red(), slab = new THREE.Mesh(k.own(new THREE.BoxGeometry(8.4, 1.9, 0.5)), [side, side, side, side, face, side]); s.add(slab);
      const head = k.plane(8.4, 1.15, k.basic(k.tex(2048, 280, (x, W, H) => { x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.fillStyle = RED2; x.fillRect(0, 0, 18, H); const f = fit(x, d.text || "", W - 140, 120, 800); txt(x, f.s, W / 2, H / 2, f.size, INK, 800, "center"); })));
      s.add(head);
      const flash = k.plane(80, 50, k.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false }))); flash.position.z = 5; flash.renderOrder = 9; s.add(flash);
      const sc = v ? 0.55 : 1;
      return { s, c, step(e) {
        if (e > 2.75) return 0;
        const a = ease((e - 0.15) / 0.6), out = smooth((e - 1.95) / 0.65), bgk = Math.min(ease(e / 0.25), 1 - out);
        back.material.opacity = bgk; globe.material.opacity = 0.28 * bgk; globe.rotation.set(e * 0.3, e * 0.5, 0);
        flash.material.opacity = e < 0.4 ? 0.9 * (1 - smooth(e / 0.4)) : 0;
        streaks.forEach(m => { m.position.z += 0.033 * m.userData.sp * (1 - out * 0.5); if (m.position.z > 8) m.position.z -= 48; m.material.opacity = 0.8 * bgk; });
        slab.rotation.x = (1 - a) * -Math.PI * 1.5; const pop = 1 + 0.08 * Math.sin(Math.PI * clamp((e - 0.6) / 0.3));
        slab.scale.setScalar(sc * lerp(0.4, 1, a) * pop * (1 - out * 0.55)); slab.position.set(0, (0.65 - out * (v ? 9 : 4.4)) * sc, out * 1.5);
        const hq = ease((e - 0.7) / 0.45); head.scale.set(sc * (1 - out * 0.55), sc * Math.max(0.001, hq) * (1 - out * 0.55), 1); head.position.set(0, (-0.95 - out * (v ? 9 : 4.4)) * sc, 0.3); head.material.opacity = hq * (1 - out);
        const shake = e > 0.7 && e < 0.95 ? Math.sin(e * 90) * 0.05 * (0.95 - e) * 4 : 0; c.position.set(shake, shake * 0.6, (v ? 15 : 10) + 1.5 * (1 - ease(e / 1.2))); c.lookAt(0, 0, 0);
        return 1;
      } };
    },
    // Two people facing off, on panels turned toward each other, a coin with বনাম between them.
    vs(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, v ? 14 : 10); s.background = k.backdrop("#1a1f33", "#05070d"); k.lights(s, 1.2);
      const l1 = new THREE.PointLight(0xff2a2a, 80, 20); l1.position.set(-5, 2, 4); s.add(l1); const l2 = new THREE.PointLight(0x7fa8ff, 70, 20); l2.position.set(5, 2, 4); s.add(l2);
      const A = d.person(d.a), B = d.person(d.b), pw = 4.3, ph = 2.7;
      const panel = p => { const g = new THREE.Group(), pic = k.plane(pw, ph, k.own(new THREE.MeshBasicMaterial({ map: k.picture(p?.video, p?.name, pw / ph), alphaMap: k.round(pw / ph), transparent: true, toneMapped: false }))); g.add(pic);
        const fr = new THREE.Mesh(k.own(new THREE.BoxGeometry(pw + 0.1, ph + 0.1, 0.08)), k.gold()); fr.position.z = -0.06; g.add(fr);
        const sup = k.plane(pw, pw * 200 / 1024, k.basic(k.superTex(p?.name, p?.title))); sup.position.set(0, -ph / 2 - 0.1, 0.05); sup.renderOrder = 2; g.add(sup); s.add(g); return g; };
      const a = panel(A), b = panel(B);
      const coinFace = k.basic(k.tex(512, 512, (x, W) => { x.fillStyle = RED2; x.beginPath(); x.arc(W / 2, W / 2, W / 2, 0, 7); x.fill(); x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 14; x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 30, 0, 7); x.stroke(); x.save(); x.translate(W / 2, W / 2); x.transform(1, 0, -0.18, 1, 0, 0); txt(x, "VS", 0, 0, 230, "#fff", 800, "center"); x.restore(); }), { transparent: false, depthWrite: true }); coinFace.map.center.set(0.5, 0.5); coinFace.map.rotation = Math.PI / 2;
      const coin = new THREE.Group(), disc = new THREE.Mesh(k.own(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 72)), [k.gold(), coinFace, coinFace]); disc.rotation.x = Math.PI / 2; coin.add(disc); s.add(coin);
      const topic = d.topic ? k.plane(v ? 5.5 : 9, (v ? 5.5 : 9) / 12, k.basic(k.tex(2048, 170, (x, W, H) => { const f = fit(x, d.topic, W - 80, 92, 700); txt(x, f.s, W / 2, H / 2, f.size, "#fff", 700, "center"); }))) : null; if (topic) s.add(topic);
      const dust = k.dust(400, 26, 14, 10, 0xffffff, 0.05, 0.35); s.add(dust);
      return { s, c, step(e, len) {
        const p = ease((e - 0.1) / 0.9), q = ease((e - 0.3) / 0.9);
        if (!v) { a.position.set(lerp(-14, -2.55, p), 0.45, 0); a.rotation.y = lerp(1.2, 0.3, p); b.position.set(lerp(14, 2.55, q), 0.45, 0); b.rotation.y = lerp(-1.2, -0.3, q); }
        else { a.position.set(lerp(-8, 0, p), 2.35, 0); a.rotation.x = 0.08; b.position.set(lerp(8, 0, q), -1.75, 0); b.rotation.x = -0.08; }
        const cq = ease((e - 0.7) / 0.6); coin.scale.setScalar(Math.max(0.001, cq) * (v ? 0.8 : 1)); coin.position.set(0, v ? 0.25 : 0.35, 1.2); coin.rotation.y = (1 - ease((e - 0.7) / 1.8)) * Math.PI * 6;
        if (topic) { const t = ease((e - 1.3) / 0.6); topic.material.opacity = t; topic.position.set(0, v ? -4.3 : -2.55, 0.5); }
        c.position.set(Math.sin(e * 0.5) * 0.4, 0, (v ? 14 : 10) - e * 0.15); c.lookAt(0, 0, 0);
        return inOut(e, 0, 0.35, len, 0.45);
      } };
    },
    // The panel: everyone's pictures on a curved wall, the camera gliding past.
    wall(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, 10); s.background = k.backdrop(); k.lights(s, 1.2);
      const ppl = d.people.slice(0, 5), n = Math.max(1, ppl.length), pw = 3.1, ph = 1.95, gap = 0.4;
      const cols = v ? Math.min(2, n) : n, rows = Math.ceil(n / cols);
      const items = ppl.map((p, i) => {
        const g = new THREE.Group(), mat = k.own(new THREE.MeshBasicMaterial({ map: k.picture(p.video, p.name, pw / ph), alphaMap: k.round(pw / ph), transparent: true, toneMapped: false }));
        g.add(k.plane(pw, ph, mat)); const fr = new THREE.Mesh(k.own(new THREE.BoxGeometry(pw + 0.06, ph + 0.06, 0.06)), k.gold()); fr.position.z = -0.05; g.add(fr);
        const sup = k.plane(pw, pw * 200 / 1024, k.basic(k.superTex(p.name, p.title))); sup.position.set(0, -ph / 2 - 0.05, 0.04); sup.renderOrder = 2; g.add(sup);
        const col = i % cols, row = Math.floor(i / cols), x = (col - (cols - 1) / 2) * (pw + gap), y = v ? ((rows - 1) / 2 - row) * (ph + 0.85) + 0.3 : 0.25;
        const z = v ? 0 : -Math.abs(x) * 0.3, ry = v ? 0 : -x * 0.07; s.add(g);
        return { g, x, y, z, ry };
      });
      const titleT = k.plane(v ? 5.5 : 9, (v ? 5.5 : 9) / 8, k.basic(k.tex(2048, 256, (x, W) => { let tx = 40; if (d.label) { const f = fit(x, d.label, 700, 60, 800); x.fillStyle = RED2; x.fillRect(tx, 40, f.w + 64, 90); txt(x, f.s, tx + 32, 85, f.size, "#fff", 800); tx += f.w + 96; } const f2 = fit(x, d.prog || "", W - tx - 40, 78, 800); txt(x, f2.s, tx, 85, f2.size, "#fff", 800); if (d.topic) { const f3 = fit(x, d.topic, W - 80, 56, 600); txt(x, f3.s, 40, 190, f3.size, OFF, 600); } })));
      s.add(titleT);
      const span = cols * (pw + gap), z0 = v ? Math.max(11, rows * 4.2) : Math.max(7.5, span * 0.88);
      return { s, c, step(e, len) {
        items.forEach((it, i) => { const p = ease((e - 0.2 - i * 0.14) / 1.0); it.g.position.set(it.x, lerp(it.y - 6, it.y, p), it.z); it.g.rotation.set((1 - p) * 0.9, it.ry, 0); });
        const tq = ease((e - 0.9) / 0.7); titleT.material.opacity = tq; titleT.position.set(0, v ? rows * (ph + 0.85) / 2 + 1.0 : 2.5, 0);
        const pan = smooth(e / len); c.position.set(v ? 0 : lerp(-1.6, 1.6, pan), lerp(1.2, 0.5, pan), z0 - pan * 0.8); c.lookAt(v ? 0 : lerp(-0.6, 0.6, pan), 0.2, 0);
        return inOut(e, 0, 0.35, len, 0.45);
      } };
    },
    // International news: a globe turning to India, lines going out to the world's capitals.
    globe(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, v ? 16 : 10.5); s.background = k.backdrop("#10224a", "#03050b"); k.lights(s, 1.4);
      const G = new THREE.Group(); s.add(G);
      G.add(new THREE.Mesh(k.own(new THREE.SphereGeometry(2.1, 96, 64)), k.own(new THREE.MeshStandardMaterial({ color: 0x0b1a36, metalness: 0.35, roughness: 0.55 }))));
      G.add(new THREE.Mesh(k.own(new THREE.SphereGeometry(2.115, 96, 64)), k.own(new THREE.MeshBasicMaterial({ map: mapTex, color: 0xffd36a, transparent: true, toneMapped: false, depthWrite: false }))));
      const glow = new THREE.Mesh(k.own(new THREE.SphereGeometry(2.45, 64, 48)), k.own(new THREE.ShaderMaterial({ transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
        vertexShader: "varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "varying vec3 n; void main(){ float i = pow(0.72 - dot(n, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(0.35,0.55,1.0,1.0) * i; }" })));
      s.add(glow);
      const at = (lat, lon, r = 2.12) => { const p = (90 - lat) * Math.PI / 180, t = (lon + 180) * Math.PI / 180; return new THREE.Vector3(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)); };
      const home = at(22.57, 88.36), pin = new THREE.Mesh(k.own(new THREE.SphereGeometry(0.06, 16, 12)), k.own(new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false }))); pin.position.copy(home); G.add(pin);
      const ring = new THREE.Mesh(k.own(new THREE.RingGeometry(0.08, 0.11, 48)), k.own(new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, side: THREE.DoubleSide, toneMapped: false }))); ring.position.copy(home.clone().multiplyScalar(1.002)); ring.lookAt(home.clone().multiplyScalar(2)); G.add(ring);
      const arcs = [[51.5, -0.13], [40.7, -74], [25.2, 55.3], [35.7, 139.7], [55.75, 37.6], [-33.9, 151.2], [1.35, 103.8], [48.85, 2.35]].map(([la, lo], i) => {
        const b = at(la, lo), mid = home.clone().add(b).multiplyScalar(0.5); mid.setLength(2.12 + home.distanceTo(b) * 0.38);
        const geo = k.own(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(home, mid, b), 64, 0.012, 6)); const m = new THREE.Mesh(geo, k.own(new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd36a : 0xff3b3b, toneMapped: false }))); G.add(m);
        const dotM = new THREE.Mesh(k.own(new THREE.SphereGeometry(0.035, 10, 8)), k.own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))); dotM.position.copy(b); G.add(dotM);
        return { m, n: geo.index.count, dotM };
      });
      const face = Math.atan2(-home.x, home.z), tilt = 0.32;
      const panelW = v ? 5.8 : 4.9, panel = k.plane(panelW, panelW * 0.62, k.basic(k.tex(1600, 992, (x, W, H) => {
        x.fillStyle = "rgba(10,14,23,.86)"; x.fillRect(0, 0, W, H); x.fillStyle = RED2; x.fillRect(0, 0, 14, H);
        const f = fit(x, "আন্তর্জাতিক", 800, 56, 800); x.fillStyle = RED2; x.fillRect(70, 70, f.w + 70, 88); txt(x, f.s, 105, 114, f.size, "#fff", 800);
        x.font = `800 92px "Hind Siliguri", sans-serif`; const ls = lines(x, d.text || d.topic || "", W - 140).slice(0, 4); ls.forEach((l, i) => txt(x, l, 70, 270 + i * 118, 92, "#fff", 800));
        if (d.prog) { x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(70, H - 130, W - 140, 2); txt(x, fit(x, d.prog, W - 140, 46, 600).s, 70, H - 78, 46, MUTED, 600); }
      })));
      s.add(panel);
      const stars = k.dust(700, 60, 40, 30, 0xbcd0ff, 0.05, 0.6); stars.position.z = -14; s.add(stars);
      return { s, c, step(e, len) {
        const p = ease((e - 0.1) / 2.6);
        G.rotation.set(tilt * p, face - (1 - p) * 2.6 + Math.sin(e * 0.3) * 0.05 * p, 0); G.scale.setScalar(lerp(0.6, 1, ease(e / 1.6)) * (v ? 1.15 : 1));
        G.position.set(v ? 0 : -2.45, v ? 2.4 : 0.1, 0); glow.position.copy(G.position); glow.scale.copy(G.scale);
        arcs.forEach((a, i) => { const q = ease((e - 1.6 - i * 0.18) / 1.2); a.m.geometry.setDrawRange(0, Math.floor(a.n * q / 3) * 3); a.dotM.visible = q > 0.98; });
        const pu = (e * 1.2) % 1; ring.scale.setScalar(1 + pu * 2.5); ring.material.opacity = 1 - pu;
        const t = ease((e - 1.2) / 0.8); panel.material.opacity = t; panel.position.set(v ? 0 : lerp(5.5, 2.55, t), v ? lerp(-4.5, -2.6, t) : 0, 0.5);
        c.position.set(Math.sin(e * 0.25) * 0.4, 0.1, (v ? 16 : 10.5) - e * 0.12); c.lookAt(0, 0, 0);
        return inOut(e, 0, 0.35, len, 0.45);
      } };
    },
    // A bar chart: bars rising off a plinth, values above, labels below, the camera turning slowly.
    chart(k, d, w, h) {
      const v = h > w, s = k.scene(), c = cam(w, h, 10); s.background = k.backdrop(); k.lights(s, 1.8);
      const rows = d.chart.rows.slice(0, 8), n = Math.max(1, rows.length), max = Math.max(...rows.map(r => r.n), 1), bw = v ? 0.55 : 0.85, sp = v ? 0.78 : 1.35, H = v ? 3.6 : 3.3;
      const top = rows.reduce((b, r, i) => r.n > rows[b].n ? i : b, 0);
      const base = new THREE.Mesh(k.own(new THREE.BoxGeometry(n * sp + 0.8, 0.16, 1.6)), k.own(new THREE.MeshStandardMaterial({ color: 0x141a28, metalness: 0.6, roughness: 0.3 }))); base.position.y = -0.08; s.add(base);
      const edge = new THREE.Mesh(k.own(new THREE.BoxGeometry(n * sp + 0.82, 0.03, 0.03)), k.gold()); edge.position.set(0, 0, 0.8); s.add(edge);
      const geo = k.own(new THREE.BoxGeometry(bw, 1, bw)); geo.translate(0, 0.5, 0);
      const bars = rows.map((r, i) => {
        const m = new THREE.Mesh(geo, i === top ? k.gold() : k.red()), x = (i - (n - 1) / 2) * sp; m.position.x = x; s.add(m);
        const val = k.plane(1.6, 0.5, k.basic(k.tex(512, 160, (cx, W, Hh) => txt(cx, r.v, W / 2, Hh / 2, 96, "#fff", 800, "center")))); s.add(val);
        const lab = k.plane(sp * 0.98, sp * 0.98 * 0.42, k.basic(k.tex(512, 216, (cx, W, Hh) => { cx.font = `700 84px "Hind Siliguri", sans-serif`; const ls = lines(cx, r.label, W - 20).slice(0, 2); ls.forEach((l, j) => { const f = fit(cx, l, W - 10, ls.length > 1 ? 70 : 84, 700); txt(cx, f.s, W / 2, Hh / 2 + (j - (ls.length - 1) / 2) * 84, f.size, OFF, 700, "center"); }); }))); lab.position.set(x, -0.5, 0.9); s.add(lab);
        return { m, val, h: Math.max(0.04, r.n / max * H) };
      });
      const title = k.plane(v ? 5.2 : 9, (v ? 5.2 : 9) / 8, k.basic(k.tex(2048, 256, (x, W) => { const f = fit(x, d.chart.title || d.topic || "", W - 80, 96, 800); txt(x, f.s, W / 2, 110, f.size, "#fff", 800, "center"); x.fillStyle = RED2; x.fillRect(W / 2 - 70, 200, 140, 10); })));
      s.add(title);
      const z0 = v ? Math.max(12, n * 1.7) : Math.max(9, n * 1.5);
      return { s, c, step(e, len) {
        bars.forEach((b, i) => { const p = ease((e - 0.6 - i * 0.12) / 1.1); b.m.scale.y = Math.max(0.001, p * b.h); const q = ease((e - 1.3 - i * 0.12) / 0.5); b.val.position.set(b.m.position.x, p * b.h + 0.35, 0); b.val.material.opacity = q; });
        title.material.opacity = ease((e - 0.2) / 0.6); title.position.set(0, H + (v ? 1.6 : 1.25), 0);
        const a = Math.sin(e * 0.22) * 0.22; c.position.set(Math.sin(a) * z0, H * 0.55 + 1.2, Math.cos(a) * z0); c.lookAt(0, H * 0.48, 0);
        return inOut(e, 0, 0.35, len, 0.45);
      } };
    },
    // The end card and the break card: the logo turning gently on a plate, rings and dust, the words.
    end(k, d, w, h, kind = "end") {
      const v = h > w, s = k.scene(), c = cam(w, h, v ? 15 : 10); s.background = k.backdrop(); s.fog = new THREE.FogExp2(0x05070d, 0.03); k.lights(s);
      const logo = k.logo(2.4); s.add(logo);
      const rings = [3, 3.4].map((r, i) => { const m = new THREE.Mesh(k.own(new THREE.TorusGeometry(r, 0.03 + i * 0.01, 16, 200)), k.gold()); s.add(m); return m; });
      const dust = k.dust(700, 30, 18, 24); s.add(dust);
      const big = kind === "end" ? "দেখার জন্য ধন্যবাদ" : "বিরতির পর ফিরছি";
      const words = k.plane(v ? 6 : 9, (v ? 6 : 9) / 5, k.basic(k.tex(2048, 410, (x, W) => { const f = fit(x, big, W - 80, 170, 800); txt(x, f.s, W / 2, 120, f.size, "#fff", 800, "center"); x.fillStyle = RED2; x.fillRect(W / 2 - 80, 230, 160, 10); if (d.prog) { const p = fit(x, d.prog, W - 80, 80, 600); txt(x, p.s, W / 2, 320, p.size, OFF, 600, "center"); } })));
      s.add(words);
      const ly = v ? 2 : 1.1;
      return { s, c, step(e) {
        const p = ease(e / 1.4); logo.position.set(0, ly + Math.sin(e * 0.8) * 0.06, lerp(-8, 0, p)); logo.rotation.y = (1 - p) * Math.PI * 2 + Math.sin(e * 0.6) * 0.18;
        rings.forEach((r, i) => { r.position.set(0, ly, -0.5); r.scale.setScalar(ease((e - 0.2 * i) / 1.4)); r.rotation.set(Math.PI / 2.4 + e * 0.15 * (i ? -1 : 1), e * 0.2, 0); });
        const q = ease((e - 0.7) / 0.8); words.material.opacity = q; words.position.set(0, v ? -1.7 : -1.95, lerp(-1, 0, q));
        dust.rotation.y = e * 0.02; c.position.set(Math.sin(e * 0.2) * 0.5, 0.1, v ? 15 : 10); c.lookAt(0, 0, 0);
        return ease(e / 0.5);
      } };
    },
    bumper(k, d, w, h) { return BUILD.end(k, d, w, h, "bumper"); },
  };

  /* ---------- the studio sets: built in 3D, drawn once (or live, for the moving studio) ---------- */
  const SETS = {
    world: { wall: "world", strip: 0xff2a2a, ring: 0xd4a017, tint: 0x04060c, fog: 0x030510 },
    red: { wall: "red", strip: 0xffb020, ring: 0xff2020, tint: 0x070203, fog: 0x080203 },
    city: { wall: "city", strip: 0x4aa8ff, ring: 0xd4a017, tint: 0x03050a, fog: 0x02040a },
    light: { wall: "light", strip: 0x7fb4ff, ring: 0xaa0404, tint: 0xd9dee6, fog: 0xcfd6e0 },
  };
  function wallTex(k, kind) {
    return k.tex(4096, 1152, (x, W, H) => {
      if (kind === "world") {
        const g = x.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.5, W * 0.45); g.addColorStop(0, "#1c4fb0"); g.addColorStop(0.5, "#0b2560"); g.addColorStop(1, "#040b22"); x.fillStyle = g; x.fillRect(0, 0, W, H);
        if (ready(mapImg)) { const t = document.createElement("canvas"); t.width = 2400; t.height = Math.round(2400 * mapImg.naturalHeight / mapImg.naturalWidth); const y = t.getContext("2d"); y.drawImage(mapImg, 0, 0, t.width, t.height); y.globalCompositeOperation = "source-in"; y.fillStyle = "#8fd0ff"; y.fillRect(0, 0, t.width, t.height); x.globalAlpha = 0.9; x.drawImage(t, (W - t.width) / 2, H * 0.12, t.width, t.height); x.globalAlpha = 1; }
        x.fillStyle = "rgba(255,40,40,.9)"; x.fillRect(0, H * 0.86, W, 10); x.fillStyle = "rgba(212,160,23,.9)"; x.fillRect(0, H * 0.89, W, 4);
        x.fillStyle = "rgba(140,200,255,.35)"; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * W, H * (0.9 + Math.random() * 0.08), 60 + Math.random() * 300, 3);
      } else if (kind === "red") {
        x.fillStyle = "#0a0102"; x.fillRect(0, 0, W, H);
        for (let i = 0; i < 28; i++) { const px = i * W / 28 + 10, pw = W / 28 - 20, hot = i % 4 === 1, g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, hot ? "#ff3a2a" : "#c0141a"); g.addColorStop(0.55, hot ? "#9a0a0c" : "#5a0306"); g.addColorStop(1, "#140102"); x.fillStyle = g; x.fillRect(px, 30, pw, H - 60); x.fillStyle = "rgba(255,200,120,.25)"; x.fillRect(px, 30, pw, 6); }
        x.fillStyle = "rgba(212,160,23,.95)"; x.fillRect(0, H * 0.8, W, 8);
      } else if (kind === "city") {
        const hz = H * 0.62, sky = x.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, "#030716"); sky.addColorStop(0.7, "#0d1d48"); sky.addColorStop(1, "#3a2a52"); x.fillStyle = sky; x.fillRect(0, 0, W, hz);
        const city = c => { for (let i = 0; i < 160; i++) { const bw = 30 + Math.random() * 90, bh = 40 + Math.random() * (Math.random() < 0.15 ? 360 : 180), bx = Math.random() * W; c.fillStyle = "#060a18"; c.fillRect(bx, hz - bh, bw, bh); c.fillStyle = "rgba(255,210,130,.85)"; for (let wy = hz - bh + 10; wy < hz - 8; wy += 16) for (let wx = bx + 6; wx < bx + bw - 6; wx += 12) if (Math.random() < 0.35) c.fillRect(wx, wy, 5, 7); } };
        city(x);
        // (a great cantilever bridge across the river, lit)
        const bx0 = W * 0.3, bx1 = W * 0.7, deck = hz - 30; x.strokeStyle = "rgba(230,180,90,.95)"; x.lineWidth = 6;
        for (const tx of [W * 0.4, W * 0.6]) { x.beginPath(); x.moveTo(tx - 30, deck); x.lineTo(tx - 10, deck - 300); x.lineTo(tx + 10, deck - 300); x.lineTo(tx + 30, deck); x.stroke(); }
        x.beginPath(); x.moveTo(bx0, deck); x.quadraticCurveTo(W * 0.4, deck - 330, W * 0.5, deck - 120); x.quadraticCurveTo(W * 0.6, deck - 330, bx1, deck); x.stroke();
        x.lineWidth = 2; for (let i = 0; i <= 40; i++) { const px = lerp(bx0, bx1, i / 40); x.beginPath(); x.moveTo(px, deck); x.lineTo(px + (i % 2 ? 20 : -20), deck - 120 * Math.sin(Math.PI * i / 40) - 20); x.stroke(); }
        x.fillStyle = "rgba(255,220,140,1)"; for (let i = 0; i < 70; i++) { x.beginPath(); x.arc(lerp(bx0, bx1, i / 70), deck - 4, 3, 0, 7); x.fill(); }
        x.fillStyle = "#050a14"; x.fillRect(bx0 - 40, deck, bx1 - bx0 + 80, 10);
        // (the river: the city reflected)
        x.save(); x.translate(0, hz * 2); x.scale(1, -1); x.globalAlpha = 0.35; x.filter = "blur(4px)"; x.drawImage(x.canvas, 0, 0, W, hz, 0, 0, W, hz); x.restore();
        const wa = x.createLinearGradient(0, hz, 0, H); wa.addColorStop(0, "rgba(10,20,50,.4)"); wa.addColorStop(1, "rgba(2,4,10,.95)"); x.fillStyle = wa; x.fillRect(0, hz, W, H - hz);
        // (the studio's window frame)
        x.fillStyle = "#070a12"; for (let i = 0; i <= 8; i++) x.fillRect(i * W / 8 - 12, 0, 24, H); x.fillRect(0, 0, W, 26); x.fillRect(0, H - 40, W, 40);
      } else {
        const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#f4f6f9"); g.addColorStop(1, "#c9d1dc"); x.fillStyle = g; x.fillRect(0, 0, W, H);
        for (let i = 0; i < 9; i++) { const px = 120 + i * (W - 240) / 9, pw = (W - 240) / 9 - 60, pg = x.createLinearGradient(0, 120, 0, H * 0.78); pg.addColorStop(0, i % 3 === 1 ? "#c7dcff" : "#ffffff"); pg.addColorStop(1, i % 3 === 1 ? "#6d9bea" : "#dfe7f2"); x.fillStyle = pg; x.fillRect(px, 120, pw, H * 0.66); }
        x.fillStyle = "#8a5a32"; x.fillRect(0, H * 0.84, W, 60); x.fillStyle = "#aa0404"; x.fillRect(0, H * 0.84 - 8, W, 8);
      }
      // (the seams between the wall's panels)
      x.fillStyle = kind === "light" ? "rgba(0,0,0,.05)" : "rgba(0,0,0,.35)"; for (let i = 0; i < W; i += 256) x.fillRect(i, 0, 3, H); for (let j = 0; j < H; j += 256) x.fillRect(0, j, W, 3);
    });
  }
  const mapImg = new Image(); mapImg.src = "/brand/worldmap-dots.webp";
  function buildSet(kind, w, h, rr2) {
    const o = SETS[kind] || SETS.world, light = kind === "light", k = kit(), s = k.scene(), v = h > w;
    const c = new THREE.PerspectiveCamera(v ? 62 : 40, w / h, 0.1, 200); c.position.set(0, 1.7, v ? 9 : 10); c.lookAt(0, 1.6, 0);
    s.background = new THREE.Color(o.fog); s.fog = new THREE.Fog(o.fog, 18, 45);
    s.add(new THREE.HemisphereLight(light ? 0xffffff : 0x8090c0, 0x080808, light ? 1.4 : 0.5));
    const wt = wallTex(k, o.wall), wall = new THREE.Mesh(k.own(new THREE.CylinderGeometry(15, 15, 8, 96, 1, true, Math.PI * 0.68, Math.PI * 0.64)), k.own(new THREE.MeshBasicMaterial({ map: wt, side: THREE.BackSide, toneMapped: false })));
    wall.position.set(0, 3.6, 9.5); s.add(wall);
    // (the floor: a mirror under a dark, glossy tint)
    const mirror = new Reflector(k.own(new THREE.PlaneGeometry(80, 80)), { textureWidth: Math.round(w / 2), textureHeight: Math.round(h / 2), color: light ? 0xb0b6c0 : 0x606a80 }); mirror.rotation.x = -Math.PI / 2; s.add(mirror); k.own(mirror.getRenderTarget()); k.own(mirror.material);
    const tint = k.plane(80, 80, k.own(new THREE.MeshBasicMaterial({ color: o.tint, transparent: true, opacity: light ? 0.6 : 0.78, toneMapped: false }))); tint.rotation.x = -Math.PI / 2; tint.position.y = 0.005; s.add(tint);
    // (the round platform with glowing edges)
    const plat = new THREE.Mesh(k.own(new THREE.CylinderGeometry(3.6, 3.8, 0.32, 96)), k.own(new THREE.MeshBasicMaterial({ color: light ? 0xdfe4ec : 0x0a0e18 }))); plat.position.set(0, 0.16, -1); s.add(plat);
    const glow = (r, y, col, t = 0.03) => { const m = new THREE.Mesh(k.own(new THREE.TorusGeometry(r, t, 12, 200)), k.own(new THREE.MeshBasicMaterial({ color: col, toneMapped: false }))); m.rotation.x = Math.PI / 2; m.position.set(0, y, -1); s.add(m); };
    glow(3.62, 0.3, o.ring); glow(3.8, 0.02, o.strip, 0.025); glow(2.6, 0.322, o.ring, 0.012);
    // (pillars with light strips, either side)
    for (const sx of [-1, 1]) for (const [px, pz] of [[7.2, -1], [9.4, 2.5]]) {
      const pil = new THREE.Mesh(k.own(new THREE.BoxGeometry(0.7, 8, 0.7)), k.own(new THREE.MeshStandardMaterial({ color: light ? 0xf0f2f6 : 0x0d121e, metalness: 0.5, roughness: 0.35 }))); pil.position.set(sx * px, 4, pz); pil.rotation.y = sx * 0.5; s.add(pil);
      const st = k.plane(0.08, 7.4, k.own(new THREE.MeshBasicMaterial({ color: o.strip, toneMapped: false }))); st.position.set(sx * px - sx * 0.2, 4, pz + 0.36); st.rotation.y = sx * 0.5; s.add(st);
    }
    // (the lighting rig and its beams through the haze)
    const rig = new THREE.Mesh(k.own(new THREE.BoxGeometry(22, 0.22, 0.22)), k.own(new THREE.MeshStandardMaterial({ color: 0x1a1e28, metalness: 0.8, roughness: 0.4 }))); rig.position.set(0, 7.6, 2); s.add(rig);
    const beamT = k.tex(64, 256, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); });
    const beams = [];
    for (let i = -4; i <= 4; i++) {
      const lamp = new THREE.Mesh(k.own(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 20)), k.own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))); lamp.position.set(i * 2.4, 7.45, 2); s.add(lamp);
      const beam = new THREE.Mesh(k.own(new THREE.ConeGeometry(1.3, 7.4, 32, 1, true)), k.own(new THREE.MeshBasicMaterial({ map: beamT, color: i % 2 ? 0xffffff : (light ? 0xffffff : o.strip), transparent: true, opacity: light ? 0.05 : 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
      beam.position.set(i * 2.4 * 0.85, 3.75, 2); beam.rotation.z = -i * 0.05; s.add(beam); beams.push(beam);
    }
    const dust = k.dust(500, 30, 8, 16, 0xffffff, 0.04, light ? 0.1 : 0.3); dust.position.set(0, 4, 0); s.add(dust);
    // (glow on the bright parts)
    const comp = new EffectComposer(rr2); comp.setPixelRatio(1); comp.setSize(w, h);
    comp.addPass(new RenderPass(s, c)); comp.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), light ? 0.25 : 0.75, 0.55, light ? 0.92 : 0.62)); comp.addPass(new OutputPass());
    return { k, s, c, comp, wt, beams, dust, step(t) {
      c.position.set(Math.sin(t * 0.06) * 1.6, 1.7 + Math.sin(t * 0.09) * 0.15, (v ? 9 : 10) + Math.sin(t * 0.04) * 0.5); c.lookAt(0, 1.6, 0);
      beams.forEach((b, i) => { b.material.opacity = (light ? 0.05 : 0.09) * (0.75 + 0.25 * Math.sin(t * 0.7 + i)); }); dust.rotation.y = t * 0.01;
    }, dispose() { comp.dispose(); k.dispose(); } };
  }
  const sets = {};
  // (a still set, drawn once per shape and kept)
  function stillSet(kind, w, h) {
    const key = `${kind}:${w}x${h}`; if (sets[key]) return sets[key];
    if (!ready(mapImg)) return null;
    const S0 = buildSet(kind, w, h, R); if (R.domElement.width !== w || R.domElement.height !== h) R.setSize(w, h, false);
    S0.step(0); S0.comp.render(); const out = Object.assign(document.createElement("canvas"), { width: w, height: h }); out.getContext("2d").drawImage(R.domElement, 0, 0); S0.dispose(); R.setRenderTarget(null);
    return (sets[key] = out);
  }

  return {
    // Draws graphic `g` at `e` seconds over `ctx`; false when it has nothing to draw.
    // With `box`, it is drawn into that window instead of over the whole frame; `len` 0 holds it.
    draw(ctx, w, h, g, e, d, box, len = GFX[g.kind]?.secs || 0) {
      if (box) { w = Math.round(box.w); h = Math.round(box.h); }
      const key = `${g.kind}:${g.at}:${w}x${h}`;
      if (!cur || cur.key !== key) { cur?.k.dispose(); cur = null; const k = kit(); const b = BUILD[g.kind]?.(k, { ...d, ...g.data }, w, h); if (!b) { k.dispose(); return false; } cur = { ...b, k, key }; }
      const a = cur.step(e, len); if (a <= 0) return true;
      if (R.domElement.width !== w || R.domElement.height !== h) R.setSize(w, h, false);
      cur.c.aspect = w / h; cur.c.updateProjectionMatrix(); R.render(cur.s, cur.c);
      ctx.save(); ctx.globalAlpha = a;
      if (box) { ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 10); ctx.clip(); ctx.drawImage(R.domElement, box.x, box.y, box.w, box.h); ctx.restore(); ctx.save(); ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 10); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.stroke(); }
      else ctx.drawImage(R.domElement, 0, 0, w, h);
      ctx.restore(); return true;
    },
    end() { if (cur) { cur.k.dispose(); cur = null; } },
    // (a second engine, for the graphics window while a full-screen graphic plays)
    another: () => create(),
    // A studio set behind the people: `kind` is world, red, city or light; `live` moves it (drawn at
    // half size, which also softens it).
    set(ctx, w, h, kind, t, live) {
      if (!live) { const pic = stillSet(kind, w, h); if (!pic) return false; setPic = pic; ctx.drawImage(pic, 0, 0, w, h); return true; }
      const bw = Math.round(w / 2), bh = Math.round(h / 2);
      if (!bgR) { try { bgR = make(bw, bh); } catch { return false; } }
      if (!bg || bg.key !== `${kind}:${bw}x${bh}`) { if (!ready(mapImg)) return false; bg?.dispose(); bg = buildSet(kind, bw, bh, bgR); bg.key = `${kind}:${bw}x${bh}`; }
      bg.step(t / 1000); bg.comp.render(); ctx.drawImage(bgR.domElement, 0, 0, w, h); setPic = bgR.domElement; return true;
    },
    dispose() { cur?.k.dispose(); bg?.dispose(); bgR?.dispose(); R.dispose(); env.dispose(); logoTex.dispose(); mapTex.dispose(); dot.dispose(); },
  };
}
