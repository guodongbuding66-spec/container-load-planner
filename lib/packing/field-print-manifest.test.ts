import {expect,it} from "vitest";
import {runInNewContext} from "node:vm";
import {pack} from "./engine";
import {offlineFieldHtml} from "./field-report";

it.each([true,false])("prints all manifest rows then restores open=%s, without changing progress",open=>{
  const plan=pack({mode:"mixed",strategy:"practical",clearance:0,container:{id:"c",name:"C",length:2000,width:900,height:1000,doorWidth:900,doorHeight:900,maxWeight:1000},
    products:[{id:"p",sku:"QA",name:"Test",length:500,width:200,height:100,weight:10,quantity:3,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,color:"#338877"}]});
  const html=offlineFieldHtml(plan,undefined,{lengthUnit:"in",weightUnit:"lb"}),manifest={open},events=new Map<string,()=>void>(),nodes=new Map<string,Record<string,unknown>>();
  const node=(id:string)=>{if(id==="full-manifest")return manifest;if(!nodes.has(id))nodes.set(id,{replaceChildren:()=>{},setAttribute:()=>{},append:()=>{}});return nodes.get(id)!;};
  runInNewContext(html.split("<script>")[1].split("</script>")[0],{window:{addEventListener:(event:string,callback:()=>void)=>events.set(event,callback)},document:{getElementById:node,createElementNS:()=>({setAttribute:()=>{}})},localStorage:{getItem:()=>null,setItem:()=>{}}});
  expect(plan.placements).toHaveLength(3);
  expect(html.match(/id="full-manifest">([^]*?)<\/details>/)?.[1].match(/<tr>/g)).toHaveLength(4);
  const progress=nodes.get("progress")!.textContent;
  events.get("beforeprint")!();events.get("beforeprint")!();expect(manifest.open).toBe(true);
  events.get("afterprint")!();expect(manifest.open).toBe(open);expect(nodes.get("progress")!.textContent).toBe(progress);
});
