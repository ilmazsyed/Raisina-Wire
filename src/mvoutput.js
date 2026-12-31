// The sendable multiview output (multiview.html?ch=h|v&key=…): a multiviewer wall for a second
// monitor, OBS or vMix. It needs only the channel's output key (the same one the TV output uses),
// reads the channel's realtime state as a read-only viewer (no staff sign-in), and shows PROGRAM
// big, PREVIEW, each window that is on air, and the next items — every tile a live, muted,
// lightweight feed. It changes nothing on air and is not a broadcast output (it sends no heartbeat
// and is never counted as the channel's leader).
//
// It shows what is on air and on deck; the full grid of every idle source (every added input and
// guest) is in the PCR's own Multiview wall, which is signed in. Here the operator sees the gallery
// that matters on a hardware screen beside the desk.
import "./tv.css";
import { mountTV } from "./engine.js";
import { mountMultiview, sceneThumb } from "./multiview.js";

const q = new URLSearchParams(location.search);
const ch = q.get("ch") === "v" ? "v" : "h";
const key = q.get("key") || "";
const msg = document.getElementById("mvMsg");
const wrap = document.getElementById("mvWrap");
const chName = ch === "v" ? "Rashtrix Shorts" : "Rashtrix TV";
document.getElementById("mvCh").textContent = chName;

const hasContent = sc => !!sc && (sc.sources?.some(s => s && s.kind !== "continuity") || !!sc.graphic || sc.layout === "graphic");
// What is on air now, as a scene (the PCR take, the rundown's item, or the running order).
function onAirScene(s) {
  if (!s) return null;
  if (s.mode === "manual" && s.program) return s.program;
  const r = s.rundown;
  if (r && r.items && r.items[r.index]) return r.items[r.index].scene;
  return { layout: "full", sources: [{ kind: "continuity" }], label: "Running order" };
}

fetch(`/api/tv/${ch}/key?key=${encodeURIComponent(key)}`, { cache: "no-store" })
  .then(r => r.json())
  .then(d => { if (!d.ok) return deny(); start(); })
  .catch(deny);

function deny() {
  msg.hidden = false;
  msg.textContent = "This multiview address is not valid. Copy it again from the control room (TV channels / PCR → Multiview out).";
}

function start() {
  msg.hidden = true; wrap.hidden = false;
  const side = mountMultiview(document.getElementById("side"), { channel: ch });
  // The big PROGRAM tile follows the channel live (read-only viewer; muted).
  mountTV(document.getElementById("pg"), { channel: ch, mode: "program", muted: true, onState: rebuild });

  function rebuild(state) {
    const tiles = [];
    const prog = onAirScene(state);
    document.getElementById("mvAir").textContent = prog?.label ? `ON AIR · ${prog.label}` : "";
    // Preview waiting to be taken.
    if (hasContent(state?.preview)) tiles.push({ key: "pv", label: "PREVIEW", tally: "pv", scene: state.preview, thumb: sceneThumb(state.preview), pinned: true });
    // Each window of a multi-box layout on air, so every box can be watched on its own.
    if (prog?.sources && prog.sources.length > 1) {
      prog.sources.forEach((src, i) => {
        if (!src || src.kind === "continuity") return;
        tiles.push({ key: `w${i}`, label: src.name || src.title || `Box ${i + 1}`, tally: "pg", scene: { layout: "full", sources: [src], label: src.name || "" }, thumb: sceneThumb({ sources: [src] }), pinned: true });
      });
    }
    // What is next in the rundown (up to two items on deck).
    const r = state?.rundown;
    if (r && Array.isArray(r.items)) {
      for (let n = 1; n <= 2; n++) {
        const it = r.items[r.index + n];
        if (it && it.scene) tiles.push({ key: `n${r.index + n}`, label: "NEXT", badge: it.title || "", scene: it.scene, thumb: sceneThumb(it.scene) });
      }
    }
    side.update(tiles);
  }
}
