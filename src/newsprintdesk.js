// The Newsprint desk: the control room of Raisina Wire, the daily magazine (src/magazine.js). The
// same desk as Rashtrix's newsprint desk, made for the magazine instead of a daily paper: one issue
// a day, drafted on its own four hours before its time from the stories the desks sent to the
// newsprint ("Send to newsprint" on the Stories, Wire, AVO and Breaking desks) and the day's news.
// Here the editor chooses the cover story, orders, moves and removes stories section by section,
// adds others, writes the cover lines in English, Hindi and Bengali, and approves it. At its time
// the issue goes out, approved or not.
import { shell, api, toast, fail, esc, $, $$, istClock } from "./crshell.js";

const S = { d: null, day: "", items: [], cover: {}, dirty: false, showAdd: "", lang: "en" };
const LANGS = { en: "English", hi: "Hindi", bn: "Bengali" };
const STATUS = { draft: ["DRAFT", "amber"], approved: ["APPROVED", "green"], published: ["OUT", ""] };
const FROM = { breaking: "Breaking desk", avo: "AVO desk", wire: "Wire desk", article: "Stories desk", stories: "Stories desk" };
const day = d => { try { return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); } catch { return d; } };
const left = t => { const m = Math.round((Date.parse(t) - Date.now()) / 60e3); if (m <= 0) return "passed"; const h = Math.floor(m / 60); return `${h ? `${h} h ` : ""}${m % 60} min`; };
const utc = s => Date.parse(String(s || "").includes("T") ? s : `${String(s).replace(" ", "T")}Z`);

// Every story the desk knows about: the issue's own, then the candidates.
function stories() {
  const m = new Map(), I = S.d?.issue;
  for (const p of S.d?.pool || []) m.set(p.id, p);
  for (const sec of I?.sections || []) for (const c of sec.items) m.set(c.id, { ...m.get(c.id), ...c });
  if (I?.cover?.story) m.set(I.cover.story.id, { ...m.get(I.cover.story.id), ...I.cover.story });
  return m;
}

