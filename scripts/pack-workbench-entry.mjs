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
  chunks.push(await readFile(join(dir, runtime[1].slice(1)), "utf8"));
  const source = chunks.join("\n");
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 24);
  const entry = "/_next/static/chunks/workbench-main-" + hash + ".js";
  await writeFile(join(dir, entry.slice(1)), source);
  console.log("[workbench]", chunks.length, "scripts ->", entry, Buffer.byteLength(source));
  page = page.replace(preload, '<link rel="preload" as="script" fetchPriority="high" href="' + entry + '"/>')
    .replace(runtime[0], runtime[0].replace(runtime[1], entry).replace(' async=""', ' async="" fetchpriority="high"'));

  // Resolve only real hashed assets at build time. Storage cannot supply a URL.
  const locales = {};
  for (const file of await readdir(join(dir, "_next/static/chunks"))) {
    const code = /^locale-(common|[a-z]{2}(?:-[A-Z]{2})?)[.-][a-f0-9]+\.js$/.exec(file)?.[1];
    if (code) locales[code] = "/_next/static/chunks/" + file;
  }
  if (Object.keys(locales).length !== 12 || locales.common) throw Error("Unexpected workbench locale bundles");
  const bootstrap = "<script>(" + scheduleWorkbench.toString() + ")(" +
    JSON.stringify(entry) + "," + JSON.stringify(locales) + ");</script>";
  return page.replace("</head>", () => bootstrap + "</head>").replace(
    /<link rel="stylesheet" href="(\/_next\/static\/css\/[a-f0-9]+\.css)" data-precedence="next"\/>/g,
    '<link rel="preload" as="style" href="$1" data-precedence="next" data-cargo-style=""/><noscript>$&</noscript>',
  );
}

// Serialized into /app only. A slow HTTP/2 stream is not a failed download.
// Never race it with another copy. Retry once after an actual network error.
export function scheduleWorkbench(entry, locales) {
  function onError(event) {
    const script = event.target;
    if (!(script instanceof HTMLScriptElement) || script.src !== location.origin + entry) return;
    window.removeEventListener("error", onError, true);
    const gate = document.getElementById("cargo-workbench-locale-gate");
    let count = 0;
    const request = (done, failed) => {
      const retry = document.createElement("script");
      retry.async = true;
      retry.fetchPriority = "high";
      retry.src = entry + "?retry=" + ++count;
      retry.onload = done;
      retry.onerror = () => { retry.remove(); failed(); };
      document.head.appendChild(retry);
    };
    if (gate?.retryStartupAsset) gate.retryStartupAsset(request);
    else request(null, () => gate?.setAttribute("data-slow", ""));
  }
  window.addEventListener("error", onError, true);
  window.addEventListener("load", () => window.removeEventListener("error", onError, true), { once: true });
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
      chunk.onerror = () => {
        window.__cargoLocaleFailed = language;
        chunk.remove();
      };
      chunk.onload = () => chunk.remove();
      document.head.appendChild(chunk);
    }
  } catch { /* Storage may be unavailable. Normal import() still works. */ }
}

// Pages does not infer a Link header from a preload with fetchPriority.
// Advertise only the current immutable entry at /app. Keep the HTML preload
// for hosts that do not support Early Hints, and let the browser choose the
// saved locale locally. Never send all language packs as preload hints.
export function workbenchPreloadHeaders(html, headers) {
  const entries = [...html.matchAll(/<script src="(\/_next\/static\/chunks\/workbench-main-[0-9a-f]{24}\.js)"/g)];
  if (entries.length !== 1 || !html.includes('fetchPriority="high" href="' + entries[0][1] + '"')) {
    throw Error("Missing or ambiguous workbench entry for preload");
  }
  const path = entries[0][1];
  if (headers.includes("workbench-main-")) throw Error("Stale workbench preload");
  return headers.trimEnd() + '\n\n/app\n  Link: <' + path + '>; rel=preload; as=script\n';
}
