import {palletPairFixture,palletTripleFixture} from "./pallet-pair-fixture.mjs";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function verifySavedPallet(page,capture) {
  const config={presetId:"eur-1200-800",name:"EUR",length:1200,width:800,height:100,weight:24,
    maxLoad:1000,count:0,gap:0,layout:"long",allowFloorCargo:false,maxCargoHeight:1200};
  const container={id:"test",name:"Test",category:"container",length:6000,width:2400,height:2400,
    maxWeight:985,doorWidth:2400,doorHeight:2400};
  const product={id:"copy-test",name:"Sample",sku:"TEST",quantity:1,length:1200,width:800,height:500,
    weight:276,stackable:true,maxStackLayers:0,priority:100,color:"#346789",rotationPolicy:"fixed"};
  const palletBuild={config,mix:"single",maxPallets:14,stackLayers:1,maxTopLoadKg:0};
  const settings={workflow:"palletized",strategy:"practical",palletBuild};
  const pallet={id:"floor-pallet-1",presetId:config.presetId,name:config.name,x:1200,y:0,z:0,
    dx:1200,dy:800,dz:100,weight:24,maxLoad:1000,orientation:"LWH",locked:true};
  const carton={id:"carton-1",sku:product.sku,productId:product.id,x:1200,y:0,z:100,dx:1200,
    dy:800,dz:500,layer:1,weight:276,orientation:"LWH",locked:true,palletIds:[pallet.id]};
  const backup={format:"cargo-fit-workspace",version:1,
    inputs:{...settings,container,products:[product],mode:"mixed",customContainers:[],practicalTargetPercent:95,
      clearance:0,lengthUnit:"mm",weightUnit:"kg",targetVolumePercent:100,targetWeightPercent:100},
    coordinatePlan:{...settings,pallets:[pallet],placements:[carton],
      palletization:{config,mix:"single",stackLayers:1,maxTopLoadKg:0,preparedCount:1,only:false}}};
  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"saved-pallet.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByRole('dialog').locator('button.primary').click();
  await page.getByRole('group',{name:/装柜结果|Loading results/}).getByRole('button',{name:/优化试算|Optimization/}).click();
  const trial=page.getByTestId('saved-pallet-trial');
  const quantity=trial.locator('input');
  assert.equal(await quantity.inputValue(),"");
  const gross=trial.getByTestId("template-gross");
  assert.match(await gross.innerText(),/300 kg.*(原托已锁定|Original locked)/);
  await trial.getByRole('button',{name:/试算补托|Try adding pallets/}).click();
  await trial.locator('[role=status],[role=alert]').first().waitFor({timeout:60000});
  assert.match(await trial.innerText(),/(新增托数|Pallets added) 2/);
  assert.match(await trial.innerText(),/剩余载重不足再加一托|Insufficient payload for another unit/);
  const bounds=trial.getByTestId("pallet-bounds");
  assert.deepEqual(await bounds.locator("b").allTextContents(),["13","2"]);
  assert.match(await bounds.innerText(),/已达到所选样板|Reached the stock/);
  await capture("locked-pallet-fill",trial);
  const download=page.waitForEvent("download");
  await trial.getByRole('button',{name:/下载补托工作区副本|Download trial workspace/}).click();
  const copy=JSON.parse(await readFile(await (await download).path(),"utf8"));
  assert.equal(copy.inputs.products[0].quantity,3);
  assert.equal(copy.coordinatePlan.pallets.length,3);
  assert.equal(copy.coordinatePlan.pallets.filter(p=>p.locked).length,1);
  assert.equal(copy.coordinatePlan.pallets.find(p=>p.id===pallet.id).x,1200);
  assert.equal(copy.coordinatePlan.placements.filter(b=>b.locked).length,1);
  await quantity.fill("0");
  assert.equal(await trial.getByRole('status').count(),0);
  await trial.getByRole('button',{name:/试算补托|Try adding pallets/}).click();
  await trial.getByRole('status').waitFor({timeout:60000});
  assert.match(await trial.innerText(),/(新增托数|Pallets added) 0/);
  assert.match(await trial.innerText(),/已达到填写的新增托数上限|Entered limit reached/);
  assert.match(await bounds.innerText(),/留空可取消|Clear the field/);
  await quantity.fill("201");
  assert.equal(await quantity.getAttribute("aria-invalid"),"true");
  assert.ok(await trial.getByRole("button",{name:/试算补托|Try adding pallets/}).isDisabled());
  await capture("pallet-invalid-limit",trial);
  // Only a turned load fits the remaining floor rectangle.
  config.layout="auto";
  product.rotationPolicy="upright";
  Object.assign(container,{length:2000,width:1200,doorWidth:1200});
  pallet.x=carton.x=0;
  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"turn-pallet.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByRole('dialog').locator('button.primary').click();
  await page.getByRole('group',{name:/装柜结果|Loading results/}).getByRole('button',{name:/优化试算|Optimization/}).click();
  await quantity.fill("");
  await trial.getByRole('button',{name:/试算补托|Try adding pallets/}).click();
  await trial.locator('[role=status],[role=alert]').first().waitFor({timeout:60000});
  assert.match(await trial.innerText(),/(新增托数|Pallets added) 1/);
  assert.match(await trial.innerText(),/90°( 的新托)? · 1/);
  assert.match(await bounds.innerText(),/未证明已装满|Maximum capacity is unproven/);
  await capture("turned-pallet-fill",trial);
  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"mixed-pallet.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(palletPairFixture()))});
  await page.getByRole('dialog').locator('button.primary').click();
  await page.getByRole('group',{name:/装柜结果|Loading results/}).getByRole('button',{name:/优化试算|Optimization/}).click();
  const secondary=trial.getByLabel(/第二样板托|Second template/);
  await secondary.selectOption("deck-1");
  await quantity.fill("");
  await trial.getByRole("button",{name:/试算补托|Try adding pallets/}).click();
  await trial.getByRole("status").waitFor({timeout:60000});
  assert.match(await trial.getByTestId("mixed-counts").innerText(),/#1 × 1.*#2 × 1/);
  assert.match(await trial.innerText(),/(合计托数|Total pallets) 4/);
  assert.deepEqual(await bounds.locator("b").allTextContents(),["2","2"]);
  assert.match(await gross.innerText(),/200 kg/);
  assert.equal(await gross.locator("p").count(),2);
  await capture("mixed-pallet-fill",trial);
  await secondary.selectOption("");
  assert.equal(await trial.getByRole("status").count(),0);
  await page.locator('input[type=file][accept=".json,application/json"]').first().setInputFiles({
    name:"three-pallets.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(palletTripleFixture()))});
  await page.getByRole('dialog').locator('button.primary').click();
  await page.getByRole('group',{name:/装柜结果|Loading results/}).getByRole('button',{name:/优化试算|Optimization/}).click();
  await secondary.selectOption("deck-1");
  const third=trial.getByLabel(/第三样板托|Third template/);
  await third.selectOption("deck-2");
  await trial.getByRole("button",{name:/试算补托|Try adding pallets/}).click();
  await trial.getByRole("status").waitFor({timeout:60000});
  assert.match(await trial.getByTestId("mixed-counts").innerText(),/#1 × 1.*#2 × 1.*#3 × 1/);
  assert.equal(await gross.locator("p").count(),3);
  assert.match(await gross.innerText(),/150 kg/);
  await capture("three-pallet-fill",trial);
  const tripleDownload=page.waitForEvent("download");
  await trial.getByRole("button",{name:/下载补托工作区副本|Download trial workspace/}).click();
  const draft=JSON.parse(await readFile(await (await tripleDownload).path(),"utf8"));
  assert.deepEqual(draft.inputs.products.map(p=>p.quantity),[2,2,2]);
  for(const group of [draft.coordinatePlan.pallets,draft.coordinatePlan.placements]){
    assert.equal(group.length,6);
    assert.deepEqual(group.filter(p=>p.locked).map(p=>p.x),[0,1200,2000]);
  }
  await secondary.selectOption("");
  assert.equal(await third.count(),0);
  assert.equal(await trial.getByRole("status").count(),0);
}
