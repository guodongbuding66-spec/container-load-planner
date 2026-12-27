"use client";

import { downloadName } from "../lib/packing/download-name";
import { useRef, useState } from "react";
import { buildFieldHoldoutReport, FIELD_HOLDOUT_SCHEMA, FIELD_HOLDOUT_TARGET, type FieldHoldoutReport } from "../lib/packing/field-holdout";
import { BUILD_METADATA } from "../lib/packing/version-meta";
import { tr } from "./language";

function download(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)], {type:"application/json;charset=utf-8"}));
  const a = document.createElement("a");
  a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const fmt = (n: number | null, suffix="") => n===null?"—":`${n.toFixed(2)}${suffix}`;
const buttonStyle = {padding:"8px 12px",borderRadius:8,border:"1px solid #cbd5e1",background:"#fff",color:"#0f172a",fontSize:12,cursor:"pointer"};

function holdoutError(message: string) {
  const detail = message.replace(/^Invalid field evidence: /, "");
  if (detail === "File exceeds 10 MiB") return tr("文件超过 10 MiB", "File exceeds 10 MiB");
  if (detail === "schema or record count") return tr("格式错误或记录超过 20,000 条", "Wrong schema or more than 20,000 records");
  if (detail === "prediction must be frozen before actual recording") return tr("预测冻结时间必须早于实装记录时间。", "Freeze predictions before recording actuals.");
  const duplicate = /^duplicate container in shipment ([\s\S]+)$/.exec(detail);
  if (duplicate) return tr("批次 {0} 内柜号重复。", "Duplicate container in shipment {0}.", [duplicate[1]]);
  const overlap = /^shipment ([\s\S]+) occurs in both calibration and holdout$/.exec(detail);
  if (overlap) return tr("批次 {0} 同时用于校准和验收。", "Shipment {0} appears in both calibration and holdout.", [overlap[1]]);
  if (message.startsWith("Invalid field evidence: ") && /^(records\[\d+\]\.)?\w+$/.test(detail))
    return tr("字段无效：{0}", "Invalid field: {0}", [detail]);
  return tr("请检查 JSON 文件格式。", "Check the JSON file format.");
}

