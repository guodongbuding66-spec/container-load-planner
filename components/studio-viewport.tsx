"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import {hasPose,studioWorldVectorToLocal,studioLocalPointToWorld,studioRotatedPart,studioWorldPointToLocal,type RotationBody} from "../lib/packing/studio-rotation";
import {studioSurface,nearestSurface,nearestHoleAlongRay} from "../lib/packing/studio-surface";
import {planeNormal,type SnapKind} from "../lib/packing/studio-geometry";
import { placedPackagingParts } from "../lib/packing/packaging";
import { studioCopy } from "../lib/packing/studio-copy";
import type { StudioItem, StudioPoint, StudioView, StudioViewportProps } from "../lib/packing/studio-types";
import { tr, useLanguage } from "./language";
import { useDisplayMeasures } from "./workbench-units";
import styles from "./studio-viewport.module.css";

type Point = StudioPoint;
type Rect = RotationBody;
type Screen = {x:number;y:number};
type Measures = ReturnType<typeof useDisplayMeasures> & {bay:string};
type Piece = {triangles?:THREE.Vector3[];owner:StudioItem; rect:Rect; color:THREE.Color; finish:string; opacity:number; bounds:THREE.Box3};
type Preview = StudioViewportProps["preview"];
type Ink = CanvasRenderingContext2D;

const origin = {x:0,y:0,z:0};
const vector = ({x,y,z}:Point)=>new THREE.Vector3(x,y,z);
const point = ({x,y,z}:Point)=>({x,y,z});
const box = (r:Rect)=>new THREE.Box3(vector(r),new THREE.Vector3(r.x+r.dx,r.y+r.dy,r.z+r.dz));
const center = (r:Rect)=>({x:r.x+r.dx/2,y:r.y+r.dy/2,z:r.z+r.dz/2});
const envelope = (i:StudioItem):Rect=>i.kind==="pallet" && i.enclosureHeight ? {...i,dz:i.enclosureHeight} : i;
const offsetBy = (r:Rect,d:Point):Rect=>({...r,x:r.x+d.x,y:r.y+d.y,z:r.z+d.z});
const corners = (r:Rect)=>Array.from({length:8},(_,i)=>hasPose(r)&&r.unrotated?
  new THREE.Vector3(...studioLocalPointToWorld(r,[i&1?r.unrotated[0]:0,i&2?r.unrotated[1]:0,i&4?r.unrotated[2]:0])):
  new THREE.Vector3(
  r.x+(i&1?r.dx:0),r.y+(i&2?r.dy:0),r.z+(i&4?r.dz:0)));
const edges = [[0,1],[1,3],[3,2],[2,0],[0,4],[1,5],[2,6],[3,7],[4,5],[5,7],[7,6],[6,4]];
const clamp = THREE.MathUtils.clamp;

export function movedBetweenZones(before:readonly StudioItem[],after:readonly StudioItem[],ids:readonly string[]){
  if(!ids.length)return false;
  const selected=new Set(ids);
  const staged=new Map(before.filter(i=>selected.has(i.id)).map(i=>[i.id,i.staged]));
  return after.some(i=>staged.has(i.id)&&staged.get(i.id)!==i.staged);
}

function staging(items:StudioItem[],size:Point){
  const pad=Math.min(size.x,size.y)*.045;
  const bounds=new THREE.Box3();
  for(const item of items)if(item.staged)bounds.union(box(envelope(item)));
  if(bounds.isEmpty())return;
  const x=Math.min(0,bounds.min.x-pad),y=bounds.min.y-pad;
  return {x,y,z:0,dx:Math.max(size.x,bounds.max.x+pad)-x,dy:Math.max(y+1,Math.min(-pad*.5,bounds.max.y+pad))-y,dz:0};
}

// All view math, including hit tests and drag planes, uses the solver's
// coordinate system directly: X along the bay, Y across it, Z up, in mm.
export class StudioProjection {
  readonly camera = new THREE.OrthographicCamera();
  private target = new THREE.Vector3();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  readonly toward = new THREE.Vector3();
  private azimuth = -.36;
  private elevation = .70;
  private distance = 1;
  private homeScale = 1;
  scale = 1; // model mm per CSS pixel
  width = 1;
  height = 1;
  view:StudioView = "iso";

  private orient(){
    const h=Math.cos(this.elevation);
    if(this.view==="iso")this.toward.set(-Math.sin(this.azimuth)*h,-Math.cos(this.azimuth)*h,Math.sin(this.elevation));
    else if(this.view==="xy")this.toward.set(0,0,1);
    else if(this.view==="xz")this.toward.set(0,-1,0);
    else this.toward.set(1,0,0);
    this.right.crossVectors(this.view==="xy"?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1),this.toward).normalize();
    this.up.crossVectors(this.toward,this.right).normalize();
  }
  private update(){
    const c=this.camera;
    c.left=-this.width*this.scale/2;c.right=-c.left;
    c.top=this.height*this.scale/2;c.bottom=-c.top;
    c.near=.01;c.far=this.distance*3;
    c.up.copy(this.up);
    c.position.copy(this.target).addScaledVector(this.toward,this.distance);
    c.lookAt(this.target);c.updateProjectionMatrix();c.updateMatrixWorld();
  }
  fit(props:StudioViewportProps,width:number,height:number,focus=false,reset=true){
    this.width=Math.max(1,width);this.height=Math.max(1,height);this.view=props.view;
    if(reset){this.azimuth=-.36;this.elevation=.70;}
    this.orient();
    const {items,selected,size}=props;
    const ids=new Set(selected),bounds=new THREE.Box3(),all=new THREE.Box3(vector(origin),vector(size));
    for(const item of items){
      const b=box(envelope(item));all.union(b);
      if(focus&&ids.has(item.id))bounds.union(b);
    }
    const tray=staging(items,size);
    if(tray)all.union(box(tray));
    const target=bounds.isEmpty()?all:bounds;
    target.getCenter(this.target);
    const span=target.getSize(new THREE.Vector3());
    const extent=(a:Point)=>Math.abs(a.x)*span.x+Math.abs(a.y)*span.y+Math.abs(a.z)*span.z;
    const pad=Math.min(54,this.width*.075,this.height*.12);
    this.homeScale=this.scale=Math.max(.001,extent(this.right)/(this.width-2*pad),extent(this.up)/(this.height-2*pad));
    this.distance=Math.max(100,all.getSize(new THREE.Vector3()).length()*4);
    this.update();
  }
  project(p:Point):Screen{
    const x=p.x-this.target.x,y=p.y-this.target.y,z=p.z-this.target.z;
    return {x:this.width/2+(x*this.right.x+y*this.right.y+z*this.right.z)/this.scale,
      y:this.height/2-(x*this.up.x+y*this.up.y+z*this.up.z)/this.scale};
  }
  ray(p:Screen){
    const from=this.camera.position.clone().addScaledVector(this.right,(p.x-this.width/2)*this.scale)
      .addScaledVector(this.up,(this.height/2-p.y)*this.scale);
    return new THREE.Ray(from,this.toward.clone().negate());
  }
  plane(p:Screen,through:Point=origin){
    const axis=this.view==="xz"?"y":this.view==="yz"?"x":"z";
    const ray=this.ray(p),at=ray.at((through[axis]-ray.origin[axis])/ray.direction[axis],new THREE.Vector3());
    at[axis]=through[axis];
    return point(at);
  }
  // Project motion onto the selected model axis. When looking straight
  // down that axis, vertical screen travel controls depth instead.
  constrained(axis:"x"|"y"|"z",dx:number,dy:number){
    const u=this.right[axis],v=this.up[axis],length=u*u+v*v;
    return {...origin,[axis]:this.scale*(length<.025?-dy:(dx*u-dy*v)/length)};
  }
  pan(dx:number,dy:number){
    this.target.addScaledVector(this.right,-dx*this.scale).addScaledVector(this.up,dy*this.scale);
    this.update();
  }
  orbit(dx:number,dy:number){
    if(this.view!=="iso"){this.pan(dx,dy);return;}
    this.azimuth+=dx*.007;
    this.elevation=clamp(this.elevation+dy*.007,.16,1.55);
    this.orient();this.update();
  }
  zoom(at:Screen,factor:number){
    const old=this.scale;
    this.scale=clamp(old*factor,this.homeScale/100,this.homeScale*8);
    this.target.addScaledVector(this.right,(at.x-this.width/2)*(old-this.scale))
      .addScaledVector(this.up,(this.height/2-at.y)*(old-this.scale));
    this.update();
  }
}

