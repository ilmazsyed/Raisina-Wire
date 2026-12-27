// The breaking social-card panel, shared by the Breaking desk and the on-air console: write a
// headline, pick the language, the flash and the desk, add a picture, preview it live and download
// the 1080×1080 card to post on Facebook, Instagram or YouTube. The card is drawn by
// src/socialcard-html.js and photographed by Browser Rendering on download (src/socialcard.js),
// so Bengali and Hindi are shaped correctly.
import { api, toast, fail, esc } from "./crshell.js";
import { socialCardHTML, DESK, deskLabel } from "./socialcard-html.js";

const KINDS = [["breaking", "ব্রেকিং নিউজ · BREAKING"], ["justin", "এইমাত্র · JUST IN"], ["big", "বড় খবর · BIG STORY"], ["exclusive", "একান্ত · EXCLUSIVE"]];
const LANGS = [["bn", "বাংলা"], ["en", "English"], ["hi", "हिन्दी"]];
const placeholder = l => l === "hi" ? "ब्रेकिंग हेडलाइन लिखें" : l === "en" ? "Write the breaking headline" : "ব্রেকিং শিরোনাম লিখুন";
const subPlaceholder = l => l === "hi" ? "दूसरी लाइन (वैकल्पिक)" : l === "en" ? "Second line (optional)" : "দ্বিতীয় লাইন (ঐচ্ছিক)";

async function uploadImage(file) {
  const bmp = await createImageBitmap(file);
  for (const [max, q] of [[1920, .86], [1600, .8], [1400, .72]]) {
    const k = Math.min(1, max / bmp.width), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, "image/webp", q));
    if (blob && blob.size < 1_700_000) {
      const r = await fetch("/api/admin/images", { method: "POST", headers: { "content-type": blob.type, "x-image-width": String(w), "x-image-height": String(h) }, body: blob });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Upload failed."); return d.url;
    }
  }
  throw new Error("This picture is too large even after compression.");
}

