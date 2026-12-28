"use client";
import {useEffect, useRef, useState} from "react";
import {Download, FolderOpen} from "lucide-react";
import type {PackingRequest, PackingResult} from "../lib/packing/types";
import type {UiLanguage} from "../lib/packing/ui-registry";
import {DifferentMixSource, maxDraftBytes, restoreMixDraft, saveMixDraft, type MixDraftState} from "../lib/packing/mix-draft";
import {headCopy,reserveCopy,topReserveCopy} from "../lib/packing/mix-reserve-copy";
import {scenarioCopy} from "../lib/packing/mix-scenario-copy";
import {draftWords} from "../lib/packing/mix-draft-copy";
import {mixLabel} from "../lib/packing/mix-label";
import {mixWords} from "../lib/packing/mix-copy";
import styles from "./mix-draft-tools.module.css";

type Props = {
  request: PackingRequest;
  plan: PackingResult;
  state: MixDraftState;
  lang: UiLanguage;
  disabled: boolean;
  disableSave?: boolean;
  distance: (mm:number) => string;
  onRestore: (value: MixDraftState) => void;
};

export default function MixDraftTools({request,plan,state,lang,disabled,disableSave,distance,onRestore}: Props) {
  const [save,open,replace,apply,ready,invalid,different] = draftWords[lang];
  const words = mixWords(lang);
  const input = useRef<HTMLInputElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const [pending,setPending] = useState<MixDraftState>();
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState<"ok"|"invalid"|"source">();
  const sequence = useRef({job:0});
  useEffect(()=>{
    const d = modal.current, session = sequence.current;
    return ()=>{session.job++;d?.close();};
  },[]);
  const blocked = busy || disabled;
  async function read(file: File) {
    const job = ++sequence.current.job;
    setFeedback(undefined);
    setBusy(true);
    try {
      if (file.size>maxDraftBytes) throw Error();
      const data = await restoreMixDraft(await file.text(),request,plan,state.vehicles);
      if (sequence.current.job!==job) return;
      setPending(data);
      modal.current?.showModal();
    } catch(e) {
      if (sequence.current.job===job) setFeedback(e instanceof DifferentMixSource?"source":"invalid");
    } finally {setBusy(false);}
  }
  async function write() {
    const job = ++sequence.current.job;
    setFeedback(undefined);
    setBusy(true);
    try {
      const text = await saveMixDraft(request,plan,state);
      if (sequence.current.job!==job) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text],{type:"application/json"}));
      a.download = "CargoFit-"+mixLabel[lang]+"-"+save+".json";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    } catch {setFeedback("invalid");}
    finally {setBusy(false);}
  }
  return <div className={styles.tools} data-testid="mix-draft">
    <button type="button" className="button small" data-testid="mix-save" onClick={write} disabled={blocked||disableSave}><Download size={15}/>{save}</button>
    <button type="button" className="button small" data-testid="mix-open" disabled={blocked} onClick={()=>input.current?.click()}><FolderOpen size={15}/>{open}</button>
    <input ref={input} type="file" hidden aria-label={open} accept="application/json,.json" onChange={e=>{
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file && !blocked) void read(file);
    }}/>
    {feedback==="ok"?<small role="status">{ready}</small>:feedback&&<span role="alert">{feedback==="source"?different:invalid}</span>}
    <dialog className={styles.confirm} ref={modal} aria-label={open} onClose={()=>setPending(undefined)}>
      {pending&&<>
        <strong>{open}</strong>
        <p>{words[pending.scope]} · {words.extra} × {pending.extras.length} · {pending.currency}</p>
        {!!pending.topReserveMm&&<p>{topReserveCopy[lang][0]} · {distance(pending.topReserveMm)}</p>}
        {!!pending.headReserveMm&&<p>{headCopy[lang][0]} · {distance(pending.headReserveMm)}</p> }
        <p>{reserveCopy[lang][0]} · {pending.rearReserveMm?distance(pending.rearReserveMm):reserveCopy[lang][4]}</p>
        {pending.scenario&&<p data-testid="mix-scenario-restore">{scenarioCopy[lang][0]} ·
          {" "}{scenarioCopy[lang][1]} {pending.scenario.reservePct}% ·
          {" "}{scenarioCopy[lang][2]} ×{pending.scenario.verticalFactor} ·
          {" "}{scenarioCopy[lang][3]} {pending.scenario.growthPct}%</p>}
        <p>{replace}</p>
        <div className={styles.tools}>
          <button type="button" className="button" onClick={()=>modal.current?.close()}>{words.cancel}</button>
          <button type="button" className="button primary" data-testid="mix-restore" disabled={blocked}
            onClick={()=>{onRestore(pending);modal.current?.close();setFeedback("ok");}}>{apply}</button>
        </div>
      </>}
    </dialog>
  </div>;
}
