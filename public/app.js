import { world } from "/world.js";
const $ = (i) => document.getElementById(i), all = (s) => document.querySelectorAll(s);
document.documentElement.classList.add("js");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const face = world($("world"));
if (!face) document.documentElement.classList.add("flat");

/* Hiring lens */
const LENS = {
  lead: ["He has run the desk, the studio and the company.", [["Founder and Editor-in-Chief", "of Rashtrix, a Bengali-first digital channel launched in June 2026"], ["Executive Editor", "at Calcutta News, across broadcast and digital, July 2025 to May 2026"], ["Ten years", "producing and anchoring at TV18 Broadcast (News18 Bangla)"]], "#career", "See the career", "Tell me about his newsroom leadership experience."],
  ai: ["He builds AI that has to work on deadline.", [["Four working products", "at Calibrex, from open-source research to broadcast to HR"], ["Human approval by design:", "editors and managers check what the AI drafts"], ["In use now:", "OnAir runs three news brands he edits, and NRCS runs a live newsroom"]], "#ai", "See the products", "What AI products has he built, and how do they keep people in control?"],
  def: ["He has stood on the border, then checked the open sources.", [["Border reporting", "from the LAC, the Myanmar border, Nagaland and Kashmir"], ["Certified in OSINT", "by the Basel Institute on Governance, Switzerland"], ["NCC ‘C’ Certificate", "and Best Army Cadet, West Bengal and Sikkim, 2009"]], "#field", "See the reporting", "What is his defence and OSINT experience?"],
  brand: ["He grows an audience that answers back.", [["112.9 million views", "for Rashtrix, June to December 2026, as reported by Meta and Google"], ["0.97% Facebook engagement,", "against 0.030% for the next best of six Bengali pages (Rival IQ, July 2026)"], ["Channel and brand promotion", "at Star, 2014 to 2016, before founding his own brands"]], "#news", "See the numbers", "What has he done in brand and audience growth?"],
};
const el = (t, x, c) => { const n = document.createElement(t); if (x != null) n.textContent = x; if (c) n.className = c; return n; };
const tabs = [...all("[role=tab]")];
function pick(tab) {
  tabs.forEach((t) => { const s = t === tab; t.setAttribute("aria-selected", s); t.tabIndex = s ? 0 : -1; });
  const [claim, proof, href, link, q] = LENS[tab.dataset.l], box = $("lens"), ul = el("ul", null, "proof"), n = el("div", null, "next"), a = el("a", link), b = el("button", "Ask about this");
  proof.forEach(([s, r]) => { const li = el("li"); li.append(el("b", s), " " + r); ul.append(li); });
  a.href = href; b.type = "button"; b.dataset.q = q; n.append(a, b);
  box.setAttribute("aria-labelledby", tab.id); box.replaceChildren(el("p", claim, "claim"), ul, n); box.classList.remove("swap"); void box.offsetWidth; box.classList.add("swap");
}
tabs.forEach((t, i) => { t.addEventListener("click", () => pick(t)); t.addEventListener("keydown", (e) => { const s = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); const n = tabs[(i + s + 4) % 4]; n.focus(); pick(n); } }); });

/* Answers: small, safe formatting built as text nodes */
function render(box, text) {
  const out = []; let ul = null;
  for (const raw of text.split("\n")) {
    const l = raw.trim(); if (!l) { ul = null; continue; }
    const h = l.match(/^(?:#+\s*)?\*\*(.+?)\*\*:?$/), li = l.match(/^(?:[-•*]|\d+\.)\s+(.*)/);
    if (h) { ul = null; out.push(el("h4", h[1])); continue; }
    const n = el(li ? "li" : "p"); (li ? li[1] : l).split(/\*\*(.+?)\*\*/).forEach((s, i) => s && n.append(i % 2 ? el("b", s) : s.replace(/\*\*/g, "")));
    if (li) { if (!ul) { ul = el("ul"); out.push(ul); } ul.append(n); } else { ul = null; out.push(n); }
  }
  box.replaceChildren(...out);
}
/* Answers start being prepared while someone is still typing, so they are often ready on the tap */
const ready = new Map();
function getAnswer(body) {
  const k = JSON.stringify(body); if (!ready.has(k)) { const p = fetchAnswer(body); p.catch(() => ready.delete(k)); ready.set(k, p); if (ready.size > 30) ready.delete(ready.keys().next().value); }
  return ready.get(k);
}
function early(input, make, min) { let t = 0, n = 0; input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { const v = input.value.trim(); if (v.length >= min && n < 6) { n++; getAnswer(make(v)).catch(() => {}); } }, 450); }); }
async function fetchAnswer(body) {
  const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "Live answers are not working right now. Email ilmazsyed@gmail.com.");
  const t = (await r.text()).trim(); if (!t) throw new Error("No answer came back. Try asking again.");
  return t;
}

