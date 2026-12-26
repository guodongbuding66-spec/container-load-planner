"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pencil, Rows3, RotateCcw } from "lucide-react";
import { palletSpecifications } from "../lib/packing/pallet-specifications";
import { capturePreparedPalletLayout, type PreparedPalletLayout } from "../lib/packing/prepared-pallet-layout";
import { palletPreviewInput, withPalletPreviewAppearance } from "../lib/packing/pallet-preview";
import type { PalletLayerTemplate } from "../lib/packing/pallet-layer";
import type { PackingRequest, PackingResult, PalletBuildOptions } from "../lib/packing/types";
import { PalletLayoutContact } from "./pallet-layout-contact";
import { SpaceModelPreview } from "./space-model-preview";
import type { PalletRecipePreview } from "../lib/packing/pallet-recipe";
import { FeatureDialog } from "./feature-dialog";
import { PalletManifest } from "./pallet-manifest";
import {FreePalletButton} from "./free-pallet-button";
import { PalletUnitPreviewScene, PalletUnitViewer } from "./pallet-unit-viewer";
import { PalletOrderConsolidationButton } from "./pallet-order-consolidation";
import {catalogName, tr, trText, useLanguage } from "./language";

type Props = {
  request: PackingRequest; value: PalletBuildOptions; specId: string; disabled: boolean; active?: boolean;
  reference?: PalletRecipePreview;
  appearance?: ReactNode; empty?: ReactNode; trialStatus?: string;
  preparedLayout?: PreparedPalletLayout; onPreparedLayoutChange?: (layout: PreparedPalletLayout | undefined) => void;
  layerTemplates?: PalletLayerTemplate[]; onLayerTemplatesChange?: (templates: PalletLayerTemplate[]) => void;
  onReadyChange?: (ready:boolean) => void;
};

type Preview = { key: string; attempt: number; plan?: PackingResult; error?: string };

