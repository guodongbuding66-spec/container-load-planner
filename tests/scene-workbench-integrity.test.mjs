import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectBoxes, EMPTY_SECTION, pointInSection, sectionBox, visibleCartonCount} from '../lib/packing/inspection.ts';
import {buildPalletPlaybackSteps, playbackSlider, palletStepIndexForCount, summarizePackingProgress} from '../lib/packing/progress.ts';
import {register} from 'node:module';
if(process.env.CARGOFIT_OFFLINE_LABEL_GUARD==='1')register('../scripts/offline-label-dependency-guard.mjs',import.meta.url);
const {indexPalletCargo,completePalletBounds,isolatedBounds,inspectionPallets}=await import('../lib/packing/scene-view-scope.ts');
const {visiblePlanPallets}=await import('../lib/packing/prebuilt-pallets.ts');
const {unitContentsKey}=await import('../lib/packing/unit-envelope.ts');
const pallet=(id,x=0)=>({id,name:id,presetId:'test',x,y:0,z:0,dx:400,dy:400,dz:50,weight:5,maxLoad:1000,orientation:'LWH'});
const box=(id,x=0,palletIds)=>({id,productId:'a',sku:'A',name:'A',color:'#123456',x,y:0,z:50,dx:100,dy:100,dz:100,weight:1,orientation:'LWH',layer:1,palletIds});
const plan={id:'test',workflow:'palletized',mode:'mixed',container:{length:2000,width:1000,height:1000},clearance:10,placements:[box('1',0,['p1']),box('2',100,['p1']),box('3',500,['p2']),box('4',600,['p2']),box('5',1000)],pallets:[pallet('p1'),pallet('p2',500),pallet('empty',1500)],palletization:{editRevision:1},setSummaries:[]};
const visible=new Set(['a']);
test('negative, fractional, non-finite and oversized cursors are bounded',()=>{for(const n of [-Infinity,Infinity,NaN,-1,-10])assert.equal(visibleCartonCount(n,5),0);assert.equal(visibleCartonCount(2.9,5),2);assert.equal(visibleCartonCount(99,5),5);assert.equal(inspectBoxes(plan,visible,-1,EMPTY_SECTION).length,0);assert.equal(summarizePackingProgress(plan,NaN).visibleCartons,0);});
test('whole-pallet playback shares complete steps and loose carton boundaries',()=>{const p=buildPalletPlaybackSteps(plan),slider=playbackSlider(p,0,5);assert.equal(slider.max,3);assert.deepEqual([0,1,2,3].map(slider.toCartonCount),[0,2,4,5]);assert.deepEqual([0,2,4,5].map(n=>playbackSlider(p,n,5).value),[0,1,2,3]);assert.equal(slider.toCartonCount(-1),0);assert.equal(slider.toCartonCount(100),5);});
test('ordinary plans retain carton-level control',()=>{const p=buildPalletPlaybackSteps({...plan,workflow:'direct'});const s=playbackSlider(p,3,5);assert.equal(s.max,5);assert.equal(s.value,3);assert.equal(s.toCartonCount(4),4);});
test('binary step lookup matches linear lookup over 20,000 steps',()=>{const p={isPalletMode:true,steps:Array.from({length:20000},(_,i)=>({visibleCount:(i+1)*3})),totalPallets:20000};for(let i=0;i<20000;i+=17){const n=i*3+1;assert.equal(palletStepIndexForCount(p,n),p.steps.findIndex(s=>s.visibleCount>=n)+1);}assert.equal(palletStepIndexForCount(p,999999),20000);assert.equal(palletStepIndexForCount(p,NaN),0);});
for(const [i,axis] of ['x','y','z'].entries())test(`section pick rejects hidden ${axis} hits in both directions`,()=>{const section={...EMPTY_SECTION,axis,percent:50},threshold=(i===2?0:-10)+[2000,1000,1000][i]/2;const p=[0,0,0];p[i]=threshold+1;assert.equal(pointInSection(p,plan,section),false);assert.equal(pointInSection(p,plan,{...section,reverse:true}),true);p[i]=threshold-1;assert.equal(pointInSection(p,plan,section),true);assert.equal(pointInSection(p,plan,{...section,reverse:true}),false);p[i]=threshold;assert.equal(pointInSection(p,plan,section),true);assert.equal(pointInSection(p,plan,{...section,reverse:true}),true);});
test('invalid coordinates never select a hidden object',()=>assert.equal(pointInSection([NaN,0,0],plan,EMPTY_SECTION),false));
test('indexed pallet members match exhaustive membership including multiple supports and duplicate IDs',()=>{const b=[...plan.placements,box('bridge',0,['p1','p2','p1'])],index=indexPalletCargo(b);for(const id of ['p1','p2','empty'])assert.deepEqual(index.get(id)??[],b.filter(x=>x.palletIds?.includes(id)));});
test('indexed measured envelope matches original full-cargo calculation and isolation',()=>{const p=structuredClone(plan);const pallet=p.pallets[0];pallet.measuredEnvelope={version:1,length:430,width:420,height:180,noseProtrusion:10,leftProtrusion:5,source:'test',date:'2026-12-01',contentsKey:unitContentsKey(pallet,p.placements.slice(0,2))};const index=indexPalletCargo(p.placements);assert.deepEqual(completePalletBounds(p,pallet,index),completePalletBounds(p,pallet));assert.equal(completePalletBounds(p,pallet,index).dx,430);const section={...EMPTY_SECTION,isolation:'pallet',target:'p1',axis:'x',percent:10};const cartons=inspectBoxes(p,visible,5,section);assert.deepEqual(isolatedBounds(p,section,cartons,inspectionPallets(p,5,section,cartons),index),sectionBox(completePalletBounds(p,pallet),p,section));});
test('edited empty deck appears only at full load while ordinary empty decks remain hidden',()=>{assert.deepEqual(visiblePlanPallets(plan,0),[]);assert.deepEqual(visiblePlanPallets(plan,2).map(x=>x.id),['p1']);assert.deepEqual(visiblePlanPallets(plan,5).map(x=>x.id),['p1','p2','empty']);assert.deepEqual(visiblePlanPallets({...plan,palletization:{}},5).map(x=>x.id),['p1','p2']);});
test('display operations never mutate solver coordinates or metrics',()=>{const before=JSON.stringify(plan);const s={...EMPTY_SECTION,axis:'x',percent:7};inspectBoxes(plan,visible,3,s);indexPalletCargo(plan.placements);playbackSlider(buildPalletPlaybackSteps(plan),3,5).toCartonCount(1);assert.equal(JSON.stringify(plan),before);});

