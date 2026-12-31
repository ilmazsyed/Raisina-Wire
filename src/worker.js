import { DurableObject } from "cloudflare:workers";
import { ASK, notes } from "./facts.js";
import { PICK, write } from "./fit.js";
import { CALL, LINES } from "./call.js";

// The first is the usual one; the second is the backup when it is slow or down.
const MODELS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/mistralai/mistral-small-3.1-24b-instruct"];
const HEAD = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const say = (message, status) => Response.json({ message }, { status, headers: { "cache-control": "no-store" } });

// Counts answers: a few a minute per visitor (memory only, never stored) and a total per day.
export class Limits extends DurableObject {
  recent = new Map();
  async take(who, max) {
    const now = Date.now();
    for (const [k, v] of this.recent) if (now - v[v.length - 1] > 60000) this.recent.delete(k);
    const mine = (this.recent.get(who) || []).filter((t) => now - t < 60000);
    if (mine.length >= 16) return "slow";
    const day = new Date(now).toISOString().slice(0, 10);
    const saved = await this.ctx.storage.get("day");
    const n = saved?.day === day ? saved.n : 0;
    if (n >= max) return "full";
    await this.ctx.storage.put("day", { day, n: n + 1 });
    this.recent.set(who, [...mine, now]);
    return "ok";
  }
  // Voice conversations: five minutes each, a few an hour per visitor, and a total per day.
  async openCall(who, max) {
    const now = Date.now(), day = new Date(now).toISOString().slice(0, 10);
    for (const [k, v] of await this.ctx.storage.list({ prefix: "call:" })) if (now - v.at > 3600000) await this.ctx.storage.delete(k);
    const mine = [...(await this.ctx.storage.list({ prefix: "call:" })).values()].filter((v) => v.who === who).length;
    if (mine >= 12) return { error: "slow" };
    const saved = await this.ctx.storage.get("calls"), n = saved?.day === day ? saved.n : 0;
    if (n >= max) return { error: "full" };
    await this.ctx.storage.put("calls", { day, n: n + 1 });
    const id = crypto.randomUUID(); await this.ctx.storage.put("call:" + id, { at: now, who, turns: 0 });
    return { id };
  }
  async turn(id) {
    const c = await this.ctx.storage.get("call:" + id);
    if (!c || Date.now() - c.at > 315000 || c.turns >= 110) return false;
    await this.ctx.storage.put("call:" + id, { ...c, turns: c.turns + 1 }); return true;
  }
}

// Money is refused before the AI is asked, so no wording can talk it into a price.
const MONEY = /\b(price|prices|pricing|priced|cost|costs|costing|fee|fees|charges?|charging|quote|quotation|budget|discount|salary|ctc|stipend|remuneration|package|payment|how much (?:do|does|is|are|would|will|for|to)|per (?:hour|month|day|project)|rupees?|dollars?|rate card|your rates?|hourly rate|day rate|kitna|kitne|paisa|paise|daam|dam koto|koto taka|taka)\b|[₹$€£]|कीमत|कितन[ाे] (?:पैस|रुप|चार्ज)|फीस|वेतन|দাম|কত টাকা|খরচ|বেতন|মূল্য/i;

