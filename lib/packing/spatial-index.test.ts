import { describe, expect, it } from "vitest";
import { SpatialIndex } from "./spatial-index";

const bounds = { length: 12000, width: 2250, height: 2550 };
const eps = 0.0001;
const carton = { x: 0, y: 0, z: 0, dx: 250, dy: 250, dz: 250 };

describe("spatial broad phase", () => {
  it("preserves X/Y/Z traversal, visits each index once and stops at the first narrow-phase hit", () => {
    const grid = new SpatialIndex(bounds, 0, eps);
    grid.add({ ...carton, x: 250 }, 0);
    grid.add({ ...carton, y: 250 }, 1);
    grid.add({ ...carton, z: 250 }, 2);
    grid.add({ ...carton, dx: 500, dy: 500, dz: 500 }, 3);
    const candidate = { ...carton, dx: 1000, dy: 1000, dz: 1000 };
    const order: number[] = [];
    expect(grid.firstMatch(candidate, i => { order.push(i); return i === 1; })).toBe(1);
    expect(order).toEqual([3, 2, 1]);
    order.length = 0;
    expect(grid.firstMatch(candidate, i => { order.push(i); return false; })).toBe(-1);
    expect(order).toEqual([3, 2, 1, 0]);
  });

  it("accounts for protective spacing across exact cell boundaries and floating point tails", () => {
    const next = { ...carton, x: 250 };
    const hit = (margin: number, x: number) => {
      const grid = new SpatialIndex(bounds, margin, eps);
      grid.add({ ...carton, x: -eps / 2 }, 0);
      return grid.firstMatch({ ...next, x }, () => true);
    };
    expect(hit(0, 250)).toBe(-1);
    expect(hit(1, 250.5)).toBe(0);
    expect(hit(0, 249.99)).toBe(0);
    expect(hit(1, 251)).toBe(-1);
  });

  it("does not alias large cell coordinates with a different axis", () => {
    const far = (2 ** 17) * 160;
    const grid = new SpatialIndex({ length: 500, width: far + 160, height: 1000 }, 0, eps);
    const unit = { ...carton, dx: 160, dy: 160, dz: 160 };
    grid.add({ ...unit, y: far }, 0);
    grid.add({ ...unit, x: 160 }, 1);
    expect(grid.firstMatch({ ...unit, x: 160 }, () => true)).toBe(1);
    expect(grid.firstMatch({ ...unit, y: far }, () => true)).toBe(0);
  });

  it("never drops an overlapping pair compared to a full scan of mixed cartons with spacing", () => {
    let state = 32894;
    const sample = (n: number) => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) % n) / 10;
    const make = () => ({
      x: sample(90000), y: sample(14000), z: sample(18000),
      dx: 2 + sample(29000), dy: 2 + sample(8000), dz: 2 + sample(7000),
    });
    for (const margin of [0, 17.25]) {
      const grid = new SpatialIndex(bounds, margin, eps);
      const boxes = Array.from({ length: 256 }, make);
      boxes.forEach((b, i) => grid.add(b, i));
      for (let k = 0; k < 200; k++) {
        const a = make();
        const eligible = (b: typeof a) =>
          a.x + a.dx + margin > b.x + eps && b.x + b.dx + margin > a.x + eps &&
          a.y + a.dy + margin > b.y + eps && b.y + b.dy + margin > a.y + eps &&
          a.z + a.dz + margin > b.z + eps && b.z + b.dz + margin > a.z + eps;
        const matches: number[] = [];
        grid.firstMatch(a, i => { if (eligible(boxes[i])) matches.push(i); return false; });
        expect(matches.sort((i, j) => i - j)).toEqual(boxes.flatMap((b, i) => eligible(b) ? [i] : []));
      }
    }
  });
});
