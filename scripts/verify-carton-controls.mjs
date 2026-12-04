import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function verifyCartonControls(page,capture,output,id){
 const studio=page.getByTestId('carton-design-studio');
 const thickness=studio.getByRole('textbox',{name:/^(纸厚 mm|Board thickness mm)$/});
 assert.equal(Number(await thickness.inputValue()),3,'Initial material and caliper agree');
 const length=studio.getByRole('textbox',{name:/^(内长 L|Inner length L)$/});
 await length.fill('');
 assert.equal(await length.getAttribute('aria-invalid'),'true');
 for(const action of ['export-dieline-svg','export-dieline-dxf','export-proof-pdf','import-carton-to-app']){
  assert.equal(await studio.getByTestId(action).isEnabled(),false,`${action} must reject an incomplete dimension`);
 }
 await length.fill('500.125');await length.press('Tab');
 assert.equal(Number(await length.inputValue()),500.125);
 const barcodeBounds=await studio.getByTestId('carton-barcode-preview').locator('svg').evaluate(svg=>{
  const text=svg.querySelector('text'),label=text.getBBox();
  const bars=[...svg.querySelectorAll('rect')].map(r=>r.getBBox());
  return {fontSize:text.getAttribute('font-size'),labelY:label.y,barsBottom:Math.max(...bars.map(r=>r.y+r.height)),labelRight:label.x+label.width,width:svg.viewBox.baseVal.width};
 });
 assert.equal(barcodeBounds.fontSize,'3.4');
 assert.ok(barcodeBounds.labelY>barcodeBounds.barsBottom,'Human-readable barcode text clears bearer bars');
 assert.ok(barcodeBounds.labelRight<barcodeBounds.width);
 const save=async(button,label,extension)=>{
  const waiting=page.waitForEvent('download');await studio.getByTestId(button).click();
  const file=await waiting;assert.equal(await file.failure(),null);
  const path=`${output}/${id}-carton-${label}.${extension}`;await file.saveAs(path);
  const data=await readFile(path);assert.ok(data.length>100);
  if(extension==='pdf')assert.equal(data.subarray(0,5).toString(),'%PDF-');
  if(extension==='svg')assert.match(data.toString(),/<svg[\s>]/);
  if(extension==='dxf')assert.match(data.toString(),/SECTION/);
 };
 for(const box of ['0201','0203','0427','US_SIDE_SEAL']){
  await studio.getByTestId(`box-type-${box}`).click();
  assert.equal(await studio.getByTestId(`box-type-${box}`).getAttribute('aria-pressed'),'true');
  await save('export-dieline-svg',box,'svg');
  await save('export-proof-pdf',box,'pdf');
  if(box!=='US_SIDE_SEAL')await save('export-dieline-dxf',box,'dxf');
  await capture(`carton-${box}`);
 }
 await length.fill('500');await length.press('Tab');
}
