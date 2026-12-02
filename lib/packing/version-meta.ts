// Source version; package.json, package-lock.json, and version-meta are checked by release regressions.
export const RELEASE_VERSION = "4.2.0";

const envCommitSha =
  (typeof process !== "undefined" &&
    (process.env.NEXT_PUBLIC_GIT_COMMIT_SHA ||
      process.env.CF_PAGES_COMMIT_SHA ||
      process.env.GITHUB_SHA ||
      process.env.VERCEL_GIT_COMMIT_SHA)) ||
  "uninjected-local-source";

const envArtifactHash =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_BUILD_ARTIFACT_HASH) ||
  "uninjected-local-build";

const envBuildTimestamp =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_BUILD_TIMESTAMP) ||
  "2026-12-02T16:00:00Z";

export const BUILD_METADATA = {
  appVersion: RELEASE_VERSION,
  engineVersion: RELEASE_VERSION,
  apiSchemaVersion: "cargo-fit-api-v4.1",
  buildTimestamp: envBuildTimestamp,
  gitCommitRef: envCommitSha,
  buildArtifactHash: envArtifactHash,
  releaseChannel: "release-candidate",
  ledgerSummary: {
    // Scope statement separating source/automated verification from external live boundaries.
    totalDirections: 32,
    coreVerifiedCount: 28,
    partialExternalCount: 4,
    externalBlockedCount: 0,
    noteZh: "v4.2.0 V6 整改构建：已修复并纳入 verify 门禁的项目包括真实 UTF-8 字节上限与输出体积预算、FEFCO 0201/0203 槽底闭合切线、FEFCO 0427 耳锁闭合轮廓与拓扑自检、六面图层变量绑定全量预检阻断、Web Worker 后台解析与可取消 ZIP 压缩、3D 实时实体拖移。线上部署 SHA 烟测、真实工厂纸箱打样、实装盲测与 Stripe 实时扣款属于外部环境边界，须在生产环境单独验收后方可签发。",
    noteEn: "v4.2.0 V6 remediated build: source fixes gated in verify cover true UTF-8 byte caps & output budgets, FEFCO 0201/0203 closed slot-bottom cut contours, FEFCO 0427 closed ear-lock contour & topology self-checks, six-face layer variable binding preflight gating, off-main-thread Web Worker parsing & cancellable ZIP export, and real-entity 3D CAD dragging. Live deployment SHA smoke checks, physical die-cut proofing, factory holdout calibration, and live Stripe billing remain external release boundaries requiring live-environment signoff.",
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
