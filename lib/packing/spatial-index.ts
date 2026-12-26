type Extent = { length: number; width: number; height: number };
type Box = { x: number; y: number; z: number; dx: number; dy: number; dz: number };

// Three 17-bit integers fit exactly in JS numbers. Keep unusual out-of-range
// coordinates distinct as well, including tiny negative floating-point tails.
const stride = 2 ** 17;
function cellKey(x: number, y: number, z: number) {
  return x >= 0 && x < stride && y >= 0 && y < stride && z >= 0 && z < stride
    ? (x * stride + y) * stride + z : `${x}|${y}|${z}`;
}

/** Broad phase only. The caller still checks actual bodies, gaps and nesting.
 * Index entries are append-only until a rollback rebuilds the index.
 */
export class SpatialIndex {
  private readonly cells = new Map<number | string, number[]>();
  private readonly size: number;
  private readonly visited: number[] = [];
  private generation = 0;

  constructor(private readonly bounds: Extent, private readonly margin: number, private readonly epsilon: number) {
    this.size = Math.max(160, Math.min(bounds.width, bounds.height, bounds.length) / 9);
  }

  add(box: Box, index: number) {
    const size = this.size, eps = this.epsilon;
    const x0 = Math.floor(box.x / size), y0 = Math.floor(box.y / size), z0 = Math.floor(box.z / size);
    const x1 = Math.floor(Math.max(box.x, box.x + box.dx - eps) / size);
    const y1 = Math.floor(Math.max(box.y, box.y + box.dy - eps) / size);
    const z1 = Math.floor(Math.max(box.z, box.z + box.dz - eps) / size);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const key = cellKey(x, y, z);
          const list = this.cells.get(key);
          if (list) list.push(index);
          else this.cells.set(key, [index]);
        }
      }
    }
  }

  // Walk cells in the original X, Y, Z order to keep tie breaks and error
  // messages stable. A box may cross many cells. Test each index just once,
  // without allocating a Set of all possible neighbours for every trial.
  firstMatch(box: Box, matches: (index: number) => boolean): number {
    const { size, epsilon: eps, bounds, margin } = this;
    const a = Math.max(0, box.x - margin), b = Math.max(0, box.y - margin), c = Math.max(0, box.z - margin);
    const x0 = Math.floor(a / size), y0 = Math.floor(b / size), z0 = Math.floor(c / size);
    // Retain the previous clipped width and summation order at exact EPS boundaries.
    const x1 = Math.floor(Math.max(a, a + (Math.min(bounds.length, box.x + box.dx + margin) - a) - eps) / size);
    const y1 = Math.floor(Math.max(b, b + (Math.min(bounds.width, box.y + box.dy + margin) - b) - eps) / size);
    const z1 = Math.floor(Math.max(c, c + (Math.min(bounds.height, box.z + box.dz + margin) - c) - eps) / size);
    const generation = ++this.generation;
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const list = this.cells.get(cellKey(x, y, z));
          if (!list) continue;
          for (const index of list) {
            if (this.visited[index] === generation) continue;
            this.visited[index] = generation;
            if (matches(index)) return index;
          }
        }
      }
    }
    return -1;
  }
}
