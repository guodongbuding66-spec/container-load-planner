import {readBusinessWorkbook, type ManifestSheet} from "./business-manifest";
import {planManifest,type ManifestSettings} from "./manifest-fleet";

type Command={file:File}|{sheet:ManifestSheet;settings:ManifestSettings};
self.onmessage=async({data}:MessageEvent<Command>)=>{
  try{
    if("file" in data){
      if(data.file.size>5*1024*1024)throw Error("size");
      const sheets=await readBusinessWorkbook(await data.file.arrayBuffer());
      self.postMessage({sheets});
    } else {
      const plan=planManifest(data.sheet,data.settings,progress=>self.postMessage({progress}));
      self.postMessage({plan});
    }
  }catch{
    self.postMessage({failed:true});
  }
};
