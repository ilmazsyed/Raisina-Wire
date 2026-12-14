// The Producer Agent's settings and the rules the screens follow while it is on (no imports, so
// the AVO engine and the channel state can use it without a loop). The agent itself is
// src/agent.js; the plan is rashtrix/AGENT-BRIEF.md.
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
    { key: "abp", name: "ABP Ananda", yt: "@abpananda", rss: "" },
    { key: "n18", name: "News18 Bangla", yt: "@News18Bangla", rss: "" }
  ],
  // How close two headlines' meanings must be to count as the same story (0 to 1).
  match: 0.78
};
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
    return { ...AGENT_DEFAULT, ...r, on: r.on === true, caps, channels, match: Number(r.match) > 0.5 && Number(r.match) < 1 ? Number(r.match) : AGENT_DEFAULT.match };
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
