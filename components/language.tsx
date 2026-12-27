"use client";
import { displayPallet } from "../lib/packing/display-examples";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { prepareUiLanguage } from "../lib/packing/ui-supplement";
import { PUBLIC_SITE_COPY } from "./public-site-copy";
import {
  getLanguageMeta,
  interpolateUi,
  isUiLanguage,
  SUPPORTED_LANGUAGES,
  translateDiagnostic,
  translateUi,
  type UiLanguage,
} from "../lib/packing/translate-ui";

export { SUPPORTED_LANGUAGES, type UiLanguage };
type Language = UiLanguage;
const listeners = new Set<() => void>();
let current: Language = "zh";
let initialized = false;
let initialLocaleReady = false;
const notify = () => listeners.forEach(fn => fn());

function applyHtmlLang(language: Language) {
  if (typeof document !== "undefined" && document.documentElement) {
    const meta = getLanguageMeta(language);
    document.documentElement.lang = meta.htmlLang;
    document.documentElement.dir = meta.dir;
  }
}

// Commit the language, selection, persistence and layout direction together.
// If two lazy imports resolve out of order, only the most recent choice wins.
let selection = 0;
let recovery: AbortController | undefined;
function activate(language: Language, persist: boolean) {
  const token = ++selection;
  recovery?.abort();
  recovery = undefined;
  const commit = () => {
    if (token !== selection) return;
    recovery?.abort();
    recovery = undefined;
    initialLocaleReady = true;
    current = language;
    applyHtmlLang(language);
    if (persist) {
      try { localStorage.setItem("cargo-fit-language", language); } catch {}
    }
    notify();
  };
  const load = (retry: boolean) => {
    if (token !== selection) return;
    const pending = typeof window === "undefined" ? undefined : prepareUiLanguage(language);
    if (!pending) return commit();
    if (!initialLocaleReady) {
      (window as Window & {__cargoWatchLocale?:(code:Language,ready:Promise<void>)=>void})
        .__cargoWatchLocale?.(language,pending);
    }
    // A panel may have opened while this language was in flight. Recheck
    // its dictionary before committing the new language to the whole tree.
    void pending.then(() => load(retry), () => {
      if (token !== selection) return;
      const gate = document.querySelector("#cargo-workbench-locale-gate[data-pending], #cargo-public-locale-gate[data-pending]");
      if (!initialLocaleReady && gate?.hasAttribute("data-pending")) {
        // Never expose the default language instead of the saved one. Only
        // retry after a failed import, not while a slow download is active.
        if (retry && navigator.onLine) {
          window.setTimeout(() => load(false), 350);
          return;
        }
        gate.setAttribute("data-slow", "");
        gate.dispatchEvent(new Event("cargofit-startup-failed"));
        // Keep the file chosen before hydration, including on a double click.
        recovery?.abort();
        recovery = new AbortController();
        const options = { signal: recovery.signal };
        let retrying = false;
        const again = (event: Event) => {
          if (token !== selection) return;
          event.preventDefault();
          if (retrying) return;
          retrying = true;
          load(false);
        };
        gate.addEventListener("cargofit-retry", again, options);
        window.addEventListener("online", again, options);
        return;
      }
      // A later failed switch leaves the working language and storage intact.
      initialLocaleReady = true;
      applyHtmlLang(current);
      notify();
    });
  };
  // The saved locale may already have failed before the runtime was
  // available. In that case this import is the single automatic retry.
  const early = typeof window !== "undefined" &&
    (window as Window & {__cargoLocaleFailed?: string}).__cargoLocaleFailed === language;
  load(!early);
}

function initialize() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  let saved: string | null = null;
  try { saved = localStorage.getItem("cargo-fit-language"); } catch {}
  activate(isUiLanguage(saved) ? saved : "zh", false);
  window.addEventListener("storage", e => {
    if (e.key === "cargo-fit-language") activate(isUiLanguage(e.newValue) ? e.newValue : "zh", false);
  });
}

export function getAppLanguage(): Language { return current; }
export function setAppLanguage(language: Language) {
  initialize();
  activate(isUiLanguage(language) ? language : "zh", true);
}
const subscribe = (fn: () => void) => { listeners.add(fn); initialize(); return () => { listeners.delete(fn); }; };
export const useLanguage = () => useSyncExternalStore(subscribe, getAppLanguage, () => "zh" as Language);
// Server-rendered controls cannot process input yet. A stored lazy locale may
// still be loading on the first client render. Later switches stay interactive.
export const useInitialLocaleReady = () => useSyncExternalStore(subscribe, () => initialLocaleReady, () => false);
export function AppLanguageTitle() {
  const language = useLanguage();
  const pathname = usePathname();
  const ready = useInitialLocaleReady();
  useEffect(() => {
    const gate = document.querySelector("#cargo-public-locale-gate[data-pending]");
    if (!ready && (gate || document.getElementById("cargo-workbench-locale-gate")?.hasAttribute("data-pending"))) return;
    if (gate) {
      // This effect runs after the localized tree commits. The public shell
      // is only mounted once, before initial hydration.
      gate.removeAttribute("data-pending");
      gate.shadowRoot?.replaceChildren();
    }
    const site = PUBLIC_SITE_COPY[language];
    const publicTitles: Record<string, string> = {
      "/benchmarks": site.benchmarks, "/cases": site.cases, "/help": site.help, "/crew": site.crew,
      "/integrations": site.integrations, "/pricing": site.pricing, "/tools": site.tools,
    };
    const route = pathname.replace(/\/$/, "") || "/";
    const toolPage = route.startsWith("/tools/");
    if (!toolPage && !Object.hasOwn(publicTitles, route) && !["/", "/app", "/landing"].includes(route)) return;
    const sync = () => {
      const section = toolPage ? document.querySelector(".public-tool-page h1")?.textContent?.trim() || site.tools : publicTitles[route];
      const title = section ? `${section} · CargoFit` : getLanguageMeta(getAppLanguage()).title;
      if (document.title !== title) document.title = title;
    };
    sync();
    // Use Next's existing title rather than adding a second one during hydration.
    const observer = new MutationObserver(records => {
      if (records.some(record => {
        const element = record.target instanceof Element ? record.target : record.target.parentElement;
        return element?.tagName === "TITLE" ||
          [...record.addedNodes].some(node => node instanceof Element && node.tagName === "TITLE");
      })) sync();
    });
    observer.observe(document.head, {subtree:true, childList:true, characterData:true});
    return () => observer.disconnect();
  }, [language, pathname, ready]);
  return null;
}
export function catalogName(p: {name:string; presetId:string}) {
  return displayPallet(p,current);
}
export function tr(value: string, english?: string, slots?: readonly unknown[]) {
  const label = translateUi(value, current, english);
  return slots ? label.replace(/\{(\d+)\}/g, (s, i: string) =>
    Number(i) < slots.length ? String(slots[Number(i)] ?? "") : s) : label;
}
export function tt(strings: TemplateStringsArray, ...values: unknown[]) { return interpolateUi(strings, values, current); }
export function trText(value: string) { return translateDiagnostic(value, current); }
export function trNode<T>(value: T): T | string { return typeof value === "string" ? tr(value) : value; }
