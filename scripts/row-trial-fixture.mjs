export function rowFixture(lock=false){
  const container={id:"test",name:"Test",category:"container",length:3000,width:1200,height:1100,
    maxWeight:2000,doorWidth:1200,doorHeight:1100};
  const p={id:"a",name:"Sample",sku:"A",quantity:6,length:1000,width:600,height:400,
    weight:30,stackable:true,maxStackLayers:0,priority:100,color:"#346789",rotationPolicy:"fixed",minimumSupportRatio:1};
  const settings={workflow:"direct",strategy:"practical"};
  const placements=Array.from({length:6},(_,i)=>({id:"a-"+i,sku:p.sku,productId:p.id,x:Math.floor(i/2)*1000,
    y:i===2||i===3?0:300,z:i%2*400,dx:1000,dy:600,dz:400,layer:i%2+1,
    weight:30,orientation:"LWH",locked:lock||i<2||i>3}));
  return {format:"cargo-fit-workspace",version:1,
    inputs:{...settings,container,products:[p],mode:"mixed",customContainers:[],practicalTargetPercent:95,
      clearance:0,lengthUnit:"mm",weightUnit:"kg",targetVolumePercent:100,targetWeightPercent:100},
    coordinatePlan:{...settings,placements}};
}

export function topFixture(){
  const f=rowFixture();
  Object.assign(f.inputs.container,{height:1500,doorHeight:1500});
  f.inputs.products[0].quantity=5;
  f.coordinatePlan.placements=[[0,0],[0,1],[0,2],[1,0],[2,0]].map(([x,z],i)=>({
    ...f.coordinatePlan.placements[i],x:x*1000,y:300,z:z*400,layer:z+1,locked:false}));
  return f;
}

// Two adjacent tall stacks and two lower stacks. Redistributing both
// caps removes the end gap without increasing any SKU peak.
export function jointFixture(){
  const f=topFixture();
  f.inputs.container.length=4000;
  Object.assign(f.inputs.products[0],{quantity:8,maxTopLoadKg:60});
  const first=f.coordinatePlan.placements[0];
  f.coordinatePlan.placements=[3,3,1,1].flatMap((n,x)=>Array.from({length:n},(_,z)=>({
    ...first,id:"sample-"+x+"-"+z,x:x*1000,z:z*400,layer:z+1})));
  return f;
}

// A 100 mm-high reported gap lies inside a 700 mm-high opening over two
// adjoining supports. A 200 mm carton must extend above the reported patch.
export function refillFixture(){
  const f=rowFixture(true);
  Object.assign(f.inputs.container,{width:1000,doorWidth:1000});
  const base=f.inputs.products[0];
  f.inputs.products=[["A",1000,500,1],["B",1000,400,2],["C",2000,200,1]].map(([sku,length,height,quantity])=>({
    ...base,id:sku,sku,length,height,width:1000,quantity,maxTopLoadKg:30}));
  f.coordinatePlan.placements=[0,1,1].map((line,i)=>{
    const p=f.inputs.products[line];
    return {...f.coordinatePlan.placements[i],x:i*1000,y:0,z:0,layer:1,sku:p.sku,productId:p.id,dy:1000,dz:p.height};
  });
  return f;
}