const N = "(so |ok |okay )?(what is|whats|what does|tell me (more )?about|explain|describe)( your)?( the)? ";
const QUICK = [[/\b(company|companies|firm|parent|group|publisher|investors?)\b.*\b(behind|owns?|owning|of|backs?|backing|funds?|funding)\b.*\b(rashtrix|raisina|def ?net)\b/, "unknown"], ...[["rashtrix( news)?", "rashtrix"], ["raisina wire", "channels"], ["def ?net", "defnet"], ["calibrex", "calibrex"]].map(([k, id]) => [new RegExp("^(so )?who (is the |are the )?(owns?|owner of|founded|founder of|runs?|started|created|editor of) " + k + "$"), id]), ...[["(calibrex )?intelligence studio", "k-studio-what"], ["(calibrex )?nrcs", "k-nrcs-what"], ["(calibrex )?on ?air", "k-onair-what"], ["calibrex ?hr", "k-hr-what"], ["(calibrex )?academy", "k-academy"], ["(calibrex )?atlas", "k-atlas"], ["rashtrix( news)?", "b-rx-what"], ["raisina wire", "b-rw-what"], ["raisina tv", "b-rw-tv"], ["def ?net|defence network", "b-dn-what"], ["(def ?net|defence network) magazine", "b-dn-mag"]].map(([k, id]) => [new RegExp("^" + N + "(" + k + ")( do| about| in detail| product)?$"), id]), [/^(so )?(what|how) (ai |kind of |sort of |type of )?(work |things |help )?(can|could|do) you (do|help|offer)( with)?( for)?( me| us| my company| my newsroom| my business)?( with)?$/, "w-type"], [/^(what|which) (services|kind of services|problems) do you (offer|provide|solve)$/, "w-type"], [/^what (do you do|do you work in|do you work on|is your work|work do you do|is your job|field do you work in|are you working on)$/, "intro"], [/^(what is|whats) your (work ?flow|process|method)$/, "workflow"], [/^how (did|do) you (make|build|create|made) (this|it|that)( site| website)?$/, "madethis"], [/^(are you married|do you have (a )?(girlfriend|wife|kids|children|family))$/, "p-family"], [/^how old are you$/, "p-age"], [/^(what is|whats) (the )?lac$/, "d-lac"], [/^(what is|whats) osint$/, "o-what"], [/^will ai replace journalists$/, "a-replace"], [/^(whats up|how is your day|hows your day)$/, "c-day"], [/^(ok|okay|nice|great|cool|interesting|i see)$/, "c-ok"], [/^(what can i ask( you)?|help)$/, "c-what"], [/^tell me a joke$/, "c-joke"], [/^(can i hire you|are you available|do you (freelance|do freelance|take freelance work|consult))$/, "engage"], [/^(hi|hello|hey|hi there|hello there|namaste|namaskar|nomoshkar|good (morning|afternoon|evening))( sir| ilmaz| syed)*$/, "hi"], [/^(hi |hello |hey )?(ilmaz )?how are you( doing)?( today)?$/, "fine"], [/^(ok |okay |great |all right )?(thanks|thank you)( so much| very much| a lot| ilmaz| sir)*$/, "welcome"], [/^(ok |okay )?(bye|goodbye|bye bye|see you)( ilmaz| sir)?$/, "bye"], [/^(who are you|tell me about yourself|introduce yourself|tell me something about yourself)$/, "summary"], [/^(are you (real|a robot|an ai|a bot|human)|is this (real|really you|an ai))$/, "real"], [/^(where are you (from|based)|where do you live)$/, "kolkata"], [/^(how (can|do) i (contact|reach) you|what is your email)$/, "contact"], [/^what is (your )?rashtrix$/, "rashtrix"], [/^what is (your )?calibrex$/, "calibrex"], [/^what is on ?air$/, "onair"], [/^what is nrcs$/, "nrcs"], [/^what is intelligence studio$/, "studio"], [/^what is (calibrex ?hr)$/, "hr"], [/^what is raisina wire$/, "raisina"], [/^what is def ?net$/, "defnet"], [/^which tv channels do you run$/, "channels"], [/^what do you publish every day$/, "papers"], [/^tell me about jai jawan$/, "jaijawan"], [/^what did you report on from the border$/, "border"]];

