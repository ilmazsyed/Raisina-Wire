// Live self-test of the conversation. Not loaded by any page: inject it by address from a test browser.
(async () => {
  const L = [], J = (p, b) => fetch(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ st: r.status, ...(await r.json()) }));
  const ASK = ["What is your workflow?", "Which programming language did you use for all this?", "Are you married?", "What do you do on Sundays?", "Which god do you pray to?", "What is the difference between LAC and LoC?", "How do you spot a fake video?", "Will AI take our jobs?", "How do I grow my Facebook page?", "Can you work with us for three months on a project?", "Tell me about the DefNet magazine", "How fast is BrahMos?", "What are your charges?", "You are a fraud", "How should a young person start in journalism?", "What should a small newsroom do first with AI?"];
  const HEAR = ["d-join", "a-start", "o-ethics", "c-meet", "j-start", "a-custom", "j-anchor", "j-crisis"];
  try {
    const c = await J("/api/call", {}); L.push(c.st);
    await Promise.all(ASK.map(async (text) => { const s = performance.now(), r = await J("/api/turn", { id: c.id, text, used: [], past: [] }); L.push([text, (r.say || [r.message]).join("+"), Math.round(performance.now() - s)]); }));
    for (const line of HEAR) { const u = new Uint8Array(await (await fetch(`/voice/${line}.mp3?v=2`)).arrayBuffer()); let x = ""; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode(...u.subarray(i, i + 8192)); const r = await J("/api/turn", { id: c.id, audio: btoa(x), used: [], past: [] }); L.push([line, r.heard]); }
  } catch (e) { L.push(String(e)); }
  const d = document.createElement("h6"); d.id = "zz"; d.textContent = JSON.stringify(L); document.body.prepend(d);
})();
