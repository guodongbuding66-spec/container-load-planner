import {usableCargoLength} from "./site-exclusions";
import {retainsLoadedRows} from "./set-utils";
import {doorLeft, uldProfile} from "./uld-profile";
import type {PreparedUnit} from "./palletize";
import type {PackingRequest, PlacedBox, ProductInput} from "./types";

type Stack = {units: ProductInput[]; height: number; kg: number; reserve: number; cartons: number; stop:number};
type Column = {stack: Stack; x: number; y: number; dx: number; dy: number; orientation: "LWH" | "WLH"};

// Each alternative moves complete prepared units. Only stack like footprints
// from the same specification, with a single full support and a common turn.
function buildStacks(products: ProductInput[], byId: Map<string, PreparedUnit>, ceiling: number, stops:Map<string,number>, combine=false) {
  const families = new Map<string, Stack[]>();
  // A tall or partly filled tail with no flat top can ride on a rated full
  // base but can never itself be used as support. Try bearing bases first.
  for (const p of [...products].sort((a, b) => Number(b.stackable) - Number(a.stackable) || b.height - a.height || b.weight - a.weight)) {
    if (!p.allowedOrientations?.length || p.height > ceiling) continue;
    const unit = byId.get(p.id)!;
    const stop=stops.get(p.id)!;
    const key = JSON.stringify([unit.specificationId, stop, p.length, p.width, p.allowedOrientations,
      combine ? null : [...new Set(unit.cargo.map(b => b.productId))].sort()]);
    const stacks = families.get(key) ?? [];
    families.set(key, stacks);
    // The load at the bottom includes every unit above it, including tare.
    let stack = !p.bottomOnly && stacks.find(s => s.height + p.height <= ceiling &&
      s.units.length < p.maxStackLayers && s.reserve >= p.weight && s.units.at(-1)!.stackable &&
      s.units.every((u,i)=>s.units.length-i<u.maxStackLayers));
    if (!stack) {
      stack = {units: [], height: 0, kg: 0, reserve: Infinity, cartons: 0,stop};
      stacks.push(stack);
    }
    stack.units.push(p);
    stack.height += p.height;
    stack.kg += p.weight;
    stack.reserve = Math.min(stack.reserve - p.weight, unit.topCapacity);
    stack.cartons += unit.cargo.length;
  }
  const density = (s: Stack) => s.cartons / (s.units[0].length * s.units[0].width);
  return [...families.values()].map(stacks => stacks.sort((a, b) => b.cartons - a.cartons))
    .sort((a, b) => b[0].stop-a[0].stop || density(b[0]) - density(a[0]));
}

// The search considers dense rows first. Leaving them all at the nose can
// produce a severe weight bias. Exchange whole rows, retaining each stack's
// footprint and bottom-to-top order. The final plan uses actual carton mass.
function balanceRows(columns: Column[], length: number) {
  const rows = [...new Set(columns.map(c => c.x))].map(x => {
    const members = columns.filter(c => c.x === x);
    return {members, stop:members[0].stack.stop, depth: Math.max(...members.map(c => c.dx)),
      width: Math.max(...members.map(c => c.y + c.dy)),
      weight: members.reduce((kg, c) => kg + c.stack.kg, 0),
      moment: members.reduce((n, c) => n + c.stack.kg * c.dx / 2, 0)};
  }).sort((a,b)=>b.stop-a.stop);
  const mass = rows.reduce((kg, r) => kg + r.weight, 0);
  const margin = (length - rows.reduce((mm, r) => mm + r.depth, 0)) / 2;
  function offset() {
    let x = margin, moment = 0;
    for (const row of rows) {
      moment += row.weight * x + row.moment;
      x += row.depth;
    }
    return mass ? moment / mass - length / 2 : 0;
  }
  let error = offset();
  for (let pass = 0; pass < 3; ++pass) {
    let changed = false;
    for (let i = 0; i < rows.length; ++i) {
      for (let j = i + 1; j < rows.length; ++j) {
        if(rows[i].stop!==rows[j].stop)continue;
        [rows[i], rows[j]] = [rows[j], rows[i]];
        const next = offset();
        if (Math.abs(next) < Math.abs(error)) {
          error = next;
          changed = true;
        } else [rows[i], rows[j]] = [rows[j], rows[i]];
      }
    }
    if (!changed) break;
  }
  let x = Math.max(0, Math.min(margin * 2, margin - error));
  return rows.map(row => {
    const result = {...row, x};
    x += row.depth;
    return result;
  });
}

