import * as THREE from "three";
import type {PackagingPart} from "./packaging";
import {physicalSize,type Frame} from "./pose-frame";
import {studioLocalPointToWorld} from "./studio-rotation";
/** Physical part edges in world coordinates, independent of triangle/material groups. */
export function packagingWireframeGeometry(parts:readonly (PackagingPart & Frame)[],scale:number,offset:THREE.Vector3){
 const vertices:number[]=[];
 const edges=[[0,1],[1,3],[3,2],[2,0],[4,5],[5,7],[7,6],[6,4],[0,4],[1,5],[2,6],[3,7]];
 for(const p of parts){
  const [dx,dy,dz]=physicalSize(p);
  const corners=[0,dx].flatMap(x=>[0,dz].flatMap(z=>[0,dy].map(y=>{
   const [u,v,h]=p.yawDeg?studioLocalPointToWorld(p,[x,y,z]):[p.x+x,p.y+y,p.z+z];
   return [u*scale+offset.x,h*scale+offset.y,v*scale+offset.z];
  })));
  for(const [a,b] of edges)vertices.push(...corners[a],...corners[b]);
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geometry.computeBoundingSphere();return geometry;
}
