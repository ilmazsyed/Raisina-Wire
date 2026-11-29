// Draws Raisina TV's broadcast artwork for the playout engine (public/brand/): the logo used as the
// on-screen bug and on idents (logo.webp, -sm, -xs), the studio pictures behind segments and idents
// (studio-wide.webp, studio-square.webp: the two anchors on air, Tara and Kabir, from their own
// studio frames) and the jacket strip of the vertical channel (jacket-strip.webp).
//   node tools/brand/make-tv-brand.cjs        (needs Playwright with Chromium, and Pillow for webp)
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const path = require("path"), fs = require("fs");
const root = path.join(__dirname, "../.."), out = path.join(root, "public/brand"), tmp = path.join(root, "video/out/brand");
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
const f = n => `file://${path.join(root, "video/engine/fonts", n)}`, img = n => `file://${path.join(root, "public", n)}`;
const css = `@font-face{font-family:NR;src:url(${f("Newsreader.woff2")})}@font-face{font-family:MR;src:url(${f("Manrope.woff2")})}
*{margin:0;box-sizing:border-box}body{background:transparent;font-family:MR}`;
const pages = {
  // The logo: the Raisina Wire badge over the wordmark, on a light card (like a printed bug).
  logo: [480, 620, `<div style="width:480px;height:620px;border-radius:26px;background:linear-gradient(#fff,#f4f1ec);box-shadow:inset 0 0 0 6px #b8141f;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px">
    <img src="${img("icon-512.png")}" style="width:300px;height:300px;border-radius:34px">
    <div style="font:800 82px/0.92 NR;letter-spacing:-1px;color:#121826;text-align:center">Raisina<br><span style="color:#b8141f">Wire</span></div>
    <div style="font:800 26px MR;letter-spacing:9px;color:#fff;background:#b8141f;padding:8px 18px 8px 27px;border-radius:6px">TV · LIVE</div></div>`],
  studio: [1280, 720, `<div style="position:relative;width:1280px;height:720px;overflow:hidden;background:radial-gradient(circle at 70% 30%,#7a0f18,#2a0509 60%,#12050a)">
    <div style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(255,255,255,.04) 0 1px,transparent 1px 64px),repeating-linear-gradient(0deg,rgba(255,255,255,.03) 0 1px,transparent 1px 64px)"></div>
    <img src="${img("anchors/tara.jpg")}" style="position:absolute;right:330px;bottom:0;height:560px;border-radius:18px 18px 0 0;box-shadow:0 0 60px rgba(0,0,0,.5)">
    <img src="${img("anchors/kabir.jpg")}" style="position:absolute;right:30px;bottom:0;height:560px;border-radius:18px 18px 0 0;box-shadow:0 0 60px rgba(0,0,0,.5)">
    <div style="position:absolute;left:64px;top:96px;display:flex;align-items:center;gap:22px"><img src="${img("icon-512.png")}" style="width:118px;border-radius:18px"><div style="font:800 76px/0.95 NR;color:#fff">Raisina<br>Wire <span style="color:#ff5a64">TV</span></div></div>
    <div style="position:absolute;left:64px;top:330px;font:700 30px/1.35 MR;color:#f3dada;max-width:520px">An Indian perspective on a changing world</div>
    <div style="position:absolute;left:64px;bottom:70px;font:800 24px MR;letter-spacing:8px;color:#fff;background:#b8141f;padding:10px 20px 10px 28px;border-radius:6px">LIVE · 24×7 · NEW DELHI</div></div>`],
  strip: [1080, 250, `<div style="position:relative;width:1080px;height:250px;overflow:hidden;background:linear-gradient(90deg,#8f0d16,#b8141f 50%,#8f0d16)">
    <svg viewBox="0 0 1080 250" style="position:absolute;inset:0" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="3">
      <path d="M0 210H1080M40 210V150H200V210M60 150V120H180V150M100 120A20 20 0 0 1 140 120M380 210V130H700V210M420 130V95H660V130M500 95A40 40 0 0 1 580 95M540 55V35M880 210V150H1040V210M900 150V120H1020V150M940 120A20 20 0 0 1 980 120"/>
      ${Array.from({ length: 30 }, (_, i) => `<path d="M${400 + i * 10} 135V205"/>`).join("")}</svg>
    <div style="position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:280px;height:74px;background:#fff;border-radius:22px 22px 0 0;display:flex;align-items:center;justify-content:center;gap:12px"><img src="${img("icon-512.png")}" style="width:50px;border-radius:9px"><b style="font:800 30px NR;color:#121826">Raisina <span style="color:#b8141f">Wire</span></b></div></div>`]
};
(async () => {
  const br = await chromium.launch();
  for (const [name, [w, h, body]] of Object.entries(pages)) {
    const p = await br.newPage({ viewport: { width: w, height: h } });
    const file = path.join(tmp, `${name}.html`);
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`);
    await p.goto(`file://${file}`, { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(tmp, `${name}.png`), omitBackground: true });
    await p.close();
  }
  await br.close();
  const py = `from PIL import Image
t,o=${JSON.stringify(tmp)},${JSON.stringify(out)}
L=Image.open(t+'/logo.png'); L.save(o+'/logo.webp',quality=92)
for n,w in [('logo-sm',240),('logo-xs',120)]: L.resize((w,round(w*L.size[1]/L.size[0])),Image.LANCZOS).save(o+f'/{n}.webp',quality=90)
S=Image.open(t+'/studio.png').convert('RGB'); S.save(o+'/studio-wide.webp',quality=86)
S.crop((560,0,1280,720)).save(o+'/studio-square.webp',quality=86)
Image.open(t+'/strip.png').convert('RGB').save(o+'/jacket-strip.webp',quality=88)`;
  execFileSync("python3", ["-c", py], { stdio: "inherit" });
  console.log("public/brand: logo, logo-sm, logo-xs, studio-wide, studio-square, jacket-strip");
})();
