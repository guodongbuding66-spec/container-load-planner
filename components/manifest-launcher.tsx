"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { warmManifestWorker } from "../lib/packing/manifest-client";
import { manifestCopy } from "../lib/packing/manifest-copy";
import { manifestStartupCopy } from "../lib/packing/manifest-startup-copy";
import { FeatureDialog } from "./feature-dialog";
import { useLanguage } from "./language";

type Dialog = typeof import("./manifest-dialog").ManifestDialog;
let pending: Promise<Dialog> | undefined;

function getDialog() {
  // The initial workbench does not need dispatch, review or fleet editing.
  // Share the pending import with the native file chooser, never a file or order.
  return pending ??= import(/* webpackChunkName: "manifest-dialog" */ "./manifest-dialog")
    .then(module => module.ManifestDialog)
    .catch(error => {
      pending = undefined;
      throw error;
    });
}

export function warmManifestDialog() {
  warmManifestWorker();
  // A failed speculative fetch must not prevent the real attempt on selection.
  void getDialog().catch(() => {});
}

export function ManifestLauncher(props: ComponentProps<Dialog>) {
  const lang = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Dialog | "waiting" | "failed">("waiting");

  useEffect(() => {
    // A file selected in the parser-time picker can arrive without hover.
    // Download the module and the worker in parallel. The worker stays idle
    // until ManifestDialog claims it, so closing this fallback submits nothing.
    warmManifestWorker();
    let active = true;
    const timer = setTimeout(() => {
      active = false;
      setState("failed");
    }, 90000);
    getDialog().then(
      dialog => { if (active) setState(() => dialog); },
      () => { if (active) setState("failed"); },
    ).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]);

  if (typeof state === "function") {
    const Loaded = state;
    return <Loaded {...props} />;
  }
  const text = manifestCopy(lang);
  const [waiting, unavailable, retry] = manifestStartupCopy[lang];
  return (
    <FeatureDialog wide title={text.title} subtitle={props.file.name} onClose={props.onClose}
      footer={<button type="button" className="button" data-testid="stop-fleet" onClick={props.onClose}>{text.cancel}</button>}>
      <div className="manifest-body manifest-live">
        {state === "failed"
          ? <p role="alert">{unavailable} <button type="button" className="button" data-testid="manifest-retry"
              onClick={() => { setState("waiting"); setAttempt(value => value + 1); }}>{retry}</button></p>
          : <p className="manifest-note" role="status">{waiting}</p>}
      </div>
    </FeatureDialog>
  );
}
