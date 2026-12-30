// The liquid-chrome backdrop: one light, slow surface behind the whole page. It bends towards the pointer
// and swells with the voice. Drawn small and stretched, so it stays smooth on phones.
const FS = `precision highp float;uniform vec2 r,m;uniform float t,k,d;
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return -1.+2.*fract(sin(p)*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+1.),f-1.),u.x),u.y);}
float H(vec2 p){float s=t*.055;vec2 q=vec2(n(p*.75+vec2(0.,s)),n(p*.75+vec2(5.2,-s)));vec2 w=p+1.55*q;float v=n(w*.95+vec2(s*1.4,2.))+.32*n(w*1.9-s);
vec2 c=p-m;v+=.16*exp(-dot(c,c)*2.6);v+=k*.075*sin(length(p-vec2(.55,-.1))*15.-t*7.)*exp(-length(p-vec2(.55,-.1))*1.1);return v;}
void main(){vec2 p=(gl_FragCoord.xy*2.-r)/min(r.x,r.y);p*=r.x<r.y?.82:1.;float e=.012,h=H(p);vec3 N=normalize(vec3((h-H(p+vec2(e,0)))/e,(h-H(p+vec2(0,e)))/e,1.15));
vec3 R=reflect(vec3(0,0,-1),N);float y=R.y*.5+.5;
float sky=smoothstep(.52,.98,y),low=smoothstep(.30,.02,y);vec3 c=vec3(.012,.018,.032);
c+=vec3(.20,.36,.62)*sky*.55+vec3(.05,.09,.2)*low;
float band=pow(clamp(1.-abs(R.x*.75+R.y*.62-.60)*3.4,0.,1.),3.);float band2=pow(clamp(1.-abs(R.x*-.85+R.y*.4-.66)*4.6,0.,1.),4.);
c+=vec3(.86,.95,1.)*band*.85+vec3(.6,.74,1.)*band2*.6;
float f=pow(1.-N.z,1.35);vec3 film=.5+.5*cos(6.2831*(vec3(1.,.92,.8)*(h*1.15+f*1.2+t*.008)+vec3(.02,.27,.55)));c+=film*vec3(.55,.75,1.)*f*.75;
c*=1.+k*.35;c=c/(1.+c*.32);c*=d;gl_FragColor=vec4(pow(c,vec3(.92)),1.);}`;
export function chrome(cv) {
  const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" }); if (!gl) return null;
  const sh = (y, s) => { const o = gl.createShader(y); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(p, "a"), 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(["r", "m", "t", "k", "d"].map((x) => [x, gl.getUniformLocation(p, x)])), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let k = 0, want = 0, dim = 1, last = 0, scale = innerWidth < 900 ? .62 : .6, slow = 0; const m = { x: .7, y: .3, tx: .7, ty: .3 };
  const size = () => { cv.width = Math.round(innerWidth * scale); cv.height = Math.round(cv.clientHeight * scale); gl.viewport(0, 0, cv.width, cv.height); };
  const draw = (now) => {
    if (!still) requestAnimationFrame(draw);
    if (document.hidden || now - last < 30) return; const gap = now - last; last = now;
    if (gap > 70 && gap < 600 && ++slow > 25 && scale > .25) { scale *= .7; slow = 0; size(); }   // ease off on slower devices
    k += (want - k) * .16; m.x += (m.tx - m.x) * .05; m.y += (m.ty - m.y) * .05; dim += ((scrollY > innerHeight * .55 ? .62 : 1) - dim) * .07;
    gl.uniform2f(u.r, cv.width, cv.height); gl.uniform2f(u.m, m.x, m.y); gl.uniform1f(u.t, 40 + (still ? 0 : now / 1000)); gl.uniform1f(u.k, still ? 0 : k); gl.uniform1f(u.d, still ? .6 : dim); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  addEventListener("resize", () => { size(); if (still) draw(1e4); }); size(); draw(1e3); if (still) draw(1e4);
  addEventListener("pointermove", (e) => { const s = Math.min(innerWidth, innerHeight); m.tx = (e.clientX * 2 - innerWidth) / s; m.ty = (innerHeight - e.clientY * 2) / s; }, { passive: true });
  cv.classList.add("on");
  return { speak(b) { want = Number(b); } };
}
