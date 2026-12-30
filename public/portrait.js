// Draws the portrait as points of light that gather, move away from the pointer and ripple while the guide answers.
const VS = `attribute vec2 h;attribute vec3 r;attribute float l;uniform float t,g,k,s,px;uniform vec3 m;varying float a;varying float w;
void main(){vec2 p=h;float d=length(h);float e=clamp(g*1.7-r.z*.7,0.,1.);e=1.-pow(1.-e,3.);
vec2 far=vec2(r.x,r.y)*2.6;p=mix(far,p,e);p+=.0014*vec2(sin(t*1.1+r.x*30.),cos(t*.9+r.y*30.));
float wave=sin(d*22.-t*7.);p+=normalize(h+.0001)*wave*.016*k;vec2 q=p-m.xy;float f=exp(-dot(q,q)*26.)*m.z;p+=normalize(q+.0001)*f*.13;
w=f+max(0.,wave)*k*.55;gl_Position=vec4(p*.78,0.,1.);gl_PointSize=px*(.55+l*.95)*(1.+f*.8+k*.25*max(0.,wave));a=(.1+l*.95)*mix(.25,1.,e);}`;
const FS = `precision mediump float;varying float a;varying float w;void main(){float d=length(gl_PointCoord-.5);float c=smoothstep(.5,.3,d);vec3 o=mix(vec3(.93,.95,1.),vec3(1.,.76,.32),clamp(w,0.,1.));gl_FragColor=vec4(o*c*a,c*a);}`;

export async function portrait(box, canvas, src) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const img = new Image(); img.src = src; await img.decode();
  const N = innerWidth < 900 ? 190 : 260, c = document.createElement("canvas"); c.width = c.height = N;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data, v = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const L = d[(j * N + i) * 4] / 255, X = (i + .5) / N * 2 - 1, Y = 1 - (j + .5) / N * 2;
    const edge = Math.min(1, Math.max(0, (1 - Math.max(Math.abs(X), Math.abs(Y))) * 5), Math.max(0, (1.32 - Math.hypot(X, Y)) * 4)), l = Math.pow(L, 1.15) * edge;
    // Skip the backdrop: keep the head (a rounded shape) and everything below the shoulder line.
    const a = i / N * 560, b = j / N * 560, head = Math.abs((a - 292) / 124) ** 3 + Math.abs((b - 222) / 190) ** 3 < 1;
    const top = a < 215 ? 470 - a * .44 : a > 380 ? 365 + (a - 380) * .44 : 340;
    if (l < .07 || (!head && b < top)) continue;
    v.push(X + (Math.random() - .5) * .5 / N, Y + (Math.random() - .5) * .5 / N, Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random(), l);
  }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  [["h", 2, 0], ["r", 3, 8], ["l", 1, 20]].forEach(([n, s, o]) => { const a = gl.getAttribLocation(p, n); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, s, gl.FLOAT, false, 24, o); });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const u = Object.fromEntries(["t", "g", "k", "px", "m"].map((n) => [n, gl.getUniformLocation(p, n)]));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, m = { x: 9, y: 9, z: 0, to: 0 };
  let k = 0, want = 0, t0 = 0, on = false, raf = 0;
  const size = () => { const q = Math.min(devicePixelRatio || 1, 2), b = canvas.clientWidth; canvas.width = canvas.height = Math.round(b * q); gl.viewport(0, 0, canvas.width, canvas.height); };
  const draw = (now) => {
    raf = 0; t0 ||= now; const s = (now - t0) / 1000;
    k += (want - k) * .06; m.z += (m.to - m.z) * .09;
    gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(u.t, still ? 0 : s); gl.uniform1f(u.g, still ? 1 : Math.min(1, s / 2.4)); gl.uniform1f(u.k, still ? 0 : k);
    gl.uniform1f(u.px, canvas.width * .78 / N * 1.25); gl.uniform3f(u.m, m.x, m.y, m.z); gl.drawArrays(gl.POINTS, 0, v.length / 6);
    if (on && !still) raf = requestAnimationFrame(draw);
  };
  const go = () => { raf ||= requestAnimationFrame(draw); };
  new ResizeObserver(() => { size(); go(); }).observe(canvas);
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) go(); }).observe(canvas);
  const at = (e) => { const b = canvas.getBoundingClientRect(); m.x = ((e.clientX - b.left) / b.width * 2 - 1) / .78; m.y = (1 - (e.clientY - b.top) / b.height * 2) / .78; m.to = 1; };
  box.parentElement.addEventListener("pointermove", at, { passive: true }); box.addEventListener("pointerdown", at, { passive: true });
  ["pointerleave", "pointercancel", "pointerup"].forEach((n) => box.parentElement.addEventListener(n, (e) => { if (n !== "pointerup" || e.pointerType !== "mouse") m.to = 0; }));
  canvas.addEventListener("webglcontextlost", () => box.classList.remove("live"));
  box.classList.add("live");
  return { speak(b) { want = Number(b); if (want > 0 && want < 1) k = want; } };
}
