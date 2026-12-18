import { describe, expect, it } from "vitest";
import { pack, packWithComparison } from "./engine";
import { reviewPlan } from "./plan-review";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./presets";
import { hasBlockingWallVoid, scanTransportGaps, TRANSPORT_GAP_REVIEW_MM, type TransportGap } from "./transport-gaps";
import type { PackingRequest } from "./types";

const box = (sku: string, x: number, y: number, z: number, dx: number, dy: number, dz: number) =>
  ({ id: sku, sku, x, y, z, dx, dy, dz });
const container = { length: 1800, width: 700 };

describe("transport gap screen", () => {
  it("combines only visible pieces of one face at the inclusive 90% cutoff",()=>{
    for(const width of [100,110]){
      const raw=[box("a",0,0,0,400,1000,100),box("block",400,450,0,1400,width,100)];
      for(const mirror of [false,true])for(const swap of [false,true]){
        const boxes=raw.map(b=>({...b,x:mirror?1800-b.x-b.dx:b.x})).map(b=>swap?
          {...b,x:b.y,y:b.x,dx:b.dy,dy:b.dx}:b);
        const c=swap?{length:1000,width:1800}:{length:1800,width:1000};
        const r=scanTransportGaps(boxes,c,0);
        expect(swap?r.wholeSideMm:r.wholeEndMm).toBe(0);
        expect(swap?r.broadSideMm:r.broadEndMm).toBe(width===100?1400:0);
        const parts=r.examples.filter(e=>e.axis===(swap?"y":"x")&&e.cartonId==="a");
        expect(parts).toHaveLength(2);
        for(const p of parts)expect(p.faceFraction).toBe((1000-width)/1000);
        expect(scanTransportGaps(boxes,{...c,loadingAccess:"open"},0)).toMatchObject({broadEndMm:0,broadSideMm:0});
      }
    }
  });
  it("does not pool opposite faces or count an overlapping shadow twice",()=>{
    const raw=[box("a",400,0,0,1000,700,100),box("l",0,0,0,400,700,11),
      box("r",1400,0,0,200,700,11),box("far",1600,0,0,200,700,11)];
    expect(scanTransportGaps(raw,container,0).broadEndMm).toBe(0);
    for(const b of raw.slice(1))b.dz=10;
    expect(scanTransportGaps(raw,container,0).broadEndMm).toBe(400);
  });
  it("sums only equally long uncovered end patches, independent of scan order",()=>{
    const boxes=[box("a",0,0,0,400,400,100),box("b",0,400,0,400,200,100),
      box("step",400,0,0,400,120,100)];
    for(const input of [boxes,[...boxes].reverse()]){
      expect(scanTransportGaps(input,container,0)).toMatchObject({
        largestEndMm:1400,longestEndAreaMm2:(400-120+200)*100
      });
      expect(scanTransportGaps(input,{...container,loadingAccess:"open"},0).longestEndAreaMm2).toBe(0);
    }
  });
  it("finds the lower gap even when another height has a continuous row", () => {
    const boxes = [
      box("near", 0, 0, 0, 500, 700, 400),
      box("far", 1000, 0, 0, 800, 700, 400),
      box("above", 0, 0, 400, 1800, 700, 250),
    ];
    const result = scanTransportGaps(boxes, container, 0);
    expect(result).toMatchObject({ complete: true, largestInternalMm: 500, affectedCartons: 2 });
    expect(result.examples[0]).toMatchObject({ kind: "between-cargo", x: 500, y: 0, z: 0, dx: 500, dy: 700, dz: 400 });
  });

  it("subtracts actual contact and does not count the occluded part of a face", () => {
    const result = scanTransportGaps([
      box("near", 0, 0, 0, 500, 700, 400),
      box("contact", 500, 0, 0, 600, 350, 400),
      box("far", 1100, 0, 0, 700, 700, 400),
    ], container, 0);
    expect(result.internalExposedAreaMm2).toBe(350 * 400);
    expect(result.examples[0]).toMatchObject({ x: 500, y: 350, dx: 600, dy: 350, sku: "near", neighborSku: "far", clearTravelMm: 0 });
    expect(result.largestClearTravelMm).toBe(0);
  });

  it("checks whole-carton travel in both directions, including a narrow carton across an open strip", () => {
    const result = scanTransportGaps([
      box("near-wide", 0, 0, 0, 400, 600, 400),
      box("contact", 400, 0, 0, 100, 400, 400),
      box("far-narrow", 1000, 400, 0, 400, 200, 400),
    ], container, 0);
    expect(result).toMatchObject({ largestInternalMm: 600, largestClearTravelMm: 600, internalExposedAreaMm2: 200 * 400 });
    expect(result.examples[0]).toMatchObject({ sku: "near-wide", neighborSku: "far-narrow", clearTravelMm: 0 });
  });

  it("checks width and physical walls and leaves open decks without a fictitious boundary", () => {
    const boxes = [box("left", 0, 0, 0, 600, 150, 400), box("right", 0, 350, 0, 600, 150, 400)];
    const result = scanTransportGaps(boxes, container, 20);
    expect(result).toMatchObject({ largestInternalMm: 200, largestSideMm: 180, largestEndMm: 1180 });
    expect(result.examples[0]).toMatchObject({ axis: "y", distanceMm: 200 });
    expect(scanTransportGaps(boxes, { ...container, loadingAccess: "open" }, 20))
      .toMatchObject({ largestInternalMm: 200, largestSideMm: 0, largestEndMm: 0 });
  });

  it("separates physical floor-face clearance from a longer narrow strip and upper voids",()=>{
    const boxes=[box("wide",0,0,0,800,660,200),box("short",800,0,0,980,600,200),
      box("top",0,0,200,350,200,100)];
    const report=scanTransportGaps(boxes,container,10);
    expect(report).toMatchObject({floorSideMm:90,floorEndMm:10,largestSideMm:490,largestEndMm:1440,largestInternalMm:0});
    expect(report.examples).toContainEqual(expect.objectContaining({distanceMm:90,sku:"short",kind:"side-wall"}));
    expect(scanTransportGaps(boxes,{...container,loadingAccess:"open"},10))
      .toMatchObject({closedWalls:false,floorSideMm:0,floorEndMm:0,examples:[]});
  });

  it("preserves small first-contact distances and both box identifiers",()=>{
    const result=scanTransportGaps([box("a",0,0,0,800,700,100),box("b",840,0,0,960,700,100)],container,0);
    expect(result).toMatchObject({largestInternalMm:40,largestClearTravelMm:40});
    expect(result.examples[0]).toMatchObject({cartonId:"a",neighborId:"b",distanceMm:40});
  });

  it("chooses a tighter practical mixed plan while retaining every order line and the independent dense plan", () => {
    const specs = [[1400, 750, 350, 22], [1500, 550, 150, 34], [1500, 550, 350, 26]];
    const products = SAMPLE_PRODUCTS.map((p, index) => {
      const [length, width, height, quantity] = specs[index];
      return { ...p, rotationPolicy: "upright" as const, length, width, height, quantity };
    });
    const request: PackingRequest = { container: { ...CONTAINER_PRESETS[2], length: 5900 }, products, mode: "mixed", strategy: "practical", clearance: 0, practicalTargetUtilization: 0.88 };
    const result = packWithComparison(request);
    expect(result.validation.valid).toBe(true);
    expect(result.summaries.map(row => row.loaded)).toEqual(specs.map(row => row[3]));
    expect(result.metrics.volumeUtilization).toBeLessThanOrEqual(0.88);
    const review = reviewPlan(result, products);
    expect(review.transportGaps?.largestInternalMm).toBeLessThanOrEqual(300);
    expect(review.transportGaps?.largestInternalMm).toBeGreaterThanOrEqual(TRANSPORT_GAP_REVIEW_MM);
    expect(review.checks.find(check => check.id === "securing")).toMatchObject({state:"fail",model:"blocking-internal-cargo-gap"});
    const dense = pack({ ...request, strategy: "maximum" });
    expect(result.strategyPlans?.maximum?.placements).toEqual(dense.placements);
  });
});

