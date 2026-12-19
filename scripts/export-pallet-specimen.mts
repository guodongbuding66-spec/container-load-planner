import {writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {DEFAULT_PACKAGING,packagingParts} from "../lib/packing/packaging.ts";
import {createPackagingFinish,packagingFaceUV} from "../lib/packing/packaging-materials.ts";
import type {SceneSize} from "../lib/packing/camera-fit.ts";
const out=process.argv[2];
if(!out) throw new Error("Specify the local output directory");
mkdirSync(out,{recursive:true});
const finish=createPackagingFinish("wood",1), assets=["map","normalMap","roughnessMap"] as const, surfaces=["face","end"];
for(const [i, m] of finish.materials.entries()) for(const asset of assets){
  const data=m[asset]!.image as {data:Uint8Array;width:number;height:number};
  writeFileSync(join(out,surfaces[i]+"-"+asset+".rgba"),data.data);
}
const dimensions=[1200,800,144] as const;
const parts=packagingParts(...dimensions,DEFAULT_PACKAGING).map((p,i)=>({...p,phase:[(i*0.61803398875)%1,(i*0.41421356237)%1],uv:([0,1,2] as const).map(n=>packagingFaceUV([p.dx,p.dz,p.dy] as SceneSize,n,"wood"))}));
const map=finish.materials[0].map!.image as {width:number;height:number};
writeFileSync(join(out,"specimen.json"),JSON.stringify({dimensions,parts,textureSize:[map.width,map.height]}));
finish.dispose();