export function studioPieces(items:StudioItem[],shapes?:StudioViewportProps["shapes"]){
  // Share one local mesh for all copies of a SKU with the same orientation.
  const cache=new Map<string,THREE.Vector3[]|undefined>();
  const pieces:Piece[]=[];
  for(const owner of items){
    if(owner.kind==="box"){
      const color=new THREE.Color(owner.color).lerp(new THREE.Color("#dab38a"),.16);
      const shape=shapes?.get(owner.productId);
      if(shape){
        const key=JSON.stringify([owner.productId,owner.orientation,owner.orientationSigns,owner.rollDeg,owner.pitchDeg,owner.yawDeg,owner.unrotated,owner.dx,owner.dy,owner.dz]);
        if(!cache.has(key)){
          const data=studioSurface({...owner,...origin},shape);
          cache.set(key,data?.triangles.flatMap(t=>t.map(vector)));
        }
        const triangles=cache.get(key);
        if(triangles?.length){
          pieces.push({owner,rect:owner,color,finish:"solid"+key,opacity:1,bounds:box(owner),triangles});
          continue;
        }
      }
      pieces.push({owner,rect:owner,color,finish:"box"+owner.orientation.indexOf("H"),opacity:1,bounds:box(owner)});
    }else{
      const base=owner.unrotated?{...owner,...origin,dx:owner.unrotated[0],dy:owner.unrotated[1]}:owner;
      for(const part of placedPackagingParts(base)){
        const finish=part.finish??owner.packaging?.material??"wood";
        const tint=finish==="steel"?"#879fae":finish==="plastic"?"#447a86":"#c69a65";
        const color=new THREE.Color(owner.packaging?.color??tint).multiplyScalar(part.kind==="block" ? .7 : 1);
        const rect=owner.yawDeg?studioRotatedPart(owner,part):part;
        pieces.push({owner,rect,color,finish,opacity:owner.packaging?.opacity??1,bounds:box(rect)});
      }
    }
  }
  return pieces;
}

// Hit the physical boards, not empty lift pockets or the transparent bay.
export function studioHit(ray:THREE.Ray,pieces:Piece[]){
  const candidate=new THREE.Vector3();
  let nearest=Infinity,hit:{item:StudioItem;at:Point;piece:Piece}|undefined;
  for(const piece of pieces){
    if(!piece.opacity||!ray.intersectBox(piece.bounds,candidate))continue;
    if(piece.triangles){
      const vertices=piece.triangles;
      const offset=vector(piece.rect),local=new THREE.Ray(ray.origin.clone().sub(offset),ray.direction);
      for(let i=0;i<vertices.length;i+=3){
        if(!local.intersectTriangle(vertices[i],vertices[i+1],vertices[i+2],false,candidate))continue;
        const distance=candidate.distanceToSquared(local.origin);
        if(distance<nearest){nearest=distance;hit={item:piece.owner,piece,at:point(candidate.add(offset))};}
      }
      continue;
    }
    const r=piece.rect;
    if(hasPose(r)&&r.unrotated){
      const local=new THREE.Ray(new THREE.Vector3(...studioWorldPointToLocal(r,ray.origin.toArray())),
        new THREE.Vector3(...studioWorldVectorToLocal(r,ray.direction.toArray())));
      if(!local.intersectBox(new THREE.Box3(new THREE.Vector3(),new THREE.Vector3(...r.unrotated)),candidate))continue;
      candidate.set(...studioLocalPointToWorld(r,candidate.toArray()));
    }
    const distance=candidate.distanceToSquared(ray.origin);
    if(distance<nearest){nearest=distance;hit={item:piece.owner,piece,at:point(candidate)};}
  }
  return hit;
}

type Landmark={at:Point;kind:SnapKind};
type Capture=NonNullable<StudioViewportProps["capture"]>;

/** Resolve source and destination independently. Surface picks must hit real
 * geometry. A virtual hole centre can sit in air, so use the entry plane of
 * its outer envelope as an additional probe only for this feature. */
