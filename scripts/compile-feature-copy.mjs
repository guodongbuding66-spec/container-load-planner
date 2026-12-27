import ts from "typescript";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// These display modules read one selected language at a time. Do not include
// order-sheet-language, which also accepts headers from other languages, or
// the bootstrap copy, which is needed before the selected language is ready.
const sources = [
  "placement-detail-headers", "pdf-review-locales", "operations-copy",
  "export-locales", "transport-gap-notes", "manifest-copy", "studio-pallet-copy",
  "pallet-review-locales", "gap-csv", "readable-placement-csv", "move-copy",
  "review-item-copy", "learning-hub-links", "one-pallet-handoff", "review-reason",
  "ui-viewport-review", "measured-review-tab", "numeric-error-message",
  "transfer-notice", "carton-axis-copy", "order-quantity-limit", "quick-transfer-summary",
  "ui-volume-basis",
];

// No source evaluation. Reject dynamic values, computed keys and spread
// properties instead of silently changing the meaning of a display table.
function literal(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isObjectLiteralExpression(node)) {
    const record = Object.create(null);
    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop) ||
          !(ts.isIdentifier(prop.name) || ts.isStringLiteralLike(prop.name)) ||
          prop.name.text === "__proto__" || Object.hasOwn(record, prop.name.text))
        throw Error("Not a literal display property");
      record[prop.name.text] = literal(prop.initializer);
    }
    return record;
  }
  throw Error("Not a literal display value");
}

export async function compileFeatureCopy(directory, languages) {
  const extra = languages.filter(code => code !== "en" && code !== "zh");
  const tables = Object.fromEntries(extra.map(code => [code, []]));
  const files = [];
  for (const name of sources) {
    const file = name + ".ts";
    const source = await readFile(join("lib","packing",file),"utf8");
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const edits = [];
    function visit(node) {
      if (ts.isObjectLiteralExpression(node)) {
        const fields = node.properties.map(p => p.name?.text);
        if (extra.every(code => fields.includes(code))) {
          const values = literal(node);
          if (fields.some(key => !languages.includes(key))) throw Error("Unexpected locale in " + file);
          const index = tables[extra[0]].length;
          for (const code of extra) {
            tables[code].push(values[code]);
            delete values[code];
          }
          edits.push([node.getStart(tree), node.end, "featureCopy("+index+","+JSON.stringify(values)+")"]);
          return;
        }
      }
      ts.forEachChild(node,visit);
    }
    visit(tree);
    if (!edits.length) throw Error("Missing locale table in " + file);
    let text = source;
    for (const [from,to,replacement] of edits.reverse())
      text = text.slice(0,from) + replacement + text.slice(to);
    await writeFile(join(directory,file), 'import {featureCopy} from "./browser-feature-copy.ts";\n' + text);
    files.push(file);
  }
  await writeFile(join(directory,"feature-files.json"), JSON.stringify(files));
  return tables;
}
