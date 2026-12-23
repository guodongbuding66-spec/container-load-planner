"use client";

import { useState } from "react";
import type { CloudAuditCategory, CloudAuditEntry, CloudAuditPage } from "../lib/cloud/protocol";
import { cloudText } from "../lib/cloud/cloud-copy";
import { cloudFormats } from "../lib/cloud/cloud-formats";
import { translateUi } from "../lib/packing/translate-ui";
import type { CloudAction, CloudCommand } from "./cloud-org-workspace";
import { downloadCloud } from "./cloud-client";
import { tr, useLanguage, type UiLanguage } from "./language";

const categories: Record<CloudAuditCategory, [string, string]> = {
  all: ["全部事件", "All events"], members: ["成员与权限", "Members and roles"],
  projects: ["项目与版本", "Projects and revisions"], sharing: ["分享管理", "Sharing"],
  billing: ["会员与支付", "Membership and billing"], settings: ["组织设置", "Organization settings"],
};
const labels: Record<string, [string, string]> = {
  "member-invited": ["邀请成员", "Member invited"], "member-joined": ["成员加入", "Member joined"],
  "member-role-changed": ["角色变更", "Role changed"], "member-removed": ["移除成员", "Member removed"],
  "project-created": ["创建项目", "Project created"], "revision-saved": ["追加版本", "Revision saved"],
  "asset-saved": ["归档附件", "Asset saved"], "share-created": ["创建分享", "Share created"],
  "share-revoked": ["撤销分享", "Share revoked"], "trial-started": ["开始试用", "Trial started"],
  "writes-paused": ["暂停写入", "Writes paused"], "writes-resumed": ["恢复写入", "Writes resumed"],
  paid: ["付款完成", "Paid"], failed: ["支付失败", "Payment failed"], expired: ["订单过期", "Expired"],
  partial_refund: ["部分退款", "Partial refund"], refunded: ["退款", "Refunded"], disputed: ["支付争议", "Disputed"],
};
// Only display fields on the audit allowlist. Preserve source IDs and UTC
// timestamps in exports while translating headers, categories and role names.
export function auditView(language: UiLanguage, category: CloudAuditCategory, page: CloudAuditPage) {
  const tr=(zh:string,en:string)=>translateUi(zh,language,en);
  const {date,amount}=cloudFormats(language);
  const time=cloudText(language,"time"), event=tr("事件","Event");
  const actor=cloudText(language,"actor"), reference=tr("关联信息","Reference");
  const roles = {owner:tr("所有者","Owner"), editor:tr("编辑","Editor"), viewer:tr("只读","Viewer")};
  function details(row:CloudAuditEntry) {
    const detail:Record<string,string>={};
    if(row.orderId)detail[cloudText(language,"orderId")]=row.orderId;
    for(const key of ["projectId","revisionId","assetId","shareId","memberId"] as const){
      const value=row.detail[key];
      if(value)detail[cloudText(language,key)]=value;
    }
    const role=row.detail.role;
    if(role&&Object.hasOwn(roles,role))detail[tr("成员权限","Member role")]=roles[role as keyof typeof roles];
    if(row.detail.refunded!==undefined)detail[tr("已退","Refunded")]=amount(row.detail.refunded,"usd");
    return detail;
  }
  const rows=page.entries.map(row=>({
    id:row.id, at:row.createdAt, date:date(row.createdAt),
    name:Object.hasOwn(labels,row.kind)?tr(...labels[row.kind]):cloudText(language,"fallback"),
    actor:row.actorId??tr("系统","System"),detail:details(row)
  }));
  return {columns:[time,event,actor,reference],rows,download:{
    [tr("事件分类","Event category")]:tr(...categories[category]),
    [cloudText(language,"audit")]:rows.map(row=>({
      [cloudText(language,"eventId")]:row.id,[time]:row.at,[event]:row.name,[actor]:row.actor,[reference]:row.detail,
    })),
  }};
}
export function CloudAuditHistory({ command, run, disabled }: { command: CloudCommand; run: CloudAction; disabled: boolean }) {
  const language=useLanguage();
  const [category, setCategory] = useState<CloudAuditCategory>("all");
  const [page, setPage] = useState<CloudAuditPage>();
  const [history, setHistory] = useState<(string | null)[]>([]);
  const view=page?auditView(language,category,page):undefined;
  async function load(group: CloudAuditCategory, cursors: (string | null)[]) {
    const result = await command<CloudAuditPage>("audit-history", { category: group, cursor: cursors.at(-1) ?? null });
    setCategory(group); setPage(result); setHistory(cursors);
  }
  return <fieldset className="cloud-section" disabled={disabled}>
    <legend>{tr("组织操作审计（所有者）", "Organization audit (owner)")}</legend>
    <p className="feature-note">{tr("按事件类型查询。只显示已记录事件，不含订单内容、分享令牌或原始支付资料。", "Filter recorded events. Cargo contents, sharing tokens and raw payment metadata are excluded.")}</p>
    <div className="feature-toolbar">
      <label>{tr("事件分类", "Event category")}<select value={category} onChange={event => { setCategory(event.target.value as CloudAuditCategory); setPage(undefined); setHistory([]); }}>
        {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{tr(...label)}</option>)}
      </select></label>
      <button className="button" onClick={() => void run(() => load(category, [null]))}>{tr("查询最新记录", "Load latest records")}</button>
      <button className="button" disabled={!page?.entries.length} onClick={() => {
        if (view) downloadCloud(`CargoFit-${cloudText(language,"audit")}-${history.length}.json`,
          new Blob([JSON.stringify(view.download, null, 2)], {type:"application/json"}));
      }}>{tr("导出本页 JSON", "Export this page JSON")}</button>
    </div>
    {page && view && <>
      {!page.entries.length ? <p>{tr("没有符合条件的已记录事件。", "No recorded events match.")}</p> : <div className="cloud-audit-scroll"><table className="cloud-audit-table">
        <thead><tr>{view.columns.map((t,i) => <th key={i} scope="col">{t}</th>)}</tr></thead>
        <tbody>{view.rows.map(row => <tr key={row.id}>
          <td>{row.date}</td><td>{row.name}</td>
          <td>{row.actor}</td><td>{Object.entries(row.detail).map(([k,v]) => `${k} ${v}`).join(" · ") || "—"}</td>
        </tr>)}</tbody>
      </table></div>}
      <div className="feature-toolbar">
        <button className="button" disabled={history.length <= 1} onClick={() => void run(() => load(category, history.slice(0,-1)))}>{tr("上一页", "Previous page")}</button>
        <span>{cloudText(language,"page").replace("{0}",cloudFormats(language).number(history.length))}</span>
        <button className="button" disabled={!page.nextCursor} onClick={() => page.nextCursor && void run(() => load(category, [...history,page.nextCursor]))}>{tr("下一页", "Next page")}</button>
      </div>
    </>}
  </fieldset>;
}
