import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tryLayoutSceneLabel,labelsOverlap} from '../lib/packing/scene-label-layout.ts';
const desired={x:100,y:100,width:110,height:22};
for(const viewport of [{width:320,height:245},{width:1920,height:800}])test(`12 clustered labels fit ${viewport.width}x${viewport.height} without collision`,()=>{
  const occupied=[];for(let i=0;i<12;i++){const rect=tryLayoutSceneLabel({...desired,x:-40,y:viewport.height-10},viewport,occupied);assert.ok(rect);assert.ok(rect.x>=8&&rect.y>=8&&rect.x+rect.width<=viewport.width-8+1e-9&&rect.y+rect.height<=viewport.height-8+1e-9);assert.ok(!occupied.some(o=>labelsOverlap(rect,o)));occupied.push(rect);}
});
test('fully occupied viewport hides excess annotation',()=>{const v={width:126,height:38},r=tryLayoutSceneLabel(desired,v,[]);assert.ok(r);assert.equal(tryLayoutSceneLabel(desired,v,[r]),null);});
test('wide label scales uniformly instead of distorting its text',()=>{const r=tryLayoutSceneLabel({x:0,y:10,width:400,height:40},{width:220,height:200},[]);assert.ok(r);assert.ok(Math.abs(r.width/r.height-10)<1e-9);assert.equal(r.width,204);});
test('invalid or unreadably small viewport hides label',()=>{for(const v of [{width:NaN,height:200},{width:0,height:200},{width:200,height:20}])assert.equal(tryLayoutSceneLabel(desired,v,[]),null);assert.equal(tryLayoutSceneLabel({...desired,x:Infinity},{width:500,height:400},[]),null);});
test('crowded labels stay disjoint or are omitted, never forcibly placed',()=>{const occupied=[],v={width:390,height:250};let hidden=0;for(let i=0;i<100;i++){const r=tryLayoutSceneLabel({x:195,y:125,width:70+i%5*10,height:22},v,occupied);if(!r){hidden++;continue;}assert.ok(!occupied.some(o=>labelsOverlap(r,o)));occupied.push(r);}assert.ok(hidden>0);assert.ok(occupied.length>=12);});
test('label placement deterministic and does not mutate input',()=>{const occupied=[{x:100,y:100,width:110,height:22}],before=JSON.stringify(occupied),v={width:500,height:400};assert.deepEqual(tryLayoutSceneLabel(desired,v,occupied),tryLayoutSceneLabel(desired,v,occupied));assert.equal(JSON.stringify(occupied),before);});
let seq=0;
async function probe(context){const calls=[];globalThis.document={createElement:()=>({getContext(kind){calls.push(kind);return context(kind);}})};try{const {supportsWebGL}=await import(`../lib/packing/webgl-support.ts?case=${seq++}`);return {supported:supportsWebGL(),calls};}finally{delete globalThis.document;}}
test('WebGL1-only device is rejected without probing unsupported renderer',async()=>{assert.deepEqual(await probe(kind=>kind==='webgl'?{}:null),{supported:false,calls:['webgl2']});});
test('WebGL2 device accepted and probe releases its context',async()=>{let released=0;assert.deepEqual(await probe(()=>({getExtension:name=>name==='WEBGL_lose_context'?{loseContext(){released++;}}:null})),{supported:true,calls:['webgl2']});assert.equal(released,1);});
test('graphics initialization exception falls back',async()=>{assert.deepEqual(await probe(()=>{throw Error('GPU disabled');}),{supported:false,calls:['webgl2']});});
const {cartonTextureEdge,cartonTextureEstimateBytes}=await import('../lib/packing/scene-texture-budget.ts');
test('small batches preserve full texture resolution',()=>{assert.equal(cartonTextureEdge(1,false),1024);assert.equal(cartonTextureEdge(1,true),256);});
test('dense batch face resolution stays within estimated budget until minimum edge',()=>{for(const reduced of [true,false])for(const batches of [1,4,16,64,256,1000]){const edge=cartonTextureEdge(batches,reduced);assert.ok([32,64,128,256,512,1024].includes(edge));assert.ok(edge===32||cartonTextureEstimateBytes(batches,edge)<=(reduced?16:64)*1024*1024);}});
test('texture resolution decreases monotonically as batch count rises',()=>{let prev=1024;for(let count=1;count<5000;count++){const next=cartonTextureEdge(count,false);assert.ok(next<=prev);prev=next;}});
