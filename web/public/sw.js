/* Veyskill minimal, safe PWA service worker.
 * - Never caches API calls, auth routes, HTML documents, or user progress.
 * - Caches only static brand icons & manifest so installed apps feel instant and reliable.
 */
const STATIC_CACHE = "veyskill-brand-v2";
const STATIC_PREFIXES = [
  "/brand/",
  "/favicon",
  "/icon.svg",
  "/apple-touch-icon",
  "/apple-icon.png",
  "/manifest.webmanifest",
];
const PRECACHE_ASSETS = [
  "/brand/icon-48.png",
  "/brand/icon-96.png",
  "/brand/icon-192.png",
  "/brand/icon-512.png",
  "/brand/icon-maskable-192.png",
  "/brand/icon-maskable-512.png",
  "/favicon.ico",
  "/icon.svg",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("veyskill-brand-") && k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  const isStaticIcon = STATIC_PREFIXES.some((p) => url.pathname.startsWith(p));
  if (!isStaticIcon) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || net;
    })
  );
});
