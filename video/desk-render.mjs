// Renders the explainers the Explainer Desk sent to be made (control room → Explainer Desk), run by
// the GitHub Action "Raisina explainer render" (.github/workflows/explainer-render.yml):
//   1. asks the site what is waiting (GET /api/admin/explainers/todo: the engine's script, voiced in
//      the narrator the editor chose);
//   2. renders it with the video engine (video/render.mjs: Kokoro voice, score, captions, 16:9);
//   3. takes four stills for the anchor's voice-over intro, commits the film to the site and pushes;
//   4. waits until the film is live on the site, then reports it (PUT …/rendered), which publishes it
//      in Multimedia and on Raisina TV with its intro.
//   RW_PUBLISH_TOKEN=… node video/desk-render.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = (process.env.RW_SITE || "https://raisinawire.calibrex.org").replace(/\/$/, "");
const TOKEN = process.env.RW_PUBLISH_TOKEN || "";
const UA = { "user-agent": "raisina-explainer-render" };
const api = async (method, path, body) => {
  const r = await fetch(SITE + path, { method, headers: { authorization: `Bearer ${TOKEN}`, ...UA, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `${method} ${path}: ${r.status}`);
  return d;
};
const run = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit" }); if (r.status) throw new Error(`${cmd} ${args[0]} failed (${r.status})`); };
const out = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8" }).trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (!TOKEN) { console.log("::warning::Add the repository secret RW_PUBLISH_TOKEN."); process.exit(0); }
const { todo } = await api("GET", "/api/admin/explainers/todo");
console.log(`${todo.length} explainer(s) to make`);
for (const x of todo) {
  try {
    await api("POST", `/api/admin/explainers/${x.id}/started`, {});
    const script = join(root, "video/scripts", `${x.slug}.json`);
    mkdirSync(dirname(script), { recursive: true });
    // Pictures are downloaded next to the script, so the engine draws them as local files.
    mkdirSync(join(root, "video/scripts/media"), { recursive: true });
    let n = 0;
    for (const sc of x.spec.scenes) {
      if (!/^https?:/.test(sc.src || "")) continue;
      const r = await fetch(sc.src, { headers: UA }); if (!r.ok) { delete sc.src; sc.type = "kinetic"; continue; }
      const ext = (/image\/(png|webp|jpeg|jpg|gif)/.exec(r.headers.get("content-type") || "")?.[1] || "jpg").replace("jpeg", "jpg");
      const name = `media/${x.slug}-${++n}.${ext}`;
      writeFileSync(join(root, "video/scripts", name), Buffer.from(await r.arrayBuffer())); sc.src = name;
    }
    writeFileSync(script, JSON.stringify(x.spec, null, 2) + "\n");
    run("node", ["video/render.mjs", script, "--formats", "16x9"]);
    const film = `public/videos/${x.slug}-16x9.mp4`, poster = `public/videos/${x.slug}-16x9.jpg`;
    if (!existsSync(join(root, film))) throw new Error("the film wasn't made");
    // Four stills for the intro's voice-over, above the captions.
    const secs = Number(out("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", film])) || 60;
    const pics = [];
    for (const [i, f] of [0.12, 0.34, 0.56, 0.78].entries()) {
      const p = `public/videos/${x.slug}-vo-${i + 1}.webp`;
      run("ffmpeg", ["-v", "error", "-y", "-ss", (secs * f).toFixed(2), "-i", film, "-frames:v", "1", "-vf", "crop=iw:ih*0.8:0:0,scale=960:-2", "-quality", "80", p]);
      pics.push(`/${p.replace(/^public\//, "")}`);
    }
    // Commit the film to the site (it deploys from main), retrying if main moved meanwhile.
    run("git", ["add", film, ...(existsSync(join(root, poster)) ? [poster] : []), ...pics.map(p => `public${p}`), `video/scripts/${x.slug}.json`, ...(n ? ["video/scripts/media"] : [])]);
    run("git", ["commit", "-m", `Explainer Desk: ${x.title}`]);
    for (let i = 0; ; i++) {
      const p = spawnSync("git", ["push", "origin", "HEAD:main"], { cwd: root, stdio: "inherit" });
      if (!p.status) break;
      if (i >= 4) throw new Error("couldn't push the film");
      run("git", ["pull", "--rebase", "origin", "main"]); await sleep(5000 * (i + 1));
    }
    // Wait for the deploy: the film must be on the site before it goes on air.
    const url = `/videos/${x.slug}-16x9.mp4`;
    let live = false;
    for (let i = 0; i < 60 && !live; i++) {
      const r = await fetch(SITE + url, { method: "HEAD", headers: UA }).catch(() => null);
      live = !!r?.ok && /video\/mp4/.test(r.headers.get("content-type") || "");
      if (!live) await sleep(20000);
    }
    if (!live) throw new Error("the film was pushed but isn't on the site after 20 minutes");
    await api("PUT", `/api/admin/explainers/${x.id}/rendered`, { videoUrl: url, posterUrl: existsSync(join(root, poster)) ? `/videos/${x.slug}-16x9.jpg` : "", voPics: pics, seconds: Math.round(secs) });
    console.log(`published ${x.slug} (${Math.round(secs)} s)`);
  } catch (e) {
    console.log(`::warning::${x.slug}: ${e.message}`);
    await api("POST", `/api/admin/explainers/${x.id}/failed`, { error: String(e.message).slice(0, 280) }).catch(() => {});
  }
}