export function FieldHoldoutPanel() {
  const [report,setReport]=useState<FieldHoldoutReport|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const sequence=useRef(0);
  async function readFile(file: File) {
    const request=++sequence.current;
    setReport(null);setError("");setBusy(true);
    try {
      if(file.size>10*1024*1024) throw new Error("File exceeds 10 MiB");
      const next=buildFieldHoldoutReport(JSON.parse(await file.text()),BUILD_METADATA.engineVersion);
      if(request===sequence.current)setReport(next);
    } catch(e) {
      if(request===sequence.current)setError(e instanceof Error?e.message:"Invalid file");
    } finally {if(request===sequence.current)setBusy(false);}
  }
  const status=report?.status;
  const statusLabel=status==="version-mismatch"?tr("版本不匹配","Engine version mismatch"):status==="target-met-on-sample"?tr("导入样本达到数值目标（证据待认证）","Imported sample meets numerical target (evidence unverified)"):status==="target-not-met-on-sample"?tr("导入样本未达到数值目标","Imported sample misses target"):tr("证据不足，尚未验证","Insufficient evidence; not validated");
  return <section style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:12,padding:18,minWidth:0}}>
    <h2 style={{margin:"0 0 6px",fontSize:16}}>{tr("真实工厂独立实装验收","Independent factory loading validation")}</h2>
    <p style={{fontSize:12,color:"#475569",margin:"0 0 12px"}}>{tr("导入冻结预测与实装记录，按出运批次隔离校准集和验收集。目标：至少 100 个不同出运批次，WAPE ≤3%。软件不能认证文件中的现场证据，不代表全部货物的安全或准确性承诺。文件仅在本地浏览器处理。","Import frozen predictions and actual loading records. Calibration and holdout are separated by shipment. Target: at least 100 distinct shipments and WAPE ≤3%. Evidence is self-reported, not authenticated or a safety guarantee. Files stay in this browser.")}</p>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
      <button type="button" style={buttonStyle} onClick={()=>download(downloadName(tr("下载空白 JSON 模板","Download empty JSON template"),"json"),{schema:FIELD_HOLDOUT_SCHEMA,datasetId:"",frozenEngineVersion:BUILD_METADATA.engineVersion,records:[]})}>{tr("下载空白 JSON 模板","Download empty JSON template")}</button>
      <style>{`.field-holdout-picker:focus-within { outline: 2px solid #0f766e; outline-offset: 3px; }`}</style>
      <label className="field-holdout-picker" style={{...buttonStyle,position:"relative",maxWidth:"100%",overflowWrap:"anywhere"}}>
        {tr("导入验收记录","Import evidence records")} (JSON)
        <input type="file" aria-label={tr("导入实装验收 JSON","Import field holdout JSON")} accept=".json,application/json" disabled={busy}
          style={{position:"absolute",inset:0,width:"100%",height:"100%",opacity:0,cursor:busy?"wait":"pointer"}}
          onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void readFile(f);}}/>
      </label>
      {report&&<button type="button" style={buttonStyle} onClick={()=>download(downloadName(tr("真实工厂独立实装验收","Independent factory loading validation"),"json"),report)}>{tr("导出验收报告","Export validation report")}</button>}
    </div>
    <details style={{marginTop:10,fontSize:12,color:"#475569",overflowWrap:"anywhere"}}><summary>{tr("记录字段与采集要求","Record fields and collection rules")}</summary><p>{tr("每条记录包含：出运批次、柜号、数据集用途、冻结预测时间和实装记录时间、预测箱数和实装箱数、是否完成装柜及是否受容量限制、现场证据编号、产品族、包装版本、工厂。请先冻结预测，实际装柜后再登记；同批次不得跨校准集和验收集。","One record per container in a shipment: freeze predictions before loading, then record actuals. Do not reuse shipments between calibration and holdout.")}</p><code>shipmentId, containerId, split (calibration/holdout), predictionFrozenAt, actualRecordedAt (UTC ISO), predictedCartons, actualCartons, loadCompleted (boolean), capacityLimited (boolean), evidenceRef, productFamily, packagingRevision, site</code></details>
    {busy&&<p role="status">{tr("正在验证文件…","Validating file…")}</p>}
    {error&&<p role="alert" style={{color:"#b91c1c",fontSize:12,overflowWrap:"anywhere"}}>{tr("导入失败：","Import failed:")} {holdoutError(error)}</p>}
    <p role="status" style={{fontWeight:600,fontSize:13,color:status==="target-not-met-on-sample"||status==="version-mismatch"?"#b91c1c":"#475569"}}>{statusLabel}</p>
    {report&&<>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,140px),1fr))",gap:8}}>
        {[[tr("有效出运批次","Eligible shipments"),`${report.metrics.shipments} / ${FIELD_HOLDOUT_TARGET.minimumShipments}`],[tr("有效柜数","Eligible containers"),String(report.metrics.containers)],["WAPE",fmt(report.metrics.wapePct,"%")],[tr("有符号偏差","Signed bias"),fmt(report.metrics.biasPct,"%")],[tr("平均绝对箱数误差","MAE cartons"),fmt(report.metrics.maeCartons)],[tr("P95 相对绝对误差","P95 relative error"),fmt(report.metrics.p95AbsoluteErrorPct,"%")]].map(([label,value])=><div key={label} style={{padding:10,background:"#f8fafc",borderRadius:8,border:"1px solid #e2e8f0"}}><div style={{fontSize:11,color:"#475569"}}>{label}</div><strong style={{fontSize:18}}>{value}</strong></div>)}
      </div>
      <p style={{fontSize:12,color:"#475569"}}>{tr("引擎版本","Engine")}: {report.frozenEngineVersion} · {tr("校准记录（不计入）","Calibration excluded")}: {report.calibrationRecords} · {tr("排除：未完成 / 货量不足 / 实装零箱","Excluded: incomplete / demand-limited / zero actual")}: {report.excluded.incomplete} / {report.excluded.demandLimited} / {report.excluded.zeroActual} · {tr("高估 / 低估 / 完全一致","Over / Under / Exact")}: {report.metrics.overpredicted} / {report.metrics.underpredicted} / {report.metrics.exact}</p>
      <div style={{overflowX:"auto",maxHeight:320,overflowY:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}><thead><tr><th style={{textAlign:"start",padding:8}}>{tr("产品族","Product family")}</th><th>{tr("柜数","Containers")}</th><th>WAPE</th><th>{tr("偏差","Bias")}</th></tr></thead><tbody>{report.byFamily.map(r=><tr key={r.family} style={{borderTop:"1px solid #e2e8f0"}}><td style={{padding:8,overflowWrap:"anywhere"}}>{r.family}</td><td style={{textAlign:"center"}}>{r.metrics.containers}</td><td style={{textAlign:"center"}}>{fmt(r.metrics.wapePct,"%")}</td><td style={{textAlign:"center"}}>{fmt(r.metrics.biasPct,"%")}</td></tr>)}</tbody></table></div>
    </>}
  </section>;
}