function draw() {
  const d = S.d, I = d?.issue, out = I?.status === "published", M = stories(), sentIds = new Set((d?.sent || []).map(p => p.article));
  const todays = (d?.issues || []).find(x => x.id === d?.today);
  $("main").innerHTML = `<section class="panel pd">
    <div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2>Newsprint desk</h2>
      <div class="row"><a class="btn sm" href="/magazine" target="_blank" rel="noopener">Open the magazine ↗</a><button class="btn sm" id="npR">Refresh</button></div></div>
    <p class="muted" style="margin:0">Raisina Wire, the daily magazine: one issue a day at <b>${esc(d.settings.time)}</b> India time, in English, Hindi and Bengali. It is drafted on its own four hours before, from the stories sent to the newsprint and the day's news, and redrafted every 20 minutes until you change it. Choose the cover story, order the sections, write the cover lines and approve. At its time it goes out, approved or not.</p>
    <div class="np-next row" style="flex-wrap:wrap;gap:10px"><button type="button" class="np-slot ${S.day === d.today ? "on" : ""}" data-pick="${esc(d.today)}"><b>Today's issue</b><small>${esc(day(d.today))}</small>
        <small><span>Goes out</span> ${esc(d.settings.time)} · ${S.day === d.today ? `<span>in</span> ${left(d.publishAt)}` : ""}</small>
        <span class="tag ${todays ? STATUS[todays.status][1] : ""}">${todays ? STATUS[todays.status][0] : "NOT DRAFTED YET"}</span></button></div>
    <div class="row" style="flex-wrap:wrap;gap:6px"><small class="muted">Earlier issues:</small>${(d.issues || []).filter(x => x.id !== d.today).slice(0, 8).map(x => `<button type="button" class="btn sm ${S.day === x.id ? "on" : ""}" data-pick="${esc(x.id)}">No. ${x.number} · ${esc(day(x.id))}</button>`).join("") || `<small class="muted">None yet.</small>`}</div>
  </section>
  ${I ? `<section class="panel pd">
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
      <h2 style="margin:0">Issue No. ${I.number} · ${esc(day(I.day))} <span class="tag ${STATUS[I.status][1]}">${STATUS[I.status][0]}</span></h2>
      <div class="row" style="flex-wrap:wrap">${out ? `<a class="btn sm" href="/magazine/${esc(I.day)}" target="_blank" rel="noopener">Read it ↗</a>` : `
        <button class="btn sm green" id="npSave" ${S.dirty ? "" : "hidden"}>Save changes</button>
        <button class="btn sm" id="npBuild" title="Draft it again from the latest news (your changes are lost)">Draft again</button>
        <button class="btn sm ${I.status === "approved" ? "" : "green"}" id="npOk">${I.status === "approved" ? "Withdraw approval" : "✓ Approve"}</button>
        <button class="btn sm red" id="npPrint">Publish now</button>`}</div></div>
    <small class="muted">${out ? `<span>Out at</span> ${istClock(utc(I.publishedAt), false)}` : `<span>Goes out at</span> ${istClock(Date.parse(d.publishAt), false)}`}
      ${I.approvedBy ? ` · <span>Approved by</span> ${esc(I.approvedBy)}` : ""}${I.builtAt ? ` · <span>Drafted at</span> ${istClock(utc(I.builtAt), false)}` : ""}
      ${I.touched ? " · <span>Edited by hand (no longer redrafted on its own)</span>" : out ? "" : " · <span>Untouched: redrafted every 20 minutes with the latest news</span>"}</small>
    <div class="np-langs row" style="flex-wrap:wrap;gap:6px;margin-top:10px">${Object.entries(LANGS).map(([k, v]) => `<button type="button" class="btn sm ${S.lang === k ? "on" : ""}" data-eplang="${k}">${v} cover${S.cover[k]?.line ? " ✎" : ""}</button>`).join("")}</div>
    <small class="muted">${S.lang === "en" ? "The English cover. The stories inside are the site's own; edit a story on the Stories desk." : `The ${LANGS[S.lang]} cover. Stories inside show their ${LANGS[S.lang]} version where one is written, the English otherwise.`}</small>
    <div class="np-pages">${coverPage(M, out, sentIds)}${d.sections.map((sec, si) => sectionPage(sec, si, M, out, sentIds)).join("")}</div>
  </section>` : S.day ? `<section class="panel pd"><p class="muted">${d.issue === null && S.day === d.today ? "Today's issue is drafted four hours before it goes out." : "Loading…"}</p>${S.day === d.today ? `<button class="btn sm green" id="npBuild">Draft it now</button>` : ""}</section>` : ""}
  <section class="panel pd">
    <h2>Sent to the newsprint <small class="muted">(${(d.sent || []).length})</small></h2>
    <p class="muted" style="margin:0">Stories the desks sent for the magazine. They go in the next issue first.</p>
    <div class="pd-list">${(d.sent || []).map(p => `<div class="pd-card row" style="gap:10px;align-items:center"><span class="tag">${FROM[p.sentFrom] || esc(p.sentFrom || "Desk")}</span>
      <b style="flex:1">${esc(p.title)}</b><small class="muted">${esc(p.sentBy || "")} · ${istClock(utc(p.at), false)}</small>
      <button class="btn sm red" data-unpool="${esc(p.id)}">Remove</button></div>`).join("") || `<p class="muted">Nothing sent yet. Use “Send to newsprint” on the Stories, Wire, AVO or Breaking desk.</p>`}</div>
  </section>
  <section class="panel pd"><h2>When it goes out</h2>
    <p class="muted" style="margin:0">The issue's time each day (India time). Drafting starts four hours before.</p>
    <div class="row" style="flex-wrap:wrap;gap:12px"><label class="row" style="gap:6px"><span>Time</span> <input type="time" id="npTime" value="${esc(d.settings.time)}"></label>
      <label class="row" style="gap:6px"><input type="checkbox" id="npOn" ${d.settings.on ? "checked" : ""}> <span>Publish an issue every day</span></label>
      <button class="btn sm green" id="npSet">Save</button></div></section>`;
  wire();
}

const card = (x, M, sentIds) => { const a = M.get(x) || { title: "(a story no longer on the site)" }; return `${sentIds.has(x) ? `<span class="tag amber">SENT</span>` : ""}
  <div class="np-text"><b>${esc(a.title)}</b><small class="muted">${esc(a.dek || "")}</small><small class="np-by">${esc(a.category || "")}${a.origin === "wire" ? " · Wire desk" : ""}</small>
    <div class="np-media">${a.image ? `<span class="np-m"><img src="${esc(a.image)}" alt="" loading="lazy"><small>Picture</small></span>` : `<small class="muted">No picture (set in type only)</small>`}</div></div>`; };

