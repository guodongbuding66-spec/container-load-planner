import type { ManifestRow, ManifestSheet } from "./business-manifest";

export type ManifestKitGroup = {
  key: string;
  name: string;
  rows: number[];
  parts: number;
  sets: number;
  /** Smallest block actually produced; blocks need not be equal in size. */
  quantum: number;
};

export type ManifestKitBlock = {
  key: string;
  sets: number;
  /** Physical units, never the number of cartons inside a pallet. */
  rows: { row: number; units: number }[];
};

export type ManifestKitGroups = {
  groups: ManifestKitGroup[];
  ungrouped: number[];
  conflicts: number[];
};

type Stock = { row: number; units: number; perUnit: number };
type Take = { sets: number; counts: number[] };
type Budget = { search: number; scans: number };

/**
 * Find an attainable number of cartons for a single part, starting at target.
 * Whole uniform pallets plus loose cartons usually need only one linear scan.
 * For mixed pallet sizes a bounded subset-sum search can find a smaller match.
 * The fallback always represents real stock, even when the budget is exhausted.
 */
function takeAtLeast(part: Stock[], target: number, budget: Budget): Take {
  let needed = target;
  let extra = -1;
  const counts = part.map(({ units, perUnit }, i) => {
    const used = Math.min(units, Math.floor(needed / perUnit));
    needed -= used * perUnit;
    if (used < units) extra = i;
    return used;
  });
  if (!needed) return { sets: target, counts };
  // All parts started equal and are debited by equal quantities. Any remainder
  // here is smaller than every still available unit, including the last one.
  if (extra < 0) throw new Error("manifest-kit-stock");
  counts[extra]++;
  const fallback = { sets: target - needed + part[extra].perUnit, counts };
  const limit = fallback.sets - 1;
  if (limit > 32768 || limit > budget.search ||
      new Set(part.filter(s => s.units).map(s => s.perUnit)).size < 2) return fallback;

  // Each chunk is used at most once. The split into powers of two bounds the
  // number of passes even for rows containing thousands of individual cartons.
  const sources: { index: number; units: number; amount: number }[] = [];
  const trace = new Int32Array(limit + 1);
  trace[0] = -1;
  budget.search -= limit;
  for (const [index, slot] of part.entries()) {
    let left = slot.units;
    for (let size = 1; left > 0; size *= 2) {
      const units = Math.min(size, left);
      left -= units;
      const amount = units * slot.perUnit;
      if (amount > limit) continue;
      if ((budget.search -= limit - amount + 1) < 0) return fallback;
      const id = sources.push({ index, units, amount });
      for (let sum = limit; sum >= amount; sum--) {
        if (!trace[sum] && trace[sum - amount]) trace[sum] = id;
      }
    }
  }
  for (let sets = target; sets <= limit; sets++) {
    if (!trace[sets]) continue;
    const exact = part.map(() => 0);
    for (let sum = sets; sum > 0;) {
      const source = sources[trace[sum] - 1];
      exact[source.index] += source.units;
      sum -= source.amount;
    }
    return { sets, counts: exact };
  }
  return fallback;
}

/** Move the target up to the next common attainable count. Spending all
 * remaining units is always feasible arithmetically; geometry is checked later. */
function partition(key: string, stock: Stock[][], sets: number, budget: Budget, start = 1) {
  const parts = stock.map(part => part.map(slot => ({...slot})));
  const blocks: ManifestKitBlock[] = [];
  for (const part of parts) part.sort((a,b) => b.perUnit - a.perUnit || a.row - b.row);
  let remaining = sets;
  while (remaining > 0) {
    let target = Math.max(blocks.length ? 1 : start, ...parts.map(part => part.find(s => s.units)!.perUnit));
    let picks: Take[];
    for (;;) {
      if (target === remaining || (budget.scans -= parts.length) < 0) {
        target = remaining;
        picks = parts.map(part => ({ sets: target, counts: part.map(s => s.units) }));
        break;
      }
      picks = parts.map(part => takeAtLeast(part, target, budget));
      const next = Math.max(...picks.map(p => p.sets));
      if (next === target) break;
      target = next;
    }
    const rows: ManifestKitBlock["rows"] = [];
    for (const [i, part] of parts.entries()) {
      for (const [j, slot] of part.entries()) {
        const units = picks[i].counts[j];
        if (!units) continue;
        slot.units -= units;
        rows.push({ row: slot.row, units });
      }
    }
    blocks.push({ key, sets: target, rows: rows.sort((a,b) => a.row - b.row) });
    remaining -= target;
  }
  return blocks;
}

