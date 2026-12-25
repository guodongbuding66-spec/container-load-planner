import { build } from "esbuild";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { CODE_TYPES, codeLayout, codeSvg } from "./code-generator";

const load = createRequire(import.meta.url);
const optimize = load("../../scripts/barcode-lookup-loader.cjs");

it("keeps all supported code modules, quiet zones, labels and error checks identical to the full encoder", async () => {
  const dependencies: string[] = [];
  const bundle = await build({
    entryPoints: ["lib/packing/code-generator.ts"],
    bundle: true, write: false, format: "cjs", minify: true, platform: "browser",
    plugins: [{
      name: "pages-barcode-subset",
      setup(api) {
        api.onLoad({ filter: /[\\/]@bwip-js[\\/]generic[\\/]dist[\\/]bwipp\.mjs$/ }, ({ path }) => {
          const original = readFileSync(path, "utf8");
          const ctx = {rootContext: process.cwd(), addDependency: (file: string) => dependencies.push(file)};
          const contents = optimize.call(ctx, original);
          expect(contents).not.toBe(original);
          // Never publish a partial subset if a dispatch entry is missing.
          const unexpected = original.replace('case "code128":', 'case "newCode128":');
          expect(optimize.call(ctx, unexpected)).toBe(unexpected);
          return {contents};
        });
      },
    }],
  });
  expect(dependencies).toContain(join(process.cwd(), "lib/packing/code-generator.ts"));
  const output = join(tmpdir(), "cargofit-marks-" + randomUUID() + ".cjs");
  writeFileSync(output, bundle.outputFiles[0].contents, {flag: "wx"});
  try {
    const subset = load(output) as typeof import("./code-generator");
    for (const [codeType, , value] of CODE_TYPES) {
      const spec = {codeType, value, width: 160, height: 55, showText: true};
      expect(subset.codeLayout(spec)).toEqual(codeLayout(spec));
      expect(subset.codeSvg(spec)).toBe(codeSvg(spec));
    }
    expect(() => subset.codeLayout({codeType:"ean13",value:"6901234567891",width:160,height:55,showText:true})).toThrow();
  } finally {
    unlinkSync(output);
  }
});
