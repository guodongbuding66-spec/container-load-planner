import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LoadingSceneFallback } from "./loading-scene-fallback";
import { TransportAppearanceProvider } from "./transport-appearance";
import { pack } from "../lib/packing/engine";
import type { PackingRequest, PlacedBox } from "../lib/packing/types";

const request:PackingRequest={workflow:"direct",mode:"mixed",strategy:"practical",clearance:0,
 container:{id:"vis",name:"Mixed visibility",category:"container",loadingAccess:"rear",length:1500,width:950,height:600,doorWidth:950,doorHeight:600,maxWeight:400},
 products:[
   {id:"base",sku:"BASE",name:"Base",priority:100,length:1200,width:750,height:100,quantity:1,weight:20,rotationPolicy:"fixed",stackable:true,maxStackLayers:3,color:"#ae4433"},
   {id:"top",sku:"TOP",name:"Top",priority:80,length:900,width:550,height:100,quantity:1,weight:2,rotationPolicy:"fixed",stackable:true,maxStackLayers:3,color:"#15817a"},
 ]};
const result=pack(request);
const visible=new Set(["base","top"]);
const view=(count:number,selected:PlacedBox|null=null,plan=result)=>renderToStaticMarkup(
 <TransportAppearanceProvider><LoadingSceneFallback result={plan} visibleProducts={visible} visibleCount={count} selected={selected} onSelect={()=>{}} /></TransportAppearanceProvider>,
);
const box=(h:string,sku:string)=>h.indexOf(`aria-label="${sku} `);
const text=(h:string,sku:string)=>h.indexOf(`>${sku}</text>`);
it("uses the nearest physical SKU badge during mixed-carton playback",()=>{
 expect(result.validation.valid).toBe(true);
 expect(result.placements.map(b=>[b.sku,b.z])).toEqual([["BASE",0],["TOP",100]]);
 const first=view(1);
 expect(text(first,"BASE")).toBeGreaterThan(box(first,"BASE"));
 expect(box(first,"TOP")).toBe(-1);
 for(const next of [view(2),view(2,result.placements[0])]){
   const upper=box(next,"TOP"),lowerText=text(next,"BASE"),upperText=text(next,"TOP");
   expect(upper).toBeGreaterThan(box(next,"BASE"));
   expect(upperText).toBeGreaterThan(upper);
   expect(lowerText).toBeLessThan(upper);
 }
});
it("paints the lower-shaped cargo silhouette before the next physical carton surface",()=>{
 const plan={...result,cargoDetails:{...result.cargoDetails,base:{...result.cargoDetails!.base,cargoShape:"cylinder" as const}}};
 const next=view(2,null,plan);
 const shape=next.indexOf('data-cargo-shape="cylinder"');
 expect(shape).toBeGreaterThan(box(next,"BASE"));
 expect(shape).toBeLessThan(box(next,"TOP"));
 expect(next.indexOf("fill-rule=\"nonzero\"",shape)).toBeLessThan(box(next,"TOP"));
});
