import type { ContainerSpec, PalletBuildOptions, ProductInput } from "./types";
import { ORIENTATION_CODES } from "./loading-rules";
import { CONTAINER_PRESETS } from "./presets";
import { DEFAULT_PALLET_BUILD } from "./loading-workflow";
export type IndustryCase = { id: string; industry: string; title: string; titleEn: string; challenge: string[]; provenance: "public-manifest" | "synthetic"; source: string; notes: string; notesEn: string; container: ContainerSpec; products: ProductInput[]; suggestedContainers?: number };
const colors = ["#2f7f89", "#c66a3d", "#d5a72f", "#6b72a9", "#609d62"];
const row = (sku: string, name: string, l: number, w: number, h: number, weight: number, quantity: number, extras: Partial<ProductInput> = {}): ProductInput => ({ id: `case-${sku}`, sku, name, length: l, width: w, height: h, weight, quantity, priority: 50, rotationPolicy: "upright", stackable: true, maxStackLayers: 0, mustLoad: true, color: colors[sku.length % colors.length], ...extras });
const space = (id: string, name: string, l: number, w: number, h: number, maxWeight: number): ContainerSpec => ({ id, name, category: "container", length: l, width: w, height: h, doorWidth: w, doorHeight: h, maxWeight, specificationNote: "案例来源未给出门洞，暂按矩形净空设置；实际使用请核对设备门洞。" });
const upright = { allowedOrientations: ["LWH", "WLH"] as ProductInput["allowedOrientations"] };

const case40hq = CONTAINER_PRESETS.find(preset => preset.id === "40hq")!;
const case20gp = CONTAINER_PRESETS.find(preset => preset.id === "20gp")!;
export type PublicWorkbenchCase = Pick<IndustryCase, "container" | "products"> & {onePallet?: PalletBuildOptions};

