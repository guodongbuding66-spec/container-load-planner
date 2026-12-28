"use client";
import {useEffect, useMemo, useState} from "react";
import type {PlanReview, PlanReviewEvidence} from "../lib/packing/plan-review";
import {evaluateReleasePolicy} from "../lib/packing/release-policy";
import type {ResultAudit} from "../lib/packing/result-audit";
import type {PackingResult, ProductInput} from "../lib/packing/types";

// In the static export this is also the chunk that owns layout comparison.
// Do not fetch engineering checks for an empty workbench. An import failure
// stays local to the current request and a fresh calculation may retry it.
const loadReview = () => import(/* webpackChunkName: "workbench-step-results" */ "../lib/packing/plan-review");

/** A plan is never treated as reviewed until its exact immutable input
 * (including the operator evidence) completes. */
export function usePlanReview(plan:PackingResult|null,products:ProductInput[],audit:ResultAudit|null,evidence:PlanReviewEvidence|undefined){
  const request=useMemo(()=>plan&&audit?{plan,products,audit,evidence}:null,[plan,products,audit,evidence]);
  const background=!!request && request.plan.placements.length>=200;
  const [completed,setCompleted]=useState<{key:typeof request;report:PlanReview|null}|null>(null);
  useEffect(()=>{
    if(!request)return;
    let alive=true,worker:Worker|undefined,timer:number|undefined,fallbackStarted=false;
    const close=()=>{worker?.terminate();worker=undefined;window.clearTimeout(timer);};
    const done=(report:PlanReview|null)=>{if(!alive)return;close();setCompleted({key:request,report});};
    // CSP/old browsers may not start this worker. Run exactly the same checks
    // rather than manufacturing an empty review or inheriting the last one.
    const local=()=>{
      if(!alive||fallbackStarted)return;
      fallbackStarted=true;
      close();
      void loadReview().then(({reviewPlan})=>{
        if(alive)done(reviewPlan(request.plan,request.products,request.audit,request.evidence));
      }).catch(()=>done(null));
    };
    if(!background){
      local();
      return ()=>{alive=false;};
    }
    const fallback=()=>{if(!alive||fallbackStarted)return;close();timer=window.setTimeout(local,0);};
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
  return {report:request&&same?completed?.report??null:null,
    pending:!!request&&!same,failed:!!request&&same&&!completed?.report};
}

/** Keep the formal release fingerprint memoized outside the large workbench render. */
export function useWorkbenchReleasePolicy(result:PackingResult|null,resultAudit:ResultAudit|null,planReview:PlanReview|null,
    dirty:boolean,hasPendingDimensionChanges:boolean,importingOrder:boolean){
  return useMemo(()=>evaluateReleasePolicy({result,resultAudit,planReview,dirty,hasPendingDimensionChanges,importingOrder}),
    [result,resultAudit,planReview,dirty,hasPendingDimensionChanges,importingOrder]);
}
