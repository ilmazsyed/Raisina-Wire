// The Producer Agent's judgment (the Producer Agent brief, section 9). One question at a time, a
// JSON answer back. Three brains, chosen by the owner (agent settings), each stepping down to the
// next when it cannot answer:
//   - "haiku": Claude Haiku through the Anthropic API (key: ANTHROPIC_API_KEY; prepaid credit).
//     The Lean switch. A cost meter counts every token; over the month's budget it stops and the
//     agent uses Mistral until the next month.
//   - "mistral": Mistral's API, prepaid by the owner (key: MISTRAL_API_KEY; model MISTRAL_MODEL, default
//     mistral-small-latest). Mistral's free plan, if used, may use what it is sent to improve its models,
//     so only published headlines and the owner's sheet are sent, never drafts or sources.
//   - "rules": no AI. The agent still ranks, tiers, gates and asks by its rules.
// A brain that fails (quota, a bad key, an outage) rests for a while, and the next one answers.
import Anthropic from "@anthropic-ai/sdk";

export const HAIKU = "claude-haiku-5-5";
// Claude Haiku's price, US dollars per million tokens (prompts up to 100,000 tokens).
export const HAIKU_PRICE = { in: 0.10, out: 0.50 };
const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
const mistralModel = env => String(env.MISTRAL_MODEL || "mistral-small-latest").trim();

const get = async (env, key, d) => { try { const r = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first(); return r ? JSON.parse(r.value) : d; } catch { return d; } };
const put = (env, key, v) => env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify(v)).run();
const month = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 7);
const usageKey = (t = Date.now()) => `agent:usage:${month(t)}`;

export const brainKeys = env => ({ mistral: !!env.MISTRAL_API_KEY, haiku: !!env.ANTHROPIC_API_KEY });
// The month's use: tokens and calls by brain, and what Claude Haiku has cost.
export async function aiUsage(env, nowMs = Date.now()) {
  const u = await get(env, usageKey(nowMs), {});
  const h = u.haiku || { in: 0, out: 0, calls: 0 }, m = u.mistral || { in: 0, out: 0, calls: 0 };
  const cost = Math.round((h.in * HAIKU_PRICE.in + h.out * HAIKU_PRICE.out) / 1e6 * 10000) / 10000;
  return { month: month(nowMs), haiku: h, mistral: m, cost, alerts: u.alerts || [] };
}
async function count(env, brain, inTok, outTok, nowMs) {
  const u = await get(env, usageKey(nowMs), {}), b = u[brain] || { in: 0, out: 0, calls: 0 };
  u[brain] = { in: b.in + (inTok || 0), out: b.out + (outTok || 0), calls: b.calls + 1 };
  await put(env, usageKey(nowMs), u);
}
// Brains that failed rest: a quota or an outage for 30 minutes, a bad key for 6 hours.
async function rest(env, brain, minutes, why) { await put(env, `agent:rest:${brain}`, { until: Date.now() + minutes * 60e3, why: String(why).slice(0, 200) }); }
async function resting(env, brain) { const r = await get(env, `agent:rest:${brain}`, null); return r && r.until > Date.now() ? r : null; }

// Which brains to try, in order, for the owner's choice now.
export async function brainOrder(env, cfg, nowMs = Date.now()) {
  const keys = brainKeys(env), out = [];
  if (cfg.brain === "haiku" && keys.haiku && !(await resting(env, "haiku"))) {
    const u = await aiUsage(env, nowMs);
    if (!cfg.budget || u.cost < cfg.budget) out.push("haiku");
  }
  if (cfg.brain !== "rules" && keys.mistral && !(await resting(env, "mistral"))) out.push("mistral");
  return out;
}
// What the owner's page shows about the brain.
export async function brainState(env, cfg, nowMs = Date.now()) {
  const order = await brainOrder(env, cfg, nowMs), u = await aiUsage(env, nowMs);
  return { choice: cfg.brain, now: order[0] || "rules", keys: brainKeys(env), usage: u, budget: cfg.budget,
    rest: { haiku: await resting(env, "haiku"), mistral: await resting(env, "mistral") }, haikuModel: HAIKU, mistralModel: mistralModel(env) };
}

