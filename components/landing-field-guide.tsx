"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ArrowDown, ArrowUpRight, Boxes, ClipboardCheck, Frame, ScanLine, Ship } from "lucide-react";
import { guideCategories, guideTopics, type GuideCategory } from "../lib/help/topics";
import { searchGuide } from "../lib/help/search";
import { getLanguageMeta } from "../lib/packing/ui-registry";
import { tr, useLanguage } from "./language";
import { SOLVED_HERO_CASES } from "./landing-scenarios";
import "./landing-field-guide.css";

type Copy = readonly [string,string];
const t = ([zh,en]:Copy) => tr(zh,en);
const labs = [
  {id:"quote", icon:Ship, label:["接单报价","Sales & quoting"], title:["箱数够，不等于套数够","Cartons do not always make complete kits"],
    lead:["一套产品需要 A 箱 ×2、B 箱 ×1。试着增加 B 箱，看看结果什么时候不再增长。","A kit needs two A cartons and one B carton. Add B cartons and see when the complete-kit count stops increasing."],
    out:["能承诺的整套数量、剩余箱数，以及每套运费的计算依据。","Complete kits you can quote, remaining cartons, and inputs for per-kit freight."], href:"/tools/multi-carton-kit-calculator", cta:["打开多箱套装计算器","Open the kit calculator"], guide:"kits"},
  {id:"pack", icon:Boxes, label:["包装打托","Packaging"], title:["同一托盘，改一层先看代价","Test another layer before wrapping the pallet"],
    lead:["示例：1,200 × 800 mm 托盘，400 × 400 × 300 mm 纸箱，每层两排、每排三箱，侧视只显示前排；底托高 144 mm。试一试层数。","Sample: a 1,200 × 800 mm pallet, 400 × 400 × 300 mm cartons, two rows of three per layer, and a 144 mm base. The side view shows the front row only."],
    out:["核对每托箱数、整体外尺寸、底座进叉、限高与堆叠约束，再预览托内摆法。","Check cartons per pallet, measured outer dimensions, fork access, height and stacking before previewing the build."], href:"/tools/pallet-stacking-calculator",cta:["打开托盘码放工具","Open the pallet tool"], guide:"auto-pallet"},
  {id:"plan", icon:Frame, label:["装柜排布","Load planning"], title:["隔着柜壁看不清，就逐层剖开","Look inside one layer at a time"],
    lead:["用四种箱型混装的 40HQ 示例，按箱底标高查看实际保存的箱位。图中只隐藏其他层，不移动箱子。","Explore actual saved positions in a four-SKU 40HQ example. Filtering by carton base height hides other levels without moving anything."],
    out:["在工作台切换方案、查看三视图、量空隙、孤立箱件，或按坐标调整整托。","Switch strategies, inspect orthographic views, measure gaps, isolate items or edit pallet coordinates in the planner."],href:"/app?preset=mixed-loose",cta:["载入多品混装示例","Load the mixed-carton sample"],guide:"measure"},
  {id:"check",icon:ClipboardCheck,label:["工程复核","Engineering review"],title:["几何通过，不等于现场可发运","A geometric fit is not transport clearance"],
    lead:["用同一份示例切换检查视角。几何来自实际示例；承压和系固资料没有录入，就仍然待核验。","Switch checks on the same example. Geometry comes from the sample; without strength and securing evidence, those remain unverified."],
    out:["分别查看碰撞、越界、门洞、支撑、配重以及待现场确认的事项。用实测和额定资料做最后复核。","Review collisions, boundaries, access, support and balance separately from checks requiring measured or rated evidence."],href:"/benchmarks",cta:["查看数字校验范围","See the validation scope"],guide:"checks"},
  {id:"crew",icon:ScanLine,label:["仓库交接","Crew handoff"],title:["同一个订单，现场只用同一版","Give the dock one revision to work from"],
    lead:["以演示交接单切换版本，看看为什么箱托编号、未装清单、二维码和异常记录不能混用。","Switch between sample handoff revisions to see why identifiers, shortages, QR records and exceptions must not be mixed."],
    out:["交付前先确认版本与算法，导出客户报告与仓库指导书；扫码记录缺件、损伤或撤回。","Confirm the revision and strategy, then export a customer report and crew guide; scan to log shortages, damage or reversals."],href:"/help",cta:["先看操作指引","Read the operating guide"],guide:"version"},
] as const;
const mixed = SOLVED_HERO_CASES.find(c=>c.presetKey==="mixed-loose")!;
const compact = SOLVED_HERO_CASES.find(c=>c.presetKey==="compact-grid")!;
// Only full planning samples supply positions. The small kit and pallet panels are worked arithmetic illustrations.
const levels = [...new Set(mixed.plan.placements.map(p=>p.z))].sort((a,b)=>a-b);
const byLevel = new Map(levels.map(z=>[z,mixed.plan.placements.filter(p=>p.z===z)]));
const colors = ["#ffc481","#45e1bf","#aeb4ff","#e6a0c9"];
const fmt = (n:number) => new Intl.NumberFormat("en-US",{maximumFractionDigits:3}).format(n);

