// Run on Node 22+. This reads public synthetic fixtures only and never computes a load.
import {writeFileSync} from 'node:fs';import {makeCutaway,doorAngle,cartonPose,crateCladding,ribSurface,cutawayFrame,CUTAWAY_DEFAULT_DOOR,CUTAWAY_FRAME_ASPECT,CUTAWAY_MATERIALS} from '../lib/packing/landing-cutaway-scene.ts';
import {PUBLIC_WORKBENCH_CASES} from '../lib/packing/industry-cases.ts';import snapshots from '../lib/packing/landing-snapshots.json' with {type:'json'};
const packages={};
for(const k of ['compact-grid','shed-kit','pallet-crate','mixed-loose']){
 const {length,width,height}=PUBLIC_WORKBENCH_CASES[k].container,dimsMm=[length,width,height],m=makeCutaway(dimsMm),s=snapshots[k];
 const shell=m.shell.map(p=>p.kind==='rib'?{...p,...ribSurface(p)}:p);
 const doors=m.doors.map(d=>({...d,angle:doorAngle(d.side,CUTAWAY_DEFAULT_DOOR),parts:d.parts.map(p=>p.kind==='rib'?{...p,...ribSurface(p,-d.side*m.w/4)}:p)}));
 const cartons=s.positions.map(([i,x,y,z],index)=>{
  const b={...s.styles[i],x,y,z},pose=cartonPose(b,m.l,m.w);
  return {...b,...pose,serializedPiece:index+1,cladding:k==='pallet-crate'?crateCladding(pose):null};
 });
 packages[k]={...m,shell,doors,cartons,frame:cutawayFrame(dimsMm),dimsMm,count:cartons.length};
}
writeFileSync(process.argv[2],JSON.stringify({packages,materials:CUTAWAY_MATERIALS,aspect:CUTAWAY_FRAME_ASPECT}));
