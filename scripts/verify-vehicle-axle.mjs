/** CF-07: verifies the reachable result review, four editable parameters, and narrow layouts. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {startStaticRelease} from './serve-static-release.mjs';
const dir=process.env.QA_OUTPUT_DIR||'outputs/vehicle-axle';
await mkdir(dir,{recursive:true});
const server=await startStaticRelease(process.env.QA_EXPORT_DIR||'out');
const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_EXECUTABLE||undefined,headless:true});
const proofs=[];
try {
for(const [width,height,dpr,lang] of [[1280,720,1,'en'],[390,844,1,'zh'],[640,400,2,'en']]){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:width<500});
 page.on('pageerror',e=>console.log('PAGE ERROR',String(e)));
 try {
 await page.addInitScript(lang=>{localStorage.setItem('cargo-fit-language',lang);const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k.startsWith('webgl')?null:g.call(this,k,...a);};},lang);
 await page.goto(server.url+'/app',{waitUntil:'domcontentloaded'});
 await page.locator('main[data-workflow-step="1"][aria-busy="false"]').waitFor();
 const demo=page.getByRole('button',{name:/一键示例出 3D 图|1-Click Demo 3D Plan/});
 if(width<500)await demo.tap();else await demo.click();
 await page.getByRole('dialog',{name:/载入示例|Load the example/}).getByRole('button',{name:/^(载入示例|Load example)$/}).click();
 await page.locator('.result-overview-shell').getByRole('button',{name:/查看复核|View review/}).click({timeout:90000});
 await page.getByRole('button',{name:/车辆与轴荷|Vehicle & axle loads/}).click({timeout:20000});
 const pane=page.getByTestId('vehicle-axle-inputs');
 const figs=page.getByRole('img',{name:/三轴半挂车轴荷重心图|3-axle semi-trailer CoG diagram/});
 const fields=pane.getByRole('spinbutton');
 assert.equal(await fields.count(),4);
 const vals=['4550','6750','8550','12450'];
 const before=await figs.textContent();
 for(let i=0;i<4;i++){await fields.nth(i).fill(vals[i]);assert.equal(await fields.nth(i).inputValue(),vals[i]);}
 assert.notEqual(await figs.textContent(),before);
 const dims=await fields.evaluateAll(inputs=>inputs.map(e=>{const a=e.getBoundingClientRect(),b=e.closest('section').getBoundingClientRect();return {left:a.left,right:a.right,width:a.width,containerLeft:b.left,containerRight:b.right};}));
 assert.ok(dims.every(a=>a.left>=a.containerLeft && a.right<=a.containerRight+1 && a.right<=width+1 && a.width>=90),JSON.stringify(dims));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+2));
 await pane.locator('..').screenshot({path:`${dir}/axle-${width}-${lang}.png`});
 proofs.push({width,height,dpr,lang,values:vals,resultsUpdated:true,layout:dims});
 console.log('PASS',width,height,dpr,lang);
 } finally {await page.close();}
}
} finally {await browser.close();await server.close();await writeFile(dir+'/axle-results.json',JSON.stringify(proofs,null,2));}
