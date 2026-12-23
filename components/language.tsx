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
function activate(language: Language, persist: boolean) {
  const token = ++selection;
  const commit = () => {
    if (token !== selection) return;
    initialLocaleReady = true;
    current = language;
    applyHtmlLang(language);
    if (persist) {
      try { localStorage.setItem("cargo-fit-language", language); } catch {}
    }
    notify();
  };
  const pending = typeof window === "undefined" ? undefined : prepareUiLanguage(language);
  if (!pending) commit();
  else void pending.then(commit, () => {
    // Leave the working locale intact. A failed chunk must remain retryable.
    if (token === selection) {
      initialLocaleReady = true;
      applyHtmlLang(current);
      notify();
    }
  });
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
  useEffect(() => {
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
  }, [language, pathname]);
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
