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
}
