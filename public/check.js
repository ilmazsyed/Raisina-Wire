// Live self-test of the conversation. Not loaded by any page: inject it by address from a test browser.
(async () => {
  const L = [], J = (p, b) => fetch(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ st: r.status, ...(await r.json()) }));
  const ASK = ["Who owns Rashtrix?", "Who founded Raisina Wire?", "Who is the owner of DefNet?", "Is there any company behind Rashtrix?", "How does Intelligence Studio check facts?", "Is CalibrexHR good for a nursing home?", "Tell me about NRCS", "Tell me more about Raisina Wire", "What is OnAir?", "Who owns the data on OnAir?"];
  const HEAR = [];
  try {
    const c = await J("/api/call", {}); L.push(c.st);
    await Promise.all(ASK.map(async (text) => { const s = performance.now(), r = await J("/api/turn", { id: c.id, text, used: [], past: [] }); L.push([text, (r.say || [r.message]).join("+") + (r.say?.every((k) => r.text?.[k]) ? "" : " NO TEXT"), Math.round(performance.now() - s)]); }));
    for (const line of HEAR) { const u = new Uint8Array(await (await fetch(`/voice/${line}.mp3?v=2`)).arrayBuffer()); let x = ""; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode(...u.subarray(i, i + 8192)); const r = await J("/api/turn", { id: c.id, audio: btoa(x), used: [], past: [] }); L.push([line, r.heard]); }
  } catch (e) { L.push(String(e)); }
  const d = document.createElement("h6"); d.id = "zz"; d.textContent = JSON.stringify(L); document.body.prepend(d);
})();
