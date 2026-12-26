"use client";
import { scenePointerEvents } from "./scene-pointer-events";
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  CARTON_ATLAS_VARIANTS, cartonPose, crateCladding, cutawayFrame, CUTAWAY_CAMERA, CUTAWAY_MATERIALS,
  doorAngle, makeCutaway, ribSurface, type Primitive, type Rib,
} from "../lib/packing/landing-cutaway-scene";
import type { DemoPlacement, GpuView } from "./landing-scenarios";

type Props={
  dimsMm:[number,number,number];placements:readonly DemoPlacement[];visibleCount:number;caseKey:string;
  paused:boolean;reducedMotion:boolean;view:GpuView;viewId:"overview"|"cargo"|"door";
  doorOpen:number;cursorParallax:{x:number;y:number};
  revision:number;visible:boolean;inspect:boolean;onInspect:()=>void;onReady:()=>void;onContextLoss:()=>void;
};
type Triplet=[THREE.Texture,THREE.Texture,THREE.Texture];
const S = '/landing-studio/maps/';
const MAP_KEYS = ["kraft","marine-plywood","painted-steel","galvanized-steel","rubber-gasket"] as const;
const MAP_URLS = MAP_KEYS.flatMap(k=>["basecolor","normal-gl","orm"].map(t=>S+k+"-"+t+".webp"));
type Surface = keyof typeof CUTAWAY_MATERIALS;
type Coatings = Record<Surface|"kraft"|"crate"|"crateEdge"|"tape",THREE.MeshStandardMaterial>;
const noRaycast=()=>undefined;
function useFinishes(l:number,w:number){
  const tex=useLoader(THREE.TextureLoader,MAP_URLS);
  const surfaces=useMemo(()=>{
    // Clone cached loader textures before using specific physically sized repeats.
    const set=(off:number,repeat:readonly [number,number]):Triplet=>{
      const trio=tex.slice(off,off+3).map((source,i)=>{
        const t=source.clone();t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;
        t.repeat.set(...repeat);t.colorSpace=i===0?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;
        return t;
      });
      return trio as Triplet;
    };
    const sets={paper:set(0,[2.7,1.8]),smallwood:set(3,[1.7,1.2]),deck:set(3,[l/.60,w/.40]),paint:set(6,[2.7,2.3]),
      metal:set(9,[1.5,1.4]),rub:set(12,[1.1,1.1])};
    const mapped=(trio:Triplet,color:string,n=.3)=>new THREE.MeshStandardMaterial({
      color,map:trio[0],normalMap:trio[1],roughnessMap:trio[2],metalnessMap:trio[2],normalScale:new THREE.Vector2(n,n),
      roughness:1,metalness:1,side:THREE.DoubleSide,
    });
    const coatings:Coatings={
      steel:mapped(sets.paint,"#ffffff"),frame:mapped(sets.paint,"#bacac6"),trim:mapped(sets.paint,"#e1ece9"),
      bare:mapped(sets.metal,"#ffffff",.19),rubber:mapped(sets.rub,"#ffffff",.21),timber:mapped(sets.smallwood,"#aaa197",.40),
      deck:mapped(sets.deck,"#ffffff",.38),kraft:mapped(sets.paper,"#e3cca8",.38),
      crate:mapped(sets.smallwood,"#ded2b4",.42),crateEdge:mapped(sets.smallwood,"#ad9977",.33),tape:new THREE.MeshStandardMaterial({color:"#b68d56",roughness:.45,metalness:0}),
    };
    return {coatings,dispose:()=>{Object.values(coatings).forEach(m=>m.dispose());Object.values(sets).flat().forEach(t=>t.dispose());}};
  },[tex,l,w]);
  useEffect(()=>()=>{surfaces.dispose();},[surfaces]);
  return surfaces.coatings;
}

function RibSkin({part,offset,mat}:{part:Rib;offset:number;mat:THREE.Material}){
 const g=useMemo(()=>{
   const {verts,triangles}=ribSurface(part,offset),geom=new THREE.BufferGeometry();
   geom.setIndex(triangles);
   geom.setAttribute("position",new THREE.Float32BufferAttribute(verts.flat(),3));
   geom.setAttribute("uv",new THREE.Float32BufferAttribute(verts.flatMap(p=>[(part.direction==="x"?p[0]:p[2])*.72,p[1]*.65]),2));
   // Flat fold normals reveal the real brake-formed steel geometry, rather than vertical bars.
   const flat=geom.toNonIndexed();geom.dispose();flat.computeVertexNormals();
   return flat;
 },[part,offset]);
 useEffect(()=>()=>{g.dispose();},[g]);
 return <mesh geometry={g} material={mat} castShadow receiveShadow raycast={noRaycast}/>;
}

