// Source candidate version; package and lockfile are checked by release regressions.
export const RELEASE_VERSION = "4.1.20";
export const BUILD_METADATA = {
  appVersion: RELEASE_VERSION,
  engineVersion: RELEASE_VERSION,
  apiSchemaVersion: "cargo-fit-api-v4.1",
  buildTimestamp: "2026-12-02T00:00:00Z",
  gitCommitRef: "source-v4.1.20-six-face-marks",
  releaseChannel: "source-candidate",
  ledgerSummary: {
    // Historical v4.1.0 feature ledger; not a new end-to-end signoff.
    totalDirections: 32,
    coreVerifiedCount: 28,
    partialExternalCount: 4,
    externalBlockedCount: 0,
    noteZh: "v4.1.20 源码候选版：六面独立唛头及 PNG 物理尺寸修复。上方为历史功能台账，并非本版全量验收结果。生产构建、浏览器、真实工厂、结构强度与生产云凭据仍待验证。详见 docs/upgrade-v4.1.20.md。",
    noteEn: "v4.1.20 source candidate: six-face shipping marks and physical PNG sizing. Counts above are historical feature-ledger entries, not current end-to-end acceptance. Production build, browser, factory, structural strength and live cloud credentials remain unverified. See docs/upgrade-v4.1.20.md.",
  },
} as const;

export const LOCAL_PRIVACY_MODE_KEY = "cargofit.localPrivacyMode";

export function isLocalPrivacyModeEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(LOCAL_PRIVACY_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setLocalPrivacyModeEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_PRIVACY_MODE_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}
