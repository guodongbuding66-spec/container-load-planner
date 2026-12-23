import {describe,expect,it,vi} from "vitest";
import {claimManifestWorker,parkManifestWorker,warmManifestWorker} from "./manifest-client";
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
