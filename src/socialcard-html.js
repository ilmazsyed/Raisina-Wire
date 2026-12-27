// The breaking-news social card (1080×1080): the picture the desk makes to post on Facebook,
// Instagram and YouTube. It carries a photo (the desk supplies one), the full Rashtrix brand, a
// BREAKING flash, the headline in the chosen language's own script, the desk, the date and the
// address. It is drawn as HTML here (client-safe, no browser bindings) and photographed once by
// Cloudflare's headless browser in src/socialcard.js, so Bengali and Hindi are shaped correctly.
// The same function draws the live preview in the Breaking desk.
const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bnDigits = s => String(s).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);

// Each desk: Bengali, English, Hindi labels, a deep colour and a light accent (as src/ogcard-html.js).
export const DESK = {
  Kolkata: ["কলকাতা", "Kolkata", "कोलकाता", "#AA0404", "#ff3b3b"],
  "West Bengal": ["পশ্চিমবঙ্গ", "West Bengal", "पश्चिम बंगाल", "#8e2a35", "#ff6a5c"],
  India: ["ভারত", "India", "भारत", "#b4570e", "#ffb347"],
  "Probashi Bangali": ["প্রবাসী বাঙালি", "Probashi Bangali", "प्रवासी बंगाली", "#5b2d91", "#c084fc"],
  World: ["বিশ্ব", "World", "दुनिया", "#0f5c8c", "#38bdf8"],
  Entertainment: ["বিনোদন", "Entertainment", "मनोरंजन", "#a3166f", "#ff5fb8"],
  Sports: ["খেলা", "Sports", "खेल", "#1d7a3a", "#4ade80"],
  Lifestyle: ["জীবনধারা", "Lifestyle", "जीवनशैली", "#b8740a", "#fcd34d"]
};
const LI = { bn: 0, en: 1, hi: 2 };
// The red flash above the headline.
export const KIND = {
  breaking: ["ব্রেকিং নিউজ", "BREAKING NEWS", "ब्रेकिंग न्यूज़"],
  justin: ["এইমাত্র", "JUST IN", "अभी-अभी"],
  big: ["বড় খবর", "BIG STORY", "बड़ी खबर"],
  exclusive: ["একান্ত", "EXCLUSIVE", "एक्सक्लूसिव"]
};
const BRAND = ["রাষ্ট্রিক্স ২৪x৭ নিউজ", "RASHTRIX 24X7 NEWS", "राष्ट्रिक्स 24x7 न्यूज़"];
const LIVE = ["লাইভ · ২৪×৭", "LIVE · 24×7", "लाइव · 24×7"];

export const deskLabel = (desk, lang) => (DESK[desk] || DESK.Kolkata)[LI[lang] ?? 0];
export const kindLabel = (kind, lang) => (KIND[kind] || KIND.breaking)[LI[lang] ?? 0];

