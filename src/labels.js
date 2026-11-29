// Story labels for the channel's running order: each story's desk (where it is from, so two from
// the same desk never run back to back and Bengal, India and the world take turns) and its weight
// (heavy: death, crime, war, disaster; light: culture, festivals, sport, science, human interest),
// so a light story follows every two heavy ones. Rules by words, Bengali and English, and the
// category; a story can be relabelled in the AVO Story Desk when a rule gets it wrong.
const HEAVY = /\b(dead|deaths?|died|killed|murder\w*|rape|injured|accident|blast|explosion|attack\w*|terror\w*|militant\w*|war|shelling|firing|fire|flood\w*|earthquake|cyclone|arrest\w*|suicide|kidnap\w*|corruption|fraud|clash\w*|riot\w*|missing|landslide|disaster|strike\w*|missile\w*|drone\w*)\b/i;
const LIGHT = /\b(festival|award|prize|title|record|science|technology|film|music|viral|art|culture|book|exhibition|inaugurat\w*|honour|wedding|birthday|tourism|wins|launch\w*|celebrat\w*)/i;
const BD = /\b(bangladesh|dhaka|chattogram|hasina|yunus|pakistan|islamabad|nepal|sri lanka|bhutan|maldives|myanmar|afghanistan)/i;
// The desk key (the keys are the ported channel's; on Raisina TV they stand for its desks):
//   bengal = Security, kolkata = Diplomacy and Geopolitics, india = India, bangladesh = the
//   neighbourhood (named in the text), world = World, business = Markets and Energy, other = the rest.
export function deskKey(category = "", text = "") {
  const c = String(category).toLowerCase();
  if (c === "sports") return "sports";
  if (c === "markets" || c === "energy" || c === "business") return "business";
  if (BD.test(text)) return "bangladesh";
  if (c === "security") return "bengal";
  if (c === "diplomacy" || c === "geopolitics") return "kolkata";
  if (c === "india") return "india";
  if (c === "world") return "world";
  return "other";
}
export const DESK_NAMES = { bengal: "Security", kolkata: "Diplomacy & Geopolitics", india: "India", bangladesh: "Neighbourhood", world: "World", business: "Markets & Energy", sports: "Sports", other: "Analysis" };
export function weightOf(category = "", text = "") {
  if (HEAVY.test(text)) return "heavy";
  if (["sports", "entertainment", "lifestyle"].includes(String(category).toLowerCase()) || LIGHT.test(text)) return "light";
  return "mid";
}
// The bulletins' order (src/tvchannel.js, src/engine.js): security first, then diplomacy and
// geopolitics, India's politics and India, the neighbourhood and the world, markets and energy, and
// the rest. A word must start where the match starts.
const POLITICS = /(?<![\p{L}\p{M}])(?:politic\w*|tmc|bjp|cpi|cpm|congress|aap|chief minister|minister\w*|prime minister|mla|mp|assembly|lok sabha|rajya sabha|parliament|election\w*|bypoll\w*|vote\w*|candidate\w*|governor|modi|amit shah|rahul gandhi|panchayat)/iu;
export const isPolitics = text => POLITICS.test(String(text || ""));
export function bulletinRank(category = "", text = "") {
  const c = String(category).toLowerCase(), pol = isPolitics(text), dk = deskKey(category, text);
  if (dk === "bengal") return pol ? 0 : 3;
  if (dk === "kolkata") return pol ? 1 : 4;
  if (dk === "india") return pol ? 2 : 5;
  if (dk === "world" || dk === "bangladesh") return 6;
  if (dk === "business") return 7;
  if (c === "sports") return 7;
  if (c === "entertainment") return 8;
  if (c === "lifestyle") return 9;
  return 10;
}
export const labelsOf = (category, text, override) => ({ dk: override?.dk || deskKey(category, text), weight: override?.weight || weightOf(category, text) });
