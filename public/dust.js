// Photographs made of light. Every picture is a cloud of points hung at its true depth; from one place it is a
// photograph, and between pictures the camera swings round the cloud while the points become the next one.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, x) => a + (b - a) * x, soft = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const COMMON = `precision highp float;uniform vec4 ra,rb;uniform vec3 eye;uniform float asp,t,rel;uniform sampler2D A,B,dA,dB;
mat3 turn(vec2 a){float c=cos(a.x),s=sin(a.x),d=cos(a.y),e=sin(a.y);return mat3(c,0.,-s,0.,1.,0.,s,0.,c)*mat3(1.,0.,0.,0.,d,e,0.,-e,d);}`;
const PV = COMMON + `attribute vec3 p;uniform float m,px,first,last;uniform vec2 yaw;uniform float spinG,sgn;uniform vec3 fing;varying vec4 vc;
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){vec2 s=p.xy;float id=p.z,r1=h(id),r2=h(id+1.7),r3=h(id+4.1);vec2 ua=mix(ra.xy,ra.zw,s),ub=mix(rb.xy,rb.zw,s);float za=texture2D(dA,ua).r,zb=texture2D(dB,ub).r;vec3 ca=texture2D(A,ua).rgb,cb=texture2D(B,ub).rgb;
 /* near things leave first, far things last, so the picture opens like a curtain */
 float dl=mix(1.-za,r1,.40)*.30,mi=clamp((m-dl)/(1.-.30),0.,1.);mi=mi*mi*(3.-2.*mi);float e=sin(3.14159*mi);if(first>.5){e=1.-mi;za=.5;}if(last>.5){e=mi*.9;zb=.5;}
 float z=(mix(za,zb,mi)-.42)*rel;vec2 q=(s*2.-1.)*vec2(asp,1.);const float D=2.4;vec3 P=vec3(q*(1.-z/D),z);
 /* between pictures the points gather into a turning globe, most of them on its lines */
 float lon=6.28318*r1,sl=2.*r2-1.;if(r3<.34)lon=floor(r1*18.)/18.*6.28318;else if(r3<.62){sl=sin((floor(r2*11.)-5.)/11.*3.0);}float cl=sqrt(max(0.,1.-sl*sl)),R=min(asp*.86,.66)*(1.+.012*sin(t*1.4+r1*30.));vec3 G=vec3(cl*sin(lon),sl,cl*cos(lon))*R;
 float far=step(.93,r3);G=mix(G,normalize(vec3(r1,r2,h(id+9.))-.5+.001)*R*(1.25+1.6*r2)*vec3(1.,1.,.8),far);G=turn(vec2(t*.16+spinG,.38))*G;G.y+=.10;
 float w0=smoothstep(.0,.72,e);w0=w0*w0*(3.-2.*w0);vec3 rn=vec3(r1,r2,r3)-.5;float mid=4.*w0*(1.-w0);
 vec3 fl=vec3(sin(P.y*2.6+t*.5+r2*2.),cos(P.x*2.2-t*.4+r3*2.),sin(P.x*1.8+P.y*2.+t*.35));P=mix(P,G,w0)+(rn*.42+fl*.16)*mid*vec3(max(asp,.7),1.,1.);
 float swirl=mid*1.1*(.5+r1*.5);P=turn(vec2(swirl*sgn,0.))*P;P=turn(yaw)*P;float back=w0*smoothstep(R*.25,-R*.6,P.z)*(1.-far);float w=D-P.z;if(w<.12){gl_Position=vec4(2.,2.,2.,1.);vc=vec4(0.);return;}vec2 o=P.xy*D/w;
 o.x+=first*w0*step(1.,asp)*asp*.42;
 vec2 f=(o-fing.xy*vec2(asp,1.));float fd=dot(f,f),k=fing.z*exp(-fd*9.);o+=f/(sqrt(fd)+.05)*k*.24+vec2(-f.y,f.x)*k*.9;
 gl_Position=vec4(o.x/asp,o.y,0.,1.);float big=D/w;gl_PointSize=clamp(px*big*mix(1.,.46+.62*r3*r3+far*.5,w0)*(1.+k*.4),1.,26.);
 float cm=smoothstep(.38,.62,mi+(r2-.5)*.3);vec3 c=mix(ca,cb,cm);float tw=.75+.25*sin(t*2.+r1*50.);if(first>.5){c=mix(vec3(.62,.78,1.)*tw,cb,smoothstep(.25,.95,mi));}if(last>.5)c=ca;
 {float gm=dot(c,vec3(.33));vec3 gold=mix(vec3(.55,.76,1.),vec3(1.,.80,.56),smoothstep(-.6,.8,P.y/R+P.x/R*.6));c=mix(c,gold*(.55+gm*.9),w0*.62*(1.-last));c+=c*w0*.35;}float al=1.;if(first>.5)al=mix(step(h(id+6.3),.42)*tw,1.,smoothstep(.15,.7,mi+r3*.2));al*=smoothstep(.12,.6,w)*(1.-back*.78);if(last>.5){c=mix(c,vec3(.929,.941,.957),smoothstep(.35,.8,mi));al*=1.-smoothstep(.55,.95,mi);}vc=vec4(c,al);}`;
const PF = `precision highp float;varying vec4 vc;uniform float m,first;void main(){vec2 d=gl_PointCoord-.5;float r=length(d);float a=mix(1.,smoothstep(.5,.22,r),max(first*step(m,.9),smoothstep(0.,.10,m)*smoothstep(1.,.92,m)));if(vc.a*a<.01)discard;gl_FragColor=vec4(vc.rgb,1.)*vc.a*a;}`;
const QV = `attribute vec3 p;varying vec2 s;void main(){s=p.xy*.5+.5;gl_Position=vec4(p.xy,0.,1.);}`;
const QF = COMMON + `varying vec2 s;uniform float hold,gone,here;uniform vec2 lean;uniform vec3 fing;uniform sampler2D N;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
void main(){vec2 c=vec2(.5,.46),v=s;float d=texture2D(dA,mix(ra.xy,ra.zw,v)).r;
 /* the camera pulls back while the lens closes in: the background swells and the person stays put */
 for(int i=0;i<3;i++){float far=1.-d;vec2 w=c+(s-c)/(1.+far*.20*hold)-lean*(d-.42)*vec2(1.,1.);v=w;d=texture2D(dA,clamp(mix(ra.xy,ra.zw,v),0.002,.998)).r;}
 vec3 k=texture2D(A,clamp(mix(ra.xy,ra.zw,v),0.002,.998)).rgb;
 float n=ns(s*vec2(asp,1.)*26.)*.6+ns(s*vec2(asp,1.)*70.)*.4,g=mix(n,1.-d,.55),a=1.;a*=smoothstep(gone*1.25-.2,gone*1.25,g+.0001);float a2=smoothstep(1.2-here*1.35,1.35-here*1.35+.02,1.-g*.0-n*.9);a*=here<1.?a2:1.;if(gone<=0.&&here>=1.)a=1.;
 float edge=(gone>0.||here<1.)?a*(1.-a)*4.:0.;k+=vec3(1.,.75,.5)*edge*.6;
 vec2 b=s-.5;k*=1.-dot(b,b)*.55;float sw=(s.x*.7+s.y*.3)-mix(-.5,1.6,hold);k+=k*exp(-sw*sw*30.)*.10;gl_FragColor=vec4(k*a,a);}`;
export function dust(sec, S) {
  const { state, touch, look, through, near, ez, jobs, step } = S, box = sec.querySelector(".zbox"), cv = document.createElement("canvas"); cv.className = "dust"; cv.setAttribute("aria-hidden", "true");
  const gl = cv.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" }); if (!gl || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 4) return false;
  const mk = (v, f) => { const p = gl.createProgram(); for (const [y, z] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(y); gl.shaderSource(x, z); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; } const u = new Proxy({}, { get: (c, n) => (c[n] ||= gl.getUniformLocation(p, n)) }); return { p, u }; }, dots = mk(PV, PF), quad = mk(QV, QF); if (!dots || !quad) return false;
  box.prepend(cv); sec.classList.add("lit"); const imgs = [...sec.querySelectorAll(".z img")], n = imgs.length, C = [...sec.querySelectorAll(".zc")], hint = sec.querySelector(".hint"), tex = [];
  const PAN = [[.30, .40, .55, .66], [.12, .54, .72, .86], [.0, .26, .25, .45], [.0, .16, .25, .45]], turn = imgs.map(() => ({ x: 0, v: 0 }));
  const put = (src, small) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, small ? gl.LUMINANCE : gl.RGB, small ? gl.LUMINANCE : gl.RGB, gl.UNSIGNED_BYTE, src); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
  let asked = false; const load = async () => { asked = true; for (let i = 0; i < n; i++) { const a = new Image(), d = new Image(); a.src = imgs[i].dataset.full || imgs[i].src; d.src = `/img/depth-${["kameng", "troops", "crew", "mountain"][i]}.webp?v=5`; try { await Promise.all([a.decode(), d.decode()]); await new Promise(requestAnimationFrame); tex[i] = [put(a), put(d, true), a.naturalWidth / a.naturalHeight]; } catch { asked = false; return; } } };
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !asked) load(); }, { rootMargin: "250% 0px" }).observe(sec);
  const qb = gl.createBuffer(), db = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), gl.STATIC_DRAW);
  let count = 0, gap = 4, W = 0, H = 0, R = 0; const size = () => { const r = Math.min(devicePixelRatio || 1, innerWidth < 900 ? 2 : 1.5) * S.q(); W = box.clientWidth; H = box.clientHeight; const w = Math.round(W * r), h = Math.round(H * r); if (cv.width === w && cv.height === h) return; cv.width = w; cv.height = h; R = r; const most = innerWidth < 900 ? 95000 : 190000, c = Math.round(Math.sqrt(most * w / h)), l = Math.round(most / c); gap = w / c; const a = new Float32Array(c * l * 3), o = [...Array(l).keys()]; let k = 0; for (const j of o) for (let i = 0; i < c; i++) { a[k++] = (i + Math.random()) / c; a[k++] = (j + Math.random()) / l; a[k++] = (i * 7 + j * 131) % 9973 + ((i * 31 + j * 17) % 101) / 101; } count = c * l; gl.bindBuffer(gl.ARRAY_BUFFER, db); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); };
  const rect = (i, w) => { const r = tex[i][2], a = W / H, P = PAN[i], tr = turn[i]; let u = 1, v = 1; if (r > a) u = a / r; else v = r / a; u *= .94; v *= .94; const bx = mix(P[0], P[1], w); tr.x = clamp(tr.x, -bx, 1 - bx); const cx = clamp(bx + tr.x), cy = mix(P[2], P[3], w), x = (1 - u) * cx, y = (1 - v) * cy; return [x, y + v, x + u, y]; };
  let p = 0, down = null, moved = 0, cur = -1, now0 = -2, fx = 0, fy = 0, fs = 0, spin = 0, sv = 0, turnG = 0;
  box.addEventListener("pointerdown", (e) => { down = e.clientX; moved = 0; }); addEventListener("pointermove", (e) => { if (down === null) return; const d = e.clientX - down; down = e.clientX; moved += Math.abs(d); if (cur >= 0 && tex[cur]) { const over = Math.max(.12, tex[cur][2] / (W / H) - 1); turn[cur].v = -d / W / over; turn[cur].x += turn[cur].v; } sv += d / W * .12; if (moved > 30) hint.classList.add("done"); }, { passive: true }); const up = () => (down = null); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  box.addEventListener("click", () => { if (moved > 10) return; const b = sec.getBoundingClientRect(), T = p * (n + 1), to = Math.min(n + 1, Math.floor(T + .02) + 1.18); scrollTo({ top: scrollY + b.top + to / (n + 1) * (b.height - H), behavior: "smooth" }); });
  jobs.push((time) => {
    if (!near(sec)) return; size(); const goal = through(sec); p += (goal - p) * ez(.13); if (Math.abs(goal - p) < 1e-5) p = goal;
    // T runs from the dark (0) through the photographs (1 to n) into white (n + 1). Each unit is a pause, then a passage.
    const T = p * (n + 1), i = Math.min(n, Math.floor(T)), fr = T - i, wait = i === 0 ? .12 : .46, m = clamp((fr - wait) / (1 - wait)), a = i - 1, b = i; state.full = T > .9; cur = m < .5 ? a : b < n ? b : -1; if (cur >= n) cur = -1;
    const want = T < .42 ? 0 : fr < wait + .10 && i > 0 ? i : fr > .93 && i < n ? i + 1 : -1; if (want !== now0) { now0 = want; C.forEach((e, j) => e.classList.toggle("on", j === want)); hint.classList.toggle("on", want === 1 || want === 2); } sec.classList.toggle("white", T > n + .7);
    gl.viewport(0, 0, cv.width, cv.height); const dark = clamp(T / .9), wh = i === n ? soft((m - .30) / .55) : 0, al = Math.max(dark, wh); gl.clearColor(mix(.016, .929, wh) * al, mix(.024, .941, wh) * al, mix(.043, .957, wh) * al, al); gl.clear(gl.COLOR_BUFFER_BIT);
    const A = Math.max(0, a), B = Math.min(n - 1, b); if (!tex[A] || !tex[B]) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const q of turn) { if (down === null) q.x += q.v * step(); q.v *= Math.pow(.93, step()); } spin += sv * step(); turnG += sv * 5 * step(); sv *= Math.pow(.90, step()); spin *= Math.pow(.97, step());
    const inside = touch.on && moved < 1e9, r = cv.getBoundingClientRect(); fs += ((inside ? 1 : 0) - fs) * ez(inside ? .15 : .06); if (inside) { fx += ((touch.x - r.left) / W * 2 - 1 - fx) * ez(.3); fy += (1 - (touch.y - r.top) / H * 2 - fy) * ez(.3); }
    const wv = (j) => soft((T - j - .72) / 1.0), rA = rect(A, wv(A)), rB = rect(B, wv(B)), asp = W / H, sway = Math.sin(time / 2600);
    const set = (o, x, y, rx, ry) => { gl.useProgram(o.p); [[tex[x][0], "A"], [tex[y][0], "B"], [tex[x][1], "dA"], [tex[y][1], "dB"]].forEach(([q, nm], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, q); gl.uniform1i(o.u[nm], k); }); gl.uniform4f(o.u.ra, ...rx); gl.uniform4f(o.u.rb, ...ry); gl.uniform1f(o.u.asp, asp); gl.uniform1f(o.u.t, time / 1000 % 1000); gl.uniform1f(o.u.rel, 1.15); gl.uniform3f(o.u.fing, fx, fy, fs * (m > 0 && m < 1 ? 1 : 0)); };
    const bind = (q) => { gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); };
    const flat = (x, rx, hold, gone, here) => { set(quad, x, x, rx, rx); bind(qb); gl.uniform1f(quad.u.hold, hold); gl.uniform1f(quad.u.gone, gone); gl.uniform1f(quad.u.here, here); const quiet = here < 1 ? here : 1 - gone; gl.uniform2f(quad.u.lean, (look.x * .055 + spin * .35 + sway * .012) * quiet, (-look.y * .035 + Math.cos(time / 3300) * .008) * quiet); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const hA = a >= 0 ? clamp((T - a - .85) / .75) : 0;
    if (m > 0 && m < 1 && (i > 0 || T > 0)) { set(dots, A, B, rA, rB); bind(db); const e = Math.sin(Math.PI * m), dir = i % 2 ? 1 : -1; gl.uniform1f(dots.u.m, m); gl.uniform1f(dots.u.px, gap * 1.9); gl.uniform1f(dots.u.first, a < 0 ? 1 : 0); gl.uniform1f(dots.u.last, b >= n ? 1 : 0); const back = a < 0 ? Math.pow(1 - m, 1.4) : b >= n ? Math.pow(m, 1.4) : e; gl.uniform2f(dots.u.yaw, dir * back * .22 + (spin * 1.6 + look.x * .25) * back, back * .05 - look.y * .15 * back); gl.uniform1f(dots.u.spinG, m * 1.6 * dir + turnG); gl.uniform1f(dots.u.sgn, dir); gl.drawArrays(gl.POINTS, 0, count); }
    if (a < 0 && m <= 0) { set(dots, A, B, rA, rB); bind(db); gl.uniform1f(dots.u.m, .0001); gl.uniform1f(dots.u.px, gap * 1.9); gl.uniform1f(dots.u.first, 1); gl.uniform1f(dots.u.last, 0); gl.uniform2f(dots.u.yaw, -.22 + spin * 1.6 + look.x * .25, .05 - look.y * .15); gl.uniform1f(dots.u.spinG, turnG); gl.uniform1f(dots.u.sgn, 1); gl.drawArrays(gl.POINTS, 0, count); }
    if (a >= 0 && m < .2) flat(A, rA, hA, soft(m / .2) * .999, 1);
    if (b < n && m > .84) flat(B, rB, 0, 0, Math.min(.999, soft((m - .84) / .16)));
  });
  return true;
}
