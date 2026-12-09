"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { BookOpen, BriefcaseBusiness, Boxes, Code2, FileSpreadsheet, HelpCircle, Mail } from "lucide-react";
import { INDUSTRY_CASES, type IndustryCase } from "../lib/packing/industry-cases";
import type { GuideTarget } from "../lib/help/topics";
import { TutorialGuide } from "./tutorial-guide";
import { FeatureDialog } from "./feature-dialog";
import { SupportAndSites } from "./support-and-sites";
import {tr, useLanguage, setAppLanguage, SUPPORTED_LANGUAGES, type UiLanguage} from "./language";
type Section = "cases" | "enterprise" | null;
export function LearningHub({ onCase, onStep, integration, guide, onGuideChange }: {
  onCase: (example: IndustryCase) => void;
  onStep: (step: GuideTarget) => string|undefined;
  integration: string;
  guide: string|null;
  onGuideChange: (topic:string|null) => void;
}) {
  const language = useLanguage(); const [section, setSection] = useState<Section>(null), [industry, setIndustry] = useState("all"), [challenge, setChallenge] = useState("all"), [selected, setSelected] = useState(INDUSTRY_CASES[0].id);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const title = section === "cases" ? tr("行业案例") : tr("导出本项目接口数据", "Export project integration data");
  const filtered = INDUSTRY_CASES.filter(c => (industry === "all" || c.industry === industry) && (challenge === "all" || c.challenge.includes(challenge)));
  const example = filtered.find(c=>c.id===selected)??filtered[0];
  const openSection = (value:Section) => {
    if(menuRef.current) menuRef.current.open = false;
    setSection(value);
  };
  return <><div className="workspace-utilities">
    <button type="button" className="button ghost tutorial-entry" onClick={()=>onGuideChange("")}><BookOpen size={16} aria-hidden="true"/>{tr("使用教程","Tutorials")}</button>
    <details className="workspace-help-menu" name="workspace-menus" ref={menuRef}>
    <summary className="button ghost" aria-label={tr("帮助与联系", "Help & contact")}><HelpCircle size={16}/>{tr("帮助与联系", "Help")}</summary>
    <div className="workspace-help-panel"><nav className="learning-nav" aria-label={tr("帮助与服务", "Help and services")}><button onClick={() => openSection("cases")}><Boxes size={16}/>{tr("行业案例")}</button><Link href="/pricing"><BriefcaseBusiness size={16}/>{tr("服务方案", "Service plans")}</Link><button onClick={() => openSection("enterprise")}><Code2 size={16}/>{tr("导出本项目接口数据", "Export project integration data")}</button><a href="mailto:1906761042@qq.com"><Mail size={16}/>{tr("联系我们")}</a></nav><SupportAndSites/></div>
  </details><div className="language-switch" role="group" aria-label="Language"><select className="language-select" aria-label="Language" value={language} onChange={e => setAppLanguage(e.target.value as UiLanguage)}>{SUPPORTED_LANGUAGES.map(opt => <option key={opt.code} value={opt.code}>{opt.label}</option>)}</select></div></div>
    {guide!==null&&<FeatureDialog title={tr("使用教程","Tutorials")} wide onClose={()=>onGuideChange(null)}>
      <TutorialGuide key={guide} initialTopic={guide} onNavigate={target=>{
        const blocked=onStep(target);
        if(!blocked) onGuideChange(null);
        return blocked;
      }}/>
    </FeatureDialog>}
    {section && <FeatureDialog title={title} subtitle="CargoFit · Plan with confidence" onClose={() => setSection(null)} wide>
      {section === "cases" && <><div className="case-filters"><select aria-label={tr("行业筛选", "Industry filter")} value={industry} onChange={e => setIndustry(e.target.value)}><option value="all">{tr("所有行业")}</option>{INDUSTRY_CASES.map(c => <option key={c.id} value={c.industry}>{tr(c.industry)}</option>)}</select><select aria-label={tr("挑战筛选", "Challenge filter")} value={challenge} onChange={e => setChallenge(e.target.value)}><option value="all">{tr("所有挑战")}</option>{["严格朝向","超长货物","托盘混装","禁止上压","多柜运输"].map(s => <option key={s} value={s}>{tr(s)}</option>)}</select></div><div className="case-browser"><div className="case-list">{filtered.length ? filtered.map(c => <button className={example?.id === c.id ? "selected" : ""} key={c.id} onClick={() => setSelected(c.id)}><span>{tr(c.industry)}</span><strong>{tr(c.title,c.titleEn)}</strong><small>{c.products.reduce((n,p)=>n+p.quantity,0)} · {tr(c.provenance === "synthetic" ? "合成示例" : "公开清单")}</small></button>) : <p>{tr("没有匹配的案例。", "No matching cases.")}</p>}</div>{example&&<article className="case-detail"><span className="feature-badge">{tr(example.provenance === "synthetic" ? "合成示例" : "公开清单")}</span><h3>{tr(example.title,example.titleEn)}</h3><p className="feature-note">{tr(example.notes,example.notesEn)}</p><div className="feature-stat-grid"><div><small>{tr("货物数量", "Cargo items")}</small><strong>{example.products.reduce((n,p)=>n+p.quantity,0)}</strong></div><div><small>{tr("总重量", "Total weight")}</small><strong>{example.products.reduce((n,p)=>n+p.quantity*p.weight,0).toLocaleString()} kg</strong></div></div><p>{example.container.length} × {example.container.width} × {example.container.height} mm</p><div className="case-manifest"><table><thead><tr><th>SKU</th><th>L × W × H (mm)</th><th>kg</th><th>{tr("数量")}</th></tr></thead><tbody>{example.products.map(p => <tr key={p.id}><td>{p.sku}</td><td>{p.length} × {p.width} × {p.height}</td><td>{p.weight}</td><td>{p.quantity}</td></tr>)}</tbody></table></div><div className="feature-toolbar"><a className="button small" href={example.source} target="_blank" rel="noreferrer">{tr("查看来源")}</a><button className="button primary" onClick={() => { onCase(example); setSection(null); }}>{tr("载入案例并核对", "Load case for review")}</button></div></article>}</div></>}
      {section === "enterprise" && <><div className="tutorial-intro"><Code2 size={34}/><div><h3>ERP · WMS · TMS · OMS</h3><p>{tr("统一包装、订单和装柜结果，减少重复录入。", "Connect packaging, orders and load plans to reduce repeated data entry.")}</p></div></div><div className="integration-grid">{[[tr("订单导入"),"Order import",tr("SKU、包装版本、套内比例、订单数量"),"SKU, packaging versions, kit ratios and order quantities"],[tr("方案输出"),"Plan output",tr("已装／未装清单、坐标、容积、重量与校验结果"),"Loaded and unloaded cargo, coordinates, volumes, weights and validation"],[tr("独立账号与会员","Independent accounts and memberships"),"Independent accounts and memberships",tr("使用独立账号服务，运行状态见账号面板。","Uses the CargoFit account service. Check the account panel for availability."),"Uses the CargoFit account service. Check the account panel for availability."]].map(([zh,en,detail,detailEn]) => <article key={zh}><FileSpreadsheet size={22}/><h4>{tr(zh,en)}</h4><p>{tr(detail,detailEn)}</p></article>)}</div><p className="feature-note">{tr("计算引擎目前运行在本机 Worker。下面的接口样例是集成数据约定；未建立新的匿名服务器 API。企业服务端部署、认证与额度需按实际系统配置。", "The solver runs in a local Worker. The downloadable example defines integration data, not a new anonymous server API. Server deployment, authentication and quotas require system configuration.")}</p><div className="feature-toolbar"><Link className="button" href="/integrations">{tr("查看企业集成与开发者文档", "Enterprise integration and developer docs")}</Link><button className="button" onClick={() => { const url = URL.createObjectURL(new Blob([integration], {type:"application/json"})); const a=document.createElement("a");a.href=url;a.download="CargoFit_integration_contract.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),10000); }}>{tr("下载接口数据样例", "Download integration example")}</button><a className="button" href="mailto:1906761042@qq.com?subject=CargoFit%20ERP%20integration">{tr("联系定制")}</a></div></>}
    </FeatureDialog>}
  </>;
}
