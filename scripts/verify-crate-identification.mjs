/** CF-03 synthetic fixture. Run with Node type transforms and the benchmark test loader. */
import assert from "node:assert/strict";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {chromium} from "@playwright/test";
import {startStaticRelease} from "./serve-static-release.mjs";
import {packLoadingWorkflow} from "../lib/packing/pack-loading.ts";
import {DEFAULT_PALLET_BUILD} from "../lib/packing/loading-workflow.ts";
import {serializeWorkspaceBackup} from "../lib/packing/workspace-file.ts";
const base={id:"QA-Crate",name:"QA crate test",length:200,width:200,height:200,weight:5,quantity:1,
 priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,color:"#5b9ba0"};
const products=["SKU-A","SKU-B"].map(id=>({...base,id,sku:id,name:id}));
const container={id:"qa-container",name:"QA container",length:2400,width:1600,height:1600,doorWidth:1600,doorHeight:1600,maxWeight:1000};
const palletBuild={...structuredClone(DEFAULT_PALLET_BUILD),mix:"mixed",config:{...DEFAULT_PALLET_BUILD.config,maxCargoHeight:400,
 packaging:{...DEFAULT_PALLET_BUILD.config.packaging,enclosure:"panel",lid:true,opacity:1}}};
const req={workflow:"palletized",container,products,mode:"mixed",strategy:"practical",clearance:0,palletBuild};
const plan=packLoadingWorkflow(req);
assert.equal(plan.validation.valid,true,JSON.stringify(plan.validation));assert.equal(plan.pallets.length,1);assert.equal(plan.placements.length,2);
const name=plan.pallets[0].id;
const contents=serializeWorkspaceBackup({...req,lengthUnit:"mm",weightUnit:"kg",practicalTargetPercent:85,targetVolumePercent:85,targetWeightPercent:90,customContainers:[container]},"4.2.0",plan);
const out=process.env.QA_OUTPUT_DIR||"outputs/crate-identification";
await mkdir(out,{recursive:true});
const server=await startStaticRelease(process.env.QA_EXPORT_DIR||"out");
const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_EXECUTABLE||undefined,headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const result=[];
try{
 for (const backend of ["webgl","fallback"]){
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  try{
   await page.addInitScript(backend=>{localStorage.setItem("cargo-fit-language","en");if(backend==="fallback"){const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...args){return k.startsWith("webgl")?null:orig.call(this,k,...args);};}},backend);
   await page.goto(server.url+"/app");
   await page.locator('main[aria-busy="false"]').waitFor({timeout:60000});
   await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({name:"crate.json",mimeType:"application/json",buffer:Buffer.from(contents)});
   await page.getByRole("dialog").getByRole("button",{name:/^(Restore workspace|Restore)$/i}).click();
   const scene=page.locator(".scene-workbench-container").first();
   const model=backend==="webgl"?scene.locator(".scene-canvas canvas").first():scene.locator(".scene-fallback svg").first();
   await model.waitFor({timeout:20000});
   if(backend==="fallback"){
     const txt=scene.getByTestId("fallback-crate-sticker");
     await txt.waitFor();
     assert.equal(await txt.textContent(),name+" · Mixed load · 2 SKU");
   }else{
     await page.locator(".scene-view-toolbar").first().getByRole("button",{name:"Top",exact:true}).click();
   }
   await model.screenshot({path:out+"/crate-"+backend+"-unselected.png"});
   await scene.getByRole("button",{name:"Pallet loads",exact:true}).click();
   if(backend==="fallback"){
     await scene.getByTestId("fallback-crate-lid").getByRole("button").click();
   }else{
     await model.scrollIntoViewIfNeeded();
     const area=await model.boundingBox();
     assert.ok(area);
     await page.mouse.click(area.x+area.width*.397,area.y+area.height*.371);
   }
   const details=scene.getByTestId("pallet-cargo-contents");
   await details.waitFor();
   assert.deepEqual(await details.locator("dt").allTextContents(),["SKU-A","SKU-B"]);
   assert.deepEqual(await details.locator("dd").allTextContents(),["1 ctns","1 ctns"]);
   await details.screenshot({path:out+"/crate-"+backend+"-contents.png"});
   const opacity=scene.getByRole("slider",{name:"Packaging shell opacity"});
   await opacity.press("Home");
   assert.equal(await opacity.inputValue(),"0");
   if(backend==="fallback")assert.equal(await scene.getByTestId("fallback-crate-lid").count(),0);
   await model.screenshot({path:out+"/crate-"+backend+"-transparent.png"});
   await page.locator('summary').filter({hasText:/Files & backups/i}).first().click();
   const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Back up workspace'}).click();
   const archived=JSON.parse(await readFile(await (await dl).path(),"utf8"));
   assert.equal(archived.coordinatePlan.placements.length,2);
   assert.equal(archived.coordinatePlan.pallets[0].packaging.opacity,1);
   assert.deepEqual(errors,[]);
   result.push({backend,crate:name,cartons:2,skus:2,displayOpacityDidNotChangeExport:true});
  } finally {await page.close();}
 }
} finally {await browser.close();await server.close();await writeFile(out+"/crate-results.json", JSON.stringify(result,null,2));}
console.log(result);
