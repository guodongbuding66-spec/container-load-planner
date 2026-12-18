import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

// Focused, serverless rendering regression. A text-content check alone cannot detect bidi reversal.
test("Arabic crate dimension labels remain RTL; L × W × H and its unit keep their mathematical order",async({page},info)=>{
  await page.setContent('<html lang="ar" dir="rtl"><main class="cargo-workbench"><dl class="packaging-dimension-summary"><div><dt>الأبعاد الداخلية</dt><dd>3.4777 × 2.6234 × 1.706 ft</dd></div></dl></main></html>');
  for(const file of ["cargo-workbench.css","workbench-layout.css"]) await page.addStyleTag({content:await readFile(join(process.cwd(),"app",file),"utf8")});
  const label=page.locator("dt"),dims=page.locator("dd");
  await expect(label).toHaveCSS("direction","rtl");
  const units=await dims.evaluate(el=>{
    const node=el.firstChild!;
    return Array.from(node.textContent!.matchAll(/[0-9.]+|ft/g),m=>{
      const range=new Range(); range.setStart(node,m.index!); range.setEnd(node,m.index!+m[0].length);
      const box=range.getBoundingClientRect();
      return {text:m[0],x:box.x,y:box.y,right:box.right};
    });
  });
  await info.attach("rtl-dimension-glyph-order",{body:JSON.stringify(units),contentType:"application/json"});
  expect(units.map(t=>t.text)).toEqual(["3.4777","2.6234","1.706","ft"]);
  const xs=units.map(v=>v.x);
  // The asymmetric values and suffix fit on one line at both 390 and 1440 CSS px.
  expect(Math.max(...units.map(v=>v.y))-Math.min(...units.map(v=>v.y))).toBeLessThan(2);
  expect(xs).toEqual([...xs].sort((a,b)=>a-b));
  await expect(dims).toHaveCSS("direction","ltr");
  await expect(dims).toHaveCSS("unicode-bidi","isolate");
});
