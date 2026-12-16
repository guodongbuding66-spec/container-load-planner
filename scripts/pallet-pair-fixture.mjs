// Two locked units share a 4 m container. Each spec has only one spare.
export function palletPairFixture() {
  const config={presetId:"eur-1200-800",name:"EUR",length:1200,width:800,height:100,weight:24,
    maxLoad:1000,count:0,gap:0,layout:"long",allowFloorCargo:false,maxCargoHeight:1200};
  const container={id:"test",name:"Test",category:"container",length:4000,width:800,height:2400,
    maxWeight:1100,doorWidth:800,doorHeight:2400};
  const rule={maxPallets:2,stackLayers:1,maxTopLoadKg:0};
  const specs=[{...rule,id:"primary",config},{...rule,id:"mini",config:{...config,presetId:"mini",name:"Mini",length:800}}];
  const products=specs.map(({id,config:c},i)=>({id,name:c.name,sku:c.name,quantity:1,length:c.length,
    width:800,height:500,weight:i?176:276,stackable:true,maxStackLayers:0,priority:100,color:"#346789",rotationPolicy:"fixed"}));
  const palletBuild={config,mix:"single",maxPallets:8,stackLayers:1,maxTopLoadKg:0,
    primaryRule:{maxPallets:2},additionalSpecs:[specs[1]]};
  const settings={workflow:"palletized",strategy:"practical",palletBuild};
  const pallets=specs.map(({id,config:c},i)=>({id:"deck-"+i,specificationId:id,presetId:c.presetId,name:c.name,
    x:i*1200,y:0,z:0,dx:c.length,dy:800,dz:100,weight:24,maxLoad:1000,orientation:"LWH",locked:true}));
  const placements=products.map((p,i)=>({id:"carton-"+i,sku:p.sku,productId:p.id,x:i*1200,y:0,z:100,dx:p.length,
    dy:800,dz:500,layer:1,weight:p.weight,orientation:"LWH",locked:true,palletIds:[pallets[i].id]}));
  return {format:"cargo-fit-workspace",version:1,
    inputs:{...settings,container,products,mode:"mixed",customContainers:[],practicalTargetPercent:95,
      clearance:0,lengthUnit:"mm",weightUnit:"kg",targetVolumePercent:100,targetWeightPercent:100},
    coordinatePlan:{...settings,pallets,placements,
      palletization:{config,mix:"single",stackLayers:1,maxTopLoadKg:0,preparedCount:2,only:false,
        specifications:specs,preparedBySpecification:{primary:1,mini:1}}}};
}

// Three loaded decks, each specification has one spare.
export function palletTripleFixture(){
  const f=palletPairFixture();
  const {inputs,coordinatePlan:plan}=f;
  Object.assign(inputs.container,{length:5200,maxWeight:1500});
  const c={...inputs.palletBuild.config,presetId:"short",name:"Short",length:600};
  const spec={...inputs.palletBuild.additionalSpecs[0],config:c,id:"short"};
  inputs.palletBuild.additionalSpecs.push(spec);
  plan.palletization.specifications.push(spec);
  plan.palletization.preparedCount=3;
  Object.assign(plan.palletization.preparedBySpecification,{short:1});
  inputs.products.push({...inputs.products[0],length:600,id:"short",name:"Short",sku:"Short",weight:126});
  plan.pallets.push({...plan.pallets[0],id:"deck-2",specificationId:"short",name:"Short",presetId:"short",x:2000,dx:600});
  plan.placements.push({...plan.placements[0],id:"carton-2",sku:"Short",productId:"short",palletIds:["deck-2"],x:2000,dx:600,weight:126});
  return f;
}
