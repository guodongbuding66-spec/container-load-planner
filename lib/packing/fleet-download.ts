import {displayDemoField,displayExample} from "./display-examples";
import {localizedDownloadReplacer} from "./download-labels";
import {decodeLocalizedWorkspace,demoProducts} from "./workspace-labels";
import {translateDiagnostic,type UiLanguage} from "./translate-ui";
import {fleetChargeText,fleetPackageName} from "./fleet-readable";
import type {FleetBackup} from "./fleet-file";

// Stable numeric keys for engine-authored strings. Append only. Unrecognised or
// customer-authored strings stay intact. Never deserialize arbitrary field paths.
const messages = [
 "订单已全部分配",
 "已达到柜数上限",
 "剩余货物未找到完整可行方案，请核对包装库存、柜型、尺寸和套装 / No complete feasible load found; check shared stock, vehicle, dimensions and kits",
 "正在分配后续柜",
 "尾柜已复核，仍有余货",
 "执行顺序已按柜内到箱门重排：同一纵深区域先下后上，任何上层箱均晚于其直接承托箱装入。",
 "货物打托与整托坐标已通过独立校验",
 "多种包装按列表顺序和适用 SKU 尝试；每种可用数量独立限制，不推定全局最少包装数。",
 "已启用自定义布局、朝向或承托规则，独立校验使用相同约束。",
 "已达到托盘或箱位搜索上限，未完成订单仍保留",
 "已按自定义承托比例计算；承重能力仍需按包装参数核验。",
 "当前重心位于柜长 {0}%、柜宽 {1}%，建议结合现场装载顺序复核配重。",
 "承重未核验：{0} 个受压箱体尚未填写该朝向的承重参数；几何通过不代表承重已确认。",
 "订单仍有 {0} 件未装入，请查看 SKU 明细。",
 "现场易执行策略：每个 SKU 最多使用两种同高度平面方向、不侧翻补缝，底面至少 {0}% 受托，按柜头到柜门的分区顺序码放，并将经验装载率控制在 {1}% 以内。",
 "已启用逐箱上方累计承重约束，按接触面积分配静态竖向载荷；结果可能比无承重约束的排列更保守。",
 "仍有货物待打包，请核对各规格适用 SKU、可用数量、净空与完整套装要求。",
 "多规格逐托比较：优先满足必装与高优先级货量，同货量依次选更小外包络、更小占地和更轻包装；局部启发式不保证全局最少托数或费用。",
 "先装指定数量，再按适用规格试补整托。结果受备托上限与搜索范围影响 / Fixed cargo first, then complete units. Preparation limits and search coverage apply.",
 "已比较小包装优先的整托入柜顺序；采用的候选增加箱数且各已装订单行不减量 / Compared compact-first unit loading; the adopted candidate increases cartons without reducing any loaded order row",
 "已采用人工托内布置 / Using the approved manual pallet layout",
 "完整托盘无法在当前柜型、门洞、净空或载重条件下装入；请调整打托规格或柜型",
 "按指定箱数预留散装；其余货物保持完整托盘。散箱不占用整托内部，也不与整托互相承托；未装数量仍在订单中 / Loose reservations are explicit; complete units stay intact. Loose cargo cannot use unit voids or cross-support units. Unloaded quantities remain in the order",
 "仅生成独立托盘；三维编组位置用于查看，不代表柜内箱位。利用率按每托限高包络统计",
 "整托按可堆叠进行空间预排，已检查层数、整托完整承托和已录入上压；未录入的结构额定值仍待核对 / Stackable-unit space estimate; layer limits, complete support and entered top loads checked; missing structural ratings remain unverified",
 "木箱按实际内尺寸装货、完整外形装柜；自重请填写包含底座与围板的实测总重。仅显式启用且资料有效的四角传力列可自动叠放，其他木箱仍底置 / Crates use measured interior, exterior and complete tare; only explicitly enabled crates with valid four-path evidence may stack; all others remain floor-only",
 "整托堆叠按声明的整托上压和已提供的箱体承重核验；缺少箱体承重资料时不能视为逐箱承重已核验",
 "采用主网格 + 连续侧条补位：箱体只做水平 90° 转向、不侧翻，现场按两个清晰区域直码。",
 "已吸收极限分区搜索中可安全执行的部分：只采用同高度水平转向、完整承托和连续纵向分区。",
 "高密度参考算法已独立比较单方向三维网格与多方向纵向分区动态规划，不受现场经验装载率限制；该启发式结果不是全局最优证明。",
 "已声明的落地实心支承件参与接触与输入静载上限校验；未知额定值、材料强度及动态载荷未核验 / Declared solid floor supports participate in contact and entered static load limits; missing ratings, material strength and dynamics remain unverified",
 "柜内障碍与禁占区已用于当前包络求解和独立校验；区域不提供承托、不计作货物；附件计划重量单独计入 / Site regions constrain packing and validation; accessory planned mass is recorded separately, with no added cargo count or support",
 "实体模型使用相同的凸体分解校验碰撞、平面承托和空隙；曲面使用保守外逼近，弯管有明确误差范围。几何通过不代表材料强度已核验。",
 "长条箱承托：来源、版本、上限与箱规齐全且接触面适用时，求解与箱位采用执行同一几何限制；缺资料仍未核验，材料强度未核验。 / Long-carton support: complete bound evidence uses the same geometric limits in solving and placement acceptance. Missing data and material strength remain unverified.",
 "保留原箱托位置，现有柜空隙补入已完成 / Existing-container gap search completed with original positions retained",
 "原位补入完整整托 / Complete units added into existing floor gaps",
];
const patterns=messages.map(m=>new RegExp("^"+m.split(/\{\d+\}/).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("([0-9.,]{1,24})")+"$"));
type Note={text:string; code:number; args:string[]};
type Mark={customer?:string;destination?:string;reason?:Note; warnings?:(Note|null)[]; name?:string; charge?:string; count?:string; kind?:number};
function note(text:string,locale:UiLanguage):Note|null{
 const code=patterns.findIndex(rx=>rx.test(text));
 if(code<0)return null;
 const translated=translateDiagnostic(text,locale);
 return translated===text?null:{text:translated,code,args:patterns[code].exec(text)!.slice(1)};
}
function restoreNote(text:string,n?:Note|null){
 if(!n||text!==n.text||!Number.isInteger(n.code)||!messages[n.code]||!Array.isArray(n.args)||n.args.length>2||
    !n.args.every(a=>typeof a==="string"&&/^[0-9.,]{1,24}$/.test(a)))return text;
 const raw=messages[n.code].replace(/\{(\d+)\}/g,(_,i)=>n.args[Number(i)]);
 return patterns[n.code].test(raw)?raw:text;
}
const charges=["Dismantling","Rebuilding","Preparing"];
type Marked<T>=T&{_fleetTerms?:Mark};
function terms<T extends object>(obj:Marked<T>,locale?:UiLanguage){
 const mark:Mark=obj._fleetTerms??{};
 if(locale)obj._fleetTerms=mark;
 else delete obj._fleetTerms;
 return mark;
}
function applyLabels(v:FleetBackup,locale?:UiLanguage){
 const {request,result}=v;
 const reason=terms(result,locale);
 if(locale)reason.reason=note(result.reason,locale)??undefined;
 result.reason=locale?reason.reason?.text??result.reason:restoreNote(result.reason,reason.reason);
 for(const product of demoProducts){
  if(!request.products.some(p=>p.id===product.id&&p.sku===product.sku))continue;
  const lines=[request.delivery?.[product.id],...result.loads.flatMap(({plan})=>[plan.delivery?.[product.id],plan.cargoDetails?.[product.id]?.orderLine])];
  for(const line of lines){
   if(!line)continue;
   const labels=terms(line,locale);
   for(const field of ["customer","destination"] as const){
    if(locale){
     const display=displayDemoField(product.id,line[field],locale);
     if(display!==line[field])line[field]=labels[field]=display;
    }else if(typeof labels[field]==="string"&&line[field]===labels[field])line[field]="Demo";
   }
  }
 }
 for(const {plan} of result.loads){
  const mark=terms(plan,locale);
  if(locale)mark.warnings=plan.warnings.map(w=>w===plan.container.specificationNote?null:note(w,locale));
  plan.warnings=plan.warnings.map((w,i)=>locale?mark.warnings?.[i]?.text??w:restoreNote(w,mark.warnings?.[i]));
  for(const row of [...plan.placements,...plan.summaries]){
   const product=demoProducts.find(p=>p.id===row.productId&&p.sku===row.sku);
   if(!product)continue;
   if(locale&&row.name===product.name){
    const name=displayExample(product.id,product.sku,product.name,locale);
    if(name!==row.name){terms(row,locale).name=name;row.name=name;}
   }else if(!locale&&terms(row).name===row.name)row.name=product.name;
  }
 }
 for(const row of result.inventory?.packages??[]){
  const config=row.id==="primary"?request.palletBuild?.config:request.palletBuild?.additionalSpecs?.find(s=>s.id===row.id)?.config;
  if(!config)continue;
  if(locale){
   const name=fleetPackageName(result,row,locale);
   if(name!==row.name&&row.name===config.name){terms(row,locale).name=name;row.name=name;}
  }else if(terms(row).name===row.name)row.name=config.name;
 }
 for(const charge of [...v.pricing?.charges??[],...result.pricing?.charges??[],...result.costs?.lines??[]]){
  if(locale){
   const label=fleetChargeText(charge,locale);
   if(label===charge.label)continue;
   const [kind,count]=charge.label.split(" ");
   Object.assign(terms(charge,locale),{kind:charges.indexOf(kind),count,charge:label});
   charge.label=label;
  }else{
   const m=terms(charge);
   if(m.charge===charge.label&&typeof m.kind==="number"&&Number.isInteger(m.kind)&&charges[m.kind]&&typeof m.count==="string"&&/^\d+$/.test(m.count)&&/^optimization-\d+-(dismantle|rebuild)$/.test(charge.id))
    charge.label=charges[m.kind]+" "+m.count+(m.kind===2?" additional units":" units");
  }
 }
}
export function readFleetDownload(text:string):FleetBackup{
 const parsed=JSON.parse(text);
 if(parsed?._fleetLabelsVersion!==1)return parsed;
 const value=decodeLocalizedWorkspace(text) as FleetBackup & {_fleetLabelsVersion?:number};
 delete value._fleetLabelsVersion;
 applyLabels(value);
 return value;
}
export function fleetDownload(raw:string,locale:UiLanguage){
 const copy=JSON.parse(raw);
 applyLabels(copy,locale);
 copy._fleetLabelsVersion=1;
 // Repeated cargo labels above have their own productId binding.
 const replace=localizedDownloadReplacer(locale,true);
 const contents=JSON.stringify(copy,(key,v)=>v?.productId?v:replace(key,v),2);
 if(JSON.stringify(readFleetDownload(contents))!==JSON.stringify(JSON.parse(raw)))return raw;
 return contents;
}