import { startupRecovery, workbenchStartupCopy } from "../lib/packing/startup-copy";
import { SUPPORTED_LANGUAGES } from "../lib/packing/ui-registry";
import { PUBLIC_SITE_COPY } from "./public-site-copy";

const id = "cargo-public-locale-gate";
const labels = Object.fromEntries(SUPPORTED_LANGUAGES.map(({code,title,htmlLang,dir})=>
  [code, [title, PUBLIC_SITE_COPY[code].open, workbenchStartupCopy[code][1], htmlLang, dir, ...startupRecovery[code].slice(0,2)]]));

// A static export has no access to browser preferences. Only cover the
// initial Chinese HTML when a different saved language needs to hydrate.
// The workbench owns a separate, file-aware startup screen.
const bootstrap = `(() => {
  try {
    if (/^\\/app(?:\\.html)?\\/?$/.test(location.pathname)) return;
    const saved = localStorage.getItem("cargo-fit-language");
    const labels = ${JSON.stringify(labels).replaceAll("<","\\u003c")};
    if (!saved || saved === "zh" || !Object.hasOwn(labels,saved)) return;
    const host = document.getElementById("${id}");
    if (!host || host.shadowRoot) return;
    const [title, enter, reload, lang, dir, retryHere, refreshLabel] = labels[saved];
    const panel = host.attachShadow({mode:"open"});
    const css = document.createElement("style");
    css.textContent = "strong{font:700 1.2rem/1.5 system-ui}a{display:inline-block;font:600 .95rem/1.45 system-ui;color:inherit;padding:.65rem 1rem;border-radius:.5rem}a.primary{background:#0f766e;color:#fff;text-decoration:none}a:focus-visible{outline:3px solid #0284c7;outline-offset:4px}:host(:not([data-slow])) a.retry{visibility:hidden}";
    const heading = document.createElement("strong");
    heading.textContent = title + "…";
    heading.setAttribute("role","status");
    const launch = document.createElement("a");
    launch.className = "primary";
    launch.href = "/app";
    launch.textContent = enter;
    const retry = document.createElement("a");
    retry.className="retry";
    retry.href=location.href;
    retry.textContent=reload;
    retry.onclick=(event)=>{
      event.preventDefault();
      if(host.dispatchEvent(new Event("cargofit-retry",{cancelable:true}))) location.reload();
    };
    const refresh = document.createElement("button");
    refresh.type = "button";
    refresh.hidden = true;
    refresh.dataset.testid = "public-startup-refresh";
    refresh.textContent = refreshLabel;
    refresh.style.cssText = "font:inherit;color:inherit;padding:.65rem 1rem;cursor:pointer;background:transparent;border:1px solid currentColor;border-radius:.45rem";
    refresh.onclick = () => location.reload();
    host.addEventListener("cargofit-startup-failed", () => {
      retry.textContent = retryHere;
      refresh.hidden = false;
    }, {once:true});
    panel.append(css, heading, launch, retry, refresh);
    document.title = title;
    host.lang = lang;
    host.dir = dir;
    host.setAttribute("data-pending","");
    // Route metadata may replace this title before the saved language is
    // available. After hydration AppLanguageTitle owns the localized title.
    const titleGuard = new MutationObserver(() => {
      if (!host.hasAttribute("data-pending")) titleGuard.disconnect();
      else if (document.title !== title) document.title = title;
    });
    titleGuard.observe(document.head, {subtree:true, childList:true, characterData:true});
    titleGuard.observe(host, {attributes:true, attributeFilter:["data-pending"]});
    setTimeout(()=>{if (host.hasAttribute("data-pending")) host.setAttribute("data-slow","");},8000);
  } catch {}
})();`;

const style = `
#${id}{display:none}
#${id}[data-pending]{
  display:grid;position:fixed;inset:0;z-index:1000;place-content:center;place-content:safe center;overflow:auto;
  justify-items:center;gap:1rem;padding:1rem;text-align:center;
  overflow-wrap:anywhere;color:var(--text-primary,#0f172a);background:var(--bg-canvas,#f8fafc)
}
#${id}[data-pending] ~ *{visibility:hidden!important}
`;

export function PublicLocaleGate() {
  return <>
    <style>{style}</style>
    <div id={id} suppressHydrationWarning />
    <script dangerouslySetInnerHTML={{__html:bootstrap}}/>
  </>;
}
