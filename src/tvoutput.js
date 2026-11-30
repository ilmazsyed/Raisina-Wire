// The OBS / vMix output page (output.html?ch=h|v&key=…): the channel full frame, with sound,
// only when the secret key matches.
// Raisina TV (ch=h) is its own player, the one readers watch (src/tv.js): the studio look, the
// bulletins, markets, weather, AVO stories and explainers. The vertical channel (ch=v) is the
// playout engine's (src/engine.js).
const q = new URLSearchParams(location.search), ch = q.get("ch") === "v" ? "v" : "h", key = q.get("key") || "";
const host = document.getElementById("tvHost");
const denied = m => { host.innerHTML = `<div class="tv-denied">${m}</div>`; };
fetch(`/api/tv/${ch}/key?key=${encodeURIComponent(key)}`, { cache: "no-store" }).then(r => r.json()).then(async d => {
  if (!d.ok) return denied("This output address is not valid. Copy it again from the control room (TV channels).");
  if (ch === "h") {
    await import("./style.css");
    const tv = await import("./tv.js");
    document.body.classList.add("tv-out-raisina");
    host.innerHTML = `<div id="tvSlot" class="tv-slot"></div>`;
    tv.initTV({});
    tv.tvStart(); // OBS lets the page play with sound without a click
    // A TV left on all day: a quiet reload every six hours.
    setTimeout(() => location.reload(), 6 * 3600e3);
    return;
  }
  await import("./tv.css");
  const { mountTV } = await import("./tvplayer.js");
  mountTV(host, { channel: ch, output: true, key });
}).catch(() => { denied("The channel could not be reached. Retrying…"); setTimeout(() => location.reload(), 10000); });