const hist = [], log = $("log"), chat = $("chat"), PLACES = [[/calibrex|onair|nrcs|studio|\bAI\b/i, "#ai", "See the AI products"], [/border|tawang|osint|ncc|jai jawan|big story|defence|kashmir/i, "#field", "See the reporting"], [/rashtrix|raisina|views|engagement|audience/i, "#news", "See the numbers"], [/editor|anchor|producer|career|nktv|star/i, "#career", "See the career"]];
let busy = false, talk = false;
const state = (s, on) => { $("state").textContent = s; chat.classList.toggle("busy", on); face?.speak(on); };
/* His voice: recorded answers in an AI version of it. The portrait moves with the real sound. */
const lines = fetch("/voice/lines.json").then((r) => r.json()).catch(() => []);
lines.then((l) => { $("voice").hidden = !l.length; });
const sound = new Audio(); sound.preload = "none";
let meter = null, loop = 0, btn = null;
function hush() { sound.pause(); cancelAnimationFrame(loop); if (btn) { btn.classList.remove("on"); btn.lastElementChild.textContent = btn.dataset.label; btn = null; } $("ava").style.transform = ""; if (!busy) state("Ready", false); }
function play(id, b) {
  if (btn && btn === b) return hush();
  hush(); btn = b || null; if (b) { b.dataset.label ||= b.lastElementChild.textContent; b.classList.add("on"); b.lastElementChild.textContent = "Stop"; }
  sound.src = `/voice/${id}.mp3`;
  try { if (!meter) { const c = new AudioContext(), n = c.createAnalyser(); n.fftSize = 512; c.createMediaElementSource(sound).connect(n); n.connect(c.destination); meter = { c, n, d: new Uint8Array(512) }; } meter.c.resume(); } catch { meter = null; }
  state("Speaking", true); let v = 0;
  const f = () => { if (meter) { meter.n.getByteTimeDomainData(meter.d); let e = 0; for (const x of meter.d) e += (x - 128) ** 2; v += (Math.min(.99, Math.sqrt(e / 512) / 26) - v) * .3; if (!calm) { face?.speak(v * 1.6); $("ava").style.transform = `scale(${1 + v * .1})`; } } loop = requestAnimationFrame(f); };
  sound.play().then(f).catch((e) => { if (e.name === "AbortError") return; hush(); if (e.name !== "NotAllowedError") state("The recording would not play here", false); });
}
sound.addEventListener("ended", hush);
const hearButton = (id) => { const b = el("button", null, "hear"); b.type = "button"; b.append(el("i"), el("span", "Hear this in my voice")); b.onclick = () => play(id, b); return b; };
const voiceOn = (v) => { talk = v; $("voice").setAttribute("aria-pressed", v); $("voice").textContent = v ? "Voice on" : "Voice off"; };
async function ask(q) {
  q = q.trim(); if (!q || busy) return;
  if (!chat.open) chat.showModal(); hush(); busy = true; $("more").hidden = true;
  const me = el("p", q, "msg u"), it = el("div", null, "msg a"); log.append(me, it); log.setAttribute("aria-busy", "true"); state("Reading the record", true); log.scrollTop = log.scrollHeight;
  try {
    const said = (await lines).find((l) => l.q === q);
    const t0 = performance.now(), a = said ? said.text : await getAnswer({ text: q, history: hist });
    it.dataset.ms = Math.round(performance.now() - t0); render(it, a); log.scrollTop = Math.max(0, me.offsetTop - log.offsetTop - 12);
    hist.push({ role: "user", content: q }, { role: "assistant", content: a });
    const go = el("div", null, "go"); PLACES.filter(([r]) => r.test(a)).slice(0, 2).forEach(([, h, x]) => { const l = el("a", x); l.href = h; l.onclick = () => chat.close(); go.append(l); }); busy = false; state("Ready", false);
    if (said) { const h = hearButton(said.id); it.append(h); if (talk) play(said.id, h); }
    it.append(go);
  } catch (e) { render(it, e instanceof TypeError ? "The connection dropped. Check your network and ask again." : e.message); state("Ready", false); }
  busy = false; log.removeAttribute("aria-busy");
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (b) ask(b.dataset.q); });
all("[data-ask]").forEach((f) => f.addEventListener("submit", (e) => { e.preventDefault(); const i = f.elements.q; if (!i.value.trim()) return i.focus(); if (busy) return; const v = i.value; i.value = ""; ask(v); }));
$("fab").addEventListener("click", () => { chat.showModal(); if (innerWidth > 900) $("q1").focus(); });
$("shut").addEventListener("click", () => chat.close());
chat.addEventListener("click", (e) => { if (e.target === chat) chat.close(); });
chat.addEventListener("close", hush);
$("voice").addEventListener("click", () => { voiceOn(!talk); if (!talk) hush(); else log.querySelector(".msg.a:last-child .hear")?.click(); });
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) { $("mic").hidden = false; $("mic").addEventListener("click", () => { const r = new SR(); r.lang = "en-IN"; r.interimResults = true; state("Listening", true); r.onresult = (e) => { $("q1").value = [...e.results].map((x) => x[0].transcript).join(""); if (e.results[e.results.length - 1].isFinal) { const v = $("q1").value; $("q1").value = ""; ask(v); } }; r.onerror = () => state("Could not hear that. Type it instead.", false); r.onend = () => { if (!busy && $("state").textContent === "Listening") state("Ready", false); }; try { r.start(); } catch { state("Ready", false); } }); }
new IntersectionObserver(([e]) => $("fab").classList.toggle("off", e.isIntersecting), { threshold: .35 }).observe(document.querySelector(".hero"));

