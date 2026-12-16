// Development defaults. The build stamps the checked-out source and production artifacts.
export const GENERATED_BUILD_MANIFEST = {
  releaseVersion: "4.3.0",
  releaseStage: "V15",
  releaseLabel: "v4.3.0-V15",
  buildTimestamp: "",
  gitCommitRef: "unstamped",
  sourceTreeSha256: "",
  sourceDigestId: "",
  buildArtifactHash: "unstamped",
  artifactManifestPath: "/artifact-manifest.json",
  hashedFileCount: 0,
  scannedRoots: [] as string[],
} as const;
