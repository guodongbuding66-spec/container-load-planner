import { SUPPORTED_LANGUAGES } from "../lib/packing/ui-locales";

const id = "cargo-workbench-locale-gate";
const copies = {
  zh: ["正在打开 CargoFit 工作台…", "重新加载"],
  "zh-TW": ["正在開啟 CargoFit 工作台…", "重新載入"],
  en: ["Opening the CargoFit workbench…", "Reload"],
  de: ["CargoFit-Arbeitsbereich wird geöffnet…", "Neu laden"],
  fr: ["Ouverture de l’espace de travail CargoFit…", "Recharger"],
  es: ["Abriendo el área de trabajo de CargoFit…", "Volver a cargar"],
  pt: ["Abrindo o espaço de trabalho do CargoFit…", "Recarregar"],
  ja: ["CargoFitの作業画面を開いています…", "再読み込み"],
  ko: ["CargoFit 작업 공간을 여는 중…", "새로고침"],
  ar: ["جارٍ فتح مساحة عمل CargoFit…", "إعادة التحميل"],
  ru: ["Открывается рабочая область CargoFit…", "Перезагрузить"],
  it: ["Apertura dell’area di lavoro CargoFit…", "Ricarica"],
  pl: ["Otwieranie obszaru roboczego CargoFit…", "Wczytaj ponownie"],
  nl: ["CargoFit-werkruimte wordt geopend…", "Opnieuw laden"],
};
const style = `
#${id} { display: none; }
#${id}[data-pending] {
  position: fixed;
  inset: 0;
  z-index: 25;
  display: grid;
  place-content: center;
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
a { visibility: hidden; color: inherit; }
:host([data-slow]) a { visibility: visible; }
`;
const titles = Object.fromEntries(SUPPORTED_LANGUAGES.map(({code,title})=>[code,title]));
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
    reload.addEventListener("click", (event) => {
      event.preventDefault();
      location.reload();
    });
    notice.replaceChildren(css, status, reload);
    gate.lang = language;
    gate.dir = language === "ar" ? "rtl" : "ltr";
    gate.setAttribute("data-pending", "");
    setTimeout(() => {
      if (gate.hasAttribute("data-pending")) gate.setAttribute("data-slow", "");
    }, 12000);
  } catch {}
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
export function finishWorkbenchLocaleGate() {
  const gate = document.getElementById(id);
  if (!gate) return;
  gate.removeAttribute("data-pending");
  gate.removeAttribute("data-slow");
  gate.removeAttribute("lang");
  gate.removeAttribute("dir");
  // Do not retain any strings from the previous language after startup.
  gate.shadowRoot?.replaceChildren();
}
