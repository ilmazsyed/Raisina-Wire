import { DurableObject } from "cloudflare:workers";
import { ASK, FIT } from "./facts.js";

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
    if (mine.length >= 8) return "slow";
    const day = new Date(now).toISOString().slice(0, 10);
    const saved = await this.ctx.storage.get("day");
    const n = saved?.day === day ? saved.n : 0;
    if (n >= max) return "full";
    await this.ctx.storage.put("day", { day, n: n + 1 });
    this.recent.set(who, [...mine, now]);
    return "ok";
  }
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (url.pathname !== "/api/ask") return say("Not found.", 404);
    if (req.method !== "POST") return say("Send a question with POST.", 405);
    if (req.headers.get("origin") !== url.origin) return say("Ask from the website.", 403);

    let b;
    const raw = await req.text();
    if (raw.length > 24000) return say("That is too long. Try a shorter version.", 413);
    try { b = JSON.parse(raw); } catch { return say("That did not arrive properly. Try again.", 400); }
    const fit = b?.mode === "fit";
    const text = typeof b?.text === "string" ? b.text.trim().slice(0, fit ? 6000 : 600) : "";
    if (text.length < 2) return say("Type a question first.", 400);

    const messages = [{ role: "system", content: fit ? FIT : ASK }];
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
      const out = await env.AI.run(model, { messages, temperature: 0.2, max_tokens: fit ? 520 : 500 });
      const answer = String(out?.choices?.[0]?.message?.content ?? out?.response ?? "").trim();
      if (!answer) throw new Error("empty answer");
      return answer;
    };
    try {
      let settled = false;
      const first = run(MODELS[0]).then((a) => { settled = true; return a; });
      const late = new Promise((go) => { const t = setTimeout(go, fit ? 5000 : 1500); first.catch(() => { clearTimeout(t); go(); }); });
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
