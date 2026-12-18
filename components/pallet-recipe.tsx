"use client";

import { recipeDeadline } from "../lib/packing/recipe-deadline";
import { PalletLoadViews } from "./pallet-load-views";
import {UnitStackingSettings} from "./unit-stacking-settings";
import type {UnitStacking} from "../lib/packing/unit-stacking";
import { useEffect, useState } from "react";
import { parseNumericDraft } from "../lib/packing/numeric-draft";
import { packagingInterior } from "../lib/packing/packaging";
import { packagingGroupKey } from "../lib/packing/packaging-choice";
import { normalizedSetCode, normalizedUnitsPerSet } from "../lib/packing/set-utils";
import { canSuggestPalletSize, initialPalletRecipeCartons, redesignPalletRecipeSpec, palletRecipeGroups, type PalletRecipePatch, type PalletRecipeInput, type PalletRecipePreview } from "../lib/packing/pallet-recipe";
import { MAX_CARTONS_PER_PALLET, MAX_PACKAGING_SPECIFICATIONS, palletSpecifications } from "../lib/packing/pallet-specifications";
import type { FloorPalletConfig, PackingRequest, PalletBuildSpecification } from "../lib/packing/types";
import { tr, trText, useLanguage } from "./language";

import {useDisplayMeasures} from "./workbench-units";

type Props = {
  request: PackingRequest;
  spec: PalletBuildSpecification;
  disabled: boolean;
  onApply: (patch: PalletRecipePatch) => void;
  onPendingChange?: (pending: boolean) => void;
  onTrialPreview?: (preview: PalletRecipePreview | undefined) => void;
  onTrialStatus?: (message:string)=>void;
  initialCartons?: number;
  applyLabel?: string;
  onFineTune?: (patch: PalletRecipePatch) => void;
};

type FineField = "length" | "width" | "height" | "maxCargoHeight";
type FineDraft = {config:FloorPalletConfig; values:Record<FineField,string>};
const fineFields:FineField[] = ["length","width","height","maxCargoHeight"];

