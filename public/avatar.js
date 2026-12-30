// A live portrait: one studio photo of Ilmaz Syed, moved in real time. The jaw, lips, eyelids, head and
// breath are bent in the shader; the mouth follows the sound being played. Positions are in photo pixels.
const FS = `precision highp float;uniform sampler2D T,M;uniform vec2 R;uniform float t,O,U,W,bl,br,yaw,nod,roll,rv,zoom,glow,py;varying vec2 v;
const vec2 S=vec2(1306.,1205.);
vec2 loc(vec2 p,vec2 c,float a){p-=c;float s=sin(a),k=cos(a);return vec2(p.x*k+p.y*s,-p.x*s+p.y*k);}
vec2 un(vec2 q,vec2 c,float a){float s=sin(a),k=cos(a);return vec2(q.x*k-q.y*s,q.x*s+q.y*k)+c;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec2 eye(vec2 p,vec2 c,float a,float up,float lo,float b){vec2 q=loc(p,c,a);float x=q.x/34.;if(abs(x)>1.15||q.y<-36.||q.y>16.)return p;
 float k=max(0.,1.-x*x),u=-up*k,l=lo*k,w=b*(1.-smoothstep(.82,1.12,abs(x))),L=mix(u,l,w),B=u-23.;if(q.y>B&&q.y<L)q.y=B+(q.y-B)*(u-B)/(L-B);return un(q,c,a);}
void main(){vec2 p=v;vec3 ins=vec3(0.);float inside=0.;
 /* breath, then the head: a small turn with the nose leading, a nod and a tilt about the neck */
 float body=smoothstep(520.,760.,p.y);p.y+=body*2.6*sin(t*1.45);p.x+=body*1.2*sin(t*.37);
 vec2 hc=vec2(636.,285.);vec2 e=(p-hc)/vec2(205.,300.);float inH=1.-smoothstep(.72,1.75,length(e));float nk=1.-smoothstep(455.,640.,p.y);float hm=inH*mix(nk,1.,step(p.y,455.));
 vec2 pv=vec2(650.,560.);vec2 d=p-pv;float ro=roll*hm;p=pv+vec2(d.x*cos(ro)-d.y*sin(ro),d.x*sin(ro)+d.y*cos(ro));
 float z=sqrt(max(0.,1.-dot(e*.95,e*.95)));p.x-=yaw*(4.+15.*z)*hm;p.y-=nod*(3.+11.*z)*hm;
 /* mouth */
 vec2 mc=vec2(641.,396.);float ma=-.160;vec2 q=loc(p,mc,ma);q.x/=1.+W*exp(-q.x*q.x/9000.-q.y*q.y/5200.);
 float x=q.x/63.,ed=max(0.,1.-pow(abs(x),2.4)),vl=15.2*max(0.,1.-pow(abs(x),2.8)),vu=-4.5*max(0.,1.-x*x);
 float o=O*ed;float lat=1.-smoothstep(70.,175.,abs(q.x)),dn=1.-smoothstep(120.,215.,q.y);
 float low=vl+o;
 if(q.y>low&&q.y>-30.){float far=smoothstep(0.,48.,q.y-low);float J=mix(o,O*.82,far)*lat*dn*smoothstep(-26.,14.,q.y+abs(o)*step(abs(x),1.));q.y-=J;}
 else if(O>0.&&q.y>vl&&abs(x)<1.){float s=(q.y-vl)/max(o,.01);inside=smoothstep(0.,1.6,q.y-vl)*smoothstep(0.,1.6,low-q.y);
  ins=mix(vec3(.055,.018,.02),vec3(.42,.16,.15),smoothstep(.35,1.05,s)*(1.-x*x*.7)*smoothstep(8.,20.,o));}
 else if(q.y<vu+U*ed&&q.y>-62.&&abs(x)<1.3){float f=smoothstep(-62.,vu,q.y);q.y-=U*ed*f;}
 p=un(q,mc,ma);
 p=eye(p,vec2(560.,285.5),-.26,10.5,4.5,bl);p=eye(p,vec2(688.5,263.5),-.19,9.,6.5,br);
 vec2 uv=p/S;vec3 c=texture2D(T,uv).rgb;c=mix(c,ins,inside);float a=texture2D(M,uv).r;
 /* the room: the red studio becomes a cool glass control room, alive but out of focus */
 vec2 bp=v+vec2(yaw*14.,0.);vec3 g=texture2D(T,bp/S).rgb;float ga=texture2D(M,bp/S).r;g=mix(g,c,smoothstep(.0,.6,max(ga,a)));
 float L=dot(g,vec3(.35,.45,.2));vec3 cool=vec3(L*.42,L*.86,L*1.45)+vec3(.0,.05,.16)*g.b;cool*=.82+.09*sin(t*.8+v.x*.011)+.07*sin(t*1.3-v.y*.013+v.x*.006);
 cool+=vec3(.25,.7,1.)*.10*smoothstep(.0,1.,1.-abs(fract(v.x/1306.*1.4-v.y/4200.-t*.045)-.5)*9.)*(1.+glow);
 vec3 me=c;me=pow(me,vec3(1.05));me=mix(me,me*vec3(.93,.99,1.10),.55);float rim=texture2D(M,uv).g;
 me+=rim*vec3(.30,.66,1.)*(.17+.20*glow);c=mix(cool,me,smoothstep(.05,.95,a));
 /* arrival: a line of light builds the picture from the floor up */
 float y=1.-v.y/S.y,edge=rv*1.35-.12;float on=smoothstep(edge,edge-.10,y+.02*sin(v.x*.05));float ln=exp(-abs(y-edge)*46.)*step(rv,.995);
 float grid=step(.90,fract(v.y/7.))+step(.94,fract(v.x/13.));vec3 ghost=vec3(.10,.42,.62)*dot(c,vec3(.4))*(.35+grid*.8);c=mix(ghost*smoothstep(edge+.5,edge,y)*step(.001,rv),c,on);c+=ln*vec3(.55,.92,1.);
 vec2 n=(gl_FragCoord.xy/R-.5);c*=1.-dot(n,n)*1.05;c+=(hash(gl_FragCoord.xy+fract(t)*91.)-.5)*.028;gl_FragColor=vec4(c,1.);}`;
