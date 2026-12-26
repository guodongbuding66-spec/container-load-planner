import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {embeddedPalletGeometry} from '../lib/packing/embedded-pallet-geometry.ts';
import {packagingRenderBatches} from '../lib/packing/packaging-render-batches.ts';
import {validOrientationSigns} from '../lib/packing/cargo-body.ts';
const local=[1200,800,950],origin=[10,20,30],height=144;
const codes=['LWH','LHW','WLH','WHL','HLW','HWL'];
const sample=(orientation,orientationSigns)=>{const d=[...orientation].map(c=>local['LWH'.indexOf(c)]);return {id:'A',x:10,y:20,z:30,dx:d[0],dy:d[1],dz:d[2],orientation,orientationSigns};};
const bounds=b=>[[b.x,b.x+b.dx],[b.y,b.y+b.dy],[b.z,b.z+b.dz]];
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
for(const code of codes)test(`${code}: all four proper signed rotations preserve body and physical base envelope`,()=>{
 let count=0;
 for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
  const signs=[x,y,z];if(!validOrientationSigns(code,signs))continue;count++;
  const box=sample(code,signs),before=JSON.stringify(box),{body,parts}=embeddedPalletGeometry(box,height),b=bounds(box),h=code.indexOf('H');
  assert.equal(parts.length,20);const bodyBounds=bounds(body);approx(bodyBounds[h][1]-bodyBounds[h][0],local[2]-height);
  for(const part of [body,...parts])for(const [i,[a,c]] of bounds(part).entries()){assert.ok(a>=b[i][0]-1e-7);assert.ok(c<=b[i][1]+1e-7);assert.ok(c>a);}
  if(signs[h]===-1){approx(bodyBounds[h][0],origin[h]);approx(Math.min(...parts.map(p=>bounds(p)[h][0])),bodyBounds[h][1]);approx(Math.max(...parts.map(p=>bounds(p)[h][1])),b[h][1]);}
  else {approx(bodyBounds[h][1],b[h][1]);approx(Math.max(...parts.map(p=>bounds(p)[h][1])),bodyBounds[h][0]);approx(Math.min(...parts.map(p=>bounds(p)[h][0])),origin[h]);}
  assert.deepEqual(embeddedPalletGeometry(box,height,false),{body,parts:[]});assert.equal(JSON.stringify(box),before);
 }
 assert.equal(count,4);
});
test('default odd orientation uses canonical sign; no sign required for ordinary base',()=>{const b=sample('LHW');assert.deepEqual(embeddedPalletGeometry(b,height),embeddedPalletGeometry({...b,orientationSigns:[-1,1,1]},height));});
test('missing, nonfinite and out-of-envelope base heights retain whole cargo',()=>{const b=sample('LWH');for(const h of [undefined,0,-1,Infinity,NaN,950,951]){const g=embeddedPalletGeometry(b,h);assert.deepEqual(g.body,{x:b.x,y:b.y,z:b.z,dx:b.dx,dy:b.dy,dz:b.dz});assert.equal(g.parts.length,0);}});
test('thin base retains legacy solid board and exact fractional height',()=>{const b=sample('LWH',[1,-1,-1]),g=embeddedPalletGeometry(b,25.5);assert.equal(g.parts.length,1);approx(g.parts[0].dz,25.5);approx(g.parts[0].z+g.parts[0].dz,b.z+b.dz);});
test('size batches retain distinct sizes and do not depend on playback order or IDs',()=>{const a={dx:10,dy:20,dz:30,id:1},b={...a,id:2},c={...a,dx:10.1,id:3};const map=packagingRenderBatches([a,b,c]);assert.deepEqual(map.get('10:30:20'),[a,b]);assert.deepEqual([...map.keys()].sort(),[...packagingRenderBatches([c,b,a]).keys()].sort());assert.equal(packagingRenderBatches([a,b,c],true).get('unit').length,3);});
test('invalid sizes never produce geometry batches',()=>{const a={dx:1,dy:2,dz:3};for(const dx of [0,-1,NaN,Infinity])assert.equal(packagingRenderBatches([{...a,dx}]).size,0);assert.equal(packagingRenderBatches([{...a,dx:NaN}],true).size,0);});
test('large batch grouping preserves all members without duplicate ownership',()=>{const a=Array.from({length:20000},(_,i)=>({id:i,dx:i%10+100,dy:200,dz:22})),groups=packagingRenderBatches(a);assert.equal(groups.size,10);assert.equal(new Set([...groups.values()].flat().map(p=>p.id)).size,a.length);});
test('production scene uses full source dimensions and GPU clipping, not resized section boxes',()=>{
 const src=readFileSync(new URL('../components/container-scene.tsx',import.meta.url),'utf8');
 // One full-plan example sizes the materials; each actual visible source row
 // is resolved by ID and feeds the physical-body transform, not the cut box.
 assert.match(src,/const first=group\.example/);
 assert.match(src,/physicalSize\(sceneCargoGeometry\(first,group\.cargoType==="pallet"\?group\.baseHeight:0,false\)\.body/);
 assert.match(src,/for\(const box of cartons\)\{\s*const source=sourceById\.get\(box\.id\)/);
 assert.match(src,/updateCargoInstances\(mesh,labelRef\.current,group\.sources,scale,offset/);
 assert.match(src,/sources\.forEach\(\(source,index\)=>\{[\s\S]*?sceneCargoGeometry\(source,height,false\)\.body[\s\S]*?const \[dx,dy,dz\]=physicalSize\(box\);[\s\S]*?transform\.rotation\.set\(\.\.\.sceneRotation\(box\)\);[\s\S]*?transform\.scale\.set\(dx\*scale,dz\*scale,dy\*scale\)/);
 assert.match(src,/const dims=bodyDimensions/);
 assert.doesNotMatch(src,/\$\{box\.dx\}:\$\{box\.dy\}:\$\{box\.dz\}/);
 assert.match(src,/<SectionGeometry/);
 assert.match(src,/<EmbeddedPalletStructures/);
});
test('shared base renderer uses stable size components, scoped pick and real owner ID',()=>{
 const src=readFileSync(new URL('../components/scene-details.tsx',import.meta.url),'utf8');
 assert.match(src,/<PackagingSizeBatch key=\{key\} sizeId=\{key\}/);
 assert.match(src,/onSelect\(part\.ownerId,point,e\.shiftKey\)/);
 assert.match(src,/if\(acceptPoint&&!acceptPoint\(point\)\)return/);
 // Registration now takes place inside the per-part callback, after pushing
 // a real part, so empty recipes still cannot allocate empty render groups.
 const palletRenderer=src.slice(src.indexOf('export function PalletStructures'),src.indexOf('export function EmbeddedPalletStructures'));
 assert.match(palletRenderer,/sceneCrateParts\(pallet,!props\.wireframe\)\.forEach\(\(part,i\)=>\{[\s\S]*?group\.parts\.push\(\{\.\.\.part,ownerId:pallet\.id,[^\n]*\}\);\s*map\.set\(key,group\);\s*\}\);/);
});
