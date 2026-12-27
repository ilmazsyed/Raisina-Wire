// The breaking-news social card (1080×1080) in Raisina Wire's brand: the picture the desk makes to
// post on Facebook, Instagram, X/LinkedIn or YouTube. It carries a photo, the Raisina Wire mark and
// wordmark, a flash, the headline (in the chosen language's script), the desk, the date, the
// tricolour and RAISINAWIRE.CALIBREX.ORG. Drawn here (client-safe, no browser bindings) and
// photographed once by Cloudflare's headless browser in src/socialcard.js, so Hindi and Bengali
// are shaped correctly. The same function draws the live preview in the control room.
const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// The crimson dome tile (src/brand.js / src/ogcard.js), inlined so the card needs no asset.
const MARK = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="g" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#d21c28"/><stop offset=".45" stop-color="#b8141f"/><stop offset="1" stop-color="#8f0d16"/></radialGradient></defs><rect width="100" height="100" rx="20" fill="url(#g)"/><g transform="translate(13 9) scale(.76)" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M50 12V22M47 12H53"/><path d="M27 46A23 22 0 0 1 73 46"/><path d="M33 37H67" stroke-width="4"/><path d="M24 46H76M26 51H74"/><path d="M31 51V61M37.3 51V61M43.6 51V61M49.9 51V61M56.2 51V61M62.5 51V61M68.8 51V61" stroke-width="4"/><path d="M23 61H77"/><path d="M14 66A5 4.5 0 0 1 24 66M76 66A5 4.5 0 0 1 86 66M12 66H26M74 66H88"/><path d="M8 70H92"/><path d="M14 70V81M20 70V81M26 70V81M32 70V81M38 70V81M44 70V81M50 70V81M56 70V81M62 70V81M68 70V81M74 70V81M80 70V81M86 70V81" stroke-width="4"/><path d="M6 81H94M4 86H96"/></g><rect x="32" y="82" width="12" height="5" fill="#FF671F"/><rect x="44" y="82" width="12" height="5" fill="#fff"/><rect x="56" y="82" width="12" height="5" fill="#046A38"/></svg>`;

// Desks in their brand colours; the label shown (Diplomacy/Analysis read as Geopolitics, etc.).
export const DESK = { Geopolitics: "#0f5c8c", Diplomacy: "#0f5c8c", Analysis: "#0f5c8c", India: "#b4570e", World: "#2f6f4f", Markets: "#137a55", Energy: "#137a55", Security: "#b8141f" };
const DNAME = { Diplomacy: "Geopolitics", Analysis: "Geopolitics", Energy: "Markets", Security: "Security & Crisis" };
export const deskLabel = (desk) => DNAME[desk] || desk || "Raisina Wire";
export const KIND = { breaking: "BREAKING", justin: "JUST IN", big: "BIG STORY", exclusive: "EXCLUSIVE" };
export const kindLabel = (k) => KIND[k] || KIND.breaking;

