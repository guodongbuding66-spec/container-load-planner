import {simulateSavedUnits} from './saved-unit-trial';
import {parseWorkspaceBackup,restoreWorkspacePlans} from './workspace-file';
import assert from 'node:assert/strict';
import {it} from 'vitest';

it("preserves straight-entry capacity and restores every copy across 240 locked-floor cases",()=>{
  const config={presetId:"eur-1200-800",name:"EUR",length:1200,width:800,height:100,weight:24,
    maxLoad:1000,count:0,gap:0,layout:"long",allowFloorCargo:false,maxCargoHeight:1200};
  const container={id:"test",name:"Test",category:"container",length:6000,width:2400,height:2400,
    maxWeight:985,doorWidth:2400,doorHeight:2400};
  const product={id:"copy-test",name:"Sample",sku:"TEST",quantity:1,length:1200,width:800,height:500,
    weight:276,stackable:true,maxStackLayers:0,priority:100,color:"#346789",rotationPolicy:"fixed"};
  const palletBuild={config,mix:"single",maxPallets:14,stackLayers:1,maxTopLoadKg:0};
  const settings={workflow:"palletized",strategy:"practical",palletBuild};
  const pallet={id:"floor-pallet-1",presetId:config.presetId,name:config.name,x:1200,y:0,z:0,
    dx:1200,dy:800,dz:100,weight:24,maxLoad:1000,orientation:"LWH",locked:true};
  const carton={id:"carton-1",sku:product.sku,productId:product.id,x:1200,y:0,z:100,dx:1200,
    dy:800,dz:500,layer:1,weight:276,orientation:"LWH",locked:true,palletIds:[pallet.id]};
  const backup={format:"cargo-fit-workspace",version:1,
    inputs:{...settings,container,products:[product],mode:"mixed",customContainers:[],practicalTargetPercent:95,
      clearance:0,lengthUnit:"mm",weightUnit:"kg",targetVolumePercent:100,targetWeightPercent:100},
    coordinatePlan:{...settings,pallets:[pallet],placements:[carton],
      palletization:{config,mix:"single",stackLayers:1,maxTopLoadKg:0,preparedCount:1,only:false}}};

  let checked=0, improved=0, mixed=0;
  for(const length of [2000,2399,2400,3200,4000,4800,6000,12032])
  for(const width of [1200,1600,2000,2350,2400])
  for(const inset of [0,5,50])
  for(const x of [0,Math.floor((length-1200)/2)]){
    const context=JSON.stringify({length,width,inset,x});
    Object.assign(container,{length,width,doorWidth:width-2*inset,maxWeight:6500});
    pallet.x=carton.x=x;
    product.rotationPolicy="upright";
    config.layout="long";
    const baseline=simulateSavedUnits({backup:JSON.stringify(backup),id:pallet.id});
    config.layout="auto";
    const trial=simulateSavedUnits({backup:JSON.stringify(backup),id:pallet.id});
    assert(trial.added>=baseline.added,context);
    assert(trial.added<=trial.upper && trial.upper<=trial.stockBound,context);
    if(trial.added>baseline.added)improved++;
    if(trial.turned>0 && trial.turned<trial.added)mixed++;
    assert.equal(!!trial.copy,trial.added>0,context);
    if(trial.copy){
      const saved=restoreWorkspacePlans(trial.copy,parseWorkspaceBackup(trial.copy));
      assert(saved?.validation.valid && saved.pallets,context);
      assert.equal(saved.pallets.length,trial.added+1,context);
      assert.equal(saved.metrics.grossWeight,300*(trial.added+1),context);
      assert.equal(saved.pallets.filter(p=>p.orientation==="WLH").length,trial.turned,context);
      for(const p of saved.pallets){
        if(p.id===pallet.id){
          assert(p.x===x && p.y===0 && p.locked,context);
          continue;
        }
        assert(!p.locked && p.y>=inset && p.y+p.dy<=width-inset,context);
        assert(p.x>=x+1200 || p.y>=800,context);
      }
    }
    checked++;
  }
  assert.equal(checked,240);
  assert(improved>0 && mixed>0);
});
