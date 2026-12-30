// The intelligence within: the portrait is never altered. A core of light in the chest listens, thinks and
// speaks. Light travels along the seams of the jacket carrying the real sound; rings turn around the body.
const FS = `precision highp float;uniform sampler2D T,G,H;uniform vec2 R,o;uniform float t,s,L,I,sp,li,th,rv,fall,px;
const vec2 S=vec2(747.,1347.);const vec2 C=vec2(347.,632.);
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
/* five arcs that drift apart at rest and close into one circle when he speaks */
float enso(vec2 d,float r,float w,float turn,float open){float a=fract(atan(d.y,d.x)/6.28318+turn),l=length(d),v=0.;for(int i=0;i<5;i++){float f=float(i);float rr=r*(1.+open*(f==0.?.16:f==1.?-.13:f==2.?.05:f==3.?.24:-.05));float b=fract(a+open*.05*sin(t*.4+f*2.));float g=smoothstep(-.004,.004,b-f*.2)*smoothstep(-.004,.004,(f+1.)*.2-b);v+=g*smoothstep(w+1.2/s,w*.25,abs(l-rr));}return v;}
vec2 orbit(vec2 d,float r,float tilt,float ro,float seg,float sd){float c=cos(ro),n=sin(ro);d=vec2(d.x*c+d.y*n,-d.x*n+d.y*c);vec2 e=vec2(d.x,d.y/tilt);float l=length(e),g=length(vec2(e.x,e.y/tilt))/l;float w=abs(l-r)/g*1.;float a=atan(e.y,e.x);float dash=smoothstep(.30,.42,abs(fract(a/6.28318*seg+t*sd)-.5));
 float ln=smoothstep(1.5/s+.7,.2,w)*mix(.28,1.,dash);float bead=exp(-pow(length(vec2(cos(a+t*sd*4.),sin(a+t*sd*4.))-vec2(1.,0.))*7.,2.))*exp(-w*.16);return vec2(ln+bead*1.6,d.y);}
void main(){vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);vec2 u=f/R;float br=sin(t*1.25);vec2 p=(f-o)/s;p.x+=px*6.*smoothstep(1300.,200.,p.y);p=(p-vec2(373.,1100.))/(1.+.0045*br*smoothstep(1000.,500.,p.y))+vec2(373.,1100.);
 vec2 d=p-C;float r=length(d);float beat=.5+.5*sin(t*1.7);
 vec3 ice=vec3(.62,.86,1.),pearl=vec3(1.,.97,.92),warm=vec3(1.,.80,.58);vec3 hue=mix(ice,pearl,sp*.55);hue=mix(hue,warm,th*.0+sp*L*.35);
 /* room: night water and mist */
 float hz=(o.y+870.*s)/R.y;float yy=u.y-hz;vec3 c=mix(vec3(.018,.030,.052),vec3(.062,.115,.175),smoothstep(-.70,0.,yy));
 if(yy>0.){float w=n2(vec2(p.x*.012/(yy*5.+.25),yy*90.-t*.5));c=mix(vec3(.070,.125,.185),vec3(.010,.017,.028),smoothstep(0.,.24,yy))*(.82+.3*w);float rp=sin(length(vec2(d.x*.35,yy*R.y/s*2.6))*.06-t*5.)*exp(-abs(d.x)*.0032)*exp(-yy*7.);c+=hue*rp*.055*(.25+L*1.8)*sp;}
 c+=vec3(.05,.09,.13)*exp(-abs(yy)*26.)*(.7+.5*n2(vec2(p.x*.004+t*.03,yy*30.)));
 vec2 sg=f/R.y*70.,gc=floor(sg);float st=step(.988,h1(gc))*smoothstep(.16,.0,length(fract(sg)-.5));c+=st*.5*(.5+.5*sin(t+h1(gc+2.)*40.))*smoothstep(0.,-.3,yy);
 c+=hue*exp(-r*.0042)*(.07+.05*beat+.20*L*sp+.10*I*li)*smoothstep(.0,1.,rv);
 /* rings around the body: the far half passes behind him */
 float fast=1.+th*5.+sp*1.2;vec2 a1=orbit(d-vec2(0.,40.),470.,.20,.10+.03*sin(t*.3),3.,.018*fast),a2=orbit(d-vec2(0.,-10.),410.,.27,-.24+.03*cos(t*.23),5.,-.026*fast),a3=orbit(d-vec2(0.,90.),530.,.15,.02,9.,.012*fast);
 float amp=(.20+.5*th+.30*sp+.22*li)*smoothstep(.25,.9,rv);
 c+=ice*amp*(a1.x*step(a1.y,0.)+a2.x*step(a2.y,0.)+a3.x*.6*step(a3.y,0.))*.8;
 /* him */
 vec2 uv=p/S;float inb=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);vec4 m=texture2D(T,uv)*inb;vec3 lt=texture2D(G,uv).rgb*inb;float al=m.a*smoothstep(fall,fall-230.,p.y);vec3 me=m.a>0.?m.rgb/max(m.a,.001):vec3(0.);
 float head=smoothstep(330.,420.,p.y);me=mix(me,me*vec3(.88,.95,1.05),.45*head);me=pow(me,vec3(.86))*mix(1.10,1.02,head);
 float g=lt.g*1.0;float out1=texture2D(H,vec2(g*.98+.01,.5)).r;               /* the sound itself, travelling outwards */
 float flow=pow(.5+.5*sin(g*26.-t*5.5),6.),inn=pow(.5+.5*sin(g*22.+t*7.),7.),shim=pow(.5+.5*sin(g*60.-t*14.+sin(t*2.)*2.),5.);
 float e=.085+.05*beat*(1.-g)+sp*(out1*1.15+flow*.18)+li*(inn*(.18+1.5*I)+.05)+th*(shim*.65+.12);e*=smoothstep(0.,.35,rv*1.9-g);
 me+=hue*lt.r*e*1.75*head;me+=hue*lt.b*head*(.05+.30*out1*sp+.22*I*li+.12*th);
 me+=hue*exp(-r*.0105)*(.05+.03*beat+.42*L*sp+.24*I*li+.12*th)*head*(.35+dot(me,vec3(.5)));
 c=mix(c,me,al);
 /* the core */
 float lv=max(L*sp,I*li);float rr=44.*(1.+.16*lv+.03*beat);float k=smoothstep(.12,.5,rv);
 float ring=enso(d,rr,1.7,t*(.05+.5*th),(1.-sp*.92)*(1.-li*.6)),in2=enso(d,rr*.56,1.1,-t*(.09+.9*th),(1.-sp)*.8);
 float glow=exp(-r*r/(2.*pow(11.+15.*lv+2.*beat,2.))),halo=exp(-r*.040)*(.30+.9*lv+.25*th);
 c+=k*(pearl*glow*(.85+.5*lv)+hue*halo*.55+pearl*ring*.95+hue*in2*.75);
 /* near half of the rings passes in front */
 c+=ice*amp*(a1.x*step(0.,a1.y)+a2.x*step(0.,a2.y)+a3.x*.6*step(0.,a3.y))*(1.-.35*al)*smoothstep(fall+80.,fall-160.,p.y);
 /* motes drawn in while listening, released while speaking */
 for(int i=0;i<3;i++){float fi=float(i);float an=atan(d.y,d.x)*7.+fi*2.1;float cell=floor(an);float sd=h1(vec2(cell,fi));float tr=fract(sd+t*(.10+.12*sd)*(1.+th)*(li>sp?-1.:1.));float rad=60.+tr*430.;float w=length(vec2((fract(an)-.5)/7.*r,r-rad));c+=hue*smoothstep(3.2,.3,w)*sin(tr*3.14159)*(.10+.65*max(li*(.3+I),sp*(.2+L))+.4*th)*k;}
 float sc=exp(-abs(p.y-(1250.-rv*1500.))*.02)*step(rv,.99);c+=ice*sc*.55;c*=mix(.0,1.,smoothstep(0.,.12,rv));
 vec2 v=u-.5;c*=1.-dot(v,v)*.65;c+=(h1(f)-.5)*.006;gl_FragColor=vec4(c,1.);}`;
