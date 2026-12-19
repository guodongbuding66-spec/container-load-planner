"use client";
import {useEffect, useMemo, useState} from "react";
import {reviewPlan, type PlanReview, type PlanReviewEvidence} from "../lib/packing/plan-review";
import {evaluateReleasePolicy} from "../lib/packing/release-policy";
import type {ResultAudit} from "../lib/packing/result-audit";
import type {PackingResult, ProductInput} from "../lib/packing/types";

/** Small plans keep immediate feedback. A large plan is never treated as reviewed
 * until its exact immutable input (including the operator evidence) completes. */
export function usePlanReview(plan:PackingResult|null,products:ProductInput[],audit:ResultAudit|null,evidence:PlanReviewEvidence|undefined){
  const request=useMemo(()=>plan&&audit?{plan,products,audit,evidence}:null,[plan,products,audit,evidence]);
  const background=!!request && request.plan.placements.length>=200;
  const immediate=useMemo(()=>request&&!background?reviewPlan(request.plan,request.products,request.audit,request.evidence):null,[request,background]);
  const [completed,setCompleted]=useState<{key:typeof request;report:PlanReview|null}|null>(null);
  useEffect(()=>{
    if(!request||!background)return;
    let alive=true,worker:Worker|undefined,timer:number|undefined,fallbackStarted=false;
    const close=()=>{worker?.terminate();worker=undefined;window.clearTimeout(timer);};
    const done=(report:PlanReview|null)=>{if(!alive)return;close();setCompleted({key:request,report});};
    // CSP/old browsers may not start this worker. Run exactly the same checks
    // rather than manufacturing an empty review or inheriting the last one.
    const fallback=()=>{if(!alive||fallbackStarted)return;fallbackStarted=true;close();timer=window.setTimeout(()=>{
      try{done(reviewPlan(request.plan,request.products,request.audit,request.evidence));}catch{done(null);}
    },0);};
    try{
      worker=new Worker(new URL("../lib/packing/plan-review.worker.ts",import.meta.url),{type:"module"});
      worker.onmessage=({data})=>{
        if(!alive||fallbackStarted)return;
        if(!data?.report||!request.audit.planFingerprint||data.report.planFingerprint!==request.audit.planFingerprint){fallback();return;}
        done(data.report);
      };
      worker.onerror=fallback;worker.onmessageerror=fallback;
      timer=window.setTimeout(fallback,60000);
      // Never clone a peer strategy's coordinates, which are irrelevant to this review.
      worker.postMessage({...request,plan:{...request.plan,strategyPlans:undefined}});
    }catch{fallback();}
    return()=>{alive=false;close();};
  },[request,background]);
  const same=completed?.key===request;
  return {report:background?(same?completed?.report??null:null):immediate,
    pending:background&&!same,failed:background&&same&&!completed?.report};
}

/** Keep the formal release fingerprint memoized outside the large workbench render. */
export function useWorkbenchReleasePolicy(result:PackingResult|null,resultAudit:ResultAudit|null,planReview:PlanReview|null,
    dirty:boolean,hasPendingDimensionChanges:boolean,importingOrder:boolean){
  return useMemo(()=>evaluateReleasePolicy({result,resultAudit,planReview,dirty,hasPendingDimensionChanges,importingOrder}),
    [result,resultAudit,planReview,dirty,hasPendingDimensionChanges,importingOrder]);
}
