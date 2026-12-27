// The Video Studio's storyboard: which scene shows which line of the script.
//
// cleanBoard() makes any storyboard safe to draw (from the desk, or from the writing model).
// autoBoard() writes one from the script by rule, with no AI at all, so the studio always works: when
// the free model's day is used up, or has nothing useful to say, the desk still gets a film to edit.
import { SCENES, PROPS } from "./vsfilm.js";
export { SCENES, PROPS };

const clean = (v, n = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const num = v => { const n = Number(latin(v).replace(/[^\d.\-]/g, "")); return Number.isFinite(n) ? n : 0; };
export const latin = v => String(v ?? "").replace(/[০-৯]/g, d => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/[०-९]/g, d => "०१२३४५६७८९".indexOf(d));
const list = (a, n, f) => (Array.isArray(a) ? a : []).slice(0, n).map(f).filter(Boolean);
const text = i => { const t = clean(typeof i === "string" ? i : i?.text || i?.label || i?.what, 90); return t && { text: t, ...(i?.ok === false ? { ok: false } : {}) }; };

// One scene, made safe. photos: how many pictures the project has.
export function cleanScene(s, { photos = 0, lines = 1 } = {}) {
  s = s && typeof s === "object" ? s : {};
  const pic = v => { const n = Number(v); return Number.isInteger(n) && n >= 0 && n < photos ? n : undefined; };
  const o = { t: SCENES[s.t] ? s.t : "words", line: Math.max(0, Math.min(lines - 1, Math.round(Number(s.line)) || 0)) };
  for (const [k, n] of [["head", 90], ["sub", 70], ["kicker", 40], ["who", 60], ["role", 80], ["stamp", 30], ["prefix", 8], ["suffix", 20], ["on", 40]]) { const v = clean(s[k], n); if (v) o[k] = v; }
  const p = pic(s.photo); if (p !== undefined) o.photo = p;
  if (o.t === "prints") o.photos = list(s.photos, 3, v => { const n = pic(v); return n === undefined ? null : { n }; }).map(v => v.n);
  if (o.t === "number") { o.value = num(s.value); if (s.year) o.year = true; }
  if (o.t === "meter") o.value = Math.max(0, Math.min(100, num(s.value) || 75));
  if (o.t === "versus") for (const k of ["a", "b"]) { const q = s[k] || {}, n = pic(q.photo); o[k] = { label: clean(q.label, 40), ...(n !== undefined ? { photo: n } : {}), ...(q.value !== undefined && q.value !== "" ? { value: num(q.value), prefix: clean(q.prefix, 8), suffix: clean(q.suffix, 14) } : {}) }; }
  if (["checks", "list"].includes(o.t)) o.items = list(s.items, 5, text);
  if (o.t === "timeline") o.items = list(s.items, 5, i => (i?.what || i?.when) && { when: clean(i.when, 40), what: clean(i.what || i.label, 90) });
  if (["question", "cta"].includes(o.t)) o.options = list(s.options, 3, text);
  if (o.t === "map") o.places = list(s.places, 6, q => clean(q?.name) && Number.isFinite(Number(q.lat)) && Number.isFinite(Number(q.lon)) && { name: clean(q.name, 40), lat: Number(q.lat), lon: Number(q.lon) });
  if (o.t === "object") o.prop = PROPS[s.prop] ? s.prop : "ticket";
  // (a scene without what it needs becomes one that can be drawn)
  if (["photo", "person"].includes(o.t) && o.photo === undefined && !(o.t === "person" && (o.who || o.head))) o.t = "words";
  if (o.t === "prints" && !o.photos.length) o.t = "words";
  if (["checks", "list", "timeline"].includes(o.t) && !o.items.length) o.t = "words";
  if (o.t === "map" && !o.places.length) o.t = "words";
  if (o.t === "stamp" && !o.stamp) o.t = "words";
  return o;
}
export function cleanBoard(scenes, x) {
  const L = x.lines || [], o = { photos: (x.photos || []).length, lines: Math.max(1, L.length) };
  const out = (Array.isArray(scenes) ? scenes : []).slice(0, 80).map(s => cleanScene(s, o)).sort((a, b) => a.line - b.line);
  for (const s of out) if (s.t === "words" && !s.head) s.head = headline(L[s.line]?.text || x.title);
  if (out.length && out[0].line > 0) out.unshift({ t: "title", line: 0, head: clean(x.title, 90) || headline(L[0]?.text) });
  return out;
}

// The few words of a line that carry it: its first clause, to about six words.
export function headline(s) {
  const part = String(s || "").split(/[,;—–:]/).map(p => p.replace(/[।.!…“”"‘’']/g, "").trim()).filter(Boolean).sort((a, b) => Math.abs(a.split(" ").length - 4) - Math.abs(b.split(" ").length - 4))[0] || "";
  const w = part.split(/\s+/); return w.length <= 6 ? part : w.slice(-5).join(" ");
}

const RULES = [
  [/(কমেন্ট|ফলো|সাবস্ক্রাইব|comment|follow us|subscribe|कमेंट|फ़ॉलो|फॉलो)/i, l => ({ t: "cta", head: /কমেন্ট/.test(l) ? "কমেন্টে লিখুন" : /[\u0900-\u097f]/.test(l) ? "कमेंट में लिखें" : /[\u0980-\u09ff]/.test(l) ? "সঙ্গে থাকুন" : "Tell us in the comments" })],
  [/[?]/, l => ({ t: "question", head: l.replace(/\s*[?].*$/, "?").split(/[,।]/).pop().trim() })],
  [/(বাতিল|নিষিদ্ধ|স্থগিত|খারিজ|cancelled|banned|rejected|suspended|रद्द|प्रतिबंध)/i, (l, m) => ({ t: "stamp", stamp: m[1], head: headline(l) })],
  [/(মিছিল|সমর্থক|জনতা|ভিড়|বিক্ষোভ|সমাবেশ|protest|crowd|rally|supporters|भीड़|रैली|समर्थक)/i, (l, m) => ({ t: "crowd", head: m[1] })],
  [/(গ্রেফতার|গ্রেপ্তার|অ্যারেস্ট|আটক(?![\u0980-\u09ff])|arrest|गिरफ़्तार|गिरफ्तार)/i, l => ({ t: "object", prop: "van", head: headline(l) })],
  [/(পাসপোর্ট|ভিসা|passport|visa|पासपोर्ट|वीज़ा)/i, (l, m) => ({ t: "object", prop: "passport", head: m[1] })],
  [/(ভোট|নির্বাচন|election|ballot|मतदान|चुनाव)/i, (l, m) => ({ t: "object", prop: "ballot", head: m[1] })],
  [/(ট্রাক|লরি|বাণিজ্য|truck|trade|cargo|ट्रक|व्यापार)/i, (l, m) => ({ t: "object", prop: "truck", head: headline(l) })]
];
const UNIT = "(কোটি|লক্ষ|লাখ|হাজার|শতাংশ|টাকা|জন|দিন|বছর|মাস|ঘণ্টা|ঘন্টা|কিলোমিটার|%|crore|lakh|thousand|million|billion|percent|per cent|people|days|years|करोड़|लाख|हज़ार|प्रतिशत|रुपये|लोग|दिन|साल)";

export function autoBoard(x) {
  const L = x.lines || [], P = x.photos || [], talk = x.template === "interview", out = [];
  if (!L.length) return out;
  const free = P.map((_, i) => i).filter(i => !talk || !(x.speakers || []).some(s => s.photo === i));   // (the speakers' own portraits stay with them)
  const says = (l, p) => String(p.caption || "").split(/[\s,।]+/).filter(w => w.length > 3).some(w => l.includes(w.slice(0, Math.max(4, w.length - 1))));
  const take = l => { let i = free.findIndex(n => says(l, P[n])); if (i < 0) i = 0; return free.length ? free.splice(i, 1)[0] : undefined; };
  const asPic = (n, line) => P[n].person ? { t: "person", line, photo: n, who: P[n].person, role: P[n].role || "" } : { t: "photo", line, photo: n, head: clean(P[n].caption, 60) || headline(L[line].text) };
  const every = Math.max(1, Math.floor(L.length / Math.max(1, free.length + 1)));
  let last = "", since = 0;
  L.forEach((l, i) => {
    const secs = l.e - l.s, put = s => { out.push(s); last = s.t; since = 0; };
    if (i === 0) { if (talk) put({ t: "talk", line: 0 }); else { const n = free.find(k => P[k].person) ?? free[0]; if (n !== undefined && !P[n].person) free.splice(free.indexOf(n), 1); put({ t: "title", line: 0, head: clean(x.title, 90) || headline(l.text), ...(n !== undefined ? { photo: n } : {}) }); } if (secs < 5.5) return; }
    if (talk) { // an interview stays with its speakers; a figure or a picture comes in on the longer answers
      const m = latin(l.text).match(new RegExp(`(\\d[\\d,.]*)\\s*${UNIT}`, "i"));
      if (m && secs > 2.5) put({ t: "number", line: i, value: num(m[1]), suffix: m[2], head: headline(l.text) });
      else if (free.length && secs > 4 && since >= 2) put(asPic(take(l.text), i)); else if (last !== "talk") put({ t: "talk", line: i }); else since++;
      return;
    }
    if (i && free.length && free.some(n => says(l.text, P[n]))) { put(asPic(take(l.text), i)); if (secs < 6.5) return; }
    const rule = RULES.map(([re, f]) => { const m = l.text.match(re); return m && f(l.text, m); }).find(Boolean), m = latin(l.text).match(new RegExp(`(\\d[\\d,.]*)\\s*${UNIT}`, "i"));
    if (m && last !== "number") put({ t: "number", line: i, value: num(m[1]), suffix: m[2], head: headline(l.text) });
    else if (rule && rule.t !== last) put({ ...rule, line: i });
    else if (free.length && (i % every === 0 || last === "words")) put(asPic(take(l.text), i));
    else if (secs > 1.4 || !out.length) put({ t: "words", line: i, head: headline(l.text) }); else return;
    // (a long line is shown in two scenes, so nothing stands still for more than about six seconds)
    if (secs > 6.8) { if (free.length) put(asPic(take(l.text), i)); else { const parts = l.text.split(/[,;—–]/).map(q => q.trim()).filter(q => q.split(" ").length > 1); if (parts.length > 1) put({ t: "words", line: i, head: headline(parts[parts.length - 1]) }); } }
  });
  return cleanBoard(out, x);
}
