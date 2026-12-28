"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { manifestStartupCopy } from "../lib/packing/manifest-startup-copy";
import { taskCopy } from "../lib/packing/workbench-task-copy";
import { useLanguage } from "./language";
import { stepLanguages, type LocaleStep } from "../lib/packing/step-language";

// Only mount after the corresponding action. A failed chunk must never
// replace the whole workbench, or require a reload that discards an edit.
export function deferredPanel<P extends object>(
  load: (() => Promise<ComponentType<P>>) | { component: ComponentType<P> },
  options: { loading?: ComponentType; sceneBoundary?: boolean; dialog?: boolean; localeStep?: LocaleStep } = {},
) {
  // A route boundary already has its server-rendered children. It only
  // waits for untranslated labels on a client-side route change.
  const loadComponent = typeof load === "function" ? load : () => Promise.resolve(load.component);
  let loaded: ComponentType<P> | undefined = typeof load === "function" ? undefined : load.component;
  const Loading = options.loading;
  const step = options.localeStep;
  return function DeferredPanel(props: P) {
    const language = useLanguage();
    const [state, setState] = useState(() => ({component: loaded}));
    const Panel = !step || stepLanguages.ready(language, step) ? state.component : undefined;
    const retry = useRef<HTMLButtonElement>(null);
    const opener = useRef<Element | null>(null);
    const [failed, setFailure] = useState<{ reason: unknown; language: typeof language } | null>(null);
    const failure = failed?.language === language ? failed : null;
    useEffect(() => step && stepLanguages.retain(step), []);
    useEffect(() => {
      if (Panel || failure) return;
      let active = true;
      if (options.dialog) opener.current = document.activeElement;
      Promise.all([loaded ?? loadComponent(), step && stepLanguages.requireStep(language, step)]).then(([component]) => {
        loaded = component;
        if (active) { setFailure(null); setState({component}); }
      }, reason => { if (active) setFailure({ reason, language }); });
      return () => { active = false; };
    }, [Panel, failure, language]);
    useEffect(() => {
      // A dialog placeholder can live above the fold. Reveal its recovery
      // action unless the user has since focused a different control.
      if (failure && options.dialog &&
        (document.activeElement === opener.current || document.activeElement === document.body)) {
        retry.current?.focus();
      }
    }, [failure]);
    if (Panel) return <Panel {...props} />;
    // React.lazy caches rejections. Keep a failed import scoped to this
    // mount so the scene boundary can retry without remounting the order.
    if (failure && options.sceneBoundary) throw failure.reason;
    if (failure) return <span role="alert" className="workbench-loading">
      {taskCopy(language)("panelFailed")}{" "}
      <button ref={retry} type="button" className="button" onClick={() => setFailure(null)}>
        {manifestStartupCopy[language][2]}
      </button>
    </span>;
    if (Loading) return <Loading />;
    return <span role="status" className="workbench-loading">{taskCopy(language)("loading")}</span>;
  };
}
