"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import { prismData, transportWire } from "../lib/packing/uld-model";
import { createTransportParts, TRANSPORT_COLORS, transportOpacity, type TransportDisplayMode, type TransportPart } from "../lib/packing/transport-model";
import {
  createTransportDetailGeometry, loadTransportTextures, subscribeTransportTextures,
  transportDetailedMaterial, transportServerTextures, transportSurface, transportTextureSnapshot, type TransportSurface,
} from "../lib/packing/transport-materials";
import type { ContainerSpec } from "../lib/packing/types";

const noTextureSubscription=()=>()=>{};
type TransportTextures = ReturnType<typeof transportTextureSnapshot>;
type VisualProps={surface:TransportSurface;textures:TransportTextures;reduced:boolean};

function TransportFinish({ part, opacity, surface, textures, reduced }: VisualProps & { part:TransportPart;opacity:number }) {
  const material=useMemo(()=>reduced?null:transportDetailedMaterial(part,surface,textures),[part,surface,textures,reduced]);
  // A fresh shader is needed on the first texture upload.
  return <meshStandardMaterial key={String(!!material?.normalMap)} {...(material??{
    color:TRANSPORT_COLORS[part.role],roughness:part.profile ? .72 : part.role==="glass"?.2:.82,
    metalness:part.profile ? .28 : part.role==="body"||part.role==="frame"?.26:0,
  })} envMapIntensity={.66} transparent={opacity<1} opacity={opacity} depthWrite={opacity===1}/>;
}

function PartInstances({ parts, scale, transparency, ...visual }: VisualProps & { parts:TransportPart[];scale:number;transparency:number }) {
  const {reduced,surface}=visual;
  const ref=useRef<THREE.InstancedMesh>(null);
  const part=parts[0],wheel=part.shape==="wheel";
  const geometry=useMemo(()=>reduced?null:createTransportDetailGeometry(part,surface),[part,surface,reduced]);
  useEffect(()=>()=>geometry?.dispose(),[geometry]);
  const opacity=transportOpacity(transparency);
  useLayoutEffect(()=>{
    const mesh=ref.current;
    if(!mesh)return;
    const object=new THREE.Object3D();
    parts.forEach((p,i)=>{
      object.position.fromArray(p.position).multiplyScalar(scale);
      object.rotation.set(wheel?Math.PI/2:0,0,0);
      if(!reduced)object.scale.setScalar(scale);
      else if(wheel)object.scale.set(p.size[0]*scale,p.size[2]*scale,p.size[1]*scale);
      else object.scale.fromArray(p.size).multiplyScalar(scale);
      object.updateMatrix();mesh.setMatrixAt(i,object.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  },[parts,reduced,scale,wheel]);
  // The display hull cannot intercept cargo or measurement selection.
  return <instancedMesh name={`transport:${surface}:${part.name}`} ref={ref} args={[undefined,undefined,parts.length]} visible={opacity>0}
    receiveShadow={!reduced&&part.role==="floor"} raycast={()=>{}} renderOrder={10}>
    {geometry?<primitive object={geometry} attach="geometry"/>:wheel?<cylinderGeometry args={[.5,.5,1,10]}/>:<boxGeometry/>}
    <TransportFinish {...visual} part={part} opacity={opacity}/>
  </instancedMesh>;
}

function ProfilePanel({ part, transparency, ...visual }: VisualProps & { part:TransportPart;transparency:number }) {
  const {reduced,surface}=visual;
  const geometry=useMemo(()=>{
    if(!reduced)return createTransportDetailGeometry(part,surface);
    const {vertices,faces}=prismData(part.profile!,part.size[0]);
    const positions:number[]=[];
    for(const face of faces)for(let i=1;i<face.length-1;i++)positions.push(...vertices[face[0]],...vertices[face[i]],...vertices[face[i+1]]);
    const shape=new THREE.BufferGeometry();
    shape.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    shape.computeVertexNormals();
    return shape;
  },[part,reduced,surface]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const opacity=transportOpacity(transparency);
  return <mesh name={`transport:${surface}:${part.name}`} geometry={geometry} position={part.position} visible={opacity>0}
    raycast={()=>{}} renderOrder={10}>
    <TransportFinish {...visual} part={part} opacity={opacity}/>
  </mesh>;
}

/** Shared by setup, the space library, the main loading view and fullscreen. */
export function TransportModel({ space, scale, mode, transparency, reduced=false }: { space:ContainerSpec;scale:number;mode:TransportDisplayMode;transparency:number;reduced?:boolean }) {
  const wire=useMemo(()=>{
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(transportWire(space).flat(2),3));
    const material=new THREE.LineBasicMaterial({color:mode==="wireframe"?"#4e7380":"#7193a0",transparent:true,opacity:mode==="wireframe"?1:.35});
    const line=new THREE.LineSegments(geometry,material);line.raycast=()=>{};
    return line;
  },[space,mode]);
  useEffect(()=>()=>{wire.geometry.dispose();wire.material.dispose();},[wire]);
  const groups=useMemo(()=>{
    const map=new Map<string,{surface:TransportSurface;parts:TransportPart[]}>();
    if(mode==="model")for(const part of createTransportParts(space,reduced)){
      const surface=transportSurface(part,space.id);
      // In detail mode, one reusable physical UV mesh per exact shape and surface.
      const key=reduced?`${part.shape}-${part.role}`:`${part.shape}-${part.role}-${surface}-${part.size.join(":")}`;
      const group=map.get(key);
      if(group)group.parts.push(part);else map.set(key,{surface,parts:[part]});
    }
    return [...map];
  },[space,reduced,mode]);
  const detailed=!reduced&&mode==="model"&&groups.length>0;
  const textures=useSyncExternalStore(detailed?subscribeTransportTextures:noTextureSubscription,detailed?transportTextureSnapshot:transportServerTextures,transportServerTextures);
  useEffect(()=>{if(detailed)loadTransportTextures(groups.map(([,g])=>g.surface));},[detailed,groups]);
  return <group>
    {groups.map(([key,{parts,surface}])=>{
      const settings={surface,textures,reduced};
      return parts[0].profile?<group scale={scale} key={key}>{parts.map((part,i)=>
        <ProfilePanel key={i} part={part} transparency={transparency} {...settings}/>
      )}</group>:<PartInstances key={key} parts={parts} scale={scale} transparency={transparency} {...settings}/>;
    })}
    <primitive object={wire} scale={scale}/>
  </group>;
}