export function studioLandmark(ray:THREE.Ray,all:Piece[],props:StudioViewportProps,capture:Capture):Landmark|undefined{
  const {settings:s,from}=capture;
  const normal=planeNormal(s.view),selected=new Set(props.selected);
  const visible=capture.angle?all:all.filter(p=>from?!selected.has(p.owner.id)&&!p.owner.staged:selected.has(p.owner.id));
  const front=studioHit(ray,visible);
  const plane=s.mode==="2D"&&from?from[normal]:undefined;
  const enabled=new Set(s.features);
  const query=(hand:Point,features:SnapKind[])=>({features,normal,radius:s.radius,mode:s.mode,plane:plane??hand[normal]});
  const virtual=new THREE.Vector3();
  let bestHole:{at:Point;depth:number}|undefined;
  if(enabled.has("hole"))for(const p of visible){
    if(!p.triangles||p.owner.kind!=="box"||!ray.intersectBox(p.bounds,virtual))continue;
    const depth=ray.origin.distanceTo(virtual);
    if(bestHole&&depth>=bestHole.depth)continue;
    if(front&&ray.origin.distanceTo(vector(front.at))+1e-5<depth)continue;
    const hand=point(virtual);
    const shape=props.shapes?.get(p.owner.productId),probe={...query(hand,["hole"]),plane:from?.[normal]};
    const axial=nearestHoleAlongRay(p.owner,shape,point(ray.origin),point(ray.direction),probe,
      front?ray.origin.distanceTo(vector(front.at)):Infinity);
    if(axial){
      if(!bestHole||axial.depth<bestHole.depth)bestHole={at:axial.target,depth:axial.depth};
      continue;
    }

  }
  if(bestHole)return {at:bestHole.at,kind:"hole"};
  if(front){
    const piece=front.piece;
    const hand=front.at;
    if(piece.triangles||hasPose(piece.rect)){
      const shape=front.item.kind==="box"?props.shapes?.get(front.item.productId):undefined;
      // Points and edges get priority over a distance-zero hit on a face.
      for(const set of [["vertex","mid","center"],["edge"],["curve","face"]] as SnapKind[][]){
        const kinds=set.filter(k=>enabled.has(k));
        if(!kinds.length)continue;
        const found=nearestSurface(piece.rect,shape,hand,query(hand,kinds));
        if(found)return {at:found.target,kind:found.kind};
      }
    }else if(piece){
      const pts=corners(piece.rect),q=vector(hand);
      const nearest=(kind:SnapKind,vertices:THREE.Vector3[])=>{
        if(!enabled.has(kind))return;
        let at:Point|undefined,limit=s.radius+1e-6;
        for(const v of vertices){
          if(plane!==undefined&&Math.abs(v[normal]-plane)>1e-5)continue;
          const d=v.distanceTo(q);
          if(d<limit){at=point(v);limit=d;}
        }
        if(at)return {at,kind};
      };
      const centre=center(piece.rect);
      for(const k of ["x","y","z"]as const)if(Math.abs(Math.abs(hand[k]-centre[k])-piece.rect[k==="x"?"dx":k==="y"?"dy":"dz"]/2)<1e-5)centre[k]=hand[k];
      const candidate=nearest("vertex",pts)??nearest("mid",edges.map(([a,b])=>pts[a].clone().lerp(pts[b],.5)))??
        nearest("center",[vector(centre)])??nearest("edge",edges.map(([a,b])=>new THREE.Line3(pts[a],pts[b]).closestPointToPoint(q,true,new THREE.Vector3())))??
        nearest("face",[q]);
      if(candidate)return candidate;
    }
  }
  if((from||capture.angle)&&enabled.has("grid")&&s.grid>0&&!front&&Math.abs(ray.direction[normal])>1e-8){
    const gridPlane=s.mode==="3D"?0:from?.[normal]??0;
    const q=ray.at((gridPlane-ray.origin[normal])/ray.direction[normal],virtual);
    const at=point(q);at[normal]=gridPlane;
    for(const k of ["x","y","z"]as const)if(k!==normal)at[k]=Math.round(q[k]/s.grid)*s.grid;
    if(vector(at).distanceTo(q)<=s.radius+1e-6)return {at,kind:"grid"};
  }
}

function drawCapture(ctx:Ink,v:StudioProjection,from?:Point,cursor?:Landmark){
  const marker=(q:Screen,color:string)=>{
    ctx.lineWidth=4;ctx.strokeStyle="#fff";ctx.beginPath();ctx.arc(q.x,q.y,6,0,2*Math.PI);ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke();
    stroke(ctx,{x:q.x-11,y:q.y},{x:q.x+11,y:q.y},color,1.6);
    stroke(ctx,{x:q.x,y:q.y-11},{x:q.x,y:q.y+11},color,1.6);
  };
  if(from&&cursor){
    ctx.setLineDash([4,3]);stroke(ctx,v.project(from),v.project(cursor.at),"#037b73",2);ctx.setLineDash([]);
  }
  if(from)marker(v.project(from),"#005c56");
  if(cursor)marker(v.project(cursor.at),"#cd5800");
}

// Reusable paper and timber maps. Printed SKU text is kept at screen
// resolution in the overlay rather than allocating one texture per item.
function texture(surface:"timber"|"kraft"|"lid"){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext("2d")!;
  ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);
  for(let i=0;i<1450;i++){
    ctx.fillStyle=surface==="timber"?"rgba(85,44,12,.10)":"rgba(73,44,22,.13)";
    ctx.fillRect((i*173)%257,(i*i*23+i*47)%263,surface==="timber"?8+i%59:1+i%3,1);
  }
  if(surface==="lid"){
    ctx.fillStyle="rgba(153,114,72,.28)";ctx.fillRect(0,116,256,24);
    ctx.fillStyle="rgba(83,53,23,.56)";ctx.fillRect(0,127,256,2);
    ctx.fillStyle="rgba(255,255,255,.58)";ctx.fillRect(0,117,256,2);
  }
  ctx.strokeStyle="rgba(54,32,10,.42)";ctx.lineWidth=4;ctx.strokeRect(0,0,256,256);
  ctx.strokeStyle="rgba(255,255,255,.36)";ctx.lineWidth=1.5;ctx.strokeRect(3,3,250,250);
  const result=new THREE.CanvasTexture(canvas);
  result.colorSpace=THREE.SRGBColorSpace;
  result.anisotropy=2;
  return result;
}