/* Fit check: suggested roles have written answers, anything else goes to the AI */
const ROLES = {"Head of AI for a newsroom": "**Why he fits**\nHe has already done this job: he built the AI systems his own newsrooms run on.\n**What he brings**\n- OnAir, his AI publishing and broadcast system, running three live news brands\n- NRCS, tracking every story, edit and approval in the Rashtrix newsroom\n- An editor’s judgement: AI drafts under a written charter, and people decide\n**Next step**\nTalk to him about your newsroom at ilmazsyed@gmail.com.", "Executive editor, TV news": "**Why he fits**\nHe has held the post, and he knows television from the producer’s desk to the anchor’s chair.\n**What he brings**\n- Executive Editor at Calcutta News, across broadcast and digital, July 2025 to May 2026\n- Ten years as senior producer and anchor at News18 Bangla\n- Founder of Rashtrix: 112.9 million views, June to December 2026, as reported by Meta and Google\n**Next step**\nTalk to him about your channel at ilmazsyed@gmail.com.", "Defence and OSINT analyst": "**Why he fits**\nHe has reported from the border and is certified in testing evidence from open sources.\n**What he brings**\n- Field reporting from the LAC at Tawang, the Myanmar border, Nagaland and Kashmir\n- OSINT certification from the Basel Institute on Governance, Switzerland\n- Builder of Intelligence Studio, which watches more than 50 live sources\n**Next step**\nTalk to him about your brief at ilmazsyed@gmail.com.", "Brand and audience growth lead, media": "**Why he fits**\nHe built a news brand from launch to 112.9 million views in seven months.\n**What he brings**\n- 0.97% Facebook engagement against 0.030% for the next best of six Bengali pages (Rival IQ, July 2026)\n- The Rashtrix brand line, the 2026 “Break the Box” campaign and the advertiser pitch\n- Channel and brand promotion at Star, 2014 to 2016\n**Next step**\nTalk to him about your audience at ilmazsyed@gmail.com."};
$("jd").addEventListener("submit", async (e) => {
  e.preventDefault(); const v = $("brief").value.trim(), m = $("jdmsg"), o = $("jdout"), b = e.submitter || e.target.querySelector("[type=submit]");
  if (v.length < 2) { m.textContent = "Type a role first, even just a job title."; $("brief").focus(); return; }
  if (b.disabled) return; b.disabled = true; m.textContent = "One moment"; o.hidden = true;
  try { const t = ROLES[v] || (await getAnswer({ mode: "fit", text: v })); o.hidden = false; render(o, t); m.textContent = ""; }
  catch (x) { m.textContent = x instanceof TypeError ? "The connection dropped. Try again." : x.message; }
  b.disabled = false;
});

/* Story flow */
const arts = [...all(".steps article")], pics = [...all(".stage img")];
const so = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const i = +e.target.dataset.s; arts.forEach((a, n) => a.classList.toggle("on", n === i)); pics.forEach((p, n) => p.classList.toggle("on", n === i)); } }), { rootMargin: "-48% 0px -48% 0px" });
arts[0].classList.add("on"); arts.forEach((a) => so.observe(a));

/* Career bars on one 2005 to 2027 scale */
all("#line li").forEach((li) => { const s = el("div", null, "span"), i = el("i"), A = 2005, W = 22; s.setAttribute("aria-hidden", "true"); i.style.left = (li.dataset.a - A) / W * 100 + "%"; i.style.width = (li.dataset.b - li.dataset.a) / W * 100 + "%"; s.append(i); li.append(s); });