export function LandingFieldGuide() {
  const language=useLanguage();
  const numberLocale=getLanguageMeta(language).htmlLang;
  const uid = useId(), [active,setActive]=useState<number>(0), [count,setCount]=useState(4), [layers,setLayers]=useState(3), [level,setLevel]=useState(0), [check,setCheck]=useState(0), [revision,setRevision]=useState(2);
  const [category,setCategory]=useState<GuideCategory>("cargo"), [query,setQuery]=useState(""), [queryLanguage,setQueryLanguage]=useState(language), [selected,setSelected]=useState<string|null>("start");
  const lab = labs[active]; const units=Math.min(6,count); const row = byLevel.get(levels[level]) ?? [];
  const topics = query.trim()?searchGuide(query,"all",queryLanguage):guideTopics.filter(x=>x.category===category);
  const guide = topics.find(x=>x.id===selected) ?? topics[0];
  function pickCategory(next:GuideCategory) {setCategory(next);setQuery("");setSelected(null);}
  function openGuide(id:string) {const item=guideTopics.find(x=>x.id===id);if(item){setCategory(item.category);setQuery("");setSelected(id);}}
  return <section className="cf-field-guide" id="feature-studio" aria-labelledby={uid+"-title"}>
    <div className="cf-field-inner">
      <header className="cf-field-head">
        <p className="cf-field-kicker"><span/> {tr("交互实训台","INTERACTIVE FIELD LAB")}</p>
        <h2 id={uid+"-title"}>{tr("拿一份订单，走到装柜现场。","Take an order all the way to the loading dock.")}</h2>
        <p>{tr("不是功能截图。亲手改箱数、加一层、剖开货柜、查工程记录，再把方案交给仓库。示例不会改动你的订单。","Change a quantity, add a layer, slice a real sample layout, review evidence and hand it to the dock. These demos never modify your orders.")}</p>
      </header>
      <div className="cf-field-roles" role="group" aria-label={tr("选择业务场景","Choose a workflow")}>
        {labs.map((l,i)=><button key={l.id} type="button" aria-pressed={active===i} onClick={()=>setActive(i)}><l.icon aria-hidden="true" size={20}/><span>{t(l.label)}</span><small>0{i+1}</small></button>)}
      </div>
      <article className="cf-field-stage" aria-labelledby={uid+"-scene"} data-scene={lab.id}>
        <div className="cf-field-copy">
          <p className="cf-field-kicker">{tr("场景","SCENE")} / 0{active+1}</p>
          <h3 id={uid+"-scene"}>{t(lab.title)}</h3>
          <p>{t(lab.lead)}</p>
          <p className="cf-field-output"><b>{tr("用在工作里","ON THE JOB")}</b>{t(lab.out)}</p>
          <div className="cf-field-cta"><Link prefetch={false} href={lab.href}>{t(lab.cta)}<ArrowUpRight size={16} aria-hidden="true"/></Link>
            <a href="#feature-manual" onClick={()=>openGuide(lab.guide)}>{tr("看具体操作","See the steps")}<ArrowDown size={15} aria-hidden="true"/></a></div>
        </div>
        <div className="cf-field-work" data-testid="field-lab-interaction">
          {active===0&&<>
            <p className="cf-field-display-tag">{tr("套装核对 · A 箱固定 13","KIT CHECK · A CARTONS FIXED AT 13")}</p>
            <div className="cf-field-tiles" aria-hidden="true">{Array.from({length:8},(_,i)=><span key={i} data-on={i<units}>A+A+B</span>)}</div>
            <label>{tr("B 箱数量","B carton count")}<input type="range" min={0} max={8} value={count} onChange={e=>setCount(Number(e.target.value))}/><b>{count}</b></label>
            <output aria-live="polite"><strong>{units}</strong> {tr("完整套","complete kits")} <span>{tr("余箱","Left over")}: A × {13-units*2} · B × {count-units}</span></output>
          </>}
          {active===1&&<>
            <p className="cf-field-display-tag">{tr("码托示意 · 非承压验证","PALLET BUILD · NOT A STRENGTH CHECK")}</p>
            <svg className="cf-field-svg" viewBox="0 0 400 165" role="img" aria-label={tr("托盘侧视，层数随输入变化","Pallet side view updates with layer count")}>
              <line x1="20" y1="145" x2="380" y2="145" stroke="#4d6e77" />
              <path d="M50 127H350V131H50ZM59 131H83V142H59ZM188 131H212V142H188ZM317 131H341V142H317ZM50 142H350V145H50Z" fill="#e7ac6d"/>
              {Array.from({length:layers},(_,j)=>Array.from({length:3},(_,i)=><rect key={j+"-"+i} x={52+i*99} y={103-j*24} width={97} height={23} rx={2} fill={j%2?"#dba26e":"#efba7b"} stroke="#925f34"/>))}
            </svg>
            <label>{tr("堆叠层数","Layers")}<input type="range" min={1} max={4} value={layers} onChange={e=>setLayers(Number(e.target.value))}/><b>{layers}</b></label>
            <output aria-live="polite"><strong>{layers*6}</strong> {tr("箱 / 托","cartons / pallet")} <span>{tr("外高","Total height")}: <bdi dir="ltr">{fmt(144+300*layers)} mm</bdi></span></output>
          </>}
          {active===2&&<>
            <p className="cf-field-display-tag">40HQ / {tr("合成订单 · 顶视箱位","SYNTHETIC ORDER · TOP VIEW")}</p>
            <svg className="cf-field-svg cf-field-map" viewBox={`-80 -70 ${mixed.dimsMm[0]+160} ${mixed.dimsMm[1]+140}`} role="img" aria-label={tr("选中标高下的真实示例箱位顶视图","Top view of frozen sample positions at the selected level")}>
              <rect width={mixed.dimsMm[0]} height={mixed.dimsMm[1]} rx={45} fill="#122e36" stroke="#70a5ab" strokeWidth={45}/>
              {row.map(p=><rect key={p.id} x={p.x} y={p.y} width={p.dx} height={p.dy} fill={colors[Math.max(0,mixed.products.findIndex(m=>m.sku===p.sku))%colors.length]} stroke="#142330" strokeWidth={13}/>)}
            </svg>
            <ul className="cf-field-legend" aria-label={tr("箱型颜色","SKU legend")}>{mixed.products.map((m,i)=><li key={m.sku}><span style={{backgroundColor:colors[i%colors.length]}}/>{m.sku}</li>)}</ul>
            <label>{tr("箱底标高","Carton base level")}<input type="range" min={0} max={levels.length-1} value={level} onChange={e=>setLevel(Number(e.target.value))}/><b><bdi dir="ltr">{fmt(levels[level])} mm</bdi></b></label>
            <output aria-live="polite"><strong>{row.length}</strong> {tr("箱在当前标高","at this level")} <span>{tr("整柜已装","Full layout")}: {mixed.plan.metrics.loadedCount}</span></output>
          </>}
          {active===3&&<>
            <p className="cf-field-display-tag">20GP / {tr("合成示例 · 复核状态","SYNTHETIC EXAMPLE · REVIEW STATUS")}</p>
            <div className="cf-field-subcontrols" role="group" aria-label={tr("复核类别","Review category")}>
              {[[ "数字几何","Geometry"],["纸箱承压","Carton strength"],["运输系固","Securing"]].map((x,i)=><button key={x[1]} type="button" aria-pressed={check===i} onClick={()=>setCheck(i)}>{tr(x[0],x[1])}</button>)}
            </div>
            <div className="cf-field-ticket" aria-live="polite"><span>{check===0?tr("示例箱位复核","Sample placement review"):tr("现场资料","Field evidence")}</span><strong>{check===0&&compact.plan.geometryValid?tr("几何检查通过","Geometry passed"):tr("待核验","Unverified")}</strong>
              <p>{check===0?tr("当前示例的箱位已进行数字边界与碰撞筛查。","The sample positions were digitally screened for bounds and collisions."):check===1?tr("核对箱体抗压数据、实际叠放条件和受潮影响。","Check carton strength data, actual stacking and moisture effects."):tr("现场核对阻挡、加固、系固点和实际材料额定数据。","Verify blocking, bracing, securing points and actual rated materials on site.")}</p></div>
          </>}
          {active===4&&<>
            <p className="cf-field-display-tag">{tr("演示票据 · 不可作为现场装柜指令","SAMPLE RECORD · NOT A LOADING INSTRUCTION")}</p>
            <div className="cf-field-subcontrols" role="group" aria-label={tr("演示交付版本","Sample revision")}>{[1,2].map(v=><button key={v} type="button" aria-pressed={revision===v} onClick={()=>setRevision(v)}>{tr("版本 {0}","Revision {0}").replace("{0}",()=>String(v).padStart(2,"0"))}</button>)}</div>
            <div className="cf-field-ticket" aria-live="polite"><span>{revision===2?tr("当前示例版本","Current sample revision"):tr("历史示例版本","Historic sample revision")}</span><strong>CF-DEMO / 0{revision}</strong><p>{revision===2?tr("仓库使用此版的清单、箱托编号与异常记录。","Use this revision's manifest, unit IDs and exception records."):tr("保留旧版追溯，不与当前清单混发。","Keep it for traceability; don’t distribute it with the active manifest.")}</p></div>
          </>}
        </div>
      </article>

      <div id="feature-manual" className="cf-field-manual">
        <header><p className="cf-field-kicker">{tr("操作索引","OPERATOR INDEX")}</p>
          <h3>{tr("要找某个功能？直接看操作。","Looking for a feature? Go straight to the steps.")}</h3>
          <p>{tr("按任务查找 {0} 个操作主题。选中后可看工作台入口、步骤与注意事项。","Browse {0} task guides with workbench paths, steps and notes.").replace("{0}",()=>guideTopics.length.toLocaleString(numberLocale))}</p>
        </header>
        <div className="cf-field-filters">
          <label htmlFor={uid+"-query"}>{tr("搜索功能或操作","Search features or tasks")}</label>
          <input id={uid+"-query"} type="search" value={query} placeholder={tr("例如：跨柜台账、唛头、禁占区","e.g. fleet ledger, marks, keep-clear")} onChange={e=>{setQuery(e.target.value);setQueryLanguage(language);setSelected(null);}}/>
          <p aria-live="polite">{tr("{0} 个主题","{0} topics").replace("{0}",()=>topics.length.toLocaleString(numberLocale))}</p>
        </div>
        <div className="cf-field-categories" role="group" aria-label={tr("操作分类","Operating guide category")}>
          {Object.entries(guideCategories).map(([k,v])=><button key={k} type="button" aria-pressed={!query.trim()&&category===k} onClick={()=>pickCategory(k as GuideCategory)}>{t(v)}</button>)}
        </div>
        {guide?<div className="cf-field-topic-grid">
          <div className="cf-field-topic-picker">
            <label htmlFor={uid+"-topic"}>{tr("选择具体操作","Choose a guide")}</label>
            <select id={uid+"-topic"} value={guide.id} onChange={e=>setSelected(e.target.value)}>
              {topics.map(item=><option key={item.id} value={item.id}>{t(item.title)}</option>)}
            </select>
          </div>
          <article aria-labelledby={uid+"-guide-title"} className="cf-field-topic">
            <p className="cf-field-kicker">{t(guideCategories[guide.category])}</p>
            <h4 id={uid+"-guide-title"}>{t(guide.title)}</h4>
            <p className="cf-field-path"><b>{tr("工作台入口","WORKBENCH PATH")}</b> {t(guide.path)}</p>
            <ol>{guide.steps.map((s,i)=><li key={i}>{t(s)}</li>)}</ol>
            {guide.tip&&<p className="cf-field-tip">{t(guide.tip)}</p>}
            <Link prefetch={false} href="/app">{tr("打开工作台","Open the planner")} <ArrowUpRight size={15} aria-hidden="true"/></Link>
          </article>
        </div>:<p className="cf-field-empty">{tr("没有匹配主题。试试更短的词，或用分类浏览。","No match. Try a shorter term or browse by category.")}</p>}
      </div>
    </div>
  </section>;
}
