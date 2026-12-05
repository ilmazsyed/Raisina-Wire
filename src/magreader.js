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
  en: { contents: "Contents", cover: "Cover story", read: "Read the full story", photo: "Photograph", issue: "Issue", tagline: "The daily magazine of India and the world", past: "Past issues", page: "Page", of: "of", prev: "Previous page", next: "Next page", toc: "Contents", open: "Open the article", watch: "Watch Raisina TV", tvline: "The world. Decoded.", tvsub: "Live bulletins, explainers and the big picture, every hour.", colophon: "Raisina Wire is published every morning from New Delhi. Photographs are credited on each page.", inside: "Inside", hint: "Turn the page with the arrows, the arrow keys or a swipe" },
  hi: { contents: "विषय-सूची", cover: "आवरण कथा", read: "पूरी कहानी पढ़ें", photo: "फ़ोटो", issue: "अंक", tagline: "भारत और दुनिया की दैनिक पत्रिका", past: "पिछले अंक", page: "पृष्ठ", of: "/", prev: "पिछला पृष्ठ", next: "अगला पृष्ठ", toc: "विषय-सूची", open: "लेख खोलें", watch: "रायसीना टीवी देखें", tvline: "दुनिया, आसान भाषा में।", tvsub: "हर घंटे लाइव बुलेटिन, एक्सप्लेनर और पूरी तस्वीर।", colophon: "रायसीना वायर हर सुबह नई दिल्ली से प्रकाशित होता है। हर पृष्ठ पर फ़ोटो का श्रेय दिया गया है।", inside: "अंदर", hint: "तीर, तीर कुंजियों या स्वाइप से पन्ना पलटें" },
  bn: { contents: "সূচিপত্র", cover: "প্রচ্ছদ কাহিনি", read: "পুরো খবর পড়ুন", photo: "ছবি", issue: "সংখ্যা", tagline: "ভারত ও বিশ্বের দৈনিক পত্রিকা", past: "আগের সংখ্যা", page: "পৃষ্ঠা", of: "/", prev: "আগের পৃষ্ঠা", next: "পরের পৃষ্ঠা", toc: "সূচিপত্র", open: "লেখাটি খুলুন", watch: "রাইসিনা টিভি দেখুন", tvline: "বিশ্ব, সহজ করে।", tvsub: "প্রতি ঘণ্টায় লাইভ বুলেটিন, ব্যাখ্যা ও পুরো ছবি।", colophon: "রাইসিনা ওয়্যার প্রতিদিন সকালে নয়াদিল্লি থেকে প্রকাশিত হয়। প্রতিটি পৃষ্ঠায় ছবির কৃতিত্ব দেওয়া আছে।", inside: "ভেতরে", hint: "তির, তির-চাবি বা সোয়াইপ করে পাতা ওল্টান" }
};

const ledeHtml = (x, cls = "") => (x.lede || []).map((p, i) => `<p${i === 0 ? ` class="mz-first${cls}"` : ""}>${esc(p)}</p>`).join("") || (x.dek ? `<p class="mz-first${cls}">${esc(x.dek)}</p>` : "");
const credit = x => x.credit ? `<span class="mz-credit">${esc(x.credit.replace(/\s*\(\s*\)/g, ""))}</span>` : "";

