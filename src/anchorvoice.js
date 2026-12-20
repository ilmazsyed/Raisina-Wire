// The AI anchors in Google's Indian English newsreader voices (Chirp 3 HD, en-IN; `voice: "g:f"` or
// "g:m" in src/anchors.js): the woman's or the man's voice chosen on the AVO desk (Newsreader voice),
// at an anchor's pace. The minute cron makes, a few at a time, the live reads the channel is
// waiting for (headlines, breaking, live captions) first, then the anchors' fixed lines, and keeps
// them in D1 (tts_audio) like every other recording. Inside the free million characters a month
// that the bulletin, AVO and Listen share (voiceBudget). Needs GOOGLE_TTS_API_KEY; without it the
// anchors keep their previous recordings (`prev`) and nothing is made.
import { synthesize, ttsEnabled } from "./tts.js";
import { voiceBudget, chargeVoice, tvVoice } from "./bulletinvoice.js";
import { ANCHORS, engineOf, allLines, lineId } from "./anchors.js";

const RATE = 1.08;   // an anchor's pace: a little brisker than reading aloud, calmer than the bulletin

export async function prepareAnchorVoices(env, { lines = new Set(), reads = [] } = {}, n = 6) {
  if (!ttsEnabled(env) || (await voiceBudget(env)) < 3000) return { done: 0 };
  const jobs = reads.filter(r => r.engine === "google").map(r => ({ id: r.id, anchor: r.anchor, text: r.text, tag: `google:${r.anchor}` }));
  for (const k of Object.keys(ANCHORS)) {
    if (engineOf(k) !== "google") continue;
    for (const t of allLines(k)) { const id = await lineId(k, t); if (!lines.has(id)) jobs.push({ id, anchor: k, text: t, tag: `line:${k}` }); }
  }
  const todo = [...new Map(jobs.map(j => [j.id, j])).values()];
  if (!todo.length) return { done: 0 };
  const have = new Set((await env.DB.prepare(`SELECT key FROM tts_audio WHERE key IN (${todo.map(() => "?").join(",")})`).bind(...todo.map(j => j.id)).all()).results.map(r => r.key));
  let done = 0, chars = 0;
  for (const j of todo) {
    if (done >= n) break;
    if (have.has(j.id)) continue;
    const sex = String(ANCHORS[j.anchor].voice).slice(2) === "m" ? "m" : "f";
    const audio = await synthesize(env, j.text, tvVoice(env, sex), "en-IN", RATE);
    await env.DB.prepare("INSERT OR REPLACE INTO tts_audio (key,voice,chars,data) VALUES (?,?,?,?)").bind(j.id, j.tag, j.text.length, audio.buffer).run();
    done++; chars += j.text.length;
  }
  if (chars) await chargeVoice(env, chars);
  return { done, chars };
}
