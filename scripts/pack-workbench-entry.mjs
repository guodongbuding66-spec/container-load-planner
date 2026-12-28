import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// /app is an exported document. Its first render needs every registration
// below, but slow connections can queue the last small script for many
// seconds. Keep the original assets for client navigation and other routes.
export async function packWorkbench(page, dir = "out") {
  const scriptPattern = /<script src="(\/_next\/static\/chunks\/[^"]+\.js)"[^>]*><\/script>/g;
  const scripts = [...page.matchAll(scriptPattern)].filter(([, path]) => !path.includes("/polyfills-"));
  const runtime = scripts.pop();
  const preload = /<link rel="preload" as="script" fetchPriority="low" href="(\/_next\/static\/chunks\/webpack-[a-f0-9]+\.js)"\/>/;
  const chunks = [];
  if (!runtime || page.match(preload)?.[1] !== runtime[1] || !runtime[0].includes('id="_R_"') ||
      !scripts.some(([, path]) => path.includes("/app/app/page-"))) {
    throw Error("Unrecognized workbench script order");
  }
  for (const [tag, path] of scripts) {
    if (!/^\/_next\/static\/chunks\/(?:app\/(?:app\/)?)?[\w.-]+-[a-f0-9]+\.js$/.test(path) ||
        tag !== '<script src="' + path + '" async=""></script>' || path.includes("mark-encoders")) {
      throw Error("Unexpected workbench script: " + path);
    }
    const source = await readFile(join(dir, path.slice(1)), "utf8");
    if (!/^(?:"use strict";)?\(self\.webpackChunk_N_E=self\.webpackChunk_N_E\|\|\[\]\)\.push\(\[\[[0-9,]+\],/.test(source)) {
      throw Error("Unrecognized webpack registration: " + path);
    }
    // Preserve each chunk's own strict-mode directive. The runtime drains
    // all registrations together, so RSC never races a half-loaded entry.
    chunks.push("(()=>{" + source + "\n})();");
    page = page.replace(tag, "");
  }
  // React and Next are shared by many releases. Cache their registrations
  // independently from the order workflow, with no serial fetch waterfall.
  if (chunks.length < 3 || !chunks[0].includes("react.dev/") ||
      !chunks[1].includes("nextjs.org/") || !chunks[1].includes("react.dev/")) {
    throw Error("Review workbench framework boundary");
  }
  const framework = chunks.splice(0, 2);
  framework.push("self.__cargoFrameworkReady=true;self.dispatchEvent(new Event('cargo-framework'));");
  const runtimeSource = await readFile(join(dir, runtime[1].slice(1)), "utf8");
  // Only run the webpack loader once every initial module has registered.
  // The browser may finish either asset first or recover one of them later.
  chunks.push("(()=>{const start=()=>{\n" + runtimeSource + "\n};" +
    "if(self.__cargoFrameworkReady)start();else self.addEventListener('cargo-framework',start,{once:true})})();");
  async function emit(name, parts) {
    // A user can retry a stalled script without leaving the file picker.
    // The original stream may still finish first or last. Never register
    // its modules twice or initialize a second React tree.
    const registered = "self.__cargoRegistered_" + name;
    const source = "(()=>{if(" + registered + ")return;" + registered + "=true;\n" +
      parts.join("\n") + "\n})();";
    const hash = createHash("sha256").update(source).digest("hex").slice(0, 24);
    const url = "/_next/static/chunks/workbench-" + name + "-" + hash + ".js";
    await writeFile(join(dir,url.slice(1)), source);
    console.log("[workbench]", name, url, Buffer.byteLength(source));
    return url;
  }
  const entry = await emit("main",chunks);
  const vendor = await emit("vendor",framework);
  const hints = [entry,vendor].map(href =>
    '<link rel="preload" as="script" fetchPriority="high" href="' + href + '"/>').join("");
  page = page.replace(preload, hints)
    .replace(runtime[0], '<script src="' + vendor + '" async="" fetchpriority="high"></script>' +
      runtime[0].replace(runtime[1], entry).replace(' async=""', ' async="" fetchpriority="high"'));

  // Resolve only real hashed assets at build time. Storage cannot supply a URL.
  const locales = {};
  for (const file of await readdir(join(dir, "_next/static/chunks"))) {
    const code = /^locale-(common|[a-z]{2}(?:-[A-Z]{2})?)[.-][a-f0-9]+\.js$/.exec(file)?.[1];
    if (code) locales[code] = "/_next/static/chunks/" + file;
  }
  if (Object.keys(locales).length !== 12 || locales.common) throw Error("Unexpected workbench locale bundles");
  const bootstrap = "<script>(" + scheduleWorkbench.toString() + ")(" +
    JSON.stringify(entry) + "," + JSON.stringify(locales) + "," + JSON.stringify(vendor) + ");</script>";
  return page.replace("</head>", () => bootstrap + "</head>").replace(
    /<link rel="stylesheet" href="(\/_next\/static\/css\/[a-f0-9]+\.css)" data-precedence="next"\/>/g,
    '<link rel="preload" as="style" href="$1" data-precedence="next" data-cargo-style=""/><noscript>$&</noscript>',
  );
}

// Serialized into /app only. At most one automatic recovery per asset.
export function scheduleWorkbench(entry, locales, vendor) {
  const pending = new Set([entry,vendor].filter(Boolean));
  // A cached script can finish before the element load event reaches this
  // listener. The packed scripts publish these flags before any startup
  // callbacks, so a dictionary retry cannot duplicate a registered bundle.
  const registered = asset => asset === entry ? window.__cargoRegistered_main : window.__cargoRegistered_vendor;
  // Element load events reach document during capture, but not window.
  const scriptEvents = window.document ?? window;
  const budget = 12000;
  function canRetry() {
    const net = navigator.connection;
    if (!navigator.onLine || net?.saveData || ["slow-2g", "2g"].includes(net?.effectiveType)) return false;
    // At 0.75 Mbps the ~800 kB startup already needs 8.5s of body
    // transfer alone. A competing copy often pushes a healthy transfer
    // past 25s. Check the current estimate, not the one at navigation.
    if (net?.downlink > 0 && net.downlink <= 0.75) return false;

    // An effectiveType of 4g can be stale. Measure the compressed body
    // of completed startup assets, excluding TTFB, cache hits and tiny
    // responses. Four concurrent streams can split 0.75 Mbps to about
    // 0.19 Mbps each. A fast sibling is evidence of an isolated stall.
    let slow = false;
    for (const row of window.performance?.getEntriesByType?.("resource") ?? []) {
      if (!(row.transferSize > 0 && row.responseStart > 0)) continue;
      const bytes = row.encodedBodySize || row.transferSize;
      const ms = row.responseEnd - row.responseStart;
      if (bytes < 16384 || !(ms > 0)) continue;
      const origin = location.origin;
      if (row.name !== origin + entry && row.name !== origin + vendor &&
          !row.name.startsWith(origin + "/_next/static/css/") &&
          !row.name.startsWith(origin + "/_next/static/chunks/locale-")) continue;
      if (bytes * 8 >= 200 * ms) return true;
      slow = true;
    }
    return !slow;
  }
  let timeout;
  function settle(asset) {
    pending.delete(asset);
    if (pending.size) return;
    scriptEvents.removeEventListener("error", onScript, true);
    scriptEvents.removeEventListener("load", onScript, true);
    if (timeout !== undefined) clearTimeout(timeout);
    delete window.__cargoRecoverScripts;
  }
  function onScript(event) {
    const script = event.target;
    if (!(script instanceof HTMLScriptElement)) return;
    const asset = [...pending].find(path => script.src === location.origin + path);
    if (!asset) return;
    if (event.type === "load") settle(asset);
    else recover(asset);
  }
  function recover(asset) {
    settle(asset);
    if (registered(asset)) return;
    const gate = document.getElementById("cargo-workbench-locale-gate");
    let count = 0;
    const request = (done, failed) => {
      if (registered(asset)) return done?.();
      const retry = document.createElement("script");
      retry.async = true;
      retry.fetchPriority = "high";
      retry.src = asset + "?retry=" + ++count;
      retry.onload = done;
      retry.onerror = () => { retry.remove(); failed(); };
      document.head.appendChild(retry);
    };
    if (gate?.retryStartupAsset) gate.retryStartupAsset(request);
    else request(null, () => gate?.setAttribute("data-slow", ""));
  }
  scriptEvents.addEventListener("error", onScript, true);
  scriptEvents.addEventListener("load", onScript, true);
  // Move only still-pending scripts to the gate's single-flight recovery
  // on explicit retry. The load of one script must not hide the other.
  window.__cargoRecoverScripts = event => {
    for (const asset of [...pending]) {
      if (!registered(asset)) event.preventDefault();
      recover(asset);
    }
  };
  // An interrupted response may not fire an error. The first successful
  // copy wins. The gate suppresses parallel manual/online recovery and
  // late arrivals see the registration guard in the immutable script.
  function retryPending() {
    if (pending.size && canRetry())
      for (const asset of [...pending]) recover(asset);
  }
  function slowSharedLink() {
    // Consumed HTTP preloads can report zero transferSize even when the
    // encoded body streamed for seconds. A fast stylesheet cannot rule
    // out contention between the two much larger startup scripts.
    for (const row of window.performance?.getEntriesByType?.("resource") ?? []) {
      if (row.name !== location.origin + vendor && row.name !== location.origin + entry) continue;
      const ms = row.responseEnd - row.responseStart;
      const bytes = row.encodedBodySize || row.transferSize;
      if (row.responseStart > 0 && (row.transferSize > 0 || row.requestStart > 0) &&
          ms >= 3000 && bytes >= 16384 && bytes * 8 < 350 * ms) return true;
    }
    return false;
  }
  if (vendor) timeout = setTimeout(() => {
    // Without Network Information (notably Firefox), a fast CSS response
    // can be the only completed sample while the two scripts share a slow
    // connection. Give those original requests one more window to finish.
    // Also wait once when one dependency has already shown a slow body.
    // Explicit retries and errors are unaffected. settle() cancels either timer.
    if ((pending.size > 1 && !navigator.connection && !registered(entry) && !registered(vendor)) ||
        slowSharedLink()) {
      timeout = setTimeout(retryPending, 8000);
      return;
    }
    retryPending();
  },budget);
  try {
    const language = localStorage.getItem("cargo-fit-language");
    // The saved dictionary is required on every connection, even when
    // high latency makes a fast link appear to be 2G. Respect data saver.
    if (language && Object.hasOwn(locales, language) && !navigator.connection?.saveData) {
      // Register the saved chunk in webpack's queue. With cache disabled
      // Firefox can transfer a link preload *and* the later import in full.
      // An in-flight script with this exact src is reused by webpack. If
      // it finishes first, the runtime drains the queue on startup.
      const chunk = document.createElement("script");
      chunk.async = true;
      chunk.fetchPriority = "high";
      chunk.src = locales[language];
      // The runtime can reuse an in-flight script, but webpack otherwise waits
      // two minutes for an unresponsive stream. Include the time already
      // spent waiting for this chunk while the application was loading.
      // Either script can register the same immutable chunk. Never start a
      // second automatic recovery, or reload a document holding a chosen file.
      const requestedAt = window.performance?.now() ?? 0;
      window.__cargoWatchLocale = (code,ready) => {
        if (code !== language || !chunk.isConnected) return;
        delete window.__cargoWatchLocale;
        const gate = document.getElementById("cargo-workbench-locale-gate");
        if (!gate?.hasAttribute("data-pending")) return;
        let retry,attempt=0,settled=false;
        const active = () => !settled && chunk.isConnected && gate.hasAttribute("data-pending");
        // Allow an in-flight response to finish even when the entry itself
        // took longer than the deadline. Never retry before the runtime.
        const elapsed = Math.max(0, (window.performance?.now() ?? 0) - requestedAt);
        const timeout = setTimeout(() => {
          if (!attempt && canRetry()) recover();
        },Math.max(5000,budget-elapsed));
        function recover(event) {
          if (!active()) return;
          event?.preventDefault();
          if (retry) return;
          retry = document.createElement("script");
          retry.async = true;
          retry.fetchPriority = "high";
          retry.src = locales[language] + "?dictionary-retry=" + ++attempt;
          retry.onload = () => retry.remove();
          retry.onerror = () => {
            retry.remove();
            retry = undefined;
            if (active()) gate.dispatchEvent(new Event("cargofit-startup-failed"));
          };
          document.head.appendChild(retry);
        }
        function stop() {
          settled = true;
          clearTimeout(timeout);
          gate.removeEventListener("cargofit-retry",recover);
          window.removeEventListener("online",recover);
        }
        gate.addEventListener("cargofit-retry",recover);
        window.addEventListener("online",recover);
        ready.then(stop,stop);
        gate.dispatchEvent(new Event("cargofit-language-wait"));
      };
      chunk.onerror = () => {
        delete window.__cargoWatchLocale;
        window.__cargoLocaleFailed = language;
        chunk.remove();
      };
      chunk.onload = () => { delete window.__cargoWatchLocale; chunk.remove(); };
      document.head.appendChild(chunk);
    }
  } catch { /* Storage may be unavailable. Normal import() still works. */ }
}

// Pages does not infer a Link header from a preload with fetchPriority.
// Advertise the immutable entry and its required styles at /app. Keep the HTML preload
// for hosts that do not support Early Hints, and let the browser choose the
// saved locale locally. Never send all language packs as preload hints.
export function workbenchPreloadHeaders(html, headers) {
  const entries = [...html.matchAll(/<script src="(\/_next\/static\/chunks\/workbench-main-[0-9a-f]{24}\.js)"/g)];
  if (entries.length !== 1 || !html.includes('fetchPriority="high" href="' + entries[0][1] + '"')) {
    throw Error("Missing or ambiguous workbench entry for preload");
  }
  const path = entries[0][1];
  if (/workbench-(?:main|vendor)-/.test(headers)) throw Error("Stale workbench preload");
  // The input gate waits for the stylesheet as well as the JS entry.
  // Let the browser discover both from the response, even when the HTML
  // body arrives slowly. Never promote a link from a different document.
  const links = ["<" + path + ">; rel=preload; as=script"];
  const vendors = [...html.matchAll(/<script src="(\/_next\/static\/chunks\/workbench-vendor-[0-9a-f]{24}\.js)"/g)];
  if (vendors.length !== 1 || !html.includes('fetchPriority="high" href="' + vendors[0][1] + '"'))
    throw Error("Missing or ambiguous workbench framework");
  links.push("<" + vendors[0][1] + ">; rel=preload; as=script");
  const styles = new Set();
  for (const [, href] of html.matchAll(/<link rel="preload" as="style" href="([^"]+)" data-precedence="next" data-cargo-style=""\/>/g)) {
    if (!/^\/_next\/static\/css\/[a-f0-9]+\.css$/.test(href)) throw Error("Unexpected workbench stylesheet");
    styles.add(href);
  }
  for (const href of styles) links.push("<" + href + ">; rel=preload; as=style");
  return headers.trimEnd() + "\n\n/app\n  Link: " + links.join(", ") + "\n";
}