it("sums each uncovered side patch once, including 150 mm but excluding exactly 1 m from the wide subset",()=>{
  const c={width:1350,length:400};
  const a=box("A",0,150,0,400,200,100);
  const b=box("B",0,350,0,100,100,100);
  expect(scanTransportGaps([a],c,0)).toMatchObject({reviewSideAreaMm2:80000,wideSideAreaMm2:0});
  expect(scanTransportGaps([a,b],{...c,width:1351},0)).toMatchObject({reviewSideAreaMm2:80000,wideSideAreaMm2:30000});
  expect(scanTransportGaps([a,b],{...c,loadingAccess:"open"},0)).toMatchObject({reviewSideAreaMm2:0,wideSideAreaMm2:0});
});

it("an upper slit never stands in for the entire carton face, in either direction",()=>{
  const boxes=[box("tall",0,0,0,500,700,400),box("step",500,0,0,600,700,370),
    box("cap",500,0,370,200,300,30)];
  for(const mirror of [false,true]){
    const rows=mirror?boxes.map(b=>({...b,x:container.length-b.x-b.dx})).reverse():boxes;
    const report=scanTransportGaps(rows,container,0);
    expect(report).toMatchObject({complete:true,largestEndMm:1300,wholeEndMm:1100,floorEndMm:700});
    expect(report.examples).toContainEqual(expect.objectContaining({sku:"cap",kind:"container-end",wholeFace:true,distanceMm:1100}));
    expect(report.examples).toContainEqual(expect.objectContaining({sku:"tall",dz:30,wholeFace:false,distanceMm:1300}));
    expect(scanTransportGaps(rows,{...container,loadingAccess:"open"},0)).toMatchObject({wholeEndMm:0,wholeSideMm:0});
  }
});
it("keeps a selectable full face when many local strips exceed the sample budget",()=>{
  const boxes=Array.from({length:26},(_,i)=>box("b"+i,0,0,100*i,500,700,100));
  boxes.push(box("shield",500,0,0,1200,699,2600));
  const g=scanTransportGaps(boxes,container,0);
  expect(g.examples).toHaveLength(16);
  expect(g).toMatchObject({wholeEndMm:100,largestEndMm:1300});
  expect(g.examples.some(e=>e.wholeFace&&e.distanceMm===100&&e.sku==="shield")).toBe(true);
});

