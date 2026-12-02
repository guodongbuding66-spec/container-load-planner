import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stressCase } from '../lib/packing/stress-corpus.ts';

test('stress corpus reproducible for same seed and index',()=>assert.deepEqual(stressCase(422),stressCase(422)));
test('distinct seeds change physical input',()=>assert.notDeepEqual(stressCase(422,1).request,stressCase(422,2).request));
test('1000 generated inputs are unique, excluding case ID',()=>{const keys=new Set(Array.from({length:1000},(_,i)=>JSON.stringify(stressCase(i).request)));assert.equal(keys.size,1000);});
test('exact grid reference bound derives independently from volume, demand and payload',()=>{for(let i=0;i<1000;i+=4){const c=stressCase(i),p=c.request.products[0],b=c.request.container;assert.equal(c.exactCount,Math.min(p.quantity,Math.floor(b.length/p.length)*Math.floor(b.width/p.width)*Math.floor(b.height/p.height),Math.floor(b.maxWeight/p.weight)));}});
test('kit request contains full 1:2 sets',()=>{for(let i=2;i<1000;i+=4){const [a,b]=stressCase(i).request.products;assert.equal(a.quantity*2,b.quantity);assert.equal(a.setCode,b.setCode);}});
test('invalid generator arguments rejected',()=>{assert.throws(()=>stressCase(-1));assert.throws(()=>stressCase(1,NaN));});
