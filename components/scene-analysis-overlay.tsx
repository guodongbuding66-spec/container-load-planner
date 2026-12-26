"use client";
import { MetricLabel } from "./scene-details";
import { Edges } from "@react-three/drei";
import * as THREE from "three";
import type {Frame} from "../lib/packing/pose-frame";
import {sceneRotation} from "../lib/packing/scene-pose";
export type AnalysisRegion=Frame&{id:string;color:string;caption?:string;surface?:boolean};
export function SceneAnalysisOverlay({regions,scale,offset}:{regions:AnalysisRegion[];scale:number;offset:THREE.Vector3}){
  return <group name="scene-analysis-overlay">
    {regions.filter(b=>b.caption||b.id.startsWith("gap-")).map(b=><MetricLabel key={`label-${b.id}`}
      text={b.caption??`${b.dx.toFixed(1)} × ${b.dy.toFixed(1)} × ${b.dz.toFixed(1)} mm`}
      size={.12} position={[(b.x+b.dx/2)*scale+offset.x,(b.z+b.dz)*scale+offset.y+.1,(b.y+b.dy/2)*scale+offset.z]}/>)}
    {regions.map(b=><mesh key={b.id} name={b.id}
      rotation={b.surface?[-Math.PI/2,0,0]:sceneRotation(b)}
      position={[(b.x+b.dx/2)*scale+offset.x,(b.z+b.dz/2)*scale+offset.y,(b.y+b.dy/2)*scale+offset.z]}
      renderOrder={800} raycast={()=>{}}>
      {b.surface?<planeGeometry args={[b.dx*scale,b.dy*scale]}/>:<boxGeometry args={[(b.unrotated?.[0]??b.dx)*scale,(b.unrotated?.[2]??b.dz)*scale,(b.unrotated?.[1]??b.dy)*scale]}/>}
      <meshBasicMaterial color={b.color} side={b.surface?THREE.DoubleSide:THREE.FrontSide}
        transparent opacity={b.surface?.88:.18} depthWrite={false} depthTest={false}/>
      <Edges color={b.color} renderOrder={801}><lineBasicMaterial color={b.color} depthTest={false} transparent opacity={.8}/></Edges>
    </mesh>)}
  </group>;
}
