// The magazine, read as a magazine: a cover with its photograph and cover lines, a contents page, a
// house advertisement, the cover story over a two-page spread, a page for each story and a back
// cover with past issues. On a wide screen the pages sit in two-page spreads and turn at the spine;
// on a phone, one page at a time, turned by swiping. Every story page opens its article.
import { withLang, LOCALE } from "./i18n.js";
import { tvLogo } from "./tvbrand.js";

const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pic = (src, alt = "") => src ? `<img src="${esc(src)}" alt="${esc(alt)}" decoding="async" referrerpolicy="no-referrer" data-hide-on-error>` : "";
const num = n => Number(n).toLocaleString(LOCALE);

// The nameplate, set in a Didone (Bodoni Moda); the box is the lettering's own width, so it fills
// the width of whatever carries it.
export const masthead = (cls = "mz-mast") => `<svg class="${cls}" viewBox="0 54 1038 100" role="img" aria-label="Raisina Wire"><text x="0" y="150">RAISINA WIRE</text></svg>`;

const UI = {
  en: { contents: "Contents", cover: "Cover story", read: "Read the full story", photo: "Photograph", issue: "Issue", tagline: "The daily magazine of India and the world", past: "Past issues", page: "Page", of: "of", prev: "Previous page", next: "Next page", toc: "Contents", open: "Open the article", watch: "Watch Raisina TV", tvline: "The world. Decoded.", tvsub: "Live bulletins, explainers and the big picture, every hour.", colophon: "Raisina Wire is published every morning from New Delhi. Photographs are credited on each page.", inside: "Inside", stories: "stories", daily: "Daily · New Delhi", hint: "Turn the page with the arrows, the arrow keys or a swipe", share: "Share", shareNative: "Share…", sharePic: "Share the cover picture", copy: "Copy link", copied: "Link copied", shareTitle: "Share this issue" },
  hi: { contents: "विषय-सूची", cover: "आवरण कथा", read: "पूरी कहानी पढ़ें", photo: "फ़ोटो", issue: "अंक", tagline: "भारत और दुनिया की दैनिक पत्रिका", past: "पिछले अंक", page: "पृष्ठ", of: "/", prev: "पिछला पृष्ठ", next: "अगला पृष्ठ", toc: "विषय-सूची", open: "लेख खोलें", watch: "रायसीना टीवी देखें", tvline: "दुनिया, आसान भाषा में।", tvsub: "हर घंटे लाइव बुलेटिन, एक्सप्लेनर और पूरी तस्वीर।", colophon: "रायसीना वायर हर सुबह नई दिल्ली से प्रकाशित होता है। हर पृष्ठ पर फ़ोटो का श्रेय दिया गया है।", inside: "अंदर", stories: "ख़बरें", daily: "दैनिक · नई दिल्ली", hint: "तीर, तीर कुंजियों या स्वाइप से पन्ना पलटें", share: "शेयर करें", shareNative: "शेयर करें…", sharePic: "आवरण की तस्वीर शेयर करें", copy: "लिंक कॉपी करें", copied: "लिंक कॉपी हो गया", shareTitle: "यह अंक शेयर करें" },
  bn: { contents: "সূচিপত্র", cover: "প্রচ্ছদ কাহিনি", read: "পুরো খবর পড়ুন", photo: "ছবি", issue: "সংখ্যা", tagline: "ভারত ও বিশ্বের দৈনিক পত্রিকা", past: "আগের সংখ্যা", page: "পৃষ্ঠা", of: "/", prev: "আগের পৃষ্ঠা", next: "পরের পৃষ্ঠা", toc: "সূচিপত্র", open: "লেখাটি খুলুন", watch: "রাইসিনা টিভি দেখুন", tvline: "বিশ্ব, সহজ করে।", tvsub: "প্রতি ঘণ্টায় লাইভ বুলেটিন, ব্যাখ্যা ও পুরো ছবি।", colophon: "রাইসিনা ওয়্যার প্রতিদিন সকালে নয়াদিল্লি থেকে প্রকাশিত হয়। প্রতিটি পৃষ্ঠায় ছবির কৃতিত্ব দেওয়া আছে।", inside: "ভেতরে", stories: "খবর", daily: "দৈনিক · নয়াদিল্লি", hint: "তির, তির-চাবি বা সোয়াইপ করে পাতা ওল্টান", share: "শেয়ার করুন", shareNative: "শেয়ার করুন…", sharePic: "প্রচ্ছদের ছবি শেয়ার করুন", copy: "লিংক কপি করুন", copied: "লিংক কপি হয়েছে", shareTitle: "এই সংখ্যাটি শেয়ার করুন" }
};

