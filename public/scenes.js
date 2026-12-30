// The illusions. Each chapter has one, driven by scrolling, and each is only "true" from one place.
import { portal } from "/portal.js?v=b604ac9f9a";
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, x) => a + (b - a) * x, soft = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const seed = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
let dt = 1, q = 1; const ez = (k) => 1 - Math.pow(1 - k, dt);   // the same glide at 30, 60 or 120 frames a second
let vh = 0; const VH = () => vh || (vh = $(".zbox").clientHeight || innerHeight); addEventListener("resize", () => (vh = 0));
/* One place for every finger, mouse and tilt: touch is where, look is a gentle lean of the head */
const touch = { x: -1e4, y: -1e4, s: 0, on: false }, look = { x: 0, y: 0, tx: 0, ty: 0 };
{ const put = (x, y) => { touch.x = x; touch.y = y; touch.on = true; }, o = { passive: true };
  addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; put(e.clientX, e.clientY); look.tx = e.clientX / innerWidth * 2 - 1; look.ty = e.clientY / innerHeight * 2 - 1; }, o); document.addEventListener("pointerleave", () => (touch.on = false));
  let sx = 0; addEventListener("touchstart", (e) => { const t = e.touches[0]; sx = t.clientX; put(t.clientX, t.clientY); }, o); addEventListener("touchmove", (e) => { const t = e.touches[0]; put(t.clientX, t.clientY); look.tx = clamp((t.clientX - sx) / innerWidth * 2.4, -1, 1); }, o); for (const n of ["touchend", "touchcancel"]) addEventListener(n, () => { touch.on = false; look.tx = 0; }, o);
  addEventListener("deviceorientation", (e) => { if (e.gamma == null || touch.on) return; look.tx = clamp(e.gamma / 28, -1, 1); look.ty = clamp((e.beta - 45) / 40, -1, 1); }); }
let map = new Map(); const spot = (e) => { let s = map.get(e); if (!s) { const b = e.getBoundingClientRect(); s = { y: b.top + scrollY, h: b.height }; map.set(e, s); } const top = s.y - sy; return { top, height: s.h, bottom: top + s.h }; }; let sy = scrollY;
new ResizeObserver(() => map.clear()).observe(document.body); addEventListener("resize", () => map.clear()); addEventListener("load", () => map.clear());
const through = (e) => { const b = spot(e); return clamp(-b.top / Math.max(1, b.height - VH())); }, near = (e) => { const b = spot(e); return b.bottom > -80 && b.top < innerHeight + 80; };
const dpr = () => Math.min(devicePixelRatio || 1, innerWidth < 900 ? 2 : 1.6) * q;
const fit = (c) => { const w = Math.round(c.clientWidth * dpr()), h = Math.round(c.clientHeight * dpr()); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };
const jobs = [];

