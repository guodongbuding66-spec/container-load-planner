"use client";

import { isWorkbenchFragment } from "../lib/cloud/workbench-link";
import { useState, useSyncExternalStore, type Ref } from "react";
import { Cloud } from "lucide-react";
import { FeatureDialog } from "./feature-dialog";
import { tr, useLanguage } from "./language";
import { deferredPanel } from "./deferred-panel";

const CloudDialogBody = deferredPanel(() => import(/* webpackChunkName: "workbench-account" */ "./cloud-dialog-body").then(m => m.CloudDialogBody), { localeStep: "account" });

export type CloudAccountProps = { backup: string; disabled: boolean; onRestore: (backup: string) => void };
const EMPTY_LINK = "";
const serverLink = () => EMPTY_LINK;
const cleared = "cargofit-account-link-cleared";
function subscribeLink(update: () => void) {
  window.addEventListener("hashchange", update);
  window.addEventListener(cleared, update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener(cleared, update);
  };
}
function readLink() {
  const hash = window.location.hash;
  return isWorkbenchFragment(hash) ? hash : EMPTY_LINK;
}

export function CloudAccount({buttonRef,backup,disabled,onRestore,deferLink}:CloudAccountProps & {buttonRef?:Ref<HTMLButtonElement>; deferLink?:boolean}) {
  useLanguage();
  const link = useSyncExternalStore(subscribeLink, readLink, serverLink);
  const [opened, setOpened] = useState(false);
  function close() {
    setOpened(false);
    if (link && window.location.hash === link) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      // replaceState does not fire hashchange. Reset the subscription now
      // so reopening the same invite or payment return is a fresh action.
      window.dispatchEvent(new Event(cleared));
    }
  }
  return <>
    <button ref={buttonRef} type="button" className="button ghost topbar-compact-action" title={tr("账号与云项目", "Account and cloud projects")} aria-label={tr("账号与云项目", "Account and cloud projects")} onClick={() => setOpened(true)}><Cloud size={16} aria-hidden="true"/>{tr("账号与云项目", "Cloud account")}</button>
    {(opened || (!!link && !deferLink)) && <FeatureDialog topbar wide title={tr("账号与云项目", "Account and cloud projects")}
      subtitle={tr("用独立账号管理私有项目、版本与组织成员。", "Manage private projects, revisions and organization members with a CargoFit account.")} onClose={close}>
      <CloudDialogBody backup={backup} disabled={disabled} link={link} onRestore={payload => { onRestore(payload); close(); }} />
    </FeatureDialog>}
  </>;
}
