const CACHE = "pribor-shell-2.0.0";
const SHELL = ["./", "classic.css", "classic.js", "app.css", "motion.css", "app.js", "schedule-store.js",
  "pets.css", "pets.js", "icons.js", "media-store.js", "station.webp", "widget.js",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const shellUrls = new Set(SHELL.map(path => new URL(path,self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(path => new Request(new URL(path,self.registration.scope), {cache:"reload"})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name === "pribor-1" || (name.startsWith("pribor-shell-") && name !== CACHE)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const page = new URL(request.url);
  const base = new URL(self.registration.scope);
  const navigation = request.mode === "navigate" && page.origin === base.origin &&
    (page.pathname === base.pathname || page.pathname === base.pathname + "index.html");
  if (!navigation && !shellUrls.has(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(navigation ? base.href : request.url) || fetch(request);
  })());
});
