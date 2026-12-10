import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {startStaticRelease} from './serve-static-release.mjs';
import {packLoadingWorkflow} from '../lib/packing/pack-loading.ts';
import {DEFAULT_PALLET_BUILD} from '../lib/packing/loading-workflow.ts';
import {serializeWorkspaceBackup} from '../lib/packing/workspace-file.ts';

const container={id:'qa-drag',name:'QA drag container',length:2400,width:1600,height:1600,doorWidth:1600,doorHeight:1600,maxWeight:1000};
const product={id:'qa-carton',sku:'QA-CARTON',name:'QA carton',length:200,width:200,height:100,weight:4,quantity:2,priority:50,rotationPolicy:'fixed',stackable:false,maxStackLayers:0,color:'#278e83'};
const output=process.env.QA_DRAG_OUTPUT_DIR??'outputs/browser-drag';
await mkdir(output,{recursive:true});
const release=await startStaticRelease(process.env.QA_EXPORT_DIR??'out');
const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_EXECUTABLE||undefined,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results={};
try {
 for(const workflow of ['direct','palletized']){
 const request={workflow,container,products:[product],mode:'mixed',strategy:'practical',clearance:0,...(workflow==='palletized'?{palletBuild:structuredClone(DEFAULT_PALLET_BUILD)}:{})};
 const plan=packLoadingWorkflow(request);
 assert.ok(plan.validation.valid);
 assert.equal(plan.placements.length,2);
 const inputs={...request,lengthUnit:'mm',weightUnit:'kg',practicalTargetPercent:85,targetVolumePercent:85,targetWeightPercent:90,customContainers:[container]};
 const file=serializeWorkspaceBackup(inputs,'4.2.0',plan);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
 try{
 await ctx.addInitScript(()=>{localStorage.setItem('cargo-fit-language','en');const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k.includes('webgl')?null:orig.call(this,k,...a);};});
 const page=await ctx.newPage();page.setDefaultTimeout(15000);
 await page.goto(release.url+'/app');
 await page.locator('main[data-workflow-step="1"][aria-busy="false"]').waitFor();
 await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({name:'drag-fixture.json',mimeType:'application/json',buffer:Buffer.from(file)});
 await page.getByRole('dialog').getByRole('button',{name:/^(Restore workspace|Restore|恢复工作区)$/i}).click();
 const scene=page.locator('.scene-workbench-container').first(),panel=page.getByTestId('cad-edit-panel');
 await scene.locator('.scene-start-edit').click();await panel.waitFor();
 await panel.getByRole('button',{name:'Drag directly'}).click();
 await panel.getByRole('combobox',{name:'Edit group'}).selectOption(workflow==='palletized'?'pallet':'selection');
 const svg=scene.locator('svg[aria-label="Actual-coordinate top view"]').first();
 const rect=svg.locator('rect[aria-label^="QA-CARTON "]').last();await rect.scrollIntoViewIfNeeded();
 const bounding=await rect.boundingBox();assert.ok(bounding);
 const point={x:bounding.x+bounding.width/2,y:bounding.y+bounding.height/2};
 assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('aria-label')?.startsWith('QA-CARTON'),point),'Pointer hits a carton in the fallback view');
 const boxes=()=>svg.locator('rect[aria-label]').evaluateAll(els=>Object.fromEntries(els.map(e=>[e.getAttribute('aria-label'),{x:Number(e.getAttribute('x')),y:Number(e.getAttribute('y')),transform:e.getAttribute('transform')}])));
 const before=await boxes();
 await page.mouse.move(point.x,point.y);await page.mouse.down();
 await page.mouse.move(point.x+4,point.y+20,{steps:12});
 await page.waitForFunction(()=>[...document.querySelectorAll('.scene-workbench-container svg rect[aria-label^="QA-CARTON"]')].some(e=>e.getAttribute('transform')?.startsWith('translate')));
 const preview=await boxes();
 const movedPreview=Object.entries(preview).filter(([name,r])=>name.startsWith('QA-CARTON')&&r.transform);
 assert.equal(movedPreview.length,workflow==='palletized'?2:1);
 await page.screenshot({path:output+'/'+workflow+'-drag-live.png'});
 await page.mouse.up();
 const x=panel.getByRole('textbox',{name:'X absolute coordinate'});
 const y=panel.getByRole('textbox',{name:'Y absolute coordinate'});
 await page.waitForFunction(previous=>[...document.querySelectorAll('.scene-workbench-container svg rect[aria-label^="QA-CARTON"]')].some(e=>{const r=previous[e.getAttribute('aria-label')];return r&&(Number(e.getAttribute('x'))!==r.x||Number(e.getAttribute('y'))!==r.y);}),before);
 const after=await boxes();
 const displacement=(name)=>[after[name].x-before[name].x,after[name].y-before[name].y];
 const displacements=movedPreview.map(([name])=>displacement(name));
 if(workflow==='palletized') assert.ok(displacements.every(([dx,dy])=>Math.abs(dx-displacements[0][0])<0.0001 && Math.abs(dy-displacements[0][1])<0.0001),'Both member boxes move as one rigid unit');
 const target={x:Number(await x.inputValue()),y:Number(await y.inputValue())};
 await panel.getByRole('button',{name:'Undo',exact:true}).click();
 assert.deepEqual(await boxes(),before,'Undo restores all visible positions and clears the preview');
 await panel.getByRole('button',{name:'Redo',exact:true}).click();
 assert.deepEqual(await boxes(),after,'Redo restores entire displacement');
 await page.screenshot({path:output+'/'+workflow+'-drag-committed.png'});
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 const trigger=page.locator('summary').filter({hasText:/Files & backups/i}).first();
 await trigger.click();
 const waiting=page.waitForEvent('download');await page.getByRole('button',{name:/Back up workspace|Backup workspace/}).click();
 const dl=await waiting;const archived=JSON.parse(await readFile(await dl.path(),'utf8'));
 assert.equal(archived.coordinatePlan.placements.length,plan.placements.length);
 const original=new Map(plan.placements.map(p=>[p.id,p]));
 const actual=archived.coordinatePlan.placements.map(p=>[p.x-original.get(p.id).x,p.y-original.get(p.id).y,p.z-original.get(p.id).z]);
 assert.equal(actual.filter(v=>v.some(n=>Math.abs(n)>0.001)).length,workflow==='palletized'?2:1);
 if(workflow==='palletized'){assert.deepEqual(actual[0],actual[1]);const p=archived.coordinatePlan.pallets[0];assert.deepEqual([p.x-plan.pallets[0].x,p.y-plan.pallets[0].y,p.z-plan.pallets[0].z],actual[0]);}
 results[workflow]={status:'pass',target,actual};
 }catch(error){results[workflow]={status:'fail',error:String(error)};}finally{await ctx.close();await writeFile(output+'/drag-results.json',JSON.stringify(results,null,2));}
 }
}finally{await browser.close();await release.close();}
console.log(results);
if(Object.values(results).some(item=>item.status!=='pass'))process.exitCode=1;
