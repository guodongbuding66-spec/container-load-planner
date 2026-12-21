/** Reveal the requested review finding, rather than only changing the result tab. */
export function focusResultReviewFinding(region: HTMLElement, failed: boolean) {
  if (region.closest("[hidden]")) return;
  const find = (state: "fail" | "unverified") =>
    region.querySelector<HTMLElement>(`[data-review-state="${state}"]`) ??
    region.querySelector<HTMLElement>(`[data-audit-state="${state}"]`);
  const finding = failed ? find("fail") ?? find("unverified") : find("unverified") ?? find("fail");
  const target = finding ?? region;
  for (let disclosure = target.closest("details"); disclosure && region.contains(disclosure);
    disclosure = disclosure.parentElement?.closest("details") ?? null) {
    disclosure.open = true;
  }
  target.tabIndex = -1;
  target.dataset.workspaceDestination = "";
  target.focus({ preventScroll: true });
  const title = finding?.querySelector<HTMLElement>("strong") ?? target;
  title.scrollIntoView({
    block: "center",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
}
