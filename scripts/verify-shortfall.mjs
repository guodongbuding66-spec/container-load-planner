import {rowFixture} from "./row-trial-fixture.mjs";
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
  const test=gap.getByTestId("row-trial");
  await test.locator("button").first().click();
  await test.getByRole("status").waitFor({timeout:10000});
  assert.match(await test.innerText(),/1,?000 → 0 mm/);
  assert.match(await test.innerText(),/Y \+300 mm/);
  await capture("row-shift-comparison",test);
}