// The first exact match can strand a large indivisible remainder. For small
// mixed stocks try a few larger first reservations. Keep the same number of
// independent groups (or more), and only reduce the largest required deck.
function balancedPartition(key:string,stock:Stock[][],sets:number,budget:Budget,
  alternatives:Budget,areas:Map<number,number>){
  let best=partition(key,stock,sets,budget);
  if(sets>256||best.length<2||stock.every(p=>new Set(p.map(s=>s.perUnit)).size===1))return best;
  const peak=(blocks:ManifestKitBlock[])=>Math.max(...blocks.map(b=>
    b.rows.reduce((n,r)=>n+r.units*areas.get(r.row)!,0)));
  let first=best[0].sets,area=peak(best),largest=Math.max(...best.map(b=>b.sets));
  for(let i=0;i<6&&first<largest&&alternatives.search>0&&alternatives.scans>0;i++){
    const option=partition(key,stock,sets,alternatives,first+1);
    first=option[0].sets;
    if(option.length<best.length)continue;
    const next=peak(option),max=Math.max(...option.map(b=>b.sets));
    if(next<area&&max<=largest){best=option;area=next;largest=max;}
  }
  return best;
}

function validStock(r: ManifestRow) {
  const quantity = r.product.quantity;
  return Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 10000 &&
    Number.isSafeInteger(r.pallets) && r.pallets >= 0 &&
    Number.isSafeInteger(r.cartons) && r.cartons > 0 && r.cartons <= 1000000 &&
    (r.pallets || r.cartons) === quantity && r.cartons % quantity === 0;
}

export function analyseKitStock(sheet: ManifestSheet) {
  const result: ManifestKitGroups = { groups: [], conflicts: [], ungrouped: [] };
  const blocks: ManifestKitBlock[] = [];
  const candidates = new Map<string, { name: string; rows: { source: ManifestRow; index: number; total: number }[] }>();
  const standalone = new Map<string,number[]>();
  const budget = { search: 2000000, scans: 50000 };
  const alternatives = { search: 150000, scans: 5000 };
  const areas = new Map(sheet.rows.map(r=>[r.row,r.product.length*r.product.width]));
  const counts = new Map<number, number>();
  for (const r of sheet.rows) counts.set(r.row, (counts.get(r.row) ?? 0) + 1);
  for (const source of sheet.rows) {
    const { product, row } = source;
    const name = product.name.trim().normalize("NFC");
    const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(source.part.trim());
    if (sheet.error || counts.get(row) !== 1 || !validStock(source)) {
      result.conflicts.push(row);
      continue;
    }
    const line = product.orderLine;
    const identity = JSON.stringify([name, line?.orderReference, line?.batch, line?.customer, line?.destination, line?.stop]);
    if (!match || source.uncertainPart || +match[1] > +match[2] || +match[2] < 2) {
      const unmarked=standalone.get(identity)??[];
      unmarked.push(row);
      standalone.set(identity,unmarked);
      continue;
    }
    // An empty title falls back to the SKU in the business-sheet reader.
    // A repeated SKU by itself cannot identify the intended parent product.
    if (!name || name === product.sku.trim().normalize("NFC") ||
        !Number.isSafeInteger(+match[2]) || +match[2] > sheet.rows.length) {
      result.conflicts.push(row);
      continue;
    }
    const candidate = candidates.get(identity) ?? { name, rows: [] };
    candidate.rows.push({ source, index: +match[1], total: +match[2] });
    candidates.set(identity, candidate);
  }
  // A malformed companion of a named multi-part kit cannot silently travel
  // as an independent loose item when the user requested whole kits.
  for (const [identity, rows] of standalone) {
    if (candidates.has(identity)) result.conflicts.push(...rows);
    else result.ungrouped.push(...rows);
  }
  for (const [identity, { name, rows }] of candidates) {
    const total = rows[0].total;
    const sourceRows = rows.map(r => r.source.row).sort((a,b) => a - b);
    const parts = new Map<number, Stock[]>();
    for (const { index, source } of rows) {
      const part = parts.get(index) ?? [];
      const units = source.product.quantity;
      part.push({ row: source.row, units, perUnit: source.cartons / units });
      parts.set(index, part);
    }
    // Check the sum for each component, not just the first pair of rows.
    const stock = [...parts.values()];
    const quantities = stock.map(part => part.reduce((n, s) => n + s.units * s.perUnit, 0));
    if (standalone.has(identity) || parts.size !== total || rows.some(r => r.total !== total) || new Set(quantities).size !== 1) {
      result.conflicts.push(...sourceRows);
      continue;
    }
    const key = "kit-" + sourceRows[0];
    const sets = quantities[0];
    const chunks = balancedPartition(key, stock, sets, budget, alternatives, areas);
    const quantum = Math.min(...chunks.map(b => b.sets));
    result.groups.push({ key, name, rows: sourceRows, parts: total, sets, quantum });
    blocks.push(...chunks);
  }
  result.conflicts = [...new Set(result.conflicts)].sort((a,b) => a - b);
  result.ungrouped.sort((a,b) => a - b);
  return { result, blocks };
}

export function buildKitGroups(sheet: ManifestSheet): ManifestKitGroups {
  return analyseKitStock(sheet).result;
}

/** Each block must be admitted or rolled back as a whole by the container solver. */
export function buildKitBlocks(sheet: ManifestSheet): ManifestKitBlock[] {
  return analyseKitStock(sheet).blocks;
}
