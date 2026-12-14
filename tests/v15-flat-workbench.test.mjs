// Run with node --test tests/v15-flat-workbench.test.mjs.
// This source check complements browser checks for portals, slots and conditional rendering.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";

function nestedPanels(files) {
  const graph = new Map();
  const failures = new Set();
  for (const [file, text] of files) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node, component = file, inside = false) => {
      if ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
          node.name && /^[A-Z]/.test(node.name.getText(source))) {
        component = node.name.getText(source);
      }
      const tag = ts.isJsxElement(node) ? node.openingElement.tagName.getText(source)
        : ts.isJsxSelfClosingElement(node) ? node.tagName.getText(source) : "";
      if (tag === "details" || /^[A-Z]/.test(tag)) {
        const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        if (!graph.has(component)) graph.set(component, []);
        graph.get(component).push({ tag, inside, at: file + ":" + line });
      }
      ts.forEachChild(node, child => visit(child, component, inside || tag === "details"));
    };
    visit(source);
  }
  for (const edges of graph.values()) {
    for (const edge of edges.filter(item => item.inside)) {
      const visited = new Set();
      const walk = (item, path) => {
        if (item.tag === "details") {
          failures.add([edge.at, ...path, item.at].join(" → "));
          return;
        }
        if (visited.has(item.tag)) return;
        visited.add(item.tag);
        for (const next of graph.get(item.tag) ?? []) walk(next, [...path, item.tag]);
      };
      walk(edge, []);
    }
  }
  return [...failures];
}

test("detects nested disclosures in JSX and through child components", () => {
  const sample = "function Parent(){return <details><details/><Child/></details>} function Child(){return <details/>}";
  assert.equal(nestedPanels([["sample.tsx", sample]]).length, 2);
});

test("workbench disclosures have no nested disclosure", () => {
  const files = ["components", "app"].flatMap(root => readdirSync(root, { recursive: true })
    .filter(file => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .map(file => [join(root, file), readFileSync(join(root, file), "utf8")]));
  assert.deepEqual(nestedPanels(files), []);
});
