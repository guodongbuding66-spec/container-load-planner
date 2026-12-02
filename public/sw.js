const CACHE_PREFIX = "cargofit-crew-";
const CACHE = CACHE_PREFIX + "v2";
const PRECACHE = ["/crew", "/crew.html", "/favicon.svg", "/manifest.webmanifest"];
const CREW_SCOPE = new URL(self.registration.scope).pathname === "/crew";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    if (CREW_SCOPE) {
      const cache = await caches.open(CACHE);
      await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
      // The first crew visit can load scripts before this worker controls it.
      // Read the exported shell so offline reload has those immutable assets too.
      const shell = await cache.match("/crew") ?? await cache.match("/crew.html");
      if (shell) {
        const html = await shell.text();
        const assets = new Set(Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g), (match) => match[1]));
        await Promise.allSettled(Array.from(assets, (url) => cache.add(url)));
      }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Retire the earlier root registration when existing clients update it.
    if (!CREW_SCOPE) {
      await self.registration.unregister();
      return;
    }
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!CREW_SCOPE || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.searchParams.has("_rsc")) return;
  const staticAsset = url.pathname.startsWith("/_next/static/");
  if (!staticAsset && !PRECACHE.includes(url.pathname)) return;

  const cache = caches.open(CACHE).catch(() => null);
  const lookup = cache.then((store) => store?.match(request)).catch(() => undefined);
  let copy;
  const response = (async () => {
    if (staticAsset) {
      const cached = await lookup;
      if (cached) return cached;
    }
    try {
      const network = await fetch(request);
      if (network.ok) copy = network.clone();
      return network;
    } catch {
      return await lookup ?? new Response("Offline", { status: 503 });
    }
  })();
  event.respondWith(response);
  event.waitUntil(response.then(async () => {
    if (copy) await (await cache)?.put(request, copy);
  }).catch(() => {}));
});
