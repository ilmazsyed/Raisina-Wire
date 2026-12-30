// Local preview: serves public/ like the live site, with a stand-in for the AI answers.
import http from "node:http"; import { readFile } from "node:fs/promises"; import { extname } from "node:path";
const T = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".pdf": "application/pdf", ".mp3": "audio/mpeg", ".json": "application/json" };
const csp = (await readFile(new URL("../public/_headers", import.meta.url), "utf8")).match(/Content-Security-Policy: (.*)/)[1];
http.createServer(async (q, r) => {
  const p = new URL(q.url, "http://x").pathname;
  if (p === "/api/call") { r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify({ id: "preview", seconds: +process.env.CALL_SECONDS || 300 })); }
  if (p === "/api/turn") { let b = ""; for await (const c of q) b += c; b = JSON.parse(b); globalThis.turns = (globalThis.turns || 0) + 1; if (b.audio) await (await import("node:fs/promises")).writeFile("/tmp/heard.wav", Buffer.from(b.audio, "base64")); r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify({ heard: b.text || "What did you report on from the border?", say: ["border"] })); }
  if (p === "/api/ask") { r.writeHead(200, { "content-type": "text/plain; charset=utf-8" }); const a = "**Strong matches**\n- Newsroom leadership: Preview answer, not the live AI.\n- AI products: He founded Calibrex and built OnAir."; for (const w of a.split(/(?<= )/)) { r.write(w); await new Promise((d) => setTimeout(d, 25)); } return r.end(); }
  const f = p === "/" ? "/index.html" : extname(p) ? p : p + ".html";
  try { const b = await readFile(new URL("../public" + f, import.meta.url)); r.writeHead(200, { "content-type": T[extname(f)] || "application/octet-stream", "content-security-policy": csp }); r.end(b); } catch { r.writeHead(404); r.end("Not found"); }
}).listen(8787);
