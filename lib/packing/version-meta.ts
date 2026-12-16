import { GENERATED_BUILD_MANIFEST } from "./build-manifest.generated";

// Source version; package.json, package-lock.json, and version-meta are checked by release regressions.
export const RELEASE_VERSION = "4.3.0";
export const RELEASE_STAGE = GENERATED_BUILD_MANIFEST.releaseStage;
export const SOURCE_TREE_SHA256 = GENERATED_BUILD_MANIFEST.sourceTreeSha256;

const envCommitSha =
  (typeof process !== "undefined" &&
    (process.env.NEXT_PUBLIC_GIT_COMMIT_SHA ||
      process.env.CF_PAGES_COMMIT_SHA ||
      process.env.GITHUB_SHA ||
      process.env.VERCEL_GIT_COMMIT_SHA)) ||
  GENERATED_BUILD_MANIFEST.gitCommitRef;

const envArtifactHash =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_BUILD_ARTIFACT_HASH) ||
  GENERATED_BUILD_MANIFEST.buildArtifactHash;

const envBuildTimestamp =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_BUILD_TIMESTAMP) ||
  GENERATED_BUILD_MANIFEST.buildTimestamp;

export const BUILD_METADATA = {
  appVersion: RELEASE_VERSION,
  engineVersion: RELEASE_VERSION,
  releaseStage: RELEASE_STAGE,
  releaseLabel: GENERATED_BUILD_MANIFEST.releaseLabel,
  apiSchemaVersion: "cargo-fit-api-v4.1",
  buildTimestamp: envBuildTimestamp,
  gitCommitRef: envCommitSha,
  sourceTreeSha256: SOURCE_TREE_SHA256,
  sourceDigestId: GENERATED_BUILD_MANIFEST.sourceDigestId,
  buildArtifactHash: envArtifactHash,
  artifactManifestPath: GENERATED_BUILD_MANIFEST.artifactManifestPath,
  hashedFileCount: GENERATED_BUILD_MANIFEST.hashedFileCount,
  releaseChannel: "v15",
  ledgerSummary: {
    totalDirections: 32,
    coreVerifiedCount: 30,
    partialExternalCount: 2,
    externalBlockedCount: 0,
    noteZh: "v4.3.0 V15 支持多规格留空补托、运输空隙定位和装载方案复核。静态复核不代表批准运输。",
    noteEn: "v4.3.0 V15 adds mixed-pallet refill, transport gap location, and loading-plan review. Static review does not approve transport.",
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