/* 1. The portrait. Every piece hangs at its own depth and is sized to line up from a single eye point. */
const IW = 747, IH = 1347;
function portrait(cv, img, hero, me, end, me2) {
  const gl = cv.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true }); if (!gl) return;
  const probe = document.createElement("canvas"); probe.width = IW >> 2; probe.height = IH >> 2; const px = probe.getContext("2d", { willReadFrequently: true }); px.drawImage(img, 0, 0, probe.width, probe.height); const A = px.getImageData(0, 0, probe.width, probe.height).data;
  const solid = (x, y) => A[(clamp(Math.round(y / 4), 0, probe.height - 1) * probe.width + clamp(Math.round(x / 4), 0, probe.width - 1)) * 4 + 3] > 8;
  const nx = innerWidth < 900 ? 15 : 19, ny = Math.round(nx * 1.75), at = (i, j) => { const k = j * 97 + i, ex = i > 0 && i < nx, ey = j > 0 && j < ny; return [(i + (ex ? (seed(k) - .5) * .78 : 0)) * IW / nx, (j + (ey ? (seed(k + 5e3) - .5) * .78 : 0)) * IH / ny]; };
  const tri = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); for (const t of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3]; if ([m, ...t, ...t.map((q) => [(q[0] + m[0]) / 2, (q[1] + m[1]) / 2])].some((q) => solid(...q))) { const face = Math.hypot((m[0] - 372) / 165, (m[1] - 215) / 262) < 1; tri.push({ t, m, d: face ? 1.5 : .55 + 2.3 * Math.pow(seed(tri.length + 11), 1.25), s: face ? 2 : seed(tri.length + 777) }); } } }
  tri.sort((a, b) => b.d - a.d); const V = []; for (const q of tri) q.t.forEach((v, k) => V.push(...v, ...q.m, q.d, q.s, k));
  const FV = `attribute vec4 a;attribute vec3 b;uniform vec4 box;uniform vec3 cam;uniform float o,t,asp;uniform vec3 tch;varying float vO;varying vec2 uv;varying vec3 bc;varying float gl,nr;
  vec2 at(vec2 p){return box.xy+(p/vec2(${IW}.,${IH}.)*2.-1.)*vec2(1.,-1.)*box.zw;}
  void main(){uv=a.xy/vec2(${IW}.,${IH}.);bc=b.z<.5?vec3(1.,0.,0.):b.z<1.5?vec3(0.,1.,0.):vec3(0.,0.,1.);vec2 p=at(a.xy);vec2 c=at(a.zw),tv=(c-tch.xy)*vec2(asp,1.);float lo=tch.z*exp(-dot(tv,tv)*11.)*(1.-step(1.5,b.y)),O=max(o,lo);vO=O;if(O<=.002){gl=0.;nr=1.;gl_Position=vec4(p,0.,1.);return;}
  float k=smoothstep(0.,.05,O),d=mix(1.,b.x,k),s=b.y,fc=step(1.5,s);vec2 r=(p-c)*vec2(asp,1.);float an=(1.-fc)*(O*(s-.5)*5.+O*sin(t*.5+s*30.)*.25),ax=s*40.;vec2 u=vec2(cos(ax),sin(ax));float al=dot(r,u),be=dot(r,vec2(-u.y,u.x));vec3 q=vec3(u*al+vec2(-u.y,u.x)*be*cos(an),be*sin(an));q.x/=asp;
  vec3 P=vec3((c+q.xy)*d,d+q.z*.6*d);P.xy+=O*.05*vec2(sin(t*.6+s*50.),cos(t*.5+s*70.));P.xy+=tv/max(length(tv),.05)*lo*.13;P.z-=lo*.30;P-=cam;nr=smoothstep(.05,.55,P.z);gl=fc>.5?-1.:pow(abs(sin(an*1.3+s*6.)),6.)*k;gl_Position=vec4(P.xy,0.,P.z);}`;
  const FF = `precision highp float;uniform sampler2D im;varying float vO;uniform float o,cut,cut2,dawn,vis;varying vec2 uv;varying vec3 bc;varying float gl,nr;void main(){vec4 c=texture2D(im,uv);float e=min(bc.x,min(bc.y,bc.z)),k=smoothstep(0.,.12,vO);vec3 li=mix(vec3(.72,.88,1.),vec3(1.,.82,.64),dawn);c.rgb*=mix(vec3(1.),vec3(1.10,1.0,.92),dawn);c.rgb+=c.a*li*(max(gl,0.)*.55+smoothstep(.035,.0,e)*.5*step(-.5,gl))*k;float m=1.-smoothstep(cut,cut2,uv.y);gl_FragColor=c*m*nr*vis;}`;
  const sh = (y, z) => { const x = gl.createShader(y); gl.shaderSource(x, z); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(x)); return x; }, p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, FV)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FF)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return console.warn(gl.getProgramInfoLog(p));
  gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); const la = gl.getAttribLocation(p, "a"), lb = gl.getAttribLocation(p, "b"); gl.enableVertexAttribArray(la); gl.enableVertexAttribArray(lb); gl.vertexAttribPointer(la, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(lb, 3, gl.FLOAT, false, 28, 16);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const U = new Proxy({}, { get: (c, n) => (c[n] ||= gl.getUniformLocation(p, n)) }), say = hero.querySelector(".say"), stick = hero.querySelector(".hero");
  let ts = 0, gx = 0, gy = 0, born = 0, h = 0, e = 0, shown = false, poke = 0;
  jobs.push((now) => {
    h += (through(hero) - h) * ez(.22); const eb = spot(end), et = clamp(1 - eb.top / innerHeight); e += (et - e) * ez(.2); const inHero = spot(hero).bottom > 0, inEnd = eb.top < innerHeight;
    if (!inHero && !inEnd) { if (shown) { gl.clear(gl.COLOR_BUFFER_BIT); cv.style.visibility = "hidden"; shown = false; } return; }
    if (!shown) { cv.style.visibility = "visible"; shown = true; } fit(cv); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    born ||= now; let o, cam, b, vis = 1; const small = innerWidth < 900;
    if (inHero) {
      // whole until the page moves
      const w = h < .004 ? 0 : h;
      o = soft(w * 1.5); cam = [Math.sin(w * 4) * .22 * w, w * .10, Math.pow(w, 1.35) * 3.1]; b = me.getBoundingClientRect(); vis = 1 - clamp((w - .82) / .16);
      say.style.opacity = 1 - clamp(w * 3.8); say.style.transform = w ? `translateZ(0) scale(${1 + w * .9})` : ""; say.style.visibility = w > .32 ? "hidden" : ""; stick.style.setProperty("--fade", 1 - clamp(w * 2));
    } else { const w = 1 - soft(e * 1.04); o = w < .004 ? 0 : w; cam = [-w * .9, w * .25, -w * 1.7]; b = me2.getBoundingClientRect(); vis = clamp(e * 4); }
    const W = innerWidth, H = cv.clientHeight; gl.uniform4f(U.box, (b.left + b.width / 2) / W * 2 - 1, 1 - (b.top + b.height / 2) / H * 2, b.width / W, b.height / H); gl.uniform3f(U.cam, ...cam); { gl.uniform3f(U.tch, gx / innerWidth * 2 - 1, 1 - gy / cv.clientHeight * 2, 0); } gl.uniform1f(U.o, o); gl.uniform1f(U.t, now / 1000); gl.uniform1f(U.asp, W / H); gl.uniform1f(U.cut, small ? .46 : .62); gl.uniform1f(U.cut2, small ? .80 : .94); gl.uniform1f(U.dawn, inHero ? 0 : 1); gl.uniform1f(U.vis, vis); gl.drawArrays(gl.TRIANGLES, 0, V.length / 7);
    if (!me.classList.contains("gone")) me.classList.add("gone");
  });
}