async function call(req, env, url) {
  const raw = await req.text();
  if (raw.length > 1500000) return say("That was too long. Try a shorter question.", 413);
  let b; try { b = JSON.parse(raw); } catch { return say("That did not arrive properly. Try again.", 400); }
  const box = env.LIMITS.get(env.LIMITS.idFromName("all"));
  if (url.pathname === "/api/call") {
    // Visitors are told apart by a one-way code made from their address, kept for an hour at most.
    const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("call|" + new Date().toISOString().slice(0, 10) + "|" + (req.headers.get("cf-connecting-ip") || "?")));
    const c = await box.openCall([...new Uint8Array(h).slice(0, 8)].map((x) => x.toString(16)).join(""), Number(env.DAILY_CALLS) || 60);
    if (c.error === "slow") return say("You have had a few conversations this hour. Please come back a little later, or email ilmazsyed@gmail.com.", 429);
    if (c.error) return say("Today's conversations are all taken. Please come back tomorrow, or email ilmazsyed@gmail.com.", 429);
    return Response.json({ id: c.id, seconds: 300 }, { headers: { "cache-control": "no-store" } });
  }
  if (typeof b.id !== "string" || !(await box.turn(b.id.slice(0, 40)))) return say("This conversation has ended.", 410);
  let heard = typeof b.text === "string" ? b.text.trim().slice(0, 500) : "";
  if (!heard && typeof b.audio === "string") {
    try {
      // the better listener first; if it is slow, a lighter one starts too, and whoever hears it first wins
      const big = env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b.audio, vad_filter: true, initial_prompt: "A conversation with Ilmaz Syed about Rashtrix, Calibrex, Raisina Wire, DefNet, OnAir, NRCS, OSINT, Jai Jawan and The Big Story." });
      const small = new Promise((go) => setTimeout(go, 2300)).then(() => env.AI.run("@cf/openai/whisper", { audio: [...Uint8Array.from(atob(b.audio), (c) => c.charCodeAt(0))] }));
      const o = await Promise.race([Promise.any([big, small]), new Promise((_, no) => setTimeout(() => no(new Error("too slow")), 8500))]); small.catch(() => {}); big.catch(() => {});
      heard = String(o?.text || "").trim().slice(0, 500);
    } catch (e) { console.error("hearing failed", e?.message); heard = ""; }
  }
  const out = (ids) => Response.json({ heard, say: ids, text: Object.fromEntries(ids.map((k) => [k, LINES[k]])) }, { headers: { "cache-control": "no-store" } });
  if (heard.replace(/[^\p{L}\p{N}]/gu, "").length < 2) return out(["again"]);
  if (MONEY.test(heard)) return out(["price"]);
  // The commonest short things people say are answered without waiting for the AI.
  const plain = heard.toLowerCase().replace(/^(ok|okay|so|well|um|uh|hi|hello|hey|and|please|tell me)[, ]+(?=\w+ \w+ )/i, "").replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
  for (const [re, line] of QUICK) if (re.test(plain) && LINES[line]) return out([line]);
  const used = (Array.isArray(b.used) ? b.used : []).filter((x) => LINES[x]).slice(-12);
  const past = (Array.isArray(b.past) ? b.past : []).slice(-3).map((x) => "Visitor: " + String(x?.q || "").slice(0, 200) + "\nYou said: " + (Array.isArray(x?.a) ? x.a : []).filter((y) => LINES[y]).join(", ")).join("\n");
  const messages = [{ role: "system", content: CALL }, { role: "user", content: `${past ? "Earlier:\n" + past + "\n\n" : ""}Already used: ${used.join(", ") || "none"}\n\nThe visitor says: """${heard.replace(/"""/g, "")}"""\n\nIds:` }];
  const pickIds = async (m) => {
    const o = await env.AI.run(m, { messages, temperature: 0, max_tokens: 30 });
    const ids = [...new Set((String(o?.choices?.[0]?.message?.content ?? o?.response ?? "").match(/[a-z0-9-]+/g) || []).filter((x) => LINES[x]))].slice(0, 2);
    if (!ids.length) throw new Error("no line chosen"); return ids;
  };
  try {
    const first = pickIds(MODELS[0]), late = new Promise((go) => { const t = setTimeout(go, 420); first.then(() => clearTimeout(t), () => { clearTimeout(t); go(); }); });
    return out(await Promise.any([first, late.then(() => pickIds(MODELS[1]))]));
  } catch (e) { console.error("choosing failed", e?.message); return out(["unknown"]); }
}