const VS = `attribute vec2 a;uniform vec2 f,s;varying vec2 v;void main(){v=f+a*s;gl_Position=vec4(a.x,-a.y,0.,1.);}`;
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function avatar(cv) {
  const gl = cv.getContext("webgl", { alpha: false, antialias: false }); if (!gl) return null;
  const [pic, mask] = await Promise.all([load("/img/studio-ilmaz.webp"), load("/img/studio-mask.webp")]);
  const sh = (y, s) => { const o = gl.createShader(y); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const al = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  [pic, mask].forEach((im, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const [k, w] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, w); });
  const u = new Proxy({}, { get: (c, k) => (c[k] ||= gl.getUniformLocation(p, k)) }); gl.uniform1i(u.T, 0); gl.uniform1i(u.M, 1);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let sound = null, talking = false, listening = false, alive = false, t0 = 0, last = 0, O = 0, W = 0, env = 0, hiss = 0, peak = .12, nextBlink = 1.4, blink = 9, two = false, nodV = 0, rv = 0, rvTo = 1, px = 0, py = 0, push = 0, glow = 0;
  const draw = (now) => {
    if (!alive) return; requestAnimationFrame(draw); t0 ||= now; const dt = Math.min(.05, (now - last) / 1000 || .016), t = (now - t0) / 1000; last = now;
    const q = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * q), h = Math.round(cv.clientHeight * q); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h);
    /* sound to mouth: vowels open it, hiss (s, sh, f) brings the teeth together, quiet closes the lips */
    let e = 0, s = 0; if (talking && sound) { const f = sound(); e = f.voice; s = f.hiss; }
    env += (e - env) * (e > env ? .62 : .34); hiss += (s - hiss) * .5; peak = Math.max(.05, peak * .9985, env);
    const a = Math.min(1, env / peak), open = talking ? -11 + 28 * Math.pow(a, .85) * (1 - .55 * Math.min(1, hiss)) + (hiss > .4 ? 5 : 0) : 0;
    O += (open - O) * (talking ? .5 : .12); W += ((talking ? -.035 + .09 * Math.sin(t * 5.3) * a - .04 * (1 - a) : 0) - W) * .22;
    /* blinks: uneven, sometimes double, and more often at the end of a sentence */
    if (t > nextBlink) { blink = 0; two = Math.random() < .18; nextBlink = t + 2 + Math.random() * 3.6; } blink += dt; let b = blink < .09 ? blink / .09 : blink < .13 ? 1 : blink < .29 ? 1 - (blink - .13) / .16 : 0; if (two && blink > .34) { two = false; blink = 0; }
    b = b * b * (3 - 2 * b); const squint = listening ? .1 : talking ? .06 : .03;
    nodV += ((talking ? (a - .45) * .55 : listening ? .22 * Math.max(0, Math.sin(t * 1.7)) ** 6 : 0) - nodV) * .09;
    rv += (rvTo - rv) * (rvTo ? .022 : .07); if (rvTo && rv > .985) rv = 1; push += ((talking ? 1 : listening ? .55 : 0) - push) * .012; glow += ((talking ? a : 0) - glow) * .15;
    const m = calm ? .25 : 1, yaw = m * (.33 * Math.sin(t * .43) + .2 * Math.sin(t * 1.07 + 1) + px * .7), roll = m * (.009 * Math.sin(t * .51 + 2) + (listening ? .02 : 0) * (1 - Math.exp(-t * .3)) + .005 * Math.sin(t * 1.3)), nod = m * (.18 * Math.sin(t * .67) + py * .4) + nodV;
    /* framing: the face stays in the upper middle on any screen, with a slow push in */
    const k = Math.max(w / 1306, h / 1205, Math.min(w / 640, h / 900)) * (1.03 + .05 * push), vw = w / k, vh = h / k, cx = Math.min(1306 - vw / 2, Math.max(vw / 2, 650 + Math.sin(t * .11) * 8)), cy = Math.max(vh / 2, Math.min(1205 - vh / 2, h > w * 1.25 ? 602 : vh / 2));
    gl.uniform2f(u.f, cx, cy); gl.uniform2f(u.s, vw / 2, vh / 2); gl.uniform2f(u.R, w, h);
    for (const [n, x] of Object.entries({ t, O, U: O < 0 ? -O * .42 : 0, W, bl: Math.max(b, squint), br: Math.max(b, squint), yaw, nod, roll, rv, glow })) gl.uniform1f(u[n], x);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  addEventListener("pointermove", (e) => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  return {
    start(fn) { sound = fn; t0 = 0; rv = calm ? .98 : 0; rvTo = 1; if (!alive) { alive = true; requestAnimationFrame(draw); } }, leave() { rvTo = 0; }, stop() { alive = false; },
    mode(m) { if (talking && m !== "talk") nextBlink = Math.min(nextBlink, (last - t0) / 1000 + .25); talking = m === "talk"; listening = m === "listen"; },
  };
}
