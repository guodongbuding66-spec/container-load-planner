import { startupRecovery, workbenchStartupCopy as copies } from "../lib/packing/startup-copy";
import { taskCopy } from "../lib/packing/workbench-task-copy";
import { SUPPORTED_LANGUAGES } from "../lib/packing/ui-registry";

const id = "cargo-workbench-locale-gate";
const style = `
#${id} { display: none; }
#${id}[data-pending] {
  position: fixed;
  inset: 0;
  z-index: 25;
  display: grid;
  place-content: center;
  place-content: safe center;
  overflow: auto;
  justify-items: center;
  gap: .875rem;
  padding: 1rem;
  text-align: center;
  background: var(--bg-canvas, #f8fafc);
  color: var(--text-primary, #0f172a);
  overflow-wrap: anywhere;
}
#${id}[data-pending] ~ main.cargo-workbench {
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
}
`;
const noticeStyle = `
section { width:min(29rem,calc(100vw - 2rem)); max-width:100%; display:grid; grid-template-columns:minmax(0,1fr); gap:1rem; justify-items:start; text-align:start; }
strong { font-size:1.3rem; font-weight:700; }
.select { position:relative;display:inline-flex;align-items:center;box-sizing:border-box;background:#0f766e; color:white; border:none; border-radius:.5rem; padding:.8rem 1rem; min-height:44px; font:inherit; font-weight:600; cursor:pointer; }
input {position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;}
.select:focus-within,a:focus-visible { outline:3px solid #0284c7; outline-offset:4px; }
small,p { font-size:.875rem; margin:0; line-height:1.55; }
p { font-variant-numeric:tabular-nums; }
a { visibility: hidden; color: inherit; }
button { color:inherit; cursor:pointer; padding:.65rem 1rem; background:transparent; border:1px solid currentColor; border-radius:.45rem; font:inherit; }
:host([data-slow]) a { visibility: visible; }
`;
const titles = Object.fromEntries(SUPPORTED_LANGUAGES.map(({code,title})=>[code,title]));
const intake = Object.fromEntries(SUPPORTED_LANGUAGES.map(({code})=>{
  const words=taskCopy(code);
  return [code,[words("quick"),words("hint")]];
}));
const bootstrap = `(() => {
  try {
    let saved;
    try { saved = localStorage.getItem("cargo-fit-language"); } catch {}
    const titles = ${JSON.stringify(titles)};
    const language = saved && Object.prototype.hasOwnProperty.call(titles, saved) ? saved : "zh";
    // The static browser title is neutral until a supported saved language is read.
    document.title = titles[language];
    const copy = ${JSON.stringify(copies)};
    const gate = document.getElementById(${JSON.stringify(id)});
    if (!gate || !Object.prototype.hasOwnProperty.call(copy, language)) return;
    // React hydrates the empty light DOM. The parser-time notice has its
    // own tree so text for the saved language can appear before hydration.
    const notice = gate.shadowRoot || gate.attachShadow({ mode: "open" });
    const css = document.createElement("style");
    css.textContent = ${JSON.stringify(noticeStyle)};
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = copy[language][0];
    const reload = document.createElement("a");
    reload.textContent = copy[language][1];
    reload.href = location.href;
    const [retryHere,refreshLabel,reselect] = ${JSON.stringify(startupRecovery)}[language];
    const refresh = document.createElement("button");
    refresh.type = "button";
    refresh.hidden = true;
    refresh.dataset.testid = "startup-refresh";
    refresh.textContent = refreshLabel;
    function fullReload() {
      if (!gate.intakeFile || window.confirm(reselect)) location.reload();
    }
    refresh.onclick = fullReload;
    // A cached document may refer to retired hashed assets. Keep the
    // in-place retry first and offer a fresh document after a real failure.
    gate.addEventListener("cargofit-startup-failed", () => {
      reload.textContent = retryHere;
      refresh.hidden = false;
    }, {once:true});
    gate.addEventListener("cargofit-language-wait", () => {
      reload.textContent = retryHere;
      setTimeout(() => {
        if (gate.hasAttribute("data-pending")) refresh.hidden = false;
      }, 8000);
    }, {once:true});
    gate.addEventListener("cargofit-retry", event => window.__cargoRecoverScripts?.(event));
    reload.addEventListener("click", (event) => {
      event.preventDefault();
      // A failed dictionary can be retried without losing a selected file.
      if (gate.dispatchEvent(new Event("cargofit-retry", { cancelable: true }))) fullReload();
    });
    // This button and file picker work even while React and the 3D viewer
    // are still downloading. Never persist a file or send it to the server.
    const [label,hint] = ${JSON.stringify(intake)}[language];
    const section = document.createElement("section");
    const brand = document.createElement("strong");
    brand.textContent="CargoFit";
    const button=document.createElement("label");
    const file=document.createElement("input");
    const detail=document.createElement("small");
    detail.textContent=hint;
    file.type="file";file.accept=".xlsx";file.setAttribute("aria-label",label);
    file.dataset.testid="startup-upload";
    button.className="select";
    button.textContent=label;
    button.append(file);
    const workerUrl=${JSON.stringify(process.env.NEXT_PUBLIC_MANIFEST_WORKER??"")};
    const warm=()=>{
      // Only react to intent while this picker owns the handoff. A timer
      // would compete with the workbench for bandwidth on slow networks.
      if(workerUrl && !gate.warmWorker && gate.hasAttribute("data-pending")){
        try {
          const worker=new Worker(workerUrl,{type:"module"});
          gate.warmWorker=worker;
          worker.onerror=()=>{ if(gate.warmWorker===worker){worker.terminate();delete gate.warmWorker;} };
        }catch{}
      }
    };
    file.onpointerdown=file.onfocus=warm;
    file.onpointerenter=()=>{
      const connection=navigator.connection;
      if (!connection?.saveData && !["slow-2g","2g"].includes(connection?.effectiveType)) warm();
    };
    file.onchange=()=>{
      const chosen=file.files && file.files[0];
      if(!chosen)return;
      file.value="";
      if(!gate.hasAttribute("data-pending")){
        gate.dispatchEvent(new CustomEvent("cargofit-file",{detail:chosen}));
        return;
      }
      // Some native mobile file pickers fire change without pointer/focus.
      warm();
      gate.intakeFile=chosen;
      status.textContent=chosen.name+" · "+copy[language][0];
    };
    section.append(brand,button,detail,status,reload,refresh);
    notice.replaceChildren(css,section);
    gate.lang = language;
    gate.dir = language === "ar" ? "rtl" : "ltr";
    gate.setAttribute("data-pending", "");
    // A keyboard user can request search before hydration or while CSS is
    // in flight. Keep one intent on this gate only, never a query or keys.
    function pendingSearch(event) {
      if (!gate.isConnected || !gate.hasAttribute("data-pending")) {
        window.removeEventListener("keydown",pendingSearch);
        return;
      }
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") gate.openSearch = false;
      if (event.repeat || !(event.ctrlKey || event.metaKey) || event.altKey ||
          event.shiftKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (!gate.intakeFile) gate.openSearch = true;
    }
    gate.stopListening = () => window.removeEventListener("keydown",pendingSearch);
    window.addEventListener("keydown",pendingSearch);
    setTimeout(() => {
      if (!gate.hasAttribute("data-pending")) return;
      gate.setAttribute("data-slow", "");
      // Offer an in-place retry for a blocked response without racing
      // a second transfer on a healthy but low-bandwidth connection.
      if (window.__cargoRecoverScripts || gate.waitingForStyles)
        gate.dispatchEvent(new Event("cargofit-language-wait"));
    }, 8000);
  } catch {}
  // Static /app only. Keep the picker available while CSS downloads,
  // then restore each link's normal React identity before hydration.
  const styles = document.querySelectorAll("link[data-cargo-style]");
  let remaining = styles.length;
  const host = document.getElementById("cargo-workbench-locale-gate");
  if (host) {
    if (remaining) host.waitingForStyles = true;
    // Keep a selected file and its worker in this document. One automatic
    // attempt follows an actual error. Further attempts need a reconnect
    // or the visible retry action, with at most one in flight per asset.
    host.retryStartupAsset = (request) => {
      let loading = false;
      function done() {
        host.removeEventListener("cargofit-retry", again);
        window.removeEventListener("online", again);
      }
      function failed() {
        loading = false;
        host.setAttribute("data-slow", "");
        host.dispatchEvent(new Event("cargofit-startup-failed"));
      }
      function again(event) {
        if (!host.isConnected || !host.hasAttribute("data-pending")) return done();
        event?.preventDefault();
        if (loading) return;
        loading = true;
        request(done, failed);
      }
      host.addEventListener("cargofit-retry", again);
      window.addEventListener("online", again);
      again();
    };
  }
  for (const link of styles) {
    let loaded = false, retry, count = 0;
    const recover = (done, failed) => {
      retry?.remove();
      retry = document.createElement("link");
      retry.rel = "stylesheet";
      retry.href = link.href + "?retry=" + ++count;
      retry.onload = () => { done(); ready.call(retry); };
      retry.onerror = failed;
      // Keep cascade order and React's original link, even on a transient error.
      link.after(retry);
    };
    function manual(event) {
      if (loaded || retry) return;
      event.preventDefault();
      host.retryStartupAsset(recover);
    }
    host?.addEventListener("cargofit-retry", manual);
    function ready() {
      if (this === link) retry?.remove();
      if (loaded) return;
      loaded = true;
      host?.removeEventListener("cargofit-retry", manual);
      if (--remaining || !host) return;
      delete host.waitingForStyles;
      host.dispatchEvent(new Event("cargofit-styled"));
    }
    link.onload = ready;
    link.onerror = () => {
      if (!loaded && !retry) host?.retryStartupAsset(recover);
    };
    link.removeAttribute("data-cargo-style");
    link.rel = "stylesheet";
    link.removeAttribute("as");
  }
})();`;

