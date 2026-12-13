// The Shorts engine's pure parts (no bindings, so the tests can load them): how long a film runs,
// trimming a short to under a minute, and the look that suits a story.
const INTRO = 2.6, OUTRO = 3.2, GAP = 0.3;   // (as src/xpl.js draws them)
export const SHORT_MAX = 59;   // seconds: a short stays under a minute, its title and end card included
export const filmSecs = shots => INTRO + OUTRO + shots.reduce((n, s) => n + (s.t === "byte" ? (s.secs || 20) + .8 : s.voice?.secs ? s.voice.secs + GAP : Math.max(2.4, (s.say || "").length / 13 + GAP)), 0);
// A short over a minute loses lines from its middle (never the hook or the last line).
export function fitShort(shots) {
  const out = [...shots];
  while (filmSecs(out) > SHORT_MAX && out.length > 4) out.splice(out.length - 2, 1);
  return out;
}

// The look that suits the story: a court or police story is told as a case file; good news warmly.
export function styleFor(story) {
  const t = `${story.category || ""} ${story.title || ""}`.toLowerCase();
  if (/\b(crime|court|police|arrest|murder|fraud|ed raid|cbi)\b|অপরাধ|পুলিশ|আদালত|গ্রেফতার|अपराध|पुलिस|अदालत/.test(t)) return "crime";
  if (/\b(report|survey|budget|census|data)\b|রিপোর্ট|সমীক্ষা|বাজেট|रिपोर्ट|सर्वे|बजट/.test(t)) return "govt";
  return "politics";
}