function dateLine(iso, lang) {
  try {
    const s = new Date(iso || Date.now()).toLocaleDateString({ bn: "bn-IN", en: "en-IN", hi: "hi-IN" }[lang] || "bn-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
    return lang === "bn" ? bnDigits(s) : s;
  } catch { return ""; }
}

// opts: { line, sub, lang, desk, kind, image, base, dateISO, site }
// `base` is injected as <base href> so /brand/… and /media/… resolve both in an iframe preview
// (about:srcdoc) and under Browser Rendering.
export function socialCardHTML(opts = {}) {
  const lang = LI[opts.lang] !== undefined ? opts.lang : "bn", li = LI[lang];
  const d = DESK[opts.desk] || DESK.Kolkata;
  const image = String(opts.image || "");
  const line = String(opts.line || ""), sub = String(opts.sub || "").trim();
  const len = [...line].length;
  const size = len < 26 ? 96 : len < 44 ? 82 : len < 70 ? 68 : len < 104 ? 56 : 48;
  const font = lang === "hi" ? `"Noto Serif Devanagari","Hind",serif` : lang === "en" ? `"Merriweather","Georgia",serif` : `"Noto Serif Bengali","Hind Siliguri",serif`;
  const site = esc(opts.site || "rashtrix.live");
  const base = opts.base ? `<base href="${esc(opts.base)}">` : "";
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">${base}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+Bengali:wght@700;800;900&family=Hind+Siliguri:wght@600;700;800&family=Noto+Serif+Devanagari:wght@700;800;900&family=Merriweather:wght@900&family=Montserrat:wght@800;900&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:1080px;height:1080px;overflow:hidden;background:#0b0507}
.c{position:relative;width:1080px;height:1080px;overflow:hidden;color:#fff;font-family:"Hind Siliguri",sans-serif;--d:${d[3]};--g:${d[4]}}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(8,2,3,.97) 0%,rgba(8,2,3,.9) 26%,rgba(8,2,3,.35) 52%,rgba(8,2,3,.08) 72%,rgba(8,2,3,.5) 100%)}
.tint{position:absolute;inset:0;background:radial-gradient(ellipse 70% 50% at 50% 108%,var(--d) 0%,transparent 60%);mix-blend-mode:soft-light;opacity:.8}
.sl{position:absolute;top:-10%;height:120%;transform:skewX(-15deg)}
.s1{left:-46px;width:30px;background:var(--g)}
.s2{left:4px;width:10px;background:#D4A017}
.top{position:absolute;left:52px;right:52px;top:46px;display:flex;align-items:center;gap:18px}
.logo{padding:13px 20px;background:#fff;border-radius:18px;box-shadow:0 12px 34px rgba(0,0,0,.45)}
.logo img{height:74px;display:block}
.desk{margin-left:auto;padding:12px 24px;border-radius:999px;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.4);font:800 32px "Hind Siliguri",sans-serif;backdrop-filter:blur(6px)}
.main{position:absolute;left:56px;right:56px;bottom:150px}
.kind{display:inline-flex;align-items:center;gap:14px;margin-bottom:24px;padding:13px 26px;border-radius:12px;background:#e00;font:900 34px Montserrat,"Hind Siliguri",sans-serif;letter-spacing:.02em;box-shadow:0 10px 30px rgba(224,0,0,.5);border-left:10px solid #D4A017}
.kind i{width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 0 0 6px rgba(255,255,255,.35)}
h1{font:800 ${size}px/1.22 ${font};text-shadow:0 6px 28px rgba(0,0,0,.55);display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
.sub{margin-top:18px;font:700 36px/1.4 "Hind Siliguri",sans-serif;color:#ffe6a6;text-shadow:0 4px 18px rgba(0,0,0,.6);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.bar{position:absolute;left:0;right:0;bottom:0;height:100px;display:flex;align-items:center;gap:22px;padding:0 52px;background:linear-gradient(90deg,#AA0404,#d10a0a 55%,#7a0000)}
.bar b{font:900 30px Montserrat,"Hind Siliguri",sans-serif;letter-spacing:.04em;white-space:nowrap}
.bar .dt{font:700 27px "Hind Siliguri",sans-serif;opacity:.95;white-space:nowrap}
.bar em{margin-left:auto;display:flex;align-items:center;gap:10px;font:900 26px Montserrat,sans-serif;font-style:normal;padding:10px 18px;border-radius:12px;background:rgba(0,0,0,.28);white-space:nowrap}
.bar em i{width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 0 0 5px rgba(255,255,255,.3)}
.site{position:absolute;right:52px;bottom:118px;font:900 26px Montserrat,sans-serif;letter-spacing:.04em;color:#fff;opacity:.9;padding:8px 16px;border-radius:10px;background:rgba(0,0,0,.35);border:1.5px solid rgba(212,160,23,.6)}
</style></head><body>
<div class="c">
${image ? `<img class="bg" src="${esc(image)}" alt="">` : `<div class="bg" style="background:linear-gradient(135deg,var(--d),#170306 70%,#0b0507)"></div>`}
<div class="shade"></div><div class="tint"></div><i class="sl s1"></i><i class="sl s2"></i>
<div class="top"><span class="logo"><img src="/brand/logo.webp" alt=""></span><span class="desk">${esc(d[li])}</span></div>
<span class="site">${site}</span>
<div class="main"><span class="kind"><i></i>${esc(kindLabel(opts.kind, lang))}</span><h1>${esc(line)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</div>
<div class="bar"><b>${esc(BRAND[li])}</b><span class="dt">${esc(dateLine(opts.dateISO, lang))}</span><em><i></i>${esc(LIVE[li])}</em></div>
</div></body></html>`;
}
