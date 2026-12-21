import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TradeSafetyScreen, setTradeScreenCategory, type TradeScreenCategory } from "./trade-safety-screen";
import { TRADE_SAFETY_COPY } from "./trade-safety-copy";
import { SUPPORTED_LANGUAGES, type UiLanguage } from "./language";
import { TradeProWorkbench } from "./trade-pro-workbench";
import { auditHazmatSegregation } from "../lib/packing/trade-advisory";
import { pack } from "../lib/packing/engine";
import type { PackingRequest } from "../lib/packing/types";

const categories = ["foodstuffs", "class2_gas", "class3_flammable", "class5_oxidizer",
  "class6_toxic", "class8_corrosive", "class9_lithium"] as const;
const pairs = categories.flatMap((a, i) => categories.slice(i + 1).map(b => [a,b] as const));
const conflictPair = pairs.find(pair => auditHazmatSegregation(pair).conflicts.length)!;
const noMatchPair = pairs.find(pair => !auditHazmatSegregation(pair).conflicts.length)!;
const render = (language: UiLanguage, selected: readonly TradeScreenCategory[]) =>
  renderToStaticMarkup(<TradeSafetyScreen language={language} selected={selected} onChange={() => {}} onClear={() => {}} />);
const noApproval = /✓|IPPC Clear|IPPC 无风险|No IMDG container segregation conflict detected|status-badge-success/;

describe("limited trade screening does not present transport approval", () => {
  it("the real advisory entry starts empty rather than presenting an automatic clearance", () => {
    const input: PackingRequest = {
      products:[{id:"fixture",sku:"FIXTURE",name:"Fixture",color:"#335577",length:500,width:400,height:300,
        quantity:1,weight:10,priority:1,rotationPolicy:"fixed",stackable:true,maxStackLayers:0}],
      container:{id:"fixture",name:"Fixture",length:3000,width:1200,height:1200,doorWidth:1200,doorHeight:1200,maxWeight:100},
      clearance:0,mode:"mixed",strategy:"practical",workflow:"direct",
    };
    const markup = renderToStaticMarkup(<TradeProWorkbench initialTab="advisory" plan={pack(input)} products={input.products} />);
    const region = markup.match(/<section data-testid="trade-safety-screen"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(region).toContain('data-trade-screen-state="unprovided"');
    expect(region).not.toContain('checked=""');
    expect(region).not.toMatch(noApproval);
  });

  it("keeps partial pair findings, distinguishes insufficient input, and clears without latent state", () => {
    expect(conflictPair).toBeDefined();
    expect(noMatchPair).toBeDefined();
    let selection: TradeScreenCategory[] = [];
    selection = setTradeScreenCategory(selection, conflictPair[0], true);
    expect(render("en",selection)).toContain('data-trade-screen-state="insufficient"');
    selection = setTradeScreenCategory(selection, conflictPair[0], true);
    expect(selection).toHaveLength(1);
    selection = setTradeScreenCategory(selection, conflictPair[1], true);
    expect(render("en",selection)).toContain('data-trade-screen-state="review-needed"');
    selection = setTradeScreenCategory(selection, conflictPair[1], false);
    selection = setTradeScreenCategory(selection, conflictPair[0], false);
    expect(render("en",selection)).toContain('data-trade-screen-state="unprovided"');
    expect(selection).toEqual([]);
    expect(render("en",noMatchPair)).toContain('data-trade-screen-state="limited-none"');
    expect(render("en",noMatchPair)).not.toMatch(noApproval);
  });

  it.each(SUPPORTED_LANGUAGES.map(({code}) => code))("validates four states and unverified packaging in %s", language => {
    const l = TRADE_SAFETY_COPY[language];
    const cases = [
      [[], "unprovided", l.empty], [[conflictPair[0]], "insufficient", l.one],
      [noMatchPair, "limited-none", l.none], [conflictPair, "review-needed", l.review],
    ] as const;
    for (const [selected,state,message] of cases) {
      const markup = render(language,selected);
      const html = markup.replaceAll("&#x27;","'").replaceAll("&amp;","&");
      expect(markup).toContain(`data-trade-screen-state="${state}"`);
      expect(html).toContain(message);
      expect(html).toContain(l.packaging);
      expect(html).toContain(l.scope);
      expect(html).toContain(l.clear);
      expect(markup).not.toMatch(noApproval);
      expect(markup.match(/type="checkbox"/g)).toHaveLength(7);
      for (const label of l.categories) expect(html).toContain(label);
      expect(markup.match(/checked=""/g)?.length ?? 0).toBe(selected.length);
      if (state === "review-needed") expect(markup).toMatch(/<li><bdi>[^<]+<\/bdi> \/ <bdi>[^<]+<\/bdi><\/li>/);
      else expect(markup).not.toContain("<li>");
      if (language !== "en") {
        expect(html).not.toContain(TRADE_SAFETY_COPY.en.scope);
        expect(html).not.toContain(TRADE_SAFETY_COPY.en.packaging);
      }
    }
  });
});
