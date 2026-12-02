/*
 * Runtime precache.
 *
 * The Python (~13.8 MB) and SQLite (~1.6 MB) runtimes are self-hosted and are
 * the only things this Service Worker keeps. If the venue Wi-Fi dies halfway
 * through a round, a crew that already loaded Python once must not be locked out
 * of the rest of their targets — and a volunteer's phone must be able to re-run a
 * suite with no network at all.
 *
 * It deliberately does NOT cache pages, actions or the API: those must always be
 * fresh, and /admin is served no-store. Same-origin only, cache-versioned.
 */

const VERSION = "heist-runtimes-v1";
const ASSETS = [
  "/pyodide/pyodide.js",
  "/pyodide/pyodide.asm.js",
  "/pyodide/pyodide.asm.wasm",
  "/pyodide/python_stdlib.zip",
  "/pyodide/pyodide-lock.json",
  "/sqljs/sql-wasm.js",
  "/sqljs/sql-wasm.wasm",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then(async (cache) => {
        // One at a time: twenty parallel 10 MB requests on venue Wi-Fi helps nobody.
        for (const asset of ASSETS) {
          try {
            await cache.add(asset);
          } catch (error) {
            // A missing runtime must not break the install of the others.
            console.warn("precache skipped", asset, error);
          }
        }
      })
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!ASSETS.includes(url.pathname)) return;

  event.respondWith(
    caches.match(event.request).then(
      (hit) =>
        hit ??
        fetch(event.request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(event.request, copy));
            }
            return response;
          })
          .catch(() => Response.error()),
    ),
  );
});
