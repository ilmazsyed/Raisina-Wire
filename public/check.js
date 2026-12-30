// Live self-test of the conversation. Not loaded by any page: inject it by address from a test browser.
(async () => {
  const L = [], J = (p, b) => fetch(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ st: r.status, ...(await r.json()) }));
  const ASK = ["What AI work can you do for me?", "What do you work in?", "How can you help me?", "So how can you help my newsroom?", "Can you build an AI tool for my channel?", "What services do you offer?", "I run a small news portal, what would you do for us?", "What is your expertise?", "Which company do you run?", "Do you take short projects?", "What have you done in Kashmir?", "Tell me something interesting", "Can you train my reporters?", "What is happening on the border today?", "Why should I choose you?", "What software have you built?"];
  const HEAR = ["w-type", "else"];
  try {
    const c = await J("/api/call", {}); L.push(c.st);
    await Promise.all(ASK.map(async (text) => { const s = performance.now(), r = await J("/api/turn", { id: c.id, text, used: [], past: [] }); L.push([text, (r.say || [r.message]).join("+") + (r.say?.every((k) => r.text?.[k]) ? "" : " NO TEXT"), Math.round(performance.now() - s)]); }));
    for (const line of HEAR) { const u = new Uint8Array(await (await fetch(`/voice/${line}.mp3?v=2`)).arrayBuffer()); let x = ""; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode(...u.subarray(i, i + 8192)); const r = await J("/api/turn", { id: c.id, audio: btoa(x), used: [], past: [] }); L.push([line, r.heard]); }
  } catch (e) { L.push(String(e)); }
  const d = document.createElement("h6"); d.id = "zz"; d.textContent = JSON.stringify(L); document.body.prepend(d);
})();
