import {describe,expect,it,vi} from "vitest";
import {kraftTileLayout,paintKraftTile} from "./carton-pbr";
const image={naturalWidth:512,naturalHeight:512} as HTMLImageElement;
describe("bounded physical kraft tiling",()=>{
  it("preserves physical repeat and crops narrow terminal tiles without stretching",()=>{
    const drawImage=vi.fn(),ctx={canvas:{width:300,height:200},drawImage} as unknown as CanvasRenderingContext2D;
    paintKraftTile(ctx,image,1000,800);
    const layout=kraftTileLayout(300,200,1000,800)!;
    expect(layout.stepX).toBeCloseTo(126.6,8);
    expect(layout.stepY).toBeCloseTo(105.5,8);
    expect([layout.columns,layout.rows,layout.direct]).toEqual([3,2,true]);
    const calls=drawImage.mock.calls;
    expect(calls.length).toBe(6);
    expect(calls[0]).toEqual([image,0,0,512,512,0,0,126.6,105.5]);
    const corner=calls.at(-1)!;
    expect(corner[5]+corner[7]).toBeCloseTo(300,8);
    expect(corner[6]+corner[8]).toBeCloseTo(200,8);
    expect(corner[3]/512).toBeCloseTo(corner[7]/126.6,10);
    expect(corner[4]/512).toBeCloseTo(corner[8]/105.5,10);
  });
  it("can show the small physical portion of a tile on narrow cartons",()=>{
    const drawImage=vi.fn(),ctx={canvas:{width:50,height:300},drawImage} as unknown as CanvasRenderingContext2D;
    paintKraftTile(ctx,image,100,400);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(drawImage.mock.calls[0][3]).toBeCloseTo(512*100/422,8);
    expect(drawImage.mock.calls[0][4]).toBeCloseTo(512*400/422,8);
  });
  it("bounds extreme repeat writes logarithmically instead of one draw per tile",()=>{
    const drawImage=vi.fn(),scratchDraw=vi.fn();
    const tile={width:0,height:0,getContext:()=>({drawImage:scratchDraw})};
    vi.stubGlobal("document",{createElement:()=>tile});
    const ctx={canvas:{width:1024,height:256},drawImage} as unknown as CanvasRenderingContext2D;
    try{
      paintKraftTile(ctx,image,25_000_000,9_000_000);
      expect(kraftTileLayout(1024,256,25_000_000,9_000_000)?.direct).toBe(false);
      expect(scratchDraw.mock.calls.length).toBeLessThanOrEqual(19);
      expect(drawImage).toHaveBeenCalledExactlyOnceWith(tile,0,0);
      expect(tile.width).toBe(1024);expect(tile.height).toBe(256);
    }finally{vi.unstubAllGlobals();}
  });
  it("rejects invalid scales before paint",()=>{
    expect(kraftTileLayout(300,200,0,400)).toBeNull();
    expect(kraftTileLayout(300,200,NaN,400)).toBeNull();
    expect(kraftTileLayout(300,200,100,Infinity)).toBeNull();
  });
});
