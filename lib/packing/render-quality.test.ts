import {describe,expect,it} from "vitest";
import {
  devicePrefersLite,initialFrameQualitySample,parseRenderQualityMode,resolveRenderQuality,sampleRenderFrame,
} from "./render-quality";

describe("render quality (no solver or cargo inputs)",()=>{
  it("parses persisted settings conservatively",()=>{
    expect([undefined,null,"old","auto","lite","high"].map(parseRenderQualityMode)).toEqual(["auto","auto","auto","auto","lite","high"]);
  });
  it("distinguishes small viewport from actual constrained devices",()=>{
    expect(devicePrefersLite({viewportWidth:360,hardwareConcurrency:12,deviceMemoryGb:8})).toBe(false);
    expect(devicePrefersLite({viewportWidth:390,hardwareConcurrency:8,coarsePointer:true})).toBe(false);
    expect(devicePrefersLite({viewportWidth:390,coarsePointer:true})).toBe(true);
    expect(devicePrefersLite({viewportWidth:1440,hardwareConcurrency:4})).toBe(true);
    expect(devicePrefersLite({viewportWidth:1440,deviceMemoryGb:4})).toBe(true);
    expect(devicePrefersLite({viewportWidth:1440,hardwareConcurrency:16,saveData:true})).toBe(true);
    expect(devicePrefersLite({viewportWidth:0,hardwareConcurrency:-1,deviceMemoryGb:NaN})).toBe(false);
  });
  it("respects manual quality, but reflects missing/lost WebGL honestly",()=>{
    expect(resolveRenderQuality("high",true,true,true)).toEqual({quality:"high",reason:"manual"});
    expect(resolveRenderQuality("lite",true,false,false)).toEqual({quality:"lite",reason:"manual"});
    expect(resolveRenderQuality("high",false,false,false)).toEqual({quality:"lite",reason:"no-webgl"});
    expect(resolveRenderQuality("high",null,false,false)).toEqual({quality:"lite",reason:"checking"});
    expect(resolveRenderQuality("high",true,false,false,true)).toEqual({quality:"lite",reason:"context-lost"});
  });
  it("chooses effective Auto support without coupling schedule or placements",()=>{
    expect(resolveRenderQuality("auto",true,false,false)).toEqual({quality:"high",reason:"normal"});
    expect(resolveRenderQuality("auto",true,true,false)).toEqual({quality:"lite",reason:"device"});
    expect(resolveRenderQuality("auto",true,false,true)).toEqual({quality:"lite",reason:"frames"});
  });
  it("ignores long idle gaps, isolated lag, shader warm-up and background frames",()=>{
    let state=initialFrameQualitySample();
    for(let n=0;n<100;n++){
      state=sampleRenderFrame(state,38,true);
      state=sampleRenderFrame(state,120,true);
      state=sampleRenderFrame(state,120,false);
      state=sampleRenderFrame(state,800,true);
    }
    expect(state.shouldReduce).toBe(false);
  });
  it("downgrades sustained very slow active 3D while ignoring idle gaps",()=>{
    let state=initialFrameQualitySample();
    for(let i=0;i<14;i++)state=sampleRenderFrame(state,360,true);
    expect(state.shouldReduce).toBe(true);
  });
  it("takes two sustained slow 24-frame windows, then does not oscillate",()=>{
    let state=initialFrameQualitySample();
    for(let n=0;n<53;n++)state=sampleRenderFrame(state,n%8<6?50:20,true);
    expect(state.shouldReduce).toBe(false);
    state=sampleRenderFrame(state,50,true);
    expect(state.shouldReduce).toBe(true);
    expect(sampleRenderFrame(state,12,true)).toBe(state);
  });
  it("never punishes an isolated burst and can recognize sustained severe stalls",()=>{
    let state=initialFrameQualitySample();
    for(let n=0;n<13;n++)state=sampleRenderFrame(state,92,true);
    expect(state.shouldReduce).toBe(false);
    state=sampleRenderFrame(state,17,true);
    expect(state.shouldReduce).toBe(false);
    for(let n=0;n<8;n++)state=sampleRenderFrame(state,92,true);
    expect(state.shouldReduce).toBe(true);
  });
});

describe("extreme foreground frame intervals",()=>{
  it("does not treat repeatedly queued 0.8–3.2s frames as idle",()=>{
    for(const sequence of [[800],[1200],[3200],[1200,690,820,720]]){
      let s=initialFrameQualitySample();
      for(let i=0;i<14;i++)s=sampleRenderFrame(s,sequence[i%sequence.length],true);
      expect(s.shouldReduce).toBe(false);
      expect(sampleRenderFrame(s,sequence[0],true).shouldReduce).toBe(true);
    }
  });
  it("ignores isolated post-idle intervals and allows manual High",()=>{
    for(const [ms,active] of [[1500,false],[NaN,true],[0,true]] as const){
      let s=initialFrameQualitySample();
      for(let k=0;k<10;k++){
        s=sampleRenderFrame(s,ms,active);
        s=sampleRenderFrame(s,1600,true);
        s=sampleRenderFrame(s,17,true);
      }
      expect(s.shouldReduce).toBe(false);
    }
    expect(resolveRenderQuality("high",true,false,true).quality).toBe("high");
  });
});

it("retains foreground continuity across quiet 24/48-frame windows",()=>{
  let s=initialFrameQualitySample();
  for(let i=0;i<6+48;i++)s=sampleRenderFrame(s,16,true);
  expect(s.total).toBe(0);
  expect(s.priorContinuous).toBe(true);
  expect(s.shouldReduce).toBe(false);
  for(let i=0;i<8;i++)s=sampleRenderFrame(s,1200,true);
  expect(s.shouldReduce).toBe(true);
});
