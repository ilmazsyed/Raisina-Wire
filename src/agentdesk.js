// The Producer Agent panel in the Calibrex control room (agent.html; the agent is src/agent.js,
// the plan the Producer Agent brief). Owner only. The kill switch; how much the agent may do
// (advise / approve / do); its brain (Mistral free, Claude Haiku, or rules) and the cost meter;
// the questions waiting for the owner; its judgment of the stories now; what the media gate holds;
// the file-photo library; Raisina Wire; the channels it follows; and its log.
import { shell, api, toast, fail, esc, $, $$, istClock } from "./crshell.js";

let S = null, P = [];
const t = s => s ? istClock(Date.parse(String(s).includes("T") ? s : `${String(s).replace(" ", "T")}Z`), false) : "";
const BRAIN = { mistral: "Mistral", haiku: "Claude Haiku", rules: "Rules only (no AI)" };
const MODE = { advise: "Advise only", approve: "Do with approval", do: "Do and tell" };
const MODE_NOTE = { advise: "It suggests and logs; the desk's old rules run the screens.", approve: "Each new lead story waits for your yes. The rest it does and logs.", do: "It acts and tells you. It still asks first on anything outside the charter." };

async function shrink(file) {
  const bmp = await createImageBitmap(file);
  for (const [max, q] of [[2000, .86], [1600, .78], [1400, .68]]) {
    const scale = Math.min(1, max / bmp.width), w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, "image/webp", q));
    if (blob && blob.size < 1_700_000) return { blob, width: w, height: h };
  }
  throw new Error("This picture is too large even after compression.");
}
async function upload(file) {
  const { blob, width, height } = await shrink(file);
  const r = await fetch("/api/admin/images", { method: "POST", headers: { "content-type": blob.type, "x-image-width": String(width), "x-image-height": String(height) }, body: blob });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Upload failed."); return d.url;
}