/* 2. The endless zoom: every photograph hangs as a window inside the one before it, and the last opens into white.
   A finger or the mouse looks around inside the photograph; a tap on the window goes through it. */
function zoom(sec, state) {
  const box = sec.querySelector(".zbox"), L = [...sec.querySelectorAll(".z")], C = [...sec.querySelectorAll(".zc")], I = L.map((e) => e.querySelector("img")), hint = sec.querySelector(".hint"), n = L.length, R = 7.5, F = [[0, 0], [.13, -.20], [.02, -.30], [.14, -.33], [.04, -.36]];
  // where each picture starts and ends its own slow pan: across, then down
  const PAN = [[.26, .40, .10, .66], [.10, .54, .60, .82], [.0, .34, .12, .42], [.0, .20, .25, .45]], turn = L.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 })), size = []; let p = 0, W = 0, H = 0, now = -2, cur = -1, down = null, moved = 0, t0 = 0;
  const lay = () => { W = box.clientWidth; H = box.clientHeight; I.forEach((m, j) => { if (!m) return; const nw = +m.getAttribute("width"), nh = +m.getAttribute("height"), k = Math.max(W / nw, H / nh) * 1.07; m.style.width = nw * k + "px"; m.style.height = nh * k + "px"; size[j] = [nw * k - W, nh * k - H]; }); };
  addEventListener("resize", lay); lay(); I.forEach((m) => { if (m && !m.src) m.src = m.dataset.src; });
  box.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; moved = 0; }); addEventListener("pointermove", (e) => { if (!down || cur < 0 || !size[cur]) return; const dx = e.clientX - down[0], dy = e.clientY - down[1], t = turn[cur]; down = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy); t.vx = -dx / Math.max(80, size[cur][0]); t.x += t.vx; if (e.pointerType !== "touch") { t.vy = -dy / Math.max(80, size[cur][1]); t.y += t.vy; } if (moved > 30) hint.classList.add("done"); }, { passive: true });
  const up = () => (down = null); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  box.addEventListener("click", () => { if (moved > 10) return; const b = sec.getBoundingClientRect(), T = p * n, to = Math.min(n, Math.floor(T + .3) + 1 + .12); scrollTo({ top: scrollY + b.top + to / n * (b.height - H), behavior: "smooth" }); });
  jobs.push((time) => {
    if (!near(sec)) return; const goal = through(sec); p += (goal - p) * ez(.24); if (Math.abs(goal - p) < 1e-5) p = goal; const T = p * n, i = Math.min(n - 1, Math.floor(T)), u = clamp((T - i - .30) / .70), k = u * u * u * (u * (u * 6 - 15) + 10), S = Math.pow(R, k), f = F[i], fx = f[0] * W, fy = f[1] * H, c = R / (R - 1), ox = -fx * c * (S - 1), oy = -fy * c * (S - 1); state.full = T > 1; cur = Math.floor(T + .25) - 1; if (cur >= n - 1) cur = -1;
    L.forEach((e, j) => {
      const on = j >= i - 1 && j <= i + 1; if (e._on !== on) { e._on = on; e.style.visibility = on ? "visible" : "hidden"; } if (!on) return; let x, y, z;
      if (j === i - 1) { x = ox; y = oy; z = S; } else { x = ox + fx * S; y = oy + fy * S; z = S / R; if (j === i + 1) { const g = F[j]; x += g[0] * W * z; y += g[1] * H * z; z /= R; } }
      const away = clamp((1 - z) / .85), live = Math.sin(time / 1500 + j * 2) * away; x += look.x * 16 * away * Math.sqrt(z); y += (look.y * 10 + live * 5) * away * Math.sqrt(z);
      e.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) perspective(${Math.round(W * 1.6)}px) rotateY(${((look.x * 16 + live * 5) * away).toFixed(2)}deg) rotateX(${(-look.y * 9 * away).toFixed(2)}deg) scale(${z.toFixed(5)})`;
      const rr = Math.ceil(away * 8) / 8; if (e._r !== rr) { e._r = rr; e.style.setProperty("--r", rr); }
      if (I[j] && size[j]) { const t = turn[j], P = PAN[j]; if (!down || j !== cur) { t.x += t.vx * dt; t.y += t.vy * dt; t.vx *= Math.pow(.93, dt); t.vy *= Math.pow(.93, dt); if (j !== cur) { t.x *= Math.pow(.97, dt); t.y *= Math.pow(.97, dt); } } const w = soft((T - j - .55) / 1.15), bx = mix(P[0], P[1], w), by = mix(P[2], P[3], w); t.x = clamp(t.x, -bx - .02, 1.02 - bx); t.y = clamp(t.y, -by - .02, 1.02 - by); const cx = clamp(bx + t.x + look.x * .14 * away, 0, 1), cy = clamp(by + t.y + look.y * .10 * away, 0, 1); I[j].style.transform = `translate3d(${(-size[j][0] * cx).toFixed(2)}px,${(-size[j][1] * cy).toFixed(2)}px,0)`; }
    });
    const want = T < .34 ? 0 : T < .86 || T > n - .55 ? -1 : Math.min(C.length - 1, Math.floor(T + .14)); if (want !== now) { now = want; C.forEach((e, j) => e.classList.toggle("on", j === now)); hint.classList.toggle("on", now === 1 || now === 2); }
  });
}

/* 3. The impossible staircase. Moving one unit right, down and up looks like not moving at all, so the loop closes. */
function stairs(cv, sec) {
  const g = cv.getContext("2d"), arts = all(".steps article"), pics = all(".stage img"), B = [], N = 14, up = 3 / N;
  let x = 0, y = 0; [[1, 0, 5], [0, 1, 5], [-1, 0, 2], [0, -1, 2]].forEach(([a, b, m], s) => { for (let i = 0; i < m; i++) { B.push({ x, y, s, n: B.length }); x += a; y += b; } }); B.forEach((q) => (q.z = q.n * up)); const order = [...B].sort((a, b) => a.x + a.y - b.x - b.y), start = [0, 5, 10, 12, 14]; let p = 0, was = -1; const lit = B.map(() => 0), wob = []; let geo = null;
  cv.parentElement.addEventListener("pointerdown", (e) => { if (!geo) return; const b = cv.getBoundingClientRect(), k = cv.width / b.width, X = (e.clientX - b.left) * k, Y = (e.clientY - b.top) * k; let best = null, far = geo.k * 1.6; for (const v of B) { const c = geo.P(v.x + .5, v.y + .5, v.z), d = Math.hypot(c[0] - X, c[1] - Y); if (d < far) { far = d; best = v; } } if (best) wob.push({ n: best.n, t: performance.now() }); if (wob.length > 4) wob.shift(); });
  jobs.push((now) => {
    if (!near(sec)) return; fit(cv); p += (through(sec) - p) * ez(.2); const w = cv.width, h = cv.height, q = clamp(p, 0, .9999) * 4, side = Math.floor(q), head = mix(start[side], start[side + 1], q - side), k = Math.min(w / 8.6, h / 7.9), cx = w / 2 - 1.3 * k, cy = h * .5 - 2.85 * k, P = (a, b, c) => [cx + (a - b) * .866 * k, cy + (a + b) * .5 * k - c * k];
    if (side !== was) { was = side; arts.forEach((a, i) => a.classList.toggle("on", i === side)); pics.forEach((a, i) => a.classList.toggle("on", i === side)); }
    g.clearRect(0, 0, w, h); const face = (pts, c) => { g.beginPath(); pts.forEach((v, i) => (i ? g.lineTo(...v) : g.moveTo(...v))); g.closePath(); g.fillStyle = c; g.fill(); };
    const walk = now / 1000 * .55, people = [0, 2.8, 5.6, 8.4, 11.2].map((a) => ({ a: (a + walk) % N, c: "#26364d", r: 1 })); people.push({ a: head % N, c: "#f0702a", r: 1.25, me: 1 });
    geo = { P, k }; for (const b of B) { b.w = 0; for (const o of wob) { const a = (now - o.t) / 1000, d = Math.min(Math.abs(b.n - o.n), N - Math.abs(b.n - o.n)), v = a - d * .07; if (v > 0 && v < 2) b.w += Math.sin(v * 9) * Math.exp(-v * 3.2) * .55 * Math.exp(-d * .12); } b.Z = b.z + b.w; }
    for (const b of order) {
      const goal = b.s === side ? 1 : 0; lit[b.n] += (goal - lit[b.n]) * ez(.12); const l = lit[b.n], { x: X, y: Y, Z } = b, D = 2.7, t = [P(X, Y, Z), P(X + 1, Y, Z), P(X + 1, Y + 1, Z), P(X, Y + 1, Z)], lo = (v) => [v[0], v[1] + D * k], tone = (a, c) => `rgb(${a.map((v, i) => Math.round(mix(v, c[i], l)))})`;
      let m = g.createLinearGradient(0, t[3][1], 0, t[3][1] + D * k); m.addColorStop(0, tone([206, 215, 227], [250, 205, 176])); m.addColorStop(1, "#edf0f4"); face([t[3], t[2], lo(t[2]), lo(t[3])], m);
      m = g.createLinearGradient(0, t[1][1], 0, t[1][1] + D * k); m.addColorStop(0, tone([168, 182, 201], [232, 160, 122])); m.addColorStop(1, "#edf0f4"); face([t[2], t[1], lo(t[1]), lo(t[2])], m); face(t, tone([255, 255, 255], [255, 240, 228]));
    }
    for (const f of people.sort((p, q) => { const a = B[Math.floor(p.a) % N], b = B[Math.floor(q.a) % N]; return a.x + a.y - b.x - b.y; })) { const b = B[Math.floor(f.a) % N], { x: X, y: Y, Z } = b; const u = f.a - b.n, nx = B[(b.n + 1) % N], dx = b.n === N - 1 ? 0 : Math.sign(nx.x - X), dy = b.n === N - 1 ? -1 : Math.sign(nx.y - Y), e = clamp((u - .62) / .38), v = P(X + .5 + dx * u * .999, Y + .5 + dy * u * .999, Z + up * soft(e * 1.6)), r = k * ez(.13) * f.r, hop = Math.abs(Math.sin(u * Math.PI * 2)) * k * .03 + Math.max(0, b.w) * k * .9;
        g.fillStyle = "#26364d22"; g.beginPath(); g.ellipse(v[0], v[1], r * 1.5, r * .8, 0, 0, 7); g.fill(); if (f.me) { g.save(); g.shadowColor = "#ff8a3d"; g.shadowBlur = k * .5; } g.fillStyle = f.c; g.beginPath(); g.moveTo(v[0] - r, v[1] - hop); g.quadraticCurveTo(v[0] - r * .7, v[1] - r * 3.4 - hop, v[0], v[1] - r * 3.6 - hop); g.quadraticCurveTo(v[0] + r * .7, v[1] - r * 3.4 - hop, v[0] + r, v[1] - hop); g.quadraticCurveTo(v[0], v[1] + r * .7 - hop, v[0] - r, v[1] - hop); g.fill(); g.beginPath(); g.arc(v[0], v[1] - r * 4.1 - hop, r * .95, 0, 7); g.fill(); if (f.me) g.restore(); }
  });
}

/* 4. 1,129 lights, one for every 100,000 views. From one place they are the number. */
function lights(cv, sec) {
  const g = cv.getContext("2d"), N = 1129, dot = document.createElement("canvas"); let ps = 0, hx = 0, hy = 0, pts = null, p = 0, mx = 0, my = 0, gx = 0, gy = 0;
  dot.width = dot.height = 32; { const d = dot.getContext("2d"), r = d.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(.22, "#fff2dc"); r.addColorStop(.5, "#ffc98a55"); r.addColorStop(1, "#ffb46a00"); d.fillStyle = r; d.fillRect(0, 0, 32, 32); }
  const make = () => { const c = document.createElement("canvas"), W = c.width = 900, H = c.height = 280, d = c.getContext("2d", { willReadFrequently: true }); d.font = "600 268px Manrope,sans-serif"; d.textAlign = "center"; d.textBaseline = "middle"; const m = d.measureText("112.9").width; d.setTransform(Math.min(1.25, 860 / m), 0, 0, 1, W / 2, H / 2 + 14); d.fillText("112.9", 0, 0); const a = d.getImageData(0, 0, W, H).data, ok = []; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (a[(y * W + x) * 4 + 3] > 130) ok.push([x, y]);
    // even spacing: of a few random spots, keep the one farthest from its neighbours
    const out = [], cell = 14, grid = new Map(), key = (x, y) => (x / cell | 0) + "," + (y / cell | 0); for (let i = 0; i < N; i++) { let best = null, far = -1; for (let k = 0; k < 14; k++) { const q = ok[Math.floor(seed(i * 31 + k * 7.3) * ok.length)]; let dd = 1e9; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const o of grid.get(((q[0] / cell | 0) + u) + "," + ((q[1] / cell | 0) + v)) || []) dd = Math.min(dd, (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2); if (dd > far) { far = dd; best = q; } } const kk = key(...best); (grid.get(kk) || grid.set(kk, []).get(kk)).push(best); out.push({ x: (best[0] - W / 2) / W, y: (best[1] - H / 2) / W, d: .5 + 2.6 * seed(i + 90), s: seed(i + 4e3), e: [seed(i + 5e3) - .5, seed(i + 6e3) - .5, seed(i + 7e3) - .5] }); } return out; };
  (document.fonts?.load ? document.fonts.load("600 40px Manrope").catch(() => {}) : Promise.resolve()).then(() => (pts = make()));
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
  jobs.push((now) => {
    if (!pts || !near(sec)) return; fit(cv); const b = spot(sec), t = clamp((innerHeight * .7 - b.top) / (b.height - innerHeight * .45)); p += (t - p) * ez(.18); gx += (mx - gx) * ez(.05); gy += (my - gy) * ez(.05); const w = cv.width, h = cv.height, open = 1 - soft(p * 1.25), cX = open * 1.15 + gx * .10 * (1 - open), cY = -open * .35 + gy * .06 * (1 - open), cZ = -open * 1.1, sc = Math.min(w * .92, h * 2.2), T = now / 1000; const cb = cv.getBoundingClientRect(), dk = w / cb.width, fX = (touch.x - cb.left) * dk, fY = (touch.y - cb.top) * dk, inside = touch.on && fY > 0 && fY < h; ps += ((inside ? 1 : 0) - ps) * ez(inside ? .16 : .05); if (inside) { hx += (fX - hx) * ez(.3); hy += (fY - hy) * ez(.3); } const rad = Math.min(w, h) * .13; g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
    for (const q of pts) { const z = q.d - cZ, a = Math.cos(open * 1.5), s = Math.sin(open * 1.5), sw = open * open, X = q.x * q.d - cX * .5 + q.e[0] * sw * 5, Z = z + q.e[2] * sw * 2, x = (X * a - (Z - 1.6) * s * .8), zz = 1.6 + (Z - 1.6) * a + X * s * .8; if (zz < .12) continue; const yy = q.y * q.d - cY * .5 + q.e[1] * sw * 6 + Math.sin(T * .3 + q.s * 40) * ez(.05) * open; let sx = w / 2 + x / zz * sc, sy = h * (w > h ? .40 : .46) + yy / zz * sc; if (ps > .01) { const ax = sx - hx, ay = sy - hy, dd = ax * ax + ay * ay, f = ps * Math.exp(-dd / (rad * rad)); if (f > .01) { const l = Math.sqrt(dd) + 1, sw2 = f * rad * (1 + q.s * .6); sx += (ax / l - ay / l * .7) * sw2; sy += (ay / l + ax / l * .7) * sw2; } } if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue; const r = Math.max(2.2, sc * .0105 * mix(1, 1.7 / zz, open)) * (1 + .22 * Math.sin(T * 1.6 + q.s * 40)); g.globalAlpha = .62 + .38 * Math.sin(T * 1.1 + q.s * 60); g.drawImage(dot, sx - r, sy - r, r * 2, r * 2); }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; sec.style.setProperty("--k", (1 - open).toFixed(3));
  });
}

/* 5. The ring of screens: drag it, or use the arrows. */
function ring(sec) {
  const box = sec.querySelector(".ring"), P = [...box.children], T = all(".rcap article"), n = P.length; let a = 0, v = 0, goal = null, down = null, moved = 0, front = -1; box.classList.add("on");
  const go = (d) => { goal = (goal ?? Math.round(a)) + d; };
  sec.querySelector("[data-prev]").onclick = () => go(-1); sec.querySelector("[data-next]").onclick = () => go(1);
  box.addEventListener("pointerdown", (e) => { down = [e.clientX, a]; moved = 0; v = 0; goal = null; }); addEventListener("pointermove", (e) => { if (!down) return; const d = e.clientX - down[0]; moved = Math.max(moved, Math.abs(d)); const to = down[1] - d / Math.min(420, innerWidth * .62); v = to - a; a = to; }, { passive: true });
  const up = () => { if (!down) return; down = null; goal = Math.round(a + clamp(v * 7, -1.4, 1.4)); }; addEventListener("pointerup", up); addEventListener("pointercancel", up);
  P.forEach((e, i) => { e.draggable = false; e.addEventListener("dragstart", (x) => x.preventDefault()); e.addEventListener("click", (x) => { if (moved > 8) return x.preventDefault(); if (i !== front) { x.preventDefault(); let d = ((i - a) % n + n) % n; if (d > n / 2) d -= n; goal = Math.round(a + d); } }); });
  let seen = 0; jobs.push((now) => {
    if (!near(sec)) { seen = 0; return; } if (!seen) { seen = now; if (goal === null) a -= 1.6, goal = Math.round(a + 1.6); } if (!down && goal !== null) a += (goal - a) * ez(.13);
    const w = P[0].offsetWidth, R = w * (innerWidth < 900 ? .98 : 1.02); P.forEach((e, i) => { const an = (i - a) / n * Math.PI * 2, c = Math.cos(an), s = Math.sin(an); e.style.transform = `translate3d(${(s * R).toFixed(1)}px,${(-8 * c + Math.sin(now / 1700 + i) * 4).toFixed(1)}px,${((c - 1) * R).toFixed(1)}px) rotateY(${(s * 58).toFixed(2)}deg)`; e.style.opacity = clamp(.16 + (c + 1) * .46).toFixed(3); e.style.zIndex = Math.round(c * 50) + 60; });
    const f = ((Math.round(goal ?? a) % n) + n) % n; if (f !== front) { if (front >= 0 && down) navigator.vibrate?.(6); front = f; P.forEach((e, i) => { e.classList.toggle("front", i === f); e.tabIndex = i === f ? 0 : -1; }); T.forEach((e, i) => { e.classList.toggle("on", i === f); e.inert = i !== f; }); }
  });
}

/* 6. The medals. Each spins like a struck coin, slows down and faces the reader, then leans with the finger. */
function coins(sec) {
  const L = [...sec.querySelectorAll(".coin")].map((e, i) => ({ e, d: e.firstElementChild, i, a: -780 - i * 60, v: 22, b: 0, go: false }));
  const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { L.find((c) => c.e === x.target).at = performance.now() + (L.findIndex((c) => c.e === x.target) % 4) * 90; io.unobserve(x.target); } }), { threshold: .3 }); L.forEach((c) => { io.observe(c.e); c.d.style.setProperty("--a", 90); c.e.addEventListener("click", () => { c.v = 21 + Math.random() * 5; navigator.vibrate?.(6); }); });
  jobs.push((now) => {
    if (!near(sec)) return; for (const c of L) {
      if (!c.at || now < c.at) continue; const lean = Math.sin(now / 1500 + c.i * 1.3) * 9 + look.x * 20; c.v *= Math.pow(.972, dt); c.a += c.v * dt;
      const face = Math.abs(c.v) > 2.2 ? c.a : Math.round((c.a + c.v * 14) / 360) * 360; if (Math.abs(c.v) <= 2.2) c.a += (face - c.a) * ez(.055); c.b += (-look.y * 12 - c.b) * ez(.1);
      const back = ((((c.a + lean) % 360) + 360) % 360), hid = back > 90 && back < 270, A = c.a + lean; c.d.style.setProperty("--a", (hid ? A + 180 : A).toFixed(1) % 360); c.d.style.setProperty("--b", c.b.toFixed(1));
    }
  });
}

export function scenes(rest) {
  const root = document.documentElement; root.classList.add("live"); const img = $(".me img"), Z = { full: false }; let last = 0, heavy = 0;
  const run = (now) => {
    requestAnimationFrame(run); const gap = now - last; last = now; if (document.hidden || document.querySelector("dialog.call[open]")) return; dt = clamp(gap / 16.667, .25, 4); sy = scrollY;
    if (gap > 25 && gap < 400) { if (++heavy > 45 && q > .55) { q *= .85; heavy = 0; } } else if (heavy > 0) heavy -= .5;   // fewer pixels before fewer frames
    look.x += (look.tx - look.x) * ez(.12); look.y += (look.ty - look.y) * ez(.12); for (const j of jobs) j(now);
  }, go = (f) => { try { f(); } catch (e) { console.warn(e); } };
  go(() => { if (!portal($("#field"), { state: Z, touch, look, through, near, ez, jobs, step: () => dt, q: () => q })) zoom($("#field"), Z); }); go(() => stairs($("#stairs"), $("#ai .climb"))); go(() => lights($("#lights"), $("#news .count"))); go(() => ring($("#onair"))); go(() => coins($(".coins")));
  const bar = $(".top"), pale = all(".light"), solid = [...pale, $("#news .count")], field = $("#field"); let was = null;
  jobs.push(() => {
    const on = pale.some((e) => { const b = spot(e); return b.top < 40 && b.bottom > innerHeight * .75; }); if (on !== was) bar.classList.toggle("ink", (was = on)); const far = sy > innerHeight * .9, over = Z.full && ((b) => b.top <= 0 && b.bottom > 60)(spot(field)); if (far !== bar._f) bar.classList.toggle("moved", (bar._f = far)); if (over !== bar._o) bar.classList.toggle("clear", (bar._o = over));
    const at = (y) => (Z.full && ((b) => b.top <= y && b.bottom >= y)(spot(field))) || solid.some((e) => { const b = spot(e); return b.top <= y && b.bottom >= y; }); rest?.(at(1) && at(innerHeight - 1));   // the water stops drawing while something covers it
  });
  const p = () => go(() => portrait($("#shards"), img, $(".gate"), $(".me"), $("#contact"), $(".me2"))); img.complete && img.naturalWidth ? p() : img.addEventListener("load", p, { once: true }); requestAnimationFrame(run);
}
