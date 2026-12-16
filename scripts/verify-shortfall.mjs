import {rowFixture,topFixture,jointFixture,refillFixture} from "./row-trial-fixture.mjs";
import assert from "node:assert/strict";

export async function verifyShortfall(page,capture) {
  const container={id:"test",name:"Test",category:"container",length:2400,width:1300,height:2000,
    maxWeight:2000,doorWidth:1300,doorHeight:2000};
  const product={id:"fixture",name:"Sample",sku:"QA",quantity:2,length:1270,width:660,height:110,
    weight:21,stackable:true,maxStackLayers:0,priority:100,color:"#346789",rotationPolicy:"fixed",
    bottomOnly:true,minimumSupportRatio:1};
  const carton={id:"carton-1",sku:product.sku,productId:product.id,x:0,y:0,z:0,dx:1270,
    dy:660,dz:110,layer:1,weight:21,orientation:"LWH"};
  const settings={workflow:"direct",strategy:"practical"};
  const backup={format:"cargo-fit-workspace",version:1,
    inputs:{...settings,container,products:[product],mode:"mixed",customContainers:[],practicalTargetPercent:95,
      clearance:0,lengthUnit:"mm",weightUnit:"kg",targetVolumePercent:100,targetWeightPercent:100},
    coordinatePlan:{...settings,placements:[carton]}};
  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"floor.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByRole('dialog').locator('button.primary').click();
  const report=page.getByTestId("supported-strip");
  await report.waitFor({state:"visible"});
  assert.match(await report.innerText(),/140\smm/);
  assert.match(await report.innerText(),/1,130\smm/);
  await capture("fixed-footprint",page.locator(".loading-shortfall"));
  await page.getByText(/^(装载明细与复核|Breakdown & review)$/).first().click();
  const card=page.locator("#plan-review .result-audit").first();
  if(!await card.evaluate(e=>e.open))await card.locator("summary").click();
  const seq=card.getByTestId("carton-sequence");
  const field=seq.locator("input");
  await field.fill("2");
  await seq.locator('input[aria-invalid="true"]').waitFor();
  await seq.getByRole("button",{name:/^卸出$|^Unload$/}).click();
  assert.equal(await field.inputValue(),"1");
  assert.match(await seq.innerText(),/QA/);
  assert.equal(await seq.locator("details").count(),0);
  await capture("carton-sequence",seq);

  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"rows.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(rowFixture()))});
  await page.getByRole('dialog').locator('button.primary').click();
  const gap=page.getByTestId("transport-gap-review");
  await gap.waitFor({state:"visible"});
  if(!await gap.evaluate(e=>e.open))await gap.locator("summary").click();
  assert.match(await gap.getByTestId("side-sections").innerText(),/40,?000 cm²/);
  await gap.locator('[data-gap-focus="between-cargo"]').click();
  const mark=page.getByTestId("review-focus");
  await mark.waitFor();
  assert.match(await mark.innerText(),/同类最大值|Maximum in category/);
  await mark.getByRole("button",{name:/清除标注|Clear marker/}).click();
  assert.match(await gap.getByTestId("whole-gap-summary").innerText(),/600 mm/);
  await gap.locator('[data-gap-focus="whole-side-wall"]').click();
  await mark.waitFor();
  assert.match(await mark.innerText(),/全层整面最大值|Full-face maximum/);
  await mark.getByRole("button",{name:/清除标注|Clear marker/}).click();
  const test=gap.getByTestId("row-trial");
  await test.locator("button").first().click();
  await test.getByRole("status").waitFor({timeout:10000});
  assert.match(await test.innerText(),/1,?000 → 0 mm/);
  assert.match(await test.innerText(),/Y \+300 mm/);
  await capture("row-shift-comparison",test);

  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"top.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(topFixture()))});
  await page.getByRole('dialog').locator('button.primary').click();
  await gap.waitFor({state:"visible"});
  if(!await gap.evaluate(e=>e.open))await gap.locator("summary").click();
  const top=gap.getByTestId("top-trial");
  await top.locator("button").first().click();
  await top.getByRole("status").waitFor({timeout:20000});
  const picks=top.locator(".top-picks button");
  assert.equal(await picks.count(),2);
  await picks.nth(1).click();
  assert.equal(await picks.nth(1).getAttribute("aria-pressed"),"true");
  assert.equal(await top.locator(".top-position").count(),2);
  assert.match(await top.innerText(),/60 → 30 kg/);
  await top.locator("button[aria-expanded]").click();
  assert.equal(await top.locator(".top-load-changes b").count(),2);
  await capture("top-shift",top);
  await top.getByTestId("layer-search").click();
  await top.getByRole("status").waitFor({timeout:20000});
  assert.match(await top.innerText(),/多层组合|Layer combinations/);
  assert.equal(await picks.count(),1);
  assert.match(await picks.first().innerText(),/柜端对照|End comparison/);
  assert.equal(await top.locator(".top-position").count(),2);
  await top.locator(".slice-choices button").filter({hasText:/整面至柜端|Full face to end/}).first().click();
  assert.match(await top.locator(".slice-pair").innerText(),/1000/);
  await top.locator("button").nth(1).click();
  await top.getByRole("status").waitFor({timeout:20000});
  assert.equal(await picks.count(),0);
  assert.equal(await top.locator(".slice-pair").count(),0);
  assert.match(await top.innerText(),/额外排除|Additional exclusions/);

  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"joint.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(jointFixture()))});
  await page.getByRole('dialog').locator('button.primary').click();
  await gap.waitFor({state:"visible"});
  if(!await gap.evaluate(e=>e.open))await gap.locator("summary").click();
  await top.locator("button").nth(1).click();
  await top.getByRole("status").waitFor({timeout:20000});
  assert.equal(await picks.count(),3);
  await picks.nth(2).click();
  assert.match(await top.innerText(),/60 → 30 kg/);
  const cuts=top.locator(".slice-choices button");
  await cuts.nth(1).click();
  assert.equal(await top.locator("rect[data-selected]").count(),2);
  await cuts.last().click();
  assert.equal(await top.locator("rect[data-gap=container-end]").count(),1);
  assert.equal(await top.locator(".patch-fit").count(),1);
  await capture("joint-end-comparison",top);

  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"refill.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(refillFixture()))});
  await page.getByRole("dialog").locator("button.primary").click();
  await gap.waitFor({state:"visible"});
  if(!await gap.evaluate(e=>e.open))await gap.locator("summary").click();
  const refill=gap.getByTestId("continuous-refill");
  await refill.locator("select").nth(1).selectOption({index:1});
  await refill.locator("button").first().click();
  await refill.getByRole("status").waitFor({timeout:20000});
  assert.match(await refill.innerText(),/3 → 4/);
  assert.match(await refill.innerText(),/2,?000 × 1,?000 × 100 mm/);
  assert.match(await refill.innerText(),/#2 \/ #3/);
  assert.equal(await refill.locator("svg").count(),2);
  await capture("continuous-refill",refill);
  await refill.locator("select").nth(2).selectOption("1");
  assert.equal(await refill.getByRole("status").count(),0);
  assert.equal(await refill.locator("svg").count(),0);
  const viewport=page.viewportSize();
  if(viewport&&viewport.width<=390){
    try{
      await page.setViewportSize({...viewport,width:320});
      await page.evaluate(()=>document.fonts.ready);
      const box=await page.locator(".workspace-version").evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return {left:rect.left,right:rect.right,extra:el.scrollWidth-el.clientWidth};
      });
      assert.ok(box.left>=0&&box.right<=320&&box.extra<=1,JSON.stringify(box));
    }finally{
      await page.setViewportSize(viewport);
    }
  }
}