function dateLine(iso, lang) {
  try {
    return new Date(iso || Date.now()).toLocaleDateString({ en: "en-IN", hi: "hi-IN", bn: "bn-IN" }[lang] || "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
  } catch { return ""; }
}

// opts: { line, sub, lang, desk, kind, image, base, dateISO, site }
export function socialCardHTML(opts = {}) {
  const lang = ["en", "hi", "bn"].includes(opts.lang) ? opts.lang : "en";
  const tone = DESK[opts.desk] || "#b8141f";
  const image = String(opts.image || "");
  const line = String(opts.line || ""), sub = String(opts.sub || "").trim();
  const len = [...line].length;
  const size = len < 26 ? 94 : len < 44 ? 80 : len < 70 ? 66 : len < 104 ? 54 : 46;
  const font = lang === "hi" ? `"Noto Serif Devanagari","Newsreader",serif` : lang === "bn" ? `"Noto Serif Bengali","Newsreader",serif` : `"Newsreader","Georgia",serif`;
  const site = esc(opts.site || "raisinawire.calibrex.org").toUpperCase();
  const base = opts.base ? `<base href="${esc(opts.base)}">` : "";
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">${base}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@500&family=Manrope:wght@700;800&family=Newsreader:opsz,wght@6..72,600;6..72,700;6..72,800&family=Noto+Serif+Devanagari:wght@700;800&family=Noto+Serif+Bengali:wght@700;800&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:1080px;height:1080px;overflow:hidden;background:#0f1422}
.c{position:relative;width:1080px;height:1080px;overflow:hidden;color:#fff;font-family:Manrope,sans-serif;--t:${tone}}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(15,20,34,.97) 0%,rgba(15,20,34,.9) 26%,rgba(15,20,34,.4) 52%,rgba(15,20,34,.08) 72%,rgba(15,20,34,.5) 100%)}
.tint{position:absolute;inset:0;background:radial-gradient(ellipse 70% 50% at 50% 108%,var(--t) 0%,transparent 60%);mix-blend-mode:soft-light;opacity:.7}
.edge{position:absolute;left:0;top:0;bottom:100px;width:14px;background:var(--t)}
.top{position:absolute;left:56px;right:52px;top:48px;display:flex;align-items:center;gap:18px}
.brand{display:flex;align-items:center;gap:16px}
.brand svg{width:78px;height:78px;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.45)}
.brand b{font:700 48px/1 Newsreader,serif;letter-spacing:-.01em}
.brand b em{font-style:normal;color:#e9bd78}
.desk{margin-left:auto;padding:12px 24px;background:var(--t);font:800 30px Manrope,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.35)}
.main{position:absolute;left:56px;right:56px;bottom:150px}
.kind{display:inline-flex;align-items:center;gap:14px;margin-bottom:24px;padding:14px 26px;background:#b8141f;font:500 30px "DM Mono",monospace;letter-spacing:.16em;text-transform:uppercase;box-shadow:0 10px 30px rgba(184,20,31,.5)}
.kind i{width:15px;height:15px;border-radius:50%;background:#fff;box-shadow:0 0 0 6px rgba(255,255,255,.35)}
h1{font:700 ${size}px/1.16 ${font};text-shadow:0 6px 28px rgba(0,0,0,.55);display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
.sub{margin-top:18px;font:700 36px/1.4 Manrope,sans-serif;color:#e9bd78;text-shadow:0 4px 18px rgba(0,0,0,.6);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.bar{position:absolute;left:0;right:0;bottom:0;height:100px;display:flex;align-items:center;gap:26px;padding:0 52px;background:linear-gradient(90deg,#8f0d16,#b8141f 60%,#8f0d16)}
.bar b{font:500 26px "DM Mono",monospace;letter-spacing:.14em;white-space:nowrap}
.bar .dt{font:700 28px Manrope,sans-serif;opacity:.95;white-space:nowrap}
.tri{margin-left:auto;display:flex;width:150px;height:12px;box-shadow:0 2px 10px rgba(0,0,0,.4)}
.tri i{flex:1}.tri i:nth-child(1){background:#FF671F}.tri i:nth-child(2){background:#fff}.tri i:nth-child(3){background:#046A38}
</style></head><body>
<div class="c">
${image ? `<img class="bg" src="${esc(image)}" alt="">` : `<div class="bg" style="background:linear-gradient(135deg,#1b2334,#0f1422 70%)"></div>`}
<div class="shade"></div><div class="tint"></div><i class="edge"></i>
<div class="top"><span class="brand">${MARK}<b>Raisina <em>Wire</em></b></span><span class="desk">${esc(deskLabel(opts.desk))}</span></div>
<div class="main"><span class="kind"><i></i>${esc(kindLabel(opts.kind))}</span><h1>${esc(line)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</div>
<div class="bar"><b>${site}</b><span class="dt">${esc(dateLine(opts.dateISO, lang))}</span><span class="tri"><i></i><i></i><i></i></span></div>
</div></body></html>`;
}
