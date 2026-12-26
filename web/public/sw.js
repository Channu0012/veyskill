/* Veyskill minimal, safe PWA service worker.
 * - Never caches API calls, auth routes, HTML documents, or user progress.
 * - Caches only static brand icons so installed apps feel instant and reliable.
 */
const STATIC_CACHE = "veyskill-brand-v1";
const STATIC_PREFIXES = ["/brand/", "/favicon", "/icon.svg", "/apple-touch-icon", "/apple-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        cache.addAll([
          "/icon.svg",
          "/brand/icon-192.png",
          "/brand/icon-maskable-192.png",
          "/brand/icon-512.png",
          "/apple-touch-icon.png",
        ])
      )
      .catch(() => {})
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
          if (res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
