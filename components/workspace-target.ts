/**
 * A tab or disclosure may contain a lazy panel. Resolve the destination after
 * React has had a chance to render it, then observe only until it appears.
 * A subsequent user action cancels the jump, even on a very slow connection.
 */
export function whenWorkspaceTargetReady(
  resolve: () => HTMLElement | null,
  reveal: (target: HTMLElement) => void,
) {
  let observer: MutationObserver | undefined;
  let timeout: number | undefined;
  let frame: number | undefined;
  let active = true;
  function cancel() {
    if (!active) return;
    active = false;
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    if (timeout !== undefined) window.clearTimeout(timeout);
    observer?.disconnect();
    document.removeEventListener("pointerdown", cancel, true);
    document.removeEventListener("keydown", cancel, true);
    document.removeEventListener("wheel", cancel, true);
  }
  function check() {
    frame = undefined;
    if (!active) return;
    const target = resolve();
    if (target && !target.closest("[hidden]")) {
      cancel();
      reveal(target);
    } else if (!observer) {
      observer = new MutationObserver(() => {
        if (active && frame === undefined) frame = window.requestAnimationFrame(check);
      });
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });
      timeout = window.setTimeout(cancel, 30000);
    }
  }
  document.addEventListener("pointerdown", cancel, true);
  document.addEventListener("keydown", cancel, true);
  document.addEventListener("wheel", cancel, { capture: true, passive: true });
  frame = window.requestAnimationFrame(check);
  return cancel;
}