function createCargoRenderer(host:HTMLElement,invalidate:()=>void){
  const canvas=document.createElement("canvas");
  const context=canvas.getContext("webgl2",{antialias:true,alpha:true});
  if(!context)return;
  const renderer=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  canvas.className=styles.gpu;
  canvas.setAttribute("aria-hidden","true");
  host.appendChild(canvas);
  const scene=new THREE.Scene();
  const sun=new THREE.DirectionalLight(0xfff7e8,1.88);
  sun.position.set(-.45,-.66,1);
  scene.add(sun,new THREE.AmbientLight(0xf0f7ff,1.65));
  const geometry=new THREE.BoxGeometry();
  const maps={kraft:texture("kraft"),lid:texture("lid"),timber:texture("timber")};
  const materials=new Map<string,THREE.MeshStandardMaterial>();
  function material(surface:keyof typeof maps,opacity:number){
    const key=surface+opacity;
    let mat=materials.get(key);
    if(!mat){
      mat=new THREE.MeshStandardMaterial({map:maps[surface],roughness:.85,transparent:opacity<1,opacity,depthWrite:opacity===1});
      materials.set(key,mat);
    }
    return mat;
  }
  const solidMaterial=new THREE.MeshStandardMaterial({roughness:.67,side:THREE.DoubleSide});
  const groups=new Map<string,{mesh:THREE.InstancedMesh;parts:Piece[]}>();
  function clear(){
    for(const {mesh} of groups.values()){scene.remove(mesh);mesh.dispose();if(mesh.geometry!==geometry)mesh.geometry.dispose();}
    groups.clear();
  }
  let previous:Piece[]|undefined,previousPreview:Preview=null;
  function sync(pieces:Piece[],preview:Preview){
    if(previous===pieces&&previousPreview===preview)return;
    if(previous!==pieces){
      clear();
      const byFinish=new Map<string,Piece[]>();
      for(const p of pieces){
        const key=p.finish+":"+p.opacity;
        if(!byFinish.has(key))byFinish.set(key,[]);
        byFinish.get(key)!.push(p);
      }
      for(const [key,parts] of byFinish){
        const {finish,opacity,triangles}=parts[0];
        const shape=triangles?new THREE.BufferGeometry().setFromPoints(triangles):geometry;
        if(triangles)shape.computeVertexNormals();
        const mats=triangles?solidMaterial:finish.startsWith("box") ? Array.from({length:6},(_,i)=>
          material(Math.floor(i/2)===Number(finish.slice(3))?"lid":"kraft",1)) : material("timber",opacity);
        const mesh=new THREE.InstancedMesh(shape,mats,parts.length);
        mesh.frustumCulled=false;
        groups.set(key,{mesh,parts});scene.add(mesh);
      }
    }
    const moving=new Set(preview?.ids),wasMoving=new Set(previousPreview?.ids);
    const matrix=new THREE.Matrix4(),invalid=new THREE.Color("#f45e4f");
    for(const {mesh,parts} of groups.values()){
      let changed=false;
      parts.forEach(({owner,rect:r,color,triangles},i)=>{
        const active=moving.has(owner.id);
        if(previous===pieces&&!active&&!wasMoving.has(owner.id))return;
        const d=active&&preview?preview.delta:origin;
        if(triangles)matrix.makeTranslation(r.x+d.x,r.y+d.y,r.z+d.z);
        else if(hasPose(r)&&r.unrotated)matrix.makeRotationFromEuler(new THREE.Euler((r.rollDeg??0)*Math.PI/180,(r.pitchDeg??0)*Math.PI/180,(r.yawDeg??0)*Math.PI/180,"ZYX")).scale(new THREE.Vector3(...r.unrotated))
          .setPosition(r.x+d.x+r.dx/2,r.y+d.y+r.dy/2,r.z+d.z+r.dz/2);
        else matrix.makeScale(r.dx,r.dy,r.dz).setPosition(r.x+d.x+r.dx/2,r.y+d.y+r.dy/2,r.z+d.z+r.dz/2);
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,active&&!preview?.valid?invalid:color);changed=true;
      });
      if(changed){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true;}
    }
    previous=pieces;previousPreview=preview;
  }
  let lost=false;
  function lose(e:Event){e.preventDefault();lost=true;canvas.hidden=true;invalidate();}
  function restore(){lost=false;canvas.hidden=false;invalidate();}
  canvas.addEventListener("webglcontextlost",lose);
  canvas.addEventListener("webglcontextrestored",restore);
  return {
    size:(w:number,h:number,ratio:number)=>{renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);},
    render:(camera:THREE.Camera,pieces:Piece[],preview:Preview)=>{
      if(lost||context.isContextLost())return false;
      sync(pieces,preview);renderer.render(scene,camera);return true;
    },
    dispose:()=>{
      canvas.removeEventListener("webglcontextlost",lose);canvas.removeEventListener("webglcontextrestored",restore);
      clear();solidMaterial.dispose();geometry.dispose();
      for(const m of materials.values())m.dispose();
      for(const map of Object.values(maps))map.dispose();
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    },
  };
}

function stroke(ctx:Ink,a:Screen,b:Screen,color:string,width=1){
  ctx.strokeStyle=color;ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
}
function polygon(ctx:Ink,points:Screen[],fill:string,border?:string,width=1){
  ctx.beginPath();
  points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(border){ctx.lineWidth=width;ctx.strokeStyle=border;ctx.stroke();}
}
function frame(ctx:Ink,v:StudioProjection,r:Rect,color:string,width=1){
  const pts=corners(r).map(p=>v.project(p));
  for(const [a,b] of edges)stroke(ctx,pts[a],pts[b],color,width);
}
function faces(v:StudioProjection,r?:Rect){
  const toward=r?new THREE.Vector3(...studioWorldVectorToLocal(r,v.toward.toArray())):v.toward;
  return [
    {ids:toward.z>0?[4,5,7,6]:[0,1,3,2],light:1.14,weight:Math.abs(toward.z)},
    {ids:toward.x>0?[1,3,7,5]:[0,2,6,4],light:.59,weight:Math.abs(toward.x)},
    {ids:toward.y>0?[2,3,7,6]:[0,1,5,4],light:.84,weight:Math.abs(toward.y)},
  ].filter(face=>face.weight>.001);
}

