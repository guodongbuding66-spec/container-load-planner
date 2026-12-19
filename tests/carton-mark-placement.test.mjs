import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CARTON_FACE_BASES,cartonMarkFace,cartonMarkPlacement} from '../lib/packing/carton-mark-placement.ts';
import {cartonTextureEdge,cartonTextureEstimateBytes} from '../lib/packing/scene-texture-budget.ts';
const codes=['LWH','LHW','WLH','WHL','HLW','HWL'];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const permutationSign=code=>{const a=[...code].map(c=>'LWH'.indexOf(c));return ((a[0]>a[1])+(a[0]>a[2])+(a[1]>a[2]))%2?-1:1;};
const dimensions={L:1200,W:800,H:600};
for(const code of codes)test(`${code}: four proper rotations × six faces preserve original height and handedness`,()=>{
 let cases=0;
 for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1]){
  if(a*b*c!==permutationSign(code))continue;cases++;const signs=[a,b,c];const threeOrder=[0,2,1];const dims=threeOrder.map(i=>dimensions[code[i]]);let front=0,side=0,blank=0;
  for(const [i,base] of CARTON_FACE_BASES.entries()){
   const mapping=cartonMarkFace(code,signs,i),normal=code[threeOrder[base.normal]];
   if(normal==='H'){assert.equal(mapping.face,undefined);blank++;continue;}
   assert.equal(mapping.face,normal==='W'?'front':'side');if(mapping.face==='front')front++;else side++;
   const p=cartonMarkPlacement(dims[base.horizontal],dims[base.vertical],321,173,250,80,mapping.rotation);
   const [m00,m10,m01,m11]=p.matrix;
   const up=[0,0,0];up[base.horizontal]=-m01/(321/dims[base.horizontal])*base.u;up[base.vertical]=-m11/(173/dims[base.vertical])*base.v;
   const axis=threeOrder.indexOf(code.indexOf('H'));for(let j=0;j<3;j++)near(up[j],j===axis?signs[code.indexOf('H')]:0);
   assert.ok(m00*m11-m01*m10>0);assert.equal(p.fit,1);
  }
  assert.deepEqual([front,side,blank],[2,2,2]);
 }
 assert.equal(cases,4);
});
test('default orientations match canonical signed permutation',()=>{for(const code of codes){const signs=[...code].map(d=>d==='L'?permutationSign(code):1);for(let i=0;i<6;i++)assert.deepEqual(cartonMarkFace(code,undefined,i),cartonMarkFace(code,signs,i));}});
test('opposite faces respect their actual UV horizontal directions',()=>{for(const code of codes)for(const i of [0,2,4]){const a=cartonMarkFace(code,undefined,i),b=cartonMarkFace(code,undefined,i+1);if(a.rotation===90||a.rotation===270)assert.equal((a.rotation+(CARTON_FACE_BASES[i].u===CARTON_FACE_BASES[i+1].u?0:180))%360,b.rotation);}});
test('exact-size board no longer shrinks two percent in any rotation',()=>{for(const rot of [0,90,180,270]){const turned=rot%180!==0,p=cartonMarkPlacement(turned?80:250,turned?250:80,1024,331,250,80,rot);assert.equal(p.fit,1);assert.equal(p.width,250);assert.equal(p.height,80);}});
test('oversize artwork fits uniformly and centered on both axes',()=>{for(const rot of [0,90,180,270]){const p=cartonMarkPlacement(100,60,99,57,250,80,rot);assert.ok(p.fit<1);near(p.width/p.height,250/80);const [a,b,c,d,x,y]=p.matrix;const corners=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([i,j])=>[x+a*i*p.width/2+c*j*p.height/2,y+b*i*p.width/2+d*j*p.height/2]);for(const [u,v] of corners){assert.ok(u>=-1e-8&&u<=99+1e-8&&v>=-1e-8&&v<=57+1e-8);}}});
test('extreme aspect and rounded raster keep independent pixel/mm scales',()=>{for(const rot of [0,90,180,270]){const p=cartonMarkPlacement(1500,10,256,8,8,5,rot);const [a,b,c,d]=p.matrix;near(Math.hypot(a*1500/256,b*10/8),1);near(Math.hypot(c*1500/256,d*10/8),1);near(a*c*(1500/256)**2+b*d*(10/8)**2,0);}});
test('invalid numeric inputs and face index rejected',()=>{for(const bad of [NaN,Infinity,0,-1])for(let i=0;i<6;i++){const n=[100,100,100,100,50,20];n[i]=bad;assert.equal(cartonMarkPlacement(...n,0),undefined);}assert.equal(cartonMarkFace('bad',undefined,0),undefined);assert.equal(cartonMarkFace('LWH',undefined,6),undefined);assert.equal(cartonMarkPlacement(100,100,100,100,50,20,45),undefined);});
test('six-map estimate doubles old three-map estimate and honors soft budget',()=>{for(const reduced of [false,true])for(const n of [1,10,100,1000]){const edge=cartonTextureEdge(n,reduced,6);assert.ok(edge<=cartonTextureEdge(n,reduced,3));assert.ok(edge===32||cartonTextureEstimateBytes(n,edge,6)<=(reduced?16:64)*1024**2);assert.equal(cartonTextureEstimateBytes(n,edge,6),2*cartonTextureEstimateBytes(n,edge,3));}});
test('actual scene uses six maps with signed orientation, physical transform and full original body',()=>{const s=readFileSync(new URL('../components/container-scene.tsx',import.meta.url),'utf8'),d=readFileSync(new URL('../components/scene-details.tsx',import.meta.url),'utf8');assert.match(s,/cartonPhysicalMarkFace\(group\.orientation,group\.orientationSigns,index\)/);assert.match(s,/signed=!!artwork\|\|!!kraft/);assert.match(s,/if\(signed\)return \[0,1,2,3,4,5\]\.map\(build\)/);assert.match(s,/\(hasAuthoredMarks\|\|highQuality\)\?6:3/);assert.match(d,/ctx\.transform\(\.\.\.placement\.matrix\)/);assert.doesNotMatch(d,/maxW\*\.98/);});
