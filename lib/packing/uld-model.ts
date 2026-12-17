import type { TransportPart } from "./transport-model";
import type { ContainerSpec } from "./types";
import type { SceneSize } from "./camera-fit";
import { measuredShoulder, uldProfile, type UldProfile } from "./uld-profile";

// Cross-sections are ordered [transverse, vertical] points extruded along X.
type Section = [number, number][];
function section(width: number, base: number, sides: number, floor: number, rise: number, top: number): Section {
  const w = width / 2;
  if (!sides) return [[-w,floor],[-w,top],[w,top],[w,floor]];
  const right = sides === 1 ? base - w : base / 2;
  return [
    ...(sides === 2 ? [[-right,floor],[-w,rise]] as Section : [[-w,floor]] as Section),
    [-w,top],[w,top],[w,rise],[right,floor],
  ];
}

// Nominal LD3 external contour reference only. Do not use as an internal
// measurement: missing measurements reserve the wings in contourZones().
function shoulder(c: ContainerSpec) {
  return measuredShoulder(c) ?? 495;
}

export function prismData(profile: Section, depth: number) {
  const n = profile.length;
  const vertices = [-1,1].flatMap(side => profile.map(([z,y]): SceneSize => [side*depth/2,y,z]));
  const faces = [
    profile.map((_,i)=>n-i-1), profile.map((_,i)=>n+i),
    ...profile.map((_,i)=>[i,(i+1)%n,n+(i+1)%n,n+i]),
  ];
  return {vertices,faces};
}

export function transportWire(c: ContainerSpec): [SceneSize, SceneSize][] {
  const p = uldProfile(c);
  const outline = section(c.width,p?.base ?? c.width,p?.sides ?? 0,0,shoulder(c),c.height);
  const {vertices} = prismData(outline,c.length);
  const n = outline.length;
  return outline.flatMap((_,i): [SceneSize,SceneSize][] => {
    const j = (i+1)%n;
    return [[vertices[i],vertices[j]],[vertices[n+i],vertices[n+j]],[vertices[i],vertices[n+i]]];
  });
}

export function uldParts(c: ContainerSpec, p: UldProfile): TransportPart[] {
  const parts: TransportPart[] = [];
  const plate = (name:string, role:TransportPart["role"], x:number, depth:number, points:Section) => {
    const zs=points.map(([z])=>z), ys=points.map(([,y])=>y);
    const z=(Math.min(...zs)+Math.max(...zs))/2, y=(Math.min(...ys)+Math.max(...ys))/2;
    // Clockwise in Z/Y is outward at +X.
    const area=points.reduce((sum,[a,b],i)=>{
      const next=points[(i+1)%points.length];
      return sum+a*next[1]-b*next[0];
    },0);
    const profile:Section=points.map(([a,b])=>[a-z,b-y]);
    if(area>0)profile.reverse();
    parts.push({name,role,shape:"prism",profile,position:[x,y,z],
      size:[depth,Math.max(...ys)-Math.min(...ys),Math.max(...zs)-Math.min(...zs)]});
  };
  const box=(name:string,role:TransportPart["role"],position:SceneSize,size:SceneSize)=>
    parts.push({name,role,position,size,shape:"box"});
  const half=p.outerLength/2, w=p.outerWidth/2, h=p.height, lip=18;
  const rise=shoulder(c), bottom=h+lip-p.outerHeight;
  const center=p.sides===1?(p.outerBase-p.outerWidth)/2:0;
  const doorCenter=p.sides===1?(p.base-p.width)/2:0;
  const outside=section(p.outerWidth,p.outerBase,p.sides,0,rise,h);
  box("uld-base","frame",[0,bottom/2,center],[p.outerLength,-bottom,p.outerBase]);
  box("uld-roof","cab",[0,h+lip/2,0],[p.outerLength,lip,p.outerWidth]);
  plate("uld-back","body",8-half,16,outside);
  // Recessed face under the door. Hardware fits inside the published depth.
  plate("uld-front","cab",half-31,10,outside);
  for (const sign of [-1,1]) {
    const slope=p.sides===2 || (sign===1 && p.sides===1);
    const low=slope?rise:0, skin=w-p.width/2;
    box("uld-side","cab",[0,(h+low)/2,sign*(w-skin/2)],[p.outerLength,h-low,skin]);
    if (slope) {
      const foot=center+sign*p.outerBase/2, inside=doorCenter+sign*p.base/2;
      plate("uld-bevel","body",0,p.outerLength,[[foot,0],[sign*w,rise],[sign*p.width/2,rise],[inside,0]]);
    }
  }
  const doorWidth = Math.max(1,Math.min(c.doorWidth,p.base));
  const doorHeight = Math.max(1,Math.min(c.doorHeight,h));
  box("uld-door","body",[half-20,doorHeight/2,doorCenter],[12,doorHeight,doorWidth]);
  for (const side of [-1,1]) {
    box("uld-jamb","frame",[half-7,doorHeight/2,doorCenter+side*(doorWidth/2+10)],[14,doorHeight,20]);
    box("uld-strap","frame",[half-8,doorHeight/2,doorCenter+side*doorWidth*.29],[10,doorHeight,21]);
  }
  const header = Math.min(20,h+lip-doorHeight);
  box("uld-header","frame",[half-7,doorHeight+header/2,doorCenter],[14,header,doorWidth+40]);
  return parts;
}
