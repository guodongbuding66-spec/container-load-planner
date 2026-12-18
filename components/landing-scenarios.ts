// Playback for public synthetic orders. Generation and independent geometry checks run offline.
// Nothing on the public landing page imports or runs the packing engine.
import { PUBLIC_WORKBENCH_CASES } from "../lib/packing/industry-cases";
import snapshots from "../lib/packing/landing-snapshots.json";
export type DemoPlacement = {id:string;sku:string;color:string;dx:number;dy:number;dz:number;weight:number;orientation:string;x:number;y:number;z:number};
export const HERO_CASE_CONFIGS = [
  {id:"compact-grid-20gp",presetKey:"compact-grid",shortZh:"规则整柜",shortEn:"Carton grid",box:"20GP",labelZh:"20GP · 单箱型四层示例",labelEn:"20GP · Four-layer carton grid",purposeZh:"80 箱同规格纸箱，每箱 1170 × 580 × 480 mm、18 kg。沿柜长 5 箱、横向 4 箱、最多 4 层。",purposeEn:"80 identical 1170 × 580 × 480 mm cartons at 18 kg each. Five along, four across and up to four layers."},
  {id:"shed-kit-40hq",presetKey:"shed-kit",shortZh:"多箱套装",shortEn:"Carton kits",box:"40HQ",labelZh:"40HQ · 工具房双箱套装",labelEn:"40HQ · Two-carton shed kits",purposeZh:"一套两箱，30 套要配齐。对照两种箱规和各自的摆位。",purposeEn:"Two cartons make a kit. Inspect both carton types in this 30-kit example."},
  {id:"crate-pallet-20gp",presetKey:"pallet-crate",shortZh:"禁叠木箱",shortEn:"Floor-only crates",box:"20GP",labelZh:"20GP · 不可堆叠木箱直装",labelEn:"20GP · Non-stackable crates",purposeZh:"12 只已包好的木箱不能叠放。核对占用的地板面积和未装数量；这里没有二次打托。",purposeEn:"Twelve packed crates cannot stack. Check floor space and leftovers. No additional pallet build is applied."},
  {id:"loose-mixed-40hq",presetKey:"mixed-loose",shortZh:"多品混装",shortEn:"Mixed cartons",box:"40HQ",labelZh:"40HQ · 四种散箱混装",labelEn:"40HQ · Four carton types",purposeZh:"四种尺寸共 420 箱。在同一柜内看不同箱型怎样组合，再检查门端余量。",purposeEn:"See how four sizes share one container in this 420-carton order. Inspect the space left at the doors."},
] as const;
export const SOLVED_HERO_CASES = HERO_CASE_CONFIGS.map(config=>{
  const def=PUBLIC_WORKBENCH_CASES[config.presetKey], snapshot=snapshots[config.presetKey];
  const {length,width,height}=def.container;
  const dimsMm:[number,number,number]=[length,width,height];
  const caption=config.box+" · "+dimsMm.join(" × ")+" mm";
  const placements:DemoPlacement[]=snapshot.positions.map(([s,x,y,z],i)=>({...snapshot.styles[s],id:config.presetKey+"-"+i,x,y,z}));
  return {...config,appQuery:"/app?preset="+config.presetKey,containerZh:caption,containerEn:caption,dimsMm,
    geometryScreen:snapshot.geometryScreen,plan:{placements,metrics:snapshot.metrics,geometryValid:snapshot.geometryValid,container:def.container},products:def.products};
});
export type SolvedHeroCase = typeof SOLVED_HERO_CASES[number];
export type GpuView = {yaw:number;pitch:number;scale:number};
export const DEMO_DOOR_MAX_ANGLE=Math.PI*.62;
