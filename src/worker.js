import { DurableObject } from "cloudflare:workers";
import { ASK, FIT } from "./facts.js";

// Tried in order; the second answers if the first is unavailable.
const MODELS = [
  ["@cf/openai/gpt-oss-120b", { reasoning_effort: "low", max_tokens: 1400 }],
  ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", { max_tokens: 600 }],
];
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

// Turns the model's event stream into plain text, so the page can show words as they arrive.
function plainText(stream) {
  const dec = new TextDecoder(), enc = new TextEncoder();
  let buf = "";
  const line = (l, c) => {
    if (!l.startsWith("data:")) return;
    const d = l.slice(5).trim();
    if (!d || d === "[DONE]") return;
    try {
      const j = JSON.parse(d);
      const t = j.choices?.[0]?.delta?.content ?? j.response;
      if (t) c.enqueue(enc.encode(String(t)));
    } catch { /* keep-alive or partial line */ }
  };
  return stream.pipeThrough(new TransformStream({
    transform(chunk, c) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop();
      lines.forEach((l) => line(l, c));
    },
    flush(c) { line(buf, c); },
  }));
}

export default {
  async fetch(req, env) {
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

    const gate = await env.LIMITS.get(env.LIMITS.idFromName("all"))
      .take(req.headers.get("cf-connecting-ip") || "?", Number(env.DAILY_ANSWERS) || 300);
    if (gate === "slow") return say("That was a lot of questions in a minute. Give it a moment and ask again.", 429);
    if (gate === "full") return say("The live answers have reached today's limit. The PDF has the full record, or email ilmazsyed@gmail.com.", 429);

    for (const [model, opts] of MODELS) {
      try {
        const out = await env.AI.run(model, { messages, stream: true, temperature: 0.2, ...opts });
        return new Response(plainText(out), {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
        });
      } catch (e) {
        console.error("ask failed", model, e?.message);
      }
    }
    return say("Live answers are not working right now. The PDF has the full record, or email ilmazsyed@gmail.com.", 503);
  },
};
