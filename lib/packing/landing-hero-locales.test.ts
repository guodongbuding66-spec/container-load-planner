import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { getLanguageMeta, SUPPORTED_LANGUAGES } from "./ui-locales";
import { LANDING_HERO_COPY, landingHeroText, type LandingHeroKey } from "./landing-hero-locales";

const keys = Object.keys(LANDING_HERO_COPY) as LandingHeroKey[];
function source(name: string) {
  return readFileSync(new URL(`../../components/${name}`, import.meta.url), "utf8");
}

type UsedKeys = {
  literal: Set<string>;
  zhByLiteral: Map<string,string>;
  dynamic: string[];
  legacy: string[];
};

function functionCalls(component: string, code: string, call = "hero"): UsedKeys {
  const ast = ts.createSourceFile(component, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: UsedKeys = { literal: new Set(), zhByLiteral: new Map(), dynamic: [], legacy: [] };
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === call) {
        const [zh, en] = node.arguments;
        if (en && ts.isStringLiteral(en)) {
          out.literal.add(en.text);
          if (zh && ts.isStringLiteral(zh)) out.zhByLiteral.set(en.text,zh.text);
        }
        else out.dynamic.push(en?.getText(ast) ?? "missing");
      }
      if (call === "hero" && node.expression.text === "tr") out.legacy.push(node.getText(ast));
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return out;
}

function region(text: string, from: string, to: string): string {
  const start = text.indexOf(from), end = text.indexOf(to, start + from.length);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return text.slice(start,end);
}

function tableStrings(component: string, declaration: string, pattern: string[]): string[] {
  const ast = ts.createSourceFile(component, source(component), ts.ScriptTarget.Latest, true);
  const values: string[] = [];
  function visit(node:ts.Node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === declaration) {
      function collect(child:ts.Node) {
        if (ts.isPropertyAssignment(child) && ts.isIdentifier(child.name) && pattern.includes(child.name.text) && ts.isStringLiteral(child.initializer)) {
          values.push(child.initializer.text);
        }
        ts.forEachChild(child, collect);
      }
      if (node.initializer) collect(node.initializer);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return values;
}

describe("landing hero literal and dynamic localization", () => {
  const landing = source("cinematic-landing.tsx");
  const upper = region(landing,'<a className="landing-skip"',"<LandingCapabilityMap/>");
  const samples = region(landing,'<section id="replayable-cases"','<LandingToolIndex/>');
  const scoped = [upper, samples, source("landing-night-rail.tsx"), source("landing-pallet-specimen.tsx")];
  const calls = scoped.map(text=>functionCalls("landing.tsx",text));
  const used = new Set(calls.flatMap(row=>[...row.literal]));
  const scenarios = tableStrings("landing-scenarios.ts","HERO_CASE_CONFIGS",["shortEn","labelEn","purposeEn"]);
  const views = tableStrings("cinematic-landing.tsx","HERO_VIEWS",["en"]);
  const night = tableStrings("landing-night-media.ts","NIGHT_SHOTS",["nameEn","titleEn","lineEn"]);
  for(const k of [...scenarios,...views,...night]) used.add(k);
  const zhSources = new Map(calls.flatMap(x=>[...x.zhByLiteral]));

  it("covers the exact scoped visible and accessible keys plus all scenario, camera and reel branches", () => {
    expect(calls.flatMap(x=>x.legacy)).toEqual([]);
    expect([...new Set(calls.flatMap(x=>x.dynamic))].sort()).toEqual([
      "c.labelEn","c.purposeEn","c.shortEn","currentCase.labelEn","currentCase.purposeEn","en","n.lineEn","n.nameEn","n.titleEn",
    ].sort());
    expect([scenarios.length,views.length,night.length]).toEqual([12,3,9]);
    expect([...used].sort()).toEqual([...keys].sort());
    expect(keys).toHaveLength(92);
  });

  it.each(SUPPORTED_LANGUAGES)("updates locale $code without an English fallback, retaining English and Simplified Chinese verbatim", ({code}) => {
    for (const key of keys) {
      const zh = zhSources.get(key) ?? "现有页面中文原文";
      const translated = landingHeroText(code,zh,key);
      expect(translated.trim(),key).not.toBe("");
      if (code==="zh") expect(translated,key).toBe(zh);
      else if (code==="en") expect(translated,key).toBe(key);
      else expect(translated,key).not.toBe(key);
    }
    const start = landingHeroText(code,"一眼看清，","See the order.");
    const end = landingHeroText(code,"这柜怎么装。","See how it fits.");
    expect(start).not.toBe(end);
  });

  it("retains exact engineering counts and protects RTL display order", () => {
    expect(getLanguageMeta("ar").dir).toBe("rtl");
    expect(landingHeroText("ar","一眼看清，","See the order.")).toBe("اعرض طلبك.");
    expect(landingHeroText("en","这柜怎么装。","See how it fits.")).toBe("See how it fits.");
    for (const {code} of SUPPORTED_LANGUAGES.filter(l=>l.code!=="zh")) {
      expect(landingHeroText(code,"","This full layout leaves 50 mm between the outer cargo envelope and the door end.")).toContain("50");
      expect(landingHeroText(code,"","Physical headroom is 475 mm. The planner has the positions, sequence, lists and field review.")).toContain("475");
      expect(landingHeroText(code,"","80 identical 1170 × 580 × 480 mm cartons at 18 kg each. Five along, four across and up to four layers.")).toContain("1170 × 580 × 480");
    }
    expect(upper).toContain('<bdi dir="ltr">{stepPlacements.length} / {currentCase.plan.metrics.requestedCount}</bdi>');
    expect(upper).toContain('<bdi dir="ltr">{currentCase.geometryScreen.relativeToEnvelope.startFreeMm} / {currentCase.geometryScreen.relativeToEnvelope.endFreeMm} mm</bdi>');
    expect(upper).toContain('aria-label={hero("示例装柜图","Sample loading diagram")}');
    expect(upper).toContain('title={projected&&id!=="overview"?hero(');
  });
});
