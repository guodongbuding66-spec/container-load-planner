// The generic encoder dynamically dispatches to more than 100 symbols.
// Keep its synchronous raw API, validation and output intact, but let webpack
// tree-shake the unreachable formats from our browser entry. Never modify
// node_modules. Fall back to the complete vendor module if its shape changes.
const { readFileSync } = process.getBuiltinModule("node:fs");
const { join } = process.getBuiltinModule("node:path");

module.exports = function supportedBarcodes(source) {
  const config = join(this.rootContext, "lib", "packing", "code-generator.ts");
  this.addDependency(config);
  const list = /export const CODE_TYPES = (\[[\s\S]*?\]) as const;/.exec(readFileSync(config, "utf8"));
  if (!list) return source;
  let names;
  try {
    names = new Set(JSON.parse(list[1].replace(/,\s*\]$/, "]")).map(([name]) => name.replace(/-/g, "_")));
  } catch { return source; }
  if (!names.size) return source;
  return source.replace(/function bwipp_lookup\(symbol\) \{[\s\S]*?\n\}/, dispatch => {
    const keep = new Set();
    const narrow = dispatch.replace(/case "(\w+)":\s+return bwipp_(\w+);/g, (entry, name, encoder) => {
      if (!names.has(name)) return "";
      if (name === encoder) keep.add(name);
      return entry;
    });
    return names.size === keep.size ? narrow : dispatch;
  });
};