// Keep orthographic interaction functional on devices with WebGL disabled.
function paintProjected(ctx:Ink,v:StudioProjection,pieces:Piece[],preview:Preview){
  const moving=new Set(preview?.ids),visible=faces(v);
  const sorted=pieces.map(({owner,rect,color,opacity,triangles})=>{
    const active=moving.has(owner.id)&&preview;
    const r=active?offsetBy(rect,active.delta):rect;
    return {r,triangles,opacity,color:active&&!active.valid?new THREE.Color("#f45e4f"):color,depth:vector(center(r)).dot(v.toward)};
  }).sort((a,b)=>a.depth-b.depth);
  for(const {r,color,opacity,triangles} of sorted){
    if(triangles){
      const offset=vector(r),facets=[];
      for(let i=0;i<triangles.length;i+=3){
        const a=triangles[i],b=triangles[i+1],c=triangles[i+2];
        const light=Math.abs(b.clone().sub(a).cross(c.clone().sub(a)).normalize().dot(v.toward));
        if(light<1e-7)continue;
        const depth=a.dot(v.toward)+b.dot(v.toward)+c.dot(v.toward);
        facets.push({a,b,c,depth,light});
      }
      for(const {a,b,c,light} of facets.sort((a,b)=>a.depth-b.depth)){
        const fill=color.clone().multiplyScalar(.45+.62*light).getStyle();
        polygon(ctx,[a,b,c].map(p=>v.project(p.clone().add(offset))),fill,fill,.55);
      }
      continue;
    }
    const projected=corners(r).map(p=>v.project(p));
    ctx.globalAlpha=opacity;
    for(const {ids,light} of hasPose(r)?faces(v,r):visible)polygon(ctx,ids.map(i=>projected[i]),color.clone().multiplyScalar(light).getStyle(),"rgba(44,32,22,.4)",.8);
  }
  ctx.globalAlpha=1;
}

function drawGrid(ctx:Ink,v:StudioProjection,bay:Rect,step:number){
  if(!(step>0&&Number.isFinite(step)))return;
  const vertical=v.view==="xz"||v.view==="yz";
  const x0=v.view==="yz"?bay.y:bay.x,y0=vertical?bay.z:bay.y;
  const length=v.view==="yz"?bay.dy:bay.dx,width=vertical?bay.dz:bay.dy;
  function at(u:number,w:number){
    return v.project(v.view==="yz"?{x:0,y:u,z:w}:v.view==="xz"?{x:u,y:0,z:w}:{x:u,y:w,z:0});
  }
  // Keep the origin phase and always use exact multiples of the snap grid.
  const multiple=Math.max(1,Math.ceil(v.scale*9/step),Math.ceil(Math.max(length,width)/step/360));
  const stride=step*multiple;
  const tint=(index:number)=>index%5===0?"rgba(39,86,104,.24)":"rgba(49,85,100,.105)";
  for(let i=Math.ceil(x0/stride);i<=(x0+length)/stride;i++)stroke(ctx,at(i*stride,y0),at(i*stride,y0+width),tint(i));
  for(let i=Math.ceil(y0/stride);i<=(y0+width)/stride;i++)stroke(ctx,at(x0,i*stride),at(x0+length,i*stride),tint(i));
}

// The parent supplies the same clipped obstacle sub-boxes used in
// validation. Do not turn them into draggable or inventory-bearing items.
function drawExclusions(ctx:Ink,v:StudioProjection,obstacles:readonly Rect[]){
  const visible=faces(v);
  for(const r of obstacles){
    const pts=corners(r).map(q=>v.project(q));
    const left=Math.max(0,Math.min(...pts.map(q=>q.x))),right=Math.min(v.width,Math.max(...pts.map(q=>q.x)));
    const top=Math.max(0,Math.min(...pts.map(q=>q.y))),bottom=Math.min(v.height,Math.max(...pts.map(q=>q.y)));
    if(left>=right||top>=bottom)continue;
    for(const face of visible){
      polygon(ctx,face.ids.map(i=>pts[i]),"rgba(239,158,35,.23)","#b3660a");
      if(right-left<4||bottom-top<4)continue;
      ctx.save();ctx.clip();ctx.beginPath();
      for(let x=left-bottom+top;x<=right;x+=9){
        ctx.moveTo(x,bottom);ctx.lineTo(x+bottom-top,top);
      }
      ctx.strokeStyle="rgba(164,88,3,.51)";ctx.stroke();ctx.restore();
    }
  }
}

function drawBase(ctx:Ink,v:StudioProjection,p:StudioViewportProps,bay:Rect,preview:Preview){
  const tray=staging(p.items,p.size);
  const flat=v.view==="xz"||v.view==="yz";
  const pts=corners(bay).map(q=>v.project(q));
  const surface=v.view==="xz"?[0,1,5,4]:v.view==="yz"?[0,2,6,4]:[0,1,3,2];
  polygon(ctx,surface.map(i=>pts[i]),flat?"#edf5f5":"#e7eff0","#71949c");
  if(!flat&&tray){
    const points=corners(tray).map(q=>v.project(q));
    ctx.setLineDash([6,5]);
    polygon(ctx,[0,1,3,2].map(i=>points[i]),"#edf0f4","#8da3b1",1.2);
    ctx.setLineDash([]);
    drawGrid(ctx,v,tray,p.grid);
  }
  drawGrid(ctx,v,bay,p.grid);
  if(v.view==="iso"){
    const walls=[[0,1,5,4],[0,2,6,4],[2,3,7,6],[4,5,7,6]];
    for(const ids of walls)polygon(ctx,ids.map(i=>pts[i]),"rgba(49,137,157,.033)");
  }
  for(const [a,b] of edges)stroke(ctx,pts[a],pts[b],"#6b939d",1.35);
  for(const [a,b] of [[1,3],[1,5],[3,7],[5,7]])stroke(ctx,pts[a],pts[b],"#03766e",2);
  for(const q of pts){
    ctx.fillStyle="#33646d";ctx.fillRect(q.x-2.5,q.y-2.5,5,5);
    ctx.fillStyle="#d7e8e9";ctx.fillRect(q.x-1,q.y-1,2,2);
  }
  if(p.obstacles?.length)drawExclusions(ctx,v,p.obstacles);
  if(flat)return;
  const moving=new Set(preview?.ids);
  for(const item of p.items){
    const active=moving.has(item.id)&&preview;
    if(!active&&item.z>1)continue;
    const d=active?active.delta:origin;
    const x=item.x+d.x,y=item.y+d.y;
    const floor=[{x,y,z:0},{x:x+item.dx,y,z:0},{x:x+item.dx,y:y+item.dy,z:0},{x,y:y+item.dy,z:0}];
    polygon(ctx,floor.map(q=>v.project(q)),active?"rgba(9,110,104,.16)":"rgba(32,60,68,.09)",
      active?"#0d9488":"rgba(46,64,77,.095)",active?1.4:4);
  }
}