function Hardware({part,coatings}:{part:Primitive;coatings:Coatings}){
 const {pos,size,kind,axis,mat}=part;
 if(kind==="cyl")return <mesh position={pos} rotation={axis==="x"?[0,0,Math.PI/2]:axis==="z"?[Math.PI/2,0,0]:[0,0,0]}
   material={coatings[mat]} castShadow receiveShadow raycast={noRaycast}><cylinderGeometry args={[size[0],size[0],size[1],16,1]}/></mesh>;
 return <mesh position={pos} material={coatings[mat]} castShadow receiveShadow raycast={noRaycast}><boxGeometry args={size}/></mesh>;
}
const DrawParts=memo(function DrawParts({parts,coatings,offset=0}:{parts:(Primitive|Rib)[];coatings:Coatings;offset?:number}) {
 return <>{parts.map((part,i)=>part.kind==='rib'?<RibSkin key={i} part={part} offset={offset} mat={coatings[part.mat]}/>:<Hardware key={i} part={part} coatings={coatings}/>)}</>;
});

function SampleSku({sku,position,size,side=false}:{sku:string;position:THREE.Vector3Tuple;size:[number,number];side?:boolean}){
 const texture=useMemo(()=>{
   const c=document.createElement("canvas");c.width=256;c.height=128;
   const cx=c.getContext("2d");if(!cx)return null;
   cx.fillStyle="#ddd3b5";cx.fillRect(0,0,c.width,c.height);
   cx.strokeStyle="#928b74";cx.lineWidth=3;cx.strokeRect(8,8,240,112);
   cx.fillStyle="#4d4737";cx.font="bold 38px monospace";cx.textAlign="center";cx.textBaseline="middle";cx.fillText(sku,c.width/2,c.height*.44,226);
   cx.fillRect(45,93,166,3);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
   return t;
 },[sku]);
 useEffect(()=>()=>{texture?.dispose();},[texture]);
 return texture?<mesh position={position} rotation={side?[0,0,0]:[-Math.PI/2,0,0]} raycast={noRaycast}>
  <planeGeometry args={size}/><meshStandardMaterial map={texture} roughness={.76} polygonOffset polygonOffsetFactor={-2} />
 </mesh>:null;
}
const CargoBody=memo(function CargoBody({placements,visibleCount,l,w,coatings,caseKey}:{placements:readonly DemoPlacement[];visibleCount:number;l:number;w:number;caseKey:string;coatings:Coatings}){
 const body=useRef<THREE.InstancedMesh>(null),tapes=useRef<THREE.InstancedMesh>(null),edging=useRef<THREE.InstancedMesh>(null);
 const g=useMemo(()=>new RoundedBoxGeometry(1,1,1,3,.007),[]);
 const tapeGeo=useMemo(()=>new THREE.BoxGeometry(1,1,1),[]);
 const invalidate=useThree(s=>s.invalidate);
 useEffect(()=>()=>{g.dispose();tapeGeo.dispose();},[g,tapeGeo]);
 const points=useMemo(()=>placements.map((b,index)=>({...b,...cartonPose(b,l,w),piece:index+1})),[placements,l,w]);
 const crates=useMemo(()=>caseKey==="pallet-crate"?points.map(crateCladding):[],[caseKey,points]);
 const orderedLabels=useMemo(()=>points.filter(p=>p.size[2]>=.13).sort((a,b)=>b.z-a.z||a.y-b.y||a.x-b.x),[points]);
 const visibleLabels=useMemo(()=>{
   const seen=new Set<string>();
   return orderedLabels.filter(p=>{
     if(p.piece>visibleCount||caseKey!=="pallet-crate"&&seen.has(p.sku))return false;
     seen.add(p.sku);return true;
   });
 },[orderedLabels,caseKey,visibleCount]);
 useLayoutEffect(()=>{
   if(!body.current)return;
   const tmp=new THREE.Object3D(),colors=new Map<string,THREE.Color>(),shade=new THREE.Color();
   points.forEach((b,i)=>{
     const [l,h,w]=b.size,[x,y,z]=b.center;
     const c=colors.get(b.sku)??new THREE.Color(caseKey==="compact-grid"||caseKey==="pallet-crate"?"#ffffff":caseKey==="shed-kit"?(b.sku==="SHED-A"?"#f1deb5":"#a9b9ad"):CARTON_ATLAS_VARIANTS[colors.size%CARTON_ATLAS_VARIANTS.length]);
     colors.set(b.sku,c);
     tmp.position.set(x,y,z);tmp.scale.set(...(crates[i]?.core??b.size));tmp.updateMatrix();
     body.current?.setMatrixAt(i,tmp.matrix);
     // Simulate fibre batch variation, not a change to SKU, dimensions or solver position.
     const grain=(Math.sin(b.x*19.7+b.y*4.31+b.z*13.1)*.5+.5);
     shade.copy(c).multiplyScalar(caseKey==="compact-grid"?.86+grain*.16:1);
     body.current?.setColorAt(i,shade);
     if(tapes.current){
       const stripZ=z+(i%3===1?.018:i%3===0?-.012:.003);
       tmp.position.set(x,y+h/2+.00022,stripZ);tmp.scale.set(l*.925,.00042,Math.min(.037,w*.10));tmp.updateMatrix();
       tapes.current.setMatrixAt(i*3,tmp.matrix);
       for(const [q,s] of [-1,1].entries()){
          tmp.position.set(x+s*(l/2+.00021),y+h/2-.026,stripZ);
          tmp.scale.set(.00042,.052,Math.min(.037,w*.10));tmp.updateMatrix();tapes.current.setMatrixAt(i*3+q+1,tmp.matrix);
       }
     }
   });
   if(edging.current){
     let i=0;
     for(const crate of crates)for(const rail of crate.edging){
       tmp.position.set(...rail.pos);tmp.scale.set(...rail.size);tmp.updateMatrix();edging.current.setMatrixAt(i++,tmp.matrix);
     }
     edging.current.count=i;edging.current.instanceMatrix.needsUpdate=true;edging.current.computeBoundingSphere();
   }
   body.current.instanceMatrix.needsUpdate=true;
   if(body.current.instanceColor)body.current.instanceColor.needsUpdate=true;
   body.current.count=points.length;body.current.computeBoundingSphere();
   if(tapes.current){tapes.current.count=points.length*3;tapes.current.instanceMatrix.needsUpdate=true;tapes.current.computeBoundingSphere();}
   invalidate();
 },[points,caseKey,crates,invalidate]);
 // Upload the entire coordinate plan once. On the timeline, change only draw
 // counts: box matrices, materials and full-plan culling bounds stay intact.
 const crateRailCount=crates[0]?.edging.length??0;
 useLayoutEffect(()=>{
   if(body.current)body.current.count=visibleCount;
   if(tapes.current)tapes.current.count=visibleCount*3;
   if(edging.current)edging.current.count=visibleCount*crateRailCount;
   invalidate();
 },[visibleCount,points,crateRailCount,invalidate]);
 return placements.length>0?<group name={"solver-carton-envelopes:"+visibleCount}>
  <instancedMesh ref={body} args={[g,caseKey==="pallet-crate"?coatings.crate:coatings.kraft,placements.length]} castShadow receiveShadow raycast={noRaycast}/>
  {crates.length>0&&<instancedMesh ref={edging} args={[g,coatings.crateEdge,crates.length*crates[0].edging.length]} castShadow receiveShadow raycast={noRaycast}/>}
  {caseKey!=="pallet-crate"&&<instancedMesh ref={tapes} args={[tapeGeo,coatings.tape,placements.length*3]} receiveShadow raycast={noRaycast}/>}
  {caseKey==="shed-kit"&&points.filter(p=>p.piece<=visibleCount&&p.y+p.dy>=1700&&p.piece%3!==0).map(b=>{
    const [l,h,w]=b.size,[x,y,z]=b.center;
    return <SampleSku key={b.id+"-side"} sku={b.sku} side position={[x-l*.25,y,z+w/2+.0015]} size={[.188,Math.min(.05,h*.48)]}/>;
  })}
  {visibleLabels.map(b=>{const [l,h,w]=b.size,[x,y,z]=b.center;
    return <SampleSku key={b.id} sku={caseKey==="pallet-crate"?`CRATE-01/${String(b.piece).padStart(2,"0")}`:b.sku} position={[x-l*.16,y+h/2+.0015,z+w*.26]} size={[Math.min(l*.38,.264),Math.min(w*.28,.137)]}/>;
  })}
 </group>:null;
});