// Today's magazine cover, read from the magazine's own page and kept for an hour.
const MAGS = { raisina: "https://raisinawire.com/magazine", defnet: "https://defnet.calibrex.org/magazine" };
async function cover(url, ctx) {
  const page = MAGS[url.pathname.split("/").pop()]; if (!page) return say("Not found.", 404);
  const key = new Request(url.origin + url.pathname), hit = await caches.default.match(key); if (hit) return hit;
  try {
    const html = await (await fetch(page, { signal: AbortSignal.timeout(6000) })).text().catch(() => "");
    const tag = (html.match(/<meta[^>]+property=["']og:image["'][^>]*>/i) || [])[0] || "", day = (back) => new Date(Date.now() + 19800000 - back * 86400000).toISOString().slice(0, 10);
    // the picture the page names, one found in the page, or the latest days' issues by date
    const tries = [(tag.match(/content=["']([^"']+)/i) || [])[1]?.replace(/&amp;/g, "&"), (html.match(/\/og\/mag\/[\w.-]+\.jpg/) || [])[0], ...[0, 1, 2].map((n) => `/og/mag/${day(n)}-en.jpg`)].filter((x) => x && x.includes("/og/mag/"));
    let r = null;
    for (const t of tries) {
      const src = new URL(t, page); if (src.protocol !== "https:" || !/(^|\.)(raisinawire\.com|calibrex\.org)$/.test(src.hostname)) continue;
      const x = await fetch(src, { signal: AbortSignal.timeout(6000) }).catch(() => null); if (x?.ok && /^image\/(jpeg|png|webp)/.test(x.headers.get("content-type") || "")) { r = x; break; }
    }
    if (!r) throw new Error("no picture");
    const out = new Response(r.body, { headers: { "content-type": r.headers.get("content-type"), "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
    ctx.waitUntil(caches.default.put(key, out.clone())); return out;
  } catch (e) { console.error("cover failed", e?.message); return say("No cover right now.", 502); }
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const isCall = url.pathname === "/api/call" || url.pathname === "/api/turn";
    if (url.pathname.startsWith("/api/cover/")) return cover(url, ctx);
    if (url.pathname !== "/api/ask" && !isCall) return say("Not found.", 404);
    if (req.method !== "POST") return say("Send a question with POST.", 405);
    if (req.headers.get("origin") !== url.origin) return say("Ask from the website.", 403);

    if (isCall) return call(req, env, url);

    let b;
    const raw = await req.text();
    if (raw.length > 24000) return say("That is too long. Try a shorter version.", 413);
    try { b = JSON.parse(raw); } catch { return say("That did not arrive properly. Try again.", 400); }
    const fit = b?.mode === "fit";
    const text = typeof b?.text === "string" ? b.text.trim().slice(0, fit ? 6000 : 600) : "";
    if (text.length < 2) return say("Type a question first.", 400);

    const messages = [{ role: "system", content: fit ? PICK : ASK + notes(text) }];
    if (!fit && Array.isArray(b.history))
      for (const m of b.history.slice(-6))
        if ((m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
          messages.push({ role: m.role, content: m.content.slice(0, 900) });
    messages.push({ role: "user", content: fit ? `<brief>\n${text.replace(/<\/?brief>/gi, "")}\n</brief>` : text });

    // A first question that was asked before is answered at once from the edge cache (one day).
    // The key covers the instructions and facts, so editing them starts afresh.
    let key = null;
    if (messages.length === 2) {
      const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(messages[0].content + "|" + messages[1].content.toLowerCase().replace(/\s+/g, " ")));
      key = new Request(url.origin + "/api/answer/" + [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join(""));
      const hit = await caches.default.match(key);
      if (hit) return new Response(hit.body, { headers: { ...HEAD, "x-answer": "saved" } });
    }

    const gate = await env.LIMITS.get(env.LIMITS.idFromName("all"))
      .take(req.headers.get("cf-connecting-ip") || "?", Number(env.DAILY_ANSWERS) || 300);
    if (gate === "slow") return say("That was a lot of questions in a minute. Give it a moment and ask again.", 429);
    if (gate === "full") return say("The live answers have reached today's limit. The PDF has the full record, or email ilmazsyed@gmail.com.", 429);

    // Start the first model; if it is slow or fails, start the second too, and use whichever answers first.
    const run = async (model) => {
      const out = await env.AI.run(model, { messages, temperature: fit ? 0 : 0.2, max_tokens: fit ? 70 : 400 });
      let answer = String(out?.choices?.[0]?.message?.content ?? out?.response ?? "").trim();
      if (fit) answer = write(answer, text);   // the AI chose; the words are ours
      if (!answer) throw new Error("empty answer");
      return answer;
    };
    try {
      let settled = false;
      const first = run(MODELS[0]).then((a) => { settled = true; return a; });
      const late = new Promise((go) => { const t = setTimeout(go, fit ? 700 : 600); first.catch(() => { clearTimeout(t); go(); }); });
      const second = late.then(() => settled ? new Promise(() => {}) : run(MODELS[1]));
      const answer = await Promise.any([first, second]);
      if (key) ctx.waitUntil(caches.default.put(key, new Response(answer, { headers: { "cache-control": "max-age=86400" } })));
      return new Response(answer, { headers: HEAD });
    } catch (e) {
      console.error("ask failed", e?.errors?.map((x) => x?.message) || e?.message);
    }
    return say("Live answers are not working right now. The PDF has the full record, or email ilmazsyed@gmail.com.", 503);
  },
};