function write(ctx:Ink,pos:Screen,text:string,color:string,font=12){
  ctx.direction="ltr";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color;
  ctx.font="600 "+font+"px system-ui,sans-serif";ctx.fillText(text,pos.x,pos.y);
}
function drawScales(ctx:Ink,v:StudioProjection,bay:Rect,u:Measures){
  const c=v.project(center(bay)),pts=corners(bay).map(q=>v.project(q));
  const compact=v.width<520;
  // Select a silhouette edge after every orbit, not an interior edge
  // which can cross the top of the load or run through the SKU badges.
  const lines = [[1,bay.dx,"X"],[2,bay.dy,"Y"],[4,bay.dz,"Z"]] as const;
  for(const [bit,mm,axis] of lines){
    const dir={x:pts[bit].x-pts[0].x,y:pts[bit].y-pts[0].y};
    if(Math.hypot(dir.x,dir.y)<48)continue;
    const outward=axis==="X"?-Math.sign(dir.x||-dir.y):Math.sign(-dir.y||dir.x);
    const distance=(q:Screen)=>(dir.x*(q.y-c.y)-dir.y*(q.x-c.x))*outward;
    let a=0;
    for(let i=1;i<8;i++)if(!(i&bit)&&distance(pts[i])>distance(pts[a]))a=i;
    const b=a|bit;
    const start=pts[a],end=pts[b];
    const dx=end.x-start.x,dy=end.y-start.y,len=Math.hypot(dx,dy);
    const mid={x:(start.x+end.x)/2,y:(start.y+end.y)/2};
    const side=(dx*(mid.y-c.y)-dy*(mid.x-c.x))<0?-1:1;
    const shift=(p:Screen,n:number)=>({x:p.x-side*dy/len*n,y:p.y+side*dx/len*n});
    const lift=compact?12:18;
    const pos=shift(mid,lift),text=axis+"  "+u.dimensions(mm);
    ctx.font="600 "+(compact?10:11)+"px system-ui,sans-serif";
    const width=ctx.measureText(text).width+10;
    if(width>len-8)continue;
    const turn=Math.abs(dy)>Math.abs(dx)*1.2;
    const hw=turn?9:width/2,hh=turn?width/2:9;
    if(pos.x<hw||pos.x>v.width-hw||pos.y<hh||pos.y>v.height-hh)continue;
    stroke(ctx,shift(start,lift),shift(end,lift),"#728c98");
    for(const p of [start,end])stroke(ctx,shift(p,lift-4),shift(p,lift+4),"#587a83");
    ctx.save();ctx.translate(pos.x,pos.y);
    if(turn)ctx.rotate(-Math.PI/2);
    ctx.fillStyle="rgba(248,251,251,.94)";ctx.fillRect(-width/2,-9,width,18);
    write(ctx,{x:0,y:0},text,"#315c67",compact?10:11);
    ctx.restore();
  }
  const ox=38,oy=v.height-39,r=v.width<450?19:23;
  const zero=v.project(origin);
  for(const [axis,color] of [["x","#ad3c2d"],["y","#027668"],["z","#245da0"]] as const){
    const q=v.project({...origin,[axis]:r*v.scale}),dx=q.x-zero.x,dy=q.y-zero.y;
    if(Math.hypot(dx,dy)<5)continue;
    stroke(ctx,{x:ox,y:oy},{x:ox+dx,y:oy+dy},color,2);
    write(ctx,{x:ox+dx*1.37,y:oy+dy*1.37},axis.toUpperCase(),color,10);
  }
  ctx.fillStyle="#244859";ctx.beginPath();ctx.arc(ox,oy,3,0,2*Math.PI);ctx.fill();
  const ideal=v.scale*Math.min(112,v.width*.27),decade=Math.pow(10,Math.floor(Math.log10(ideal)));
  const mm=(ideal>=5*decade?5:ideal>=2*decade?2:1)*decade;
  const x=v.width-19-mm/v.scale,y=v.height-16;
  stroke(ctx,{x,y},{x:v.width-19,y},"#496673",1.7);
  for(const px of [x,v.width-19])stroke(ctx,{x:px,y:y-4},{x:px,y:y+2},"#496673",1.5);
  write(ctx,{x:Math.min(v.width-50,(x+v.width-19)/2),y:y-13},u.dimensions(mm),"#354f5b",11);
}

