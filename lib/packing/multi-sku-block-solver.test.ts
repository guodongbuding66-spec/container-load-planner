import {expect,it,vi} from "vitest";
import {solveMultiSkuBlockPacking,type MultiSkuBlockContext} from "./multi-sku-block-solver";
import type {PlacedBox,ProductInput} from "./types";

it("skips identical product sequences without dropping a distinct search ordering",()=>{
  const clock=vi.spyOn(Date,"now").mockReturnValue(1);
  try {
    const container={id:"test",name:"Test",length:2400,width:1200,height:1200,doorWidth:1200,doorHeight:1200,maxWeight:1000};
    const products:ProductInput[]=[
      {id:"tall",sku:"tall",name:"Tall",color:"#377",length:400,width:400,height:600,quantity:4,weight:5,rotationPolicy:"upright",maxStackLayers:0,priority:2,stackable:true},
      {id:"wide",sku:"wide",name:"Wide",color:"#755",length:600,width:600,height:200,quantity:4,weight:5,rotationPolicy:"upright",maxStackLayers:0,priority:1,stackable:true},
    ];
    const scorePlan=vi.fn((boxes:PlacedBox[])=>boxes.length);
    const ctx:MultiSkuBlockContext={
      request:{container,products,mode:"mixed",clearance:0,strategy:"maximum"},container,strategy:"maximum",maxVisible:30,
      orientationsOf:p=>[{dx:p.length,dy:p.width,dz:p.height,label:"upright"}],
      maxStackLayersOf:()=>0,
      makePlacement:(p,i,point,o,layer)=>({...point,id:p.id+"-"+i,productId:p.id,name:p.name,color:p.color,sku:p.sku,weight:p.weight,dx:o.dx,dy:o.dy,dz:o.dz,orientation:o.label,layer}),
      validate:()=>true,scorePlan,
    };
    expect(solveMultiSkuBlockPacking(ctx)).toHaveLength(8);
    expect(scorePlan).toHaveBeenCalledTimes(4); // one unique ranking, four search modes
    scorePlan.mockClear();
    ctx.request.products=products.map(p=>({...p,priority:1}));
    expect(solveMultiSkuBlockPacking(ctx)).toHaveLength(8);
    expect(scorePlan).toHaveBeenCalledTimes(8); // different volume/base-area rankings are retained
  } finally {
    clock.mockRestore();
  }
});
