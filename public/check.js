// Live self-test of the conversation. Not loaded by any page: inject it by address from a test browser.
(async () => {
  const L = [], J = (p, b) => fetch(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ st: r.status, ...(await r.json()) }));
  const ASK = ["What products does Calibrex make?", "Tell me more about OnAir", "Who owns the data on OnAir?", "Can NRCS handle Bengali and English together?", "Is CalibrexHR good for a nursing home?", "How does Intelligence Studio check facts?", "What is Rashtrix?", "Is Rashtrix linked to a political party?", "What do you cover on Raisina Wire?", "Is Raisina Wire owned by the government?", "Tell me about DefNet in detail", "How is DefNet different from Raisina Wire?", "Can I learn OSINT for free with you?", "Do you track vehicles?", "Who owns Rashtrix?"];
  const HEAR = ["k-studio-what", "k-hr-who", "b-rx-ai", "b-dn-how", "b-rx-watch", "k-all", "k-games", "k-hr-bos"];
  try {
    const c = await J("/api/call", {}); L.push(c.st);
    await Promise.all(ASK.map(async (text) => { const s = performance.now(), r = await J("/api/turn", { id: c.id, text, used: [], past: [] }); L.push([text, (r.say || [r.message]).join("+") + (r.say?.every((k) => r.text?.[k]) ? "" : " NO TEXT"), Math.round(performance.now() - s)]); }));
    for (const line of HEAR) { const u = new Uint8Array(await (await fetch(`/voice/${line}.mp3?v=2`)).arrayBuffer()); let x = ""; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode(...u.subarray(i, i + 8192)); const r = await J("/api/turn", { id: c.id, audio: btoa(x), used: [], past: [] }); L.push([line, r.heard]); }
  } catch (e) { L.push(String(e)); }
  const d = document.createElement("h6"); d.id = "zz"; d.textContent = JSON.stringify(L); document.body.prepend(d);
})();
