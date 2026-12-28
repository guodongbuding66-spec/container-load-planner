import type {UiLanguage} from "./ui-registry.ts";
import {restoreBrowserLabels} from "./browser-feature-copy.ts";

export type LocaleStep = "cargo" | "review" | "planning" | "tools" | "mix" | "account" | "site";
type StepPack = {
  keys:string[];
  values:string[];
  tables:[number,unknown][];
};
export type StepLoaders = Partial<Record<LocaleStep,()=>Promise<{packed:StepPack}>>>;

// A deferred panel waits for its own code and text. Keep the module cached,
// but when switching languages preload only sections still in use. The switch
// can then commit atomically without unmounting inputs in an open panel.
export function createStepLanguages() {
  const active=new Map<LocaleStep,number>();
  const stores=new Map<UiLanguage,{
    loaders:StepLoaders;
    labels:Record<string,string>;
    tables:unknown[];
    pending:Map<LocaleStep,Promise<void>>;
  }>();

  function requireStep(language:UiLanguage, step:LocaleStep) {
    const store=stores.get(language);
    const loader=store?.loaders[step];
    if (!store || !loader) return;
    const current=store.pending.get(step);
    if (current) return current;

    const pending=loader().then(({packed})=>{
      // Reject an incomplete response before changing either live table.
      if (!packed || !Array.isArray(packed.keys) || !Array.isArray(packed.values) ||
          packed.keys.length!==packed.values.length || !Array.isArray(packed.tables) ||
          packed.keys.some((key,index)=>typeof key!=="string" || typeof packed.values[index]!=="string" ||
            Object.hasOwn(store.labels,key)) ||
          packed.tables.some(([index,value])=>!Number.isInteger(index) || store.tables[index]!==null || value==null))
        throw Error("Invalid step language pack");
      restoreBrowserLabels(store.labels,packed.values,packed.keys);
      for (const [index,row] of packed.tables) store.tables[index]=row;
      delete store.loaders[step];
    }).finally(()=>store.pending.delete(step));
    store.pending.set(step,pending);
    return pending;
  }

  return {
    install(language:UiLanguage,loaders:StepLoaders,labels:Record<string,string>,tables:unknown[]) {
      stores.set(language,{loaders:{...loaders},labels,tables,pending:new Map()});
    },
    retain(step:LocaleStep) {
      active.set(step,(active.get(step)??0)+1);
      return ()=>{
        const count=active.get(step)??0;
        if (count<=1) active.delete(step);
        else active.set(step,count-1);
      };
    },
    ready(language:UiLanguage,step:LocaleStep) {
      return !stores.get(language)?.loaders[step];
    },
    requireStep,
    prepareActive(language:UiLanguage) {
      const work:Promise<void>[]=[];
      for (const step of active.keys()) {
        const pending=requireStep(language,step);
        if (pending) work.push(pending);
      }
      if (work.length) return Promise.all(work).then(()=>undefined);
    },
  };
}

export const stepLanguages=createStepLanguages();
