"use client";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { tr, useLanguage } from "./language";

type Label = readonly [string,string];
const show=([zh,en]:Label)=>tr(zh,en);
const NEEDS:readonly {code:string;label:Label;title:Label;text:Label;link:string;action:Label}[]=[
 {code:"01",label:["报价与接单","Quote & book"],title:["一柜能装几套，还差哪一箱？","How many complete kits fit?"],text:["导入订单，按套数核对每个箱号。区分整套、余箱和未装货，用剩余容积与每套运费复核报价。","Import the order and reconcile each carton type. Separate complete kits, leftovers and unloaded items before estimating unit freight."],link:"/tools/multi-carton-kit-calculator",action:["核对多箱套装","Check a multi-carton kit"]},
 {code:"02",label:["包装与打托","Pack & palletise"],title:["改箱规、换托盘，值得吗？","Would a packaging change help?"],text:["先试每层摆法和每托箱数，再比较散箱、打托和混装。结合外尺寸、底座和限高，检查刀模折叠与六面唛头。","Test cartons per layer and per pallet, then compare loose, palletised and mixed workflows. Check outer sizes, base height, folds and marks."],link:"/tools/pallet-stacking-calculator",action:["试排一托","Try a pallet layout"]},
 {code:"03",label:["排布与复核","Plan & review"],title:["箱子都装下了，中间为什么还空？","All cartons fit. Where are the gaps?"],text:["把门洞、禁装区、朝向、堆叠和支撑条件放进模型。对照两种策略，用剖切、箱位和余货清单逐处检查；需要时移动箱子或整托。","Model the doorway, reserved zones, orientations, stacking and support. Compare two strategies, inspect sections and leftovers, then adjust cartons or whole pallets."],link:"/cases",action:["查看算例与约束","Explore cases and constraints"]},
 {code:"04",label:["仓库与交付","Handoff & load"],title:["仓库拿到的是哪一版，先装哪箱？","Which plan and which carton first?"],text:["保存或恢复方案，输出装箱单、箱位坐标和装柜指导书。现场可扫码查看装载顺序；实际箱体强度、空隙加固和系固仍需现场确认。","Save and restore projects; export the packing list, coordinates and loading guide. Crews can scan the sequence. Verify strength, blocking and securing on site."],link:"/help",action:["查看交付指南","Read the handoff guide"]},
];
const TOOLS:readonly {title:Label;items:readonly [string,string,string][]}[]=[
 {title:["算柜容与重量","Capacity & weight"],items:[
 ["container-load-calculator","柜型与装箱数","Container load estimate"],["cbm-calculator","体积 CBM","Carton volume (CBM)"],["space-utilization-calculator","空间利用率","Space utilisation"],["vgm-weight-calculator","VGM 重量核算","VGM weight breakdown"],["truck-axle-load-calculator","车辆轴荷","Truck axle loads"]]},
 {title:["做包装与托盘","Packaging & pallets"],items:[
 ["carton-box-designer","纸箱刀模与折叠","Carton dielines and folds"],["shipping-mark-generator","六面唛头与条码","Six-face marks and barcodes"],["pallet-stacking-calculator","托盘码放","Pallet stacking"],["packaging-size-optimizer","包装尺寸比选","Packaging size comparison"]]},
 {title:["核订单与费用","Order & freight"],items:[
 ["multi-carton-kit-calculator","多箱成套","Multi-carton kits"],["unit-freight-calculator","每套运费","Freight per set"],["logistics-unit-converter","物流单位换算","Logistics unit conversion"]]},
];
export function LandingCapabilityMap(){
 useLanguage();
 return <section className="landing-pain-map" aria-labelledby="landing-capabilities-title" id="capabilities">
  <div className="landing-section-inner">
   <header className="landing-map-intro"><div>
    <p className="landing-kicker">{tr("01 / 按问题找功能","01 / Choose by task")}</p>
    <h2 id="landing-capabilities-title">{tr("从你要解决的问题开始","Start with the question on your desk")}</h2>
   </div><p>{tr("外贸、包装、调度和仓库面对的是同一批货。选一个问题，直接试对应的工具。","Sales, packaging, transport and warehouse teams work from the same order. Pick a question to open the relevant tool.")}</p></header>
   <div className="landing-need-grid">{NEEDS.map(n=><article key={n.code}>
    <span className="landing-need-code">{n.code} / {show(n.label)}</span>
    <h3>{show(n.title)}</h3><p>{show(n.text)}</p>
    <Link prefetch={false} href={n.link}>{show(n.action)}<ArrowUpRight aria-hidden="true" size={16}/></Link>
   </article>)}</div>
   <aside className="landing-review-note"><strong>{tr("复核边界","What the model can and cannot prove")}</strong>
    <span>{tr("能装下，不等于能发运。区分可合并的中段空隙、柜尾余量和必要的保护间隙。空隙能否保留，以及货物抗压、配重和系固是否合适，要用实物数据和现场条件确认。","A geometric fit is not transport clearance. Distinguish avoidable internal gaps from end space and required clearances. Check packaging strength, weight distribution, blocking and securing against the actual load.")}</span></aside>
  </div>
 </section>;
}
export function LandingToolIndex(){
 useLanguage();
 return <>
 <section className="landing-tools-index" id="all-tools" aria-labelledby="landing-tools-title">
  <div className="landing-section-inner">
   <header className="landing-map-intro"><div><p className="landing-kicker">{tr("工具索引","Tool index")}</p>
    <h2 id="landing-tools-title">{tr("只想算一个数？从这 12 项工具开始","Need one answer? Start with these 12 tools")}</h2></div>
    <Link prefetch={false} href="/tools">{tr("全部免费工具","All free tools")} <ArrowUpRight size={16} aria-hidden="true"/></Link></header>
   <div className="landing-tool-groups">{TOOLS.map(g=><article key={g.title[1]}><h3>{show(g.title)}</h3>
    <ul>{g.items.map(([slug,zh,en])=><li key={slug}><Link prefetch={false} href={"/tools/"+slug}>{tr(zh,en)}<ArrowUpRight size={14} aria-hidden="true"/></Link></li>)}</ul></article>)}</div>
   <div className="landing-more-links"><span>{tr("还需要：","Also available:")}</span>
    <Link prefetch={false} href="/integrations">{tr("企业集成与 API","Integrations and API")}</Link>
    <Link prefetch={false} href="/benchmarks">{tr("算法基准与验证范围","Benchmarks and validation scope")}</Link>
    <Link prefetch={false} href="/pricing">{tr("服务方案","Service plans")}</Link>
   </div>
  </div>
 </section>
 <section className="landing-closing" aria-label={tr("开始使用","Get started")}><div className="landing-section-inner">
  <div><p className="landing-kicker">{tr("下一步","Next step")}</p>
   <h2>{tr("准备好箱规，就可以试装。","Have the carton sizes? Try your order.")}</h2>
   <p>{tr("先准备柜型、箱长宽高、单箱重量、数量和不可旋转或不可堆叠的限制。","Start with container size, carton dimensions, mass, quantities and any limits on rotation or stacking.")}</p></div>
  <Link prefetch={false} href="/app" className="cargofit-hero-cta">{tr("打开装柜工作台","Open the planner")}<ArrowUpRight size={17} aria-hidden="true"/></Link>
 </div></section></>;
}
