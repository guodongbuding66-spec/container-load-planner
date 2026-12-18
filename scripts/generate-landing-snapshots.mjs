// Offline, public synthetic presets only. Keep the homepage out of the solver's runtime path.
// node --experimental-transform-types --import ./scripts/register-benchmark-test-loader.mjs scripts/generate-landing-snapshots.mjs [--check]
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pack,validatePacking} from '../lib/packing/engine.ts';
import {scanTransportGaps,hasBlockingInternalCargoGap,hasBlockingWallVoid} from '../lib/packing/transport-gaps.ts';
import {PUBLIC_WORKBENCH_CASES} from '../lib/packing/industry-cases.ts';
const file=new URL('../lib/packing/landing-snapshots.json',import.meta.url);
const snapshots={};
for(const key of ['compact-grid','shed-kit','pallet-crate','mixed-loose']){
 const {container,products}=PUBLIC_WORKBENCH_CASES[key];
 const p=pack({container,products,mode:'mixed',clearance:10,strategy:'practical'});
 assert.equal(p.validation.valid,true,key);
 assert.equal(validatePacking(p.placements,container,10,products,'practical','mixed').valid,true,key);
 assert.equal(p.placements.length,p.metrics.loadedCount);
 const styles=[],positions=[],styleIds=new Map();
 for(const b of p.placements){
   const style={sku:b.sku,color:b.color,dx:b.dx,dy:b.dy,dz:b.dz,weight:b.weight,orientation:b.orientation};
   const signature=JSON.stringify(style);
   if(!styleIds.has(signature)){styleIds.set(signature,styles.length);styles.push(style);}
   positions.push([styleIds.get(signature),b.x,b.y,b.z]);
 }
 const {loadedCount,requestedCount,grossWeight,effectiveVolume,volumeUtilization,centerOfGravity}=p.metrics;
 const {longitudinalRatio,lateralRatio,heightRatio}=centerOfGravity;
 // These two distances are PHYSICAL free space beyond the entire cargo envelope
 // at the high-X end/high-Y side; they do not measure interior holes or restraint.
 const endFreeMm=container.length-Math.max(...p.placements.map(b=>b.x+b.dx));
 const startFreeMm=Math.min(...p.placements.map(b=>b.x));
 const sideFreeMm=container.width-Math.max(...p.placements.map(b=>b.y+b.dy));
 const otherSideFreeMm=Math.min(...p.placements.map(b=>b.y));
 const scan=scanTransportGaps(p.placements,container,10);
 const geometryScreen={complete:scan.complete,internal:scan.complete?hasBlockingInternalCargoGap(scan):null,
  wall:scan.complete?hasBlockingWallVoid(scan):null,internalMaxMm:scan.complete?scan.largestInternalMm:null,
  cumulativeMm:scan.complete?scan.maxCumulativeMm:null,relativeToEnvelope:{startFreeMm,endFreeMm,otherSideFreeMm,sideFreeMm}};
 if(key==='compact-grid'){
  assert.equal(p.metrics.loadedCount,80);assert.equal(p.metrics.requestedCount,80);assert.equal(scan.complete,true);
  assert.equal(geometryScreen.internal,false);assert.equal(geometryScreen.wall,false);
 }
 snapshots[key]={styles,positions,geometryScreen,metrics:{loadedCount,requestedCount,grossWeight,effectiveVolume,volumeUtilization,centerOfGravity:{longitudinalRatio,lateralRatio,heightRatio}},geometryValid:p.validation.valid};
 console.log(key,loadedCount,'/',requestedCount,positions.length,'placements',styles.length,'styles');
}
const result=JSON.stringify(snapshots)+'\n';
if(process.argv.includes('--check'))assert.equal(await readFile(file,'utf8'),result,'Regenerate synthetic homepage snapshots after solving inputs change.');
else await writeFile(file,result);
