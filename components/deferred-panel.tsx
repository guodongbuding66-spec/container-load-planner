"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { manifestStartupCopy } from "../lib/packing/manifest-startup-copy";
import { taskCopy } from "../lib/packing/workbench-task-copy";
import { useLanguage } from "./language";

// Only mount after the corresponding action. A failed chunk must never
// replace the whole workbench, or require a reload that discards an edit.
export function deferredPanel<P extends object>(
  load: () => Promise<ComponentType<P>>,
  options: { loading?: ComponentType; sceneBoundary?: boolean; dialog?: boolean } = {},
) {
  let loaded: ComponentType<P> | undefined;
  const Loading = options.loading;
  return function DeferredPanel(props: P) {
    const language = useLanguage();
    const [Panel, setPanel] = useState(() => loaded);
    const retry = useRef<HTMLButtonElement>(null);
    const opener = useRef<Element | null>(null);
    const [failure, setFailure] = useState<{ reason: unknown } | null>(null);
    useEffect(() => {
      if (Panel || failure) return;
      let active = true;
      if (options.dialog) opener.current = document.activeElement;
      load().then(component => {
        loaded = component;
        if (active) setPanel(() => component);
      }, reason => { if (active) setFailure({ reason }); });
      return () => { active = false; };
    }, [Panel, failure]);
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
