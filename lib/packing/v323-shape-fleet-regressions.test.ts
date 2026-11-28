import {describe,it,expect} from 'vitest';
import {solveCylindricalHexagonalPacking,solveUTProfileInterlock} from './irregular-nesting-engine';
import {optimizeGlobalFleetWithLocks,type LockedFleetContainer} from './global-fleet-optimizer';
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from './presets';
const c={...CONTAINER_PRESETS[0],length:2000,width:1500,height:300};
const p={...SAMPLE_PRODUCTS[0],id:'a',sku:'DUP',length:600,width:400,height:300,weight:10,quantity:10};
const lock:LockedFleetContainer={label:'Actual 1',type:'20GP',lockedQuantitiesBySku:{DUP:5},volumeUtilPct:10,weightKg:50};
describe('Independent shape geometry and locked order conservation',()=>{
 it('fits upright wide shallow drums using axial length as height',()=>{
  const r=solveCylindricalHexagonalPacking(c,{diameterMm:400,lengthMm:100,weightKg:10,axis:'vertical'});
  expect(r.hcpCount).toBeGreaterThan(0);
  for(const b of r.placements){expect(b.cz+50).toBeLessThanOrEqual(290);expect(b.cx+200).toBeLessThanOrEqual(1980);}
 });
 it('rejects nonfinite geometry without claiming a verified layout',()=>{
  expect(solveCylindricalHexagonalPacking(c,{diameterMm:NaN,lengthMm:100,weightKg:10,axis:'vertical'}).zeroPenetrationVerified).toBe(false);
 });
 it('checks all generated cylinders beyond the previous 400 item sample',()=>{
  const r=solveCylindricalHexagonalPacking({...c,height:2000},{diameterMm:100,lengthMm:200,weightKg:0,axis:'vertical'});
  expect(r.hcpCount).toBeGreaterThan(400);expect(r.zeroPenetrationVerified).toBe(true);
  let minDistance=Infinity;
  for(let i=0;i<r.placements.length;i++) for(let j=i+1;j<r.placements.length;j++){
   const a=r.placements[i],b=r.placements[j];
   if(Math.abs(a.cz-b.cz)<200-1e-6)minDistance=Math.min(minDistance,Math.hypot(a.cx-b.cx,a.cy-b.cy));
  }
  expect(minDistance).toBeGreaterThanOrEqual(100-1e-6);
 });
 it('proves actual U and T solids do not overlap across wall thicknesses',()=>{
  for(const shape of ['U','T'] as const)for(const t of [20,90,190,210]){
   const L=600,H=450,W=400;
   const r=solveUTProfileInterlock(CONTAINER_PRESETS[2],{shape,outerLengthMm:L,outerWidthMm:W,outerHeightMm:H,wallThicknessMm:t,weightKg:1});
   const bars=shape==='U' ? [[0,0,L,t],[0,t,t,H],[L-t,t,L,H]] : [[0,H-t,L,H],[(L-t)/2,0,(L+t)/2,H-t]];
   const [dx,dz]=r.pairOffsetMm;
   for(const a of bars)for(const b of bars){
    const second=[L-b[2]+dx,H-b[3]+dz,L-b[0]+dx,H-b[1]+dz];
    const overlapX=Math.min(a[2],second[2])-Math.max(a[0],second[0]);
    const overlapZ=Math.min(a[3],second[3])-Math.max(a[1],second[1]);
    expect(overlapX>1e-6 && overlapZ>1e-6).toBe(false);
   }
   expect(r.zeroOverlapVerified).toBe(true);
  }
 });
 it('rejects impossible walls instead of silently shrinking the product',()=>{
  expect(solveUTProfileInterlock(c,{shape:'U',outerLengthMm:600,outerWidthMm:400,outerHeightMm:450,wallThicknessMm:350,weightKg:1}).zeroOverlapVerified).toBe(false);
 });
 it('subtracts a locked product row once even when SKU repeats',()=>{
  const r=optimizeGlobalFleetWithLocks([p,{...p,id:'b'}],[{...lock,lockedQuantitiesByProductId:{a:5}}]);
  expect(r.totalLockedCartons).toBe(5);expect(r.totalUnlockedCartons).toBe(15);expect(r.conservationVerified).toBe(true);
 });
 it('rejects ambiguous SKU-only locks rather than losing an order row',()=>{
  expect(()=>optimizeGlobalFleetWithLocks([p,{...p,id:'b'}],[lock])).toThrow(/product ID/);
 });
 it.each([-1,1.5,NaN,Infinity,11])('rejects invalid or excessive locked quantity %s',q=>{
  expect(()=>optimizeGlobalFleetWithLocks([p],[{...lock,lockedQuantitiesBySku:{DUP:q}}])).toThrow();
 });
 it('rejects unknown locks and inconsistent identity totals',()=>{
  expect(()=>optimizeGlobalFleetWithLocks([p],[{...lock,lockedQuantitiesBySku:{UNKNOWN:5}}])).toThrow();
  expect(()=>optimizeGlobalFleetWithLocks([p],[{...lock,lockedQuantitiesByProductId:{a:4}}])).toThrow();
 });
});