it.each([70,99,100,101])("retains exact large wall-gap geometry when a blocker covers %i mm of a face", (coveredWidth) => {
  // Keep the rest of the fixture tight enough to isolate the aperture.
  const part = [box("face",0,0,0,400,1000,1000),box("occluder",500,0,0,500,coveredWidth,1000)];
  for(const side of [false,true]){
    const boxes=side?part.map(b=>({...b,x:b.y,y:b.x,dx:b.dy,dy:b.dx})):part;
    const wall=side?"side-wall":"container-end";
    const patches:TransportGap[]=[];
    const report=scanTransportGaps(boxes,{length:1000,width:1000},0,{onGap:p=>{
      if(p.sku==="face"&&p.kind===wall)patches.push(p);
    }});
    expect(report.complete).toBe(true);
    expect(report.largestInternalMm).toBe(100);
    expect(side?report.broadSideMm:report.broadEndMm).toBe(coveredWidth<=100?600:0);
    expect(side?report.openPatchSideMm:report.openPatchEndMm).toBe(600);
    expect(hasBlockingWallVoid(report)).toBe(true);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({
      kind:wall,distanceMm:600,faceFraction:(1000-coveredWidth)/1000,wholeFace:false,z:0,dz:1000,
      ...(side?{x:coveredWidth,y:400,dx:1000-coveredWidth,dy:600}:{x:400,y:coveredWidth,dx:600,dy:1000-coveredWidth}),
    });
    expect((side?patches[0].dx:patches[0].dy)*patches[0].dz).toBe((1000-coveredWidth)*1000);
    expect(report.examples).toContainEqual(patches[0]);
  }
});