const {compactSceneLayout}=await import('../lib/packing/scene-layout.ts');
test('wide docks trigger compact layout before the central view becomes too narrow',()=>{const prefs={leftOpen:true,rightOpen:true,leftWidth:300,rightWidth:380};assert.equal(compactSceneLayout(1000,prefs),true);assert.equal(compactSceneLayout(1116,prefs),true);assert.equal(compactSceneLayout(1546,prefs),true);assert.equal(compactSceneLayout(1547,prefs),false);assert.equal(compactSceneLayout(1116,prefs,true,true),false);assert.equal(compactSceneLayout(900,{...prefs,rightOpen:false}),false);assert.equal(compactSceneLayout(640,prefs),true);assert.equal(compactSceneLayout(0,prefs),true);assert.equal(compactSceneLayout(0,prefs,false),false);});

test('external and newly opened edit inspectors use the space they really occupy',()=>{
  const both={leftOpen:true,rightOpen:true,leftWidth:300,rightWidth:380};
  assert.equal(compactSceneLayout(1000,both,true,false,true),false);
  assert.equal(compactSceneLayout(860,{...both,rightOpen:false}),false);
  assert.equal(compactSceneLayout(860,both,true,true),true);
  assert.equal(compactSceneLayout(863,both,true,true),false);
});
