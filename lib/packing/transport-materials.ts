import * as THREE from "three";
import { prismData } from "./uld-model";
import { TRANSPORT_COLORS, type TransportPart } from "./transport-model";

const FINISHES = {
  panel: { asset:"painted-steel", tileMm:[380,380], color:"#ffffff", normal:.38, roughness:1, metalness:1 },
  structural: { asset:"painted-steel", tileMm:[380,380], color:"#bacfd2", normal:.34, roughness:1.18, metalness:1 },
  // The original teal base map is not assigned to white cab paint.
  cab: { asset:"painted-steel", tileMm:[380,380], color:"#d9e5e8", unpigmented:true, normal:.25, roughness:1, metalness:.75 },
  zinc: { asset:"galvanized-steel", tileMm:[160,160], color:"#e4eaf0", normal:.26, roughness:1.15, metalness:.88 },
  // Neutral metal microdetail is an approximation of aluminum, not a zinc tint.
  alloy: { asset:"galvanized-steel", tileMm:[160,160], color:"#bfc6ca", unpigmented:true, normal:.22, roughness:1.42, metalness:.80 },
  floor: { asset:"marine-plywood", tileMm:[420,250], color:"#ffffff", normal:.55, roughness:1, metalness:0 },
  rubber: { asset:"rubber-gasket", tileMm:[130,130], color:"#ffffff", normal:.42, roughness:1, metalness:0 },
  glass: { tileMm:[160,160], color:"#739cad", normal:0, roughness:.20, metalness:0 },
} as const;
export type TransportSurface = keyof typeof FINISHES;
type TransportAsset = "painted-steel"|"galvanized-steel"|"marine-plywood"|"rubber-gasket";
export type TransportTextureSet = {color:THREE.Texture;normal:THREE.Texture;orm:THREE.Texture};
export type TransportTextures = Readonly<Partial<Record<TransportAsset,TransportTextureSet>>>;

/** Surface families, not product surveys or changes to transport/solver bounds. */
export function transportSurface(part:TransportPart,spaceId:string):TransportSurface {
  if(part.role==="tire")return "rubber";
  if(part.role==="glass")return "glass";
  if(part.role==="floor")return !part.name.startsWith("pallet")&&/(?:rf|rh)$/i.test(spaceId)?"alloy":"floor";
  if(part.name.startsWith("uld-"))return part.name==="uld-strap"?"rubber":"alloy";
  if(/^door-(?:lock-rod|rod-guide|hinge|handle)$/.test(part.name)||part.name==="reefer-grille")return "zinc";
  if(part.role==="cab")return "cab";
  return part.role==="frame"?"structural":"panel";
}

export function transportAsset(surface:TransportSurface):TransportAsset|undefined {
  const style=FINISHES[surface];
  return "asset" in style?style.asset:undefined;
}

export function transportTileMm(surface:TransportSurface){return FINISHES[surface].tileMm;}

export function transportSurfaceMaterial(surface:TransportSurface,textures:TransportTextures,fallbackColor:THREE.ColorRepresentation=0xffffff):THREE.MeshStandardMaterialParameters {
  const style=FINISHES[surface],asset=transportAsset(surface),maps=asset?textures[asset]:undefined;
  return {
    color:maps||surface==="glass"?style.color:fallbackColor,
    map:maps&&!("unpigmented" in style)?maps.color:null,
    normalMap:maps?.normal??null,
    normalScale:new THREE.Vector2(style.normal,style.normal),
    // Packed original texture: G roughness, B metalness; AO is neutral.
    roughnessMap:maps?.orm??null,
    metalnessMap:maps&&style.metalness>0?maps.orm:null,
    roughness:maps?style.roughness:surface==="glass"?style.roughness:.76,
    metalness:maps?style.metalness:surface==="glass"?0:.16,
  };
}

export function transportDetailedMaterial(part:TransportPart,surface:TransportSurface,textures:TransportTextures) {
  return transportSurfaceMaterial(surface,textures,TRANSPORT_COLORS[part.role]);
}

