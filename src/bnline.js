// A one-line English title for a video, from its YouTube title and description: the title tidied,
// with channel names, hashtags, links, emoji and stock prefixes or suffixes ("Breaking", "Shorts",
// "Live" …) dropped. Used for the TV's "up next" card when the wire desk has not written one yet.
// (The module keeps its name, bnLine, as the ported desks call it.)
import { tidyTitle } from "./wiredesk.js";
const JUNK = /^(?:breaking(?: news)?|just in|big news|live|shorts?|news|watch|video|subscribe(?: now)?|raisina(?: wire| tv)?)$/i;
export const tidyLine = (s, max = 80) => {
  let line = tidyTitle(s);
  if (line.length > max) { const cut = line.slice(0, max), sp = cut.lastIndexOf(" "); line = `${sp > 30 ? cut.slice(0, sp) : cut}…`; }
  return line;
};
export function bnLine(title = "", desc = "") {
  const parts = String(title || "").split(/\s*(?:[|｜•【】\[\]«»]|\s[-–—:]\s)\s*/).map(p => tidyLine(p, 400)).filter(p => p.length >= 12 && !JUNK.test(p));
  return tidyLine(parts.sort((a, b) => b.length - a.length)[0] || tidyLine(String(desc || "").split("\n")[0], 400));
}