export function usePalletRecipe({request, spec, disabled, onApply, onPendingChange, initialCartons}: Props) {
  const [draft, setDraft] = useState(String(initialCartons ?? spec.cartonLimit ?? ""));
  const [redesigned, setRedesigned] = useState(initialCartons !== undefined && !canSuggestPalletSize(spec.config));
  const defaultStacking = spec.config.crateBearing?.policy==="prohibited"
    ? {enabled:false,maxLayers:0}
    : spec.config.unitStacking??{enabled:true,maxLayers:0};
  const [stackingDraft,setStacking]=useState<UnitStacking>();
  const stacking=stackingDraft??defaultStacking;
  const [quantityDirty,setQuantityDirty]=useState(false);
  const [automaticQuantity,saveAutomaticQuantity]=useState(true);
  const setAutomaticQuantity=(value:boolean)=>{saveAutomaticQuantity(value);setQuantityDirty(true);};
  const [stackingValid,setStackingValid]=useState(true);
  const [fine, setFine] = useState<FineDraft>();
  const fineNumbers = fineFields.map(field=>parseNumericDraft(fine?.values[field]??"",{min:1,max:100000}));
  const fineInvalid = !!fine && fineNumbers.some(n=>n.state!=="valid");
  const sourceSpec = redesigned ? redesignPalletRecipeSpec(spec) : spec;
  const baseSpec={...sourceSpec,config:{...sourceSpec.config,unitStacking:stacking}};
  const recipeSpec = fine && !fineInvalid ? {...baseSpec,config:{...fine.config,unitStacking:stacking,
    ...Object.fromEntries(fineFields.map((field,i)=>[field,fineNumbers[i].state==="valid"?fineNumbers[i].value:0]))}} : baseSpec;
  const canRedesign = !request.palletBuild || palletSpecifications(request.palletBuild).length < MAX_PACKAGING_SPECIFICATIONS;
  const [selected, setSelected] = useState("");
  const [method, setMethod] = useState<PalletRecipeInput["mode"]>(initialCartons !== undefined ? "suggest" : spec.cartonLimit ? "current" : "suggest");
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{key:string; attempt:number; preview?:PalletRecipePreview; error?:string; retryable?:boolean}>();
  const groups = palletRecipeGroups(request.products, undefined, request.palletBuild?.looseQuantities);
  const group = groups.find(items => packagingGroupKey(items[0]) === selected) ?? groups.find(items=>items.every(p=>spec.productIds?.includes(p.id))) ?? groups[0];
  const groupKey = group ? packagingGroupKey(group[0]) : "";
  const canSuggest = canSuggestPalletSize(recipeSpec.config);
  const mode = fine ? "current" : method;
  const savedSpecs=request.palletBuild?palletSpecifications(request.palletBuild):[spec];
  const exactSpec=group&&savedSpecs.find(s=>s.productIds?.length===group.length&&group.every(p=>s.productIds!.includes(p.id)));
  const sourceSpecForGroup=exactSpec??(group&&savedSpecs.find(s=>s.maxPallets>0&&s.productIds&&group.every(p=>s.productIds!.includes(p.id))))??spec;
  const sourceIds=sourceSpecForGroup.productIds??request.products.map(p=>p.id);
  const sourceCoversGroup=!!group&&group.every(p=>sourceIds.includes(p.id));
  const needsNewSpec=!!group&&!exactSpec&&(!sourceCoversGroup||sourceIds.some(id=>!group.some(p=>p.id===id)));
  const neededSlots=Number(needsNewSpec)+Number(redesigned&&sourceCoversGroup);
  const archiveBlocked = savedSpecs.length+neededSlots>MAX_PACKAGING_SPECIFICATIONS;
  const parsed = parseNumericDraft(draft, {integer:true, min:1, max:MAX_CARTONS_PER_PALLET});
  const cartons = parsed.state === "valid" ? parsed.value : undefined;
  const pending = !!stackingDraft || quantityDirty || redesigned || !!fine || cartons !== spec.cartonLimit || draft.trim() !== "" && mode === "suggest" || parsed.state === "invalid";
  const key = !disabled && stackingValid && !fineInvalid && !archiveBlocked && groupKey && cartons !== undefined
    ? JSON.stringify({request, spec:{...recipeSpec,productIds:group.map(p=>p.id)}, groupKey, cartons, mode} satisfies PalletRecipeInput)
    : "";
  const current = response?.key === key && response.attempt === attempt ? response : undefined;

  useEffect(() => {
    onPendingChange?.(pending);
    return () => onPendingChange?.(false);
  }, [onPendingChange, pending]);

  useEffect(() => {
    if (!key) return;
    let active = true;
    let worker: Worker | undefined;
    let deadline: ReturnType<typeof recipeDeadline> | undefined;
    const finish = (result: {preview?:PalletRecipePreview; error?:string; retryable?:boolean}) => {
      if (!active) return;
      active = false;
      worker?.terminate();
      worker = undefined;
      deadline?.cancel();
      setResponse({key, attempt, ...result});
    };
    const timer = window.setTimeout(() => {
      try {
        worker = new Worker(new URL("../lib/packing/palletize.worker.ts", import.meta.url), {type:"module"});
        worker.onmessage = e => {
          if (e.data?.recipeStarted) { deadline?.started(); return; }
          if (e.data.ok) finish({preview:e.data.result});
          else finish({error:e.data.error});
        };
        worker.onerror = worker.onmessageerror = () => finish({
          error:"打托预览运行中断，请重试 / The pallet preview worker was interrupted. Retry the preview.",
          retryable:true,
        });
        deadline = recipeDeadline(phase => finish({
          error: phase === "startup"
            ? "预览组件加载超时，请检查网络后重试 / Preview download timed out. Check the connection and retry."
            : "打托预览超时，可以重试或减少每托箱数 / Pallet preview timed out. Retry or reduce the carton count.",
          retryable:true,
        }));
        worker.postMessage({recipe:JSON.parse(key), notifyStart:true});
      } catch {
        finish({error:"无法启动打托预览，可以重试 / Could not start the pallet preview. You can retry.",retryable:true});
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
      deadline?.cancel();
      worker?.terminate();
    };
  }, [key,attempt]);

  const preview = current?.preview;
  const errors = archiveBlocked ? tr("包装规格已达上限，请先腾出一个位置保留旧包装。","Free one specification slot to retain the old packaging.")
    : fineInvalid ? tr("请填写有效的打托尺寸，范围为 1–100000 mm。","Enter valid pallet dimensions from 1 to 100000 mm.")
    : parsed.state === "invalid"
    ? tr("请输入 1–1000 的整数。","Enter a whole number from 1 to 1000.")
    : current?.error ? current.error.includes(" / ") ? tr(...current.error.split(" / ", 2) as [string, string]) : trText(current.error) : "";
  const fitsTarget = !!preview && preview.placements.length === preview.sampleCartons;
  const applyPreview = (apply = onApply) => {
    if (disabled || cartons === undefined || !preview || !fitsTarget || fineInvalid || archiveBlocked || !stackingValid) return;
    const config = mode === "suggest" || fine
      ? {...preview.config, presetId:"carton-sized", name:`${group[0].sku.slice(0, 80)} ${packagingInterior(preview.config).crate ? tr("定制木箱","sized crate") : tr("定制托盘","sized pallet")}`}
      : recipeSpec.config;
    apply({config, productIds:group.map(p=>p.id), cartonLimit:cartons, ...(automaticQuantity?{automaticQuantity:true}:{}), ...(redesigned?{redesigned:true}:{})});
    setRedesigned(false);
    setStacking(undefined);
    setQuantityDirty(false);
    setFine(undefined);
    setMethod("current");
  };
  const cancel = () => {
    setSelected("");
    setStacking(undefined);saveAutomaticQuantity(false);setStackingValid(true);setQuantityDirty(false);
    setRedesigned(false);
    setFine(undefined);
    setDraft(String(spec.cartonLimit ?? ""));
    setMethod(spec.cartonLimit ? "current" : "suggest");
  };

  const suggest = (value = draft) => {
    setFine(undefined);setDraft(value);setMethod("suggest");setRedesigned(!canSuggestPalletSize(spec.config));
  };
  const restoreCurrent = () => {setFine(undefined);setRedesigned(false);setMethod("current");};
  const fineTune = () => {
    if (!preview) return;
    const documented = !canSuggestPalletSize(preview.config);
    const config = documented ? redesignPalletRecipeSpec({...spec,config:preview.config}).config : preview.config;
    setRedesigned(redesigned || documented);
    setFine({config,values:Object.fromEntries(fineFields.map(field=>[field,String(config[field]??0)])) as Record<FineField,string>});
  };
  return {stacking,setStacking,automaticQuantity,setAutomaticQuantity,setStackingValid,draft,setDraft,redesigned,canRedesign,selected,setSelected,groups,group,groupKey,canSuggest,mode,parsed,cartons,pending,key,current,preview,errors,applyPreview,cancel,suggest,restoreCurrent,fine,fineTune,fineInvalid,fitsTarget,retry:()=>setAttempt(value=>value+1),
    updateFine:(field:FineField,value:string)=>setFine(previous=>previous?{...previous,values:{...previous.values,[field]:value}}:previous),
    removeLimit:()=>{setStacking(undefined);setQuantityDirty(false);setFine(undefined);setRedesigned(false);setDraft("");setMethod("current");onApply({cartonLimit:undefined});}};
}

export function PalletRecipe(props:Props) {
  const measure=useDisplayMeasures();
  useLanguage();
  const {request,spec,disabled,initialCartons,applyLabel,onFineTune,onTrialPreview,onTrialStatus}=props;
  const {stacking,setStacking,automaticQuantity,setAutomaticQuantity,setStackingValid,draft,redesigned,canRedesign,setSelected,groups,group,groupKey,canSuggest,mode,parsed,cartons,pending,key,current,preview,errors,applyPreview,cancel,suggest,restoreCurrent,fine,fineTune,fitsTarget,updateFine,removeLimit,retry}=usePalletRecipe(props);
  const height = Math.min(request.container.height,request.container.loadingAccess==="open"?request.container.height:request.container.doorHeight)-request.clearance;
  const tiers = preview ? Math.max(0,Math.min(stacking.maxLayers||99, Math.floor(height/preview.height))) : 0;
  const kitCartons=request.palletBuild?.oneKitPerPallet&&group&&normalizedSetCode(group[0])
    ? group.reduce((sum,product)=>sum+normalizedUnitsPerSet(product),0):0;
  const eligible = group?.every(p=>!spec.productIds || spec.productIds.includes(p.id));
  const reference = pending || (spec.cartonLimit && eligible && fitsTarget) ? preview : undefined;
  useEffect(()=>{
    onTrialPreview?.(reference);
    return ()=>onTrialPreview?.(undefined);
  },[onTrialPreview,reference]);
  const previewStatus=pending&&!preview
    ? errors || (key&&!current
      ? tr("正在按每托箱数试排…","Arranging cartons for the requested count…")
      : tr("完成左侧的试排输入后自动更新。","Complete the trial inputs on the left to update the model."))
    : "";
  useEffect(()=>{onTrialStatus?.(previewStatus);return ()=>onTrialStatus?.("");},[onTrialStatus,previewStatus]);

  return <section id="pallet-recipe" className="pallet-recipe" aria-label={tr("按箱数自动打托","Pallet sizing by carton count")}>
    <h3>{pending?tr("调整打托方案","Adjust pallet design"):tr("按箱数自动打托","Pallet sizing by carton count")}</h3>
    {!canSuggest && !redesigned && <div className="packaging-preview-actions"><button type="button" className="button small" disabled={disabled||!canRedesign||!group} onClick={()=>suggest(String(initialPalletRecipeCartons(request,redesignPalletRecipeSpec(spec))??""))}>{tr("自动推荐每托箱数与尺寸","Suggest carton count and dimensions")}</button></div>}
    {redesigned&&<p role="status">{tr("新打托预览尚未采用。采用后才会替换旧限高和箱数，并保留旧包装资料；新尺寸需重新核对自重、承重和结构。","New pallet preview is not applied yet. Applying replaces the old height and carton limit and retains the old packaging records. Verify tare, payload and structure for the new dimensions.")}</p>}
    <div className={`pallet-recipe-layout${preview||errors||key&&!current?"":" pallet-recipe-layout-single"}`}><div className="pallet-recipe-inputs">
    <div className="pallet-build-grid">
      {groups.length > 0 && <label>{tr("预览货物","Preview cargo")}<select disabled={disabled||groups.length===1} value={groupKey} onChange={e=>{setSelected(e.target.value);suggest();}}>
        {groups.map(items => <option key={packagingGroupKey(items[0])} value={packagingGroupKey(items[0])}>{items[0].setCode || items[0].sku}{items.every(p=>p.autoQuantity)?tr(" · 自动补托"," · Auto-fill"):""}</option>)}
      </select></label>}
      <label>{tr("每托箱数","Cartons per pallet")}<input id="pallet-recipe-count" inputMode="numeric" value={draft} maxLength={8}
        aria-invalid={parsed.state === "invalid"} placeholder={tr("例如 20","e.g. 20")} disabled={disabled||!group}
        onChange={e=>suggest(e.target.value)}/></label>
    </div>
    {kitCartons>0&&<div className="packaging-preview-actions">
      <button type="button" className="button small" disabled={disabled||!canSuggest&&!canRedesign} onClick={()=>suggest(String(kitCartons))}>{tr(`按一整套推荐尺寸 · ${kitCartons} 箱`,`Size for one complete kit · ${kitCartons} cartons`)}</button>
    </div>}
    {group?.length===1&&<p className="recipe-size-line">
      <b>{group[0].sku}</b> · {measure.dimensions(group[0].length,group[0].width,group[0].height)} · {measure.weight(group[0].weight)} {measure.weightUnit}
    </p>}
    {pending&&<small>{tr("仅更新所选产品或套装的包装。","Only the selected product or kit will be updated.")}</small>}
    {!group && <p>{tr("请先添加符合本规格的货物或完整套装。","Add eligible cargo or a complete kit for this specification.")}</p>}
    {initialCartons!==undefined&&<small>{tr("保留你设置的每托箱数，重新建议尺寸；未设置箱数时按余量与承重建议。采用前，装柜结果仍显示原方案。","Your cartons-per-pallet target is retained while dimensions are redesigned. If no count is set, stock and payload suggest one. Loading results remain unchanged until you apply.")}</small>}
    {group&&(group.length>1||kitCartons>0)&&<div className="pallet-recipe-cartons">
      <table>
        <caption>{tr("参与试排的箱型","Cartons in this preview")}</caption>
        <thead><tr><th scope="col">SKU</th><th scope="col">{tr("长","L")} (mm)</th><th scope="col">{tr("宽","W")} (mm)</th><th scope="col">{tr("高","H")} (mm)</th>{kitCartons>0&&<th scope="col">{tr("箱/套","Per kit")}</th>}</tr></thead>
        <tbody>{group.map(p=><tr key={p.id}><th scope="row">{p.sku}</th><td>{p.length}</td><td>{p.width}</td><td>{p.height}</td>{kitCartons>0&&<td>{normalizedUnitsPerSet(p)}</td>}</tr>)}</tbody>
      </table>
    </div>}
    </div><div className="pallet-recipe-output">
    <div role={errors ? "alert" : "status"} className="pallet-recipe-status">
      {errors || (key && !current ? tr("正在生成打托预览…","Generating pallet preview…") : "")}
    </div>
    {preview && <div aria-label={tr("打托预览","Pallet preview")}>
      <div className="pallet-recipe-metrics">
        <div><small>{tr("整托外尺寸","Loaded dimensions")}</small><strong>{measure.dimensions(preview.config.length,preview.config.width,preview.height)}</strong></div>
        <div><small>{tr("箱数与堆码","Cartons and layers")}</small><strong>{preview.placements.length} {tr("箱","cartons")} · {preview.layerCount} {tr("层","layers")}</strong></div>
        <div><small>{tr("整托毛重","Gross pallet weight")}</small><strong>{measure.weight(preview.grossWeight)} {measure.weightUnit}</strong></div>
      </div>
      {!onTrialPreview&&<PalletLoadViews {...preview}/>}
      {request.workflow!=="pallet-only"&&stacking.enabled&&(pending||!onTrialPreview)&&<p><strong>{tr(`按净高可放 ${tiers} 层整托`,`${tiers} pallet tiers by available height`)}</strong> · {tr("实际层数受承托、载重和上压限制。","Actual tiers depend on support, payload and top load.")}</p>}
      <p>{preview.placements.length < preview.sampleCartons
        ? tr(`当前尺寸可打 ${preview.placements.length} 箱，目标 ${cartons} 箱。调整尺寸或限高可刷新预览。`, `Current dimensions fit ${preview.placements.length} of the target ${cartons} cartons. Edit dimensions or height to refresh.`)
        : group?.every(p=>p.autoQuantity) ? tr("按柜内余位补整托，不拆托。","Only complete pallets fill the remaining space.")
        : tr(`本单所选货物有 ${preview.orderCartons} 箱待打托，尾托按实际余量生成。`, `This order has ${preview.orderCartons} cartons of the selected cargo to palletize. Tail units use the remaining quantity.`)}</p>
      {mode === "suggest" && <small>{tr("底座高、自重和承重采用当前填写值，请按实际托盘核对。","Deck height, tare and payload use the current inputs. Verify them against the actual pallet.")}</small>}
    </div>}
    </div></div>
    {fine && <fieldset className="pallet-build-grid"><legend>{tr("微调打托尺寸（mm）","Fine-tune pallet dimensions (mm)")}</legend>
      {fineFields.map(field=><label key={field}>{field==="length"?tr("预览托盘长","Preview pallet length"):field==="width"?tr("预览托盘宽","Preview pallet width"):field==="height"?tr("预览底座高","Preview deck height"):tr("预览托内净高","Preview cargo height")}
        <input inputMode="decimal" value={fine.values[field]} disabled={disabled} onChange={e=>updateFine(field,e.target.value)}/></label>)}
      <small>{tr("修改后自动刷新预览；尚未改动已保存方案。","Edits refresh the preview; the saved plan is unchanged.")}</small>
    </fieldset>}
    {preview&&!fitsTarget&&<p role="alert">{tr("当前微调尺寸装不下目标箱数，请增大尺寸或减少每托箱数后再采用。","These dimensions do not fit the target count. Enlarge them or reduce cartons per pallet before applying.")}</p>}
    <div className="packaging-preview-actions pallet-recipe-actions">
      {current?.retryable&&<button type="button" className="button small" onClick={retry}>{tr("重试打托预览","Retry pallet preview")}</button>}
      {pending && <>{parsed.state === "empty" && spec.cartonLimit
        ? <button type="button" className="button small" onClick={removeLimit}>{tr("取消每托箱数限制","Remove the carton limit")}</button>
        : <button type="button" className="button primary small" disabled={disabled||!preview||!fitsTarget} onClick={()=>applyPreview()}>{applyLabel ?? (mode === "suggest" || fine ? tr("采用打托方案","Apply pallet design") : tr("采用每托箱数","Apply cartons per pallet"))}</button>}
        {preview && !fine && <button type="button" className="button small" disabled={disabled} onClick={fineTune}>{tr("微调打托尺寸","Fine-tune pallet dimensions")}</button>}
        {onFineTune&&<button type="button" className="button small" disabled={disabled||!preview||!fitsTarget} onClick={()=>applyPreview(onFineTune)}>{tr("采用并打开完整配置","Apply and open full configuration")}</button>}
        {cartons !== undefined && <button type="button" className="button small" onClick={()=>mode === "suggest" || fine ? restoreCurrent() : suggest()}>
          {mode === "suggest" || fine ? tr("恢复已保存尺寸","Restore saved dimensions") : tr("自动建议尺寸","Suggest dimensions")}
        </button>}
        <button type="button" className="button small" onClick={cancel}>{tr("取消本次调整","Cancel adjustment")}</button></>}
      {!pending && spec.cartonLimit && <>
        {preview && !fine && <button type="button" className="button small" disabled={disabled} onClick={fineTune}>{tr("微调打托尺寸","Fine-tune pallet dimensions")}</button>}
        <button type="button" className="button small" disabled={disabled} onClick={()=>suggest(String(spec.cartonLimit))}>{tr("重新建议尺寸","Suggest dimensions again")}</button>
        <button type="button" className="button small" onClick={removeLimit}>{tr("取消每托箱数限制","Remove the carton limit")}</button>
      </>}
    </div>
    {cartons!==undefined&&group&&(pending||!onTrialPreview)&&<div className="recipe-trial-options">
      {request.workflow!=="pallet-only"&&<UnitStackingSettings value={stacking} onChange={setStacking} disabled={disabled} onValidityChange={setStackingValid}/>}
      <label className="pallet-recipe-quantity"><input type="checkbox" checked={automaticQuantity} disabled={disabled} onChange={e=>setAutomaticQuantity(e.target.checked)}/>{tr("按订单生成托盘（本规格与总上限改为 200 托）","Prepare pallets for the order (set this specification and total limits to 200)")}</label>
      <small>{tr(`此规格可用 ${spec.maxPallets} 托 · 总上限 ${request.palletBuild?.maxPallets??50} 托`,`Available for this spec: ${spec.maxPallets} · Total limit: ${request.palletBuild?.maxPallets??50}`)}</small>
    </div>}
  </section>;
}