it("does not treat two independent narrow slits as one large clear wall opening",()=>{
  const b=[box("face",0,0,0,400,1000,1000),box("fill",410,250,0,590,500,1000)];
  const r=scanTransportGaps(b,{length:1000,width:1000},0);
  expect(r).toMatchObject({largestEndMm:600,broadEndMm:0,openPatchEndMm:0,floorEndMm:0,largestInternalMm:10});
  expect(hasBlockingWallVoid(r)).toBe(false);
});

it("finds a continuous large opening split into three tiles by subtraction, on both mirrored axes",()=>{
  const rows=[box("face",0,0,0,400,700,1000),box("block",410,250,0,590,200,600)];
  for(const mirror of [false,true])for(const swap of [false,true]){
    const along=rows.map(b=>({...b,x:mirror?1000-b.x-b.dx:b.x}));
    const input=swap?along.map(b=>({...b,x:b.y,y:b.x,dx:b.dy,dy:b.dx})):along;
    const c=swap?{length:700,width:1000}:{length:1000,width:700};
    const seen:TransportGap[]=[];
    const r=scanTransportGaps(input,c,0,{onGap:g=>seen.push(g)});
    expect(r).toMatchObject({complete:true,largestInternalMm:10,broadEndMm:swap?250:0,broadSideMm:swap?0:250});
    expect(swap?r.openPatchSideMm:r.openPatchEndMm).toBe(600);
    expect(hasBlockingWallVoid(r)).toBe(true);
    const witness=r.examples.find(g=>g.apertureWitness);
    expect(witness).toMatchObject({axis:swap?"y":"x",distanceMm:600,z:600,dz:400,dx:swap?700:600,dy:swap?600:700});
    expect(seen.some(g=>g.apertureWitness)).toBe(false);
  }
});

it("finds one continuous clear wall band across adjoining cartons, without widening it into false space",()=>{
  const rows=[box("a",0,0,0,400,225,1000),box("b",0,225,0,420,225,1000),box("lower",430,0,0,570,450,600)];
  for(const mirror of [false,true])for(const swap of [false,true]){
    const along=rows.map(b=>({...b,x:mirror?1000-b.x-b.dx:b.x}));
    const input=swap?along.map(b=>({...b,x:b.y,y:b.x,dx:b.dy,dy:b.dx})):along;
    const c=swap?{length:450,width:1000}:{length:1000,width:450};
    const r=scanTransportGaps(input,c,0);
    expect(r).toMatchObject({complete:true,largestInternalMm:30,broadEndMm:0,broadSideMm:0});
    expect(swap?r.openPatchSideMm:r.openPatchEndMm).toBe(580);
    expect(hasBlockingWallVoid(r)).toBe(true);
    expect(r.examples.find(g=>g.apertureWitness)).toMatchObject({axis:swap?"y":"x",distanceMm:580,
      x:swap?0:(mirror?0:420),y:swap?(mirror?0:420):0,z:600,dz:400,dx:swap?450:580,dy:swap?580:450});
  }
});

it("marks an oversized finite-budget scan as incomplete, never as a zero-gap result",()=>{
  const rows=Array.from({length:1601},(_,i)=>box("cargo"+i,i,0,0,1,1,1));
  expect(scanTransportGaps(rows,{length:1601,width:1},0)).toMatchObject({complete:false,incompleteReason:"scan-budget"});
});
