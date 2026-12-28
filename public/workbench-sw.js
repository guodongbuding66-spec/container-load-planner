// Only registered at the user's request, for /app and static workers only. The crew app has its own worker.
const pointer = "cargofit-workbench-v1";
const origin = self.location.origin;
const key = origin + "/__workbench-active";
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

async function saved(path) {
  const state = await caches.match(key, {cacheName:pointer});
  if (!state) return;
  const {name} = await state.json();
  if (name.startsWith(pointer+"-")) return caches.match(origin+path, {cacheName:name});
}
async function navigate(request) {
  if (!self.navigator.onLine) {
    const local = await saved("/app").catch(()=>null);
    if (local) return local;
  }
  const network = fetch(request).catch(()=>null);
  const cached = await saved("/app").catch(()=>null);
  if (!cached) return (await network) || Response.error();
  // Never let a stalled connection hold a saved workspace hostage.
  const live = await Promise.race([network,new Promise(resolve=>setTimeout(resolve,2800,null))]);
  return live && live.status < 500 ? live : cached;
}
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range") || request.headers.has("authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== origin) return;
  if (request.mode === "navigate" && /^\/app\/?$/.test(url.pathname)) {
    event.respondWith(navigate(request));
  } else if (/^\/(?:_next\/static\/(?!offline\/)|workbench-pbr\/|landing-studio\/maps\/|model-codecs\/|pallet-specimen\/|favicon\.svg$|manifest\.webmanifest$)/.test(url.pathname)) {
    event.respondWith(saved(url.pathname).catch(()=>null).then(hit=>hit || fetch(request)));
  }
});
