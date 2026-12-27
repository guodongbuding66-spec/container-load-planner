const { readFileSync } = process.getBuiltinModule("node:fs");
const { basename, dirname, join } = process.getBuiltinModule("node:path");

// Keep the module's real path so relative imports and the module cache are
// unchanged. The build directory is unique to this static export.
module.exports = function featureCopySource() {
  const language = basename(dirname(this.resourcePath)) === "ui-supplement";
  const code = basename(this.resourcePath, ".ts");
  const section = /^\?dictionary=([a-z]+)$/.exec(this.resourceQuery)?.[1];
  const file = language
    ? code + (section ? "-" + section : "") + ".mjs"
    : basename(this.resourcePath);
  const path = join(this.getOptions().directory, file);
  this.addDependency(path);
  const source = readFileSync(path, "utf8");
  if (!language || section) return source;
  // Use resource queries to keep stable module identities for the generated
  // dictionaries. Absolute temporary paths must not change webpack chunk IDs.
  return source.replace(/"(\.\/[a-zA-Z-]+)-([a-z]+)\.mjs"/g, '"$1.ts?dictionary=$2"');
};
