import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { PackagingSpec } from "./packaging";
import type { SceneSize } from "./camera-fit";

export type PackagingMaterial = PackagingSpec["material"];
type Surface = "face" | "end";
type Axis = 0 | 1 | 2;
const AXES: Axis[] = [0, 1, 2];
const TAU = 2 * Math.PI;
const TILE_WIDTH = 512;
const TILE_HEIGHT = 128;

export function packagingFaceUV(size: SceneSize, normal: Axis, material: PackagingMaterial) {
  const ranked = [...AXES].sort((a, b) => size[b] - size[a]);
  const [long, middle, thin] = ranked;
  const faceAxes = AXES.filter(axis => axis !== normal);
  if (material === "plywood" && normal !== thin) {
    return { u: faceAxes.find(axis => axis !== thin)!, v: thin, tileU: 560, tileV: 24, surface: "end" as const };
  }
  if (material === "wood" && normal === long) {
    return { u: middle, v: thin, tileU: 215, tileV: 215, surface: "end" as const };
  }
  const [u, v] = faceAxes.sort((a, b) => size[b] - size[a]);
  const [tileU, tileV] = material === "wood" ? [1040, 228] : material === "plywood" ? [760, 176] : [160, 160];
  return { u, v, tileU, tileV, surface: "face" as const };
}

/** Assign physical UVs to each face. Changing a dimension exposes more texture instead of stretching it. */
export function createPackagingGeometry(size: SceneSize, material: PackagingMaterial) {
  const m = Math.min(...size);
  const g = m >= 5 ? new RoundedBoxGeometry(...size, 1, Math.min(1.7, m * .09)) : new THREE.BoxGeometry(...size);
  const positions = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  const indices = g.getIndex();
  const surfaceIndices: [number[], number[]] = [[], []];
  g.groups.forEach((group, face) => {
    const normal = Math.floor(face / 2) as Axis;
    const { u, v, tileU, tileV, surface } = packagingFaceUV(size, normal, material);
    const seed = size[0] * .0069 + size[1] * .0037 + size[2] * .0143;
    const batch = surfaceIndices[surface === "face" ? 0 : 1];
    for (let n = group.start; n < group.start + group.count; n++) {
      const i = indices ? indices.getX(n) : n;
      batch.push(i);
      // Plywood veneers follow the actual sheet thickness, not a random position within the ply stack.
      const vCoord = material==="plywood" && surface==="end"
        ? (positions.getComponent(i,v)+size[v]/2)/tileV
        : positions.getComponent(i,v)/tileV+seed*.63;
      uv.setXY(i,positions.getComponent(i,u)/tileU+seed,vCoord);
    }
  });
  g.setIndex([...surfaceIndices[0], ...surfaceIndices[1]]);
  g.clearGroups();
  g.addGroup(0, surfaceIndices[0].length, 0);
  if (surfaceIndices[1].length) g.addGroup(surfaceIndices[0].length, surfaceIndices[1].length, 1);
  uv.needsUpdate = true;
  return g;
}

function hash(x: number, y: number) {
  const n = Math.imul(x + 1031, 374761393) + Math.imul(y + 8191, 668265263);
  return ((Math.imul(n ^ (n >>> 13), 1274126177) ^ (n >>> 16)) >>> 0) / 4294967295;
}
function tileNoise(u: number, v: number, columns: number, rows: number) {
  const x = u * columns, y = v * rows;
  const ix = Math.floor(x), iy = Math.floor(y);
  const a = x - ix, b = y - iy;
  const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
  const wrap = (n: number, count: number) => (n % count + count) % count;
  const sample = (i: number, j: number) => hash(wrap(i, columns), wrap(j, rows));
  return (sample(ix, iy) * (1 - s) + sample(ix + 1, iy) * s) * (1 - t)
    + (sample(ix, iy + 1) * (1 - s) + sample(ix + 1, iy + 1) * s) * t;
}
function woodFiber(u: number, v: number, veneer: boolean) {
  const drift = tileNoise(u, v, 4, 5) * .034 + Math.sin(TAU * u) * .011;
  const warp = v + drift + tileNoise(u, v, 6, 7) * (veneer ? .022 : .012);
  const growth = tileNoise(u, warp, veneer ? 13 : 7, veneer ? 18 : 27);
  const fiber = tileNoise(u, warp, 35, 81);
  const pores = Math.pow(tileNoise(u, warp, 66, 101), 8);
  const earlywood = Math.pow((1 + Math.sin(TAU * (warp * (veneer ? 11 : 21) + growth * .24))) * .5, 7);
  return (growth - .5) * .21 + (fiber - .5) * .16 - pores * .17 - earlywood * .07;
}

