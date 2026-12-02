import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyPackingOracle,countAabbCollisions,makeSupportLookup} from '../lib/packing/benchmark-oracle.ts';
import {evaluateCompetitorSubmission} from '../lib/packing/benchmark-integrity.ts';
const container={id:'C',name:'C',length:1000,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:25};
const product={id:'a',sku:'A',name:'A',length:100,width:100,height:100,weight:10,quantity:5,priority:50,rotationPolicy:'fixed',stackable:true,maxStackLayers:0,color:'#fff'};
const request={container,products:[product],mode:'mixed',strategy:'maximum',clearance:0};
const box=(id,x=0,y=0,z=0,extra={})=>({id,productId:'a',sku:'A',name:'A',color:'#fff',x,y,z,dx:100,dy:100,dz:100,weight:10,orientation:'LWH',layer:1,...extra});
const check=(boxes,req=request,extra={})=>verifyPackingOracle({container,placements:boxes,summaries:[{productId:'a',loaded:boxes.length}],metrics:{grossWeight:0},...extra},req);
test('result cannot enlarge the requested container',()=>{const r=check([box('1',950)],request,{container:{...container,length:2000}});assert.equal(r.oobCount,1);assert.equal(r.passed,false);});
test('result cannot inflate payload',()=>{const r=check([box('1'),box('2',100),box('3',200)],request,{container:{...container,maxWeight:1000}});assert.equal(r.weightOverLimit,true);});
test('source unit weights prevent falsified payload',()=>{assert.equal(check([box('1',0,0,0,{weight:0}),box('2',100,0,0,{weight:0}),box('3',200,0,0,{weight:0})]).weightOverLimit,true);});
test('effective internal bounds reserve both side gaps and rear clearance',()=>{const req={...request,clearance:10,container:{...container,rearDoorClearanceMm:20}};assert.equal(check([box('1',860,880,0)],req).passed,true);assert.equal(check([box('1',861)],req).passed,false);assert.equal(check([box('1',0,881)],req).passed,false);});
test('2 mm airborne floor box fails',()=>assert.equal(check([box('1',0,0,2)]).floatingCount,1));
test('5 mm interlayer air gap fails',()=>assert.equal(check([box('1'),box('2',0,0,105)]).floatingCount,1));
test('contact tolerance permits a 0.4 mm mismatch',()=>assert.equal(check([box('1'),box('2',0,0,100.4)]).passed,true));
test('unknown cargo and duplicate identifiers fail',()=>{assert.equal(check([box('1',0,0,0,{productId:'ghost'})]).passed,false);assert.equal(check([box('1'),box('1',100)]).passed,false);});
test('unknown and duplicate summary records fail',()=>assert.equal(check([box('1')],request,{summaries:[{productId:'a',loaded:1},{productId:'a',loaded:1},{productId:'ghost',loaded:0}]}).passed,false));
test('support height lookup agrees with exhaustive contact check across bin boundaries',()=>{const faces=Array.from({length:100},(_,i)=>({x:0,y:0,dx:1,dy:1,topZ:(i-30)*0.17}));const lookup=makeSupportLookup(faces,.5);for(let i=-50;i<100;i++){const z=i*.13;assert.deepEqual(lookup(z).map(f=>f.topZ).sort((a,b)=>a-b),faces.filter(f=>Math.abs(f.topZ-z)<=.5).map(f=>f.topZ));}});
test('sweep collision count equals exhaustive calculation on 80 seeded mixed geometries',()=>{let seed=31;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);for(let n=0;n<80;n++){const boxes=Array.from({length:70},(_,i)=>box(String(i),rand()*500,rand()*500,rand()*500,{dx:rand()*180+1,dy:rand()*180+1,dz:rand()*180+1}));let expected=0;for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];if(Math.min(a.x+a.dx,b.x+b.dx)-Math.max(a.x,b.x)>.5&&Math.min(a.y+a.dy,b.y+b.dy)-Math.max(a.y,b.y)>.5&&Math.min(a.z+a.dz,b.z+b.dz)-Math.max(a.z,b.z)>.5)expected++;}assert.equal(countAabbCollisions(boxes),expected);}});
test('external door clearance applies to the effective opening; open access uses interior',()=>{const scenario={scenarioId:'test',title:'test',timeBudgetMs:10,container:{...container,doorWidth:110},products:[product],clearanceMm:10};const submission={software:'Custom',softwareVersion:'1',scenarioId:'test',elapsedMs:1,placements:[box('1')]};assert.equal(evaluateCompetitorSubmission(scenario,submission).hardConstraintsPassed,false);assert.equal(evaluateCompetitorSubmission({...scenario,container:{...scenario.container,loadingAccess:'open'}},submission).hardConstraintsPassed,true);});

import {readFileSync} from 'node:fs';
import {BUILD_METADATA, RELEASE_VERSION} from '../lib/packing/version-meta.ts';
test('package, lockfile and visible metadata agree',()=>{const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));const lock=JSON.parse(readFileSync(new URL('../package-lock.json',import.meta.url),'utf8'));assert.equal(RELEASE_VERSION,pkg.version);assert.equal(BUILD_METADATA.appVersion,pkg.version);assert.equal(BUILD_METADATA.engineVersion,pkg.version);assert.equal(lock.version,pkg.version);assert.equal(lock.packages[''].version,pkg.version);assert.equal(BUILD_METADATA.apiSchemaVersion,'cargo-fit-api-v4.1');});

test('spatial support lookup equals exhaustive X and height contact candidates',()=>{const faces=Array.from({length:300},(_,i)=>({id:i,x:(i*31)%500-200,y:0,dx:1+i%70,dy:1,topZ:(i%17)*.17}));const lookup=makeSupportLookup(faces,.5);for(let i=0;i<200;i++){const z=(i%19)*.13,x=i*5-250,dx=1+i%63;const expected=faces.filter(f=>Math.abs(f.topZ-z)<=.5&&f.x<x+dx&&f.x+f.dx>x).map(f=>f.id).sort((a,b)=>a-b);assert.deepEqual(lookup(z,x,dx).map(f=>f.id).sort((a,b)=>a-b),expected);}});