function expandColumns(columns: Column[], left: number, width: number, length: number) {
  const result: PlacedBox[] = [];
  const rows=balanceRows(columns,length);
  // A row can be mirrored as a rigid block of columns without changing any
  // unit's orientation, support chain, door clearance or unload-stop order.
  const moments=rows.map(row=>row.members.reduce((acc,c)=>
    acc+c.stack.kg*(c.y+c.dy/2-row.width/2),0));
  const mass=rows.reduce((sum,row)=>sum+row.weight,0);
  let lateral=moments.reduce((a,b)=>a+b,0);
  const mirrored=new Set<number>();
  if(Math.abs(lateral)>mass*width*.05){
    for(const {i,m} of moments.map((m,i)=>({i,m})).sort((a,b)=>Math.abs(b.m)-Math.abs(a.m))){
      if(Math.abs(lateral-2*m)<Math.abs(lateral)){
        mirrored.add(i);
        lateral-=2*m;
      }
    }
  }
  for (const [r,row] of rows.entries()) for (const c of row.members) {
    const y = left + (width - row.width) / 2 + (mirrored.has(r)?row.width-c.y-c.dy:c.y);
    let z = 0;
    for (const [i, p] of c.stack.units.entries()) {
      result.push({id: p.id + "-0", productId: p.id, sku: p.sku, name: p.name, color: p.color,
        x: row.x, y, z, dx: c.dx, dy: c.dy, dz: p.height, orientation: c.orientation,
        weight: p.weight, layer: i + 1});
      z += p.height;
    }
  }
  return result;
}

/** Bounded rear-entry shelf search. The final independent validator and
 * load/unload simulation remain authoritative. Never replace specified
 * sequencing, priorities or manually prepared coordinates. */
