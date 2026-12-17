import {expect,it} from "vitest";
import {oneLayerCrateFixture} from "../../tests/one-layer-crate-fixture";
import {packLoadingWorkflow} from "./pack-loading";
import {withPalletRecipe,previewPalletRecipe} from "./pallet-recipe";
import {palletSpecifications} from "./pallet-specifications";
import {palletPreviewInput} from "./pallet-preview";
function fixture(){
const r=oneLayerCrateFixture(), b=r.palletBuild!;
Object.assign(b.config,{length:1060,width:1060,height:144,weight:25,maxLoad:1000,maxCargoHeight:500,gap:0,name:"SET-2BOX-01-01 定制木箱",unitStacking:{enabled:true,maxLayers:0}});
Object.assign(b.config.packaging!,{wallThickness:30,lid:true,lidThickness:30,opacity:.43});
Object.assign(r.products[0],{id:"a",sku:"SET-2BOX-01-01",length:1000,width:500,height:500,quantity:100,weight:25});
r.products.push({...r.products[0],id:"b",sku:"SKU-002",height:300,quantity:0,autoQuantity:true,color:"#c46a30"});
b.maxPallets=200;b.primaryRule={maxPallets:200,cartonLimit:2,productIds:["a","b"]};
b.additionalSpecs=[{...palletSpecifications(b)[0],id:"second",config:{...b.config,name:"SKU-002"},productIds:["b"]}];
return r;
}

it("loads the applied SKU-002 recipe before a shared crate in the preview and final vehicle",()=>{
  const r=fixture(), b=r.palletBuild!;
  const trial=previewPalletRecipe({request:r,spec:{...palletSpecifications(b)[0],productIds:["b"]},groupKey:"sku:b",cartons:2,mode:"suggest"});
  expect([trial.config.length,trial.config.width,trial.height]).toEqual([1060,560,774]);
  const next=withPalletRecipe(b,"primary",{config:trial.config,cartonLimit:2,productIds:["b"],automaticQuantity:true},r.products);
  const plan=packLoadingWorkflow(JSON.parse(palletPreviewInput(r,next)));
  const extra=plan.pallets!.filter(p=>p.specificationId==="second");
  expect(plan.validation.valid).toBe(true);
  expect(plan.placements.filter(p=>p.productId==="a")).toHaveLength(100);
  expect(extra.length).toBeGreaterThan(0);
  for(const pallet of extra) expect(plan.placements.filter(p=>p.palletIds?.includes(pallet.id)).map(p=>p.sku)).toEqual(["SKU-002","SKU-002"]);
  expect(plan.placements).toEqual(packLoadingWorkflow({...r,palletBuild:next}).placements);
});
it("does not allocate a dedicated unit when its stock is exhausted",()=>{
  const r=fixture();
  r.palletBuild!.additionalSpecs![0].maxPallets=0;
  const plan=packLoadingWorkflow(r);
  expect(plan.pallets!.every(p=>p.specificationId==="primary")).toBe(true);
  expect(plan.placements.some(b=>b.productId==="b")).toBe(true);
});
