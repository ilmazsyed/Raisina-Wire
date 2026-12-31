// The Producer Agent's settings and the rules the screens follow while it is on (no imports, so
// the AVO engine and the channel state can use it without a loop). The agent itself is
// src/agent.js; the plan is the Producer Agent brief.
//
// The media gate: nothing goes on air without the newsreader's voice and a real photo or video.
// A map or a graphic does not count. Breaking cards and segments are exempt.
//   - an AVO story: its voice, and two checked photos, a video or a full-length video;
//   - a headline: its voice, and a picture or a video (a BREAKING headline needs only its voice);
//   - a bulletin story: its voice and its picture.

export const AGENT_KEY = "agent:cfg", SHEET_KEY = "agent:active";
// The two channels the agent follows. Republic Bangla and Calcutta News are never followed.
export const BLOCKED_CHANNELS = /republic|রিপাবলিক|calcutta\s*news|ক্যালকাটা\s*নিউজ/i;
export const AGENT_DEFAULT = {
  on: false,
  // Stories a day in each tier. Lead: AVO at the top of every bulletin, rerun about every hour
  // for twelve hours. Major: AVO, six hours or four airings. Brief: a headline line only.
  caps: { lead: 5, major: 12, brief: 20 },
  channels: [
    { key: "abp", name: "ABP Ananda", yt: "@abpanandatv", rss: "" },
    { key: "n18", name: "News18 Bangla", yt: "@News18Bangla", rss: "" }
  ],
  // How close two headlines' meanings must be to count as the same story (0 to 1).
  match: 0.78,
  // How much it may do: "advise" (suggests only; the desk's old rules run the screens),
  // "approve" (each new lead story waits for the owner's yes), "do" (acts and tells).
  mode: "do",
  // Its judgment: "mistral" (free), "haiku" (Claude Haiku, paid, the Lean switch) or "rules"
  // (no AI). Without the key, or over the month's budget, it steps down to the next one.
  brain: "mistral",
  budget: 20,                                // Claude Haiku: US dollars a month at most
  // Minutes before the owner is alerted again about an unanswered question.
  wait: { unconfirmed: 10, other: 60 },
  // Raisina Wire's own YouTube videos in each half-hour wheel (at :05 and :20).
  videos: true,
  // Breaking news from the desk waits for the owner's yes while the agent runs the screens
  // ("ask"), or goes out at once ("off"). The owner's own breaking always goes at once.
  breaking: "ask",
  // Raisina Wire: its public stories, read to keep one story plan for the two brands.
  rw: { on: true, url: "https://raisinawire.calibrex.org" }
};
export const MODES = ["advise", "approve", "do"], BRAINS = ["mistral", "haiku", "rules"];
export const TIER_RULES = { lead: { hours: 12, aired: 12 }, major: { hours: 6, aired: 4 } };
export const TONES = ["normal", "alert", "election", "mourning", "festival"];
export const SHEET_DEFAULT = { tone: "normal", pins: [], drops: [], issues: [], avoid: [], slot: "", confirmed: false, at: "", reset: true };

const read = async (env, key) => { try { return JSON.parse((await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first())?.value || "null"); } catch { return null; } };
let memo = null, sheetMemo = null;
export async function agentCfg(env) {
  if (memo && Date.now() - memo.at < 5000) return memo.v;
  const v = read(env, AGENT_KEY).then(r => {
    r = r && typeof r === "object" ? r : {};
    const caps = { ...AGENT_DEFAULT.caps, ...(r.caps || {}) };
    const channels = (Array.isArray(r.channels) && r.channels.length ? r.channels : AGENT_DEFAULT.channels).filter(c => !BLOCKED_CHANNELS.test(`${c.name} ${c.yt} ${c.rss}`)).slice(0, 2);
    return { ...AGENT_DEFAULT, ...r, on: r.on === true, caps, channels, match: Number(r.match) > 0.5 && Number(r.match) < 1 ? Number(r.match) : AGENT_DEFAULT.match,
      mode: MODES.includes(r.mode) ? r.mode : AGENT_DEFAULT.mode, brain: BRAINS.includes(r.brain) ? r.brain : AGENT_DEFAULT.brain,
      budget: Number(r.budget) >= 0 ? Number(r.budget) : AGENT_DEFAULT.budget, wait: { ...AGENT_DEFAULT.wait, ...(r.wait || {}) },
      videos: r.videos !== false, breaking: r.breaking === "off" ? "off" : "ask", rw: { ...AGENT_DEFAULT.rw, ...(r.rw || {}) } };
  }).catch(() => ({ ...AGENT_DEFAULT }));
  memo = { at: Date.now(), v };
  return v;
}
export const forgetAgentCfg = () => { memo = null; sheetMemo = null; };
// The owner's sheet in force (the 11:00 Day Sheet or the 17:00 Primetime Sheet; the last one
// confirmed when the current one is not).
export async function activeSheet(env) {
  if (sheetMemo && Date.now() - sheetMemo.at < 5000) return sheetMemo.v;
  const v = read(env, SHEET_KEY).then(r => ({ ...SHEET_DEFAULT, ...(r && typeof r === "object" ? r : {}) })).catch(() => ({ ...SHEET_DEFAULT }));
  sheetMemo = { at: Date.now(), v };
  return v;
}

// Whether the agent runs the screens: on, and not only advising.
export const agentLive = cfg => !!cfg?.on && cfg.mode !== "advise";
// What may not air: the owner's drops, and the stories held for the owner's answer.
export const offAir = sheet => new Set([...(sheet?.drops || []), ...(sheet?.holds || [])]);
// The kill switch (the owner's page, the control room panel, Companion): the agent off at once.
export async function agentSwitch(env, on) {
  const cur = (await read(env, AGENT_KEY)) || {};
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(AGENT_KEY, JSON.stringify({ ...cur, on: !!on })).run();
  await env.DB.prepare("INSERT INTO agent_log (id,kind,ref,note) VALUES (?,?,?,?)").bind(crypto.randomUUID(), "settings", "", on ? "agent on" : "kill switch: agent off").run().catch(() => {});
  forgetAgentCfg();
}

// What an AVO story lacks for air (empty: it may go).
export function avoLacks(x) {
  const out = [];
  if (!(x.voice || []).length) out.push("voice");
  if (!((x.images || []).length >= 2 || (x.videos || []).length || x.full)) out.push("picture");
  return out;
}
export const avoMediaOk = x => !avoLacks(x).length;
export const headOk = x => !!x.voice && (!!x.image || !!x.video || !!x.brk);
export const bulletinOk = b => !!b.voice && !!b.image;
