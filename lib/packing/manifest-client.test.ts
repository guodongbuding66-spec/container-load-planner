import {describe,expect,it,vi} from "vitest";
import {openManifestWorker,claimManifestWorker,parkManifestWorker,warmManifestWorker} from "./manifest-client";
import {parseShippingMark} from "./manifest-mark-guard";

describe("manifest intake",()=>{
  it("fails closed on unexpected artwork in the business-only reader",()=>{
    expect(parseShippingMark(undefined)).toBeUndefined();
    for(const value of [{},null,"",0])expect(()=>parseShippingMark(value)).toThrow();
  });
  it("gives work to one owner and never reuses a failed or expired worker",()=>{
    vi.useFakeTimers();
    const terminate=vi.fn();
    vi.stubGlobal("Worker",class {terminate=terminate});
    try{
      warmManifestWorker();
      warmManifestWorker();
      const first=claimManifestWorker();
      const second=claimManifestWorker();
      expect(first).not.toBe(second);
      vi.advanceTimersByTime(60000);
      expect(terminate).not.toHaveBeenCalled();
      parkManifestWorker(first);
      parkManifestWorker(second);
      expect(terminate).toHaveBeenCalledTimes(1);
      expect(claimManifestWorker()).toBe(first);
      parkManifestWorker(first);
      first.onerror?.({} as ErrorEvent);
      expect(terminate).toHaveBeenCalledTimes(2);
      const third=claimManifestWorker();
      expect(third).not.toBe(first);
      parkManifestWorker(third);
      vi.advanceTimersByTime(45001);
      expect(terminate).toHaveBeenCalledTimes(3);
      expect(claimManifestWorker()).not.toBe(third);
    }finally{
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe("manifest worker bootstrap",()=>{
  class Probe {
    static all:Probe[]=[];
    terminate=vi.fn();
    postMessage=vi.fn();
    onmessage?: (event:{data:{ready:boolean}})=>void;
    onerror?:()=>void;
    constructor(readonly url:string){Probe.all.push(this);}
    ready(){this.onmessage?.({data:{ready:true}});}
  }
  async function run(test:(controller:AbortController,workers:Probe[])=>Promise<void>){
    vi.useFakeTimers();
    Probe.all=[];
    vi.stubGlobal("Worker",Probe);
    vi.stubEnv("NEXT_PUBLIC_MANIFEST_WORKER","/_next/static/workers/manifest-test.js");
    try{await test(new AbortController(),Probe.all);}
    finally{vi.useRealTimers();vi.unstubAllGlobals();vi.unstubAllEnvs();}
  }
  it("sends no order data to competing workers and cancels the slow download",()=>run(async(c,all)=>{
    const pending=openManifestWorker(c.signal);
    vi.advanceTimersByTime(4500);
    expect(all).toHaveLength(2);
    expect(all[1].url).toBe("/_next/static/workers/manifest-test.js?retry=1");
    for(const worker of all)expect(worker.postMessage.mock.calls).toEqual([[{probe:true}]]);
    all[1].ready();
    expect(await pending).toBe(all[1]);
    expect(all[0].terminate).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(40000);
    expect(all[1].terminate).not.toHaveBeenCalled();
  }));
  it("keeps a responding warm worker without starting a replacement",()=>run(async(c,all)=>{
    warmManifestWorker();
    const pending=openManifestWorker(c.signal);
    all[0].ready();
    expect(await pending).toBe(all[0]);
    vi.advanceTimersByTime(60000);
    expect(all).toHaveLength(1);
    expect(all[0].terminate).not.toHaveBeenCalled();
  }));
  it("allows an in-flight first download to win even if the second fails",()=>run(async(c,all)=>{
    const pending=openManifestWorker(c.signal);
    vi.advanceTimersByTime(4500);
    all[1].onerror?.();
    all[0].ready();
    expect(await pending).toBe(all[0]);
    expect(all[1].terminate).toHaveBeenCalledOnce();
  }));
  it("retries a transport failure immediately and never loops",()=>run(async(c,all)=>{
    const pending=openManifestWorker(c.signal);
    all[0].onerror?.();
    all[1].onerror?.();
    await expect(pending).rejects.toThrow();
    vi.advanceTimersByTime(60000);
    expect(all).toHaveLength(2);
    for(const w of all)expect(w.terminate).toHaveBeenCalledOnce();
  }));
  it("shows one wait notice and accepts a cold start past 30 seconds",()=>run(async(c,all)=>{
    const onSlow=vi.fn();
    const pending=openManifestWorker(c.signal,onSlow);
    vi.advanceTimersByTime(4499);
    expect(onSlow).not.toHaveBeenCalled();
    vi.advanceTimersByTime(41000);
    expect(onSlow).toHaveBeenCalledOnce();
    expect(all).toHaveLength(2);
    for(const w of all){
      expect(w.postMessage.mock.calls).toEqual([[{probe:true}]]);
      expect(w.terminate).not.toHaveBeenCalled();
    }
    all[0].ready();
    expect(await pending).toBe(all[0]);
    vi.advanceTimersByTime(90000);
    expect(all[1].terminate).toHaveBeenCalledOnce();
    expect(all[0].terminate).not.toHaveBeenCalled();
  }));
  it("never reports a slow start or retries after immediate cancellation",()=>run(async(c,all)=>{
    const onSlow=vi.fn();
    const pending=openManifestWorker(c.signal,onSlow);
    c.abort();
    await expect(pending).rejects.toThrow();
    vi.advanceTimersByTime(90000);
    expect(onSlow).not.toHaveBeenCalled();
    expect(all).toHaveLength(1);
    expect(all[0].terminate).toHaveBeenCalledOnce();
  }));
  it("closes both pending workers on cancellation or timeout",()=>run(async(c,all)=>{
    const pending=openManifestWorker(c.signal);
    vi.advanceTimersByTime(5000);
    c.abort();
    await expect(pending).rejects.toThrow();
    const next=openManifestWorker(new AbortController().signal);
    vi.advanceTimersByTime(90000);
    await expect(next).rejects.toThrow();
    expect(all).toHaveLength(4);
    for(const w of all)expect(w.terminate).toHaveBeenCalledOnce();
  }));
});