// Pick a picture already uploaded to the control room (the last 60).
async function pickUpload(onPick) {
  let imgs;
  try { imgs = (await api("/api/admin/images")).images || []; } catch (e) { return fail(e); }
  if (!imgs.length) return toast("No uploads yet. Upload a picture or paste a link.", true);
  const d = document.createElement("dialog");
  d.style.cssText = "max-width:680px;width:92vw;border:0;border-radius:14px;padding:16px;background:#12151c;color:#fff";
  d.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><b>Recent uploads</b><button class="btn sm" data-x>Close</button></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px;max-height:60vh;overflow:auto;padding:2px">
    ${imgs.map(im => `<button type="button" data-u="${esc(im.url)}" style="border:0;padding:0;cursor:pointer;background:none"><img src="${esc(im.url)}" alt="" loading="lazy" style="width:100%;height:110px;object-fit:cover;border-radius:8px"></button>`).join("")}</div>`;
  document.body.appendChild(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  d.querySelector("[data-x]").onclick = () => d.close();
  d.querySelectorAll("[data-u]").forEach(b => b.onclick = () => { onPick(b.dataset.u); d.close(); });
}

// el: the container. opts.getDeskPicture?: () => url|null (offers "Use the breaking picture").
// opts.defaultLang?: "bn" | "en" | "hi".
export function mountSocialCard(el, opts = {}) {
  const S = { lang: opts.defaultLang || "bn", desk: Object.keys(DESK)[0], kind: "breaking", line: "", sub: "", image: "" };
  const q = s => el.querySelector(s), qa = s => el.querySelectorAll(s);

  const previewHTML = () => socialCardHTML({ line: S.line.trim() || placeholder(S.lang), sub: S.sub, lang: S.lang, desk: S.desk, kind: S.kind, image: S.image, base: location.origin + "/", dateISO: new Date().toISOString() });
  let prevTimer;
  const updatePreview = () => {
    const dl = q("#scDl"); if (dl) dl.disabled = !(S.line.trim() && S.image);
    clearTimeout(prevTimer);
    prevTimer = setTimeout(() => { const f = q("#scPrev"); if (f) f.srcdoc = previewHTML(); }, 350);
  };

  async function downloadCard() {
    if (!S.line.trim()) return toast("Write the breaking headline.", true);
    if (!S.image) return toast("Add a picture for the card.", true);
    const btn = q("#scDl"), label = btn.textContent; btn.disabled = true; btn.textContent = "Making the card…";
    try {
      const r = await fetch("/api/admin/social-card", { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ line: S.line, sub: S.sub, lang: S.lang, desk: S.desk, kind: S.kind, image: S.image }) });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || `The card could not be made (${r.status}).`); }
      const blob = await r.blob(), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `breaking-${S.lang}-${Date.now()}.png`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast("Card downloaded. Post it on social media.");
    } catch (e) { fail(e); }
    finally { btn.disabled = false; btn.textContent = label; }
  }

  function draw() {
    const langOpts = LANGS.map(([v, n]) => `<option value="${v}" ${S.lang === v ? "selected" : ""}>${n}</option>`).join("");
    const kindOpts = KINDS.map(([v, n]) => `<option value="${v}" ${S.kind === v ? "selected" : ""}>${n}</option>`).join("");
    const deskOpts = Object.keys(DESK).map(k => `<option value="${esc(k)}" ${S.desk === k ? "selected" : ""}>${esc(deskLabel(k, S.lang))} · ${esc(k)}</option>`).join("");
    const deskPic = opts.getDeskPicture?.();
    el.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2>Breaking card for social <small class="muted">· 1080×1080 · download and post on Facebook, Instagram, YouTube</small></h2></div>
      <div style="display:flex;gap:22px;flex-wrap:wrap;align-items:flex-start">
        <div style="flex:1;min-width:300px;display:flex;flex-direction:column;gap:12px">
          <div class="row" style="gap:14px;flex-wrap:wrap">
            <label>Language <select id="scLang">${langOpts}</select></label>
            <label>Flash <select id="scKind">${kindOpts}</select></label>
            <label>Desk <select id="scDesk">${deskOpts}</select></label>
          </div>
          <label style="display:block"><textarea id="scLine" rows="3" maxlength="200" data-no-tr placeholder="${placeholder(S.lang)}" style="width:100%">${esc(S.line)}</textarea></label>
          <label style="display:block"><textarea id="scSub" rows="2" maxlength="160" data-no-tr placeholder="${subPlaceholder(S.lang)}" style="width:100%">${esc(S.sub)}</textarea></label>
          <div><b>Picture (required)</b>
            ${S.image ? `<div class="row" style="align-items:center;gap:10px;margin:6px 0"><img src="${esc(S.image)}" alt="" style="max-height:80px;border-radius:8px"><small class="muted" data-no-tr style="word-break:break-all;flex:1">${esc(S.image)}</small><button class="btn sm red" type="button" id="scImgX">Remove</button></div>` : `<p class="muted" style="margin:6px 0">A social breaking card carries a photo. Upload one, paste a link, or pick from recent uploads.</p>`}
            <div class="row" style="flex-wrap:wrap">
              <label class="btn sm">Upload picture<input type="file" id="scImg" accept="image/*" hidden></label>
              <button class="btn sm" type="button" id="scPick">Recent uploads</button>
              ${deskPic ? `<button class="btn sm" type="button" id="scUseDesk">Use the breaking picture</button>` : ""}
            </div>
            <div class="row"><input id="scLink" placeholder="or paste a picture link (https://…)" style="flex:1" data-no-tr><button class="btn sm" type="button" id="scLinkAdd">Add link</button></div>
          </div>
          <div class="row"><button class="btn red" id="scDl" ${S.line.trim() && S.image ? "" : "disabled"}>Download card (.png)</button></div>
          <p class="muted" style="margin:0">The headline, the flash and the brand are drawn in the language chosen; the picture fills the card. Sources are never shown.</p>
        </div>
        <div style="flex:none"><div class="muted" style="margin-bottom:6px">Preview</div>
          <div style="width:360px;height:360px;overflow:hidden;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.4);background:#0b0507">
            <iframe id="scPrev" title="Card preview" sandbox="allow-same-origin" style="width:1080px;height:1080px;border:0;transform:scale(.3333);transform-origin:top left"></iframe>
          </div>
        </div>
      </div>`;
    q("#scLang").onchange = e => { S.lang = e.target.value; draw(); };
    q("#scKind").onchange = e => { S.kind = e.target.value; updatePreview(); };
    q("#scDesk").onchange = e => { S.desk = e.target.value; updatePreview(); };
    q("#scLine").oninput = e => { S.line = e.target.value; updatePreview(); };
    q("#scSub").oninput = e => { S.sub = e.target.value; updatePreview(); };
    q("#scImgX")?.addEventListener("click", () => { S.image = ""; draw(); });
    q("#scUseDesk")?.addEventListener("click", () => { const u = opts.getDeskPicture?.(); if (u) { S.image = u; draw(); } });
    q("#scLinkAdd").onclick = () => { const u = q("#scLink").value.trim(); if (!/^https:\/\//.test(u)) return toast("Paste a link that starts with https://", true); S.image = u; draw(); };
    q("#scImg").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { toast("Uploading the picture…"); S.image = await uploadImage(f); draw(); } catch (err) { fail(err); } };
    q("#scPick").onclick = () => pickUpload(u => { S.image = u; draw(); });
    q("#scDl").onclick = downloadCard;
    updatePreview();
  }
  draw();
  return { draw };
}
