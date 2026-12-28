import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Serialized into static public pages. A handled same-tab client transition
// already needs the page chunk. Fetch it in parallel with the route payload.
// A native navigation uses the separate combined document entry instead.
export function warmOnWorkbenchClick(src, dependencies = []) {
  if (!/^\/_next\/static\/chunks\/app\/app\/page-[a-f0-9]+\.js$/.test(src)) return;
  const url = location.origin + src;
  const routes = [url, ...dependencies
    .filter(path => /^\/_next\/static\/chunks\/[\w.]+-[a-f0-9]+\.js$/.test(path))
    .map(path => location.origin + path)];
  let warmed = false;
  window.addEventListener("click", event => {
    if (!event.isTrusted || !event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target?.closest?.("a[href]");
    if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self") ||
        link.origin !== location.origin || !/^\/app\/?$/.test(link.pathname)) return;
    const target = link.href, previous = location.href;
    if (target === previous) return;

    // A failed SPA chunk can leave Next's error screen at /app. The static
    // /app document has its own self-contained entry. Use it once, only
    // after this exact client navigation commits, never after another click.
    const controller = new AbortController();
    const {signal} = controller;
    const pending = new Set(routes);
    let check;
    const expiry = setTimeout(stop, 60000);
    function stop() {
      controller.abort();
      clearTimeout(expiry);
      clearTimeout(check);
    }
    function recover() {
      if (signal.aborted) return;
      if (location.href === previous) {
        check = setTimeout(recover, 100);
        return;
      }
      stop();
      if (location.href === target) location.replace(target);
    }
    const watch = {signal, capture: true};
    for (const type of ["pagehide", "popstate", "hashchange", "click"]) {
      window.addEventListener(type, stop, watch);
    }
    window.addEventListener("error", e => {
      const element = e.target;
      // Firefox can cancel a speculative preload when the route consumes
      // the response. Only failure of the executing script requires recovery.
      if (!check && e.isTrusted !== false && element instanceof HTMLScriptElement && pending.has(element.src)) recover();
    }, watch);
    window.addEventListener("load", e => {
      if (e.target instanceof HTMLScriptElement && pending.delete(e.target.src) && !pending.size) stop();
    }, watch);
    const net = navigator.connection;
    if (warmed || net?.saveData || ["slow-2g", "2g"].includes(net?.effectiveType) ||
        [...document.scripts].some(s => s.src === url)) return;
    warmed = true;
    const preload = document.createElement("link");
    preload.rel = "preload";
    preload.as = "script";
    preload.href = src;
    document.head.appendChild(preload);
  }, { passive: true });
}

// Restrict navigation recovery to the exact webpack registrations for
// this route. An optional editor or a different page must not cause a reload.
export function workbenchRouteDependencies(payload, src, workbench) {
  const files = new Set();
  for (const line of payload.split(/\r?\n/)) {
    if (!/^[a-f\d]+:I\[/.test(line) || !line.includes(src.slice("/_next/".length))) continue;
    const [, assets] = JSON.parse(line.slice(line.indexOf("[")));
    if (!Array.isArray(assets) || !assets.includes(src.slice("/_next/".length))) continue;
    for (const file of assets) {
      if (!/^static\/chunks\/[\w.]+-[a-f0-9]+\.js$/.test(file)) continue;
      const path = "/_next/" + file;
      if (workbench.includes('<script src="' + path + '"')) files.add(path);
    }
  }
  return [...files];
}

// Public pages need both packs, while /app only needs the base language.
// Fetch them together so moving site text off the workbench doesn't add a
// second network round trip for customers who use the public tools first.
export function preloadPublicLanguage(packs) {
  try {
    const language = localStorage.getItem("cargo-fit-language");
    if (!Object.hasOwn(packs,language)) return;
    for (const href of packs[language]) {
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "script";
      link.href = href;
      document.head.appendChild(link);
    }
  } catch {}
}

export async function warmWorkbenchNavigation(workbench, dir = "out") {
  const src = /<script src="(\/_next\/static\/chunks\/app\/app\/page-[a-f0-9]+\.js)"/.exec(workbench)?.[1];
  if (!src) return;
  const payload = await readFile(join(dir, "app.txt"), "utf8");
  const dependencies = workbenchRouteDependencies(payload, src, workbench);
  const packs = Object.create(null);
  for (const name of await readdir(join(dir,"_next/static/chunks"))) {
    const match = /^(locale|dict-site)-([a-z]{2}(?:-[A-Z]{2})?)\.[a-f0-9]+\.js$/.exec(name);
    if (match) (packs[match[2]] ??= []).push("/_next/static/chunks/"+name);
  }
  if (Object.keys(packs).length !== 12 || Object.values(packs).some(paths => paths.length !== 2))
    throw Error("Missing public language pair");
  const localeHint = '<script data-cargo-public-language>(' + preloadPublicLanguage.toString() +
    ')(' + JSON.stringify(packs) + ');</script>';
  for (const file of await readdir(dir)) {
    if (!file.endsWith(".html") || file === "app.html") continue;
    const path = join(dir, file);
    const html = await readFile(path, "utf8");
    if (!/<a\b[^>]*\bhref="\/app(?:[?"#/])/.test(html) || html.includes("data-cargo-navigation")) continue;
    const required = dependencies.filter(file => !html.includes('<script src="' + file + '"'));
    const tag = '<script data-cargo-navigation>(' + warmOnWorkbenchClick.toString() + ')(' +
      JSON.stringify(src) + ',' + JSON.stringify(required) + ');</script>';
    const next = html.replace("</head>", () => localeHint + tag + "</head>");
    if (next !== html) await writeFile(path, next);
  }
}
