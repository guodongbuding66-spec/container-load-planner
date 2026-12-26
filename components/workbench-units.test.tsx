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
it('keeps converted min and max boundaries editable without rounding away the entered limit',()=>{
  const html=renderToStaticMarkup(<WorkbenchUnits.Provider value={{lengthUnit:'in',weightUnit:'lb'}}>
    <WorkbenchMeasureInput unit="mm" value={1} min={1} max={200} canonicalPrecision={3} onValueChange={()=>{}} ariaLabel="Minimum wall"/>
    <WorkbenchMeasureInput unit="mm" value={200} min={1} max={200} canonicalPrecision={3} onValueChange={()=>{}} ariaLabel="Maximum wall"/>
    <WorkbenchMeasureInput unit="kg" value={200} min={1} max={200} onValueChange={()=>{}} ariaLabel="Maximum load"/>
  </WorkbenchUnits.Provider>);
  for(const [label,exact] of [["Minimum wall",1/25.4],["Maximum wall",200/25.4],["Maximum load",200/0.45359237]]) {
    expect(html).toMatch(new RegExp('aria-label="'+label+'"[^>]*value="'+exact+'"'));
  }
});
it('shows a clean zero at a rotated deck origin while retaining signed offsets',()=>{
  function Coordinates(){
    const d=useDisplayMeasures();
    return <output>{d.dimensions(-0,-1e-11,-0.049,-0.05,-1,0.05)}</output>;
  }
  expect(renderToStaticMarkup(<Coordinates/>)).toContain('0 × 0 × 0 × -0.1 × -1 × 0.1 mm');
  const inches=renderToStaticMarkup(<WorkbenchUnits.Provider value={{lengthUnit:'in',weightUnit:'kg'}}><Coordinates/></WorkbenchUnits.Provider>);
  expect(inches).toContain('0 × 0 × -0.002 × -0.002 × -0.039 × 0.002 in');
});