function paintDecorations(ctx:Ink,v:StudioProjection,p:StudioViewportProps,bay:Rect,pieces:Piece[],u:Measures){
  const preview=p.preview,moving=new Set(preview?.ids),selected=new Set(p.selected);
  const warning=preview&&!preview.valid,accent=warning?"#c42c23":"#00877c";
  drawScales(ctx,v,bay,u);
  const tray=staging(p.items,p.size);
  if(tray&&(v.view==="xy"||v.view==="iso"&&v.toward.y<-.35)){
    const pos=v.project({x:tray.x+tray.dx/2,y:tray.y,z:0});
    ctx.font="600 11px system-ui,sans-serif";
    const tw=ctx.measureText(u.bay).width+22;
    pos.y+=16;
    if(pos.y<v.height-9&&pos.x>tw/2+60&&pos.x<v.width-tw/2-65){
      ctx.fillStyle="#e3ebef";ctx.beginPath();ctx.roundRect(pos.x-tw/2,pos.y-10,tw,20,4);ctx.fill();
      write(ctx,pos,u.bay,"#365463",11);
    }
  }
  const visible=faces(v),small=v.width<480;
  // Skip sub-pixel badges and occluded surfaces. This keeps a 1000+ load
  // interactive and avoids text from hidden layers bleeding through.
  let badges=0,attempts=0;
  const grouped=selected.size>48||moving.size>48;
  const combined=new THREE.Box3();
  const facesToLabel=p.items.length>160?12:36;
  for(const item of p.items){
    const active=moving.has(item.id)&&preview,chosen=selected.has(item.id);
    const r=active?offsetBy(envelope(item),active.delta):envelope(item);
    if(active||chosen){
      if(grouped){combined.union(box(r));continue;}
      if(active){ctx.setLineDash([4,4]);frame(ctx,v,envelope(item),"#8c9fab");ctx.setLineDash([]);}
      const pts=corners(r).map(q=>v.project(q));
      for(const face of hasPose(r)?faces(v,r):visible)polygon(ctx,face.ids.map(i=>pts[i]),warning&&active?"rgba(239,68,68,.18)":"rgba(9,176,154,.13)");
      frame(ctx,v,r,"rgba(255,255,255,.8)",3.6);
      frame(ctx,v,r,active?accent:"#00796d",2);
    }
    if(p.capture||item.kind!=="box"||!item.sku||(!chosen&&(badges>=facesToLabel||attempts>=80||preview)))continue;
    const q=center(r);
    if(v.view==="xy"||v.view==="iso")q.z+=r.dz/2;
    if(v.view==="xz")q.y-=r.dy/2;
    if(v.view==="yz")q.x+=r.dx/2;
    const pos=v.project(q);
    if(pos.x<8||pos.y<8||pos.x>v.width-8||pos.y>v.height-8)continue;
    const w=(v.view==="yz"?r.dy:r.dx)/v.scale;
    const h=(v.view==="xy"||v.view==="iso"?r.dy:r.dz)/v.scale;
    const text=item.sku.length>17?item.sku.slice(0,15)+"…":item.sku;
    ctx.font="600 11px system-ui,sans-serif";
    const width=ctx.measureText(text).width+11;
    if(w<width*1.14||h<(v.view==="iso"?47:21))continue;
    attempts++;
    if((!active||p.capture)&&studioHit(v.ray(pos),pieces)?.item.id!==item.id)continue;
    ctx.fillStyle=chosen?(warning?"#9f241c":"#115e59"):"rgba(255,253,245,.9)";
    ctx.fillRect(pos.x-width/2,pos.y-8,width,16);
    write(ctx,pos,text,chosen?"white":"#2d3e41",small?10:11);badges++;
  }
  if(!combined.isEmpty()){
    const size=combined.getSize(new THREE.Vector3());
    frame(ctx,v,{...point(combined.min),dx:size.x,dy:size.y,dz:size.z},accent,2);
  }
  if(preview?.target){
    const q=v.project(preview.target);
    if(preview.anchor){
      ctx.setLineDash([4,3]);stroke(ctx,v.project(preview.anchor),q,accent,1.7);ctx.setLineDash([]);
    }
    ctx.beginPath();ctx.arc(q.x,q.y,6.5,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle=accent;ctx.stroke();
    for(const [dx,dy] of [[1,0],[0,1]])stroke(ctx,{x:q.x-10*dx,y:q.y-10*dy},{x:q.x+10*dx,y:q.y+10*dy},accent);
  }
}

type Pointer = Screen & { pointerId:number };
type Drag = {id:number; start:Screen;last:Screen;mode:"pan"|"orbit"|"drag"|"pick";
  additive:boolean;toggle:boolean; touched:boolean; changed:boolean;
  hit?:ReturnType<typeof studioHit>; delta:Point};

function mount(host:HTMLDivElement,floor:HTMLCanvasElement,ink:HTMLCanvasElement){
  const below=floor.getContext("2d")!,above=ink.getContext("2d")!;
  const v=new StudioProjection();
  let state:StudioViewportProps|undefined,measures:Measures,pieces:Piece[]=[];
  let drawId=0,drag:Drag|undefined,focused=false,disposed=false;
  const pointers=new Map<number,Pointer>();
  const schedule=()=>{if(!disposed&&!drawId)drawId=requestAnimationFrame(draw);};
  const gpu=createCargoRenderer(host,schedule);
  let cursor:Screen|undefined;
  let ratio=1;
  function draw(){
    drawId=0;
    if(!state||disposed)return;
    const bay={...origin,dx:state.size.x,dy:state.size.y,dz:state.size.z};
    for(const ctx of [below,above]){
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.clearRect(0,0,v.width,v.height);
      ctx.lineCap="round";ctx.lineJoin="round";
    }
    drawBase(below,v,state,bay,state.preview);
    if(!gpu?.render(v.camera,pieces,state.preview))paintProjected(below,v,pieces,state.preview);
    paintDecorations(above,v,state,bay,pieces,measures);
    if(state.capture){
      const landmark=cursor&&studioLandmark(v.ray(cursor),pieces,state,state.capture);
      drawCapture(above,v,state.capture.from,landmark);
      ink.dataset.snap=landmark?.kind??"";
    }else if(ink.hasAttribute("data-snap"))ink.removeAttribute("data-snap");
  }
  function resize(){
    if(!state)return;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(3800000/(w*h)));
    for(const canvas of [floor,ink]){
      canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil(h*ratio);
    }
    gpu?.size(w,h,ratio);
    v.fit(state,w,h,focused,false);schedule();
  }
  function local(e:MouseEvent){
    const rect=ink.getBoundingClientRect();
    return {x:(e.clientX-rect.left)*v.width/Math.max(1,rect.width),y:(e.clientY-rect.top)*v.height/Math.max(1,rect.height)};
  }
  function finish(phase:"cancel"|"end"){
    const current=drag;
    drag=undefined;ink.style.cursor="";
    if(current?.changed&&current.mode==="drag"&&current.hit){
      state?.onDrag(current.hit.item.id,current.delta,phase,current.hit.at);
    }
  }
  function cancel(){
    finish("cancel");
    for(const id of pointers.keys())if(ink.hasPointerCapture(id))ink.releasePointerCapture(id);
    pointers.clear();
  }
  function down(e:PointerEvent){
    if(!state||e.button>2)return;
    e.preventDefault();
    const start=local(e);
    ink.focus({preventScroll:true});
    ink.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{...start,pointerId:e.pointerId});
    if(pointers.size!==1){finish("cancel");return;}
    const pan=e.button===2||e.button===1||e.altKey;
    const hit=pan||state.capture?undefined:studioHit(v.ray(start),pieces);
    const additive=e.ctrlKey||e.metaKey||e.shiftKey;
    const wasSelected=!!hit&&state.selected.includes(hit.item.id);
    const mode=pan?"pan":state.capture?(v.view==="iso"?"orbit":"pan"):hit?hit.item.locked?"pick":"drag":v.view==="iso"?"orbit":"pan";
    drag={id:e.pointerId,start,last:start,mode,hit,additive,toggle:wasSelected,
      touched:e.pointerType==="touch",changed:false,delta:origin};
    if(!state.capture&&hit&&!wasSelected)state.onSelect(hit.item.id,additive);
    ink.style.cursor=mode==="pick"?"default":"grabbing";
  }
  function displacement(g:Drag,p:Screen){
    if(!g.hit)return origin;
    if(state?.lock&&state.lock!=="all")return v.constrained(state.lock,p.x-g.start.x,p.y-g.start.y);
    const hit=g.hit.at;
    let next=v.plane(p,hit);
    if(state?.stackOnFace&&(v.view==="iso"||v.view==="xy")){
      const selected=new Set([...state.selected,g.hit.item.id]);
      const surface=studioHit(v.ray(p),pieces.filter(b=>!selected.has(b.owner.id)&&!b.owner.staged&&b.owner.kind==="box"));
      if(surface&&Math.abs(surface.at.z-surface.item.z-surface.item.dz)<1e-4){
        const bottom=state.items.reduce((z,i)=>selected.has(i.id)?Math.min(z,i.z):z,g.hit.item.z);
        next={...next,x:surface.at.x,y:surface.at.y,z:hit.z+surface.item.z+surface.item.dz-bottom};
      }
    }
    return {x:next.x-hit.x,y:next.y-hit.y,z:next.z-hit.z};
  }
  function move(e:PointerEvent){
    if(!state)return;
    const p=local(e),prev=pointers.get(e.pointerId);
    if(!prev){
      if(state.capture){cursor=p;ink.style.cursor="crosshair";schedule();return;}
      if(!pointers.size&&e.pointerType==="mouse"){
        const hit=studioHit(v.ray(p),pieces);
        ink.style.cursor=hit?hit.item.locked?"pointer":"move":state.onPick?"crosshair":"grab";
      }
      return;
    }
    pointers.set(e.pointerId,{...p,pointerId:e.pointerId});
    if(pointers.size===2){
      const other=[...pointers.values()].find(a=>a.pointerId!==e.pointerId)!;
      const distance=(q:Screen)=>Math.max(8,Math.hypot(q.x-other.x,q.y-other.y));
      v.zoom({x:(prev.x+other.x)/2,y:(prev.y+other.y)/2},distance(prev)/distance(p));
      v.pan((p.x-prev.x)/2,(p.y-prev.y)/2);schedule();return;
    }
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.changed&&Math.hypot(p.x-drag.start.x,p.y-drag.start.y)<(drag.touched?5:3))return;
    drag.changed=true;
    const dx=p.x-drag.last.x,dy=p.y-drag.last.y;
    drag.last=p;
    if(drag.mode==="drag"&&drag.hit){
      drag.delta=displacement(drag,p);
      state.onDrag(drag.hit.item.id,drag.delta,"move",drag.hit.at);
    }else if(drag.mode==="pan")v.pan(dx,dy);
    else if(drag.mode==="orbit")v.orbit(dx,dy);
    schedule();
  }
  function up(e:PointerEvent){
    if(!state||!pointers.has(e.pointerId))return;
    const g=drag;
    pointers.delete(e.pointerId);
    if(ink.hasPointerCapture(e.pointerId))ink.releasePointerCapture(e.pointerId);
    if(!g||g.id!==e.pointerId)return;
    const p=local(e);
    if(g.mode==="drag"&&g.changed)g.delta=displacement(g,p);
    else if(!g.changed&&e.button===0&&!e.altKey){
      if(state.capture){
        const result=studioLandmark(v.ray(p),pieces,state,state.capture);
        cursor=undefined;schedule();
        if(result)state.capture.onPoint(result.at,result.kind);
      }else if(g.toggle&&g.hit)state.onSelect(g.hit.item.id,g.additive);
      else if(!g.hit){
        if(state.onPick)state.onPick(v.plane(p));
        else state.onSelect(null,false);
      }
    }
    finish("end");
  }
  function wheel(e:WheelEvent){
    e.preventDefault();
    if(pointers.size)return;
    const multiplier=e.deltaMode===1?15:e.deltaMode===2?v.height:1;
    v.zoom(local(e),Math.exp(clamp(e.deltaY*multiplier*.0015,-.75,.75)));schedule();
  }
  function lost(e:PointerEvent){if(pointers.has(e.pointerId))cancel();}
  function escape(e:KeyboardEvent){
    if(e.key==="Escape"&&pointers.size){e.preventDefault();e.stopImmediatePropagation();cancel();}
  }
  function menu(e:Event){e.preventDefault();}
  const observer=new ResizeObserver(resize);
  observer.observe(host);
  const abort=new AbortController(),options={signal:abort.signal};
  ink.addEventListener("pointerdown",down,options);
  ink.addEventListener("pointerleave",()=>{cursor=undefined;schedule();},options);
  ink.addEventListener("pointermove",move,options);
  ink.addEventListener("pointerup",up,options);
  ink.addEventListener("pointercancel",lost,options);
  ink.addEventListener("lostpointercapture",lost,options);
  ink.addEventListener("wheel",wheel,{...options,passive:false});
  ink.addEventListener("contextmenu",menu,options);
  window.addEventListener("keydown",escape,{...options,capture:true});
  window.addEventListener("blur",cancel,options);
  return {
    sync(next:StudioViewportProps,units:Measures){
      const prev=state;
      measures=units;state=next;
      // The inventory may re-create its filtered array while dragging.
      // Keep meshes and source slots if the visible objects did not change.
      if(!prev||prev.shapes!==next.shapes||prev.items.length!==next.items.length||
          (prev.items!==next.items&&next.items.some((item,i)=>prev.items[i]!==item)))pieces=studioPieces(next.items,next.shapes);
      if(!prev){resize();return;}
      const reset=prev.resetKey!==next.resetKey||prev.view!==next.view||
        prev.size.x!==next.size.x||prev.size.y!==next.size.y||prev.size.z!==next.size.z;
      // The rack immediately closes the gap when a focused item enters
      // the container. Follow that item so its neighbour cannot appear to
      // be the selected cargo. Keep drag, zoom and normal fit unchanged.
      const focus=prev.focusKey!==next.focusKey ||
        (focused && !reset && prev.items!==next.items && movedBetweenZones(prev.items,next.items,next.selected));
      if(reset||focus){
        cancel();
        focused=focus&&next.selected.length>0;
        v.fit(next,v.width,v.height,focused,reset);
      }else if(drag?.hit&&!pieces.some(p=>p.owner.id===drag?.hit?.item.id))cancel();
      schedule();
    },
    dispose(){
      disposed=true;abort.abort();observer.disconnect();
      cancelAnimationFrame(drawId);
      gpu?.dispose();
    },
  };
}

export default function StudioViewport(props:StudioViewportProps){
  const lang=useLanguage();
  const measures={...useDisplayMeasures(),bay:studioCopy(lang).bay};
  const host=useRef<HTMLDivElement>(null),floor=useRef<HTMLCanvasElement>(null),ink=useRef<HTMLCanvasElement>(null);
  const api=useRef<ReturnType<typeof mount>|null>(null);
  useLayoutEffect(()=>{
    const instance=mount(host.current!,floor.current!,ink.current!);
    api.current=instance;
    return ()=>{api.current=null;instance.dispose();};
  },[]);
  useLayoutEffect(()=>{api.current?.sync(props,measures);});
  return <div className={styles.viewport} ref={host} data-testid="studio-viewport" data-view={props.view}>
    <canvas ref={floor} className={styles.floor} aria-hidden="true"/>
    <canvas ref={ink} className={styles.ink} data-testid="studio-canvas" tabIndex={0} role="img"
      aria-label={tr("可交互三维装柜视图")}/>
  </div>;
}
