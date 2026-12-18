import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import {WorkbenchMeasureInput,WorkbenchUnits,useDisplayMeasures} from './workbench-units';
function Fixture() {
  const d=useDisplayMeasures();
  return <><WorkbenchMeasureInput unit="mm" value={304.8} onValueChange={()=>{}} ariaLabel="Deck"/><WorkbenchMeasureInput unit="kg" value={1000} onValueChange={()=>{}} ariaLabel="Payload"/><output>{d.dimensions(304.8,609.6)}</output></>;
}
it('renders inputs and summaries using the same display preference',()=>{
  const html=renderToStaticMarkup(<WorkbenchUnits.Provider value={{lengthUnit:'ft',weightUnit:'t'}}><Fixture/></WorkbenchUnits.Provider>);
  expect(html).toContain('value="1"');expect(html).toContain('1 × 2 ft');expect(html).toContain('>t</span>');
  const describedBy=html.match(/aria-label="Deck"[^>]*aria-describedby="([^"]+)"/)?.[1];
  expect(describedBy).toBeTruthy();expect(html).toContain(`id="${describedBy}" class="unit-input-suffix"`);
});