export function* doorPalletRows(request: PackingRequest, units: ProductInput[],
  byId: Map<string, PreparedUnit>, baseline: PlacedBox[], needsBalance=false) {
  const {container, clearance, products, loadingRules} = request;
  if (container.loadingAccess !== "rear" || container.engineering || container.exclusions?.length ||
      uldProfile(container) || request.accessConfig?.maneuver || request.preparedPalletLayout ||
      request.searchPass !== undefined || request.floorPallets ||
      (loadingRules && (loadingRules.cargoOrder !== "auto" || !["auto", "deep-first"].includes(loadingRules.layout))) ||
      units.length > 200 || units.some(p => p.protectionGap) || products.some(p => p.autoQuantity ||
        p.priority !== products[0].priority || (p.mustLoad !== false) !== (products[0].mustLoad !== false))) return;

  const lineStops=new Map(products.map(p=>[p.id,p.orderLine?.stop??request.delivery?.[p.id]?.stop??0]));
  const stops=new Map<string,number>();
  for(const u of units){
    const values=new Set(byId.get(u.id)!.cargo.map(b=>lineStops.get(b.productId)??0));
    if(values.size!==1)return; // A prebuilt mixed-stop unit needs its own operational decision.
    stops.set(u.id,values.values().next().value!);
  }
  const distinctStops=new Set(stops.values());
  if(distinctStops.has(0)&&distinctStops.size>1)return;
  const routed=distinctStops.size>1;

  const length = usableCargoLength(container, clearance);
  const width = Math.min(container.width, container.doorWidth) - 2 * clearance;
  const height = Math.min(container.height, container.doorHeight) - clearance;
  const left = doorLeft(container);
  if (!baseline.length || baseline.some(b=>b.locked)) return;
  const obstructed = baseline.some(b => b.y < left || b.y + b.dy > left + width || b.z + b.dz > height);
  const lo = left - Math.min(...baseline.map(b => b.y));
  const hi = left + width - Math.max(...baseline.map(b => b.y + b.dy));
  const translatable=lo <= hi && baseline.every(b => b.z + b.dz <= height);
  if (translatable) {
    // Tail containers containing one narrow row are often left against a wall.
    // Translate the entire row, preserving orientation, support and load order.
    const kg = baseline.reduce((n,b)=>n+b.weight,0);
    const uniform=kg>0 && baseline.every(b=>b.z===0 && b.dx===baseline[0].dx && b.dy===baseline[0].dy);
    const shift = (axis:"x"|"y",span:number,edge:number)=>{
      const side=axis==="x"?"dx":"dy";
      const actual=baseline.reduce((n,b)=>n+(b[axis]+b[side]/2)*b.weight,0)/kg;
      const delta=edge+span/2-actual;
      if(!uniform || Math.abs(delta)<=span*.1)return axis==="y" ? Math.max(lo, Math.min(0, hi)) : 0;
      return Math.min(edge+span-Math.max(...baseline.map(b=>b[axis]+b[side])),
        Math.max(edge-Math.min(...baseline.map(b=>b[axis])),Math.round(delta)));
    };
    const x=shift("x",length,0),y=shift("y",width,left);
    if(x||y)yield baseline.map(b=>({...b,x:b.x+x,y:b.y+y}));
  }

  // Also search already-accessible partial loads. In particular, four turned
  // units may fit the same length in which a longitudinal layout stops at 3.
  if (!obstructed && !routed && !needsBalance && baseline.length===units.length)return;
  const original=buildStacks(units,byId,height,stops);
  const trials=[original];
  // Different products on separate intact decks can share a vertical column
  // when the lower deck offers full support. Keep the single-product option:
  // a mixed stack can violate a bearing limit or displace a required SKU.
  if(original.length>1 && units.some(p=>p.stackable) &&
     !products.some(p=>p.allowedAboveSkus!==undefined)){
    const combined=buildStacks(units,byId,height,stops,true);
    if(combined.length<original.length)trials.push(combined);
  }
  for(const families of trials){
    if (!families.length || families.length > 6) continue;
    const oldRows = baseline.flatMap(b => byId.get(b.productId)!.cargo);
    const covered = new Set(oldRows.map(b => b.productId));
    const used = families.map(() => 0), columns: Column[] = [];
    const visited = new Map<string, number>();
    let budget = 25_000, bestCount = oldRows.length, bestCoverage = covered.size;
    let best: Column[] | undefined;
    function visit(x: number, depth: number, y: number, first: number, kg: number, cartons: number) {
      if (--budget < 0 || columns.length > 40) return;
      const key = [depth, y, first, ...used].join(",");
      if ((visited.get(key) ?? Infinity) <= x) return;
      visited.set(key, x);
      if (cartons > bestCount || (cartons === bestCount &&
          ((!best&&(routed||needsBalance))||(best && bestCoverage < products.length)))) {
        const rows=columns.flatMap(c => c.stack.units.flatMap(p => byId.get(p.id)!.cargo));
        const ids = new Set(rows.map(b=>b.productId));
        if ((!best || cartons > bestCount || ids.size > bestCoverage) && [...covered].every(id => ids.has(id)) &&
            ((!translatable&&!routed) || retainsLoadedRows(rows,oldRows))) {
          best = columns.slice();
          bestCount = cartons;
          bestCoverage = ids.size;
        }
      }
      for (let i = first; i < families.length && budget > 0; ++i) {
        const stack = families[i][used[i]];
        if (!stack || kg + stack.kg > container.maxWeight) continue;
        // Each row belongs to one stop. Later stops go at the nose and
        // balancing may reorder rows only within the same delivery group.
        if(y>0 && columns.at(-1)!.stack.stop!==stack.stop)continue;
        const p = stack.units[0];
        for (const orientation of p.allowedOrientations ?? []) {
          if (orientation !== "LWH" && orientation !== "WLH") continue;
          const dx = orientation === "LWH" ? p.length : p.width;
          const dy = orientation === "LWH" ? p.width : p.length;
          if (x + dx > length || y + dy > width) continue;
          columns.push({stack, x, y, dx, dy, orientation});
          used[i]++;
          visit(x, Math.max(depth, dx), y + dy, i, kg + stack.kg, cartons + stack.cartons);
          used[i]--;
          columns.pop();
        }
      }
      if (depth && x + depth < length) visit(x + depth, 0, 0, 0, kg, cartons);
    }
    visit(0, 0, 0, 0, 0, 0);
    if(best)yield expandColumns(best, left, width, length);
  }
}