const ledeHtml = (x, cls = "") => (x.lede || []).map((p, i) => `<p${i === 0 ? ` class="mz-first${cls}"` : ""}>${esc(p)}</p>`).join("") || (x.dek ? `<p class="mz-first${cls}">${esc(x.dek)}</p>` : "");
const credit = x => x.credit ? `<span class="mz-credit">${esc(x.credit.replace(/\s*\(\s*\)/g, ""))}</span>` : "";
// The magazine's own headline and standfirst (src/magazine.js), else the story's.
const H = x => x.head || x.title;
const S = x => x.stand || x.dek || "";
// The cover line, its last word picked out.
const accent = line => { const w = String(line || "").trim().split(/\s+/); return w.length < 2 ? esc(line) : `${esc(w.slice(0, -1).join(" "))} <em>${esc(w[w.length - 1])}</em>`; };
const fitClass = line => { const n = String(line || "").length; return n <= 16 ? "xl" : n <= 28 ? "l" : n <= 44 ? "m" : "s"; };
// A barcode drawn from the issue's number: the cover's corner, as on a news-stand copy.
function barcode(n) {
  let x = 0, bars = "", seed = (Number(n) || 1) * 7919;
  for (let i = 0; i < 34; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; const w = 1 + (seed >> 16) % 3; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${i < 2 || i > 31 ? 40 : 34}"/>`; x += w; }
  return `<svg class="mz-barcode" viewBox="0 0 ${x} 40" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
}

// The pages of an issue, as HTML.
function buildPages(is, issues, ui, date, lang) {
  const c = is.cover, lead = c.story;
  const stories = is.sections.flatMap(s => s.items.filter(x => x.id !== lead.id).map(x => ({ ...x, sec: s.title })));
  const P = [];
  // A long issue's contents run over two pages, opposite each other; the house advertisement then
  // moves in among the stories.
  const twoToc = stories.length > 10;
  const FIRST = 5, AD_AT = twoToc ? Math.min(4, stories.length) : -1;
  const pageOf = k => FIRST + k + (AD_AT >= 0 && k >= AD_AT ? 1 : 0);
  const tpage = i => { const k = stories.findIndex(x => x.id === c.teaserIds?.[i]); return k < 0 ? 1 : pageOf(k); };
  const teasers = (c.teasers || []).slice(0, 3);
  // 0: the cover
  P.push({ kind: "cover", label: "Cover", html: `<div class="mz-cover mz-lang-${lang}${c.image ? "" : " plain"}">
    ${c.image ? `<div class="mz-cover-photo">${pic(c.image, "")}</div>` : `<div class="mz-cover-type" aria-hidden="true"><span>${esc((c.kicker || lead.category || "").toUpperCase())}</span></div>`}
    <span class="mz-cover-frame" aria-hidden="true"></span>
    <div class="mz-cover-top">
      <div class="mz-strip"><span>${esc(ui.issue)} ${num(is.number)}</span><span>${esc(date)}</span></div>
      ${masthead()}
      <div class="mz-cover-tag">${esc(ui.tagline)}</div>
    </div>
    <span class="mz-seal" aria-hidden="true"><small>${esc(ui.inside)}</small><b>${num(stories.length + 1)}</b><small>${esc(ui.stories)}</small></span>
    <a class="mz-cover-lines mz-fit-${fitClass(c.line)}" href="${withLang(lead.href)}">
      ${c.kicker ? `<span class="mz-cover-kicker">${esc(c.kicker)}</span>` : ""}
      <span class="mz-cover-line">${accent(c.line)}</span>
      ${c.sub ? `<span class="mz-cover-sub">${esc(c.sub)}</span>` : ""}
    </a>
    ${teasers.length ? `<div class="mz-cover-teasers">${teasers.map((t, i) => `<button type="button" data-go="${tpage(i)}"><b>${num(tpage(i) + 1)}</b><span>${esc(t)}</span></button>`).join("")}</div>` : ""}
    <div class="mz-cover-foot">${barcode(is.number)}<span>${esc(ui.daily)}</span></div>
  </div>` });
  // 1 (and 2): contents
  const bySec = [];
  stories.forEach((x, k) => { let g = bySec.find(s => s.title === x.sec); if (!g) bySec.push(g = { title: x.sec, items: [] }); g.items.push({ ...x, page: pageOf(k) }); });
  const secHtml = gs => gs.map(g => `<section><h3>${esc(g.title)}</h3>${g.items.map(x => `<button type="button" data-go="${x.page}"><b>${num(x.page + 1)}</b><span>${esc(H(x))}</span></button>`).join("")}</section>`).join("");
  let first = bySec, rest = [];
  if (twoToc) {
    // The first page carries the cover story too: about a third of the stories go with it.
    let n = 0; first = []; rest = [];
    for (const g of bySec) { (n < stories.length / 3 ? first : rest).push(g); n += g.items.length; }
    if (!rest.length) rest = [first.pop()];
  }
  P.push({ kind: "contents", label: ui.contents, html: `<div class="mz-contents">
    <header><h2>${esc(ui.contents)}</h2><span>${esc(date)} · ${esc(ui.issue)} ${num(is.number)}</span></header>
    <button type="button" class="mz-toc-lead" data-go="3">${c.image ? `<span class="mz-toc-photo">${pic(c.image, "")}</span>` : ""}<span><small>${esc(ui.cover)} · <b>${num(4)}</b></small><strong>${esc(H(lead))}</strong>${S(lead) ? `<em>${esc(S(lead))}</em>` : ""}</span></button>
    <div class="mz-toc">${secHtml(first)}</div>
  </div>` });
  const ad = { kind: "ad", label: "Raisina TV", html: `<a class="mz-ad" href="${withLang("/tv")}">
    <span class="mz-ad-glow" aria-hidden="true"></span>
    <span class="mz-ad-logo">${tvLogo({ live: true })}</span>
    <span class="mz-ad-line">${esc(ui.tvline)}</span>
    <span class="mz-ad-sub">${esc(ui.tvsub)}</span>
    <span class="mz-ad-btn">${esc(ui.watch)} <span aria-hidden="true">→</span></span>
    <span class="mz-ad-url">raisinawire.com/tv</span>
  </a>` };
  if (twoToc) P.push({ kind: "contents", label: ui.contents, html: `<div class="mz-contents mz-contents-2"><header><h2>${esc(ui.inside)}</h2><span>${esc(ui.contents)}</span></header><div class="mz-toc">${secHtml(rest)}</div></div>` });
  else P.push(ad);   // 2: Raisina TV's advertisement, opposite the contents
  // 3–4: the cover story, over a spread
  P.push({ kind: "feature-photo", label: ui.cover, html: `<a class="mz-feature-photo${c.image ? "" : " plain"}" href="${withLang(lead.href)}" aria-label="${esc(ui.open)}: ${esc(H(lead))}">
    ${pic(c.image, "")}<span class="mz-feature-tag">${esc(ui.cover)}</span><span class="mz-feature-line">${accent(c.line)}</span>${c.image ? credit(lead) : ""}</a>` });
  P.push({ kind: "feature", label: ui.cover, sec: ui.cover, html: `<a class="mz-story mz-feature" href="${withLang(lead.href)}" aria-labelledby="mzh-lead">
    <span class="mz-kicker">${esc(c.kicker || lead.category || ui.cover)}</span>
    <h2 id="mzh-lead" class="mz-h">${esc(H(lead))}</h2>
    ${S(lead) ? `<p class="mz-dek">${esc(S(lead))}</p>` : ""}
    <span class="mz-rule" aria-hidden="true"></span>
    <div class="mz-body mz-cols">${ledeHtml(lead, " mz-drop")}</div>
    <span class="mz-more">${esc(ui.read)} <span aria-hidden="true">→</span></span>
  </a>` });
  // A page for each story, in three layouts
  stories.forEach((x, i) => {
    if (i === AD_AT) P.push(ad);
    const k = ["a", "b", "c"][i % 3] + (x.image ? "" : " nopic"), h = `mzh-${i}`;
    const inner = k.startsWith("b") && x.image
      ? `<span class="mz-bleed">${pic(x.image, "")}</span>${credit(x)}<span class="mz-over"><span class="mz-kicker">${esc(x.sec)}</span><h2 id="${h}" class="mz-h">${esc(H(x))}</h2>${S(x) ? `<p class="mz-dek">${esc(S(x))}</p>` : ""}<span class="mz-more">${esc(ui.read)} <span aria-hidden="true">→</span></span></span>`
      : `${x.image ? `<span class="mz-photo">${pic(x.image, "")}${credit(x)}</span>` : ""}
        <span class="mz-kicker">${esc(x.sec)}</span><h2 id="${h}" class="mz-h">${esc(H(x))}</h2>
        ${S(x) ? `<p class="mz-dek">${esc(S(x))}</p>` : ""}
        <div class="mz-body${k.startsWith("c") ? "" : " mz-cols"}">${ledeHtml(x, " mz-drop")}</div>
        <span class="mz-more">${esc(ui.read)} <span aria-hidden="true">→</span></span>`;
    P.push({ kind: "story", label: x.sec, sec: x.sec, html: `<a class="mz-story mz-l${k}" href="${withLang(x.href)}" aria-labelledby="${h}">${inner}</a>` });
  });
  // The back cover lands on its own, on the left of the last spread.
  if (P.length % 2 === 0) P.push({ kind: "colophon", label: "Raisina Wire", html: `<div class="mz-colophon">${masthead()}<p>${esc(ui.colophon)}</p><span class="mz-orn" aria-hidden="true">✦</span></div>` });
  const past = (issues || []).filter(p => p.day !== is.day).slice(0, 6);
  P.push({ kind: "back", label: ui.past, html: `<div class="mz-back">
    ${masthead()}
    ${past.length ? `<h2>${esc(ui.past)}</h2><div class="mz-back-grid">${past.map(p => `<a href="${withLang(`/magazine/${p.day}`)}"><span class="mz-mini">${p.image ? pic(p.image, "") : ""}${masthead("mz-mini-mast")}</span><small>${esc(new Date(`${p.day}T00:00:00+05:30`).toLocaleDateString(LOCALE, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }))}</small><b>${esc(p.line)}</b></a>`).join("")}</div>` : `<p class="mz-back-tag">${esc(ui.tagline)}</p>${c.teasers?.length ? `<ul class="mz-back-list">${c.teasers.slice(0, 4).map((t, i) => `<li><button type="button" data-go="${tpage(i)}">${esc(t)}</button></li>`).join("")}</ul>` : ""}`}
    <span class="mz-back-url">raisinawire.com</span>
  </div>` });
  return P;
}

// Fits a page's text to its page: the story's opening ends at a sentence that fits, never mid-line
// under a fade; a contents page too long for the screen sets its type a little smaller.
function fitPage(root) {
  for (const b of root.querySelectorAll(".mz-body")) {
    const over = () => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1;
    if (!b.clientHeight || !over()) continue;
    let guard = 60;
    while (over() && guard--) {
      const p = b.lastElementChild;
      if (!p) break;
      const parts = p.textContent.match(/[^.!?।]+[.!?।]+["'”’)]*\s*|[^.!?।]+$/g) || [];
      if (parts.length > 1) { parts.pop(); p.textContent = parts.join("").trim(); }
      else if (b.children.length > 1) p.remove();
      else break;
    }
    // One sentence too long for the page: it ends at a word, with an ellipsis.
    const p = b.lastElementChild;
    if (p && over()) {
      const w = p.textContent.replace(/…$/, "").split(/\s+/);
      while (over() && w.length > 6) { w.splice(-2); p.textContent = `${w.join(" ").replace(/[,;:—–-]+$/, "")}…`; }
    }
    if (!over()) b.classList.add("mz-fitted");
  }
  for (const t of root.querySelectorAll(".mz-toc")) {
    let k = 1;
    while (t.scrollHeight > t.clientHeight + 1 && k > .72) { k -= .04; t.style.setProperty("--tk", k.toFixed(2)); }
  }
}

// Sharing the issue: the phone's own share sheet (the link, or the cover card as a picture), the
// main apps directly, or the link copied. Shared links show the issue's card (src/ogcard.js).
const issueUrl = (is, lang) => `${location.origin}${withLang(`/magazine/${is.day}`, lang)}`;
const shareText = is => `${is.cover.line}${is.cover.sub ? ` — ${is.cover.sub}` : ""}`;
const ICONS = {
  wa: '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M8.8 8.6c.2-.5.5-.5.8-.5h.5c.2 0 .4 0 .5.4l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.1-.2.3 0 .5.4.7 1.3 1.6 2.1 2 .2.1.4.1.5 0l.5-.6c.2-.2.4-.2.6-.1l1.6.8c.2.1.3.3.3.5 0 .6-.4 1.6-1.6 1.7-1.3.1-3.5-.7-5.2-2.6-1.4-1.6-1.8-3.3-1.1-4.8z"/>',
  x: '<path d="M4 4l16 16M20 4L4 20"/>', fb: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v5h4v-5h3l1-4h-4V8z"/>',
  in: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>', tg: '<path d="M21 4L3 11l6 2 2 6 3-4 5 4z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', pic: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>', more: '<path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/>'
};
const ico = k => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
function shareMenu(is, ui, lang) {
  const u = encodeURIComponent(issueUrl(is, lang)), t = encodeURIComponent(shareText(is));
  const a = (k, label, href) => `<a role="menuitem" href="${esc(href)}" target="_blank" rel="noopener">${ico(k)}<span>${esc(label)}</span></a>`;
  return `<span class="mz-share-card"><img src="/og/mag/${esc(is.day)}-${esc(lang)}.jpg" alt="" loading="lazy" data-hide-on-error></span>
    <button type="button" role="menuitem" data-share="native" hidden>${ico("more")}<span>${esc(ui.shareNative)}</span></button>
    <button type="button" role="menuitem" data-share="pic" hidden>${ico("pic")}<span>${esc(ui.sharePic)}</span></button>
    ${a("wa", "WhatsApp", `https://wa.me/?text=${t}%20${u}`)}${a("x", "X", `https://twitter.com/intent/tweet?text=${t}&url=${u}`)}${a("fb", "Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`)}${a("in", "LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`)}${a("tg", "Telegram", `https://t.me/share/url?url=${u}&text=${t}`)}
    <button type="button" role="menuitem" data-share="copy">${ico("link")}<span>${esc(ui.copy)}</span></button>`;
}
function wireShare(host, is, ui, lang) {
  const btn = host.querySelector(".mz-sharebtn"), menu = host.querySelector(".mz-share");
  if (!btn || !menu) return;
  const url = issueUrl(is, lang), title = `${is.cover.line} · Raisina Wire`, card = `/og/mag/${is.day}-${lang}.jpg`;
  const nat = menu.querySelector('[data-share="native"]'), picB = menu.querySelector('[data-share="pic"]');
  if (navigator.share) nat.hidden = false;
  if (navigator.canShare) { try { if (navigator.canShare({ files: [new File([new Blob(["x"], { type: "image/jpeg" })], "c.jpg", { type: "image/jpeg" })] })) picB.hidden = false; } catch { /* no files */ } }
  const open = v => { menu.hidden = !v; btn.setAttribute("aria-expanded", String(v)); };
  btn.addEventListener("click", e => { e.stopPropagation(); open(menu.hidden); });
  document.addEventListener("click", e => { if (!menu.hidden && !menu.contains(e.target)) open(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { open(false); btn.focus(); } });
  menu.addEventListener("click", async e => {
    const b = e.target.closest("[data-share]");
    if (!b) { if (e.target.closest("a")) open(false); return; }
    try {
      if (b.dataset.share === "native") await navigator.share({ title, text: shareText(is), url });
      else if (b.dataset.share === "pic") {
        const blob = await (await fetch(card)).blob();
        await navigator.share({ files: [new File([blob], `raisina-wire-${is.day}.jpg`, { type: blob.type || "image/jpeg" })], title, text: `${shareText(is)}\n${url}` });
      } else if (b.dataset.share === "copy") {
        await navigator.clipboard.writeText(url);
        const s = b.querySelector("span"), was = s.textContent; s.textContent = ui.copied; setTimeout(() => { s.textContent = was; }, 1800);
        return;
      }
    } catch { /* cancelled */ }
    open(false);
  });
}

// The reader. `host` is emptied and filled; returns nothing. Leaves when the page changes.
export function mountMagazine(host, is, issues, { lang = "en", date }) {
  const ui = UI[lang] || UI.en, P = buildPages(is, issues, ui, date, lang), N = P.length;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const wide = matchMedia("(min-width: 940px)");
  host.innerHTML = `<div class="mz-stage">
      <button type="button" class="mz-nav mz-prev" aria-label="${esc(ui.prev)}"><span aria-hidden="true">‹</span></button>
      <div class="mz-book" aria-roledescription="magazine" aria-label="Raisina Wire, ${esc(date)}"><div class="mz-slot mz-sl"></div><div class="mz-slot mz-sr"></div></div>
      <button type="button" class="mz-nav mz-next" aria-label="${esc(ui.next)}"><span aria-hidden="true">›</span></button>
    </div>
    <div class="mz-bar"><button type="button" class="mz-tocbtn" data-go="1">${esc(ui.toc)}</button><span class="mz-count" aria-live="polite"></span><span class="mz-hint">${esc(ui.hint)}</span>
      <span class="mz-sharewrap"><button type="button" class="mz-tocbtn mz-sharebtn" aria-haspopup="true" aria-expanded="false"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/></svg> ${esc(ui.share)}</button>
      <span class="mz-share" role="menu" aria-label="${esc(ui.shareTitle)}" hidden>${shareMenu(is, ui, lang)}</span></span></div>`;
  wireShare(host, is, ui, lang);
  const book = host.querySelector(".mz-book"); book.classList.add(`mz-lang-${lang}`); const L = host.querySelector(".mz-sl"), R = host.querySelector(".mz-sr"), count = host.querySelector(".mz-count");
  const prevB = host.querySelector(".mz-prev"), nextB = host.querySelector(".mz-next");
  let cur = Math.min(N - 1, Math.max(0, Number((location.hash.match(/^#p(\d+)$/) || [])[1] || 1) - 1)), busy = false;

  const page = (i, side) => i == null || i < 0 || i >= N ? "" : `<div class="mz-page mzk-${P[i].kind} ${side}" data-i="${i}">
    ${["cover", "back", "ad", "feature-photo"].includes(P[i].kind) ? "" : `<span class="mz-run">${i % 2 ? `<b>RAISINA WIRE</b>` : `<span></span>`}<span>${esc(P[i].sec || P[i].label)}</span></span>`}
    ${P[i].html}
    ${["cover", "back"].includes(P[i].kind) ? "" : `<span class="mz-folio">${i + 1}<span>${esc(date)}</span></span>`}
    <span class="mz-gutter" aria-hidden="true"></span></div>`;
  // In spreads: [cover], [1,2], [3,4] … ; the left page of a spread is odd.
  const spread = i => i === 0 ? [null, 0] : i % 2 ? [i, i + 1 < N ? i + 1 : null] : [i - 1, i];
  const isWide = () => wide.matches;
  function paint() {
    book.classList.toggle("mz-two", isWide());
    if (isWide()) {
      const [l, r] = spread(cur);
      L.innerHTML = page(l, "mz-left"); R.innerHTML = page(r, "mz-right"); fitPage(book);
      book.classList.toggle("mz-closed-r", l == null); book.classList.toggle("mz-closed-l", r == null);
      count.textContent = `${ui.page} ${[l, r].filter(x => x != null).map(x => x + 1).join("–")} ${ui.of} ${N}`;
      prevB.disabled = l == null; nextB.disabled = r == null || r >= N - 1;
    } else {
      L.innerHTML = ""; R.innerHTML = page(cur, "mz-right"); fitPage(book);
      book.classList.remove("mz-closed-r", "mz-closed-l");
      count.textContent = `${ui.page} ${cur + 1} ${ui.of} ${N}`;
      prevB.disabled = cur === 0; nextB.disabled = cur >= N - 1;
    }
    try { history.replaceState(history.state, "", `${location.pathname}${location.search}#p${cur + 1}`); } catch { /* fine */ }
    // Fetch the next pages' pictures before they are turned to.
    for (let k = 1; k <= 3; k++) { const n = cur + k; if (n < N) for (const m of P[n].html.matchAll(/<img src="([^"]+)"/g)) new Image().src = m[1].replace(/&amp;/g, "&"); }
  }
  function leaf(front, back, dir, side) {
    const el = document.createElement("div");
    el.className = `mz-leaf mz-leaf-${side} mz-turn-${dir}`;
    el.innerHTML = `<div class="mz-face mz-front">${front}<span class="mz-shade"></span></div><div class="mz-face mz-rear">${back}<span class="mz-shade"></span></div>`;
    book.appendChild(el);
    fitPage(el);
    return el;
  }
  function go(to, animate = true) {
    to = Math.max(0, Math.min(N - 1, to));
    if (busy || to === cur) return;
    const fwd = to > cur;
    if (!animate || reduce.matches) { cur = to; paint(); return; }
    busy = true;
    let el;
    if (isWide()) {
      const [l, r] = spread(cur), [nl, nr] = spread(to);
      if (fwd) { el = leaf(page(r, "mz-right"), page(nl, "mz-left"), "fwd", "r"); R.innerHTML = page(nr, "mz-right"); book.classList.toggle("mz-closed-l", nr == null); }
      else { el = leaf(page(l, "mz-left"), page(nr, "mz-right"), "back", "l"); L.innerHTML = page(nl, "mz-left"); book.classList.toggle("mz-closed-r", nl == null); }
    } else {
      if (fwd) { el = leaf(page(cur, "mz-right"), "", "fwd", "one"); R.innerHTML = page(to, "mz-right"); }
      else { el = leaf(page(to, "mz-right"), "", "back", "one"); }
    }
    fitPage(book);
    cur = to;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("go")));
    const done = () => { el.remove(); busy = false; paint(); };
    el.addEventListener("transitionend", e => { if (e.target === el) done(); }, { once: false });
    setTimeout(() => { if (el.isConnected) done(); }, 1400);
  }
  const step = d => { if (isWide()) { const [l, r] = spread(cur); go(d > 0 ? (r == null ? cur : r + 1) : (l == null ? cur : l - 1)); } else go(cur + d); };
  prevB.addEventListener("click", () => step(-1));
  nextB.addEventListener("click", () => step(1));
  host.addEventListener("click", e => {
    const b = e.target.closest("[data-go]");
    if (b && host.contains(b)) { e.preventDefault(); go(Number(b.dataset.go), Math.abs(Number(b.dataset.go) - cur) <= 2); }
  });
  const onKey = e => {
    if (!host.isConnected) { document.removeEventListener("keydown", onKey); return; }
    if (e.target.closest?.("input,textarea,select,[contenteditable]")) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Home") { go(0, false); } else if (e.key === "End") { go(N - 1, false); }
  };
  document.addEventListener("keydown", onKey);
  let sx = 0, sy = 0;
  book.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  book.addEventListener("touchend", e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1);
  }, { passive: true });
  wide.addEventListener("change", () => host.isConnected && paint());
  paint();
  // Open at the magazine itself, below the site's header.
  setTimeout(() => {
    const top = host.closest(".mz")?.getBoundingClientRect().top, dock = document.querySelector(".nav-dock"), off = dock ? dock.offsetHeight + 14 : 0;
    if (top > off && scrollY < 40) scrollTo({ top: scrollY + top - off, behavior: reduce.matches ? "auto" : "smooth" });
  }, 60);
}
