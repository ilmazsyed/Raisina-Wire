// Rashtrix service worker.
// The build replaces __BUILD_ID__ and __PRECACHE__ (see vite.config.js), so every deploy
// installs a fresh copy of the app shell.
const BUILD = "__BUILD_ID__";
const PRECACHE = __PRECACHE__;
const SHELL_CACHE = `rw-shell-${BUILD}`;
const DATA_CACHE = "rw-data";      // last good copy of the story lists, live coverage, events
const READ_CACHE = "rw-reader";    // stories recently opened
const SAVED_CACHE = "rw-saved";    // articles the reader saved for later
const FONT_CACHE = "rw-fonts";
const KEEP = [SHELL_CACHE, DATA_CACHE, READ_CACHE, SAVED_CACHE, FONT_CACHE];

// A file the server does not have comes back as the home page (the site answers unknown paths
// with it), with status 200. Kept under a script's name, that page made the app open blank on
// every launch, so nothing that is HTML is ever kept for a script, a style sheet or a picture.
const wantsHtml = path => path === "/" || path.endsWith(".html") || !/\.[a-z0-9]{2,5}$/i.test(path);
const goodFor = (path, response) => response && response.ok
  && (wantsHtml(path) || !/text\/html/i.test(response.headers.get("content-type") || ""));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // Each file straight from the server (not the browser's own cache), checked before it is kept;
    // one that fails stops the install, and the browser tries again on the next visit.
    await Promise.all(PRECACHE.map(async path => {
      const response = await fetch(new Request(path, { cache: "reload" }));
      if (!goodFor(path, response)) throw new Error(`precache ${path}: ${response.status}`);
      await cache.put(path, response);
    }));
  })());
  // Every new version takes over at once (the reader is never left on an old, broken copy until
  // they find the Update button); pages already open keep working from the previous copy below.
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // The newest older app copy stays one version, for pages that were open when this one arrived.
    const shells = keys.filter(k => k.startsWith("rw-shell-") && k !== SHELL_CACHE);
    const previous = shells[shells.length - 1];
    await Promise.all(keys.filter(k => !KEEP.includes(k) && k !== previous).map(k => caches.delete(k)));
    // Clear out any page saved under a file's name by the old worker (the blank-app fault).
    for (const name of [SHELL_CACHE, previous].filter(Boolean)) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const path = new URL(req.url).pathname;
        if (!goodFor(path, await cache.match(req))) await cache.delete(req);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  const msg = event.data || {};
  if (msg.type === "SKIP_WAITING") self.skipWaiting();
  if (msg.type === "SAVE_ARTICLE" && typeof msg.url === "string" && msg.url.startsWith("/api/articles/")) {
    event.waitUntil(fetch(msg.url).then(r => r.ok ? caches.open(SAVED_CACHE).then(c => c.put(msg.url, r)) : null).catch(() => {}));
  }
});

// Breaking-news alerts: pushes carry no payload; show the latest alert from the server.
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let alert = null;
    try { alert = (await fetch("/api/alerts/latest", { cache: "no-store" }).then(r => r.json())).alert; } catch { /* offline */ }
    await self.registration.showNotification(alert?.title || "রাষ্ট্রিক্স", {
      body: alert?.body || "নতুন খবর", icon: "/icon-192.png", badge: "/favicon.png", tag: "rw-alert", renotify: true,
      data: { url: alert?.url || "/" }
    });
  })());
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  target.searchParams.set("utm_source", "push");   // counted as a visit from an alert (control room → Audience)
  const url = target.href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find(w => new URL(w.url).origin === self.location.origin);
    if (win) { await win.focus(); return win.navigate(url).catch(() => self.clients.openWindow(url)); }
    return self.clients.openWindow(url);
  })());
});

const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(key);
}

// Network first; on failure serve the last good copy, flagged so the page can say it is offline.
// An answer that comes after the wait is still kept (it used to be dropped, so a phone whose
// network was slow on waking kept showing the same old copy for days).
async function networkFirst(request, cacheName, { wait = 6000, max = 40, event } = {}) {
  const cache = await caches.open(cacheName);
  const keep = async response => {
    if (!response.ok) return;
    const copy = new Response(await response.clone().blob(), { status: response.status, headers: new Headers(response.headers) });
    copy.headers.set("x-rw-cached-at", new Date().toISOString());
    await cache.put(request, copy);
    trim(cacheName, max);
  };
  const net = fetch(request);
  try {
    const response = await Promise.race([net, timeout(wait)]);
    await keep(response);
    return response;
  } catch {
    event?.waitUntil(net.then(keep).catch(() => {}));
    const cached = await cache.match(request) || await caches.match(request, { cacheName: SAVED_CACHE });
    if (!cached) return new Response(JSON.stringify({ error: "offline", offline: true }), { status: 503, headers: { "content-type": "application/json", "x-rw-offline": "1" } });
    const headers = new Headers(cached.headers); headers.set("x-rw-offline", "1");
    return new Response(await cached.blob(), { status: 200, headers });
  }
}

async function cacheFirst(request, cacheName) {
  const path = new URL(request.url).pathname;
  const cached = await (await caches.open(cacheName)).match(request) || await caches.match(request);
  if (cached && goodFor(path, cached)) return cached;
  const response = await fetch(request);
  if (!goodFor(path, response)) {
    // The server no longer has this file (an old version's): say so plainly, never hand a page
    // to the browser as a script.
    return response.ok ? new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } }) : response;
  }
  (await caches.open(cacheName)).put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then(r => { if (r.ok || r.type === "opaque") cache.put(request, r.clone()); return r; }).catch(() => cached);
  return cached || network;
}

const LIVE_DATA = ["/api/live", "/api/events", "/api/community/posts", "/api/community/stats", "/api/config", "/api/articles", "/api/media"];

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(staleWhileRevalidate(request, FONT_CACHE));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/")) {
    if (url.pathname.startsWith("/api/articles/")) event.respondWith(networkFirst(request, READ_CACHE, { wait: 8000, max: 80, event }));
    else if (LIVE_DATA.includes(url.pathname) || url.pathname.startsWith("/api/live/")) event.respondWith(networkFirst(request, DATA_CACHE, { wait: 6000, max: 40, event }));
    return; // accounts and admin always go to the network
  }

  if (request.mode === "navigate") {
    if (url.pathname.startsWith("/admin")) return;
    event.respondWith((async () => {
      try { return await Promise.race([fetch(request), timeout(5000)]); }
      catch {
        // This version's own copy of the page (its scripts are in the same cache), never an older one.
        const shell = await caches.open(SHELL_CACHE);
        return (await shell.match(url.pathname === "/" ? "/" : request)) || (await shell.match("/")) || (await caches.match(request)) || Response.error();
      }
    })());
    return;
  }

  event.respondWith(cacheFirst(request, SHELL_CACHE));
});
