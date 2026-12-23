// Run against the local static export. No real account, mail service, API or checkout.
import {strict as assert} from "node:assert";
import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {setTimeout as wait} from "node:timers/promises";
import {chromium} from "@playwright/test";

const port=41871;
const base="http://127.0.0.1:"+port;
const pagePath=name=>existsSync("out/"+name+".html")?"/"+name+".html":"/"+name+"/";
const orgId="12345678-1234-4123-8123-123456789000";
const now="2026-12-01T12:30:00Z";
const paths=new Set();
const facts={
  me:{user:{name:"QA",email:"qa@example.invalid"},orgs:[{id:orgId,name:"QA",role:"owner"}]},
  projects:[],
  entitlements:{plan:"team",state:"active",until:now,paused:false,trialDays:0,trialUsed:true,
    limits:{projects:99,writes:2000,bytes:104857600,seats:10},usage:{projects:1,writes:5,bytes:1548576,seats:2}},
  "audit-history":{nextCursor:null,entries:[
    {id:"A1",createdAt:now,kind:"member-role-changed",actorId:"QA",orderId:null,detail:{role:"viewer",memberId:"M2"}},
    {id:"A2",createdAt:now,kind:"asset-saved",actorId:null,orderId:null,detail:{projectId:"P2",assetId:"F2"}},
  ]},
  billing:{offers:[{code:"team",amount:2800,currency:"usd",days:30}],
    orders:[{id:"O1",plan:"team",amount:2800,currency:"usd",refunded:500,state:"partial_refund",createdAt:now,validUntil:now}]},
  members:[{id:"M2",email:"member@example.invalid",role:"viewer"}],
};
const server=spawn("python",["-m","http.server",String(port),"--bind","127.0.0.1","--directory","out"],
  {windowsHide:true,stdio:"ignore"});
let browser;
try{
  for(let retry=0;retry<80;retry++){
    await wait(100);
    if(server.exitCode!==null)throw Error("Cannot start the loopback test server");
    if(await fetch(base+pagePath("integrations"),{method:"HEAD"}).then(r=>r.ok).catch(()=>false))break;
  }
  const exe="C:/Program Files/Google/Chrome/Application/chrome.exe";
  browser=await chromium.launch({headless:true,...(existsSync(exe)?{executablePath:exe}:{})});
  console.log("Browser",browser.version());
  const desktop={width:1440,height:900}, phone={width:390,height:844};
  const context=await browser.newContext({viewport:desktop,locale:"en-US",acceptDownloads:true,serviceWorkers:"block"});
  const unexpected=[];
  await context.route("**/*",route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==base)return route.abort();
    if(!url.pathname.startsWith("/api/"))return route.continue();
    if(url.pathname==="/api/cargo/status")return route.fulfill({json:{version:1,enabled:true,sandbox:true,mode:"sandbox"}});
    if(url.pathname==="/api/cargo/data"&&req.method()==="POST"){
      const action=req.postDataJSON().action;
      if(Object.hasOwn(facts,action)){paths.add(action);return route.fulfill({json:facts[action]});}
    }
    unexpected.push(url.pathname);return route.abort();
  });
  const docs=await context.newPage(),app=await context.newPage();
  const errors=[];
  for(const page of [docs,app]){
    page.setDefaultTimeout(15000);
    page.on("pageerror",e=>errors.push(e.message));
  }
  await docs.goto(base+pagePath("integrations"),{waitUntil:"domcontentloaded",timeout:60000});
  await app.goto(base+pagePath("app")+"#cloudPayment=return",{waitUntil:"domcontentloaded",timeout:60000});
  const modal=app.locator("dialog[open]").filter({has:app.locator(".cloud-session")});
  const audit=modal.locator("fieldset.cloud-section").filter({has:app.locator("select option[value='billing']")});
  const membership=modal.locator("details.cloud-section").filter({has:app.locator(".cloud-quotas")});
  await audit.locator("button").nth(0).click();
  await audit.locator("tbody tr").first().waitFor();
  await membership.locator("summary").click();
  await membership.locator(":scope > button").first().click();
  await membership.locator(":scope > button").last().click();
  await membership.locator("li").filter({hasText:"USD"}).first().waitFor();
  await membership.locator("li").filter({hasText:"member@example.invalid"}).first().waitFor();
  const sdk=docs.locator("main section").filter({has:docs.locator("pre")});
  const tabs=sdk.locator("button[aria-pressed]");
  const snippets=["client.submit(","client.submit_batch(","client.calculatePlan(","client.calculate_plan(","mcpServers","createHmac"];
  const seen=new Set();
  const results=[];
  for(const language of ["zh","zh-TW","en","de","fr","es","pt","ja","ko","ar","ru","it","pl","nl"]){
    await docs.setViewportSize(desktop);
    await app.setViewportSize(desktop);
    const select=docs.locator(".public-site-header-actions select");
    await select.selectOption(language);
    for(const page of [docs,app])await page.waitForFunction(lang=>document.documentElement.lang===lang,language==="zh"?"zh-CN":language);
    assert.equal(await tabs.count(),snippets.length);
    for(const [index,needle] of snippets.entries()){
      await tabs.nth(index).click();
      assert.equal(await tabs.nth(index).getAttribute("aria-pressed"),"true");
      assert.ok((await sdk.locator("pre").innerText()).includes(needle));
    }
    const [file]=await Promise.all([app.waitForEvent("download"),audit.locator("button").nth(1).click()]);
    const chunks=[];
    for await(const chunk of await file.createReadStream())chunks.push(chunk);
    const json=Buffer.concat(chunks).toString("utf8");
    assert.equal(Object.keys(JSON.parse(json)).length,2);
    assert.match(json,/M2/);
    assert.match(json,/P2/);
    assert.doesNotMatch(json,/memberId|asset-saved|projectId|member-role-changed|viewer/);
    seen.add(file.suggestedFilename());
    const content=await modal.innerText();
    assert.doesNotMatch(content,/Make (ビューア|エディタ)|Multi-cabin switching|memberId|assetId|projectId/);
    if(!["zh","zh-TW","ja"].includes(language))assert.doesNotMatch(content+json,/\p{Script=Han}/u);
    if(language!=="en")assert.doesNotMatch(content,/Make (viewer|editor)|Payment sandbox|Role changed|Member role|Cloud account|Check test offers and orders/);
    await docs.setViewportSize(phone);
    await app.setViewportSize(phone);
    await wait(90);
    const docsOverflow=await docs.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    const modalOverflow=await modal.locator(".feature-dialog-body").evaluate(e=>e.scrollWidth-e.clientWidth);
    console.log(language, "6 SDK tabs, membership, billing, audit",file.suggestedFilename(),"mobile overflow",docsOverflow,modalOverflow);
    results.push({language,docsOverflow,modalOverflow});
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  assert.equal(seen.size,14);
  assert.equal(paths.size,6);
  assert.deepEqual(results.filter(r=>r.docsOverflow>1||r.modalOverflow>1),[]);
  console.log("PASS 14 languages, 84 tab selections, 14 localized JSON files and 28 mobile layout checks");
}finally{
  await browser?.close();
  server.kill();
}