function draw() {
  const c = S.cfg, b = S.brain, u = b.usage;
  const share = c.budget ? Math.min(100, Math.round(u.cost / c.budget * 100)) : 0;
  const open = S.asks.filter(a => a.status === "open"), done = S.asks.filter(a => a.status !== "open");
  $("main").innerHTML = `<div class="ag-desk">
  <section class="panel ag-top">
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px">
      <div class="amy-title"><img class="amy-av" src="/brand/amy.svg" alt="" width="56" height="56"><div><h2 style="margin:0">Amy <small class="muted">· Bulletin Producer</small></h2><b class="${c.on ? "ag-on" : "ag-off"}">${c.on ? "ON" : "OFF"}</b> · ${esc(MODE[c.mode])} · thinking with <b>${esc(BRAIN[b.now])}</b>${b.now !== c.brain ? ` <span class="tag amber">${esc(BRAIN[c.brain])} unavailable</span>` : ""}</div></div>
      ${c.on ? `<button class="btn red ag-kill" id="agKill" type="button">KILL SWITCH · turn Amy off</button>` : `<button class="btn green" id="agOn" type="button">Turn Amy on</button>`}
    </div>
    <p class="muted" style="margin:6px 0 0">${esc(MODE_NOTE[c.mode])} Off: the channel goes back to the desk's own rules at once.</p>
  </section>

  <div class="grid2">
  <section class="panel"><h2>Questions for you ${open.length ? `<span class="tag red">${open.length}</span>` : ""}</h2>
    ${open.length ? open.map(a => `<div class="ag-ask"><div><span class="tag ${["caps", "lead"].includes(a.kind) || a.note ? "amber" : "red"}">${esc(a.kind)}</span> <b lang="bn">${esc(a.title)}</b></div><p lang="bn">${esc(a.why)}</p>
      <small class="muted">${t(a.at)} · from ${esc(a.source)}${["caps", "lead"].includes(a.kind) ? "" : a.kind === "breaking" ? " · goes out the moment you say yes (an hour at most)" : a.note ? " · on air now: say no to take it off" : " · held off air until you answer"}</small>
      <div class="row"><button class="btn sm green" data-yes="${a.id}" type="button">${a.kind === "caps" ? "Yes, raise it" : a.kind === "breaking" ? "Yes, send it now" : a.note ? "Fine, it stays on air" : "Yes, it may air"}</button><button class="btn sm red" data-no="${a.id}" type="button">${a.kind === "caps" ? "No" : a.kind === "breaking" ? "No, don't send it" : a.note ? "Take it off air" : "No, keep it off"}</button></div></div>`).join("") : `<p class="muted">Nothing is waiting for you.</p>`}
    ${done.length ? `<details><summary>Answered today (${done.length})</summary>${done.map(a => `<div class="ag-li"><span class="tag ${a.status === "yes" ? "green" : "red"}">${a.status}</span> <span lang="bn">${esc(a.title)}</span> <small class="muted">${esc(a.kind)} · ${t(a.answeredAt)} · ${esc(a.answeredBy)}</small></div>`).join("")}</details>` : ""}
  </section>

  <section class="panel"><h2>Brain and cost meter</h2>
    <div class="ag-kv"><span>Mistral key</span><b>${b.keys.mistral ? "set" : "not set"}</b><span>Anthropic key</span><b>${b.keys.haiku ? "set" : "not set"}</b>
      <span>Mistral this month</span><b>${u.mistral.calls} calls · ${Math.round((u.mistral.in + u.mistral.out) / 1000)}K tokens · free</b>
      <span>Claude Haiku this month</span><b>${u.haiku.calls} calls · $${u.cost.toFixed(2)}${c.budget ? ` of $${c.budget}` : ""}</b></div>
    ${c.brain === "haiku" && c.budget ? `<div class="ag-bar"><i style="width:${share}%" class="${share >= 100 ? "full" : share >= 80 ? "warn" : ""}"></i></div><small class="muted">At 80% you get an alert; at 100% the agent uses Mistral until next month.</small>` : ""}
    ${["haiku", "mistral"].map(k => b.rest[k] ? `<p class="muted">${esc(BRAIN[k])} is resting until ${t(new Date(b.rest[k].until).toISOString())}: ${esc(b.rest[k].why)}</p>` : "").join("")}
    ${S.ai ? `<p style="margin:8px 0 0"><b>Last judgment</b> ${t(S.ai.at)} by ${esc(BRAIN[S.ai.brain] || S.ai.brain)}${S.ai.error ? ` · <span class="tag amber">${esc(S.ai.error)}</span>` : ""}</p>${S.ai.note ? `<p lang="bn" class="ag-note">${esc(S.ai.note)}</p>` : ""}` : `<p class="muted">No AI judgment yet.</p>`}
  </section>
  </div>

  <section class="panel"><h2>Settings</h2>
    <form id="agCfg" class="ag-form">
      <label>How much it may do<select name="mode">${S.modes.map(m => `<option value="${m}" ${c.mode === m ? "selected" : ""}>${esc(MODE[m])}</option>`).join("")}</select></label>
      <label>Brain<select name="brain">${S.brains.map(m => `<option value="${m}" ${c.brain === m ? "selected" : ""}>${esc(BRAIN[m])}</option>`).join("")}</select></label>
      <label>Claude Haiku budget a month (US $)<input type="number" min="0" max="500" step="1" name="budget" value="${c.budget}"></label>
      <label>Alert again, unconfirmed news (minutes)<input type="number" min="5" max="720" name="wu" value="${c.wait.unconfirmed}"></label>
      <label>Alert again, other questions (minutes)<input type="number" min="5" max="720" name="wo" value="${c.wait.other}"></label>
      <label class="ag-chk"><input type="checkbox" name="videos" ${c.videos ? "checked" : ""}> Raisina Wire YouTube videos at :05 and :20 of each half-hour</label>
      <label class="ag-chk"><input type="checkbox" name="breaking" ${c.breaking !== "off" ? "checked" : ""}> Breaking from the desk waits for my yes (yours goes at once; no answer in an hour and it lapses)</label>
      <label class="ag-chk"><input type="checkbox" name="rw" ${c.rw.on ? "checked" : ""}> Read Raisina Wire's stories</label>
      <label>Raisina Wire address<input name="rwurl" value="${esc(c.rw.url)}"></label>
      <div><button class="btn green" type="submit">Save settings</button></div>
    </form>
    <p class="muted" style="margin:8px 0 0">Tiers, channels and the 11:00 / 17:00 sheets are on your page in the app (<a href="/mybrief">/mybrief</a>). Companion buttons: <code>/api/companion/h/agent-off</code> and <code>/api/companion/h/agent-on</code> with your Companion token.</p>
  </section>

  <section class="panel"><h2>Stories now, as the agent sees them</h2>
    <div class="ag-tbl">${S.ranked.map(x => `<div class="ag-tr${x.held ? " held" : ""}"><b class="ag-sc">${x.score}</b><div><a href="/article/${encodeURIComponent(x.slug)}" lang="bn" target="_blank">${esc(x.title)}</a>
      <small class="muted">${t(x.at)}${x.tier ? ` · <span class="tag ${x.tier === "lead" ? "red" : ""}">${x.tier}</span>` : ""}${x.ai ? ` · AI: ${esc(x.ai.tier)} — ${esc(x.ai.why)}` : ""}${x.trend?.n ? ` · on ${x.trend.n} channel(s)${x.trend.live ? " LIVE" : ""}` : ""}${x.pinned ? " · pinned" : ""}${x.dropped ? " · dropped" : ""}${x.held ? " · held for you" : ""}</small></div></div>`).join("") || `<p class="muted">No stories in the last twelve hours.</p>`}</div>
  </section>

  <div class="grid2">
  <section class="panel"><h2>Held by the media gate</h2>
    ${S.held.length ? S.held.map(h => `<div class="ag-li"><span lang="bn">${esc(h.title)}</span> <small class="muted">${h.tier ? `${h.tier} · ` : ""}${h.lacks.map(esc).join(", ")}</small></div>`).join("") + `<p><a class="btn sm" href="/avodesk.html">Open the AVO desk</a></p>` : `<p class="muted">Nothing is held.</p>`}
  </section>

  <section class="panel"><h2>File-photo library (${P.length})</h2>
    <p class="muted" style="margin:0 0 6px">Raisina Wire's own or licensed photos of the regular faces and places. A lead or major story with fewer than two pictures gets the ones whose names it mentions. Never a TV channel's picture.</p>
    <form id="agPhoto" class="ag-form"><label>Photo<input type="file" name="file" accept="image/*" required></label>
      <label>Names (comma-separated, Bengali and English)<input name="names" placeholder="মমতা বন্দ্যোপাধ্যায়, মুখ্যমন্ত্রী, Mamata Banerjee" required></label>
      <label>Credit<input name="credit" placeholder="ফাইল ছবি"></label><div><button class="btn green" type="submit">Add the photo</button></div></form>
    <div class="ag-photos">${P.map(p => `<figure><img src="${esc(p.url)}" alt="" loading="lazy"><figcaption lang="bn">${esc(p.names)}</figcaption><button class="btn sm red" data-rm="${p.id}" type="button">Remove</button></figure>`).join("")}</div>
  </section>
  </div>

  <div class="grid2">
  <section class="panel"><h2>Raisina Wire</h2>
    ${!c.rw.on ? `<p class="muted">Off.</p>` : !S.rw?.at ? `<p class="muted">Not read yet.</p>` : `<p class="muted">Read ${t(S.rw.at)}${S.rw.error ? ` · <span class="tag amber">${esc(S.rw.error)}</span>` : ""}</p>
      <h3>It leads with</h3>${S.rw.lead.map(a => `<div class="ag-li">${esc(a.title)} <small class="muted">${t(a.at)}</small></div>`).join("") || `<p class="muted">No stories in the last twelve hours.</p>`}
      ${S.rw.missing.length ? `<h3>Raisina Wire has nothing on</h3>${S.rw.missing.map(a => `<div class="ag-li"><a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.title)}</a></div>`).join("")}` : ""}`}
    <h3>Desk plan sent to Raisina Wire</h3>${!S.rw?.link ? `<p class="muted">Not linked. Set the secret RW_AGENT_TOKEN on Raisina Wire and the same value as RAISINA WIRE_AGENT_TOKEN on Raisina Wire (README, step 17).</p>`
      : !S.rw.push ? `<p class="muted">Linked. The first plan goes within fifteen minutes.</p>`
      : S.rw.push.ok ? `<p class="muted">Sent ${t(S.rw.push.at)}: ${S.rw.push.leads} lead, ${S.rw.push.cover} to cover, ${S.rw.push.holds} held. Raisina Wire's editors see it on their admin page.</p>`
      : `<p><span class="tag amber">Not sent</span> ${esc(S.rw.push.error)} <small class="muted">${t(S.rw.push.at)}</small></p>`}
  </section>
  <section class="panel"><h2>ABP Ananda and News18 Bangla</h2>
    ${S.trend.channels.map(ch => `<h3>${esc(ch.name)}</h3>${ch.items.slice(0, 4).map(x => `<div class="ag-li" lang="bn">${x.live ? `<span class="tag red">LIVE</span> ` : ""}${esc(x.title)} <small class="muted">${t(x.at)}</small></div>`).join("") || `<p class="muted">Nothing in the last three hours.</p>`}`).join("")}
    ${S.trend.gaps.length ? `<h3>Both have it, we do not</h3>${S.trend.gaps.map(g => `<div class="ag-li" lang="bn">${esc(g.title)}</div>`).join("")}` : ""}
    ${S.trendErrors?.length ? `<p class="tag amber">${S.trendErrors.map(esc).join(" · ")}</p>` : ""}
  </section>
  </div>

  <section class="panel"><h2>Log</h2>${S.log.map(l => `<div class="ag-li"><small class="muted">${t(l.at)} · ${esc(l.kind)}</small> <span lang="bn">${esc(l.note)}</span></div>`).join("") || `<p class="muted">Nothing yet.</p>`}</section>
  </div>`;
  bind();
}

const reload = async () => { [S, { photos: P }] = await Promise.all([api("/api/owner/agent"), api("/api/owner/agent/photos")]); draw(); };
const act = (fn, msg) => fn().then(() => { if (msg) toast(msg); return reload(); }).catch(fail);
function bind() {
  $("#agKill")?.addEventListener("click", () => { if (confirm("Turn Amy off now? The channel goes back to the desk's own rules.")) act(() => api("/api/owner/agent/kill", { method: "POST", body: { on: false } }), "Amy is off."); });
  $("#agOn")?.addEventListener("click", () => act(() => api("/api/owner/agent/kill", { method: "POST", body: { on: true } }), "The agent is on."));
  $$("[data-yes]").forEach(b => b.addEventListener("click", () => act(() => api("/api/owner/agent/ask", { method: "POST", body: { id: b.dataset.yes, yes: true } }), "Answered: yes.")));
  $$("[data-no]").forEach(b => b.addEventListener("click", () => act(() => api("/api/owner/agent/ask", { method: "POST", body: { id: b.dataset.no, yes: false } }), "Answered: no. It stays off air.")));
  $$("[data-rm]").forEach(b => b.addEventListener("click", () => { if (confirm("Remove this file photo?")) act(() => api("/api/owner/agent/photos", { method: "POST", body: { remove: b.dataset.rm } }), "Removed."); }));
  $("#agCfg")?.addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target);
    act(() => api("/api/owner/agent/settings", { method: "POST", body: { mode: f.get("mode"), brain: f.get("brain"), budget: Number(f.get("budget")), wait: { unconfirmed: Number(f.get("wu")), other: Number(f.get("wo")) }, videos: !!f.get("videos"), breaking: f.get("breaking") ? "ask" : "off", rw: { on: !!f.get("rw"), url: f.get("rwurl") } } }), "Saved.");
  });
  $("#agPhoto")?.addEventListener("submit", e => {
    e.preventDefault(); const f = new FormData(e.target), file = f.get("file");
    act(async () => { const url = await upload(file); await api("/api/owner/agent/photos", { method: "POST", body: { url, names: f.get("names"), credit: f.get("credit") } }); }, "Photo added.");
  });
}

(async () => {
  const me = await shell("Amy – Bulletin Producer");
  if (!me) return;
  if (!me.owner) { $("main").innerHTML = `<div class="cr-denied"><h2>Owner only</h2><p>Amy's panel is for the owner.</p></div>`; return; }
  await reload().catch(fail);
  setInterval(() => { if (!document.hidden && !$("main :focus")) reload().catch(() => {}); }, 60000);
})();