const pic = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function core(cv) {
  const gl = cv.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" }); if (!gl) return null;
  const [man, light] = await Promise.all([pic("/img/ilmaz.webp?v=4"), pic("/img/ilmaz-light.png?v=4")]);
  const sh = (y, z) => { const x = gl.createShader(y); gl.shaderSource(x, z); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(x)); return x; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const al = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); const N = 64, past = new Uint8Array(N);
  const tex = (n, up) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); up(); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  tex(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, man)); tex(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, light)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); tex(2, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, N, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, past));
  const u = new Proxy({}, { get: (c, n) => (c[n] ||= gl.getUniformLocation(p, n)) }); gl.uniform1i(u.T, 0); gl.uniform1i(u.G, 1); gl.uniform1i(u.H, 2);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let alive = false, t0 = 0, last = 0, voice = () => 0, ear = () => 0, mode = "", sp = 0, li = 0, th = 0, L = 0, I = 0, rv = 0, px = 0, tx = 0, q = Math.min(devicePixelRatio || 1, 2) * (innerWidth < 900 ? .85 : .8), slow = 0;
  const draw = (now) => {
    if (!alive) return; requestAnimationFrame(draw); t0 ||= now; const gap = now - last; if (gap < 14) return; last = now; const dt = Math.min(.05, gap / 1000);
    if (gap > 42 && gap < 400) { if (++slow > 24 && q > .5) { q *= .8; slow = 0; } } else if (slow) slow--;
    const w = Math.round(cv.clientWidth * q), h = Math.round(cv.clientHeight * q); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h);
    const e = (x) => 1 - Math.exp(-dt * x), V = mode === "talk" ? voice() : 0, M = mode === "listen" ? ear() : 0;
    L += (V - L) * e(V > L ? 34 : 11); I += (M - I) * e(M > I ? 26 : 8); sp += ((mode === "talk") - sp) * e(5); li += ((mode === "listen") - li) * e(5); th += ((mode === "think") - th) * e(7); rv += (1 - rv) * e(1.5); if (rv > .995) rv = 1; px += (tx - px) * e(2.5);
    for (let n = Math.max(1, Math.round(dt * 80)); n--;) { past.copyWithin(1, 0); past[0] = Math.min(255, L * 300); } gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 1, gl.LUMINANCE, gl.UNSIGNED_BYTE, past);
    /* framing: head clear of the top bar, folded arms above the words, on any screen */
    const tall = h > w * 1.1, s = tall ? Math.min(w * .90 / 747, h * .56 / 1030) : Math.min(h * .74 / 1030, w * .62 / 747), ox = w / 2 - 373 * s, oy = h * (tall ? .145 : .10);
    gl.uniform2f(u.R, w, h); gl.uniform2f(u.o, ox, oy); gl.uniform1f(u.t, calm ? 1 : (now - t0) / 1000); for (const [n, x] of Object.entries({ s, L, I, sp, li, th, rv, px: calm ? 0 : px, fall: tall ? 1240 : 1180 })) gl.uniform1f(u[n], x); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  addEventListener("pointermove", (e) => { tx = e.clientX / innerWidth * 2 - 1; }, { passive: true });
  return { start(v, m) { voice = v; ear = m; t0 = 0; rv = calm ? 1 : 0; past.fill(0); if (!alive) { alive = true; last = 0; requestAnimationFrame(draw); } }, stop() { alive = false; }, mode(m) { mode = m; } };
}
