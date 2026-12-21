import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {SUPPORTED_LANGUAGES,translateUi} from "../../lib/packing/translate-ui";
import {LENGTH_UNIT_OPTIONS,WEIGHT_UNIT_OPTIONS} from "../../lib/packing/units";

const fixturePath=join(process.cwd(),"tests/e2e/fixtures/unit-locale-crate.json");
test("all 14 interface languages preserve physical units, locale entry and canonical backup",async({context,page},info)=>{
  test.setTimeout(720_000);
  page.setDefaultTimeout(12_000);
  const errors:string[]=[], rows:Record<string,unknown>[]=[];
  const fixture=JSON.parse(await readFile(fixturePath,"utf8"));
  const width=page.viewportSize()?.width ?? 0;
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{if(!localStorage.getItem("cargo-fit-language"))localStorage.setItem("cargo-fit-language","en");});
  if(process.env.CARGOFIT_LOCALE_NO_WEBGL==="1") {
    // This project tests the supported no-WebGL path without requiring physical GPU hardware.
    await page.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]) {
        if (["webgl","webgl2","experimental-webgl"].includes(kind)) return null;
        return Reflect.apply(original,this,[kind,...args]);
      } as typeof original;
    });
  }
  await page.goto("/app",{waitUntil:"domcontentloaded",timeout:120_000});
  await page.locator("main[aria-busy=false]").waitFor({timeout:120_000});
  console.log("Initialized",width);
  await page.locator('input[accept=".json,application/json"]').setInputFiles(fixturePath);
  await page.getByRole("dialog").getByRole("button",{name:/^(Restore workspace|Restore)$/i}).click();
  for (const name of ["Next · Packaging","Next · Cargo","Next · Layout"]) {
    await page.getByRole("button",{name,exact:true}).click();
    console.log("Advanced",width,name);
  }
  const chooser=await context.newPage();
  await chooser.goto("/pricing",{waitUntil:"domcontentloaded",timeout:100_000});
  const language=chooser.locator(".public-site-header-actions select");
  await expect(language.locator("option")).toHaveCount(14);
  const topbar=page.locator(".mobile-topbar-toggle");
  async function topbarOpen(){
    if(await topbar.isVisible() && (await topbar.getAttribute("aria-expanded"))!=="true") await topbar.click();
  }
  async function topbarClose(){
    if(await topbar.isVisible() && (await topbar.getAttribute("aria-expanded"))==="true") await topbar.click();
  }
  const units=page.locator(".topbar-unit-select");
  await topbarOpen();
  await units.selectOption("ft_lb");
  const unitDetails=page.locator("details").filter({has:page.locator(".unit-toolbar")});
  const summary=page.locator(".packaging-dimension-summary dd").first();
  const fmt=(locale:string,num:number,digits:number)=>page.evaluate(({locale,num,digits})=>
    new Intl.NumberFormat(locale,{useGrouping:false,maximumFractionDigits:digits}).format(num),{locale,num,digits});
  for (const {code,htmlLang,dir} of SUPPORTED_LANGUAGES) {
    await test.step("interface → "+code,async()=>{
      await language.selectOption(code);
      await page.bringToFront();
      await expect(page.locator("html")).toHaveAttribute("lang",htmlLang);
      await expect(page.locator("html")).toHaveAttribute("dir",dir);
      const tr=(zh:string,en?:string)=>translateUi(zh,code,en);
      await expect(units).toHaveAccessibleName(tr("全局单位制","Global unit system"));
      await expect(units).toHaveValue("ft_lb"); // language switching never chooses a different physical unit
      const length=page.getByRole("textbox",{name:tr("托盘长","Pallet length"),exact:true});
      const weight=page.getByRole("textbox",{name:tr("包装总自重","Complete packaging tare"),exact:true});
      await expect(length).toHaveValue("3.47769");
      await expect(weight).toHaveValue("55.116");
      await expect(length).toHaveAccessibleDescription("ft");
      await expect(weight).toHaveAccessibleDescription("lb");
      const feet=await fmt(htmlLang,3.4777,4);
      await expect(summary).toContainText(feet+" × "+feet);
      await expect(summary).toContainText(" ft");
      await expect(page.locator(".packaging-dimension-summary dt").first()).toHaveText(tr("木箱外尺寸","Crate exterior"));
      await topbarOpen();
      await units.selectOption("m_t");
      await expect(weight).toHaveValue("0.025");
      await expect(length).toHaveValue("1.06");
      await topbarClose();
      // Fraction and punctuation are tested against Intl in this same browser, not its default locale.
      const typed=code==="ar"?"١٫٢٥":await fmt(htmlLang,1.25,2);
      await length.fill(typed); await length.press("Tab");
      await expect(length).toHaveAttribute("aria-invalid","false");
      await expect(summary).toContainText((await fmt(htmlLang,1.25,2))+" × ");
      await length.fill(code==="ar"?"١٫٠٦":await fmt(htmlLang,1.06,2)); await length.press("Tab");
      await expect(summary).toContainText((await fmt(htmlLang,1.06,2))+" × ");
      const restored=await summary.innerText();
      if (code==="de" || code==="ar" || code==="en") {
        await length.fill("1,2.5");
        await expect(length).toHaveAttribute("aria-invalid","true");
        await topbarOpen(); await units.selectOption("ft_lb");
        await expect(units).toHaveValue("m_t"); // switching cannot abandon an invalid number
        await topbarClose(); await length.fill("1.06"); await length.press("Tab");
        await expect(length).toHaveAttribute("aria-invalid","false");
      }
      await topbarOpen(); await unitDetails.locator("summary").click();
      await expect(unitDetails.locator("summary")).toHaveText(tr("更多单位","More units"));
      const tools=unitDetails.getByRole("group",{name:tr("自定义全局单位","Custom global units")});
      const lengths=tools.getByRole("combobox",{name:tr("长度单位"),exact:true});
      const weights=tools.getByRole("combobox",{name:tr("重量单位"),exact:true});
      await expect(lengths.locator("option")).toHaveText(LENGTH_UNIT_OPTIONS.map(o=>tr(o.label)));
      await expect(weights.locator("option")).toHaveText(WEIGHT_UNIT_OPTIONS.map(o=>tr(o.label)));
      await lengths.selectOption("ft");
      await expect(units).toHaveValue("custom");
      await expect(units.locator("option:checked")).toHaveText("ft/t");
      await weights.selectOption("lb"); await expect(units).toHaveValue("ft_lb");
      const menuBounds=await tools.evaluate(el=>{ const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth,scroll:document.documentElement.scrollWidth}; });
      const screenshotNames=["zh","en","de","ar"];
      if (screenshotNames.includes(code)) {
        const screenshot=await page.screenshot({animations:"disabled",timeout:15_000});
        await info.attach("unit-menu-"+width+"-"+code,{body:screenshot,contentType:"image/png"});
      }
      rows.push({code,htmlLang,dir,viewport:width,system:await units.getAttribute("aria-label"),lengthName:await length.getAttribute("aria-label"),feet,typed,metres:restored,readingOrder:menuBounds});
      await unitDetails.locator("summary").click();
      console.log("Verified",width,code,restored);
    });
  }
  await language.selectOption("en"); await expect(page.locator("html")).toHaveAttribute("lang","en");
  await topbarOpen(); await units.selectOption("mm_kg");
  await page.locator(".workspace-file-menu summary").click();
  const downloading=page.waitForEvent("download");
  await page.getByRole("button",{name:"Back up workspace"}).click();
  const file=await (await downloading).path(); if(!file) throw new Error("No backup was downloaded");
  const backedUp=JSON.parse(await readFile(file,"utf8")).inputs;
  expect(backedUp.palletBuild.config).toEqual(fixture.inputs.palletBuild.config);
  expect(backedUp.container).toEqual(fixture.inputs.container);
  expect(backedUp.products.map((p:{id:string,length:number,width:number,height:number,weight:number,quantity:number})=>[p.id,p.length,p.width,p.height,p.weight,p.quantity]))
    .toEqual(fixture.inputs.products.map((p:{id:string,length:number,width:number,height:number,weight:number,quantity:number})=>[p.id,p.length,p.width,p.height,p.weight,p.quantity]));
  expect(rows).toHaveLength(14);
  await info.attach("locale-unit-evidence-"+width,{body:JSON.stringify({rows,errors,canonicalBackup:"matches fixture physical data"},null,2),contentType:"application/json"});
  expect(errors).toEqual([]);
  for (const row of rows) {
    const b=row.readingOrder as {left:number;right:number;width:number;scroll:number};
    expect.soft(b.left,"left bound "+row.code).toBeGreaterThanOrEqual(-1);
    expect.soft(b.right,"right bound "+row.code).toBeLessThanOrEqual(b.width+1);
  }
});