/* Count up once */
const num = document.querySelector("[data-count]");
if (!calm) new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); const t0 = performance.now(), end = 112.9; const f = (t) => { const p = Math.min(1, (t - t0) / 1500); num.textContent = (end * (1 - Math.pow(1 - p, 4))).toFixed(1); if (p < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }, { threshold: .6 }).observe(num);

/* Episodes, loaded only when opened */
const film = $("film");
all("[data-v]").forEach((b) => b.addEventListener("click", () => { const f = el("iframe"); f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.v}?autoplay=1`; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.referrerPolicy = "strict-origin-when-cross-origin"; f.title = b.querySelector("b").textContent; $("fbox").replaceChildren(f); $("fyt").href = "https://www.youtube.com/watch?v=" + b.dataset.v; film.showModal(); }));
film.addEventListener("close", () => $("fbox").replaceChildren()); $("fshut").addEventListener("click", () => film.close()); film.addEventListener("click", (e) => { if (e.target === film) film.close(); });

/* Present mode */
const deck = $("deck");
all("[data-present]").forEach((b) => b.addEventListener("click", () => { $("dframe").src = "/deck"; deck.showModal(); deck.requestFullscreen?.().catch(() => {}); }));
addEventListener("message", (e) => { if (e.origin === location.origin && e.data === "close-deck") deck.close(); });
deck.addEventListener("close", () => { $("dframe").removeAttribute("src"); if (document.fullscreenElement) document.exitFullscreen(); });
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && deck.open && innerWidth > 900) deck.close(); });

$("copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText("ilmazsyed@gmail.com"); $("copy").textContent = "Copied"; } catch { $("copy").textContent = "Select the address to copy"; } setTimeout(() => ($("copy").textContent = "Copy email"), 2500); });
addEventListener("keydown", (e) => { if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); chat.showModal(); $("q1").focus(); } });

/* Shareable links: /?ask=a question opens with its answer, /?brief=text runs the fit check */
const link = new URLSearchParams(location.search), asked = (link.get("ask") || "").slice(0, 600), brief = (link.get("brief") || "").slice(0, 6000);
if (asked || brief) history.replaceState(null, "", location.pathname + location.hash);
if (asked) ask(asked);
else if (brief) { $("brief").value = brief; $("jd").scrollIntoView(); $("jd").requestSubmit(); }

/* Talk to me: loaded only when someone starts a conversation */
all("[data-call]").forEach((b) => b.addEventListener("click", async () => { hush(); if (chat.open) chat.close(); $("call").showModal(); face?.rest(true); try { (await import("/call.js")).start(); } catch { $("cstate").textContent = "The conversation could not load. Check your connection."; } }));
all("[data-role]").forEach((b) => b.addEventListener("click", () => { $("brief").value = b.dataset.role; $("jd").requestSubmit(); }));
$("brief").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("jd").requestSubmit(); } });
early($("brief"), (v) => ({ mode: "fit", text: v }), 8);
all("[data-ask] input").forEach((i) => early(i, (v) => ({ text: v, history: hist }), 14));
$("call").addEventListener("close", () => face?.rest(false));

/* Panels lean very slightly towards the pointer */
if (!calm && matchMedia("(hover: hover)").matches) all(".jd, .race, .shots figure, .stage").forEach((e) => { e.classList.add("lean"); e.addEventListener("pointermove", (v) => { const b = e.getBoundingClientRect(); e.style.setProperty("--rx", ((.5 - (v.clientY - b.top) / b.height) * 5).toFixed(2) + "deg"); e.style.setProperty("--ry", (((v.clientX - b.left) / b.width - .5) * 6).toFixed(2) + "deg"); }); e.addEventListener("pointerleave", () => { e.style.setProperty("--rx", "0deg"); e.style.setProperty("--ry", "0deg"); }); });
/* The portrait floats in front of the world */
if (!calm) addEventListener("pointermove", (e) => { const m = document.querySelector(".me"); m.style.setProperty("--x", (e.clientX / innerWidth - .5) * -16 + "px"); m.style.setProperty("--y", (e.clientY / innerHeight - .5) * -9 + "px"); }, { passive: true });
new IntersectionObserver(([e]) => $("fab").classList.toggle("end-off", e.isIntersecting), { threshold: .5 }).observe($("contact"));
/* Today's covers come from the live sites; a saved picture stands in if one is out of reach */
all("[data-still]").forEach((i) => { const f = () => { i.onerror = null; i.src = i.dataset.still; }; i.onerror = f; if (i.complete && i.currentSrc && !i.naturalWidth) f(); });
