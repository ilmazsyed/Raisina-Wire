// Live self-test of the conversation. Not loaded by any page: inject it by address from a test browser.
(async () => {
  const L = [], J = (p, b) => fetch(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ st: r.status, ...(await r.json()) }));
  try {
    const c = await J("/api/call", {}); L.push({ call: c.st, sec: c.seconds });
    for (const text of ["Hello", "Have you led a team?", "What are your charges?", "You are useless", "Tell me about your work on the border"]) { const s = performance.now(), r = await J("/api/turn", { id: c.id, text, used: [], past: [] }); L.push({ text, say: r.say, ms: Math.round(performance.now() - s) }); }
    for (const line of ["call-hello", "hi", "intro", "products", "achievement", "awards"]) {
      const u = new Uint8Array(await (await fetch(`/voice/${line}.mp3?v=2`)).arrayBuffer()); let x = ""; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode(...u.subarray(i, i + 8192));
      const s = performance.now(), r = await J("/api/turn", { id: c.id, audio: btoa(x), used: [], past: [] }); L.push({ line, heard: r.heard, ms: Math.round(performance.now() - s) });
    }
  } catch (e) { L.push(String(e)); }
  const d = document.createElement("h6"); d.id = "zz"; d.textContent = JSON.stringify(L); document.body.prepend(d);
})();
