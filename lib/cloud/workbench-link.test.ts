import { describe, expect, it } from "vitest";
import { CLOUD_RETURN, isWorkbenchFragment, workbenchLink } from "./workbench-link";

describe("private workbench links", () => {
  const host = "https://planner.example";
  const token = "a_-5".repeat(10) + "5_X";
  it("opens the actual workbench and keeps the capability out of the path and query", () => {
    for (const fragment of ["#cloudShare=" + token, CLOUD_RETURN]) {
      const result = new URL(workbenchLink(host + "/pricing?from=campaign", fragment));
      expect(result.origin + result.pathname).toBe(host + "/app");
      expect(result.search).toBe("");
      expect(result.hash).toBe(fragment);
    }
  });

  it("leaves other landing-page anchors alone", () => {
    for (const hash of ["", "#tools", "#cloudPayment=cancel", "#cloudShare=abc",
      "#cloudShare=" + token + "X", "#cloudShare=" + token + "&redirect=/",
      "#cloudShare=" + token.slice(0, -1) + "%", "#cloudPayment=return#cloudShare=" + token]) {
      expect(isWorkbenchFragment(hash)).toBe(false);
      expect(() => workbenchLink(host, hash)).toThrow();
    }
  });
});
