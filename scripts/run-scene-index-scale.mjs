import {register} from 'node:module';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
if(process.env.CARGOFIT_OFFLINE_LABEL_GUARD==='1')register('./offline-label-dependency-guard.mjs',import.meta.url);
const {indexPalletCargo}=await import('../lib/packing/scene-view-scope.ts');
const cases=[];
for(const size of [1000,5000,20000]){
 const ids=Array.from({length:size/10},(_,i)=>`p${i}`);
 const boxes=Array.from({length:size},(_,i)=>({id:`b${i}`,palletIds:[ids[Math.floor(i/10)]]}));
 const old=()=>ids.map(id=>boxes.filter(b=>b.palletIds.includes(id)));
 const next=()=>{const map=indexPalletCargo(boxes);return ids.map(id=>map.get(id)??[]);};
 assert.deepEqual(next(),old());old();next();
 const measure=fn=>{const times=[];for(let i=0;i<7;i++){const t=performance.now();fn();times.push(performance.now()-t);}return {medianMs:times.slice().sort((a,b)=>a-b)[3],runsMs:times};};
 const scan=measure(old),index=measure(next);cases.push({cartons:size,pallets:ids.length,identical:true,scan,index,medianRatio:scan.medianMs/index.medianMs});
}
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,scope:'Pallet membership lookup only; not WebGL FPS or rendering latency. Synthetic preconstructed memberships.',cases},null,2));
