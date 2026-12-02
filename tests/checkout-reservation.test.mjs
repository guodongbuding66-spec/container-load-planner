import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reserveCheckout} from '../lib/cloud/checkout-reservation.ts';
import {CLOUD_MIGRATION} from '../lib/cloud/schema.ts';
const pro={code:'pro',amount:990,currency:'usd',days:30};
const team={...pro,code:'team',amount:1990};
// Narrow Query test double: exercises reservation control flow and stored key semantics,
// not PostgreSQL locking, constraints or Stripe. SQL integration coverage lives in service.test.ts.
function fixture(){
  const orders=[],aliases=new Map();
  const scope=(o,b,k)=>JSON.stringify([o,b,k]);
  const db={async query(sql,args){
    const [o,b,k]=args;
    if(sql.startsWith('SELECT')&&sql.includes('cf_order_request')){
      const id=aliases.get(scope(o,b,k));return {rows:orders.filter(x=>x.orgId===o&&x.buyerId===b&&(x.key===k||x.id===id))};
    }
    if(sql.startsWith('SELECT')&&sql.includes("state='pending'"))return {rows:orders.filter(x=>x.orgId===o&&x.buyerId===b&&x.plan===k&&x.state==='pending'&&!x.expired).slice(-1)};
    if(sql.startsWith('INSERT INTO cf_order_request')){const id=args[3];assert.ok(orders.some(x=>x.id===id&&x.orgId===o&&x.buyerId===b));assert.ok(!aliases.has(scope(o,b,k)));aliases.set(scope(o,b,k),id);return {rows:[]};}
    if(sql.startsWith('INSERT INTO cf_order(')){const [id,orgId,buyerId,key,origin,plan,currency,amount,days]=args;const row={id,orgId,buyerId,key,origin,plan,currency,amount,days,state:'pending'};orders.push(row);return {rows:[row]};}
    throw Error('Unexpected SQL: '+sql);
  }};
  const reserve=(k,offer=pro,o='org-a',b='buyer-a',origin='https://first.example')=>reserveCheckout(db,'id,plan',o,b,k,origin,offer);
  return {orders,aliases,reserve};
}
test('first reservation persists server offer and original origin',async()=>{const f=fixture(),a=await f.reserve('a');assert.equal(a.amount,990);assert.equal(a.origin,'https://first.example');assert.equal(f.orders.length,1);});
test('same key retries do not create new orders',async()=>{const f=fixture(),a=await f.reserve('a');assert.equal((await f.reserve('a')).id,a.id);assert.equal(f.orders.length,1);});
test('different key coalesces pending order and is permanently recorded',async()=>{const f=fixture(),a=await f.reserve('a');assert.equal((await f.reserve('b')).id,a.id);assert.equal(f.aliases.size,1);assert.equal(f.orders.length,1);});
for(const state of ['paid','expired','failed','refunded','disputed'])test(`alias retry after ${state} never opens a second order`,async()=>{const f=fixture(),a=await f.reserve('a');await f.reserve('b');a.state=state;assert.equal((await f.reserve('b')).id,a.id);assert.equal(f.orders.length,1);});
test('unseen key after completion can intentionally create a new order',async()=>{const f=fixture(),a=await f.reserve('a');a.state='paid';assert.notEqual((await f.reserve('b')).id,a.id);assert.equal(f.orders.length,2);});
test('expired pending order cannot absorb new key, but old key still resolves',async()=>{const f=fixture(),a=await f.reserve('a');a.expired=true;assert.notEqual((await f.reserve('b')).id,a.id);assert.equal((await f.reserve('a')).id,a.id);});
test('original and alias keys reject plan changes even after payment',async()=>{const f=fixture(),a=await f.reserve('a');await f.reserve('b');a.state='paid';for(const k of ['a','b'])await assert.rejects(f.reserve(k,team),e=>e.status===409&&e.code==='request-conflict');assert.equal(f.orders.length,1);});
test('organization and buyer scopes keep identical keys isolated',async()=>{const f=fixture(),a=await f.reserve('a');await f.reserve('b');const b=await f.reserve('b',pro,'org-b'),c=await f.reserve('b',pro,'org-a','buyer-b');assert.equal(new Set([a.id,b.id,c.id]).size,3);});
test('cross-origin retry keeps the original checkout origin',async()=>{const f=fixture(),a=await f.reserve('a');const b=await f.reserve('b',pro,'org-a','buyer-a','https://second.example');assert.equal(b.origin,a.origin);});
test('schema creates tenant-bound alias FK and primary key idempotently (static)',()=>{assert.match(CLOUD_MIGRATION,/CREATE TABLE IF NOT EXISTS cargofit_cloud\.cf_order_request/);assert.match(CLOUD_MIGRATION,/PRIMARY KEY \(org_id,buyer_id,request_key\)/);assert.match(CLOUD_MIGRATION,/FOREIGN KEY \(org_id,buyer_id,order_id\) REFERENCES cargofit_cloud\.cf_order\(org_id,buyer_id,id\)/);});
