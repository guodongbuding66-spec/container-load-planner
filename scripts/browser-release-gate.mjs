/** Strict real-browser release smoke; no fake screenshots or skipped GPU path. */
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {startStaticRelease} from './serve-static-release.mjs';
const output=process.env.QA_OUTPUT_DIR??'outputs/browser-release';await mkdir(output,{recursive:true});
const report=[];let browser,release;
try{
 release=await startStaticRelease(process.env.QA_EXPORT_DIR??'out');
 browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER_CHANNEL||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [width,height] of [[1440,900],[390,844]])for(const language of ['zh','en'])for(const graphics of ['webgl2','forced-fallback']){
  const id=`${width}x${height}-${language}-${graphics}`,row={id,status:'failed',screenshots:[],errors:[]};report.push(row);
  const context=await browser.newContext({viewport:{width,height},locale:language==='zh'?'zh-CN':'en-US',acceptDownloads:true});
  await context.addInitScript(({language,graphics})=>{localStorage.setItem('cargo-fit-language',language);if(graphics==='forced-fallback'){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(kind==='webgl'||kind==='webgl2'||kind==='experimental-webgl')return null;return original.call(this,kind,...args);};}},{language,graphics});
  const page=await context.newPage();page.on('pageerror',e=>row.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text());});
  const capture=async(name)=>{const path=`${output}/${id}-${name}.png`;await page.screenshot({path,fullPage:true,animations:'disabled',timeout:30000});row.screenshots.push(path);const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(overflow<=2,`${name}: horizontal overflow ${overflow}px`);};
  try{
   for(const route of ['/landing','/crew','/benchmarks','/app']){const res=await page.goto(release.url+route,{waitUntil:'domcontentloaded',timeout:30000});assert.ok(res?.ok(),`${route}: HTTP ${res?.status()}`);await page.locator('body').waitFor({state:'visible'});await page.waitForFunction(lang=>document.documentElement.lang.toLowerCase().startsWith(lang),language,{timeout:15000});await capture(route.slice(1));}
   // Actual React command palette (not the isolated native-dialog fixture).
   const topbarMenu=page.locator('.mobile-topbar-toggle');
   if(await topbarMenu.isVisible())await topbarMenu.click();
   const commandTrigger=page.getByRole('button',{name:/打开命令搜索|Open command palette/});
   await commandTrigger.focus();await page.keyboard.press('Control+k');
   const commandDialog=page.locator('dialog.command-palette-dialog[open]');
   await commandDialog.waitFor({state:'visible'});
   const commandInput=commandDialog.getByRole('combobox');
   assert.ok(await commandInput.evaluate(el=>document.activeElement===el));
   await commandInput.fill('theme 深色');
   assert.equal(await commandDialog.getByRole('option').count(),1);
   await commandInput.evaluate(el=>{el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}));});
   assert.ok(await commandDialog.isVisible());
   await commandInput.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})));
   await commandInput.fill('CARGOFIT-NO-COMMAND-20261202');assert.equal(await commandDialog.getByRole('option').count(),0);
   await commandInput.fill('');await page.keyboard.press('ArrowUp');
   await page.waitForFunction(()=>{const el=document.querySelector('dialog.command-palette-dialog input');const item=el&&document.getElementById(el.getAttribute('aria-activedescendant'));if(!item)return false;const r=item.getBoundingClientRect(),list=item.parentElement.getBoundingClientRect();return r.top>=list.top-1&&r.bottom<=list.bottom+1;});
   await capture('command-palette');await page.keyboard.press('Escape');await commandDialog.waitFor({state:'hidden'});
   assert.ok(await commandTrigger.evaluate(el=>document.activeElement===el));
   await page.keyboard.press('Control+k');await commandDialog.waitFor({state:'visible'});assert.equal(await commandInput.inputValue(),'');
   await page.keyboard.press('Escape');await commandDialog.waitFor({state:'hidden'});
   if(await topbarMenu.isVisible())await topbarMenu.click();
   const workflowNav=page.locator('#workflow-navigation');
   const switchSimple=workflowNav.getByRole('button',{name:/切换至极简 3 步新手模式|Switch to 3-step Simple Mode/});
   await switchSimple.click({timeout:15000});
   const switchExpert=workflowNav.getByRole('button',{name:/切换回完整 7 步专家模式|Switch to full 7-step Expert Mode/});
   assert.equal(await switchExpert.getAttribute('aria-pressed'),'true');
   if(width<768){
    const trigger=workflowNav.locator('.mobile-step-trigger');
    await trigger.click();
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    const drawer=workflowNav.locator('.mobile-step-drawer');
    assert.equal(await drawer.getByRole('button').count(),3);
    await drawer.getByRole('button').first().focus();
    await page.keyboard.press('Escape');
    assert.equal(await trigger.getAttribute('aria-expanded'),'false');
    assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
   }else assert.equal(await workflowNav.locator('.wizard-steps-simple button').count(),3);
   await capture('simple-navigation');
   await switchExpert.click();
   assert.equal(await switchSimple.getAttribute('aria-pressed'),'false');
   await page.getByRole('button',{name:/一键示例出 3D 图|1-Click Demo 3D Plan/}).click({timeout:15000});
   await page.getByRole('dialog',{name:/载入示例|Load the example/}).getByRole('button',{name:/^(载入示例|Load example)$/}).click();
   await page.locator('main[data-workflow-step="7"]').waitFor({state:'visible',timeout:120000});
   const region=page.locator('.scene-view-toolbar').first();await region.waitFor({state:'visible',timeout:30000});
   if(graphics==='webgl2'){
    await page.locator('.scene-canvas canvas').first().waitFor({state:'visible',timeout:30000});
    await region.getByRole('button',{name:/^(俯视|Top)$/}).click();await capture('top');
    const download=page.waitForEvent('download',{timeout:30000});await region.getByRole('button',{name:/保存图片|Save image/}).click();const file=await download;assert.ok(file.suggestedFilename().endsWith('.png'));assert.equal(await file.failure(),null);await file.saveAs(`${output}/${id}-scene.png`);
   }else{
    await page.getByRole('img',{name:/真实坐标俯视图|Actual-coordinate top view/}).first().waitFor({state:'visible',timeout:30000});assert.equal(await page.locator('.scene-canvas canvas').count(),0);
   }
   await capture('result');
   const overview=page.locator('.result-overview-shell');
   assert.equal(await overview.locator('.metric-card').count(),4);
   await overview.getByRole('button',{name:/查看复核|View review/}).click();
   const sku=page.locator('.sku-result-summary');await sku.waitFor({state:'visible'});
   const search=sku.getByRole('searchbox',{name:/搜索 SKU 明细|Search SKU breakdown/});
   await search.fill('CARGOFIT-QA-NONEXISTENT-SKU-20261201');
   assert.equal(await sku.locator('.record-screen-only .summary-item').count(),0);
   await search.fill('');await sku.locator('.record-screen-only .summary-item').first().waitFor({state:'visible'});
   assert.ok(await sku.locator('.summary-item .unloaded').first().isVisible());
   assert.ok(await sku.locator('.summary-item .progress').first().isVisible());
   await capture('result-review');assert.deepEqual(row.errors,[]);row.status='passed';
  }catch(error){row.failure=String(error);await page.screenshot({path:`${output}/${id}-failure.png`,fullPage:true,timeout:10000}).catch(()=>{});}finally{await context.close();}
 }
}catch(error){report.push({id:'infrastructure',status:'failed',failure:String(error)});}finally{await browser?.close();await release?.close();await writeFile(`${output}/results.json`,JSON.stringify(report,null,2));}
console.log(JSON.stringify(report.map(({id,status,failure,errors})=>({id,status,failure,errors})),null,2));if(report.length!==8||report.some(r=>r.status!=='passed'))process.exitCode=1;
