const { readFileSync } = process.getBuiltinModule("node:fs");
const { basename, dirname, join } = process.getBuiltinModule("node:path");

// Keep the module's real path so relative imports and the module cache are
// unchanged. The build directory is unique to this static export.
module.exports = function featureCopySource() {
  const file = basename(dirname(this.resourcePath)) === "ui-supplement"
    ? basename(this.resourcePath, ".ts") + ".mjs"
    : basename(this.resourcePath);
  const path = join(this.getOptions().directory, file);
  this.addDependency(path);
  return readFileSync(path, "utf8");
};