/** Protect the static workbench until its controls and initial language are both ready. */
export function WorkbenchLocaleGate() {
  return <>
    <style>{style}</style>
    <div id={id} suppressHydrationWarning />
    <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
  </>;
}

/** Called after the localized workbench, not just the language store, commits. */
export function finishWorkbenchLocaleGate(accept:(file:File)=>void,park:(worker:Worker)=>void,
  readyForInput:(search:boolean)=>void): (()=>void) | undefined {
  const gate = document.getElementById(id) as (HTMLElement & {intakeFile?:File;warmWorker?:Worker;waitingForStyles?:boolean;
    openSearch?:boolean;stopListening?:()=>void})|null;
  if (!gate) { readyForInput(false); return; }
  if (gate.waitingForStyles) {
    let cleanup: (() => void) | undefined;
    const ready = () => { cleanup = finishWorkbenchLocaleGate(accept, park, readyForInput); };
    gate.addEventListener("cargofit-styled", ready, { once: true });
    return () => {
      gate.removeEventListener("cargofit-styled", ready);
      cleanup?.();
    };
  }
  const receive=(event:Event)=>{
    const file=(event as CustomEvent<File>).detail;
    if(file instanceof File)accept(file);
  };
  // A native chooser can finish after the localized workbench has mounted.
  gate.addEventListener("cargofit-file",receive);
  gate.stopListening?.();
  delete gate.stopListening;
  const search = Boolean(gate.openSearch && !gate.intakeFile);
  delete gate.openSearch;
  if(gate.warmWorker){park(gate.warmWorker);delete gate.warmWorker;}
  if(gate.intakeFile){accept(gate.intakeFile);delete gate.intakeFile;}
  const restoreFocus=gate.shadowRoot?.activeElement?.tagName==="INPUT";
  gate.removeAttribute("data-pending");
  gate.removeAttribute("data-slow");
  gate.removeAttribute("lang");
  gate.removeAttribute("dir");
  // Do not retain any strings from the previous language after startup.
  gate.shadowRoot?.replaceChildren();
  readyForInput(search);
  if(restoreFocus)document.querySelector<HTMLButtonElement>('[data-testid="quick-manifest"]')?.focus({preventScroll:true});
  return ()=>gate.removeEventListener("cargofit-file",receive);
}
