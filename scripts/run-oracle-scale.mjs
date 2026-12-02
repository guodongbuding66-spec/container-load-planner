import {verifyPackingOracle,countAabbCollisions} from '../lib/packing/benchmark-oracle.ts';
import {writeFileSync} from 'node:fs';
import {cpus} from 'node:os';
const out=process.argv.slice(2).find(a=>a.startsWith('--out='))?.slice(6)??'oracle-scale.json';
const container={id:'40hq',name:'40HQ reference',length:12032,width:2350,height:2700,doorWidth:2340,doorHeight:2597,maxWeight:28600};
const product={id:'P',sku:'P',name:'100 mm test carton',length:100,width:100,height:100,quantity:20000,weight:1,priority:50,rotationPolicy:'fixed',stackable:true,maxStackLayers:0,color:'#337788'};
const request={container,products:[product],mode:'mixed',strategy:'maximum',clearance:0};
const all=Array.from({length:20000},(_,i)=>({id:`p${i}`,productId:'P',sku:'P',name:'P',color:'#337788',x:i%120*100,y:Math.floor(i/120)%23*100,z:Math.floor(i/(120*23))*100,dx:100,dy:100,dz:100,weight:1,orientation:'LWH',layer:Math.floor(i/(120*23))+1}));
function naive(boxes){let collisions=0;for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];if(Math.min(a.x+a.dx,b.x+b.dx)-Math.max(a.x,b.x)>.5&&Math.min(a.y+a.dy,b.y+b.dy)-Math.max(a.y,b.y)>.5&&Math.min(a.z+a.dz,b.z+b.dz)-Math.max(a.z,b.z)>.5)collisions++;}return collisions;}
function timed(fn){const t=performance.now();const result=fn();return {ms:performance.now()-t,result};}
const rows=[];for(const size of [1000,4000,20000]){const boxes=all.slice(0,size);const payload={container,placements:boxes,summaries:[{productId:'P',loaded:size}],metrics:{grossWeight:size}};const oracle=timed(()=>verifyPackingOracle(payload,request));const sweep=timed(()=>countAabbCollisions(boxes));const exhaustive=timed(()=>naive(boxes));if(!oracle.result.passed||sweep.result!==exhaustive.result)throw Error('Oracle disagreement');rows.push({size,oracle,sweep,exhaustive});}
writeFileSync(out,JSON.stringify({coverage:'Manually constructed 100mm rectangular grid; oracle-only, not solver, renderer or physical field evidence. Collision comparison on identical coordinates with same 0.5mm threshold; one timing per size.',node:process.version,cpu:cpus()[0]?.model,rows},null,2));console.log(JSON.stringify(rows,null,2));