export function PalletBuildPreview({request,value,specId,disabled,active=true,reference,appearance,empty,trialStatus,preparedLayout,onPreparedLayoutChange,layerTemplates,onLayerTemplatesChange,onReadyChange}:Props) {
  useLanguage();
  const [preview,setPreview] = useState<Preview>();
  const [attempt,setAttempt] = useState(0);
  const [showManifest,setShowManifest] = useState(false);
  const [sampleId,setSampleId] = useState("");
  const [editingId,setEditingId] = useState("");
  const automatic=request.workflow==="palletized" && request.products.some(p=>p.autoQuantity);
  const title = tr("实时打托预览","Live pallet preview");

  const {input,issue} = useMemo(() => {
    try {
      const input = palletPreviewInput(request,value,preparedLayout);
      const activeSpecs = palletSpecifications(value).some(s => s.maxPallets > 0);
      const hasCargo = request.products.some(p => p.autoQuantity || p.quantity > (value.looseQuantities?.[p.id] ?? 0));
      return {input: activeSpecs && hasCargo ? input : "",
        issue: !hasCargo ? "cargo" : !activeSpecs ? "stock" : ""};
    } catch (error) {
      return {input:"", issue:error instanceof Error ? error.message : String(error)};
    }
  }, [request,value,preparedLayout]);

  const matches = preview?.key === input && preview.attempt === attempt;
  useEffect(() => {
    if (!input || disabled || !active || matches) return;
    let cancelled = false;
    let worker: Worker | undefined;
    let deadline: number | undefined;
    const timer = window.setTimeout(() => {
      const publish = (next: Pick<Preview,"plan" | "error">) => {
        if (cancelled) return;
        window.clearTimeout(deadline);
        worker?.terminate();
        worker = undefined;
        setPreview({key:input,attempt,...next});
      };
      try {
        const inspection = JSON.parse(input) as PackingRequest;
        const build = inspection.palletBuild!;
        worker = new Worker(new URL("../lib/packing/palletize.worker.ts",import.meta.url),{type:"module"});
        worker.onmessage = e => e.data.ok ? publish({plan:e.data.result.plan}) : publish({error:e.data.error});
        worker.onerror = worker.onmessageerror = () => publish({error:"worker"});
        deadline = window.setTimeout(() => publish({error:"timeout"}),45_000);
        worker.postMessage({request:inspection,config:build.config,mix:build.mix,limit:build.maxPallets,build});
      } catch (error) {
        publish({error:error instanceof Error ? error.message : String(error)});
      }
    }, 260);
    return () => { cancelled = true; window.clearTimeout(timer); window.clearTimeout(deadline); worker?.terminate(); };
  },[input,attempt,disabled,active,matches]);
  const current = matches ? preview.plan : undefined;
  const plan = useMemo(() => current && !disabled ? withPalletPreviewAppearance(current,value) : undefined, [current,disabled,value]);
  // The same immutable placement snapshot feeds inspection, projections and all edit actions.
  const fresh = !!current && !disabled;
  const ready = fresh&&current.validation.valid || !disabled&&issue==="cargo"&&request.workflow==="palletized"&&request.products.some(p=>p.quantity>0);
  useEffect(()=>{onReadyChange?.(ready);return ()=>onReadyChange?.(false);},[ready,onReadyChange]);
  const loadedUnits = useMemo(() => new Set(plan?.placements.flatMap(b => b.palletIds ?? [])),[plan]);
  const units = plan?.pallets?.filter(p => (p.specificationId ?? "primary") === specId && loadedUnits.has(p.id)) ?? [];
  const sample = units.find(p => p.id === sampleId) ?? units[0];
  const example = !disabled && !preparedLayout && !sample && (plan?.validation.valid || issue==="stock")
    ? reference : undefined;
  const sampleCartons=new Map<string,number>();
  if(sample&&plan)for(const carton of plan.placements){
    if(carton.palletIds?.[0]===sample.id)sampleCartons.set(carton.sku,(sampleCartons.get(carton.sku)??0)+1);
  }
  const stagedProducts = useMemo(() => input ? (JSON.parse(input) as PackingRequest).products : [], [input]);
  const error = matches ? preview.error : "";
  const selectedSpec = palletSpecifications(value).find(s=>s.id===specId);
  const status = disabled ? trialStatus||tr("完成当前输入后自动更新预览。","Complete the current input to refresh the preview.")
    : issue === "cargo" ? tr("在货物清单中添加待打托的箱子。","Add cartons for palletizing in the cargo list.")
    : issue === "stock" ? tr("至少一种包装需要有库存。","Enter stock for at least one packaging specification.")
    : issue ? trText(issue)
    : error === "timeout" ? tr("托内试排超时。当前显示包装结构，可重试试排。","Layout timed out. The packaging model is visible while you retry.")
    : error === "worker" ? tr("预览生成失败，请重试。","Preview failed. Please retry.")
    : error ? trText(error)
    : !matches ? tr("正在试排托内货物…","Arranging cartons…")
    : !sample && current && selectedSpec?.maxPallets===0 ? tr("此规格库存为 0，请在包装规格与库存中调整。","This specification has no stock. Check packaging availability.")
    : !sample && current && automatic ? tr("本规格未装入整托。请检查柜内余位、适用货物和托盘上限。","No complete unit of this specification was loaded. Check free space, eligible cargo and pallet limits.")
    : !sample && current ? tr("本规格没有生成整托，请检查适用货物和尺寸。","No pallets for this specification. Check eligible cargo and dimensions.") : "";

  const adopt = (next: PackingResult) => {
    onPreparedLayoutChange?.(capturePreparedPalletLayout(next));
    setEditingId("");
  };

  return <section id="pallet-build-preview" className="pallet-build-preview live-pallet-preview" aria-label={title}>
    <header className="live-preview-heading">
      <h3>{title}</h3>
      {plan&&<strong>{tr("当前规格","This specification")} · {units.length} {tr("托","pallets")}</strong>}
      {preparedLayout && <span>{tr("已采用人工布置","Manual layout applied")}</span>}
    </header>
    {plan && <dl className="live-preview-metrics">
      <div><dt>{tr("全单已打托","All palletized cartons")}</dt><dd>{plan.placements.filter(b=>b.palletIds?.length).length.toLocaleString()} <small>{tr("箱","cartons")}</small></dd></div>
      <div><dt>{tr("全单托数","All pallets")}</dt><dd>{loadedUnits.size}</dd></div>
      <div><dt>{automatic?tr("未入柜","Not loaded"):tr("待打托","Remaining")}</dt><dd>{plan.summaries.reduce((n,s) => n+s.unloaded,0).toLocaleString()} <small>{tr("箱","cartons")}</small></dd></div>
    </dl>}
    {plan&&plan.summaries.some(s=>s.unloaded>0)&&<p className="cargo-space-warnings" role="status">{automatic?tr("尚未入柜","Not loaded"):tr("仍有货物未打托","Cargo still awaiting pallets")}: {plan.summaries.filter(s=>s.unloaded>0).map(s=>`${s.sku} × ${s.unloaded}`).join(" · ")}</p>}
    {status && <p className="pallet-build-preview-status" role={error?"alert":"status"}>{status}</p>}
    {error && !disabled && <button type="button" className="button small" onClick={()=>setAttempt(v=>v+1)}><RotateCcw size={14}/>{tr("重试预览","Retry preview")}</button>}
    {sample && plan ? <>
      {sampleCartons.size>0&&<ul className="pallet-preview-contents" aria-label={tr("当前托内箱型","Cartons on selected pallet")}>
        {[...sampleCartons].map(([sku,count])=><li key={sku}>{sku} <b>× {count}</b></li>)}
      </ul>}
      {active && !(editingId && fresh) && !showManifest && <PalletUnitPreviewScene result={plan} id={sample.id} actions={appearance} products={stagedProducts}/>}
      {active&&fresh&&plan.placements.some(b=>b.palletIds?.includes(sample.id))&&plan.placements.filter(b=>b.palletIds?.includes(sample.id)).every(b=>{const prod=stagedProducts.find(p=>p.id===b.productId);return !!prod&&!prod.solidModel&&(!prod.cargoType||prod.cargoType==="carton")&&(!prod.cargoShape||prod.cargoShape==="box")&&!b.supportOnly&&!b.nestedDepth;})&&<PalletLayoutContact key={sample.id} pallet={sample} rows={plan.placements.filter(b=>b.palletIds?.includes(sample.id))}/>}
      <div className="pallet-preview-selection">
        <label className="pallet-preview-sample">{tr("预览托盘","Preview pallet")}
          <select value={sample.id} onChange={e=>setSampleId(e.target.value)}>
            {units.map((p,i)=><option key={p.id} value={p.id}>{tr("第 {0} 托","Pallet {0}",[i+1])} · {catalogName(p)}</option>)}
          </select>
        </label>
        <div className="packaging-preview-actions">
          {!automatic && onPreparedLayoutChange && <FreePalletButton id={sample.id} plan={plan} products={stagedProducts} disabled={!fresh} onAdopt={adopt}/>}
          {!automatic && onPreparedLayoutChange && <button className="button small" disabled={!fresh} type="button" onClick={()=>setEditingId(sample.id)}><Pencil size={14}/>{tr("编辑托内摆放","Edit pallet layout")}</button>}
          <button type="button" className="button ghost small" disabled={!fresh} onClick={()=>setShowManifest(true)}><Rows3 size={14}/>{tr("查看打托清单","View pallet manifest")}</button>
          {!automatic && onPreparedLayoutChange && (!plan.palletization?.oneKitPerPallet||plan.placements.some(box=>!box.setCode)) && <PalletOrderConsolidationButton plan={plan} products={stagedProducts} disabled={!fresh} preparation onAdopt={adopt}/>}
        </div>
      </div>
    </> : active ? <>{appearance}{example ? <div className="recipe-example">
      <strong>{tr("单托示意 · 不计入全单","Sample only · excluded from totals")}</strong>
      <p>{[...new Set(example.placements.map(b=>b.sku))].join(" · ")} · {example.placements.length} {tr("箱","cartons")}</p>
      <SpaceModelPreview pallet={example.config} trial={example}/>
    </div> : empty}</> : null}
    {automatic&&<p className="helper-text">{tr("先装固定订单，余位按专用方案补整托。","Fixed orders load first. Auto-fill uses complete pallets and prefers dedicated recipes.")}</p>}
    {!sample&&plan&&loadedUnits.size>0&&<button type="button" className="button small" onClick={()=>setShowManifest(true)}>{tr("查看全单打托清单","View full pallet manifest")}</button>}
    {preparedLayout && onPreparedLayoutChange && <button type="button" className="button ghost small" onClick={()=>onPreparedLayoutChange(undefined)}>{tr("恢复自动打托","Return to automatic palletizing")}</button>}
    {showManifest && plan && <FeatureDialog title={tr("打托清单","Pallet manifest")} wide onClose={()=>setShowManifest(false)}>
      <PalletManifest result={plan} initiallyOpen/>
    </FeatureDialog>}
    {editingId && plan && fresh && <PalletUnitViewer preparation result={plan} id={editingId} products={stagedProducts}
      layerTemplates={layerTemplates} onLayerTemplatesChange={onLayerTemplatesChange} onAdopt={adopt} onClose={()=>setEditingId("")}/>}
  </section>;
}
