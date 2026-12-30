// The endless zoom. Every photograph hangs as a pane of glass inside the one before it. Scrolling falls into the
// pane: the picture around it bends and streaks past, light runs round the rim, and the next world opens out.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, x) => a + (b - a) * x, soft = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const VS = `attribute vec2 p;varying vec2 s;void main(){s=vec2(p.x,-p.y)*.5;gl_Position=vec4(p,0.,1.);}`;
const FS = `precision highp float;varying vec2 s;uniform vec2 res,look;uniform vec3 la,lb,lc,kind;uniform vec4 ra,rb,rc;uniform float t,rush,hold,dawn;uniform sampler2D A,B,C,dA,dB,dC;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
/* distance in pixels to a pane with rounded corners; the corners square off as it fills the view */
float pane(vec2 q,vec3 l){float m=min(res.x,res.y),r=min(.5,.115*(1.-smoothstep(.45,1.08,l.z)))*m*l.z;vec2 a=abs(q-l.xy)*res-.5*l.z*res+r;return length(max(a,0.))+min(max(a.x,a.y),0.)-r;}
vec2 uvOf(vec4 r,vec2 l){return clamp(mix(r.xy,r.zw,l+.5),vec2(.002),vec2(.998));}
/* depth: near things slide more than far ones, and the far ground swells as the lens closes in */
vec3 deep(sampler2D I,sampler2D D,vec4 r,vec2 l,float h0,float near){float d=texture2D(D,uvOf(r,l)).r;for(int i=0;i<2;i++){vec2 v=l/(1.+(1.-d)*.13*h0)-look*(d-.42)*mix(.13,.040,near);d=texture2D(D,uvOf(r,v)).r;}return texture2D(I,uvOf(r,l/(1.+(1.-d)*.13*h0)-look*(d-.42)*mix(.13,.040,near))).rgb;}
vec3 rim(float d,vec2 q,vec3 l,float seedv,float on){vec2 a=(q-l.xy)*res;float an=atan(a.y,a.x),z=l.z,w=max(1.1,min(res.x,res.y)*.0052*sqrt(z)),run=pow(.5+.5*cos(an-t*.9-seedv),10.)+.7*pow(.5+.5*cos(an-t*.9-seedv+3.14159),16.);
 vec3 ice=vec3(.80,.90,1.),fire=vec3(1.,.72,.44);float line=smoothstep(w,w*.35,abs(d+w*.6)),g=exp(-abs(d)/(w*7.));return (mix(ice,vec3(1.),.5)*line*.85+mix(ice,fire,.5+.5*sin(an+t*.5))*g*(.16+run*.75)+vec3(1.,.95,.88)*line*run*1.2)*on;}
void main(){float m=min(res.x,res.y);vec3 col=vec3(0.);float al=1.;float d=pane(s,lb);vec2 n=normalize((s-lb.xy)*res+1e-4);float wide=m*.17*sqrt(lb.z),fall=smoothstep(1.5,.75,lb.z);
 if(d>-1.){ /* the world being left */
  if(kind.x<.5){al=0.;}else{
   float bend=exp(-max(d,0.)/wide)*fall;vec2 q=s-n*bend*bend*wide*.62/res;vec3 c=vec3(0.);float j=h(gl_FragCoord.xy)*.5,tw=0.;
   if(rush>.004){for(int i=0;i<7;i++){float k=(float(i)+j)/7.;vec2 w=mix(q,lb.xy,k*rush);vec2 l=(w-la.xy)/la.z;c+=texture2D(A,uvOf(ra,l)).rgb*(1.-k*.45);tw+=1.-k*.45;}c/=tw;}else c=deep(A,dA,ra,(q-la.xy)/la.z,hold,1.);
   c*=1.-.50*exp(-max(d,0.)/(wide*.85))*fall;vec2 v=s;c*=1.-dot(v,v)*.62;c*=1.-rush*.55;col=c;}
 }
 float in1=smoothstep(.9,-.9,d);
 if(in1>0.){vec3 c;vec2 l=(s-lb.xy)/lb.z;float edge=exp(min(d,0.)/(m*.035*lb.z+2.))*fall;l+=n*edge*edge*.055;
  if(kind.y>1.5)c=vec3(.929,.941,.957);else{c=deep(B,dB,rb,l,0.,smoothstep(.5,1.05,lb.z));
   float d2=pane(s,lc);if(d2<wide){vec2 n2=normalize((s-lc.xy)*res+1e-4);float w2=m*.17*sqrt(lc.z);if(d2>0.){float b2=exp(-d2/w2);c=deep(B,dB,rb,l-n2*b2*b2*w2*.62/res/lb.z,0.,smoothstep(.5,1.05,lb.z));c*=1.-.5*exp(-d2/(w2*.85));}
    vec3 e=kind.z>1.5?vec3(.929,.941,.957):texture2D(C,uvOf(rc,(s-lc.xy)/lc.z+look*.05)).rgb;c=mix(c,e,smoothstep(.9,-.9,d2));c+=rim(d2,s,lc,2.,1.);}
   c*=1.-dot(l,l)*.62*smoothstep(.2,1.,lb.z);}
  float sheen=(l.x+l.y*.6)-look.x*.8-.12;c+=vec3(.9,.95,1.)*exp(-sheen*sheen*46.)*.13*fall*(1.-smoothstep(.55,1.,lb.z));
  col=mix(col,c,in1);al=max(al,in1);}
 vec3 e=rim(d,s,lb,0.,smoothstep(1.45,.95,lb.z));col+=e;al=max(al,min(1.,max(e.r,max(e.g,e.b))));
 col+=vec3(1.,.86,.70)*rush*.10*exp(-dot((s-lb.xy)*res,(s-lb.xy)*res)/(m*m*.5))*al;gl_FragColor=vec4(col,al);}`;
