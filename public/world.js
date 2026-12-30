// The world behind the page: still water, mist, levitating stones, and a circle that is only whole from
// two places, the first screen and the last. Scrolling moves the camera; the light goes from night to dawn.
const FS = `precision highp float;uniform vec2 r,m,sh;uniform float t,s,k,d,f;uniform vec3 ro,sun,rip;uniform mat3 V;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h1(i),h1(i+vec2(1,0)),q.x),mix(h1(i+vec2(0,1)),h1(i+1.),q.x),q.y);}
vec3 sky(vec3 d3){float y=max(d3.y,0.),dawn=smoothstep(.45,1.,s);
 vec3 lo=mix(vec3(.105,.165,.235),vec3(.64,.45,.36),dawn),mid=mix(vec3(.030,.055,.092),vec3(.20,.225,.31),dawn),hi=mix(vec3(.008,.014,.028),vec3(.045,.075,.135),dawn);
 vec3 c=mix(mix(lo,mid,smoothstep(0.,.20,y)),hi,smoothstep(.12,.75,y));
 float a=max(dot(d3,sun),0.);c+=mix(vec3(.16,.24,.33),vec3(.62,.36,.2),dawn)*(pow(a,22.)*.34+pow(a,220.)*.4);c+=mix(vec3(.80,.90,1.),vec3(1.,.86,.70),dawn)*smoothstep(.99872,.99898,a)*mix(.62,.95,dawn);
 float mist=n2(vec2(atan(d3.x,d3.z)*5.+t*.018,y*24.))*.6+n2(vec2(atan(d3.x,d3.z)*11.-t*.012,y*50.))*.4;c+=lo*mist*exp(-y*15.)*.42;
 vec2 sg=vec2(atan(d3.x,d3.z),d3.y)*150.,g=floor(sg);float sl=length(fract(sg)-.5);float st=step(.9965,h1(g))*(smoothstep(.20,.03,sl)+smoothstep(.5,.1,sl)*.18)*(.5+.5*sin(t*.8+h1(g+3.)*40.));c+=st*(1.-dawn)*smoothstep(.10,.5,y)*.42;return c;}
/* pieces of the circle: each hangs at its own depth, sized to line up from one eye point */
vec4 arcs(vec3 o,vec3 q,vec3 E,vec3 C,float R,float turn,inout float T){vec4 best=vec4(0.);
 for(int i=0;i<5;i++){float fi=float(i),kk=i==0?.60:i==1?1.55:i==2?.82:i==3?2.05:1.14;vec3 c=E+(C-E)*kk;float tt=(c.z-o.z)/q.z;if(tt<.15||tt>T)continue;vec3 p=o+q*tt;if(p.y<0.)continue;vec2 v=p.xy-c.xy;float rr=R*kk,w=max(.050*kk,tt/(r.y*f)*2.4),l=length(v),e=abs(l-rr)/w;
  float px=tt/(r.y*f)*2.2/w;float a=fract(atan(v.y,v.x)/6.28318+turn);float seg=smoothstep(-.0016,-.0002,a-fi*.2)*smoothstep(-.0016,-.0002,(fi+1.)*.2-a);if(i==0)seg=max(seg,smoothstep(.9984,.9998,a));if(i==4)seg=max(seg,smoothstep(.0016,.0002,a));float al=smoothstep(1.+px,1.-px,e)*seg;
  float gs=smoothstep(-.02,.02,a-fi*.2)*smoothstep(-.02,.02,(fi+1.)*.2-a);if(i==0)gs=max(gs,smoothstep(.98,1.02,a));if(i==4)gs=max(gs,smoothstep(.02,-.02,a));float gl=exp(-max(abs(l-rr)-w,0.)*7./kk)*.10*gs;if(al<.01&&gl<.004)continue;float z=sqrt(max(0.,1.-e*e));vec3 N=normalize(vec3(v/l*(l-rr)/w,-z));float up=.5+.5*reflect(q,N).y;
  vec3 col=mix(vec3(.10,.13,.17),vec3(1.,.97,.93),smoothstep(.25,.95,up*.55+z*.55));col*=1.+k*.5;{float sh2=E.z>1.?smoothstep(.03,.2,s):smoothstep(.03,.10,s);al*=sh2;gl*=sh2;}vec4 x=vec4(col*al+vec3(.75,.86,1.)*gl*(1.-al)*(1.+k*2.),min(1.,al+gl*.6));best=best+x*(1.-best.a);}
 return best;}
float stone(vec3 o,vec3 q,vec3 c,vec3 e,out vec3 N){vec3 a=(o-c)/e,b=q/e;float A=dot(b,b),B=dot(a,b),D=B*B-A*(dot(a,a)-1.);if(D<0.)return 1e5;float x=(-B-sqrt(D))/A;N=normalize((a+b*x)/e);return x>.05?x:1e5;}
vec3 look(vec3 o,vec3 q,out float T){vec3 c=sky(q);T=1e5;vec3 N,n;
 for(int i=0;i<6;i++){float fi=float(i);bool a=i<3;float j=a?fi:fi-3.;vec3 e=a?vec3(1.05-j*.27,.23-j*.025,.95-j*.25):vec3(.62-j*.15,.15-j*.02,.58-j*.14);
  vec3 p=a?vec3(-2.75,.34+j*.64,10.6):vec3(3.1,.30+j*.46,20.5);p.y+=.05*sin(t*.5+fi*1.7)+k*.05*sin(t*6.+fi);p.x+=.06*sin(fi*2.4);float x=stone(o,q,p,e,n);if(x<T){T=x;N=n;}}
 if(T<9e4){vec3 R=reflect(q,N);float F=.03+.6*pow(1.-max(dot(-q,N),0.),4.);vec3 b=vec3(.016,.020,.027)*(1.+1.4*max(N.y,0.));b+=sky(vec3(R.x,abs(R.y),R.z))*F;b+=pow(max(dot(N,sun),0.),2.)*mix(vec3(.10,.14,.2),vec3(.5,.30,.2),smoothstep(.45,1.,s))*.35;c=mix(b,sky(vec3(q.x,.01,q.z)),1.-exp(-T*.022));}
 vec4 A=arcs(o,q,vec3(0.,1.1,0.),vec3(0.,3.15,7.),2.75,.13,T);c=c*(1.-A.a)+A.rgb;A=arcs(o,q,vec3(0.,1.25,17.),vec3(0.,3.2,24.),2.45,.31,T);c=c*(1.-A.a)+A.rgb;return c;}
float wave(vec2 p){float w=0.;w+=(n2(p*.55+t*.10)+n2(p*1.3-t*.13)*.45)*.020;
 for(int i=0;i<2;i++){vec2 c=i==0?vec2(-2.75,10.6):vec2(3.1,20.5);float l=length(p-c);w+=.0065*sin(l*7.-t*.9)*exp(-l*.34)*smoothstep(.5,1.2,l);}
 float l=length(p-rip.xy);w+=rip.z*.011*sin(l*9.-t*4.2)*exp(-l*.9);l=length(p-vec2(0.,mix(7.,24.,step(.5,s))));w+=k*.02*sin(l*6.-t*7.)*exp(-l*.28);return w;}
void main(){vec2 p=(gl_FragCoord.xy*2.-r)/r.y-sh;vec3 q=normalize(V*vec3(p,f));float T;vec3 c;
 if(q.y<-.0008){float w=-ro.y/q.y;vec3 P=ro+q*w;float e=.02+w*.0025,h=wave(P.xz),fl=1./(1.+w*.05);vec3 N=normalize(vec3((h-wave(P.xz+vec2(e,0.)))/e*fl,1.,(h-wave(P.xz+vec2(0.,e)))/e*fl));vec3 R=reflect(q,N);R.y=abs(R.y)+.0005;float T2;c=look(P,R,T2);
  float F=.10+.86*pow(1.-max(dot(-q,N),0.),3.2);c=c*F+vec3(.006,.012,.020)*(1.-F);c=mix(sky(vec3(q.x,.004,q.z)),c,exp(-w*.016));vec3 z=look(ro,q,T);if(T<w)c=z;else{vec4 A=arcs(ro,q,vec3(0.,1.1,0.),vec3(0.,3.15,7.),2.75,.13,w);c=c*(1.-A.a)+A.rgb;A=arcs(ro,q,vec3(0.,1.25,17.),vec3(0.,3.2,24.),2.45,.31,w);c=c*(1.-A.a)+A.rgb;}}
 else c=look(ro,q,T);
 vec2 u=gl_FragCoord.xy/r-.5;c*=1.-dot(u,u)*.75;c*=d;c=c/(1.+c*.22);c=pow(max(c,0.),vec3(.86));c+=(h1(gl_FragCoord.xy)-.5)*.006;gl_FragColor=vec4(c,1.);}`;