// The pages of an issue, as HTML.
function buildPages(is, issues, ui, date) {
  const c = is.cover, lead = c.story;
  const stories = is.sections.flatMap(s => s.items.filter(x => x.id !== lead.id).map(x => ({ ...x, sec: s.title })));
  const P = [];
  const FIRST = 5;
  // The page a cover teaser goes to: its story's page (or the contents).
  const tpage = i => { const k = stories.findIndex(x => x.id === c.teaserIds?.[i]); return k < 0 ? 1 : FIRST + k; };   // cover, contents, the house advertisement, the cover story's two pages
  // 0: the cover
  P.push({ kind: "cover", label: "Cover", html: `<div class="mz-cover${c.image ? "" : " plain"}">
    ${c.image ? `<div class="mz-cover-photo">${pic(c.image, "")}</div>` : ""}
    <div class="mz-cover-top">${masthead()}<div class="mz-strip"><span>${esc(ui.tagline)}</span><span>${esc(date)} · ${esc(ui.issue)} ${num(is.number)}</span></div></div>
    <a class="mz-cover-lines" href="${withLang(lead.href)}">
      ${c.kicker ? `<span class="mz-cover-kicker">${esc(c.kicker)}</span>` : ""}
      <span class="mz-cover-line">${esc(c.line)}</span>
      ${c.sub ? `<span class="mz-cover-sub">${esc(c.sub)}</span>` : ""}
    </a>
    ${c.teasers?.length ? `<div class="mz-cover-teasers">${c.teasers.slice(0, 3).map((t, i) => `<button type="button" data-go="${tpage(i)}">${esc(t)}</button>`).join("")}</div>` : ""}
  </div>` });
  // 1: contents
  const bySec = [];
  stories.forEach((x, i) => { let g = bySec.find(s => s.title === x.sec); if (!g) bySec.push(g = { title: x.sec, items: [] }); g.items.push({ ...x, page: FIRST + i }); });
  P.push({ kind: "contents", label: ui.contents, html: `<div class="mz-contents">
    <header><h2>${esc(ui.contents)}</h2><span>${esc(date)} · ${esc(ui.issue)} ${num(is.number)}</span></header>
    <button type="button" class="mz-toc-lead" data-go="3">${c.image ? `<span class="mz-toc-photo">${pic(c.image, "")}</span>` : ""}<span><small>${esc(ui.cover)} · <b>4</b></small><strong>${esc(lead.title)}</strong>${lead.dek ? `<em>${esc(lead.dek)}</em>` : ""}</span></button>
    <div class="mz-toc">${bySec.map(g => `<section><h3>${esc(g.title)}</h3>${g.items.map(x => `<button type="button" data-go="${x.page}"><b>${x.page + 1}</b><span>${esc(x.title)}</span></button>`).join("")}</section>`).join("")}</div>
  </div>` });
  // 2: Raisina TV's advertisement, opposite the contents
  P.push({ kind: "ad", label: "Raisina TV", html: `<a class="mz-ad" href="${withLang("/tv")}">
    <span class="mz-ad-glow" aria-hidden="true"></span>
    <span class="mz-ad-logo">${tvLogo({ live: true })}</span>
    <span class="mz-ad-line">${esc(ui.tvline)}</span>
    <span class="mz-ad-sub">${esc(ui.tvsub)}</span>
    <span class="mz-ad-btn">${esc(ui.watch)} <span aria-hidden="true">→</span></span>
    <span class="mz-ad-url">raisinawire.com/tv</span>
  </a>` });
  // 3–4: the cover story, over a spread
  P.push({ kind: "feature-photo", label: ui.cover, html: `<a class="mz-feature-photo${c.image ? "" : " plain"}" href="${withLang(lead.href)}" aria-label="${esc(ui.open)}: ${esc(lead.title)}">
    ${pic(c.image, "")}<span class="mz-feature-tag">${esc(ui.cover)}</span>${c.image ? credit(lead) : ""}</a>` });
  P.push({ kind: "feature", label: ui.cover, sec: ui.cover, html: `<a class="mz-story mz-feature" href="${withLang(lead.href)}" aria-labelledby="mzh-lead">
    <span class="mz-kicker">${esc(c.kicker || lead.category || ui.cover)}</span>
    <h2 id="mzh-lead" class="mz-h">${esc(lead.title)}</h2>
    ${lead.dek ? `<p class="mz-dek">${esc(lead.dek)}</p>` : ""}
    <span class="mz-rule" aria-hidden="true"></span>
    <div class="mz-body mz-cols">${ledeHtml(lead, " mz-drop")}</div>
    <span class="mz-more">${esc(ui.read)} <span aria-hidden="true">→</span></span>
  </a>` });
  // A page for each story, in three layouts
  stories.forEach((x, i) => {
    const k = ["a", "b", "c"][i % 3] + (x.image ? "" : " nopic"), h = `mzh-${i}`;
    const inner = k.startsWith("b") && x.image
      ? `<span class="mz-bleed">${pic(x.image, "")}</span>${credit(x)}<span class="mz-over"><span class="mz-kicker">${esc(x.sec)}</span><h2 id="${h}" class="mz-h">${esc(x.title)}</h2>${x.dek ? `<p class="mz-dek">${esc(x.dek)}</p>` : ""}<span class="mz-more">${esc(ui.read)} <span aria-hidden="true">→</span></span></span>`
      : `${x.image ? `<span class="mz-photo">${pic(x.image, "")}${credit(x)}</span>` : ""}
        <span class="mz-kicker">${esc(x.sec)}</span><h2 id="${h}" class="mz-h">${esc(x.title)}</h2>
        ${x.dek ? `<p class="mz-dek">${esc(x.dek)}</p>` : ""}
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

// The reader. `host` is emptied and filled; returns nothing. Leaves when the page changes.
export function mountMagazine(host, is, issues, { lang = "en", date }) {
  const ui = UI[lang] || UI.en, P = buildPages(is, issues, ui, date), N = P.length;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const wide = matchMedia("(min-width: 940px)");
  host.innerHTML = `<div class="mz-stage">
      <button type="button" class="mz-nav mz-prev" aria-label="${esc(ui.prev)}"><span aria-hidden="true">‹</span></button>
      <div class="mz-book" aria-roledescription="magazine" aria-label="Raisina Wire, ${esc(date)}"><div class="mz-slot mz-sl"></div><div class="mz-slot mz-sr"></div></div>
      <button type="button" class="mz-nav mz-next" aria-label="${esc(ui.next)}"><span aria-hidden="true">›</span></button>
    </div>
    <div class="mz-bar"><button type="button" class="mz-tocbtn" data-go="1">${esc(ui.toc)}</button><span class="mz-count" aria-live="polite"></span><span class="mz-hint">${esc(ui.hint)}</span></div>`;
  const book = host.querySelector(".mz-book"), L = host.querySelector(".mz-sl"), R = host.querySelector(".mz-sr"), count = host.querySelector(".mz-count");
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
      L.innerHTML = page(l, "mz-left"); R.innerHTML = page(r, "mz-right");
      book.classList.toggle("mz-closed-r", l == null); book.classList.toggle("mz-closed-l", r == null);
      count.textContent = `${ui.page} ${[l, r].filter(x => x != null).map(x => x + 1).join("–")} ${ui.of} ${N}`;
      prevB.disabled = l == null; nextB.disabled = r == null || r >= N - 1;
    } else {
      L.innerHTML = ""; R.innerHTML = page(cur, "mz-right");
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
