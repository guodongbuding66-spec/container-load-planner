// Synthetic sessions and public assets only. No accounts, order data or third-party page scripts.
import {mkdir,writeFile,appendFile} from "node:fs/promises";
import {setTimeout as sleep} from "node:timers/promises";
import {chromium,request,expect} from "@playwright/test";
import {workbenchHost as host,externalLanguages,summarizeStartup} from "./workbench-edge.mjs";

const dir="outputs/workbench-monitor";
const places=["Tokyo","Singapore","Sydney","Mumbai","Frankfurt","London","Paris","Amsterdam"];
const api="https://api.globalping.io/v1/measurements";
const observe={time:new Date().toISOString(),sessions:[],regions:[],issues:[]};
const issue=s=>observe.issues.push(s);
const http=await request.newContext({timeout:30000,userAgent:"CargoFit-Availability/1.0"});
async function get(url,data){
  const response=await http.fetch(url,{method:data?"POST":"GET",data,maxRedirects:0});
  try{
    if(!response.ok())throw Error("HTTP "+response.status());
    return await response.json();
  }finally{await response.dispose();}
}
async function regional(path){
  if(path!=="/app"&&!/^\/_next\/static\/chunks\/workbench-main-[a-f0-9]{24}\.js$/.test(path))throw Error("Invalid asset");
  const {id}=await get(api,{type:"http",target:new URL(host).hostname,locations:places.map(magic=>({magic,limit:1})),
    measurementOptions:{protocol:"HTTPS",request:{method:"GET",path,headers:{"accept-encoding":"gzip, br"}}}});
  if(!id||!/^[a-zA-Z0-9_-]+$/.test(id))throw Error("Missing measurement");
  for(let i=0;i<20;i++){
    await sleep(2500);
    const {status,results}=await get(api+"/"+id);
    if(status!=="finished")continue;
    const valid=[];
    for(const {probe,result} of results){
      const row={path,city:String(probe.city).replace(/[^\p{L} .-]/gu,"").slice(0,55),continent:probe.continent,
        status:result.statusCode,ms:result.timings?.total,ttfb:result.timings?.firstByte,
        pop:result.headers?.["cf-ray"]?.match(/-([A-Z]{3})$/)?.[1]};
      observe.regions.push(row);
      if(row.status===200&&Number.isFinite(row.ms))valid.push(row);
      if(row.ms>=10000||row.status!==200)issue("Regional slow or failed request "+row.city+" "+path);
    }
    if(valid.length<6||!valid.some(r=>r.continent==="AS")||!valid.some(r=>r.continent==="EU"))issue("Insufficient regional coverage "+path);
    return;
  }
  throw Error("No regional results");
}
async function browserCheck(browser,lang){
  const context=await browser.newContext({locale:lang,serviceWorkers:"block",viewport:{width:lang==="de"?390:1440,height:900}});
  const row={lang,errors:0,assets:[]};
  observe.sessions.push(row);
  try{
    await context.addInitScript(value=>localStorage.setItem("cargo-fit-language",value),lang);
    const page=await context.newPage(),active=new Map();
    page.on("pageerror",()=>row.errors++);
    const start=Date.now(),elapsed=()=>Date.now()-start;
    page.on("request",r=>{
      const {origin,pathname}=new URL(r.url());
      if(origin!==host||!/^\/app$|^\/_next\/static\/[\w/.-]+\.(css|js)$/.test(pathname))return;
      const meta={path:pathname,start:elapsed()};
      active.set(r,meta);row.assets.push(meta);
    });
    page.on("response",r=>{
      const v=active.get(r.request());
      if(v)Object.assign(v,{first:elapsed(),status:r.status(),pop:r.headers()["cf-ray"]?.match(/-([A-Z]{3})$/)?.[1]});
    });
    page.on("requestfinished",r=>{const v=active.get(r);if(v)v.end=elapsed();});
    page.on("requestfailed",r=>{const v=active.get(r);if(v)v.failed=true;});
    await page.goto(host+"/app",{waitUntil:"commit",timeout:45000});
    const first=page.getByTestId("free-placement").first();
    await expect(first).toBeVisible({timeout:45000});
    await expect(first).toBeEnabled({timeout:15000});
    await expect(page.locator("select.language-select").first()).toHaveValue(lang,{timeout:12000});
    row.ready=elapsed();
    await first.focus();
    await page.keyboard.press("Control+k");
    const field=page.locator("dialog.command-palette-dialog[open] [role=combobox]");
    await expect(field).toBeFocused({timeout:7500});
    await page.keyboard.press("Escape");
    await expect(field).toBeHidden();
    row.keys=elapsed()-row.ready;
    if(lang==="en"){
      const menu=page.locator("details.workspace-file-menu:visible").first();
      await menu.locator("summary").click({timeout:5000});
      await expect(menu.locator("button").first()).toBeVisible();
      row.click=elapsed()-row.ready-row.keys;
    }
    if(row.errors||row.ready>=15000||row.keys>3000||row.click>3000||row.assets.some(a=>a.status>=400||a.failed))
      issue("Browser threshold exceeded "+lang);
  }catch(e){issue("Browser interaction failed "+lang+" "+e.name);}
  finally{
    row.startup=summarizeStartup(row.assets,row.ready);
    await context.close();
  }
}
try{
  await mkdir(dir,{recursive:true});
  const {gitCommitRef}=await get(host+"/build-manifest.json");
  if(!/^[a-f0-9]{40}$/.test(gitCommitRef))throw Error("Missing deployed revision");
  observe.release=gitCommitRef;
  const rotation=["zh",...externalLanguages.filter(x=>x!=="de")];
  const offset=Math.floor(Date.now()/21600000)*2%rotation.length;
  const browser=await chromium.launch({channel:process.env.QA_BROWSER_CHANNEL||undefined});
  try{
    for(const lang of ["de","en",rotation[offset],rotation[offset+1]])await browserCheck(browser,lang);
  }finally{await browser.close();}
  const main=observe.sessions.flatMap(s=>s.assets).find(a=>a.path.includes("/workbench-main-"));
  if(!main)issue("Missing entry script");
  for(const path of ["/app",main?.path].filter(Boolean)){
    try{await regional(path);}catch(e){issue("Regional probe unavailable "+path+" "+e.message.slice(0,80));}
  }
  if((await get(host+"/build-manifest.json")).gitCommitRef!==observe.release)issue("Deployment changed during sampling");
}finally{
  await http.dispose();
  const summary=["### CargoFit "+(observe.release??"unavailable"),
    ...observe.sessions.map(s=>"- "+s.lang+" ready "+(s.ready??"timeout")+" ms, keyboard "+(s.keys??"failed")+" ms, click "+(s.click??"n/a")),
    ...observe.regions.map(s=>"- "+s.city+" "+(s.pop??"?")+" "+(s.path==="/app"?"app":"entry")+" "+(s.status??"failed")+" "+(s.ms??"?")+" ms"),
    ...observe.issues.map(s=>"- "+s)].join("\n");
  console.log(summary);
  await writeFile(dir+"/observations.json",JSON.stringify(observe,null,2));
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,summary+"\n");
  if(observe.issues.length)process.exitCode=1;
}
