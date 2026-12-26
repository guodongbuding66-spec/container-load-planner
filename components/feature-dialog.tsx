"use client";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { tr, useLanguage } from "./language";

// A native modal makes the rest of the page inert, even if a pending
// locale or stylesheet hides its ancestor. Keep the initial upload and
// recovery controls usable before mounting any deep-linked dialog.
const pending = "#cargo-workbench-locale-gate[data-pending],#cargo-public-locale-gate[data-pending]";
const startupReady = () => !document.querySelector(pending);
const serverReady = () => true;
function subscribeStartup(update: () => void) {
  const gate = document.querySelector(pending);
  if (!gate) return () => {};
  const observer = new MutationObserver(update);
  observer.observe(gate, {attributes: true, attributeFilter: ["data-pending"]});
  return () => observer.disconnect();
}

export function FeatureDialog({ title, subtitle, onClose, children, footer, wide = false, fullscreen=false, topbar=false }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean;fullscreen?:boolean; topbar?:boolean }) {
  useLanguage();
  const ready = useSyncExternalStore(subscribeStartup, startupReady, serverReady);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!ready || !dialog || !startupReady()) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-dialog-autofocus]")?.focus();
    document.body.style.overflow = "hidden";
    const mobileMenu = topbar ? dialog.parentElement?.querySelector<HTMLButtonElement>(".mobile-topbar-toggle") : null;
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      previous?.focus();
      // A deep link has no opener. The original button may also disappear
      // after a viewport change while this dialog is open.
      if (document.activeElement === document.body && mobileMenu?.getClientRects().length) {
        mobileMenu.focus({preventScroll:true});
      }
    };
  }, [ready, topbar]);
  if (!ready) return null;
  const dialog = <dialog ref={ref} role="dialog" aria-modal="true" className={`feature-dialog ${wide ? "feature-dialog-wide" : ""} ${fullscreen?"feature-dialog-fullscreen":""}`} aria-label={title} onCancel={e=>{if(e.target===e.currentTarget){e.preventDefault();onClose();}}} onClick={e => { if (e.target === e.currentTarget) { const box = e.currentTarget.getBoundingClientRect(); if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose(); } }}>
    <header className="feature-dialog-heading"><div><span className="eyebrow">{tr("CARGOFIT 工作区", "CARGOFIT WORKSPACE")}</span><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="feature-icon-button" aria-label={tr("关闭")} onClick={onClose}><X size={20}/></button></header>
    <div className="feature-dialog-body">{children}</div>{footer && <footer className="feature-dialog-footer">{footer}</footer>}
  </dialog>;
  // A closed mobile toolbar has display:none. Even a native showModal()
  // below it makes the document inert without painting the dialog.
  const host = topbar && typeof document !== "undefined"
    ? document.querySelector("main.cargo-workbench > .app-main") : null;
  return host ? createPortal(dialog, host) : dialog;
}
