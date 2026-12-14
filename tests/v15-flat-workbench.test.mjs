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
    // Follow prebuilt JSX slots too (e.g. a trial stored in a local variable).
    const slots = new Set();
    const collect = node => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer &&
          /^[a-z]/.test(node.name.text) && /<[A-Z]|<details/.test(node.initializer.getText(source))) {
        slots.add(node.name.text);
      }
      ts.forEachChild(node, collect);
    };
    collect(source);
    const visit = (node, component = file, inside = false) => {
      if ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
          node.name && /^[A-Z]/.test(node.name.getText(source))) {
        component = node.name.getText(source);
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && slots.has(node.name.text)) {
        component = file + "#" + node.name.text;
      }
      if (inside && ts.isJsxExpression(node) && node.expression && ts.isIdentifier(node.expression) && slots.has(node.expression.text)) {
        if (!graph.has(component)) graph.set(component, []);
        graph.get(component).push({ tag: file + "#" + node.expression.text, inside, at: component });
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
  const slot = "function Parent(){const node=on?<Child/>:null;return <details>{node}</details>} function Child(){return <details/>}";
  assert.equal(nestedPanels([["slot.tsx", slot]]).length, 1);
});

test("workbench disclosures have no nested disclosure", () => {
  const files = ["components", "app"].flatMap(root => readdirSync(root, { recursive: true })
    .filter(file => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .map(file => [join(root, file), readFileSync(join(root, file), "utf8")]));
  assert.deepEqual(nestedPanels(files), []);
});
