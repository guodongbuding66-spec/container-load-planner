import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { packLoadingWorkflow } from "../lib/packing/pack-loading";
import { inspectLoadShortfall } from "../lib/packing/load-shortfall";
import { oneLayerCrateFixture } from "../tests/one-layer-crate-fixture";
import { orderCapacityFixture } from "../tests/order-capacity-fixture";
import { setAppLanguage } from "./language";
import { LoadingShortfall } from "./loading-shortfall";
import {transportSpaceName} from "./transport-space-name";
import {TRANSPORT_PRESETS} from "../lib/packing/transport-library";

afterEach(() => {
  vi.stubGlobal("document", {documentElement: {lang: ""}});
  setAppLanguage("zh");
  vi.unstubAllGlobals();
});

it("keeps a customer's literal pallet and space names even if they match a translatable term",()=>{
  vi.stubGlobal("document",{documentElement:{lang:""}});
  setAppLanguage("en");
  const request=oneLayerCrateFixture();
  Object.assign(request.palletBuild!.config,{presetId:"custom-simulated-load",name:"托盘"});
  const plan=packLoadingWorkflow(request);
  const html=renderToStaticMarkup(<LoadingShortfall plan={plan} products={request.products} onDetails={vi.fn()} onGuide={vi.fn()}/>);
  expect(html).toContain("托盘 · 125 mm allows one layer of REAL-1CTN");
  expect(html).toContain("托盘 · current rules keep loaded units at floor level");
  expect(transportSpaceName({id:"custom-test",name:"装柜预览"})).toBe("装柜预览");
  expect(transportSpaceName({id:TRANSPORT_PRESETS[0].id,name:"托盘"})).toBe("托盘");
  expect(transportSpaceName(TRANSPORT_PRESETS[0])).not.toMatch(/[\u3400-\u9fff]/u);
});

it("explains the reconstructed 16-carton result with different carton and pallet restrictions", () => {
  const request = oneLayerCrateFixture();
  const plan = packLoadingWorkflow(request);
  const report = inspectLoadShortfall(plan, request.products);
  expect(plan.metrics.loadedCount).toBe(16);
  expect(report).toMatchObject({remaining: 580, loadedPallets: 4, prepared: 50, waiting: 46, totalLimit: 50, ceiling: {current: 125}, floorOnly: {id: "primary"}});
  const props = {plan, products: request.products, onDetails: vi.fn(), onGuide: vi.fn()};
  const html = renderToStaticMarkup(<LoadingShortfall {...props}/>);
  expect(html).toContain("580 箱未装柜");
  expect(html).toContain("托内净高 125 mm，REAL-1CTN 只够一层纸箱");
  expect(html).toContain("当前整托规则仅允许底置");
  expect(html).toContain("查看详细诊断");
  vi.stubGlobal("document", {documentElement: {lang: ""}});
  setAppLanguage("en");
  const en = renderToStaticMarkup(<LoadingShortfall {...props}/>);
  expect(en).toContain("580 cartons still to load");
  expect(en).toContain("46 awaiting loading");
});

it("reports the prepared limit without suggesting a pallet is waiting when every prepared pallet loaded", () => {
  const request = oneLayerCrateFixture();
  request.palletBuild!.maxPallets = 1;
  const report = inspectLoadShortfall(packLoadingWorkflow(request), request.products);
  expect(report).toMatchObject({prepared: 1, waiting: 0, totalLimit: 1});
  expect(report?.floorOnly).toBeUndefined();
});

it("explains proven direct-load limits and leaves a complete order without a warning", () => {
  const base = orderCapacityFixture(3);
  const request = {...base, workflow: "direct" as const, palletBuild: undefined};
  const complete = packLoadingWorkflow(request);
  expect(inspectLoadShortfall(complete, request.products)).toBeNull();
  const blockedByWeight = packLoadingWorkflow({...request, container: {...request.container, maxWeight: 100}});
  expect(inspectLoadShortfall(blockedByWeight, request.products)).toMatchObject({remaining: 1, remainingKg: 16, weightBlocked: {weight: 42}});
  const tooShort = packLoadingWorkflow({...request, container: {...request.container, doorHeight: 100}});
  expect(inspectLoadShortfall(tooShort, request.products)?.fitBlocked?.reason).toContain("门洞");
});

it("explains an exact footprint deficit without claiming the order cannot fit after a replan",()=>{
  const request=orderCapacityFixture(2);
  request.workflow="direct";
  request.palletBuild=undefined;
  request.clearance=0;
  request.container={...request.container,length:2400,width:1300,height:200,doorWidth:1300,doorHeight:200};
  request.products[0]={...request.products[0],length:1270,width:660,height:110,minimumSupportRatio:1,rotationPolicy:"fixed"};
  const plan=packLoadingWorkflow(request);
  expect(plan.metrics.loadedCount).toBe(1);
  // Keep a recorded upright pose. The remaining floor has a 1130 mm runway.
  request.products[0].rotationPolicy="upright";
  const props={plan,products:request.products,onDetails:vi.fn(),onGuide:vi.fn()};
  const report=inspectLoadShortfall(plan,request.products);
  expect(report?.geometry).toMatchObject({planes:1,hasSpace:true,strips:[
    {width:660,length:1130,need:1270},{width:1270,length:1130,need:660}
  ]});
  expect(renderToStaticMarkup(<LoadingShortfall {...props}/>)).toContain("存在几何候选位");
  request.products[0].rotationPolicy="fixed";
  const zh=renderToStaticMarkup(<LoadingShortfall {...props}/>);
  expect(zh).toContain("差 140\u00a0mm");
  expect(zh).not.toContain("本次搜索未安置余货");
  vi.stubGlobal("document",{documentElement:{lang:""}});
  setAppLanguage("en");
  expect(renderToStaticMarkup(<LoadingShortfall {...props}/>)).toContain("140\u00a0mm short");
  request.products[0].minimumSupportRatio=.9;
  expect(inspectLoadShortfall(plan,request.products)?.geometry).toBeUndefined();
});
