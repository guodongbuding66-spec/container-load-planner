"use client";

import {tr, useLanguage} from "./language";
import { useId, type ReactNode } from "react";
import { Archive, Boxes, Cloud, ShieldCheck, Truck, Search, Move, ClipboardCheck, FileText, ChevronDown } from "lucide-react";

const icons = {archive:Archive,catalog:Boxes,cloud:Cloud,bearing:ShieldCheck,fleet:Truck,diagnosis:Search,manual:Move,field:ClipboardCheck,report:FileText};

export function ToolSummary({kind,title,description}:{kind:keyof typeof icons;title:string;description:string}) {
  useLanguage();
  const Icon=icons[kind];
  return <summary aria-label={title}>
    <span className="tool-icon" aria-hidden="true"><Icon size={21}/></span>
    <span className="tool-summary-text"><strong>{title}</strong><small>{tr(description)}</small></span>
    <ChevronDown className="tool-chevron" size={18} aria-hidden="true"/>
  </summary>;
}

const groups=[{id:"projects",icon:Archive},{id:"loading",icon:Truck},{id:"delivery",icon:ClipboardCheck}] as const;

function groupCopy(id: WorkflowToolGroup): {label:string;description:string} {
  switch(id) {
    case "projects": return {label:tr("项目与资料"),description:tr("保存本机方案、管理包装版本与实装资料")};
    case "loading": return {label:tr("装载优化"),description:tr("设置承重、调整箱位与比较多柜方案")};
    case "delivery": return {label:tr("交付与现场"),description:tr("生成客户报告与仓库装载指导")};
  }
}

export type WorkflowToolGroup = typeof groups[number]["id"];

export function WorkflowTools({projects,loading,delivery,active,onGroupChange}:{projects:ReactNode;loading:ReactNode;delivery:ReactNode;active:WorkflowToolGroup;onGroupChange:(group:WorkflowToolGroup)=>void}) {
  useLanguage();
  const id=useId();
  const content={projects,loading,delivery};
  return <section id="workflow-tools" className="planning-upgrades" aria-label={tr("方案管理与高级装载工具")}>
    <div className="workflow-heading"><div><h2>{tr("方案工具")}</h2></div></div>
    <div className="workflow-switcher" role="group" aria-label={tr("方案工具分类")}>{groups.map(({id:key,icon:Icon})=>{const {label,description}=groupCopy(key);return <button type="button" key={key} aria-pressed={active===key} aria-controls={`${id}-${key}`} onClick={()=>onGroupChange(key)}><Icon size={18} aria-hidden="true"/><span><strong>{label}</strong><small>{description}</small></span></button>;})}</div>
    {groups.map(group=><div key={group.id} id={`${id}-${group.id}`} className="workflow-group" hidden={active!==group.id} role="region" aria-label={groupCopy(group.id).label}>
      {content[group.id]}
    </div>)}
  </section>;
}
