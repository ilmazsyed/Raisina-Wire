import { resolve, relative, join } from "node:path";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { defineConfig } from "vite";

// Fill the service worker's precache list with this build's files, so an installed app
// opens offline. Admin pages are left out.
function precacheServiceWorker() {
  let outDir;
  return {
    name: "rashtrix-precache",
    apply: "build",
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const walk = dir => readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
      const files = walk(outDir).map(f => "/" + relative(outDir, f).split("\\").join("/"))
        // Only what a reader's app needs to open: the newsroom's desk pages, the big e-paper
        // artwork, the maps and the video player's stream library are fetched when first used
        // (and then kept), so installing the app does not download megabytes a reader never uses.
        .filter(f => !/^\/(sw\.js|_headers|og-image[\w-]*\.jpg|admin|tv\.html|producer|pcr|studio|prompter|guest|onair|adsdesk|avodesk|avorec|breaking|charter|explainer|headlines|library|livefeed|liverundown|newsprint|oapdesk|progdesk|agent|multiview|camera|tv\/|icon-512|maskable)/.test(f)
          && !/\/(admin|tv|producer|pcr|studio|prompter|guest|onair|studiodesk|rtc|crshell|control|uilang|adsdesk|avodesk|avofile|avorec|breaking|charter|crmobile|deskgroups|explainer|headlines|libpick|library|livefeed|liverundown|newsprint|oapdesk|progdesk|agentdesk|multiview|mvoutput|camera|mp4-muxer|webm-muxer|hls|shaka-player[.\w]*|rec3d|recstudio|recgfx)-/.test(f)
          && !/^\/brand\/(epaper-crest|mh-)/.test(f))
        .map(f => (f === "/index.html" ? "/" : f))
        .sort();
      const hash = createHash("sha256");
      for (const f of files) hash.update(f === "/" ? readFileSync(join(outDir, "index.html")) : readFileSync(join(outDir, f)));
      const swPath = join(outDir, "sw.js");
      const sw = readFileSync(swPath, "utf8")
        .replace('const BUILD = "__BUILD_ID__";', `const BUILD = "${hash.digest("hex").slice(0, 12)}";`)
        .replace("const PRECACHE = __PRECACHE__;", `const PRECACHE = ${JSON.stringify(files)};`);
      if (sw.includes("__PRECACHE__;") || sw.includes('"__BUILD_ID__"')) throw new Error("sw.js placeholders were not filled");
      writeFileSync(swPath, sw);
    }
  };
}

export default defineConfig({
  plugins: [precacheServiceWorker()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        admin: resolve(import.meta.dirname, "admin.html"),
        tv: resolve(import.meta.dirname, "tv.html"),
        producer: resolve(import.meta.dirname, "producer.html"),
        pcr: resolve(import.meta.dirname, "pcr.html"),
        studio: resolve(import.meta.dirname, "studio.html"),
        guest: resolve(import.meta.dirname, "guest.html"),
        onair: resolve(import.meta.dirname, "onair.html"),
        prompter: resolve(import.meta.dirname, "prompter.html"),
        avodesk: resolve(import.meta.dirname, "avodesk.html"),
        breaking: resolve(import.meta.dirname, "breaking.html"),
        livefeed: resolve(import.meta.dirname, "livefeed.html"),
        progdesk: resolve(import.meta.dirname, "progdesk.html"),
        adsdesk: resolve(import.meta.dirname, "adsdesk.html"),
        library: resolve(import.meta.dirname, "library.html"),
        explainer: resolve(import.meta.dirname, "explainer.html"),
        newsprint: resolve(import.meta.dirname, "newsprint.html"),
        epaper: resolve(import.meta.dirname, "epaper.html"),
        charter: resolve(import.meta.dirname, "charter.html"),
        headlines: resolve(import.meta.dirname, "headlines.html"),
        liverundown: resolve(import.meta.dirname, "liverundown.html"),
        oapdesk: resolve(import.meta.dirname, "oapdesk.html"),
        avorec: resolve(import.meta.dirname, "avorec.html"),
        agent: resolve(import.meta.dirname, "agent.html"),
        multiview: resolve(import.meta.dirname, "multiview.html"),
        camera: resolve(import.meta.dirname, "camera.html")
      }
    }
  }
});
