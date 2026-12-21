#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SCAN_DIRS = ["app", "components", "lib", "public", "scripts"];
const SCAN_FILES = [
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "vite.config.ts",
  "tsconfig.json",
  "wrangler.jsonc",
  "vercel.json",
  "netlify.toml",
];
const IGNORE_FILES = new Set([
  "lib/packing/build-manifest.generated.ts",
  "public/build-manifest.json",
  "public/artifact-manifest.json",
]);
const SELF_ARTIFACT_FILES = new Set(["build-manifest.json", "artifact-manifest.json"]);

function walk(dir, baseRoot, acc, ignoreSet, includeGenerated = false) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir).sort()) {
    if (!includeGenerated && (entry.startsWith(".") || entry === "node_modules" || entry === "dist" || entry === ".next")) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, baseRoot, acc, ignoreSet, includeGenerated);
    } else if (st.isFile()) {
      const rel = relative(baseRoot, full).replace(/\\/g, "/");
      if (!ignoreSet.has(rel)) acc.push(rel);
    }
  }
}

function hashFileList(baseRoot, relFiles) {
  const sorted = [...relFiles].sort();
  const hash = createHash("sha256");
  let totalBytes = 0;
  for (const rel of sorted) {
    const buf = readFileSync(join(baseRoot, rel));
    totalBytes += buf.length;
    hash.update(rel);
    hash.update("\0");
    hash.update(buf);
    hash.update("\0");
  }
  return { sha256: hash.digest("hex"), fileCount: sorted.length, totalBytes };
}

function computeSourceProvenance() {
  const files = [];
  for (const f of SCAN_FILES) {
    if (existsSync(join(ROOT, f))) files.push(f);
  }
  for (const d of SCAN_DIRS) {
    walk(join(ROOT, d), ROOT, files, IGNORE_FILES);
  }
  const uniqueFiles = [...new Set(files)].sort();
  const { sha256: sourceTreeSha256, fileCount: hashedFileCount, totalBytes: sourceTotalBytes } = hashFileList(
    ROOT,
    uniqueFiles,
  );

  let gitRef =
    process.env.NEXT_PUBLIC_GIT_COMMIT_SHA ||
    process.env.CF_PAGES_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    "";

  if (!gitRef) {
    try {
      gitRef = execSync("git rev-parse --short=12 HEAD", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] })
        .toString()
        .trim();
    } catch {
      gitRef = `src-${sourceTreeSha256.slice(0, 12)}`;
    }
  }

  return { sourceTreeSha256, hashedFileCount, sourceTotalBytes, gitRef };
}

const releaseVersion = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
const releaseStage = "V15";
const releaseLabel = `v${releaseVersion}-${releaseStage}`;

const artifactArg = process.argv.find((a) => a.startsWith("--artifact-dir="));
const prov = computeSourceProvenance();
const buildTimestamp = process.env.NEXT_PUBLIC_BUILD_TIMESTAMP || new Date().toISOString();

if (artifactArg) {
  // Post-build real artifact hashing mode (CF-225): hashes actual built output files, excluding self-references.
  const artifactDirRel = artifactArg.slice("--artifact-dir=".length).trim();
  const artifactRoot = resolve(ROOT, artifactDirRel);
  if (!existsSync(artifactRoot)) {
    console.error(`[stamp-build-meta] Artifact directory does not exist: ${artifactRoot}`);
    process.exit(1);
  }
  const artifactFiles = [];
  // Source exclusions do not apply to generated output, including Next runtime chunks in nested dist directories.
  walk(artifactRoot, artifactRoot, artifactFiles, SELF_ARTIFACT_FILES, true);
  const { sha256: artifactFilesSha256, fileCount: artifactFileCount, totalBytes: artifactTotalBytes } = hashFileList(
    artifactRoot,
    artifactFiles,
  );

  const artifactManifest = {
    schema: "cargofit-artifact-manifest-v1",
    releaseVersion,
    releaseStage,
    releaseLabel,
    buildTimestamp,
    gitCommitRef: prov.gitRef,
    sourceTreeSha256: prov.sourceTreeSha256,
    sourceFileCount: prov.hashedFileCount,
    artifactDirectory: artifactDirRel,
    artifactFilesSha256,
    artifactFileCount,
    artifactTotalBytes,
    excludedSelfFiles: [...SELF_ARTIFACT_FILES],
  };

  const outPath = join(artifactRoot, "artifact-manifest.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(artifactManifest, null, 2) + "\n", "utf8");
  writeFileSync(join(ROOT, "public/artifact-manifest.json"), JSON.stringify(artifactManifest, null, 2) + "\n", "utf8");

  console.log(
    `[stamp-build-meta:artifact] dir=${artifactDirRel} | artifactFiles=${artifactFileCount} (${artifactTotalBytes} bytes) | artifactSha256=${artifactFilesSha256.slice(0, 16)}... | sourceSha256=${prov.sourceTreeSha256.slice(0, 16)}...`,
  );
  process.exit(0);
}

// Pre-build source stamping mode (CF-225): strictly distinguishes sourceTreeSha256 from post-build artifact hash.
const sourceDigestId = createHash("sha256")
  .update(`${releaseVersion}|${releaseStage}|${prov.gitRef}|${prov.sourceTreeSha256}`)
  .digest("hex")
  .slice(0, 32);

const manifest = {
  releaseVersion,
  releaseStage,
  releaseLabel,
  buildTimestamp,
  gitCommitRef: prov.gitRef,
  sourceTreeSha256: prov.sourceTreeSha256,
  sourceDigestId,
  /** Distinct from sourceTreeSha256; real artifact file tree hash is written post-build to /artifact-manifest.json */
  buildArtifactHash: process.env.NEXT_PUBLIC_BUILD_ARTIFACT_HASH || `src-digest-${sourceDigestId}`,
  artifactManifestPath: "/artifact-manifest.json",
  hashedFileCount: prov.hashedFileCount,
  scannedRoots: [...SCAN_DIRS, ...SCAN_FILES],
};

const tsOut = `// Auto-generated by scripts/stamp-build-meta.mjs — traceable build provenance
export const GENERATED_BUILD_MANIFEST = ${JSON.stringify(manifest, null, 2)} as const;
`;

writeFileSync(join(ROOT, "lib/packing/build-manifest.generated.ts"), tsOut, "utf8");
writeFileSync(join(ROOT, "public/build-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(
  `[stamp-build-meta] v${manifest.releaseVersion}-${manifest.releaseStage} | ref=${manifest.gitCommitRef} | files=${manifest.hashedFileCount} | sourceSha256=${manifest.sourceTreeSha256.slice(0, 16)}...`,
);