const mix = (a, b, x) => a + (b - a) * x, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * x * (x * (x * 6 - 15) + 10); };
export function world(cv) {
  const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" }); if (!gl) return null;
  const sh = (y, z) => { const o = gl.createShader(y); gl.shaderSource(o, z); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const al = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const u = new Proxy({}, { get: (c, n) => (c[n] ||= gl.getUniformLocation(p, n)) }), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let k = 0, want = 0, last = 0, pos = -1, scale = innerWidth < 900 ? .8 : .7, slow = 0, px = 0, py = 0, tx = 0, ty = 0, rx = 0, rz = 6, ra = 0, on = true;
  const size = () => { cv.width = Math.round(innerWidth * scale); cv.height = Math.round(cv.clientHeight * scale); gl.viewport(0, 0, cv.width, cv.height); };
  /* the world grows quiet behind words and brightens in the space between them */
  const texts = [...document.querySelectorAll(".band .in, .wide .over")]; let calm = 1;
  const words = () => { let c = 0; const H = innerHeight; for (const e of texts) { const b = e.getBoundingClientRect(); c += Math.max(0, Math.min(H * .86, b.bottom) - Math.max(H * .14, b.top)); } return Math.min(1, c / (H * .5)); };
  const goal = () => { const h = document.documentElement.scrollHeight - innerHeight; return h > 0 ? Math.min(1, scrollY / h) : 0; };
  const draw = (now) => {
    if (!still) requestAnimationFrame(draw); if (document.hidden || !on || now - last < 15) return; const gap = now - last; last = now;
    if (gap > 45 && gap < 500) { if (++slow > 30 && scale > .34) { scale *= .8; slow = 0; size(); } } else if (slow) slow--;   // ease off on slower devices
    pos = pos < 0 || still ? goal() : pos + (goal() - pos) * .055; k += (want - k) * .14; px += (tx - px) * .035; py += (ty - py) * .035; ra *= .985;
    const s = pos, w = innerWidth / innerHeight, tall = w < .8, t = 30 + (still ? 0 : now / 1000);
    /* the path: from the first eye point, out over the water and through the pieces, to the second */
    const a = sm(.02, .5, s), b = sm(.5, .985, s), arch = Math.sin(Math.PI * Math.min(1, Math.max(0, (s - .02) / .96)));
    const X = arch * 2.1 * Math.sin(s * 5.2) + px * .10 * (1 + arch * 2.5), Y = mix(mix(1.1, 2.3, a), 1.25, b) + arch * .35 + py * .05 * (1 + arch * 2), Z = mix(mix(0, 9.2, a), 17, b);
    const yaw = -arch * .20 * Math.sin(s * 5.2) + px * .02, pit = -arch * .055 - py * .01, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
    gl.uniformMatrix3fv(u.V, false, [cy, 0, -sy, -sy * sp, cp, -cy * sp, sy * cp, sp, cy * cp]);
    const end = sm(.86, 1, s), fo = tall ? .92 : 1.62, sx = tall ? 0 : mix(.62 * Math.min(1, w / 1.6), .0, sm(0, .16, s)) + end * .62 * Math.min(1, w / 1.6);
    gl.uniform2f(u.sh, sx, tall ? mix(mix(-.02, -.2, sm(0, .16, s)), .42, end) : mix(-.42, -.30, sm(0, .16, s)) - end * .12); gl.uniform1f(u.f, fo); gl.uniform3f(u.ro, X, Y, Z);
    const e = mix(.293, .278, sm(.4, .8, s)), L = Math.hypot(e, 1); gl.uniform3f(u.sun, 0, e / L, 1 / L);
    gl.uniform3f(u.rip, rx, rz, ra); gl.uniform2f(u.r, cv.width, cv.height); gl.uniform1f(u.t, t); gl.uniform1f(u.s, s); gl.uniform1f(u.k, still ? 0 : k); calm += ((1 - .60 * words()) - calm) * .045; gl.uniform1f(u.d, still ? .5 : calm); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  addEventListener("resize", () => { size(); if (still) draw(1e4); }); if (still) addEventListener("scroll", () => draw(performance.now() + 1e3), { passive: true }); size(); draw(1e3);
  const touch = (e) => { tx = e.clientX / innerWidth * 2 - 1; ty = 1 - e.clientY / innerHeight * 2; if (ra < .25) { rx = tx * 2.2; rz = 5 + pos * 17 + Math.random() * 1.5; } ra = Math.min(1, ra + .06); };
  addEventListener("pointermove", touch, { passive: true }); addEventListener("pointerdown", (e) => { touch(e); ra = 1; }, { passive: true }); cv.classList.add("on");
  return { speak(b) { want = Number(b); }, rest(b) { on = !b; } };
}