function coverPage(M, out, sentIds) {
  const lead = S.d.issue.lead, c = S.cover[S.lang] || {};
  return `<div class="np-page"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Cover</h3>
    ${out ? "" : `<button class="btn sm" id="npWrite" title="Gemini writes the cover lines in all three languages (the stories' headlines without it)">✍ Write the cover lines</button>`}</div>
    ${lead ? `<div class="np-item lead"><span class="tag red">COVER STORY</span>${card(lead, M, sentIds)}</div>` : `<p class="muted">No cover story yet: make one of the stories below the cover story.</p>`}
    <div class="np-form pd-edit stack" style="gap:10px"><h3 style="margin:0">Cover lines <small class="muted">(${LANGS[S.lang]}${c.line ? "" : ": written at publishing if empty"})</small></h3>
      <label class="stack" style="gap:4px;max-width:420px"><small>Kicker (1 to 3 words above the line)</small><input data-cv="kicker" maxlength="40" value="${esc(c.kicker || "")}" ${out ? "disabled" : ""}></label>
      <label class="stack" style="gap:4px"><small>Cover line (at most 6 words)</small><input data-cv="line" maxlength="90" value="${esc(c.line || "")}" ${out ? "disabled" : ""}></label>
      <label class="stack" style="gap:4px"><small>Under the line (one sentence)</small><input data-cv="sub" maxlength="200" value="${esc(c.sub || "")}" ${out ? "disabled" : ""}></label>
      <label class="stack" style="gap:4px"><small>Teasers for the other stories (one a line, up to five)</small><textarea data-cv="teasers" rows="4" ${out ? "disabled" : ""}>${esc((c.teasers || []).join("\n"))}</textarea></label></div></div>`;
}

function sectionPage(sec, si, M, out, sentIds) {
  const list = S.items.filter(i => i.section === sec.key);
  return `<div class="np-page"><div class="row" style="justify-content:space-between"><h3 style="margin:0"><span>${esc(sec.title)}</span> <small class="muted">(${list.length})</small></h3>
    ${out ? "" : `<button class="btn sm" data-add="${sec.key}">${S.showAdd === sec.key ? "Close" : "+ Add a story"}</button>`}</div>
    ${S.showAdd === sec.key ? addList(sec.key, M, sentIds) : ""}
    ${list.map((x, i) => `<div class="np-item">${card(x.id, M, sentIds)}
      ${out ? "" : `<div class="np-tools"><a class="btn sm" href="/admin#editorial" target="_blank" rel="noopener" title="Edit the story on the Stories desk">✎ Edit</a><button class="btn sm" data-lead="${esc(x.id)}">Make cover story</button>
        <button class="btn sm" data-up="${esc(x.id)}" ${i ? "" : "disabled"}>▲</button><button class="btn sm" data-down="${esc(x.id)}" ${i < list.length - 1 ? "" : "disabled"}>▼</button>
        <select data-move="${esc(x.id)}"><option value="">Move to…</option>${S.d.sections.map(q => q.key === sec.key ? "" : `<option value="${q.key}">${esc(q.title)}</option>`).join("")}</select>
        <button class="btn sm red" data-drop="${esc(x.id)}">Remove</button></div>`}</div>`).join("") || `<p class="muted">No stories in this section.</p>`}</div>`;
}
function addList(key, M, sentIds) {
  const used = new Set([S.d.issue.lead, ...S.items.map(i => i.id)]);
  const c = (S.d.pool || []).filter(x => !used.has(x.id)).sort((a, b) => (sentIds.has(b.id) - sentIds.has(a.id)) || ((b.section === key) - (a.section === key))).slice(0, 40);
  return `<div class="np-add">${c.map(x => `<div class="row" style="gap:8px"><button class="btn sm green" data-pickc="${key}:${esc(x.id)}">Add</button>${sentIds.has(x.id) ? `<span class="tag amber">SENT</span>` : ""}<span>${esc(x.title)}</span><small class="muted">${esc(x.category)}</small></div>`).join("") || `<p class="muted">No other stories from the last 30 hours.</p>`}</div>`;
}

