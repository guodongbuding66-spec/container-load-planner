import {describe,expect,it} from 'vitest';
import {issueDeliveryIdentity} from './delivery-identity';
import {fieldEventsCsv,fieldUnitHtml} from './field-delivery';
import {emptyFieldJournal,unitTicket} from './field-journal';
import {pack} from './engine';
import type {PackingRequest,ProductInput} from './types';

describe('printed unit labels',()=>{
 it('converts displayed carton measurements, not QR, events, unit IDs or recorded geometry',async()=>{
  const p:ProductInput={id:'p',sku:'QA 10 kg',name:'QA',length:762,width:254,height:127,weight:45.359237,quantity:2,priority:50,rotationPolicy:'fixed',stackable:false,maxStackLayers:0,color:'#338877'};
  const req:PackingRequest={mode:'mixed',strategy:'maximum',products:[p],clearance:0,container:{id:'QA',name:'QA',length:2000,width:800,height:800,doorWidth:800,doorHeight:800,maxWeight:5000}};
  const plan=issueDeliveryIdentity(pack(req)),journal=emptyFieldJournal(plan),id=journal.context.atoms[1].id;
  const before=JSON.stringify(plan),csv=fieldEventsCsv(plan,journal),ticket=unitTicket(plan,id),origin='https://example.invalid';
  const canonical=await fieldUnitHtml(plan,journal,id,origin,true),converted=await fieldUnitHtml(plan,journal,id,origin,true,{lengthUnit:'in',weightUnit:'lb'});
  expect(canonical).toContain('762 × 254 × 127 mm');expect(converted).toContain('30 × 10 × 5 in');
  expect(converted).toContain('100 lb');expect(converted).toContain('Size in / weight lb');expect(converted).toContain('XYZ in');
  expect(converted).toContain(p.sku);expect(converted).toContain(id);
  expect(converted.match(/<style[^]*?<\/style>/)?.[0]).toBe(canonical.match(/<style[^]*?<\/style>/)?.[0]);
  expect(converted.match(/<svg[^]*?<\/svg>/)?.[0]).toBe(canonical.match(/<svg[^]*?<\/svg>/)?.[0]);
  expect(fieldEventsCsv(plan,journal)).toBe(csv);expect(unitTicket(plan,id)).toEqual(ticket);expect(JSON.stringify(plan)).toBe(before);
 });
});
