import {describe,expect,it,vi} from "vitest";
import {createStepLanguages} from "./step-language";

const pack = (label:string) => ({
  packed: {keys:["Review"],values:[label],tables:[[1,{open:label}]] as [number,unknown][]},
});

describe("on-demand step translations",()=>{
  it("shares one in-flight request without exposing incomplete labels or tables",async()=>{
    const store=createStepLanguages();
    let finish!:(value:ReturnType<typeof pack>)=>void;
    const loader=vi.fn(()=>new Promise<ReturnType<typeof pack>>(resolve=>{finish=resolve;}));
    const labels={Ready:"Bereit"}, rows=[{open:"Öffnen"},null];
    store.install("de",{review:loader},labels,rows);
    expect(store.prepareActive("de")).toBeUndefined();
    const leave=store.retain("review");
    const first=store.requireStep("de","review");
    expect(store.requireStep("de","review")).toBe(first);
    const active=store.prepareActive("de");
    expect(loader).toHaveBeenCalledTimes(1);
    expect(store.ready("de","review")).toBe(false);
    expect(labels).not.toHaveProperty("Review");
    expect(rows[1]).toBeNull();
    finish(pack("Prüfung"));
    await Promise.all([first,active]);
    expect(store.prepareActive("de")).toBeUndefined();
    expect(store.ready("de","review")).toBe(true);
    expect(labels).toEqual({Ready:"Bereit",Review:"Prüfung"});
    expect(rows).toEqual([{open:"Öffnen"},{open:"Prüfung"}]);
    leave();
  });

  it("prepares only mounted sections on language change, retaining shared and cached sections",async()=>{
    const store=createStepLanguages();
    const [one,two]=[store.retain("review"),store.retain("review")];
    const de=vi.fn(async()=>pack("Prüfung"));
    const nl=vi.fn(async()=>pack("Controle"));
    const tools=vi.fn(async()=>pack("Tools"));
    store.install("de",{review:de,tools},{},[{},null]);
    store.install("nl",{review:nl,tools},{},[{},null]);
    one();
    await store.prepareActive("de");
    expect(de).toHaveBeenCalledTimes(1);
    expect(tools).not.toHaveBeenCalled();
    two();
    expect(store.prepareActive("nl")).toBeUndefined();
    expect(nl).not.toHaveBeenCalled();
    const stop=store.retain("review");
    expect(store.prepareActive("de")).toBeUndefined();
    expect(store.prepareActive("zh")).toBeUndefined();
    expect(store.prepareActive("en")).toBeUndefined();
    await store.prepareActive("nl");
    expect(nl).toHaveBeenCalledTimes(1);
    expect(tools).not.toHaveBeenCalled();
    stop();
  });

  it("retries a failed or malformed step response and leaves other languages untouched",async()=>{
    const store=createStepLanguages();
    const labels={Ready:"Prêt"};
    const rows=[{open:"Ouvrir"},null];
    const loader=vi.fn(async()=>pack("Contrôle"))
      .mockRejectedValueOnce(Error("Offline"))
      .mockResolvedValueOnce({packed:{...pack("invalid").packed,values:[]}})
      .mockResolvedValueOnce({packed:{...pack("invalid").packed,tables:[[0,"bad"]]}});
    store.install("fr",{mix:loader},labels,rows);
    const stop=store.retain("mix");
    await expect(store.prepareActive("fr")).rejects.toThrow("Offline");
    for (let i=0;i<2;i++) await expect(store.prepareActive("fr")).rejects.toThrow("Invalid step");
    expect(labels).toEqual({Ready:"Prêt"});
    expect(rows).toEqual([{open:"Ouvrir"},null]);
    expect(store.ready("fr","mix")).toBe(false);
    expect(store.ready("en","mix")).toBe(true);
    await store.prepareActive("fr");
    expect(store.ready("fr","mix")).toBe(true);
    expect(loader).toHaveBeenCalledTimes(4);
    expect(labels).toEqual({Ready:"Prêt",Review:"Contrôle"});
    stop();
  });
});