async function askMistral(env, system, user, maxTokens) {
  const r = await fetch(MISTRAL_URL, {
    method: "POST", signal: AbortSignal.timeout(45000),
    headers: { "content-type": "application/json", authorization: `Bearer ${env.MISTRAL_API_KEY}` },
    body: JSON.stringify({ model: mistralModel(env), temperature: 0.2, max_tokens: maxTokens, response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }] })
  });
  if (r.status === 401 || r.status === 403) { await rest(env, "mistral", 360, `key refused (${r.status})`); throw new Error(`Mistral refused the key (${r.status})`); }
  if (r.status === 429) { await rest(env, "mistral", 30, "rate limit"); throw new Error("Mistral rate limit"); }
  if (!r.ok) { await rest(env, "mistral", 15, `HTTP ${r.status}`); throw new Error(`Mistral HTTP ${r.status}`); }
  const d = await r.json();
  return { text: d.choices?.[0]?.message?.content || "", inTok: d.usage?.prompt_tokens || 0, outTok: d.usage?.completion_tokens || 0 };
}
async function askHaiku(env, system, user, schema, maxTokens) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60000 });
  let r;
  try {
    r = await client.messages.create({
      model: HAIKU, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }],
      output_config: { effort: "low", format: { type: "json_schema", schema } }
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) await rest(env, "haiku", 360, "key refused");
    else if (e instanceof Anthropic.RateLimitError) await rest(env, "haiku", 30, "rate limit");
    else if (e instanceof Anthropic.BadRequestError) await rest(env, "haiku", 60, `bad request: ${e.message}`);
    else if (e instanceof Anthropic.APIError) await rest(env, "haiku", 15, `HTTP ${e.status}`);
    else await rest(env, "haiku", 15, e.message || "failed");
    throw e;
  }
  if (r.stop_reason === "refusal") throw new Error("Claude Haiku declined the question");
  const text = r.content.filter(b => b.type === "text").map(b => b.text).join("");
  return { text, inTok: r.usage?.input_tokens || 0, outTok: r.usage?.output_tokens || 0 };
}
const parse = t => { const s = String(t || "").trim().replace(/^```(?:json)?\s*|\s*```$/g, ""); const i = s.indexOf("{"), j = s.lastIndexOf("}"); return JSON.parse(i >= 0 && j > i ? s.slice(i, j + 1) : s); };

// One question: the first brain that answers. Returns { json, brain } or null (rules mode).
export async function think(env, cfg, { system, user, schema, maxTokens = 2500 }, nowMs = Date.now()) {
  for (const brain of await brainOrder(env, cfg, nowMs)) {
    try {
      const a = brain === "haiku" ? await askHaiku(env, system, user, schema, maxTokens) : await askMistral(env, system, user, maxTokens);
      await count(env, brain, a.inTok, a.outTok, nowMs);
      return { json: parse(a.text), brain };
    } catch (e) { console.error(`agent brain ${brain} failed:`, e?.message || e); }
  }
  return null;
}
// The cost meter's alerts: at 80% and at 100% of the month's budget, once each.
export async function budgetAlerts(env, cfg, nowMs = Date.now()) {
  if (cfg.brain !== "haiku" || !cfg.budget) return null;
  const u = await aiUsage(env, nowMs), share = u.cost / cfg.budget, due = share >= 1 ? "100" : share >= 0.8 ? "80" : null;
  if (!due || u.alerts.includes(due)) return null;
  const raw = await get(env, usageKey(nowMs), {}); raw.alerts = [...(raw.alerts || []), due];
  await put(env, usageKey(nowMs), raw);
  return { level: due, cost: u.cost, budget: cfg.budget };
}