function keepCover() {
  if (!$("[data-cv]")) return;
  const c = { ...(S.cover[S.lang] || {}) };
  $$("[data-cv]").forEach(el => { c[el.dataset.cv] = el.dataset.cv === "teasers" ? el.value.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 5) : el.value.trim(); });
  S.cover[S.lang] = c;
}
function change(fn) { keepCover(); fn(S.items); S.dirty = true; draw(); }
const at = id => S.items.findIndex(i => i.id === id);
function wire() {
  $("#npR").onclick = () => load();
  $$("[data-pick]").forEach(b => b.onclick = () => { if (S.dirty && !confirm("Leave without saving your changes?")) return; S.day = b.dataset.pick; S.dirty = false; S.showAdd = ""; load(); });
  $$("[data-unpool]").forEach(b => b.onclick = async () => { try { await api(`/api/admin/magazine/pool/${encodeURIComponent(b.dataset.unpool)}`, { method: "DELETE" }); load(true); } catch (e) { fail(e); } });
  $("#npSet").onclick = async () => { try { await api("/api/admin/magazine/settings", { method: "PUT", body: { time: $("#npTime").value, on: $("#npOn").checked } }); toast("Saved."); load(true); } catch (e) { fail(e); } };
  const base = () => `/api/admin/magazine/${S.day}`;
  if ($("#npBuild")) $("#npBuild").onclick = async () => { if (S.d.issue && !confirm("Draft this issue again from the latest news? Changes made by hand are lost.")) return; try { await api(`${base()}/build`, { method: "POST" }); S.dirty = false; toast("Drafted again."); load(true); } catch (e) { fail(e); } };
  if (!S.d.issue) return;
  $$("[data-cv]").forEach(el => el.oninput = () => { keepCover(); S.dirty = true; $("#npSave").hidden = false; });
  $$("[data-up]").forEach(b => b.onclick = () => change(L => { const i = at(b.dataset.up), sec = L[i].section; let j = i - 1; while (j >= 0 && L[j].section !== sec) j--; if (j >= 0) [L[j], L[i]] = [L[i], L[j]]; }));
  $$("[data-down]").forEach(b => b.onclick = () => change(L => { const i = at(b.dataset.down), sec = L[i].section; let j = i + 1; while (j < L.length && L[j].section !== sec) j++; if (j < L.length) [L[j], L[i]] = [L[i], L[j]]; }));
  $$("[data-drop]").forEach(b => b.onclick = () => change(L => { L.splice(at(b.dataset.drop), 1); }));
  $$("[data-move]").forEach(s => s.onchange = () => { if (!s.value) return; change(L => { const [x] = L.splice(at(s.dataset.move), 1); L.push({ ...x, section: s.value }); }); });
  $$("[data-add]").forEach(b => b.onclick = () => { keepCover(); S.showAdd = S.showAdd === b.dataset.add ? "" : b.dataset.add; draw(); });
  $$("[data-pickc]").forEach(b => b.onclick = () => { const [key, ...r] = b.dataset.pickc.split(":"); const id = r.join(":"); S.showAdd = ""; change(L => { L.push({ id, section: key }); }); });
  $$("[data-eplang]").forEach(b => b.onclick = () => { keepCover(); S.lang = b.dataset.eplang; draw(); });
  const save = async () => {
    if (!S.dirty) return; keepCover();
    await api(`${base()}/items`, { method: "POST", body: { items: S.items } });
    const c = Object.fromEntries(Object.keys(LANGS).map(l => [l, S.cover[l] || {}]));
    if (Object.values(c).some(x => x.line)) await api(`${base()}/cover`, { method: "POST", body: c });
    S.dirty = false;
  };
  $$("[data-lead]").forEach(b => b.onclick = async () => { try { await save(); await api(`${base()}/lead`, { method: "POST", body: { id: b.dataset.lead } }); toast("The cover story is changed. Write the cover lines again."); load(true); } catch (e) { fail(e); } });
  if ($("#npWrite")) $("#npWrite").onclick = async () => { try { await save(); toast("Writing the cover lines…"); await api(`${base()}/write-cover`, { method: "POST" }); toast("Cover lines written in English, Hindi and Bengali."); load(true); } catch (e) { fail(e); } };
  if ($("#npSave")) $("#npSave").onclick = async () => { try { await save(); toast("Saved."); load(true); } catch (e) { fail(e); } };
  if ($("#npOk")) $("#npOk").onclick = async () => { const undo = S.d.issue.status === "approved"; try { await save(); await api(`${base()}/approve`, { method: "POST", body: { undo } }); toast(undo ? "Approval withdrawn." : "Approved: it goes out at its time."); load(true); } catch (e) { fail(e); } };
  if ($("#npPrint")) $("#npPrint").onclick = async () => { if (!confirm("Publish this issue now? It goes out to readers at once.")) return; try { await save(); toast("Publishing: the cover lines are being written where empty…"); await api(`${base()}/publish`, { method: "POST" }); toast("Published."); load(true); } catch (e) { fail(e); } };
}

async function load(quiet = false) {
  try {
    if (!quiet) { S.d = S.d && { ...S.d, issue: undefined }; }
    const d = await api(`/api/admin/magazine${S.day ? `/${S.day}` : ""}?build=1`);
    S.d = d; S.day = d.day;
    S.items = structuredClone(d.items || []);
    S.cover = structuredClone(d.issue?.coverEdit || {});
    S.dirty = false; draw();
  } catch (e) { fail(e); }
}

(async () => {
  const user = await shell("Newsprint desk");
  if (!user) return;
  $("main").innerHTML = `<p class="muted">Loading…</p>`;
  await load(); setInterval(() => { if (!S.dirty && !S.showAdd) load(true); }, 60000);
})();
