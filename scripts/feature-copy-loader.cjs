const { readFileSync } = process.getBuiltinModule("node:fs");
const { basename, join } = process.getBuiltinModule("node:path");

// Keep the module's real path so relative imports and the module cache are
// unchanged. The build directory is unique to this static export.
module.exports = function featureCopySource() {
  const path = join(this.getOptions().directory, basename(this.resourcePath));
  this.addDependency(path);
  return readFileSync(path, "utf8");
};
