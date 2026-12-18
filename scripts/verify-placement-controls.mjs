import assert from 'node:assert/strict';

/** Exercise user-visible transactions; no React stores or scene internals. */
export async function verifyPlacementControls(page,capture){
 const scene=page.locator('.scene-workbench-container').first();
 const panel=page.getByTestId('cad-edit-panel');
 await scene.locator('.scene-start-edit').click();
 await panel.waitFor({state:'visible'});
 const x=panel.getByRole('textbox',{name:/^X (绝对坐标|absolute coordinate)$/});
 assert.equal(await x.isEnabled(),false,'Coordinates require a selected object');
 const selectFirst=async()=>{
  const list=scene.locator('.scene-cargo-items button').first();
  if(!await list.isVisible())await scene.getByRole('button',{name:/^(货物栏|Cargo panel)$/}).click();
  const visibleHeight=await list.evaluate(el=>{
   const box=el.getBoundingClientRect(), clip=el.parentElement.getBoundingClientRect();
   return Math.min(box.bottom,clip.bottom)-Math.max(box.top,clip.top);
  });
  assert.ok(visibleHeight>=32,'First cargo row obscured by search or pagination: '+visibleHeight);
  await list.click();
  if(!await panel.isVisible())await scene.getByRole('button',{name:/^(属性与测量|Inspect & measure)$/}).click();
  await panel.waitFor({state:'visible'});
 };
 await selectFirst();
 const original=Number(await x.inputValue());
 await x.fill(String(original+2.5));await x.press('Escape');
 await page.waitForFunction(({original})=>Number(document.querySelector('[aria-label="X 绝对坐标"],[aria-label="X absolute coordinate"]')?.value)===original,{original});
 assert.equal(await panel.getByRole('button',{name:/^(立即定位 \(Enter\)|Apply Position)$/}).isEnabled(),false);
 await x.fill(String(original+2.5));await x.press('Enter');
 await page.waitForFunction(({target})=>Number(document.querySelector('[aria-label="X 绝对坐标"],[aria-label="X absolute coordinate"]')?.value)===target,{target:original+2.5});
 assert.equal(await scene.getByTestId('reset-placement').isEnabled(),true);
 const units=page.getByRole('combobox',{name:/^(全局单位制|Global unit system)$/});
 // On phones the global selector lives in the collapsed topbar, not the CAD drawer.
 const mobileTopbar=page.getByRole('button',{name:/^(展开或收起顶部菜单|Toggle topbar menu)$/});
 const openedTopbar=await mobileTopbar.isVisible()&&await mobileTopbar.getAttribute('aria-expanded')==='false';
 if(openedTopbar)await mobileTopbar.click();
 await units.waitFor({state:'visible'});
 await units.selectOption('cm_kg');
 assert.equal(await panel.getByTestId('cad-nudge-x-p100').textContent(),'+10','A 100 mm nudge displays as 10 cm');
 await units.selectOption('mm_kg');
 assert.equal(await panel.getByTestId('cad-nudge-x-p100').textContent(),'+100','Restoring mm returns the original nudge display');
 if(openedTopbar)await mobileTopbar.click();
 await panel.getByRole('button',{name:/^(锁定|Lock)$/}).click();
 assert.equal(await x.isEnabled(),false);
 await panel.getByRole('button',{name:/^(解锁|Unlock)$/}).click();
 assert.equal(await x.isEnabled(),true);
 const axis=panel.getByRole('combobox',{name:/^(移动轴向约束|Movement axis constraint)$/});
 await axis.selectOption('x');
 // A modified letter shortcut must remain available to the browser.
 const shortcuts=await axis.evaluate(el=>{
  const e=new KeyboardEvent('keydown',{key:'y',ctrlKey:true,bubbles:true,cancelable:true});
  el.blur();document.body.dispatchEvent(e);return {prevented:e.defaultPrevented};
 });
 assert.equal(shortcuts.prevented,false);
 assert.equal(await axis.inputValue(),'x');
 await axis.selectOption('all');
 await capture('cad-fractional-placement');
 await scene.getByTestId('reset-placement').click();await selectFirst();
 assert.equal(Number(await x.inputValue()),original);
 assert.equal(await scene.getByTestId('reset-placement').isEnabled(),false);
 // Undoing a reset restores the draft; resetting again restores the baseline.
 await panel.getByRole('button',{name:/^(撤销|Undo)$/}).click();await selectFirst();
 assert.equal(Number(await x.inputValue()),original+2.5);
 await scene.getByTestId('reset-placement').click();await selectFirst();
 assert.equal(Number(await x.inputValue()),original);
 await capture('cad-reset-placement');
 const precision=page.getByRole('combobox',{name:/^(标尺精度|Ruler decimal precision)$/}).first();
 if(await precision.isVisible()){
  const tick=page.getByRole('textbox',{name:/自定义刻度间距|Custom tick spacing/}).first();
  await tick.fill('0.125');await tick.press('Tab');
  assert.equal(Number(await tick.inputValue()),.125);
  await precision.selectOption('3');
  await capture('ruler-fractional-interval');
  await tick.fill('0');await tick.press('Tab');
 }
 // Return to inspection without mutating the accepted plan.
 const editToggle=panel.getByTestId('cad-enable-checkbox');
 assert.equal(await editToggle.isEnabled(),true);
 assert.equal(await editToggle.isChecked(),true);
 await editToggle.press('Space');
 await page.waitForFunction(()=>document.querySelector('[data-testid="cad-enable-checkbox"]')?.checked===false);
 assert.equal(await x.count(),0);
}

export async function verifyHeaderGeometry(page){
 const conflicts=await page.evaluate(()=>{
  const nodes=[...document.querySelectorAll('.topbar .workspace-brand,.topbar button,.topbar summary,.topbar select,.topbar .save-state')]
   .filter(e=>!e.closest('.workspace-file-panel,.workspace-help-panel,.workspace-other-panel'))
   .map(e=>({e,r:e.getBoundingClientRect(),name:e.getAttribute('aria-label')||e.textContent?.trim().slice(0,35)}))
   .filter(({r})=>r.width>0&&r.height>0);
  const conflicts=[];
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
   const a=nodes[i],b=nodes[j];if(a.e.contains(b.e)||b.e.contains(a.e))continue;
   const w=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left),h=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top);
   if(w>2&&h>2)conflicts.push({a:a.name,b:b.name,w,h});
  }return conflicts;
 });
 assert.deepEqual(conflicts,[],'Visible header controls must not overlap');
}
