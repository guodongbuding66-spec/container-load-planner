// Run after building a static export: node scripts/probe-workbench-first-frame.mjs [out] [report.json]
// A delayed lazy-loaded chunk makes the first paint observable, without synthetic resize or unit changes.
// The optional WebGL case uses SwiftShader and is not a real-device GPU performance test.
import {startStaticRelease} from './serve-static-release.mjs';
import {chromium} from '@playwright/test';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]||'out');
const result={root,manifest:JSON.parse(await readFile(root+'/build-manifest.json')),headers:[],render:[],errors:[],failures:[]};
const out=process.argv[3]||'workbench-laptop-check.json';
const save=()=>writeFile(out,JSON.stringify(result,null,2));const check=(ok,msg)=>{if(!ok)result.failures.push(msg)};
const server=await startStaticRelease(root),browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_PATH,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
async function ctx(gpu=false){
 const c=await browser.newContext({viewport:{width:1280,height:937},locale:'zh-CN'});if(!gpu)await c.addInitScript(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(key,...args){return /webgl/i.test(key)?null:orig.call(this,key,...args)}});
 await c.addInitScript(()=>{window.firstDockPaint=null;
  const sample=()=>{const host=document.querySelector('.scene-workbench-container'),view=host?.querySelector('.scene-workbench-view');
    const w=host?.getBoundingClientRect().width,v=view?.getBoundingClientRect().width;
    if(w&&v)window.firstDockPaint={w,v,share:v/w};else requestAnimationFrame(sample);};
  requestAnimationFrame(sample);
 });
 const p=await c.newPage();p.on('pageerror',e=>result.errors.push(e.message));p.setDefaultTimeout(30000);return {p,c};
}
try{
 const {c,p}=await ctx();await p.goto(server.url+'/app');await p.locator('main[aria-busy=false]').waitFor();
 const locale=p.locator('.language-select'),names=await locale.locator('option').evaluateAll(es=>es.map(e=>e.value));
 for(const state of ['saved','dirty']){
  if(state==='dirty'){await locale.selectOption('zh');const sx=p.locator('input[aria-label="柜体内长"]');await sx.waitFor({state:'attached'});if(!await sx.isVisible())await sx.locator('xpath=ancestor::details[1]/summary').click();await sx.fill('12030');await sx.press('Tab');await p.locator('.save-state.is-dirty').waitFor();await p.locator('button.topbar-theme-btn').click();}
  for(const lang of names){await locale.selectOption(lang);await p.waitForFunction(l=>localStorage.getItem('cargo-fit-language')===l,lang);
   const h=await p.evaluate(()=>{const t=document.querySelector('header.topbar'),btns=[...t.querySelectorAll('button,summary,select,.save-state')].filter(e=>!e.closest('.workspace-file-panel,.workspace-help-panel,.workspace-other-panel')&&e.offsetWidth);const r=e=>e.getBoundingClientRect(), tops=btns.map(e=>r(e).y+r(e).height/2),el=t.querySelector('.topbar-unit-select');return {lang:document.documentElement.lang,theme:document.documentElement.dataset.theme,height:t.offsetHeight,delta:Math.max(...tops)-Math.min(...tops),pageOverflow:document.documentElement.scrollWidth-innerWidth,quickUnit:getComputedStyle(el).borderBottomColor,themeLabel:t.querySelector('.topbar-theme-btn').getAttribute('aria-label'),count:btns.length,status:t.querySelector('.save-state').textContent,visibleCompact:btns.filter(e=>e.classList.contains('topbar-compact-action')).map(e=>[e.textContent||e.getAttribute('aria-label'),e.title])};});
   result.headers.push({state,...h});check(h.height<=64&&h.delta<=8&&h.pageOverflow<=1,`${state}/${lang} height=${h.height}, dy=${h.delta}, overflow=${h.pageOverflow}`);check(!h.visibleCompact.some(pair=>!pair[1]),'missing icon tooltip '+lang);if(!['zh','en'].includes(lang))check(h.themeLabel!=='Toggle light/dark theme','theme locale '+lang);
  }await save();
 }
 await c.close();
 const chunks=root+'/_next/static/chunks', files=await readdir(chunks), scene=[];for(const f of files)if(f.endsWith('.js')&&(await readFile(chunks+'/'+f,'utf8')).includes('scene-dock-toggles'))scene.push(f);
 assert.equal(scene.length,1,'one workbench chunk must contain scene-dock-toggles');
 for(const gpu of [false,true]){
  const {c,p}=await ctx(gpu);let release;const gate=new Promise(r=>release=r);let seen=0;
  await p.route('**/_next/static/chunks/'+scene[0],async route=>{seen++;await gate;await route.continue();});
  try{await p.goto(server.url+'/app');await p.locator('main[aria-busy=false]').waitFor();
   const actualGpu=await p.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));check(actualGpu===gpu,'context WebGL2 '+gpu);
   await p.getByRole('button',{name:/一键示例出 3D 图/}).click();await p.getByRole('dialog',{name:/载入示例/}).getByRole('button',{name:'载入示例',exact:true}).click();
   const loading=p.locator('.plan-view-model > .scene-loading');await loading.waitFor({timeout:65000});const before=await loading.boundingBox();const start=Date.now();release();
   const target=gpu?p.locator('.scene-workbench-view canvas').first():p.getByRole('img',{name:'真实坐标俯视图'}).first();
   await target.waitFor({timeout:75000});const after=await target.boundingBox();const elapsed=Date.now()-start;await p.waitForFunction(()=>window.firstDockPaint!==null);const firstPaint=await p.evaluate(()=>window.firstDockPaint);check(firstPaint.share>=.55-.001,'first dock frame '+JSON.stringify({gpu,firstPaint}));
   check(seen>0&&before.height>=250&&after.width>100&&after.height>100,'render dimension/gate '+gpu+' '+JSON.stringify({seen,before,after}));
   const widths=[];for(const width of [1280,1366,1440,1920,1024,768,390,320]){
    await p.setViewportSize({width,height:937});const sceneEl=p.locator('.scene-workbench-container').first();for(const name of ['货物栏','属性与测量']){const bt=sceneEl.getByRole('button',{name,exact:true});if(await bt.getAttribute('aria-pressed')!=='true')await bt.click();}
    const w=await sceneEl.evaluate(e=>{const view=e.querySelector('.scene-workbench-view').getBoundingClientRect().width,b=e.getBoundingClientRect().width;return {w:b,view,share:view/b,cls:e.querySelector('.scene-workbench').className,overflow:document.documentElement.scrollWidth-innerWidth}});
    widths.push({width,...w});check(w.share>=.55-0.001&&w.overflow<=1,'view share/overflow '+JSON.stringify({gpu,width,...w}));
   }
   result.render.push({gpu,actualGpu,chunk:scene[0],seen,before,after,elapsed,firstPaint,widths});await save();
  }finally{release();await c.close();}
 }
 check(!result.errors.length,'page errors');await save();
 console.log(JSON.stringify({failures:result.failures,headers:result.headers.length,render:result.render.map(({gpu,before,after,elapsed,widths})=>({gpu,loading:before.height,render:[after.width,after.height],elapsed,widths:widths.map(w=>[w.width,Math.round(100*w.share)])}))}));process.exitCode=result.failures.length?1:0;
}catch(e){result.failures.push(String(e));await save();throw e}finally{await browser.close();await server.close();}
