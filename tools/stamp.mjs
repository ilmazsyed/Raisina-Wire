// Gives every release its own addresses for scripts and styles (/app.js?v=...). The domain lets browsers keep these
// files for hours, so without this a phone can mix old and new ones and the page fails to start.
// Run it last, before every commit: node tools/stamp.mjs
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
const at = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (["img", "voice", "fonts"].includes(e.name) ? [] : at(d + "/" + e.name)) : [d + "/" + e.name]);
const all = at("public"), code = all.filter((f) => /\.(js|css)$|\/lines\.json$/.test(f)).sort(), names = code.map((f) => f.slice(6).replace(/[.]/g, "\\."));
const find = new RegExp(`(["'(])(${names.join("|")})(\\?v=\\w+)?(["')])`, "g"), plain = (t) => t.replace(find, "$1$2$4");
const h = createHash("sha256"); for (const f of code) h.update(f + plain(readFileSync(f, "utf8"))); const v = h.digest("hex").slice(0, 10);
let n = 0; for (const f of all.filter((f) => /\.(js|html|css)$/.test(f))) { const a = readFileSync(f, "utf8"), b = plain(a).replace(find, `$1$2?v=${v}$4`); if (a !== b) { writeFileSync(f, b); n++; } }
console.log("release", v, n, "files updated");
