"use client";
import { useRef, useState } from "react";
import { BookOpen, BriefcaseBusiness, Boxes, Check, Code2, FileSpreadsheet, HelpCircle, Mail } from "lucide-react";
import { INDUSTRY_CASES, type IndustryCase } from "../lib/packing/industry-cases";
import type { GuideTarget } from "../lib/help/topics";
import { FeatureDialog } from "./feature-dialog";
import { SupportAndSites } from "./support-and-sites";
import {tr, useLanguage, setAppLanguage, SUPPORTED_LANGUAGES, type UiLanguage} from "./language";
import { learningHubLinks } from "../lib/packing/learning-hub-links";
import { PUBLIC_SITE_COPY } from "./public-site-copy";
import { deferredPanel } from "./deferred-panel";

const TutorialGuide = deferredPanel(() => import(/* webpackChunkName: "workbench-tutorial" */ "./tutorial-guide").then(m => m.TutorialGuide), { localeStep: "site" });

type Section = "cases" | "services" | "enterprise" | null;
export function LearningHub({ onCase, onStep, integration, guide, onGuideChange }: {
  onCase: (example: IndustryCase) => void;
  onStep: (step: GuideTarget) => string|undefined;
  // Large plans may contain thousands of coordinates. Serialize only at download.
  integration: () => string;
  guide: string|null;
  onGuideChange: (topic:string|null) => void;
}) {
  const language = useLanguage(); const [section, setSection] = useState<Section>(null), [industry, setIndustry] = useState("all"), [challenge, setChallenge] = useState("all"), [selected, setSelected] = useState(INDUSTRY_CASES[0].id), [period, setPeriod] = useState("monthly");
  const links = learningHubLinks(language, period === "yearly");
  const menuRef = useRef<HTMLDetailsElement>(null);
  const title = section === "cases" ? tr("行业案例") : section === "services" ? tr("服务方案") : tr("企业集成");
  const filtered = INDUSTRY_CASES.filter(c => (industry === "all" || c.industry === industry) && (challenge === "all" || c.challenge.includes(challenge)));
  const example = filtered.find(c=>c.id===selected)??filtered[0];
  const openSection = (value:Section) => {
    if (menuRef.current) {
      menuRef.current.open = false;
      // Restore the visible trigger instead of a hidden choice on close.
      menuRef.current.querySelector("summary")?.focus({preventScroll:true});
    }
    setSection(value);
  };
  return <><div className="workspace-utilities">
    <button type="button" className="button ghost tutorial-entry topbar-compact-action" title={tr("使用教程","Tutorials")} onClick={()=>onGuideChange("")}><BookOpen size={16} aria-hidden="true"/>{tr("使用教程","Tutorials")}</button>
    <details className="workspace-help-menu" name="workspace-menus" ref={menuRef}>
    <summary className="button ghost topbar-compact-action" title={tr("帮助与联系", "Help & contact")} aria-label={tr("帮助与联系", "Help & contact")}><HelpCircle size={16}/>{tr("帮助与联系", "Help")}</summary>
    <div className="workspace-help-panel"><nav className="learning-nav" aria-label={tr("帮助与服务", "Help and services")}><button onClick={() => openSection("cases")}><Boxes size={16}/>{tr("行业案例")}</button><button onClick={() => openSection("services")}><BriefcaseBusiness size={16}/>{tr("服务方案")}</button><button onClick={() => openSection("enterprise")}><Code2 size={16}/>{tr("企业集成")}</button><a href="mailto:1906761042@qq.com"><Mail size={16}/>{tr("联系我们")}</a></nav><SupportAndSites/></div>
  </details><div className="language-switch" role="group" aria-label={PUBLIC_SITE_COPY[language].language}><select className="language-select" aria-label={PUBLIC_SITE_COPY[language].language} value={language} onChange={e => setAppLanguage(e.target.value as UiLanguage)}>{SUPPORTED_LANGUAGES.map(opt => <option key={opt.code} value={opt.code}>{opt.label}</option>)}</select></div></div>
    {guide!==null&&<FeatureDialog topbar title={tr("使用教程","Tutorials")} wide onClose={()=>onGuideChange(null)}>
      <TutorialGuide key={guide} initialTopic={guide} onNavigate={target=>{
        const blocked=onStep(target);
        if(!blocked) onGuideChange(null);
        return blocked;
      }}/>
    </FeatureDialog>}
    {section && <FeatureDialog topbar title={title} subtitle="CargoFit" onClose={() => setSection(null)} wide>
      {section === "cases" && <><div className="case-filters"><select aria-label={tr("行业筛选", "Industry filter")} value={industry} onChange={e => setIndustry(e.target.value)}><option value="all">{tr("所有行业")}</option>{INDUSTRY_CASES.map(c => <option key={c.id} value={c.industry}>{tr(c.industry)}</option>)}</select><select aria-label={tr("挑战筛选", "Challenge filter")} value={challenge} onChange={e => setChallenge(e.target.value)}><option value="all">{tr("所有挑战")}</option>{["严格朝向","超长货物","托盘混装","禁止上压","多柜运输"].map(s => <option key={s} value={s}>{tr(s)}</option>)}</select></div><div className="case-browser"><div className="case-list">{filtered.length ? filtered.map(c => <button className={example?.id === c.id ? "selected" : ""} key={c.id} onClick={() => setSelected(c.id)}><span>{tr(c.industry)}</span><strong>{tr(c.title,c.titleEn)}</strong><small>{c.products.reduce((n,p)=>n+p.quantity,0)} · {tr(c.provenance === "synthetic" ? "合成示例" : "公开清单")}</small></button>) : <p>{tr("没有匹配的案例。", "No matching cases.")}</p>}</div>{example&&<article className="case-detail"><span className="feature-badge">{tr(example.provenance === "synthetic" ? "合成示例" : "公开清单")}</span><h3>{tr(example.title,example.titleEn)}</h3><p className="feature-note">{tr(example.notes,example.notesEn)}</p><div className="feature-stat-grid"><div><small>{tr("货物数量", "Cargo items")}</small><strong>{example.products.reduce((n,p)=>n+p.quantity,0)}</strong></div><div><small>{tr("总重量", "Total weight")}</small><strong>{example.products.reduce((n,p)=>n+p.quantity*p.weight,0).toLocaleString()} kg</strong></div></div><p>{example.container.length} × {example.container.width} × {example.container.height} mm</p><div className="case-manifest"><table><thead><tr><th>SKU</th><th>L × W × H (mm)</th><th>kg</th><th>{tr("数量")}</th></tr></thead><tbody>{example.products.map(p => <tr key={p.id}><td>{p.sku}</td><td>{p.length} × {p.width} × {p.height}</td><td>{p.weight}</td><td>{p.quantity}</td></tr>)}</tbody></table></div><div className="feature-toolbar"><a className="button small" href={example.source} target="_blank" rel="noreferrer">{tr("查看来源")}</a><button className="button primary" onClick={() => { onCase(example); setSection(null); }}>{tr("载入案例并核对", "Load case for review")}</button></div></article>}</div></>}
      {section === "services" && <><p className="feature-note">{tr("在浏览器中使用装柜计算与本机备份。登录、私有云项目和沙箱状态请查看顶部「账号与云项目」。", "Calculate and back up locally in your browser. Check Account and cloud projects for sign-in, private cloud and sandbox availability.")}</p><div className="service-period" role="group" aria-label={tr("服务周期", "Service period")}>{["monthly","yearly"].map(v => <button key={v} className={period === v ? "selected" : ""} aria-pressed={period === v} onClick={() => setPeriod(v)}>{tr(v === "monthly" ? "按月" : "按年")}</button>)}</div><div className="service-cards">{[
      {name:tr("个人规划"), price:tr("本机使用", "Local access"), items:[tr("双算法与完整套装"),tr("空间库与三维播放"),tr("Excel、PDF 和本机备份")]},
      {name:tr("团队协作"), price:tr("需求询价"), items:[tr("独立账号与团队权限（需开通服务）","Accounts and team roles (service required)"),tr("私有云项目与会员额度（需开通服务）","Private cloud projects and quotas (service required)"),tr("订单接口（需配置）","Order integration (requires configuration)")]},
      {name:tr("企业定制"), price:tr("联系定制","Request customization"), items:["ERP / WMS / TMS / OMS",tr("包装承重与现场规则"),tr("部署、接口与培训")]},
    ].map(({name,price,items}, i) => <article key={i} className={i === 1 ? "featured" : ""}><span className="eyebrow">{name}</span><h3>{price}</h3><p>{i ? tr(period === "monthly" ? "月度需求沟通" : "年度需求沟通",period === "monthly" ? "Monthly service discussion" : "Annual service discussion") : tr("在浏览器中计算", "Runs in your browser")}</p><ul>{items.map(item => <li key={item}><Check size={16}/>{item}</li>)}</ul>{i ? <a className="button primary" href={i === 1 ? links.team : links.custom}>{tr("联系我们")}</a> : <button className="button" onClick={() => { setSection(null); onStep("setup"); }}>{tr("计算方案")}</button>}</article>)}</div></>}
      {section === "enterprise" && <><div className="tutorial-intro"><Code2 size={34}/><div><h3>ERP · WMS · TMS · OMS</h3><p>{tr("统一包装、订单和装柜结果，减少重复录入。", "Connect packaging, orders and load plans to reduce repeated data entry.")}</p></div></div><div className="integration-grid">{[
        [tr("订单导入","Order import"), links.inputs],
        [tr("方案输出","Plan output"), links.outputs],
        [tr("独立账号与会员","Independent accounts and memberships"), tr("使用独立账号服务，运行状态见账号面板。","Uses the CargoFit account service. Check the account panel for availability.")],
      ].map(([label, detail]) => <article key={label}><FileSpreadsheet size={22}/><h4>{label}</h4><p>{detail}</p></article>)}</div><p className="feature-note">{tr("计算引擎目前运行在本机 Worker。下面的接口样例是集成数据约定；未建立新的匿名服务器 API。企业服务端部署、认证与额度需按实际系统配置。", "The solver runs in a local Worker. The downloadable example defines integration data, not a new anonymous server API. Server deployment, authentication and quotas require system configuration.")}</p><div className="feature-toolbar"><button className="button" onClick={() => { const url = URL.createObjectURL(new Blob([integration()], {type:"application/json"})); const a=document.createElement("a");a.href=url;a.download=links.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000); }}>{links.download}</button><a className="button" href={links.integration}>{tr("联系定制")}</a></div></>}
    </FeatureDialog>}
  </>;
}
