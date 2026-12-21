"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { Expand, Minimize } from "lucide-react";
import { tr, useLanguage } from "./language";
import { viewportReviewLabels } from "../lib/packing/ui-viewport-review";

/** A top-layer viewport dialog remains usable when native fullscreen is denied. */
export function SceneFullscreen({ children, toolbar, fullscreenFooter, onEscape, viewportFirst = false }: {
  children: ReactNode;
  toolbar: (fullscreenToggle: ReactNode) => ReactNode;
  fullscreenFooter?: ReactNode;
  onEscape?: () => boolean;
  viewportFirst?: boolean;
}) {
  const language=useLanguage();
  const [expanded, setExpanded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const nativeRef = useRef(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const focusViewTools = () => {
    const controls = workspaceRef.current?.querySelectorAll<HTMLElement>(".scene-view-toolbar button:not(:disabled)");
    const first = controls && Array.from(controls).find(control=>control.tabIndex>=0&&control.getClientRects().length>0&&getComputedStyle(control).visibility==="visible");
    (first ?? buttonRef.current)?.focus();
  };
  const close = useCallback(() => {
    flushSync(() => setExpanded(false));
    buttonRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!expanded) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    buttonRef.current?.focus();
    const changed = () => {
      if (document.fullscreenElement === dialog) nativeRef.current = true;
      else if (nativeRef.current) { nativeRef.current = false; close(); }
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      if (document.fullscreenElement === dialog) void document.exitFullscreen().catch(() => {});
      nativeRef.current = false;
      dialog.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [expanded, close]);

  const toggle = () => {
    if (expanded) { close(); return; }
    // Keep the browser's user activation through mounting and requestFullscreen.
    flushSync(() => setExpanded(true));
    const dialog = dialogRef.current;
    if (dialog && document.fullscreenEnabled && dialog.requestFullscreen) {
      void dialog.requestFullscreen().catch(() => {});
    }
  };
  const fullscreenToggle = <button ref={buttonRef} type="button" className="scene-fullscreen-toggle" aria-expanded={expanded} onClick={toggle}>
    {expanded ? <Minimize size={15}/> : <Expand size={15}/>}
    {expanded ? tr("退出全屏", "Exit fullscreen") : tr("全屏", "Fullscreen")}
  </button>;
  const showViewportFirst = viewportFirst && !expanded;
  const controls = toolbar(fullscreenToggle);
  const content = <div ref={workspaceRef} className={`scene-workspace ${expanded ? "scene-workspace-expanded" : ""}`} onKeyDown={e=>{
    if(e.key==="Escape"&&!(e.target as HTMLElement).closest("input,select,textarea")&&onEscape?.()){
      e.preventDefault();
      e.stopPropagation();
    }
  }}>
    {!showViewportFirst && controls}
    {showViewportFirst && <button type="button" className="scene-skip-tools" data-testid="scene-skip-tools" onClick={focusViewTools}>
      {viewportReviewLabels(language)[2]}
    </button>}
    {children}
    {showViewportFirst && controls}
    {expanded && fullscreenFooter}
  </div>;
  return expanded ? createPortal(<dialog ref={dialogRef} className="scene-fullscreen-dialog" aria-label={tr("全屏查看器", "Fullscreen viewer")} onCancel={e => { e.preventDefault(); e.stopPropagation(); close(); }}>{content}</dialog>, document.body) : content;
}