const SV = `attribute vec3 p;uniform vec3 lb;uniform float go,t,asp,px,on;varying vec4 c;float h(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){float a=fract(p.x+go*(.7+p.y*.6)+t*.012),an=p.z*6.28318,r1=h(p.x*91.),r2=h(p.y*57.);float far=pow(a,2.4);vec2 dir=vec2(cos(an),sin(an))*(.25+r1*1.15);vec2 o=vec2(lb.x*2.,-lb.y*2.)+vec2(dir.x/min(asp,1.),dir.y)*far*1.9+vec2(sin(t*.5+r1*9.),cos(t*.4+r2*9.))*.012;gl_Position=vec4(o,0.,1.);gl_PointSize=px*(.35+far*5.5*r2);float f=smoothstep(0.,.18,a)*smoothstep(1.,.62,a);c=vec4(mix(vec3(.72,.86,1.),vec3(1.,.74,.45),r2),f*on*(.35+.65*r1));}`;
const SF = `precision mediump float;varying vec4 c;void main(){float r=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,r);a=a*a*c.a;gl_FragColor=vec4(c.rgb*a,a*.0);}`;
export function portal(sec, S) {
  const { state, touch, look, through, near, ez, jobs, step } = S, box = sec.querySelector(".zbox"), cv = document.createElement("canvas"); cv.className = "dust"; cv.setAttribute("aria-hidden", "true"); const o = { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" };
  const g2 = cv.getContext("webgl2", o), gl = g2 || cv.getContext("webgl", o); if (!gl) return false;
  const mk = (v, f) => { const p = gl.createProgram(); for (const [y, z] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(y); gl.shaderSource(x, z); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; } return { p, u: new Proxy({}, { get: (c, n) => (c[n] ||= gl.getUniformLocation(p, n)) }) }; };
  const pic = mk(VS, FS), spk = mk(SV, SF); if (!pic || !spk) return false; box.prepend(cv); sec.classList.add("lit");
  const imgs = [...sec.querySelectorAll(".z img")], P = imgs.length, n = P + 1, C = [...sec.querySelectorAll(".zc")], hint = sec.querySelector(".hint"), tex = [], R = 7.2;
  const F = [[0, -.06], [.13, -.19], [.02, -.27], [.13, -.31], [.05, -.34]], PAN = [[.27, .40, .30, .60], [.08, .54, .66, .84], [0, .30, .14, .42], [0, .18, .25, .45]], WIDE = [[.4, .5, .56, .80], [.4, .6, .74, .90], [.4, .5, .22, .34], [.4, .5, .30, .40]], turn = imgs.map(() => ({ x: 0, y: 0, v: 0, w: 0 }));
  const up1 = (src, grey) => { const x = gl.createTexture(), f = grey ? gl.LUMINANCE : gl.RGB; gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, src); const mip = g2 && !grey; if (mip) gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
  let asked = false; const rest = () => new Promise(requestAnimationFrame), load = async () => { asked = true; for (let i = 0; i < P; i++) { if (tex[i]) continue; const a = new Image(), d = new Image(); a.src = imgs[i].dataset.src; d.src = `/img/depth-${["kameng", "troops", "crew", "mountain"][i]}.webp?v=6`; try { await Promise.all([a.decode(), d.decode()]); await rest(); const x = up1(a); await rest(); tex[i] = [x, up1(d, true), a.naturalWidth / a.naturalHeight]; } catch { asked = false; return; } } };
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !asked) load(); }, { rootMargin: "170% 0px" }).observe(sec);
  const qb = gl.createBuffer(), sb = gl.createBuffer(), N = innerWidth < 900 ? 420 : 800; gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: N * 3 }, Math.random), gl.STATIC_DRAW); gl.enableVertexAttribArray(0);
  let W = 1, H = 1; const size = () => { const r = Math.min(devicePixelRatio || 1, innerWidth < 900 ? 2 : 1.5) * S.q(); W = box.clientWidth; H = box.clientHeight; const w = Math.round(W * r), h = Math.round(H * r); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
  const rect = (i, w) => { const r = tex[i][2], a = W / H, p = a > 1 ? WIDE[i] : PAN[i], q = turn[i]; let u = 1, v = 1; if (r > a) u = a / r; else v = r / a; u *= .95; v *= .95; const bx = mix(p[0], p[1], w), by = mix(p[2], p[3], w); q.x = clamp(q.x, -bx, 1 - bx); q.y = clamp(q.y, -by, 1 - by); const x = (1 - u) * (bx + q.x), y = (1 - v) * (by + q.y); return [x, y, x + u, y + v]; };
  let p = 0, was = 1, rush = 0, down = null, moved = 0, cur = -1, now0 = -2, go = 0, lx = 0, ly = 0;
  box.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; moved = 0; });
  addEventListener("pointermove", (e) => { if (!down) return; const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy); if (cur >= 0 && tex[cur]) { const a = W / H, r = tex[cur][2], q = turn[cur]; q.v = -dx / W / Math.max(.14, r / a - 1); q.x += q.v; if (e.pointerType !== "touch") { q.w = -dy / H / Math.max(.14, a / r - 1); q.y += q.w; } } if (moved > 30) hint.classList.add("done"); }, { passive: true });
  const up = () => (down = null); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  box.addEventListener("click", () => { if (moved > 10) return; const b = sec.getBoundingClientRect(), T = p * n, to = Math.min(n, Math.floor(T + .25) + 1.12); scrollTo({ top: scrollY + b.top + to / n * (b.height - H), behavior: "smooth" }); });
  jobs.push((time) => {
    if (!near(sec)) return; size(); const goal = through(sec); p += (goal - p) * ez(.20); if (Math.abs(goal - p) < 1e-5) p = goal;
    const T = p * n, i = Math.min(n - 1, Math.floor(T)), u = clamp((T - i - (i ? .26 : .10)) / (i ? .74 : .90)), k = u * u * (3 - 2 * u), Z = Math.pow(R, k), f = i || W < H ? F[i] : [.20, -.02], c = R / (R - 1), away = 1 - clamp((Z / R - .2) / .8), hang = Math.sin(time / 1700 + i) * .006;
    lx += (look.x - lx) * ez(.16); ly += (look.y - ly) * ez(.16); const fx = f[0] + (lx * .020 + hang * .6) * away, fy = f[1] + (ly * .012 + hang) * away, ax = -fx * c * (Z - 1), ay = -fy * c * (Z - 1), bx = ax + fx * Z, by = ay + fy * Z, bz = Z / R, g = F[Math.min(n - 1, i + 1)], cx = bx + g[0] * bz, cy = by + g[1] * bz, cz = bz / R;
    const v = Math.abs(Math.log(Z / was)); was = Z; rush += (clamp(v * (60 / 60) / step() * 4.2, 0, .34) * (i ? 1 : 0) - rush) * ez(.22); go += (v < 1 ? v : 0) * .16; state.full = T > 1; cur = Math.floor(T + .3) - 1; if (cur >= P) cur = -1;
    const want = T < .30 ? 0 : T < .84 || T > n - .55 ? -1 : (T % 1 > .42 && T % 1 < .86) ? -1 : Math.min(C.length - 1, Math.floor(T + .14)); if (want !== now0) { now0 = want; C.forEach((e, j) => e.classList.toggle("on", j === want)); hint.classList.toggle("on", want === 1 || want === 2); } sec.classList.toggle("white", T > n - .4);
    for (const q of turn) { if (!down) { q.x += q.v * step(); q.y += q.w * step(); } q.v *= Math.pow(.94, step()); q.w *= Math.pow(.94, step()); }
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.BLEND); const A = i - 1, B = i, D = i + 1; if ((A >= 0 && !tex[A]) || (B < P && !tex[B])) return;
    const has = (j) => j >= 0 && j < P && tex[j], wv = (j) => soft((T - j - .6) / 1.1), any = tex[clamp(B, 0, P - 1)] || tex[0]; gl.useProgram(pic.p); const U = pic.u;
    [[A, "A", "dA", "ra"], [B, "B", "dB", "rb"], [D, "C", "dC", "rc"]].forEach(([j, a, d, r], m) => { const x = has(j) || any; gl.activeTexture(gl.TEXTURE0 + m * 2); gl.bindTexture(gl.TEXTURE_2D, x[0]); gl.uniform1i(U[a], m * 2); gl.activeTexture(gl.TEXTURE1 + m * 2); gl.bindTexture(gl.TEXTURE_2D, x[1]); gl.uniform1i(U[d], m * 2 + 1); gl.uniform4f(U[r], ...(has(j) ? rect(j, wv(j)) : [0, 0, 1, 1])); });
    gl.uniform2f(U.res, cv.width, cv.height); gl.uniform2f(U.look, lx + Math.sin(time / 2700) * .16, ly * .7 + Math.cos(time / 3400) * .12); gl.uniform3f(U.la, ax, ay, Z); gl.uniform3f(U.lb, bx, by, bz); gl.uniform3f(U.lc, cx, cy, B >= P ? .0001 : cz); gl.uniform3f(U.kind, A < 0 ? 0 : 1, B >= P ? 2 : 1, D >= P ? 2 : has(D) ? 1 : 1); gl.uniform1f(U.t, time / 1000 % 6283); gl.uniform1f(U.rush, rush); gl.uniform1f(U.hold, clamp((T - i) / .5) * (1 - k));
    gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const lit = B >= P ? 1 - clamp((bz - .3) / .4) : 1; if (lit > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(spk.p); const V = spk.u; gl.uniform3f(V.lb, bx, by, bz); gl.uniform1f(V.go, go); gl.uniform1f(V.t, time / 1000 % 6283); gl.uniform1f(V.asp, W / H); gl.uniform1f(V.px, cv.height / 844 * 2.4); gl.uniform1f(V.on, lit * (.30 + clamp(rush * 4))); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, N); }
  });
  return true;
}
