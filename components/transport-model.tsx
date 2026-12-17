"use client";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { prismData, transportWire } from "../lib/packing/uld-model";
import * as THREE from "three";
import { createTransportParts, TRANSPORT_COLORS, transportOpacity, type TransportDisplayMode, type TransportPart } from "../lib/packing/transport-model";
import type { ContainerSpec } from "../lib/packing/types";
import { createPackagingFinish } from "../lib/packing/packaging-materials";

function PartInstances({ parts, scale, transparency, finish, reduced }: { parts: TransportPart[]; scale: number; transparency: number; finish?:THREE.MeshStandardMaterial; reduced:boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const role = parts[0].role, wheel = parts[0].shape === "wheel";
  const opacity = transportOpacity(transparency);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const object = new THREE.Object3D();
    parts.forEach((p, i) => {
      object.position.fromArray(p.position).multiplyScalar(scale);
      if (wheel) { object.rotation.set(Math.PI / 2, 0, 0); object.scale.set(p.size[0] * scale, p.size[2] * scale, p.size[1] * scale); }
      else { object.rotation.set(0, 0, 0); object.scale.fromArray(p.size).multiplyScalar(scale); }
      object.updateMatrix(); ref.current!.setMatrixAt(i, object.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [parts, scale, wheel]);
  // The hull cannot intercept clicks on cargo, even at full opacity.
  return <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} visible={opacity > 0} raycast={() => {}} renderOrder={10}>
    {wheel ? <cylinderGeometry args={[.5, .5, 1, reduced?10:24]}/> : <boxGeometry/>}
    <meshStandardMaterial color={TRANSPORT_COLORS[role]} transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1}
      map={finish?.map} normalMap={finish?.normalMap} normalScale={[.28,.28]} roughnessMap={finish?.roughnessMap}
      roughness={role === "glass" ? .2 : .82} metalness={role === "body" || role === "frame" ? .26 : 0}/>
  </instancedMesh>;
}

function ProfilePanel({ part, scale, transparency }: { part:TransportPart; scale:number; transparency:number }) {
  const geometry = useMemo(()=>{
    const { vertices, faces } = prismData(part.profile!, part.size[0]);
    const positions: number[] = [];
    for (const face of faces) for (let i=1;i<face.length-1;i++) {
      positions.push(...vertices[face[0]],...vertices[face[i]],...vertices[face[i+1]]);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(positions,3));
    shape.computeVertexNormals();
    return shape;
  },[part]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const opacity=transportOpacity(transparency);
  return <mesh geometry={geometry} position={part.position} scale={1} visible={scale>0 && opacity>0} raycast={()=>{}} renderOrder={10}>
    <meshStandardMaterial color={TRANSPORT_COLORS[part.role]} transparent={opacity<1} opacity={opacity}
      depthWrite={opacity===1} metalness={.28} roughness={.72}/>
  </mesh>;
}

/** Shared by setup, the space library, the main loading view and fullscreen. */
export function TransportModel({ space, scale, mode, transparency, reduced=false }: { space: ContainerSpec; scale: number; mode: TransportDisplayMode; transparency: number; reduced?:boolean }) {
  const wire = useMemo(()=>{
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(transportWire(space).flat(2),3));
    const material = new THREE.LineBasicMaterial({
      color:mode==="wireframe"?"#4e7380":"#7193a0", transparent:true, opacity:mode==="wireframe"?1:.35,
    });
    const line = new THREE.LineSegments(geometry,material);
    line.raycast=()=>{};
    return line;
  },[space,mode]);
  useEffect(()=>()=>{wire.geometry.dispose();wire.material.dispose();},[wire]);
  const groups = useMemo(() => {
    const map = new Map<string, TransportPart[]>();
    if(mode==="model")for (const part of createTransportParts(space,reduced)) {
      const key=`${part.shape}-${part.role}`, batch=map.get(key)??[];
      batch.push(part);
      map.set(key,batch);
    }
    return [...map.entries()];
  }, [space,reduced,mode]);
  const finishes=useMemo(()=>!reduced&&mode==="model"?{metal:createPackagingFinish("steel",1),floor:createPackagingFinish("plywood",1)}:null,[reduced,mode]);
  useEffect(()=>()=>{finishes?.metal.dispose();finishes?.floor.dispose();},[finishes]);
  return <group>
    {groups.map(([key, parts]) => {
      if (parts[0].profile) return <group scale={scale} key={key}>{parts.map((part,i)=>
        <ProfilePanel key={i} part={part} scale={scale} transparency={transparency}/>
      )}</group>;
      const role=parts[0].role;
      const finish=role==="floor"?finishes?.floor:role==="body"||role==="frame"||role==="cab"?finishes?.metal:undefined;
      return <PartInstances key={key} parts={parts} scale={scale} transparency={transparency} finish={finish?.materials[0]} reduced={reduced}/>;
    })}
    <primitive object={wire} scale={scale}/>
  </group>;
}
