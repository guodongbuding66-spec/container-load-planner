export const RENDER_QUALITY_KEY = "cargo-fit-render-quality";
export type RenderQualityMode = "auto" | "high" | "lite";
export type RenderQuality = Exclude<RenderQualityMode, "auto">;
export type EffectiveRenderQuality = {
  quality: RenderQuality;
  reason: "checking" | "no-webgl" | "context-lost" | "manual" | "device" | "frames" | "normal";
};
export type RenderDeviceSignals = {
  viewportWidth: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  coarsePointer?: boolean;
  saveData?: boolean;
};
export function parseRenderQualityMode(value: string | null | undefined): RenderQualityMode {
  return value === "high" || value === "lite" ? value : "auto";
}
export function devicePrefersLite({hardwareConcurrency, deviceMemoryGb, coarsePointer, viewportWidth, saveData}: RenderDeviceSignals) {
  const cpu = hardwareConcurrency && Number.isFinite(hardwareConcurrency) && hardwareConcurrency > 0 ? hardwareConcurrency : undefined;
  const memory = deviceMemoryGb && Number.isFinite(deviceMemoryGb) && deviceMemoryGb > 0 ? deviceMemoryGb : undefined;
  if (saveData || cpu !== undefined && cpu <= 4 || memory !== undefined && memory <= 4) return true;
  // Viewport alone is not graphics capability. Fast touch devices can start
  // high, and the same desktop in a narrow split window need not downgrade.
  return !!coarsePointer && viewportWidth > 0 && viewportWidth <= 720 &&
    (cpu === undefined || cpu < 8) && memory === undefined;
}
export function resolveRenderQuality(mode: RenderQualityMode, webgl: boolean | null, weakDevice: boolean, slowFrames: boolean, contextLost = false): EffectiveRenderQuality {
  if (contextLost) return {quality:"lite",reason:"context-lost"};
  if (webgl === false) return {quality:"lite",reason:"no-webgl"};
  if (webgl === null) return {quality:"lite",reason:"checking"};
  if (mode !== "auto") return {quality:mode,reason:"manual"};
  if (weakDevice) return {quality:"lite",reason:"device"};
  if (slowFrames) return {quality:"lite",reason:"frames"};
  return {quality:"high",reason:"normal"};
}
export type FrameQualitySample = {
  warmup: number;
  total: number;
  slow: number;
  slowWindows: number;
  severe: number;
  priorContinuous: boolean;
  shouldReduce: boolean;
};
export function initialFrameQualitySample(): FrameQualitySample {
  return {warmup:6,total:0,slow:0,slowWindows:0,severe:0,priorContinuous:false,shouldReduce:false};
}
export function sampleRenderFrame(state:FrameQualitySample, frameMs:number, continuouslyRequested:boolean):FrameQualitySample {
  if (state.shouldReduce) return state;
  if (!continuouslyRequested || !Number.isFinite(frameMs) || frameMs <= 0) {
    return {...state,total:0,slow:0,slowWindows:0,severe:0,priorContinuous:false};
  }
  // The interval ending at the first requested frame can include time
  // spent idle. Subsequent queued, visible frames include actual draw time,
  // even if the software renderer takes a full second per frame.
  if (!state.priorContinuous) {
    state={...state,priorContinuous:true};
    if(frameMs>=800)return state;
  }
  // Do not score shader warm-up, idle demand gaps, occluded tabs, or one hitch.
  if (state.warmup > 0) return {...state,warmup:state.warmup-1};
  const total=state.total+1, slow=state.slow+Number(frameMs>=42);
  const severe=frameMs>=90?state.severe+1:0;
  if (severe>=8) return {...state,shouldReduce:true};
  if (total<24) return {...state,total,slow,severe};
  const slowWindows=slow>=18?state.slowWindows+1:0;
  return {...state,warmup:0,total:0,slow:0,severe,slowWindows,shouldReduce:slowWindows>=2};
}