export const PUBLIC_WORKBENCH_CASES: Record<string, PublicWorkbenchCase> = {
  // This order actually builds a single timber-block pallet; it is never
  // substituted into the separate loose floor-loaded carton-kit demo.
  "wood-block-demo": {
    container: case20gp,
    products: [row("PALLET-SAMPLE", "Synthetic wood-block pallet cartons",600,400,230,10,8,{
      allowedOrientations:["LWH"],maxStackLayers:2,minimumSupportRatio:1,
    })],
    onePallet: {...DEFAULT_PALLET_BUILD, maxPallets:1, config:{...DEFAULT_PALLET_BUILD.config,maxCargoHeight:460}},
  },
  // Synthetic, reproducible grid: 5 lengthwise × 4 crosswise × 4 layers.
  // Not a customer manifest, measured packaging rating, or securing sign-off.
  "compact-grid": {
    container: case20gp,
    products: [row("GRID-01","Synthetic standard carton",1170,580,480,18,80,{
      allowedOrientations:["LWH"],maxStackLayers:4,minimumSupportRatio:1,color:"#ba7948",
    })],
  },
  "shed-kit": {
    container: case40hq,
    products: [
      row("SHED-A", "Tool shed carton A", 1850, 720, 140, 42.5, 30, { setCode: "SHED", unitsPerSet: 1 }),
      row("SHED-B", "Tool shed carton B", 1780, 680, 120, 36, 30, { setCode: "SHED", unitsPerSet: 1 }),
    ],
  },
  "pallet-crate": {
    container: case20gp,
    products: [row("CRATE-01", "Prepacked crate", 2260, 680, 534, 225, 12, { cargoType: "crate", stackable: false })],
  },
  "mixed-loose": {
    container: case40hq,
    products: [
      row("MIX-01", "Standard export carton A", 600, 400, 380, 14.5, 110),
      row("MIX-02", "Medium appliance carton B", 520, 420, 460, 18.2, 95),
      row("MIX-03", "Flat pack carton C", 960, 480, 220, 16.0, 105),
      row("MIX-04", "Compact accessory carton D", 400, 320, 280, 8.8, 110),
    ],
  },
  "mixed-tail": {
    container: { ...case40hq, exclusions: [{ id: "demo-door", name: "Door keep-clear", kind: "reserved", x: case40hq.length - 300, y: 0, z: 0, dx: 300, dy: case40hq.width, dz: case40hq.height }] },
    products: [
      row("TAIL-A", "Tall carton", 790, 510, 1210, 32, 8),
      row("TAIL-B", "Accessory carton", 740, 530, 300, 12, 22),
      row("TAIL-C", "Flat carton", 1180, 520, 180, 20, 18),
      row("TAIL-D", "Frame", 2020, 400, 290, 25, 14, { stackable: false }),
      row("TAIL-E", "Filler carton", 420, 350, 290, 9, 50),
    ],
  },
};
export const INDUSTRY_CASES: IndustryCase[] = [
  { id: "electronics", industry: "家电电子", title: "电视与显示器 · 严格直立", titleEn: "TVs and monitors · upright only", challenge: ["严格朝向"], provenance: "public-manifest", source: "https://max-cube.com/en/solutions/appliance-load-planning/", notes: "使用公开 15 行清单。逐行数量合计为 1,360，与来源摘要的 1,365 有出入；以清单为准。不预置竞品的装载结果，也不作为实装校准样本。", notesEn: "Uses the published 15-row manifest. Rows total 1,360, while the source summary says 1,365. Manifest values are used. Competitor results are not preloaded or used for calibration.", container: space("custom-case-tv", "案例 40HQ / Case 40HQ", 12200, 2500, 2650, 26480), products: (
    [[1060,140,650,11.5,120],[1240,150,760,14.2,100],[1360,152,840,17.8,110],[1580,158,960,23.5,90],[1600,155,975,24.8,80],[1830,158,1158,27.3,65],[980,145,520,9.8,130],[757,120,465,6.2,140],[760,115,470,5.8,150],[880,135,540,8.4,95],[800,125,500,5.2,75],[1320,148,480,16.5,60],[1080,138,660,12,55],[960,130,580,8.8,50],[757,94,465,4.3,40]]
  ).map(([l,w,h,kg,n], i) => row(`TV-${String(i+1).padStart(2,"0")}`, `Display carton ${i+1}`, l,w,h,kg,n,{...upright,allowedAboveSkus:[`TV-${String(i+1).padStart(2,"0")}`]})) },
  { id: "machinery", industry: "重型机械", title: "10.7 米主梁与机械部件", titleEn: "10.7 m beams and machinery components", challenge: ["超长货物", "禁止上压"], provenance: "public-manifest", source: "https://max-cube.com/en/solutions/heavy-machinery-load-planning/", notes: "公开 11 行清单合计 36 件、33,530 kg；来源摘要约 20.5 t 与逐行重量不一致，按逐行重量计算。门洞与包装承重需另行确认。", notesEn: "The 11 published rows total 36 items and 33,530 kg, conflicting with the source's approximate 20.5 t summary. Individual row weights are used. Verify doorway and packaging capacities.", container: space("custom-case-hm", "案例 40HQ / Case 40HQ",12030,2350,2690,26500), products: [
    row("HM-01","Main beam 1",10700,1200,1450,5200,1,{allowedOrientations:["LWH"]}), row("HM-02","Main beam 2",10700,1200,1450,5200,1,{allowedOrientations:["LWH"]}), row("HM-03","Leg",6200,850,900,1850,2,upright), row("HM-04","End crossbeam",4100,700,800,1120,2,upright), row("HM-05","Lower crossbeam",3800,650,750,980,2,upright), row("HM-06","Hoist",1850,1100,1150,1350,2,{...upright,bottomOnly:true}), row("HM-07","Trolley",2100,950,850,1050,4,upright), row("HM-08","Platform",3200,1050,400,420,4,upright), row("HM-09","Rail sections",5500,350,250,380,6,{allowedOrientations:[...ORIENTATION_CODES]}), row("HM-10","Control cabinet",1400,800,1600,320,11,{...upright,stackable:false}), row("HM-11","Cable reel envelope",1800,1400,1800,850,1,{...upright,cargoType:"roll"}),
  ] },
  { id: "energy", industry: "储能设备", title: "45 件托盘与木箱混装", titleEn: "45 mixed pallets and crates", challenge: ["托盘混装", "禁止上压"], provenance: "synthetic", source: "https://max-cube.com/en/solutions/energy-storage-mixed-loading/", notes: "来源仅公布尺寸与重量区间；下面是区间内构造的示例值，不是真实逐件清单，也不用于算法校准。", notesEn: "The source publishes ranges only. Values below are constructed examples within those ranges, not real item records or calibration data.", container: space("custom-case-energy", "案例 40GP / Case 40GP",12030,2350,2390,26500), products: [row("EN-A","Battery pallet",1270,1050,850,500,18,{...upright,cargoType:"pallet",palletBaseHeight:144,maxStackLayers:2,minimumSupportRatio:1}),row("EN-B","PCS pallet",1150,950,975,370,10,{...upright,cargoType:"pallet",palletBaseHeight:144,minimumSupportRatio:1}),row("EN-C","BMS pallet",805,680,520,115,5,{...upright,cargoType:"pallet",palletBaseHeight:144}),row("EN-D","Auxiliary crate",1270,950,1400,580,7,{...upright,cargoType:"crate"}),row("EN-E","Battery cabinet",1270,1060,2150,850,5,{...upright,cargoType:"crate",stackable:false,bottomOnly:true})] },
  { id: "wind", industry: "风电设备", title: "50 件禁止堆叠木箱 · 多柜", titleEn: "50 floor-only crates · multi-container", challenge: ["禁止上压", "多柜运输"], provenance: "synthetic", source: "https://max-cube.com/en/solutions/wind-power-equipment-loading/", notes: "按公开尺寸区间构造 50 件示例；不能据此复现来源的 5 柜实装结果。请在整单多柜分配中重新计算。", notesEn: "Constructed 50-item example based on published dimension ranges. It cannot reproduce the source's five-container field result. Recalculate with fleet planning.", container: space("custom-case-wind", "案例 40HQ / Case 40HQ",12030,2350,2700,26500), suggestedContainers: 5, products: Array.from({length:50},(_,i)=>row(`WD-${String(i+1).padStart(3,"0")}`,"Floor-only equipment crate",1260+(i*173)%2401,850+(i*31)%501,1070+(i*83)%1251,200+(i*19)%401,1,{...upright,cargoType:"crate",stackable:false,bottomOnly:true})) },
  { id: "furniture", industry: "办公家具", title: "3.82 米桌板与家具配件", titleEn: "3.82 m tabletops and furniture parts", challenge: ["超长货物", "严格朝向"], provenance: "public-manifest", source: "https://max-cube.com/en/solutions/office-furniture-mixed-loading/", notes: "公开 6 行清单共 613 箱。桌板最长边为原始宽，必须允许旋转才可沿柜长装入；装载数量由本项目重新计算。", notesEn: "Six published manifest rows total 613 cartons. The longest tabletop dimension is its original width, so rotation must be allowed. This app recomputes the loading result.", container: space("custom-case-furniture", "案例 40GP / Case 40GP",12030,2350,2390,26700), products: [row("CT-TOP-380","Tabletop A",560,3820,215,13.14,44,{allowedOrientations:[...ORIENTATION_CODES]}),row("CAB-M3-STEEL","Cabinet carton",708,570,241,13.67,180,{allowedOrientations:[...ORIENTATION_CODES]}),row("CHR-SEAT-ERG","Chair seat",430,373,197,7.49,300,{allowedOrientations:[...ORIENTATION_CODES]}),row("LEG-ALUM-X4","Leg set",395,328,134,3,34,upright),row("CBOX-MNG-01","Accessories",435,348,152,.5,11,{allowedOrientations:[...ORIENTATION_CODES]}),row("CT-TOP-600","Tabletop B",560,3820,215,13.14,44,{allowedOrientations:[...ORIENTATION_CODES]})] },
];
