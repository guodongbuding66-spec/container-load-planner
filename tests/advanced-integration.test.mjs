import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
if(process.env.CARGOFIT_OFFLINE_LABEL_GUARD==='1')register('../scripts/offline-label-dependency-guard.mjs',import.meta.url);
const {allocateFleet}=await import('../lib/packing/fleet.ts');
const {validateFleet}=await import('../lib/packing/fleet-validation.ts');
const {fleetPool}=await import('../lib/packing/fleet-inventory.ts');
const {DEFAULT_PALLET_BUILD}=await import('../lib/packing/loading-workflow.ts');
const {packLoadingWorkflow}=await import('../lib/packing/pack-loading.ts');
const {auditPackingResult}=await import('../lib/packing/result-audit.ts');
const {restorePackingSnapshot,ENGINE_VERSION}=await import('../lib/packing/engine.ts');
const {DEFAULT_PACKAGING}=await import('../lib/packing/packaging.ts');
const c={id:'c',name:'Test',length:2000,width:1000,height:700,doorWidth:1000,doorHeight:700,maxWeight:1000};
const p={id:'p',sku:'P',name:'P',length:450,width:450,height:200,weight:10,quantity:24,priority:50,rotationPolicy:'fixed',allowedOrientations:['LWH'],stackable:true,maxStackLayers:0,maxTopLoadKg:100,color:'#337788'};
function fixture(){const build={...structuredClone(DEFAULT_PALLET_BUILD),maxPallets:1,primaryRule:{maxPallets:3},config:{...structuredClone(DEFAULT_PALLET_BUILD.config),length:1000,width:1000,height:100,weight:20,maxCargoHeight:400}};return {mode:'mixed',strategy:'maximum',workflow:'palletized',clearance:0,container:{...c},products:[{...p}],palletBuild:build};}
const opts=[{container:c,cost:100,available:5}];
test('global pallet total smaller than primary inventory leaves unmet order rather than throwing',()=>{const r=fixture(),f=allocateFleet(r,opts,5,'count');assert.equal(f.inventory.totalUsed,1);assert.equal(f.remaining[0].quantity,16);assert.equal(f.complete,false);assert.equal(validateFleet(r,f,opts,5).valid,true);assert.equal(fleetPool(r,f.loads).request.palletBuild.primaryRule.maxPallets,0);});
test('global total exhaustion still permits reserved loose cargo',()=>{const r=fixture();r.palletBuild.looseQuantities={p:16};const f=allocateFleet(r,opts,5,'count');assert.equal(f.inventory.totalUsed,1);assert.equal(f.inventory.loose[0].used,16);assert.equal(f.complete,true);assert.equal(validateFleet(r,f,opts,5).valid,true);});
test('global limit disables every additional packaging specification',()=>{const r=fixture();r.palletBuild.additionalSpecs=[{id:'extra',config:{...r.palletBuild.config,name:'Other'},maxPallets:3,stackLayers:1,maxTopLoadKg:0}];const f=allocateFleet(r,opts,5,'count');assert.equal(f.inventory.totalUsed,1);assert.equal(fleetPool(r,f.loads).request.palletBuild.additionalSpecs[0].maxPallets,0);});
test('cost mode retains inventory and source conservation with multiple vehicles',()=>{const r=fixture();r.palletBuild.maxPallets=3;r.palletBuild.looseQuantities={p:8};const options=[...opts,{container:{...c,id:'small',length:1000},cost:60,available:4}];const f=allocateFleet(r,options,5,'cost',undefined,{currency:'USD',packaging:{primary:12}});assert.equal(validateFleet(r,f,options,5).valid,true);assert.equal(f.complete,true);assert.ok(f.costs.total>0);});
for(const workflow of ['palletized','pallet-only'])for(const crate of [false,true])test(`${workflow} ${crate?'crate':'pallet'} source audit and restore`,()=>{const r=fixture();r.workflow=workflow;r.palletBuild.maxPallets=3;delete r.palletBuild.primaryRule;if(crate)r.palletBuild.config.packaging={...DEFAULT_PACKAGING,base:'corner-feet',enclosure:'frame',wallThickness:40,lid:true};const plan=packLoadingWorkflow(r);assert.equal(plan.validation.valid,true);assert.ok(plan.metrics.loadedCount>0);assert.equal(auditPackingResult(plan,r.products).hasErrors,false);assert.equal(restorePackingSnapshot(r,plan).validation.valid,true);});

const {BUILD_METADATA}=await import("../lib/packing/version-meta.ts");
test("actual solver and field-report version agree",()=>{assert.equal(ENGINE_VERSION,BUILD_METADATA.engineVersion);assert.equal(packLoadingWorkflow(fixture()).engineVersion,BUILD_METADATA.engineVersion);});
