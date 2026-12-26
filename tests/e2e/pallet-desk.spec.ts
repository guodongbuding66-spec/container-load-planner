import {expect,test} from "@playwright/test";

test.beforeEach(async({page})=>{
  await page.setViewportSize({width:1440,height:930});
  await page.goto("/app",{waitUntil:"domcontentloaded"});
  await page.locator("main[aria-busy=false]").waitFor();
});

test("build an empty catalog pallet first, place stock, then edit it from results",async({page})=>{
  const get=(key:string)=>page.getByTestId(key);
  const click=(key:string)=>get(key).click();
  await page.locator(".topbar-unit-select").selectOption("mm_kg");
  await click("free-placement");
  await click("studio-intake");
  await click("studio-import-replace");
  await get("studio-sku").fill("TEST-PALLET");
  const inputs=get("placement-studio").locator("aside").first().locator("input.numeric-input");
  for(const [index,n] of [400,300,200,10,6].entries()){
    await inputs.nth(index).fill(String(n));
    await inputs.nth(index).press("Tab");
  }
  await click("studio-add");
  if(await get("studio-confirm").isVisible())await click("studio-confirm");
  await click("studio-pallet");
  await get("studio-deck-catalog").selectOption("epal-1");
  await click("studio-new-pallet");
  await get("desk-qty").locator("input").fill("3");
  await click("desk-add");
  await expect(get("desk-list").locator("button")).toHaveCount(3);
  await click("desk-align-y1");
  await click("desk-apply");
  await click("studio-place-deck");
  await expect(get("studio-total")).toHaveText("3 / 6");
  await click("studio-apply");
  await click("result-deck-edit");
  await click("desk-clear");
  await expect(get("desk-apply")).toBeDisabled();
  await click("desk-undo");
  await click("desk-whole-layer");
  await expect(get("desk-position").locator("input").nth(1)).toHaveValue("250");
  await click("desk-align-y0");
  await click("desk-apply");
  await expect(get("pallet-desk")).toBeHidden();
});

for(const workflow of ["pallet-only","palletized"]){
  test("rearrange a prepared unit and reopen a different pallet in "+workflow,async({page})=>{
    test.setTimeout(120_000);
    await page.locator(".loading-workflow-options button").nth(workflow==="pallet-only"?2:0).click();
    const next=page.locator(".stage-action-bar button.primary").last();
    const step=async(n:number)=>{
      await next.click();
      await expect(page.locator("main.cargo-workbench")).toHaveAttribute("data-workflow-step",String(n),{timeout:45000});
    };
    for(const n of [2,3,4])await step(n);
    const edit=page.locator("#pallet-build-preview").getByTestId("result-deck-edit");
    await edit.click();
    const boxes=page.getByTestId("desk-list").locator("button");
    await boxes.first().click();
    await page.getByTestId("desk-multi").click();
    await boxes.nth(1).click();
    await page.getByTestId("desk-swap").click();
    await expect(page.getByTestId("desk-undo")).toBeEnabled();
    await page.getByTestId("desk-apply").click();
    await expect(page.getByTestId("pallet-desk")).toBeHidden();
    await expect(edit).toBeEnabled();
    for(const n of [5,6,7])await step(n);
    await page.getByTestId("result-deck-picker").selectOption({index:1});
    await page.getByTestId(workflow==="pallet-only"?"free-placement":"result-deck-edit").click();
    await expect(boxes.first()).toBeVisible();
    await page.getByTestId("desk-cancel").click();
  });
}

test("a reset cannot overwrite an immediate repeat edit on the same rotation axis",async({page})=>{
  const get=(key:string)=>page.getByTestId(key);
  await get("free-placement").click();
  await get("studio-intake").click();
  await get("studio-import-replace").click();
  await get("studio-sku").fill("POSE-RESET");
  await get("studio-allow-tilt").check();
  await get("studio-add").click();
  if(await get("studio-confirm").isVisible())await get("studio-confirm").click();
  await get("studio-stock").locator("button[data-item]").first().click();
  await get("studio-tab-work").click();
  await get("studio-rotation-x").click();
  const field=get("studio-yaw-angle").locator("input");
  const apply=get("studio-yaw-apply");
  for(let i=0;i<4;i++){
    await field.fill("13.125");
    await field.press("Tab");
    await apply.click();
    await expect(get("studio-current-yaw")).toHaveText("13.125°");
    await get("studio-xyz-reset").click();
    await expect(get("studio-current-yaw")).toHaveText("0°");
    expect(await field.inputValue()).toBe("0");
  }
});
