import { execFileSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";

test("static artifact stamp includes nested generated paths and excludes only its self manifests", t => {
  const root = mkdtempSync(join(tmpdir(), "cargofit-artifact-stamp-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = (name, content) => {
    const p = join(root, name);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content);
    return p;
  };
  setup("package.json", '{"version":"0.0.0"}');
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "public"));
  const script = join(root, "scripts/stamp-build-meta.mjs");
  copyFileSync(new URL("../scripts/stamp-build-meta.mjs", import.meta.url), script);
  const runtime = setup("out/_next/static/chunks/next/dist/error.js", "runtime");
  setup("out/.well-known/app.txt", "well-known");
  setup("out/nested/build-manifest.json", "{}");
  const self = setup("out/build-manifest.json", "{}");
  function stamp() {
    execFileSync(process.execPath, [script, "--artifact-dir=out"], {
      env: { ...process.env, NEXT_PUBLIC_GIT_COMMIT_SHA: "provenance-fixture" },
    });
    return JSON.parse(readFileSync(join(root, "out/artifact-manifest.json"), "utf8"));
  }
  const baseline = stamp();
  assert.equal(baseline.artifactFileCount, 3);
  appendFileSync(self, " ");
  assert.equal(stamp().artifactFilesSha256, baseline.artifactFilesSha256);
  appendFileSync(runtime, "\n");
  const changed = stamp();
  assert.equal(changed.artifactFileCount, 3);
  assert.equal(changed.artifactTotalBytes, baseline.artifactTotalBytes + 1);
  assert.notEqual(changed.artifactFilesSha256, baseline.artifactFilesSha256);
});
