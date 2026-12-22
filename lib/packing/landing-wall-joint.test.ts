import { expect, it } from "vitest";
import { makeCutaway, type Primitive, type Rib } from "./landing-cutaway-scene";

for(const dims of [[5900,2352,2395],[12032,2350,2700]] as const){
 it("covers the welded rail transition without occupying cargo space at "+dims[0],()=>{
  const {shell,l,w}=makeCutaway([...dims]);
  const boxes=shell.filter((p):p is Primitive=>p.kind==="box");
  const sides=shell.filter((p):p is Rib=>p.kind==="rib");
  for(const face of sides){
   const normal=face.direction==="x"?2:0,axis=face.direction==="x"?0:2;
   const wall=normal===2?w/2:l/2;
   const flange=boxes.find(p=>p.mat==="frame"&&p.size[1]>=.038&&p.size[1]<=.040&&p.size[axis]>=face.span&&p.pos[1]-p.size[1]/2<face.y1&&p.pos[1]+p.size[1]/2>face.y1);
   expect(flange).toBeDefined();
   expect(flange!.pos[normal]+flange!.size[normal]/2).toBeLessThan(-wall);
   expect(flange!.pos[normal]-flange!.size[normal]/2).toBeLessThan(face.at-face.depth);
  }
 });
}