export function configureTransportMap(texture:THREE.Texture,sRGB:boolean):THREE.Texture {
  texture.colorSpace=sRGB?THREE.SRGBColorSpace:THREE.NoColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.anisotropy=4;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

const missing:TransportTextures=Object.freeze({});
let textures:TransportTextures=missing;
const loaded=new Set<TransportAsset>();
const subscribers=new Set<()=>void>();
export const transportTextureSnapshot=()=>textures;
export const transportServerTextures=()=>missing;
export function subscribeTransportTextures(listener:()=>void) {
  subscribers.add(listener);
  return ()=>{subscribers.delete(listener);};
}
/** At most four immutable triplets are shared per page. Lite/wireframe never request them. */
export function loadTransportTextures(surfaces:readonly TransportSurface[]) {
  if(typeof document==="undefined")return;
  for(const surface of surfaces) {
    const asset=transportAsset(surface);
    if(!asset||loaded.has(asset))continue;
    loaded.add(asset);
    const loader=new THREE.TextureLoader();
    const requests=["basecolor","normal-gl","orm"].map(suffix=>loader.loadAsync(`/landing-studio/maps/${asset}-${suffix}.webp`));
    void Promise.allSettled(requests).then(([color,normal,orm])=>{
      if(color.status==="fulfilled"&&normal.status==="fulfilled"&&orm.status==="fulfilled"){
        textures={...textures,[asset]:{
          color:configureTransportMap(color.value,true),
          normal:configureTransportMap(normal.value,false),
          orm:configureTransportMap(orm.value,false),
        }};
        subscribers.forEach(listener=>listener());
      }else{
        for(const completed of [color,normal,orm])if(completed.status==="fulfilled")completed.value.dispose();
        // Broken maps cannot take down the scene. A page reload may retry them.
      }
    });
  }
}

/** Physical UVs in original millimeters, with U following the floor length. */
export function createTransportDetailGeometry(part:TransportPart,surface:TransportSurface) {
  const [tileU,tileV]=FINISHES[surface].tileMm;
  if(part.profile){
    const {vertices,faces}=prismData(part.profile,part.size[0]);
    const xyz:number[]=[],uv:number[]=[];
    const a=new THREE.Vector3(),b=new THREE.Vector3(),normal=new THREE.Vector3();
    for(const face of faces){
      a.fromArray(vertices[face[1]]).sub(normal.fromArray(vertices[face[0]]));
      b.fromArray(vertices[face[2]]).sub(normal);
      normal.crossVectors(a,b).normalize();
      for(let i=1;i<face.length-1;i++)for(const index of [face[0],face[i],face[i+1]]){
        const [x,y,z]=vertices[index];xyz.push(x,y,z);
        if(Math.abs(normal.x)>.5)uv.push(z/tileU,y/tileV);
        else uv.push(x/tileU,(y*normal.z-z*normal.y)/tileV);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    return g;
  }
  if(part.shape==="wheel"){
    const radius=part.size[0]/2,width=part.size[2];
    const g=new THREE.CylinderGeometry(radius,radius,width,24);
    const i=g.getIndex()!,uv=g.getAttribute("uv"),pos=g.getAttribute("position");
    for(const group of g.groups){
      const indices=new Set<number>();
      for(let j=group.start;j<group.start+group.count;j++)indices.add(i.getX(j));
      for(const j of indices){
        if(group.materialIndex===0)uv.setXY(j,uv.getX(j)*(2*Math.PI*radius)/tileU,uv.getY(j)*width/tileV);
        else uv.setXY(j,pos.getX(j)/tileU,pos.getZ(j)/tileV);
      }
    }
    return g;
  }
  const g=new THREE.BoxGeometry(...part.size);
  const pos=g.getAttribute("position"),uv=g.getAttribute("uv"),ix=g.getIndex()!;
  // Match BoxGeometry winding on opposed faces without per-face materials.
  const axes=[[2,1],[2,1],[0,2],[0,2],[0,1],[0,1]] as const;
  for(const [face,group] of g.groups.entries()){
    const [u,v]=axes[face];
    const signU=[-1,1,1,1,1,-1][face],signV=face===2?-1:1;
    for(let j=group.start;j<group.start+group.count;j++) {
      const i=ix.getX(j);
      uv.setXY(i,pos.getComponent(i,u)*signU/tileU,pos.getComponent(i,v)*signV/tileV);
    }
  }
  return g;
}