function StudioEnvironment(){
 const getRenderer=useThree(s=>s.get),invalidate=useThree(s=>s.invalidate);
 useEffect(()=>{
   const {gl,scene}=getRenderer();
   const oldEnv=scene.environment,oldStrength=scene.environmentIntensity;
   const pmrem=new THREE.PMREMGenerator(gl),room=new RoomEnvironment();
   const env=pmrem.fromScene(room,.04,1,70,{size:128});
   scene.environment=env.texture;scene.environmentIntensity=.73;invalidate();
   return ()=>{scene.environment=oldEnv;scene.environmentIntensity=oldStrength;env.dispose();room.dispose();pmrem.dispose();};
 },[getRenderer,invalidate]);
 return null;
}
function Scene({dimsMm,placements,visibleCount,caseKey,doorOpen,onReady,paused,reducedMotion,viewId,view,revision,cursorParallax,inspect,onInspect,onContextLoss}:Props){
 const m=useMemo(()=>makeCutaway(dimsMm),[dimsMm]);
 const finishes=useFinishes(m.l,m.w);
 const getRenderer=useThree(s=>s.get);
 const size=useThree(s=>s.size),gl=useThree(s=>s.gl),invalidate=useThree(s=>s.invalidate),frameloop=useThree(s=>s.frameloop);
 const controls=useRef<React.ElementRef<typeof OrbitControls>>(null),swivel=useRef<THREE.Group>(null);
 const phase=useRef(0),ready=useRef(false),readyFrame=useRef(0);
 const optics=useMemo(()=>cutawayFrame(dimsMm,viewId==="door"?[.98,.38,.71]:viewId==="cargo"?[.30,.53,1]:[...CUTAWAY_CAMERA]),[dimsMm,viewId]);
 useLayoutEffect(()=>{
   const camera=getRenderer().camera as THREE.OrthographicCamera;
   camera.position.set(...optics.camera);
   camera.zoom=Math.min(size.width/optics.width,size.height/optics.height)*view.scale;
   camera.updateProjectionMatrix();
   camera.lookAt(...optics.target);
   controls.current?.target.set(...optics.target);controls.current?.update();invalidate();
 },[getRenderer,optics,size.width,size.height,view.scale,revision,invalidate]);
 useEffect(()=>{
   const lost=()=>onContextLoss();const canvas=gl.domElement;canvas.addEventListener("webglcontextlost",lost);
   return ()=>canvas.removeEventListener("webglcontextlost",lost);
 },[gl,onContextLoss]);
 useEffect(()=>{if(frameloop!=="never")invalidate();},[invalidate,frameloop,doorOpen,paused,placements,reducedMotion,view,cursorParallax]);
 useEffect(()=>()=>cancelAnimationFrame(readyFrame.current),[]);
 useFrame((_,delta)=>{
   if(!ready.current){ready.current=true;readyFrame.current=requestAnimationFrame(onReady);}
   if(swivel.current){
     if(!paused&&!reducedMotion)phase.current+=Math.min(delta,.05)*.85;
     const y=paused||reducedMotion?0:Math.sin(phase.current)*.17+cursorParallax.x*.12;
     const x=paused||reducedMotion?0:cursorParallax.y*.055;
     swivel.current.rotation.set(x,y,0);
   }
 });
 return <>
  <color attach="background" args={["#dfe8e3"]}/>
  <StudioEnvironment />
  <hemisphereLight args={["#eff7f5","#9a9284",.72]}/>
  <directionalLight position={[-4.5,8,5.5]} intensity={2.8} color="#fff4e9" castShadow shadow-mapSize={[1024,1024]}
    shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-normalBias={.010}
    shadow-bias={-.00008} shadow-radius={3}/>
  <directionalLight position={[7,5,1]} intensity={.78} color="#daeeff"/>
  <directionalLight position={[-1.5,5,-5.2]} intensity={1.3} color="#fafffb"/>
  <mesh position={[0,-.1871,0]} rotation={[-Math.PI/2,0,0]} receiveShadow raycast={noRaycast}>
    <planeGeometry args={[180,180]}/><meshStandardMaterial color="#dce5df" roughness={.74}/>
  </mesh>
  <group ref={swivel}>
   <DrawParts parts={m.shell} coatings={finishes}/>
   {m.doors.map(d=><group key={d.side} position={d.hinge} rotation={[0,doorAngle(d.side,doorOpen),0]}>
     <DrawParts parts={d.parts} coatings={finishes} offset={-d.side*m.w/4}/>
   </group>)}
   <CargoBody placements={placements} visibleCount={visibleCount} l={m.l} w={m.w} coatings={finishes} caseKey={caseKey}/>
  </group>
  <OrbitControls ref={controls} makeDefault target={optics.target} enableRotate={inspect} enableZoom={inspect}
    enablePan={inspect} enableDamping={false} minZoom={25} maxZoom={330}
    minPolarAngle={.25} maxPolarAngle={Math.PI*.46} onStart={inspect?onInspect:undefined}/>
 </>;
}
export default function LandingGpu(props:Props){
 const frame=props.visible?props.paused||props.reducedMotion?"demand":"always":"never";
 return <div className="landing-pbr-canvas" data-testid="landing-pbr-canvas">
   <Canvas events={scenePointerEvents} orthographic shadows="soft" frameloop={frame} dpr={[1,1.6]}
    camera={{position:[8,7,14],near:.1,far:120}} gl={{antialias:true,alpha:false}}>
     <Suspense fallback={null}><Scene {...props}/></Suspense>
   </Canvas>
 </div>;
}
