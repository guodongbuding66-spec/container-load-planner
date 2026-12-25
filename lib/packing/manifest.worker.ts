import {readBusinessWorkbook, type ManifestSheet} from "./business-manifest";
import {planManifest,planManifestDraft,type ManifestSettings} from "./manifest-fleet";

type Command={probe:true}|{file:File}|{sheet:ManifestSheet;settings:ManifestSettings};
self.onmessage=async({data}:MessageEvent<Command>)=>{
  try{
    if("probe" in data){self.postMessage({ready:true});return;}
    if("file" in data){
      if(data.file.size>5*1024*1024)throw Error("size");
      const sheets=await readBusinessWorkbook(await data.file.arrayBuffer());
      self.postMessage({sheets});
    } else {
      if(!data.settings.stackMode && data.sheet.totals.units>=50 &&
          !Object.values(data.settings.stacking??{}).some(r=>r.layers>1&&r.topKg>0)){
        try{
          const draft=planManifestDraft(data.sheet,data.settings);
          if(draft.result.loads.length)self.postMessage({draft});
        }catch{/* The full search may still find a feasible plan. */}
      }
      const plan=planManifest(data.sheet,data.settings,progress=>self.postMessage({progress}));
      self.postMessage({plan});
    }
  }catch{
    self.postMessage({failed:true});
  }
};