// Original growth rings, elongated earlywood fibres, localized knots and pores.
// Texture coordinates wrap across both axes. No photographic or baked lighting.
const KNOTS=[[.20,.37,.061,.104],[.72,.74,.047,.090],[.54,.12,.033,.057]] as const;
const wrapped=(t:number)=>t-Math.round(t);
export function timberHeight(u:number,v:number,end:boolean) {
  if(end) {
    const x=Math.sin(TAU*(u-.07))*.61, y=Math.sin(TAU*(v+.26))*.52;
    const ring=(Math.hypot(x,y)+tileNoise(u,v,7,8)*.065)*11;
    return -.103-Math.pow((1+Math.cos(TAU*ring))*.5,7)*.18+(tileNoise(u,v,81,51)-.5)*.15;
  }
  let w=v + .034*(tileNoise(u,v,6,4)-.5)+Math.sin(TAU*(u+v))*.017, knots=0;
  for(const [cx,cy,rx,ry] of KNOTS) {
    const dx=wrapped(u-cx)/rx, dy=wrapped(v-cy)/ry, f=dx*dx+dy*dy;
    if(f>7) continue;
    const radius=Math.sqrt(f);
    const influence=Math.exp(-f*1.68);
    w += Math.tanh(dy*1.8)*influence*ry*.49;
    knots += (.115+.07*Math.cos(radius*24))*influence + .038*Math.pow((1+Math.cos(radius*18))*.5,6)*Math.exp(-f*.40);
  }
  const growth=tileNoise(u,w,9,35), fibre=tileNoise(u,w,41,108);
  const bands=Math.pow((1+Math.sin(TAU*(w*27+growth*.37)))*.5,8);
  const shortFibre=Math.pow(tileNoise(u,w,71,107),7)*.13;
  const thinSaw=(tileNoise(u,w,112,13)-.5)*.024;
  return (growth-.5)*.19+(fibre-.5)*.19-knots-bands*.09-shortFibre+thinSaw;
}

function surfaceHeight(material: PackagingMaterial, surface: Surface, u: number, v: number) {
  if (material === "plywood" && surface === "end") {
    const layer = v*8-Math.floor(v)*8;
    const veneer = Math.floor(layer), fraction = layer-veneer;
    const glue=Math.pow(1-Math.min(fraction,1-fraction)*2,12);
    return (veneer%2?-.10:.03)-glue*.078+woodFiber(u,v,true)*.40;
  }
  if (material === "wood") return timberHeight(u,v,surface === "end");
  if (material === "plywood") return woodFiber(u, v, true);
  if (material === "plastic") {
    // Fine, irregular mold texture rather than a checkerboard pattern on every face.
    const flow=tileNoise(u,v,8,22)-.5;
    const pebble=tileNoise(u,v,70,70)-.5;
    const pores=Math.pow(tileNoise(u,v,103,93),7);
    return flow*.055+pebble*.123-pores*.08;
  }
  // Bright crystalline spangle and finer tooling marks on the exposed metal.
  const crystals=tileNoise(u,v,22,23)-.5;
  const facet=Math.trunc(crystals*6)/6;
  return facet*.13+(tileNoise(u,v,26,73)-.5)*.09+(tileNoise(u,v,104,96)-.5)*.036;
}

type PixelMaps = [Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>];
const texturesBySurface = new Map<string, THREE.DataTexture[]>();
// One bounded immutable texture set per material/surface for all viewports.
// Each renderer releases its GPU upload when its own canvas is closed.
function makeSurfaceMaps(material: PackagingMaterial, surface: Surface) {
  const key = material + surface;
  const cached = texturesBySurface.get(key);
  if(cached) return cached;
  let pixels:PixelMaps;
  {
    const [width, height] = [TILE_WIDTH, TILE_HEIGHT];
    const fields = new Float32Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      fields[y * width + x] = surfaceHeight(material, surface, x / width, y / height);
    }
    const count = width * height * 4;
    const color = new Uint8Array(count), normal = new Uint8Array(count), roughness = new Uint8Array(count);
    const value = (x: number, y: number) => fields[((y + height) % height) * width + (x + width) % width];
    const byte = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255);
    const wood = material === "wood" || material === "plywood";
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, v = value(x, y);
      const strength=material === "wood" ? 1.45 : .85;
      const dx = (value(x - 1, y) - value(x + 1, y)) * strength;
      const dy = (value(x, y - 1) - value(x, y + 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const tone = (wood ? .93 : .87) + v;
      color.set([byte(tone), byte(tone - (wood ? .033 : 0)), byte(tone - (wood ? .082 : 0)), 255], i);
      normal.set([byte(.5 + dx / len * .5), byte(.5 + dy / len * .5), byte(.5 + .5 / len), 255], i);
      const rough = byte((wood ? .79 : material === "plastic" ? .62 : .41) - v * .44);
      roughness.set([rough, rough, rough, 255], i);
    }
    pixels = [color, normal, roughness];

  }
  const textures = pixels.map((data, i) => {
    const texture = new THREE.DataTexture(data, TILE_WIDTH, TILE_HEIGHT);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  });
  texturesBySurface.set(key,textures);
  return textures;
}

export function createPackagingFinish(material: PackagingMaterial, opacity: number) {
  const surfaces: Surface[] = material === "wood" || material === "plywood" ? ["face", "end"] : ["face"];
  const materials = surfaces.map(surface => {
    const [map, normalMap, roughnessMap] = makeSurfaceMaps(material, surface);
    const finish=new THREE.MeshStandardMaterial({
      map, normalMap, roughnessMap, roughness: 1, metalness: material === "steel" ? .67 : 0,
      normalScale: new THREE.Vector2(material==="plastic"?.43:.64, material==="plastic"?.43:.64), opacity, transparent: opacity < 1, depthWrite: opacity === 1,
    });
    if(material === "wood") {
      finish.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace("#include <uv_pars_vertex>",`#include <uv_pars_vertex>
#ifdef USE_INSTANCING
 attribute vec2 timberPhase;
#endif`).replace("#include <uv_vertex>",`#include <uv_vertex>
#ifdef USE_INSTANCING
 vMapUv+=timberPhase;
 vNormalMapUv+=timberPhase;
 vRoughnessMapUv+=timberPhase;
#endif`);
      };
      finish.customProgramCacheKey=()=> "cargo-physical-timber-phase-v1";
    }
    return finish;
  });
  return { materials, dispose: () => {
    materials.forEach(item => item.dispose());
  } };
}
