import assert from "node:assert/strict";
import ExcelJS from "exceljs";

export async function verifyFilledOrder(page, result) {
  const file = page.waitForEvent("download");
  await result.getByRole("button", {name: /导出补装后订单|Export filled order/}).click();
  const download = await file;
  assert.equal(await download.failure(), null);
  const zh = (await page.locator("html").getAttribute("lang")) === "zh-CN";
  // The localized sheet includes quoted JSON cells with embedded commas.
  const sheet = await new ExcelJS.Workbook().csv.readFile(await download.path());
  const headers = sheet.getRow(1).values;
  const sku = headers.indexOf(zh ? "货号" : "SKU");
  const qty = headers.indexOf(zh ? "箱数" : "Carton quantity");
  assert.ok(sku > 0 && qty > 0, "Missing localized SKU or carton quantity header");
  assert.equal(sheet.rowCount, 6);
  const rows = sheet.getRows(2, 5).map(row => [row.getCell(sku).value, row.getCell(qty).value]);
  assert.deepEqual(rows, [["FIXED",4], ["KIT-A",2], ["KIT-B",2], ["KIT-C",2], ["SKIP",0]]);
}

export async function verifyContextRecovery(page, capture) {
  const canvas = page.locator(".scene-canvas canvas").first();
  await canvas.evaluate(el => {
    const loss = el.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    if (!loss) throw Error("WebGL context loss extension unavailable");
    loss.loseContext();
  });
  await page.getByRole("img", {name:/真实坐标俯视图|Actual-coordinate top view/}).first().waitFor();
  await capture("context-recovery");
  await page.locator(".scene-retry button").click();
  await canvas.waitFor({state:"visible"});
  assert.ok(await canvas.evaluate(el => el.getContext("webgl2")?.isContextLost() === false));
}

export async function verifyLooseRemainder(page, capture) {
  const products = [2, 1].map((ratio, i) => ({
    id:"set-" + i, sku:"KIT-" + i, name:"Box " + i, length:400, width:300, height:180, weight:5,
    color:"#2f7f89", quantity:ratio * 11, priority:50, rotationPolicy:"upright", stackable:true,
    maxStackLayers:0, setCode:"GARDEN", unitsPerSet:ratio,
  }));
  await page.addInitScript(products => {
    const key = "cargo-fit-workspace-v1";
    const work = JSON.parse(localStorage.getItem(key) || "{}");
    localStorage.setItem(key, JSON.stringify({...work, workflow:"palletized", mode:"mixed", products}));
  }, products);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator('main[data-loading-workflow="palletized"][aria-busy="false"]').waitFor();
  await page.getByRole("button",{name:/^(下一步 · 选包装|Next · Packaging)$/}).click();
  await page.getByRole("button",{name:/^(下一步 · 录入货物|Next · Cargo)$/}).click();
  const area = page.locator(".cargo-loading-allocation");
  await area.locator(".loose-remainder summary").click();
  const input = area.locator(".loose-remainder input");
  const apply = area.locator(".loose-remainder button");
  await input.fill("0");
  assert.ok(await apply.isDisabled());
  await input.fill("4");
  await apply.click();
  await page.waitForFunction(() => {
    const split = JSON.parse(localStorage.getItem("cargo-fit-workspace-v1"))?.palletBuild?.looseQuantities;
    return split?.["set-0"] === 6 && split?.["set-1"] === 3;
  });
  assert.equal(await area.locator(".allocation-number input").inputValue(),"3");
  assert.deepEqual(await area.locator(".allocation-total b").allTextContents(), ["24","9"]);
  await capture("kit-allocation", area);
}
