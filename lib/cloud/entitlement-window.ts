import type { PlanCode } from "./protocol.ts";

type PaidWindow = { plan: Exclude<PlanCode, "free">; until: Date };
/** Select the effective tier and the end of that tier's currently known access window. */
export function entitlementWindow(paid: PaidWindow | undefined, trialUntil: Date | null, now: number): {
  plan: PlanCode; state: "trial" | "active" | "free"; until: string | null;
} {
  const activePaid = paid && paid.until.getTime() > now ? paid : undefined;
  const trial = trialUntil && trialUntil.getTime() > now ? trialUntil : null;
  if (trial && (activePaid?.plan !== "team" || trial.getTime() > activePaid.until.getTime())) {
    return { plan: "team", state: "trial", until: trial.toISOString() };
  }
  if (activePaid) return { plan: activePaid.plan, state: "active", until: activePaid.until.toISOString() };
  return { plan: "free", state: "free", until: null };
}
