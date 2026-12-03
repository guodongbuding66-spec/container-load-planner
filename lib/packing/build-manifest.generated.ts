// Development defaults. The build stamps the checked-out source and production artifacts.
export const GENERATED_BUILD_MANIFEST = {
  releaseVersion: "4.2.0",
  releaseStage: "V13",
  releaseLabel: "v4.2.0-V13",
  buildTimestamp: "",
  gitCommitRef: "unstamped",
  sourceTreeSha256: "",
  sourceDigestId: "",
  buildArtifactHash: "unstamped",
  artifactManifestPath: "/artifact-manifest.json",
  hashedFileCount: 0,
  scannedRoots: [] as string[],
} as const;
