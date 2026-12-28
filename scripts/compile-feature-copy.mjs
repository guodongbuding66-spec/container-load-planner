import ts from "typescript";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// These display modules read one selected language at a time. Do not include
// order-sheet-language, which also accepts headers from other languages, or
// the bootstrap copy, which is needed before the selected language is ready.
const sources = [
  "placement-detail-headers", "pdf-review-locales", "operations-copy",
  "export-locales", "transport-gap-notes", "manifest-copy", "studio-pallet-copy",
  "pallet-review-locales", "gap-csv", "readable-placement-labels", "order-sheet-labels", "move-copy",
  "review-item-copy", "learning-hub-links", "one-pallet-handoff", "review-reason",
  "ui-viewport-review", "measured-review-tab", "numeric-error-message",
  "transfer-notice", "carton-axis-copy", "order-quantity-limit", "quick-transfer-summary",
  "ui-volume-basis", "calculation-notice", "carton-expansion-labels",
  "readable-placement-scope", "mix-reserve-copy", "workbench-task-copy", "mix-copy",
  "gap-finding-copy", "mixed-gap-copy", "workspace-kind", "mix-bearing-copy", "mix-scenario-copy",
];

// Only these pure formatters build a row from a fixed list of strings.
// Keep the formatter in the source module and ship just its arguments.
const rowFactories = new Map([
  ["calculation-notice", "row"],
  ["carton-expansion-labels", "labels"],
  ["readable-placement-scope", "row"],
]);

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

export async function compileFeatureCopy(directory, languages, tableSources = []) {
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
          const factory = rowFactories.get(name);
          const calls = factory && node.properties.some(p => ts.isPropertyAssignment(p) && ts.isCallExpression(p.initializer));
          const index = tables[extra[0]].length;
          tableSources.push("lib/packing/" + file);
          if (calls) {
            const builtins = [];
            let count;
            if (fields.length !== languages.length || !languages.every(code => fields.includes(code)))
              throw Error("Invalid language list in " + file);
            for (const prop of node.properties) {
              const call = prop.initializer;
              if (!ts.isPropertyAssignment(prop) ||
                  !(ts.isIdentifier(prop.name) || ts.isStringLiteralLike(prop.name)) ||
                  !ts.isCallExpression(call) || !ts.isIdentifier(call.expression) ||
                  call.expression.text !== factory || call.questionDotToken ||
                  !call.arguments.every(ts.isStringLiteralLike) ||
                  (count !== undefined && count !== call.arguments.length))
                throw Error("Unexpected display formatter in " + file);
              count = call.arguments.length;
              const code = prop.name.text;
              if (extra.includes(code)) tables[code].push(call.arguments.map(literal));
              else builtins.push(prop.getText(tree));
            }
            edits.push([node.getStart(tree), node.end,
              "featureCopy("+index+",{"+builtins.join(",")+"},"+factory+")"]);
          } else {
            const values = literal(node);
            if (fields.some(key => !languages.includes(key))) throw Error("Unexpected locale in " + file);
            for (const code of extra) {
              tables[code].push(values[code]);
              delete values[code];
            }
            edits.push([node.getStart(tree), node.end, "featureCopy("+index+","+JSON.stringify(values)+")"]);
          }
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
