import { getPracticalOrientations, inspectCargoFit } from "./engine";
import type { PackingRequest, PlacedBox } from "./types";

type Tile = { i: number; dx: number; dy: number; dz: number; label: string; layers: number };
type Block = { tile: Tile; nx: number; ny: number; count: number; y: number; z: number };
type Wall = { length: number; blocks: Block[]; fill: number };

const EPS = 1e-6;

/**
 * Bounded search over supported cross sections of a rectangular load.
 * Adjacent stacks may have different footprints. A second tier requires the
 * entire base grid to be present. Only the top tier can be shortened.
 * The caller must restore kit numbering and validate the complete candidate.
 */
export function kitWallSearch(request: PackingRequest) {
  const { products, container, clearance } = request;
  const { length, width, height, doorWidth, doorHeight } = inspectCargoFit(products[0], container, clearance).effective;
  const unitLength = products.map(p => p.length * p.width * p.height / (width * height));
  const tiles: Tile[] = products.flatMap((p, i) => getPracticalOrientations(p)
    .filter(o => o.dz === p.height && o.dy <= doorWidth && o.dz <= doorHeight && o.dx <= length && o.dy <= width)
    .map(o => ({ ...o, i, layers: Math.min(Math.floor(height / o.dz), p.maxStackLayers || Infinity) })));
  const walls: Wall[] = [];
  const block = (tile: Tile, ny: number, y = 0, nx = 1, layers = tile.layers, z = 0): Block =>
    ({ tile, nx, ny, count: nx * ny * layers, y, z });
  const add = (length: number, blocks: Block[]) => {
    const fill = blocks.reduce((n, b) => n + b.count * unitLength[b.tile.i], 0) / length;
    if (fill > 0.78 || blocks.length === 1) walls.push({ length, blocks, fill });
  };
  for (const a of tiles) {
    const across = Math.floor(width / a.dy);
    // Very small cartons are handled by the regular block solver.
    if (across > 12 || a.layers > 32 || tiles.length > 12) return;
    add(a.dx, [block(a, across)]);
    for (const b of tiles) {
      if (a.i === b.i) continue;
      for (let j = 1; j <= across; j++) {
        const y = j * a.dy;
        const k = Math.floor((width - y) / b.dy);
        if (k <= 0 || k > 12) continue;
        for (const c of tiles) {
          if (c.i === a.i || c.i === b.i) continue;
          for (let r = 1; r <= k; r++) {
            const start = y + r * b.dy;
            const q = Math.floor((width - start) / c.dy);
            if (q > 0) add(Math.max(a.dx, b.dx, c.dx), [block(a, j), block(b, r, y), block(c, q, start)]);
          }
        }
        add(Math.max(a.dx, b.dx), [block(a, j), block(b, k, y)]);
      }
      for (let m = 1; m <= 4 && m * a.dx <= length; m++) {
        const nx = Math.floor(m * a.dx / b.dx);
        const ny = Math.floor(across * a.dy / b.dy);
        if (!nx || !ny) continue;
        for (let j = 1; j < a.layers; j++) {
          const z = j * a.dz;
          const layers = Math.min(b.layers, Math.floor((height - z) / b.dz));
          if (layers) add(m * a.dx, [block(a, across, 0, m, j), block(b, ny, 0, nx, layers, z)]);
        }
      }
    }
  }
  walls.sort((a, b) => b.fill - a.fill);
  const choices = products.map((_, i) => walls.filter(w => w.blocks.some(b => b.tile.i === i)));
  if (walls.length > 5000) return;
  let budget = 25_000_000;
  return (quantities: number[]): PlacedBox[] | undefined => {
    const seen = new Map<string, number>();
    let nodes = 0;
    function search(left: number[], space: number, depth: number): Wall[] | undefined {
      if (++nodes > 6500 || depth > 25 || budget <= 0) return;
      const pivot = left.findIndex(q => q > 0);
      if (pivot < 0) return [];
      const key = left.join(",");
      if ((seen.get(key) ?? -1) >= space) return;
      seen.set(key, space);
      const needed = left.reduce((n, q, i) => n + q * unitLength[i], 0);
      if (needed > space + EPS) return;
      const candidates: { wall: Wall; density: number }[] = [];
      budget -= choices[pivot].length;
      for (const wall of choices[pivot]) {
        if (wall.length > space + EPS) continue;
        const [base, upper] = wall.blocks;
        if (upper?.z && left[base.tile.i] < base.count) continue;
        let saved = 0;
        for (const b of wall.blocks) {
          const q = left[b.tile.i];
          if (!q) { saved = 0; break; }
          saved += Math.min(q, b.count) * unitLength[b.tile.i];
        }
        if (saved && needed - saved <= space - wall.length + EPS) candidates.push({ wall, density: saved / wall.length });
      }
      candidates.sort((a, b) => b.density - a.density);
      for (const { wall } of candidates) {
        const next = left.slice();
        for (const b of wall.blocks) next[b.tile.i] = Math.max(0, next[b.tile.i] - b.count);
        const tail = search(next, space - wall.length, depth + 1);
        if (tail) return [wall, ...tail];
        if (nodes > 6500 || budget <= 0) break;
      }
    }
    const layout = search(quantities, length, 0);
    if (!layout) return;
    const boxes: PlacedBox[] = [];
    const used = products.map(() => 0);
    let x = 0;
    for (const wall of layout) {
      const wallWidth = Math.max(...wall.blocks.map(b => b.y + b.ny * b.tile.dy));
      for (const b of wall.blocks) {
        const { i, dx, dy, dz, label } = b.tile;
        const p = products[i];
        for (let n = 0; n < b.count && used[i] < quantities[i]; n++) {
          const layer = Math.floor(n / (b.nx * b.ny));
          boxes.push({
            id: p.id + "-" + (++used[i]), productId: p.id, sku: p.sku, name: p.name, color: p.color,
            x: x + (n % b.nx) * dx, y: (width - wallWidth) / 2 + b.y + (Math.floor(n / b.nx) % b.ny) * dy,
            z: b.z + layer * dz, dx, dy, dz, weight: p.weight, orientation: label, layer: layer + 1,
          });
        }
      }
      x += wall.length;
    }
    return boxes;
  };
}

/** Reorder independent floor sections without changing any support relationship. */
export function levelKitWalls(boxes: PlacedBox[]) {
  const sections: { start: number; end: number; top: number; boxes: PlacedBox[] }[] = [];
  for (const box of [...boxes].sort((a, b) => a.x - b.x)) {
    let section = sections.at(-1);
    if (!section || box.x >= section.end - EPS) {
      section = { start: box.x, end: box.x, top: 0, boxes: [] };
      sections.push(section);
    }
    section.boxes.push(box);
    section.end = Math.max(section.end, box.x + box.dx);
    section.top = Math.max(section.top, box.z + box.dz);
  }
  let offset = 0;
  return sections.sort((a, b) => b.top - a.top).flatMap(section => {
    const shift = offset - section.start;
    offset += section.end - section.start;
    return section.boxes.map(b => ({ ...b, x: b.x + shift }));
  });
}
