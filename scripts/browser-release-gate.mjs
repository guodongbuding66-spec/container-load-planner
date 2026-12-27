import {verifyShortfall} from "./verify-shortfall.mjs";
import {verifySavedPallet} from "./verify-saved-pallet.mjs";
import {verifyFieldFrames, verifySecuringFields} from "./verify-field-frames.mjs";
import {verifyContextRecovery, verifyLooseRemainder} from "./verify-v14.mjs";
/** Strict real-browser release smoke; no fake screenshots or skipped GPU path. */
import {chromium,firefox} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {startStaticRelease} from './serve-static-release.mjs';
import {verifyHeaderGeometry,verifyPlacementControls} from './verify-placement-controls.mjs';
import {verifyCartonControls} from './verify-carton-controls.mjs';
import {verifyAutomaticQuantities} from './verify-automatic-quantities.mjs';
const output=process.env.QA_OUTPUT_DIR??'outputs/browser-release';await mkdir(output,{recursive:true});
const report=[];let browser,release;
try{
 release=await startStaticRelease(process.env.QA_EXPORT_DIR??'out');
 const engine=process.env.QA_BROWSER==='firefox'?firefox:chromium;browser=await engine.launch(process.env.QA_BROWSER==='firefox'?{headless:true}:{headless:true,channel:process.env.QA_BROWSER_CHANNEL||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [width,height] of [[1440,900],[390,844]])for(const language of ['zh','en'])for(const graphics of ['webgl2','forced-fallback']){
  const id=`${width}x${height}-${language}-${graphics}`,row={id,status:'failed',fieldsChecked:0,screenshots:[],errors:[]};report.push(row);
  const context=await browser.newContext({viewport:{width,height},locale:language==='zh'?'zh-CN':'en-US',acceptDownloads:true});
  await context.addInitScript(({language,graphics})=>{localStorage.setItem('cargo-fit-language',language);if(graphics==='forced-fallback'){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(kind==='webgl'||kind==='webgl2'||kind==='experimental-webgl')return null;return original.call(this,kind,...args);};}},{language,graphics});
  const page=await context.newPage();page.on('pageerror',e=>row.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text());});
  const capture=async(name,target=page,sourcePage=page)=>{
   const path=`${output}/${id}-${name}.png`;
   const overflow=await sourcePage.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   assert.ok(overflow<=2,`${name}: horizontal overflow ${overflow}px`);
   await verifyHeaderGeometry(sourcePage);
   row.fieldsChecked += await verifyFieldFrames(sourcePage,name);
   const options={path,animations:'disabled',timeout:60000};
   row.capture=name;
   await (target===sourcePage?sourcePage.screenshot({...options,fullPage:true}):target.screenshot(options));
   row.screenshots.push(path);
   delete row.capture;
  };
  try{
   const extraRoutes=['/cases','/help','/pricing','/integrations','/tools','/tools/container-load-calculator','/tools/pallet-stacking-calculator','/tools/cbm-calculator','/tools/vgm-weight-calculator','/tools/truck-axle-load-calculator','/tools/packaging-size-optimizer','/tools/space-utilization-calculator','/tools/unit-freight-calculator','/tools/multi-carton-kit-calculator','/tools/shipping-mark-generator','/tools/carton-box-designer','/tools/logistics-unit-converter'];
   if(graphics==='webgl2'&&language==='zh'){
    for(const er of extraRoutes){
     // A visible SSR body is not enough. Abandoning its scripts during
     // this loop can cause Firefox to report NS_BINDING_ABORTED as a page error.
     const eres=await page.goto(release.url+er,{waitUntil:'load',timeout:30000});
     assert.ok(eres?.ok(),`${er}: HTTP ${eres?.status()}`);
     await page.locator('body').waitFor({state:'visible'});
     row.fieldsChecked += await verifyFieldFrames(page,er);
     const eover=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
     assert.ok(eover<=2,`${er}: horizontal overflow ${eover}px`);
    }
    // Verify T11 Carton Design Studio interactive box-type switch & transfer button
    await page.goto(release.url+'/tools/carton-box-designer',{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('[data-testid="box-type-0427"]').click();
    await page.locator('[data-testid="export-proof-pdf"]').waitFor({state:'visible'});
    await capture('tool-carton-studio');
    await verifyCartonControls(page,capture,output,id);
    // Verify T06 Packaging Optimizer Studio
    await page.goto(release.url+'/tools/packaging-size-optimizer',{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('[data-testid="apply-opt-candidate-to-app"]').waitFor({state:'visible'});
    await capture('tool-packaging-optimizer');
   }
   const topbarMenu=page.locator('.mobile-topbar-toggle');
   const commandTrigger=page.getByRole('button',{name:/打开命令搜索|Open command palette/});
   for(const route of ['/','/landing','/crew','/benchmarks','/app']){
    const res=await page.goto(release.url+route,{waitUntil:'load',timeout:30000});
    assert.ok(res?.ok(),`${route}: HTTP ${res?.status()}`);
    await page.locator('body').waitFor({state:'visible'});
    await page.waitForFunction(lang=>document.documentElement.lang.toLowerCase().startsWith(lang),language,{timeout:35000});
    if(route==='/landing'&&graphics==='forced-fallback'){
     const poster=page.getByTestId('landing-pbr-poster');
     await poster.waitFor({state:'visible'});
     await poster.evaluate(img=>img.decode());
     assert.ok(await poster.evaluate(img=>img.complete&&img.naturalWidth>0),'Original cutaway poster must load before GPU opt-in');
     // No manual homepage projection toggle; test graphics fallback by requesting 3D with WebGL blocked.
     assert.equal(await page.getByRole('button',{name:/查看坐标投影|Show coordinate projection/}).count(),0);
     await page.getByRole('button',{name:/开启三维旋转|Enable 3D rotation/}).click();
     const projected=page.getByTestId('landing-projected-load');
     const mark=projected.getByTestId('landing-carton-mark').first();
     await mark.locator('text').waitFor({state:'visible'});
     assert.ok((await mark.textContent()).trim());
     assert.match(await mark.getAttribute('transform'),/^matrix\(/);
     const doors=projected.getByTestId('landing-door-leaf');
     assert.equal(await doors.count(),2);
     const slider=page.getByRole('slider',{name:/集装箱门开合|Container Doors/});
     const doorPoints=()=>doors.evaluateAll(leaves=>leaves.map(leaf=>leaf.getAttribute('points').split(' ').map(point=>point.split(',').map(Number))));
     await slider.press('Home');
     const closed=await doorPoints();
     assert.deepEqual(closed[0][1],closed[1][1],'Closed leaves should meet at the center');
     await slider.press('End');
     const opened=await doorPoints();
     for(const [index,[hinge,tip,,bottomHinge]] of opened.entries()){
      assert.deepEqual(hinge,closed[index][0]);
      assert.deepEqual(bottomHinge,closed[index][3]);
      const outward=26*(tip[0]-hinge[0])-78*(tip[1]-hinge[1]);
      assert.ok(outward>0,'The free edge should swing outside the container');
     }
    }
    // The upload gate can already have the requested document language.
    // Capture the workbench only after its actual controls have mounted.
    if(route==='/app')await (width<768?topbarMenu:commandTrigger).waitFor({state:'visible'});
    await capture(route.slice(1)||'home');
   }
   // Actual React command palette (not the isolated native-dialog fixture).
   if(width<768){
    assert.equal(await topbarMenu.getAttribute('aria-expanded'),'false');
    await topbarMenu.click();
    await commandTrigger.waitFor({state:'visible'});
    assert.equal(await topbarMenu.getAttribute('aria-expanded'),'true');
   }
   await commandTrigger.focus();
   assert.ok(await commandTrigger.evaluate(el=>document.activeElement===el));
   await page.keyboard.press('Control+k');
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
   if(width<768){
    await topbarMenu.click();
    await commandTrigger.waitFor({state:'hidden'});
    assert.equal(await topbarMenu.getAttribute('aria-expanded'),'false');
   }
   const workflowNav=page.locator('#workflow-navigation');
   const switchSimple=workflowNav.getByRole('button',{name:/切换至极简 3 步新手模式|Switch to 3-step Simple Mode/});
   await switchSimple.click({timeout:15000});
   const switchExpert=workflowNav.getByRole('button',{name:/切换回完整 8 步专家模式|Switch to full 8-step Expert Mode/});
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
   if(graphics==='forced-fallback'){
    await verifyAutomaticQuantities(page,capture);
    await page.reload({waitUntil:'domcontentloaded'});
   }
   await page.getByRole('button',{name:/一键示例出 3D 图|1-Click Demo 3D Plan/}).click({timeout:15000});
   await page.getByRole('dialog',{name:/载入示例|Load the example/}).getByRole('button',{name:/^(载入示例|Load example)$/}).click();
   await page.locator('main[data-workflow-step="7"]').waitFor({state:'visible',timeout:120000});
   // Step 7 becomes visible while the worker is still solving.
   await page.locator('[data-testid="open-load-mix"]:enabled').waitFor({state:"visible",timeout:120000});
   assert.ok(await page.getByTestId("open-load-mix").isEnabled(),"A calculated mixed demo must unlock consolidation");
   const region=page.locator('.scene-view-toolbar').first();await region.waitFor({state:'visible',timeout:120000});
   if(graphics==='webgl2'){
    await page.locator('.scene-canvas canvas').first().waitFor({state:'visible',timeout:30000});
    await region.getByRole('button',{name:/^(俯视|Top)$/}).click();await capture('top');
    const download=page.waitForEvent('download',{timeout:30000});await region.getByRole('button',{name:/保存图片|Save image/}).click();const file=await download;assert.ok(file.suggestedFilename().endsWith('.png'));assert.equal(await file.failure(),null);await file.saveAs(`${output}/${id}-scene.png`);
   }else{
    await page.getByRole('img',{name:/真实坐标俯视图|Actual-coordinate top view/}).first().waitFor({state:'visible',timeout:30000});assert.equal(await page.locator('.scene-canvas canvas').count(),0);
   }
   await capture('result');
   await verifyPlacementControls(page,capture);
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
   await page.locator('[data-testid="engineering-heatmap-card"]').waitFor({state:'visible',timeout:15000});
   await verifySecuringFields(page,capture,width);
   await capture('result-review');
   await page.getByRole('group',{name:/装柜结果|Loading results/}).getByRole('button',{name:/清单与导出|exports/i}).click();
   await page.locator('[data-testid="export-status-gate"]').waitFor({state:'visible',timeout:15000});
   assert.equal(await page.locator('[data-testid="result-task-extensions"]').count(),0,'Exports tab must not mount task extensions');
   const exportPane=page.getByTestId('result-export-pane');
   try {
    await capture('result-exports',exportPane);
   } catch(error) {
    if(error?.name!=='TimeoutError') throw error;
    // Recover a stalled element capture using the already rendered viewport.
    await exportPane.evaluate(element=>element.scrollIntoView({behavior:'instant',block:'center'}));
    const path=`${output}/${id}-result-exports.png`;
    await page.screenshot({path,timeout:45000});
    row.screenshots.push(path);
    row.exportScreenshot='viewport-after-element-timeout';
    delete row.capture;
   }
   const resultsTabs=page.getByRole('group',{name:/装柜结果|Loading results/});
   await resultsTabs.getByRole('button',{name:/^(装柜预览|打托预览|Load preview|Pallet preview)$/}).click();
   await region.waitFor({state:'visible'});
   if(graphics==='webgl2') {
    await page.locator('.scene-canvas canvas').first().waitFor({state:'visible'});
    assert.equal(await region.getByRole('button',{name:/^(俯视|Top)$/}).getAttribute('aria-pressed'),'true');
   }
   await page.addInitScript(()=>{
    if(sessionStorage.getItem('cargofit-qa-gap-fixture'))return;
    sessionStorage.setItem('cargofit-qa-gap-fixture','1');
    const specs=[[1400,750,350,22],[1500,550,150,34],[1500,550,350,26]];
    const products=specs.map(([length,width,height,quantity],i)=>({
     id:`gap-${i}`,sku:`GAP-${i+1}`,name:`Gap carton ${i+1}`,length,width,height,quantity,
     weight:[42.5,28,31][i],priority:[100,80,60][i],rotationPolicy:'upright',stackable:true,maxStackLayers:0,
     color:['#2f7f89','#c66a3d','#d5a72f'][i],
    }));
    const container={id:'gap-review-fixture',name:'Gap review fixture',category:'container',length:5900,width:2350,height:2700,doorWidth:2340,doorHeight:2585,maxWeight:28500};
    localStorage.setItem('cargo-fit-workspace-v1',JSON.stringify({workflow:'direct',mode:'mixed',strategy:'practical',container,products,clearance:0,practicalTargetPercent:88}));
   });
   await page.reload({waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^下一步 · 底托选项$|^Next · Floor options$/}).click();
   await page.getByRole('button',{name:/^下一步 · 录入货物$|^Next · Cargo$/}).click();
   await page.getByRole('button',{name:/^快捷直算$|^Quick calculate$/}).click();
   const gaps=page.getByTestId('transport-gap-review');
   await gaps.waitFor({state:'visible',timeout:120000});
   await page.waitForFunction(()=>{
    const calculate=document.querySelector('.plan-command-actions > .button.primary');
    const plans=[...document.querySelectorAll('.result-strategy-switch button small')];
    return calculate&&!calculate.disabled&&plans.length===2&&plans.every(plan=>plan.textContent.includes('82'));
   });
   const gapSummary=gaps.locator('summary');
   assert.match(await gapSummary.textContent(),/最大货物间空隙|Largest gap between cartons/);
   await gapSummary.click();
   // The support locator is a separate action above the gap list. Exercise
   // the gap toggle itself, independent of the order of the two controls.
   const highlightGap=gaps.getByRole('list').getByRole('button').first();
   assert.equal(await highlightGap.getAttribute('aria-pressed'),'false','Gap starts unselected');
   await page.evaluate(()=>document.fonts.ready);
   const gapButtons=gaps.locator('ol button');
   assert.ok(await gapButtons.count()>0,'The gap list must contain measurements');
   const unreadable=await gapButtons.evaluateAll(buttons=>buttons.flatMap(button=>{
    const values=[...button.querySelectorAll('b, .gap-position span')];
    if(!button.querySelector(':scope > b') || !button.querySelector('small > b') ||
       button.querySelectorAll('.gap-position span').length!==3)return ['Missing distance, cross section or coordinates'];
    return values.filter(el=>{
     const range=document.createRange();
     range.selectNodeContents(el);
     const rects=[...range.getClientRects()];
     const rows=new Set(rects.map(rect=>Math.round(rect.top)));
     const boxes=[el,el.parentElement,button].map(node=>node.getBoundingClientRect());
     // A font change can split one visual line into multiple text fragments.
     // Check every fragment against its own box, its label and the button.
     return !el.textContent.trim() || !el.clientWidth || rows.size!==1 ||
      el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1 ||
      rects.some(r=>!r.width || !r.height || boxes.some(box=>
       r.left<box.left-1 || r.right>box.right+1 || r.top<box.top-1 || r.bottom>box.bottom+1));
    }).map(el=>el.textContent);
   }));
   assert.deepEqual(unreadable,[],'Gap distances, sections and axis values must stay readable');
   await highlightGap.click();
   assert.equal(await highlightGap.getAttribute('aria-pressed'),'true','Gap highlight enabled');
   if(graphics==='forced-fallback')await page.locator('.fallback-analysis-overlay rect').first().waitFor({state:'visible'});
   const marker=page.getByTestId('review-focus');
   await marker.waitFor({state:'visible'});
   assert.match(await marker.innerText(),/cm²/);
   await capture('practical-transport-gap');
   const gapTabs=page.getByRole('group',{name:/装柜结果|Loading results/});
   await gapTabs.getByRole('button',{name:/清单与导出|Manifests & exports/}).click();
   const draftShare=page.getByRole('button',{name:/^分享装柜草案$|^Share draft with crew$/});
   if(width>=1000&&graphics==='webgl2')await draftShare.press('Enter',{timeout:45000});
   else await draftShare.click();
   const crewLink=await page.locator('.crew-share-link input').inputValue();
   assert.match(crewLink,/\/crew#plan=z1_/);
   const recipient=await context.newPage();
   try {
    recipient.on('pageerror',e=>row.errors.push(String(e)));
    await recipient.goto(crewLink,{waitUntil:'domcontentloaded'});
    await recipient.getByText(/装柜草案 · 作业前须复核|Draft plan · review required before loading/).first().waitFor({state:'visible'});
    await capture('crew-draft',recipient,recipient);
   } finally {
    await recipient.close();
   }
   await gapTabs.getByRole('button',{name:/^装柜预览$|^Load preview$/}).click();
   await page.locator('.result-strategy-switch button').last().click();
   await gaps.waitFor({state:'visible'});
   assert.equal(await gaps.getByRole('button',{pressed:true}).count(),0);
   await capture('dense-transport-gap');
   if (graphics === 'webgl2') await verifyContextRecovery(page,capture);
   await verifyLooseRemainder(page,capture);
   await verifySavedPallet(page,capture);
   await verifyShortfall(page,capture);
   assert.deepEqual(row.errors,[]);row.status='passed';
  }catch(error){row.failure=error instanceof Error ? error.stack || error.message : String(error);await page.screenshot({path:`${output}/${id}-failure.png`,fullPage:true,timeout:10000}).catch(()=>{});}finally{await context.close();}
 }
}catch(error){report.push({id:'infrastructure',status:'failed',failure:String(error)});}finally{await browser?.close();await release?.close();await writeFile(`${output}/results.json`,JSON.stringify(report,null,2));}
console.log(JSON.stringify(report.map(({id,status,fieldsChecked,failure,capture,exportScreenshot,errors})=>({id,status,fieldsChecked,failure,capture,exportScreenshot,errors})),null,2));if(report.length!==8||report.some(r=>r.status!=='passed'))process.exitCode=1;
