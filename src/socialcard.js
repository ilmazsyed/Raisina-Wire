// Breaking-news social card: the desk's inputs (headline, language, desk, kind, a picture) drawn
// as a 1080×1080 page by src/socialcard-html.js and photographed once by Cloudflare's headless
// browser (Browser Rendering, free tier), so Bengali and Hindi are shaped correctly. The PNG is
// returned for the desk to download and post on Facebook, Instagram or YouTube; it is not stored.
import puppeteer from "@cloudflare/puppeteer";
import { socialCardHTML } from "./socialcard-html.js";

export async function renderSocialCard(env, origin, opts = {}) {
  if (!env.BROWSER) throw new Error("Browser Rendering is not switched on.");
  const base = String(origin || "").replace(/\/$/, "") + "/";
  const html = socialCardHTML({ ...opts, base });
  const browser = await puppeteer.launch(env.BROWSER);
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "networkidle0", timeout: 25000 });
    // Wait for the fonts (Bengali/Hindi shaping) and for the picture to arrive.
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.evaluate(() => {
      const i = document.querySelector("img.bg");
      if (!i || i.complete) return null;
      return new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 8000); });
    }).catch(() => {});
    const shot = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: 1080, height: 1080 } });
    return shot instanceof Uint8Array ? shot : new Uint8Array(shot);
  } finally {
    await browser.close().catch(() => {});
  }
}
