import {expect, test, type Locator, type Page} from "@playwright/test";

async function pointAt(page:Page, button:Locator, edge=false) {
  await button.evaluate(el=>el.scrollIntoView({behavior:"instant",block:"center"}));
  const box=await button.boundingBox();
  if(!box) throw new Error("Missing button geometry");
  await page.mouse.move(box.x+(edge?1:box.width/2),box.y+box.height/2);
  return box;
}

// Match a distinctive control in the requested module, independent of its release hash.
async function delayModule(page:Page, marker:string) {
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  let waiting=false;
  await page.route(/\/_next\/static\/chunks\/[^/]+\.js(?:\?|$)/,async route=>{
    const response=await route.fetch();
    if((await response.text()).includes(marker)){
      waiting=true;
      await gate;
    }
    await route.fulfill({response});
  });
  return {release, waiting:()=>waiting};
}

test("a delayed 3D preview keeps the first Next action under the pointer",async({page})=>{
  const {release,waiting}=await delayModule(page,"model-touch-toggle");
  try {
    await page.addInitScript(()=>localStorage.setItem("cargo-fit-language","en"));
    await page.goto("/app",{waitUntil:"domcontentloaded"});
    await page.locator("main[aria-busy=false]").waitFor();
    await page.locator(".loading-workflow-options button").first().click();
    await expect.poll(waiting).toBe(true);
    await expect(page.locator(".space-stage-preview .scene-loading")).toBeVisible();
    const next=page.locator(".stage-action-bar button.primary").last();
    const before=await pointAt(page,next);
    await page.mouse.down();
    release();
    await expect(page.locator(".space-stage-preview .fitted-model-preview")).toBeVisible();
    const after=await next.boundingBox();
    await page.mouse.up();
    if(!after) throw new Error("Next disappeared while pressed");
    expect(Math.abs(after.y-before.y)).toBeLessThan(1);
    await expect(page.locator("main.cargo-workbench")).toHaveAttribute("data-workflow-step","2");
  } finally {
    release();
    await page.unrouteAll({behavior:"wait"});
  }
});

test("press feedback does not shrink workflow or Next button hit areas",async({page})=>{
  await page.goto("/app",{waitUntil:"domcontentloaded"});
  await page.locator("main[aria-busy=false]").waitFor();
  await page.locator(".space-stage-preview .fitted-model-preview").waitFor();
  const choose=page.locator(".loading-workflow-options button").nth(1);
  const next=page.locator(".stage-action-bar button.primary").last();
  for(const button of [choose,next]){
    await pointAt(page,button,true);
    await page.mouse.down();
    // Allow pressed-state transitions to finish without sleeping or retrying the click.
    await button.evaluate(async el=>{
      await new Promise(requestAnimationFrame);
      await Promise.allSettled(el.getAnimations().map(a=>a.finished));
    });
    await page.mouse.up();
    if(button===choose) await expect(choose).toHaveAttribute("aria-pressed","true");
  }
  await expect(page.locator("main.cargo-workbench")).toHaveAttribute("data-workflow-step","2");
});

test("vehicle constraints open on first click and keep the draft across collapse",async({page})=>{
  await page.goto("/app",{waitUntil:"domcontentloaded"});
  await page.locator("main[aria-busy=false]").waitFor();
  const details=page.locator(".vehicle-limits");
  const summary=details.locator("summary");
  const input=details.locator('input[name="source"]');
  await summary.click();
  await input.fill("Test draft");
  await summary.click();
  await expect(input).toBeHidden();
  await summary.press("Enter");
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("Test draft");
});

test("packaging actions wait for the form, with a fallback for a stalled request",async({page})=>{
  const {release,waiting}=await delayModule(page,"packaging-picker-heading");
  try {
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/app",{waitUntil:"domcontentloaded"});
    await page.locator("main[aria-busy=false]").waitFor();
    await page.locator(".loading-workflow-options button").first().click();
    const next=page.locator(".stage-action-bar button.primary").last();
    await next.click();
    await expect.poll(waiting).toBe(true);
    const pending=page.locator(".wizard-page > .workbench-loading");
    await expect(pending).toBeVisible();
    await expect(next).toBeHidden();
    // Simulate completion of the guard deadline without actually waiting eight seconds.
    const bar=page.locator(".stage-action-bar");
    await bar.evaluate(el=>{
      const guard=el.getAnimations().find(a=>a instanceof CSSAnimation&&a.animationName==="pending-stage-actions");
      if(!guard) throw new Error("Missing navigation fallback");
      guard.finish();
    });
    await expect(next).toBeVisible();
    await expect(pending).toBeVisible();
    release();
    await expect(page.locator(".packaging-picker-heading")).toBeVisible();
    await next.click();
    await expect(page.locator("main.cargo-workbench")).toHaveAttribute("data-workflow-step","3");
  } finally {
    release();
    await page.unrouteAll({behavior:"wait"});
  }
});
