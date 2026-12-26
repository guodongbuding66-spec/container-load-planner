"use client";
import { downloadName } from "../lib/packing/download-name";
import {MeasuredUnitRepack} from "./measured-unit-repack";
import {useEffect,useRef,useState} from "react";
import {axleReactions,emptyEngineeringDocument,engineeringKey,parseAxleProfile,parseEngineeringDocument,parseUnitMeasurement,reviewUnitMeasurements,type EngineeringDocument,type AxleProfile,type UnitMeasurement} from "../lib/packing/engineering-checks";
import {deliveryIdentityState} from "../lib/packing/delivery-identity";
import {palletEnvelopeTop} from "../lib/packing/deck-support";
import type {PackingResult,ProductInput} from "../lib/packing/types";
import {ToolSummary} from "./workflow-tools";
import {FeatureDialog} from "./feature-dialog";
import {tr,useLanguage} from "./language";
const error=(e:unknown)=>{const [zh,en]=(e instanceof Error?e.message:String(e)).split(" / ");return tr(zh,en??zh);};
function download(name:string,contents:string){const url=URL.createObjectURL(new Blob([contents],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const status=(s:string)=>s==="pass"?tr("模型范围内未见超限","No exceedance within this model"):s==="fail"?tr("发现冲突或超限","Conflict or exceedance found"):tr("资料不足，未核验","Insufficient data; unverified");
type Props={plan:PackingResult;disabled:boolean;products?:ProductInput[];onAdopt?:(plan:PackingResult)=>void|boolean;sourceReady?:boolean;onDraft?:(plan:PackingResult,open:boolean)=>void;getDocument?:(key:string)=>EngineeringDocument|undefined;onDocument?:(key:string,d:EngineeringDocument)=>void};
const axleFields=[['wheelbaseMm','前后支点间距 mm','Support spacing mm'],['containerNoseMm','柜头相对前支点位置 mm（可负）','Nose relative to front support mm (signed)'],['frontEmptyKg','前支点实测空载 kg','Front empty reaction kg'],['rearEmptyKg','后支点实测空载 kg','Rear empty reaction kg'],['frontLimitKg','前支点额定上限 kg（未知留空）','Front rating kg (blank if unknown)'],['rearLimitKg','后支点额定上限 kg（未知留空）','Rear rating kg (blank if unknown)'],['grossLimitKg','整车额定总重 kg（未知留空）','Gross rating kg (blank if unknown)'],['payloadCenterFromNoseMm','已知整载重心距柜头 mm（可留空）','Known full payload CG from nose mm (optional)']] as const;
const couplingFields=[
 ["hitchMm","牵引销相对前支点 mm","Hitch from front support mm",false],
 ["trailerSupportMm","挂车轴组相对前支点 mm","Trailer group from front support mm",false],
 ["trailerEmptyKg","联接后挂车轴组实测空载 kg","Coupled empty trailer group kg",false],
 ["trailerLimitKg","挂车轴组额定上限 kg","Trailer group rating kg",true],
 ["emptyPinKg","实测空载销荷 kg","Measured empty hitch reaction kg",true],
 ["pinLimitKg","牵引销额定上限 kg","Hitch rating kg",true],
] as const;
export function AxleForm({value,onApply,disabled}:{value?:AxleProfile;onApply:(v:AxleProfile)=>string|void;disabled:boolean}){
 useLanguage();
 const [fields,setFields]=useState<Record<string,string>>(()=>Object.fromEntries([
  ...axleFields.map(([key])=>[key,value?.[key]==null?"":String(value[key])]),
  ...couplingFields.map(([key])=>[key,value?.coupling?.[key]==null?"":String(value.coupling[key])]),
  ["name",value?.name??""],["source",value?.source??""],["date",value?.date??""],
  ["axleGroups",value?.axleGroups?JSON.stringify(value.axleGroups,null,2):""],
 ]));
 const [model,setModel]=useState<AxleProfile["model"]>(value?.model??"rigid-two-supports"),[message,setMessage]=useState("");
 const edit=(key:string,value:string)=>setFields(old=>({...old,[key]:value}));
 const numeric=(key:string,optional=false)=>{
  const s=fields[key].trim();
  if(!s&&!optional)throw Error("请填写必填重量与支点尺寸 / Fill required masses and support dimensions");
  return s?Number(s):null;
 };
 const submit=()=>{
  try{
   const input=Object.fromEntries(axleFields.map(([key])=>[key,numeric(key,["frontLimitKg","rearLimitKg","grossLimitKg","payloadCenterFromNoseMm"].includes(key))]));
   const coupling=model==="articulated-three-supports"?Object.fromEntries(couplingFields.map(([key,,,optional])=>[key,numeric(key,optional)])):undefined;
   const axleGroups=fields.axleGroups.trim()?JSON.parse(fields.axleGroups):undefined;
   const warning=onApply(parseAxleProfile({name:fields.name,source:fields.source,date:fields.date,...input,model,coupling,axleGroups}));
   setMessage(warning||tr("静态模型已复核并保存。","Static model reviewed and saved."));
  }catch(e){setMessage(error(e));}
 };
 return <form onChange={()=>setMessage("")} onSubmit={e=>{e.preventDefault();submit();}}>
  <fieldset disabled={disabled} className="engineering-fields">
   <legend>{tr("车辆静态支承模型","Vehicle static support model")}</legend>
   <label>{tr("车辆／资料名称","Vehicle / profile name")}<input value={fields.name} maxLength={120} required onChange={e=>edit("name",e.target.value)}/></label>
   <label>{tr("轴荷模型","Axle model")}<select value={model} onChange={e=>setModel(e.target.value as AxleProfile["model"])}><option value="rigid-two-supports">{tr("刚性两支点静态模型","Rigid two-support static model")}</option><option value="articulated-three-supports">{tr("牵引车与半挂车静态模型","Articulated tractor and trailer")}</option></select></label>
   {axleFields.map(([key,zh,en])=><label key={key}>{tr(zh,en)}<input type="number" step="any" value={fields[key]} onChange={e=>edit(key,e.target.value)}/></label>)}
   {model==="articulated-three-supports"&&<>
    <p>{tr("所有纵向坐标相对牵引车前支点。牵引车空载反力须在挂车已联接、货物未装入时实测。","All longitudinal positions reference the tractor's front support. Weigh empty tractor reactions with the trailer coupled and the cargo absent.")}</p>
    {couplingFields.map(([key,zh,en,optional])=><label key={key}>{tr(zh,en)} {optional&&tr("（可留空）","(optional)")}<input type="number" step="any" value={fields[key]} onChange={e=>edit(key,e.target.value)}/></label>)}
   </>}
   <label>{tr("图纸与称重来源","Drawing and weighing source")}<input required maxLength={500} value={fields.source} onChange={e=>edit("source",e.target.value)}/></label>
   <label>{tr("资料日期","Source date")}<input required type="date" value={fields.date} onChange={e=>edit("date",e.target.value)}/></label>
   <section data-flat-group=""><h4>{tr("实测轴组分配（可选）","Measured per-axle shares (optional)")}</h4><p>{tr("按 front、rear、trailer 填写各轴的实测空载、增载份额和额定值。每组份额合计为 1，空载之和须等于轴组实测空载。","Use front, rear or trailer groups. Enter each axle's measured empty load, incremental share and rating. Shares sum to 1 and empty loads must match the group total.")}</p>
    <label>{tr("轴组资料 JSON","Axle group data JSON")}<textarea maxLength={16000} placeholder={'{"rear":[{"name":"A","emptyKg":0,"share":1,"limitKg":null}]}'} value={fields.axleGroups} onChange={e=>edit("axleGroups",e.target.value)}/></label>
   </section>
   <button className="button" type="submit">{tr("复核并保存静态轴荷","Review and save static reactions")}</button>
  </fieldset><p role="status">{message}</p>
 </form>;
}
const unitFields=[['length','实测整托长 mm','Measured unit length mm'],['width','实测整托宽 mm','Measured unit width mm'],['height','实测整托高 mm（含底座）','Measured unit height mm (with base)'],['noseProtrusion','向柜头侧突出 mm','Nose-side protrusion mm'],['leftProtrusion','向左侧突出 mm','Left protrusion mm'],['extraWeightKg','附件增加重量 kg（无则填 0）','Additional attachment mass kg (enter zero if none)']] as const;
export function UnitMeasurementForm({plan,palletId,value,onApply,disabled,onDirty}:{plan:PackingResult;palletId:string;value?:UnitMeasurement;onApply:(v:UnitMeasurement)=>string|void;disabled:boolean;onDirty?:(dirty:boolean)=>void}){
 useLanguage();const p=plan.pallets!.find(p=>p.id===palletId)!,height=palletEnvelopeTop(p,plan.placements.filter(b=>b.palletIds?.includes(p.id)))-p.z;
 const [fields,setFields]=useState<Record<string,string>>(()=>({length:String(value?.length??p.dx),width:String(value?.width??p.dy),height:String(value?.height??height),noseProtrusion:String(value?.noseProtrusion??0),leftProtrusion:String(value?.leftProtrusion??0),extraWeightKg:value?String(value.extraWeightKg):"",source:value?.source??"",date:value?.date??""})),[included,setIncluded]=useState(value?.weightIncluded??true),[message,setMessage]=useState("");
 return <form onChange={()=>{onDirty?.(true);setMessage("");}} onSubmit={e=>{e.preventDefault();try{const numeric=Object.fromEntries(unitFields.map(([key])=>{if(!fields[key].trim())throw Error("请明确填写尺寸与附件重量 / Explicitly enter dimensions and attachment mass");return [key,Number(fields[key])];}));const warning=onApply(parseUnitMeasurement(plan,{...fields,...numeric,palletId,weightIncluded:included}));onDirty?.(false);setMessage(warning||tr("实测资料已复核并保存。","Measured data reviewed and saved."));}catch(e){setMessage(error(e));}}}><p>{tr("尺寸预填为标称值，必须实测后填写来源。尺寸按当前柜内长、宽、高方向填写；突出量以原托盘柜头侧、左侧为基准。","Dimensions start with nominal values; measure and cite the source. Use current container length, width and height axes. Protrusions are relative to the original deck nose and left edges.")}</p><fieldset disabled={disabled} className="engineering-fields"><legend>{palletId}</legend>{unitFields.map(([key,zh,en])=><label key={key}>{tr(zh,en)}<input type="number" step="any" required min={['length','width','height'].includes(key)?1:0} value={fields[key]} onChange={e=>setFields({...fields,[key]:e.target.value})}/></label>)}<label><input type="checkbox" checked={included} onChange={e=>setIncluded(e.target.checked)}/>{tr("附件重量已包含在计划重量中","Attachment mass already included in planned mass")}</label><label>{tr("测量来源","Measurement source")}<input required maxLength={500} value={fields.source} onChange={e=>setFields({...fields,source:e.target.value})}/></label><label>{tr("测量日期","Measurement date")}<input type="date" required value={fields.date} onChange={e=>setFields({...fields,date:e.target.value})}/></label><button className="button" type="submit">{tr("复核并保存整托实测","Review and save measured unit")}</button></fieldset><p role="status">{message}</p></form>;
}
export function EngineeringChecks(props:Props){
 useLanguage();const {plan}=props,ready=deliveryIdentityState(plan)==="current"&&plan.workflow!=="pallet-only"&&plan.validation.valid&&plan.metrics.loadedCount===plan.placements.length;
 return <details className="upgrade-panel"><ToolSummary kind="bearing" title={tr("整托实测与静态轴荷复核","Measured units and static axle review")} description={tr("对照当前交付版本，复核实测外包络与车辆静态轴荷。","Review measured envelopes and static vehicle reactions against this delivery revision.")}/><div className="upgrade-body"><p>{tr("工程记录不包含在工作区备份中，请单独导出。整托试算不改变原箱位、数量或计划重量。","Engineering records are separate from workspace backups; export them separately. Measured trials do not change positions, counts or planned mass.")}</p>{ready?<EngineeringWorkspace key={engineeringKey(plan)} {...props}/>:<p>{tr("请先登记完整有效的当前交付版本。","Issue a complete valid current delivery revision first.")}</p>}</div></details>;
}
export function EngineeringWorkspace({plan,disabled,getDocument,onDocument,products,onAdopt,onDraft,sourceReady}:Props){
 useLanguage();const [unitDraft,setUnitDraft]=useState(false);const key=engineeringKey(plan),[initial]=useState(()=>{let raw:string|null=null,warning="";let memory:EngineeringDocument|undefined;try{const m=getDocument?.(key);if(m)memory=parseEngineeringDocument(plan,JSON.stringify(m));}catch(e){return {doc:emptyEngineeringDocument(plan),raw:null,blocked:error(e),warning:""};}try{raw=localStorage.getItem(key);}catch{warning=tr("浏览器保存不可用，本页保留资料，请导出备份。","Browser storage is unavailable; this page retains the data. Export a backup.");}try{const stored=raw?parseEngineeringDocument(plan,raw):undefined;return {doc:memory??stored??emptyEngineeringDocument(plan),raw,blocked:"",warning};}catch(e){return {doc:emptyEngineeringDocument(plan),raw,blocked:error(e),warning};}}),[doc,setDoc]=useState(initial.doc),[message,setMessage]=useState(initial.warning),[pending,setPending]=useState<EngineeringDocument|null>(null),[showText,setShowText]=useState(false),[selected,setSelected]=useState(plan.pallets?.[0]?.id??"");
 const lastRaw=useRef(initial.raw),input=useRef<HTMLInputElement>(null);useEffect(()=>{if(!initial.blocked)onDocument?.(key,doc);},[key,doc,onDocument,initial.blocked]);
 // A local save must keep the form mounted so its status is announced.
 // An imported record replaces the draft and reinitializes both editors.
 const [importVersion,setImportVersion]=useState(0);
 const commit=(next:EngineeringDocument)=>{const checked=parseEngineeringDocument(plan,JSON.stringify(next));let current:string|null=null,available=true;try{current=localStorage.getItem(key);}catch{available=false;}if(available&&current!==lastRaw.current)throw Error("其他页面已更新记录，请重新打开复核后再保存 / Another page changed these records; reopen and review before saving");let warning="";try{if(!available)throw Error();const raw=JSON.stringify(checked);localStorage.setItem(key,raw);lastRaw.current=raw;}catch{warning=tr("浏览器保存失败，本页保留资料，请导出备份。","Browser save failed; this page retains the data. Export a backup.");}setDoc(checked);onDocument?.(key,checked);setMessage("");return warning;};
 const axle=doc.axle?axleReactions(plan,doc.axle):null,units=plan.palletization?reviewUnitMeasurements(plan,doc.units):null,blocked=disabled||!!initial.blocked;
 return <div className="engineering-workspace"><p>{doc.context.planId} · {doc.context.revisionId}</p>{initial.blocked&&<p role="alert">{initial.blocked} · {tr("原始记录保留，已阻止覆盖。","Original records preserved; overwriting is blocked.")}</p>}{initial.blocked&&initial.raw&&<button className="button" onClick={()=>download(downloadName(tr("下载无法读取的原始记录","Download unreadable original records"),"json"),initial.raw!)}>{tr("下载无法读取的原始记录","Download unreadable original records")}</button>}
 <p>{tr("静态轴荷按录入的支点、空载反力及完整货物重心计算。几何重心按均匀密度估算，可输入实测值。动态载荷、道路许可和结构强度需另行核验。","Static reactions use entered support positions, empty reactions and the complete cargo center of mass. Geometric centers assume uniform density; measured centers may be entered. Dynamic loads, road approvals and structural strength require separate evidence.")}</p>
 <AxleForm key={importVersion} value={doc.axle} disabled={blocked} onApply={axle=>commit({...doc,axle})}/>{axle?<div className="engineering-report"><strong>{status(axle.state)}</strong><p>{tr("前支点","Front support")}: {axle.frontKg.toFixed(2)} kg · {tr("后支点","Rear support")}: {axle.rearKg.toFixed(2)} kg · {tr("总重","Gross mass")}: {axle.grossKg.toFixed(2)} kg</p><p>{tr("超限（前／后／总重）","Exceedance (front / rear / gross)")}: {[axle.frontExcessKg,axle.rearExcessKg,axle.grossExcessKg].map(n=>n===null?tr("未知","Unknown"):n.toFixed(2)).join(" / ")} kg · {tr("支点离地趋势","Uplift tendency")}: {axle.uplift?tr("有","Yes"):tr("未见","Not found")}</p>{axle.trailer&&<p>{tr("挂车轴组","Trailer group")} {axle.trailer.loadKg.toFixed(2)} kg · {tr("牵引销","Hitch")} {axle.trailer.pinKg?.toFixed(2)??tr("未知","Unknown")} kg</p>}{axle.axles&&<ul>{axle.axles.map(a=><li key={`${a.group}/${a.name}`}>{a.name} · {a.loadKg.toFixed(2)} kg · {tr("额定","Rating")} {a.limitKg??tr("未知","Unknown")} kg</li>)}</ul>}</div>:<p>{tr("尚无车辆实测资料，轴荷未核验。","No vehicle data supplied; axle reactions unverified.")}</p>}
 {units?<><h3>{tr("整托实测复核","Measured unit review")}</h3><label>{tr("选择整托","Select unit")}<select value={selected} onChange={e=>{setSelected(e.target.value);setUnitDraft(false);}}>{plan.pallets?.map(p=><option key={p.id}>{p.id}</option>)}</select></label>{selected&&<UnitMeasurementForm key={importVersion+"/"+selected} plan={plan} palletId={selected} value={doc.units.find(r=>r.palletId===selected)} disabled={blocked} onDirty={setUnitDraft} onApply={reading=>commit({...doc,units:[...doc.units.filter(r=>r.palletId!==reading.palletId),reading]})}/>}<p><strong>{status(units.geometryState)}</strong> · {tr("试算载重／超限","Trial payload / excess")}: {units.trialPayloadKg.toFixed(2)} / {units.excessKg.toFixed(2)} kg</p><p>{tr("附件试算重量未采用到主方案，静态轴荷仍使用主方案计划重量。","Trial attachment mass is not adopted into the main plan; static reactions still use planned mass.")}</p><div className="upgrade-table-wrap"><table><thead><tr><th>{tr("整托","Unit")}</th><th>{tr("保守外包络 mm","Conservative envelope mm")}</th><th>{tr("状态与原因","Status and reasons")}</th><th>{tr("来源","Source")}</th></tr></thead><tbody>{units.units.map(u=><tr key={u.id}><td>{u.id}</td><td>{u.dx} × {u.dy} × {u.dz}</td><td>{status(u.state)} {u.reasons.map(r=>r==="boundary-or-door"?tr("边界或门洞不足","Boundary or door clearance"):r.startsWith("unit:")?tr("与整托相交","Unit collision")+r.slice(4):r.startsWith("gap:")?tr("单元间隙不足","Unit gap insufficient")+r.slice(3):r.startsWith("loose:")?tr("与散箱相交","Loose carton collision")+r.slice(5):tr("与保留区域相交","Region collision")+r.slice(6)).join(" · ")}</td><td>{u.reading?.source??tr("未实测","Not measured")} {u.reading?.date}</td></tr>)}</tbody></table></div></>:<p>{tr("主方案没有预打托单元，整托实测不适用。","No prebuilt units in this plan; measured unit review is unavailable.")}</p>}
 {products&&onAdopt&&<MeasuredUnitRepack plan={plan} document={doc} products={products} disabled={blocked||unitDraft} onAdopt={onAdopt} onDraft={onDraft} sourceReady={sourceReady}/>}
 <div className="upgrade-actions"><button className="button" disabled={blocked} onClick={()=>{try{download(downloadName(tr("整托实测与静态轴荷复核","Measured units and static axle review"),"json"),JSON.stringify(parseEngineeringDocument(plan,JSON.stringify(doc)),null,2));}catch(e){setMessage(error(e));}}}>{tr("导出工程复核备份","Export engineering review")}</button><button className="button" disabled={blocked} onClick={()=>setShowText(v=>!v)}>{tr("显示工程备份文本","Show engineering backup text")}</button><button className="button" disabled={blocked} onClick={()=>input.current?.click()}>{tr("导入工程复核备份","Import engineering review")}</button></div>{showText&&<textarea readOnly aria-label={tr("工程复核完整备份","Complete engineering backup")} value={JSON.stringify(doc,null,2)}/>}<input ref={input} type="file" hidden accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f)return;try{if(f.size>2*1024*1024)throw Error("文件超过 2 MB / File exceeds 2 MB");setPending(parseEngineeringDocument(plan,await f.text()));}catch(e){setMessage(error(e));}}}/><p role="status">{message}</p>
 {pending&&<FeatureDialog title={tr("审阅替换工程复核记录","Review engineering replacement")} onClose={()=>setPending(null)}><p>{tr("导入将替换当前工程记录。请先导出当前备份。","Import replaces the current engineering records. Export the current backup first.")}</p><p>{pending.context.revisionId} · {pending.units.length} {tr("条实测","measurements")} · {pending.axle?.name??tr("无车辆资料","No vehicle profile")}</p><button className="button" onClick={()=>{try{const warning=commit(pending);setMessage(warning);setImportVersion(v=>v+1);setUnitDraft(false);setPending(null);}catch(e){setMessage(error(e));setPending(null);}}}>{tr("采用已审阅备份","Apply reviewed backup")}</button></FeatureDialog>}
 </div>;
}
