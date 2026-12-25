import {describe,expect,it} from "vitest";
import {cameraPresets,projection,renderReview,type ReviewSolid} from "./review-projection";

const bin={length:600,width:200,height:200,doorHeight:190,doorWidth:180,clearance:10};
const unit:ReviewSolid={x:0,y:0,z:0,dx:90,dy:180,dz:80,unit:0,kind:"unit",color:"#78a079"};
function render(mode:keyof typeof cameraPresets,items:ReviewSolid[],focus=-1){
  const view=projection(bin,256,128,cameraPresets[mode]);
  const pixels=new Uint8ClampedArray(256*128*4);
  const hit=renderReview(pixels,256,128,view,items,10,focus,new Set());
  return (x:number,y:number,z:number)=>{
    const p=view.project(x,y,z);
    const k=Math.floor(p[1])*256+Math.floor(p[0]);
    return {id:hit[k],rgba:Array.from(pixels.slice(k*4,k*4+4))};
  };
}
describe("per-load 3D projection",()=>{
  it("picks the door-end solid over a deep one even if submitted first",()=>{
    const near={...unit,x:490,unit:1};
    for(const items of [[unit,near],[near,unit]]){
      expect(render("door",items)(600,100,40).id).toBe(1);
      expect(render("side",items)(55,190,40).id).toBe(0);
    }
  });
  it("picks the upper layer only while it is on board",()=>{
    const upper={...unit,z:80,unit:2};
    expect(render("top",[upper,unit],0)(55,100,160).id).toBe(2);
    expect(render("top",[unit])(55,100,80).id).toBe(0);
    expect(render("top",[unit])(180,100,80).id).toBe(-1);
  });
  it("applies the two horizontal clearances once, and highlights a selected unit",()=>{
    const a=render("top",[unit]),b=render("top",[unit],0);
    expect(a(4,100,80).id).toBe(-1);
    expect(a(96,100,80).id).toBe(0);
    expect(a(55,100,80).rgba).not.toEqual(b(55,100,80).rgba);
  });
  it("keeps the pick buffer in sync after orbiting",()=>{
    const p=render("three",[unit,{...unit,x:490,unit:4}]);
    expect(p(55,100,40).id).toBe(0);
    expect(p(545,100,40).id).toBe(4);
  });
});
